# SoiChi PayGuard

**Kiểm tra người nhận trước khi chuyển tiền.** Bài dự thi MoMo Tech Contest 2026, đề "Imagine the Future Workspace (Human Centered. AI Powered)".

- **Chủ đề dự thi:** Chống lừa đảo (cảnh báo trước khi mất tiền), kết hợp Trợ lý AI cho kế toán.
- **Người dùng mục tiêu:** kế toán và người duyệt chi ở doanh nghiệp nhỏ và vừa (SME) Việt Nam.
- **Dùng thử online:** https://soichi-payguard-momo.onrender.com/payguard (không cần tài khoản, chỉ dùng dữ liệu giả lập).
- **Hướng dẫn giám khảo, slide, video:** nộp kèm trên nền tảng của BTC.

> PayGuard chỉ điều khiển một quy trình duyệt nội bộ. Ứng dụng **không** kết nối ngân hàng hay ví điện tử, **không** thực hiện chuyển tiền và **không** xác nhận ai là chủ tài khoản.

---

## 1. Vấn đề

Kế toán SME nhận một yêu cầu thanh toán trông quen thuộc (đúng nhà cung cấp, đúng số hóa đơn) nhưng số tài khoản nhận đã bị đổi. Đây là kiểu lừa đảo "đổi tài khoản nhận tiền" (business email compromise). Đọc đúng hóa đơn chưa đủ: câu hỏi thật là **người nhận tiền có khớp với nhà cung cấp đã xác minh hay không**.

## 2. Giải pháp và vai trò của AI

| Bước | Ai làm | Nội dung |
|---|---|---|
| Đọc | **Gemini (AI)** | Trích nhà cung cấp, ngân hàng, số tài khoản, số tiền, số hóa đơn từ PDF, ảnh chụp chứng từ hoặc nội dung email/tin nhắn yêu cầu thanh toán. Trả về trích dẫn và vị trí trang để người lập kiểm tra. |
| Đối chiếu | Bộ quy tắc | So từng nguồn bằng chứng với danh bạ nhà cung cấp đã xác minh. Thiếu dữ liệu hoặc nguồn mâu thuẫn thì **không bao giờ** báo khớp (fail-closed). |
| Xử lý | Con người | Hồ sơ lệch bị giữ lại. Người lập ghi nhận xác minh qua kênh liên hệ đã lưu, người duyệt quyết định. Mọi quyết định gắn với phiên bản hồ sơ; sửa số liệu thì quyết định cũ tự mất hiệu lực. |

Nguyên tắc: **AI đọc, quy tắc đối chiếu, con người quyết định.** Kết quả AI là gợi ý để người lập xác nhận trước khi lưu; trạng thái hồ sơ do bộ quy tắc quyết định, không do mô hình.

Tính năng chính:
- Bốn kịch bản mẫu: tài khoản thay đổi, hóa đơn khớp, hai nguồn mâu thuẫn, chứng từ thiếu dữ liệu.
- Hai vai trò Người lập / Người duyệt với token do server cấp, tách biệt theo phiên.
- Duyệt có phiên bản: sửa trường trọng yếu làm tăng phiên bản, hủy quyết định cũ, nhật ký ghi trường, giá trị trước/sau (số tài khoản được che).
- Nguồn mâu thuẫn: người lập chọn nguồn đối chiếu và ghi lý do, hệ thống vẫn lưu cả hai nguồn; người duyệt không thể duyệt khi chưa có xác minh độc lập.
- Hàng chờ có bộ lọc, xuất biên bản kiểm toán.

## 3. Chạy từ mã nguồn

Yêu cầu: Node.js 22, npm 10 trở lên.

```sh
npm ci
npm run build          # build shared -> client -> server (bắt buộc trước khi chạy test)
npm test               # Vitest: 78 test (bộ quy tắc, API PayGuard, phần SoiChi gốc)

# Chạy riêng PayGuard (giống bản deploy cho giám khảo)
PAYGUARD_ONLY=1 PORT=5000 node server/dist/index.js
# Mở http://localhost:5000/payguard
```

PowerShell: `$env:PAYGUARD_ONLY='1'; $env:PORT='5000'; node server/dist/index.js`

**Bật AI live:** đặt biến môi trường phía server (không commit khóa):

| Biến | Ý nghĩa |
|---|---|
| `GEMINI_API_KEY` | Khóa Gemini Developer API |
| `GEMINI_MODEL` | Mô hình chính, mặc định `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODEL` | Mô hình dự phòng, mặc định `gemini-4-hydrogen` |
| `GEMINI_STABLE_MODELS` | Danh sách mô hình ổn định dùng khi hai mô hình trên lỗi, mặc định `gemini-3.6-flash,gemini-3.5-flash-lite` (tối đa 4 mô hình tổng cộng) |
| `PAYGUARD_ONLY` | `1` để chỉ mở PayGuard, ẩn các route SoiChi cũ |

Không có khóa thì các kịch bản mẫu và nhập tay vẫn chạy; tải chứng từ mới sẽ báo thiếu bằng chứng chứ không trả kết quả AI giả.

**Kiểm thử thêm:**
```sh
node --import tsx tests/eval-payguard.ts     # đánh giá bộ quy tắc trên 24 ca giả lập
npx playwright install chromium
PAYGUARD_URL=http://127.0.0.1:5000 node tests/e2e-payguard.mjs   # E2E trình duyệt
```

**Deploy:** dùng `Dockerfile` có sẵn (Node 22 Alpine, cổng 8080). Bản dự thi chạy trên Render (gói Free, 1 instance) với `PAYGUARD_ONLY=1`. Trạng thái phiên nằm trong bộ nhớ, hết hạn sau 2 giờ và mất khi server khởi động lại.

## 4. Kết quả đánh giá

`tests/eval-payguard.ts`, 24 ca dữ liệu giả lập đã cấu trúc: 16 ca cần giữ, 0 ca bị báo khớp nhầm; 8 ca bình thường, 0 ca bị giữ nhầm.

Giới hạn: con số này đo **bộ quy tắc** trên dữ liệu đã cấu trúc, chưa đo độ chính xác trích xuất của Gemini, hiệu quả với người dùng thật hay tỷ lệ phát hiện lừa đảo ngoài thực tế.

## 5. Công nghệ

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React.
- **Backend:** Node.js 22, Express, TypeScript, Zod (kiểm tra dữ liệu vào), gọi Gemini qua REST API `generativelanguage.googleapis.com`.
- **AI:** Google Gemini (đa phương thức: PDF, ảnh, văn bản), có timeout và chuỗi mô hình dự phòng (3.8 Flash, 4 Hydrogen, rồi các bản Flash ổn định).
- **Hạ tầng:** Docker, Render.
- **Kiểm thử:** Vitest, Playwright.

Cấu trúc phần PayGuard:
```
server/src/payguard/domain.ts    # mô hình hồ sơ, bộ quy tắc đối chiếu, phiên bản, nhật ký
server/src/payguard/extract.ts   # gọi Gemini, chuẩn hóa bằng chứng, fallback mô hình
server/src/payguard/router.ts    # API /api/payguard: phiên, vai trò, intake, duyệt
client/src/pages/PayGuardPage.tsx
server/tests/payguard*.test.ts, tests/e2e-payguard.mjs, tests/eval-payguard.ts
```

## 6. Tài sản có sẵn

Theo Điều 12.5 và 28.1 thể lệ, đội kê khai các tài sản có trước cuộc thi:

| Tài sản | Nguồn | Phạm vi sử dụng trong bài thi |
|---|---|---|
| Dự án **SoiChi AI** (trợ lý phân tích chi tiêu cho SME) | Do chính đội làm cho Google DevFest Cloud Buildathon Hanoi 2026; commit gốc `51bec648ab2ca502ff10794baff34a5dee45ab9b` (23/10/2026) trong repo này | Tái sử dụng khung monorepo (shared/server/client), cấu hình React/Express/TypeScript, Dockerfile, cơ chế giới hạn tần suất và tách phiên, phụ thuộc Gemini. Các route SoiChi cũ vẫn còn trong mã nhưng bị tắt khi `PAYGUARD_ONLY=1`. README gốc lưu tại `docs/SOICHI-DEVFEST-README.md`. |

SoiChi giải bài toán khác (so sánh giá báo giá, hóa đơn trùng). **Phần làm mới trong thời gian cuộc thi** (từ 20/11/2026): toàn bộ thư mục `server/src/payguard/`, `client/src/pages/PayGuard*`, mô hình người nhận đã xác minh, gom và đối chiếu bằng chứng, hàng chờ, hai vai trò, duyệt có phiên bản, xử lý nguồn mâu thuẫn, biên bản kiểm toán, các test và bộ đánh giá PayGuard. Xem `git log 51bec64..HEAD`.

## 7. Thư viện mã nguồn mở

| Thư viện | Giấy phép | Dùng cho |
|---|---|---|
| React, React DOM, React Router | MIT | Giao diện |
| Vite, Tailwind CSS, PostCSS, Autoprefixer | MIT | Build và CSS |
| Lucide React | ISC | Biểu tượng |
| clsx, tailwind-merge, Recharts | MIT | Tiện ích giao diện, biểu đồ (phần SoiChi) |
| Express, cors, multer, uuid | MIT | Server, upload |
| dotenv | BSD-2-Clause | Biến môi trường |
| Zod, decimal.js | MIT | Kiểm tra dữ liệu, tính tiền chính xác |
| pdf-lib | MIT | Tạo PDF mẫu giả lập |
| @google/genai, @google/generative-ai, googleapis, firebase-admin | Apache-2.0 | SDK Google (phần SoiChi gốc; PayGuard gọi REST trực tiếp) |
| TypeScript, Playwright | Apache-2.0 | Ngôn ngữ, kiểm thử trình duyệt |
| Vitest, tsx, concurrently | MIT | Kiểm thử, chạy dev |

Danh sách đầy đủ và phiên bản chính xác: các `package.json` và `package-lock.json`.

## 8. Công cụ AI đã dùng

| Công cụ | Vai trò |
|---|---|
| Google Gemini (Gemini Developer API) | Thành phần của sản phẩm: đọc chứng từ và yêu cầu thanh toán khi chạy |
| ChatGPT (OpenAI) | Hỗ trợ viết và rà soát mã trong lúc phát triển |
| Claude (Anthropic) | Hỗ trợ rà soát bộ nộp và soạn README này |

Đội chịu trách nhiệm kiểm tra và chỉnh sửa mọi nội dung do công cụ AI gợi ý.

## 9. Dữ liệu

- Toàn bộ nhà cung cấp, số tài khoản, hóa đơn và 24 ca đánh giá là **dữ liệu giả lập do đội tạo**. Không dùng dữ liệu cá nhân hay dữ liệu doanh nghiệp thật.
- Ứng dụng không lưu tệp tải lên. Khi bật AI live, tệp được gửi tới Gemini API để xử lý theo điều khoản của Google. Nhật ký chạy chỉ ghi mã lỗi mô hình, không ghi nội dung chứng từ hay khóa API.
- Giám khảo vui lòng chỉ thử bằng tài liệu giả lập (có sẵn mẫu trong tệp tài liệu thử tùy chọn).

## 10. Giới hạn đã biết

- Bản demo: trạng thái lưu trong bộ nhớ, mất khi khởi động lại; token vai trò chỉ dùng cho phiên demo, chưa phải phân quyền doanh nghiệp.
- Render gói Free có thể cần khoảng 30-60 giây để khởi động ở lần mở đầu.
- Kết quả "khớp" là khớp hồ sơ nội bộ, không phải xác nhận chủ tài khoản tại ngân hàng.

Tài liệu thêm: [docs/PAYGUARD.md](docs/PAYGUARD.md) (bàn giao, kịch bản demo, checklist).
