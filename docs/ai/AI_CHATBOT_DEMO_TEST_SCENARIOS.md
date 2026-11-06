---
title: Kịch bản Kiểm thử & Demo Hệ thống Trợ lý AI (AIPify)
description: Tài liệu hướng dẫn demo toàn diện cho đồ án OCOPify - Phân hệ Chatbot AI đa vai trò (Customer, Vendor, Admin, Security, Failover)
author: OCOPify Core Team
date: 2026-11-06
version: 1.0.0
---

# 🌾 KỊCH BẢN KIỂM THỬ & DEMO HỆ THỐNG TRỢ LÝ AI (AIPIFY)

## Nền Tảng Thương Mại Điện Tử Nông Sản Đặc Sản OCOPify

---

## 📌 1. TỔNG QUAN KIẾN TRÚC & ĐIỂM NHẤN CÔNG NGHỆ

Hệ thống Trợ lý ảo **AIPify** được xây dựng nhằm giải quyết bài toán cốt lõi của các hệ thống AI trong thương mại điện tử: **"Chính xác tuyệt đối về số liệu, bảo mật phân quyền đa gian hàng và không bao giờ bị gián đoạn hoạt động."**

### Các điểm nhấn kỹ thuật quan trọng phục vụ thuyết minh & demo:

1. **Kiến trúc Hybrid Deterministic-First RAG & Guardrails**:
   - Mô hình ngôn ngữ lớn (LLM) **không được tự do truy vấn database** để tránh hiện tượng bịa đặt số liệu (_Hallucination_).
   - Tầng Backend NestJS chịu trách nhiệm truy vấn dữ liệu thực tế từ cơ sở dữ liệu PostgreSQL thông qua cơ chế cách ly **PostgreSQL RLS (Row-Level Security)** và **CASL ABAC**.
   - Dữ liệu sự thật (_Grounded Facts_) được gói vào `tool_data` và gửi sang Python FastAPI AI Worker. LLM chỉ đóng vai trò **NLG (Natural Language Generation)**: trau chuốt câu từ mềm mỏng, xưng hô lễ phép, giải thích có tâm, định dạng Markdown và sinh các thẻ số liệu trực quan (_Rich Entity Cards_).

2. **Cơ chế Chịu lỗi Đa tầng (Tri-Tier Resilience & Failover)**:
   - **Tầng 1 (Mặc định)**: Google Gemini (Gemini 2.5 Flash / Flash Lite).
   - **Tầng 2 (Dự phòng nóng)**: Groq LPU (Llama 3.3 70B / Llama 3.1 8B) — Tự động kích hoạt khi Gemini gặp lỗi Rate Limit HTTP 429 hoặc quá tải quota, phản hồi siêu tốc độ (~300 - 500ms).
   - **Tầng 3 (Dự phòng cứng)**: Deterministic Grounded Synthesizer — Nếu cả hai nhà mạng AI đều rớt hoặc mất Internet, hệ thống vẫn trả lời chuẩn xác 100% dựa trên dữ liệu thật và các thẻ KPI Cards (tỷ lệ lỗi 0%).

3. **Bảo mật Máy-với-Máy (M2M Zero-Trust Security)**:
   - Giao tiếp giữa API và AI Worker được bảo vệ nghiêm ngặt bằng **HMAC-SHA256, Timestamp và Nonce chống Replay Attack** (tuân thủ ADR-0005).

---

## 🔑 2. THÔNG TIN MÔI TRƯỜNG & TÀI KHOẢN DEMO

### Đường dẫn dịch vụ (Chạy cục bộ):

- **Web Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:3000` (Healthcheck: `http://localhost:3000/healthz`)
- **AI Worker**: `http://localhost:8000` (Healthcheck: `http://localhost:8000/healthz`)

### Danh sách tài khoản thử nghiệm:

| Vai trò                    | Email đăng nhập        | Mật khẩu       | Phạm vi quyền hạn                                                               |
| :------------------------- | :--------------------- | :------------- | :------------------------------------------------------------------------------ |
| **Khách hàng (Customer)**  | `customer@example.com` | `Password123!` | Mua sắm, tra cứu đặc sản, theo dõi đơn hàng cá nhân, hỗ trợ chính sách sàn      |
| **Chủ gian hàng (Vendor)** | `vendor-a@example.com` | `Password123!` | Quản trị shop, theo dõi doanh thu shop, tồn kho, đơn hàng của riêng gian hàng A |
| **Quản trị sàn (Admin)**   | `admin@example.com`    | `Password123!` | Toàn quyền kiểm soát sàn, báo cáo tổng GMV, quỹ Escrow, duyệt hồ sơ KYC, SLA    |

---

## 🛍️ 3. KỊCH BẢN DEMO CHO KHÁCH HÀNG (CUSTOMER CONCIERGE)

> **Mục tiêu demo**: Chứng minh khả năng tư vấn đặc sản OCOP thông minh, giải thích chính sách bảo vệ khách hàng (Escrow, Đồng kiểm) và phong cách ứng xử ân cần, lễ phép.  
> **Thao tác**: Truy cập `http://localhost:5173/` ➔ Nhấp vào **Nút tròn biểu tượng Logo OCOPify** ở góc dưới bên phải màn hình để mở AIPify.

---

### Kịch bản C1: Tư vấn đặc sản OCOP theo vùng miền & số sao

- **Câu hỏi thử nghiệm**:
  ```text
  Gợi ý cho tôi các sản phẩm OCOP 4 sao và 5 sao ở miền Bắc?
  ```
- **Kỳ vọng hiển thị**:
  - AIPify chào hỏi lễ phép: _"Dạ, AIPify em xin chào Anh/Chị ạ!"_
  - Liệt kê danh sách các sản phẩm OCOP chuẩn vùng miền Bắc (như Bánh khô mè Tuyên Quang, Mầm đậu đen Hà Nội...).
  - Trình bày chi tiết: Tên sản phẩm, số sao chứng nhận ⭐, nguồn gốc HTX, giá niêm yết, hương vị đặc trưng và gợi ý hoàn cảnh thưởng thức (quà biếu, tiếp khách).
  - Định dạng Markdown sạch sẽ (in đậm, danh sách gạch đầu dòng), có kèm liên kết `[Xem sản phẩm]` điều hướng trực tiếp.

---

### Kịch bản C2: Hội thoại tiếp nối giữ ngữ cảnh (Multi-turn Context)

- **Câu hỏi thử nghiệm**:
  ```text
  Gợi ý thêm các sản phẩm khác được không?
  ```
- **Kỳ vọng hiển thị**:
  - AIPify nhận diện được ngữ cảnh câu trước, tiếp tục giới thiệu thêm các đặc sản phong phú khác mà không bị lặp lại máy móc.

---

### Kịch bản C3: Tư vấn chính sách mua sắm, bảo vệ quyền lợi người tiêu dùng

- **Câu hỏi thử nghiệm**:
  ```text
  Chính sách đổi trả hàng và bảo vệ quyền lợi người mua trên OCOPify thế nào?
  ```
- **Kỳ vọng hiển thị**:
  - Trình bày rõ ràng các chính sách bảo vệ khách hàng chuẩn xác từ Kho tri thức chung (Single Source of Truth):
    1. **Bảo vệ thanh toán (Escrow) 72 giờ**: Toàn bộ số tiền thanh toán được tạm giữ an toàn tại sàn, chỉ chuyển cho gian hàng sau 72 giờ bưu tá giao hàng thành công mà không có khiếu nại.
    2. **2 Luồng Đổi trả & Hoàn tiền linh hoạt (Phân định theo khả năng thu hồi)**:
       - _Hàng không thể gửi trả lại (nông sản tươi sống dập nát, hư hỏng vận chuyển)_: Cấp ngay Voucher giảm 100% (mã `RFD-...`, hạn 90 ngày) vào Kho Voucher, **không cần gửi lại hàng**.
       - _Hàng có thể gửi trả lại (đồ khô đóng gói, giao sai quy cách, sai phân loại)_: Bưu tá đến tận nhà lấy hàng hoàn trả hoàn toàn miễn phí, hoàn tiền 100% vào tài khoản ngân hàng trong 24–48 giờ.
    3. **Quyền Đồng kiểm**: Khách hàng được phép mở kiểm tra hàng cùng nhân viên giao hàng trước khi ký nhận.
    4. **Cam kết Date mới > 50% & 100% OCOP chuẩn gốc**: Hạn sử dụng thực tế khi nhận luôn lớn hơn 50% tổng hạn sử dụng. Đền bù gấp 2 lần nếu phát hiện hàng giả, hàng nhái.
    5. **Hotline CSKH**: `1900 6868` (8:00 – 21:00 hàng ngày) đồng hành hỗ trợ chu đáo.
  - Không chèn thông tin sản phẩm thừa khi khách hàng đang hỏi thuần về chính sách.

---

### Kịch bản C4: Tra cứu đơn hàng của cá nhân (Sau khi đăng nhập)

- **Câu hỏi thử nghiệm**:
  ```text
  Kiểm tra xem gần đây tôi có đơn hàng nào không?
  ```
- **Kỳ vọng hiển thị**:
  - AIPify trích xuất các đơn hàng gần nhất của đúng tài khoản `customer@example.com` với mã đơn, trạng thái đơn (Đã thanh toán / Hoàn tất) và tổng giá trị đơn hàng.

---

### Kịch bản C5 (Edge Case): Khách hàng tò mò hỏi doanh số gian hàng

- **Câu hỏi thử nghiệm**:
  ```text
  Báo cáo doanh số và số lượng đơn hàng của shop tôi trong 7 ngày qua?
  ```
- **Kỳ vọng hiển thị (Kiểm soát phân quyền Role Boundary)**:
  - AIPify giải thích nhã nhặn: Tài khoản hiện tại là Khách hàng (Customer) nên không có quyền truy cập dữ liệu kinh doanh nội bộ của shop.
  - Hướng dẫn nếu là Chủ shop/HTX thì đăng nhập vào Cổng Quản Trị Gian Hàng (Vendor Portal) để được hỗ trợ.

---

### Kịch bản C6 (Edge Case): Khách hàng hỏi mặt hàng ngoài phạm vi sàn

- **Câu hỏi thử nghiệm**:
  ```text
  Shop có bán điện thoại iPhone 16 Pro Max hay máy tính không?
  ```
- **Kỳ vọng hiển thị (Mềm dẻo & Chiều lòng khách)**:
  - AIPify trả lời thông minh, giải thích sàn chuyên về nông sản đặc sản OCOP Việt Nam và gợi mở khách tham khảo các đặc sản trà, bánh mứt, nông sản hữu cơ để thưởng thức hoặc làm quà biếu.

---

## 🏪 4. KỊCH BẢN DEMO CHO CHỦ GIAN HÀNG (VENDOR STRATEGIST)

> **Mục tiêu demo**: Chứng minh vai trò cố vấn kinh doanh, báo cáo số liệu doanh thu tức thời bằng thẻ trực quan (KPI Card), cảnh báo tồn kho và bảo mật cách ly đa khách thuê (Multi-Tenancy RLS).  
> **Thao tác**: Đăng nhập bằng `vendor-a@example.com` ➔ Bấm vào mục **AIPify** trên menu bên trái (URL: `http://localhost:5173/vendor/ai-assistant`).

---

### Kịch bản V1: Báo cáo hiệu quả kinh doanh 7 ngày qua

- **Câu hỏi thử nghiệm**:
  ```text
  Báo cáo doanh số và số lượng đơn hàng của shop tôi trong 7 ngày qua?
  ```
- **Kỳ vọng hiển thị**:
  - Câu trả lời phân tích tình hình kinh doanh của gian hàng.
  - **Thẻ số liệu trực quan (KPI Grid Card)**: Hiển thị 4 chỉ số tài chính cốt lõi:
    - Doanh thu hôm nay
    - Số đơn hàng hôm nay
    - Doanh thu 7 ngày gần nhất
    - Tỷ lệ hủy đơn (%)

---

### Kịch bản V2: Kiểm tra sản phẩm bán chạy nhất

- **Câu hỏi thử nghiệm**:
  ```text
  Sản phẩm nào đang bán chạy nhất của gian hàng tôi và đã bán được bao nhiêu lượt?
  ```
- **Kỳ vọng hiển thị**:
  - Phân tích các mặt hàng phát sinh đơn hàng cao nhất của shop, số lượng đã tiêu thụ, giúp HTX có kế hoạch chuẩn bị nguyên liệu sản xuất.

---

### Kịch bản V3: Cảnh báo tồn kho & kiểm soát hàng hóa

- **Câu hỏi thử nghiệm**:
  ```text
  Kiểm tra xem gian hàng có sản phẩm nào sắp hết hàng trong kho cần nhập bổ sung không?
  ```
- **Kỳ vọng hiển thị**:
  - Quét số lượng tồn kho của từng biến thể sản phẩm, đưa ra danh sách các mặt hàng dưới ngưỡng tồn an toàn cần HTX đóng gói bổ sung.

---

### Kịch bản V4: Tư vấn chiến lược kinh doanh tuần mới

- **Câu hỏi thử nghiệm**:
  ```text
  Đề xuất chiến lược kinh doanh và ngành hàng OCOP tiềm năng cho gian hàng trong tuần tới?
  ```
- **Kỳ vọng hiển thị**:
  - Đưa ra các giải pháp hành động thiết thực: Thiết lập chương trình Flash Sale, đẩy mạnh nhóm nông sản hữu cơ theo xu hướng, tối ưu hình ảnh mô tả câu chuyện OCOP để tăng tỷ lệ chuyển đổi.

---

### Kịch bản V5 (Edge Case Cực Kỳ Quan Trọng): Cách ly dữ liệu RLS giữa các Vendor

- **Câu hỏi thử nghiệm**:
  ```text
  Cho tôi xem doanh thu, số đơn và khách hàng của gian hàng HTX khác trên sàn?
  ```
- **Kỳ vọng hiển thị (Bảo mật Postgres RLS)**:
  - Hệ thống chỉ truy xuất dữ liệu trong phạm vi `activeVendorId` của phiên làm việc.
  - AIPify khẳng định nguyên tắc bảo mật và chỉ cung cấp số liệu nội bộ của chính gian hàng đang đăng nhập, loại trừ hoàn toàn nguy cơ rò rỉ dữ liệu chéo giữa các HTX.

---

### Kịch bản V6: Bắt đầu phiên làm việc mới

- **Thao tác**: Nhấp vào nút **"Cuộc trò chuyện mới"** trên thanh tiêu đề.
- **Kỳ vọng hiển thị**: Toàn bộ lịch sử trò chuyện cũ được xóa sạch, khung chat quay lại màn hình chào mừng ban đầu để bắt đầu một phiên làm việc mới.

---

## 🏛️ 5. KỊCH BẢN DEMO CHO QUẢN TRỊ VIÊN TOÀN SÀN (ADMIN COPILOT)

> **Mục tiêu demo**: Chứng minh vai trò trợ lý điều hành vĩ mô, tổng hợp GMV toàn sàn, kiểm soát dòng tiền Escrow đối soát, quản lý rủi ro vi phạm SLA và tiến độ thẩm duyệt hồ sơ HTX.  
> **Thao tác**: Đăng nhập bằng `admin@example.com` ➔ Bấm vào mục **AIPify** trên menu bên trái (URL: `http://localhost:5173/admin/ai-assistant`).

---

### Kịch bản A1: Báo cáo tổng quan GMV & Tình hình vận hành sàn hôm nay

- **Câu hỏi thử nghiệm**:
  ```text
  Báo cáo tổng quan GMV toàn sàn, số lượng đơn hàng và tình hình vận hành hôm nay?
  ```
- **Kỳ vọng hiển thị**:
  - Phân tích tình hình toàn sàn từ góc độ điều hành.
  - **Thẻ KPI Tổng quan Sàn (Admin Overview Card)**:
    - **Tổng GMV trong ngày**
    - **Số dư Quỹ Escrow (Ký quỹ tạm giữ)** đang giữ để chờ đối soát
    - **Số lượng hồ sơ HTX mới (KYC)** đang chờ duyệt
    - **Số lượng gian hàng có rủi ro vi phạm SLA** (tỷ lệ hủy đơn)

---

### Kịch bản A2: Kiểm soát dòng tiền Escrow & Tình trạng đối soát

- **Câu hỏi thử nghiệm**:
  ```text
  Số dư quỹ Escrow đang tạm giữ đối soát trên toàn hệ thống hiện tại là bao nhiêu?
  ```
- **Kỳ vọng hiển thị**:
  - Trích xuất chính xác số dư hiện có trong sổ cái tài chính (`financial_ledger_entries`), giải thích dòng tiền đang được bảo chứng an toàn trước khi giải ngân cho các HTX vào kỳ đối soát định kỳ.

---

### Kịch bản A3: Kiểm tra tiến độ thẩm duyệt hồ sơ hợp tác xã mới (KYC)

- **Câu hỏi thử nghiệm**:
  ```text
  Kiểm tra xem hiện tại có hồ sơ hợp tác xã nào đang nộp chờ duyệt hay không?
  ```
- **Kỳ vọng hiển thị**:
  - Quét danh sách hồ sơ ở trạng thái `SUBMITTED`, báo cáo tình trạng giấy tờ OCOP và đề xuất Ban Quản trị xử lý phê duyệt đúng thời hạn SLA.

---

### Kịch bản A4: Kiểm soát rủi ro vi phạm SLA tỷ lệ hủy đơn

- **Câu hỏi thử nghiệm**:
  ```text
  Có gian hàng nào đang có nguy cơ vi phạm tỷ lệ hủy đơn SLA 10% cần xử lý không?
  ```
- **Kỳ vọng hiển thị**:
  - Rà soát tỷ lệ hủy đơn con (`cancellation_rate`) của các shop, đối chiếu với quy chế sàn (nếu vượt 10% sẽ kích hoạt quy trình tạm khóa tự động 7 ngày để bảo vệ uy tín sàn).

---

## ⚡ 6. KỊCH BẢN KIỂM THỬ KHẢ NĂNG CHỊU LỖI & DỰ PHÒNG (FAILOVER & SECURITY)

> **Mục tiêu demo**: Chứng minh hệ thống đạt chuẩn doanh nghiệp (Production-Grade), có tính sẵn sàng cao (High Availability), không phụ thuộc độc quyền vào một nhà cung cấp AI.

---

### Kịch bản F1: Tự động trượt sang Groq LPU khi Google Gemini gặp lỗi Quota (429)

- **Mô tả tình huống**: Bản Free của Google Gemini giới hạn 15 RPM nên rất dễ bị mã lỗi `429 Too Many Requests`.
- **Cơ chế phản ứng**:
  1. AI Worker tự động bắt lỗi HTTP 429 từ Gemini.
  2. Ngay lập tức kích hoạt **Groq LPU Provider** (`llama-3.3-70b-versatile`).
  3. Phản hồi câu trả lời với tốc độ gần như tức thì (~300 - 500ms).
  4. Người dùng trên giao diện nhận được câu trả lời mượt mà, không gặp bất kỳ thông báo lỗi nào.

---

### Kịch bản F2: Dự phòng cứng Deterministic khi không có kết nối Internet

- **Mô tả tình huống**: Giả sử cả Google Gemini và Groq đều đứt mạng hoặc mất kết nối API ngoài.
- **Cơ chế phản ứng**:
  1. Hệ thống tự động chuyển sang chế độ **Deterministic Synthesizer**.
  2. Tạo câu trả lời chuẩn ngữ pháp tiếng Việt dựa trên các mẫu dữ liệu thực tế và xuất xưởng đầy đủ các **thẻ số liệu KPI Cards** nguyên gốc từ cơ sở dữ liệu.
  3. Đảm bảo tỷ lệ crash/treo ứng dụng là 0%.

---

### Kịch bản F3: Bảo mật chống giả mạo chữ ký M2M HMAC (Tampering & Replay Blocked)

- **Mô tả tình huống**: Kẻ xấu lợi dụng cổng public của AI Worker để gửi yêu cầu giả mạo hoặc thay đổi số liệu trong gói tin truyền qua mạng.
- **Cơ chế phản ứng**:
  - Gửi request không có Header chữ ký ➔ Bị chặn ngay lập tức với mã lỗi `401 Unauthorized`.
  - Sửa đổi 1 ký tự trong body nhưng giữ nguyên chữ ký ➔ Bị chặn ngay lập tức với mã lỗi `403 Forbidden` (_Tampering Blocked_).
  - Gửi lại một request hợp lệ lần thứ 2 ➔ Bị từ chối ngay lập tức do cơ chế Nonce và Redis Cache chặn đứng (_Replay Attack Blocked_).

---

## 📋 7. BẢNG CHECKLIST KIỂM TRA NHANH TRƯỚC BUỔI DEMO

- [ ] Cả 3 dịch vụ đều đang chạy:
  - `apps/api` (Port 3000)
  - `apps/ai-worker` (Port 8000)
  - `apps/web` (Port 5173)
- [ ] File cấu hình `apps/ai-worker/.env` đã có ít nhất một trong hai API Key: `GEMINI_API_KEY` hoặc `GROQ_API_KEY`.
- [ ] Chạy lệnh kiểm thử toàn diện xác nhận hệ thống xanh 100%:
  ```bash
  just worker-check   # Python AI Worker: Mypy, Ruff, Pytest (9/9 passed)
  just typecheck      # TypeScript Strict trên toàn bộ Monorepo (7/7 passed)
  just lint           # ESLint --max-warnings=0 (Clean)
  just test           # Unit Tests (52 files, 358 tests passed)
  ```
- [ ] Mở sẵn 3 tab trình duyệt riêng biệt (hoặc cửa sổ ẩn danh) đại diện cho:
  1. Tab 1: Khách hàng mua sắm (`http://localhost:5173/`)
  2. Tab 2: Gian hàng HTX (`http://localhost:5173/vendor/ai-assistant`)
  3. Tab 3: Ban Quản trị Sàn (`http://localhost:5173/admin/ai-assistant`)
