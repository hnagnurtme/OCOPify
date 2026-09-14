# ADR-0005: HMAC-SHA256 thay vì mTLS cho giao tiếp M2M

- **Trạng thái:** accepted
- **Ngày:** 2026-09-14

## Bối cảnh

`apps/api` (VPS 1) gọi `apps/ai-worker` (VPS 2) qua Internet công cộng, hai domain khác nhau. Cần xác thực máy-với-máy: bên gọi đúng là ai, và payload không bị sửa trên đường.

## Các phương án đã cân nhắc

| Phương án                           | Ưu                                                                               | Nhược                                                                                        |
| :---------------------------------- | :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| API key tĩnh trong header           | Đơn giản nhất                                                                    | Không chống replay, không chống sửa payload; lộ key là lộ tất cả                             |
| mTLS                                | Chuẩn mạnh nhất, xác thực cả hai chiều                                           | Cần PKI nội bộ, xoay vòng chứng chỉ, cấu hình Nginx phức tạp; chứng chỉ hết hạn là downtime  |
| JWT ký bằng khóa riêng              | Có hạn dùng sẵn                                                                  | Không ký body ➔ không chống sửa payload nếu không tự thêm                                    |
| **HMAC-SHA256 + timestamp + nonce** | Ký cả body và query ➔ chống sửa; timestamp + nonce ➔ chống replay; không cần PKI | Shared secret phải xoay vòng thủ công; hai phía phải tạo canonical string **giống hệt nhau** |

## Quyết định

HMAC-SHA256 trên canonical string gồm method, path, query đã sort, timestamp, nonce và hash của raw body. Đặt trong mô hình phòng thủ nhiều lớp: tường lửa IP whitelist ➔ TLS ➔ HMAC ➔ presigned URL cho file lớn.

Chọn HMAC vì nó đủ mạnh cho mối đe dọa thực tế mà **không tạo ra một chế độ hỏng mới** — chứng chỉ mTLS hết hạn giữa đêm là sự cố hoàn toàn có thật và hoàn toàn tránh được bằng cách không dùng nó.

## Hệ quả

**Dễ hơn:** triển khai trong vài chục dòng ở mỗi phía; không có chứng chỉ để hết hạn; debug được bằng cách in ra canonical string.

**Khó hơn:** hai phía phải tạo canonical string **byte-for-byte giống nhau** — nguồn lỗi phổ biến nhất là serialize body khác nhau, đã ghi thành cảnh báo tại [07-integrations-va-ai-worker-fastapi.md](../07-integrations-va-ai-worker-fastapi.md); cần Redis cho nonce; xoay vòng secret là thao tác thủ công có downtime nếu không làm khéo.

**Cần làm tiếp:** quy trình xoay vòng secret không downtime (chấp nhận 2 secret cùng lúc trong giai đoạn chuyển tiếp) — chưa thiết kế.
