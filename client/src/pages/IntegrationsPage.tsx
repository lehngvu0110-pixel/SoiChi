import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { 
  Layers, 
  Cpu, 
  Database, 
  Mail, 
  FileSpreadsheet, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  HelpCircle,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';

export const IntegrationsPage: React.FC = () => {
  const { t } = useLang();
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getHealth()
      .then(setHealth)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Layers className="w-5 h-5 text-teal-600" />
          <span>Tích hợp Hệ thống & Dịch vụ Google Cloud</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Trạng thái kết nối thời gian thực của Gemini Multimodal API, Firebase Firestore và Google Workspace
        </p>
      </div>

      {/* Grid of integrations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Gemini Integration */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="p-3 rounded-xl bg-teal-50 text-teal-600">
              <Cpu className="w-6 h-6" />
            </div>
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
              health?.integrations?.gemini?.configured
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              {health?.integrations?.gemini?.status || 'CHECKING...'}
            </span>
          </div>

          <div>
            <h3 className="font-bold text-sm text-slate-900">Google Gemini API</h3>
            <p className="text-xs text-slate-500 mt-1">
              Trích xuất đa thể thức (Multimodal) hóa đơn PDF/ảnh với JSON Schema cấu trúc.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Mô hình cấu hình: <strong className="font-mono text-teal-700">{health?.model || 'gemini-3.5-flash'}</strong></div>
            <div className="text-[11px] text-slate-500">{health?.integrations?.gemini?.noteVi}</div>
          </div>
        </div>

        {/* Firebase Integration */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
              <Database className="w-6 h-6" />
            </div>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              {health?.integrations?.firebase?.status || 'LOCAL_DEMO_STORE'}
            </span>
          </div>

          <div>
            <h3 className="font-bold text-sm text-slate-900">Firebase Firestore</h3>
            <p className="text-xs text-slate-500 mt-1">
              Lưu trữ tài liệu, lịch sử giá và nhật ký hoạt động kiểm toán doanh nghiệp.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Trạng thái: <strong>Lưu trữ an toàn</strong></div>
            <div className="text-[11px] text-slate-500">{health?.integrations?.firebase?.noteVi}</div>
          </div>
        </div>

        {/* Google Workspace Integration */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
              <Mail className="w-6 h-6" />
            </div>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
              {health?.integrations?.googleWorkspace?.status || 'SIMULATED_MODE'}
            </span>
          </div>

          <div>
            <h3 className="font-bold text-sm text-slate-900">Google Workspace</h3>
            <p className="text-xs text-slate-500 mt-1">
              Tạo thư nháp Gmail, ghi đối soát Google Sheets, và lịch nhắc hạn Google Calendar.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Chế độ: <strong>Mô phỏng an toàn (Simulated Mode)</strong></div>
            <div className="text-[11px] text-slate-500">{health?.integrations?.googleWorkspace?.noteVi}</div>
          </div>
        </div>
      </div>

      {/* Configuration Guide Banner */}
      <div className="bg-slate-900 text-white rounded-xl p-6 shadow-sm space-y-3">
        <h4 className="font-bold text-sm flex items-center gap-2 text-teal-400">
          <ShieldCheck className="w-5 h-5" />
          <span>Bảo mật & Cấu hình môi trường sản xuất</span>
        </h4>
        <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
          Tất cả API key và khóa bí mật được lưu trữ hoàn toàn trên server trong tệp <code className="text-teal-300 bg-slate-800 px-1 py-0.5 rounded">.env</code>. Hệ thống không bao giờ để lộ thông tin xác thực ra ngoài trình duyệt. Khi trình diễn công khai, chế độ <strong>Sample Replay</strong> và <strong>Simulated Mode</strong> được kích hoạt tự động để bảo đảm an toàn và không phát sinh chi phí ngoài ý muốn.
        </p>
      </div>
    </div>
  );
};
