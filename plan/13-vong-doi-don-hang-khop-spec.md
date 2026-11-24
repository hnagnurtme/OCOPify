# Plan 13: Đưa vòng đời đơn hàng về khớp spec (hàng hoàn, trả hàng, tiền hoàn)

> **Trạng thái:** đã thi công cả 6 pha trên nhánh `feat/order-lifecycle-spec` (2026-11-24). Lệch so với plan ghi ở DR-0057 §"Ghi chú thi công".
>
> **Ngày:** 2026-11-24. **Nghiệp vụ:** [DR-0057](../docs/ai/decisions/0057-hoan-hang-tra-hang-va-trach-nhiem-tien-hoan.md) (đã chốt).
> **Hành vi hiện tại:** [docs/feature/order-lifecycle.md](../docs/feature/order-lifecycle.md).
> **Phụ thuộc:** [DR-0050](../docs/ai/decisions/0050-tich-hop-ghn-sandbox-thay-mock-carrier.md) (GHN thay mock carrier, đang `Đề xuất`).

Đường dẫn tính từ `apps/api/src/`.

---

## 1. Thứ tự và lý do

| Pha | Nội dung                                                               | Migration  | Chặn bởi        |
| --- | ---------------------------------------------------------------------- | ---------- | --------------- |
| 1   | Sửa bug không cần chốt: doanh thu HTX, IPN muộn, cổng API yêu cầu hoàn | Không      | Không           |
| 2   | Schema chung cho pha 3–5                                               | Có         | Duyệt migration |
| 3   | Hàng hoàn (RTO): A1–A7                                                 | Không thêm | Pha 2           |
| 4   | Thu hồi hàng khiếu nại: B2–B6                                          | Không thêm | Pha 2           |
| 5   | Sổ HTX: C1, C3, duyệt một phần B8                                      | Không thêm | Pha 2           |
| 6   | Hạn 7 ngày tự duyệt B7                                                 | Không      | Pha 4           |

Pha 3, 4, 5 sửa file khác nhau phần lớn; chạy song song được sau pha 2, trừ `refund.service.ts` (pha 4 và 5 cùng chạm, làm tuần tự).

**Quy tắc chung với DR-0050:** mọi sự kiện vận đơn (mock hay GHN) đi qua **một** hàm xử lý, ví dụ `ShipmentEventHandler.apply(shipment, event)`. Pha 3 và 4 viết logic vào hàm đó, không viết vào `MockCarrierService`. Khi adapter GHN vào, nó gọi cùng hàm.

---

## 2. Pha 1: sửa bug, không migration

### 1a. Doanh thu HTX tính cả đơn đã hoàn

- `modules/vendor-finance/vendor-finance.repository.ts:107`, `:341`: thêm điều kiện `escrow_status <> 'REFUNDED'` cạnh `VOID_SUB_ORDER_STATUSES`.
- Kiểm thêm các truy vấn doanh thu ở `admin-finance`, `admin-insights` có cùng lỗi không.
- Test: đơn con `COMPLETED` + escrow `REFUNDED` không vào tổng.

### 1b. IPN muộn hồi sinh đơn

File `modules/checkout/payment-webhook.service.ts:504-703`.

- Đơn có đơn con `cancel_initiator = 'BUYER'`: **không hồi sinh**, đi nhánh hoàn tiền tự động như khi hết hàng (lý do `LATE_IPN_NO_STOCK` đổi tên hoặc thêm lý do mới ở pha 2; tạm dùng lý do cũ kèm `notes`).
- Đơn hết hạn (`SYSTEM_PAYMENT`) hồi sinh được khi đủ **cả** kho và voucher:
  - Khoá voucher sàn và voucher HTX, kiểm `usage_limit` và hạn, tăng `used_count`. Không đủ thì đi nhánh hoàn tiền.
  - Đặt lại vận đơn `CANCELLED` → `READY_TO_PICK` (khuôn ghi thẳng, ngoài `VALID_TRANSITIONS`).
  - Ghi lịch sử `PAYMENT → SUCCEEDED`, phát outbox `ORDER_PAID_BUYER_RECEIPT_EMAIL` và `SUB_ORDER_NEW_VENDOR_EMAIL` như nhánh thường (`:433-471`).
- Test: bốn ca (khách huỷ, hết hạn còn đủ, hết hạn hết voucher, hết hạn hết kho).

### 1c. Cổng API cho yêu cầu hoàn tiền (B1, C4)

File `payments/refunds/refund.service.ts:94-103`.

- Chỉ nhận đơn con `status = 'DELIVERED'`, `escrow_status = 'HOLDING'`, `now - delivered_at ≤ 72h`. Hằng số `REFUND_REQUEST_WINDOW_MS` đặt cạnh `ESCROW_HOLD_DURATION_MS`.
- Lỗi trả mã riêng cho từng lý do (quá hạn, chưa giao, đã xác nhận hài lòng) để web hiện đúng câu.
- Web: `sub-order-package-card.tsx:87-90` thêm điều kiện 72 giờ, đọc cùng hằng số qua response (không chép số).
- Test: mỗi lý do từ chối một ca.

**Xong pha 1 khi:** `pnpm lint`, `pnpm typecheck`, `pnpm test` xanh; docs `order-lifecycle.md` mục 4.4, 9.1, 14 cập nhật.

---

## 3. Pha 2: schema

Một migration, duyệt trước khi code pha 3–5.

| Thay đổi                                                                                                                        | Dùng cho                                          |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `shipments.direction text NOT NULL DEFAULT 'FORWARD'` CHECK `FORWARD`/`RETURN`. Backfill vận đơn `TH-%` thành `RETURN`          | A2, B2–B6. Xoá `TODO(plan10-4f-return-direction)` |
| `shipments.returned_at`, `shipments.return_received_at`, `shipments.return_condition` CHECK `RESELLABLE`/`DISCARDED`/`MISMATCH` | A2, B3, B4                                        |
| `refunds.reason` thêm `RTO_RETURNED`                                                                                            | A3                                                |
| `rto_assessments.decide_by_at`                                                                                                  | A4                                                |
| `disputes.retrieval_pick_by_at`, `disputes.vendor_review_by_at`, `disputes.decide_by_at`                                        | B5, B6, B7                                        |
| `disputes.approved_amount_minor` đã có; cho phép nhỏ hơn `claimed`                                                              | B8                                                |
| `vendor_ledger_entries.entry_type` thêm `REFUND_CLAWBACK`, `COMMISSION_REVERSAL`, `SHIPPING_DEBT_RETRIEVAL`                     | C1, C3                                            |
| Đếm bom hàng: view hoặc truy vấn trên `rto_assessments` (`CUSTOMER_FAULT`, 12 tháng). Không thêm cột trên `users`               | A7                                                |

Sinh lại `packages/api-contract` sau khi đổi DTO.

---

## 4. Pha 3: hàng hoàn (RTO)

| Việc                                                                                                                                                                   | File                                                     | Ghi chú                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------- |
| Lần giao thất bại thứ 3 tự sang `RETURNING` (A1)                                                                                                                       | hàm xử lý sự kiện vận đơn                                | Hằng số `MAX_DELIVERY_ATTEMPTS = 3`                                        |
| `RETURNED` chiều `FORWARD`: ghi `returned_at`, **không** đổi đơn con (A2)                                                                                              | như trên                                                 | Bỏ nhánh `isReturned → CANCELLED` ở `mock-carrier.service.ts:178-188`      |
| Đơn trả trước: tạo hoàn tiền `PENDING` lý do `RTO_RETURNED` (A3)                                                                                                       | như trên + `payments/refunds`                            | Escrow sang `FROZEN`                                                       |
| Mở `rto_assessments` ngay trong transaction thay vì chờ job (giữ job làm lưới an toàn); đặt `decide_by_at = returned_at + 3 ngày` (A4)                                 | `disputes/rto-assessments.service.ts`, `disputes.job.ts` |                                                                            |
| Cước chiều về = 50% chiều đi (A5)                                                                                                                                      | `disputes.job.ts:170-190`                                | Xoá `TODO(plan10-4f-return-fee)` khi GHN trả cước thật                     |
| Kết luận RTO chốt hoàn tiền (A3): `CUSTOMER_FAULT` hoàn `payable − đi − về`; `CARRIER_FAULT` hoàn 100%                                                                 | `rto-assessments.service.ts:71-130`                      | Xoá `TODO(plan10-4d)`                                                      |
| Job: quá `decide_by_at` tự kết luận `CUSTOMER_FAULT`, actor `SYSTEM_CRON` (A4)                                                                                         | `disputes.job.ts`                                        |                                                                            |
| COD lỗi khách: ghi sổ cước vào chi phí sàn, **không** ghi nợ HTX (A6)                                                                                                  | `admin-finance/finance-operations.service.ts:461-475`    | Xoá `TODO(plan10-rto-uncollectible)`, `TODO(plan10-finance-rto-liability)` |
| Endpoint HTX `POST vendor/orders/:subOrderCode/return-receipt` (A2): đơn con → `RETURNED`, cộng kho, giữ kho `RELEASED` lý do `RTO_RETURNED`, lịch sử, thông báo khách | `vendor-orders`                                          | Chỉ khi vận đơn `RETURNED`                                                 |
| Khoá COD sau 2 lần lỗi khách / 12 tháng (A7)                                                                                                                           | `cart/cart.calculator.ts` (nguồn `isCodEligible`)        | Trả lý do để web hiện                                                      |
| Web HTX: nút "Đã nhận lại hàng hoàn" ở chi tiết đơn                                                                                                                    | `apps/web/src/features/vendor-orders`                    |                                                                            |
| Thông báo khách khi giao thất bại, đang hoàn, đã hoàn tiền RTO                                                                                                         | `user-profile/order-notification.helper.ts`              |                                                                            |

Test bắt buộc: COD lỗi khách, COD lỗi hãng, trả trước lỗi khách (số tiền hoàn đúng), trả trước lỗi hãng, quá 3 ngày tự kết luận, khách bị khoá COD ở lần thứ 2.

---

## 5. Pha 4: thu hồi hàng khiếu nại

| Việc                                                                                                                                                       | File                                                                | Ghi chú                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `APPROVE_WITH_RETURN`: hoàn tiền giữ `PROCESSING`, escrow `FROZEN`, ca `RETRIEVING`, vận đơn `direction = RETURN`, `retrieval_pick_by_at = now + 48h` (B2) | `disputes/disputes.service.ts:112-184`, `refund.service.ts:281-442` | Tách `resolveDisputeInTx` thành "duyệt" và "chốt tiền"             |
| Sự kiện vận đơn chiều `RETURN` **không** đổi đơn con theo luồng giao đi                                                                                    | hàm xử lý sự kiện vận đơn                                           | Sửa lỗi vận đơn thu hồi `DELIVERED` kéo đơn con về `DELIVERED`     |
| Vận đơn chiều về `DELIVERED` (tới HTX): đặt `vendor_review_by_at = now + 48h`, báo HTX                                                                     | như trên                                                            |                                                                    |
| Endpoint HTX `POST vendor/orders/:subOrderCode/retrieval-receipt` với `condition` (B3, B4)                                                                 | `vendor-orders`                                                     | `RESELLABLE`/`DISCARDED` chốt tiền; `MISMATCH` trả ca về `PENDING` |
| Chốt tiền: hoàn `SUCCEEDED`, đơn con `RETURNED`, ca `APPROVED_WITH_RETURN`, cộng kho nếu `RESELLABLE` (B3)                                                 | `refund.service.ts`                                                 |                                                                    |
| Job: quá `vendor_review_by_at` tự chốt `DISCARDED` (B5); quá `retrieval_pick_by_at` mà vận đơn còn `READY_TO_PICK` thì bác ca (B6)                         | `disputes.job.ts`                                                   | Thay bộ đếm `RETRIEVAL_OVERDUE_MS` bằng hành động                  |
| Web HTX: màn nhận hàng thu hồi với ba lựa chọn                                                                                                             | `apps/web/src/features/vendor-orders`                               | Cần node Figma; không có thì ghi DR UI riêng                       |

Test bắt buộc: trọn luồng thu hồi, HTX báo không khớp, HTX im lặng 48h, khách không giao hàng 48h.

---

## 6. Pha 5: sổ HTX và duyệt một phần

| Việc                                                                                                                                       | File                                                                     | Ghi chú                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Khi hoàn tiền `SUCCEEDED` do lỗi HTX: ghi sổ HTX `REFUND_CLAWBACK` (DEBIT) và `COMMISSION_REVERSAL` (CREDIT) theo tỷ lệ phần hoàn (C1)     | `payments/ledger/financial-ledger.service.ts`, `recordCustomerRefundOut` | Lý do lỗi HTX: `QUALITY_DISPUTE`, `PERISHABLE_DAMAGED`, `GOODS_RETURNED`, `VENDOR_REJECT`. Không áp cho `USER_CANCEL`, `RTO_RETURNED` |
| Thay `splitRefund` (sàn chịu phần hoa hồng) bằng quy tắc C1; giữ endpoint phân bổ cho ngoại lệ tay                                         | `admin-finance/finance-operations.service.ts:139-186`, `:437-458`        |                                                                                                                                       |
| Cước thu hồi ghi nợ HTX `SHIPPING_DEBT_RETRIEVAL`, cấn trừ kỳ chi trả (C3)                                                                 | `admin-finance/finance-payouts.*`                                        | Khuôn `SHIPPING_DEBT_RETURN` đã có                                                                                                    |
| Kỳ chi trả: số tiền chi = `vendor_net_earning − clawback + reversal − nợ cước`                                                             | `finance-payouts.repository.ts`                                          |                                                                                                                                       |
| Duyệt một phần: `DisputeDecisionDto.approvedAmountMinor` (≤ `payable`), hoàn đúng số đó, escrow phần còn lại về `HOLDING` cho chi trả (B8) | `disputes/dto`, `disputes.service.ts`, `refund.service.ts:193`           | Escrow cần biết số đã hoàn: dùng tổng `refunds` `SUCCEEDED` của đơn con                                                               |
| Báo cáo doanh thu HTX trừ phần hoàn thay vì loại cả đơn                                                                                    | `vendor-finance.repository.ts`                                           | Thay sửa tạm của pha 1a                                                                                                               |

Test bắt buộc: hoàn toàn phần, hoàn một phần, kỳ chi trả cấn trừ đúng, voucher sàn trợ giá không làm lệch số (kiểm `platform_discount_allocated_minor`).

---

## 7. Pha 6: hạn 7 ngày tự duyệt (B7)

- Đặt `decide_by_at = created_at + 7 ngày` khi mở ca.
- Job: quá hạn mà còn `PENDING` thì tự duyệt; ≤150k đi `APPROVE_CUSTOMER_DISPOSES`, >150k đi `APPROVE_WITH_RETURN`.
- Không áp cho ca bị trả về từ B4 (đã có cán bộ xem): đặt lại `decide_by_at` khi trả về.

---

## 8. Ngoài phạm vi

- Ngoại lệ cận date bỏ qua hạn mức (`TODO(Q52)`): chờ dữ liệu hạn dùng theo lô.
- HTX phản hồi khiếu nại trong 48h trước khi sàn phân xử (COD spec §5): cần Figma, để plan sau.
- Hoàn tiền thật qua cổng thanh toán / chuyển khoản (spec 7.3): plan riêng.
- Tự huỷ khi HTX quá hạn xác nhận 24h (US-5.2, Q33 của plan 09).
- Tự hoàn tất đơn sau khi giao.
- Hoa hồng theo ngành hàng 3–5% (spec) thay cho 8% cố định.
