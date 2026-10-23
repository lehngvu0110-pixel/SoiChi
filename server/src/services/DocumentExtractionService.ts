import { GoogleGenAI } from '@google/genai';
import { ExtractedDocumentData, ExtractedDocumentDataSchema } from '@soichi/shared';
import fs from 'fs';
import path from 'path';

export interface ExtractionOptions {
  mimeType: string;
  filePath?: string;
  fileBuffer?: Buffer;
  useLiveGemini?: boolean;
}

export class DocumentExtractionService {
  private apiKey: string;
  private modelName: string;
  private ai: GoogleGenAI | null = null;

  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY || '';
    this.modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
  }

  public isApiKeyConfigured(): boolean {
    const key = this.apiKey || process.env.GEMINI_API_KEY || '';
    return Boolean(key && key.trim().length > 0);
  }

  public getModelName(): string {
    return this.modelName;
  }

  /**
   * Extract financial document data using official Google Gen AI SDK.
   */
  public async extractFromDocument(options: ExtractionOptions): Promise<ExtractedDocumentData> {
    const key = this.apiKey || process.env.GEMINI_API_KEY || '';
    if (!key || key.trim().length === 0) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Please set GEMINI_API_KEY in .env or use "Sample Replay" for offline demonstration.'
      );
    }

    if (!this.ai) {
      this.ai = new GoogleGenAI({ apiKey: key });
    }
    const ai = this.ai;

    let buffer: Buffer;
    if (options.fileBuffer) {
      buffer = options.fileBuffer;
    } else if (options.filePath) {
      buffer = await fs.promises.readFile(options.filePath);
    } else {
      throw new Error('No file buffer or file path provided for extraction.');
    }

    const base64Data = buffer.toString('base64');

    const prompt = `Bạn là chuyên gia phân tích hóa đơn tài chính và chứng từ mua hàng Việt Nam cho hệ thống SoiChi AI.
Hãy trích xuất thông tin tài chính từ tài liệu đính kèm này thành định dạng JSON chuẩn xác theo cấu trúc sau.
Tuyệt đối KHÔNG tự bịa số liệu. Nếu trường nào không có trong tài liệu, hãy để null.

Các trường bắt buộc:
- documentType: "INVOICE" (Hóa đơn) | "QUOTATION" (Báo giá) | "RECEIPT" (Phiếu thu) | "PAYMENT_ORDER" (Ủy nhiệm chi)
- supplierName: Tên đơn vị bán / nhà cung cấp
- supplierTaxId: Mã số thuế người bán
- documentNumber: Số hóa đơn hoặc số báo giá
- issueDate: Ngày lập (định dạng YYYY-MM-DD nếu rõ, hoặc ghi như trên chứng từ)
- dueDate: Hạn thanh toán (YYYY-MM-DD hoặc null nếu không ghi)
- currency: "VND" hoặc loại tiền tệ trên chứng từ
- lineItems: Mảng các dòng hàng hóa/dịch vụ:
  - id: chuỗi id duy nhất cho mỗi dòng (vd: "item-1", "item-2")
  - description: Tên/mô tả hàng hóa dịch vụ
  - sku: Mã hàng / mã sản phẩm (hoặc null)
  - quantity: Số lượng (số thực dương)
  - unit: Đơn vị tính (vd: cái, hộp, thùng, ream, bộ, kg)
  - packaging: Quy cách đóng gói (vd: "Thùng 10 ream", "Hộp 1 cái", hoặc null nếu không có)
  - unitPrice: Đơn giá trước thuế (số thực)
  - discount: Tiền chiết khấu (nếu có, hoặc 0)
  - vatRate: Thuế suất VAT (vd: 8, 10, hoặc 0)
  - lineTotal: Thành tiền trước thuế của dòng này (số thực)
- subtotal: Tổng tiền hàng chưa thuế
- vatAmount: Tổng tiền thuế VAT
- totalAmount: Tổng cộng tiền thanh toán đã bao gồm thuế
- notes: Danh sách ghi chú nếu có chi tiết nghi vấn hoặc mờ nhạt

Chỉ trả về JSON thuần túy, không có markdown formatting hay giải thích bên ngoài.`;

    try {
      const response = await ai.models.generateContent({
        model: this.modelName,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: options.mimeType,
                  data: base64Data,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1, // High determinism for financial facts
        },
      });

      const responseText = response.text || '';
      const parsed = JSON.parse(responseText);

      // Validate with Zod schema
      const validated = ExtractedDocumentDataSchema.parse(parsed);
      return validated;
    } catch (err: any) {
      const msg = err.message || '';
      if (
        msg.includes('RESOURCE_EXHAUSTED') || 
        msg.includes('429') || 
        msg.toLowerCase().includes('quota') || 
        msg.toLowerCase().includes('rate limit')
      ) {
        throw new Error(
          'Hạn ngạch Google Gemini API của hệ thống tạm thời hết lượt (Resource Exhausted / Rate Limit). Vui lòng thử lại sau ít phút hoặc sử dụng chế độ "Sample Replay" cho kịch bản mẫu.'
        );
      }
      throw new Error(`Gemini Multimodal Extraction Error: ${err.message}`);
    }
  }
}
