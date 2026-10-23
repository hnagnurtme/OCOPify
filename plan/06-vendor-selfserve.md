# OCOPify — Đợt 1: bề mặt tự phục vụ của gian hàng

> **Phạm vi:** bốn tính năng vendor rút từ Figma `OCOPify` (`sLdzayGzNkNAJdylyXy7o6`) section `Vendor` (`61:4211`) mà **không cần migration tạo bảng mới**. Tất cả đều dựa trên bảng đã tồn tại và cột đã tồn tại.
>
> **Nguồn thiết kế:** Figma section `61:4211`. Bản dump node được đọc ở mức cấu trúc (`name:`) và nội dung (`text:`) — không đọc toàn bộ 11.231 dòng layout/style, nên mọi số đo cụ thể (padding, cỡ chữ, màu) phải lấy lại từ Figma khi dựng giao diện, không suy từ file này.
>
> **Nguồn hợp đồng:** `apps/api/src/core/database/schema/{vendor-vouchers,product-reviews,vendors}.ts`, `apps/api/drizzle/0017_vendor_scoped_rls.sql`, `apps/api/drizzle/0000_spicy_phalanx.sql`, `packages/shared-types/src/auth/ability.ts`, `packages/api-contract/openapi.json`.
>
> **Nguồn nghiệp vụ:** `docs/business-docs/OCOPify_Functional_Specification.md` Phân hệ 2, `handover_docs/03_Product_Backlog.md`, `handover_docs/06_Information_Architecture_Screens.md`.
>
> **Tiếp nối:** `plan/02-vendor-catalog.md` (đã dựng `/vendor/products`). File này không lặp lại các quyết định đã chốt ở đó.

---

## 1. Vì sao bốn tính năng này đi chung một đợt

Figma vẽ bảy mục sidebar cho gian hàng: Tổng quan, Đơn hàng, Sản phẩm & Kho, Doanh số, Thiết lập ưu đãi, Chăm sóc khách hàng, Hồ sơ sao & ATTP. Ba trong số đó — Tổng quan, Đơn hàng, Doanh số — đứng trên một domain **chưa tồn tại trong repo**: không có bảng `orders`, không có bảng payout, không có module `orders` trong `apps/api/src/modules/`. `apps/web/src/app/navigation/nav.ts:112-126` đã ghi nhận đúng điều đó bằng cách để entry `/vendor/orders` ở `inSidebar: false` kèm lý do. Ba mục ấy là nội dung của một đợt riêng, không phải đợt này.

Bốn tính năng còn lại chia sẻ một đặc điểm hiếm: **bảng và cột đã có sẵn trong schema, chỉ thiếu endpoint và màn hình.** Cụ thể:

- `vendor_vouchers` có đủ 15 cột cho màn "Thiết lập ưu đãi", kể cả `used_count` và `usage_limit` cho dòng `42 / 100 lượt` mà Figma vẽ.
- `products_reviews` đã có `vendor_reply` và `vendor_reply_at` (`product-reviews.ts:51,53`) cho tab "Đánh giá · 32".
- `vendors` đã có `display_name`, `hotline`, `description`, bốn cột địa chỉ và `logo_asset_id` cho màn "Thông tin cửa hàng".
- `vendor-products.controller.ts` đã có 11 endpoint cho "Sản phẩm & Kho"; phần thiếu là các chi tiết Figma vẽ mà bề mặt hiện tại chưa phủ.

Vì không phải chờ migration tạo bảng, đợt này **không bị chặn bởi lane `contract`** trừ hai điểm nêu ở §2. Đó là lý do nó đi trước.

---

## 2. Nợ kỹ thuật chặn đường

### 2.1. CASL không có subject cho voucher (cần một quyết định, không cần code)

`packages/shared-types/src/auth/ability.ts:10-18` khai `SubjectShapes` với đúng bảy subject: `User`, `Vendor`, `Product`, `Order`, `Payout`, `VendorApplication`, `VendorDocument`. Không có `Voucher`, không có `Review`, không có `Certification`.

Hai đường đi, phải chọn một trước khi viết endpoint:

**Đường A — dùng lại `Vendor`.** Gác voucher bằng `can('update', 'Vendor', { id: vendorId })`. Theo `ability.ts:84-86`, quyền đó chỉ cấp cho `OWNER` và `ADMIN`, không cấp cho `STAFF`. Khớp với comment ngay trên nó ở `ability.ts:74-77`: "bản ghi gian hàng và dòng tiền là của OWNER và ADMIN". Voucher là cam kết chi tiền của HTX, nên xếp cùng nhóm đó là hợp lý. Không chạm `shared-types`, không chặn bởi lane `contract`.

**Đường B — thêm subject `Voucher`.** Sạch về mặt mô hình nhưng phải sửa `packages/shared-types/**`, tức phải xếp hàng sau lane `contract`, rồi mọi lane đang mở phải rebase và `pnpm --filter @repo/shared-types build` (orchestration §5).

**Đã chốt: đường A** ([DR-0024](../docs/ai/decisions/0024-be-mat-tu-phuc-vu-cua-gian-hang.md), Q21). Đổi sang B sau này là thao tác thuần cơ học và không đổi hành vi với `STAFF`.

### 2.2. `products_reviews` **không có policy RLS**

`grep -n products_reviews apps/api/drizzle/*.sql` chỉ ra đúng một file: `0011_chief_monster_badoon.sql`, và file đó tạo bảng, khoá ngoại, ba index — **không** `ENABLE ROW LEVEL SECURITY`, **không** `CREATE POLICY`. Mọi bảng khác trong repo đều có cặp `ENABLE` + `FORCE` + policy (xem `0000_spicy_phalanx.sql:83-100` cho `vendors`, `0017_vendor_scoped_rls.sql:88-130` cho `vendor_vouchers`).

Hệ quả hôm nay là lành tính vì endpoint duy nhất đọc bảng này là `GET products/:slug/reviews`, công khai và chỉ đọc. Hệ quả **khi đợt này mở đường ghi** thì không lành: một `UPDATE products_reviews SET vendor_reply = ...` chạy trong `runInVendorContext` sẽ không bị tầng RLS chặn gì cả, nên tầng cô lập duy nhất còn lại là mệnh đề `WHERE` trong repository. Đó đúng là kiểu lỗi mà RLS sinh ra để chặn: một lần quên `WHERE vendor_id = ...` là một HTX trả lời được đánh giá trên sản phẩm của HTX khác.

**Việc phải làm, do lane `contract`:** một migration bật RLS cho `products_reviews` với ba nhánh theo đúng khuôn `0019_slimy_clea.sql:84-95`:

- `admin`: toàn quyền.
- `vendor`: `EXISTS (SELECT 1 FROM products p WHERE p.id = products_reviews.product_id AND p.vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid)` — dẫn xuất qua `product_id` vì bảng không mang `vendor_id`, giống cách `product_images` làm ở `0019_slimy_clea.sql:75-81`.
- `public`: `status = 'APPROVED' AND deleted_at IS NULL AND catalog_product_is_public(product_id)`.

RLS chỉ gánh phần cô lập theo gian hàng; nó không diễn đạt được "chỉ được ghi cột này". Ràng buộc còn lại — gian hàng chỉ ghi `vendor_reply` và `vendor_reply_at`, không đổi `rating`, `content`, `status`, `helpful_count` — đi vào **một trigger**, theo đúng tiền lệ đã chốt ở DR-0012 Q12 cho `products`: `trg_products_vendor_status_guard` (`0019_slimy_clea.sql:146`) chặn gian hàng tự đổi `status` bằng trigger chứ không bằng `WITH CHECK`, vì `WITH CHECK` nhìn hàng sau khi sửa và không biết hàng trước đó mang giá trị gì. Cùng vấn đề, cùng cách giải: trigger `BEFORE UPDATE` so `OLD` với `NEW` và báo lỗi khi một cột ngoài danh sách đổi giá trị trong ngữ cảnh `app.access_mode = 'vendor'`.

Mệnh đề `set()` hẹp ở tầng repository (§4.2) vẫn giữ — nó là tầng một, cho thông điệp lỗi tử tế; trigger là tầng cuối, fail-closed.

**Đây là blocker duy nhất của đợt này.** Tính năng 4.1, 4.3, 4.4 chạy được ngay; chỉ 4.2 phải chờ.

### 2.3. Module `media` không có bề mặt gian hàng

`apps/api/src/modules/media/admin-media.controller.ts:34-35` gác cả controller bằng `@CheckPolicies((ability) => ability.can('manage', 'all'))`, tức chỉ `PLATFORM_ADMIN`. Policy `media_assets_access_policy` (`0003_medical_micromax.sql:115-130`) chỉ có nhánh `admin` và `public`. Không có đường nào để một gian hàng tạo asset rồi gắn vào bản ghi của mình.

`plan/02-vendor-catalog.md` §2.4 đã gặp đúng rào này và xử lý bằng cách bỏ upload ảnh sản phẩm ra khỏi phạm vi. Đợt này làm y như vậy: **nút `Thay logo` mà Figma vẽ trong màn "Thông tin cửa hàng" không nằm trong đợt 1.** Màn hình hiển thị logo hiện có và một dòng giải thích; phần upload chuyển sang đợt 2 (`plan/07`), nơi bề mặt media cho gian hàng được dựng một lần cho cả logo lẫn tài liệu chứng nhận.

---

## 3. Lane và quyền sở hữu file

Đợt này cần **một lane mới**, vì ba trong bốn tính năng chạm `apps/api/src/modules/vendors/**` — vùng hiện chưa thuộc lane nào trong `docs/ai/00-orchestration.md` §2 (bảng đó giao `apps/api/**` cho `contract` ở mức chung, rồi carve riêng `modules/products/**` cho `vendor-catalog` và `modules/users/**` cho `admin-users`).

| Lane             | Phạm vi                                          | Sở hữu file                                                                                                                                                        |
| :--------------- | :----------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor-ops`     | Ưu đãi, trả lời đánh giá, hồ sơ cửa hàng tự quản | **file mới** trong `apps/api/src/modules/vendors/**` (xem bên dưới), `apps/web/src/features/vendor-ops/**`, `apps/web/src/lib/i18n/locales/{vi,en}/vendorOps.json` |
| `vendor-catalog` | Vá "Sản phẩm & Kho" theo Figma (§4.4)            | `apps/api/src/modules/products/**`, `apps/web/src/features/vendor-catalog/**`, locale `vendorCatalog.json` — **lane đã tồn tại**, đợt này chỉ thêm việc            |

**`modules/vendors/**` không thuộc về lane này.** [DR-0013](../docs/ai/decisions/0013-pham-vi-man-quan-gian-hang.md) đã giao module đó cho lane `contract`, kèm ba món nợ chưa trả ghi ở `LANES.md` §4n. Lane `vendor-ops` chỉ **tạo file mới** và chỉ ghi vào file do chính nó tạo — `vendor-vouchers.*`, `vendor-profile.*` cùng `dto/` và `__tests__/` của chúng. Sáu file hiện có (`vendors.service.ts`, `vendors.repository.ts`, `vendor.mapper.ts`, `vendors.response.ts`, `vendors.controller.ts`, `admin-vendors.controller.ts`) vẫn là của `contract`.

Hệ quả cụ thể: **không thêm truy vấn vào `vendors.repository.ts`.** Voucher có `vendor-vouchers.repository.ts` riêng; hồ sơ cửa hàng có `vendor-profile.repository.ts` riêng, kể cả khi nó chỉ đọc một hàng từ bảng `vendors` mà `vendors.repository.ts` cũng đọc. Trùng một chút code đọc là giá rẻ hơn hai agent cùng ghi một file. `vendors.module.ts` là file hội tụ của hai lane: `contract` merge trước, lane này rebase rồi mới thêm provider của mình.

Ba vùng nằm ngoài quyền ghi của cả hai lane, ghi vào `LANES.md` cột `Chặn bởi` chứ không sửa (rule 12 §E1): `apps/api/drizzle/**` (migration RLS §2.2 — lane `contract`), `apps/web/src/app/router.tsx` và `apps/web/src/app/navigation/nav.ts` (route + sidebar mới — lane `ui-foundation`), `packages/shared-types/**` (chỉ chạm nếu chọn đường B ở §2.1).

**Việc của người điều phối, không phải của agent lane:** thêm dòng `vendor-ops` vào `00-orchestration.md` §2 và `LANES.md`. Hai file đó là file hội tụ của điều phối; một agent lane tự thêm dòng cho chính mình là vi phạm rule 12 §E3.

---

## 4. Bốn tính năng

### 4.1. Thiết lập ưu đãi — CRUD voucher của gian hàng

**Figma vẽ gì.** Một bảng voucher, mỗi dòng gồm: mã `TRASUOI15`, loại `Giảm theo %`, giá trị `15% (Tối đa 50k)`, đơn tối thiểu `250.000đ`, hạn `30/03/2026`, đã dùng `42 / 100 lượt`, nguồn `Tự tài trợ (HTX)`, trạng thái `Đang chạy`. Bản mobile gộp các cặp nhãn–giá trị thành thẻ dọc với nhãn `Đơn tối thiểu`, `Đã dùng / Tổng`.

**Bảng đã có đủ.** `vendor-vouchers.ts` khai `code`, `title`, `description`, `discount_type` (`PERCENTAGE` | `FIXED_AMOUNT`), `discount_value`, `min_order_value_minor`, `max_discount_minor`, `usage_limit`, `used_count`, `starts_at`, `expires_at`, `is_active`, `deleted_at`. Một ô Figma không ánh xạ được: **`Tự tài trợ (HTX)`** — không có cột nguồn tài trợ, và DR-0024 Q22 chốt là **không thêm**. Chuỗi đó nằm trong `vendorOps.json`.

**RLS đã sẵn sàng.** `0017_vendor_scoped_rls.sql:95-130` có đủ ba nhánh, và nhánh `vendor` của `WITH CHECK` đã đúng điều cần: `vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid`. Không cần migration.

**Endpoint** — trong `apps/api/src/modules/vendors/vendor-vouchers.controller.ts` mới, `@Controller({ version: '1' })`, mỗi handler chạy trong `TransactionManager.runInVendorContext`:

| #   | Method   | Path                             | Ghi chú                                                           |
| :-- | :------- | :------------------------------- | :---------------------------------------------------------------- |
| 1   | `GET`    | `vendor/vouchers`                | phân trang, lọc `status`, allow-list `sortBy` tường minh          |
| 2   | `GET`    | `vendor/vouchers/:id`            |                                                                   |
| 3   | `POST`   | `vendor/vouchers`                |                                                                   |
| 4   | `PATCH`  | `vendor/vouchers/:id`            | xem ràng buộc "voucher đang chạy" bên dưới                        |
| 5   | `DELETE` | `vendor/vouchers/:id`            | soft delete qua `deleted_at`, không xoá cứng                      |
| 6   | `POST`   | `vendor/vouchers/:id/activation` | bật — tách riêng khỏi `PATCH` theo rule 06 về endpoint trạng thái |
| 7   | `DELETE` | `vendor/vouchers/:id/activation` | tắt                                                               |

**Năm ràng buộc nghiệp vụ phải cưỡng chế ở tầng service, không chỉ ở Zod:**

1. `used_count` **không bao giờ** nhận từ client. Nó là hệ quả của việc đặt đơn, không phải đầu vào của form.
2. Voucher đã có `used_count > 0` thì không được sửa `discount_type`, `discount_value`, `max_discount_minor`, `min_order_value_minor` — đổi điều kiện giữa chừng là đổi cam kết với người đã nhận voucher. Chỉ `expires_at` (kéo dài), `usage_limit` (tăng) và `is_active` còn sửa được.
3. `usage_limit` mới không được nhỏ hơn `used_count` hiện tại.
4. `PERCENTAGE` thì `discount_value` phải trong `1..100`; `FIXED_AMOUNT` thì `discount_value` tính theo đơn vị minor và `max_discount_minor` phải là `null`. Check ở DB chỉ đảm bảo `> 0`, không đảm bảo trần 100.
5. Mã trùng trả `409`, không `500`. `uq_vendor_vouchers_vendor_code` là unique index có `WHERE deleted_at IS NULL`, nên một mã đã xoá mềm **được** dùng lại — hành vi này phải có test, vì nó dễ bị "sửa" nhầm thành lỗi.

**Trạng thái hiển thị là dẫn xuất, không phải cột.** Figma vẽ `Đang chạy`; schema không có cột status. Suy ở tầng mapper, không ở frontend, để cả web và mobile đọc cùng một định nghĩa: `SCHEDULED` khi `starts_at > now()`, `EXPIRED` khi `expires_at <= now()`, `EXHAUSTED` khi `usage_limit` khác null và `used_count >= usage_limit`, `PAUSED` khi `is_active = false`, còn lại `RUNNING`. Thứ tự kiểm là thứ tự liệt kê — một voucher vừa hết hạn vừa bị tắt hiển thị là `EXPIRED`.

**Frontend:** route `/vendor/promotions`, feature `apps/web/src/features/vendor-ops/`, một trang danh sách `DataTable` + `SidePanel` cho form tạo/sửa, giống khuôn `/vendor/products` đã dựng. Mọi trạng thái nằm trên search params (`?status=`, `?page=`, `?sort=`, `?voucher=<uuid>`) theo đúng lý do đã nêu ở `plan/02-vendor-catalog.md` §3.

### 4.2. Chăm sóc khách hàng — trả lời đánh giá

**Chặn bởi §2.2.** Không viết endpoint trước khi migration RLS của `products_reviews` merge.

**Figma vẽ gì.** Ba thẻ đếm: `32` Đánh giá sản phẩm, `2` Khiếu nại hỗ trợ, `1` Vé hoàn & RTO. Bản mobile là ba tab: `Đánh giá · 32`, `Khiếu nại · 2`, `Vé hoàn & RTO · 1`. Mỗi đánh giá có nhãn `Đã mua hàng` (khớp `is_verified_purchase`).

**Đợt này chỉ làm tab thứ nhất.** Hai tab còn lại đứng trên khiếu nại và hoàn hàng — cả hai đều tham chiếu đơn hàng (`DH-0921 (Từ chối nhận)`), mà `orders` chưa tồn tại. Chúng là nội dung của `plan/07` §3.

**Endpoint** — thêm vào `apps/api/src/modules/products/` (lane `vendor-catalog`), tái dùng `reviews.repository.ts` đã có:

| #   | Method   | Path                       | Ghi chú                                            |
| :-- | :------- | :------------------------- | :------------------------------------------------- |
| 1   | `GET`    | `vendor/reviews`           | lọc `rating`, `hasReply`, `productId`; phân trang  |
| 2   | `PUT`    | `vendor/reviews/:id/reply` | tạo hoặc sửa — một thao tác, idempotent, nên `PUT` |
| 3   | `DELETE` | `vendor/reviews/:id/reply` | gỡ trả lời; đặt cả hai cột về `null`               |

Gác bằng `can('manage', 'Product', { vendorId })` — đánh giá thuộc về sản phẩm, và quyền trên sản phẩm đã cấp cho cả ba vai ACTIVE (`ability.ts:79`). Trả lời khách là việc hằng ngày, nên `STAFF` phải làm được; đây là lý do nó **không** gác theo `update Vendor` như voucher.

**Ba ràng buộc ở tầng service:**

1. Câu `UPDATE` chỉ `SET vendor_reply`, `vendor_reply_at`, `updated_at`. Không bao giờ nhận một object rồi spread vào `set()` — RLS không chặn được việc đổi `rating`, và trigger ở §2.2 là lưới cuối chứ không phải lưới duy nhất.
2. `vendor_reply_at` do server đặt bằng `now()`, không nhận từ client.
3. Chỉ trả lời được đánh giá có `status = 'APPROVED'` và `deleted_at IS NULL`.

**Frontend:** route `/vendor/reviews`, cùng feature `vendor-ops`. Danh sách đánh giá, mỗi thẻ có khối trả lời mở tại chỗ. Thẻ đếm ở đầu trang hiển thị **một** số (Đánh giá) trong đợt này, không dựng sẵn hai thẻ rỗng — một con số `0` giả gây hiểu nhầm nặng hơn là không có thẻ.

### 4.3. Thông tin cửa hàng — hồ sơ tự quản

**Figma vẽ gì.** Tên `HTX Trà Suối Giàng`, huy hiệu `☆ OCOP 5 Sao`, trạng thái `Đang hoạt động` / `Đã xác minh`, nút `Thay logo`, và cặp nút `Hủy thay đổi` / `Xác thực & cập nhật`.

**Bề mặt hôm nay chỉ có admin.** `admin-vendors.controller.ts:62,75,88` có `PATCH :id/profile`, `PATCH :id/operation`, `PATCH :id/featured`. Không có endpoint nào để chính chủ nhiệm HTX sửa hồ sơ gian hàng mình.

**RLS đã sẵn sàng.** `0000_spicy_phalanx.sql:85-100` có nhánh `vendor`: `id = NULLIF(current_setting('app.vendor_id', true), '')::uuid`. Không cần migration.

**Endpoint** — trong `vendors` module:

| #   | Method  | Path             | Gác bằng                                    |
| :-- | :------ | :--------------- | :------------------------------------------ |
| 1   | `GET`   | `vendor/profile` | `can('read', 'Vendor', { id: vendorId })`   |
| 2   | `PATCH` | `vendor/profile` | `can('update', 'Vendor', { id: vendorId })` |

`GET` mở cho cả ba vai; `PATCH` chỉ `OWNER` và `ADMIN` theo `ability.ts:84-86`.

**Danh sách cột cho phép sửa là một allow-list tường minh, không phải phần bù của một deny-list.** Cho phép: `display_name`, `hotline`, `description`, `address_province`, `address_district`, `address_ward`, `address_detail`. Cấm tuyệt đối, kể cả khi client gửi lên: `slug` (đã là URL công khai, đổi là gãy mọi link đã chia sẻ), `name` và `tax_id` và `legal_representative_name` và `entity_type` (lấy từ hồ sơ pháp lý đã thẩm định, đổi phải đi qua quy trình xét duyệt), `operational_status` và `is_active` (quyền của sàn — `PATCH admin/vendors/:id/operation`), `is_featured` và `featured_sort_order` (quyền của sàn), bốn cột đếm `follower_count` / `chat_response_rate` / `farmer_count` / `total_sold_count` (dẫn xuất).

Cấm bằng cách **không khai** chúng trong Zod schema kèm `.strict()`, để một field lạ là `400` chứ không phải bị bỏ qua im lặng.

**Huy hiệu:** nhãn là **"Đang hoạt động"**, hiện khi `is_active = true AND operational_status = 'READY_FOR_SALE'` (DR-0024 Q23). Chuỗi "Đã xác minh" mà Figma vẽ không dùng ở đợt này.

**Không làm trong đợt này:** nút `Thay logo`, chặn bởi §2.3.

**Frontend:** route `/vendor/settings`, cùng feature `vendor-ops`. Một form, dùng `StickyFormBar` đã có trong `shared/ui` cho cặp nút `Hủy thay đổi` / `Lưu`, giống cách `/vendor/products` dùng cho `Lưu N thay đổi`.

### 4.4. Vá "Sản phẩm & Kho" cho khớp Figma

Màn hình đã chạy. Bốn chi tiết Figma vẽ mà bề mặt hiện tại chưa phủ:

**a. Sáu ô quy cách và kích thước — cột đã có, chỉ thiếu giao diện.** Figma có `Khối lượng tịnh`, `Khối lượng cả bao bì`, `Dài` × `Rộng` × `Cao` (đơn vị `g` và `cm` hiện trong text node), `Hạn sử dụng ... ngày kể từ NSX`. `plan/02-vendor-catalog.md` §2.3 xếp bộ cột này vào nợ của lane `contract` kèm câu hỏi Q13; **câu đó đã chốt và đã thi công**: [DR-0012](../docs/ai/decisions/0012-quyen-tren-san-pham-cua-gian-hang.md) Q13, migration `0019_slimy_clea.sql`, và `product-variants.ts:78-90` nay có đủ `net_weight_grams`, `gross_weight_grams`, `length_cm`, `width_cm`, `height_cm`, `shelf_life_days`, `packaging_spec` kèm CHECK (trong đó `ck_product_variants_gross_weight_grams` cưỡng chế khối lượng cả bao bì không nhẹ hơn khối lượng tịnh).

Nên phần việc còn lại thuần giao diện: thêm sáu ô vào `product-form-panel.tsx` và cột tương ứng vào DTO biến thể nếu chúng chưa đi qua. **Làm được ngay trong đợt này, không chờ ai.**

**b. Nút `Nhập file` — không vào đợt này.** DR-0024 Q24 chốt cả việc hoãn lẫn hình dạng khi làm: CSV `UTF-8` có dòng tiêu đề, khoá là `sku`, chỉ cập nhật `stock_quantity` và `price_minor` của biến thể đã tồn tại (không tạo sản phẩm hay biến thể mới), tối đa 1.000 dòng một tệp, bắt buộc có bản xem trước, và một dòng sai thì từ chối cả tệp kèm số dòng. Đợt này **không vẽ nút** — một nút bấm vào không có gì tệ hơn là không có nút.

**c. Bật/tắt bán hàng loạt.** Figma vẽ trạng thái `Đang bán` / `Đang tắt` trên từng dòng và nhiều dòng cùng lúc. Endpoint đơn lẻ đã có: `DELETE vendor/products/:id/publication` (`vendor-products.controller.ts:183`). Phần thiếu là thao tác theo lô ở tầng giao diện.

**Không thêm endpoint batch.** DR-0012 Q14 đã chốt hình dạng này cho đúng tình huống đó: n request song song, mỗi mục một request, không có endpoint batch ở v1 — lý do ghi trong DR là lỗi một dòng không được kéo cả lô xuống, và một endpoint batch buộc phải thiết kế hình dạng lỗi theo từng phần tử. `useSaveStockBatch` đã có là khuôn client gom thay đổi rồi bắn n request; mở rộng nó cho công tắc bán/tắt, không đổi mô hình.

**d. `Lưu bản nháp` tách khỏi `Gửi duyệt`.** Đã có `POST vendor/products/:id/submission` (`vendor-products.controller.ts:172`) và `PATCH vendor/products/:id`. Phần thiếu chỉ là hai nút riêng ở tầng giao diện thay vì một nút lưu.

**Kết luận mục 4.4: đợt này làm (a), (c) và (d). Chỉ (b) chờ một quyết định.**

---

## 5. Thứ tự thi công

```
contract: migration RLS products_reviews ──┐
                                           │
vendor-ops: 4.1 vouchers ──────────────────┼──→ vendor-ops: 4.2 trả lời đánh giá
vendor-ops: 4.3 hồ sơ cửa hàng             │
vendor-catalog: 4.4c + 4.4d ───────────────┘
```

4.1, 4.3 và 4.4 không phụ thuộc gì cả, chạy song song được ngay. 4.2 chờ đúng một migration.

Thứ tự merge: `contract` trước (như mọi khi, orchestration §5), rồi `vendor-catalog` (đã có lane, thay đổi nhỏ), rồi `vendor-ops`. Sau mỗi merge: `git rebase origin/feat/vendor-implement` → `pnpm --filter @repo/shared-types build` → `just typecheck`.

---

## 6. Route và sidebar

Ba route mới. Cả ba đều thuộc `router.tsx` và `nav.ts` — file của lane `ui-foundation`, nên lane `vendor-ops` **viết đặc tả vào `LANES.md` cột `Chặn bởi` và chờ**, không tự sửa.

| Route                | Màn hình            | `labelKey`         | Nhãn vi             | `can`              |
| :------------------- | :------------------ | :----------------- | :------------------ | :----------------- |
| `/vendor/promotions` | Thiết lập ưu đãi    | `vendorPromotions` | Ưu đãi              | `update` `Vendor`  |
| `/vendor/reviews`    | Chăm sóc khách hàng | `vendorReviews`    | Chăm sóc khách hàng | `manage` `Product` |
| `/vendor/settings`   | Thông tin cửa hàng  | `vendorSettings`   | Thông tin cửa hàng  | `read` `Vendor`    |

Cả ba đặt `requiresActiveVendor: true`, `group: 'vendor'`, `inSidebar: true`. Lưu ý `apps/web/test/nav-registry.test.tsx` khẳng định mọi entry `inSidebar: true` phải có route đăng ký — thêm nhãn vào `nav.json` của **cả hai** locale `vi` và `en` trong cùng một commit, nếu không là gãy kiểm tra parity i18n.

---

## 7. Test

Mỗi lane viết test của mình (rule 12 §I.1).

**Backend, integration, chạm DB thật:**

- Voucher của HTX A không đọc được từ ngữ cảnh vendor của HTX B. Đây là test giá trị nhất của cả đợt; nó chứng minh RLS, không chứng minh mệnh đề `WHERE`.
- Sửa `discount_value` của voucher có `used_count > 0` trả `409`.
- `usage_limit` nhỏ hơn `used_count` trả `422`.
- Tạo voucher trùng mã trả `409`; tạo lại mã đã xoá mềm thành công.
- `PERCENTAGE` với `discount_value = 150` trả `422`.
- `PATCH vendor/profile` gửi kèm `slug` trả `400`, và `slug` trong DB không đổi — hai khẳng định, không một.
- `PATCH vendor/profile` từ ngữ cảnh `STAFF` trả `403`; `GET` thì `200`.
- Trả lời một đánh giá thuộc sản phẩm của HTX khác trả `404`, không `403` — đừng để mã lỗi tiết lộ rằng bản ghi tồn tại.
- Sau khi trả lời, `rating` và `content` của bản ghi không đổi.

**Frontend, component:**

- Suy trạng thái voucher: năm nhánh, cộng một ca vừa hết hạn vừa bị tắt để khoá thứ tự kiểm.
- Form voucher ở chế độ sửa, với `used_count > 0`, vô hiệu đúng bốn ô và giữ ba ô còn lại mở.
- Form hồ sơ: nút lưu tắt khi chưa có thay đổi, bật sau một ký tự.

**Không viết E2E trong đợt này.** Năm kịch bản smoke thuộc lane `qa` (orchestration §3).

---

## 8. Năm câu đã chốt

Cả năm đã chốt ngày 2026-10-22 bằng [DR-0024](../docs/ai/decisions/0024-be-mat-tu-phuc-vu-cua-gian-hang.md), theo thẩm quyền người chủ phiên giao. Mã chính thức ở `docs/ai/LANES.md` §3 là **Q21–Q25**; dùng mã đó khi ghi `TODO(<mã>)` trong code. Không mở lại — lý do và phương án đã loại nằm trong DR.

**Q21 — Voucher là quyền của `OWNER` và `ADMIN`.** Bảy endpoint `vendor/vouchers*` ở §4.1 gác bằng `can('update', 'Vendor', { id: vendorId })`. Không thêm subject `Voucher` vào `SubjectShapes`, nên lane này **không** chạm `packages/shared-types/**` và không phải xếp hàng sau `contract`. `STAFF` vẫn đọc được danh sách voucher qua `can('read', 'Vendor')`, vì họ phải trả lời khách hỏi về mã giảm giá.

**Q22 — Không có cột nguồn tài trợ.** Dòng `Tự tài trợ (HTX)` là một chuỗi cố định trong `vendorOps.json`, không phải giá trị đọc từ DB.

**Q23 — Huy hiệu ở §4.3 nói trạng thái hoạt động, nhãn "Đang hoạt động".** Hiện khi `is_active = true AND operational_status = 'READY_FOR_SALE'`. Chuỗi "Đã xác minh" mà Figma vẽ **không** dùng ở đợt này; nó để dành cho gian hàng có chứng nhận ATTP còn hiệu lực (`plan/07` §3). Trước khi bảng đó tồn tại, màn hình không vẽ huy hiệu "Đã xác minh" nào.

**Q24 — `Nhập file` không vào đợt bốn**, và hình dạng khi làm đã chốt sẵn: CSV `UTF-8` có dòng tiêu đề, khoá là `sku`, chỉ cập nhật `stock_quantity` và `price_minor` của biến thể đã tồn tại, tối đa 1.000 dòng, bắt buộc có bản xem trước, và **một dòng sai thì từ chối cả tệp**. Không vẽ nút trong đợt này.

**Q25 — Sao OCOP ở cấp gian hàng là truy vấn dẫn xuất.** `MAX(star_rating)` trên `product_certifications` của gian hàng, lọc `status = 'VERIFIED' AND is_current AND deleted_at IS NULL AND expires_at > now()`, chỉ tính chứng nhận của sản phẩm đang `PUBLISHED`. Không có sản phẩm nào đạt thì **không vẽ huy hiệu**, không vẽ `0 sao`. Không thêm cột nào cho nó, ở bảng nào.

---

## 9. Định nghĩa hoàn thành

- `just verify` xanh, trong đó `node scripts/check-ui-conventions.mjs` giữ **0 vi phạm** (`LANES.md` §1).
- `just test` không giảm số test xanh.
- i18n parity `vi`/`en` tuyệt đối, kể cả namespace `vendorOps.json` mới và các khoá thêm vào `nav.json`.
- `packages/api-contract/openapi.json` sinh lại sau khi thêm endpoint, và `just contract` xanh.
- §8 không còn câu mở: cả năm đã chốt ở DR-0024. Việc còn lại là thi công đúng như DR, không diễn giải lại.
