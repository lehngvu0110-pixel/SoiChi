import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  DashboardMetrics, 
  AuditLogEvent 
} from '@soichi/shared';

const BASE_URL = '/api';

export const api = {
  async getHealth() {
    const res = await fetch(`${BASE_URL}/health`);
    if (!res.ok) throw new Error('Failed to fetch system health');
    return res.json();
  },

  async getDashboard(): Promise<DashboardMetrics> {
    const res = await fetch(`${BASE_URL}/dashboard`);
    if (!res.ok) throw new Error('Failed to fetch dashboard metrics');
    return res.json();
  },

  async uploadDocument(file: File): Promise<DocumentWorkflowState> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE_URL}/documents/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Upload failed');
    }
    return res.json();
  },

  async extractDocument(
    id: string, 
    mode: 'LIVE' | 'REPLAY' = 'REPLAY', 
    scenarioType?: string
  ): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/documents/${id}/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, scenarioType }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Extraction failed');
    }
    return res.json();
  },

  async launchDemoScenario(type: 'SCENARIO_A' | 'SCENARIO_B' | 'SCENARIO_C'): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/demo/scenario/${type}`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to launch demo scenario');
    return res.json();
  },

  async resetDemo(): Promise<{ ok: boolean; message: string }> {
    const res = await fetch(`${BASE_URL}/demo/reset`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to reset demo');
    return res.json();
  },

  async getDocuments(): Promise<DocumentWorkflowState[]> {
    const res = await fetch(`${BASE_URL}/documents`);
    if (!res.ok) throw new Error('Failed to fetch documents');
    return res.json();
  },

  async getDocument(id: string): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/documents/${id}`);
    if (!res.ok) throw new Error('Failed to fetch document');
    return res.json();
  },

  async verifyGate1(
    id: string, 
    updatedData: ExtractedDocumentData, 
    isEdited = false
  ): Promise<{ workflow: DocumentWorkflowState; invalidated: boolean }> {
    const res = await fetch(`${BASE_URL}/documents/${id}/gate1/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedData, isEdited, actor: 'Auditor' }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Gate 1 verification failed');
    }
    return res.json();
  },

  async verifyGate2(id: string, matches: any[], notes?: string): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/documents/${id}/gate2/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matches, notes, actor: 'Auditor' }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Gate 2 verification failed');
    }
    return res.json();
  },

  async verifyGate3(
    id: string, 
    reviews: { id: string; reviewStatus: string; rejectionReason?: string }[]
  ): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/documents/${id}/gate3/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviews, actor: 'Auditor' }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Gate 3 review failed');
    }
    return res.json();
  },

  async approveGate4(
    id: string, 
    approvals: { id: string; approved: boolean }[]
  ): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/documents/${id}/gate4/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvals, actor: 'Executive Manager' }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Gate 4 approval failed');
    }
    return res.json();
  },

  async executeAction(
    docId: string, 
    actionId: string, 
    liveTokens?: any
  ): Promise<any> {
    const res = await fetch(`${BASE_URL}/documents/${docId}/actions/${actionId}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'Operator', liveTokens }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Execution failed');
    }
    return res.json();
  },

  async getAuditLogs(docId?: string): Promise<AuditLogEvent[]> {
    const url = docId ? `${BASE_URL}/audit-logs?docId=${docId}` : `${BASE_URL}/audit-logs`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch audit logs');
    return res.json();
  },
};
