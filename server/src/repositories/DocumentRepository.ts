import { DocumentWorkflowState, ExtractedDocumentData } from '@soichi/shared';

export class DocumentRepository {
  private workflows = new Map<string, DocumentWorkflowState>();
  private existingDocuments: ExtractedDocumentData[] = [];

  constructor() {
    // Initial baseline data for duplicate invoice detection and demo
    this.existingDocuments = [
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

  public getExistingDocuments(): ExtractedDocumentData[] {
    return this.existingDocuments;
  }

  public addExistingDocument(doc: ExtractedDocumentData): void {
    this.existingDocuments.push(doc);
  }

  public clear(): void {
    this.workflows.clear();
  }
}
