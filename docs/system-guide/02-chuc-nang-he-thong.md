---
title: Danh mục Chức năng Hệ thống OCOPify
description: Bản đồ toàn diện các phân hệ chức năng đã triển khai trên Web, Mobile, Backend API và AI Worker
status: stable
updated: 2026-12-21
owner: Platform Team
---

# 02 — Danh mục Chức năng Hệ thống

Hệ thống OCOPify được tổ chức theo kiến trúc **Modular Monolith** (25 module NestJS tại `apps/api/src/modules/`, 29 feature React tại `apps/web/src/features/`, ứng dụng di động Expo tại `apps/mobile/` và dịch vụ AI tại `apps/ai-worker/`).

---

## 1. Bản đồ tổng quan các phân hệ chức năng

```mermaid
flowchart TB
    ROOT["Nền tảng OCOPify"]

    ROOT --> C_PORTAL["Cổng Khách hàng (Storefront & Mobile)"]
    ROOT --> V_PORTAL["Cổng Hợp tác xã (Vendor Portal & Mobile)"]
    ROOT --> A_PORTAL["Cổng Quản trị Sàn (Admin Portal)"]
    ROOT --> CORE["Dịch vụ Nền tảng & AI"]

    C_PORTAL --> C1["Trang chủ, Banner & Câu chuyện OCOP"]
    C_PORTAL --> C2["Bản đồ số OCOP 34 tỉnh & Bộ lọc Catalog"]
    C_PORTAL --> C3["Chi tiết SP, Truy xuất Chứng nhận & Đánh giá"]
    C_PORTAL --> C4["Giỏ hàng đa HTX, Voucher & Thanh toán"]
    C_PORTAL --> C5["Theo dõi đơn, Đổi trả & Khiếu nại Escrow 72h"]
    C_PORTAL --> C6["Chat trực tiếp HTX, Thông báo & Hồ sơ cá nhân"]

    V_PORTAL --> V1["Wizard Đăng ký mở gian hàng HTX"]
    V_PORTAL --> V2["Quản lý Sản phẩm, Biến thể & Tồn kho"]
    V_PORTAL --> V3["Bàn xử lý Đơn hàng (Order Desk)"]
    V_PORTAL --> V4["Chứng nhận Cơ sở (ATTP/VietGAP/HACCP)"]
    V_PORTAL --> V5["Voucher HTX, Tài chính & Đối soát Payout"]
    V_PORTAL --> V6["Vendor Insights & Thiết lập Gian hàng"]

    A_PORTAL --> A1["Thẩm định Hồ sơ HTX (Compliance Review)"]
    A_PORTAL --> A2["Kiểm duyệt Sản phẩm & Hạng sao OCOP"]
    A_PORTAL --> A3["Phân xử Tranh chấp & Hoàn tiền"]
    A_PORTAL --> A4["Tài chính Sàn & Giải ngân Payout"]
    A_PORTAL --> A5["Quản lý Người dùng, Gian hàng, Banner & Khuyến mãi"]
    A_PORTAL --> A6["Enterprise Analytics Dashboard"]

    CORE --> S1["Auth (Email OTP, Google OAuth2, Token Rotation)"]
    CORE --> S2["AI Assistant Đa vai trò (Hybrid Chatbot)"]
    CORE --> S3["Media Presigned Upload (R2 Public / Private)"]
    CORE --> S4["Gợi ý cá nhân hóa (Browsing Sessions & Recommendations)"]
```

---

## 2. Chi tiết 6 nhóm chức năng

### Nhóm 1: Khám phá sản phẩm & Storefront (`home`, `catalog`, `products`, `vendors`, `contents`)

- **Trang chủ & Nội dung:** Hiển thị Hero Banners, Flash Sale, sản phẩm nổi bật, câu chuyện làng nghề (`stories`) và gian hàng HTX tiêu biểu.
- **Bản đồ số OCOP tương tác:** Cho phép lọc và khám phá đặc sản theo 6 vùng sinh thái và 34 tỉnh/thành phố mới (theo NQ 202/2025/QH15).
- **Tìm kiếm & Lọc thực tế:** Lọc theo danh mục 2 cấp, tỉnh xuất xứ, hạng sao OCOP (3–5 sao), khoảng giá kèm bộ đếm số lượng thực tế.
- **Chi tiết sản phẩm & Gian hàng:** Bộ sưu tập ảnh + Lightbox phóng to, lựa chọn quy cách/biến thể, xem trực tiếp bản chụp **Chứng nhận OCOP**, xem câu chuyện HTX, thu thập voucher gian hàng.
- **Gợi ý cá nhân hóa:** Theo dõi phiên duyệt web ẩn danh/đăng nhập (`browsing-sessions`) để xếp hạng gợi ý sản phẩm (`recommendations`).

### Nhóm 2: Giỏ hàng, Thanh toán & Giao vận (`cart`, `checkout`, `payments`, `logistics`, `promotions`)

- **Giỏ hàng đa nhà cung cấp:** Tự động nhóm sản phẩm theo từng HTX, hiển thị thanh tiến độ gợi ý mua thêm để tối ưu phí vận chuyển (shipping upsell) và tự động đề xuất voucher lợi nhất (voucher sàn + voucher từng HTX).
- **Đặt hàng & Giữ kho:** Tách 1 đơn cha (`orders`) thành nhiều đơn con (`sub_orders`) theo từng HTX; giữ chỗ tồn kho 15 phút (`stock_reservations`).
- **Đa phương thức thanh toán:**
  - Thanh toán trực tuyến qua **PayOS / VietQR**, **VNPay**, **ZaloPay**, **MoMo**.
  - Thanh toán khi nhận hàng (**COD**) kèm theo dõi trạng thái thu hộ (`codStatus`).
- **Giao vận Logistics:** Khởi tạo vận đơn tự động (`shipments`), tính cước theo kích thước đóng gói 3 chiều (`lengthCm`, `widthCm`, `heightCm`) và trọng lượng, cập nhật hành trình theo thời gian thực.

### Nhóm 3: Hậu mãi, Khiếu nại & Tương tác (`disputes`, `chat`, `profile`)

- **Xác nhận nhận hàng & Ký quỹ Escrow 72h:** Tiền hàng được giữ an toàn trong 72 giờ kể từ khi giao thành công để người mua kiểm tra chất lượng.
- **Đổi trả & Khiếu nại:** Hỗ trợ gửi yêu cầu hoàn tiền kèm ảnh bằng chứng và thông tin ngân hàng nhận hoàn tiền; phân biệt hủy đơn trước giao, hoàn hàng (RTO) và khiếu nại sau giao.
- **Đánh giá xác thực:** Chỉ người đã mua thành công mới được đánh giá sản phẩm kèm hình ảnh và xem phóng to bằng Lightbox.
- **Nhắn tin & Thông báo:** Chat trực tiếp Khách hàng ↔ HTX hỗ trợ thả cảm xúc (reactions) và cảnh báo tin nhắn mới; hệ thống thông báo trạng thái đơn hàng & kiểm duyệt; Trung tâm trợ giúp và chính sách sàn.

### Nhóm 4: Kênh Hợp tác xã — Vendor Portal (`vendor-onboarding`, `vendor-catalog`, `vendor-orders`, `vendor-ops`, `vendor-finance`, `vendor-dashboard`)

- **Đăng ký mở gian hàng (Onboarding Wizard):** Quy trình điền thông tin pháp nhân, địa chỉ trụ sở & kho lấy hàng 2 cấp, tài khoản ngân hàng Payout, tải lên ĐKKD/CCCD/QĐ OCOP và theo dõi vòng phản hồi `NEED_INFO`.
- **Quản lý Sản phẩm & Kho:** Tạo/chỉnh sửa sản phẩm (6 nhóm trường chuẩn Figma), quản lý biến thể, tồn kho, khóa chỉnh sửa thông số vận chuyển khi sản phẩm đang `PUBLISHED` để tránh sai lệch đơn đang giao.
- **Bàn xử lý Đơn hàng (Order Desk):** Xác nhận đơn (SLA 24h), đóng gói, bàn giao vận chuyển, xử lý yêu cầu hủy của khách và xác nhận nhận lại hàng hoàn trả.
- **Tuân thủ & Chứng nhận cơ sở:** Quản lý và gia hạn các giấy phép cơ sở (`FOOD_SAFETY`, `ORGANIC`, `VIETGAP`, `HACCP`, `ISO`), quản lý đánh giá & phiếu hỗ trợ (`support-tickets`).
- **Tài chính & Phân tích:** Tạo voucher riêng của HTX, xem sao kê đối soát kỳ Payout, theo dõi biểu đồ doanh thu và chỉ số vận hành trên **Vendor Dashboard**.

### Nhóm 5: Kênh Quản trị Sàn — Admin Portal (`compliance-review`, `admin-products`, `admin-vendors`, `admin-users`, `admin-finance`, `admin-insights`, `admin-operations`, `admin-promotions`, `admin-reviews`, `admin-storefront`)

- **Thẩm định hồ sơ HTX:** Xem bản chụp hồ sơ pháp lý qua Signed URL riêng tư, quyết định Phê duyệt (`ACCEPTED`), Yêu cầu bổ sung (`NEED_INFO`) hoặc Từ chối (`REJECTED`).
- **Kiểm duyệt sản phẩm & chứng nhận:** Kiểm tra hình ảnh, quy cách đóng gói và bằng OCOP trước khi xuất bản (`PUBLISHED`) hoặc tạm ẩn (`ARCHIVED`).
- **Phân xử tranh chấp & Tài chính sàn:** Xử lý các ca khiếu nại/hoàn tiền, đánh giá lỗi hoàn hàng RTO (`rto_assessments`), đối soát hoa hồng sàn (mặc định 8%) và phê duyệt giải ngân Payout cho HTX.
- **Enterprise Analytics Dashboard:** Hệ thống biểu đồ phân tích doanh thu, đơn hàng, tăng trưởng gian hàng và bộ bảng dữ liệu dùng chung (`shared table kit`).

### Nhóm 6: Trợ lý AI Đa vai trò & Ứng dụng Mobile (`ai-assistant`, `apps/ai-worker`, `apps/mobile`)

- **Hybrid AI Chatbot:** Kiến trúc lai kết hợp truy vấn dữ liệu thực từ NestJS API và suy luận ngôn ngữ tự nhiên từ FastAPI `ai-worker` (giao tiếp bảo mật bằng chữ ký HMAC M2M), hỗ trợ tư vấn mua đặc sản cho khách hàng và hỗ trợ vận hành cho HTX có kiểm soát hạn mức (`vendor_ai_quotas`).
- **Ứng dụng Mobile (Expo React Native):** Cung cấp trải nghiệm gốc trên di động cho cả hai vai trò:
  - _Customer:_ Trang chủ, Bản đồ số, Tìm kiếm, Giỏ hàng, Thanh toán, Theo dõi vận đơn, Tin nhắn, Hồ sơ.
  - _Vendor (`(vendor)`):_ Tổng quan doanh thu, Xử lý đơn hàng, Sản phẩm & Tồn kho, Chứng nhận, Khuyến mãi, Cài đặt cửa hàng.
