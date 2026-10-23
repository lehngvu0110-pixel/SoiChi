import { z } from 'zod';

export type DocumentType = 'INVOICE' | 'QUOTATION' | 'RECEIPT' | 'PAYMENT_ORDER';

export type VerificationStatus = 
  | 'NOT_STARTED' 
  | 'PROCESSING' 
  | 'AWAITING_HUMAN' 
  | 'VERIFIED' 
  | 'FAILED' 
  | 'COMPLETED';

export type GateNumber = 1 | 2 | 3 | 4;

export const GATE_NAMES = {
  1: { vi: 'Xác minh thông tin trích xuất', en: 'Verify Extracted Information' },
  2: { vi: 'Đối chiếu lịch sử giá', en: 'Verify Historical Comparison' },
  3: { vi: 'Đánh giá rủi ro tài chính', en: 'Review Financial Risks' },
  4: { vi: 'Phê duyệt hành động', en: 'Approve Business Actions' },
} as const;

export const ExtractedLineItemSchema = z.object({
  id: z.string(),
  description: z.string().min(1, 'Mô tả hàng hóa không được trống'),
  sku: z.string().nullable().optional(),
  quantity: z.number().positive('Số lượng phải lớn hơn 0'),
  unit: z.string().min(1, 'Đơn vị tính không được trống'),
  packaging: z.string().nullable().optional(),
  unitPrice: z.number().min(0, 'Đơn giá không được âm'),
  discount: z.number().min(0).nullable().optional().default(0),
  vatRate: z.number().min(0).max(100).nullable().optional(),
  lineTotal: z.number().min(0, 'Thành tiền không được âm'),
});

export type ExtractedLineItem = z.infer<typeof ExtractedLineItemSchema>;

export const ExtractedDocumentDataSchema = z.object({
  documentType: z.enum(['INVOICE', 'QUOTATION', 'RECEIPT', 'PAYMENT_ORDER']),
  supplierName: z.string().min(1, 'Tên nhà cung cấp không được trống'),
  supplierTaxId: z.string().min(1, 'Mã số thuế không được trống'),
  documentNumber: z.string().min(1, 'Số chứng từ không được trống'),
  issueDate: z.string().min(1, 'Ngày phát hành không được trống'),
  dueDate: z.string().nullable().optional(),
  currency: z.string().default('VND'),
  lineItems: z.array(ExtractedLineItemSchema).min(1, 'Cần ít nhất một dòng hàng hóa'),
  subtotal: z.number().min(0),
  vatAmount: z.number().min(0),
  totalAmount: z.number().min(0),
  notes: z.array(z.string()).nullable().optional(),
  isEdited: z.boolean().optional().default(false),
});

export type ExtractedDocumentData = z.infer<typeof ExtractedDocumentDataSchema>;

/**
 * Resolves any duplicate or missing line item IDs while preserving line item order and financial data.
 */
export function ensureUniqueLineItemIds(items: ExtractedLineItem[]): ExtractedLineItem[] {
  const seenIds = new Set<string>();
  return items.map((item, idx) => {
    let cleanId = item.id ? item.id.trim() : '';
    if (!cleanId || seenIds.has(cleanId)) {
      cleanId = cleanId ? `${cleanId}-${idx + 1}` : `item-${idx + 1}`;
    }
    seenIds.add(cleanId);
    return { ...item, id: cleanId };
  });
}

export interface HistoricalMatch {
  id: string;
  productId: string;
  productName: string;
  sku?: string | null;
  historicalPrice: number;
  currentPrice: number;
  historicalUnit: string;
  currentUnit: string;
  historicalPackaging?: string | null;
  currentPackaging?: string | null;
  normalizedHistoricalUnitPrice: number;
  normalizedCurrentUnitPrice: number;
  sourceDocument: string;
  sourceDate: string;
  isMatched: boolean;
  manualBaseline?: boolean;
  notes?: string;
  userAccepted?: boolean;
  userRejected?: boolean;
}

export type RiskRuleId = 
  | 'PRICE_INCREASE' 
  | 'POSSIBLE_DUPLICATE' 
  | 'AMOUNT_MISMATCH' 
  | 'HIGH_VALUE' 
  | 'DEADLINE_APPROACHING' 
  | 'INSUFFICIENT_EVIDENCE'
  | 'MISSING_VAT_INFO';

export type RiskSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface RiskCalculation {
  formula: string;
  inputs: Record<string, number | string>;
  result: number | string;
}

export interface RiskFinding {
  id: string;
  ruleId: RiskRuleId;
  severity: RiskSeverity;
  title: string;
  titleVi: string;
  evidence: Record<string, any>;
  calculation: RiskCalculation;
  explanation: string;
  explanationVi: string;
  suggestedAction: string;
  suggestedActionVi: string;
  reviewStatus: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'NEEDS_RECHECK';
  rejectionReason?: string;
}

export type ActionType = 'GMAIL_DRAFT' | 'SHEETS_RECORD' | 'CALENDAR_REMINDER';

export interface ProposedAction {
  id: string;
  actionType: ActionType;
  targetService: 'Gmail' | 'Google Sheets' | 'Google Calendar';
  title: string;
  titleVi: string;
  payload: Record<string, any>;
  executionMode: 'SIMULATED' | 'LIVE';
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  executionStatus: 'NOT_EXECUTED' | 'EXECUTING' | 'SUCCESS' | 'FAILED' | 'NEEDS_VERIFICATION';
  executionResult?: Record<string, any>;
  payloadHash: string;
  approvedVersion: number;
  reapprovalRequired?: boolean;
  reapprovalReason?: string;
}

export interface VerificationEvent {
  id: string;
  gate: GateNumber;
  status: VerificationStatus;
  actor: string;
  timestamp: string;
  documentVersion: number;
  dataHash: string;
  notes?: string;
}

export interface AuditLogEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  actionVi: string;
  entityType: string;
  entityId: string;
  documentVersion: number;
  status: 'SUCCESS' | 'WARNING' | 'ERROR' | 'INFO';
  details: Record<string, any>;
  sessionId?: string;
}

export interface DocumentWorkflowState {
  id: string;
  filename: string;
  fileUrl?: string;
  mimeType: string;
  fileSize: number;
  version: number;
  currentGate: GateNumber;
  gateStatuses: Record<GateNumber, VerificationStatus>;
  extractedData?: ExtractedDocumentData;
  verifiedData?: ExtractedDocumentData;
  historicalMatches: HistoricalMatch[];
  riskFindings: RiskFinding[];
  proposedActions: ProposedAction[];
  verificationEvents: VerificationEvent[];
  isDemoScenario?: 'SCENARIO_A' | 'SCENARIO_B' | 'SCENARIO_C' | null;
  sessionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SpendingCategoryItem {
  name: string;
  value: number;
  color?: string;
}

export interface RiskDistributionItem {
  name: string;
  count: number;
  color?: string;
}

export interface DashboardMetrics {
  totalDocuments: number;
  awaitingVerification: number;
  riskFindingsCount: number;
  pendingApprovals: number;
  potentialExposureVnd: number;
  completedActions: number;
  isDemoMode: boolean;
  spendingByCategory?: SpendingCategoryItem[];
  riskDistribution?: RiskDistributionItem[];
}
