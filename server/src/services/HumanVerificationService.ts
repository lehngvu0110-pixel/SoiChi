import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  GateNumber, 
  VerificationStatus,
  VerificationEvent 
} from '@soichi/shared';
import { AuditTrailService } from './AuditTrailService.js';
import { v4 as uuidv4 } from 'uuid';
import { computeDataHash, computeCanonicalDataHash } from '../utils/hashUtils.js';

export class HumanVerificationService {
  private auditService: AuditTrailService;

  constructor(auditService: AuditTrailService) {
    this.auditService = auditService;
  }

  /**
   * Calculate a deterministic SHA256 hash of document payload.
   */
  public computeDataHash(data: any): string {
    return computeDataHash(data);
  }

  /**
   * GATE 1: Verify or update extracted data.
   * Only increments version and invalidates subsequent gates if canonical financial data actually changes.
   */
  public verifyGate1(
    workflow: DocumentWorkflowState,
    updatedData: ExtractedDocumentData,
    actor: string,
    isEdited: boolean = false
  ): { workflow: DocumentWorkflowState; invalidated: boolean } {
    let invalidated = false;

    // Compare canonical business data hashes rather than trusting client flags
    const previousData = workflow.verifiedData || workflow.extractedData;
    const previousHash = previousData ? computeCanonicalDataHash(previousData) : null;
    const currentHash = computeCanonicalDataHash(updatedData);

    const isAlreadyVerified = workflow.gateStatuses[1] === 'VERIFIED';
    const hasCanonicalDataChanged = previousHash === null ? true : previousHash !== currentHash;

    // Only invalidate downstream gates and bump version if previously verified AND financial data changed
    if (isAlreadyVerified && hasCanonicalDataChanged) {
      workflow.version += 1;
      invalidated = true;

      // Invalidation cascade
      workflow.gateStatuses[2] = 'AWAITING_HUMAN';
      workflow.gateStatuses[3] = 'NOT_STARTED';
      workflow.gateStatuses[4] = 'NOT_STARTED';

      // Reset downstream proposals and approvals
      workflow.proposedActions = workflow.proposedActions.map(action => ({
        ...action,
        approvalStatus: 'PENDING',
        executionStatus: 'NOT_EXECUTED',
      }));

      this.auditService.record({
        actor,
        action: 'VERIFICATION_INVALIDATED',
        actionVi: `Dữ liệu tài chính thay đổi (phiên bản v${workflow.version}): Hủy hiệu lực phê duyệt các cổng sau`,
        entityType: 'Document',
        entityId: workflow.id,
        documentVersion: workflow.version,
        status: 'WARNING',
        details: { reason: 'Gate 1 edited after prior verification', newVersion: workflow.version },
      });
    }

    workflow.verifiedData = updatedData;
    workflow.gateStatuses[1] = 'VERIFIED';
    if (workflow.currentGate < 2) {
      workflow.currentGate = 2; // Advance to Gate 2 if not further
    }

    const dataHash = this.computeDataHash(updatedData);
    const event: VerificationEvent = {
      id: `ver-${uuidv4().substring(0, 8)}`,
      gate: 1,
      status: 'VERIFIED',
      actor,
      timestamp: new Date().toISOString(),
      documentVersion: workflow.version,
      dataHash,
      notes: (hasCanonicalDataChanged || isEdited) 
        ? 'Đã hiệu chỉnh và xác nhận thông tin Cổng 1' 
        : 'Xác nhận thông tin trích xuất nguyên bản',
    };
    workflow.verificationEvents.push(event);

    this.auditService.record({
      actor,
      action: 'GATE_1_VERIFIED',
      actionVi: `Xác nhận dữ liệu trích xuất thành công (v${workflow.version})`,
      entityType: 'Document',
      entityId: workflow.id,
      documentVersion: workflow.version,
      status: 'SUCCESS',
      details: {
        documentNumber: updatedData.documentNumber,
        supplier: updatedData.supplierName,
        totalAmount: updatedData.totalAmount,
        dataHash,
      },
    });

    return { workflow, invalidated };
  }

  /**
   * GATE 2: Confirm historical comparison baseline.
   */
  public verifyGate2(
    workflow: DocumentWorkflowState,
    actor: string,
    notes?: string
  ): DocumentWorkflowState {
    if (workflow.gateStatuses[1] !== 'VERIFIED') {
      throw new Error('Không thể xác nhận Cổng 2 khi Cổng 1 chưa được xác thực (Gate 1 unverified).');
    }

    workflow.gateStatuses[2] = 'VERIFIED';
    workflow.currentGate = 3; // Advance to Gate 3

    const dataHash = this.computeDataHash(workflow.historicalMatches);
    workflow.verificationEvents.push({
      id: `ver-${uuidv4().substring(0, 8)}`,
      gate: 2,
      status: 'VERIFIED',
      actor,
      timestamp: new Date().toISOString(),
      documentVersion: workflow.version,
      dataHash,
      notes: notes || 'Xác nhận đối chiếu lịch sử giá Cổng 2',
    });

    this.auditService.record({
      actor,
      action: 'GATE_2_VERIFIED',
      actionVi: 'Xác nhận đối chiếu giá lịch sử hoàn tất',
      entityType: 'Document',
      entityId: workflow.id,
      documentVersion: workflow.version,
      status: 'SUCCESS',
      details: {
        matchesCount: workflow.historicalMatches.length,
        dataHash,
      },
    });

    return workflow;
  }

  /**
   * GATE 3: Review and accept/reject financial risk findings.
   */
  public verifyGate3(
    workflow: DocumentWorkflowState,
    reviewedFindings: { id: string; reviewStatus: 'ACCEPTED' | 'REJECTED' | 'NEEDS_RECHECK'; rejectionReason?: string }[],
    actor: string
  ): DocumentWorkflowState {
    if (workflow.gateStatuses[2] !== 'VERIFIED') {
      throw new Error('Không thể duyệt Cổng 3 khi Cổng 2 chưa được xác thực.');
    }

    // Apply reviews to findings
    for (const review of reviewedFindings) {
      const finding = workflow.riskFindings.find(f => f.id === review.id);
      if (finding) {
        finding.reviewStatus = review.reviewStatus;
        if (review.rejectionReason) {
          finding.rejectionReason = review.rejectionReason;
        }
      }
    }

    workflow.gateStatuses[3] = 'VERIFIED';
    workflow.currentGate = 4; // Advance to Gate 4

    const dataHash = this.computeDataHash(workflow.riskFindings);
    workflow.verificationEvents.push({
      id: `ver-${uuidv4().substring(0, 8)}`,
      gate: 3,
      status: 'VERIFIED',
      actor,
      timestamp: new Date().toISOString(),
      documentVersion: workflow.version,
      dataHash,
      notes: 'Đã hoàn tất đánh giá và rà soát rủi ro Cổng 3',
    });

    this.auditService.record({
      actor,
      action: 'GATE_3_VERIFIED',
      actionVi: 'Hoàn tất rà soát đánh giá rủi ro tài chính',
      entityType: 'Document',
      entityId: workflow.id,
      documentVersion: workflow.version,
      status: 'SUCCESS',
      details: {
        totalFindings: workflow.riskFindings.length,
        accepted: workflow.riskFindings.filter(f => f.reviewStatus === 'ACCEPTED').length,
        rejected: workflow.riskFindings.filter(f => f.reviewStatus === 'REJECTED').length,
      },
    });

    return workflow;
  }

  /**
   * GATE 4: Approve business actions.
   */
  public verifyGate4(
    workflow: DocumentWorkflowState,
    actionApprovals: { id: string; approved: boolean }[],
    actor: string
  ): DocumentWorkflowState {
    if (workflow.gateStatuses[3] !== 'VERIFIED') {
      throw new Error('Không thể phê duyệt Cổng 4 khi Cổng 3 chưa được xác thực.');
    }

    for (const app of actionApprovals) {
      const action = workflow.proposedActions.find(a => a.id === app.id);
      if (!action) {
        throw new Error(`Hành động với ID "${app.id}" không tồn tại hoặc đã bị hủy hiệu lực do dữ liệu thay đổi.`);
      }
      action.approvalStatus = app.approved ? 'APPROVED' : 'REJECTED';
      action.approvedVersion = workflow.version;
    }

    const anyApproved = workflow.proposedActions.some(a => a.approvalStatus === 'APPROVED');
    workflow.gateStatuses[4] = anyApproved ? 'VERIFIED' : 'AWAITING_HUMAN';

    const dataHash = this.computeDataHash(workflow.proposedActions);
    workflow.verificationEvents.push({
      id: `ver-${uuidv4().substring(0, 8)}`,
      gate: 4,
      status: 'VERIFIED',
      actor,
      timestamp: new Date().toISOString(),
      documentVersion: workflow.version,
      dataHash,
      notes: 'Đã phê duyệt các hành động nghiệp vụ Cổng 4',
    });

    this.auditService.record({
      actor,
      action: 'GATE_4_VERIFIED',
      actionVi: 'Phê duyệt các hành động nghiệp vụ Cổng 4',
      entityType: 'Document',
      entityId: workflow.id,
      documentVersion: workflow.version,
      status: 'SUCCESS',
      details: {
        actionsCount: workflow.proposedActions.length,
        approvedCount: workflow.proposedActions.filter(a => a.approvalStatus === 'APPROVED').length,
      },
    });

    return workflow;
  }
}
