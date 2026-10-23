import { DocumentWorkflowState, ExtractedDocumentData } from '@soichi/shared';
import admin from 'firebase-admin';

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
  private registeredDocuments: Array<{ doc: ExtractedDocumentData; workflowId?: string; sessionId: string }> = [];
  private sessionLastActive = new Map<string, number>();
  private firestoreDb: admin.firestore.Firestore | null = null;
  private isFirebaseInitialized = false;

  constructor() {
    this.initFirebase();
    this.initBaselineSeedDocuments();
  }

  private initFirebase(): void {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    if (!projectId) return;

    try {
      if (!admin.apps.length) {
        const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
        const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

        if (clientEmail && privateKey) {
          admin.initializeApp({
            credential: admin.credential.cert({
              projectId,
              clientEmail,
              privateKey,
            }),
          });
        } else {
          admin.initializeApp({ projectId });
        }
      }
      this.firestoreDb = admin.firestore();
      this.isFirebaseInitialized = true;
      console.log(`[FIREBASE] Firestore connected successfully for project "${projectId}".`);
    } catch (err: any) {
      console.warn(`[FIREBASE] Firestore init skipped: ${err.message}. Running in local resilient store.`);
      this.firestoreDb = null;
      this.isFirebaseInitialized = false;
    }
  }

  public isFirestoreConnected(): boolean {
    return this.isFirebaseInitialized && this.firestoreDb !== null;
  }

  private initBaselineSeedDocuments(): void {
    // Immutable demo baseline fixture for Scenario C duplicate detection
    this.registeredDocuments = DEFAULT_SEED_DOCUMENTS.map((doc) => ({
      doc: JSON.parse(JSON.stringify(doc)),
      workflowId: 'seed-baseline',
      sessionId: '__baseline__',
    }));
  }

  public save(workflow: DocumentWorkflowState, sessionId?: string): DocumentWorkflowState {
    workflow.updatedAt = new Date().toISOString();
    if (sessionId && !workflow.sessionId) {
      workflow.sessionId = sessionId;
    }
    this.workflows.set(workflow.id, { ...workflow });
    if (workflow.sessionId) {
      this.touchSession(workflow.sessionId);
    }

    // Dual persistence: sync to Firestore cloud collection if active
    if (this.firestoreDb) {
      this.firestoreDb
        .collection('workflows')
        .doc(workflow.id)
        .set(JSON.parse(JSON.stringify(workflow)))
        .catch((err) => {
          console.warn(`[FIREBASE] Firestore sync warning for ${workflow.id}:`, err.message);
        });
    }

    return workflow;
  }

  public findById(id: string, sessionId?: string): DocumentWorkflowState | undefined {
    const wf = this.workflows.get(id);
    if (!wf) return undefined;
    if (sessionId && wf.sessionId !== sessionId) {
      return undefined;
    }
    return wf;
  }

  public findAll(sessionId?: string): DocumentWorkflowState[] {
    const all = Array.from(this.workflows.values());
    const filtered = sessionId && sessionId !== 'all'
      ? all.filter((w) => w.sessionId === sessionId)
      : all;
    return filtered.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  /**
   * Return existing documents for duplicate comparison.
   * If excludeWorkflowId is provided, excludes documents belonging to the current workflow to prevent self-matching.
   * Guarantees that only system baseline fixtures and the specific session's verified documents are returned.
   */
  public getExistingDocuments(excludeWorkflowId?: string, sessionId?: string): ExtractedDocumentData[] {
    return this.registeredDocuments
      .filter((entry) => {
        if (excludeWorkflowId && entry.workflowId === excludeWorkflowId) return false;
        if (entry.sessionId === '__baseline__') return true;
        if (sessionId) return entry.sessionId === sessionId;
        return true; // Direct repository unit test fallback
      })
      .map((entry) => entry.doc);
  }

  /**
   * Register a verified document into the duplicate detection baseline for a specific session.
   * Avoids duplicate registration and never pollutes other sessions' baselines.
   */
  public addExistingDocument(doc: ExtractedDocumentData, workflowId?: string, sessionId = 'default'): void {
    const isAlreadyRegistered = this.registeredDocuments.some(
      (entry) =>
        (entry.sessionId === sessionId && Boolean(workflowId && entry.workflowId && entry.workflowId === workflowId)) ||
        (entry.sessionId === sessionId &&
          entry.doc.documentNumber === doc.documentNumber &&
          entry.doc.supplierTaxId === doc.supplierTaxId &&
          entry.doc.issueDate === doc.issueDate)
    );

    if (!isAlreadyRegistered) {
      this.registeredDocuments.push({
        doc: JSON.parse(JSON.stringify(doc)),
        workflowId,
        sessionId,
      });
      this.touchSession(sessionId);
    }
  }

  /**
   * Clean reset for Golden Demo:
   * Clears session workflows and session-specific registered documents.
   * Preserves baseline seed documents and NEVER mutates other sessions' data.
   */
  public clear(sessionId?: string): void {
    if (sessionId && sessionId !== 'all') {
      for (const [id, wf] of this.workflows.entries()) {
        if (wf.sessionId === sessionId) {
          this.workflows.delete(id);
          if (this.firestoreDb) {
            this.firestoreDb.collection('workflows').doc(id).delete().catch(() => {});
          }
        }
      }
      this.registeredDocuments = this.registeredDocuments.filter(
        (entry) => entry.sessionId !== sessionId
      );
    } else {
      this.workflows.clear();
      this.initBaselineSeedDocuments();
    }
  }

  public touchSession(sessionId: string): void {
    this.sessionLastActive.set(sessionId, Date.now());
  }

  /**
   * Periodically garbage collects abandoned temporary demo sessions.
   */
  public cleanupAbandonedSessions(maxAgeMs = 2 * 60 * 60 * 1000): number {
    const now = Date.now();
    let cleaned = 0;
    for (const [sessionId, lastActive] of this.sessionLastActive.entries()) {
      if (now - lastActive > maxAgeMs) {
        this.clear(sessionId);
        this.sessionLastActive.delete(sessionId);
        cleaned++;
      }
    }
    return cleaned;
  }
}
