import { DocumentWorkflowState, ExtractedDocumentData } from '@soichi/shared';

export const DEFAULT_SEED_DOCUMENTS: ExtractedDocumentData[] = [
  {
    documentType: 'INVOICE',
    supplierName: 'Công ty Cổ phần Công nghệ ABC Tech',
    supplierTaxId: '0108998877',
    documentNumber: 'BG-2026-0318-ABC',
    issueDate: '2026-03-18',
    dueDate: '2026-03-25',
    currency: 'VND',
    lineItems: [
      {
        id: 'item-abc-hist',
        description: 'Thiết bị mạng Switch X100 Network Device',
        sku: 'X100-NET',
        quantity: 20,
        unit: 'cái',
        unitPrice: 638000,
        discount: 0,
        vatRate: 10,
        lineTotal: 12760000,
      },
    ],
    subtotal: 12760000,
    vatAmount: 1276000,
    totalAmount: 14036000,
    notes: ['Hóa đơn gốc kỳ trước đã thanh toán.'],
    isEdited: false,
  },
];

export class DocumentRepository {
  private workflows = new Map<string, DocumentWorkflowState>();
  private registeredDocuments: Array<{ doc: ExtractedDocumentData; workflowId?: string }> = [];

  constructor() {
    this.resetSeedDocuments();
  }

  private resetSeedDocuments(): void {
    this.registeredDocuments = DEFAULT_SEED_DOCUMENTS.map((doc) => ({
      doc: JSON.parse(JSON.stringify(doc)),
      workflowId: 'seed-baseline',
    }));
  }

  public save(workflow: DocumentWorkflowState): DocumentWorkflowState {
    workflow.updatedAt = new Date().toISOString();
    this.workflows.set(workflow.id, { ...workflow });
    return workflow;
  }

  public findById(id: string): DocumentWorkflowState | undefined {
    return this.workflows.get(id);
  }

  public findAll(): DocumentWorkflowState[] {
    return Array.from(this.workflows.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  /**
   * Return existing documents for duplicate comparison.
   * If excludeWorkflowId is provided, excludes documents belonging to the current workflow to prevent self-matching.
   */
  public getExistingDocuments(excludeWorkflowId?: string): ExtractedDocumentData[] {
    return this.registeredDocuments
      .filter((entry) => !excludeWorkflowId || entry.workflowId !== excludeWorkflowId)
      .map((entry) => entry.doc);
  }

  /**
   * Register a verified document into the duplicate detection baseline.
   * Avoids duplicate registration and self-registration.
   */
  public addExistingDocument(doc: ExtractedDocumentData, workflowId?: string): void {
    // FIX 6: Only compare workflowId when both are present non-empty strings.
    // Two undefined/falsy workflow IDs must not cause different documents to be discarded.
    const isAlreadyRegistered = this.registeredDocuments.some(
      (entry) =>
        Boolean(workflowId && entry.workflowId && entry.workflowId === workflowId) ||
        (entry.doc.documentNumber === doc.documentNumber &&
          entry.doc.supplierTaxId === doc.supplierTaxId &&
          entry.doc.issueDate === doc.issueDate)
    );

    if (!isAlreadyRegistered) {
      this.registeredDocuments.push({
        doc: JSON.parse(JSON.stringify(doc)),
        workflowId,
      });
    }
  }

  /**
   * Clean reset for Golden Demo (FIX G):
   * Clears all session workflows and restores original seed documents cleanly.
   */
  public clear(): void {
    this.workflows.clear();
    this.resetSeedDocuments();
  }
}
