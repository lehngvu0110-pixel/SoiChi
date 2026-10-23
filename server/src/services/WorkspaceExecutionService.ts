import { ProposedAction } from '@soichi/shared';
import { AuditTrailService } from './AuditTrailService.js';
import { google } from 'googleapis';
import { computeDataHash } from '../utils/hashUtils.js';

export interface ExecutionResult {
  ok: boolean;
  actionId: string;
  executionMode: 'SIMULATED' | 'LIVE';
  message: string;
  messageVi: string;
  externalResourceId?: string;
  executedAt: string;
  details?: Record<string, any>;
}

export class WorkspaceExecutionService {
  private auditService: AuditTrailService;
  private executingActionIds = new Set<string>();

  constructor(auditService: AuditTrailService) {
    this.auditService = auditService;
  }

  /**
   * Execute an approved action in Simulated or Live mode with strict idempotency.
   */
  public async executeAction(
    action: ProposedAction,
    currentDocumentVersion: number,
    actor: string,
    liveTokens?: { accessToken: string; refreshToken?: string }
  ): Promise<ExecutionResult> {
    // 0. Idempotency check: if action has already succeeded, do not execute again
    if (action.executionStatus === 'SUCCESS' && action.executionResult) {
      return {
        ok: true,
        actionId: action.id,
        executionMode: action.executionMode,
        message: 'Action has already been executed successfully (idempotent).',
        messageVi: 'Hành động này đã được thực thi thành công trước đó (Đảm bảo tính lũy kế).',
        externalResourceId: action.executionResult.externalResourceId || action.executionResult.draftId,
        executedAt: action.executionResult.executedAt || new Date().toISOString(),
      };
    }

    // 1. Pre-execution checks
    if (action.approvalStatus !== 'APPROVED') {
      return {
        ok: false,
        actionId: action.id,
        executionMode: action.executionMode,
        message: 'Action must be explicitly APPROVED by a human reviewer before execution.',
        messageVi: 'Hành động phải được con người phê duyệt (APPROVED) trước khi thực thi.',
        executedAt: new Date().toISOString(),
      };
    }

    if (action.approvedVersion !== currentDocumentVersion) {
      return {
        ok: false,
        actionId: action.id,
        executionMode: action.executionMode,
        message: `Action was approved for version v${action.approvedVersion}, but document is now at v${currentDocumentVersion}. Re-approval required.`,
        messageVi: `Hành động được phê duyệt trên phiên bản v${action.approvedVersion}, nhưng chứng từ hiện tại là v${currentDocumentVersion}. Dữ liệu đã thay đổi, yêu cầu phê duyệt lại.`,
        executedAt: new Date().toISOString(),
      };
    }

    // FIX 2: Enforce strict payload hash verification.
    // Every executable action MUST have a valid 16-hex character payloadHash matching computeDataHash(action.payload).
    const isValidHashFormat = typeof action.payloadHash === 'string' && /^[0-9a-f]{16}$/i.test(action.payloadHash);
    if (!isValidHashFormat) {
      action.executionStatus = 'FAILED';
      action.executionResult = {
        executedAt: new Date().toISOString(),
        message: 'Action payload hash is missing or malformed. Re-approval required.',
        messageVi: 'Mã băm dữ liệu hành động không hợp lệ hoặc bị thiếu. Yêu cầu phê duyệt lại.',
      };
      return {
        ok: false,
        actionId: action.id,
        executionMode: action.executionMode,
        message: 'Action payload hash is missing or malformed. Re-approval required.',
        messageVi: 'Mã băm dữ liệu hành động không hợp lệ hoặc bị thiếu. Yêu cầu phê duyệt lại.',
        executedAt: new Date().toISOString(),
      };
    }

    const currentPayloadHash = computeDataHash(action.payload);
    if (action.payloadHash !== currentPayloadHash) {
      action.executionStatus = 'FAILED';
      action.executionResult = {
        executedAt: new Date().toISOString(),
        message: 'Action payload has been modified since approval. Re-approval required.',
        messageVi: 'Nội dung hành động đã bị thay đổi sau khi phê duyệt. Yêu cầu phê duyệt lại.',
      };
      return {
        ok: false,
        actionId: action.id,
        executionMode: action.executionMode,
        message: 'Action payload has been modified since approval. Re-approval required.',
        messageVi: 'Nội dung hành động đã bị thay đổi sau khi phê duyệt. Yêu cầu phê duyệt lại.',
        executedAt: new Date().toISOString(),
      };
    }

    // FIX E & FIX 7: Ensure valid recipient email for Gmail Draft actions
    if (action.actionType === 'GMAIL_DRAFT') {
      const email = action.payload?.recipientEmail;
      if (!email || typeof email !== 'string' || email.trim() === '') {
        action.executionStatus = 'FAILED';
        action.executionResult = {
          executedAt: new Date().toISOString(),
          message: 'Recipient email address is required before drafting email.',
          messageVi: 'Thiếu địa chỉ email người nhận. Vui lòng cung cấp email nhà cung cấp trước khi tạo thư nháp.',
        };
        return {
          ok: false,
          actionId: action.id,
          executionMode: action.executionMode,
          message: 'Recipient email address is required before drafting email.',
          messageVi: 'Thiếu địa chỉ email người nhận. Vui lòng cung cấp email nhà cung cấp trước khi tạo thư nháp.',
          executedAt: new Date().toISOString(),
        };
      }
    }

    // 2. Concurrency / duplicate guard
    if (this.executingActionIds.has(action.id)) {
      return {
        ok: false,
        actionId: action.id,
        executionMode: action.executionMode,
        message: 'Action execution is already in progress.',
        messageVi: 'Hành động này đang trong quá trình thực thi, vui lòng không nhấn liên tục.',
        executedAt: new Date().toISOString(),
      };
    }

    this.executingActionIds.add(action.id);
    action.executionStatus = 'EXECUTING';

    try {
      if (action.executionMode === 'SIMULATED') {
        return await this.executeSimulated(action, actor);
      } else {
        return await this.executeLive(action, actor, liveTokens);
      }
    } finally {
      this.executingActionIds.delete(action.id);
    }
  }

  /**
   * Safe Simulated Mode for public demo:
   * Generates realistic simulated outcomes without touching external Google services.
   */
  private async executeSimulated(action: ProposedAction, actor: string): Promise<ExecutionResult> {
    const timestamp = new Date().toISOString();
    let externalResourceId = '';
    let messageVi = '';
    let message = '';

    switch (action.actionType) {
      case 'GMAIL_DRAFT':
        externalResourceId = `simulated-draft-${action.id}`;
        message = `Simulated Gmail draft created for recipient "${action.payload.recipientEmail}".`;
        messageVi = `Đã tạo thư nháp mô phỏng gửi đến "${action.payload.recipientEmail}" (Chế độ mô phỏng an toàn). Không phát sinh gửi thực tế.`;
        break;

      case 'SHEETS_RECORD':
        externalResourceId = `simulated-sheet-row-${action.id}`;
        message = `Simulated row appended to Google Sheet "${action.payload.sheetName}".`;
        messageVi = `Đã ghi nhận dòng đối soát vào Google Sheet "${action.payload.sheetName}" (Chế độ mô phỏng an toàn).`;
        break;

      case 'CALENDAR_REMINDER':
        externalResourceId = `simulated-event-${action.id}`;
        message = `Simulated payment reminder scheduled for "${action.payload.dueDate}".`;
        messageVi = `Đã lên lịch nhắc hạn thanh toán "${action.payload.dueDate}" trên Google Calendar (Chế độ mô phỏng an toàn).`;
        break;

      default:
        externalResourceId = `simulated-generic-${action.id}`;
        message = 'Simulated action executed successfully.';
        messageVi = 'Thực thi hành động mô phỏng thành công.';
    }

    action.executionStatus = 'SUCCESS';
    action.executionResult = {
      externalResourceId,
      mode: 'SIMULATED',
      executedAt: timestamp,
      message,
      messageVi,
    };

    this.auditService.record({
      actor,
      action: 'ACTION_EXECUTED_SIMULATED',
      actionVi: `Thực thi mô phỏng: ${action.titleVi}`,
      entityType: 'ProposedAction',
      entityId: action.id,
      documentVersion: action.approvedVersion,
      status: 'SUCCESS',
      details: {
        actionType: action.actionType,
        targetService: action.targetService,
        externalResourceId,
        mode: 'SIMULATED',
      },
    });

    return {
      ok: true,
      actionId: action.id,
      executionMode: 'SIMULATED',
      message,
      messageVi,
      externalResourceId,
      executedAt: timestamp,
    };
  }

  /**
   * Live Mode for actual authenticated Google Workspace integration.
   * If tokens or credentials are not configured, refuses and reports honest failure.
   */
  private async executeLive(
    action: ProposedAction,
    actor: string,
    liveTokens?: { accessToken: string; refreshToken?: string }
  ): Promise<ExecutionResult> {
    const timestamp = new Date().toISOString();

    if (!liveTokens || !liveTokens.accessToken) {
      action.executionStatus = 'FAILED';
      const msg = 'Google Workspace OAuth is not authorized for Live Mode. Please connect your Google account or switch to Simulated Mode.';
      const msgVi = 'Chưa xác thực Google Workspace OAuth cho Chế độ Trực tiếp. Vui lòng kết nối tài khoản Google hoặc chuyển sang Chế độ Mô phỏng.';

      this.auditService.record({
        actor,
        action: 'ACTION_EXECUTION_BLOCKED',
        actionVi: `Từ chối thực thi trực tiếp: Chưa có OAuth token`,
        entityType: 'ProposedAction',
        entityId: action.id,
        documentVersion: action.approvedVersion,
        status: 'WARNING',
        details: { actionType: action.actionType, reason: 'Missing OAuth tokens' },
      });

      return {
        ok: false,
        actionId: action.id,
        executionMode: 'LIVE',
        message: msg,
        messageVi: msgVi,
        executedAt: timestamp,
      };
    }

    try {
      const oauth2Client = new google.auth.OAuth2();
      oauth2Client.setCredentials({ access_token: liveTokens.accessToken });

      if (action.actionType === 'GMAIL_DRAFT') {
        const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
        const rawEmail = [
          `To: ${action.payload.recipientEmail}`,
          `Subject: =?utf-8?B?${Buffer.from(action.payload.subject).toString('base64')}?=`,
          'Content-Type: text/plain; charset=utf-8',
          '',
          action.payload.body,
        ].join('\n');

        const encodedEmail = Buffer.from(rawEmail)
          .toString('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');

        const res = await gmail.users.drafts.create({
          userId: 'me',
          requestBody: {
            message: { raw: encodedEmail },
          },
        });

        action.executionStatus = 'SUCCESS';
        action.executionResult = {
          draftId: res.data.id,
          mode: 'LIVE',
          executedAt: timestamp,
        };

        this.auditService.record({
          actor,
          action: 'ACTION_EXECUTED_LIVE',
          actionVi: `Tạo thư nháp thành công trên Gmail thật (ID: ${res.data.id})`,
          entityType: 'ProposedAction',
          entityId: action.id,
          documentVersion: action.approvedVersion,
          status: 'SUCCESS',
          details: { draftId: res.data.id, mode: 'LIVE' },
        });

        return {
          ok: true,
          actionId: action.id,
          executionMode: 'LIVE',
          message: `Real Gmail draft created successfully (ID: ${res.data.id}).`,
          messageVi: `Đã tạo thư nháp thật trên Gmail (ID: ${res.data.id}).`,
          externalResourceId: res.data.id || '',
          executedAt: timestamp,
        };
      }

      if (action.actionType === 'SHEETS_RECORD') {
        const sheets = google.sheets({ version: 'v4', auth: oauth2Client });
        let spreadsheetId = action.payload.spreadsheetId;

        // If no spreadsheetId is specified, create a new spreadsheet for audit logs
        if (!spreadsheetId) {
          const createRes = await sheets.spreadsheets.create({
            requestBody: {
              properties: {
                title: action.payload.sheetName || 'SoiChi AI — Sổ đối soát chi tiêu',
              },
            },
          });
          spreadsheetId = createRes.data.spreadsheetId;
        }

        const appendRes = await sheets.spreadsheets.values.append({
          spreadsheetId: spreadsheetId!,
          range: 'Sheet1!A:I',
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            values: [action.payload.rowValues],
          },
        });

        const updatedRange = appendRes.data.updates?.updatedRange || spreadsheetId;
        action.executionStatus = 'SUCCESS';
        action.executionResult = {
          spreadsheetId,
          updatedRange,
          mode: 'LIVE',
          executedAt: timestamp,
        };

        this.auditService.record({
          actor,
          action: 'ACTION_EXECUTED_LIVE',
          actionVi: `Ghi dữ liệu thành công vào Google Sheet thật (${spreadsheetId})`,
          entityType: 'ProposedAction',
          entityId: action.id,
          documentVersion: action.approvedVersion,
          status: 'SUCCESS',
          details: { spreadsheetId, updatedRange, mode: 'LIVE' },
        });

        return {
          ok: true,
          actionId: action.id,
          executionMode: 'LIVE',
          message: `Appended row to Google Sheet successfully (ID: ${spreadsheetId}).`,
          messageVi: `Đã ghi dòng đối soát thành công vào Google Sheet thật (ID: ${spreadsheetId}).`,
          externalResourceId: spreadsheetId || '',
          executedAt: timestamp,
        };
      }

      if (action.actionType === 'CALENDAR_REMINDER') {
        const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
        const eventDate = action.payload.dueDate;

        const res = await calendar.events.insert({
          calendarId: 'primary',
          requestBody: {
            summary: action.payload.summary || 'Hạn thanh toán chi phí',
            description: action.payload.description || '',
            start: { date: eventDate },
            end: { date: eventDate },
            reminders: {
              useDefault: false,
              overrides: [
                { method: 'popup', minutes: action.payload.reminderMinutesBefore || 1440 },
                { method: 'email', minutes: action.payload.reminderMinutesBefore || 1440 },
              ],
            },
          },
        });

        action.executionStatus = 'SUCCESS';
        action.executionResult = {
          eventId: res.data.id,
          htmlLink: res.data.htmlLink,
          mode: 'LIVE',
          executedAt: timestamp,
        };

        this.auditService.record({
          actor,
          action: 'ACTION_EXECUTED_LIVE',
          actionVi: `Lên lịch nhắc việc thành công trên Google Calendar thật (${res.data.id})`,
          entityType: 'ProposedAction',
          entityId: action.id,
          documentVersion: action.approvedVersion,
          status: 'SUCCESS',
          details: { eventId: res.data.id, mode: 'LIVE' },
        });

        return {
          ok: true,
          actionId: action.id,
          executionMode: 'LIVE',
          message: `Scheduled reminder on Google Calendar successfully (Event ID: ${res.data.id}).`,
          messageVi: `Đã lên lịch nhắc việc thành công trên Google Calendar thật (Mã sự kiện: ${res.data.id}).`,
          externalResourceId: res.data.id || '',
          executedAt: timestamp,
        };
      }

      // If other live services requested but not yet authorized
      throw new Error(`Live execution for ${action.targetService} requires explicit scope permissions.`);
    } catch (err: any) {
      action.executionStatus = 'FAILED';
      action.executionResult = { error: err.message, mode: 'LIVE' };

      this.auditService.record({
        actor,
        action: 'ACTION_EXECUTION_ERROR',
        actionVi: `Lỗi thực thi trực tiếp Google Workspace: ${err.message}`,
        entityType: 'ProposedAction',
        entityId: action.id,
        documentVersion: action.approvedVersion,
        status: 'ERROR',
        details: { error: err.message },
      });

      return {
        ok: false,
        actionId: action.id,
        executionMode: 'LIVE',
        message: `Execution failed: ${err.message}`,
        messageVi: `Thực thi thất bại: ${err.message}`,
        executedAt: timestamp,
      };
    }
  }
}
