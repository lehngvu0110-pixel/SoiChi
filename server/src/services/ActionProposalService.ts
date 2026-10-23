import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  ProposedAction, 
  ActionType 
} from '@soichi/shared';
import { computeDataHash } from '../utils/hashUtils.js';

export class ActionProposalService {
  private nowFn: () => Date;

  constructor(nowFn: () => Date = () => new Date()) {
    this.nowFn = nowFn;
  }

  /**
   * Generate actionable proposals based on reviewed and accepted risk findings.
   * Uses stable action IDs and preserves existing approvals when action payloads have not changed.
   */
  public generateProposals(
    workflow: DocumentWorkflowState,
    docData: ExtractedDocumentData
  ): ProposedAction[] {
    const proposals: ProposedAction[] = [];
    const acceptedFindings = workflow.riskFindings.filter(f => f.reviewStatus === 'ACCEPTED');
    const existingActions = workflow.proposedActions || [];

    // Helper to build or reuse an action proposal
    const buildOrReuseAction = (
      actionType: ActionType,
      targetService: 'Gmail' | 'Google Sheets' | 'Google Calendar',
      title: string,
      titleVi: string,
      payload: Record<string, any>
    ): ProposedAction => {
      const existing = existingActions.find(a => a.actionType === actionType);
      const stableId = existing ? existing.id : `act-${workflow.id}-${actionType.toLowerCase().replace(/_/g, '-')}`;
      const payloadHash = computeDataHash(payload);

      let approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING';
      let executionStatus: 'NOT_EXECUTED' | 'EXECUTING' | 'SUCCESS' | 'FAILED' | 'NEEDS_VERIFICATION' = 'NOT_EXECUTED';
      let executionResult: Record<string, any> | undefined = undefined;
      let approvedVersion = workflow.version;
      let reapprovalRequired = false;
      let reapprovalReason: string | undefined = undefined;

      // Preserve approval if action payload and document version are unchanged
      if (existing) {
        if (existing.payloadHash === payloadHash && existing.approvedVersion === workflow.version) {
          approvalStatus = existing.approvalStatus;
          executionStatus = existing.executionStatus;
          executionResult = existing.executionResult;
          approvedVersion = existing.approvedVersion;
        } else if (existing.approvalStatus === 'APPROVED') {
          reapprovalRequired = true;
          reapprovalReason = existing.approvedVersion !== workflow.version
            ? `Phiên bản chứng từ đã cập nhật (v${existing.approvedVersion} -> v${workflow.version}). Yêu cầu phê duyệt lại.`
            : 'Nội dung hành động đã thay đổi so với bản đã duyệt. Yêu cầu phê duyệt lại.';
        }
      }

      return {
        id: stableId,
        actionType,
        targetService,
        title,
        titleVi,
        payload,
        executionMode: 'SIMULATED',
        approvalStatus,
        executionStatus,
        executionResult,
        payloadHash,
        approvedVersion,
        reapprovalRequired,
        reapprovalReason,
      };
    };

    // 1. Check for Price Increase -> Propose Gmail Supplier Clarification Draft
    const priceIncreaseFinding = acceptedFindings.find(f => f.ruleId === 'PRICE_INCREASE' && f.severity !== 'INFO');
    if (priceIncreaseFinding) {
      const evidence = priceIncreaseFinding.evidence;
      const unitDiffStr = evidence.unitDiff?.toLocaleString('vi-VN') || '';
      const expStr = evidence.potentialExposure?.toLocaleString('vi-VN') || '';
      const oldPriceStr = evidence.normalizedOldPrice?.toLocaleString('vi-VN') || '';
      const newPriceStr = evidence.normalizedNewPrice?.toLocaleString('vi-VN') || '';

      const subject = `[Đề nghị làm rõ đơn giá] Báo giá/Hóa đơn số ${docData.documentNumber} - ${docData.supplierName}`;
      const body = `Kính gửi Bộ phận Kinh doanh & Kế toán ${docData.supplierName},

Công ty chúng tôi trân trọng cảm ơn sự hợp tác của Quý công ty trong thời gian qua.

Qua quy trình rà soát và đối soát chứng từ số ${docData.documentNumber} phát hành ngày ${docData.issueDate}, hệ thống ghi nhận sản phẩm sau có sự điều chỉnh đơn giá so với thỏa thuận gần nhất:

• Tên sản phẩm: ${evidence.lineItemId ? docData.lineItems.find(i => i.id === evidence.lineItemId)?.description : 'Hàng hóa/dịch vụ'}
• Đơn giá kỳ trước: ${oldPriceStr} VND (theo chứng từ đối chứng ${evidence.sourceDocument || 'trước đây'})
• Đơn giá mới: ${newPriceStr} VND
• Mức chênh lệch: +${unitDiffStr} VND/đơn vị (Tổng mức chênh lệch ước tính: ${expStr} VND chưa bao gồm VAT)

Để có cơ sở trình Ban Giám đốc phê duyệt thanh toán/hợp đồng đúng tiến độ, kính đề nghị Quý công ty:
1. Xác nhận và làm rõ nguyên nhân điều chỉnh tăng đơn giá nêu trên.
2. Áp dụng mức chiết khấu thương mại bổ sung cho đơn hàng này nếu có chính sách hỗ trợ khách hàng thân thiết.

Rất mong nhận được phản hồi bằng văn bản từ Quý công ty trước ngày ${docData.dueDate || '3 ngày tới'}.

Trân trọng cảm ơn,
Bộ phận Thu mua & Tài chính`;

      // FIX E: Only use synthetic demo email for the specific ABC Tech demo scenario
      const isDemoScenarioA = workflow.isDemoScenario === 'SCENARIO_A' || 
        (docData.supplierTaxId === '0108998877' && docData.documentNumber === 'BG-2026-0318-ABC');
      const recipientEmail = isDemoScenarioA ? 'kinhdoanh@abctech.vn' : '';

      const payload = {
        recipientEmail,
        recipientName: docData.supplierName,
        subject,
        body,
        draftOnly: true,
      };

      proposals.push(
        buildOrReuseAction(
          'GMAIL_DRAFT',
          'Gmail',
          'Draft Supplier Price Invalidation Email',
          `Soạn thư nháp Gmail đề nghị ${docData.supplierName} giải trình tăng giá`,
          payload
        )
      );
    }

    // 2. Google Sheets Record: Export financial record & audit trail to company ledger
    // Keep record date immutable across days by prioritizing existing action payload date, document issue date, or stable creation date
    const existingSheetsAction = existingActions.find(a => a.actionType === 'SHEETS_RECORD');
    const recordDate = (existingSheetsAction?.payload?.recordDate) || docData.issueDate || this.nowFn().toISOString().split('T')[0];

    const sheetsRow = {
      sheetName: 'Sổ theo dõi chi tiêu và rủi ro',
      recordDate,
      rowValues: [
        recordDate,
        docData.documentNumber,
        docData.supplierName,
        docData.supplierTaxId,
        docData.documentType,
        docData.totalAmount,
        acceptedFindings.length > 0 ? `Có ${acceptedFindings.length} cảnh báo rủi ro` : 'Bình thường',
        `Xác thực v${workflow.version} bởi Kiểm soát viên`,
        priceIncreaseFinding ? `Tăng giá +${priceIncreaseFinding.calculation.result}` : 'Không tăng giá',
      ],
    };

    proposals.push(
      buildOrReuseAction(
        'SHEETS_RECORD',
        'Google Sheets',
        'Append Audit Record to Financial Tracking Sheet',
        'Ghi nhật ký chi tiêu và trạng thái rủi ro vào Google Sheets',
        sheetsRow
      )
    );

    // 3. Google Calendar: Schedule payment deadline reminder if due date is present
    if (docData.dueDate) {
      const calendarEvent = {
        summary: `[Hạn thanh toán] HĐ ${docData.documentNumber} - ${docData.supplierName}`,
        description: `Nhắc việc thanh toán chứng từ số ${docData.documentNumber}. Số tiền: ${docData.totalAmount.toLocaleString('vi-VN')} VND. Tình trạng rà soát: Đã xác thực trên SoiChi AI.`,
        dueDate: docData.dueDate,
        timezone: 'Asia/Ho_Chi_Minh',
        reminderMinutesBefore: 1440, // 1 day before
      };

      proposals.push(
        buildOrReuseAction(
          'CALENDAR_REMINDER',
          'Google Calendar',
          `Schedule Payment Deadline Reminder for ${docData.dueDate}`,
          `Lên lịch nhắc hạn thanh toán ngày ${docData.dueDate} trên Google Calendar`,
          calendarEvent
        )
      );
    }

    return proposals;
  }
}
