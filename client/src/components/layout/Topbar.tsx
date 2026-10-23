import React from 'react';
import { 
  Sparkles, 
  RotateCcw, 
  Globe, 
  ShieldAlert, 
  PlusCircle 
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';

interface TopbarProps {
  onOpenDemoModal: () => void;
  onResetDemo: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenDemoModal, onResetDemo }) => {
  const { lang, toggleLang, t } = useLang();
  const navigate = useNavigate();

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 shadow-sm z-10">
      {/* Left section: Breadcrumb / Status */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
          <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse"></span>
          <span>{lang === 'vi' ? 'Chế độ Trình diễn Hackathon' : 'Hackathon Demo Mode'}</span>
        </div>
      </div>

      {/* Right section: Action Buttons */}
      <div className="flex items-center gap-3">
        {/* Reset Demo Button */}
        <button
          onClick={onResetDemo}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 rounded-lg transition-colors border border-slate-200"
          title="Xóa dữ liệu phiên thử nghiệm và nạp lại trạng thái ban đầu"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.nav.resetDemo}</span>
        </button>

        {/* Upload Document Quick Button */}
        <button
          onClick={() => navigate('/documents')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg shadow-sm transition-colors"
        >
          <PlusCircle className="w-4 h-4 text-teal-600" />
          <span>{t.nav.uploadButton}</span>
        </button>

        {/* 90s Golden Demo Button (MANDATORY & HIGHLY VISIBLE) */}
        <button
          onClick={onOpenDemoModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 rounded-lg shadow-md shadow-teal-600/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Sparkles className="w-4 h-4 text-amber-300 fill-amber-300 animate-bounce" />
          <span>{t.nav.demoButton}</span>
        </button>

        {/* Language Switcher */}
        <button
          onClick={toggleLang}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors"
          title="Chuyển đổi ngôn ngữ / Switch language"
        >
          <Globe className="w-3.5 h-3.5 text-slate-500" />
          <span>{lang.toUpperCase()}</span>
        </button>
      </div>
    </header>
  );
};
