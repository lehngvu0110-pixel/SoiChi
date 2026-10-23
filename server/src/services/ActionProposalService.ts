import crypto from 'crypto';
import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  ProposedAction, 
  RiskFinding 
} from '@soichi/shared';
import { v4 as uuidv4 } from 'uuid';

export class ActionProposalService {
  /**
   * Generate actionable proposals based on reviewed and accepted risk findings.
   */
  public generateProposals(
    workflow: DocumentWorkflowState,
    docData: ExtractedDocumentData
  ): ProposedAction[] {
    const proposals: ProposedAction[] = [];
    const acceptedFindings = workflow.riskFindings.filter(f => f.reviewStatus === 'ACCEPTED');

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

      const payload = {
        recipientEmail: 'kinhdoanh@abctech.vn',
        recipientName: docData.supplierName,
        subject,
        body,
        draftOnly: true,
      };

      proposals.push({
        id: `act-email-${uuidv4().substring(0, 8)}`,
        actionType: 'GMAIL_DRAFT',
        targetService: 'Gmail',
        title: 'Draft Supplier Price Invalidation Email',
        titleVi: `Soạn thư nháp Gmail đề nghị ${docData.supplierName} giải trình tăng giá`,
        payload,
        executionMode: 'SIMULATED',
        approvalStatus: 'PENDING',
        executionStatus: 'NOT_EXECUTED',
        payloadHash: this.computePayloadHash(payload),
        approvedVersion: workflow.version,
      });
    }

    // 2. Google Sheets Record: Export financial record & audit trail to company ledger
    const sheetsRow = {
      sheetName: 'Sổ theo dõi chi tiêu và rủi ro',
      rowValues: [
        new Date().toISOString().split('T')[0],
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

    proposals.push({
      id: `act-sheets-${uuidv4().substring(0, 8)}`,
      actionType: 'SHEETS_RECORD',
      targetService: 'Google Sheets',
      title: 'Append Audit Record to Financial Tracking Sheet',
      titleVi: 'Ghi nhật ký chi tiêu và trạng thái rủi ro vào Google Sheets',
      payload: sheetsRow,
      executionMode: 'SIMULATED',
      approvalStatus: 'PENDING',
      executionStatus: 'NOT_EXECUTED',
      payloadHash: this.computePayloadHash(sheetsRow),
      approvedVersion: workflow.version,
    });

    // 3. Google Calendar: Schedule payment deadline reminder if due date is present
    if (docData.dueDate) {
      const calendarEvent = {
        summary: `[Hạn thanh toán] HĐ ${docData.documentNumber} - ${docData.supplierName}`,
        description: `Nhắc việc thanh toán chứng từ số ${docData.documentNumber}. Số tiền: ${docData.totalAmount.toLocaleString('vi-VN')} VND. Tình trạng rà soát: Đã xác thực trên SoiChi AI.`,
        dueDate: docData.dueDate,
        timezone: 'Asia/Ho_Chi_Minh',
        reminderMinutesBefore: 1440, // 1 day before
      };

      proposals.push({
        id: `act-cal-${uuidv4().substring(0, 8)}`,
        actionType: 'CALENDAR_REMINDER',
        targetService: 'Google Calendar',
        title: `Schedule Payment Deadline Reminder for ${docData.dueDate}`,
        titleVi: `Lên lịch nhắc hạn thanh toán ngày ${docData.dueDate} trên Google Calendar`,
        payload: calendarEvent,
        executionMode: 'SIMULATED',
        approvalStatus: 'PENDING',
        executionStatus: 'NOT_EXECUTED',
        payloadHash: this.computePayloadHash(calendarEvent),
        approvedVersion: workflow.version,
      });
    }

    return proposals;
  }

  private computePayloadHash(payload: any): string {
    const stringified = JSON.stringify(payload, Object.keys(payload || {}).sort());
    return crypto.createHash('sha256').update(stringified).digest('hex').substring(0, 16);
  }
}
