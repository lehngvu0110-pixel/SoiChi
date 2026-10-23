import React, { useState } from 'react';
import { ProposedAction } from '@soichi/shared';
import { api } from '../../services/api';
import { 
  ShieldCheck, 
  Mail, 
  FileSpreadsheet, 
  Calendar, 
  CheckCircle2, 
  XCircle, 
  Play, 
  Edit3, 
  AlertCircle,
  Clock,
  Sparkles,
  Key
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';

interface Gate4ActionApprovalProps {
  proposedActions: ProposedAction[];
  onApproveAndExecute: (
    actionApprovals: { id: string; approved: boolean }[],
    executeImmediately: boolean
  ) => void;
  onExecuteSingleAction: (actionId: string) => void;
  isLoading?: boolean;
}

export const Gate4ActionApproval: React.FC<Gate4ActionApprovalProps> = ({
  proposedActions,
  onApproveAndExecute,
  onExecuteSingleAction,
  isLoading = false,
}) => {
  const { t, lang } = useLang();
  const [approvals, setApprovals] = useState<Record<string, boolean>>(
    proposedActions.reduce((acc, a) => ({ ...acc, [a.id]: a.approvalStatus === 'APPROVED' || a.approvalStatus === 'PENDING' }), {})
  );

  const toggleApproval = (id: string) => {
    setApprovals(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const getServiceIcon = (targetService: string) => {
    switch (targetService) {
      case 'Gmail':
        return <Mail className="w-5 h-5 text-rose-500" />;
      case 'Google Sheets':
        return <FileSpreadsheet className="w-5 h-5 text-emerald-600" />;
      case 'Google Calendar':
        return <Calendar className="w-5 h-5 text-blue-500" />;
      default:
        return <ShieldCheck className="w-5 h-5 text-teal-600" />;
    }
  };

  const handleExecuteAllApproved = () => {
    const list = Object.entries(approvals).map(([id, approved]) => ({ id, approved }));
    onApproveAndExecute(list, true);
  };

  const isOAuthConnected = Boolean(api.getOAuthToken());

  return (
    <div className="space-y-6">
      {/* Header Notification */}
      <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
          <div className="text-xs text-teal-900 leading-relaxed">
            <strong className="font-semibold block text-sm mb-0.5">
              {t.workflow.gate4.title}
            </strong>
            {t.workflow.gate4.subtitle}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
            isOAuthConnected
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-blue-50 text-blue-800 border-blue-200'
          }`}>
            <Key className="w-3.5 h-3.5" />
            <span>{isOAuthConnected ? 'Google Workspace: LIVE' : 'Chế độ mô phỏng an toàn'}</span>
          </span>
        </div>
      </div>

      {/* Action Proposals List */}
      <div className="space-y-4">
        {proposedActions.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500 mb-2" />
            <p className="text-sm font-semibold text-slate-800">
              Không có hành động giải trình cần phê duyệt
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Các rủi ro đã được giải quyết hoặc không có cảnh báo nghiêm trọng nào cần gửi tới nhà cung cấp.
            </p>
          </div>
        ) : (
          proposedActions.map((action) => {
            const isApproved = approvals[action.id];
            const isSuccess = action.executionStatus === 'SUCCESS';
            const isExecuting = action.executionStatus === 'EXECUTING';

            return (
              <div
                key={action.id}
                className={`bg-white rounded-xl border p-6 shadow-sm transition-all space-y-4 ${
                  isSuccess
                    ? 'border-emerald-300 bg-emerald-50/20'
                    : action.executionStatus === 'FAILED'
                    ? 'border-rose-300 bg-rose-50/10'
                    : isApproved
                    ? 'border-teal-200'
                    : 'border-slate-200 opacity-60'
                }`}
              >
                {/* Action Card Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      {getServiceIcon(action.targetService)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                          {action.targetService}
                        </span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                          isOAuthConnected
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {isOAuthConnected ? 'Trực tiếp (Live Mode)' : 'Mô phỏng an toàn'}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 mt-0.5">
                        {lang === 'vi' ? action.titleVi : action.title}
                      </h4>
                    </div>
                  </div>

                  {/* Approval Toggle */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleApproval(action.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                        isApproved
                          ? 'bg-teal-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isApproved ? 'Đã duyệt hành động' : 'Chưa duyệt'}</span>
                    </button>
                  </div>
                </div>

                {/* Reapproval Feedback Alert (FIX 1) */}
                {action.reapprovalRequired && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold block">Yêu cầu phê duyệt lại</strong>
                      <span>{action.reapprovalReason || 'Dữ liệu hoặc nội dung hành động đã thay đổi so với bản phê duyệt trước.'}</span>
                    </div>
                  </div>
                )}

                {/* Payload Content Preview */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  {action.actionType === 'GMAIL_DRAFT' && (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <span className="font-bold text-slate-600 w-16">Người nhận:</span>
                        <span className="font-mono text-slate-800">{action.payload.recipientEmail}</span>
                      </div>
                      <div className="flex gap-2">
                        <span className="font-bold text-slate-600 w-16">Tiêu đề:</span>
                        <span className="font-semibold text-slate-900">{action.payload.subject}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-600 block mb-1">Nội dung thư nháp:</span>
                        <textarea
                          readOnly
                          rows={6}
                          value={action.payload.body}
                          className="w-full p-2.5 rounded-lg bg-white border border-slate-300 text-[11px] font-mono leading-relaxed text-slate-800 outline-none resize-none"
                        />
                      </div>
                    </div>
                  )}

                  {action.actionType === 'SHEETS_RECORD' && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-slate-700">
                        Bảng tính đích: <span className="font-normal">{action.payload.sheetName}</span>
                      </div>
                      <div className="text-[11px] font-mono bg-white p-2.5 rounded border border-slate-200 overflow-x-auto text-slate-700">
                        {JSON.stringify(action.payload.rowValues, null, 2)}
                      </div>
                    </div>
                  )}

                  {action.actionType === 'CALENDAR_REMINDER' && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-slate-800">{action.payload.summary}</div>
                      <div className="text-slate-600">{action.payload.description}</div>
                      <div className="text-slate-500 font-mono text-[11px]">
                        Hạn thanh toán: <strong>{action.payload.dueDate}</strong> (Múi giờ {action.payload.timezone})
                      </div>
                    </div>
                  )}
                </div>

                {/* Execution State / Results */}
                {isSuccess && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Thực thi thành công! Mã tài nguyên: <strong className="font-mono">{action.executionResult?.externalResourceId || 'OK'}</strong>
                      </span>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-mono">
                      {action.executionResult?.executedAt}
                    </span>
                  </div>
                )}

                {action.executionStatus === 'FAILED' && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-semibold block text-rose-800">Thực thi thất bại</strong>
                        <span>{action.executionResult?.messageVi || action.executionResult?.error || action.executionResult?.message || 'Không thể thực thi hành động.'}</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-rose-700 font-mono shrink-0">
                      {action.executionResult?.executedAt}
                    </span>
                  </div>
                )}

                {/* Individual Run Button */}
                {!isSuccess && isApproved && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isLoading || isExecuting}
                      onClick={() => onExecuteSingleAction(action.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white rounded-lg shadow-sm transition-all disabled:opacity-50 ${
                        action.executionStatus === 'FAILED'
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-teal-600 hover:bg-teal-700'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {isExecuting
                          ? 'Đang thực thi...'
                          : action.executionStatus === 'FAILED'
                          ? 'Thử lại hành động này'
                          : 'Thực thi hành động này'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Confirmation & Batch Execute Footer */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-slate-500 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-teal-600" />
          <span>{t.workflow.gate4.simulatedNotice}</span>
        </div>

        <button
          type="button"
          onClick={handleExecuteAllApproved}
          disabled={isLoading || proposedActions.length === 0}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 rounded-lg shadow-md shadow-teal-600/20 transition-all disabled:opacity-50"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{t.workflow.gate4.executeNow}</span>
        </button>
      </div>
    </div>
  );
};
