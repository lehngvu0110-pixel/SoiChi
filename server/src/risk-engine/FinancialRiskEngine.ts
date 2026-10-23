import Decimal from 'decimal.js';
import { 
  ExtractedDocumentData, 
  ExtractedLineItem, 
  HistoricalMatch, 
  RiskFinding, 
  RiskSeverity 
} from '@soichi/shared';

export interface RiskEngineConfig {
  priceIncreaseThresholdPercent: number; // default: 15%
  highValueThresholdVnd: number;        // default: 20,000,000 VND
  deadlineWarningDays: number;           // default: 7 days
  timezone: string;                      // default: 'Asia/Ho_Chi_Minh'
}

export const DEFAULT_RISK_CONFIG: RiskEngineConfig = {
  priceIncreaseThresholdPercent: 15,
  highValueThresholdVnd: 20000000,
  deadlineWarningDays: 7,
  timezone: 'Asia/Ho_Chi_Minh',
};

export class FinancialRiskEngine {
  private config: RiskEngineConfig;
  private nowFn: () => Date;

  constructor(config: Partial<RiskEngineConfig> = {}, nowFn: () => Date = () => new Date()) {
    this.config = { ...DEFAULT_RISK_CONFIG, ...config };
    this.nowFn = nowFn;
  }

  /**
   * Run all deterministic risk evaluation rules on the verified document data.
   */
  public evaluate(
    documentData: ExtractedDocumentData,
    historicalMatches: HistoricalMatch[],
    existingDocuments: ExtractedDocumentData[] = []
  ): RiskFinding[] {
    // FIX 3: Guarantee unique line-item IDs without losing line-item identity
    const seenLineItemIds = new Set<string>();
    documentData.lineItems.forEach((item, index) => {
      if (!item.id || item.id.trim() === '' || seenLineItemIds.has(item.id)) {
        item.id = item.id ? `${item.id}-${index + 1}` : `item-${index + 1}`;
      }
      seenLineItemIds.add(item.id);
    });

    const findings: RiskFinding[] = [];

    // Rule 1: PRICE_INCREASE & Packaging Normalization
    const priceFindings = this.evaluatePriceIncreases(documentData, historicalMatches);
    findings.push(...priceFindings);

    // Rule 2: POSSIBLE_DUPLICATE
    const duplicateFindings = this.evaluateDuplicates(documentData, existingDocuments);
    findings.push(...duplicateFindings);

    // Rule 3: AMOUNT_MISMATCH (Arithmetic consistency)
    const arithmeticFindings = this.evaluateArithmetic(documentData);
    findings.push(...arithmeticFindings);

    // Rule 4: HIGH_VALUE
    const highValueFindings = this.evaluateHighValue(documentData);
    findings.push(...highValueFindings);

    // Rule 5: DEADLINE_APPROACHING
    const deadlineFindings = this.evaluateDeadline(documentData);
    findings.push(...deadlineFindings);

    // FIX 3: Ensure all finding IDs are strictly unique to prevent collisions in Gate 3 reviews
    const seenFindingIds = new Set<string>();
    for (const finding of findings) {
      let uniqueId = finding.id;
      let counter = 1;
      while (seenFindingIds.has(uniqueId)) {
        uniqueId = `${finding.id}-${counter++}`;
      }
      finding.id = uniqueId;
      seenFindingIds.add(uniqueId);
    }

    return findings;
  }

  /**
   * RULE 1: Price Increase with Packaging Normalization
   */
  public evaluatePriceIncreases(
    documentData: ExtractedDocumentData,
    historicalMatches: HistoricalMatch[]
  ): RiskFinding[] {
    const findings: RiskFinding[] = [];

    for (const lineItem of documentData.lineItems) {
      // FIX 1: Look up historical match strictly by line item ID.
      // Product name or SKU equality must NEVER bypass supplier tax ID isolation across items.
      const match = historicalMatches.find((m) => m.productId === lineItem.id);

      // A match is only trusted if isMatched is true, not user-rejected,
      // and if marked as a manual baseline (e.g. cross-supplier or ambiguous packaging),
      // it must have been explicitly approved (userAccepted === true) in Gate 2.
      if (!match || !match.isMatched || match.userRejected || (match.manualBaseline && !match.userAccepted)) {
        findings.push({
          id: `risk-insufficient-${lineItem.id}`,
          ruleId: 'INSUFFICIENT_EVIDENCE',
          severity: 'INFO',
          title: `Insufficient historical baseline for "${lineItem.description}"`,
          titleVi: `Chưa đủ dữ liệu lịch sử để đánh giá sản phẩm "${lineItem.description}"`,
          evidence: {
            lineItemId: lineItem.id,
            description: lineItem.description,
            currentPrice: lineItem.unitPrice,
            unit: lineItem.unit,
          },
          calculation: {
            formula: 'Baseline search: historical records count = 0 or rejected',
            inputs: { product: lineItem.description },
            result: 'INSUFFICIENT_EVIDENCE',
          },
          explanation: `No verified historical purchase quotation or invoice found for "${lineItem.description}". Price growth cannot be mathematically verified.`,
          explanationVi: `Chưa đủ dữ liệu lịch sử để đánh giá mức tăng giá cho sản phẩm "${lineItem.description}". Hệ thống không đưa ra kết luận thiếu căn cứ.`,
          suggestedAction: 'Collect previous quotation or enter manual baseline with verified source document.',
          suggestedActionVi: 'Thu thập báo giá cũ hoặc nhập đơn giá tham chiếu thủ công kèm số chứng từ đối chứng.',
          reviewStatus: 'PENDING',
        });
        continue;
      }

      // We have a matched baseline. Calculate normalized unit prices.
      const oldNorm = new Decimal(match.normalizedHistoricalUnitPrice);
      const newNorm = new Decimal(match.normalizedCurrentUnitPrice);

      if (oldNorm.isZero()) {
        continue;
      }

      // Percent change = ((newNorm - oldNorm) / oldNorm) * 100
      const diff = newNorm.minus(oldNorm);
      const percentIncrease = diff.dividedBy(oldNorm).times(100);
      const qty = new Decimal(lineItem.quantity);
      const potentialExposure = diff.greaterThan(0) ? diff.times(qty) : new Decimal(0);

      const roundedPercent = Number(percentIncrease.toFixed(1));
      const roundedExposure = Math.round(potentialExposure.toNumber());
      const roundedDiff = Math.round(diff.toNumber());

      // If packaging normalization produced 0% difference (Scenario B)
      if (diff.isZero()) {
        findings.push({
          id: `risk-pkg-norm-${lineItem.id}`,
          ruleId: 'PRICE_INCREASE',
          severity: 'INFO',
          title: `Packaging normalized: 0% price increase for "${lineItem.description}"`,
          titleVi: `Đã chuẩn hóa quy cách đóng gói: Giá không đổi (0%) cho "${lineItem.description}"`,
          evidence: {
            lineItemId: lineItem.id,
            historicalPackaging: match.historicalPackaging || match.historicalUnit,
            currentPackaging: match.currentPackaging || lineItem.packaging || lineItem.unit,
            historicalNormalizedPrice: oldNorm.toNumber(),
            currentNormalizedPrice: newNorm.toNumber(),
            rawHistoricalPrice: match.historicalPrice,
            rawCurrentPrice: lineItem.unitPrice,
          },
          calculation: {
            formula: '((Normalized New Price - Normalized Old Price) / Normalized Old Price) * 100',
            inputs: {
              oldNormalizedPrice: oldNorm.toNumber(),
              newNormalizedPrice: newNorm.toNumber(),
              quantity: qty.toNumber(),
            },
            result: '0%',
          },
          explanation: `Raw package price differed due to packing size changes (${match.historicalPackaging || match.historicalUnit} vs ${match.currentPackaging || lineItem.packaging || lineItem.unit}), but price per base unit remains exactly identical at ${oldNorm.toNumber().toLocaleString('vi-VN')} VND/${match.historicalUnit}.`,
          explanationVi: `Quy cách đóng gói thay đổi (${match.historicalPackaging || match.historicalUnit} sang ${match.currentPackaging || lineItem.packaging || lineItem.unit}) làm tổng giá gói khác nhau, nhưng đơn giá chuẩn hóa theo đơn vị cơ sở không đổi: ${oldNorm.toNumber().toLocaleString('vi-VN')} đ/${match.historicalUnit}. Cảnh báo giả được ngăn chặn tự động.`,
          suggestedAction: 'No action required. Pricing is compliant with historical agreement.',
          suggestedActionVi: 'Không cần khiếu nại nhà cung cấp. Đơn giá thực tế tuân thủ đúng mức giá lịch sử.',
          reviewStatus: 'ACCEPTED',
        });
        continue;
      }

      // Check if price increase exceeds threshold
      if (percentIncrease.greaterThan(this.config.priceIncreaseThresholdPercent)) {
        findings.push({
          id: `risk-price-inc-${lineItem.id}`,
          ruleId: 'PRICE_INCREASE',
          severity: percentIncrease.greaterThan(25) ? 'CRITICAL' : 'HIGH',
          title: `Abnormal Price Increase (+${roundedPercent}%) on "${lineItem.description}"`,
          titleVi: `Phát hiện tăng giá bất thường (+${roundedPercent}%) cho "${lineItem.description}"`,
          evidence: {
            lineItemId: lineItem.id,
            historicalPrice: match.historicalPrice,
            currentPrice: lineItem.unitPrice,
            normalizedOldPrice: oldNorm.toNumber(),
            normalizedNewPrice: newNorm.toNumber(),
            unitDiff: roundedDiff,
            quantity: qty.toNumber(),
            potentialExposure: roundedExposure,
            sourceDocument: match.sourceDocument,
            sourceDate: match.sourceDate,
          },
          calculation: {
            formula: '((New Unit Price - Old Unit Price) / Old Unit Price) * 100',
            inputs: {
              oldUnitPrice: oldNorm.toNumber(),
              newUnitPrice: newNorm.toNumber(),
              unitDifference: roundedDiff,
              quantity: qty.toNumber(),
              potentialExposure: roundedExposure,
            },
            result: `+${roundedPercent}%`,
          },
          explanation: `Normalized unit price increased from ${oldNorm.toNumber().toLocaleString('vi-VN')} VND to ${newNorm.toNumber().toLocaleString('vi-VN')} VND (+${roundedPercent}%). With quantity of ${qty.toNumber()}, potential extra spending is ${roundedExposure.toLocaleString('vi-VN')} VND (excl. VAT) compared to ${match.sourceDocument} (${match.sourceDate}).`,
          explanationVi: `Đơn giá đã chuẩn hóa tăng từ ${oldNorm.toNumber().toLocaleString('vi-VN')} đ lên ${newNorm.toNumber().toLocaleString('vi-VN')} đ (+${roundedPercent}%). Với số lượng ${qty.toNumber()} ${lineItem.unit}, chênh lệch chi phí phát sinh là ${roundedExposure.toLocaleString('vi-VN')} đ (chưa VAT) so với chứng từ đối chứng ${match.sourceDocument} ngày ${match.sourceDate}.`,
          suggestedAction: 'Request supplier explanation or negotiate discount before payment approval.',
          suggestedActionVi: 'Tạo thư yêu cầu nhà cung cấp giải trình nguyên nhân tăng giá trước khi duyệt thanh toán.',
          reviewStatus: 'PENDING',
        });
      }
    }

    return findings;
  }

  /**
   * RULE 2: Possible Duplicate Invoices
   */
  public evaluateDuplicates(
    currentDoc: ExtractedDocumentData,
    existingDocs: ExtractedDocumentData[]
  ): RiskFinding[] {
    const findings: RiskFinding[] = [];

    for (const existing of existingDocs) {
      if (existing.documentNumber === currentDoc.documentNumber && 
          existing.supplierTaxId === currentDoc.supplierTaxId) {
        
        const isSameAmount = new Decimal(existing.totalAmount).equals(new Decimal(currentDoc.totalAmount));
        const isSameDate = existing.issueDate === currentDoc.issueDate;

        const severity: RiskSeverity = (isSameAmount && isSameDate) ? 'CRITICAL' : 'HIGH';

        findings.push({
          id: `risk-duplicate-${currentDoc.documentNumber}`,
          ruleId: 'POSSIBLE_DUPLICATE',
          severity,
          title: `Potential Duplicate Invoice (${currentDoc.documentNumber})`,
          titleVi: `Cảnh báo trùng lặp hóa đơn (${currentDoc.documentNumber})`,
          evidence: {
            supplierTaxId: currentDoc.supplierTaxId,
            documentNumber: currentDoc.documentNumber,
            currentIssueDate: currentDoc.issueDate,
            existingIssueDate: existing.issueDate,
            currentAmount: currentDoc.totalAmount,
            existingAmount: existing.totalAmount,
          },
          calculation: {
            formula: 'Match [TaxID + DocumentNumber + Amount]',
            inputs: {
              taxIdMatch: currentDoc.supplierTaxId === existing.supplierTaxId ? 'MATCH' : 'MISMATCH',
              docNumMatch: currentDoc.documentNumber === existing.documentNumber ? 'MATCH' : 'MISMATCH',
              amountMatch: isSameAmount ? 'EXACT' : 'DIFFERENT',
            },
            result: isSameAmount ? 'DUPLICATE_SUSPECTED' : 'NUMBER_COLLISION',
          },
          explanation: `An invoice with identical number "${currentDoc.documentNumber}" and Tax ID "${currentDoc.supplierTaxId}" already exists in the system (issued ${existing.issueDate}, amount ${existing.totalAmount.toLocaleString('vi-VN')} VND). Requires human verification before proceeding.`,
          explanationVi: `Hóa đơn số "${currentDoc.documentNumber}" của MST "${currentDoc.supplierTaxId}" đã tồn tại trên hệ thống (ngày phát hành ${existing.issueDate}, số tiền ${existing.totalAmount.toLocaleString('vi-VN')} đ). Cần đối soát thủ công để tránh chi trả trùng lặp.`,
          suggestedAction: 'Verify accounting records and cancel processing if this is a duplicated submission.',
          suggestedActionVi: 'Kiểm tra sổ phụ kế toán và hủy tiếp nhận nếu đây là chứng từ đã được thanh toán.',
          reviewStatus: 'PENDING',
        });
        break;
      }
    }

    return findings;
  }

  /**
   * RULE 3: Arithmetic Consistency Check (Line items, Subtotal, VAT, Grand total)
   * FIX 5: Distinguishes between actual arithmetic errors and missing/ambiguous VAT declarations.
   */
  public evaluateArithmetic(doc: ExtractedDocumentData): RiskFinding[] {
    const findings: RiskFinding[] = [];

    let computedSubtotal = new Decimal(0);
    let hasLineMismatch = false;
    const lineDiscrepancies: string[] = [];
    const missingVatItems: ExtractedLineItem[] = [];

    // Check each line item: quantity * unitPrice - discount = lineTotal
    for (const item of doc.lineItems) {
      const q = new Decimal(item.quantity);
      const p = new Decimal(item.unitPrice);
      const d = new Decimal(item.discount || 0);
      const expectedLine = q.times(p).minus(d);
      const actualLine = new Decimal(item.lineTotal);

      if (expectedLine.minus(actualLine).abs().greaterThan(1)) {
        hasLineMismatch = true;
        lineDiscrepancies.push(
          `Item "${item.description}": ${q} x ${p} - ${d} = ${expectedLine.toNumber().toLocaleString('vi-VN')} != stated ${actualLine.toNumber().toLocaleString('vi-VN')}`
        );
      }

      // Check for missing or ambiguous VAT rate
      if (item.vatRate === undefined || item.vatRate === null) {
        missingVatItems.push(item);
      }

      computedSubtotal = computedSubtotal.plus(actualLine);
    }

    const statedSubtotal = new Decimal(doc.subtotal);
    const statedVat = new Decimal(doc.vatAmount);
    const statedTotal = new Decimal(doc.totalAmount);
    const expectedTotal = statedSubtotal.plus(statedVat);

    const subtotalDiff = computedSubtotal.minus(statedSubtotal).abs();
    const totalDiff = expectedTotal.minus(statedTotal).abs();

    // 1. Genuine Arithmetic Discrepancy (AMOUNT_MISMATCH)
    if (hasLineMismatch || subtotalDiff.greaterThan(1) || totalDiff.greaterThan(1)) {
      findings.push({
        id: `risk-arithmetic-${doc.documentNumber}`,
        ruleId: 'AMOUNT_MISMATCH',
        severity: 'HIGH',
        title: 'Financial Arithmetic Discrepancy Found',
        titleVi: 'Phát hiện sai lệch số học trên chứng từ',
        evidence: {
          computedSubtotal: computedSubtotal.toNumber(),
          statedSubtotal: statedSubtotal.toNumber(),
          statedVat: statedVat.toNumber(),
          expectedTotal: expectedTotal.toNumber(),
          statedTotal: statedTotal.toNumber(),
          lineDiscrepancies,
        },
        calculation: {
          formula: 'Sum(LineItems) == Subtotal AND Subtotal + VAT == GrandTotal',
          inputs: {
            computedSubtotal: computedSubtotal.toNumber(),
            statedSubtotal: statedSubtotal.toNumber(),
            statedVat: statedVat.toNumber(),
            statedTotal: statedTotal.toNumber(),
          },
          result: `Discrepancy: ${totalDiff.toNumber().toLocaleString('vi-VN')} VND`,
        },
        explanation: `Document arithmetic does not reconcile. Computed subtotal from line items is ${computedSubtotal.toNumber().toLocaleString('vi-VN')} VND (stated ${statedSubtotal.toNumber().toLocaleString('vi-VN')} VND). Stated total ${statedTotal.toNumber().toLocaleString('vi-VN')} VND does not match subtotal + VAT (${expectedTotal.toNumber().toLocaleString('vi-VN')} VND).`,
        explanationVi: `Số liệu số học trên chứng từ không khớp. Tổng cộng các dòng hàng là ${computedSubtotal.toNumber().toLocaleString('vi-VN')} đ (ghi nhận ${statedSubtotal.toNumber().toLocaleString('vi-VN')} đ). Tổng thanh toán ghi ${statedTotal.toNumber().toLocaleString('vi-VN')} đ khác tiền hàng + thuế (${expectedTotal.toNumber().toLocaleString('vi-VN')} đ).`,
        suggestedAction: 'Edit line items in Gate 1 to match official tax invoice values.',
        suggestedActionVi: 'Hiệu chỉnh lại các dòng hàng hóa tại Cổng 1 cho đúng với hóa đơn gốc của cơ quan thuế.',
        reviewStatus: 'PENDING',
      });
    }

    // 2. Missing or Ambiguous VAT Information (MISSING_VAT_INFO)
    // FIX 5: Separated from arithmetic errors — this is a data quality and compliance issue
    if (missingVatItems.length > 0) {
      findings.push({
        id: `risk-missing-vat-${doc.documentNumber}`,
        ruleId: 'MISSING_VAT_INFO',
        severity: 'MEDIUM',
        title: 'Missing or Ambiguous VAT Rate Declaration',
        titleVi: 'Chưa xác định mức thuế suất VAT trên chứng từ',
        evidence: {
          itemsCount: missingVatItems.length,
          items: missingVatItems.map(i => ({ id: i.id, description: i.description, lineTotal: i.lineTotal })),
        },
        calculation: {
          formula: 'Check(item.vatRate != null)',
          inputs: {
            totalItems: doc.lineItems.length,
            missingVatCount: missingVatItems.length,
          },
          result: 'MISSING_VAT_DECLARATION',
        },
        explanation: `Line items do not declare an explicit VAT rate (${missingVatItems.map(i => i.description).join(', ')}). Under Vietnamese invoice regulations (Nghị định 123/2020/NĐ-CP), valid invoices must declare explicit tax rates (0%, 5%, 8%, or 10%).`,
        explanationVi: `Có ${missingVatItems.length} sản phẩm chưa ghi rõ mức thuế suất VAT (${missingVatItems.map(i => i.description).join(', ')}). Theo Nghị định 123/2020/NĐ-CP, hóa đơn hợp lệ cần ghi rõ thuế suất cụ thể (0%, 5%, 8%, hoặc 10%) để phục vụ khấu trừ thuế hợp lệ.`,
        suggestedAction: 'Verify tax rate on original e-invoice and specify VAT rate in Gate 1.',
        suggestedActionVi: 'Kiểm tra hóa đơn điện tử gốc và nhập chính xác thuế suất VAT tại Cổng 1.',
        reviewStatus: 'PENDING',
      });
    }

    return findings;
  }

  /**
   * RULE 4: High Value Document Check
   */
  public evaluateHighValue(doc: ExtractedDocumentData): RiskFinding[] {
    const findings: RiskFinding[] = [];
    const total = new Decimal(doc.totalAmount);

    if (total.greaterThanOrEqualTo(this.config.highValueThresholdVnd)) {
      findings.push({
        id: `risk-highvalue-${doc.documentNumber}`,
        ruleId: 'HIGH_VALUE',
        severity: 'MEDIUM',
        title: `High-Value Document (>= ${this.config.highValueThresholdVnd.toLocaleString('vi-VN')} VND)`,
        titleVi: `Chứng từ giá trị cao (>= ${this.config.highValueThresholdVnd.toLocaleString('vi-VN')} đ)`,
        evidence: {
          totalAmount: total.toNumber(),
          threshold: this.config.highValueThresholdVnd,
        },
        calculation: {
          formula: 'TotalAmount >= ConfiguredThreshold',
          inputs: {
            totalAmount: total.toNumber(),
            threshold: this.config.highValueThresholdVnd,
          },
          result: `${total.toNumber().toLocaleString('vi-VN')} >= ${this.config.highValueThresholdVnd.toLocaleString('vi-VN')}`,
        },
        explanation: `Total amount of ${total.toNumber().toLocaleString('vi-VN')} VND exceeds the company high-value review threshold of ${this.config.highValueThresholdVnd.toLocaleString('vi-VN')} VND. Executive approval recommended.`,
        explanationVi: `Tổng giá trị ${total.toNumber().toLocaleString('vi-VN')} đ vượt ngưỡng kiểm soát chi tiêu lớn của doanh nghiệp (${this.config.highValueThresholdVnd.toLocaleString('vi-VN')} đ). Khuyến nghị cần Giám đốc phê duyệt.`,
        suggestedAction: 'Route to executive management for second-tier authorization.',
        suggestedActionVi: 'Chuyển cấp thẩm quyền lãnh đạo phê duyệt bậc 2 trước khi thanh toán.',
        reviewStatus: 'PENDING',
      });
    }

    return findings;
  }

  /**
   * RULE 5: Approaching Payment Deadline Check
   * FIX 7: Calculates days using local calendar dates in the configured timezone (Asia/Ho_Chi_Minh),
   * correctly handling UTC midnight and Vietnamese midnight boundary transitions.
   */
  public evaluateDeadline(doc: ExtractedDocumentData): RiskFinding[] {
    const findings: RiskFinding[] = [];

    if (!doc.dueDate || doc.dueDate.trim() === '') {
      return findings;
    }

    const timezone = this.config.timezone || 'Asia/Ho_Chi_Minh';
    const now = this.nowFn();

    // Format local calendar date YYYY-MM-DD in the configured timezone
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const currentLocalDateStr = formatter.format(now);

    // Parse dueDate calendar date string
    let targetDueDateStr = doc.dueDate.trim();
    if (targetDueDateStr.includes('T')) {
      const parsedDate = new Date(targetDueDateStr);
      if (!isNaN(parsedDate.getTime())) {
        targetDueDateStr = formatter.format(parsedDate);
      } else {
        targetDueDateStr = targetDueDateStr.split('T')[0];
      }
    } else if (targetDueDateStr.includes(' ')) {
      targetDueDateStr = targetDueDateStr.split(' ')[0];
    }

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(targetDueDateStr)) {
      return findings;
    }

    // Compare pure calendar dates
    const [currY, currM, currD] = currentLocalDateStr.split('-').map(Number);
    const [targetY, targetM, targetD] = targetDueDateStr.split('-').map(Number);
    const currUtc = Date.UTC(currY, currM - 1, currD);
    const targetUtc = Date.UTC(targetY, targetM - 1, targetD);
    const diffDays = Math.round((targetUtc - currUtc) / (1000 * 60 * 60 * 24));

    if (diffDays <= this.config.deadlineWarningDays && diffDays >= 0) {
      findings.push({
        id: `risk-deadline-${doc.documentNumber}`,
        ruleId: 'DEADLINE_APPROACHING',
        severity: diffDays <= 2 ? 'HIGH' : 'MEDIUM',
        title: `Payment Deadline Approaching (${diffDays} days remaining)`,
        titleVi: `Sắp đến hạn thanh toán (còn ${diffDays} ngày)`,
        evidence: {
          dueDate: targetDueDateStr,
          currentLocalDate: currentLocalDateStr,
          daysRemaining: diffDays,
          thresholdDays: this.config.deadlineWarningDays,
          timezone,
        },
        calculation: {
          formula: `DueDate - CurrentLocalDate (${timezone})`,
          inputs: {
            dueDate: targetDueDateStr,
            currentDate: currentLocalDateStr,
            daysRemaining: diffDays,
            timezone,
          },
          result: `${diffDays} ngày còn lại`,
        },
        explanation: `Verified payment deadline is ${targetDueDateStr}. Only ${diffDays} day(s) remain in local timezone (${timezone}) before potential late-payment interest or supplier penalty.`,
        explanationVi: `Hạn thanh toán xác thực là ngày ${targetDueDateStr}. Chỉ còn ${diffDays} ngày (theo múi giờ ${timezone}) để hoàn tất quy trình phê duyệt và giải ngân, tránh bị phạt chậm trả.`,
        suggestedAction: 'Schedule Google Calendar reminder and prioritize approval workflow.',
        suggestedActionVi: 'Tạo lịch nhắc nhở Google Calendar và ưu tiên xử lý phê duyệt.',
        reviewStatus: 'PENDING',
      });
    }

    return findings;
  }
}
