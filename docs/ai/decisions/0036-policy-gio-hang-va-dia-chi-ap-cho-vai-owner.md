---
id: DR-0036
title: 'Mười sáu policy của giỏ hàng, sổ địa chỉ và đơn hàng áp cho cả `boilerplate_owner`, khớp với `products` và `browsing_sessions`'
status: Đã chốt
date: 2026-10-23
lane: contract
author: Solution Architecture / Opus 5
scope: apps/api/drizzle/0027_purge_browsing_data_guest_carts.sql
---

## Bối cảnh

Hai integration test đỏ sẵn trên `origin/main` cùng một lỗi:

```
new row for relation "carts" violates check constraint "ck_carts_owner_present"
```

Truy nguyên ra hai khuyết tật xếp chồng, cái dưới mới là cái gốc.

**Khuyết tật bề mặt.** `purge_browsing_data` (`apps/api/drizzle/0010_fine_the_call.sql:163`) xoá
browsing session chết, chỉ tránh những session còn bị `product_interactions` tham chiếu. Migration
0021 về sau thêm `carts.browsing_session_id` với `ON DELETE set null`
(`0021_goofy_the_renegades.sql:91`) và `ck_carts_owner_present`
(`0021_goofy_the_renegades.sql:32`). Xoá session của một giỏ khách vãng lai làm khoá ngoại xoá trắng
cột sở hữu duy nhất của giỏ đó, và CHECK chặn lại.

**Khuyết tật gốc.** Bản vá đầu tiên — xoá giỏ mồ côi trước khi xoá session — **không chạy**. Lệnh
`DELETE` đó xoá 0 dòng bên trong hàm, trong khi chạy tay ngoài hàm xoá đúng 1 dòng.

Nguyên nhân: `purge_browsing_data` là `SECURITY DEFINER` thuộc sở hữu `boilerplate_owner`, và
`boilerplate_owner` **không nhìn thấy dòng nào trong `carts`**. Đo được:

```
BEGIN; SET ROLE boilerplate_owner; SELECT set_config('app.access_mode','admin',true);
SELECT count(*) FROM carts;              -- 0
SELECT count(*) FROM browsing_sessions;  -- 25
```

Mười sáu bảng đều có `relforcerowsecurity = true` và policy chỉ liệt kê `TO boilerplate_app`.
`FORCE ROW LEVEL SECURITY` gỡ bỏ miễn trừ của chủ bảng, còn một bảng đã bật RLS mà **không** có
policy nào áp cho vai hiện tại thì từ chối mọi dòng — im lặng, không báo lỗi.

Năm bảng của 0021 và 0023: `carts`, `cart_items`, `cart_vendor_vouchers`, `platform_vouchers`,
`user_addresses`.

Mười một bảng của 0026, phát hiện khi rebase nhánh này lên `main`: `orders`, `sub_orders`,
`order_items`, `order_state_history`, `payments`, `refunds`, `stock_reservations`, `outbox_events`,
`webhook_events`, `financial_ledger_entries`, `vendor_ledger_entries`. Nhóm này chưa có hàm
`SECURITY DEFINER` nào đụng tới, đó là lý do duy nhất khiến lỗi chưa lộ ra ở đó — một worker nền hoặc
một truy vấn bảo trì chạy bằng vai owner sẽ đọc sổ cái ra rỗng.

## Quyết định

Mười sáu policy đó áp cho cả hai vai: `ALTER POLICY ... TO boilerplate_app, boilerplate_owner`, khớp với
`products_access_policy` và `browsing_sessions_access_policy` vốn đã liệt kê cả hai.

Kèm theo, `purge_browsing_data` xoá giỏ khách vãng lai của session chết trước khi xoá session.

## Vì sao

**Đây là thiếu sót, không phải lựa chọn.** Biểu thức `USING` của cả mười sáu policy đã chứa sẵn nhánh
`CASE WHEN CURRENT_USER = 'boilerplate_owner' THEN true`. Kiểm được trên cả mười sáu bảng; trích phần
của 0026, cột cuối là có nhánh owner hay không:

```
financial_ledger_entries|{boilerplate_app}|t|t      orders|{boilerplate_app}|t|t
payments|{boilerplate_app}|t|t                     outbox_events|{boilerplate_app}|t|t
```

Một nhánh viết riêng cho `boilerplate_owner` chỉ có nghĩa nếu policy có áp cho vai đó. Mệnh đề `TO`
bỏ sót vai chính là thứ làm nhánh ấy thành code chết. Mười sáu bảng này đều do các migration từ 0021 trở đi
thêm vào; `products` và `browsing_sessions` của đợt trước liệt kê đủ hai vai.

**Hậu quả rộng hơn một cái test.** Mọi hàm `SECURITY DEFINER` thuộc `boilerplate_owner`, và mọi thao
tác bảo trì chạy bằng vai owner, đọc mười sáu bảng này ra **rỗng** thay vì báo lỗi. Đó đúng là kiểu hỏng
mà `docs/rules/03-database-drizzle.md` cảnh báo: fail-closed nhưng vô hình, biểu hiện thành "dữ liệu
biến mất" chứ không phải một ngoại lệ.

**Xoá giỏ chứ không bỏ qua session.** Một giỏ mà chủ sở hữu duy nhất là session đã hết hạn hoặc bị
thu hồi thì không ai với tới được: session là đường duy nhất quay lại giỏ đó, và khách vãng lai không
được cấp session mới. Bỏ qua session để giữ giỏ lại thì rò cả hai dòng thay vì một. `cart_items` và
`cart_vendor_vouchers` cascade từ `carts` nên không cần lệnh riêng.

## Phương án đã loại và vì sao

| Phương án                                                                     | Vì sao loại                                                                                                                                                               |
| :---------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chỉ thêm `AND NOT EXISTS (SELECT 1 FROM carts ...)` vào điều kiện xoá session | Không chạy, vì `carts` vô hình với vai owner — đúng lỗi khiến bản vá đầu thất bại. Và kể cả chạy được thì nó giữ lại session chết vĩnh viễn, rò hai dòng thay vì dọn một. |
| Đổi `purge_browsing_data` sang `SECURITY DEFINER` thuộc một vai `BYPASSRLS`   | Dựng một vai vượt RLS để chữa một policy thiếu vai. Trái hẳn ADR-0003: RLS là lớp cách ly duy nhất, và thêm đường vòng quanh nó đắt hơn nhiều so với sửa mệnh đề `TO`.    |
| `SET LOCAL row_security = off` trong hàm                                      | Vai không vượt được RLS sẽ nhận lỗi khi truy vấn bảng có policy dưới cờ này. Và nó tắt RLS cho **cả** hàm, rộng hơn nhiều so với việc cần nhìn thấy `carts`.              |
| Bỏ `FORCE ROW LEVEL SECURITY` trên các bảng đó                                | `FORCE` là thứ khiến chủ bảng cũng phải chịu policy. Gỡ nó mở lại đúng miễn trừ mà thiết kế cố tình đóng.                                                                 |
| Bỏ `ck_carts_owner_present`                                                   | Ràng buộc đó là thứ giữ cho mỗi giỏ luôn có chủ. Gỡ nó biến lỗi thành dữ liệu mồ côi im lặng.                                                                             |
| Giữ nguyên, chỉ sửa test                                                      | Test đang mô tả đúng hành vi mong muốn. Nới nó lại là giấu một đường dọn rác đã hỏng hẳn, và giấu luôn việc vai owner đọc rỗng mười sáu bảng.                             |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/drizzle/0027_purge_browsing_data_guest_carts.sql` (mới), `apps/api/drizzle/meta/_journal.json`.
- Policy đổi: mười sáu policy `*_access_policy` của `carts`, `cart_items`, `cart_vendor_vouchers`, `platform_vouchers`, `user_addresses`, `orders`, `sub_orders`, `order_items`, `order_state_history`, `payments`, `refunds`, `stock_reservations`, `outbox_events`, `webhook_events`, `financial_ledger_entries`, `vendor_ledger_entries` — chỉ đổi mệnh đề `TO`, biểu thức `USING` và `WITH CHECK` giữ nguyên.
- Hàm đổi: `public.purge_browsing_data(integer)`, thêm một lệnh `DELETE` trên `carts`.
- Blast radius: `BrowsingSessionsPurgeService.purge` (`apps/api/src/modules/browsing-sessions/browsing-sessions-purge.service.ts:27`) là nơi duy nhất gọi hàm này.
- Có đổi hợp đồng API / schema không: **có** — đổi RLS policy. Người đã chốt trong phiên trước khi thi hành (rule 12 §D2).

## Kiểm chứng

Trước: 5 file đỏ, 2 test đỏ, 17 test bị bỏ qua. Sau: **22/22 file, 536/536 test xanh**, chạy lại hai
lần cho kết quả như nhau. Suite RLS `storefront-access`, `rls-isolation`, `product-vendor-rls`,
`catalog-schema` nằm trong số đó.

## Lệch Figma (nếu có)

Không có. Quyết định nằm hoàn toàn ở tầng dữ liệu.

## Docs đã cập nhật kèm

- [x] Khác: `docs/ai/decisions/README.md` — thêm dòng mục lục cho DR-0036.
