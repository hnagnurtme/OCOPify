---
id: DR-0067
title: Khiếu nại đơn COD chỉ được duyệt sau khi hãng vận chuyển đối soát xong
status: Đã chốt
date: 2026-12-29
lane: finance
author: Implementer / Opus 5.6
scope: apps/api/src/modules/payments/refunds, apps/api/src/modules/disputes
---

## Bối cảnh

Tiền COD chỉ vào `PLATFORM_ESCROW` khi bảng kê của hãng được chốt (`COD_ESCROW_ALLOCATED`). Trước đây `RefundService.resolveDisputeInTx` duyệt hoàn tiền mà không kiểm tra điều này. Sổ ký quỹ có thể bị trừ trước khi được cộng, và sàn ứng tiền cho khoản hãng còn giữ. Luồng chi trả HTX đã có điều kiện đối soát (`payments/escrow/escrow-scheduler.service.ts`), luồng hoàn tiền thì chưa.

## Quyết định

Với đơn COD, mọi quyết định duyệt khiếu nại (khách giữ hàng, hoàn một phần, thu hồi hàng) chỉ thực hiện được khi vận đơn chiều đi đã `COLLECTED` và bảng đối soát chứa vận đơn đó đã `SETTLED`. Chưa đủ thì API trả 409 và không ghi gì. Từ chối khiếu nại không cần điều kiện này. Đơn trả trước không đổi.

Các job tự duyệt (duyệt nhanh 2 giờ, quá hạn 7 ngày, HTX im lặng 48 giờ) bỏ qua ca chưa đối soát và xử lý ở lần quét đầu tiên sau khi chốt đối soát.

## Vì sao

- Khoản hoàn lấy từ `PLATFORM_ESCROW`, nên tiền phải có ở đó trước.
- Chặn cả bước thu hồi hàng, không chỉ bước chi tiền. Nếu không, hàng về tới HTX mà HTX không xác nhận được vì tiền chưa về.
- Không gây kẹt vô hạn: bảng đối soát gom mọi vận đơn đã giao và đã thu tiền, kể cả đơn đang khiếu nại.

## Phương án đã loại và vì sao

| Phương án                                         | Vì sao loại                                                                         |
| :------------------------------------------------ | :---------------------------------------------------------------------------------- |
| Chỉ chặn lúc chi tiền, vẫn cho thu hồi hàng       | HTX nhận hàng nhưng bị lỗi khi xác nhận, rồi hết 48 giờ hệ thống coi là hàng hủy bỏ |
| Sàn ứng tiền, ghi vào tài khoản phải thu của hãng | Cần quy tắc ứng vốn và bút toán mới, chưa có yêu cầu nghiệp vụ                      |
| Thêm trạng thái "đã duyệt, chờ đối soát"          | Đổi schema và giao diện, trong khi giữ ca ở `PENDING` cho cùng kết quả              |

## Hệ quả

- Khách của đơn COD có thể chờ lâu hơn 2 giờ hoặc 7 ngày, tùy lúc kế toán chốt đối soát.

## Phạm vi ảnh hưởng

- File chạm: `payments/refunds/cod-settlement.ts` (mới), `payments/refunds/refund.service.ts`, `disputes/disputes.repository.ts`, `disputes/disputes.openapi.ts`.
- Có đổi hợp đồng API / schema không: **không** đổi hình dạng request, response hay bảng. Chỉ thêm một trường hợp 409 và mô tả của nó.

## Docs đã cập nhật kèm

- [x] `docs/feature/order-lifecycle.md`
- [x] `docs/ai/decisions/README.md`
- [x] `CHANGELOG.md`
