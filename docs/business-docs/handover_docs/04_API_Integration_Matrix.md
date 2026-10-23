# Ma trận Tích hợp Hệ thống (API Integration Matrix)

Tài liệu đặc tả các điểm chạm kỹ thuật (touchpoints) giữa Backend của OCOPify và các dịch vụ Bên thứ 3 (3rd-party services), định nghĩa rõ các luồng Webhook và cơ chế xử lý ngoại lệ (Exception Handling).

---

## 1. Đối tác Bưu chính (Logistics - GHN, Viettel Post)

| Tên Giao dịch                | Phương thức    | Mô tả Nghiệp vụ & Yêu cầu Kỹ thuật                                                                                                                                       |
| ---------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tính cước tạm tính**       | API (Gọi đi)   | Tính phí vận chuyển dựa trên địa chỉ và trọng lượng. <br>[Tối ưu] Hỗ trợ lưu Redis Cache theo tuyến để tối ưu T/G phản hồi tại trang Checkout.                           |
| **Tạo vận đơn**              | API (Gọi đi)   | Khởi tạo mã bưu gửi. <br>[Bảo mật] Bắt buộc cấu hình **Idempotency Key** để chống lặp mã bưu gửi. <br>[Dự phòng] Triển khai Message Queue để Retry ngầm khi API Timeout. |
| **Đồng bộ hành trình**       | Webhook (Nhận) | Tiếp nhận trạng thái: `picking`, `delivered`, `delivery_fail`, `return`.                                                                                                 |
| **Thu hộ COD**               | Webhook (Nhận) | Cập nhật số tiền bưu tá đã thu mặt tại nhà khách (`cod_status = COLLECTED`), ghi nhận công nợ bưu cục (`CARRIER_RECEIVABLE`).                                            |
| **Đối soát Bưu cục (Batch)** | Webhook/API    | Tiếp nhận bảng kê đối soát định kỳ, đối chiếu tổng COD thực thu, cấn trừ cước bưu chính và xác nhận tiền chuyển về tài khoản ngân hàng sàn (`SETTLED`).                  |
| **Quét dự phòng (Polling)**  | API (Gọi đi)   | [Dự phòng] Cronjob định kỳ truy vấn trạng thái đơn để đề phòng hệ thống đối tác rớt mạng không đẩy Webhook, đảm bảo đồng hồ Escrow hoạt động chính xác.                  |
| **Cập nhật cân nặng**        | Webhook (Nhận) | Bưu cục phản hồi trọng lượng/kích thước thực tế tại kho. Hệ thống tự động ghi nhận chênh lệch cước phí (nếu có).                                                         |

---

## 2. Đối tác Thanh toán & Tài chính (Payment & Banking)

| Tên Giao dịch           | Phương thức    | Mô tả Nghiệp vụ & Yêu cầu Kỹ thuật                                                                                                                                               |
| ----------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Xác thực Tài khoản**  | API (Gọi đi)   | Name Enquiry API: Truy vấn tên chủ tài khoản ngân hàng lúc đăng ký, đảm bảo trùng khớp với tên pháp nhân/chủ nhiệm HTX.                                                          |
| **Khởi tạo thanh toán** | API (Gọi đi)   | Sinh mã VietQR động hoặc link thanh toán ví điện tử.                                                                                                                             |
| **Nhận kết quả (IPN)**  | Webhook (Nhận) | Cổng thanh toán xác nhận tiền đã vào ví Sàn. <br>[Bảo mật] Yêu cầu mã hóa Check Sum / Chữ ký số (Signature) nghiêm ngặt.                                                         |
| **Hoàn tiền (Refund)**  | API (Gọi đi)   | Hỗ trợ hoàn tiền một phần (Partial Refund). <br>[Bảo mật] Bắt buộc sử dụng **Idempotency Key**. Trạng thái Refund ở dạng `Processing` cho đến khi nhận được xác nhận thành công. |
| **Chi trả (Payout)**    | API (Gọi đi)   | API Chi hộ Doanh nghiệp. Lập lệnh chuyển khoản tự động hàng loạt (Batch transfer) cho các HTX vào kỳ đối soát định kỳ.                                                           |

---

## 3. Hệ thống Thông báo (Zalo ZNS / SMS)

| Tên Giao dịch         | Phương thức   | Mô tả Nghiệp vụ & Yêu cầu Kỹ thuật                                                                                                                                       |
| --------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Báo đơn mới (ZNS)** | API (Gọi đi)  | Gửi mẫu tin nhắn ZNS có tích xanh, đính kèm Barcode/QR Code của kiện hàng. <br>[Dự phòng] Tự động chuyển hướng gọi API SMS truyền thống nếu API ZNS trả về lỗi `Failed`. |
| **Nhắc nhở SLA**      | API (Gọi đi)  | Gửi SMS nhắc nhở HTX tiếp nhận đơn ở mốc thời gian 6 giờ.                                                                                                                |
| **Gửi File Đối soát** | SMTP (Gọi đi) | Gửi email đính kèm file PDF/Excel bảng kê đối soát và cấn trừ cước phí.                                                                                                  |
