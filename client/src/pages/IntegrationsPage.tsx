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
  ExternalLink,
  Key,
  LogOut,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';

export const IntegrationsPage: React.FC = () => {
  const { t } = useLang();
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [oauthToken, setOauthToken] = useState<string | null>(api.getOAuthToken());
  const [customTokenInput, setCustomTokenInput] = useState('');
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  useEffect(() => {
    // Check URL parameters for OAuth redirect results
    const params = new URLSearchParams(window.location.search);
    const token = params.get('access_token');
    const success = params.get('oauth_success');
    const error = params.get('oauth_error');

    if (success && token) {
      api.saveOAuthToken(token);
      setOauthToken(token);
      setAuthMessage('Đã kết nối tài khoản Google Workspace OAuth 2.0 thành công!');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (error) {
      setAuthMessage(`Lỗi xác thực OAuth: ${decodeURIComponent(error)}`);
    }

    api.getHealth()
      .then(setHealth)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleConnectGoogle = async () => {
    try {
      setAuthMessage('Đang lấy URL xác thực Google Identity Services...');
      const res = await api.getGoogleAuthUrl();
      if (res.configured && res.authUrl) {
        window.location.href = res.authUrl;
      } else {
        setAuthMessage(res.message || 'Chưa cấu hình Google Client ID trong .env. Bạn có thể dán Access Token thủ công để thử nghiệm.');
        setShowTokenInput(true);
      }
    } catch (err: any) {
      setAuthMessage(`Lỗi: ${err.message}`);
    }
  };

  const handleSaveCustomToken = () => {
    if (!customTokenInput.trim()) return;
    api.saveOAuthToken(customTokenInput.trim());
    setOauthToken(customTokenInput.trim());
    setCustomTokenInput('');
    setShowTokenInput(false);
    setAuthMessage('Đã lưu Google Access Token thành công.');
  };

  const handleDisconnect = () => {
    api.clearOAuthToken();
    setOauthToken(null);
    setAuthMessage('Đã ngắt kết nối tài khoản Google.');
  };

  const isConnected = Boolean(oauthToken);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Layers className="w-5 h-5 text-teal-600" />
          <span>Tích hợp Hệ thống & Dịch vụ Google Cloud</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Trạng thái kết nối thời gian thực của Gemini Multimodal API, Firebase Firestore, Google Identity Services (OAuth 2.0) và Google Workspace APIs
        </p>
      </div>

      {/* Notification Banner */}
      {authMessage && (
        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center justify-between">
          <span>{authMessage}</span>
          <button 
            type="button" 
            onClick={() => setAuthMessage(null)} 
            className="text-teal-700 font-bold hover:underline ml-4"
          >
            Đóng
          </button>
        </div>
      )}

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
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
              health?.integrations?.firebase?.status === 'CONNECTED'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-teal-50 text-teal-800 border border-teal-200'
            }`}>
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
            <div>
              Trạng thái: <strong>{health?.integrations?.firebase?.status === 'CONNECTED' ? 'Đã kết nối Firestore Cloud' : 'Lưu trữ cục bộ an toàn'}</strong>
            </div>
            <div className="text-[11px] text-slate-500">{health?.integrations?.firebase?.noteVi}</div>
          </div>
        </div>

        {/* Google Workspace & Identity Services */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
              <Mail className="w-6 h-6" />
            </div>
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
              isConnected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-blue-50 text-blue-800 border-blue-200'
            }`}>
              {isConnected ? 'OAUTH_CONNECTED' : (health?.integrations?.googleWorkspace?.status || 'SIMULATED_MODE')}
            </span>
          </div>

          <div>
            <h3 className="font-bold text-sm text-slate-900">Google Identity & Workspace</h3>
            <p className="text-xs text-slate-500 mt-1">
              Xác thực OAuth 2.0 / GIS và thực thi Gmail API, Google Sheets API, Google Calendar API.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
            <div>Chế độ: <strong>{isConnected ? 'Trực tiếp (Live Authenticated)' : 'Mô phỏng an toàn (Simulated)'}</strong></div>
            <div className="text-[11px] text-slate-500">
              {isConnected ? 'Đã cấp quyền truy cập Gmail, Sheets và Calendar' : (health?.integrations?.googleWorkspace?.noteVi || 'Mô phỏng an toàn')}
            </div>
          </div>
        </div>
      </div>

      {/* Google Workspace APIs Interactive Status */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Key className="w-4 h-4 text-teal-600" />
              <span>Google Identity Services (OAuth 2.0) & Workspace APIs Control</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kết nối tài khoản Google để thực thi hành động thật trên Gmail, Google Sheets và Google Calendar.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isConnected ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-all"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Ngắt kết nối Google</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-all"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Kết nối Google Workspace</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTokenInput(!showTokenInput)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-all"
                >
                  Nhập Token
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Manual Token Input Dialog */}
        {showTokenInput && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              Nhập Google OAuth 2.0 Access Token (Dành cho kiểm thử hoặc môi trường Sandbox):
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                placeholder="ya29.a0..."
                value={customTokenInput}
                onChange={(e) => setCustomTokenInput(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg outline-none focus:border-teal-500"
              />
              <button
                type="button"
                onClick={handleSaveCustomToken}
                className="px-4 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Lưu Token
              </button>
              <button
                type="button"
                onClick={() => setShowTokenInput(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {/* Individual API Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {/* Gmail API */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-800 font-semibold text-xs">
                <Mail className="w-4 h-4 text-rose-500" />
                <span>Gmail API (v1)</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                LIVE_READY
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Tạo thư nháp gửi nhà cung cấp yêu cầu giải trình chênh lệch giá, bảo vệ đàm phán doanh nghiệp.
            </p>
          </div>

          {/* Google Sheets API */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-800 font-semibold text-xs">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Google Sheets API (v4)</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                LIVE_READY
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Ghi nhận dòng đối soát chi tiêu, số hóa đơn, số tiền và mã băm bằng chứng vào sổ cái Google Sheets.
            </p>
          </div>

          {/* Google Calendar API */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-800 font-semibold text-xs">
                <Calendar className="w-4 h-4 text-blue-500" />
                <span>Google Calendar API (v3)</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                LIVE_READY
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Lên lịch sự kiện nhắc hạn thanh toán trước 24 giờ trên Google Calendar cá nhân / phòng kế toán.
            </p>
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
