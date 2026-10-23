import React from 'react';
import { DocumentWorkflowState } from '@soichi/shared';
import { 
  CheckCircle2, 
  ShieldCheck, 
  History, 
  ArrowRight, 
  RotateCcw,
  FileText
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';

interface Gate5ExecutionCompleteProps {
  workflow: DocumentWorkflowState;
  onReset: () => void;
}

export const Gate5ExecutionComplete: React.FC<Gate5ExecutionCompleteProps> = ({
  workflow,
  onReset,
}) => {
  const { t } = useLang();
  const navigate = useNavigate();

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm text-center space-y-6 max-w-3xl mx-auto">
      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
        <ShieldCheck className="w-9 h-9" />
      </div>

      <div className="space-y-1.5">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          {t.workflow.complete.title}
        </h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {t.workflow.complete.subtitle}
        </p>
      </div>

      {/* Summary Box */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-2">
        <div className="font-bold text-slate-700 pb-2 border-b border-slate-200 flex justify-between">
          <span>Hồ sơ chứng từ: {workflow.filename}</span>
          <span className="font-mono text-teal-700">Phiên bản v{workflow.version}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-slate-600">
          <div>Nhà cung cấp: <strong>{workflow.verifiedData?.supplierName}</strong></div>
          <div>Số chứng từ: <strong className="font-mono">{workflow.verifiedData?.documentNumber}</strong></div>
          <div>Tổng thanh toán: <strong>{workflow.verifiedData?.totalAmount.toLocaleString('vi-VN')} VND</strong></div>
          <div>Cảnh báo rủi ro: <strong>{workflow.riskFindings.length} phát hiện</strong></div>
          <div>Hành động thực thi: <strong>{workflow.proposedActions.filter(a => a.executionStatus === 'SUCCESS').length} hành động</strong></div>
          <div>Cổng kiểm soát: <strong className="text-emerald-700">Đã vượt qua 4/4 Cổng</strong></div>
        </div>
      </div>

      {/* Navigation Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
        <button
          type="button"
          onClick={() => navigate('/audit-log')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
        >
          <History className="w-4 h-4 text-slate-500" />
          <span>{t.workflow.complete.viewAudit}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-md shadow-teal-600/20 transition-all"
        >
          <span>{t.workflow.complete.newWorkflow}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
