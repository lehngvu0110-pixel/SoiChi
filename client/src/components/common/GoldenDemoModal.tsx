import React, { useState } from 'react';
import { 
  X, 
  Sparkles, 
  TrendingUp, 
  PackageCheck, 
  CopyCheck, 
  Cpu, 
  FileCheck2, 
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';

interface GoldenDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunch: (scenario: 'SCENARIO_A' | 'SCENARIO_B' | 'SCENARIO_C', mode: 'REPLAY' | 'LIVE') => void;
  isLoading?: boolean;
}

export const GoldenDemoModal: React.FC<GoldenDemoModalProps> = ({
  isOpen,
  onClose,
  onLaunch,
  isLoading = false,
}) => {
  const { t } = useLang();
  const [selectedScenario, setSelectedScenario] = useState<'SCENARIO_A' | 'SCENARIO_B' | 'SCENARIO_C'>('SCENARIO_A');
  const [selectedMode, setSelectedMode] = useState<'REPLAY' | 'LIVE'>('REPLAY');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-6 flex items-start justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-xs font-semibold border border-teal-500/30">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>DevFest Cloud Buildathon Hanoi 2026</span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              {t.demoModal.title}
            </h2>
            <p className="text-xs text-slate-300">
              {t.demoModal.subtitle}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-700/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          {/* Scenario Selection */}
          <div className="space-y-3">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Chọn Kịch bản Kiểm thử / Select Scenario:
            </label>
            <div className="grid grid-cols-1 gap-3">
              {/* Scenario A */}
              <button
                type="button"
                onClick={() => setSelectedScenario('SCENARIO_A')}
                className={`text-left p-4 rounded-xl border-2 transition-all flex items-start gap-4 ${
                  selectedScenario === 'SCENARIO_A'
                    ? 'border-teal-600 bg-teal-50/50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className={`p-2.5 rounded-lg shrink-0 ${
                  selectedScenario === 'SCENARIO_A' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {t.demoModal.scenarioA.title}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      +27.6% (2.76M đ)
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {t.demoModal.scenarioA.desc}
                  </p>
                </div>
              </button>

              {/* Scenario B */}
              <button
                type="button"
                onClick={() => setSelectedScenario('SCENARIO_B')}
                className={`text-left p-4 rounded-xl border-2 transition-all flex items-start gap-4 ${
                  selectedScenario === 'SCENARIO_B'
                    ? 'border-teal-600 bg-teal-50/50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className={`p-2.5 rounded-lg shrink-0 ${
                  selectedScenario === 'SCENARIO_B' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {t.demoModal.scenarioB.title}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Tăng 0% (Hợp lệ)
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {t.demoModal.scenarioB.desc}
                  </p>
                </div>
              </button>

              {/* Scenario C */}
              <button
                type="button"
                onClick={() => setSelectedScenario('SCENARIO_C')}
                className={`text-left p-4 rounded-xl border-2 transition-all flex items-start gap-4 ${
                  selectedScenario === 'SCENARIO_C'
                    ? 'border-teal-600 bg-teal-50/50 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className={`p-2.5 rounded-lg shrink-0 ${
                  selectedScenario === 'SCENARIO_C' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  <CopyCheck className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {t.demoModal.scenarioC.title}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                      Trùng lặp MST/Số HĐ
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {t.demoModal.scenarioC.desc}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Engine Mode Selection */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              {t.demoModal.modeSelection}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedMode('REPLAY')}
                className={`p-3 rounded-lg border text-left text-xs transition-all ${
                  selectedMode === 'REPLAY'
                    ? 'bg-white border-teal-600 shadow-sm font-semibold text-teal-800'
                    : 'border-slate-200 hover:bg-white text-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <FileCheck2 className="w-4 h-4 text-teal-600" />
                  <span>Sample Replay</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Xác thực tức thì, không tốn quota API
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMode('LIVE')}
                className={`p-3 rounded-lg border text-left text-xs transition-all ${
                  selectedMode === 'LIVE'
                    ? 'bg-white border-teal-600 shadow-sm font-semibold text-teal-800'
                    : 'border-slate-200 hover:bg-white text-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <Cpu className="w-4 h-4 text-teal-600" />
                  <span>Live Gemini 2.5 Flash</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Gọi API Multimodal trực tiếp từ khóa server
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex items-center justify-between">
          <a
            href={
              selectedScenario === 'SCENARIO_B'
                ? '/fixtures/scenario-b-packaging-norm.pdf'
                : selectedScenario === 'SCENARIO_C'
                ? '/fixtures/scenario-c-duplicate-invoice.pdf'
                : '/fixtures/scenario-a-abc-tech.pdf'
            }
            target="_blank"
            rel="noreferrer"
            className="text-xs text-teal-700 hover:text-teal-900 font-medium inline-flex items-center gap-1 hover:underline"
          >
            <span>Tải/Xem tệp PDF mẫu</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Hủy / Cancel
            </button>
            <button
              onClick={() => onLaunch(selectedScenario, selectedMode)}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-md shadow-teal-600/20 transition-all disabled:opacity-50"
            >
              {isLoading ? (
                <span>Đang tải...</span>
              ) : (
                <>
                  <span>{t.demoModal.launchButton}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
