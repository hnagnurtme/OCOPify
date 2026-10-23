# Kế hoạch Lộ trình & Phân bổ Sprint (Master Release Roadmap)

Tài liệu này đóng vai trò là kim chỉ nam cho Quản trị viên Dự án (PM/Scrum Master) để điều phối nguồn lực, theo dõi tiến độ và đảm bảo dự án OCOPify MVP được bàn giao đúng hạn. Lộ trình được thiết kế theo mô hình Agile/Scrum, kéo dài trong **8 tuần (4 Sprints)**.

---

## 1. Quy ước Làm việc (Team Agreements)

Để tránh tình trạng "thắt cổ chai" (bottleneck) giữa các khâu BA -> UI/UX -> Dev -> QA, toàn bộ dự án phải tuân thủ nghiêm ngặt 2 tiêu chuẩn sau:

### Definition of Ready (DoR) - Tiêu chuẩn đưa task vào Code

Một User Story chỉ được phép kéo vào Sprint (In Progress) khi đạt đủ:

- [x] Đã có Wireframe/UI Design được duyệt (đối với task Frontend).
- [x] Acceptance Criteria (AC) đã được định nghĩa chi tiết, bao gồm cả luồng lỗi (Edge cases).
- [x] Đã xác định rõ các API/Webhook cần gọi (tham chiếu `04_API_Integration_Matrix.md`).

### Definition of Done (DoD) - Tiêu chuẩn hoàn thành Task

Một User Story chỉ được kéo sang cột "Done" khi đạt đủ:

- [x] Code đã được review (Merge Request / Pull Request được approve).
- [x] Vượt qua 100% Unit Test cho các logic cốt lõi (đặc biệt là Pro-rata và Escrow).
- [x] Đã deploy thành công lên môi trường kiểm thử (Staging/Test).
- [x] Được QA xác nhận Pass toàn bộ Acceptance Criteria.

---

## 2. Phân bổ Lộ trình (Sprint Roadmap)

Độ dài mỗi Sprint: **2 Tuần**.

### Sprint 1: Xây móng & Nguồn Cung (Foundation & Supply Side)

**Mục tiêu (Sprint Goal):** Hoàn thiện phân hệ đăng ký pháp lý cho Hợp tác xã (HTX) và số hóa toàn bộ danh mục sản phẩm lên hệ thống.

- **Tài nguyên tập trung:** Backend (Thiết kế Database ERD, CRUD User/Product), Frontend (Portal HTX).
- **Danh sách User Story:**
  - Epic 1 (Onboarding): US-1.1 (Đăng ký CCCD/MST), US-1.2 (Sàn duyệt hồ sơ), US-1.3 (Cấu hình STK/OTP).
  - Epic 2 (Catalog): US-2.1 (Đăng sản phẩm OCOP), US-2.2 (Quản lý tồn kho).
- **Rủi ro chú ý:** Cần chốt chặt Database Schema ngay từ Sprint này.

### Sprint 2: Nguồn Cầu & Trải nghiệm Mua sắm (Demand Side & Shopping Cart)

**Mục tiêu (Sprint Goal):** Khách hàng có thể tìm kiếm sản phẩm, đưa vào giỏ hàng và hệ thống xử lý tách đơn chính xác.

- **Tài nguyên tập trung:** Frontend/Mobile (App Khách hàng), Backend (Thuật toán Giỏ hàng).
- **Danh sách User Story:**
  - Epic 3 (Marketplace): US-3.1 (Bản đồ tỉnh/thành), US-3.2 (Tìm kiếm/Lọc), US-3.3 (Chi tiết SP), US-3.5 (Trang gian hàng HTX).
  - Epic 4 (Order Processing): US-4.1 (Gợi ý gom chung HTX), US-4.2 (Tách Master Order thành Sub-orders).
- **Rủi ro chú ý:** Logic tách đơn cần viết Unit Test kỹ lượng để tránh lỗi tính toán sai số tiền tổng.

### Sprint 3: Thanh toán, Vận chuyển & Ký quỹ (Checkout, Logistics & Escrow)

**Mục tiêu (Sprint Goal):** Hoàn thiện mạch máu giao dịch. Khách thanh toán tiền thật, bưu cục sinh mã vận đơn, và bắt đầu tính giờ Ký quỹ 72h.

- **Tài nguyên tập trung:** Tích hợp API (System Integration).
- **Danh sách User Story:**
  - Epic 6 (Payments): US-6.1 (Tích hợp VietQR, VNPay, MoMo, ZaloPay & COD thông minh theo Location Matching Engine), US-6.2 (Đóng băng Escrow 72h).
  - Epic 5 (Logistics): US-5.1 (Tạo mã QR ZNS báo đơn), US-5.3 (Cập nhật hành trình Webhook), US-5.5 (Đối soát bưu cục thu hộ COD).
  - Tích hợp chéo: Khóa tồn kho 15p chờ thanh toán.
- **Rủi ro chú ý:** Sprint nặng nhất dự án. Cần setup tài khoản Sandbox (GHN, MoMo, Zalo) ngay từ Sprint 1 để sẵn sàng cho Sprint 3. Phải triển khai cơ chế Retry/Idempotency.

### Sprint 4: Khiếu nại, Đối soát & Kỷ luật (Dispute, Payout & Policy)

**Mục tiêu (Sprint Goal):** Đóng kín vòng đời sản phẩm, xử lý các luồng ngoại lệ, hoàn tiền và đối soát doanh thu, chuẩn bị Go-Live.

- **Tài nguyên tập trung:** Kế toán (Finance/Admin Dashboard), Logic xử lý ngoại lệ.
- **Danh sách User Story:**
  - Epic 7 (Dispute): US-7.1 (Hoàn tiền <=150k không thu hồi), US-7.2 (Hoàn tiền >150k có thu hồi).
  - Epic 6 (Payments): US-6.4 (Chốt Payout ngày 1 & 15), US-6.5 (Kết xuất báo cáo Thuế NĐ91).
  - Epic 8 (Marketing): US-8.1 (Phạt khóa gian hàng quá hạn SLA 24h), US-4.3 (Thuật toán hoàn Voucher Pro-rata).
- **Rủi ro chú ý:** Luồng hoàn tiền (Refund API) liên quan đến tiền thật, yêu cầu QA test cực kỳ cẩn thận kịch bản khách boom hàng (RTO).

---

## 3. Cột mốc Nghiệm thu (Milestones & UAT)

1. **Milestone 1 (Cuối Sprint 2): Demo Luồng Đặt Hàng Chay**
   - _Đầu ra:_ Có thể đóng vai HTX đăng sản phẩm -> Đóng vai Khách hàng tìm mua -> Bỏ vào giỏ -> Nhìn thấy kết quả tách kiện hàng.
2. **Milestone 2 (Cuối Sprint 4): User Acceptance Testing (UAT) End-to-End**
   - _Đầu ra:_ Chạy xuyên suốt 1 đơn hàng từ lúc Thanh toán MoMo -> GHN giao thành công -> Đợi 3 ngày (Fast-forward thời gian server) -> Hệ thống tự động đẩy tiền về ví Payout của HTX.
3. **Go-Live Prep:**
   - Duyệt App Store / Google Play.
   - Trỏ Domain Production, thay thế khóa API Sandbox bằng khóa API Thật (Production Keys).
