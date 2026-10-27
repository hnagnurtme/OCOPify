# OCOPify — Đợt 3: Đơn hàng, Doanh số và Tổng quan của gian hàng

> **Phạm vi:** ba mục sidebar còn lại của bề mặt vendor — **Đơn hàng**, **Doanh số**, **Tổng quan** — cộng màn **Chi tiết đơn hàng**. Đây là phần mà `plan/06-vendor-selfserve.md` §1 tách ra thành "một đợt riêng" vì khi đó domain đơn hàng chưa tồn tại. Domain đó nay đã tồn tại; file này nói chính xác cái gì đã có, cái gì còn thiếu và thứ tự làm.
>
> **Nguồn thiết kế:** Figma `OCOPify` (`sLdzayGzNkNAJdylyXy7o6`), section `Vendor` (`61:4211`). Các frame được tham chiếu trong file này:
>
> | Màn                         | Node                               |
> | :-------------------------- | :--------------------------------- |
> | Tổng quan doanh nghiệp      | `13:2058` (nội dung `200:13299`)   |
> | Quản lý đơn hàng            | `200:13594` (nội dung `214:6465`)  |
> | Chi tiết đơn hàng           | `497:42015`                        |
> | Quản lý Doanh số & Đối soát | `200:14224` (nội dung `200:14226`) |
> | Sidebar gian hàng           | `181:1355`                         |
>
> Bản dump được đọc ở mức cấu trúc (`name:`) và nội dung (`text:`). Mọi số đo cụ thể (padding, cỡ chữ, màu) phải lấy lại từ Figma khi dựng giao diện.
>
> **Nguồn hợp đồng:** `apps/api/drizzle/0026_aromatic_warbird.sql`, `apps/api/drizzle/0028_cod_shipments_and_carrier_reconciliations.sql`, `apps/api/src/core/database/schema/{orders,sub-orders,order-items,order-state-history,shipments,refunds,vendor-ledger-entries}.ts`, `apps/api/src/modules/payments/escrow/escrow-scheduler.service.ts`, `apps/api/src/modules/payments/ledger/financial-ledger.service.ts`, `packages/shared-types/src/auth/ability.ts`.
>
> **Tiếp nối:** `plan/06-vendor-selfserve.md` và `plan/07-vendor-compliance-aftersales.md`. File này không lặp lại quyết định đã chốt ở đó.
>
> **Lưu ý nhánh:** file được viết trên working tree `perf/frontend-base`, nhưng mọi dẫn chứng mã nguồn lấy từ `origin/main` (`d51de13`). Thư mục `plan/` trên nhánh này đang chứa một loạt kế hoạch frontend khác (`01`–`05` + `index.json`); file này thuộc loạt kế hoạch vendor của `main` và **không** được đăng ký vào `plan/index.json` của loạt kia.

---

## 0. Hai quyết định đã chốt

| #   | Câu hỏi                           | Chốt                                                                                                                                                                                                                   |
| :-- | :-------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Màn "Lịch sử chi trả" đọc từ đâu? | **Đường A** — đọc `vendor_ledger_entries` với `entry_type = 'PAYOUT'`, mỗi dòng là một sub-order đã quyết toán. Không tạo bảng `vendor_payouts`, không sửa `EscrowSchedulerService`. Chi tiết và hệ quả ở §3.2.        |
| 2   | Một module hay hai?               | **Tách**: `vendor-orders` và `vendor-finance` là hai module API riêng, hai feature web riêng, hai lane riêng, chạy song song. Chấp nhận trùng một ít code đọc `sub_orders`, theo đúng đánh đổi đã chốt ở `plan/06` §3. |

---

## 1. Hiện trạng: ba mục sidebar, không mục nào có màn thật

Sidebar trong Figma (`181:1355`) vẽ bảy dòng: Tổng quan · Đơn hàng · Sản phẩm & Kho · Doanh số · Thiết lập ưu đãi · Chăm sóc khách hàng · Hồ sơ sao & ATTP.

Đối chiếu `apps/web/src/app/navigation/nav.ts` và `apps/web/src/app/router.tsx`:

| Mục Figma           | Route                    | Trạng thái mã nguồn                                                  |
| :------------------ | :----------------------- | :------------------------------------------------------------------- |
| Tổng quan           | `/vendor`                | `VendorDashboardPage` = `EmptyState` + `comingSoon`                  |
| Đơn hàng            | `/vendor/orders`         | `UnderConstruction` (`router.tsx:288`), nav entry `inSidebar: false` |
| Sản phẩm & Kho      | `/vendor/products`       | ✅ đủ                                                                |
| **Doanh số**        | —                        | **không có route, không có nav entry, không có module API**          |
| Thiết lập ưu đãi    | `/vendor/promotions`     | ✅ đủ                                                                |
| Chăm sóc khách hàng | `/vendor/reviews`        | ✅ đủ, ba tab khớp Figma `221:8327`                                  |
| Hồ sơ sao & ATTP    | `/vendor/certifications` | ✅ đủ                                                                |

## 2. Cái đã có sẵn — đợt này **không** cần migration tạo bảng

Đây là điểm khác biệt lớn nhất so với lúc `plan/06` §1 được viết. Lý do hoãn khi đó ("không có bảng `orders`, không có bảng payout, không có module `orders`") đã hết hiệu lực:

- **Bảng đầy đủ.** `0026_aromatic_warbird.sql` tạo `orders`, `sub_orders`, `order_items`, `stock_reservations`, `payments`, `financial_ledger_entries`, `vendor_ledger_entries`, `order_state_history`, `refunds`, `outbox_events`. `0028_…` thêm `shipments`, `carrier_reconciliations` và cột `sub_orders.payout_status`.
- **RLS đã khoá theo gian hàng.** `sub_orders_access_policy` (`0026:389`) cho nhánh `vendor` đọc/ghi đúng hàng `vendor_id = current_setting('app.vendor_id')`. `vendor_ledger_entries_access_policy` (`0026:553`) cho vendor **đọc**, còn `WITH CHECK` chỉ cho `admin` ghi — đúng nghĩa sổ cái: gian hàng xem, không sửa.
- **Dữ liệu tiền đã tính sẵn ở cấp sub-order.** `sub_orders` có `raw_subtotal_minor`, `vendor_discount_minor`, `shipping_fee_minor`, `payable_minor`, `commission_rate_bps`, `commission_amount_minor`, `vendor_net_earning_minor`, cùng `escrow_status` và `payout_status`. Màn Doanh số **không phải tự tính hoa hồng**.
- **Index đã sẵn cho đúng hai truy vấn của đợt này:** `idx_sub_orders_vendor_status` và `idx_sub_orders_vendor_payout`.
- **CASL đã có subject.** `ability.ts:14-15` khai `Order` và `Payout`; `ability.ts:80` cấp `can('manage', 'Order', { vendorId })` cho thành viên gian hàng, `ability.ts:89` cấp `can('manage', 'Payout', { vendorId })` cho OWNER/ADMIN. Không cần chạm `packages/shared-types/**`, nên đợt này **không bị chặn bởi lane `contract`** về phía hợp đồng.

**Việc phải làm kèm:** comment ở `nav.ts:117-128` ("there is no `orders` module in `apps/api/src/modules/`") nay sai sự thật. Sửa comment và bật `inSidebar: true` là một phần của đợt này, không phải việc riêng.

---

## 3. Nợ kỹ thuật chặn đường

### 3.1. `/logistics/*` là bề mặt mô phỏng, không có kiểm tra quyền — **blocker bảo mật**

`apps/api/src/modules/logistics/controllers/logistics.controller.ts` khai `@Controller('logistics')` với 11 endpoint, trong đó có:

- `POST logistics/sub-orders/:id/confirm` — "HTX xác nhận đơn hàng (Dành cho Dev Simulator & Testing)"
- `POST logistics/sub-orders/:id/cancel-review` — HTX duyệt yêu cầu huỷ
- `POST logistics/shipments/:id/status` — đổi trạng thái vận đơn, giả lập thu COD
- `POST logistics/escrow/run-payout-cycle` — chạy chu kỳ chi trả

Không endpoint nào mang `@CheckPolicies`, và service đằng sau chạy bằng `this.txManager.runAsAdmin(...)` (`mock-carrier.service.ts:55`), tức **RLS bị bỏ qua**. `JwtAuthGuard` toàn cục (`core/core.module.ts:87`) chỉ bắt buộc đăng nhập. Hệ quả: bất kỳ tài khoản đã đăng nhập nào — kể cả một khách mua hàng — cũng gọi được `confirm` hoặc `cancel-review` trên sub-order của **bất kỳ gian hàng nào**, chỉ cần biết UUID; và `run-payout-cycle` thì ai cũng kích được.

Hôm nay rủi ro còn bị che bởi việc không màn hình nào lộ UUID sub-order ra ngoài. Đợt này lộ đúng cái đó. **Phải đóng trước khi mở `/vendor/orders`.**

Cách đóng, theo đúng khuôn các controller khác trong repo:

1. Gắn `@CheckPolicies((ability) => ability.can('manage', 'all'))` cho toàn bộ `LogisticsController` — nó là công cụ của admin và shipper simulator, giống `admin-media.controller.ts:34-35`.
2. Các hành động **thuộc về gian hàng** (`confirm`, `cancel-review`) không ở lại đó: chúng chuyển sang controller mới ở §4.1, chạy trong `runInVendorContext` để RLS `sub_orders` là tầng cuối, và gác bằng `can('manage', 'Order', { vendorId })`.
3. Thêm test khẳng định một phiên `customer` nhận 403 trên cả hai nhóm endpoint.

### 3.2. Chi trả được ghi **theo từng sub-order**, không theo kỳ — màn hình phải nói đúng sự thật đó

Figma `200:14224` vẽ `Payouts-Table-Card` tiêu đề "Lịch sử chi trả & Sao kê chi tiết", và `Payout-Notice` ghi _"Chu kỳ đối soát hiện tại: Kỳ 1 tháng 02/2026. Lịch thanh toán tiếp theo dự kiến ngày 15/02/2026."_

Dữ liệu thật không có hình dạng đó. `EscrowSchedulerService.processEligiblePayouts` (`escrow-scheduler.service.ts:32-130`) lặp **từng sub-order**, mỗi đơn qua đủ 4 gate thì gọi `recordVendorPayout`, và hàm đó ghi một hàng `vendor_ledger_entries` với:

- `entry_type = 'PAYOUT'`, `direction = 'DEBIT'`, `amount_minor = sub_orders.vendor_net_earning_minor`
- `dedupe_key = VENDOR_PAYOUT_RECORD:SUB_ORDER:<subOrderId>` (`financial-ledger.service.ts:595`)
- `metadata.bankTransferRef = AUTO-ESCROW-PAYOUT-<subOrderCode>` (`escrow-scheduler.service.ts:117`)

Nghĩa là **một đơn = một lần chi trả**. Không có bảng `vendor_payouts`, không có mã kỳ, và không có trường nào để gom nhiều đơn thành một lần chuyển khoản — kể cả `metadata`, vì `bankTransferRef` mang mã đơn chứ không mang mã đợt.

**Hệ quả cho §4.2, theo quyết định đường A ở §0:**

- `Payouts-Table-Card` hiển thị **mỗi dòng là một sub-order đã quyết toán**: mã đơn, ngày, doanh thu thuần, số dư sau. Bảng dài hơn thiết kế vẽ; đó là dữ liệu đúng.
- "Sao kê chi tiết" của một dòng = chi tiết sub-order đó, tức link sang `/vendor/orders/:subOrderCode` ở §4.1. Không dựng màn sao kê riêng.
- `Payout-Notice` **không** hiển thị "Kỳ 1 tháng 02/2026" vì không có bản ghi kỳ nào để đọc. Thay bằng một câu nói đúng cơ chế hiện tại: tiền được giải ngân theo từng đơn sau khi giao thành công và hết thời gian giữ 72h (`ESCROW_HOLD_DURATION_MS`), cộng điều kiện đối soát COD đã `SETTLED`. Bốn gate đó nằm ở `escrow-scheduler.service.ts:62-98` và là nội dung thật của dòng thông báo.

**Chưa chốt ở tầng nghiệp vụ, không chặn đợt này:** sàn có định chuyển sang chi trả gộp theo kỳ nửa tháng như Figma vẽ hay không. Nếu có, đó là một đợt riêng: thêm bảng `vendor_payouts`, sửa `EscrowSchedulerService` để gom, và màn hình ở §4.2 đổi nguồn đọc mà không đổi bố cục. Ghi lại thành DR khi có câu trả lời.

### 3.3. Chưa có truy vấn tổng hợp nào cho KPI

Màn Tổng quan (`200:13299`) cần `KPI-Grid` bốn thẻ, `Chart-Container` theo thời gian và `Health-Widget`; màn Doanh số cần bốn thẻ khác. Hiện không có repository nào trong `apps/api/src/modules/**` chạy `GROUP BY` trên `sub_orders`. Đây không phải blocker, nhưng là lý do §4.3 nằm **sau** §4.1 và §4.2: dashboard gọi lại endpoint tổng hợp của hai module kia, không dựng truy vấn thứ ba.

---

## 4. Ba tính năng

### 4.1. Quản lý đơn hàng — `/vendor/orders` + `/vendor/orders/:subOrderCode`

**Backend — module mới `apps/api/src/modules/vendor-orders/`.**

Không mở rộng `modules/checkout/**`: bề mặt ở đó là của người mua (`checkout.controller.ts` toàn bộ là `orders/...` theo `buyer_id`). Đơn vị làm việc của gian hàng là **sub-order**, không phải order.

| Endpoint                                                 | Việc                                                                      | Gác bằng                                |
| :------------------------------------------------------- | :------------------------------------------------------------------------ | :-------------------------------------- |
| `GET /api/v1/vendor/orders`                              | Danh sách sub-order, lọc theo `status`, khoảng ngày, từ khoá; phân trang  | `manage Order` + `requiresActiveVendor` |
| `GET /api/v1/vendor/orders/:subOrderCode`                | Chi tiết: `order_items`, địa chỉ nhận, `shipments`, `order_state_history` | như trên                                |
| `POST /api/v1/vendor/orders/:subOrderCode/confirmation`  | `AWAITING_CONFIRMATION → CONFIRMED`                                       | như trên                                |
| `POST /api/v1/vendor/orders/:subOrderCode/packing`       | `CONFIRMED → PACKING`                                                     | như trên                                |
| `POST /api/v1/vendor/orders/:subOrderCode/handover`      | `PACKING → SHIPPING`, cập nhật `shipments.shipping_status`                | như trên                                |
| `POST /api/v1/vendor/orders/:subOrderCode/cancel-review` | Duyệt/từ chối yêu cầu huỷ của khách                                       | như trên                                |
| `GET /api/v1/vendor/orders/stats`                        | Đếm theo `status` cho tab badge và cho KPI của §4.3                       | như trên                                |

Ràng buộc:

- Mọi truy vấn chạy trong `runInVendorContext`; RLS `sub_orders` là tầng cuối, mệnh đề `WHERE vendor_id` ở repository là tầng một.
- Chuyển trạng thái **không** viết lại logic: dùng lại `MockCarrierService.confirmSubOrder` / `reviewCancelRequest` bằng cách tách chúng thành service dùng chung, hoặc gọi lại nguyên hàm. Luật `VALID_TRANSITIONS` (`mock-carrier.service.ts:28-37`) và `ck_sub_orders_status` là nguồn duy nhất của sự thật.
- Mỗi lần chuyển trạng thái ghi một hàng `order_state_history` (bảng đã có, `0026:264`).
- `shipments` được tạo từ lúc checkout (`checkout.service.ts:465`), nên `handover` **cập nhật**, không tạo.

**Frontend — `apps/web/src/features/vendor-orders/`**, theo đúng khuôn `vendor-ops` (`endpoints.ts` + `satisfies Record<string, keyof paths>`, `api/keys.ts`, `types.ts` lấy từ `operations[...]`).

- `pages/vendor-orders-page.tsx` — Figma `214:6465`: `Top-Action-Row`, `Filters-Box`, bảng, `Pagination`. Tab trạng thái dùng `?status=` như `vendor-reviews-page.tsx` dùng `?tab=`.
- `pages/vendor-order-detail-page.tsx` — Figma `497:42015`; là một trang riêng, không phải panel, cùng lý do đã chốt ở DR-0031 cho chi tiết sản phẩm.
- Route `/vendor/orders` thay `UnderConstruction`; thêm `/vendor/orders/:subOrderCode`.
- `nav.ts`: `inSidebar: true` + sửa comment đã nêu ở §2.
- i18n: namespace mới `vendorOrders.json` cho cả `vi` và `en`, parity tuyệt đối.

### 4.2. Doanh số & Đối soát — `/vendor/finance`

Route mới, nav entry mới (dòng "Doanh số" của Figma `181:1355`), gác bằng `can('manage', 'Payout', { vendorId })` — tức OWNER/ADMIN, không STAFF, cùng lý lẽ đã dùng cho voucher ở DR-0024 Q21.

**Backend — module mới `apps/api/src/modules/vendor-finance/`.** Tách khỏi `vendor-orders` theo quyết định §0; hai module cùng đọc `sub_orders` nhưng mỗi module có repository riêng và không import repository của nhau.

| Endpoint                                    | Việc                                                                                           |
| :------------------------------------------ | :--------------------------------------------------------------------------------------------- |
| `GET /api/v1/vendor/finance/summary`        | Bốn KPI + nội dung `Payout-Notice`: số dư khả dụng, đang giữ escrow, doanh thu kỳ, hoa hồng kỳ |
| `GET /api/v1/vendor/finance/revenue-series` | Chuỗi thời gian cho `Chart-Container`, tham số `from`/`to`/`granularity`                       |
| `GET /api/v1/vendor/finance/payouts`        | `vendor_ledger_entries` với `entry_type = 'PAYOUT'`, sắp theo `sequence_no`, phân trang        |
| `GET /api/v1/vendor/finance/ledger`         | Toàn bộ sổ cái, lọc theo `entry_type`, sắp theo `sequence_no`                                  |

Tất cả **chỉ đọc**. RLS `vendor_ledger_entries` đã cấm vendor ghi, nên không có endpoint ghi nào trong nhóm này — kể cả "yêu cầu rút tiền", vốn chưa có mô hình dữ liệu và **nằm ngoài đợt này**.

Không có endpoint `payouts/:id` riêng: theo §3.2 mỗi dòng chi trả là một sub-order, nên "sao kê chi tiết" là link sang `/vendor/orders/:subOrderCode`.

**Frontend — `apps/web/src/features/vendor-finance/`**, dựng theo `200:14226`: `Payout-Notice` → `KPI-Grid` (4 thẻ) → `Chart-Container` + `Bank-Widget` → `Payouts-Table-Card`.

- `Payout-Notice` mang nội dung cơ chế thật (giao thành công → giữ 72h → đối soát COD `SETTLED` → giải ngân), không phải mã kỳ.
- `Bank-Widget` đọc tài khoản nhận tiền đã thu ở onboarding (`bankCode`, xem `plan/HANDOFF.md` §1). Hiển thị, không sửa; sửa tài khoản ngân hàng là việc của đợt sau vì nó động tới quy trình xác minh.
- i18n: namespace mới `vendorFinance.json` cho cả `vi` và `en`.

### 4.3. Tổng quan — `/vendor`

Thay `EmptyState` trong `apps/web/src/features/vendor-dashboard/pages/vendor-dashboard-page.tsx` bằng nội dung Figma `200:13299`, **không thêm endpoint mới**: mọi số liệu lấy từ `GET /vendor/orders/stats` (§4.1) và `GET /vendor/finance/summary` + `revenue-series` (§4.2).

| Khối Figma         | Nguồn dữ liệu                                                                 |
| :----------------- | :---------------------------------------------------------------------------- |
| `Alert-SLA`        | `sub_orders.confirm_by_at` đã quá hạn, lấy từ `/vendor/orders/stats`          |
| `Alert-OCOP`       | chứng nhận sắp hết hạn, dùng lại `use-vendor-certifications` của `vendor-ops` |
| `KPI-Grid` (4 thẻ) | `/vendor/orders/stats` + `/vendor/finance/summary`                            |
| `Chart-Container`  | `/vendor/finance/revenue-series`                                              |
| `Health-Widget`    | tỉ lệ xác nhận đúng hạn, tỉ lệ huỷ, điểm đánh giá trung bình                  |
| `Recent-Orders`    | `/vendor/orders?limit=5`                                                      |

Thẻ KPI nào mà `can('manage', 'Payout')` không cho phép (số tiền) thì ẩn bằng `CanAction`, không render rỗng: STAFF vẫn mở được Tổng quan.

---

## 5. Lane và quyền sở hữu file

Bốn lane, ba trong số đó chạy song song sau khi lane `contract` đóng §3.1.

| Lane             | Phạm vi | Sở hữu file                                                                                                                  |
| :--------------- | :------ | :--------------------------------------------------------------------------------------------------------------------------- |
| `contract`       | §3.1    | `apps/api/src/modules/logistics/**`, `apps/api/src/modules/payments/**`                                                      |
| `vendor-orders`  | §4.1    | `apps/api/src/modules/vendor-orders/**` (mới), `apps/web/src/features/vendor-orders/**` (mới), locale `vendorOrders.json`    |
| `vendor-finance` | §4.2    | `apps/api/src/modules/vendor-finance/**` (mới), `apps/web/src/features/vendor-finance/**` (mới), locale `vendorFinance.json` |
| `vendor-ui`      | §4.3    | `apps/web/src/features/vendor-dashboard/**`                                                                                  |

**Ranh giới giữa `vendor-orders` và `vendor-finance`** — hai lane này cùng đọc `sub_orders`, nên luật phải rõ:

- Mỗi lane có repository riêng (`vendor-orders.repository.ts`, `vendor-finance.repository.ts`). **Không lane nào import repository hay service của lane kia.**
- Trùng một vài mệnh đề `WHERE vendor_id … AND status …` giữa hai repository là chấp nhận được, đúng tiền lệ `plan/06` §3.
- Tầng web: `vendor-finance` **không** import từ `features/vendor-orders/**`. Link "xem sao kê" trỏ bằng đường dẫn chuỗi `/vendor/orders/<code>`, không dùng chung type.

**File hội tụ, không lane nào tự sửa một mình** (rule 12 §E1): `apps/web/src/app/router.tsx`, `apps/web/src/app/navigation/nav.ts`, `apps/api/src/app.module.ts`, `apps/web/src/lib/i18n/locales/{vi,en}/nav.json`. Các thay đổi ở đó gom vào một commit của lane `ui-foundation` sau khi ba lane kia merge.

`MockCarrierService` là file của lane `contract`. Lane `vendor-orders` **không sửa file đó**; nếu cần tách service dùng chung thì đó là việc của `contract` ở §3.1, và `vendor-orders` ghi vào cột "Chặn bởi" trong `LANES.md`.

---

## 6. Thứ tự và điều kiện hoàn thành

| Bước | Việc                                                        | Lane             | Chặn bởi |
| :--- | :---------------------------------------------------------- | :--------------- | :------- |
| 1    | §3.1 — gác `/logistics/*` bằng `manage all`, thêm test 403  | `contract`       | —        |
| 2    | §4.1 backend — module `vendor-orders`, 7 endpoint, test RLS | `vendor-orders`  | 1        |
| 3    | §4.2 backend — module `vendor-finance`, 4 endpoint chỉ đọc  | `vendor-finance` | —        |
| 4    | §4.1 frontend — danh sách + chi tiết                        | `vendor-orders`  | 2        |
| 5    | §4.2 frontend — màn Doanh số                                | `vendor-finance` | 3        |
| 6    | §4.3 — Tổng quan                                            | `vendor-ui`      | 2, 3     |
| 7    | Route + nav + i18n `nav.json` cho cả ba màn, một commit     | `ui-foundation`  | 4, 5, 6  |

Bước 3 **không chờ** bước 1: `vendor-finance` chỉ đọc, không chạm `/logistics/*`.

**Definition of Done:**

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter web build` xanh.
- `node scripts/check-ui-conventions.mjs`: **0 vi phạm trong mã mới** (nợ cũ không tính).
- i18n `vi`/`en` parity tuyệt đối cho hai namespace mới.
- Test tích hợp RLS: một phiên `vendor` của HTX A không đọc được sub-order, shipment hay ledger entry của HTX B — khẳng định bằng truy vấn thật, không bằng mock.
- Test 403: phiên `customer` bị chặn trên `/logistics/sub-orders/:id/confirm` và trên toàn bộ `/api/v1/vendor/orders/**`, `/api/v1/vendor/finance/**`.
- Test chuyển trạng thái: mọi bước ngoài `VALID_TRANSITIONS` trả 400 và **không** ghi `order_state_history`.
- Test số liệu: tổng `amount_minor` của các entry `PAYOUT` trong `/vendor/finance/payouts` khớp tổng `vendor_net_earning_minor` của các sub-order `payout_status = 'PAID'` cùng kỳ.
- `/vendor`, `/vendor/orders`, `/vendor/finance` mở được bằng tài khoản OWNER; `/vendor/finance` trả 403 với STAFF.

---

## 7. Câu hỏi mở

1. **`/vendor/finance` có mở cho STAFF không?** Đề xuất: không, theo `ability.ts:89`. Nếu nghiệp vụ cần STAFF xem doanh số mà không xem số dư, phải tách thành hai quyền và việc đó động tới `packages/shared-types/**`, tức xếp hàng sau lane `contract`.
2. **Sàn có chuyển sang chi trả gộp theo kỳ không?** Xem §3.2. Không chặn đợt này; nếu có thì là một đợt riêng và màn `/vendor/finance` chỉ đổi nguồn đọc.
3. **"Yêu cầu rút tiền"** có nằm trong lộ trình không? Hiện không có mô hình dữ liệu và Figma `200:14224` cũng không vẽ nút này — đã để ngoài phạm vi đợt này.
