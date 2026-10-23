import crypto from 'crypto';
import { ExtractedDocumentData } from '@soichi/shared';

/**
 * Recursively sort object keys for stable nested-object serialization.
 * Arrays preserve element structure, objects have keys sorted alphabetically.
 */
export function deepSortKeys(data: any): any {
  if (data === null || data === undefined || typeof data !== 'object') {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map(deepSortKeys);
  }
  const sorted: Record<string, any> = {};
  const keys = Object.keys(data).sort();
  for (const k of keys) {
    sorted[k] = deepSortKeys(data[k]);
  }
  return sorted;
}

/**
 * Deterministic SHA-256 hash of an arbitrary object or string.
 * All nested keys are sorted for deep repeatability.
 */
export function computeDataHash(data: any): string {
  if (data === null || data === undefined) return '';
  const sorted = deepSortKeys(data);
  const stringified = JSON.stringify(sorted);
  return crypto.createHash('sha256').update(stringified).digest('hex').substring(0, 16);
}

/**
 * Compute a canonical hash representing ONLY the business and financial payload of a document.
 * Transient flags (such as isEdited, UI state, or timestamps) are excluded so that
 * re-verifying identical financial data produces an identical hash.
 * 
 * Line items are sorted deterministically so that display-only reordering does not
 * invalidate approvals, while preserving individual item identities (including duplicates).
 */
export function computeCanonicalDataHash(doc: ExtractedDocumentData): string {
  if (!doc) return '';

  const normalizedLineItems = (doc.lineItems || []).map((item) => ({
    id: (item.id || '').trim(),
    description: (item.description || '').trim().toLowerCase(),
    sku: item.sku ? item.sku.trim().toLowerCase() : null,
    quantity: Number(item.quantity) || 0,
    unit: (item.unit || '').trim().toLowerCase(),
    packaging: item.packaging ? item.packaging.trim().toLowerCase() : null,
    unitPrice: Number(item.unitPrice) || 0,
    discount: Number(item.discount) || 0,
    vatRate: item.vatRate !== undefined && item.vatRate !== null ? Number(item.vatRate) : null,
    lineTotal: Number(item.lineTotal) || 0,
  }));

  // Deterministic stable sort of line items based on business identity and financial values
  normalizedLineItems.sort((a, b) => {
    // 1. Primary: Item ID if provided
    const idComp = a.id.localeCompare(b.id);
    if (idComp !== 0) return idComp;

    // 2. Secondary: SKU
    const skuComp = (a.sku || '').localeCompare(b.sku || '');
    if (skuComp !== 0) return skuComp;

    // 3. Description
    const descComp = a.description.localeCompare(b.description);
    if (descComp !== 0) return descComp;

    // 4. Financial figures
    if (a.unitPrice !== b.unitPrice) return a.unitPrice - b.unitPrice;
    if (a.quantity !== b.quantity) return a.quantity - b.quantity;
    if (a.lineTotal !== b.lineTotal) return a.lineTotal - b.lineTotal;
    if (a.discount !== b.discount) return a.discount - b.discount;

    // 5. VAT rate
    const aVat = a.vatRate ?? -1;
    const bVat = b.vatRate ?? -1;
    if (aVat !== bVat) return aVat - bVat;

    // 6. Unit & Packaging
    const unitComp = a.unit.localeCompare(b.unit);
    if (unitComp !== 0) return unitComp;

    return (a.packaging || '').localeCompare(b.packaging || '');
  });

  const canonical = {
    documentType: doc.documentType,
    supplierName: (doc.supplierName || '').trim().toLowerCase(),
    supplierTaxId: (doc.supplierTaxId || '').trim(),
    documentNumber: (doc.documentNumber || '').trim(),
    issueDate: (doc.issueDate || '').trim(),
    dueDate: doc.dueDate ? doc.dueDate.trim() : null,
    currency: (doc.currency || 'VND').trim(),
    subtotal: Number(doc.subtotal) || 0,
    vatAmount: Number(doc.vatAmount) || 0,
    totalAmount: Number(doc.totalAmount) || 0,
    lineItems: normalizedLineItems,
  };

  const sorted = deepSortKeys(canonical);
  const serialized = JSON.stringify(sorted);
  return crypto.createHash('sha256').update(serialized).digest('hex').substring(0, 16);
}
