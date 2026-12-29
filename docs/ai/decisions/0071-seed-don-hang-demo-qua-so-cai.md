---
id: DR-0071
title: 'Đơn hàng demo ghi tiền qua sổ cái thật, với ngày xảy ra trong quá khứ'
status: Đã chốt
date: 2026-12-29
lane: contract
author: Implementer / Opus 5.6
scope: apps/api/src/modules/payments/ledger/financial-ledger.service.ts, apps/api/src/modules/admin-finance/scripts/**
---

## Bối cảnh

[Plan 17](../../../plan/17-seed-du-lieu-demo-production.md) thêm khoảng 400 đơn hàng mô phỏng, trải từ tháng 8 đến tháng 12, kèm đánh giá, đối soát COD và kỳ chi trả. Sổ cái là chuỗi hash chỉ ghi thêm và trước đây luôn lấy giờ hiện tại, nên không diễn tả được giao dịch của tháng trước.

## Quyết định

1. **`FinancialLedgerService` nhận `occurredAt` tuỳ chọn.** Bỏ trống thì vẫn là giờ hiện tại. `occurredAt` quyết định ngày trong `transactionRef`, `occurred_at` và `created_at` của sổ gian hàng. `created_at` của sổ cái vẫn là lúc ghi thật.
2. **Seed không tự chèn dòng sổ cái.** Mọi khoản tiền đi qua cùng các hàm mà luồng thanh toán thật dùng, theo đúng thứ tự xảy ra.
3. **Phí và tổng tiền** lấy từ `CartFinancialCalculator` và `packageCommission`, không viết lại công thức.
4. **Kế hoạch lô được tính trong bộ nhớ và tất định.** ID suy ra từ tên lô. Lần chạy đầu ghi mốc thời gian, dấu vân tay và vị trí sổ cái vào `audit_logs` (`DEMO_SEED_APPLIED`). Chạy lại thì bỏ qua phần đã có. Danh mục đã đổi thì dừng.
5. **Mặc định chỉ liệt kê.** Phải có `--apply` mới ghi. Mỗi tuần dữ liệu là một transaction, để không giữ khoá sổ cái lâu.
6. **Đánh giá thấp bị giới hạn** một lần cho mỗi sản phẩm và không nêu lỗi an toàn thực phẩm, vì các gian hàng mang tên cơ sở có thật.

## Vì sao

- Tự chèn sổ cái bằng SQL sẽ phải chép lại cách tính hash và số dư. Lệch một chỗ thì chuỗi hỏng và không sửa được.
- Số thứ tự của sổ cái theo lúc ghi, `occurred_at` theo lúc xảy ra. Vì vậy sau khi seed, hai thứ tự này khác nhau. Báo cáo theo thời gian phải lọc bằng `occurred_at`.

## Phương án đã loại và vì sao

| Phương án                          | Vì sao loại                                                           |
| :--------------------------------- | :-------------------------------------------------------------------- |
| Gọi API checkout thật cho từng đơn | Chạm cổng thanh toán, trừ tồn kho, gửi thông báo, không lùi ngày được |
| Chèn thẳng bảng sổ cái             | Phải chép lại logic hash và số dư                                     |
| Khởi động `AppModule` để chạy seed | Chạy thêm một bộ worker bên cạnh API đang phục vụ                     |
| Seed cả trả hàng và khiếu nại      | `DisputesJob` sẽ tự xử lý các đơn này và sinh thông báo, bút toán mới |

## Phạm vi ảnh hưởng

- Seed không ghi `outbox_events`, không tạo giữ kho, không trừ tồn kho.
- Kỳ chi trả đã khoá hoặc đã trả cần tên người duyệt. Seed dùng quản trị viên nền tảng lâu đời nhất và ghi chú "Dữ liệu mô phỏng (plan/17)" trên từng kỳ.
- Đơn demo đã giao nhưng chưa vào kỳ nào vẫn đủ điều kiện chi trả, nên job tạo kỳ ngày 1 và 15 sẽ rút chúng chung với đơn thật. Kế toán không được chuyển khoản cho các đơn này. Người mua của chúng có email `@ocopify.invalid`.
- `verifyDatabase` chỉ kiểm phần sổ cái ghi sau khi lô bắt đầu.
