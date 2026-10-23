import { ExtractedDocumentData, ExtractedLineItem, HistoricalMatch } from '@soichi/shared';
import Decimal from 'decimal.js';

export interface HistoricalPriceRecord {
  id: string;
  supplierTaxId: string;
  supplierName: string;
  productName: string;
  sku?: string;
  unitPrice: number;
  unit: string;
  packaging?: string;
  unitsPerPackage: number;
  sourceDocument: string;
  sourceDate: string;
}

// Built-in verified historical database for demonstration and baseline comparison
export const DEFAULT_HISTORICAL_DATABASE: HistoricalPriceRecord[] = [
  {
    id: 'hist-abc-x100',
    supplierTaxId: '0108998877',
    supplierName: 'Công ty Cổ phần Công nghệ ABC Tech',
    productName: 'Thiết bị mạng Switch X100 Network Device',
    sku: 'X100-NET',
    unitPrice: 500000,
    unit: 'cái',
    packaging: '1 cái/hộp',
    unitsPerPackage: 1,
    sourceDocument: 'Báo giá BG-2025-1049-ABC',
    sourceDate: '2025-11-15',
  },
  {
    id: 'hist-vpp-paper',
    supplierTaxId: '0106655443',
    supplierName: 'Công ty TNHH Văn Phòng Phẩm Sao Mai',
    productName: 'Giấy in A4 Double A 70gsm',
    sku: 'DA-A4-70',
    unitPrice: 500000,
    unit: 'ream',
    packaging: 'Thùng 10 ream',
    unitsPerPackage: 10, // 500,000 / 10 = 50,000 VND / ream
    sourceDocument: 'Hóa đơn HD-2025-0812-VPP',
    sourceDate: '2025-12-01',
  },
  {
    id: 'hist-toner-canon',
    supplierTaxId: '0106655443',
    supplierName: 'Công ty TNHH Văn Phòng Phẩm Sao Mai',
    productName: 'Hộp mực máy in Canon 2900 (Cartridge 303)',
    sku: 'CANON-303',
    unitPrice: 320000,
    unit: 'hộp',
    packaging: '1 hộp',
    unitsPerPackage: 1,
    sourceDocument: 'Hóa đơn HD-2025-0812-VPP',
    sourceDate: '2025-12-01',
  }
];

export class HistoricalMatchingService {
  private records: HistoricalPriceRecord[];

  constructor(customRecords: HistoricalPriceRecord[] = []) {
    this.records = [...DEFAULT_HISTORICAL_DATABASE, ...customRecords];
  }

  /**
   * Find matching historical records for items in an extracted document.
   */
  public matchDocument(doc: ExtractedDocumentData): HistoricalMatch[] {
    const matches: HistoricalMatch[] = [];

    for (const item of doc.lineItems) {
      const match = this.matchLineItem(doc.supplierTaxId, item);
      matches.push(match);
    }

    return matches;
  }

  /**
   * Match a single line item against historical database.
   */
  public matchLineItem(supplierTaxId: string, item: ExtractedLineItem): HistoricalMatch {
    const itemDescLower = item.description.toLowerCase();

    // 1. Try matching by supplier + SKU or product name
    const found = this.records.find((rec) => {
      const sameTax = rec.supplierTaxId === supplierTaxId;
      const sameSku = item.sku && rec.sku && rec.sku.toLowerCase() === item.sku.toLowerCase();
      const sameName = itemDescLower.includes(rec.productName.toLowerCase()) || 
                       rec.productName.toLowerCase().includes(itemDescLower);
      return (sameTax && (sameSku || sameName)) || sameSku || sameName;
    });

    if (!found) {
      // No historical baseline found
      return {
        id: `match-${item.id}`,
        productId: item.id,
        productName: item.description,
        sku: item.sku || null,
        historicalPrice: 0,
        currentPrice: item.unitPrice,
        historicalUnit: item.unit,
        currentUnit: item.unit,
        historicalPackaging: null,
        currentPackaging: item.packaging || null,
        normalizedHistoricalUnitPrice: 0,
        normalizedCurrentUnitPrice: item.unitPrice,
        sourceDocument: 'Chưa có chứng từ lịch sử',
        sourceDate: '',
        isMatched: false,
        manualBaseline: false,
        notes: 'Chưa đủ dữ liệu lịch sử để đánh giá mức tăng giá.',
      };
    }

    // Parse packaging and calculate normalized unit price
    // Base unit: e.g. 'cái' or 'ream'
    const histUnitsPerPkg = found.unitsPerPackage || 1;
    const currentUnitsPerPkg = this.parseUnitsPerPackage(item.packaging || item.unit, found.unit);

    const normHistPrice = new Decimal(found.unitPrice).dividedBy(histUnitsPerPkg).toNumber();
    const normCurrPrice = new Decimal(item.unitPrice).dividedBy(currentUnitsPerPkg).toNumber();

    return {
      id: `match-${item.id}`,
      productId: item.id,
      productName: found.productName,
      sku: found.sku || item.sku || null,
      historicalPrice: found.unitPrice,
      currentPrice: item.unitPrice,
      historicalUnit: found.unit,
      currentUnit: item.unit,
      historicalPackaging: found.packaging || `${found.unitsPerPackage} ${found.unit}`,
      currentPackaging: item.packaging || `${currentUnitsPerPkg} ${item.unit}`,
      normalizedHistoricalUnitPrice: normHistPrice,
      normalizedCurrentUnitPrice: normCurrPrice,
      sourceDocument: found.sourceDocument,
      sourceDate: found.sourceDate,
      isMatched: true,
      manualBaseline: false,
      notes: histUnitsPerPkg !== currentUnitsPerPkg 
        ? `Đã chuẩn hóa quy cách: Lịch sử ${histUnitsPerPkg} ${found.unit}/gói vs Hiện tại ${currentUnitsPerPkg} ${found.unit}/gói.` 
        : undefined,
    };
  }

  /**
   * Helper to parse packaging specifications like "Thùng 12 ream", "12 cái", "Hộp 10 vỉ"
   */
  private parseUnitsPerPackage(packagingStr: string, baseUnit: string): number {
    if (!packagingStr) return 1;

    // Look for numbers followed or preceded by words like thùng, hộp, ream, cái
    const match = packagingStr.match(/(\d+)\s*(ream|cái|hộp|gói|bộ|chiếc|cuộn|chai|kg|lít)?/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > 0) {
        return num;
      }
    }

    return 1;
  }

  /**
   * Add a new baseline or manual override
   */
  public addRecord(record: HistoricalPriceRecord): void {
    this.records.unshift(record);
  }
}
