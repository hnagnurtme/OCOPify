# Vòng đời đơn hàng: đặt hàng, thanh toán, giao vận, hủy, hoàn tiền

Tài liệu mô tả **hành vi hiện tại của code** (nhánh `feat/order-lifecycle-spec`, 2026-11-24, sau khi thi công [plan 13](../../plan/13-vong-doi-don-hang-khop-spec.md)) cho toàn bộ vòng đời một đơn hàng, từ lúc khách bấm "Đặt hàng" đến khi tiền về người bán hoặc về lại khách. Có hai nhánh thanh toán chính: **thanh toán trước** (VietQR/PayOS, VNPay, ZaloPay, MoMo) và **COD**. Mỗi biến số (khách hủy, người bán hủy, giao thất bại, khách từ chối nhận, trả hàng, admin duyệt/từ chối) được mô tả kèm trạng thái và tác dụng phụ.

Đường dẫn trong tài liệu tính từ `apps/api/src/`. Mục [14. Khoảng trống](#14-khoảng-trống-và-hành-vi-chưa-triển-khai) liệt kê chỗ code chưa làm hoặc còn mock. Đọc mục đó trước khi dựa vào tài liệu để thiết kế tính năng mới.

---

## 1. Mô hình dữ liệu

Một lần đặt hàng tạo ra các bản ghi sau:

| Bản ghi              | Bảng                  | Số lượng                 | Vai trò                                                               |
| -------------------- | --------------------- | ------------------------ | --------------------------------------------------------------------- |
| Đơn cha              | `orders`              | 1                        | Tổng tiền, phương thức thanh toán, mã đơn, hạn thanh toán `expiresAt` |
| Đơn con              | `sub_orders`          | 1 mỗi gian hàng (HTX)    | Đơn vị xử lý của người bán. Mã `{orderCode}-P{n}`                     |
| Vận đơn              | `shipments`           | 1 mỗi đơn con            | Tạo ngay khi đặt. Carrier `GHTK` (mock)                               |
| Dòng hàng            | `order_items`         | 1 mỗi biến thể           | Kèm snapshot chứng nhận OCOP                                          |
| Giữ kho              | `stock_reservations`  | 1 mỗi dòng hàng          | `ACTIVE` → `CONSUMED` / `RELEASED`                                    |
| Giao dịch thanh toán | `payments`            | 1 (chỉ thanh toán trước) | COD **không có** dòng `payments`                                      |
| Hoàn tiền            | `refunds`             | 0..1 mỗi đơn con         | Tạo khi hủy đơn đã trả tiền, trả hàng, khiếu nại                      |
| Khiếu nại            | `disputes`            | 0..1 mỗi đơn con mở      | Bàn phân xử của admin                                                 |
| Đánh giá hoàn hàng   | `rto_assessments`     | 0..1 mỗi vận đơn hoàn    | Xác định lỗi khách hay lỗi hãng vận chuyển                            |
| Lịch sử              | `order_state_history` | nhiều                    | Actor `BUYER`, `VENDOR`, `ADMIN`, `SYSTEM_WEBHOOK`, `SYSTEM_CRON`     |

Schema: `core/database/schema/orders.ts`, `sub-orders.ts`, `payments.ts`, `refunds.ts`, `disputes.ts`.

### 1.1 Trạng thái đơn cha (`orders.status`)

| Trạng thái            | Ý nghĩa                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `PENDING_PAYMENT`     | Thanh toán trước, chưa nhận tiền                                                                                    |
| `PAID`                | Đã nhận tiền (thanh toán trước). Đơn cha **giữ nguyên** `PAID` suốt quá trình xử lý, không chuyển sang `PROCESSING` |
| `PROCESSING`          | Chỉ dùng cho COD, đặt ngay lúc tạo đơn                                                                              |
| `PARTIALLY_COMPLETED` | Có đơn con đã giao/hoàn thành và có đơn con bị hủy/trả                                                              |
| `COMPLETED`           | Mọi đơn con `COMPLETED`                                                                                             |
| `CANCELLED`           | Mọi đơn con bị hủy                                                                                                  |
| `REFUNDED`            | Mọi đơn con `RETURNED`/`CANCELLED` hoặc đã hoàn toàn bộ tiền, hoặc IPN muộn không còn hàng                          |

### 1.2 Trạng thái đơn con (`sub_orders.status`)

| Trạng thái              | Ý nghĩa                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `PENDING_PAYMENT`       | Chờ thanh toán trước                                                                    |
| `AWAITING_CONFIRMATION` | Chờ người bán xác nhận                                                                  |
| `CONFIRMED`             | Người bán đã xác nhận                                                                   |
| `PACKING`               | Đang đóng gói                                                                           |
| `SHIPPING`              | Đã bàn giao hãng vận chuyển / đang vận chuyển                                           |
| `DELIVERED`             | Hãng báo giao thành công                                                                |
| `COMPLETED`             | Khách xác nhận đã nhận, hoặc khiếu nại được duyệt không cần trả hàng                    |
| `CANCELLED`             | Bị hủy (khách, người bán, hết hạn thanh toán, hàng hoàn về)                             |
| `DISPUTED`              | Khách yêu cầu hoàn tiền, đang chờ xử lý                                                 |
| `RETURNED`              | Hàng đã về lại HTX (hàng hoàn hoặc hàng thu hồi theo khiếu nại), hoặc hoàn bằng voucher |

Các trường phụ trên đơn con:

- `escrowStatus`: `HOLDING` → `FROZEN` (đang khiếu nại) → `RELEASED` (đã trả người bán) / `REFUNDED` (đã hoàn khách).
- `payoutStatus`: `HOLDING` → `ELIGIBLE` → `PROCESSING` → `PAID` (hoặc `ON_HOLD`).
- `cancelInitiator`: `BUYER`, `VENDOR`, `SYSTEM_PAYMENT`, `SYSTEM_SLA`, `ADMIN`. Hiện chỉ `BUYER`, `VENDOR`, `SYSTEM_PAYMENT` được ghi.
- `confirmByAt`: hạn người bán xác nhận (chỉ đặt cho đơn thanh toán trước, +24h).
- `commissionRateBps`: tỷ lệ hoa hồng của đơn con, chốt lúc đặt hàng. Mỗi dòng hàng tính theo ngành hàng (3–5%, `modules/checkout/commission.ts`, DR-0066); kiện có nhiều ngành thì lưu tỷ lệ hiệu dụng. Đơn đặt trước DR-0066 giữ 800 (8%).

### 1.3 Trạng thái vận đơn (`shipments.shippingStatus`)

```
READY_TO_PICK ─► PICKED ─► IN_TRANSIT ─► OUT_FOR_DELIVERY ─► DELIVERED
      │             │           │                │
      ▼             └───────────┴────────────────┴─► DELIVERY_FAILED ─► RETURNING ─► RETURNED
  CANCELLED                                              │
                                                         └─► OUT_FOR_DELIVERY (giao lại)
```

Bảng chuyển hợp lệ: `VALID_TRANSITIONS` trong `logistics/services/mock-carrier.service.ts`. `DELIVERED`, `RETURNED`, `CANCELLED` là trạng thái cuối.

`codStatus`: `UNCOLLECTED` → `COLLECTED` (giao thành công, thu được tiền) hoặc `FAILED` (không thu được / hàng hoàn).

---

## 2. Sơ đồ trạng thái đơn con

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT: Đặt hàng (thanh toán trước)
    [*] --> AWAITING_CONFIRMATION: Đặt hàng (COD)

    PENDING_PAYMENT --> AWAITING_CONFIRMATION: Webhook thanh toán thành công
    PENDING_PAYMENT --> CANCELLED: Hết 15 phút / khách hủy

    AWAITING_CONFIRMATION --> CONFIRMED: Người bán xác nhận
    AWAITING_CONFIRMATION --> CANCELLED: Khách hủy (tức thì) / người bán hủy
    CONFIRMED --> PACKING: Người bán đóng gói
    CONFIRMED --> CANCELLED: Người bán duyệt yêu cầu hủy / tự hủy
    PACKING --> SHIPPING: Người bán bàn giao
    PACKING --> CANCELLED: Người bán duyệt yêu cầu hủy / tự hủy

    AWAITING_CONFIRMATION --> SHIPPING: Hãng báo IN_TRANSIT (bỏ qua bước)
    CONFIRMED --> SHIPPING: Hãng báo IN_TRANSIT
    SHIPPING --> DELIVERED: Hãng báo DELIVERED
    SHIPPING --> RETURNED: Hàng hoàn về, HTX xác nhận đã nhận

    DELIVERED --> COMPLETED: Khách xác nhận đã nhận
    DELIVERED --> DISPUTED: Khách yêu cầu hoàn tiền (về ngân hàng)
    DELIVERED --> RETURNED: Khách yêu cầu hoàn tiền (về voucher)

    DISPUTED --> COMPLETED: Admin/cron duyệt, khách giữ hàng
    DISPUTED --> RETURNED: Hàng thu hồi về, HTX xác nhận
    DISPUTED --> DELIVERED: Admin từ chối

    CANCELLED --> AWAITING_CONFIRMATION: IPN muộn, còn hàng (hồi sinh đơn)

    COMPLETED --> [*]
    CANCELLED --> [*]
    RETURNED --> [*]
```

---

## 3. Bước chung: khách đặt hàng

Endpoint `POST /checkout` → `CheckoutService.placeOrder` (`modules/checkout/checkout.service.ts:85-717`). Mọi bước dưới chạy trong **một transaction**.

1. **Chống đặt trùng.** Kiểm `idempotencyKey` trước và trong transaction. Trùng khóa thì trả lại đơn cũ.
2. **Khóa biến thể sản phẩm** `FOR UPDATE`, sắp theo id. Sản phẩm ngừng bán hoặc hết hàng trả 409.
3. **Kiểm điều kiện COD.** Chọn COD mà giỏ hàng không đủ điều kiện (`summary.isCodEligible = false`) trả 400.
4. **Dùng voucher.** Khóa voucher gian hàng và voucher sàn, kiểm giới hạn, tăng `usedCount`. Áp dụng cho cả COD và thanh toán trước.
5. **Trừ kho ngay** (`stockQuantity -= qty`) cho cả COD và thanh toán trước.
6. **Tạo đơn cha** với `expiresAt = now + 15 phút`. Trạng thái đầu: COD → `PROCESSING`, thanh toán trước → `PENDING_PAYMENT`.
7. **Tạo đơn con** cho mỗi gian hàng. Trạng thái đầu: COD → `AWAITING_CONFIRMATION`, thanh toán trước → `PENDING_PAYMENT`. Escrow và payout `HOLDING`. Hoa hồng = `floor(giá trị sau voucher gian hàng × 8%)`.
8. **Tạo vận đơn** cho mỗi đơn con: `READY_TO_PICK`, `codAmountMinor` = số tiền phải trả nếu COD, ngược lại 0.
9. **Tạo dòng hàng và giữ kho** (`stock_reservations` `ACTIVE`).
10. **Tạo `payments`** trạng thái `PENDING` (chỉ thanh toán trước).
11. **Ghi lịch sử** đơn cha, actor `BUYER`.
12. **Outbox** `ORDER_PLACED_BUYER_EMAIL`: email "đặt hàng thành công" cho khách (cả hai nhánh).
13. **Dọn giỏ hàng**: xóa dòng đã đặt, voucher gian hàng đã áp, voucher sàn.

Sau commit, nhánh thanh toán trước gọi cổng thanh toán tạo payment intent (mục 4). Nhánh COD trả kết quả ngay.

---

## 4. Nhánh A: thanh toán trước

Phương thức: `VIETQR` (PayOS), `VNPAY`, `ZALOPAY`, `MOMO`. Adapter có thật: PayOS, VNPay, ZaloPay. **MoMo chưa có adapter**, chọn MoMo báo "đang được bảo trì" (`payments/registry/payment-gateway.registry.ts`).

### 4.1 Luồng chính (thanh toán thành công)

```mermaid
sequenceDiagram
    actor K as Khách
    participant API
    participant GW as Cổng thanh toán
    participant W as Webhook
    actor NB as Người bán

    K->>API: POST /checkout (VNPay/PayOS/ZaloPay)
    API->>API: Tạo order PENDING_PAYMENT, trừ kho, giữ voucher
    API->>GW: createPaymentIntent
    API-->>K: Link/QR thanh toán, hạn 15 phút
    K->>GW: Thanh toán
    GW->>W: IPN /webhooks/payments/{provider}
    W->>W: payment SUCCEEDED, order PAID
    W->>W: sub_orders AWAITING_CONFIRMATION, confirmByAt +24h
    W->>W: Ghi sổ PAYMENT_IN_ESCROW (tiền vào ký quỹ sàn)
    W-->>K: Email biên nhận
    W-->>NB: Email "đơn mới, xác nhận trong 24 giờ"
```

Chi tiết webhook (`modules/checkout/payment-webhook.service.ts:316-486`):

- `payments` → `SUCCEEDED`, ghi `paidAt`.
- `orders` `PENDING_PAYMENT` → `PAID`.
- Mọi đơn con → `AWAITING_CONFIRMATION`, escrow `HOLDING`, `confirmByAt = now + 24h`.
- Giữ kho `ACTIVE` → `CONSUMED`.
- Sổ cái: CREDIT `PLATFORM_ESCROW` (`PAYMENT_IN_ESCROW`). Tiền nằm ở ký quỹ sàn, chưa về người bán.
- Outbox: `ORDER_PAID_BUYER_RECEIPT_EMAIL` cho khách, `SUB_ORDER_NEW_VENDOR_EMAIL` cho từng người bán.

Chống xử lý trùng: bảng `webhook_events` unique theo `(source, externalEventId)`; khóa `payments` và `orders` `FOR UPDATE`; đơn đã `PAID`/`PROCESSING`/`COMPLETED` thì bỏ qua.

Sau đó luồng đi tiếp như mục 6 (người bán xử lý).

### 4.2 Biến số trong giai đoạn thanh toán

| Tình huống                                | Điều xảy ra                                                                                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Cổng thanh toán lỗi khi tạo intent**    | Lưu lỗi vào `rawInitResponse.error`. Đơn giữ `PENDING_PAYMENT`, khách có thể thử lại hoặc đổi phương thức đến hết 15 phút                                                                        |
| **Thanh toán thất bại** (IPN báo lỗi)     | `payments` → `FAILED`. Đơn cha và đơn con **không đổi**, vẫn `PENDING_PAYMENT` đến khi hết hạn                                                                                                   |
| **Trả thiếu tiền**                        | Webhook từ chối (ném lỗi, rollback). Trả thừa được chấp nhận                                                                                                                                     |
| **Khách bấm "Tôi đã thanh toán"**         | `POST orders/:code/verify-payment` chủ động hỏi cổng, xử lý như một IPN                                                                                                                          |
| **Đổi phương thức thanh toán**            | `switchPaymentMethod`: chỉ khi `PENDING_PAYMENT` và chưa hết hạn. Payment cũ → `CANCELLED`, tạo payment mới **giữ nguyên `expiresAt` cũ**. Đổi sang COD luôn lỗi (registry không có adapter COD) |
| **Hết 15 phút chưa trả**                  | Xem 4.3                                                                                                                                                                                          |
| **Khách hủy khi chưa trả**                | Hủy tức thì, xem mục 8.1                                                                                                                                                                         |
| **Tiền về sau khi đơn đã hủy** (IPN muộn) | Xem 4.4                                                                                                                                                                                          |

### 4.3 Hết hạn thanh toán (hệ thống tự hủy)

Worker `modules/checkout/order-expiration.worker.ts`: quét mỗi 30 giây, lô 20 đơn. Chọn `status = PENDING_PAYMENT AND expiresAt <= now`. COD (`PROCESSING`) không bao giờ bị quét.

Với mỗi đơn hết hạn:

1. Hoàn kho cho giữ kho `ACTIVE`, giữ kho → `RELEASED` (lý do `EXPIRED_15M_TIMEOUT`).
2. Giảm `usedCount` của voucher sàn và voucher gian hàng.
3. `payments` `PENDING` → `EXPIRED`.
4. Đơn con → `CANCELLED`, `cancelInitiator = SYSTEM_PAYMENT`.
5. Đơn cha → `CANCELLED`, lịch sử actor `SYSTEM_CRON`.
6. Outbox `CANCEL_GATEWAY_PAYMENT_INTENT`: hủy intent ở cổng. Chỉ PayOS gọi thật; VNPay, ZaloPay chỉ ghi log.

Gửi email báo hủy cho khách qua outbox (`ORDER_CANCELLED_BUYER_EMAIL`).

### 4.4 IPN muộn: tiền về khi đơn đã hủy

`handleLatePaymentOnCancelledOrder` (`modules/checkout/payment-webhook.service.ts`). Tiền luôn được ghi vào ký quỹ trước, rồi:

| Tình huống                                             | Kết quả                                                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Khách đã chủ động hủy** (`cancelInitiator = BUYER`)  | Không hồi sinh. Hoàn tiền tự động `SUCCEEDED`, đơn cha → `REFUNDED`                                                                                                                                                                                                 |
| **Hết hạn thanh toán, còn đủ kho và voucher còn lượt** | Hồi sinh: trừ kho lại, **trừ lại lượt voucher** (khóa và kiểm giới hạn), vận đơn `CANCELLED` → `READY_TO_PICK`. Đơn cha → `PAID`, đơn con → `AWAITING_CONFIRMATION`, `confirmByAt +24h`. Ghi lịch sử thanh toán, gửi email biên nhận và email đơn mới cho người bán |
| **Hết hạn, hết hàng**                                  | Hoàn tiền tự động lý do `LATE_IPN_NO_STOCK`, đơn cha → `REFUNDED`                                                                                                                                                                                                   |
| **Hết hạn, voucher hết lượt hoặc ngừng áp dụng**       | Hoàn tiền tự động như trên                                                                                                                                                                                                                                          |

---

## 5. Nhánh B: COD

```mermaid
sequenceDiagram
    actor K as Khách
    participant API
    actor NB as Người bán
    participant HVC as Hãng vận chuyển
    actor TC as Tài chính sàn

    K->>API: POST /checkout (COD)
    API->>API: order PROCESSING, sub_orders AWAITING_CONFIRMATION
    API-->>K: Email đặt hàng thành công
    NB->>API: Xác nhận → Đóng gói → Bàn giao
    HVC->>API: PICKED → IN_TRANSIT → OUT_FOR_DELIVERY
    HVC->>API: DELIVERED + đã thu COD
    API->>API: codStatus COLLECTED, ghi sổ CARRIER_RECEIVABLE / COD_CLEARING
    TC->>API: Tạo + chốt đối soát với hãng
    API->>API: COD_ESCROW_ALLOCATED: tiền vào ký quỹ sàn
    K->>API: Xác nhận đã nhận hàng → COMPLETED
    TC->>API: Chạy chu kỳ payout, trả người bán
```

Khác biệt so với thanh toán trước:

- Không có dòng `payments`, không có webhook. Đơn vào thẳng `AWAITING_CONFIRMATION`.
- **Không đặt `confirmByAt`** cho đơn con COD.
- **Người bán không nhận email "đơn mới"** (email này chỉ phát từ webhook thanh toán).
- Đơn cha có `expiresAt` 15 phút nhưng worker hết hạn bỏ qua COD. Giữ kho COD ở `ACTIVE` mãi đến khi hủy.
- Tiền vào ký quỹ theo hai bước:
  1. Hãng báo `DELIVERED` và đã thu tiền: `codStatus = COLLECTED`, ghi DEBIT `CARRIER_RECEIVABLE` / CREDIT `COD_CLEARING`.
  2. Tài chính chốt đối soát (`POST logistics/reconciliations/:id/settle`): ghi `COD_ESCROW_ALLOCATED`, tiền chuyển từ `COD_CLEARING` vào `PLATFORM_ESCROW`.
- Hủy trước khi giao: không có tiền để hoàn.
- Hãng báo `DELIVERED` nhưng `codCollected = false`: `codStatus = FAILED`, đơn con vẫn `DELIVERED`. Không có luồng xử lý tiếp; payout bị chặn vì cổng COD (mục 7.2).

---

## 6. Người bán xử lý đơn

Endpoint `vendor/orders/:subOrderCode/...` (`modules/vendor-orders/vendor-orders.controller.ts`). Quyền `manage Order` và chỉ trên đơn của gian hàng mình (RLS + `assertOwns`).

| Bước      | Endpoint                 | Chuyển trạng thái                     | Tác dụng phụ                                                                                                |
| --------- | ------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Xác nhận  | `POST .../confirmation`  | `AWAITING_CONFIRMATION` → `CONFIRMED` | Ghi `confirmedAt`, lịch sử, thông báo `ORDER_CONFIRMED`                                                     |
| Đóng gói  | `POST .../packing`       | `CONFIRMED` → `PACKING`               | Lịch sử, thông báo `ORDER_PACKING`                                                                          |
| Bàn giao  | `POST .../handover`      | `PACKING` → `SHIPPING`                | Cần vận đơn `READY_TO_PICK`. Vận đơn → `PICKED`, ghi `shippedAt`, thông báo `ORDER_SHIPPING` kèm mã vận đơn |
| Xử lý hủy | `POST .../cancel-review` | xem mục 8                             |                                                                                                             |

Đơn cha **không đổi** trong các bước này (thanh toán trước giữ `PAID`, COD giữ `PROCESSING`).

**Hạn xác nhận 24h:** chỉ được **đếm** (`overdueConfirmationCount` trong `GET vendor/orders/stats`). Không có job tự hủy khi người bán quá hạn.

**Người bán từ chối đơn:** không có endpoint "từ chối" riêng. Người bán dùng `cancel-review` không có yêu cầu hủy của khách để chủ động hủy (mục 8.3).

---

## 7. Giao vận, hoàn tất và thanh toán cho người bán

### 7.1 Giao hàng

Hãng vận chuyển hiện là **mock**: admin/simulator gọi `POST logistics/shipments/:id/status` (quyền `manage all`). Chưa có webhook hãng thật.

| Hãng báo                         | Tác động lên đơn con                                                                                                | Thông báo khách                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `PICKED`                         | Chỉ cho vận đơn thu hồi (`RETURN`). Kiện chiều đi sang `PICKED` khi người bán bàn giao (mục 6)                      | Không                                           |
| `IN_TRANSIT`, `OUT_FOR_DELIVERY` | Không đổi                                                                                                           | `ORDER_OUT_FOR_DELIVERY` khi `OUT_FOR_DELIVERY` |
| `DELIVERED`                      | → `DELIVERED`, ghi `deliveredAt`. COD: ghi nhận đã thu                                                              | `ORDER_DELIVERED`                               |
| `DELIVERY_FAILED`                | Không đổi. Ghi thêm một lần giao vào `deliveryAttempts` kèm lý do. **Lần thứ 3 tự chuyển vận đơn sang `RETURNING`** | `ORDER_DELIVERY_FAILED`                         |
| `RETURNING`                      | Không đổi                                                                                                           | `ORDER_RETURNING`                               |
| `RETURNED`                       | Không đổi (chờ HTX xác nhận, xem 7.4). Đơn trả trước: mở hoàn tiền `PENDING`, escrow `FROZEN`                       | Không                                           |

Vận đơn thu hồi của khiếu nại (`direction = RETURN`) đi qua cùng endpoint nhưng **không** đổi trạng thái đơn con.

Điều kiện cho kiện chiều đi (DR-0068):

- Kiện còn `READY_TO_PICK` thì bưu tá không thao tác được; người bán phải bàn giao trước.
- `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED` cần đơn con `SHIPPING`, và đơn là COD hoặc đã trả tiền (`paidAt`).
- `DELIVERY_FAILED`, `RETURNING`, `RETURNED` không cần hai điều kiện trên, để kiện của đơn đã hủy còn quay về. Khi đó `RETURNED` không mở hoàn tiền.
- Báo lại đúng trạng thái hiện tại không ghi gì. Mỗi bước khác ghi một dòng `order_state_history` (`actorType = ADMIN`).

### 7.2 Hoàn tất đơn

- **Khách xác nhận đã nhận:** `POST orders/sub-orders/:subOrderId/confirm-delivery` (`checkout.service.ts:1584-1679`). Chỉ khi đơn con `DELIVERED` và escrow không `FROZEN`. Đơn con → `COMPLETED`. Đơn cha theo quy tắc kết thúc bên dưới. Không gửi thông báo.
- **Không có tự động hoàn tất** sau N ngày. Đơn con ở `DELIVERED` đến khi khách xác nhận hoặc khiếu nại.

Kết thúc đơn cha khi khách xác nhận hoặc khi khiếu nại được hoàn tiền (`payments/refunds/settle-order-status.ts`), xét theo thứ tự:

- Mọi đơn con `RETURNED`, `CANCELLED`, hoặc `COMPLETED` với escrow `REFUNDED` → `REFUNDED`.
- Mọi đơn con `COMPLETED` → `COMPLETED`, ghi `completedAt`.
- Có đơn con `RETURNED`/`CANCELLED`, các đơn con khác đều `DELIVERED`/`COMPLETED` → `PARTIALLY_COMPLETED`.
- Còn đơn con chưa xong → giữ nguyên.

Cập nhật đơn cha khi hãng báo trạng thái (`MockCarrierService.updateShipmentStatus`):

- Mọi đơn con `COMPLETED` → `COMPLETED`.
- Mọi đơn con `CANCELLED` → `CANCELLED`.
- Có đơn con `DELIVERED`/`COMPLETED` và có đơn con `CANCELLED`/`RETURNED` → `PARTIALLY_COMPLETED`.
- Còn lại: giữ nguyên.

### 7.3 Ký quỹ và trả tiền người bán

Tiền ở `PLATFORM_ESCROW` đến khi đủ bốn điều kiện (`payments/escrow/escrow-scheduler.service.ts:33-119`):

1. Đơn con `DELIVERED` hoặc `COMPLETED`.
2. COD: `codStatus = COLLECTED` và đối soát hãng đã `SETTLED`.
3. Đã qua **72 giờ** từ `deliveredAt`. Bỏ qua nếu khách đã xác nhận (`COMPLETED`).
4. Escrow không `FROZEN` (không đang khiếu nại).

Đủ điều kiện thì `payoutStatus` → `ELIGIBLE`. Bộ lập lịch **chỉ chạy tay** qua `POST logistics/escrow/run-payout-cycle` (bàn tài chính) và không còn nút trên web (DR-0064). Đây không phải bước bắt buộc: lập lô nhận cả đơn `HOLDING` và tự kiểm bốn điều kiện trên; số "Dự chi Giải ngân" dùng cùng điều kiện. Tài chính tạo lô payout (đơn con → `PROCESSING`), rồi chi trả: `payoutStatus = PAID`, `escrowStatus = RELEASED`, ghi sổ giải ngân và payout cho người bán.

Hệ thống tự lập lô vào ngày 1 và 15 hằng tháng, giờ Việt Nam (`finance-payout-batch.job.ts`, DR-0066). Lô ở trạng thái `DRAFT`: kế toán vẫn khóa số liệu, duyệt và chi. Lô gom đơn giao trong 92 ngày gần nhất chưa được chi. Hủy lô tự động thì hệ thống không lập lại kỳ đó.

Nợ cước của người bán (`SHIPPING_DEBT_WEIGHT`, cước thu hồi hàng khiếu nại) được trừ vào tiền chi, tối đa về 0; phần còn lại chờ kỳ sau. Lô bị hủy thì khoản trừ được trả lại. Cước hoàn của đơn giao thất bại không bao giờ bị trừ (DR-0057 A6). Sổ cái ghi `VENDOR_PAYABLE` DEBIT và `PLATFORM_SHIPPING_CLEARING` CREDIT cho phần cấn trừ.

Lô payout chỉ lấy đơn con escrow `HOLDING` và không có hoàn tiền đang mở. Tài chính có thể đóng băng / mở băng escrow thủ công (`HOLDING` ↔ `FROZEN`).

### 7.4 Giao thất bại và hoàn hàng (RTO)

Gồm các tình huống: khách từ chối nhận, không liên lạc được, sai địa chỉ, hẹn lại nhiều lần. Quy tắc: [DR-0057 §A](../ai/decisions/0057-hoan-hang-tra-hang-va-trach-nhiem-tien-hoan.md).

```mermaid
flowchart LR
    A[OUT_FOR_DELIVERY] -->|giao không được| B[DELIVERY_FAILED]
    B -->|lần 1-2: giao lại| A
    B -->|lần 3: tự động| C[RETURNING]
    C --> D[RETURNED<br/>trả trước: mở hoàn tiền PENDING]
    D -->|HTX bấm Đã nhận lại hàng| E[Đơn con RETURNED<br/>còn bán được: cộng kho]
    C --> F[Job mở rto_assessments<br/>hạn 3 ngày từ RETURNED]
    F -->|Admin: lỗi khách| G[CUSTOMER_FAULT<br/>hoàn = đã trả − cước 2 chiều]
    F -->|Admin: lỗi hãng| H[CARRIER_FAULT<br/>hoàn 100%, hãng chịu cước]
    F -->|Quá 3 ngày| G
```

**Hàng về tới HTX** (`POST vendor/orders/:subOrderCode/return-receipt`, `condition` = `RESELLABLE` hoặc `DISCARDED`; `logistics/services/shipment-returns.service.ts`):

- Đơn con → `RETURNED`. Không ghi `cancelInitiator`, không tính vào tỷ lệ hủy của người bán.
- `RESELLABLE` cộng lại kho; `DISCARDED` không cộng. Giữ kho → `RELEASED`.
- Trả lượt voucher HTX.
- Đơn cha: mọi đơn con `RETURNED`/`CANCELLED` → `REFUNDED` (trả trước) hoặc `CANCELLED` (COD); có đơn con đã giao → `PARTIALLY_COMPLETED`.
- COD: `codStatus = FAILED` từ lúc hãng báo `RETURNED`.

**Thẩm định lỗi** (`modules/disputes/rto-assessments.service.ts`, job mỗi 10 phút):

- Job mở một `rto_assessments` cho mỗi vận đơn giao đi `RETURNING`/`RETURNED`. Cước chiều đi = `shippingFeeMinor`; **cước chiều về = 50% chiều đi** (spec 7.2, tới khi hãng trả cước thật). Hạn kết luận = `returnedAt + 3 ngày`.
- Kết luận chốt tiền trong cùng transaction:

| Kết luận         | Trả trước                                                                                                                           | COD                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `CUSTOMER_FAULT` | Hoàn `payable − cước đi − cước về` (`SUCCEEDED`). Phần cước chuyển từ escrow sang `PLATFORM_SHIPPING_CLEARING`. Escrow → `REFUNDED` | Không có tiền để trừ: **sàn chịu cước**, ghi `platformBorneFeeMinor` vào audit |
| `CARRIER_FAULT`  | Hoàn 100%. Ghi sổ hãng nợ cước (`CARRIER_RECEIVABLE`)                                                                               | Ghi sổ hãng nợ cước                                                            |

- Quá 3 ngày chưa kết luận: job tự kết luận `CUSTOMER_FAULT`, actor `SYSTEM_CRON`.
- **HTX không bao giờ chịu cước RTO** (`isVendorLiableForRto` luôn `false`).

**Chế tài khách bom hàng:** 2 lần `CUSTOMER_FAULT` trong 12 tháng trượt → giỏ hàng và checkout báo không đủ điều kiện COD (`modules/cart/cod-restriction.ts`).

---

## 8. Hủy đơn

### 8.1 Khách hủy

Endpoint `POST orders/:orderCode/cancel` → `cancelOrder` (`checkout.service.ts:1318-1574`). Hủy ở cấp **đơn cha**; không có endpoint hủy từng đơn con.

**Bị chặn khi:** đơn cha `CANCELLED`/`COMPLETED`; hoặc có vận đơn `PICKED`/`IN_TRANSIT`/`OUT_FOR_DELIVERY`/`DELIVERED`; hoặc có đơn con `SHIPPING`/`DELIVERED`/`COMPLETED`. Khi hàng đã đi, khách phải đợi nhận rồi yêu cầu trả hàng (mục 9).

| Tình trạng đơn                                                | Kết quả                                      |
| ------------------------------------------------------------- | -------------------------------------------- |
| `PENDING_PAYMENT` (chưa trả tiền)                             | **Hủy tức thì**                              |
| Mọi đơn con `AWAITING_CONFIRMATION` (người bán chưa xác nhận) | **Hủy tức thì**                              |
| Có đơn con `CONFIRMED`/`PACKING`                              | **Chỉ gửi yêu cầu hủy**, chờ người bán duyệt |

**Hủy tức thì:**

1. Hoàn kho, giữ kho → `RELEASED` (`BUYER_CANCELLED`).
2. Giảm `usedCount` voucher.
3. `payments` `PENDING` → `CANCELLED`.
4. Thanh toán trước đã trả tiền: tạo hoàn tiền toàn bộ `grandTotalMinor`, lý do `USER_CANCEL`, đích `ORIGINAL_PAYMENT`, trạng thái `SUCCEEDED` ngay; escrow `REFUNDED`.
5. Mọi đơn con và vận đơn → `CANCELLED`, `cancelInitiator = BUYER`. Đơn cha → `CANCELLED`.
6. Outbox `CANCEL_GATEWAY_PAYMENT_INTENT`.

**Gửi yêu cầu hủy:** đơn con `CONFIRMED`/`PACKING` được gắn `cancelReason = "[YÊU CẦU HỦY] ..."`, trạng thái không đổi, ghi lịch sử. Đơn con `AWAITING_CONFIRMATION` cùng đơn (trường hợp lẫn) **không** được gắn.

### 8.2 Người bán duyệt / từ chối yêu cầu hủy của khách

`POST vendor/orders/:subOrderCode/cancel-review` với `{ approved, rejectionReason?, cancelReason? }` → `SubOrderLifecycleService.reviewCancelRequest` (`vendor-orders/sub-order-lifecycle.service.ts`). Lý do là văn bản tự do, không có enum.

Chỉ xử lý được khi đơn con ở `AWAITING_CONFIRMATION`, `CONFIRMED`, `PACKING` hoặc `SHIPPING`; trạng thái khác trả 400. Đồng ý hủy còn cần `escrowStatus = HOLDING`, để kiện chuyển hoàn đã mở khoản hoàn RTO không bị hoàn lần hai. Vận đơn ở `RETURNING` hoặc `RETURNED` cũng không đồng ý hủy được, cả COD: người bán phải xác nhận nhận lại hàng để kiểm hàng trước khi cộng kho.

**Từ chối** (`approved = false`): `cancelReason = "[TỪ CHỐI HỦY] ..."`, trạng thái giữ nguyên, ghi lịch sử. Không thông báo khách. Đơn đi tiếp luồng giao hàng.

**Đồng ý** (`approved = true`), đơn con → `CANCELLED`:

1. Hoàn kho, giữ kho → `RELEASED` (`VENDOR_CANCEL_APPROVED`).
2. Giảm `usedCount` voucher gian hàng.
3. Vận đơn → `CANCELLED`.
4. `cancelInitiator = BUYER`, `cancelReason = "Người bán đã đồng ý..."`.
5. Nếu mọi đơn con cùng đơn đều hủy: đơn cha → `CANCELLED`, giảm `usedCount` voucher sàn.
6. Thanh toán trước đã trả: hoàn `payableMinor` của đơn con, lý do `USER_CANCEL`, `SUCCEEDED` ngay, thông báo `ORDER_REFUNDED`.

### 8.3 Người bán chủ động hủy

Cùng endpoint `cancel-review`, `approved = true`, không có yêu cầu của khách.

- Chỉ cho phép ở `AWAITING_CONFIRMATION`, `CONFIRMED`, `PACKING`.
- Tác dụng như 8.2, khác ở: `cancelInitiator = VENDOR` (tính vào tỷ lệ hủy của người bán), `cancelReason = "Người bán chủ động hủy...: <lý do>"`, lý do hoàn tiền `VENDOR_REJECT`.
- Đơn COD: không có tiền để hoàn.
- Khách nhận email báo hủy; trong ứng dụng chỉ có `ORDER_REFUNDED` khi có hoàn tiền.

### 8.4 Hệ thống hủy

| Nguyên nhân                      | Hành vi                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| Hết 15 phút không thanh toán     | Mục 4.3. `cancelInitiator = SYSTEM_PAYMENT`                                                       |
| Người bán quá 24h không xác nhận | **Chưa triển khai.** `SYSTEM_SLA` và lý do hoàn `SLA_TIMEOUT` có trong enum nhưng không được dùng |
| Hàng hoàn về (`RETURNED`)        | Mục 7.4. Đơn con thành `RETURNED`, không phải `CANCELLED`; không tính tỷ lệ hủy                   |

### 8.5 Admin hủy

**Chưa có** endpoint admin hủy / can thiệp đơn. `admin/vendors/:vendorId/orders` chỉ đọc.

---

## 9. Trả hàng, hoàn tiền và khiếu nại

Quy tắc: [DR-0057 §B, §C](../ai/decisions/0057-hoan-hang-tra-hang-va-trach-nhiem-tien-hoan.md).

### 9.1 Khách gửi yêu cầu

Endpoint `POST logistics/refunds/request` → `RefundService.requestRefund`.

**Điều kiện (API kiểm, `payments/refunds/refund-eligibility.ts`):**

- Đơn con `DELIVERED`, escrow `HOLDING`.
- Trong **72 giờ** từ `deliveredAt`.
- Khách bấm "Đã nhận và hài lòng" (`COMPLETED`) là mất quyền.
- Mỗi đơn con một yêu cầu.

Chi tiết đơn trả `refundRequestDeadlineAt` cho mỗi đơn con; web chỉ hiện nút khi giá trị khác `null`.

| Đích                                                     | Hoàn tiền                                                                  | Đơn con      | Escrow     |
| -------------------------------------------------------- | -------------------------------------------------------------------------- | ------------ | ---------- |
| `PLATFORM_VOUCHER` / `BANK_ACCOUNT` / `ORIGINAL_PAYMENT` | `PROCESSING` (voucher 90 ngày chỉ sinh sau khi được duyệt / nhận lại hàng) | → `DISPUTED` | → `FROZEN` |

Mọi lý do khiếu nại từ khách hàng (`PERISHABLE_DAMAGED`, `QUALITY_DISPUTE`, `GOODS_RETURNED`) đều mở hồ sơ tranh chấp dù chọn hoàn về ngân hàng hay voucher; hạn phân xử `decideByAt = +7 ngày`. Mã voucher hoàn tiền `RFD-...` chỉ hiển thị và áp dụng cho đúng `refunds.buyer_id` chủ đơn.

### 9.2 Duyệt nhanh tự động

Đủ cả bốn: ≤ 150.000đ, không yêu cầu trả hàng, dưới 2 lần duyệt nhanh trong 12 tháng, lý do không phải cận date → tự duyệt sau 2 giờ, khách giữ hàng.

### 9.3 Admin phân xử

`POST disputes/cases/:id/decision` với `{ decision, notes, approvedAmountMinor? }`.

| Quyết định                                   | Khiếu nại              | Hoàn tiền            | Đơn con        | Escrow                                        |
| -------------------------------------------- | ---------------------- | -------------------- | -------------- | --------------------------------------------- |
| `APPROVE_CUSTOMER_DISPOSES` (khách giữ hàng) | → `APPROVED_NO_RETURN` | → `SUCCEEDED`        | → `COMPLETED`  | → `REFUNDED`; hoàn một phần thì giữ `HOLDING` |
| `APPROVE_WITH_RETURN` (thu hồi)              | → `RETRIEVING`         | **giữ `PROCESSING`** | giữ `DISPUTED` | giữ `FROZEN`                                  |
| `REJECT`                                     | → `REJECTED`           | → `FAILED`           | → `DELIVERED`  | → `HOLDING`                                   |

- **Hoàn một phần** (`approvedAmountMinor` < số khách yêu cầu): chỉ với "khách giữ hàng". Phần còn lại vẫn chi trả cho HTX.
- **Quá 7 ngày** chưa phán quyết: job tự duyệt theo quy tắc của cán bộ (≤150k khách giữ hàng, >150k thu hồi).
- Từ chối gửi thông báo `ORDER_DISPUTE_REJECTED` cho khách.
- **Đơn COD** chỉ được duyệt (kể cả thu hồi hàng và các bước tự duyệt) khi đối soát hãng đã `SETTLED`; chưa thì API trả 409, job chờ lần quét sau. Từ chối không cần điều kiện này ([DR-0067](../ai/decisions/0067-hoan-tien-cod-cho-doi-soat-hang-van-chuyen.md)).

### 9.4 Thu hồi hàng

`modules/disputes/dispute-retrieval.service.ts`:

1. Duyệt thu hồi tạo vận đơn `TH-…` với `direction = RETURN`, cước = cước chiều đi. Hạn khách giao hàng cho bưu tá: **48 giờ**.
2. Quá 48 giờ vận đơn vẫn `READY_TO_PICK`: job **bác khiếu nại**, hủy vận đơn thu hồi, tiền về lại luồng chi trả HTX.
3. Vận đơn thu hồi `DELIVERED` (tới HTX): job đặt hạn HTX kiểm hàng **48 giờ**.
4. HTX bấm "Đã nhận lại hàng" (`return-receipt`):
   - `RESELLABLE` / `DISCARDED`: hoàn tiền `SUCCEEDED`, đơn con `RETURNED`, khiếu nại `APPROVED_WITH_RETURN`, cộng kho nếu còn bán được. **Ghi nợ cước thu hồi cho HTX** (`SHIPPING_DEBT_RETURN`).
   - `MISMATCH`: khiếu nại quay về `PENDING`, hạn mới 7 ngày, tiền vẫn bị giữ. Lần phán quyết sau không tạo vận đơn thu hồi nữa.
5. HTX im lặng quá 48 giờ: job xác nhận thay, coi như `DISCARDED`.

### 9.5 Ai chịu tiền hoàn

- Doanh thu HTX chỉ ghi sổ lúc chi trả. Hoàn toàn bộ trước chi trả → escrow `REFUNDED` → đơn không vào kỳ chi trả: HTX chịu toàn bộ, sàn không thu hoa hồng.
- Hoàn một phần: chia `platformBorne = floor(số tiền × tỷ lệ hoa hồng)`, `vendorBorne = phần còn lại` (`payments/refunds/refund-share.ts`). Kỳ chi trả trừ `vendorBorne` khỏi tiền HTX nhận và `platformBorne` khỏi hoa hồng; sổ HTX ghi một dòng `REFUND`.
- Không thể yêu cầu hoàn trên đơn đã chi trả (escrow `RELEASED`), vì cửa sổ 72 giờ trùng thời gian giữ escrow.

---

## 10. Hoàn tiền: tổng hợp nguồn phát sinh

| Nguyên nhân                    | Lý do (`reason`)    | Đích               | Trạng thái tạo ra                                                                                                      |
| ------------------------------ | ------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Khách hủy đơn đã trả tiền      | `USER_CANCEL`       | `ORIGINAL_PAYMENT` | `SUCCEEDED` ngay                                                                                                       |
| Người bán duyệt yêu cầu hủy    | `USER_CANCEL`       | `ORIGINAL_PAYMENT` | `SUCCEEDED` ngay                                                                                                       |
| Người bán chủ động hủy         | `VENDOR_REJECT`     | `ORIGINAL_PAYMENT` | `SUCCEEDED` ngay                                                                                                       |
| IPN muộn, hết hàng             | `LATE_IPN_NO_STOCK` | `ORIGINAL_PAYMENT` | `SUCCEEDED` ngay                                                                                                       |
| Khách yêu cầu, chọn voucher    | theo khách          | `PLATFORM_VOUCHER` | `PROCESSING` → `SUCCEEDED`/`FAILED` khi duyệt hoặc khi hàng thu hồi về (voucher `RFD-...` 90 ngày chỉ cấp cho chủ đơn) |
| Khách yêu cầu, chọn ngân hàng  | theo khách          | `BANK_ACCOUNT`     | `PROCESSING` → `SUCCEEDED`/`FAILED` khi duyệt hoặc khi hàng thu hồi về                                                 |
| Hàng hoàn (RTO), đơn trả trước | `RTO_RETURNED`      | `ORIGINAL_PAYMENT` | `PENDING` → `SUCCEEDED` khi có kết luận lỗi                                                                            |

**`SUCCEEDED` hiện chỉ là bút toán sổ cái.** Chưa có lệnh gọi hoàn tiền tới cổng thanh toán hay chuyển khoản ngân hàng thật.

---

## 11. Trạng thái khách hàng nhìn thấy

Trang "Đơn hàng của tôi" gộp theo đơn cha (`modules/user-profile/user-profile.service.ts:696-799`). Quy tắc đầu tiên khớp sẽ thắng:

| Thứ tự | Điều kiện                                                                                                       | Hiển thị                                                                                                    |
| ------ | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1      | Đơn cha `REFUNDED`, hoặc có đơn con `DISPUTED`/`RETURNED`, hoặc có hoàn tiền `PENDING`/`PROCESSING`/`SUCCEEDED` | `RETURN_REFUND`: "TRẢ HÀNG / HOÀN TIỀN THÀNH CÔNG" nếu đã xong, ngược lại "ĐANG XỬ LÝ TRẢ HÀNG / HOÀN TIỀN" |
| 2      | Đơn cha `PENDING_PAYMENT`                                                                                       | `PENDING_PAYMENT`                                                                                           |
| 3      | Đơn cha `CANCELLED`                                                                                             | `CANCELLED`                                                                                                 |
| 4      | Mọi đơn con (không tính đã hủy) `COMPLETED`                                                                     | `COMPLETED`: "HOÀN THÀNH"                                                                                   |
| 5      | Mọi vận đơn `DELIVERED`, hoặc có đơn con `DELIVERED`                                                            | `DELIVERED`: "ĐÃ GIAO HÀNG"                                                                                 |
| 6      | Có vận đơn `OUT_FOR_DELIVERY`                                                                                   | `DELIVERING`                                                                                                |
| 7      | Có vận đơn `PICKED`/`IN_TRANSIT` hoặc đơn con `SHIPPING`                                                        | `SHIPPING`: "ĐANG VẬN CHUYỂN"                                                                               |
| 8      | Có đơn con `AWAITING_CONFIRMATION`                                                                              | `PROCESSING`: "CHỜ CỬA HÀNG XÁC NHẬN"                                                                       |
| 9      | Còn lại (`CONFIRMED`/`PACKING`)                                                                                 | `PROCESSING`: "ĐANG CHUẨN BỊ HÀNG"                                                                          |

Khiếu nại bị từ chối (hoàn tiền `FAILED`, đơn con về `DELIVERED`) rời khỏi `RETURN_REFUND`.

---

## 12. Thông báo và email

**Email (qua outbox, `modules/checkout/outbox-worker.service.ts`):**

| Sự kiện                          | Người nhận      | Khi nào                                                         |
| -------------------------------- | --------------- | --------------------------------------------------------------- |
| `ORDER_PLACED_BUYER_EMAIL`       | Khách           | Đặt hàng (cả COD và thanh toán trước)                           |
| `ORDER_PAID_BUYER_RECEIPT_EMAIL` | Khách           | Webhook thanh toán thành công                                   |
| `SUB_ORDER_NEW_VENDOR_EMAIL`     | Người bán       | Webhook thanh toán thành công. **COD không có** (chỉ có chuông) |
| `ORDER_CANCELLED_BUYER_EMAIL`    | Khách           | Khách hủy, hết hạn thanh toán, người bán hủy hoặc đồng ý hủy    |
| `CANCEL_GATEWAY_PAYMENT_INTENT`  | Cổng thanh toán | Hết hạn, khách hủy tức thì, đổi phương thức                     |

Outbox thử lại tối đa 5 lần, backoff `min(300, 2^n × 10)` giây. Sự kiện kẹt ở `PROCESSING` quá 10 phút (worker dừng giữa chừng) được nhận lại; đã hết lượt thử thì chuyển `FAILED`. Nhận lại có thể gửi trùng một email nếu worker dừng sau khi gửi mà chưa kịp ghi `PROCESSED`.

**Thông báo trong ứng dụng** (`user_notifications`, ghi đồng bộ):

| Sự kiện                         | Khi nào                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `ORDER_CONFIRMED`               | Người bán xác nhận                                                             |
| `ORDER_PACKING`                 | Người bán đóng gói                                                             |
| `ORDER_SHIPPING`                | Người bán bàn giao / hãng báo `PICKED`                                         |
| `ORDER_OUT_FOR_DELIVERY`        | Hãng báo đang giao                                                             |
| `ORDER_DELIVERED`               | Hãng báo đã giao                                                               |
| `ORDER_DELIVERY_FAILED`         | Giao không thành công (lần 1, 2)                                               |
| `ORDER_RETURNING`               | Kiện bắt đầu chuyển hoàn                                                       |
| `ORDER_REFUNDED`                | Hoàn tiền thành công (hủy đơn đã trả, voucher, duyệt khiếu nại, RTO)           |
| `ORDER_DISPUTE_REJECTED`        | Khiếu nại bị từ chối (cán bộ hoặc hệ thống)                                    |
| `ORDER_DISPUTE_RETURN_REQUIRED` | Khiếu nại được duyệt kèm thu hồi: khách phải giao hàng cho bưu tá trong 48 giờ |

**Thông báo cho gian hàng** (cùng bảng `user_notifications`, gửi thành viên `OWNER` và `ADMIN`; hiện ở chuông trong khu gian hàng):

| Sự kiện             | Khi nào                                                                            |
| ------------------- | ---------------------------------------------------------------------------------- |
| `NEW_ORDER`         | Đặt đơn COD, hoặc đơn trả trước đã thanh toán                                      |
| `DISPUTE_OPENED`    | Khách mở khiếu nại                                                                 |
| `DISPUTE_REFUNDED`  | Khiếu nại được chấp nhận và đã hoàn tiền, kèm phần gian hàng chịu                  |
| `DISPUTE_REJECTED`  | Khiếu nại bị từ chối                                                               |
| `RETRIEVAL_ARRIVED` | Hàng thu hồi về tới gian hàng, kèm hạn xác nhận 48 giờ                             |
| `RTO_ARRIVED`       | Kiện giao thất bại đã chuyển hoàn về                                               |
| `PAYOUT_PAID`       | Kế toán duyệt chi, một thông báo cho mỗi dòng chi; nêu nợ cước đã cấn trừ (nếu có) |

Chuông tự cập nhật qua luồng SSE ở §15: mỗi sự kiện trên đều đi cùng một thay đổi ở `sub_orders`, `shipments` hoặc `disputes` trong cùng transaction.

**Không có thông báo trong ứng dụng cho:** khách hủy, người bán từ chối yêu cầu hủy, người bán chủ động hủy đơn COD, khách xác nhận nhận hàng.

---

## 13. Ma trận kịch bản

| #   | Kịch bản                                              | Thanh toán trước                                                                                                                    | COD                                                                                                                |
| --- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Đặt hàng                                              | Đơn cha `PENDING_PAYMENT`, đơn con `PENDING_PAYMENT`. Trừ kho, giữ voucher                                                          | Đơn cha `PROCESSING`, đơn con `AWAITING_CONFIRMATION`. Trừ kho, giữ voucher                                        |
| 2   | Thanh toán thành công                                 | Đơn cha `PAID`, đơn con `AWAITING_CONFIRMATION`, tiền vào ký quỹ, hạn xác nhận 24h                                                  | Không áp dụng                                                                                                      |
| 3   | Thanh toán thất bại                                   | `payments` `FAILED`, đơn giữ nguyên, chờ hết hạn                                                                                    | Không áp dụng                                                                                                      |
| 4   | Quá 15 phút không trả                                 | Hệ thống hủy, hoàn kho, trả voucher                                                                                                 | Không áp dụng (COD không hết hạn)                                                                                  |
| 5   | Tiền về sau khi đã hủy                                | Còn hàng: hồi sinh đơn. Hết hàng: hoàn tiền, đơn cha `REFUNDED`                                                                     | Không áp dụng                                                                                                      |
| 6   | Khách hủy trước khi người bán xác nhận                | Hủy tức thì, hoàn toàn bộ tiền                                                                                                      | Hủy tức thì, không có tiền hoàn                                                                                    |
| 7   | Khách hủy khi đã xác nhận / đang đóng gói             | Gửi yêu cầu, chờ người bán                                                                                                          | Gửi yêu cầu, chờ người bán                                                                                         |
| 7a  | → Người bán đồng ý                                    | Đơn con `CANCELLED`, hoàn tiền đơn con                                                                                              | Đơn con `CANCELLED`                                                                                                |
| 7b  | → Người bán từ chối                                   | Đơn đi tiếp, không báo khách                                                                                                        | Như bên trái                                                                                                       |
| 8   | Khách hủy khi hàng đã đi                              | Bị chặn                                                                                                                             | Bị chặn                                                                                                            |
| 9   | Người bán chủ động hủy (trước bàn giao)               | Đơn con `CANCELLED`, hoàn tiền `VENDOR_REJECT`, tính tỷ lệ hủy                                                                      | Đơn con `CANCELLED`, tính tỷ lệ hủy                                                                                |
| 10  | Người bán không xác nhận quá 24h                      | Chỉ đếm quá hạn, không tự hủy                                                                                                       | Không có hạn                                                                                                       |
| 11  | Giao thành công                                       | Đơn con `DELIVERED`                                                                                                                 | Đơn con `DELIVERED`, thu COD                                                                                       |
| 12  | Khách xác nhận đã nhận                                | `COMPLETED`, bỏ chờ 72h payout                                                                                                      | `COMPLETED`, payout vẫn cần đối soát COD                                                                           |
| 13  | Khách không xác nhận                                  | Đơn ở `DELIVERED`, payout sau 72h                                                                                                   | Payout sau 72h và đối soát COD                                                                                     |
| 14  | Giao thất bại, giao lại                               | Ghi lần giao, đơn giữ nguyên                                                                                                        | Như bên trái                                                                                                       |
| 14a | Giao thất bại lần 3                                   | Tự chuyển hoàn                                                                                                                      | Tự chuyển hoàn                                                                                                     |
| 15  | Khách từ chối nhận / hoàn hàng                        | Hoàn tiền chốt theo kết luận: lỗi khách trừ cước 2 chiều, lỗi hãng hoàn 100%. HTX xác nhận nhận hàng → đơn con `RETURNED`, cộng kho | `codStatus FAILED`. Lỗi khách: sàn chịu cước; 2 lần trong 12 tháng → khóa COD. HTX xác nhận → `RETURNED`, cộng kho |
| 16  | Yêu cầu hoàn về voucher                               | Hoàn ngay, đơn con `RETURNED`, không qua admin                                                                                      | Như bên trái                                                                                                       |
| 17  | Khiếu nại chất lượng ≤ 150k, đủ hạn mức               | Tự duyệt sau 2 giờ, đơn con `COMPLETED`, khách giữ hàng                                                                             | Như bên trái                                                                                                       |
| 18  | Khiếu nại thường, admin duyệt giữ hàng                | Đơn con `COMPLETED`, hoàn tiền                                                                                                      | Như bên trái (hoàn về ngân hàng)                                                                                   |
| 18a | Admin duyệt hoàn một phần                             | Đơn con `COMPLETED`, hoàn phần duyệt, phần còn lại trả HTX                                                                          | Như bên trái                                                                                                       |
| 19  | Khiếu nại, admin duyệt kèm trả hàng                   | Tạo vận đơn thu hồi. Hoàn tiền khi HTX xác nhận hàng về; HTX báo không khớp → về bàn phân xử; khách không giao hàng 48h → bác       | Như bên trái                                                                                                       |
| 19a | Khiếu nại quá 7 ngày chưa phán quyết                  | Tự duyệt (≤150k giữ hàng, >150k thu hồi)                                                                                            | Như bên trái                                                                                                       |
| 20  | Khiếu nại, admin từ chối                              | Đơn con về `DELIVERED`, escrow mở lại, payout đi tiếp                                                                               | Như bên trái                                                                                                       |
| 21  | Nhiều gian hàng, một gian hàng hủy, còn lại giao xong | Đơn cha `PARTIALLY_COMPLETED` (khi hãng cập nhật)                                                                                   | Như bên trái                                                                                                       |

---

## 14. Khoảng trống và hành vi chưa triển khai

Đã xử lý theo [DR-0057](../ai/decisions/0057-hoan-hang-tra-hang-va-trach-nhiem-tien-hoan.md) và [plan 13](../../plan/13-vong-doi-don-hang-khop-spec.md): hàng hoàn, thu hồi hàng, hoàn một phần, hạn 72 giờ / 48 giờ / 3 ngày / 7 ngày, khóa COD, IPN muộn, doanh thu HTX sau hoàn tiền. Còn lại:

**Thanh toán**

- MoMo chưa có adapter. VNPay, ZaloPay chưa hủy intent thật ở cổng.
- Không có hoàn tiền thật qua cổng hay chuyển khoản (spec 7.3). `SUCCEEDED` chỉ là bút toán.
- Đổi phương thức sang COD luôn lỗi.
- Đơn cha thanh toán trước không bao giờ chuyển `PAID` → `PROCESSING`.

**Xử lý đơn và vận chuyển**

- Không tự hủy khi người bán quá hạn xác nhận 24h (US-5.2, Q33). Đơn COD không có hạn xác nhận; người bán COD không nhận email đơn mới.
- Hãng vận chuyển là mock điều khiển qua HTTP (DR-0050 GHN đang chờ duyệt). Cước chiều về và cước thu hồi đang ước tính.
- Không tự hoàn tất đơn sau khi giao. Không có endpoint admin hủy / can thiệp đơn.

**Hoàn hàng (RTO)**

- Cước sàn chịu cho COD bom hàng chỉ ghi trong audit, chưa có bút toán chi phí.
- HTX không xác nhận nhận hàng hoàn thì đơn con đứng ở `SHIPPING`; chưa có hạn tự xác nhận.
- Trạng thái RTO `CLOSED` không được dùng.

**Trả hàng và khiếu nại**

- `PERISHABLE_DAMAGED`, `GOODS_RETURNED` hoàn về ngân hàng không vào bàn phân xử.
- HTX chưa có bước phản hồi trước khi sàn phân xử (COD spec §5).
- Ngoại lệ cận date luôn `false` (chờ dữ liệu hạn dùng theo lô).

**Tài chính**

- Hệ thống tự lập lô chi trả nhưng không tự khóa sổ và không tự chuyển khoản. Máy chủ ngừng cả ngày 1 hoặc 15 thì kế toán lập kỳ bằng tay.
- Doanh thu theo danh mục, hạng sao, kênh và sản phẩm của HTX tính theo dòng hàng nên chưa trừ phần hoàn một phần (tổng doanh thu theo kỳ đã trừ).
- Tỷ lệ hoa hồng theo ngành hàng nằm trong code, chưa có màn chỉnh; đơn con chỉ lưu tỷ lệ hiệu dụng, chưa lưu tỷ lệ từng dòng.

---

## 15. Cập nhật realtime (SSE)

Màn hình đang mở tự cập nhật khi đơn đổi trạng thái ([DR-0069](../ai/decisions/0069-trang-thai-don-hang-realtime-bang-sse.md), [plan 16](../../plan/16-realtime-trang-thai-don-hang.md)). Đường đi: trigger Postgres (migration `0054`) → `pg_notify('order_events')` sau khi commit → `OrderEventsListener` → `OrderEventsHub` → `GET /api/v1/realtime/orders` → web gọi lại REST.

**Phát tín hiệu khi:**

| Bảng         | Thay đổi                                    |
| ------------ | ------------------------------------------- |
| `orders`     | `status` đổi                                |
| `sub_orders` | Dòng mới, `status` hoặc `escrow_status` đổi |
| `shipments`  | Dòng mới, `shipping_status` đổi             |
| `disputes`   | Dòng mới, `status` đổi                      |

Tất toán đối soát COD không đổi cột nào ở trên, nên không phát tín hiệu.

**Ai nhận:** người mua của đơn; gian hàng sở hữu kiện (mỗi gian hàng chỉ nhận kiện của mình); admin có quyền đọc đơn hoặc khiếu nại. Tín hiệu chỉ có `{ type: 'order.changed', orderId, subOrderId }` hoặc `{ type: 'resync' }`, không có trạng thái hay dữ liệu cá nhân.

**Màn hình tự tải lại:** đơn của khách (danh sách, chi tiết, sao kê), chuông thông báo, đơn của HTX (danh sách, chi tiết, số đếm), bàn khiếu nại, simulator bưu tá. Trang `/finance/*` không nằm trong phạm vi. Trang chi tiết đơn của khách và của HTX không hiện trạng thái thu hồi của khiếu nại, nên lúc admin duyệt kèm thu hồi hai trang này không đổi chữ.

**Khi mất kết nối:**

- Rớt mạng hoặc API khởi động lại: web nối lại sau 1, 2, 4… tối đa 30 giây (cộng lệch ngẫu nhiên), và nối ngay khi trình duyệt báo có mạng trở lại. Nối được thì tải lại mọi truy vấn đơn đang hiển thị.
- API mất phiên `LISTEN`: tự nối lại và gửi `resync`.
- Token hết hạn (15 phút): máy chủ đóng luồng, web làm mới token rồi nối lại.
- Tối đa 5 luồng mỗi tài khoản; luồng cũ nhất bị đóng. Mở hơn 5 tab thì các tab thay nhau, tab bị đóng có thể trễ tới khoảng 45 giây.
- Tab ẩn quá 5 phút thì đóng luồng, hiện lại thì nối lại.

**Tắt nhanh:** `REALTIME_ENABLED=false` trả 503 và web hỏi lại định kỳ như trước (simulator 5 giây, thông báo 15 giây, trang chờ thanh toán 3 giây; trang khác phải tải lại). Cách làm: [runbook](../../infra/alloy/RUNBOOK.md#tắt-nhanh-realtime).

**Giám sát:** mỗi phút `api` ghi một dòng log `Order stream metrics` gồm `openStreams`, `eventsPerMinute`, `listenerReconnects` (tính từ lúc khởi động) và `listenerDownSeconds`. Cảnh báo `RealtimeListenerDown` ở `infra/alloy/rules/ocopify-logs.rules.yaml`.
