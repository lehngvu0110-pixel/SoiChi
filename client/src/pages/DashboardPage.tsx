import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Clock, 
  AlertTriangle, 
  CheckSquare, 
  TrendingUp, 
  CheckCircle2, 
  Sparkles, 
  Upload, 
  ArrowRight,
  ShieldCheck,
  Calendar,
  Layers,
  ChevronRight
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { DashboardMetrics, AuditLogEvent } from '@soichi/shared';
import { api } from '../services/api';
import { useLang } from '../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';

interface DashboardPageProps {
  onOpenDemo: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenDemo }) => {
  const { t, lang } = useLang();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalDocuments: 0,
    awaitingVerification: 0,
    riskFindingsCount: 0,
    pendingApprovals: 0,
    potentialExposureVnd: 0,
    completedActions: 0,
    isDemoMode: true,
  });

  const [recentLogs, setRecentLogs] = useState<AuditLogEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [dash, logs] = await Promise.all([
          api.getDashboard().catch(() => null),
          api.getAuditLogs().catch(() => []),
        ]);
        if (dash) setMetrics(dash);
        if (logs) setRecentLogs(logs.slice(0, 6));
      } catch (err) {
        console.error('Error loading dashboard:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Use dynamic spending and risk data from authoritative API results
  const spendingData = metrics.spendingByCategory && metrics.spendingByCategory.length > 0
    ? metrics.spendingByCategory
    : [];

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Hero Banner with Call to Actions */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white rounded-2xl p-8 shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-teal-500/10 to-transparent pointer-events-none" />

        <div className="max-w-2xl space-y-4 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-semibold border border-teal-500/30">
            <ShieldCheck className="w-4 h-4" />
            <span>Google DevFest Cloud Buildathon Hanoi 2026</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white leading-tight">
            {t.brand.name} — {t.brand.tagline}
          </h1>

          <p className="text-slate-300 text-sm leading-relaxed">
            {t.brand.subtitle}
          </p>

          {/* TWO HIGHLY VISIBLE BUTTONS (MANDATORY REQUIREMENT) */}
          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              onClick={() => navigate('/documents')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-slate-900 text-xs font-bold shadow-lg hover:bg-slate-100 transition-all transform hover:-translate-y-0.5"
            >
              <Upload className="w-4 h-4 text-teal-600" />
              <span>{t.nav.uploadButton}</span>
            </button>

            <button
              onClick={onOpenDemo}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white text-xs font-extrabold shadow-lg shadow-teal-500/25 transition-all transform hover:-translate-y-0.5"
            >
              <Sparkles className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span>{t.nav.demoButton}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Total Documents */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              {t.dashboard.kpi.totalDocs}
            </span>
            <div className="text-2xl font-extrabold text-slate-900">
              {metrics.totalDocuments}
            </div>
            <span className="text-[11px] text-teal-700 font-medium">100% tài liệu số hóa</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        {/* Awaiting Verification */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              {t.dashboard.kpi.awaitingVerification}
            </span>
            <div className="text-2xl font-extrabold text-amber-600">
              {metrics.awaitingVerification}
            </div>
            <span className="text-[11px] text-slate-500">Cần kiểm tra trước khi duyệt</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        {/* Risk Findings */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              {t.dashboard.kpi.riskFindings}
            </span>
            <div className="text-2xl font-extrabold text-rose-600">
              {metrics.riskFindingsCount}
            </div>
            <span className="text-[11px] text-rose-700 font-medium">Bất thường & tăng giá</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        {/* Pending Approvals */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              {t.dashboard.kpi.pendingApprovals}
            </span>
            <div className="text-2xl font-extrabold text-blue-600">
              {metrics.pendingApprovals}
            </div>
            <span className="text-[11px] text-slate-500">Thư giải trình & nhắc việc</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <CheckSquare className="w-6 h-6" />
          </div>
        </div>

        {/* Potential Expense Exposure in VND */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              {t.dashboard.kpi.potentialExposure}
            </span>
            <div className="text-xl font-extrabold text-teal-700 font-mono">
              {metrics.potentialExposureVnd.toLocaleString('vi-VN')} VND
            </div>
            <span className="text-[11px] text-slate-500">Ước tính có thể tiết kiệm</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        {/* Completed Actions */}
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              {t.dashboard.kpi.completedActions}
            </span>
            <div className="text-2xl font-extrabold text-emerald-600">
              {metrics.completedActions}
            </div>
            <span className="text-[11px] text-emerald-700 font-medium">Đã ghi nhật ký & đối soát</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Analytics Charts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Spending Category Chart (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-600" />
              <span>{t.dashboard.spendingTrend}</span>
            </h3>
            <span className="text-xs text-slate-400">Dữ liệu kiểm soát gần đây</span>
          </div>

          <div className="h-64 w-full flex items-center justify-center">
            {spendingData.length === 0 ? (
              <div className="text-center p-6 text-slate-400 text-xs">
                <Layers className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="font-semibold text-slate-600">Chưa có dữ liệu phân loại chi tiêu</p>
                <p className="mt-1">Tải lên chứng từ hoặc chạy kịch bản Demo để bắt đầu tổng hợp.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={spendingData} layout="vertical" margin={{ top: 10, right: 30, left: 40, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                  <XAxis type="number" tickFormatter={(val) => `${(val / 1000000).toFixed(1)}M`} />
                  <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 11 }} />
                  <Tooltip 
                    formatter={(val: number) => [`${val.toLocaleString('vi-VN')} VND`, 'Số tiền']}
                  />
                  <Bar dataKey="value" fill="#0D9488" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Recent Activity Timeline (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              <span>{t.dashboard.recentActivity}</span>
            </h3>
            <button
              onClick={() => navigate('/audit-log')}
              className="text-xs text-teal-600 hover:text-teal-800 font-semibold inline-flex items-center gap-1"
            >
              <span>Xem tất cả</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto space-y-3">
            {recentLogs.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                {t.dashboard.emptyActivity}
              </div>
            ) : (
              recentLogs.map((log) => (
                <div key={log.id} className="pt-2 text-xs flex items-start gap-3">
                  <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                    log.status === 'SUCCESS' ? 'bg-emerald-500' : log.status === 'WARNING' ? 'bg-amber-500' : 'bg-blue-500'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-800 truncate">
                      {log.actionVi || log.action}
                    </p>
                    <div className="text-[10px] text-slate-400 mt-0.5 flex items-center justify-between">
                      <span>Người thực hiện: {log.actor}</span>
                      <span>{new Date(log.timestamp).toLocaleTimeString('vi-VN')}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
