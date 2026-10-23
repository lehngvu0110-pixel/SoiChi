# BÁO CÁO PHÁT HÀNH PUBLIC DEMO & AN TOÀN PHIÊN ĐA NGƯỜI DÙNG (SOICHI AI)

**Mã tài liệu:** `docs/PUBLIC_DEMO_RELEASE_REPORT.md`  
**Dự án:** SoiChi AI — Trí thông minh thẩm tra chi tiêu & Phát hiện rủi ro tài chính tự động  
**Sự kiện:** DevFest Cloud Buildathon Hanoi 2026  
**Môi trường thử nghiệm:** Local Hardened Monorepo (`D:\code\SoiChi`) & Live Render Deployment (`https://soichi.onrender.com/`)  
**Ngày đánh giá:** 23/10/2026  
**Vai trò thực hiện:** Production Security & Release QA Engineer  

---

## 1. TỔNG QUAN VÀ BỐI CẢNH (EXECUTIVE SUMMARY)

Trong đợt Smoke Test môi trường Production trước đây, hệ thống phát hiện lỗ hổng nghiêm trọng liên quan đến **cách ly phiên đa người dùng (Multi-User Isolation Vulnerability)**:
- Người dùng B bấm "Reset Demo" sẽ xoá toàn bộ luồng công việc đang thực hiện của Người dùng A.
- Người dùng B có thể nhìn thấy tài liệu, rủi ro và lịch sử thẩm tra của Người dùng A.

Sau đó, bản vá cục bộ (local patch) đã được triển khai, rà soát và gia cố toàn diện tại tầng Backend, tầng Lưu trữ, tầng Middleware và Frontend client.

Báo cáo này ghi nhận kết quả kiểm thử an toàn, phân vùng phiên, giới hạn tài nguyên và độ tin cậy để chuẩn bị phát hành bản vá chính thức lên Render.

---

## 2. KIỂM TOÁN CƠ CHẾ AN TOÀN & CÁCH LY PHIÊN (PHASES 1–3 HARDENING)

### 2.1. Phân vùng phiên tại DocumentRepository & AuditTrailService
- **Cơ chế:** Mọi phương thức truy xuất dữ liệu (`findById`, `findAll`, `save`, `clear`, `getExistingDocuments`, `getLogs`, `getLogsForDocument`) đều bắt buộc nhận tham số `sessionId`.
- **Dữ liệu hạt giống (Seed / Baseline fixtures):** Các chứng từ mẫu phục vụ đối sánh lịch sử (ví dụ `quotation-seed-01`, `invoice-seed-01`) được gán nhãn cố định `sessionId: '__baseline__'`. Mỗi phiên người dùng mới đều có thể đối chiếu chéo (Rule duplicate detection) với bộ baseline này mà không làm lộ các chứng từ thực tế của các phiên người dùng khác.
- **Tách biệt hoàn toàn khi Reset:** Lệnh `/api/demo/reset` của phiên nào chỉ xoá các chứng từ và nhật ký kiểm toán mang đúng `sessionId` đó; không bao giờ ảnh hưởng đến các phiên khác hay làm mất bộ chứng từ gốc `__baseline__`.

### 2.2. Kiểm soát định dạng và tính ngẫu nhiên của Session ID
- **Sinh mã tại Client (`client/src/services/api.ts`):** Sử dụng `crypto.randomUUID()` tạo chuỗi token ngẫu nhiên chuẩn mật mã học dạng `sess_<uuid32>`, lưu trữ trong `sessionStorage`.
- **Xác thực tại Middleware (`server/src/index.ts`):** 
  - Định dạng hợp lệ được kiểm tra qua regex nghiêm ngặt: `/^[a-zA-Z0-9_-]{8,128}$/`.
  - Mọi yêu cầu mang `x-session-id` sai cấu trúc hoặc cố tình tiêm nhiễm (path traversal, injection) đều bị từ chối ngay lập tức với mã lỗi HTTP 400 (`INVALID_SESSION_ID`).
  - Nếu request thiếu `x-session-id`, server tự động cấp phát một phiên ngẫu nhiên độc lập (`sess_<uuid>`) qua cookie `soichi_session` (HttpOnly, SameSite=Lax), tuyệt đối **không fallback về phiên dùng chung (shared global session)**.

### 2.3. Bảo vệ hạ tầng Public Demo & Giới hạn tài nguyên Gemini
- **Giới hạn kích thước & loại tệp:** Multer chỉ tiếp nhận tệp kích thước tối đa 10MB và chỉ chấp nhận MIME types `application/pdf`, `image/jpeg`, `image/png`. Tệp `.docx` hay định dạng khác lập tức bị trả về lỗi JSON 415 (`UNSUPPORTED_MEDIA_TYPE`).
- **Rate Limiting:** Giới hạn tần suất 120 requests/phút cho mỗi phiên (`RATE_LIMIT_EXCEEDED` - HTTP 429).
- **Hạn ngạch Gemini Live:** 
  - Tối đa 10 lượt trích xuất AI Live cho mỗi phiên demo để tránh cạn kiệt API quota.
  - Tối đa 3 tác vụ AI Live xử lý đồng thời trên toàn server (`CONCURRENT_LIMIT_EXCEEDED` - HTTP 503).
  - Bắt lỗi khi Gemini API cạn hạn ngạch (`RESOURCE_EXHAUSTED` / 429) và thông báo thân thiện bằng tiếng Việt, hướng dẫn người dùng chuyển sang chế độ "Sample Replay".
- **Dọn dẹp phiên rác (Abandoned Session GC):** Tự động quét dọn và giải phóng bộ nhớ cho các phiên demo không hoạt động quá 2 giờ (chạy chu kỳ mỗi 30 phút).
- **Chế độ Mô phỏng (Simulated Mode):** Không thực hiện bất kỳ lệnh ghi nào ra Google Workspace bên ngoài; dữ liệu token live được xác thực nghiêm ngặt trước khi gọi API thật.

---

## 3. KẾT QUẢ KIỂM THỬ PLAYWRIGHT MULTI-USER E2E (PHASE 4: TESTS A–J)

Kịch bản kiểm thử tích hợp thực tế đa ngữ cảnh trình duyệt (Two Independent Browser Contexts) được thực thi qua tập tin `tests/e2e-multiuser-security.mjs`:

| STT | Kịch bản kiểm thử (Test Case) | Kết quả | Chi tiết quan sát |
|:---:|:---|:---:|:---|
| **A** | **Session A Initialization & Gate 1** | **PASS** | Cấp phát token mật mã `sess_2b92e1d7...`; tạo workflow `demo-scenario_a-mvkhz23y`; hoàn tất Gate 1; chứng từ xuất hiện trên danh sách của Session A. |
| **B** | **Session B Independence** | **PASS** | Cấp phát độc lập `sess_f9208c20...`; Session B không thấy tài liệu của Session A; tải độc lập Kịch bản B (`demo-scenario_b-mvkhz4ee`). |
| **C** | **Demo Reset Isolation** | **PASS** | Session B gọi `/api/demo/reset`; danh sách tài liệu Session B bị xoá trắng; quy trình của Session A vẫn nguyên vẹn 100% và tiếp tục thực hiện Gate 2, Gate 3, Gate 4 thành công. |
| **D** | **Cross-Session Document Access Rejection** | **PASS** | Session B gửi request đọc trực tiếp Document ID của Session A: Backend từ chối bằng HTTP 404 (`Không tìm thấy chứng từ`). |
| **E** | **Cross-Session Action Approval/Execution Rejection** | **PASS** | Session B gửi request duyệt Gate 4 và thực thi Action của Session A: Backend từ chối bằng HTTP 404. |
| **F** | **Audit Trail Partitioning** | **PASS** | Nhật ký của Session A không rò rỉ sang Session B. Truy vấn log theo docId của session khác trả về HTTP 404. |
| **G** | **Browser Reload & Multi-Tab Behavior** | **PASS** | Khi reload trình duyệt (F5), session token trong `sessionStorage` được giữ nguyên. Tab mới khởi tạo session an toàn, không trùng lặp. |
| **H** | **Concurrent Golden Demo Execution** | **PASS** | Khởi chạy đồng thời Kịch bản A và Kịch bản B ở 2 context song song: không xảy ra xung đột ID, bộ nhớ hay trạng thái. |
| **I** | **Dashboard Metrics Session Scoping** | **PASS** | Chỉ số thống kê Dashboard (`/api/dashboard`) được tính toán độc lập theo từng phiên, không cộng dồn số liệu tài chính giữa các phiên. |
| **J** | **Full Golden Demo End-to-End** | **PASS** | Kịch bản A hoàn thành xuất sắc toàn bộ 4 Cổng Thẩm duyệt con người (Gate 1 -> Gate 4) khi các cơ chế bảo mật phiên đang kích hoạt. |

**Tổng kết Playwright E2E:** `22 PASSED | 0 FAILED (100% Green)`

---

## 4. KẾT QUẢ KIỂM THỬ ĐƠN VỊ & HỆ THỐNG (VITEST & BUILD)

- **Biên dịch mã nguồn (Monorepo TypeScript Build):**
  - `@soichi/shared`: `tsc` hoàn tất sạch sẽ, không có lỗi kiểu.
  - `@soichi/client`: `tsc && vite build` tạo bundle production tối ưu (`dist/index.html`, `dist/assets/`).
  - `@soichi/server`: `tsc` biên dịch mã máy chủ sang `server/dist/`.
- **Bộ kiểm thử Vitest (59/59 Tests Passed):**
  - `server/tests/regressionAndRelease.test.ts`: 32 tests PASSED.
  - `server/tests/riskEngineAndWorkflow.test.ts`: 13 tests PASSED.
  - `server/tests/apiEndpoints.test.ts`: 6 tests PASSED.
  - `server/tests/multiUserIsolation.test.ts`: 8 tests PASSED.

---

## 5. HẠN CHẾ VỀ LƯU TRỮ DỮ LIỆU & RỦI RO TRIỂN KHAI (DATA PERSISTENCE LIMITATIONS)

1. **Kiến trúc Render Free-tier hiện tại:**
   - Ứng dụng chạy dưới dạng một container Node.js duy nhất.
   - Lưu trữ phiên hiện tại là **In-Memory Partitioning** kết hợp thư mục tạm `/app/uploads`.
   - **Rủi ro khởi động lại (Cold Start / Restart):** Trên gói Render Free, instance sẽ tự động "ngủ" (spin down) sau 15 phút không có lưu lượng truy cập. Khi có request mới (cold-start mất ~50s), container được dựng lại từ đầu và toàn bộ dữ liệu demo in-memory sẽ được khởi tạo lại về trạng thái mặc định ban đầu.
2. **Khuyến nghị kiến trúc cho Production thực thụ:**
   - Phân vùng phiên bằng `x-session-id` / `sessionStorage` chỉ phù hợp cho **Public Demo / Hackathon Anonymous Showcase**.
   - Tuyệt đối không coi `sessionStorage` hay `x-session-id` là giải pháp thay thế cho cơ chế Xác thực người dùng (Authentication) và Kiểm soát truy cập theo Tổ chức (Multi-Tenant RBAC).
   - Khi đưa vào môi trường doanh nghiệp thực tế, toàn bộ dữ liệu cần được lưu trữ có cấu trúc bền vững trên Google Cloud Firestore hoặc Cloud SQL, có gắn `organizationId` và thẩm thực bằng Firebase Auth / Google Cloud Identity.

---

## 6. DANH MỤC THAY ĐỔI & TRẠNG THÁI RELEASE COMMIT

Các tệp đã được chỉnh sửa và bổ sung:
- `shared/src/index.ts`: Bổ sung trường `sessionId` vào `DocumentWorkflowState` và `AuditLogEvent`.
- `server/src/repositories/DocumentRepository.ts`: Tách biệt lưu trữ theo session, quản lý seed fixtures `__baseline__`, bổ sung dọn dẹp phiên rác.
- `server/src/services/AuditTrailService.ts`: Phân vùng nhật ký audit theo session.
- `server/src/services/DocumentExtractionService.ts`: Bắt lỗi và thông báo thân thiện khi Gemini API chạm hạn ngạch (429 / Quota).
- `server/src/index.ts`: Bổ sung `sessionSecurityMiddleware`, regex kiểm tra session hợp lệ, rate limiting, quota Gemini, chặn rò rỉ audit log cross-session.
- `client/src/services/api.ts`: Tạo token ngẫu nhiên chuẩn mật mã học qua `crypto.randomUUID()`, tự động gắn header `x-session-id`.
- `server/tests/multiUserIsolation.test.ts`: 8 bài kiểm tra cách ly đa phiên tự động.
- `tests/e2e-multiuser-security.mjs`: Bộ test Playwright E2E mô phỏng 2 phiên trình duyệt song song.

**Kiểm tra an toàn bảo mật trước khi commit:**
- Không có API key, secret, mật khẩu hay tài liệu tài chính riêng tư nào bị stage.
- Toàn bộ biến môi trường nhạy cảm (`GEMINI_API_KEY`, `SESSION_SECRET`) được nạp qua `process.env`.

---

## 7. KẾT LUẬN & ĐÁNH GIÁ (VERDICT)

- **Trạng thái bản vá cục bộ (Local Patch):** **VERIFIED & SECURE (HOÀN TẤT VÀ AN TOÀN)**.
- **Trạng thái sẵn sàng bản phát hành (Public Demo Readiness):** **READY FOR DEPLOYMENT (SẴN SÀNG TRIỂN KHAI)**.

> **LƯU Ý QUAN TRỌNG:** Bản vá hiện đã được kiểm chứng 100% tại môi trường local và đóng gói sẵn sàng. Theo đúng quy tắc an toàn phát hành, hệ thống **chưa thực hiện `git push` hay kích hoạt triển khai lên Render** mà đang dừng chờ xác nhận từ Quản trị viên/Chủ dự án.
