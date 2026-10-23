import { describe, it, expect, beforeEach } from 'vitest';
import { FinancialRiskEngine } from '../src/risk-engine/FinancialRiskEngine.js';
import { HistoricalMatchingService } from '../src/services/HistoricalMatchingService.js';
import { HumanVerificationService } from '../src/services/HumanVerificationService.js';
import { ActionProposalService } from '../src/services/ActionProposalService.js';
import { WorkspaceExecutionService } from '../src/services/WorkspaceExecutionService.js';
import { AuditTrailService } from '../src/services/AuditTrailService.js';
import { DocumentRepository } from '../src/repositories/DocumentRepository.js';
import { computeCanonicalDataHash, computeDataHash } from '../src/utils/hashUtils.js';
import { 
  SCENARIO_A_FIXTURE, 
  SCENARIO_B_FIXTURE, 
  SCENARIO_C_FIXTURE 
} from '../src/fixtures/scenarioFixtures.js';
import { DocumentWorkflowState, ExtractedDocumentData } from '@soichi/shared';

describe('SoiChi AI — Pre-Release Stabilization & Regression Test Suite (Stage 5)', () => {
  let riskEngine: FinancialRiskEngine;
  let matchingService: HistoricalMatchingService;
  let auditService: AuditTrailService;
  let verificationService: HumanVerificationService;
  let proposalService: ActionProposalService;
  let executionService: WorkspaceExecutionService;
  let docRepository: DocumentRepository;

  beforeEach(() => {
    riskEngine = new FinancialRiskEngine({}, () => new Date('2026-03-20T08:00:00Z'));
    matchingService = new HistoricalMatchingService();
    auditService = new AuditTrailService();
    verificationService = new HumanVerificationService(auditService);
    proposalService = new ActionProposalService();
    executionService = new WorkspaceExecutionService(auditService);
    docRepository = new DocumentRepository();
  });

  // TEST 1: Reverify unchanged Gate 1 data multiple times -> Document version must remain stable
  it('TEST 1: Re-verifying unchanged Gate 1 data multiple times maintains stable version without invalidation', () => {
    let workflow: DocumentWorkflowState = {
      id: 'doc-reverify-test',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 1,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [
        {
          id: 'act-stable',
          actionType: 'GMAIL_DRAFT',
          targetService: 'Gmail',
          title: 'Draft email',
          titleVi: 'Soạn thư',
          payload: { recipientEmail: 'supplier@test.vn' },
          executionMode: 'SIMULATED',
          approvalStatus: 'APPROVED',
          executionStatus: 'NOT_EXECUTED',
          payloadHash: computeDataHash({ recipientEmail: 'supplier@test.vn' }),
          approvedVersion: 1,
        },
      ],
      verificationEvents: [],
      verifiedData: SCENARIO_A_FIXTURE,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Re-verify with identical data 3 times
    for (let i = 0; i < 3; i++) {
      const res = verificationService.verifyGate1(workflow, SCENARIO_A_FIXTURE, 'user-1', false);
      expect(res.invalidated).toBe(false);
      expect(res.workflow.version).toBe(1);
      // Downstream gates must NOT be destroyed
      expect(res.workflow.gateStatuses[4]).toBe('VERIFIED');
      expect(res.workflow.proposedActions[0].approvalStatus).toBe('APPROVED');
      workflow = res.workflow;
    }
  });

  // TEST 2: Edit a verified unit price -> Downstream approvals must become invalid
  it('TEST 2: Editing a verified unit price increments version and invalidates downstream gates', () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-edit-test',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [
        {
          id: 'act-edit',
          actionType: 'GMAIL_DRAFT',
          targetService: 'Gmail',
          title: 'Draft email',
          titleVi: 'Soạn thư',
          payload: { recipientEmail: 'supplier@test.vn' },
          executionMode: 'SIMULATED',
          approvalStatus: 'APPROVED',
          executionStatus: 'NOT_EXECUTED',
          payloadHash: computeDataHash({ recipientEmail: 'supplier@test.vn' }),
          approvedVersion: 1,
        },
      ],
      verificationEvents: [],
      verifiedData: SCENARIO_A_FIXTURE,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const editedData: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      lineItems: [
        {
          ...SCENARIO_A_FIXTURE.lineItems[0],
          unitPrice: 700000, // Price changed
        },
      ],
      subtotal: 14000000,
      totalAmount: 15400000,
    };

    const res = verificationService.verifyGate1(workflow, editedData, 'auditor-1', true);
    expect(res.invalidated).toBe(true);
    expect(res.workflow.version).toBe(2);
    expect(res.workflow.gateStatuses[2]).toBe('AWAITING_HUMAN');
    expect(res.workflow.gateStatuses[4]).toBe('NOT_STARTED');
    expect(res.workflow.proposedActions[0].approvalStatus).toBe('PENDING');
  });

  // TEST 3: Approve Gate 4 actions, navigate backward, and revisit Gate 3 -> Approvals must not disappear
  it('TEST 3: Re-running Gate 3 with unchanged findings preserves approved actions and stable action IDs', () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-gate3-revisit',
      filename: 'scenario-a.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      historicalMatches: matchingService.matchDocument(SCENARIO_A_FIXTURE),
      riskFindings: [
        {
          id: 'risk-price-1',
          ruleId: 'PRICE_INCREASE',
          severity: 'HIGH',
          title: 'Price increase',
          titleVi: 'Tăng giá',
          evidence: { unitDiff: 138000, potentialExposure: 2760000 },
          calculation: { formula: '', inputs: {}, result: '+27.6%' },
          explanation: '',
          explanationVi: '',
          suggestedAction: '',
          suggestedActionVi: '',
          reviewStatus: 'ACCEPTED',
        },
      ],
      proposedActions: [],
      verificationEvents: [],
      isDemoScenario: 'SCENARIO_A',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // First proposal generation (Gate 3)
    const initialProposals = proposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    workflow.proposedActions = initialProposals;
    const initialEmailId = initialProposals.find(p => p.actionType === 'GMAIL_DRAFT')?.id;
    expect(initialEmailId).toBeDefined();

    // User approves in Gate 4
    workflow.proposedActions[0].approvalStatus = 'APPROVED';
    workflow.proposedActions[0].approvedVersion = 1;

    // User navigates backward to Gate 3 and re-confirms without changing data
    const secondProposals = proposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    const secondEmailAction = secondProposals.find(p => p.actionType === 'GMAIL_DRAFT');

    // ID must be stable and approval status must be preserved!
    expect(secondEmailAction?.id).toBe(initialEmailId);
    expect(secondEmailAction?.approvalStatus).toBe('APPROVED');
    expect(secondEmailAction?.approvedVersion).toBe(1);
  });

  // TEST 4: Change action payload after approval -> Old approval must not authorize execution
  it('TEST 4: Changing action payload resets approval and requires re-approval before execution', async () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-payload-change',
      filename: 'doc.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      historicalMatches: [],
      riskFindings: [
        {
          id: 'risk-1',
          ruleId: 'PRICE_INCREASE',
          severity: 'HIGH',
          title: '',
          titleVi: '',
          evidence: { unitDiff: 100000, potentialExposure: 1000000 },
          calculation: { formula: '', inputs: {}, result: '+10%' },
          explanation: '',
          explanationVi: '',
          suggestedAction: '',
          suggestedActionVi: '',
          reviewStatus: 'ACCEPTED',
        },
      ],
      proposedActions: [],
      verificationEvents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const initial = proposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    workflow.proposedActions = initial;
    workflow.proposedActions[0].approvalStatus = 'APPROVED';
    workflow.proposedActions[0].approvedVersion = 1;

    // Now change the underlying finding (e.g. quantity / exposure updated)
    workflow.riskFindings[0].evidence.potentialExposure = 5000000;
    const regenerated = proposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    
    // Approval status must be reset to PENDING
    expect(regenerated[0].approvalStatus).toBe('PENDING');

    // Attempting to execute the unapproved regenerated action must fail
    const execRes = await executionService.executeAction(regenerated[0], 1, 'user-1');
    expect(execRes.ok).toBe(false);
    expect(execRes.messageVi).toContain('Hành động phải được con người phê duyệt');
  });

  // TEST 5: Compare identical product names from different suppliers
  it('TEST 5: Products with identical names from different suppliers do not automatically match', () => {
    // ABC Tech historical database record exists for 'Thiết bị mạng Switch X100 Network Device'
    // Now create an invoice from a DIFFERENT supplier with same product name
    const competitorDoc: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      supplierName: 'Công ty Đối thủ Công nghệ XYZ',
      supplierTaxId: '0109998877', // Different tax ID from ABC Tech (0108998877)
      documentNumber: 'BG-2026-XYZ-01',
      lineItems: [
        {
          id: 'item-xyz-1',
          description: 'Thiết bị mạng Switch X100 Network Device',
          sku: 'X100-NET',
          quantity: 20,
          unit: 'cái',
          unitPrice: 800000,
          discount: 0,
          vatRate: 10,
          lineTotal: 16000000,
        },
      ],
    };

    const matches = matchingService.matchDocument(competitorDoc);
    expect(matches).toHaveLength(1);
    // MUST NOT automatically match!
    expect(matches[0].isMatched).toBe(false);
    expect(matches[0].notes).toContain('nhà cung cấp khác');
  });

  // TEST 6: Normalize "Hộp 2 lớp 12 cái" -> quantity is 12, not 2
  it('TEST 6: Packaging normalization correctly parses "Hộp 2 lớp 12 cái" as 12 instead of 2', () => {
    const parseRes = matchingService.parseUnitsPerPackage('Hộp 2 lớp 12 cái', 'cái');
    expect(parseRes.unitsPerPackage).toBe(12);
    expect(parseRes.isAmbiguous).toBe(false);

    // Also test "Thùng 10 ream" and "Thùng 12 ream"
    expect(matchingService.parseUnitsPerPackage('Thùng 10 ream', 'ream').unitsPerPackage).toBe(10);
    expect(matchingService.parseUnitsPerPackage('Thùng 12 ream', 'ream').unitsPerPackage).toBe(12);

    // Test missing quantity
    expect(matchingService.parseUnitsPerPackage('', 'cái').unitsPerPackage).toBe(1);

    // Test conflicting range
    const rangeRes = matchingService.parseUnitsPerPackage('Thùng 10-12 cái', 'cái');
    expect(rangeRes.isAmbiguous).toBe(true);
  });

  // TEST 7: In-session duplicate detection for two uploads with matching invoice identifiers
  it('TEST 7: Second invoice with matching tax ID and document number is detected as a potential duplicate', () => {
    const doc1: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      documentNumber: 'INV-DUP-TEST-001',
      supplierTaxId: '0108998877',
      totalAmount: 14036000,
    };

    // Register doc1 as verified
    docRepository.addExistingDocument(doc1, 'workflow-1');

    // Upload doc2 with same invoice identifiers
    const doc2: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      documentNumber: 'INV-DUP-TEST-001',
      supplierTaxId: '0108998877',
      totalAmount: 14036000,
    };

    const existingForDoc2 = docRepository.getExistingDocuments('workflow-2');
    expect(existingForDoc2.length).toBeGreaterThan(0);

    const findings = riskEngine.evaluateDuplicates(doc2, existingForDoc2);
    const duplicate = findings.find(f => f.ruleId === 'POSSIBLE_DUPLICATE');
    expect(duplicate).toBeDefined();
    expect(duplicate?.severity).toBe('CRITICAL');

    // Self-matching check: doc1 evaluated against its own workflow ID must NOT flag itself
    const selfExisting = docRepository.getExistingDocuments('workflow-1');
    const selfFindings = riskEngine.evaluateDuplicates(doc1, selfExisting);
    const selfDuplicate = selfFindings.find(f => f.ruleId === 'POSSIBLE_DUPLICATE' && f.evidence.documentNumber === 'INV-DUP-TEST-001');
    expect(selfDuplicate).toBeUndefined();
  });

  // TEST 8: Reset Scenario C and run it again -> clean baseline, no ghost duplicates
  it('TEST 8: Resetting demo restores original seed documents and cleans ghost records', () => {
    // Add custom session document
    docRepository.addExistingDocument({
      ...SCENARIO_A_FIXTURE,
      documentNumber: 'GHOST-DOC-001',
    }, 'ghost-wf');

    expect(docRepository.getExistingDocuments().some(d => d.documentNumber === 'GHOST-DOC-001')).toBe(true);

    // Reset demo
    docRepository.clear();

    // Ghost document must be gone
    expect(docRepository.getExistingDocuments().some(d => d.documentNumber === 'GHOST-DOC-001')).toBe(false);

    // Original ABC Tech seed document must still be present for Scenario C
    expect(docRepository.getExistingDocuments().some(d => d.documentNumber === 'BG-2026-0318-ABC')).toBe(true);

    // Run Scenario C duplicate check
    const findings = riskEngine.evaluateDuplicates(SCENARIO_C_FIXTURE, docRepository.getExistingDocuments('scenario-c'));
    expect(findings.some(f => f.ruleId === 'POSSIBLE_DUPLICATE')).toBe(true);
  });

  // TEST 9: Unknown action ID produces explicit validation error on Gate 4 approval
  it('TEST 9: Unknown or stale action ID produces explicit validation error on Gate 4 approval', () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-unknown-act',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'AWAITING_HUMAN' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [
        {
          id: 'act-valid-1',
          actionType: 'SHEETS_RECORD',
          targetService: 'Google Sheets',
          title: 'Sheet',
          titleVi: 'Ghi sổ',
          payload: {},
          executionMode: 'SIMULATED',
          approvalStatus: 'PENDING',
          executionStatus: 'NOT_EXECUTED',
          payloadHash: computeDataHash({}),
          approvedVersion: 1,
        },
      ],
      verificationEvents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(() => {
      verificationService.verifyGate4(
        workflow,
        [{ id: 'act-nonexistent-999', approved: true }],
        'manager-1'
      );
    }).toThrow('không tồn tại hoặc đã bị hủy hiệu lực');
  });

  // TEST 10: Non-demo supplier document never receives ABC Tech demo email recipient
  it('TEST 10: Non-demo supplier document never inherits ABC Tech demo email address', () => {
    const realSupplierDoc: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      supplierName: 'Công ty TNHH Giải Pháp Phần Mềm Phương Nam',
      supplierTaxId: '0315998811',
      documentNumber: 'HĐ-2026-PN-888',
    };

    const realWorkflow: DocumentWorkflowState = {
      id: 'doc-real-supplier',
      filename: 'invoice-real.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 3,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'NOT_STARTED' },
      historicalMatches: [],
      riskFindings: [
        {
          id: 'risk-price-pn',
          ruleId: 'PRICE_INCREASE',
          severity: 'HIGH',
          title: 'Price increase',
          titleVi: 'Tăng giá',
          evidence: { unitDiff: 50000, potentialExposure: 1000000 },
          calculation: { formula: '', inputs: {}, result: '+15%' },
          explanation: '',
          explanationVi: '',
          suggestedAction: '',
          suggestedActionVi: '',
          reviewStatus: 'ACCEPTED',
        },
      ],
      proposedActions: [],
      verificationEvents: [],
      isDemoScenario: null, // NOT a demo scenario
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const proposals = proposalService.generateProposals(realWorkflow, realSupplierDoc);
    const emailAction = proposals.find(p => p.actionType === 'GMAIL_DRAFT');

    expect(emailAction).toBeDefined();
    // MUST NOT be kinhdoanh@abctech.vn!
    expect(emailAction?.payload.recipientEmail).toBe('');
  });

  // TEST 11: Idempotent execution of already successful action
  it('TEST 11: Executing an action that already succeeded returns existing result idempotently', async () => {
    const successfulAction = {
      id: 'act-already-success',
      actionType: 'SHEETS_RECORD' as const,
      targetService: 'Google Sheets' as const,
      title: 'Append sheet',
      titleVi: 'Ghi sổ',
      payload: { sheetName: 'SoChiTieu' },
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'SUCCESS' as const,
      executionResult: {
        externalResourceId: 'simulated-sheet-row-12345',
        mode: 'SIMULATED',
        executedAt: '2026-03-20T10:00:00Z',
        message: 'Prior success',
        messageVi: 'Đã thực thi trước đó',
      },
      payloadHash: computeDataHash({ sheetName: 'SoChiTieu' }),
      approvedVersion: 1,
    };

    const res = await executionService.executeAction(successfulAction, 1, 'user-1');
    expect(res.ok).toBe(true);
    expect(res.externalResourceId).toBe('simulated-sheet-row-12345');
    expect(res.messageVi).toContain('Đảm bảo tính lũy kế');
  });

  // TEST 12: Golden Demo Scenario A produces exactly 27.6% and 2,760,000 VND
  it('TEST 12: Scenario A produces exactly +27.6% price increase and 2,760,000 VND difference', () => {
    const matches = matchingService.matchDocument(SCENARIO_A_FIXTURE);
    const findings = riskEngine.evaluate(SCENARIO_A_FIXTURE, matches);
    const priceFinding = findings.find(f => f.ruleId === 'PRICE_INCREASE' && f.severity !== 'INFO');

    expect(priceFinding).toBeDefined();
    expect(priceFinding?.calculation.result).toBe('+27.6%');
    expect(priceFinding?.evidence.potentialExposure).toBe(2760000);
    expect(priceFinding?.evidence.unitDiff).toBe(138000);
  });

  // TEST 13: Golden Demo Scenario B produces 0% normalized price increase
  it('TEST 13: Scenario B produces 0% price increase after packaging normalization (10 vs 12 reams)', () => {
    const matches = matchingService.matchDocument(SCENARIO_B_FIXTURE);
    const findings = riskEngine.evaluate(SCENARIO_B_FIXTURE, matches);
    const normFinding = findings.find(f => f.id.startsWith('risk-pkg-norm'));

    expect(normFinding).toBeDefined();
    expect(normFinding?.calculation.result).toBe('0%');
    expect(normFinding?.severity).toBe('INFO');
  });

  // TEST 14: Execution of email action with empty recipient fails honestly
  it('TEST 14: Executing a Gmail draft with empty recipient email fails honestly', async () => {
    const emptyEmailAction = {
      id: 'act-empty-email',
      actionType: 'GMAIL_DRAFT' as const,
      targetService: 'Gmail' as const,
      title: 'Draft email',
      titleVi: 'Soạn thư',
      payload: { recipientEmail: '', subject: 'Test' },
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash({ recipientEmail: '', subject: 'Test' }),
      approvedVersion: 1,
    };

    const res = await executionService.executeAction(emptyEmailAction, 1, 'user-1');
    expect(res.ok).toBe(false);
    expect(res.messageVi).toContain('Thiếu địa chỉ email người nhận');
  });

  // TEST 15: First-time Gate 1 verification from AWAITING_HUMAN
  it('TEST 15: First-time Gate 1 verification from AWAITING_HUMAN advances gate without false invalidation', () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-first-time',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 1,
      gateStatuses: { 1: 'AWAITING_HUMAN', 2: 'NOT_STARTED', 3: 'NOT_STARTED', 4: 'NOT_STARTED' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [],
      verificationEvents: [],
      extractedData: SCENARIO_A_FIXTURE,
      verifiedData: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const res = verificationService.verifyGate1(workflow, SCENARIO_A_FIXTURE, 'auditor-1', false);
    expect(res.invalidated).toBe(false);
    expect(res.workflow.version).toBe(1);
    expect(res.workflow.gateStatuses[1]).toBe('VERIFIED');
    expect(res.workflow.currentGate).toBe(2);
    expect(res.workflow.verifiedData).toBeDefined();
    expect(res.workflow.verificationEvents).toHaveLength(1);
    expect(res.workflow.verificationEvents[0].gate).toBe(1);
  });

  // TEST 16: Gate 2 rejecting requests when Gate 1 is unverified
  it('TEST 16: Gate 2 verification rejects and throws when Gate 1 is unverified', () => {
    const unverifiedWf: DocumentWorkflowState = {
      id: 'doc-unverified-g1',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 1,
      gateStatuses: { 1: 'AWAITING_HUMAN', 2: 'NOT_STARTED', 3: 'NOT_STARTED', 4: 'NOT_STARTED' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [],
      verificationEvents: [],
      extractedData: SCENARIO_A_FIXTURE,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(() => {
      verificationService.verifyGate2(unverifiedWf, 'auditor-1');
    }).toThrow('Cổng 1 chưa được xác thực');
  });

  // TEST 17: Action approval across midnight
  it('TEST 17: Action approval across midnight preserves approved payload and approval status; modifying payload resets approval', () => {
    let mockCurrentTime = new Date('2026-03-20T23:59:50+07:00');
    const timedProposalService = new ActionProposalService(() => mockCurrentTime);

    const workflow: DocumentWorkflowState = {
      id: 'doc-midnight-test',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'AWAITING_HUMAN' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [],
      verificationEvents: [],
      verifiedData: SCENARIO_A_FIXTURE,
      createdAt: mockCurrentTime.toISOString(),
      updatedAt: mockCurrentTime.toISOString(),
    };

    // 1. Generate proposals at 23:59:50
    const proposals = timedProposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    workflow.proposedActions = proposals;
    const sheetsAction = proposals.find(p => p.actionType === 'SHEETS_RECORD')!;
    expect(sheetsAction).toBeDefined();

    // User approves in Gate 4
    sheetsAction.approvalStatus = 'APPROVED';
    sheetsAction.approvedVersion = 1;
    const initialHash = sheetsAction.payloadHash;

    // 2. Midnight passes: fast-forward clock to 00:01:10 next morning
    mockCurrentTime = new Date('2026-03-21T00:01:10+07:00');

    // Reopen and regenerate proposals next day without data change
    const nextDayProposals = timedProposalService.generateProposals(workflow, SCENARIO_A_FIXTURE);
    const nextDaySheetsAction = nextDayProposals.find(p => p.actionType === 'SHEETS_RECORD')!;

    // Must preserve APPROVED state across midnight!
    expect(nextDaySheetsAction.id).toBe(sheetsAction.id);
    expect(nextDaySheetsAction.approvalStatus).toBe('APPROVED');
    expect(nextDaySheetsAction.payloadHash).toBe(initialHash);
    expect(nextDaySheetsAction.reapprovalRequired).toBeFalsy();

    // 3. User modifies an approved business field (e.g. totalAmount changed)
    const modifiedDoc: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      totalAmount: 16000000,
    };
    workflow.proposedActions = nextDayProposals;
    const modifiedProposals = timedProposalService.generateProposals(workflow, modifiedDoc);
    const modifiedSheetsAction = modifiedProposals.find(p => p.actionType === 'SHEETS_RECORD')!;

    // Approval must reset to PENDING and require re-approval!
    expect(modifiedSheetsAction.approvalStatus).toBe('PENDING');
    expect(modifiedSheetsAction.reapprovalRequired).toBe(true);
    expect(modifiedSheetsAction.reapprovalReason).toContain('thay đổi');
  });

  // TEST 18: Stable Gate 4 action IDs and stale client submissions
  it('TEST 18: Gate 4 strictly rejects stale client action IDs and tampered payloads', async () => {
    const workflow: DocumentWorkflowState = {
      id: 'doc-stale-act',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'AWAITING_HUMAN' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [
        {
          id: 'act-valid-1',
          actionType: 'CALENDAR_REMINDER',
          targetService: 'Google Calendar',
          title: 'Remind',
          titleVi: 'Nhắc lịch',
          payload: { summary: 'Pay on time', dueDate: '2026-03-25' },
          executionMode: 'SIMULATED',
          approvalStatus: 'PENDING',
          executionStatus: 'NOT_EXECUTED',
          payloadHash: computeDataHash({ summary: 'Pay on time', dueDate: '2026-03-25' }),
          approvedVersion: 1,
        },
      ],
      verificationEvents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Stale client submission: unknown action ID
    expect(() => {
      verificationService.verifyGate4(workflow, [{ id: 'stale-id-999', approved: true }], 'manager-1');
    }).toThrow('không tồn tại hoặc đã bị hủy hiệu lực');

    // Valid approval
    verificationService.verifyGate4(workflow, [{ id: 'act-valid-1', approved: true }], 'manager-1');
    expect(workflow.proposedActions[0].approvalStatus).toBe('APPROVED');

    // Now tamper with payload without updating payloadHash
    workflow.proposedActions[0].payload.summary = 'Tampered summary!';
    const execResult = await executionService.executeAction(workflow.proposedActions[0], 1, 'user-1');
    expect(execResult.ok).toBe(false);
    expect(execResult.messageVi).toContain('đã bị thay đổi sau khi phê duyệt');
  });

  // TEST 19: Display-only line-item reordering preserves canonical hash and approvals
  it('TEST 19: Reordering line items produces identical canonical hash; changing price or quantity changes hash', () => {
    const docOriginal: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      lineItems: [
        {
          id: 'item-1',
          description: 'Sản phẩm A',
          sku: 'SKU-A',
          quantity: 10,
          unit: 'cái',
          unitPrice: 100000,
          discount: 0,
          vatRate: 10,
          lineTotal: 1000000,
        },
        {
          id: 'item-2',
          description: 'Sản phẩm B',
          sku: 'SKU-B',
          quantity: 5,
          unit: 'hộp',
          unitPrice: 200000,
          discount: 0,
          vatRate: 10,
          lineTotal: 1000000,
        },
      ],
    };

    // Reordered items [item-2, item-1]
    const docReordered: ExtractedDocumentData = {
      ...docOriginal,
      lineItems: [docOriginal.lineItems[1], docOriginal.lineItems[0]],
    };

    const hashOrig = computeCanonicalDataHash(docOriginal);
    const hashReord = computeCanonicalDataHash(docReordered);

    // Presentation-only reordering must produce EXACT same hash!
    expect(hashReord).toBe(hashOrig);

    // Verify in Gate 1: reordering does NOT invalidate downstream gates
    const workflow: DocumentWorkflowState = {
      id: 'doc-reorder-wf',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 4,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      historicalMatches: [],
      riskFindings: [],
      proposedActions: [],
      verificationEvents: [],
      verifiedData: docOriginal,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const res = verificationService.verifyGate1(workflow, docReordered, 'auditor-1', false);
    expect(res.invalidated).toBe(false);
    expect(res.workflow.version).toBe(1);
    expect(res.workflow.gateStatuses[4]).toBe('VERIFIED');

    // Modifying quantity MUST change hash and invalidate
    const docQuantityChanged: ExtractedDocumentData = {
      ...docOriginal,
      lineItems: [
        { ...docOriginal.lineItems[0], quantity: 20 },
        docOriginal.lineItems[1],
      ],
    };
    expect(computeCanonicalDataHash(docQuantityChanged)).not.toBe(hashOrig);

    // Modifying unit price MUST change hash
    const docPriceChanged: ExtractedDocumentData = {
      ...docOriginal,
      lineItems: [
        { ...docOriginal.lineItems[0], unitPrice: 150000 },
        docOriginal.lineItems[1],
      ],
    };
    expect(computeCanonicalDataHash(docPriceChanged)).not.toBe(hashOrig);
  });

  // TEST 20: Missing VAT classification vs actual arithmetic error
  it('TEST 20: Missing VAT rate produces MISSING_VAT_INFO without false AMOUNT_MISMATCH; math errors produce AMOUNT_MISMATCH', () => {
    // 1. Accurate arithmetic, but vatRate is null (missing declaration)
    const docMissingVat: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      lineItems: [
        {
          id: 'item-clean',
          description: 'Hàng hóa A',
          quantity: 10,
          unit: 'cái',
          unitPrice: 100000,
          discount: 0,
          vatRate: null, // Missing VAT rate
          lineTotal: 1000000,
        },
      ],
      subtotal: 1000000,
      vatAmount: 100000,
      totalAmount: 1100000,
    };

    const findingsVat = riskEngine.evaluateArithmetic(docMissingVat);
    // MUST NOT produce AMOUNT_MISMATCH! Arithmetic 10 * 100k = 1M, 1M + 100k = 1.1M is correct!
    expect(findingsVat.some(f => f.ruleId === 'AMOUNT_MISMATCH')).toBe(false);
    // MUST produce MISSING_VAT_INFO
    const vatFinding = findingsVat.find(f => f.ruleId === 'MISSING_VAT_INFO');
    expect(vatFinding).toBeDefined();
    expect(vatFinding?.severity).toBe('MEDIUM');
    expect(vatFinding?.titleVi).toContain('thuế suất VAT');

    // 2. Genuine math discrepancy: 10 * 100k = 1,000,000, but stated lineTotal is 900,000
    const docBadMath: ExtractedDocumentData = {
      ...docMissingVat,
      lineItems: [
        {
          ...docMissingVat.lineItems[0],
          vatRate: 10,
          lineTotal: 900000, // Arithmetic mismatch
        },
      ],
    };
    const findingsMath = riskEngine.evaluateArithmetic(docBadMath);
    expect(findingsMath.some(f => f.ruleId === 'AMOUNT_MISMATCH')).toBe(true);
  });

  // TEST 21: Year numbers and ambiguous quantities in packaging parser
  it('TEST 21: Packaging parser correctly handles bare years, multi-attribute modifiers, and ambiguous quantities', () => {
    // Bare year such as 2026 must NOT become unitsPerPackage = 2026
    const resCalendar = matchingService.parseUnitsPerPackage('Lịch để bàn 2026', 'cái');
    expect(resCalendar.unitsPerPackage).toBe(1);
    expect(resCalendar.isAmbiguous).toBe(false);

    // "Hộp 2 lớp 12 cái" -> quantity is 12 (strips "2 lớp")
    const resLayers = matchingService.parseUnitsPerPackage('Hộp 2 lớp 12 cái', 'cái');
    expect(resLayers.unitsPerPackage).toBe(12);
    expect(resLayers.isAmbiguous).toBe(false);

    // "Thùng 10 ream" and "Thùng 12 ream"
    expect(matchingService.parseUnitsPerPackage('Thùng 10 ream', 'ream').unitsPerPackage).toBe(10);
    expect(matchingService.parseUnitsPerPackage('Thùng 12 ream', 'ream').unitsPerPackage).toBe(12);

    // Conflicting quantities
    const resConflict = matchingService.parseUnitsPerPackage('Hộp 10 vỉ 50 viên', 'viên');
    expect(resConflict.isAmbiguous).toBe(true);
    expect(resConflict.ambiguityReason).toContain('nhiều số lượng');

    // Range
    const resRange = matchingService.parseUnitsPerPackage('Thùng 10-12 cái', 'cái');
    expect(resRange.isAmbiguous).toBe(true);

    // Indeterminate text
    const resVague = matchingService.parseUnitsPerPackage('Gói quà hỗn hợp không rõ số lượng', 'gói');
    expect(resVague.isAmbiguous).toBe(true);
  });

  // TEST 22: Vietnamese timezone calendar boundary
  it('TEST 22: Deadline calculations respect Asia/Ho_Chi_Minh local calendar date transitions', () => {
    const docWithDue: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      dueDate: '2026-03-25',
    };

    // 1. At 2026-03-20T16:59:00Z (In Vietnam: 2026-03-20 23:59:00 - before VN midnight)
    const engineBeforeVnMidnight = new FinancialRiskEngine(
      { timezone: 'Asia/Ho_Chi_Minh' },
      () => new Date('2026-03-20T16:59:00Z')
    );
    const findingsBefore = engineBeforeVnMidnight.evaluateDeadline(docWithDue);
    expect(findingsBefore).toHaveLength(1);
    // March 25 - March 20 = 5 days left
    expect(findingsBefore[0].evidence.daysRemaining).toBe(5);

    // 2. At 2026-03-20T17:01:00Z (In Vietnam: 2026-03-21 00:01:00 - after VN midnight)
    const engineAfterVnMidnight = new FinancialRiskEngine(
      { timezone: 'Asia/Ho_Chi_Minh' },
      () => new Date('2026-03-20T17:01:00Z')
    );
    const findingsAfter = engineAfterVnMidnight.evaluateDeadline(docWithDue);
    expect(findingsAfter).toHaveLength(1);
    // March 25 - March 21 = 4 days left
    expect(findingsAfter[0].evidence.daysRemaining).toBe(4);

    // 3. At 2026-03-21T00:00:00Z (UTC midnight, in Vietnam: 2026-03-21 07:00:00 - morning)
    const engineUtcMidnight = new FinancialRiskEngine(
      { timezone: 'Asia/Ho_Chi_Minh' },
      () => new Date('2026-03-21T00:00:00Z')
    );
    const findingsUtcMidnight = engineUtcMidnight.evaluateDeadline(docWithDue);
    expect(findingsUtcMidnight).toHaveLength(1);
    // Still March 21 in Vietnam -> 4 days left
    expect(findingsUtcMidnight[0].evidence.daysRemaining).toBe(4);
  });

  // TEST 23: Two consecutive Golden Demo sessions with complete state isolation
  it('TEST 23: Two consecutive Golden Demo sessions isolate state and leave no ghost cross-contamination', () => {
    // Session 1: Run Scenario A end-to-end
    const matchA = matchingService.matchDocument(SCENARIO_A_FIXTURE);
    const findingsA = riskEngine.evaluate(SCENARIO_A_FIXTURE, matchA, docRepository.getExistingDocuments('session-1'));
    const wf1: DocumentWorkflowState = {
      id: 'demo-session-1',
      filename: 'scenario-a.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      version: 1,
      currentGate: 1,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      extractedData: SCENARIO_A_FIXTURE,
      verifiedData: SCENARIO_A_FIXTURE,
      historicalMatches: matchA,
      riskFindings: findingsA,
      proposedActions: [],
      verificationEvents: [],
      isDemoScenario: 'SCENARIO_A',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    docRepository.save(wf1);
    docRepository.addExistingDocument(SCENARIO_A_FIXTURE, wf1.id);
    expect(docRepository.findAll()).toHaveLength(1);

    // User resets demo
    docRepository.clear();
    auditService.clear();
    expect(docRepository.findAll()).toHaveLength(0);

    // Session 2: Run Scenario B end-to-end
    const matchB = matchingService.matchDocument(SCENARIO_B_FIXTURE);
    const findingsB = riskEngine.evaluate(SCENARIO_B_FIXTURE, matchB, docRepository.getExistingDocuments('session-2'));
    const wf2: DocumentWorkflowState = {
      id: 'demo-session-2',
      filename: 'scenario-b.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      version: 1,
      currentGate: 1,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'VERIFIED' },
      extractedData: SCENARIO_B_FIXTURE,
      verifiedData: SCENARIO_B_FIXTURE,
      historicalMatches: matchB,
      riskFindings: findingsB,
      proposedActions: [],
      verificationEvents: [],
      isDemoScenario: 'SCENARIO_B',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    docRepository.save(wf2);

    // Session 2 must contain ONLY its own workflow
    expect(docRepository.findAll()).toHaveLength(1);
    expect(docRepository.findById('demo-session-1')).toBeUndefined();
    expect(docRepository.findById('demo-session-2')).toBeDefined();

    // Reset again
    docRepository.clear();
    expect(docRepository.findAll()).toHaveLength(0);
  });

  // TEST 24: Deep nested serialization stability in computeDataHash
  it('TEST 24: computeDataHash produces deterministic hashes for deeply nested objects regardless of key insertion order', () => {
    const objA = {
      z: 1,
      a: {
        nestedZ: 'hello',
        nestedA: [1, 2, { beta: 'b', alpha: 'a' }],
      },
      m: 42,
    };

    const objB = {
      m: 42,
      a: {
        nestedA: [1, 2, { alpha: 'a', beta: 'b' }],
        nestedZ: 'hello',
      },
      z: 1,
    };

    expect(computeDataHash(objA)).toBe(computeDataHash(objB));
  });

  // TEST 25: Cross-supplier matching rejection (FIX 1)
  it('TEST 25: Identical product name from different supplier tax ID never becomes an automatic price baseline', () => {
    // Competitor selling exact same product name as ABC Tech's Switch X100, but with different tax ID
    const competitorDoc: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      supplierName: 'Công ty Cổ phần Thiết Bị Viễn Thông Phương Đông',
      supplierTaxId: '0109999999', // Different Tax ID from ABC Tech (0108998877)
      documentNumber: 'HĐ-2026-PD-101',
      lineItems: [
        {
          id: 'item-pd-1',
          description: 'Thiết bị mạng Switch X100 Network Device', // Identical name to ABC Tech
          quantity: 10,
          unit: 'cái',
          unitPrice: 650000,
          discount: 0,
          vatRate: 10,
          lineTotal: 6500000,
        },
      ],
      totalAmount: 7150000,
    };

    const matches = matchingService.matchDocument(competitorDoc);
    expect(matches).toHaveLength(1);
    expect(matches[0].isMatched).toBe(false);
    expect(matches[0].manualBaseline).toBe(true);
    expect(matches[0].notes).toContain('Phát hiện sản phẩm tương tự từ nhà cung cấp khác');

    // Risk Engine evaluation must NOT calculate a price increase against ABC Tech's baseline
    const findings = riskEngine.evaluate(competitorDoc, matches);
    const priceFinding = findings.find(f => f.ruleId === 'PRICE_INCREASE' && f.severity !== 'INFO');
    expect(priceFinding).toBeUndefined();

    // Must produce INSUFFICIENT_EVIDENCE
    const insufficientFinding = findings.find(f => f.ruleId === 'INSUFFICIENT_EVIDENCE');
    expect(insufficientFinding).toBeDefined();
    expect(insufficientFinding?.explanationVi).toContain('Chưa đủ dữ liệu lịch sử');
  });

  // TEST 26: Duplicate line-item IDs resolution & unique finding IDs (FIX 3)
  it('TEST 26: Duplicate line-item IDs are safely resolved and produce unique risk finding IDs', () => {
    // Two identical items appearing on different lines with the same initial ID
    const docWithDuplicateLines: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      lineItems: [
        {
          id: 'item-dup',
          description: 'Thiết bị mạng Switch X100 Network Device',
          quantity: 10,
          unit: 'cái',
          unitPrice: 638000,
          discount: 0,
          vatRate: 10,
          lineTotal: 6380000,
        },
        {
          id: 'item-dup', // Duplicate ID!
          description: 'Thiết bị mạng Switch X100 Network Device',
          quantity: 10,
          unit: 'cái',
          unitPrice: 638000,
          discount: 0,
          vatRate: 10,
          lineTotal: 6380000,
        },
      ],
      totalAmount: 14036000,
    };

    const matches = matchingService.matchDocument(docWithDuplicateLines);
    // Both items must have unique IDs after matching
    expect(docWithDuplicateLines.lineItems[0].id).not.toBe(docWithDuplicateLines.lineItems[1].id);

    const findings = riskEngine.evaluate(docWithDuplicateLines, matches);
    // All finding IDs must be unique
    const findingIds = findings.map(f => f.id);
    const uniqueIds = new Set(findingIds);
    expect(uniqueIds.size).toBe(findingIds.length);

    // Verify Gate 3 can review finding 1 without altering finding 2
    const workflow: DocumentWorkflowState = {
      id: 'doc-dup-lines-wf',
      filename: 'invoice.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      version: 1,
      currentGate: 3,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'AWAITING_HUMAN', 4: 'NOT_STARTED' },
      historicalMatches: matches,
      riskFindings: findings,
      proposedActions: [],
      verificationEvents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const priceFindings = findings.filter(f => f.ruleId === 'PRICE_INCREASE' && f.severity !== 'INFO');
    expect(priceFindings.length).toBeGreaterThanOrEqual(2);

    // Accept finding 1, reject finding 2
    verificationService.verifyGate3(
      workflow,
      [
        { id: priceFindings[0].id, reviewStatus: 'ACCEPTED' },
        { id: priceFindings[1].id, reviewStatus: 'REJECTED', rejectionReason: 'Separate quotation exists' },
      ],
      'auditor-1'
    );

    expect(workflow.riskFindings.find(f => f.id === priceFindings[0].id)?.reviewStatus).toBe('ACCEPTED');
    expect(workflow.riskFindings.find(f => f.id === priceFindings[1].id)?.reviewStatus).toBe('REJECTED');
  });

  // TEST 27: Strict action payload hash validation (FIX 2)
  it('TEST 27: WorkspaceExecutionService strictly rejects missing, malformed, and tampered payload hashes', async () => {
    const validPayload = { sheetName: 'SoChiTieu', rowValues: ['2026-03-20', 'HD-001', 5000000] };
    const validHash = computeDataHash(validPayload);

    const baseAction = {
      id: 'act-strict-hash',
      actionType: 'SHEETS_RECORD' as const,
      targetService: 'Google Sheets' as const,
      title: 'Append row',
      titleVi: 'Ghi sổ',
      payload: validPayload,
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: validHash,
      approvedVersion: 1,
    };

    // 1. Missing payload hash
    const missingHashAction = { ...baseAction, payloadHash: undefined as any };
    const res1 = await executionService.executeAction(missingHashAction, 1, 'user-1');
    expect(res1.ok).toBe(false);
    expect(res1.messageVi).toContain('không hợp lệ hoặc bị thiếu');
    expect(missingHashAction.executionStatus).toBe('FAILED');

    // 2. Malformed non-hex hash (legacy dummy string)
    const malformedHashAction = { ...baseAction, payloadHash: 'not-a-valid-hex!' };
    const res2 = await executionService.executeAction(malformedHashAction, 1, 'user-1');
    expect(res2.ok).toBe(false);
    expect(res2.messageVi).toContain('không hợp lệ hoặc bị thiếu');

    // 3. Tampered payload
    const tamperedAction = {
      ...baseAction,
      payload: { ...validPayload, sheetName: 'TAMPERED_SHEET_NAME' },
    };
    const res3 = await executionService.executeAction(tamperedAction, 1, 'user-1');
    expect(res3.ok).toBe(false);
    expect(res3.messageVi).toContain('đã bị thay đổi sau khi phê duyệt');

    // 4. Valid hash execution succeeds
    const validAction = { ...baseAction };
    const res4 = await executionService.executeAction(validAction, 1, 'user-1');
    expect(res4.ok).toBe(true);
    expect(validAction.executionStatus).toBe('SUCCESS');
  });

  // TEST 28: Strict demo identity isolation (FIX 5)
  it('TEST 28: Real-mode document never receives demo email even if supplier tax ID matches ABC Tech', () => {
    // Real document uploaded with ABC Tech tax ID and doc number, but isDemoScenario is undefined
    const realDocMatchingIdentifiers: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      documentNumber: 'BG-2026-0318-ABC',
      supplierTaxId: '0108998877',
    };

    const realWorkflow: DocumentWorkflowState = {
      id: 'doc-real-abc-upload',
      filename: 'real-upload.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      version: 1,
      currentGate: 3,
      gateStatuses: { 1: 'VERIFIED', 2: 'VERIFIED', 3: 'VERIFIED', 4: 'NOT_STARTED' },
      historicalMatches: [],
      riskFindings: [
        {
          id: 'risk-1',
          ruleId: 'PRICE_INCREASE',
          severity: 'HIGH',
          title: 'Increase',
          titleVi: 'Tăng giá',
          evidence: { potentialExposure: 2760000, unitDiff: 138000 },
          calculation: { formula: '', inputs: {}, result: '+27.6%' },
          explanation: '',
          explanationVi: '',
          suggestedAction: '',
          suggestedActionVi: '',
          reviewStatus: 'ACCEPTED',
        },
      ],
      proposedActions: [],
      verificationEvents: [],
      isDemoScenario: undefined, // Real mode!
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const proposals = proposalService.generateProposals(realWorkflow, realDocMatchingIdentifiers);
    const emailAction = proposals.find(p => p.actionType === 'GMAIL_DRAFT');
    expect(emailAction).toBeDefined();
    // Must be empty string, NOT kinhdoanh@abctech.vn!
    expect(emailAction?.payload.recipientEmail).toBe('');
  });

  // TEST 29: Packaging regex fallback formats (FIX 4)
  it('TEST 29: parseUnitsPerPackage handles "12 ream/thùng", "Thùng 12 ream", and modifier patterns correctly', () => {
    // "12 ream/thùng"
    const p1 = matchingService.parseUnitsPerPackage('12 ream/thùng', 'ream');
    expect(p1.unitsPerPackage).toBe(12);
    expect(p1.isAmbiguous).toBe(false);

    // "Thùng 12 ream"
    const p2 = matchingService.parseUnitsPerPackage('Thùng 12 ream', 'ream');
    expect(p2.unitsPerPackage).toBe(12);
    expect(p2.isAmbiguous).toBe(false);

    // "Hộp 2 lớp 12 cái"
    const p3 = matchingService.parseUnitsPerPackage('Hộp 2 lớp 12 cái', 'cái');
    expect(p3.unitsPerPackage).toBe(12);
    expect(p3.isAmbiguous).toBe(false);

    // "Lịch để bàn 2026"
    const p4 = matchingService.parseUnitsPerPackage('Lịch để bàn 2026', 'cái');
    expect(p4.unitsPerPackage).toBe(1);
    expect(p4.isAmbiguous).toBe(false);

    // Empty string
    const p5 = matchingService.parseUnitsPerPackage('', 'cái');
    expect(p5.unitsPerPackage).toBe(1);
    expect(p5.isAmbiguous).toBe(false);

    // Multiple conflicting quantities
    const p6 = matchingService.parseUnitsPerPackage('Hộp 10 vỉ 50 viên', 'viên');
    expect(p6.isAmbiguous).toBe(true);
  });

  // TEST 30: Document registration without workflowId (FIX 6)
  it('TEST 30: Multiple distinct documents without workflow IDs are all registered without being dropped', () => {
    docRepository.clear();

    const docA: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      documentNumber: 'DOC-NO-WF-001',
      supplierTaxId: '0101111111',
      issueDate: '2026-03-01',
    };

    const docB: ExtractedDocumentData = {
      ...SCENARIO_A_FIXTURE,
      documentNumber: 'DOC-NO-WF-002',
      supplierTaxId: '0102222222',
      issueDate: '2026-03-02',
    };

    // Register docA without workflowId
    docRepository.addExistingDocument(docA);
    // Register docB without workflowId
    docRepository.addExistingDocument(docB);

    const registered = docRepository.getExistingDocuments();
    expect(registered.some(d => d.documentNumber === 'DOC-NO-WF-001')).toBe(true);
    expect(registered.some(d => d.documentNumber === 'DOC-NO-WF-002')).toBe(true);
  });

  // TEST 31: Partial action execution and recovery (FIX 7)
  it('TEST 31: Partial action execution retains valid approvals and allows recovery of failed action', async () => {
    // Action 1: Sheets record (valid -> will succeed)
    const sheetsPayload = { sheetName: 'SoChiTieu', rowValues: ['2026-03-20'] };
    const action1 = {
      id: 'act-batch-1',
      actionType: 'SHEETS_RECORD' as const,
      targetService: 'Google Sheets' as const,
      title: 'Append row',
      titleVi: 'Ghi sổ',
      payload: sheetsPayload,
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash(sheetsPayload),
      approvedVersion: 1,
    };

    // Action 2: Gmail draft with missing recipient (will fail)
    const emailPayload = { recipientEmail: '', subject: 'Price check' };
    const action2 = {
      id: 'act-batch-2',
      actionType: 'GMAIL_DRAFT' as const,
      targetService: 'Gmail' as const,
      title: 'Draft email',
      titleVi: 'Soạn thư',
      payload: emailPayload,
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash(emailPayload),
      approvedVersion: 1,
    };

    // Execute action 1 -> SUCCESS
    const res1 = await executionService.executeAction(action1, 1, 'manager-1');
    expect(res1.ok).toBe(true);
    expect(action1.executionStatus).toBe('SUCCESS');
    expect(action1.approvalStatus).toBe('APPROVED');

    // Execute action 2 -> FAILED
    const res2 = await executionService.executeAction(action2, 1, 'manager-1');
    expect(res2.ok).toBe(false);
    expect(action2.executionStatus).toBe('FAILED');
    expect(action2.approvalStatus).toBe('APPROVED'); // Approval is preserved!
    expect(action2.executionResult?.messageVi).toContain('Thiếu địa chỉ email người nhận');

    // Re-executing action 1 must be idempotent (no duplicate writes)
    const res1Again = await executionService.executeAction(action1, 1, 'manager-1');
    expect(res1Again.ok).toBe(true);
    expect(res1Again.messageVi).toContain('Đảm bảo tính lũy kế');

    // Now fix action 2's email and payloadHash
    action2.payload.recipientEmail = 'supplier@realcompany.vn';
    action2.payloadHash = computeDataHash(action2.payload);

    // Re-execute action 2 -> now SUCCESS!
    const res2Retry = await executionService.executeAction(action2, 1, 'manager-1');
    expect(res2Retry.ok).toBe(true);
    expect(action2.executionStatus).toBe('SUCCESS');
  });

  // TEST 32: Simulated actions never make external network calls
  it('TEST 32: Simulated mode produces deterministic mock resource IDs without external API calls', async () => {
    const calendarPayload = { summary: 'Hạn thanh toán', dueDate: '2026-03-25' };
    const simulatedAction = {
      id: 'act-simulated-only',
      actionType: 'CALENDAR_REMINDER' as const,
      targetService: 'Google Calendar' as const,
      title: 'Reminder',
      titleVi: 'Nhắc hẹn',
      payload: calendarPayload,
      executionMode: 'SIMULATED' as const,
      approvalStatus: 'APPROVED' as const,
      executionStatus: 'NOT_EXECUTED' as const,
      payloadHash: computeDataHash(calendarPayload),
      approvedVersion: 1,
    };

    const res = await executionService.executeAction(simulatedAction, 1, 'tester');
    expect(res.ok).toBe(true);
    expect(res.executionMode).toBe('SIMULATED');
    expect(res.externalResourceId).toMatch(/^simulated-event-act-simulated-only/);
    expect(res.messageVi).toContain('Chế độ mô phỏng an toàn');
  });
});
