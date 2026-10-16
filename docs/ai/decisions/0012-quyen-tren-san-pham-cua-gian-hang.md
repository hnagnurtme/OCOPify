---
id: DR-0012
title: Gian hàng tạo và gửi duyệt sản phẩm, sàn xuất bản; RLS `vendor` cho bốn bảng sản phẩm cộng trigger khoá `status`
status: Đã chốt
date: 2026-10-17
lane: vendor-catalog + contract
author: Solution Architecture / Opus 5
scope: apps/api/drizzle/0019_*, apps/api/src/modules/products/**, apps/web/src/features/vendor-catalog/**, packages/shared-types/src/domain/**, plan/02-vendor-catalog.md §14
---

## Bối cảnh

Pha A của lane `vendor-catalog` ([`plan/02-vendor-catalog.md`](../../../plan/02-vendor-catalog.md)) kết thúc
với mười câu hỏi rule 12 §D2 (Q7–Q16) và một blocker đo được: bốn bảng sản phẩm
(`products`, `product_variants`, `product_images`, `product_certifications`) **không có nhánh RLS
`vendor`**. `apps/api/drizzle/0004_classy_spiral.sql:167-226` chỉ có nhánh `admin`;
`0006_storefront_access.sql:65-86` thêm nhánh `public` và **chỉ sửa `USING`**, không sửa
`WITH CHECK`. Một transaction mở bằng `runInVendorContext` vì thế đọc 0 dòng và bị từ chối mọi
lần ghi. `runInVendorContext` hiện không có call site nào trong `apps/api/src`.

Người chủ phiên đã giao toàn quyền quyết định và yêu cầu không hỏi lại. DR này vì vậy `Đã chốt`.

## Quyết định

**Quyền trên sản phẩm chia theo đúng vai của RACI: gian hàng tạo và gửi duyệt, sàn xuất bản.**

| Mã  | Câu hỏi                  | Chốt                                                                                                                                                                                                                 |
| :-- | :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q7  | Ai xuất bản              | Gian hàng `DRAFT → PENDING_REVIEW` qua `POST /vendor/products/:id/submission`; sàn `PENDING_REVIEW → PUBLISHED` qua endpoint admin đã có. Gian hàng không gọi `publishProduct`                                       |
| Q8  | Gian hàng bị khoá        | **Không** đổi `products.status`. Khoá ở `vendors.operational_status = 'OFFLINE'`; storefront tự rụng qua `catalog_product_is_public`. Không thêm `SUSPENDED` ở v1                                                    |
| Q9  | Sửa khi `PUBLISHED`      | Hai nhóm. Sửa trực tiếp: `summary`, `description`, `priceMinor`, `stockQuantity`, `isActive` của biến thể. Phải gỡ bán và duyệt lại: `name`, `slug`, `categoryId`, `originProvinceId`, quy cách, liên kết chứng nhận |
| Q10 | Gian hàng archive        | Được với `DRAFT` và `PENDING_REVIEW`. **Không** với `PUBLISHED` — phải `Tạm ẩn` trước. Kiểm "còn đơn chưa kết thúc" **hoãn** (module `orders` ngoài lane), ghi nợ                                                    |
| Q11 | Ai tạo chứng nhận        | Gian hàng khai (`status = 'PENDING'`, `isCurrent = false`); sàn xác thực. Chỉ sàn đặt `isCurrent = true`                                                                                                             |
| Q12 | Chặn vendor đổi `status` | `WITH CHECK` nhánh `vendor` chỉ kiểm `vendor_id`; khoá `status`/`published_at` bằng **trigger `BEFORE UPDATE`**, cho đúng một chuyển `DRAFT → PENDING_REVIEW`                                                        |
| Q13 | Bảy cột quy cách         | **Vào v1**, trên `product_variants`: `net_weight_grams`, `gross_weight_grams`, `length_cm`, `width_cm`, `height_cm`, `shelf_life_days`, `packaging_spec`, nullable + CHECK dương                                     |
| Q14 | Lưu lô tồn kho           | n request song song, mỗi biến thể một `PATCH`. Không có endpoint batch ở v1                                                                                                                                          |
| Q15 | `lib/i18n/index.ts`      | Lane này được ghi **đúng bốn dòng** (hai `import`, hai dòng `resources`). Ghi vào `LANES.md` §4e                                                                                                                     |
| Q16 | Test đặt đâu             | `apps/api/src/modules/products/__tests__/**` và `apps/web/test/vendor-catalog*.test.tsx`. Không chạm file test đã có                                                                                                 |

**Migration `0019` (lane `contract`), một lần, bốn phần:**

1. Nhánh `vendor` vào `USING` **và** `WITH CHECK` của bốn policy sản phẩm, theo khuôn
   `0017_vendor_scoped_rls.sql`. `products`, `product_variants` và `product_certifications` so
   `vendor_id` trực tiếp; `product_images` dẫn xuất qua `EXISTS` trên `product_id`. Nhánh `vendor`
   của `USING` **không** lọc theo `status` — gian hàng phải đọc được bản nháp của chính mình.
2. `PENDING_REVIEW` vào `ck_products_status`, và `PRODUCT_STATUSES` xuất từ
   `packages/shared-types/src/domain/enums.ts`.
3. Trigger `trg_products_vendor_status_guard` `BEFORE UPDATE`: khi
   `current_setting('app.access_mode', true) = 'vendor'`, từ chối mọi thay đổi `status` và
   `published_at`, trừ đúng `OLD.status = 'DRAFT' AND NEW.status = 'PENDING_REVIEW'`.
4. Bảy cột quy cách trên `product_variants`, nullable, CHECK `> 0` cho sáu cột số.

Upload ảnh sản phẩm **không** thuộc phạm vi pha B: module `media` không thuộc lane nào
(`docs/ai/00-orchestration.md` §2) và `media_assets_access_policy` chỉ có nhánh `admin` và
`public`. Endpoint `PUT /vendor/products/:id/images` khai trong plan §6 nhưng **không bật**.

## Vì sao

Q7 không phải lựa chọn thiết kế mà là nghiệp vụ đã viết ba lần: Functional Spec 2.1 gạch 4
("phải qua kiểm duyệt nội dung của quản trị sàn trước khi hiển thị công khai"), RACI dòng
`Đăng bán Nông sản Khô` (HTX "Tạo & Quản lý", Platform Admin "Kiểm duyệt nội dung"), và IA Cụm 3
màn 3 `Kiểm duyệt Sản phẩm`. Không có `PENDING_REVIEW` thì cái bấm `Gửi duyệt` không có chỗ lưu.

Q12 bằng trigger chứ không bằng policy vì một `WITH CHECK` chỉ thấy dòng **sau** khi sửa: nó không
phân biệt được "status vẫn như cũ" với "status vừa bị đổi". Trigger thấy cả `OLD` và `NEW`, nên nó
là nơi duy nhất diễn đạt được đúng luật. Và nó nằm ở DB chứ không ở service vì một lane sau viết
một đường ghi mới sẽ không biết luật này tồn tại.

Q13 vào v1 vì US-2.1 ghi điều kiện nghiệm thu "Yêu cầu nhập Trọng lượng và Kích thước bao bì", và
Figma `497:41555` có đủ sáu ô. Dựng màn tạo sản phẩm mà thiếu chúng là dựng một màn không nghiệm
thu được, rồi phải mở lại cả form, cả DTO và cả `openapi.json` ở lần sau.

Q8 giữ `OFFLINE` thay vì thêm `SUSPENDED`: `catalog_product_is_public`
(`0006_storefront_access.sql:45-46`) đã đòi `v.is_active AND v.operational_status = 'READY_FOR_SALE'`,
nên khoá ở cấp gian hàng làm hàng rụng khỏi storefront mà không chạm một dòng `products` nào — và
gỡ khoá là hàng trở lại, không phải xuất bản lại từng sản phẩm. Phân biệt "tự tắt" với "bị phạt"
là một giá trị enum mới, tức một migration cho một nhu cầu chưa ai nêu; ghi nợ ở `LANES.md` §4m.

Q10 hoãn kiểm "còn đơn chưa kết thúc" vì nó đọc bảng của module `orders`, ngoài cột `Sở hữu` của
lane. Phần chặn `PUBLISHED` đủ để không ai archive được hàng đang bán.

## Phương án đã loại và vì sao

| Phương án                                                       | Vì sao loại                                                                                                          |
| :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| Gian hàng tự `PUBLISHED`                                        | Trái Functional Spec 2.1 gạch 4, RACI và IA Cụm 3 màn 3 — cả ba nói sàn kiểm duyệt trước khi công khai               |
| Khoá gian hàng bằng cách đổi `status` hàng loạt sang `ARCHIVED` | `archiveProduct` đặt luôn `deleted_at` (`products.repository.ts:248-257`): không có đường về sau 7 ngày              |
| Chặn vendor đổi `status` bằng `WITH CHECK`                      | `WITH CHECK` chỉ thấy dòng sau sửa, không so được với `OLD`                                                          |
| Chặn ở service thay vì trigger                                  | Đường ghi thứ hai viết sau sẽ không biết luật; RLS và trigger là tầng duy nhất mọi câu `UPDATE` đều đi qua           |
| Hoãn bảy cột quy cách sang lane sau                             | US-2.1 không nghiệm thu được, và phải mở lại form + DTO + `openapi.json` lần nữa                                     |
| Endpoint batch cho tồn kho                                      | Phải thiết kế hình dạng lỗi theo từng phần tử cho một tình huống mà Figma nói điển hình là 2 dòng (`Lưu 2 thay đổi`) |
| Mở `media` cho gian hàng trong lane này                         | `media` không thuộc lane nào; mở policy `media_assets_access_policy` là quyết định của một lane chưa tồn tại         |
| Hàng tươi sống và chuỗi lạnh 2–8°C như Figma vẽ                 | Functional Spec mục 3 nguyên tắc 1 chặn hàng tươi sống khỏi MVP. Spec thắng Figma (rule 12 §B4)                      |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/drizzle/0019_*` (lane `contract`),
  `apps/api/src/core/database/schema/products.ts` + `product-variants.ts`,
  `packages/shared-types/src/domain/enums.ts`,
  `apps/api/src/modules/products/**` (controller vendor mới, service, repository, DTO, openapi),
  `apps/web/src/features/vendor-catalog/**` (mới),
  `apps/web/src/lib/i18n/locales/{vi,en}/vendorCatalog.json` (mới),
  `apps/web/src/lib/i18n/index.ts` (bốn dòng), `apps/web/src/app/router.tsx` (một dòng `element`).
- Blast radius: `ProductsService` có 15 endpoint admin đang dùng; service vendor **không** sửa
  hàm admin nào, nó thêm hàm mới chạy qua `runInVendorContext`. `ProductPublicationService`
  không đổi — bảy điều kiện xuất bản giữ nguyên và vẫn chỉ sàn gọi.
- Có đổi hợp đồng API / schema không: **có** — migration `0019`, bảy cột mới, một trạng thái mới,
  một trigger, và một controller mới. `just contract` chạy lại. Thẩm quyền chốt: người chủ phiên
  đã giao, xem mục Bối cảnh.

## Lệch Figma (nếu có)

| Figma                                          | Dùng thay                                     | Vì sao                                                                  |
| :--------------------------------------------- | :-------------------------------------------- | :---------------------------------------------------------------------- |
| Hàng tươi sống, chuỗi lạnh 2–8°C               | Chỉ nông sản khô                              | Functional Spec mục 3 nguyên tắc 1 chặn tươi sống khỏi MVP              |
| Nút `Lưu 2 thay đổi` (gợi ý một request batch) | n request song song, mỗi biến thể một `PATCH` | Lỗi một dòng không kéo cả lô; không phải thiết kế lỗi theo từng phần tử |
| Ô upload ảnh trên form tạo sản phẩm            | Khu vực ảnh chỉ đọc, kèm một dòng giải thích  | `media` là bề mặt admin-only, không thuộc lane nào                      |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào
- [x] `plan/02-vendor-catalog.md` — §14 trỏ về DR này
- [x] `docs/ai/LANES.md` — §3 Q7–Q16, §4m nợ `SUSPENDED` và nợ kiểm đơn chưa kết thúc
- [x] `docs/ai/03-figma-ui-workflow.md` — bổ sung section `Vendor` `61:4211` vào bảng node
