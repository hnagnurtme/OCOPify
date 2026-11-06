---
id: DR-0052
title: 'Tiền chỉ rời escrow qua kỳ chi trả: khách xác nhận và bộ quét 4 cổng chỉ đặt `ELIGIBLE`'
status: Đã chốt
date: 2026-11-06
lane: payments
author: Payments / Sonnet 5.5
scope: apps/api/src/modules/checkout/**, apps/api/src/modules/payments/escrow/**, apps/api/src/modules/admin-finance/finance-payouts.repository.ts, apps/api/src/modules/logistics/controllers/logistics.controller.ts
---

## Bối cảnh

Đơn `OCOP-20261106-441911` (VNPAY, 120.000₫) hoàn tất nhưng 69.000₫ của HTX kẹt ở `VENDOR_PAYABLE`. Ba nguyên nhân:

- `confirmDeliveryAndReleaseEscrow` giải ngân ngay khi khách bấm "Đã nhận", chấp nhận cả kiện chưa giao và kiện `FROZEN`, bỏ qua cổng COD và 72 giờ.
- Kiện thành `COMPLETED` nên bộ quét và kỳ chi trả (cùng chỉ nhận `DELIVERED`) không thấy; kỳ chi trả còn đòi `escrow_status = HOLDING`.
- `EscrowSchedulerService` tự gọi `recordVendorPayout`, trả thẳng cho HTX không qua kỳ, trái flowchart 02 (đối soát ngày 1 và 15 rồi mới có lệnh chi).

## Quyết định

1. **Khách xác nhận không giải ngân.** Chỉ nhận kiện `DELIVERED` và không `FROZEN`; đặt `status = COMPLETED`, giữ `escrow_status` và `payout_status = HOLDING`; không ghi sổ cái.
2. **Bộ quét 4 cổng chỉ đặt `payout_status = ELIGIBLE`.** Nhận kiện `DELIVERED` hoặc `COMPLETED`. `COMPLETED` (khách xác nhận) bỏ qua cổng 72 giờ; cổng COD và `FROZEN` vẫn bắt buộc. Không ghi sổ cái, không chi tiền.
3. **Kỳ chi trả là đường duy nhất tiền rời escrow.** `findEligibleSubOrders` nhận cả `COMPLETED` và bỏ mốc 72 giờ cho kiện đó. Lúc chi mới ghi `ESCROW_RELEASE_TO_VENDOR` và `PAYOUT_OUT` kèm tài khoản thụ hưởng và mã lệnh chi.

## Hệ quả

- `settledSubOrderCodes` của `POST /logistics/escrow/run-payout-cycle` nay là danh sách đơn vừa thành `ELIGIBLE`; hợp đồng sinh lại vì đổi `summary`.
- "Dự chi giải ngân" (DR-0045) đếm đúng đơn đã qua cổng.
- Thông báo ở màn "Lập kỳ chi trả" còn ghi "đã qua 72 giờ tạm giữ"; cần thêm "hoặc khách đã xác nhận". Chưa sửa i18n.
- Chưa có test cho `confirmDeliveryAndReleaseEscrow`.
