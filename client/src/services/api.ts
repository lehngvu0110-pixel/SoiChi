import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  DashboardMetrics, 
  AuditLogEvent 
} from '@soichi/shared';

const BASE_URL = '/api';

function getSessionId(): string {
  if (typeof window === 'undefined') return 'sess_default_server_side';
  let sid = sessionStorage.getItem('soichi_session_id');
  if (!sid || !/^sess_[a-zA-Z0-9_-]{16,64}$/.test(sid)) {
    const rand = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID().replace(/-/g, '')
      : Math.random().toString(36).substring(2) + Date.now().toString(36);
    sid = `sess_${rand}`;
    sessionStorage.setItem('soichi_session_id', sid);
  }
  return sid;
}

function sessionHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'x-session-id': getSessionId(),
    ...extra,
  };
}

export const api = {
  async getHealth() {
    const res = await fetch(`${BASE_URL}/health`, {
      headers: sessionHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch system health');
    return res.json();
  },

  async getDashboard(): Promise<DashboardMetrics> {
    const res = await fetch(`${BASE_URL}/dashboard`, {
      headers: sessionHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch dashboard metrics');
    return res.json();
  },

  async uploadDocument(file: File): Promise<DocumentWorkflowState> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE_URL}/documents/upload`, {
      method: 'POST',
      headers: sessionHeaders(),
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
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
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
      headers: sessionHeaders(),
    });
    if (!res.ok) throw new Error('Failed to launch demo scenario');
    return res.json();
  },

  async resetDemo(): Promise<{ ok: boolean; message: string }> {
    const res = await fetch(`${BASE_URL}/demo/reset`, { 
      method: 'POST',
      headers: sessionHeaders(),
    });
    if (!res.ok) throw new Error('Failed to reset demo');
    return res.json();
  },

  async getDocuments(): Promise<DocumentWorkflowState[]> {
    const res = await fetch(`${BASE_URL}/documents`, {
      headers: sessionHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch documents');
    return res.json();
  },

  async getDocument(id: string): Promise<DocumentWorkflowState> {
    const res = await fetch(`${BASE_URL}/documents/${id}`, {
      headers: sessionHeaders(),
    });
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
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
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
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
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
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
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
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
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
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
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
    const res = await fetch(url, {
      headers: sessionHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch audit logs');
    return res.json();
  },

  async getGoogleAuthUrl(): Promise<{ configured: boolean; authUrl?: string; message?: string }> {
    const res = await fetch(`${BASE_URL}/auth/google/url`, {
      headers: sessionHeaders(),
    });
    return res.json();
  },

  async exchangeGoogleToken(payload: { code?: string; token?: string }): Promise<any> {
    const res = await fetch(`${BASE_URL}/auth/google/token`, {
      method: 'POST',
      headers: sessionHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Token exchange failed');
    }
    return res.json();
  },

  saveOAuthToken(token: string): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem('soichi_google_access_token', token);
    }
  },

  getOAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('soichi_google_access_token');
  },

  clearOAuthToken(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('soichi_google_access_token');
    }
  },
};
