import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  FileText, 
  AlertTriangle, 
  CheckSquare, 
  History, 
  Layers, 
  Settings,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';

export const Sidebar: React.FC = () => {
  const { t, lang } = useLang();

  const navItems = [
    { to: '/', label: t.nav.dashboard, icon: LayoutDashboard },
    { to: '/documents', label: t.nav.documents, icon: FileText },
    { to: '/risk-analysis', label: t.nav.riskAnalysis, icon: AlertTriangle },
    { to: '/actions', label: t.nav.actionCenter, icon: CheckSquare },
    { to: '/audit-log', label: t.nav.auditLog, icon: History },
    { to: '/integrations', label: t.nav.integrations, icon: Layers },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-6 gap-3 border-b border-slate-800/80 bg-slate-950/40">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center text-white shadow-md shadow-teal-500/20">
          <ShieldCheck className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="font-bold text-lg text-white tracking-tight flex items-center gap-1.5">
            {t.brand.name}
            <span className="text-[10px] font-semibold bg-teal-500/20 text-teal-300 px-1.5 py-0.5 rounded border border-teal-500/30">
              MVP
            </span>
          </h1>
          <p className="text-[11px] text-slate-400 font-medium">
            {lang === 'vi' ? 'Trí tuệ Chi tiêu' : 'Spending Intelligence'}
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-teal-600/20 text-teal-400 border border-teal-500/30'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`
            }
          >
            <item.icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Philosophy banner */}
      <div className="p-4 m-3 rounded-xl bg-slate-800/50 border border-slate-700/60 text-xs text-slate-400 space-y-2">
        <div className="flex items-center gap-1.5 text-teal-400 font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Triết lý SoiChi</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-300">
          <strong>AI phân tích. Con người xác thực.</strong> Hệ thống chỉ thực thi hành động đã được duyệt.
        </p>
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-800/80 text-[11px] text-slate-500 flex items-center justify-between">
        <span>DevFest Hanoi 2026</span>
        <span className="text-teal-400/80 font-mono">v1.0.0</span>
      </div>
    </aside>
  );
};
