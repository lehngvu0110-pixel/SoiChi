import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { DocumentWorkflowState } from '@soichi/shared';
import { api } from '../services/api';
import { 
  FileText, 
  Search, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  ArrowRight,
  Plus
} from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';

export const DocumentsListPage: React.FC = () => {
  const { t, lang } = useLang();
  const navigate = useNavigate();

  const [documents, setDocuments] = useState<DocumentWorkflowState[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDocs();
  }, []);

  const loadDocs = async () => {
    try {
      const data = await api.getDocuments();
      setDocuments(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = documents.filter(d => 
    d.filename.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (d.verifiedData?.supplierName || d.extractedData?.supplierName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (d.verifiedData?.documentNumber || d.extractedData?.documentNumber || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Quản lý Chứng từ Chi tiêu
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Danh sách hóa đơn, báo giá và tình trạng xác thực qua các Cổng Kiểm soát
          </p>
        </div>

        <button
          onClick={() => navigate('/documents/upload')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-md shadow-teal-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Tải chứng từ mới</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Tìm kiếm theo tên nhà cung cấp, số chứng từ, hoặc tên tệp..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full text-xs text-slate-800 placeholder-slate-400 outline-none"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
            <tr>
              <th className="p-4">Chứng từ / Tên tệp</th>
              <th className="p-4">Nhà cung cấp</th>
              <th className="p-4">Số chứng từ</th>
              <th className="p-4">Ngày phát hành</th>
              <th className="p-4 text-right">Tổng thanh toán</th>
              <th className="p-4 text-center">Tiến độ xác thực</th>
              <th className="p-4 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400 text-xs">
                  Không tìm thấy chứng từ nào. Hãy bấm "Tải chứng từ mới" hoặc "Trải nghiệm Demo 90 giây".
                </td>
              </tr>
            ) : (
              filtered.map((doc) => {
                const data = doc.verifiedData || doc.extractedData;
                const isComplete = doc.gateStatuses[4] === 'VERIFIED';

                return (
                  <tr key={doc.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                        <div>
                          <span className="font-bold text-slate-900 block">{doc.filename}</span>
                          <span className="text-[10px] text-slate-400 font-mono">v{doc.version}</span>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-slate-700 font-medium">
                      {data?.supplierName || 'Đang trích xuất...'}
                    </td>
                    <td className="p-4 font-mono font-semibold text-slate-800">
                      {data?.documentNumber || '—'}
                    </td>
                    <td className="p-4 text-slate-600">
                      {data?.issueDate || '—'}
                    </td>
                    <td className="p-4 text-right font-mono font-bold text-slate-900">
                      {data ? `${data.totalAmount.toLocaleString('vi-VN')} VND` : '—'}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        isComplete
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-teal-50 text-teal-800 border border-teal-200'
                      }`}>
                        {isComplete ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        <span>Cổng {doc.currentGate}/4</span>
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-800 hover:underline"
                      >
                        <span>{isComplete ? 'Xem lại' : 'Tiếp tục xử lý'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
