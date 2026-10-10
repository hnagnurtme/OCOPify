---
title: Đặc tả Backend HomePage OCOPify
description: Contract, mô hình dữ liệu và quy tắc nghiệp vụ cho backend HomePage
status: agreed
updated: 2026-10-09
owner: OCOPify
---

# Đặc tả Backend HomePage OCOPify

> Tài liệu này mô tả contract mục tiêu. Endpoint, schema và hành vi được ghi
> dưới đây chưa được coi là đã triển khai cho đến khi hoàn thành phase tương ứng.
> OpenAPI chính thức được sinh từ backend bằng `just contract`.
> Phase 0 đã chốt baseline backend ngày 2026-10-06; chưa xác nhận frontend tích hợp hoặc backend đã chạy.

## 1. Nguồn tham chiếu

- [Lộ trình triển khai](./homepage-backend-plan.md).
- [Quy chuẩn backend](../rules/02-backend-nestjs.md).
- [Quy chuẩn database](../rules/03-database-drizzle.md).
- [Quy chuẩn API](../rules/06-api-design.md).
- [Quy chuẩn bảo mật](../rules/07-security.md).
- [Quy chuẩn kiểm thử](../rules/08-testing.md).
- [HomePage Figma](https://www.figma.com/design/sLdzayGzNkNAJdylyXy7o6/OCOPify?node-id=2-2).
- [Design System](https://www.figma.com/design/sLdzayGzNkNAJdylyXy7o6/OCOPify?node-id=61-4207).

Quy chuẩn và ADR của OCOPify được ưu tiên khi tham khảo repo boilerplate.

## 2. Phạm vi

### Triển khai trong đợt này

- API quản trị nhập và xuất bản dữ liệu HomePage.
- Catalog sản phẩm, biến thể, ảnh và chứng nhận OCOP.
- Hồ sơ vendor công khai và tuyển chọn vendor nổi bật.
- Flash sale theo lịch và giá ưu đãi thật.
- Banner và câu chuyện.
- Phiên khách vãng lai.
- Ghi nhận hành vi và cá nhân hóa cho user/visitor.
- Generated OpenAPI contract phục vụ frontend.

### Chưa triển khai

- Cart, orders, payments, reviews và shipping.
- Giữ hàng, quota bán và giữ giá khi checkout.
- Vendor tự phục vụ toàn bộ nghiệp vụ quản lý catalog.
- Bảng xếp hạng quốc gia.
- Cá nhân hóa bằng AI Worker hoặc LLM.

### Dữ liệu chưa có nguồn nghiệp vụ

- `soldCount = 0`.
- `ratingAverage = null`.
- `ratingCount = 0`.
- Không trả cam kết giao 24 giờ.
- Không cho admin tự nhập doanh số hoặc rating.

Không sử dụng số liệu mẫu trên Figma như dữ liệu thực tế.

## 3. Decision log

Các quyết định sau đã được người dùng xác nhận:

| Mã  | Quyết định                                                            |
| :-- | :-------------------------------------------------------------------- |
| D01 | Mỗi sản phẩm có một danh mục chính                                    |
| D02 | Product card hiển thị giá biến thể mặc định                           |
| D03 | HomePage có một chiến dịch flash sale hiện hành tại một thời điểm     |
| D04 | Flash sale sử dụng một countdown chung                                |
| D05 | Nội dung biên tập dùng tiếng Việt trong đợt đầu                       |
| D06 | Story dùng Markdown, không HTML thô                                   |
| D07 | Phiên khách có thời hạn 30 ngày                                       |
| D08 | Lịch sử hành vi được lưu tối đa 90 ngày                               |
| D09 | Snapshot gợi ý có thời hạn 5 phút                                     |
| D10 | Có API quản trị ngay trong đợt đầu                                    |
| D11 | Cá nhân hóa cho cả khách vãng lai và người đăng nhập                  |
| D12 | Ra HomePage trước, chưa dựng các module giao dịch                     |
| D13 | Tách sao chứng nhận OCOP, điểm đánh giá khách hàng và số lượng đã bán |

Các thời hạn phải được quản lý bằng cấu hình/constants có tên.
Không rải magic number trong code.

## 4. Module ownership

| Module            | Sở hữu                                           |
| :---------------- | :----------------------------------------------- |
| catalog           | Categories, regions, provinces                   |
| vendors           | Hồ sơ công khai và operational status của vendor |
| products          | Products, variants, images, certifications       |
| promotions        | Flash sales và sản phẩm tham gia                 |
| content           | Banners và stories                               |
| media             | Metadata và vòng đời tài nguyên                  |
| browsing-sessions | Phiên khách vãng lai                             |
| recommendations   | Interactions và thuật toán xếp hạng              |

Quy tắc:

- Module giao tiếp qua service public tại `index.ts`.
- Repository không được export xuyên module.
- Không tạo phụ thuộc vòng.
- Không tạo bảng JSON chứa toàn bộ HomePage.
- Chưa cần endpoint tổng hợp `/homepage`.

Chiều gọi service chính:

- Promotions → Products.
- Recommendations → Products và BrowsingSessions.
- Vendors → Products khi lấy số lượng sản phẩm.
- Content → Media và service cần thiết để xác minh CTA.

Products không gọi ngược Promotions hoặc Vendors service.

## 5. Quy ước contract

| Nội dung                    | Quy ước                                     |
| :-------------------------- | :------------------------------------------ |
| Prefix                      | `/api/v1`                                   |
| ID                          | UUID string                                 |
| Admin detail                | Tra cứu bằng ID                             |
| Public detail               | Tra cứu bằng slug                           |
| Tên field                   | camelCase                                   |
| Thời gian                   | ISO 8601 có timezone, ưu tiên UTC           |
| Tiền                        | Số nguyên minor units + currencyCode        |
| Currency đợt đầu            | VND                                         |
| Response detail             | `{ data: object }`                          |
| Response list               | `{ data: [], meta: ... }` nếu có phân trang |
| Empty list                  | `data: []`                                  |
| Không có campaign hiện hành | `data: null`                                |
| Nullable response field     | Có field và trả null                        |
| Request field không hợp lệ  | Từ chối bằng Zod strict                     |
| Error                       | RFC 9457                                    |
| UI text cố định             | i18n frontend                               |
| Nội dung biên tập           | Backend                                     |

### 5.1. Tiền

- DB dùng bigint, không float/numeric.
- JSON dùng integer trong phạm vi Number.MAX_SAFE_INTEGER.
- Validate trước khi chuyển bigint thành number.
- Product variant được bán công khai có giá lớn hơn 0.
- Giá flash sale lớn hơn 0 và nhỏ hơn giá thường.
- Không trả chuỗi đã định dạng như `176.000đ`.

### 5.2. Slug

- Chữ thường, chữ số và dấu gạch ngang.
- Unique theo loại resource.
- Giữ ổn định sau lần publish đầu tiên.
- Đổi slug sau publish cần thiết kế redirect riêng.

### 5.3. PATCH

- Không gửi field: giữ nguyên.
- Gửi null: chỉ được xóa field nullable.
- Không PATCH publication/verification status trực tiếp.
- Validate trạng thái cuối cùng sau khi ghép với dữ liệu hiện tại.

### 5.4. Pagination

- page mặc định 1, tối thiểu 1.
- limit mặc định 20, tối thiểu 1, tối đa 100.
- total là tổng sau bộ lọc của endpoint.
- totalPages = ceil(total / limit), bằng 0 khi total bằng 0.
- Vượt trang cuối trả data rỗng.
- Sort có ID làm tiêu chí phụ ổn định.

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

## 6. Response schemas dùng chung

Các schema này được triển khai tại backend rồi sinh sang api-contract.
Frontend không tự viết bản sao interface.

### PublicImage

| Field   | Type    |
| :------ | :------ |
| url     | string  |
| altText | string  |
| width   | integer |
| height  | integer |

Chỉ chứa URL ảnh công khai.
Không chứa storageKey hoặc URL tài liệu pháp lý riêng tư.

### LocationSummary

| Field        | Type   |
| :----------- | :----- |
| provinceCode | string |
| provinceName | string |
| regionCode   | string |
| regionName   | string |

Nguồn gốc sản phẩm không được suy ra tự động từ địa chỉ vendor.

### VendorSummary

| Field       | Type   |
| :---------- | :----- |
| id          | UUID   |
| slug        | string |
| displayName | string |

### ProductCard

| Field              | Type             |
| :----------------- | :--------------- |
| id                 | UUID             |
| slug               | string           |
| name               | string           |
| summary            | string           |
| thumbnail          | PublicImage      |
| origin             | LocationSummary  |
| vendor             | VendorSummary    |
| ocopStarRating     | 3 hoặc 4 hoặc 5  |
| defaultVariantId   | UUID             |
| defaultVariantName | string           |
| priceMinor         | integer          |
| currencyCode       | VND              |
| soldCount          | integer          |
| ratingAverage      | number hoặc null |
| ratingCount        | integer          |

- Giá thuộc defaultVariantId.
- ocopStarRating lấy từ chứng nhận hiện hành.
- ratingAverage là đánh giá khách hàng, không phải hạng OCOP.
- Dùng cùng schema cho gợi ý và sản phẩm 5 sao tiêu biểu.

### Ý nghĩa sao OCOP, đánh giá và đã bán — contract đã chốt

| Field          | Ý nghĩa                                                                                                | Nguồn có thẩm quyền                                 | Đợt HomePage đầu         |
| :------------- | :----------------------------------------------------------------------------------------------------- | :-------------------------------------------------- | :----------------------- |
| ocopStarRating | Hạng chứng nhận OCOP: 3, 4 hoặc 5                                                                      | product_certifications, VERIFIED/current và còn hạn | Hạng thật của chứng nhận |
| ratingAverage  | Điểm đánh giá khách hàng trên thang 1–5, làm tròn một chữ số thập phân                                 | Module reviews khi triển khai                       | null                     |
| ratingCount    | Số đánh giá hợp lệ được đưa vào trung bình                                                             | Module reviews khi triển khai                       | 0                        |
| soldCount      | Tổng số đơn vị bán của tất cả biến thể thuộc sản phẩm; không phải số đơn hàng, lượt xem hoặc lượt nhấp | Module orders khi triển khai                        | 0                        |

- Không có đánh giá: ratingAverage=null và ratingCount=0; không trả 0 sao.
- Không lấy sao OCOP làm điểm đánh giá và không suy ngược hạng OCOP từ review.
- Không thêm ba cột thống kê vào products chỉ để admin nhập số liệu. Mapper trả baseline 0/null/0 cho đến khi module nguồn có dữ liệu thật.
- Khi tích hợp orders, quy tắc giao dịch đủ điều kiện, hoàn trả và điều chỉnh soldCount phải được đặc tả trong module đó trước khi chuyển nguồn. Không đếm đơn mới tạo/chưa thanh toán.
- soldCount/ratingCount là integer không âm trong giới hạn JSON an toàn.
- Bộ lọc ocopStarRating=5 chọn chứng nhận OCOP 5 sao; không có nghĩa khách đánh giá 5/5.
- FlashSaleProductCard.product cũng có bốn field này; soldCount là tổng của sản phẩm, không phải số bán riêng trong chiến dịch. Chưa trả tiến độ bán flash sale.
- Frontend phân biệt nhãn “OCOP 5 sao”, “4,8/5 (120 đánh giá)” và “Đã bán 320”; các số khác 0 ở đây chỉ minh họa ý nghĩa, không dùng làm dữ liệu khởi tạo.

### VendorCard

| Field                 | Type             |
| :-------------------- | :--------------- |
| id                    | UUID             |
| slug                  | string           |
| displayName           | string           |
| description           | string           |
| logo                  | PublicImage      |
| cover                 | PublicImage      |
| location              | LocationSummary  |
| publishedProductCount | integer          |
| fiveStarProductCount  | integer          |
| ratingAverage         | number hoặc null |
| ratingCount           | integer          |

Product counts lấy từ catalog công khai hợp lệ.
Không đếm sản phẩm khai báo onboarding hoặc draft.

### StoryCard

| Field              | Type                      |
| :----------------- | :------------------------ |
| id                 | UUID                      |
| slug               | string                    |
| title              | string                    |
| excerpt            | string                    |
| cover              | PublicImage               |
| readingTimeMinutes | integer                   |
| publishedAt        | datetime                  |
| vendor             | VendorSummary hoặc null   |
| location           | LocationSummary hoặc null |

StoryDetail bổ sung:

- body: string.
- bodyFormat: MARKDOWN.

### Banner

| Field        | Type                   |
| :----------- | :--------------------- |
| id           | UUID                   |
| title        | string                 |
| description  | string                 |
| desktopImage | PublicImage            |
| mobileImage  | PublicImage hoặc null  |
| cta          | BannerTarget hoặc null |
| sortOrder    | integer                |

Nếu mobileImage null, frontend dùng desktopImage.

BannerTarget là discriminated union theo loại đích:

- PRODUCT: productSlug.
- VENDOR: vendorSlug.
- STORY: storySlug.
- CATEGORY: categorySlug.
- CATALOG: các bộ lọc đã whitelist.
- INFORMATION_PAGE: chưa bật ở đợt đầu; chỉ bổ sung sau khi chốt mã trang với frontend.

Không chấp nhận URL/scheme tùy ý.
Không nhận INFORMATION_PAGE trong DTO đầu tiên. BannerTarget gồm type, label và payload theo loại đích; CATALOG chỉ nhận categorySlug, regionCode, provinceCode, ocopStarRating, isFeatured. Các field lọc đều optional và được validate như product query.

### CategorySummary, RegionSummary và ProvinceSummary

- CategorySummary: id (UUID), slug, name, parentId (UUID|null), image (PublicImage|null), sortOrder (integer).
- Category trả danh sách phẳng, chỉ các node active/chưa xóa có chuỗi tổ tiên hợp lệ; frontend dựng cây.
- RegionSummary: code, slug, name (string), sortOrder (integer).
- ProvinceSummary: code, name, regionCode (string). Mã địa danh là string để không mất số 0 đầu.
- Địa danh lấy từ bộ dữ liệu tham chiếu được quản lý/version hóa khi triển khai catalog, không suy từ số tỉnh trên Figma và không hardcode trong DTO.

### ProductDetail và VendorDetail

- ProductDetail mở rộng ProductCard: description (string), category (CategorySummary), images (PublicImage[]), variants (ProductVariantSummary[]), certification (PublicCertification).
- ProductVariantSummary: id (UUID), sku, name (string), priceMinor (integer), currencyCode (VND), isDefault (boolean). Chỉ trả biến thể active/chưa xóa, có giá hợp lệ.
- PublicCertification: starRating (3|4|5), certificateNumber, issuingAuthority (string), issuedAt, expiresAt (datetime). Đây là thông tin quyết định công nhận; không kèm file scan, storage key hoặc danh tính người duyệt.
- VendorDetail dùng các field VendorCard trong đợt đầu; danh sách sản phẩm lấy qua endpoint riêng.

## 7. API công khai

Các route bên dưới có prefix `/api/v1`.

| Endpoint                         | Response                            |
| :------------------------------- | :---------------------------------- |
| GET /categories                  | CategorySummary[]                   |
| GET /regions                     | RegionSummary[]                     |
| GET /provinces?regionCode=...    | ProvinceSummary[]                   |
| GET /banners?placement=HOME_HERO | Banner[]                            |
| GET /products                    | ProductCard[] + pagination          |
| GET /products/:slug              | ProductDetail                       |
| GET /vendors                     | VendorCard[] + pagination           |
| GET /vendors/:slug               | VendorDetail                        |
| GET /vendors/:slug/products      | ProductCard[] + pagination          |
| GET /stories                     | StoryCard[] + pagination            |
| GET /stories/:slug               | StoryDetail                         |
| GET /flash-sales/current         | FlashSaleSummary hoặc null          |
| GET /flash-sales/:id/products    | FlashSaleProductCard[] + pagination |
| GET /recommendations/products    | ProductCard[] + recommendation meta |

### Product query

- page, limit.
- search.
- categorySlug.
- regionCode.
- provinceCode.
- ocopStarRating.
- isFeatured.
- minPriceMinor.
- maxPriceMinor.
- sortBy.
- sortOrder.

Quy tắc:

- search trim và giới hạn độ dài.
- ocopStarRating chỉ 3/4/5.
- isFeatured parse chính xác true/false.
- minPriceMinor <= maxPriceMinor.
- Giá lọc theo giá default variant.
- sortBy whitelist: publishedAt, price, featuredOrder.
- sortOrder: asc/desc.
- Query sai trả 422.
- Chưa hỗ trợ bestSelling, topRated hoặc delivery24h.

### Request phục vụ HomePage

```text
GET /banners?placement=HOME_HERO
GET /flash-sales/current
GET /flash-sales/:id/products?page=1&limit=5
GET /recommendations/products?page=1&limit=10
GET /products?ocopStarRating=5&isFeatured=true&sortBy=featuredOrder&sortOrder=asc&limit=3
GET /vendors?isFeatured=true&limit=3
GET /stories?isFeatured=true&limit=3
```

### Tổng số

- total của danh sách featured không phải tổng toàn sàn.
- total của recommendations không phải tổng catalog.
- Không dùng số mẫu Figma.
- Nếu chưa query số toàn sàn, frontend dùng nhãn “Xem tất cả”.

## 8. Mô hình dữ liệu

### Các bảng mới

| Bảng                   | Mục đích                          |
| :--------------------- | :-------------------------------- |
| media_assets           | Metadata và trạng thái tài nguyên |
| categories             | Danh mục phân cấp                 |
| regions                | Vùng khám phá                     |
| provinces              | Địa danh tham chiếu               |
| products               | Sản phẩm catalog                  |
| product_variants       | Quy cách/SKU và giá               |
| product_images         | Ảnh và thứ tự hiển thị            |
| product_certifications | Chứng nhận OCOP                   |
| flash_sales            | Chiến dịch                        |
| flash_sale_products    | Variant tham gia và giá giảm      |
| banners                | Hero/nội dung quảng bá            |
| stories                | Câu chuyện                        |
| browsing_sessions      | Phiên visitor                     |
| product_interactions   | Hành vi user/visitor              |

### Bảng vendors hiện có

Bổ sung:

- description.
- logo_asset_id.
- cover_asset_id.
- province_id.
- is_featured.
- featured_sort_order.

Giữ cột địa chỉ hiện tại để tương thích.

### Ràng buộc chính

- UUID primary key.
- created_at và updated_at có timezone.
- updated_at được cập nhật khi UPDATE.
- Soft delete dùng deleted_at.
- Enum dùng text + CHECK.
- FK có ON DELETE rõ ràng.
- Index phục vụ FK và query thực tế.
- Product có một category chính.
- Product đơn giản vẫn có default variant.
- Unique SKU theo vendor.
- Tối đa một default variant còn hiệu lực/product.
- Variant/certification phải thuộc cùng vendor với product.
- Certification star chỉ 3/4/5.
- expires_at > issued_at.
- Một certification is_current còn được chọn/product.
- Không dùng now() trong partial unique index.
- Event thuộc user XOR browsing session.
- Event ID chống trùng trong phạm vi chủ thể.

Không tự chuyển product declaration onboarding thành product đã publish.

## 9. State machines

### Product

```text
DRAFT → PUBLISHED → DRAFT
DRAFT/PUBLISHED → ARCHIVED
```

Đợt đầu chưa hỗ trợ khôi phục ARCHIVED qua API.

### Certification

```text
PENDING → VERIFIED → REVOKED
```

Chứng nhận VERIFIED không được sửa âm thầm số quyết định, hạng sao,
cơ quan cấp hoặc thời hạn. Tạo bản thay thế để xác minh lại.

### Banner, story, flash sale

```text
DRAFT → PUBLISHED → DRAFT
DRAFT/PUBLISHED → ARCHIVED
```

Active/expired suy ra từ lịch, không nhập tay.

### Media

```text
PUBLIC:  PENDING → PUBLISHED (sau xác minh và promote)
PRIVATE: PENDING → VERIFIED
```

- Tài liệu private có thể sử dụng ở trạng thái VERIFIED.
- Confirmation thất bại giữ PENDING để retry; REJECTED chưa có workflow quản trị.
- Ảnh được decode/re-encode ở staging private trước khi ghi sang key cuối mới.
- Ảnh storefront phải được phép public.
- Không publish tài liệu pháp lý chỉ để product đủ điều kiện bán.

## 10. Public eligibility

Product chỉ xuất hiện khi:

1. Vendor active, READY_FOR_SALE và chưa xóa.
2. Product PUBLISHED và chưa xóa.
3. Category hợp lệ.
4. Certification VERIFIED, isCurrent, chưa xóa.
5. issuedAt <= now < expiresAt.
6. Default variant active, chưa xóa và có giá hợp lệ.
7. Thumbnail public hợp lệ.

Các endpoint products, promotions và recommendations áp dụng cùng ý nghĩa này.

- Featured product thêm điều kiện isFeatured.
- Khối 5 sao thêm ocopStarRating=5.
- Featured vendor cần ít nhất một product public hợp lệ.
- Vendor được chuyển READY_FOR_SALE không bắt buộc đã có product published,
  tránh vòng điều kiện.
- Đọc lại phải kiểm tra hết hạn/revoked/offline, không chỉ kiểm tra lúc publish.

“Tuyển chọn nổi bật” không đồng nghĩa “bảng xếp hạng quốc gia”.

## 11. Flash sale

Một chiến dịch HomePage hiện hành tại một thời điểm.

FlashSaleSummary:

- id.
- slug.
- name.
- startsAt.
- endsAt.
- serverTime.

Khoảng hiệu lực: startsAt <= now < endsAt.

FlashSaleProductCard:

- id: ID dòng tham gia chiến dịch.
- product: các field ProductCard ngoại trừ defaultVariantId, defaultVariantName, priceMinor, currencyCode; giá và biến thể lấy ở cấp FlashSaleProductCard.
- variantId.
- variantName.
- regularPriceMinor.
- salePriceMinor.
- currencyCode.
- discountPercent.

Quy tắc:

- Hai giá cùng variant và currency.
- Giá giảm > 0 và < giá thường.
- discountPercent suy ra từ giá, làm tròn xuống số nguyên.
- Không có campaign → 200 data:null.
- Campaign hết hạn không được trả từ cache cũ.
- Product mất eligibility không xuất hiện trong campaign.
- Campaign không còn card hợp lệ có thể bị frontend ẩn.
- Không có quota/reservation/sold-progress trong đợt này.
- Checkout sau này phải revalidate và lưu snapshot giá.

## 12. API quản trị

Admin endpoint yêu cầu Platform Admin.
Không chỉ kiểm tra manage Product vì vendor OWNER cũng có quyền có điều kiện.

| Resource       | Thao tác                                     |
| :------------- | :------------------------------------------- |
| Category       | List/detail/create/update/archive            |
| Vendor         | Profile, operation, featured                 |
| Product        | List/detail/create draft/update/archive      |
| Variant        | Create/update/archive/default selection      |
| Certification  | Create pending/update pending/verify/revoke  |
| Product images | Thay danh sách và thứ tự                     |
| Flash sale     | CRUD, quản lý variants, publish/unpublish    |
| Banner/story   | CRUD, publish/unpublish                      |
| Media          | Upload request/confirmation/metadata/archive |

### Product creation

Route:

```text
POST /admin/vendors/:id/products
```

Body:

- name.
- slug.
- summary.
- description.
- categoryId.
- originProvinceId.

Không nhận vendorId, status, publishedAt, verifiedByUserId, soldCount hoặc rating.

### Variant creation

- sku.
- name.
- priceMinor.
- currencyCode.
- isDefault.

Product lấy từ URL.

### Certification creation

- starRating.
- certificateNumber.
- issuingAuthority.
- issuedAt.
- expiresAt.
- documentAssetId.

Server đặt PENDING.
Verification tự lấy admin ID và thời điểm từ server.

### Flash sale creation

- name.
- slug.
- startsAt.
- endsAt.

Dòng tham gia:

- variantId.
- priceMinor.
- currencyCode.
- sortOrder.

### Publication

- Có endpoint riêng.
- Không PATCH status để bypass kiểm tra.
- Kiểm tra trong service.
- Audit cùng transaction.
- POST tạo resource/publication trả 201 và Location.
- Publication đã tồn tại trả 409.
- PATCH trả 200.
- DELETE unpublish/archive trả 204, không body.

## 13. Identity và tracking

### Chủ thể

- USER: JWT hợp lệ.
- VISITOR: không JWT nhưng browsing cookie hợp lệ.
- ANONYMOUS: không có danh tính hợp lệ.

USER ưu tiên hơn visitor cookie.
Không nhận userId/browsingSessionId từ request tracking.

### Session API

```text
POST /browsing-sessions
DELETE /browsing-sessions/current
```

POST:

- Reuse session hợp lệ: 200.
- Tạo mới: 201.
- Raw token chỉ trong cookie HttpOnly.
- DB lưu token hash.
- JSON chỉ trả metadata như expiresAt.
- Không tạo session từ GET recommendations.

DELETE:

- Revoke session.
- Xóa cookie.
- Trả 204.

### Tracking API

```text
POST /recommendations/interactions
```

Body:

```json
{
  "events": [
    {
      "clientEventId": "UUID",
      "productId": "UUID",
      "eventType": "PRODUCT_CLICK",
      "occurredAt": "2026-10-06T10:00:00.000Z",
      "source": "HOME_RECOMMENDATIONS"
    }
  ]
}
```

Ví dụ chỉ minh họa shape.

Event types:

- PRODUCT_CLICK.
- PRODUCT_VIEW.

Sources:

- HOME_RECOMMENDATIONS.
- HOME_FLASH_SALE.
- HOME_FEATURED.
- PRODUCT_DETAIL.

Quy tắc:

- Validate batch trước khi ghi.
- Chống event trùng.
- Giới hạn batch/rate/timestamp.
- Event client không tăng doanh số/review.
- Không ghi sự kiện từ GET.
- Không tự nhập lịch sử visitor vào user khi login.
- Xoay/xóa phiên phù hợp khi đổi tài khoản/logout.
- Retention tối đa 90 ngày; phiên visitor 30 ngày.

### CSRF

Khi thêm browsing session phải thiết kế đầy đủ:

- Cấp token CSRF khi bootstrap.
- Frontend gửi token cho thao tác ghi.
- Không cho qua chỉ vì thiếu cookie CSRF trong khi có browsing session.
- Tương thích API/frontend khác origin.
- Không giả định frontend đọc được cookie của origin khác.
- Dùng cơ chế CSRF thống nhất với hệ thống hiện có.

Chi tiết implementation được xử lý trong phase nền tảng/session.

## 14. Recommendations

Endpoint:

```text
GET /recommendations/products
```

Query:

- page.
- limit.
- recommendationId, optional.
- ocopStarRating, optional.

Response:

- data: ProductCard[].
- meta.page.
- meta.limit.
- meta.total.
- meta.totalPages.
- meta.mode: PERSONALIZED hoặc FALLBACK.
- meta.recommendationId.
- meta.algorithmVersion.

Thuật toán đầu tiên:

1. Đọc hành vi chủ thể.
2. Tính mức quan tâm theo category và địa phương.
3. Lấy candidates public hợp lệ.
4. Tính điểm và giảm trọng số theo thời gian.
5. Hạn chế lặp vendor.
6. Sắp xếp ổn định.

Cold start dùng tuyển chọn, sau đó sản phẩm mới.

### Snapshot

- TTL 5 phút.
- Gắn chủ thể, filter và page size.
- Trang sau gửi recommendationId.
- Snapshot khác chủ thể không truy cập được.
- Đổi filter thì tạo snapshot mới.
- Hết hạn hoặc mất tính hợp lệ: 409 RECOMMENDATION_SNAPSHOT_STALE.
- Frontend tải lại từ trang đầu.
- total là số ứng viên snapshot, không phải tổng catalog.

HTTP response cá nhân hóa: private, no-store.
Redis cache nội bộ phải phân biệt actor.
DB failure không được biến thành empty hoặc fallback giả.

## 15. Lỗi

| Trường hợp                          | Status/code                       |
| :---------------------------------- | :-------------------------------- |
| Invalid input                       | 422 VALIDATION_FAILED             |
| Malformed JSON                      | 400 MALFORMED_REQUEST             |
| Chưa đăng nhập admin API            | 401 UNAUTHENTICATED               |
| Không có quyền                      | 403 FORBIDDEN                     |
| Resource không public/không tồn tại | 404, domain code tương ứng        |
| Product chưa đủ điều kiện publish   | 409 PRODUCT_NOT_PUBLISHABLE       |
| Vendor chưa sẵn sàng                | 409 VENDOR_NOT_READY_FOR_SALE     |
| Media chưa xác minh                 | 409 MEDIA_NOT_VERIFIED            |
| Flash sale chồng lịch               | 409 FLASH_SALE_TIME_CONFLICT      |
| Giá sale không hợp lệ               | 422 FLASH_SALE_PRICE_INVALID      |
| Snapshot stale                      | 409 RECOMMENDATION_SNAPSHOT_STALE |
| Rate limit                          | 429 RATE_LIMIT_EXCEEDED           |
| Dependency unavailable              | 503 SERVICE_UNAVAILABLE           |

Error response theo RFC 9457, gồm code và traceId.
Validation thêm invalidParams.

Runtime hiện có thể thiếu traceId khi không có active trace.
Phase 11–12 phải bảo đảm traceId nhất quán giữa log, header và body trước bàn giao API; không đưa thay đổi filter/HTTP vào Phase 1 chỉ dành cho database.

## 16. OpenAPI và frontend

- Backend định nghĩa DTO bằng Zod/nestjs-zod.
- Khai báo response schema tường minh.
- Sinh contract bằng `just contract`.
- Không viết tay openapi.json/generated.ts.
- Frontend dùng types từ @repo/api-contract.
- Frontend giữ pagination meta.
- Không hiển thị null rating thành 0 sao.
- Không dùng số liệu mẫu.
- Không dùng hạng OCOP làm rating khách hàng.
- Countdown dùng serverTime và endsAt.
- Nút cart chưa được coi là giao dịch hoạt động.

## 17. Tiêu chí review Phase 0

- [x] Module ownership rõ và không phụ thuộc vòng.
- [x] Public DTO đủ cho các section Figma.
- [x] Giá card và flash sale không mơ hồ về variant.
- [x] Public eligibility thống nhất.
- [x] State machines và publication rõ.
- [x] Admin request không bypass ownership/verification.
- [x] User/visitor identity và CSRF có yêu cầu rõ.
- [x] Pagination/snapshot/error/null semantics rõ.
- [x] Generated contract là nguồn types duy nhất cho frontend.
- [x] Không có số liệu hoặc chức năng giao dịch giả.
- [x] Các quyết định D01–D13 đã phản ánh đúng ý kiến người dùng.
- [ ] Antigravity xác nhận tiếp nhận contract và xử lý snapshot stale; thực hiện ở Phase 15, không tuyên bố đã review frontend.

## 18. Ranh giới Phase 1 đã chốt

- Chỉ sửa hạ tầng core/database, grants, Docker runtime và test; chưa tạo bảng sản phẩm hay endpoint HomePage.
- Giữ admin/vendor/customer/public; thêm visitor riêng. visitorId là ID browsing session đã xác minh phía server, không phải raw cookie hay ID do client khai báo.
- Public transaction phải READ ONLY trước câu SELECT set_config đầu tiên; mọi lần run đặt lại access_mode, vendor_id, user_id, visitor_id bằng transaction-local config.
- runAsPublic không thay đổi identity trong CLS; không hạ quyền toàn bộ request. Storefront chủ động dùng public transaction dù caller là admin/vendor/customer.
- Visitor chưa có quyền trên bảng hiện tại. Chỉ bổ sung policy phù hợp cho browsing_sessions/product_interactions ở Phase 2D và xác thực cookie/CSRF ở Phase 9.
- REVOKE DELETE trên vendors sau blanket GRANT; các bảng catalog archive thêm vào danh sách khi được tạo ở Phase 2. Admin runtime cũng archive thay vì hard delete; cleanup fixture dùng kết nối quản trị của database kiểm thử.
- READ ONLY chống ghi nhầm ở luồng public; không thay thế RLS/grants và không phải sandbox cho SQL tùy ý.
- Runtime Docker dùng boilerplate_app, không postgres/owner; integration assert role không superuser, không BYPASSRLS, không có membership owner.
- Không gọi TransactionManager lồng nhau để ghép transaction; truyền tx xuống repository. Không thay guard/auth service trong Phase 1.
- Kiểm thử phải gọi TransactionManager thật; test chỉ tự SET context bằng pg không đủ xác nhận implementation.
- Phase 1 chưa có schema mới nên không cần db-generate; db-migrate vẫn cần để chạy lại 99-grants.sql.

## Trạng thái triển khai và bàn giao — 2026-10-08

- Schema 2A/2B/2C: migrations 0003/0004/0005.
- Media/Catalog/Vendors/Products đã có API; Promotions đã bổ sung ở Phase 7 (2026-10-09).
- Migration 0006_storefront_access mở public catalog qua boolean predicates
  SECURITY DEFINER hẹp, tránh policy recursion; runtime không có owner membership.
- Migration 0007_flash_sales_public_access mở public cho Promotions.
  Banners/stories vẫn admin-only; Phase 8 cần migration và integration tests riêng.
- Exclusion constraint ex_flash_sales_published_schedule đã có từ 0005; Phase 7
  giữ nguyên và bổ sung kiểm tra giá/variant/eligibility cùng policy public.
- Banner target JSONB cần discriminated union strict ở Phase 8; Markdown cần
  renderer an toàn. Chưa coi schema 2C là API có thể gọi.
- Admin product list dùng AdminProductSummary với trạng thái thật, không dùng
  ProductCard giả hạng sao/giá. Admin filter dùng vendorSlug.
- Certification create không tự đặt current; verify PENDING còn hạn sẽ thay
  current nguyên tử. PATCH không nhận isCurrent; REVOKED không tái duyệt.
- Public API vẫn soldCount=0, ratingAverage=null, ratingCount=0; không giao 24h giả.
- OpenAPI generated là contract runtime cho Phase 3–7; phần API các phase sau
  trong tài liệu này là mục tiêu, chưa sinh vào client.
- R2 thật và địa danh/nội dung thật còn cần nghiệm thu/nhập liệu trước vận hành.

Đọc [bàn giao hiện trạng](homepage-handoff.md) và
[hướng dẫn triển khai phần còn lại](homepage-next-phases.md).
