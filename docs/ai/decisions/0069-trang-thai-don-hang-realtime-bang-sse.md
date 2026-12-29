---
id: DR-0069
title: Trạng thái đơn hàng cập nhật realtime bằng SSE, sự kiện phát từ trigger Postgres
status: Đã chốt
date: 2026-12-29
lane: contract
author: chủ dự án chốt
scope: apps/api/src/modules/realtime, apps/web/src/lib/realtime, migration 0054
---

## Bối cảnh

Khi HTX, bưu tá hoặc admin đổi trạng thái đơn, người khác đang mở trang phải tải lại mới thấy. Web chỉ hỏi lại định kỳ ở vài chỗ: đơn chờ thanh toán 3 giây, simulator 5 giây, thông báo 15 giây. `sub_orders` được cập nhật ở khoảng 20 chỗ, trong hơn chục file.

## Quyết định

Máy chủ báo thay đổi xuống trình duyệt bằng Server-Sent Events tại `GET /api/v1/realtime/orders`. Trigger trên `orders`, `sub_orders`, `shipments`, `disputes` gọi `pg_notify('order_events', …)`. API giữ một kết nối `LISTEN` và chuyển tín hiệu cho đúng người xem. Tín hiệu chỉ chứa id; trình duyệt gọi lại REST để lấy dữ liệu.

## Vì sao

- Dữ liệu chỉ cần đi một chiều. SSE dùng lại `JwtAuthGuard`, CORS và tunnel hiện có, không thêm thư viện.
- Postgres chỉ gửi `NOTIFY` sau khi commit và bỏ khi rollback. Không chỗ ghi nào bị quên.
- Người xem vẫn đọc dữ liệu qua REST, nên RLS và CASL không đổi. Lỗi lọc sự kiện không làm lộ nội dung đơn.
- Kết nối `LISTEN` nằm ngoài `TransactionManager`. Đây là ngoại lệ duy nhất, và kết nối này không đọc hay ghi bảng nào. `LISTEN` cần một phiên sống lâu, còn pool trả kết nối sau mỗi transaction.

## Phương án đã loại và vì sao

| Phương án                                | Vì sao loại                                                                          |
| :--------------------------------------- | :----------------------------------------------------------------------------------- |
| WebSocket                                | Hai chiều là thừa; phải viết lại xác thực và giới hạn tần suất. Xét lại khi làm chat |
| Gọi `publish()` qua Redis ở từng service | Khoảng 20 chỗ phải sửa, dễ quên, dễ gửi trước khi commit                             |
| Hỏi lại định kỳ nhanh hơn                | Tốn request cho đơn không đổi, vẫn trễ                                               |
| `EventSource` với token trong URL        | URL nằm lại trong log                                                                |

## Phạm vi ảnh hưởng

- File chạm: module `realtime` mới ở API, `lib/realtime` mới ở web, `app/providers.tsx`, hai hook đang hỏi lại định kỳ.
- Có đổi hợp đồng API / schema không: **có**. Thêm một endpoint và trigger ở migration `0054`; không đổi cột nào. Chủ dự án đã chốt ngày 2026-12-29.
- Chưa kiểm: SSE đi qua Cloudflare Tunnel thật. Kiểm ngay sau khi lên production; không đạt thì tắt bằng `REALTIME_ENABLED=false`.

## Khi thi công xong (pha 4)

- API không có đường metrics riêng (metrics của DR-0059 tính từ span). Số luồng, số sự kiện và tình trạng listener đi qua một dòng log mỗi phút; cảnh báo là rule LogQL của Loki, không thêm thư viện hay stack.
- Web nối lại ngay khi trình duyệt báo có mạng (`online`), không đợi hết backoff.
- Kết quả đo ở plan 16 mục 7. Với 6–8 tab cùng tài khoản và khi sự kiện đến dồn dập, chưa chạm giới hạn 120 request mỗi phút, nên không đổi gì.

## Docs đã cập nhật kèm

- [x] `plan/16-realtime-trang-thai-don-hang.md`
- [x] `docs/feature/order-lifecycle.md` mục 15, `infra/alloy/RUNBOOK.md`, `CHANGELOG.md`
