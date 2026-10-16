---
id: DR-0019
title: '`carts`, `platform_vouchers` và `user_addresses` được bật RLS; giỏ hàng thuộc về người mở nó'
status: Đã chốt
date: 2026-10-17
lane: contract
author: Solution Architecture / Opus 5
scope: apps/api/drizzle/0022_cart_and_address_rls.sql
---

## Bối cảnh

Merge `origin/main` mang vào năm bảng của luồng giỏ hàng: `carts`, `cart_items`,
`cart_vendor_vouchers`, `platform_vouchers`, `user_addresses`. Migration của nhánh đó bật RLS cho
**hai** bảng và bỏ ba bảng còn lại.

Trong Postgres, một bảng không `ENABLE ROW LEVEL SECURITY` là một bảng **không có hạn chế nào**:
mọi transaction của vai `boilerplate_app`, ở bất kỳ `access_mode` nào, đọc và ghi được mọi dòng.
`user_addresses` giữ tên người nhận, **số điện thoại** và địa chỉ đường phố của người mua
(`docs/rules/07-security.md` §E2). Đo được trước khi vá: `SELECT count(*) FROM user_addresses` không
đặt `app.access_mode` vẫn trả về toàn bộ bảng.

Hai bảng con đã có policy thì lại chỉ có nhánh `admin` và `vendor`, nên **chính người mở giỏ hàng
không đọc được dòng hàng của mình** — luồng giỏ hàng chỉ chạy được nhờ ba bảng kia không có RLS.

## Quyết định

Migration `0022_cart_and_address_rls.sql`, năm bảng về đúng khuôn của repo: `ENABLE` **và**
`FORCE ROW LEVEL SECURITY`, đúng **một** policy mỗi bảng.

| Bảng                   | `USING`                                                                                                                    | `WITH CHECK`               |
| :--------------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------------- |
| `user_addresses`       | `admin`, hoặc `customer` với `user_id = app.user_id`                                                                       | như `USING`                |
| `carts`                | `admin`; `customer` với `user_id = app.user_id`; `visitor` với `user_id IS NULL` và `browsing_session_id = app.visitor_id` | như `USING`                |
| `platform_vouchers`    | `admin`; hoặc `public`/`customer`/`visitor` với `is_active`, chưa xoá, và đang trong khung thời gian                       | chỉ `admin`                |
| `cart_items`           | giữ `admin` và `vendor`, **thêm** `EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_id)`                                    | `admin` hoặc cùng `EXISTS` |
| `cart_vendor_vouchers` | như trên                                                                                                                   | như trên                   |

Nhánh chủ sở hữu của hai bảng con **không** lặp lại điều kiện của `carts`, nó hỏi
`EXISTS (SELECT 1 FROM carts …)`. Policy của `carts` áp luôn cho truy vấn con đó, nên "thấy được
giỏ hàng" đã đồng nghĩa với "sở hữu giỏ hàng" — một chỗ định nghĩa quyền sở hữu, không phải ba.

Mỗi chế độ so với **đúng setting của nó**: `customer` với `app.user_id`, `visitor` với
`app.visitor_id`. Không chế độ nào được phép đoán id của chế độ kia.

## Vì sao

Ba bảng bị bỏ sót không phải chuyện phong cách: một bảng không bật RLS trông y hệt một bảng có
policy rộng, cho tới lúc ai đó đọc `pg_class.relrowsecurity`. `docs/rules/03-database-drizzle.md`
đòi `ENABLE` và `FORCE` cho mọi bảng runtime chính vì thế, và
`catalog-schema.integration.spec.ts` đã có sẵn bài kiểm "đúng một policy" — nó chỉ chưa phủ năm
bảng mới.

Giỏ hàng của khách vãng lai buộc phải so `browsing_session_id` chứ không so `user_id`: khách chưa
đăng nhập không có `app.user_id`, và nếu nhánh `visitor` không chặn `user_id IS NULL` thì một phiên
vãng lai chiếm được giỏ của một thành viên bằng cách đoán `browsing_session_id` đã gắn vào tài khoản.

`platform_vouchers` lọc theo cửa sổ thời gian ngay trong policy, cùng lý do `vendor_vouchers` làm
thế ở migration `0017`: một mã hết hạn hiện trên trang thanh toán là một phiếu hỗ trợ.

## Phương án đã loại và vì sao

| Phương án                                                                        | Vì sao loại                                                                                 |
| :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| Để ba bảng không RLS, chặn ở tầng service                                        | Một đường ghi viết sau sẽ không biết luật; RLS là tầng duy nhất mọi câu truy vấn đều đi qua |
| Lặp điều kiện sở hữu của `carts` vào hai bảng con                                | Ba chỗ định nghĩa cùng một quyền; sửa một chỗ quên hai chỗ là cách lỗ hổng sinh ra          |
| Cho `visitor` đọc giỏ theo `browsing_session_id` mà không chặn `user_id IS NULL` | Một phiên vãng lai chiếm được giỏ của thành viên nếu đoán trúng `browsing_session_id`       |
| Cho `customer` ghi `platform_vouchers`                                           | Phiếu giảm giá của sàn là công cụ biên tập; người mua chỉ dùng, không sửa                   |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/drizzle/0022_cart_and_address_rls.sql` (mới).
- Không sửa schema TypeScript, không sửa service nào: đây là tầng DB.
- Có đổi hợp đồng API / schema không: **không**.
- Rủi ro đã lường: service giỏ hàng của `origin/main` phải chạy trong chế độ `customer` hoặc
  `visitor` với setting tương ứng. Nếu ở đâu đó nó chạy `runAsPublic`, truy vấn sẽ trả 0 dòng —
  đúng hành vi fail-closed, và chỗ đó phải sửa chứ không phải nới policy.

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — §4q
- [ ] `docs/rules/03-database-drizzle.md` — không thêm luật mới, chỉ áp luật đã có
