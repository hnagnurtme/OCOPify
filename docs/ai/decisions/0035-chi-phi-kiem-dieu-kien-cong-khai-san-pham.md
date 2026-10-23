---
id: DR-0035
title: 'Materialize điều kiện công khai sản phẩm thành một cờ tĩnh cộng một khung thời gian chứng nhận; `catalog_product_is_public` còn lại làm nguồn chân lý'
status: Đã chốt
date: 2026-10-23
lane: contract
author: Solution Architecture / Opus 5
scope: apps/api/drizzle/0006_storefront_access.sql, apps/api/src/modules/products/products-public.repository.ts, apps/api/src/modules/vendors/vendors.repository.ts
---

## Bối cảnh

Nhánh `refactor/sql-query-enhance` dọn chi phí truy vấn của tầng đọc công khai. Trong lúc đo, lộ ra
một chi phí không nằm ở câu truy vấn nào cụ thể mà nằm ở hàm kiểm điều kiện công khai.

`public.catalog_product_is_public(uuid)` được định nghĩa ở `apps/api/drizzle/0006_storefront_access.sql:39`
là `LANGUAGE sql STABLE SECURITY DEFINER`. Thân hàm chạy một `EXISTS` bọc ngoài, bên trong có bốn
phép `JOIN` (`vendors`, `provinces`, `regions`, và `catalog_category_is_public`) cùng ba `EXISTS`
lồng nhau (`product_variants`, `product_certifications`, `product_images` kèm `media_assets`).

Hàm này được gọi ở hai tầng cùng lúc:

1. **Trong RLS policy.** `apps/api/drizzle/0006_storefront_access.sql:68` đặt nó vào nhánh `public`
   của `products_access_policy`, và các dòng 74, 80, 88, 93 đặt nó vào policy của
   `product_variants`, `product_images`, `product_certifications`, `categories`. Policy chạy trên
   **mọi** dòng mà truy vấn chạm tới.
2. **Trong câu truy vấn của repository.** `apps/api/src/modules/products/products-public.repository.ts:72`
   đưa nó vào `buildPublicEligibilityConditions`, và `apps/api/src/modules/vendors/vendors.repository.ts`
   gọi nó trong mười một subquery đếm (các dòng 89, 114, 115, 142, 143, 196, 197, 220, 221, 361, 473).

Hệ quả đo được bằng cách đọc kế hoạch: một trang danh sách 20 sản phẩm gọi hàm ít nhất 20 lần cho
tầng policy và thêm 20 lần nữa cho điều kiện tường minh, mỗi lần kéo theo bốn `JOIN` và ba `EXISTS`.
Nặng hơn là các subquery `count(*)` dùng cho phân trang: chúng gọi hàm trên **toàn bộ** tập dòng ứng
viên, không chỉ trên trang đang xem.

## Quyết định

Materialize kết quả của `catalog_product_is_public` lên `products` thành **hai** thứ, không phải một
cột boolean:

1. `is_catalog_ready` — boolean, gom mọi điều kiện **không phụ thuộc thời gian**: `status`,
   `deleted_at`, trạng thái gian hàng, `is_active` của tỉnh và vùng, `catalog_category_is_public`,
   tồn tại biến thể mặc định còn bán, tồn tại ảnh công khai.
2. `certification_valid_from` và `certification_valid_until` — hai cột `timestamptz` chép từ
   `issued_at` và `expires_at` của chứng nhận hiện hành đã xác minh, `NULL` khi không có.

Điều kiện công khai trở thành
`is_catalog_ready AND certification_valid_from <= now() AND certification_valid_until > now()`.

Cả RLS policy lẫn `buildPublicEligibilityConditions` đọc ba cột này thay vì gọi hàm. Hàm giữ nguyên,
đổi vai thành nguồn chân lý mà trigger gọi khi dữ liệu nguồn đổi, và thành chỗ duy nhất định nghĩa
"thế nào là công khai".

Trigger phải bắt đổi trên cả bảy bảng mà hàm đọc: `products`, `vendors`, `product_variants`,
`product_certifications`, `product_images`, `media_assets`, `categories` — cộng `provinces` và
`regions` cho cờ `is_active`.

### Vì sao tách đôi chứ không phải một cột boolean

Phiên bản đầu của DR này đề xuất **một** cột boolean. Khi dựng thiết kế chi tiết thì lộ ra nó sai:
điều kiện chứng nhận trong hàm là
`pc.issued_at <= statement_timestamp() AND pc.expires_at > statement_timestamp()`
(`apps/api/drizzle/0006_storefront_access.sql:54`) — **phụ thuộc thời gian**. Một cột boolean chép
lại kết quả đó đúng vào lúc trigger chạy và sai ngay khi đồng hồ đi qua `expires_at`. Không bảng nào
đổi dòng nào, nên không trigger nào kích hoạt, và một sản phẩm có chứng nhận đã hết hạn vẫn hiện trên
Storefront cho tới lần ghi tiếp theo. Đó là sai lệch nghiệp vụ, không phải sai số hiệu năng.

Giữ khung thời gian ở dạng hai mốc, rồi so với `now()` lúc đọc, cho kết quả đúng bằng hàm gốc ở mọi
thời điểm, mà vẫn bỏ được bốn `JOIN` và ba `EXISTS`. So sánh hai `timestamptz` là phép rẻ nhất trong
cả câu truy vấn.

Hai cột này đủ để biểu diễn chính xác vì `apps/api/drizzle/0004_classy_spiral.sql:121` có
`uq_product_certifications_current`, unique partial index trên `product_id`: mỗi sản phẩm có **nhiều
nhất một** chứng nhận hiện hành, nên không cần gom nhiều khung.

### Điều kiện trước khi thi hành

Thi hành cần một Postgres sống. `AGENTS.md` §15 bước 3 bắt viết test RLS isolation trước khi code
tầng trên, và bốn suite hiện có phải xanh lại: `storefront-access.integration.spec.ts`,
`rls-isolation.integration.spec.ts`, `product-vendor-rls.integration.spec.ts`,
`catalog-schema.integration.spec.ts`. Migration phải kèm một phép khẳng định tương đương — so
`is_catalog_ready AND khung thời gian` với `catalog_product_is_public(id)` trên **mọi** dòng
`products` và dừng migration nếu lệch một dòng. Không có phép khẳng định đó thì một trigger viết
thiếu sẽ biểu hiện thành sản phẩm biến mất khỏi Storefront, hoặc tệ hơn, sản phẩm nháp hiện ra.

Quyết định này **chưa được thi hành**. Nó chạm migration DB và RLS policy, thuộc
`docs/rules/12-ai-agent-protocol.md` §D2, nên dừng ở trạng thái `Đề xuất` chờ người chốt và theo
`AGENTS.md` §15 khi thi hành.

## Vì sao

Ba lý do kiểm được:

**Hàm bị gọi hai lần cho cùng một dòng, và không bỏ được lần nào.** `STABLE` cho phép Postgres dùng
lại kết quả trong phạm vi một câu lệnh với cùng đối số, nhưng không cho phép dùng lại giữa tầng
policy và điều kiện tường minh trong mệnh đề `WHERE`, vì đó là hai vị trí khác nhau trong cùng kế
hoạch.

**Không thể bỏ lời gọi tường minh để giữ lại mỗi RLS.** Đây là phương án rẻ nhất nhìn từ xa và nó
sai. `products.service.ts:68` có `getPublicCardsByIds`, nhận transaction của bên gọi và được gọi từ
`recommendations.service.ts:169` và `:293`. Các transaction đó chạy ở `access_mode` là `visitor`
hoặc `customer`, không phải `public`. Nhánh `public` của policy vì thế không kích hoạt, và điều kiện
tường minh trong `buildPublicEligibilityConditions` chính là thứ duy nhất chặn sản phẩm nháp lọt vào
khối gợi ý. Comment ở `products.service.ts:67` đã nói đúng điều này: "eligibility is always checked".
Bỏ nó đi là mở một lỗ hổng hiển thị, không phải một tối ưu.

**Chi phí tăng theo kích thước bảng, không theo kích thước trang.** Các subquery `count(*)` ở
`vendors.repository.ts:114`, `:142`, `:196`, `:220` và `products-public.repository.ts:243` gọi hàm
trên mọi dòng ứng viên. Trang đầu và trang cuối tốn như nhau, và càng nhiều sản phẩm được đăng thì
càng chậm. Một cột boolean có index thì `count(*)` đọc index, không gọi hàm lần nào.

## Phương án đã loại và vì sao

| Phương án                                                                               | Vì sao loại                                                                                                                                                                                                                                            |
| :-------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bỏ lời gọi tường minh ở `buildPublicEligibilityConditions`, chỉ dựa vào RLS             | Lỗ hổng hiển thị. `getPublicCardsByIds` (`products.service.ts:68`) chạy dưới transaction `visitor`/`customer` của `recommendations.service.ts:169`, `:293`; nhánh `public` của policy không kích hoạt, nên điều kiện tường minh là lớp chặn duy nhất.  |
| Tách `buildPublicEligibilityConditions` thành hai bản, một cho `public` một cho còn lại | Nhân đôi định nghĩa "công khai" ở tầng ứng dụng. Lần sửa điều kiện tiếp theo phải nhớ sửa hai chỗ, và quên một chỗ thì lỗi là rò dữ liệu chứ không phải sai hiển thị. Tiết kiệm được một lần gọi hàm, đổi lấy một bẫy vĩnh viễn.                       |
| Materialized view `product_public_eligibility` + `REFRESH`                              | `REFRESH MATERIALIZED VIEW` khoá đọc trừ khi dùng `CONCURRENTLY`, mà `CONCURRENTLY` cần unique index và vẫn quét toàn bộ. Sản phẩm vừa được duyệt phải hiện ngay, nên khoảng trễ tới lần refresh sau là thay đổi hành vi nghiệp vụ, không phải tối ưu. |
| Chỉ đánh dấu hàm `PARALLEL SAFE`                                                        | Cho phép kế hoạch song song nhưng không giảm số lần gọi. Vẫn nên làm, nhưng là phần phụ của phương án chính chứ không thay được nó.                                                                                                                    |
| Chỉ thêm partial index cho các vị từ đơn giản trong hàm                                 | `docs/rules/03-database-drizzle.md` §E2 bắt kèm `EXPLAIN ANALYZE` trong PR. Chưa đo được trên dữ liệu thật thì chưa biết index nào khớp. Và index không bỏ được phép gọi hàm, chỉ làm từng phép `EXISTS` bên trong rẻ hơn.                             |
| Cache kết quả ở tầng ứng dụng bằng Redis                                                | Không đụng tới tầng policy, nên RLS vẫn gọi hàm trên mọi dòng ở mọi request. Cache tầng đọc công khai vẫn đáng làm, nhưng nó là việc khác và không thay thế được việc này.                                                                             |
| Một cột boolean duy nhất chép trọn kết quả của hàm                                      | Sai lệch theo thời gian. Điều kiện chứng nhận so `issued_at`/`expires_at` với `statement_timestamp()` (`0006_storefront_access.sql:54`); chứng nhận hết hạn không làm đổi dòng nào nên không trigger nào chạy, và sản phẩm hết hạn vẫn hiện.           |
| Giữ nguyên                                                                              | Chi phí tăng theo số sản phẩm được đăng. Chấp nhận bây giờ nghĩa là chấp nhận một trần thông lượng không nhìn thấy, và trần đó siết đúng lúc sàn có nhiều hàng nhất.                                                                                   |

## Phạm vi ảnh hưởng

- File chạm khi thi hành: migration mới trong `apps/api/drizzle/`, `apps/api/src/core/database/schema/products.ts`, `apps/api/src/modules/products/products-public.repository.ts:72`, `apps/api/src/modules/vendors/vendors.repository.ts` (11 subquery).
- Blast radius (từ `codegraph_explore`):
  - `findPublicProducts` (`products-public.repository.ts:93`) — 3 nơi gọi trong `products.service.ts`; có test qua caller: `apps/api/src/modules/products/__tests__/products.service.spec.ts`.
  - `countLiveProductsByVendor` (`products-public.repository.ts:243`) — 1 nơi gọi trong `products.service.ts`; có test qua caller: cùng file spec trên.
  - `findPublicVendorBySlug` (`products-public.repository.ts:54`) — 1 nơi gọi trong `products.service.ts`; **không có test trong 3 bước caller**.
  - `findCollectionDetail` (`vendors.repository.ts:441`) — 1 nơi gọi trong `vendors.service.ts`; **không có test trong 3 bước caller**.
  - `getPublicCardsByIds` (`products.service.ts:68`) — gọi từ `products.service.ts:103`, `recommendations.service.ts:169`, `recommendations.service.ts:293`.
- Suite RLS phải chạy lại khi thi hành: `apps/api/src/core/database/__tests__/storefront-access.integration.spec.ts`, `rls-isolation.integration.spec.ts`, `product-vendor-rls.integration.spec.ts`, `catalog-schema.integration.spec.ts`.
- Có đổi hợp đồng API / schema không: **có** — thêm cột và trigger vào schema DB. Hình dạng response của API không đổi. Vì chạm schema và RLS policy, DR này ở trạng thái `Đề xuất` và chờ người chốt (rule 12 §D2).

## Lệch Figma (nếu có)

Không có. Quyết định nằm hoàn toàn ở tầng dữ liệu.

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md`
- [ ] `plan/HANDOFF.md`
- [ ] `docs/ai/LANES.md`
- [x] Khác: `docs/ai/decisions/README.md` — thêm dòng mục lục cho DR-0035.
- [ ] Khi thi hành: `docs/rules/03-database-drizzle.md` (ghi cột mới và trigger duy trì nó) và `docs/02-backend-core-va-drizzle-rls.md`.
