import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  DocumentWorkflowState, 
  ExtractedDocumentData, 
  GateNumber 
} from '@soichi/shared';
import { api } from '../services/api';
import { Stepper } from '../components/workflow/Stepper';
import { Gate1Verification } from '../components/workflow/Gate1Verification';
import { Gate2Historical } from '../components/workflow/Gate2Historical';
import { Gate3RiskReview } from '../components/workflow/Gate3RiskReview';
import { Gate4ActionApproval } from '../components/workflow/Gate4ActionApproval';
import { Gate5ExecutionComplete } from '../components/workflow/Gate5ExecutionComplete';
import { 
  Upload, 
  FileText, 
  AlertCircle, 
  Sparkles, 
  RotateCcw,
  CheckCircle2,
  Cpu,
  Layers
} from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';

export const DocumentWorkflowPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, lang } = useLang();

  const [workflow, setWorkflow] = useState<DocumentWorkflowState | null>(null);
  const [activeGate, setActiveGate] = useState<GateNumber | 5>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [extractionMode, setExtractionMode] = useState<'REPLAY' | 'LIVE'>('REPLAY');

  // Load existing document if id in URL
  useEffect(() => {
    if (id) {
      loadDocument(id);
    }
  }, [id]);

  const loadDocument = async (docId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getDocument(docId);
      setWorkflow(data);
      // Determine active gate
      if (data.gateStatuses[4] === 'VERIFIED') {
        setActiveGate(5);
      } else if (data.gateStatuses[3] === 'VERIFIED') {
        setActiveGate(4);
      } else if (data.gateStatuses[2] === 'VERIFIED') {
        setActiveGate(3);
      } else if (data.gateStatuses[1] === 'VERIFIED') {
        setActiveGate(2);
      } else {
        setActiveGate(1);
      }
    } catch (err: any) {
      setError(err.message || 'Lỗi tải thông tin chứng từ.');
    } finally {
      setIsLoading(false);
    }
  };

  // Upload & start extraction
  const handleFileUpload = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (!uploadFile || isLoading) return;

    setIsLoading(true);
    setError(null);
    try {
      const created = await api.uploadDocument(uploadFile);
      try {
        const extracted = await api.extractDocument(created.id, extractionMode);
        setWorkflow(extracted);
        setActiveGate(1);
        navigate(`/documents/${extracted.id}`);
      } catch (extractErr: any) {
        // Extraction failed, but workflow was created (FIX J: keep workflow so user can recover)
        const failedWf = await api.getDocument(created.id).catch(() => created);
        setWorkflow(failedWf);
        setActiveGate(1);
        navigate(`/documents/${created.id}`);
        setError(extractErr.message || 'Lỗi trích xuất chứng từ với Gemini.');
      }
    } catch (err: any) {
      setError(err.message || 'Lỗi xử lý tệp.');
    } finally {
      setIsLoading(false);
    }
  };

  // GATE 1 Handler
  const handleGate1Confirm = async (updatedData: ExtractedDocumentData, isEdited: boolean) => {
    if (!workflow || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.verifyGate1(workflow.id, updatedData, isEdited);
      setWorkflow(res.workflow);
      setActiveGate(2); // Advance to Gate 2
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // GATE 2 Handler
  const handleGate2Confirm = async (matches: any[], notes?: string) => {
    if (!workflow || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const updated = await api.verifyGate2(workflow.id, matches, notes);
      setWorkflow(updated);
      setActiveGate(3); // Advance to Gate 3
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // GATE 3 Handler
  const handleGate3Confirm = async (reviewedFindings: any[]) => {
    if (!workflow || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const updated = await api.verifyGate3(workflow.id, reviewedFindings);
      setWorkflow(updated);
      setActiveGate(4); // Advance to Gate 4
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // GATE 4 Handler (FIX 2: treat approveGate4 response as authoritative and execute only approved server actions)
  const handleGate4ApproveAndExecute = async (
    approvals: { id: string; approved: boolean }[],
    executeImmediately: boolean
  ) => {
    if (!workflow || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const updated = await api.approveGate4(workflow.id, approvals);
      setWorkflow(updated);

      if (executeImmediately) {
        // Execute ONLY actions returned by the server with current status APPROVED
        const approvedActions = updated.proposedActions.filter(a => a.approvalStatus === 'APPROVED');
        const executionFailures: string[] = [];
        const token = api.getOAuthToken();
        const liveTokens = token ? { accessToken: token } : undefined;

        for (const action of approvedActions) {
          try {
            const execResult = await api.executeAction(updated.id, action.id, liveTokens);
            if (!execResult.ok) {
              executionFailures.push(`${action.titleVi || action.title}: ${execResult.messageVi || execResult.message}`);
            }
          } catch (execErr: any) {
            executionFailures.push(`${action.titleVi || action.title}: ${execErr.message}`);
          }
        }

        // Reload authoritative final workflow state
        const final = await api.getDocument(updated.id);
        setWorkflow(final);

        if (executionFailures.length > 0) {
          setError(`Thực thi hoàn tất với cảnh báo:\n${executionFailures.join('\n')}`);
        }

        // FIX 7: Separate approval state from execution outcome.
        // A partially failed batch must stay on Gate 4 so user can see which action failed and retry.
        const finalApprovedActions = final.proposedActions.filter(a => a.approvalStatus === 'APPROVED');
        const allApprovedSucceeded = finalApprovedActions.length > 0 && finalApprovedActions.every(a => a.executionStatus === 'SUCCESS');

        if (allApprovedSucceeded) {
          setActiveGate(5); // Complete
        } else {
          setActiveGate(4); // Stay on Gate 4 with failure banners visible
        }
      }
    } catch (err: any) {
      setError(err.message || 'Lỗi phê duyệt hành động Cổng 4.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecuteSingleAction = async (actionId: string) => {
    if (!workflow) return;
    setIsLoading(true);
    setError(null);
    try {
      const token = api.getOAuthToken();
      const liveTokens = token ? { accessToken: token } : undefined;
      await api.executeAction(workflow.id, actionId, liveTokens);
      const updated = await api.getDocument(workflow.id);
      setWorkflow(updated);
      const approvedActions = updated.proposedActions.filter(a => a.approvalStatus === 'APPROVED');
      if (approvedActions.length > 0 && approvedActions.every(a => a.executionStatus === 'SUCCESS')) {
        setActiveGate(5);
      } else {
        setActiveGate(4);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetWorkflow = () => {
    setWorkflow(null);
    setUploadFile(null);
    setActiveGate(1);
    navigate('/documents');
  };

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Breadcrumb & Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {workflow ? (
              <span className="flex items-center gap-2">
                <span>{workflow.filename}</span>
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                  v{workflow.version}
                </span>
                {workflow.isDemoScenario && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                    {workflow.isDemoScenario}
                  </span>
                )}
              </span>
            ) : (
              'Quy trình Xử lý & Xác thực Chứng từ'
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Quy trình AI 4 Cổng Kiểm soát Xác thực (Human-Verified AI Pipeline)
          </p>
        </div>

        {workflow && (
          <button
            onClick={handleResetWorkflow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg shadow-sm transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Xử lý chứng từ khác</span>
          </button>
        )}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Stepper (Only visible when document loaded) */}
      {workflow && (
        <Stepper
          currentGate={activeGate}
          gateStatuses={workflow.gateStatuses}
          onSelectGate={(g) => setActiveGate(g)}
        />
      )}

      {/* =========================================================================
          WORKFLOW VIEWS
      ========================================================================= */}

      {/* 1. UPLOAD VIEW (When no active document) */}
      {!workflow && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 shadow-sm max-w-2xl mx-auto text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
            <Upload className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-slate-900">
              Tải lên Báo giá, Hóa đơn hoặc Chứng từ chi tiêu
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Hỗ trợ định dạng PDF, JPG, PNG (tối đa 10MB). Dữ liệu được trích xuất bằng Gemini 3.5 Flash và bảo mật tuyệt đối.
            </p>
          </div>

          {/* Drag & Drop File Input */}
          <div className="border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-xl p-8 transition-colors bg-slate-50/50">
            <input
              type="file"
              id="file-upload"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setUploadFile(e.target.files ? e.target.files[0] : null)}
              className="hidden"
            />
            <label
              htmlFor="file-upload"
              className="cursor-pointer flex flex-col items-center justify-center space-y-2"
            >
              <FileText className="w-8 h-8 text-slate-400" />
              <span className="text-xs font-bold text-teal-700 hover:underline">
                {uploadFile ? uploadFile.name : 'Chọn tệp từ máy tính của bạn'}
              </span>
              <span className="text-[11px] text-slate-400">
                {uploadFile ? `${(uploadFile.size / 1024).toFixed(1)} KB` : 'hoặc kéo thả tệp vào đây'}
              </span>
            </label>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center justify-center gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="ext-mode"
                checked={extractionMode === 'REPLAY'}
                onChange={() => setExtractionMode('REPLAY')}
                className="text-teal-600 focus:ring-teal-500"
              />
              <span className="font-semibold text-slate-700">Sample Replay (Khuyên dùng thử nghiệm)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="ext-mode"
                checked={extractionMode === 'LIVE'}
                onChange={() => setExtractionMode('LIVE')}
                className="text-teal-600 focus:ring-teal-500"
              />
              <span className="font-semibold text-slate-700">Live Gemini Multimodal (API thật)</span>
            </label>
          </div>

          <button
            type="button"
            disabled={!uploadFile || isLoading}
            onClick={handleFileUpload}
            className="inline-flex items-center gap-2 px-8 py-3 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-md shadow-teal-600/20 transition-all disabled:opacity-40"
          >
            {isLoading ? (
              <span>Đang trích xuất với Gemini...</span>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Bắt đầu Phân tích & Xác minh</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Recovery Card when extraction failed (FIX 3: prevent duplicate requests and disable all buttons while loading) */}
      {workflow && workflow.gateStatuses[1] === 'FAILED' && (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 shadow-sm max-w-xl mx-auto text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Trích xuất chứng từ chưa thành công</h3>
            <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-100 font-mono text-left">
              {error || 'API trích xuất gặp sự cố hoặc khóa GEMINI_API_KEY chưa được cấu hình.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={async () => {
                if (isLoading) return;
                setIsLoading(true);
                setError(null);
                try {
                  const replayed = await api.extractDocument(workflow.id, 'REPLAY');
                  setWorkflow(replayed);
                } catch (err: any) {
                  setError(err.message);
                } finally {
                  setIsLoading(false);
                }
              }}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Đang xử lý...' : 'Thử lại bằng Sample Replay (Khuyên dùng)'}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={async () => {
                if (isLoading) return;
                setIsLoading(true);
                setError(null);
                try {
                  const live = await api.extractDocument(workflow.id, 'LIVE');
                  setWorkflow(live);
                } catch (err: any) {
                  setError(err.message);
                } finally {
                  setIsLoading(false);
                }
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Đang trích xuất...' : 'Thử lại với Gemini'}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleResetWorkflow}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Hủy & Tải tệp khác
            </button>
          </div>
        </div>
      )}

      {/* 2. GATE 1: EXTRACTION VERIFICATION */}
      {workflow && activeGate === 1 && workflow.extractedData && (
        <Gate1Verification
          documentUrl={workflow.fileUrl}
          extractedData={workflow.verifiedData || workflow.extractedData}
          onConfirm={handleGate1Confirm}
          isLoading={isLoading}
        />
      )}

      {/* 3. GATE 2: HISTORICAL BASELINE COMPARISON */}
      {workflow && activeGate === 2 && (
        <Gate2Historical
          matches={workflow.historicalMatches}
          onConfirm={handleGate2Confirm}
          isLoading={isLoading}
        />
      )}

      {/* 4. GATE 3: RISK FINDINGS REVIEW */}
      {workflow && activeGate === 3 && (
        <Gate3RiskReview
          findings={workflow.riskFindings}
          onConfirm={handleGate3Confirm}
          isLoading={isLoading}
        />
      )}

      {/* 5. GATE 4: BUSINESS ACTION APPROVAL */}
      {workflow && activeGate === 4 && (
        <Gate4ActionApproval
          proposedActions={workflow.proposedActions}
          onApproveAndExecute={handleGate4ApproveAndExecute}
          onExecuteSingleAction={handleExecuteSingleAction}
          isLoading={isLoading}
        />
      )}

      {/* 6. GATE 5: WORKFLOW COMPLETED & AUDIT TRAIL */}
      {workflow && activeGate === 5 && (
        <Gate5ExecutionComplete
          workflow={workflow}
          onReset={handleResetWorkflow}
        />
      )}
    </div>
  );
};
