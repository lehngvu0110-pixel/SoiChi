import React, { useState } from 'react';
import { HistoricalMatch } from '@soichi/shared';
import { 
  GitCompare, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Check, 
  Layers, 
  Calendar, 
  FileText,
  HelpCircle 
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';

interface Gate2HistoricalProps {
  matches: HistoricalMatch[];
  onConfirm: (confirmedMatches: HistoricalMatch[], notes?: string) => void;
  isLoading?: boolean;
}

export const Gate2Historical: React.FC<Gate2HistoricalProps> = ({
  matches: initialMatches,
  onConfirm,
  isLoading = false,
}) => {
  const { t } = useLang();
  const [matches, setMatches] = useState<HistoricalMatch[]>(initialMatches);
  const [notes, setNotes] = useState('');

  const toggleAcceptMatch = (index: number) => {
    setMatches(prev => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        userAccepted: !copy[index].userAccepted,
        userRejected: false,
      };
      return copy;
    });
  };

  const toggleRejectMatch = (index: number) => {
    setMatches(prev => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        userRejected: !copy[index].userRejected,
        userAccepted: false,
        isMatched: false,
      };
      return copy;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Notification */}
      <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
        <GitCompare className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
        <div className="text-xs text-teal-900 leading-relaxed">
          <strong className="font-semibold block text-sm mb-0.5">
            {t.workflow.gate2.title}
          </strong>
          {t.workflow.gate2.subtitle}
        </div>
      </div>

      {/* Comparison Cards List */}
      <div className="space-y-4">
        {matches.map((match, idx) => {
          const isNormalized = match.historicalPackaging !== match.currentPackaging && match.historicalPackaging;
          const isSamePrice = match.normalizedHistoricalUnitPrice === match.normalizedCurrentUnitPrice;
          const isPriceIncreased = match.normalizedCurrentUnitPrice > match.normalizedHistoricalUnitPrice;

          return (
            <div
              key={match.id || idx}
              className={`bg-white rounded-xl border p-6 shadow-sm transition-all ${
                match.userRejected
                  ? 'border-slate-300 bg-slate-50 opacity-70'
                  : match.isMatched
                  ? 'border-teal-200 hover:border-teal-300'
                  : 'border-amber-200 bg-amber-50/30'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {match.productName}
                    </span>
                    {match.sku && (
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                        SKU: {match.sku}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>Chứng từ đối chứng: <strong>{match.sourceDocument}</strong></span>
                    {match.sourceDate && (
                      <>
                        <span>•</span>
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{match.sourceDate}</span>
                      </>
                    )}
                  </p>
                </div>

                {/* Match Status Badge */}
                <div className="flex items-center gap-2">
                  {match.isMatched ? (
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.workflow.gate2.matchedBaseline}</span>
                    </span>
                  ) : (
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>{t.workflow.gate2.noBaseline}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Price Details Grid */}
              {match.isMatched ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 text-xs">
                  {/* Historical Box */}
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <span className="text-slate-500 font-medium block">Đơn giá lịch sử kỳ trước:</span>
                    <div className="font-mono text-base font-bold text-slate-800">
                      {match.historicalPrice.toLocaleString('vi-VN')} VND
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Đơn vị: {match.historicalUnit} ({match.historicalPackaging || 'Đóng gói chuẩn'})
                    </div>
                    {match.normalizedHistoricalUnitPrice !== match.historicalPrice && (
                      <div className="text-[11px] font-semibold text-teal-700 pt-1 border-t border-slate-200">
                        Chuẩn hóa: {match.normalizedHistoricalUnitPrice.toLocaleString('vi-VN')} VND/{match.historicalUnit}
                      </div>
                    )}
                  </div>

                  {/* Current Box */}
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                    <span className="text-slate-500 font-medium block">Đơn giá báo đợt này:</span>
                    <div className={`font-mono text-base font-bold ${
                      isPriceIncreased ? 'text-amber-700' : 'text-slate-800'
                    }`}>
                      {match.currentPrice.toLocaleString('vi-VN')} VND
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Đơn vị: {match.currentUnit} ({match.currentPackaging || 'Đóng gói mới'})
                    </div>
                    {match.normalizedCurrentUnitPrice !== match.currentPrice && (
                      <div className="text-[11px] font-semibold text-teal-700 pt-1 border-t border-slate-200">
                        Chuẩn hóa: {match.normalizedCurrentUnitPrice.toLocaleString('vi-VN')} VND/{match.historicalUnit}
                      </div>
                    )}
                  </div>

                  {/* Normalization & Differential Result */}
                  <div className="p-3 rounded-lg bg-teal-50/50 border border-teal-200 space-y-1 flex flex-col justify-center">
                    <span className="text-teal-900 font-semibold block">Kết quả đối chiếu:</span>
                    {isSamePrice ? (
                      <div className="text-xs font-bold text-emerald-700">
                        ✓ Đơn vị cơ sở bằng nhau (0% tăng giá)
                        <div className="text-[10px] text-slate-600 font-normal mt-0.5">
                          {t.workflow.gate2.normalizedNotice}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-amber-800">
                        ⚠ Chênh lệch: +{(match.normalizedCurrentUnitPrice - match.normalizedHistoricalUnitPrice).toLocaleString('vi-VN')} VND/{match.historicalUnit}
                        <div className="text-[10px] text-amber-700 font-normal mt-0.5">
                          Tăng: +{(((match.normalizedCurrentUnitPrice - match.normalizedHistoricalUnitPrice) / match.normalizedHistoricalUnitPrice) * 100).toFixed(1)}%
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pt-4 text-xs text-amber-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    Chưa tìm thấy báo giá hoặc hợp đồng cũ của sản phẩm này. Hệ thống không suy đoán bừa bãi.
                  </span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-end gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => toggleRejectMatch(idx)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors flex items-center gap-1.5 ${
                    match.userRejected
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <XCircle className="w-4 h-4" />
                  <span>{match.userRejected ? 'Đã bác bỏ đối chiếu' : t.workflow.gate2.rejectMatch}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleAcceptMatch(idx)}
                  disabled={!match.isMatched}
                  className={`px-3.5 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1.5 disabled:opacity-40 ${
                    match.userAccepted || match.isMatched
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{match.userAccepted ? 'Đã xác nhận' : t.workflow.gate2.acceptMatch}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirmation Footer */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
        <div className="text-xs text-slate-500">
          Xác thực căn cứ lịch sử trước khi chuyển qua công cụ phân tích rủi ro.
        </div>

        <button
          type="button"
          onClick={() => onConfirm(matches, notes)}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-md shadow-teal-600/20 transition-all disabled:opacity-50"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{t.workflow.gate2.confirmGate2}</span>
        </button>
      </div>
    </div>
  );
};
