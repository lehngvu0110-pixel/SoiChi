import { ExtractedDocumentData, ExtractedLineItem, HistoricalMatch } from '@soichi/shared';
import Decimal from 'decimal.js';

export interface HistoricalPriceRecord {
  id: string;
  supplierTaxId: string;
  supplierName: string;
  productName: string;
  sku?: string;
  unitPrice: number;
  unit: string;
  packaging?: string;
  unitsPerPackage: number;
  sourceDocument: string;
  sourceDate: string;
}

export interface PackagingParseResult {
  unitsPerPackage: number;
  isAmbiguous: boolean;
  ambiguityReason?: string;
}

// Built-in verified historical database for demonstration and baseline comparison
export const DEFAULT_HISTORICAL_DATABASE: HistoricalPriceRecord[] = [
  {
    id: 'hist-abc-x100',
    supplierTaxId: '0108998877',
    supplierName: 'Công ty Cổ phần Công nghệ ABC Tech',
    productName: 'Thiết bị mạng Switch X100 Network Device',
    sku: 'X100-NET',
    unitPrice: 500000,
    unit: 'cái',
    packaging: '1 cái/hộp',
    unitsPerPackage: 1,
    sourceDocument: 'Báo giá BG-2025-1049-ABC',
    sourceDate: '2025-11-15',
  },
  {
    id: 'hist-vpp-paper',
    supplierTaxId: '0106655443',
    supplierName: 'Công ty TNHH Văn Phòng Phẩm Sao Mai',
    productName: 'Giấy in A4 Double A 70gsm',
    sku: 'DA-A4-70',
    unitPrice: 500000,
    unit: 'ream',
    packaging: 'Thùng 10 ream',
    unitsPerPackage: 10, // 500,000 / 10 = 50,000 VND / ream
    sourceDocument: 'Hóa đơn HD-2025-0812-VPP',
    sourceDate: '2025-12-01',
  },
  {
    id: 'hist-toner-canon',
    supplierTaxId: '0106655443',
    supplierName: 'Công ty TNHH Văn Phòng Phẩm Sao Mai',
    productName: 'Hộp mực máy in Canon 2900 (Cartridge 303)',
    sku: 'CANON-303',
    unitPrice: 320000,
    unit: 'hộp',
    packaging: '1 hộp',
    unitsPerPackage: 1,
    sourceDocument: 'Hóa đơn HD-2025-0812-VPP',
    sourceDate: '2025-12-01',
  }
];

export class HistoricalMatchingService {
  private records: HistoricalPriceRecord[];

  constructor(customRecords: HistoricalPriceRecord[] = []) {
    this.records = [...DEFAULT_HISTORICAL_DATABASE, ...customRecords];
  }

  /**
   * Find matching historical records for items in an extracted document.
   */
  public matchDocument(doc: ExtractedDocumentData): HistoricalMatch[] {
    const matches: HistoricalMatch[] = [];
    const seenIds = new Set<string>();

    for (let i = 0; i < doc.lineItems.length; i++) {
      const item = doc.lineItems[i];
      if (!item.id || item.id.trim() === '' || seenIds.has(item.id)) {
        item.id = item.id ? `${item.id}-${i + 1}` : `item-${i + 1}`;
      }
      seenIds.add(item.id);
      const match = this.matchLineItem(doc.supplierTaxId, item);
      matches.push(match);
    }

    return matches;
  }

  /**
   * Match a single line item against historical database.
   * FIX C & D: Enforces strict supplier tax ID matching and robust packaging parsing.
   */
  public matchLineItem(supplierTaxId: string, item: ExtractedLineItem): HistoricalMatch {
    const itemDescLower = (item.description || '').toLowerCase().trim();
    const itemSkuLower = (item.sku || '').toLowerCase().trim();
    const taxIdTrimmed = (supplierTaxId || '').trim();

    let matchedRecord: HistoricalPriceRecord | null = null;
    let isCrossSupplierCandidate = false;
    let crossSupplierNotes = '';

    for (const rec of this.records) {
      const recTax = (rec.supplierTaxId || '').trim();
      const hasTaxMismatch = Boolean(taxIdTrimmed && recTax && taxIdTrimmed !== recTax);
      const sameSku = Boolean(itemSkuLower && rec.sku && itemSkuLower === rec.sku.toLowerCase().trim());
      const recNameLower = (rec.productName || '').toLowerCase().trim();
      const exactNameMatch = itemDescLower === recNameLower;
      const closeNameMatch = itemDescLower.length >= 6 && (
        itemDescLower.includes(recNameLower) || recNameLower.includes(itemDescLower)
      );

      // FIX C: Mismatched tax IDs MUST PREVENT automatic same-supplier matching
      if (hasTaxMismatch) {
        if (sameSku || exactNameMatch) {
          isCrossSupplierCandidate = true;
          crossSupplierNotes = `Phát hiện sản phẩm tương tự từ nhà cung cấp khác (${rec.supplierName} - MST ${rec.supplierTaxId}). Không tự động gán làm căn cứ đối soát; cần xác minh thủ công.`;
        }
        continue; // Never match automatically across different suppliers
      }

      // Same supplier: tax IDs match
      if (taxIdTrimmed && recTax && taxIdTrimmed === recTax) {
        if (sameSku) {
          matchedRecord = rec;
          break;
        }
        if (exactNameMatch || closeNameMatch) {
          matchedRecord = rec;
          break;
        }
      }

      // Fallback: missing tax ID on either side
      if (!taxIdTrimmed || !recTax) {
        if (sameSku) {
          isCrossSupplierCandidate = true;
          crossSupplierNotes = 'Trùng mã SKU nhưng thiếu MST của một trong hai bên. Cần đối soát thủ công.';
        }
      }
    }

    if (!matchedRecord) {
      return {
        id: `match-${item.id}`,
        productId: item.id,
        productName: item.description,
        sku: item.sku || null,
        historicalPrice: 0,
        currentPrice: item.unitPrice,
        historicalUnit: item.unit,
        currentUnit: item.unit,
        historicalPackaging: null,
        currentPackaging: item.packaging || null,
        normalizedHistoricalUnitPrice: 0,
        normalizedCurrentUnitPrice: item.unitPrice,
        sourceDocument: 'Chưa có chứng từ lịch sử',
        sourceDate: '',
        isMatched: false,
        manualBaseline: isCrossSupplierCandidate,
        notes: isCrossSupplierCandidate 
          ? crossSupplierNotes 
          : 'Chưa đủ dữ liệu lịch sử để đánh giá mức tăng giá.',
      };
    }

    // Parse packaging using safe multi-attribute parser (FIX D)
    const histUnitsPerPkg = matchedRecord.unitsPerPackage || 1;
    const packagingParse = this.parseUnitsPerPackage(item.packaging || item.unit, matchedRecord.unit);
    const currentUnitsPerPkg = packagingParse.unitsPerPackage;

    if (packagingParse.isAmbiguous) {
      // Ambiguous packaging cannot be automatically normalized
      return {
        id: `match-${item.id}`,
        productId: item.id,
        productName: matchedRecord.productName,
        sku: matchedRecord.sku || item.sku || null,
        historicalPrice: matchedRecord.unitPrice,
        currentPrice: item.unitPrice,
        historicalUnit: matchedRecord.unit,
        currentUnit: item.unit,
        historicalPackaging: matchedRecord.packaging || `${histUnitsPerPkg} ${matchedRecord.unit}`,
        currentPackaging: item.packaging || `${currentUnitsPerPkg} ${item.unit}`,
        normalizedHistoricalUnitPrice: new Decimal(matchedRecord.unitPrice).dividedBy(histUnitsPerPkg).toNumber(),
        normalizedCurrentUnitPrice: item.unitPrice,
        sourceDocument: matchedRecord.sourceDocument,
        sourceDate: matchedRecord.sourceDate,
        isMatched: false,
        manualBaseline: true,
        notes: packagingParse.ambiguityReason || 'Quy cách đóng gói có nhiều số lượng mâu thuẫn. Cần xác nhận thủ công tại Cổng 2.',
      };
    }

    const normHistPrice = new Decimal(matchedRecord.unitPrice).dividedBy(histUnitsPerPkg).toNumber();
    const normCurrPrice = new Decimal(item.unitPrice).dividedBy(currentUnitsPerPkg).toNumber();

    return {
      id: `match-${item.id}`,
      productId: item.id,
      productName: matchedRecord.productName,
      sku: matchedRecord.sku || item.sku || null,
      historicalPrice: matchedRecord.unitPrice,
      currentPrice: item.unitPrice,
      historicalUnit: matchedRecord.unit,
      currentUnit: item.unit,
      historicalPackaging: matchedRecord.packaging || `${matchedRecord.unitsPerPackage} ${matchedRecord.unit}`,
      currentPackaging: item.packaging || `${currentUnitsPerPkg} ${item.unit}`,
      normalizedHistoricalUnitPrice: normHistPrice,
      normalizedCurrentUnitPrice: normCurrPrice,
      sourceDocument: matchedRecord.sourceDocument,
      sourceDate: matchedRecord.sourceDate,
      isMatched: true,
      manualBaseline: false,
      notes: histUnitsPerPkg !== currentUnitsPerPkg 
        ? `Đã chuẩn hóa quy cách: Lịch sử ${histUnitsPerPkg} ${matchedRecord.unit}/gói vs Hiện tại ${currentUnitsPerPkg} ${matchedRecord.unit}/gói.` 
        : undefined,
    };
  }

  /**
   * Helper to parse packaging specifications like "Thùng 12 ream", "12 cái", "Hộp 2 lớp 12 cái"
   * FIX D: Avoids taking descriptive modifiers (e.g. "2 lớp") as counting units.
   */
  public parseUnitsPerPackage(packagingStr: string, baseUnit?: string): PackagingParseResult {
    if (!packagingStr || packagingStr.trim() === '') {
      return { unitsPerPackage: 1, isAmbiguous: false };
    }

    const text = packagingStr.trim();
    const normBase = (baseUnit || '').toLowerCase().trim();

    // 1. Detect range or conflicting slash quantities like "10-12 cái" or "10/20"
    if (/\d+\s*[-~–]\s*\d+/.test(text) || /(không rõ|chưa rõ|hỗn hợp|tùy chọn|không xác định)/i.test(text)) {
      return {
        unitsPerPackage: 1,
        isAmbiguous: true,
        ambiguityReason: `Quy cách chưa xác định hoặc dạng khoảng dao động ("${text}"). Cần đối soát thủ công.`,
      };
    }

    // 2. Recognized counting units that represent base item quantities
    const countingUnits = [
      'ream', 'cái', 'hộp', 'gói', 'bộ', 'chiếc', 'cuộn', 'chai', 
      'lon', 'vỉ', 'quyển', 'tập', 'kg', 'lít', 'mét', 'túi', 'thanh', 'viên'
    ];

    // Known descriptive modifiers that contain numbers but are NOT package quantities
    // e.g. "2 lớp" (2 layers), "3 lớp" (3-ply), "80gsm", "70gsm", "2026", "a4", "100w"
    // Also strip standalone 4-digit calendar years like "2024", "2025", "2026"
    const modifierRegex = /(?:\b\d+\s*(?:lớp|ply|gsm|w|v|kw|m2|mm|cm|inch|gb|tb|thìa|bước)(?=\s|$|[^\p{L}\p{N}])|\b(?:19|20)\d{2}\b)/gui;
    const cleanedText = text.replace(modifierRegex, ' ');

    // 2.5 Early check for multiple conflicting counting units (e.g. "Hộp 10 vỉ 50 viên")
    const allUnitMatches = Array.from(
      cleanedText.matchAll(new RegExp(`(\\d+)\\s*(${countingUnits.join('|')})(?=\\s|$|[^\\p{L}\\p{N}])`, 'gui'))
    );
    if (allUnitMatches.length > 1) {
      const distinctNumbers = Array.from(new Set(allUnitMatches.map(m => parseInt(m[1], 10))));
      if (distinctNumbers.length > 1) {
        return {
          unitsPerPackage: 1,
          isAmbiguous: true,
          ambiguityReason: `Phát hiện nhiều số lượng quy cách khác nhau ("${text}"). Cần xác nhận quy cách thủ công tại Cổng 2.`,
        };
      }
    }

    // 3. Find numbers explicitly followed by the baseUnit or a recognized counting unit
    // E.g. in "Hộp 2 lớp 12 cái", cleanedText is "Hộp   12 cái", matching 12!
    if (normBase) {
      const baseRegex = new RegExp(`(\\d+)\\s*${normBase}(?=\\s|$|[^\\p{L}\\p{N}])`, 'ui');
      const baseMatch = baseRegex.exec(cleanedText);
      if (baseMatch && baseMatch[1]) {
        const val = parseInt(baseMatch[1], 10);
        if (!isNaN(val) && val > 0) {
          return { unitsPerPackage: val, isAmbiguous: false };
        }
      }
    }

    // 4. Try matching "X cái/hộp" or "X ream/thùng" (FIX 4: use non-global RegExp with exec to capture group)
    const perPattern = new RegExp(`(\\d+)\\s*(?:${countingUnits.join('|')})?\\s*[/]\\s*(?:thùng|hộp|gói|kiện|lốc)`, 'ui');
    const perMatch = perPattern.exec(cleanedText);
    if (perMatch && perMatch[1]) {
      const val = parseInt(perMatch[1], 10);
      if (!isNaN(val) && val > 0) {
        return { unitsPerPackage: val, isAmbiguous: false };
      }
    }

    // 5. Match standard container patterns: "Thùng 12 ream", "Hộp 10 vỉ" (FIX 4: use non-global RegExp with exec)
    const containerPattern = new RegExp(`(?:thùng|hộp|gói|kiện|lốc|pallet)\\s+(\\d+)(?:\\s*(?:${countingUnits.join('|')}))?`, 'ui');
    const containerMatch = containerPattern.exec(cleanedText);
    if (containerMatch && containerMatch[1]) {
      const val = parseInt(containerMatch[1], 10);
      if (!isNaN(val) && val > 0) {
        return { unitsPerPackage: val, isAmbiguous: false };
      }
    }

    // 6. Look for single recognized counting number
    if (allUnitMatches.length === 1 && allUnitMatches[0][1]) {
      const val = parseInt(allUnitMatches[0][1], 10);
      if (!isNaN(val) && val > 0) {
        return { unitsPerPackage: val, isAmbiguous: false };
      }
    }

    if (allUnitMatches.length > 1) {
      const distinctNumbers = Array.from(new Set(allUnitMatches.map(m => parseInt(m[1], 10))));
      return { unitsPerPackage: distinctNumbers[0], isAmbiguous: false };
    }

    return { unitsPerPackage: 1, isAmbiguous: false };
  }

  /**
   * Add a new baseline or manual override
   */
  public addRecord(record: HistoricalPriceRecord): void {
    this.records.unshift(record);
  }
}
