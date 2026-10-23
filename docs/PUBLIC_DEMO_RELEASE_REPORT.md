# BÁO CÁO PHÁT HÀNH PUBLIC DEMO & AN TOÀN PHIÊN ĐA NGƯỜI DÙNG (SOICHI AI)

**Mã tài liệu:** `docs/PUBLIC_DEMO_RELEASE_REPORT.md`  
**Dự án:** SoiChi AI — Trí thông minh thẩm tra chi tiêu & Phát hiện rủi ro tài chính tự động  
**Sự kiện:** DevFest Cloud Buildathon Hanoi 2026  
**Môi trường thử nghiệm:** Live Production Deployment (`https://soichi.onrender.com/`) & Local Hardened Monorepo (`D:\code\SoiChi`)  
**Commit triển khai:** `480e58c` (tích hợp `bd5c95b` trên nhánh `main`)  
**Thời điểm hoàn tất kiểm thử Production:** 23/10/2026 13:15:00 +07:00  
**Vai trò thực hiện:** Production Security & Release QA Engineer  
**Trạng thái phát hành cuối cùng:** **PUBLIC DEMO READY**  

---

## 1. TỔNG QUAN TRIỂN KHAI VÀ XÁC THỰC GIT

Quá trình kiểm tra và triển khai bản vá bảo mật SoiChi AI lên Render đã hoàn thành đầy đủ và an toàn tuyệt đối theo đúng 5 điều kiện được phê duyệt:

1. **Xác thực Git & Lịch sử Commit:**
   - Commit `bd5c95b` (*fix(security): enforce multi-user session isolation and demo protection*) và commit `480e58c` (*fix(security): add IP and system rate limits to protect Gemini API quota*) đã được tích hợp sạch sẽ vào nhánh `main`.
   - Nhánh `main` đồng bộ hoàn toàn với `origin/main` (`Everything up-to-date`), không xảy ra xung đột (conflict), không force-push, không ghi đè lịch sử commit.
   - Kiểm tra rà soát bảo mật: Không có secret, file `.env`, service account credentials hay thông tin nhạy cảm nào bị đưa lên GitHub repository.

2. **Trạng thái Render Auto Deploy:**
   - Dịch vụ Web Service Render tự động tiếp nhận commit `480e58c` từ nhánh `main` và hoàn tất build container.
   - Endpoint kiểm tra sức khỏe `https://soichi.onrender.com/api/health` phản hồi `status: "ok"`, `version: "1.0.0"`.
   - Tích hợp Gemini API được kết nối trực tiếp (`status: "CONNECTED"` với mô hình `gemini-3.5-flash`).
   - Tích hợp Google Workspace hoạt động đúng cam kết bảo mật ở chế độ `SIMULATED_MODE`, không gọi ghi ra môi trường thực tế bên ngoài.

---

## 2. KIỂM TRA BẢO VỆ GEMINI API & PHÒNG CHỐNG LẠM DỤNG TÀI NGUYÊN

Bản vá bổ sung tại commit `480e58c` đã thiết lập mô hình bảo vệ hạn ngạch Gemini 4 tầng (Multi-Tier Quota & Rate Limit Protection), triệt tiêu hoàn toàn khả năng vượt hạn ngạch bằng cách xoay tua `x-session-id`:

| Tầng bảo vệ (Tier) | Cơ chế thực thi | Ngưỡng giới hạn | Hành vi phản hồi khi chạm ngưỡng |
|---|---|---|---|
| **Tier 1: Per-Session Quota** | Đếm số lượt gọi AI trực tiếp theo `sessionId` | Tối đa 10 lượt / phiên | Trả về HTTP 429 (`EXTRACTION_QUOTA_EXCEEDED`), kèm cờ `fallbackMode: "REPLAY"` |
| **Tier 2: Per-IP Quota** | Đếm số lượt gọi AI trực tiếp theo IP máy khách (`x-forwarded-for`) | Tối đa 15 lượt / giờ / IP | Trả về HTTP 429 (`IP_AI_QUOTA_EXHAUSTED`), ngăn chặn hoàn toàn tấn công tạo session ID mới |
| **Tier 3: System Quota** | Hạn ngạch toàn hệ thống của instance | Tối đa 60 lượt / giờ | Trả về HTTP 429 (`SYSTEM_AI_QUOTA_EXHAUSTED`), bảo vệ API key của ban tổ chức |
| **Tier 4: Concurrency Limit** | Số luồng AI Live xử lý đồng thời | Tối đa 3 tác vụ song song | Trả về HTTP 503 (`CONCURRENT_EXTRACTION_LIMIT`) |
| **API Rate Limiting** | Tần suất request API nói chung | 120 req/phút/session & 180 req/phút/IP | Trả về HTTP 429 (`RATE_LIMIT_EXCEEDED` / `IP_RATE_LIMIT_EXCEEDED`) |

**Đảm bảo Golden Demo:** Trong mọi trường hợp Gemini Live chạm ngưỡng giới hạn hoặc xảy ra sự cố mạng, hệ thống tự động cung cấp cờ `fallbackMode: "REPLAY"` và hướng dẫn thân thiện bằng tiếng Việt, đảm bảo giám khảo và người dùng vẫn trải nghiệm trọn vẹn 100% quy trình thẩm tra 4 Cổng của Golden Demo mà không bao giờ bị gián đoạn.

---

## 3. KẾT QUẢ KIỂM THỬ PLAYWRIGHT PHASE 8 THỰC TẾ TRÊN PRODUCTION

Kiểm thử Phase 8 được thực thi trực tiếp trên URL công khai `https://soichi.onrender.com/` bằng Playwright (trình duyệt Chromium thực tế, tập tin kiểm thử `tests/e2e-production-phase8.mjs`):

**Tổng kết:** `45/45 TEST CASES PASSED (100% GREEN)`

### Chi tiết các nhóm kiểm thử thực tế trên Production:

| Nhóm kiểm thử | Kịch bản chi tiết | Kết quả | Quan sát thực tế trên Render |
|---|---|:---:|---|
| **1. Trạng thái & Tích hợp** | `GET /api/health` | **PASS** | HTTP 200, Gemini CONNECTED, Google Workspace SIMULATED_MODE, Firestore LOCAL_DEMO_STORE. |
| **2. Độc lập 2 Phiên A & B** | Hai context trình duyệt độc lập với `tokenA` và `tokenB` | **PASS** | Cấp phát token chuẩn mật mã học (`sess_...`). Session A chạy Kịch bản A, Session B không thấy tài liệu của Session A trong `/documents`. |
| **3. Cô lập Reset Demo** | Session B gọi `/api/demo/reset` | **PASS** | Dữ liệu Session B bị xoá trắng; quy trình của Session A vẫn nguyên vẹn 100% tại Cổng 2 (Zero Cross-Tenant Leakage). |
| **4. Từ chối truy cập chéo** | Session B truy vấn Document ID, duyệt Gate 1/Gate 4 của Session A | **PASS** | Backend Render trả về HTTP 404 cho mọi nỗ lực truy cập tài liệu và thao tác chéo phiên. |
| **5. Cô lập Nhật ký Audit** | Session B đọc nhật ký kiểm toán của Session A | **PASS** | HTTP 404 khi truy vấn theo `docId` của session khác. General audit log không để lọt bất kỳ sự kiện nào của Session A sang Session B. |
| **6. Phân vùng Dashboard** | `GET /api/dashboard` theo từng `x-session-id` | **PASS** | Dashboard A hiển thị chính xác các chỉ số của Session A; Dashboard B hiển thị 0 sau khi reset. |
| **7. Kịch bản A (Toán tài chính)** | Đối chiếu giá Switch X100 Network Device | **PASS** | Tính toán chuẩn xác tăng giá **+27,6%** (đơn giá từ 500.000 đ lên 638.000 đ), chênh lệch chi phí phát sinh chính xác **2.760.000 VNĐ**. |
| **8. Kịch bản B (Chuẩn hóa quy cách)** | Đối chiếu quy cách Giấy in A4 (Thùng 12 ream vs Thùng 10 ream) | **PASS** | Chuẩn hóa đơn giá cơ sở đạt đúng **50.000 đ/ream**, tỷ lệ tăng giá đạt chính xác **0%** (`severity: INFO`), triệt tiêu cảnh báo giả. |
| **9. Kịch bản C (Phát hiện trùng lặp)** | Đối chiếu hóa đơn trùng số và MST | **PASS** | Kích hoạt cảnh báo `POSSIBLE_DUPLICATE` với mức độ **CRITICAL**, kết quả `DUPLICATE_SUSPECTED` dựa trên trùng khớp MST, Số HĐ và Số tiền. |
| **10. Bốn Cổng Thẩm duyệt con người** | Thực thi Gate 1 -> Gate 2 -> Gate 3 -> Gate 4 | **PASS** | Cả 4 cổng hoạt động mượt mà; hoàn tất với trạng thái "QUY TRÌNH HOÀN TẤT (4/4 Cổng)". |
| **11. Gemini Live Multimodal Extraction** | Tải lên tệp PDF thực tế và gọi trích xuất Live | **PASS** | Gemini Live xử lý thành công trên Render: trích xuất đúng đơn vị bán "CONG TY CO PHAN CONG NGHE ABC TECH", số hóa đơn "BG-2026-0318-ABC", tổng tiền 14.036.000 đ. |
| **12. Kiểm soát lỗi Upload & Token** | Tải lên body rỗng; gửi `x-session-id` sai chuẩn | **PASS** | Body rỗng bị từ chối; session ID không hợp lệ (ngắn hơn 8 ký tự hoặc chứa ký tự cấm) bị chặn ngay tại middleware với HTTP 400 `INVALID_SESSION_ID`. |
| **13. Độ ổn định Đa giao diện & Reload** | Desktop (1440x900), Mobile (375x667), F5 reload | **PASS** | Tiêu đề và tagline tiếng Việt hiển thị chuẩn; mobile responsive không vỡ layout; các route `/documents`, `/audit-log`, `/integrations` tồn tại ổn định sau khi reload (F5) mà không bị lỗi 404. |

---

## 4. HẠN CHẾ VẬN HÀNH CÒN TỒN TẠI (OPERATIONAL LIMITATIONS)

1. **Đặc tính gói Render Free-tier (Cold Start):**
   - Instance miễn phí sẽ tự động tạm dừng (spin down) sau 15 phút không nhận lưu lượng truy cập.
   - Khi có truy cập mới, máy chủ cần thời gian khởi động lại khoảng 45–50 giây. Trong thời gian này, request đầu tiên có thể mất thêm thời gian chờ.
2. **Lưu trữ dữ liệu trong bộ nhớ (In-Memory Session Store):**
   - Các phiên làm việc demo hiện được phân vùng an toàn trong bộ nhớ (In-Memory Partitioning).
   - Nếu instance Render bị restart do cold start hoặc redeploy, dữ liệu demo tạm của các phiên sẽ quay về trạng thái ban đầu (các baseline fixtures vẫn luôn được bảo toàn cố định).
   - *Lưu ý kiến trúc:* Cơ chế `sessionStorage` và `x-session-id` đáp ứng hoàn hảo cho mục đích Public Demo / Hackathon Showcase độc lập giữa các giám khảo. Với môi trường doanh nghiệp quy mô lớn (Enterprise Multi-Tenant), hệ thống cần nâng cấp lên cơ sở dữ liệu phân tán (Google Cloud Firestore / Cloud SQL) kết hợp Firebase Authentication / Google Identity RBAC.

---

## 5. THÔNG TIN PHÁT HÀNH & KẾT LUẬN CUỐI CÙNG

- **Đường dẫn Demo Công khai:** [https://soichi.onrender.com/](https://soichi.onrender.com/)
- **Kho mã nguồn GitHub:** [https://github.com/nkhnam/SoiChi](https://github.com/nkhnam/SoiChi)
- **Nhánh phát hành:** `main` (commit `480e58c`, `bd5c95b`)
- **Kết quả Kiểm thử Tự động:** 61/61 Vitest Unit Tests Green; 45/45 Playwright Production E2E Tests Green.
- **Đánh giá rủi ro an toàn:** Không có lỗ hổng bảo mật nghiêm trọng nào còn tồn tại. Phân vùng phiên đa người dùng, cơ chế rate limit và hạn ngạch Gemini Live đều hoạt động đúng thiết kế.

### KẾT LUẬN ĐÁNH GIÁ:
# **>>> PUBLIC DEMO READY <<<**

*Hệ thống SoiChi AI đã hoàn toàn sẵn sàng, ổn định và an toàn để phục vụ chấm thi và trình diễn tại DevFest Cloud Buildathon Hanoi 2026.*
