import express, { Request, Response, NextFunction } from 'express';
import { payguardRouter } from './payguard/router.js';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  ExtractedDocumentDataSchema,
  DashboardMetrics 
} from '@soichi/shared';
import { google } from 'googleapis';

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
app.set('trust proxy', 1); // Respect Render / reverse proxy X-Forwarded-For headers
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Setup directories
const uploadsDir = path.resolve(process.cwd(), 'uploads');
const fixturesDir = path.resolve(process.cwd(), 'server/fixtures');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(fixturesDir)) fs.mkdirSync(fixturesDir, { recursive: true });

// Domain Services
const auditService = new AuditTrailService();
const riskEngine = new FinancialRiskEngine();
const matchingService = new HistoricalMatchingService();
const verificationService = new HumanVerificationService(auditService);
const proposalService = new ActionProposalService();
const executionService = new WorkspaceExecutionService(auditService);
const extractionService = new DocumentExtractionService();
const docRepository = new DocumentRepository();

// Rate Limiting & Demo Protection stores
interface RateLimitBucket {
  count: number;
  resetAt: number;
}
interface HourlyQuotaBucket {
  count: number;
  resetAt: number;
}

const apiSessionRateLimits = new Map<string, RateLimitBucket>();
const apiIpRateLimits = new Map<string, RateLimitBucket>();
const liveExtractionSessionQuotas = new Map<string, number>();
const liveExtractionIpQuotas = new Map<string, HourlyQuotaBucket>();

const MAX_REQUESTS_PER_MINUTE_PER_SESSION = 120;
const MAX_REQUESTS_PER_MINUTE_PER_IP = 180;
const MAX_LIVE_EXTRACTIONS_PER_SESSION = 10;
const MAX_LIVE_EXTRACTIONS_PER_IP_HOURLY = 15;
const MAX_SYSTEM_LIVE_EXTRACTIONS_HOURLY = 60;
const MAX_CONCURRENT_LIVE_EXTRACTIONS = 3;

let systemLiveExtractionsHourly: HourlyQuotaBucket = {
  count: 0,
  resetAt: Date.now() + 60 * 60 * 1000,
};
let currentLiveExtractionsCount = 0;

// Periodic cleanup of abandoned demo sessions & expired rate limit entries (every 30 minutes)
setInterval(() => {
  const cleaned = docRepository.cleanupAbandonedSessions(2 * 60 * 60 * 1000);
  const now = Date.now();
  for (const [key, b] of apiSessionRateLimits.entries()) {
    if (now > b.resetAt) apiSessionRateLimits.delete(key);
  }
  for (const [key, b] of apiIpRateLimits.entries()) {
    if (now > b.resetAt) apiIpRateLimits.delete(key);
  }
  for (const [key, q] of liveExtractionIpQuotas.entries()) {
    if (now > q.resetAt) liveExtractionIpQuotas.delete(key);
  }
  if (cleaned > 0) {
    console.log(`[CLEANUP] Purged ${cleaned} abandoned demo sessions and expired rate limit buckets.`);
  }
}, 30 * 60 * 1000).unref();

// Validates session ID format: strictly alphanumeric, hyphen or underscore, 8 to 128 characters
export function isValidSessionId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(id.trim());
}

// Client IP resolver helper
export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

// Session resolution and security middleware
function getSessionId(req: Request): string {
  return (req as any).sessionId;
}

function sessionSecurityMiddleware(req: Request, res: Response, next: NextFunction) {
  // Static assets and health check bypass session validation
  if (req.path.startsWith('/assets') || req.path === '/api/health' || req.path.startsWith('/fixtures')) {
    return next();
  }

  const rawHeader = req.headers['x-session-id'];
  let sessionId: string | undefined;

  if (rawHeader !== undefined) {
    if (typeof rawHeader !== 'string' || !isValidSessionId(rawHeader)) {
      return res.status(400).json({
        error: 'Mã phiên làm việc (x-session-id) không hợp lệ. Yêu cầu token an toàn từ 8 đến 128 ký tự (chữ cái, số, gạch nối, gạch dưới).',
        code: 'INVALID_SESSION_ID',
        timestamp: new Date().toISOString(),
      });
    }
    sessionId = rawHeader.trim();
  } else if (req.headers.cookie) {
    const cookies = req.headers.cookie.split(';').map((c) => c.trim());
    const sessCookie = cookies.find((c) => c.startsWith('soichi_session='));
    if (sessCookie) {
      const val = decodeURIComponent(sessCookie.split('=')[1]);
      if (isValidSessionId(val)) {
        sessionId = val;
      }
    }
  }

  if (!sessionId) {
    // Missing session ID: DO NOT fallback to a shared session.
    // Issue a cryptographically unpredictable session ID for this isolated request/session.
    sessionId = `sess_${crypto.randomUUID().replace(/-/g, '')}`;
  }

  // Attach resolved session ID to request and response
  (req as any).sessionId = sessionId;
  res.setHeader('x-session-id', sessionId);
  res.cookie('soichi_session', sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  });
  docRepository.touchSession(sessionId);

  // Apply per-session rate limiting (120 req / minute)
  const now = Date.now();
  let sessionBucket = apiSessionRateLimits.get(sessionId);
  if (!sessionBucket || now > sessionBucket.resetAt) {
    sessionBucket = { count: 1, resetAt: now + 60000 };
    apiSessionRateLimits.set(sessionId, sessionBucket);
  } else {
    sessionBucket.count++;
    if (sessionBucket.count > MAX_REQUESTS_PER_MINUTE_PER_SESSION) {
      return res.status(429).json({
        error: 'Tần suất gửi yêu cầu quá nhanh từ phiên này. Vui lòng chờ ít giây trước khi thử lại.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterMs: Math.max(0, sessionBucket.resetAt - now),
      });
    }
  }

  // Apply per-IP rate limiting (180 req / minute across sessions to prevent rotation abuse)
  const clientIp = getClientIp(req);
  let ipBucket = apiIpRateLimits.get(clientIp);
  if (!ipBucket || now > ipBucket.resetAt) {
    ipBucket = { count: 1, resetAt: now + 60000 };
    apiIpRateLimits.set(clientIp, ipBucket);
  } else {
    ipBucket.count++;
    if (ipBucket.count > MAX_REQUESTS_PER_MINUTE_PER_IP) {
      return res.status(429).json({
        error: 'Tần suất gửi yêu cầu quá nhanh từ địa chỉ IP này. Vui lòng chờ ít giây trước khi thử lại.',
        code: 'IP_RATE_LIMIT_EXCEEDED',
        retryAfterMs: Math.max(0, ipBucket.resetAt - now),
      });
    }
  }

  next();
}

// Global Middleware
app.use((req, res, next) => {
  if (process.env.PAYGUARD_ONLY !== '1') return next();
  if ((req.path === '/' || req.path === '/payguard/') && req.method === 'GET') return res.redirect('/payguard');
  if (req.path === '/payguard' || req.path.startsWith('/assets/') || req.path.startsWith('/api/payguard/')) return next();
  return res.sendStatus(404);
});
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '20mb' }));
app.use('/uploads', express.static(uploadsDir, { dotfiles: 'ignore', index: false }));
app.use('/fixtures', express.static(fixturesDir, { dotfiles: 'ignore', index: false }));
app.use(sessionSecurityMiddleware);
app.use("/api/payguard", payguardRouter());

// Multer upload config
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `${Date.now()}-${uuidv4()}${ext}`;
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

// =========================================================================
// API ROUTES
// =========================================================================

// 1. Health & Integration Status
app.get('/api/health', (_req: Request, res: Response) => {
  const geminiConfigured = extractionService.isApiKeyConfigured();
  const firebaseConfigured = docRepository.isFirestoreConnected() || Boolean(process.env.FIREBASE_PROJECT_ID);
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
        status: docRepository.isFirestoreConnected() ? 'CONNECTED' : 'LOCAL_DEMO_STORE',
        noteVi: docRepository.isFirestoreConnected() 
          ? 'Đã kết nối Firestore Cloud Database' 
          : 'Lưu trữ cục bộ an toàn, không phát sinh chi phí',
      },
      googleWorkspace: {
        configured: workspaceConfigured,
        status: workspaceConfigured ? 'OAUTH_READY' : 'SIMULATED_MODE',
        noteVi: workspaceConfigured ? 'Đã cấu hình Google Client ID (OAuth 2.0 Sẵn sàng)' : 'Mô phỏng an toàn (Gmail Draft, Sheets, Calendar)',
        features: {
          gmailApi: 'LIVE_READY',
          sheetsApi: 'LIVE_READY',
          calendarApi: 'LIVE_READY',
          oauth2Gis: 'READY',
        },
      },
    },
  });
});

// 1.1 Google Identity Services & OAuth 2.0 Auth URL
app.get('/api/auth/google/url', (_req: Request, res: Response) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${CLIENT_ORIGIN}/integrations`;

  if (!clientId || !clientSecret) {
    return res.status(200).json({
      configured: false,
      message: 'Google Client ID / Secret chưa được cấu hình trong .env. Có thể nhập Access Token trực tiếp hoặc dùng chế độ mô phỏng.',
    });
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  const scopes = [
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/calendar.events',
    'openid',
    'email',
    'profile',
  ];

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes,
  });

  res.json({ configured: true, authUrl });
});

// 1.2 Google OAuth Callback
app.get('/api/auth/google/callback', async (req: Request, res: Response) => {
  const code = req.query.code as string;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `http://localhost:${PORT}/api/auth/google/callback`;

  if (!code || !clientId || !clientSecret) {
    return res.redirect(`${CLIENT_ORIGIN}/integrations?oauth_error=missing_credentials_or_code`);
  }

  try {
    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    const { tokens } = await oauth2Client.getToken(code);
    const targetUrl = new URL(`${CLIENT_ORIGIN}/integrations`);
    targetUrl.searchParams.set('oauth_success', 'true');
    targetUrl.searchParams.set('access_token', tokens.access_token || '');
    if (tokens.refresh_token) {
      targetUrl.searchParams.set('refresh_token', tokens.refresh_token);
    }
    res.redirect(targetUrl.toString());
  } catch (err: any) {
    res.redirect(`${CLIENT_ORIGIN}/integrations?oauth_error=${encodeURIComponent(err.message)}`);
  }
});

// 1.3 Exchange or Validate Token from Google Identity Services
app.post('/api/auth/google/token', async (req: Request, res: Response) => {
  const { code, token } = req.body;
  if (token) {
    return res.json({ ok: true, accessToken: token });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${CLIENT_ORIGIN}/integrations`;

  if (!clientId || !clientSecret) {
    return res.status(400).json({ error: 'Chưa cấu hình Google Client ID / Secret trong .env' });
  }

  try {
    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    const { tokens } = await oauth2Client.getToken(code);
    res.json({ ok: true, accessToken: tokens.access_token, refreshToken: tokens.refresh_token });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Dashboard KPIs
app.get('/api/dashboard', (req: Request, res: Response) => {
  const sessionId = getSessionId(req);
  const allDocs = docRepository.findAll(sessionId);
  
  let awaitingVerification = 0;
  let riskFindingsCount = 0;
  let pendingApprovals = 0;
  let potentialExposureVnd = 0;
  let completedActions = 0;

  const spendingMap = new Map<string, number>();
  let critCount = 0;
  let highCount = 0;
  let medCount = 0;
  let infoCount = 0;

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
      if (finding.severity === 'CRITICAL') critCount++;
      else if (finding.severity === 'HIGH') highCount++;
      else if (finding.severity === 'MEDIUM') medCount++;
      else if (finding.severity === 'INFO') infoCount++;
    }

    const data = doc.verifiedData || doc.extractedData;
    if (data) {
      const category = data.supplierName || 'Khác';
      spendingMap.set(category, (spendingMap.get(category) || 0) + (data.totalAmount || 0));
    }
  }

  const spendingColors = ['#0D9488', '#0F172A', '#F59E0B', '#3B82F6', '#64748B'];
  const spendingByCategory = Array.from(spendingMap.entries()).map(([name, value], idx) => ({
    name,
    value,
    color: spendingColors[idx % spendingColors.length],
  }));

  const riskDistribution = [
    { name: 'Nghiêm trọng (Critical)', count: critCount, color: '#EF4444' },
    { name: 'Cao (High)', count: highCount, color: '#F59E0B' },
    { name: 'Trung bình (Medium)', count: medCount, color: '#3B82F6' },
    { name: 'Bình thường (Info)', count: infoCount, color: '#10B981' },
  ];

  const metrics: DashboardMetrics = {
    totalDocuments: allDocs.length,
    awaitingVerification,
    riskFindingsCount,
    pendingApprovals,
    potentialExposureVnd,
    completedActions,
    isDemoMode: true,
    spendingByCategory,
    riskDistribution,
  };

  res.json(metrics);
});

// 3. Document Upload
app.post('/api/documents/upload', upload.single('file'), (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Không tìm thấy tệp tải lên.' });
  }

  const sessionId = getSessionId(req);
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
    sessionId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  docRepository.save(workflow, sessionId);

  auditService.record({
    actor: 'user',
    action: 'DOCUMENT_UPLOADED',
    actionVi: `Tải lên chứng từ "${req.file.originalname}" (${(req.file.size / 1024).toFixed(1)} KB)`,
    entityType: 'Document',
    entityId: docId,
    documentVersion: 1,
    status: 'SUCCESS',
    details: { filename: req.file.originalname, size: req.file.size, mimeType: req.file.mimetype },
    sessionId,
  });

  res.json(workflow);
});

// Active in-flight extraction locks to prevent concurrent race conditions
const activeExtractions = new Set<string>();

// 4. Trigger Extraction (Live Gemini vs Sample Replay)
app.post('/api/documents/:id/extract', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { mode = 'REPLAY', scenarioType } = req.body;
  const sessionId = getSessionId(req);

  // FIX 3: Backend protection against concurrent extraction requests for the same workflow
  if (activeExtractions.has(id)) {
    return res.status(409).json({
      error: 'Quá trình trích xuất đang được thực hiện cho chứng từ này. Vui lòng chờ.',
      code: 'CONCURRENT_EXTRACTION',
    });
  }

  const workflow = docRepository.findById(id, sessionId);
  if (!workflow) {
    return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });
  }

  // Prevent extraction from clobbering an already verified document
  if (workflow.gateStatuses[1] === 'VERIFIED' || workflow.currentGate > 1) {
    return res.status(400).json({
      error: 'Chứng từ đã được xác thực ở Cổng 1. Không thể trích xuất lại đè lên dữ liệu đã xác thực.',
      code: 'ALREADY_VERIFIED',
    });
  }

  // Phase 3: Multi-tier Quota and concurrency limits for live Gemini mode
  if (mode === 'LIVE') {
    const clientIp = getClientIp(req);
    const now = Date.now();

    // Tier 1: Per-Session Quota Check
    const sessionQuotaUsed = liveExtractionSessionQuotas.get(sessionId) || 0;
    if (sessionQuotaUsed >= MAX_LIVE_EXTRACTIONS_PER_SESSION) {
      return res.status(429).json({
        error: `Đã đạt giới hạn tối đa ${MAX_LIVE_EXTRACTIONS_PER_SESSION} lượt trích xuất Gemini trực tiếp cho phiên này. Bạn có thể tiếp tục sử dụng chế độ "Sample Replay" để trải nghiệm đầy đủ quy trình Golden Demo.`,
        code: 'EXTRACTION_QUOTA_EXCEEDED',
        fallbackMode: 'REPLAY',
      });
    }

    // Tier 2: Per-IP Hourly Quota Check (Prevents quota exhaustion via session rotation)
    let ipQuota = liveExtractionIpQuotas.get(clientIp);
    if (!ipQuota || now > ipQuota.resetAt) {
      ipQuota = { count: 0, resetAt: now + 60 * 60 * 1000 };
      liveExtractionIpQuotas.set(clientIp, ipQuota);
    }
    if (ipQuota.count >= MAX_LIVE_EXTRACTIONS_PER_IP_HOURLY) {
      return res.status(429).json({
        error: `Địa chỉ IP đã đạt giới hạn tối đa ${MAX_LIVE_EXTRACTIONS_PER_IP_HOURLY} lượt gọi Gemini trực tiếp mỗi giờ để bảo vệ hạ tầng demo. Vui lòng chuyển sang chế độ "Sample Replay" để tiếp tục trải nghiệm không gián đoạn.`,
        code: 'IP_AI_QUOTA_EXHAUSTED',
        fallbackMode: 'REPLAY',
      });
    }

    // Tier 3: System-wide Hourly Quota Check (Prevents global API quota drainage)
    if (now > systemLiveExtractionsHourly.resetAt) {
      systemLiveExtractionsHourly = { count: 0, resetAt: now + 60 * 60 * 1000 };
    }
    if (systemLiveExtractionsHourly.count >= MAX_SYSTEM_LIVE_EXTRACTIONS_HOURLY) {
      return res.status(429).json({
        error: 'Hệ thống đã đạt giới hạn hạn ngạch Gemini toàn hệ thống cho giờ này. Vui lòng trải nghiệm quy trình thẩm tra bằng chế độ "Sample Replay".',
        code: 'SYSTEM_AI_QUOTA_EXHAUSTED',
        fallbackMode: 'REPLAY',
      });
    }

    // Tier 4: Global Concurrency Check
    if (currentLiveExtractionsCount >= MAX_CONCURRENT_LIVE_EXTRACTIONS) {
      return res.status(503).json({
        error: 'Hệ thống đang xử lý tối đa số lượng trích xuất AI đồng thời. Vui lòng thử lại sau vài giây hoặc chọn chế độ Sample Replay.',
        code: 'CONCURRENT_EXTRACTION_LIMIT',
        fallbackMode: 'REPLAY',
      });
    }

    currentLiveExtractionsCount++;
    liveExtractionSessionQuotas.set(sessionId, sessionQuotaUsed + 1);
    ipQuota.count++;
    systemLiveExtractionsHourly.count++;
  }

  activeExtractions.add(id);

  auditService.record({
    actor: 'system',
    action: 'EXTRACTION_STARTED',
    actionVi: `Bắt đầu trích xuất AI (${mode === 'LIVE' ? 'Gemini 3.5 Flash' : 'Sample Replay'})`,
    entityType: 'Document',
    entityId: id,
    documentVersion: workflow.version,
    status: 'INFO',
    details: { mode, scenarioType },
    sessionId,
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

    // Version conflict guard: ensure state wasn't updated to newer version while extraction was in-flight
    const currentWf = docRepository.findById(id, sessionId);
    if (!currentWf) {
      return res.status(404).json({ error: 'Chứng từ đã bị xóa trong quá trình trích xuất.' });
    }
    if (currentWf.version > workflow.version || currentWf.gateStatuses[1] === 'VERIFIED') {
      return res.status(409).json({
        error: 'Chứng từ đã được cập nhật phiên bản mới hoặc đã xác thực trong khi trích xuất.',
        code: 'VERSION_CONFLICT',
      });
    }

    workflow.extractedData = extracted;
    workflow.verifiedData = extracted;
    workflow.gateStatuses[1] = 'AWAITING_HUMAN'; // Needs Gate 1 human verification

    // Run historical baseline matching
    const matches = matchingService.matchDocument(extracted);
    workflow.historicalMatches = matches;

    // Run preliminary risk calculations (exclude self from duplicate check)
    const findings = riskEngine.evaluate(extracted, matches, docRepository.getExistingDocuments(id, sessionId));
    workflow.riskFindings = findings;

    docRepository.save(workflow, sessionId);

    auditService.record({
      actor: 'system',
      action: 'EXTRACTION_COMPLETED',
      actionVi: `Trích xuất hoàn tất: ${extracted.supplierName} - Số ${extracted.documentNumber} (${extracted.totalAmount.toLocaleString('vi-VN')} VND)`,
      entityType: 'Document',
      entityId: id,
      documentVersion: workflow.version,
      status: 'SUCCESS',
      details: { supplier: extracted.supplierName, totalAmount: extracted.totalAmount },
      sessionId,
    });

    res.json(workflow);
  } catch (err: any) {
    workflow.gateStatuses[1] = 'FAILED';
    docRepository.save(workflow, sessionId);

    auditService.record({
      actor: 'system',
      action: 'EXTRACTION_FAILED',
      actionVi: `Lỗi trích xuất: ${err.message}`,
      entityType: 'Document',
      entityId: id,
      documentVersion: workflow.version,
      status: 'ERROR',
      details: { error: err.message },
      sessionId,
    });

    const isQuotaErr = err.message?.includes('Resource Exhausted') || 
                       err.message?.includes('Rate Limit') || 
                       err.message?.includes('429') ||
                       err.message?.includes('quota');
    const statusCode = isQuotaErr ? 429 : 500;
    res.status(statusCode).json({ 
      error: isQuotaErr 
        ? 'Gemini API hiện đang quá tải hoặc tạm thời hết hạn ngạch. Bạn có thể tiếp tục trải nghiệm toàn bộ quy trình Golden Demo bằng chế độ "Sample Replay".'
        : err.message, 
      workflowId: workflow.id, 
      code: isQuotaErr ? 'AI_QUOTA_EXHAUSTED' : 'EXTRACTION_ERROR',
      fallbackMode: 'REPLAY',
    });
  } finally {
    activeExtractions.delete(id);
    if (mode === 'LIVE') {
      currentLiveExtractionsCount = Math.max(0, currentLiveExtractionsCount - 1);
    }
  }
});

// 5. Golden Demo Scenarios Launcher (One-Click)
app.post('/api/demo/scenario/:type', (req: Request, res: Response) => {
  const { type } = req.params; // SCENARIO_A | SCENARIO_B | SCENARIO_C
  const sessionId = getSessionId(req);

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
  const findings = riskEngine.evaluate(fixture, matches, docRepository.getExistingDocuments(docId, sessionId));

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
    sessionId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  docRepository.save(workflow, sessionId);

  auditService.record({
    actor: 'demo-user',
    action: 'DEMO_SCENARIO_LOADED',
    actionVi: `Kích hoạt kịch bản mẫu: ${type} ("${filename}")`,
    entityType: 'Document',
    entityId: docId,
    documentVersion: 1,
    status: 'INFO',
    details: { scenario: type, filename },
    sessionId,
  });

  res.json(workflow);
});

// 6. Reset Demo State
app.post('/api/demo/reset', (req: Request, res: Response) => {
  const sessionId = getSessionId(req);
  docRepository.clear(sessionId);
  auditService.clear(sessionId);

  auditService.record({
    actor: 'demo-user',
    action: 'DEMO_RESET',
    actionVi: 'Khởi tạo lại toàn bộ dữ liệu kiểm thử (Reset Demo)',
    entityType: 'System',
    entityId: 'soichi-core',
    documentVersion: 1,
    status: 'INFO',
    details: { timestamp: new Date().toISOString(), sessionId },
    sessionId,
  });

  res.json({ ok: true, message: 'Demo environment reset successfully.' });
});

// 7. Get All Documents
app.get('/api/documents', (req: Request, res: Response) => {
  const sessionId = getSessionId(req);
  res.json(docRepository.findAll(sessionId));
});

// 8. Get Single Document State
app.get('/api/documents/:id', (req: Request, res: Response) => {
  const sessionId = getSessionId(req);
  const workflow = docRepository.findById(req.params.id, sessionId);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });
  res.json(workflow);
});

// 9. GATE 1 Verification / Correction
app.post('/api/documents/:id/gate1/verify', (req: Request, res: Response) => {
  const { id } = req.params;
  const { updatedData, isEdited = false, actor = 'auditor' } = req.body;
  const sessionId = getSessionId(req);

  const workflow = docRepository.findById(id, sessionId);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    const validatedData = ExtractedDocumentDataSchema.parse(updatedData);

    const { workflow: updatedWorkflow, invalidated } = verificationService.verifyGate1(
      workflow,
      validatedData,
      actor,
      isEdited
    );

    // Register verified document for subsequent in-session duplicate checks (FIX H)
    docRepository.addExistingDocument(validatedData, id, sessionId);

    // Re-run matching and risk engine based on verified data (exclude self from duplicate check)
    const matches = matchingService.matchDocument(validatedData);
    updatedWorkflow.historicalMatches = matches;
    updatedWorkflow.riskFindings = riskEngine.evaluate(
      validatedData,
      matches,
      docRepository.getExistingDocuments(id, sessionId)
    );

    docRepository.save(updatedWorkflow, sessionId);
    res.json({ workflow: updatedWorkflow, invalidated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 10. GATE 2 Historical Comparison Verification
app.post('/api/documents/:id/gate2/verify', (req: Request, res: Response) => {
  const { id } = req.params;
  const { matches, actor = 'auditor', notes } = req.body;
  const sessionId = getSessionId(req);

  const workflow = docRepository.findById(id, sessionId);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    if (matches && Array.isArray(matches)) {
      workflow.historicalMatches = matches;
    }

    const updated = verificationService.verifyGate2(workflow, actor, notes);

    // Re-evaluate risk engine with confirmed matches (exclude self from duplicate check)
    if (updated.verifiedData) {
      updated.riskFindings = riskEngine.evaluate(
        updated.verifiedData,
        updated.historicalMatches,
        docRepository.getExistingDocuments(id, sessionId)
      );
    }

    docRepository.save(updated, sessionId);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 11. GATE 3 Risk Findings Review
app.post('/api/documents/:id/gate3/verify', (req: Request, res: Response) => {
  const { id } = req.params;
  const { reviews, actor = 'auditor' } = req.body;
  const sessionId = getSessionId(req);

  const workflow = docRepository.findById(id, sessionId);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    const updated = verificationService.verifyGate3(workflow, reviews || [], actor);

    // Generate actionable proposals for accepted risk findings
    if (updated.verifiedData) {
      const proposals = proposalService.generateProposals(updated, updated.verifiedData);
      updated.proposedActions = proposals;
    }

    docRepository.save(updated, sessionId);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 12. GATE 4 Action Approval
app.post('/api/documents/:id/gate4/approve', (req: Request, res: Response) => {
  const { id } = req.params;
  const { approvals, actor = 'manager' } = req.body;
  const sessionId = getSessionId(req);

  const workflow = docRepository.findById(id, sessionId);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  try {
    const updated = verificationService.verifyGate4(workflow, approvals || [], actor);
    docRepository.save(updated, sessionId);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// 13. Execute Approved Action
app.post('/api/documents/:id/actions/:actionId/execute', async (req: Request, res: Response) => {
  const { id, actionId } = req.params;
  const { actor = 'operator', liveTokens, executionMode } = req.body;
  const sessionId = getSessionId(req);

  const workflow = docRepository.findById(id, sessionId);
  if (!workflow) return res.status(404).json({ error: 'Không tìm thấy chứng từ.' });

  const action = workflow.proposedActions.find(a => a.id === actionId);
  if (!action) {
    return res.status(404).json({ 
      error: `Hành động với ID "${actionId}" không tồn tại hoặc đã bị hủy hiệu lực do dữ liệu thay đổi.` 
    });
  }

  if (executionMode) {
    action.executionMode = executionMode;
  } else if (liveTokens?.accessToken) {
    action.executionMode = 'LIVE';
  }

  const result = await executionService.executeAction(action, workflow.version, actor, liveTokens);
  docRepository.save(workflow, sessionId);

  res.json(result);
});

// 14. Audit Logs
app.get('/api/audit-logs', (req: Request, res: Response) => {
  const { docId } = req.query;
  const sessionId = getSessionId(req);
  if (docId && typeof docId === 'string') {
    const wf = docRepository.findById(docId, sessionId);
    if (!wf) {
      return res.status(404).json({ error: 'Không tìm thấy chứng từ trong phiên hiện tại.' });
    }
    return res.json(auditService.getLogsForDocument(docId, sessionId));
  }
  res.json(auditService.getLogs(100, sessionId));
});

// 15. API 404 Catch-All (FIX O: Structured JSON 404 for any unmatched /api/* route)
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({
    error: 'API endpoint not found',
    code: 'NOT_FOUND',
    timestamp: new Date().toISOString(),
  });
});

// Centralized error handler (FIX I: Multer error mapping with appropriate status codes)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[SERVER ERROR]', err);

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: `Kích thước tệp vượt quá giới hạn cho phép (${process.env.UPLOAD_MAX_SIZE_MB || '10'}MB).`,
        code: 'FILE_TOO_LARGE',
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(400).json({
      error: `Lỗi tải tệp: ${err.message}`,
      code: err.code,
      timestamp: new Date().toISOString(),
    });
  }

  if (err.message && err.message.includes('Chỉ chấp nhận tệp định dạng')) {
    return res.status(415).json({
      error: err.message,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      timestamp: new Date().toISOString(),
    });
  }

  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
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

export { app };

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`[SOICHI SERVER] Running at http://localhost:${PORT}`);
    console.log(`[SOICHI SERVER] Client Origin: ${CLIENT_ORIGIN}`);
  });
}
