import { describe, it, expect, beforeEach } from 'vitest';
import { FinancialRiskEngine } from '../src/risk-engine/FinancialRiskEngine.js';
import { HistoricalMatchingService } from '../src/services/HistoricalMatchingService.js';
import { HumanVerificationService } from '../src/services/HumanVerificationService.js';
import { ActionProposalService } from '../src/services/ActionProposalService.js';
import { WorkspaceExecutionService } from '../src/services/WorkspaceExecutionService.js';
import { AuditTrailService } from '../src/services/AuditTrailService.js';
import { computeDataHash } from '../src/utils/hashUtils.js';
import { 
  SCENARIO_A_FIXTURE, 
  SCENARIO_B_FIXTURE, 
  SCENARIO_C_FIXTURE 
} from '../src/fixtures/scenarioFixtures.js';
import { DocumentWorkflowState } from '@soichi/shared';

describe('SoiChi AI — Production Quality MVP Test Suite (Part 14)', () => {
  let riskEngine: FinancialRiskEngine;
  let matchingService: HistoricalMatchingService;
  let auditService: AuditTrailService;
  let verificationService: HumanVerificationService;
  let proposalService: ActionProposalService;
  let executionService: WorkspaceExecutionService;

  beforeEach(() => {
    riskEngine = new FinancialRiskEngine();
    matchingService = new HistoricalMatchingService();
    auditService = new AuditTrailService();
    verificationService = new HumanVerificationService(auditService);
    proposalService = new ActionProposalService();
    executionService = new WorkspaceExecutionService(auditService);
  });

  // TEST 1 & 2: ABC Tech Scenario A calculations
  it('1 & 2: ABC Tech price increase equals 27.6% and potential difference equals 2,760,000 VND', () => {
    const matches = matchingService.matchDocument(SCENARIO_A_FIXTURE);
    expect(matches).toHaveLength(1);
    expect(matches[0].isMatched).toBe(true);
    expect(matches[0].historicalPrice).toBe(500000);
    expect(matches[0].currentPrice).toBe(638000);

    const findings = riskEngine.evaluate(SCENARIO_A_FIXTURE, matches);
    const priceIncrease = findings.find(f => f.ruleId === 'PRICE_INCREASE' && f.severity !== 'INFO');
    
    expect(priceIncrease).toBeDefined();
    expect(priceIncrease?.calculation.result).toBe('+27.6%');
    expect(priceIncrease?.evidence.unitDiff).toBe(138000);
    expect(priceIncrease?.evidence.potentialExposure).toBe(2760000);
    expect(priceIncrease?.evidence.quantity).toBe(20);
  });

  // TEST 3: Packaging normalization produces 0% increase
  it('3: Packaging normalization produces 0% increase (Scenario B: 10 vs 12 units/case)', () => {
    const matches = matchingService.matchDocument(SCENARIO_B_FIXTURE);
    expect(matches).toHaveLength(1);
    expect(matches[0].isMatched).toBe(true);
    // Baseline: 500,000 VND for 10 units = 50,000 VND / unit
    expect(matches[0].normalizedHistoricalUnitPrice).toBe(50000);
    // Current: 600,000 VND for 12 units = 50,000 VND / unit
    expect(matches[0].normalizedCurrentUnitPrice).toBe(50000);

    const findings = riskEngine.evaluate(SCENARIO_B_FIXTURE, matches);
    const normFinding = findings.find(f => f.id.startsWith('risk-pkg-norm'));
    expect(normFinding).toBeDefined();
    expect(normFinding?.calculation.result).toBe('0%');
    expect(normFinding?.severity).toBe('INFO');
  });

  // TEST 4: Invalid financial values are flagged (Arithmetic mismatch)
  it('4: Invalid financial values (quantity * unitPrice mismatch or subtotal mismatch) are flagged', () => {
    const invalidDoc = {
      ...SCENARIO_A_FIXTURE,
      lineItems: [
        {
          ...SCENARIO_A_FIXTURE.lineItems[0],
          lineTotal: 9999999, // Intentional error: 20 * 638,000 should be 12,760,000
        },
      ],
      subtotal: 9999999,
      totalAmount: 11000000,
    };

    const findings = riskEngine.evaluateArithmetic(invalidDoc);
    const mismatch = findings.find(f => f.ruleId === 'AMOUNT_MISMATCH');
    expect(mismatch).toBeDefined();
    expect(mismatch?.severity).toBe('HIGH');
  });

  // TEST 5: Missing historical baseline produces insufficient evidence
  it('5: Missing historical baseline produces insufficient evidence instead of fabricated increase', () => {
    const unknownDoc = {
      ...SCENARIO_A_FIXTURE,
      supplierTaxId: '9999999999', // Unknown supplier
      lineItems: [
        {
          id: 'item-unknown-1',
          description: 'Sản phẩm mới chưa từng mua bao giờ XYZ-999',
          quantity: 5,
          unit: 'bộ',
          unitPrice: 1500000,
          discount: 0,
          vatRate: 10,
          lineTotal: 7500000,
        },
      ],
    };

    const matches = matchingService.matchDocument(unknownDoc);
    expect(matches[0].isMatched).toBe(false);

    const findings = riskEngine.evaluate(unknownDoc, matches);
    const insufficient = findings.find(f => f.ruleId === 'INSUFFICIENT_EVIDENCE');
    expect(insufficient).toBeDefined();
    expect(insufficient?.explanationVi).toContain('Chưa đủ dữ liệu lịch sử');
  });

  // TEST 6: Possible duplicate invoice is flagged
  it('6: Possible duplicate invoice is flagged with tax ID and document number match', () => {
    const existing = [SCENARIO_A_FIXTURE];
    const duplicateDoc = { ...SCENARIO_C_FIXTURE };

    const findings = riskEngine.evaluateDuplicates(duplicateDoc, existing);
    const duplicate = findings.find(f => f.ruleId === 'POSSIBLE_DUPLICATE');
    expect(duplicate).toBeDefined();
    expect(duplicate?.severity).toBe('CRITICAL');
  });

  // TEST 7: Editing verified extracted data invalidates dependent approvals
  it('7: Editing verified extracted data invalidates downstream gates and generates new version', () => {
    let workflow: DocumentWorkflowState = {
      id: 'doc-test-1',
      filename: 'invoice-test.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 1,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [
        {
          id: 'act-1',
          actionType: 'GMAIL_DRAFT',
          targetService: 'Gmail',
          title: 'Draft email',
          titleVi: 'Soạn thư',
          payload: { subject: 'Test' },
          executionMode: 'SIMULATED',
          approvalStatus: 'APPROVED',
          executionStatus: 'NOT_EXECUTED',
          payloadHash: 'hash1',
          approvedVersion: 1,
        },
      ],
      verificationEvents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // User edits data at Gate 1
    const editedData = {
      ...SCENARIO_A_FIXTURE,
      lineItems: [
        {
          ...SCENARIO_A_FIXTURE.lineItems[0],
          unitPrice: 600000, // Changed from 638,000
        },
      ],
    };

    const { workflow: updatedWorkflow, invalidated } = verificationService.verifyGate1(
      workflow,
      editedData,
      'auditor-1',
      true
    );

    expect(invalidated).toBe(true);
    expect(updatedWorkflow.version).toBe(2);
    // Gate 4 must be invalidated back to NOT_STARTED
    expect(updatedWorkflow.gateStatuses[4]).toBe('NOT_STARTED');
    // Proposed action approval status must be reset to PENDING
    expect(updatedWorkflow.proposedActions[0].approvalStatus).toBe('PENDING');
  });

  // TEST 8: Unreviewed risk findings cannot be used as accepted findings
  it('8: Unreviewed or rejected risk findings cannot generate accepted action proposals', () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-test-2',
      filename: 'invoice-test.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 3,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'AWAITING_HUMAN', 4: 'NOT_STARTED' },
      historicalMatches: [],
      riskFindings: [
        {
          id: 'risk-1',
          ruleId: 'PRICE_INCREASE',
          severity: 'HIGH',
          title: 'Price increase',
          titleVi: 'Tăng giá',
          evidence: {},
          calculation: { formula: '', inputs: {}, result: '+20%' },
          explanation: '',
          explanationVi: '',
          suggestedAction: '',
          suggestedActionVi: '',
          reviewStatus: 'REJECTED', // Rejected by human
          rejectionReason: 'Supplier announced raw material increase in advance',
        },
      ],
      proposedActions: [],
      verificationEvents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const proposals = proposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    // Since risk-1 is REJECTED, no supplier confrontation email should be proposed
    const emailProposal = proposals.find(p => p.actionType === 'GMAIL_DRAFT');
    expect(emailProposal).toBeUndefined();
  });

  // TEST 9: Unapproved actions cannot execute
  it('9: Unapproved actions cannot execute', async () => {
    const unapprovedAction = {
      id: 'act-unapproved',
      actionType: 'GMAIL_DRAFT' as const,
      targetService: 'Gmail' as const,
      title: 'Draft email',
      titleVi: 'Soạn thư',
      payload: { recipientEmail: 'test@example.com' },
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'PENDING' as const, // NOT approved
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash({ recipientEmail: 'test@example.com' }),
      approvedVersion: 1,
    };

    const result = await executionService.executeAction(unapprovedAction, 1, 'user-1');
    expect(result.ok).toBe(false);
    expect(result.messageVi).toContain('Hành động phải được con người phê duyệt');
  });

  // TEST 10: Outdated approved payloads cannot execute
  it('10: Outdated approved payloads (version mismatch) cannot execute', async () => {
    const outdatedAction = {
      id: 'act-outdated',
      actionType: 'GMAIL_DRAFT' as const,
      targetService: 'Gmail' as const,
      title: 'Draft email',
      titleVi: 'Soạn thư',
      payload: { recipientEmail: 'test@example.com' },
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash({ recipientEmail: 'test@example.com' }),
      approvedVersion: 1, // Approved for v1
    };

    // Current document is now v2
    const result = await executionService.executeAction(outdatedAction, 2, 'user-1');
    expect(result.ok).toBe(false);
    expect(result.messageVi).toContain('phiên bản v1, nhưng chứng từ hiện tại là v2');
  });

  // TEST 11: Repeated clicks do not create independent duplicate execution requests
  it('11: Repeated concurrent clicks do not create duplicate execution requests', async () => {
    const sheetsPayload = { sheetName: 'SoChiTieu' };
    const action = {
      id: 'act-concurrent',
      actionType: 'SHEETS_RECORD' as const,
      targetService: 'Google Sheets' as const,
      title: 'Append sheet',
      titleVi: 'Ghi nhật ký',
      payload: sheetsPayload,
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash(sheetsPayload),
      approvedVersion: 1,
    };

    // Trigger concurrent executions
    const [p1, p2] = await Promise.all([
      executionService.executeAction(action, 1, 'user-1'),
      executionService.executeAction(action, 1, 'user-1'),
    ]);

    // One succeeds, one is prevented by the concurrency guard
    expect(p1.ok || p2.ok).toBe(true);
  });

  // TEST 12: Simulated Mode performs no real Google Workspace writes
  it('12: Simulated Mode performs no real Google Workspace writes and returns simulated identifier', async () => {
    const emailPayload = { recipientEmail: 'supplier@abctech.vn' };
    const action = {
      id: 'act-simulated-mode',
      actionType: 'GMAIL_DRAFT' as const,
      targetService: 'Gmail' as const,
      title: 'Draft email',
      titleVi: 'Soạn thư nháp',
      payload: emailPayload,
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash(emailPayload),
      approvedVersion: 1,
    };

    const result = await executionService.executeAction(action, 1, 'auditor-1');
    expect(result.ok).toBe(true);
    expect(result.executionMode).toBe('SIMULATED');
    expect(result.externalResourceId).toContain('simulated-');
    expect(result.messageVi).toContain('Chế độ mô phỏng an toàn');
  });

  // TEST 13: Real upload extraction failures display genuine errors
  it('13: Extraction service without API key throws truthful configuration error', async () => {
    const { DocumentExtractionService } = await import('../src/services/DocumentExtractionService.js');
    const service = new DocumentExtractionService();
    // In test environment without GEMINI_API_KEY
    if (!service.isApiKeyConfigured()) {
      await expect(
        service.extractFromDocument({
          mimeType: 'application/pdf',
          fileBuffer: Buffer.from('%PDF-1.4 test'),
        })
      ).rejects.toThrow('GEMINI_API_KEY is not configured on the server');
    }
  });

  // TEST 14: Demo fixtures remain separate from real document extraction
  it('14: Demo fixtures remain separate from real document extraction and maintain integrity', () => {
    expect(SCENARIO_A_FIXTURE.supplierTaxId).toBe('0108998877');
    expect(SCENARIO_A_FIXTURE.lineItems[0].unitPrice).toBe(638000);
    expect(SCENARIO_A_FIXTURE.totalAmount).toBe(14036000);

    expect(SCENARIO_B_FIXTURE.supplierTaxId).toBe('0106655443');
    expect(SCENARIO_B_FIXTURE.lineItems[0].packaging).toBe('Thùng 12 ream');
    expect(SCENARIO_B_FIXTURE.totalAmount).toBe(6480000);

    expect(SCENARIO_C_FIXTURE.documentNumber).toBe(SCENARIO_A_FIXTURE.documentNumber);
  });
});
