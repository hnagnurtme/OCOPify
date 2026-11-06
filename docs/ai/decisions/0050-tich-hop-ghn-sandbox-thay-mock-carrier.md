---
id: DR-0050
title: Vận chuyển đi qua LogisticsCarrierPort với adapter GHN; MockCarrierService và simulator bị gỡ
status: Đề xuất
date: 2026-11-06
lane: contract
author: Solution Architect / Sonnet 5.5
scope: apps/api/src/modules/logistics, apps/api/src/modules/checkout, apps/api/src/integrations/ghn, apps/api/src/config, schema shipments / webhook_events / provinces / wards / user_addresses, apps/web/src/features/logistics
---

## Bối cảnh

Checkout hiện sinh mã vận đơn nội bộ `GHTK-OCOP-…` và ghi `carrierCode: 'GHTK'` viết cứng (`checkout.service.ts` ~465-474), phí ship là `estimatedShippingFeeMinor` tự tính. `MockCarrierService` (594 dòng) đóng vai hãng: đổi trạng thái vận đơn, giả lập thu COD và ghi ledger. Mục tiêu là thay bằng GHN sandbox thật và nhận trạng thái qua webhook GHN.

DR này đụng migration DB, thêm endpoint webhook và đổi hợp đồng API, nên theo rule 12 §D2 nó ở trạng thái `Đề xuất`: chưa code cho đến khi người chốt các **câu hỏi mở** ở §"Câu hỏi mở".

Tài liệu GHN đã đọc ngày 2026-11-06 tại `developer.ghn.vn` (trang cũ `api.ghn.vn` đã chuyển hướng 301). Chưa gọi thử được lời gọi thật vì repo không có `GHN_TOKEN` / `GHN_SHOP_ID` sandbox (`apps/api/.env` không có biến GHN).

## Sự thật đã xác minh từ tài liệu GHN

Base URL sandbox: `https://dev-online-gateway.ghn.vn`. Production: `https://online-gateway.ghn.vn`. Mọi lời gọi gửi header `Token` và `ShopId` (số nguyên), `Content-Type: application/json`.

| Việc                      | Phương thức và đường dẫn                                                    | Ghi chú đã xác minh                                                                                                                                                                                                             |
| :------------------------ | :-------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tỉnh (mô hình mới, 2 cấp) | `GET /shiip/public-api/v3/master-data/province/all`                         | `_id` int, `name`, `extension_names[]`, `status` (1 hoạt động, 2 tắt, 10 xoá)                                                                                                                                                   |
| Phường/xã (mô hình mới)   | `GET /shiip/public-api/v3/master-data/ward/all-by-province-id?province_id=` | `_id` int, `name`, `extension_names[]`, `parent_id`, `status`; `limit` tối đa 200                                                                                                                                               |
| Xem trước đơn (phí + ETA) | `POST /shiip/public-api/v2/shipping-order/preview`                          | Tham số giống Create Order, trả `data.total_fee`, `data.expected_delivery_time`, `order_code` rỗng                                                                                                                              |
| Tính phí                  | `POST /shiip/public-api/v2/shipping-order/fee`                              | Trang tài liệu chỉ ghi `to_district_id` + `to_ward_code`; **không** ghi hỗ trợ địa chỉ mới                                                                                                                                      |
| Tạo đơn                   | `POST /shiip/public-api/v2/shipping-order/create`                           | Địa chỉ theo **tên**: `to_ward_name`, `to_province_name`, `is_new_to_address: true` (để trống `to_district_name`). Không có `to_ward_code`. `client_order_code` ≤ 50 ký tự, duy nhất theo shop, gửi lại trả đơn cũ (idempotent) |
| Huỷ                       | `POST /shiip/public-api/v2/switch-status/cancel`                            | Body `order_codes[]`, `reason_code` (`GHN-CO001`, `GHN-CO002`, `GHN-CO003`, `GHN-CANCEL-OTHER`). Cả lô tất cả-hoặc-không; `result:false` khi trạng thái không còn huỷ được                                                      |
| Tra cứu                   | `GET /shiip/public-api/v2/shipping-order/detail?order_code=`                | Có `status`, `cod_amount`, `is_cod_collected`, `is_cod_transferred`                                                                                                                                                             |
| Webhook                   | GHN gọi `POST` tới URL đăng ký ở Developer Portal                           | PascalCase: `ShopID`, `Time`, `OrderCode`, `ClientOrderCode`, `Type`, `Status`, `Reason`, `ReasonCode`, `CODAmount`, `Fee`…                                                                                                     |

Các điểm quyết định rút ra từ tài liệu:

- **GHN không ký webhook.** Tài liệu không có chữ ký hay bí mật; chỉ cho phép cấu hình header tuỳ ý, timeout 1-60 giây, số lần thử lại 1-5. Không có allowlist IP được công bố.
- Khử trùng lặp theo `OrderCode` + `Type` + `Time` (khuyến nghị của GHN). `2xx` là xong; `4xx` (trừ 408, 429) bị bỏ vĩnh viễn, không thử lại; `5xx`/timeout thử lại theo bậc 30 giây đến 12 giờ; giao theo FIFO từng đơn, một callback lỗi chặn các callback sau của đúng đơn đó.
- Đăng ký webhook mất khoảng 15 phút để có hiệu lực. Staging và Production là hai tài khoản riêng.
- Danh sách trạng thái GHN: `ready_to_pick`, `picking`, `money_collect_picking`, `picked`, `storing`, `sorting`, `transporting`, `delivering`, `money_collect_delivering`, `delivered`, `delivery_fail`, `waiting_to_return`, `return`, `return_transporting`, `return_sorting`, `returning`, `return_fail`, `returned`, `cancel`, `exception`, `lost`, `damage`, `scrap`. Trạng thái cuối: `delivered`, `returned`, `cancel`, `exception`, `lost`, `damage`, `scrap`.
- Loại sự kiện webhook (`Type`): `create`, `switch_status`, `update_weight`, `update_cod`, `update_fee`, `update_payment_type`, `cod`, `update_partial_return`.
- Giới hạn Create Order: `weight` ≤ 50.000 g, `length`/`width`/`height` ≤ 200 cm và **bắt buộc**, `cod_amount` ≤ 50.000.000 ₫, `insurance_value` ≤ 5.000.000 ₫, `service_type_id` 2 (dưới 20 kg) hoặc 5 (từ 20 kg hoặc nhiều kiện), `payment_type_id` 1 (shop trả) hoặc 2 (người nhận trả), `required_note` bắt buộc.
- Lấy token sandbox: đăng nhập `developer.ghn.dev`, Manage token (OTP về số điện thoại), ShopId nằm ở thông tin tài khoản.

**Chưa xác minh được, phải thử với token thật trước khi code adapter:** (a) `shipping-order/fee` có nhận địa chỉ mới hay không; (b) `preview` nhận `is_new_to_address` và `from_*` ra sao; (c) `from_*` có ghi đè địa chỉ lấy hàng của shop ở sandbox và production hay không; (d) hình dạng thật của body lỗi. Chính tài liệu cũng thiếu nhất quán (ví dụ `ShopId` 92837 trong request, 196560 trong response).

## Quyết định (đề xuất)

1. **Port và adapter.** Thêm `LogisticsCarrierPort` ở `modules/logistics/ports/` với bốn thao tác: `quote`, `createShipment`, `cancelShipment`, `getShipment`. Adapter `GhnCarrierAdapter` ở `modules/logistics/providers/ghn/`; HTTP client `GhnHttpClient` ở `integrations/ghn/` (đúng tầng, axios chỉ ở `integrations/`). Đăng ký qua token DI như payments (`payment-gateway.port.ts`). Mọi tiền là số nguyên minor unit; GHN dùng VND nên không đổi đơn vị.
2. **Cấu hình.** `GHN_BASE_URL` (mặc định sandbox), `GHN_TOKEN`, `GHN_SHOP_ID`, `GHN_WEBHOOK_SECRET`, thêm vào `env.schema.ts` và `.env.example` cùng lúc. Bí mật không có `.default()`.
3. **Ánh xạ trạng thái** (bảng dưới), áp qua `VALID_TRANSITIONS` giữ nguyên làm nguồn sự thật. GHN có thể nhảy cóc (không phát `picked`), nên bộ áp trạng thái đi qua các bước trung gian hợp lệ thay vì từ chối.
4. **Webhook.** Controller riêng `ghn-webhook.controller.ts` (`@Public()`), xác thực bằng header bí mật cấu hình ở Developer Portal (so sánh thời gian hằng), ghi `webhook_events` với `source = 'GHN'` và `externalEventId = OrderCode:Type:Time` để chống lặp, rồi gọi `ShipmentLifecycleService`. Chuyển trạng thái không hợp lệ hoặc `OrderCode` lạ: ghi `IGNORED`/`FAILED` kèm lý do và trả `200`, không trả `4xx` (sẽ bị GHN bỏ) và không trả `5xx` (sẽ chặn FIFO của đơn đó).
5. **Tách logic khỏi mock.** `MockCarrierService` đang chứa ba loại việc khác nhau:
   - Logic đổi trạng thái vận đơn, thu COD, ghi ledger `recordCodCollectedByCarrier`, gộp trạng thái order, thông báo: chuyển nguyên văn thành `ShipmentLifecycleService.applyCarrierStatus`.
   - `confirmSubOrder` và `reviewCancelRequest` **không phải việc của hãng**: `vendor-orders.service.ts:159` và `:289` đang dùng chúng cho luồng thật của gian hàng. Chuyển sang `SubOrderLifecycleService` (cùng module logistics, giữ nguyên hành vi). `reviewCancelRequest` bổ sung gọi `cancelShipment` của port khi sub-order đã có mã vận đơn (theo `01_Order_State_Machine.md` dòng 56: huỷ phải huỷ cả mã vận đơn).
   - `listShipments`: giữ cho màn đối soát/admin nếu còn dùng; xác nhận bằng blast radius trước khi giữ hay xoá.
6. **Xoá.** `MockCarrierService`, `POST /logistics/shipments/:id/status`, `UpdateShipmentStatusDto`, trang `/dev/shipper-simulator` và `apps/web/src/features/logistics` (nếu không còn người dùng), `mock-carrier.service.spec.ts`. Xoá chỉ sau khi `ShipmentLifecycleService` có test tương đương xanh.

### Ánh xạ trạng thái GHN sang `ShippingStatus`

| Trạng thái GHN                                                                      | `ShippingStatus`    | Ghi chú                                                        |
| :---------------------------------------------------------------------------------- | :------------------ | :------------------------------------------------------------- |
| `ready_to_pick`, `picking`, `money_collect_picking`                                 | giữ `READY_TO_PICK` | không đổi, chỉ ghi sự kiện                                     |
| `picked`                                                                            | `PICKED`            | thông báo `ORDER_SHIPPING`                                     |
| `storing`, `sorting`, `transporting`                                                | `IN_TRANSIT`        | qua `PICKED` nếu đang `READY_TO_PICK`                          |
| `delivering`, `money_collect_delivering`                                            | `OUT_FOR_DELIVERY`  | thông báo `ORDER_OUT_FOR_DELIVERY`                             |
| `delivered`                                                                         | `DELIVERED`         | COD thu xong nếu `cod_amount > 0`; thông báo `ORDER_DELIVERED` |
| `delivery_fail`                                                                     | `DELIVERY_FAILED`   | ghi `deliveryAttempts` từ `Reason`                             |
| `waiting_to_return`, `return`, `return_transporting`, `return_sorting`, `returning` | `RETURNING`         | qua `DELIVERY_FAILED` nếu cần                                  |
| `returned`                                                                          | `RETURNED`          | COD `FAILED` như luồng cũ                                      |
| `return_fail`                                                                       | không đổi           | cảnh báo vận hành                                              |
| `cancel`                                                                            | `CANCELLED`         |                                                                |
| `exception`, `lost`, `damage`, `scrap`                                              | **chưa có**         | xem câu hỏi mở 4                                               |

## Thiết kế địa chỉ (phần rủi ro nhất)

Sự thật trong code, kiểm bằng đọc schema và `checkout.service.ts`:

- `user_addresses` chỉ có `provinceId` và **tên** phường (`wardName`, văn bản tự do); **không có `ward_id`**. Snapshot giao hàng ghi `wardCode: 'VN-WARD'` viết cứng (`checkout.service.ts:375`), nên mã phường thật không tồn tại ở đâu trong luồng đặt hàng.
- Gian hàng: `vendors.addressProvince` / `addressWard` / `addressDetail` đều là văn bản tự do; `vendor_applications` có thêm bộ ba `pickupAddress*` cũng là văn bản.
- Dự án dùng mô hình hai cấp 34 tỉnh (DR-0002, DR-0005); `provinces.code` và `wards.code` là mã hành chính chính thức. GHN mô hình mới cũng hai cấp nhưng dùng `_id` nguyên của riêng GHN, và **tạo đơn nhận tên chứ không nhận mã**.

Đề xuất:

1. Migration (lane `contract`): thêm `provinces.ghn_province_id integer`, `provinces.ghn_name text`, `wards.ghn_ward_id integer`, `wards.ghn_name text`, cùng `ghn_extension_names text[]`; cột nullable, không đụng RLS (hai bảng danh mục công khai, giữ policy hiện có).
2. Nạp dữ liệu: script dev `pnpm --filter api ghn:sync-locations` (chạy qua `just`) gọi hai endpoint master data của GHN, ghép với `provinces`/`wards` theo tên chuẩn hoá (bỏ dấu, bỏ tiền tố Phường/Xã/Thị trấn, so cả `extension_names`) trong phạm vi một tỉnh, ghi cột GHN, và in báo cáo **các phường không ghép được hoặc ghép mờ** để người sửa tay. Không ghép mờ tự động.
3. Giải địa chỉ lúc báo giá: từ `(provinceId, wardName)` của địa chỉ người mua tìm `wards` theo tên chuẩn hoá trong tỉnh; không ra duy nhất một kết quả hoặc phường chưa có `ghn_name` thì ném lỗi miền `ADDRESS_NOT_SERVICEABLE`, người mua phải sửa địa chỉ. Gửi GHN `to_province_name = provinces.ghn_name`, `to_ward_name = wards.ghn_name`.
4. Dài hạn nên thêm `user_addresses.ward_id` để bỏ so khớp tên (đổi hợp đồng API và web, nên tách DR riêng); DR này **không** làm.

## Thời điểm tạo vận đơn

Theo `01_Order_State_Machine.md` dòng 12, 14, 56: đơn COD sinh mã vận đơn ngay khi checkout; đơn trả trước sinh mã sau webhook thanh toán IPN; vendor xác nhận **không** là điều kiện tạo vận đơn. DR theo đúng tài liệu đó. Vì vậy:

- Hiện checkout chèn `shipments` cho cả đơn `PENDING_PAYMENT`. Đề xuất: bản ghi `shipments` chỉ tồn tại khi đã gọi hãng thành công cho đơn đó (có `trackingCode` thật). Việc gọi HTTP không được nằm trong transaction DB của checkout; dùng outbox đã có (`outbox-worker.service.ts`) với sự kiện `SHIPMENT_CREATE`, `client_order_code = subOrderCode` để idempotent (GHN trả lại đơn cũ khi gửi lặp).
- Hệ quả: `shipments.tracking_code` hiện `NOT NULL` và `sender/recipient_address_snapshot` `NOT NULL`; nếu tạo hàng ngay mà chưa có mã thì cần nullable. Chọn tạo hàng **sau** khi hãng trả mã, nên không cần nới `NOT NULL`, nhưng mọi chỗ đang giả định mỗi sub-order COD có shipment ngay sau checkout phải được rà (vendor-orders, đối soát).

## Tác động lên COD, escrow, ledger, đối soát

Hành vi giữ nguyên, chỉ đổi nguồn tín hiệu: `delivered` từ GHN thay cho cú bấm của simulator. Khác biệt cần nêu rõ: simulator cho phép `codCollected: false` khi giao xong, GHN không có tín hiệu tương đương trong `delivered`; `delivered` với `cod_amount > 0` được coi là đã thu. `Type = cod` (GHN chuyển tiền COD cho shop) được lưu vào `webhook_events` nhưng **không** tự tất toán đối soát: `carrier-reconciliation.service.ts` giữ luồng thủ công của kế toán sàn như hiện nay. Nối `cod` vào đối soát là DR sau.

## Cách dev kích hoạt trạng thái sau khi bỏ simulator

Sandbox GHN **không** tự chạy qua các trạng thái. Không có tự động nào ở đây:

1. Trên cổng sandbox GHN, đổi trạng thái đơn thủ công bằng công cụ của GHN nếu tài khoản staging có (cần xác nhận khi có token).
2. Script dev `pnpm --filter api ghn:send-webhook --order-code <mã> --status <trạng thái>` dựng payload mẫu đúng định dạng GHN và POST vào `/api/v1/webhooks/ghn` cục bộ kèm header bí mật. Script chỉ chạy được khi `NODE_ENV !== 'production'`, và không nằm trong bundle API.

Webhook GHN không gọi được `localhost`. Hướng dẫn tunnel (ngrok hoặc cloudflared) và URL cần đăng ký (`https://<tunnel>/api/v1/webhooks/ghn`, kèm header bí mật, timeout, retry) sẽ viết vào `docs/` khi code; không tự cấu hình dịch vụ ngoài.

## Phương án đã loại và vì sao

| Phương án                                         | Vì sao loại                                                                            |
| :------------------------------------------------ | :------------------------------------------------------------------------------------- |
| Giữ `MockCarrierService` làm fallback khi GHN lỗi | Trái yêu cầu "bỏ hoàn toàn mock" và che lỗi tích hợp                                   |
| Thêm cột mã GHN vào `user_addresses`              | Mã GHN thuộc danh mục phường, không thuộc từng địa chỉ người dùng; sẽ nhân bản dữ liệu |
| Gọi GHN trực tiếp trong transaction checkout      | Giữ khoá DB trong lúc chờ HTTP, và GHN lỗi làm hỏng cả đơn đã đặt                      |
| Tự ghép mờ phường theo độ giống tên               | Gửi nhầm phường làm giao sai nơi; thà báo không hỗ trợ                                 |
| Chờ vendor xác nhận mới tạo vận đơn               | Lệch `01_Order_State_Machine.md` dòng 14 và 56                                         |

## Phạm vi ảnh hưởng

- File chạm: `modules/logistics/**`, `modules/checkout/checkout.service.ts` và webhook GHN mới, `modules/vendor-orders/vendor-orders.service.ts` (đổi nguồn `confirmSubOrder`/`reviewCancelRequest`), `modules/disputes/disputes.job.ts` (cần kiểm cách dùng), `integrations/ghn/**`, `config/env.schema.ts`, `.env.example`, `core/database/schema/{provinces,wards,webhook-events}.ts` + migration, `apps/web/src/app/router.tsx`, `apps/web/src/features/logistics/**`, `packages/api-contract/**` (sinh bằng `just contract`), docs.
- Blast radius: `MockCarrierService` có người dùng thật ngoài simulator (vendor-orders). Đọc đủ bằng `codegraph_explore` ở bước code.
- Có đổi hợp đồng API và schema không: **có** (endpoint webhook mới, xoá `POST /logistics/shipments/:id/status`, cột mới, `webhook_events.source` thêm `GHN`, lỗi miền `ADDRESS_NOT_SERVICEABLE`). DR ở trạng thái `Đề xuất` đến khi người chốt.

## Câu hỏi mở (cần người chốt trước khi code)

1. **Địa chỉ lấy hàng theo từng gian hàng.** Một `ShopId` GHN gắn một địa chỉ lấy hàng mặc định; hệ thống này nhiều HTX, mỗi HTX một kho. Chọn: (a) một shop GHN của sàn và ghi đè bằng `from_*` theo từng HTX (cần xác nhận GHN cho phép ở sandbox/production), hay (b) mỗi HTX một shop GHN (Create Shop API, cần cột `vendors.ghn_shop_id`).
2. **Ai trả phí GHN.** `payment_type_id` 1 (sàn trả, thu phí ship của người mua riêng) hay 2 (người nhận trả cho shipper). Hiện `codAmountMinor` = `subOrderPayableMinor` đã gồm phí ship, tức hướng 1.
3. **Kích thước kiện.** Dữ liệu chỉ có cân nặng; GHN đòi `length/width/height`. Cần một giá trị mặc định (hoặc cột kích thước ở sản phẩm).
4. **`exception`, `lost`, `damage`, `scrap` và `return_fail`.** `ShippingStatus` chưa có trạng thái tương ứng; thêm trạng thái (đổi CHECK, luật chuyển trạng thái do `01_Order_State_Machine.md` quản) hay chỉ cảnh báo vận hành. Đây là câu hỏi nghiệp vụ, agent không tự chốt (rule 12 §A3, §D2).
5. **Khi GHN báo giá lỗi hoặc địa chỉ không hỗ trợ.** Chặn đặt hàng với lỗi rõ ràng (đề xuất) hay cho đặt và tính phí cố định. Phương án sau tái tạo mock.
6. **COD vượt 50 triệu ₫** (trần của GHN): từ chối COD, hay cho tách. Đề xuất: từ chối COD ở checkout.
7. **Token sandbox.** Cần `GHN_TOKEN` và `GHN_SHOP_ID` sandbox để xác minh bốn điểm chưa chắc ở trên trước khi viết adapter; không có thì adapter chỉ dựa tài liệu và có rủi ro lệch.

## Lệch Figma (nếu có)

Không áp dụng; DR này chỉ xoá màn dev, không thêm giao diện.

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` (không áp dụng)
- [ ] `plan/HANDOFF.md`
- [ ] `docs/ai/LANES.md`
- [ ] `docs/business-docs/handover_docs/04_API_Integration_Matrix.md`, `07_COD_Logistics_Reconciliation_Spec.md` (sau khi chốt)
- [ ] Hướng dẫn tunnel và đăng ký webhook GHN (viết khi code)
