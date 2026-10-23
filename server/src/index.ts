import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  ExtractedDocumentDataSchema,
  DashboardMetrics 
} from '@soichi/shared';

import { FinancialRiskEngine } from './risk-engine/FinancialRiskEngine.js';
import { HistoricalMatchingService } from './services/HistoricalMatchingService.js';
import { AuditTrailService } from './services/AuditTrailService.js';
import { HumanVerificationService } from './services/HumanVerificationService.js';
import { ActionProposalService } from './services/ActionProposalService.js';
import { WorkspaceExecutionService } from './services/WorkspaceExecutionService.js';
import { DocumentExtractionService } from './services/DocumentExtractionService.js';
import { DocumentRepository } from './repositories/DocumentRepository.js';
import { 
  SCENARIO_A_FIXTURE, 
  SCENARIO_B_FIXTURE, 
  SCENARIO_C_FIXTURE 
} from './fixtures/scenarioFixtures.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Setup directories
const uploadsDir = path.resolve(process.cwd(), 'uploads');
const fixturesDir = path.resolve(process.cwd(), 'server/fixtures');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(fixturesDir)) fs.mkdirSync(fixturesDir, { recursive: true });

// Middleware
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '20mb' }));
app.use('/uploads', express.static(uploadsDir));
app.use('/fixtures', express.static(fixturesDir));

// Multer upload config
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `${Date.now()}-${uuidv4().substring(0, 8)}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: (parseInt(process.env.UPLOAD_MAX_SIZE_MB || '10', 10)) * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận tệp định dạng PDF, JPG, hoặc PNG.'));
    }
  },
});

// Domain Services
const auditService = new AuditTrailService();
const riskEngine = new FinancialRiskEngine();
const matchingService = new HistoricalMatchingService();
const verificationService = new HumanVerificationService(auditService);
const proposalService = new ActionProposalService();
const executionService = new WorkspaceExecutionService(auditService);
const extractionService = new DocumentExtractionService();
const docRepository = new DocumentRepository();

// =========================================================================
// API ROUTES
// =========================================================================

// 1. Health & Integration Status
app.get('/api/health', (_req: Request, res: Response) => {
  const geminiConfigured = extractionService.isApiKeyConfigured();
  const firebaseConfigured = Boolean(process.env.FIREBASE_PROJECT_ID);
  const workspaceConfigured = Boolean(process.env.GOOGLE_CLIENT_ID);

  res.json({
    status: 'ok',
    version: '1.0.0',
    model: extractionService.getModelName(),
    integrations: {
      gemini: {
        configured: geminiConfigured,
        status: geminiConfigured ? 'CONNECTED' : 'NOT_CONFIGURED',
        noteVi: geminiConfigured ? 'Sẵn sàng phân tích Multimodal trực tiếp' : 'Dùng chế độ Sample Replay cho Golden Demo',
      },
      firebase: {
        configured: firebaseConfigured,
        status: firebaseConfigured ? 'CONNECTED' : 'LOCAL_DEMO_STORE',
        noteVi: firebaseConfigured ? 'Đã kết nối Firestore' : 'Lưu trữ cục bộ an toàn, không phát sinh chi phí',
      },
      googleWorkspace: {
        configured: workspaceConfigured,
        status: workspaceConfigured ? 'OAUTH_READY' : 'SIMULATED_MODE',
        noteVi: workspaceConfigured ? 'Đã cấu hình Client ID' : 'Mô phỏng an toàn (Gmail Draft, Sheets, Calendar)',
      },
    },
  });
});

// 2. Dashboard KPIs
app.get('/api/dashboard', (_req: Request, res: Response) => {
  const allDocs = docRepository.findAll();
  
  let awaitingVerification = 0;
  let riskFindingsCount = 0;
  let pendingApprovals = 0;
  let potentialExposureVnd = 0;
  let completedActions = 0;

  for (const doc of allDocs) {
    if (doc.currentGate <= 2 && doc.gateStatuses[1] !== 'VERIFIED') {
      awaitingVerification += 1;
    }
    const criticalOrHigh = doc.riskFindings.filter(f => f.severity === 'CRITICAL' || f.severity === 'HIGH');
    riskFindingsCount += criticalOrHigh.length;

    for (const action of doc.proposedActions) {
      if (action.approvalStatus === 'PENDING') pendingApprovals += 1;
      if (action.executionStatus === 'SUCCESS') completedActions += 1;
    }

    for (const finding of doc.riskFindings) {
      if (finding.ruleId === 'PRICE_INCREASE' && finding.evidence.potentialExposure) {
        potentialExposureVnd += Number(finding.evidence.potentialExposure);
      }
    }
  }

  const metrics: DashboardMetrics = {
    totalDocuments: allDocs.length,
    awaitingVerification,
    riskFindingsCount,
    pendingApprovals,
    potentialExposureVnd,
    completedActions,
    isDemoMode: true,
  };

  res.json(metrics);
});

// 3. Document Upload
app.post('/api/documents/upload', upload.single('file'), (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Không tìm thấy tệp tải lên.' });
  }

  const docId = `doc-${uuidv4().substring(0, 8)}`;
  const workflow: DocumentWorkflowState = {
    id: docId,
    filename: req.file.originalname,
    fileUrl: `/uploads/${req.file.filename}`,
    mimeType: req.file.mimetype,
    fileSize: req.file.size,
    version: 1,
    currentGate: 1,
    gateStatuses: {
      1: 'PROCESSING',
      2: 'NOT_STARTED',
      3: 'NOT_STARTED',
      4: 'NOT_STARTED',
    },
    historicalMatches: [],
    riskFindings: [],
    proposedActions: [],
    verificationEvents: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  docRepository.save(workflow);

  auditService.record({
    actor: 'user',
    action: 'DOCUMENT_UPLOADED',
    actionVi: `Tải lên chứng từ "${req.file.originalname}" (${(req.file.size / 1024).toFixed(1)} KB)`,
    entityType: 'Document',
    entityId: docId,
    documentVersion: 1,
    status: 'SUCCESS',
    details: { filename: req.file.originalname, size: req.file.size, mimeType: req.file.mimetype },
  });

  res.json(workflow);
});

// 4. Trigger Extraction (Live Gemini vs Sample Replay)
app.post('/api/documents/:id/extract', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { mode = 'REPLAY', scenarioType } = req.body;

  const workflow = docRepository.findById(id);
  if (!workflow) {
    return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });
  }

  auditService.record({
    actor: 'system',
    action: 'EXTRACTION_STARTED',
    actionVi: `Bắt đầu trích xuất AI (${mode === 'LIVE' ? 'Gemini 2.5 Flash' : 'Sample Replay'})`,
    entityType: 'Document',
    entityId: id,
    documentVersion: workflow.version,
    status: 'INFO',
    details: { mode, scenarioType },
  });

  try {
    let extracted: ExtractedDocumentData;

    if (mode === 'LIVE' && extractionService.isApiKeyConfigured()) {
      const localFilePath = path.join(process.cwd(), workflow.fileUrl || '');
      extracted = await extractionService.extractFromDocument({
        mimeType: workflow.mimeType,
        filePath: fs.existsSync(localFilePath) ? localFilePath : undefined,
      });
    } else {
      // Replay mode or fallback to appropriate scenario fixture
      if (scenarioType === 'SCENARIO_B' || workflow.filename.toLowerCase().includes('packaging')) {
        extracted = SCENARIO_B_FIXTURE;
      } else if (scenarioType === 'SCENARIO_C' || workflow.filename.toLowerCase().includes('duplicate')) {
        extracted = SCENARIO_C_FIXTURE;
      } else {
        extracted = SCENARIO_A_FIXTURE;
      }
    }

    workflow.extractedData = extracted;
    workflow.verifiedData = extracted;
    workflow.gateStatuses[1] = 'AWAITING_HUMAN'; // Needs Gate 1 human verification

    // Run historical baseline matching
    const matches = matchingService.matchDocument(extracted);
    workflow.historicalMatches = matches;

    // Run preliminary risk calculations
    const findings = riskEngine.evaluate(extracted, matches, docRepository.getExistingDocuments());
    workflow.riskFindings = findings;

    docRepository.save(workflow);

    auditService.record({
      actor: 'system',
      action: 'EXTRACTION_COMPLETED',
      actionVi: `Trích xuất hoàn tất: ${extracted.supplierName} - Số ${extracted.documentNumber} (${extracted.totalAmount.toLocaleString('vi-VN')} VND)`,
      entityType: 'Document',
      entityId: id,
      documentVersion: workflow.version,
      status: 'SUCCESS',
      details: { supplier: extracted.supplierName, totalAmount: extracted.totalAmount },
    });

    res.json(workflow);
  } catch (err: any) {
    workflow.gateStatuses[1] = 'FAILED';
    docRepository.save(workflow);

    auditService.record({
      actor: 'system',
      action: 'EXTRACTION_FAILED',
      actionVi: `Lỗi trích xuất: ${err.message}`,
      entityType: 'Document',
      entityId: id,
      documentVersion: workflow.version,
      status: 'ERROR',
      details: { error: err.message },
    });

    res.status(500).json({ error: err.message });
  }
});

// 5. Golden Demo Scenarios Launcher (One-Click)
app.post('/api/demo/scenario/:type', (_req: Request, res: Response) => {
  const { type } = _req.params; // SCENARIO_A | SCENARIO_B | SCENARIO_C

  let fixture: ExtractedDocumentData;
  let filename: string;
  let fileUrl: string;

  if (type === 'SCENARIO_B') {
    fixture = SCENARIO_B_FIXTURE;
    filename = 'scenario-b-packaging-norm.pdf';
    fileUrl = '/fixtures/scenario-b-packaging-norm.pdf';
  } else if (type === 'SCENARIO_C') {
    fixture = SCENARIO_C_FIXTURE;
    filename = 'scenario-c-duplicate-invoice.pdf';
    fileUrl = '/fixtures/scenario-c-duplicate-invoice.pdf';
  } else {
    fixture = SCENARIO_A_FIXTURE;
    filename = 'scenario-a-abc-tech.pdf';
    fileUrl = '/fixtures/scenario-a-abc-tech.pdf';
  }

  const docId = `demo-${type.toLowerCase()}-${Date.now().toString(36)}`;
  const matches = matchingService.matchDocument(fixture);
  const findings = riskEngine.evaluate(fixture, matches, docRepository.getExistingDocuments());

  const workflow: DocumentWorkflowState = {
    id: docId,
    filename,
    fileUrl,
    mimeType: 'application/pdf',
    fileSize: 2158,
    version: 1,
    currentGate: 1,
    gateStatuses: {
      1: 'AWAITING_HUMAN',
      2: 'NOT_STARTED',
      3: 'NOT_STARTED',
      4: 'NOT_STARTED',
    },
    extractedData: fixture,
    verifiedData: fixture,
    historicalMatches: matches,
    riskFindings: findings,
    proposedActions: [],
    verificationEvents: [],
    isDemoScenario: type as any,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  docRepository.save(workflow);

  auditService.record({
    actor: 'demo-user',
    action: 'DEMO_SCENARIO_LOADED',
    actionVi: `Kích hoạt kịch bản mẫu: ${type} ("${filename}")`,
    entityType: 'Document',
    entityId: docId,
    documentVersion: 1,
    status: 'INFO',
    details: { scenario: type, filename },
  });

  res.json(workflow);
});

// 6. Reset Demo State
app.post('/api/demo/reset', (_req: Request, res: Response) => {
  docRepository.clear();
  auditService.clear();

  auditService.record({
    actor: 'demo-user',
    action: 'DEMO_RESET',
    actionVi: 'Khởi tạo lại toàn bộ dữ liệu kiểm thử (Reset Demo)',
    entityType: 'System',
    entityId: 'soichi-core',
    documentVersion: 1,
    status: 'INFO',
    details: { timestamp: new Date().toISOString() },
  });

  res.json({ ok: true, message: 'Demo environment reset successfully.' });
});

// 7. Get All Documents
app.get('/api/documents', (_req: Request, res: Response) => {
  res.json(docRepository.findAll());
});

// 8. Get Single Document State
app.get('/api/documents/:id', (req: Request, res: Response) => {
  const workflow = docRepository.findById(req.params.id);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });
  res.json(workflow);
});

// 9. GATE 1 Verification / Correction
app.post('/api/documents/:id/gate1/verify', (req: Request, res: Response) => {
  const { id } = req.params;
  const { updatedData, isEdited = false, actor = 'auditor' } = req.body;

  const workflow = docRepository.findById(id);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    const validatedData = ExtractedDocumentDataSchema.parse(updatedData);

    const { workflow: updatedWorkflow, invalidated } = verificationService.verifyGate1(
      workflow,
      validatedData,
      actor,
      isEdited
    );

    // Re-run matching and risk engine based on verified data
    const matches = matchingService.matchDocument(validatedData);
    updatedWorkflow.historicalMatches = matches;
    updatedWorkflow.riskFindings = riskEngine.evaluate(
      validatedData,
      matches,
      docRepository.getExistingDocuments()
    );

    docRepository.save(updatedWorkflow);
    res.json({ workflow: updatedWorkflow, invalidated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 10. GATE 2 Historical Comparison Verification
app.post('/api/documents/:id/gate2/verify', (req: Request, res: Response) => {
  const { id } = req.params;
  const { matches, actor = 'auditor', notes } = req.body;

  const workflow = docRepository.findById(id);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    if (matches && Array.isArray(matches)) {
      workflow.historicalMatches = matches;
    }

    const updated = verificationService.verifyGate2(workflow, actor, notes);

    // Re-evaluate risk engine with confirmed matches
    if (updated.verifiedData) {
      updated.riskFindings = riskEngine.evaluate(
        updated.verifiedData,
        updated.historicalMatches,
        docRepository.getExistingDocuments()
      );
    }

    docRepository.save(updated);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 11. GATE 3 Risk Findings Review
app.post('/api/documents/:id/gate3/verify', (req: Request, res: Response) => {
  const { id } = req.params;
  const { reviews, actor = 'auditor' } = req.body;

  const workflow = docRepository.findById(id);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    const updated = verificationService.verifyGate3(workflow, reviews || [], actor);

    // Generate actionable proposals for accepted risk findings
    if (updated.verifiedData) {
      const proposals = proposalService.generateProposals(updated, updated.verifiedData);
      updated.proposedActions = proposals;
    }

    docRepository.save(updated);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 12. GATE 4 Action Approval
app.post('/api/documents/:id/gate4/approve', (req: Request, res: Response) => {
  const { id } = req.params;
  const { approvals, actor = 'manager' } = req.body;

  const workflow = docRepository.findById(id);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    const updated = verificationService.verifyGate4(workflow, approvals || [], actor);
    docRepository.save(updated);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 13. Execute Approved Action
app.post('/api/documents/:id/actions/:actionId/execute', async (req: Request, res: Response) => {
  const { id, actionId } = req.params;
  const { actor = 'operator', liveTokens } = req.body;

  const workflow = docRepository.findById(id);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  const action = workflow.proposedActions.find(a => a.id === actionId);
  if (!action) return res.status(404).json({ error: 'Không tìm thấy hành động.' });

  const result = await executionService.executeAction(action, workflow.version, actor, liveTokens);
  docRepository.save(workflow);

  res.json(result);
});

// 14. Audit Logs
app.get('/api/audit-logs', (req: Request, res: Response) => {
  const { docId } = req.query;
  if (docId && typeof docId === 'string') {
    return res.json(auditService.getLogsForDocument(docId));
  }
  res.json(auditService.getLogs());
});

// Centralized error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({
    error: err.message || 'Internal Server Error',
    timestamp: new Date().toISOString(),
  });
});

// Production static file serving for single-container deployment (Cloud Run)
const clientDistDir = path.resolve(process.cwd(), 'client/dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/fixtures')) {
      return next();
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[SOICHI SERVER] Running at http://localhost:${PORT}`);
  console.log(`[SOICHI SERVER] Client Origin: ${CLIENT_ORIGIN}`);
});
