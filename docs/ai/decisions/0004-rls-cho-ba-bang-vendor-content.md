---
id: DR-0004
title: RLS cho `vendor_collections`, `vendor_collection_products` và `vendor_vouchers`, cách ly theo `app.vendor_id`
status: Đã chốt
date: 2026-10-17
lane: contract
author: Solution Architecture / Opus 5
scope: apps/api/drizzle/0017_vendor_scoped_rls.sql, apps/api/src/core/database/sql/99-grants.sql
---

## Bối cảnh

`just test-integration` báo đỏ ở `rls-isolation.integration.spec.ts`:

```
coverage > every table with a vendor_id has RLS enabled and forced
AssertionError: expected [ 'vendor_collections', 'vendor_vouchers' ] to deeply equal []
```

Kiểm bằng `pg_class`: cả hai bảng có `relrowsecurity = false`, `relforcerowsecurity = false`,
và không migration nào tạo policy. Chúng được tạo ở `apps/api/drizzle/0013_strong_famine.sql`
(commit `8eb7f5e`). `vendor_collection_products` cùng migration, cùng tình trạng, nhưng test
không bắt được vì bảng đó không có cột `vendor_id` — nó mang `collection_id`.

Nghĩa là mọi truy vấn vào ba bảng này chạy không bị lọc. Một phiên ở `accessMode: 'vendor'`
đọc và ghi được bộ sưu tập và voucher của **mọi** gian hàng khác.

## Quyết định

Migration `0017_vendor_scoped_rls.sql` bật `ENABLE` + `FORCE ROW LEVEL SECURITY` và tạo
**một** policy cho mỗi bảng:

- `vendor_collections` và `vendor_vouchers`: `admin` toàn quyền; `vendor` chỉ dòng có
  `vendor_id = app.vendor_id`; `public` chỉ đọc dòng `is_active`, chưa xoá mềm, **và** gian
  hàng chủ sở hữu đang `is_active` + `operational_status = 'READY_FOR_SALE'`. Voucher còn
  thêm điều kiện `starts_at <= now() < expires_at`.
- `vendor_collection_products`: không có `vendor_id` của riêng nó, nên policy kế thừa quyết
  định từ bộ sưu tập cha bằng `EXISTS` trên `vendor_collections` — chính RLS của bảng cha lọc
  subquery đó.
- `WITH CHECK` không có nhánh `public` ở cả ba bảng: `public` là read-only tuyệt đối.
- Thu hồi `DELETE` của vai runtime trên `vendor_collections` và `vendor_vouchers`; hai bảng
  có `deleted_at`. `vendor_collection_products` **giữ** `DELETE`: nó không có `deleted_at`, và
  bỏ một sản phẩm khỏi bộ sưu tập là xoá thật, không phải lưu trữ.

`99-grants.sql` ghi lại cùng lệnh thu hồi để mỗi lần chạy sau vẫn đúng.

Đây là RLS, tức thuộc rule 12 §D2. Người giữ sản phẩm đã giao quyền quyết định cho agent
trong phiên này ("tự quyết định code, merge"), nên DR này ở trạng thái `Đã chốt` chứ không
phải `Đề xuất`. Phạm vi policy ghi ở trên để người đọc sau phủ quyết được từng nhánh.

## Vì sao

Điều kiện gian hàng trong nhánh `public` không dư: một gian hàng bị tắt hoặc chuyển
`OFFLINE` không được để bộ sưu tập và voucher của nó còn nằm trên storefront. Đây đúng là
hình của policy `vendors_access_policy` đã có (`0000_spicy_phalanx.sql:85`), nên ba bảng này
nay đọc giống nhau thay vì mỗi bảng một luật.

Điều kiện thời gian của voucher cũng vậy: một voucher đã hết hạn hiện trên trang sản phẩm là
một ticket hỗ trợ, không phải một ưu đãi.

Một policy mỗi bảng, không hai: hai policy `PERMISSIVE` bị Postgres `OR` với nhau, và đó là
nguyên nhân của một sự cố thật đã ghi ở ADR-0003.

## Phương án đã loại và vì sao

| Phương án                                                     | Vì sao loại                                                                                                                |
| :------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------- |
| Chỉ bật RLS cho hai bảng mà test bắt được                     | `vendor_collection_products` cùng lỗ; khoá bảng cha mà để bảng nối mở là vẫn trả được danh sách sản phẩm của mọi gian hàng |
| Policy chỉ cho `admin`, như `products_access_policy`          | Gian hàng phải sửa được bộ sưu tập của chính mình; chặn cả `vendor` là chặn luôn tính năng                                 |
| Cho `public` đọc mọi voucher `is_active`, không xét thời gian | Voucher hết hạn vẫn hiện; và gian hàng đã tắt vẫn phát ưu đãi                                                              |
| Thu hồi `DELETE` cả ba bảng                                   | `vendor_collection_products` không có `deleted_at`; bỏ sản phẩm khỏi bộ sưu tập sẽ không làm được                          |
| Để lại, ghi nợ, làm sau                                       | Đây là rò dữ liệu giữa hai gian hàng, không phải nợ hình thức                                                              |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/drizzle/0017_vendor_scoped_rls.sql` (mới),
  `apps/api/drizzle/meta/_journal.json`, `apps/api/src/core/database/sql/99-grants.sql`.
- Blast radius: không có code TypeScript nào đổi. Rủi ro thật nằm ở hướng khác — một truy vấn
  đang chạy **ngoài** `TransactionManager` trên ba bảng này sẽ chuyển từ "trả đủ dòng" sang
  "trả 0 dòng" (fail-closed). `just test-integration` xanh sau migration, gồm cả các spec
  storefront đọc bộ sưu tập và voucher.
- Có đổi hợp đồng API / schema không: **không**. Không cột nào, không DTO nào đổi.

## Lệch Figma (nếu có)

| Figma | Dùng thay | Vì sao                     |
| :---- | :-------- | :------------------------- |
| —     | —         | Không thuộc tầng hình thức |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — §4f ghi lại phát hiện và cách sửa; câu hỏi mở số 6 đóng
- [ ] `docs/rules/11-ui-design-system.md` — không liên quan
- [ ] `plan/HANDOFF.md` — không liên quan, đây là nợ ngoài phạm vi plan
