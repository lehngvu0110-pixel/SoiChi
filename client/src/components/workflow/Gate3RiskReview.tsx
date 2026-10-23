import React, { useState } from 'react';
import { RiskFinding, RiskSeverity } from '@soichi/shared';
import { 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  HelpCircle, 
  Calculator, 
  ShieldAlert, 
  Lightbulb, 
  Info,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';

interface Gate3RiskReviewProps {
  findings: RiskFinding[];
  onConfirm: (reviewedFindings: { id: string; reviewStatus: any; rejectionReason?: string }[]) => void;
  isLoading?: boolean;
}

export const Gate3RiskReview: React.FC<Gate3RiskReviewProps> = ({
  findings: initialFindings,
  onConfirm,
  isLoading = false,
}) => {
  const { t, lang } = useLang();
  const [reviews, setReviews] = useState<{ id: string; status: 'ACCEPTED' | 'REJECTED' | 'NEEDS_RECHECK'; reason?: string }[]>(
    initialFindings.map(f => ({ id: f.id, status: f.reviewStatus === 'REJECTED' ? 'REJECTED' : 'ACCEPTED' }))
  );
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});

  const handleStatusChange = (id: string, status: 'ACCEPTED' | 'REJECTED' | 'NEEDS_RECHECK') => {
    setReviews(prev => prev.map(r => r.id === id ? { ...r, status } : r));
  };

  const handleReasonChange = (id: string, reason: string) => {
    setRejectionReasons(prev => ({ ...prev, [id]: reason }));
  };

  const handleConfirm = () => {
    const payload = reviews.map(r => ({
      id: r.id,
      reviewStatus: r.status,
      rejectionReason: r.status === 'REJECTED' ? rejectionReasons[r.id] : undefined,
    }));
    onConfirm(payload);
  };

  const getSeverityBadge = (sev: RiskSeverity) => {
    switch (sev) {
      case 'CRITICAL':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      case 'HIGH':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'MEDIUM':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'LOW':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'INFO':
      default:
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Notification */}
      <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
        <div className="text-xs text-teal-900 leading-relaxed">
          <strong className="font-semibold block text-sm mb-0.5">
            {t.workflow.gate3.title}
          </strong>
          {t.workflow.gate3.subtitle}
        </div>
      </div>

      {/* Findings List */}
      <div className="space-y-4">
        {initialFindings.map((finding) => {
          const currentReview = reviews.find(r => r.id === finding.id);
          const isAccepted = currentReview?.status === 'ACCEPTED';
          const isRejected = currentReview?.status === 'REJECTED';
          const isRecheck = currentReview?.status === 'NEEDS_RECHECK';

          return (
            <div
              key={finding.id}
              className={`bg-white rounded-xl border p-6 shadow-sm transition-all space-y-4 ${
                isRejected
                  ? 'border-slate-300 bg-slate-50 opacity-70'
                  : 'border-slate-200'
              }`}
            >
              {/* Finding Title & Badges */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${getSeverityBadge(finding.severity)}`}>
                    {finding.severity}
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    {lang === 'vi' ? finding.titleVi : finding.title}
                  </h3>
                </div>

                <div className="text-xs font-mono font-semibold text-slate-500">
                  Quy tắc: {finding.ruleId}
                </div>
              </div>

              {/* Mathematical Evidence & Calculation */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-700">
                  <Calculator className="w-4 h-4 text-teal-600" />
                  <span>Căn cứ tính toán số học (Deterministic Formula):</span>
                </div>
                <div className="font-mono text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200 text-[11px] leading-relaxed">
                  Công thức: <strong>{finding.calculation.formula}</strong>
                  <br />
                  Kết quả: <strong className="text-teal-700">{finding.calculation.result}</strong>
                </div>
              </div>

              {/* Explanation & Suggested Action */}
              <div className="space-y-2 text-xs leading-relaxed text-slate-700">
                <p>
                  <strong>Giải trình phân tích:</strong> {lang === 'vi' ? finding.explanationVi : finding.explanation}
                </p>
                <div className="flex items-start gap-2 p-3 rounded-lg bg-teal-50/60 border border-teal-100 text-teal-900">
                  <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <strong>Khuyến nghị hành động:</strong> {lang === 'vi' ? finding.suggestedActionVi : finding.suggestedAction}
                  </div>
                </div>
              </div>

              {/* Reviewer Decisions */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs font-bold text-slate-600">
                  Đánh giá của Kiểm soát viên:
                </span>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleStatusChange(finding.id, 'ACCEPTED')}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-colors ${
                      isAccepted
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.workflow.gate3.acceptFinding}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStatusChange(finding.id, 'REJECTED')}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-colors ${
                      isRejected
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{t.workflow.gate3.rejectFinding}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStatusChange(finding.id, 'NEEDS_RECHECK')}
                    className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-colors ${
                      isRecheck
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{t.workflow.gate3.recheck}</span>
                  </button>
                </div>
              </div>

              {/* Rejection Justification Input */}
              {isRejected && (
                <div className="mt-2 pt-2 text-xs space-y-1">
                  <label className="font-semibold text-rose-800 block">
                    {t.workflow.gate3.rejectionReasonPrompt}
                  </label>
                  <input
                    type="text"
                    placeholder="Vd: Nhà cung cấp đã thông báo trước về biến động nguyên liệu đầu vào..."
                    value={rejectionReasons[finding.id] || ''}
                    onChange={(e) => handleReasonChange(finding.id, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-rose-300 bg-rose-50/50 text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Confirmation Footer */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
        <div className="text-xs text-slate-500">
          Chỉ các cảnh báo được chấp nhận mới được tạo hành động giải trình ở Cổng 4.
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-md shadow-teal-600/20 transition-all disabled:opacity-50"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{t.workflow.gate3.confirmGate3}</span>
        </button>
      </div>
    </div>
  );
};
