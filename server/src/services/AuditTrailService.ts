import { AuditLogEvent } from '@soichi/shared';
import { v4 as uuidv4 } from 'uuid';

export class AuditTrailService {
  private logs: AuditLogEvent[] = [];

  constructor() {
    // Initial system boot log
    this.record({
      actor: 'system',
      action: 'SYSTEM_BOOT',
      actionVi: 'Khởi động hệ thống SoiChi AI',
      entityType: 'System',
      entityId: 'soichi-core',
      documentVersion: 1,
      status: 'INFO',
      details: { mode: 'MVP_ACTIVE', timestamp: new Date().toISOString() },
    });
  }

  public record(params: {
    actor: string;
    action: string;
    actionVi: string;
    entityType: string;
    entityId: string;
    documentVersion: number;
    status: 'SUCCESS' | 'WARNING' | 'ERROR' | 'INFO';
    details: Record<string, any>;
    sessionId?: string;
  }): AuditLogEvent {
    const event: AuditLogEvent = {
      id: `audit-${uuidv4().substring(0, 8)}`,
      timestamp: new Date().toISOString(),
      sessionId: params.sessionId,
      ...params,
    };
    this.logs.unshift(event);
    return event;
  }

  public getLogs(limit = 100, sessionId?: string): AuditLogEvent[] {
    const filtered = sessionId && sessionId !== 'all'
      ? this.logs.filter((l) => l.sessionId === sessionId)
      : this.logs;
    return filtered.slice(0, limit);
  }

  public getLogsForDocument(docId: string, sessionId?: string): AuditLogEvent[] {
    return this.logs.filter(
      (l) => (l.entityId === docId || (l.details && l.details.documentId === docId)) &&
             (!sessionId || sessionId === 'all' || l.sessionId === sessionId)
    );
  }

  public clear(sessionId?: string): void {
    if (sessionId && sessionId !== 'all') {
      this.logs = this.logs.filter((l) => l.sessionId !== sessionId);
    } else {
      this.logs = [];
    }
  }
}
