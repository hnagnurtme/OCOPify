---
id: DR-0068
title: Bưu tá giả lập chỉ đóng vai hãng vận chuyển; gian hàng tự xác nhận và bàn giao
status: Đã chốt
date: 2026-12-29
lane: contract
author: Implementer / Opus 5.6
scope: apps/api/src/modules/logistics, apps/api/src/modules/vendor-orders, apps/web/src/features/logistics
---

## Bối cảnh

`MockCarrierService` ra đời khi chưa có trang gian hàng nên làm thay cả việc của gian hàng: xác nhận đơn, lấy kiện chưa bàn giao, tự đẩy đơn con sang `SHIPPING`. Nó cũng không kiểm tra đơn đã trả tiền hay đã hủy. Trên production, hai đơn VNPay hết hạn thanh toán vẫn được giao rồi hoàn tất, và không thể chi trả vì sàn không nhận được tiền.

## Quyết định

Bưu tá giả lập chỉ làm việc của hãng vận chuyển.

- Kiện chiều đi rời `READY_TO_PICK` chỉ qua bước bàn giao của gian hàng. Kiện thu hồi từ khách (`direction = RETURN`) vẫn do bưu tá lấy.
- Các bước tiến về phía khách (`IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`) cần đơn con `SHIPPING`, và đơn là COD hoặc đã có `paidAt`.
- Các bước quay về (`DELIVERY_FAILED`, `RETURNING`, `RETURNED`) không cần hai điều kiện đó, để kiện đang trên đường của đơn đã hủy còn về được gian hàng. Trường hợp này không mở khoản hoàn tiền.
- Báo lại đúng trạng thái hiện tại thì không ghi gì.
- Mỗi bước ghi một dòng `order_state_history` với `actorType = ADMIN` và người đã bấm.
- `confirmSubOrder` và `reviewCancelRequest` chuyển sang `SubOrderLifecycleService` trong `vendor-orders`. Hai endpoint `POST logistics/sub-orders/:id/confirm` và `POST logistics/sub-orders/:id/cancel-review` bị xóa.

## Vì sao

- Người bấm ở trang giả lập là quản trị viên, nhưng lịch sử cũ ghi là gian hàng.
- Đơn chưa trả tiền mà hoàn tất thì sổ sách không có khoản nào để chi.
- Báo `DELIVERED` lần hai từng ghi bút toán COD hai lần và kéo đơn `COMPLETED` về `DELIVERED`.

## Phương án đã loại và vì sao

| Phương án                                                        | Vì sao loại                                                                |
| :--------------------------------------------------------------- | :------------------------------------------------------------------------- |
| Chỉ ẩn nút trên trang giả lập                                    | API vẫn cho làm, và kiện chưa trả tiền vẫn giao được                       |
| Đặt `SubOrderLifecycleService` trong `logistics` (DR-0050 mục 5) | Đây là quyết định của gian hàng, chỉ `vendor-orders` dùng                  |
| Thêm `actorType = CARRIER`                                       | Cần migration cho ràng buộc CHECK; để dành cho webhook hãng thật (DR-0050) |
| Chặn mọi bước khi đơn đã hủy                                     | Kiện đang trên đường sẽ kẹt, không về được gian hàng                       |

## Phạm vi ảnh hưởng

- Thay phần tách `confirmSubOrder`/`reviewCancelRequest` ở DR-0050 mục 5. Phần còn lại của DR-0050 giữ nguyên.
- Có đổi hợp đồng API / schema không: **có**, xóa hai endpoint nêu trên. Người dùng duy nhất là trang giả lập. Không đổi bảng.
- Dữ liệu cũ không được sửa: đơn đã giao sai trước đây giữ nguyên trạng thái.
- Demo phải đi đủ ba bước của gian hàng trước khi sang trang giả lập.

## Docs đã cập nhật kèm

- [x] `docs/feature/order-lifecycle.md`
- [x] `docs/ai/decisions/README.md`
- [x] `CHANGELOG.md`
