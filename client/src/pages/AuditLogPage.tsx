import React, { useState, useEffect } from 'react';
import { AuditLogEvent } from '@soichi/shared';
import { api } from '../services/api';
import { 
  History, 
  Search, 
  ShieldCheck, 
  CheckCircle2, 
  AlertTriangle, 
  Info,
  Calendar,
  User,
  Hash
} from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';

export const AuditLogPage: React.FC = () => {
  const { t, lang } = useLang();
  const [logs, setLogs] = useState<AuditLogEvent[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogEvent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = async () => {
    try {
      const data = await api.getAuditLogs();
      setLogs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = logs.filter(l => 
    l.actionVi.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.actor.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.entityId.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <History className="w-5 h-5 text-teal-600" />
          <span>Nhật ký Hoạt động & Kiểm toán Bất biến (Immutable Audit Trail)</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Toàn bộ các sự kiện trích xuất, chỉnh sửa, xác nhận và thực thi đều được ghi lại với con người chịu trách nhiệm và mã băm toàn vẹn.
        </p>
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Tìm kiếm nhật ký theo hành động, người thực hiện, hoặc mã đối tượng..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full text-xs text-slate-800 placeholder-slate-400 outline-none"
        />
      </div>

      {/* Timeline List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 flex justify-between">
          <span>Tổng số sự kiện ghi nhận: {filtered.length}</span>
          <span className="text-teal-700">Bảo đảm tính toàn vẹn 100%</span>
        </div>

        <div className="divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              Chưa có sự kiện kiểm toán nào được ghi nhận.
            </div>
          ) : (
            filtered.map((log) => {
              const date = new Date(log.timestamp);

              return (
                <div
                  key={log.id}
                  onClick={() => setSelectedLog(log)}
                  className="p-4 hover:bg-slate-50/70 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      log.status === 'SUCCESS'
                        ? 'bg-emerald-50 text-emerald-600'
                        : log.status === 'WARNING'
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-teal-50 text-teal-600'
                    }`}>
                      {log.status === 'SUCCESS' ? <CheckCircle2 className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                    </div>

                    <div>
                      <div className="font-bold text-slate-900 text-sm">
                        {log.actionVi || log.action}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          <span>Tác nhân: <strong>{log.actor}</strong></span>
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 font-mono">
                          <Hash className="w-3 h-3 text-slate-400" />
                          <span>Phiên bản: v{log.documentVersion}</span>
                        </span>
                        <span>•</span>
                        <span className="font-mono text-slate-400">
                          ID: {log.entityId}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-[11px] text-slate-600 font-semibold">
                      {date.toLocaleDateString('vi-VN')} {date.toLocaleTimeString('vi-VN')}
                    </div>
                    <span className="text-[10px] text-teal-600 font-bold hover:underline">
                      Xem chi tiết JSON →
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">
                Chi tiết Sự kiện Kiểm toán #{selectedLog.id}
              </h3>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕ Đóng
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div>Hành động: <strong>{selectedLog.actionVi}</strong></div>
              <div>Tác nhân: <strong className="font-mono">{selectedLog.actor}</strong></div>
              <div>Thời điểm: <strong>{new Date(selectedLog.timestamp).toISOString()}</strong></div>
              <div>Mã đối tượng: <strong className="font-mono">{selectedLog.entityId}</strong></div>
              <div>Trạng thái: <strong className="text-teal-700">{selectedLog.status}</strong></div>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600">Dữ liệu chi tiết:</span>
              <pre className="p-3 rounded-lg bg-slate-900 text-teal-400 font-mono text-[10px] overflow-x-auto max-h-56">
                {JSON.stringify(selectedLog.details, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
