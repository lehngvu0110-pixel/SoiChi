import React, { useState } from 'react';
import { 
  ExtractedDocumentData, 
  ExtractedLineItem 
} from '@soichi/shared';
import { 
  FileText, 
  CheckCircle2, 
  Edit3, 
  AlertCircle, 
  ExternalLink,
  Plus,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { useLang } from '../../contexts/LanguageContext';

interface Gate1VerificationProps {
  documentUrl?: string;
  extractedData: ExtractedDocumentData;
  onConfirm: (updatedData: ExtractedDocumentData, isEdited: boolean) => void;
  isLoading?: boolean;
}

export const Gate1Verification: React.FC<Gate1VerificationProps> = ({
  documentUrl,
  extractedData,
  onConfirm,
  isLoading = false,
}) => {
  const { t } = useLang();
  const [data, setData] = useState<ExtractedDocumentData>(extractedData);
  const [isEditing, setIsEditing] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Field change handler
  const handleFieldChange = (field: keyof ExtractedDocumentData, value: any) => {
    setData(prev => ({ ...prev, [field]: value }));
    setHasChanges(true);
  };

  // Line item change handler
  const handleItemChange = (index: number, field: keyof ExtractedLineItem, value: any) => {
    setData(prev => {
      const items = [...prev.lineItems];
      const current = { ...items[index], [field]: value };

      // Re-calculate line total if qty or price changed
      if (field === 'quantity' || field === 'unitPrice' || field === 'discount') {
        const q = Number(current.quantity) || 0;
        const p = Number(current.unitPrice) || 0;
        const d = Number(current.discount) || 0;
        current.lineTotal = Math.max(0, q * p - d);
      }

      items[index] = current;

      // Re-calculate subtotal and grand total
      const newSubtotal = items.reduce((sum, it) => sum + (Number(it.lineTotal) || 0), 0);
      const vatRate = current.vatRate || 10;
      const newVat = Math.round(newSubtotal * (vatRate / 100));
      const newTotal = newSubtotal + newVat;

      return {
        ...prev,
        lineItems: items,
        subtotal: newSubtotal,
        vatAmount: newVat,
        totalAmount: newTotal,
      };
    });
    setHasChanges(true);
  };

  const handleConfirm = () => {
    onConfirm(data, hasChanges);
  };

  const handleReset = () => {
    setData(extractedData);
    setHasChanges(false);
    setIsEditing(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Notification */}
      <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
        <div className="text-xs text-teal-900 leading-relaxed">
          <strong className="font-semibold block text-sm mb-0.5">
            {t.workflow.gate1.title}
          </strong>
          {t.workflow.gate1.subtitle}
        </div>
      </div>

      {/* Split-screen Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Original Document Preview (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col h-[700px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-teal-600" />
              <span>{t.workflow.gate1.originalPreview}</span>
            </h3>
            {documentUrl && (
              <a
                href={documentUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-teal-600 hover:text-teal-800 font-semibold inline-flex items-center gap-1"
              >
                <span>Mở tệp gốc</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <div className="flex-1 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center relative">
            {documentUrl?.endsWith('.pdf') ? (
              <iframe
                src={`${documentUrl}#toolbar=0&navpanes=0`}
                className="w-full h-full border-0"
                title="Document Preview"
              />
            ) : documentUrl ? (
              <img
                src={documentUrl}
                alt="Document Preview"
                className="max-w-full max-h-full object-contain p-2"
              />
            ) : (
              <div className="text-center p-6 text-slate-400">
                <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p className="text-xs">Chưa có tệp tài liệu gốc</p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Editable Extracted Form & Line Items (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col h-[700px] overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>{t.workflow.gate1.extractedForm}</span>
                {hasChanges && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                    Đã chỉnh sửa
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kiểm tra thông tin nhà cung cấp, ngày chứng từ và danh mục dòng hàng.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-500" />
              <span>{isEditing ? 'Đóng chế độ sửa' : 'Hiệu chỉnh'}</span>
            </button>
          </div>

          {/* Form Fields Grid */}
          <div className="grid grid-cols-2 gap-4 text-xs mb-6">
            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                {t.workflow.gate1.supplierName}:
              </label>
              <input
                type="text"
                disabled={!isEditing}
                value={data.supplierName}
                onChange={(e) => handleFieldChange('supplierName', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 font-medium focus:bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                {t.workflow.gate1.taxId}:
              </label>
              <input
                type="text"
                disabled={!isEditing}
                value={data.supplierTaxId}
                onChange={(e) => handleFieldChange('supplierTaxId', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 font-medium focus:bg-white focus:ring-2 focus:ring-teal-500 outline-none font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                {t.workflow.gate1.docNumber}:
              </label>
              <input
                type="text"
                disabled={!isEditing}
                value={data.documentNumber}
                onChange={(e) => handleFieldChange('documentNumber', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 font-medium focus:bg-white focus:ring-2 focus:ring-teal-500 outline-none font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                Loại chứng từ:
              </label>
              <select
                disabled={!isEditing}
                value={data.documentType}
                onChange={(e) => handleFieldChange('documentType', e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 font-medium focus:bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              >
                <option value="QUOTATION">Báo giá (QUOTATION)</option>
                <option value="INVOICE">Hóa đơn (INVOICE)</option>
                <option value="RECEIPT">Phiếu thu (RECEIPT)</option>
                <option value="PAYMENT_ORDER">Ủy nhiệm chi (PAYMENT_ORDER)</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                {t.workflow.gate1.issueDate}:
              </label>
              <input
                type="date"
                disabled={!isEditing}
                value={data.issueDate}
                onChange={(e) => handleFieldChange('issueDate', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 font-medium focus:bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 block mb-1">
                {t.workflow.gate1.dueDate}:
              </label>
              <input
                type="date"
                disabled={!isEditing}
                value={data.dueDate || ''}
                onChange={(e) => handleFieldChange('dueDate', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 disabled:bg-slate-100 disabled:text-slate-700 font-medium focus:bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2 mb-6 flex-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {t.workflow.gate1.itemsTable}:
            </h4>
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5">Tên hàng / SKU</th>
                    <th className="p-2.5 w-20">ĐVT</th>
                    <th className="p-2.5 w-20 text-right">SL</th>
                    <th className="p-2.5 w-28 text-right">Đơn giá (đ)</th>
                    <th className="p-2.5 w-28 text-right">Thành tiền (đ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.lineItems.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50/50">
                      <td className="p-2.5">
                        <input
                          type="text"
                          disabled={!isEditing}
                          value={item.description}
                          onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                          className="w-full font-medium text-slate-900 bg-transparent disabled:border-none border border-slate-300 rounded px-1.5 py-0.5 outline-none"
                        />
                        {item.packaging && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Quy cách: {item.packaging}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5">
                        <input
                          type="text"
                          disabled={!isEditing}
                          value={item.unit}
                          onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                          className="w-full text-slate-600 bg-transparent disabled:border-none border border-slate-300 rounded px-1.5 py-0.5 outline-none"
                        />
                      </td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          disabled={!isEditing}
                          value={item.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', parseFloat(e.target.value))}
                          className="w-full text-right font-bold text-slate-800 bg-transparent disabled:border-none border border-slate-300 rounded px-1.5 py-0.5 outline-none"
                        />
                      </td>
                      <td className="p-2.5 text-right font-mono font-medium">
                        <input
                          type="number"
                          disabled={!isEditing}
                          value={item.unitPrice}
                          onChange={(e) => handleItemChange(idx, 'unitPrice', parseFloat(e.target.value))}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent disabled:border-none border border-slate-300 rounded px-1.5 py-0.5 outline-none"
                        />
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                        {item.lineTotal.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Financial Totals Summary */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs mb-6">
            <div className="flex justify-between text-slate-600">
              <span>Tổng tiền hàng (chưa VAT):</span>
              <span className="font-mono font-bold">{data.subtotal.toLocaleString('vi-VN')} VND</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Thuế GTGT (VAT):</span>
              <span className="font-mono font-bold">{data.vatAmount.toLocaleString('vi-VN')} VND</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-teal-900 pt-2 border-t border-slate-200">
              <span>TỔNG CỘNG THANH TOÁN:</span>
              <span className="font-mono font-extrabold text-base text-teal-700">
                {data.totalAmount.toLocaleString('vi-VN')} VND
              </span>
            </div>
          </div>

          {/* Invalidation Warning */}
          {hasChanges && (
            <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{t.workflow.gate1.editNotice}</span>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between mt-auto">
            {hasChanges ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Hoàn tác thay đổi</span>
              </button>
            ) : <div />}

            <button
              type="button"
              onClick={handleConfirm}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-md shadow-teal-600/20 transition-all disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t.workflow.gate1.confirmGate1}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
