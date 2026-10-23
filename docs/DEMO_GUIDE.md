# SOICHI AI — 90-SECOND GOLDEN DEMO GUIDE
**Audience:** Judges & Reviewers at Google DevFest Cloud Buildathon Hanoi 2026  
**Objective:** Experience the 4 Human Verification Gates and Spending Intelligence in under 90 seconds.

---

## Quick Launch Options

### Option 1: Instant 90-Second Golden Demo (Recommended)
1. Open the application at `http://localhost:5173` (or deployed Cloud Run URL).
2. Click the prominent glowing button: **"Trải nghiệm Demo 90 giây"** (Top right or Hero banner).
3. Select **"Kịch bản A: ABC Tech Tăng giá 27.6%"** and click **"Khởi chạy kịch bản"**.

---

## Detailed Step-by-Step Scenario Walkthroughs

### Scenario A — ABC Tech Price Increase (Primary Demo)
- **Synthetic Supplier:** Công ty Cổ phần Công nghệ ABC Tech (MST: 0108998877)
- **Document:** Báo giá kiêm Đơn đặt hàng số BG-2026-0318-ABC (Ngày 2026-03-18)
- **Line Item:** Thiết bị mạng Switch X100 Network Device (SKU: X100-NET), Số lượng: 20 cái.
- **Old Price:** 500,000 VND (chưa VAT) theo BG-2025-1049-ABC ngày 2025-11-15.
- **New Price:** 638,000 VND (chưa VAT).

#### Step-by-Step Flow:
1. **Gate 1 (Xác minh Thông tin):**
   - Left side: View the synthetic ABC Tech PDF quotation.
   - Right side: Inspect extracted supplier, date, line items, VAT (1,276,000 VND), and total (14,036,000 VND).
   - Click **"Xác nhận thông tin chính xác"**.
2. **Gate 2 (Đối chiếu Lịch sử):**
   - System retrieves historical baseline: 500,000 VND vs Current: 638,000 VND.
   - Click **"Xác nhận căn cứ đối chiếu"**.
3. **Gate 3 (Rà soát Rủi ro Tài chính):**
   - Review mathematically calculated finding:
     - Increase formula: `((638,000 - 500,000) / 500,000) * 100 = +27.6%`
     - Potential difference: `138,000 * 20 = 2,760,000 VND`
   - Click **"Chấp nhận đánh giá"** $\rightarrow$ **"Chuyển sang đề xuất hành động"**.
4. **Gate 4 (Phê duyệt Hành động):**
   - View proposed Gmail draft addressed to ABC Tech asking for price clarification.
   - View Google Sheets audit record.
   - View Google Calendar payment reminder for 2026-03-25.
   - Click **"Thực thi các hành động đã duyệt"**.
5. **Gate 5 (Hoàn tất):**
   - Review completion summary. Click **"Xem lịch sử kiểm toán chi tiết"** to inspect the immutable audit log with cryptographic hash.

---

### Scenario B — False Positive Prevention (Packaging Normalization)
- **Challenge:** Supplier changes package from 10-ream case (500,000 VND) to 12-ream case (600,000 VND).
- **SoiChi AI Intelligence:**
  - Historical normalized price: `500,000 / 10 = 50,000 VND/ream`.
  - Current normalized price: `600,000 / 12 = 50,000 VND/ream`.
  - Result: **0% price increase!**
  - SoiChi AI automatically prevents a false-positive confrontation with the supplier.

---

### Scenario C — Duplicate Invoice Detection
- **Challenge:** An invoice arrives with identical Supplier Tax ID (`0108998877`), document number, and amount (`14,036,000 VND`).
- **SoiChi AI Intelligence:**
  - System flags **"Cảnh báo trùng lặp hóa đơn (CRITICAL)"**.
  - Prevents double-payment before managerial disbursement approval.

---

### Demonstrating Invalidation Cascade (Integrity Check)
1. In Scenario A, at **Gate 1**, click **"Hiệu chỉnh"**.
2. Change the Unit Price from 638,000 VND to 600,000 VND.
3. Observe:
   - Version increments from `v1` to `v2`.
   - All subsequent gates and prior approvals are automatically invalidated.
   - The system strictly forbids executing actions approved under outdated versions!
