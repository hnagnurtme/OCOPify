---
title: Kế hoạch triển khai Backend HomePage OCOPify
description: Lộ trình schema, API quản trị, storefront và cá nhân hóa để triển khai từng phần
status: draft
updated: 2026-10-09
owner: OCOPify
---

# Kế hoạch triển khai Backend HomePage OCOPify

> Đây là kế hoạch, không phải báo cáo các chức năng đã hoàn thành. Các checkbox chỉ được đánh dấu sau khi có bằng chứng kiểm tra. Việc tạo tài liệu này không áp dụng schema, migration hoặc code backend.

## 1. Phạm vi và nguồn tham chiếu

- Repository triển khai: `OCOPify`, không triển khai tính năng vào repo boilerplate.
- Backend do người dùng triển khai theo từng phase; Antigravity phụ trách frontend.
- Repo mẫu `/Users/luongvanvo/Code/nest-react-turbo-boilerplate` dùng để tham khảo kiến trúc; quy chuẩn OCOPify được ưu tiên.
- [HomePage Figma — node 2:2](https://www.figma.com/design/sLdzayGzNkNAJdylyXy7o6/OCOPify?node-id=2-2).
- [Design System — node 61:4207](https://www.figma.com/design/sLdzayGzNkNAJdylyXy7o6/OCOPify?node-id=61-4207).
- [Quy chuẩn dự án](../rules/README.md), [Backend](../rules/02-backend-nestjs.md), [Database](../rules/03-database-drizzle.md), [API](../rules/06-api-design.md), [Security](../rules/07-security.md), [Testing](../rules/08-testing.md), [ADR](../adr/README.md).

### Các yêu cầu đã chốt với người dùng

- Có API quản trị nhập, chỉnh sửa và xuất bản nội dung ngay trong đợt này.
- Cá nhân hóa thật cho cả khách vãng lai và người đăng nhập bằng lịch sử hành vi.
- Ra HomePage trước; chưa triển khai orders, payments, reviews, shipping và cart.
- Doanh số ban đầu `0`; `ratingAverage: null`, `ratingCount: 0`; chưa cam kết giao 24h.
- Không đưa số mẫu Figma như “2.400+”, “450+”, “1.2k đã bán”, “4.9/420 đánh giá” thành dữ liệu thật.
- API cung cấp ID biến thể để tích hợp cart sau; nút “Thêm vào giỏ” chưa được tính là giao dịch hoạt động.
- Không xây AI Worker/LLM cho thuật toán gợi ý đầu tiên.

### Hiện trạng đã kiểm tra trước khi lập kế hoạch

PostgreSQL local hiện có 9 bảng: `users`, `sessions`, `vendors`, `vendor_memberships`, `vendor_applications`, `vendor_application_documents`, `vendor_application_products`, `vendor_application_events`, `audit_logs`. Cả 9 bật ENABLE/FORCE RLS và có một policy mỗi bảng. Đây là kiểm tra metadata đọc-only, không phải xác nhận mọi policy đã an toàn.

- `vendor_application_products` chỉ là khai báo onboarding, chưa phải catalog bán hàng.
- Duyệt hồ sơ tạo vendor `isActive=true`, `operationalStatus=ONBOARDING`.
- Chưa có products/variants/promotions/content/interactions.
- Global validation thực tế dùng `ZodValidationPipe`; DTO mới theo `nestjs-zod` và Zod strict.
- HTTP client frontend hiện unwrap `data`; Antigravity cần giữ `meta` khi tích hợp phân trang.
- Checkout khi lập kế hoạch là `develop`; kiểm tra lại branch và working tree trước khi code.

## 2. Bảng theo dõi tổng thể

| Hoàn thành | Phase                          | Đầu ra                                           | Phụ thuộc                    |
| :--------: | :----------------------------- | :----------------------------------------------- | :--------------------------- |
|    [x]     | 0 — Thiết kế contract          | Chốt schema, API, trạng thái, field              | Không                        |
|    [x]     | 1 — Nền tảng DB                | Public read-only, context visitor, kiểm tra role | 0                            |
|    [x]     | 2A — Schema media/catalog      | Assets, categories, regions, provinces           | 1                            |
|    [x]     | 2B — Schema vendor/products    | Catalog, variants, images, certifications        | 2A                           |
|    [x]     | 2C — Schema promotions/content | Flash sale, banners, stories                     | 2B                           |
|    [ ]     | 2D — Schema personalization    | Browsing sessions, interactions                  | 2B                           |
|    [x]     | 3 — Media                      | Upload/xác minh tài nguyên                       | 2A                           |
|    [x]     | 4 — Catalog                    | Danh mục và địa danh                             | 2A, 3 nếu dùng ảnh           |
|    [x]     | 5 — Vendors                    | Hồ sơ công khai, ready-for-sale                  | 2B, 3, 4                     |
|    [x]     | 6 — Products                   | CRUD, publication, public cards                  | 2B, 3, 4, 5                  |
|    [x]     | 7 — Promotions                 | Flash sale thật theo lịch                        | 2C, 6                        |
|    [ ]     | 8 — Content                    | Hero, câu chuyện                                 | 2C, 3; 6 nếu CTA tới product |
|    [ ]     | 9 — Browsing sessions          | Nhận diện khách vãng lai                         | 1, 2D                        |
|    [ ]     | 10 — Recommendations           | Tracking và gợi ý theo hành vi                   | 6, 9                         |
|    [ ]     | 11 — Authorization/audit       | Ma trận quyền và RLS đầy đủ                      | Thực hiện cùng từng module   |
|    [ ]     | 12 — OpenAPI                   | Generated contract đúng runtime                  | Thực hiện cùng từng API      |
|    [ ]     | 13 — Kiểm thử                  | Unit, integration, regression                    | Thực hiện cùng từng phase    |
|    [ ]     | 14 — Kiểm tra phát hành        | Commands, migration, verify                      | Mỗi đợt bàn giao             |
|    [ ]     | 15 — Bàn giao frontend         | HomePage tích hợp đầy đủ                         | Bàn giao tăng dần            |

**Đợt 2026-10-08 dừng ở Phase 6; cập nhật 2026-10-09 đã triển khai Phase 7.**
[x] ở Phase 3–6 xác nhận phần implementation/API; nghiệm thu vận hành còn cần
R2 private/public thật và dữ liệu địa danh/nội dung được team duyệt. Không tự
đánh dấu toàn bộ HomePage hoàn tất.

**Thứ tự tiếp theo: 8 → 2D → 9 → 10.** Phase 11–14 đi cùng mỗi module.
[Hướng dẫn từng file, API, transaction, RLS và tests các phase sau](homepage-next-phases.md).

### Bàn giao và giới hạn trạng thái

[homepage-handoff.md](homepage-handoff.md) là điểm tiếp nhận hiện trạng.
Migrations 0003–0005 đã có schema; 0006 mở public cho catalog sản phẩm.
Promotions có module API và migration 0007_flash_sales_public_access.sql.
Banners/stories vẫn cần module Content và migration public riêng ở Phase 8.
Không dùng admin context cho GET public để vượt qua policy.

## 3. Nguyên tắc bất biến

- Modular monolith: `config ← common ← core ← integrations ← modules`.
- Module giao tiếp qua service public tại `index.ts`; không export/import repository xuyên module, không dùng `forwardRef` để che vòng phụ thuộc.
- Service giữ transaction; repository nhận `tx`. Không gọi outbound I/O lâu trong transaction.
- Mọi query nghiệp vụ qua `TransactionManager`.
- Runtime dùng `DATABASE_URL` của `boilerplate_app`; migration dùng `MIGRATION_DATABASE_URL` đúng vai trò.
- Schema mới: UUID, `created_at`, `updated_at`, timestamptz, tiền bigint + currency, enum text + CHECK, FK có ON DELETE, index theo truy vấn.
- Không sửa migration đã merge. Sinh migration mới, bổ sung RLS trước khi apply.
- Một policy mỗi bảng; ENABLE/FORCE RLS; public không có quyền ghi.
- Controller mỏng, service ném domain error, filter map RFC 9457.
- API `/api/v1`, envelope `{ data, meta? }`, pagination tối đa 100, sort whitelist.
- Không trả DB entity thô, không nhận trường ownership do client tự khai báo.
- DTO frontend chỉ từ generated OpenAPI. Không sửa tay generated files.
- Tất cả build/test/lint/migration/dev qua `just` khi có recipe.
- Không commit API key, token hay `.agents/mcp_config.json`.

## 4. Ánh xạ Figma và module

| Section              | Module                     | API chính                                               | Số card tham khảo Figma |
| :------------------- | :------------------------- | :------------------------------------------------------ | :---------------------- |
| Hero                 | content                    | GET /banners?placement=HOME_HERO                        | Theo nội dung xuất bản  |
| Flash Sale Mùa Vụ    | promotions                 | GET /flash-sales/current; GET /flash-sales/:id/products | 5                       |
| Gợi ý cho bạn        | recommendations + products | GET /recommendations/products                           | 10                      |
| OCOP 5 sao tiêu biểu | products                   | GET /products?ocopStarRating=5&isFeatured=true          | 3                       |
| HTX nổi bật          | vendors                    | GET /vendors?isFeatured=true                            | 3                       |
| Câu chuyện           | content                    | GET /stories?isFeatured=true                            | 3                       |
| Danh mục/vùng miền   | catalog                    | GET /categories; /regions; /provinces                   | Theo dữ liệu            |

Các route trong tài liệu được hiểu là có prefix `/api/v1`. Số card là `limit` frontend truyền vào, không khóa cứng trong repository. UI text, màu, typography, khoảng cách thuộc frontend/design tokens; backend cung cấp dữ liệu nghiệp vụ.

Module sở hữu dữ liệu:

- `catalog`: categories, regions, provinces.
- `vendors`: hồ sơ công khai và operational status.
- `products`: sản phẩm, variants, images, certifications.
- `promotions`: chiến dịch và giá ưu đãi.
- `content`: banners, stories.
- `media`: metadata và vòng đời asset.
- `browsing-sessions`: phiên khách vãng lai.
- `recommendations`: hành vi và xếp hạng.

Chưa cần module tổng hợp `/homepage`. Nếu bổ sung sau, nó chỉ điều phối các service public, không sở hữu lại bảng nghiệp vụ.

## 5. Phase 0 — Thiết kế contract

**Đã chốt baseline backend:** [Đặc tả Phase 0](./homepage-backend.md). Đường dẫn chuẩn là `docs/feature/`; tài liệu hiện tại theo dõi lộ trình. Chưa xác nhận code đã triển khai hoặc frontend đã tích hợp.

- [x] Chốt tên field, nullable fields, pagination và error codes.
- [x] Chốt trạng thái publication, certification, media.
- [x] Chốt tiền JSON là số nguyên an toàn; DB bigint; validate giới hạn trước khi chuyển sang number.
- [x] Chốt card hiển thị giá biến thể mặc định; flash sale chỉ rõ variant tương ứng.
- [x] Phân biệt `ocopStarRating` với `ratingAverage`.
- [x] Ghi rõ số liệu chưa có nguồn: soldCount=0, rating=null/0, không delivery promise.
- [x] Nội dung biên tập mặc định tiếng Việt; UI text do i18n frontend.
- [x] Chốt bộ địa danh tham chiếu, không đóng cứng con số tỉnh từ Figma.
- [x] Chốt API admin chỉ Platform Admin trong đợt này.

**Đã xác nhận:** một category chính/product; giá default variant; một chiến dịch HomePage hiện hành/countdown chung; nội dung tiếng Việt; Markdown không HTML thô; visitor 30 ngày; hành vi 90 ngày; snapshot 5 phút. Thuật toán gợi ý theo hành vi được chốt về đầu vào/đầu ra; trọng số version hóa khi triển khai Phase 10, không chặn Phase 1. INFORMATION_PAGE chưa được bật cho đến khi thống nhất mã trang với frontend.

**Ba khái niệm độc lập:** ocopStarRating là chứng nhận 3–5 sao; ratingAverage/ratingCount là đánh giá khách hàng; soldCount là số đơn vị sản phẩm đã bán qua các biến thể. Ban đầu 0/null/0, không admin nhập số giả, không tạo bảng reviews/orders trong phạm vi này.

**Nghiệm thu:** mỗi section có contract đủ để frontend implement, không cần tự suy diễn DTO.

## 6. Phase 1 — Bảo vệ database và context

**Sửa:**

```text
apps/api/src/core/database/request-context.ts
apps/api/src/core/database/transaction.manager.ts
apps/api/src/core/database/sql/99-grants.sql
apps/api/src/core/database/__tests__/rls-isolation.integration.spec.ts
docker-compose.yml
justfile
```

**Thêm:** `apps/api/src/core/database/__tests__/transaction-manager.integration.spec.ts` để kiểm thử manager thật.

- [ ] Thêm `runAsPublic(fn)`; nhánh public trong `run()` luôn mở read-only transaction trước query đầu tiên.
- [ ] Public reads dùng context này dù caller đang là customer/vendor/admin; không sửa guard toàn cục thành public.
- [ ] Thêm context visitor, `app.visitor_id`, `runAsVisitor(visitorId, fn)`.
- [ ] Reset mọi ID context không liên quan trong mỗi transaction.
- [ ] Phase 1: REVOKE DELETE trên vendors sau blanket GRANT; runtime admin cũng dùng archive. Phase 2: bổ sung bảng catalog archive vào danh sách ngay khi tạo. Không tham chiếu bảng chưa tồn tại.
- [ ] Không thu hồi tùy tiện trên bảng riêng tư đang có nhu cầu xóa thật.
- [ ] Sửa Docker API runtime khỏi user postgres sang runtime role, giữ migration URL riêng.
- [ ] Tests qua TransactionManager thật: public INSERT/UPDATE/DELETE bị chặn, reset context trên cùng connection sau commit/rollback, missing context, visitor fail-closed, customer/vendor/admin không regression.
- [ ] Assert runtime role boilerplate_app, NOSUPERUSER/NOBYPASSRLS và không có membership owner.
- [ ] Thêm recipe just test-integration; giữ test raw policy hiện có độc lập với test read-only của manager.
- [ ] Chạy db-migrate để áp dụng grants, chưa cần db-generate vì Phase 1 chưa tạo schema.

TraceId thuộc Phase 11–12; cookie/CSRF visitor thuộc Phase 9. Thêm access mode visitor chưa cấp quyền đọc catalog hay bỏ qua xác minh cookie.

**Lý do:** policy FOR ALL có nhánh public trong USING không được bảo vệ DELETE chỉ bằng cách bỏ public khỏi WITH CHECK. [PostgreSQL 16 CREATE POLICY](https://www.postgresql.org/docs/16/sql-createpolicy.html). Giữ invariant một policy/bảng bằng public read-only transaction và giới hạn SQL grants phù hợp; test cả hai lớp.

**Nghiệm thu:** public đọc được nhưng không ghi được; thao tác vendor/admin hiện có không bị regression.

## 7. Phase 2 — Schema và migrations

Tất cả file dưới `apps/api/src/core/database/schema/`; mỗi nhóm sửa `index.ts`. Các cột liệt kê bên dưới bổ sung vào `id`, `created_at`, `updated_at` chuẩn. `updated_at` phải được cập nhật khi UPDATE, không chỉ defaultNow.

### 2A. Media/catalog

| File mới        | Bảng         | Trường chính                                                                                                              |
| :-------------- | :----------- | :------------------------------------------------------------------------------------------------------------------------ |
| media-assets.ts | media_assets | storage_key, original_file_name, mime_type, size_bytes, width, height, visibility, status, created_by_user_id, deleted_at |
| categories.ts   | categories   | name, slug, parent_id, image_asset_id, sort_order, is_active, deleted_at                                                  |
| regions.ts      | regions      | code, name, slug, sort_order, is_active                                                                                   |
| provinces.ts    | provinces    | code, name, region_id, is_active                                                                                          |

- [ ] Media status PENDING/VERIFIED/PUBLISHED/REJECTED; visibility PRIVATE/PUBLIC.
- [ ] Unique storage key, category slug, region code/slug, province code.
- [ ] Positive media sizes/dimensions; nullable dimensions cho loại tài nguyên không có kích thước ảnh.
- [ ] Không self-parent category; service chặn chu trình nhiều cấp.
- [ ] Public chỉ thấy dữ liệu active/published; media private không public.

### 2B. Vendors/products

**Sửa `vendors.ts`:** thêm description, logo_asset_id, cover_asset_id, province_id, is_featured, featured_sort_order. Giữ cột địa chỉ cũ theo expand/contract.

| File mới                  | Bảng                   | Trường chính                                                                                                                                                                          |
| :------------------------ | :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| products.ts               | products               | vendor_id, category_id, origin_province_id, name, slug, summary, description, status, published_at, is_featured, featured_sort_order, deleted_at                                      |
| product-variants.ts       | product_variants       | product_id, vendor_id, sku, name, price_minor, currency_code, is_default, is_active, deleted_at                                                                                       |
| product-images.ts         | product_images         | product_id, asset_id, alt_text, sort_order, deleted_at                                                                                                                                |
| product-certifications.ts | product_certifications | product_id, vendor_id, star_rating, certificate_number, issuing_authority, issued_at, expires_at, document_asset_id, status, is_current, verified_by_user_id, verified_at, deleted_at |

- [ ] Product DRAFT/PUBLISHED/ARCHIVED; certification PENDING/VERIFIED/REVOKED.
- [ ] Unique slug; SKU unique theo vendor; tối đa một active default variant/product.
- [ ] Chứng nhận hiện hành: partial unique cho một `is_current=true` còn hiệu lực quản lý/product; không dùng now() trong partial index.
- [ ] Star 3/4/5, expires_at > issued_at; thời điểm hợp lệ kiểm tra khi đọc.
- [ ] Tiền bigint + char(3), không âm và không vượt giới hạn JSON đã chọn.
- [ ] Composite FK/constraint đảm bảo product và vendor của variant/certification khớp nhau.
- [ ] Publication kiểm tra ít nhất một variant hợp lệ, ảnh verified/published, chứng nhận verified/current chưa hết hạn.
- [ ] Không tự publish sản phẩm onboarding. Luồng import về sau chỉ tạo draft.
- [ ] Không tạo tồn kho hoặc doanh số giả; chưa mở promise mua hàng.

### 2C. Promotions/content

| File mới               | Bảng                | Trường chính                                                                                                                                                             |
| :--------------------- | :------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| flash-sales.ts         | flash_sales         | name, slug, starts_at, ends_at, status, published_at, deleted_at                                                                                                         |
| flash-sale-products.ts | flash_sale_products | flash_sale_id, variant_id, price_minor, currency_code, sort_order, deleted_at                                                                                            |
| banners.ts             | banners             | title, description, desktop_asset_id, mobile_asset_id, cta_label, target_type, target_value, placement, starts_at, ends_at, sort_order, status, published_at, deleted_at |
| stories.ts             | stories             | title, slug, excerpt, body, cover_asset_id, vendor_id, province_id, is_featured, featured_sort_order, status, published_at, deleted_at                                   |

- [ ] DRAFT/PUBLISHED/ARCHIVED; active suy ra từ status + lịch.
- [ ] ends_at > starts_at; giá giảm nhỏ hơn giá thường cùng variant và cùng currency.
- [ ] Unique live pair campaign/variant.
- [ ] Chặn chồng lịch khi publish, có khóa/constraint để hai request đồng thời không vượt qua.
- [ ] CTA whitelist loại đích; chặn URL/scheme không hợp lệ.
- [ ] Story body Markdown giới hạn, thống nhất render an toàn; reading time tính từ nội dung.
- [ ] Không lưu count/discount/rating mẫu chỉ để khớp ảnh thiết kế.

### 2D. Personalization

| File mới                | Bảng                 | Trường chính                                                                                    |
| :---------------------- | :------------------- | :---------------------------------------------------------------------------------------------- |
| browsing-sessions.ts    | browsing_sessions    | token_hash, expires_at, revoked_at                                                              |
| product-interactions.ts | product_interactions | user_id, browsing_session_id, product_id, event_type, client_event_id, occurred_at, received_at |

- [ ] Event thuộc đúng một chủ thể (user XOR visitor); FK có ON DELETE phù hợp retention.
- [ ] Partial unique (user_id, client_event_id) và (browsing_session_id, client_event_id).
- [ ] Index chủ thể + occurred_at, product_id + occurred_at.
- [ ] Event types PRODUCT_CLICK/PRODUCT_VIEW ban đầu; event timestamp có kiểm tra lệch giờ.
- [ ] Hash token, không lưu raw token.

### Workflow bắt buộc cho từng nhóm

1. Sửa schema + export.
2. `just db-generate`.
3. Review SQL mới; thêm ENABLE/FORCE RLS, một policy/bảng, grants, constraints/backfill cần thiết.
4. `just up` nếu cần hạ tầng local, rồi `just db-migrate`.
5. Chạy integration trên database kiểm thử, không trên dữ liệu thật.

**Nghiệm thu:** fresh migration chạy được, ownership/index/constraints đúng, RLS tests pass. Không sửa migration cũ.

## 8. Quy ước file cho module mới

Mỗi module cần `*.module.ts`, controller(s), service(s), repository, mapper, OpenAPI, DTO, domain errors, tests, `index.ts`. Không tạo file trống cho đủ cây; triển khai theo lát cắt có API dùng được.

Controller gọi một service; service mở transaction, repository nhận tx. Service được export khi module khác thực sự cần. Mọi controller có response schema và error decorators đầy đủ. Admin endpoints xác nhận Platform Admin trước khi chạy admin context; không chỉ kiểm tra manage Product vì vendor OWNER cũng có quyền đó theo điều kiện.

## 9. Phase 3 — Media

**Thêm trong `apps/api/src/modules/media/`:**

```text
media.module.ts
admin-media.controller.ts
media.service.ts
media.repository.ts
media.mapper.ts
media.openapi.ts
dto/create-media-upload.dto.ts
dto/confirm-media-upload.dto.ts
errors/media.errors.ts
__tests__/
index.ts
```

**Sửa khi cần:** `integrations/storage/storage.interface.ts`, `r2-storage.service.ts`, `config/env.schema.ts`, `config/app.config.ts`, `apps/api/.env.example`.

| Method | Route                         | Hành vi                                |
| :----- | :---------------------------- | :------------------------------------- |
| POST   | /admin/media/uploads          | Metadata pending + presigned PUT       |
| POST   | /admin/media/:id/confirmation | Xác minh object và cập nhật trạng thái |
| GET    | /admin/media/:id              | Metadata quản trị                      |
| DELETE | /admin/media/:id              | Archive khi không còn tham chiếu       |

- [x] Client upload trực tiếp R2; không qua API body.
- [x] Xác minh tồn tại, kích thước, magic bytes; không tin MIME header.
- [x] Tách staging/private khỏi public assets và tài liệu onboarding.
- [x] Hoàn thiện bước publish/promote asset trước khi API nội dung sử dụng URL public.
- [x] Không đưa URL CCCD/ĐKKD vào response storefront.
- [x] I/O storage ngoài transaction dài; recheck trạng thái khi commit.

**Nghiệm thu:** upload ảnh thật, xác minh, dùng URL hợp lệ; file sai bị từ chối; private files không public.

## 10. Phase 4 — Catalog

**Thêm trong `modules/catalog/`:**

```text
catalog.module.ts
catalog.controller.ts
admin-catalog.controller.ts
catalog.service.ts
catalog.repository.ts
catalog.mapper.ts
catalog.openapi.ts
dto/create-category.dto.ts
dto/update-category.dto.ts
dto/query-provinces.dto.ts
errors/catalog.errors.ts
__tests__/
index.ts
```

**Public:** GET `/categories`, `/regions`, `/provinces?regionCode=...`.

**Admin:** GET/POST `/admin/categories`, GET/PATCH/DELETE `/admin/categories/:id`.

- [ ] Import dữ liệu địa danh chuẩn có kiểm soát; chưa xây CRUD địa giới đầy đủ.
- [x] Public chỉ active; sortOrder + ID ổn định.
- [x] Category đang có sản phẩm: chặn archive hoặc yêu cầu chuyển category trước, không âm thầm làm mất dữ liệu.
- [x] Không trả Tailwind classes hoặc React icon component từ API.

**Nghiệm thu:** menu có dữ liệu thật, phân cấp không chu trình, dữ liệu inactive không lộ.

## 11. Phase 5 — Vendors

**Thêm trong `modules/vendors/`:**

```text
vendors.module.ts
vendors.controller.ts
admin-vendors.controller.ts
vendors.service.ts
vendors.repository.ts
vendor.mapper.ts
vendors.openapi.ts
dto/query-vendors.dto.ts
dto/update-vendor-profile.dto.ts
dto/update-vendor-operation.dto.ts
dto/update-vendor-featured.dto.ts
errors/vendor.errors.ts
__tests__/
index.ts
```

**Public:** GET `/vendors?isFeatured=true&page=1&limit=3`, GET `/vendors/:slug`.

**Admin:** GET `/admin/vendors`, GET `/admin/vendors/:id`, PATCH `/admin/vendors/:id/profile`, `/operation`, `/featured`.

- [x] Dùng vendor đã được duyệt onboarding; không thêm đường tạo vendor bỏ qua thẩm định.
- [x] READY_FOR_SALE yêu cầu hồ sơ được chấp thuận, active, thông tin public đầy đủ, không đình chỉ.
- [x] Không yêu cầu đã có product published để chuyển ready (tránh vòng điều kiện).
- [x] Mapper whitelist: id, slug, displayName, description, logo, cover, province, product counts, rating null/0.
- [x] Product counts tính thật theo điều kiện public khi Phase 6 hoàn tất; chưa bàn giao count giả.
- [x] Featured vendor có ít nhất một product public hợp lệ khi dùng trên HomePage.

**Nghiệm thu:** không lộ tax/PII/address detail; vendor offline không xuất hiện; count khớp catalog.

## 12. Phase 6 — Products

**Thêm trong `modules/products/`:**

```text
products.module.ts
products.controller.ts
admin-products.controller.ts
products.service.ts
products.repository.ts
products-public.repository.ts
product-publication.service.ts
product-certification.service.ts
product.mapper.ts
products.response.ts
products.openapi.ts
dto/query-products.dto.ts
dto/create-product.dto.ts
dto/update-product.dto.ts
dto/create-product-variant.dto.ts
dto/update-product-variant.dto.ts
dto/update-product-images.dto.ts
dto/create-product-certification.dto.ts
dto/update-product-certification.dto.ts
errors/product.errors.ts
__tests__/
index.ts
```

### API admin

```text
GET    /admin/products
GET    /admin/products/:id
POST   /admin/vendors/:id/products
PATCH  /admin/products/:id
DELETE /admin/products/:id
POST   /admin/products/:id/variants
PATCH  /admin/product-variants/:id
DELETE /admin/product-variants/:id
PUT    /admin/products/:id/images
POST   /admin/products/:id/certifications
PATCH  /admin/product-certifications/:id
POST   /admin/product-certifications/:id/verification
DELETE /admin/product-certifications/:id/verification
POST   /admin/products/:id/publication
DELETE /admin/products/:id/publication
```

Create DTO: name, slug, summary, description, categoryId, originProvinceId. Không nhận vendorId/status/publishedAt/verifiedBy/soldCount/rating. Vendor lấy từ tài nguyên URL sau khi kiểm tra quyền admin.

- [x] Product/variant DELETE là archive.
- [x] Publish kiểm tra vendor ready, category active, dữ liệu đủ, ảnh hợp lệ, variant giá hợp lệ, certification VERIFIED/current/trong hạn.
- [x] Không cho PATCH status để bypass publication service.
- [x] Khóa/version check cho thao tác cạnh tranh; audit cùng transaction.
- [x] Thay chứng nhận hiện hành và default variant trong transaction nguyên tử.
- [x] Khi đọc phải kiểm tra lại hết hạn/revoked/vendor offline.

### API public

```text
GET /products
GET /products/:slug
GET /vendors/:slug/products
```

Query: page, limit, search, categorySlug, regionCode, provinceCode, ocopStarRating, isFeatured, minPriceMinor, maxPriceMinor, sortBy, sortOrder. Whitelist sort ban đầu: publishedAt, price, featuredOrder; chưa bestSelling/topRated.

ProductCard: id, slug, name, summary, thumbnail, origin, vendor summary, ocopStarRating, defaultVariantId, priceMinor, currencyCode, soldCount, ratingAverage, ratingCount.

- [x] soldCount=0, ratingAverage=null, ratingCount=0; ghi rõ chưa có nguồn orders/reviews.
- [x] Giá card là giá default variant; đổi default không làm ưu đãi gắn sai variant.
- [x] Tổng và danh sách dùng cùng public filters; sort phụ theo ID.
- [ ] Search parameterized, escape LIKE wildcard khi cần; kiểm tra kế hoạch query trên dữ liệu đại diện.
- [x] Service public cung cấp batch cards theo product IDs/variant IDs, candidates và counts theo vendor IDs.
- [x] Vendors có thể gọi Products public service để lấy counts; Products không gọi ngược Vendors service. Truy vấn read projection dùng schema chung chỉ lấy trường public cần thiết, không truy cập repository module khác.

**Nghiệm thu:** admin tạo → chứng nhận verified → publish → public đọc; unpublish/hết hạn/offline làm mất khỏi storefront; không N+1.

## 13. Phase 7 — Promotions

**Thêm trong `modules/promotions/`:**

```text
promotions.module.ts
promotions.controller.ts
admin-promotions.controller.ts
promotions.service.ts
promotions.repository.ts
promotion.mapper.ts
promotions.openapi.ts
dto/create-flash-sale.dto.ts
dto/update-flash-sale.dto.ts
dto/add-flash-sale-product.dto.ts
dto/update-flash-sale-product.dto.ts
dto/query-flash-sale-products.dto.ts
errors/promotion.errors.ts
__tests__/
index.ts
```

**Admin:** GET/POST `/admin/flash-sales`; GET/PATCH/DELETE `/admin/flash-sales/:id`; POST `/admin/flash-sales/:id/products`; PATCH/DELETE `/admin/flash-sale-products/:id`; POST/DELETE `/admin/flash-sales/:id/publication`.

**Public:** GET `/flash-sales/current`, GET `/flash-sales/:id/products?page=1&limit=5`.

- [x] Active = published + startsAt <= now < endsAt.
- [x] Campaign response: id, name, slug, startsAt, endsAt, serverTime.
- [x] Card response: product, variantId, regularPriceMinor, salePriceMinor, currencyCode, discountPercent.
- [x] Cả hai giá thuộc cùng variant/currency; phần trăm tính từ giá.
- [x] No current campaign → data:null; không cần cron để kết thúc hiển thị.
- [x] Chặn overlap khi publish; khóa ổn định để chống race.
- [x] Giá thường thay đổi phải revalidate ưu đãi; không trả giảm giá âm/sai.
- [x] Promotions gọi ProductsService; không tạo vòng phụ thuộc ngược.
- [x] Chưa quota, reservation, sold progress; checkout sau này phải revalidate và snapshot giá.

**Nghiệm thu:** boundary-time tests pass, không lộ draft/expired, không dùng giá stale sau hết hạn.

## 14. Phase 8 — Content

**Thêm trong `modules/content/`:**

```text
content.module.ts
banners.controller.ts
stories.controller.ts
admin-banners.controller.ts
admin-stories.controller.ts
banners.service.ts
stories.service.ts
banners.repository.ts
stories.repository.ts
banner.mapper.ts
story.mapper.ts
content.openapi.ts
dto/create-banner.dto.ts
dto/update-banner.dto.ts
dto/query-banners.dto.ts
dto/create-story.dto.ts
dto/update-story.dto.ts
dto/query-stories.dto.ts
errors/content.errors.ts
__tests__/
index.ts
```

**Public:** GET `/banners?placement=HOME_HERO`, GET `/stories?isFeatured=true&page=1&limit=3`, GET `/stories/:slug`.

**Admin cho banners và stories:** list/detail/create/update/archive và POST/DELETE publication.

- [ ] Banner: title, description, desktop/mobile image, CTA có cấu trúc, sortOrder.
- [ ] StoryCard: id, slug, title, excerpt, cover, readingTimeMinutes, publishedAt, vendorSummary/province khi có.
- [ ] Detail thêm body và format.
- [ ] Publication kiểm tra asset, nội dung và target tồn tại/public hợp lệ.
- [ ] Thống nhất handling khi target bị unpublish sau đó; không để banner dẫn tới tài nguyên private.
- [ ] Bảo vệ render Markdown; không trả raw HTML tùy ý để frontend chèn trực tiếp.
- [ ] Tiêu đề section cố định vẫn thuộc i18n frontend.

**Nghiệm thu:** admin sửa/publish được, public không thấy draft; asset/CTA hợp lệ.

## 15. Phase 9 — Browsing sessions

**Thêm trong `modules/browsing-sessions/`:**

```text
browsing-sessions.module.ts
browsing-sessions.controller.ts
browsing-sessions.service.ts
browsing-sessions.repository.ts
browsing-session-cookie.factory.ts
browsing-session-cookie.interceptor.ts
browsing-session.decorator.ts
browsing-sessions.openapi.ts
errors/
__tests__/
index.ts
```

**API:** POST `/browsing-sessions`, DELETE `/browsing-sessions/current`.

- [ ] Token ngẫu nhiên, hash DB, cookie HttpOnly; không trả token cho localStorage.
- [ ] POST reuse session hợp lệ hoặc tạo mới theo contract, không tạo từ GET recommendations.
- [ ] TTL, revoke, cookie Secure/SameSite/Path phù hợp deployment và CSRF hiện tại.
- [ ] Resolver: JWT hợp lệ → USER; không JWT nhưng cookie hợp lệ → VISITOR; còn lại → ANONYMOUS fallback.
- [ ] Lookup token hash nội bộ giới hạn, không mở quyền public liệt kê browsing_sessions.
- [ ] Không tự nhập lịch sử visitor vào user khi login.
- [ ] Xoay/xóa phiên khi đổi tài khoản/logout; bàn giao frontend, kiểm tra backend lifecycle thực sự thực thi, không chỉ ghi hướng dẫn.
- [ ] Đồng bộ config/env example cho cookie name, TTL, retention.
- [ ] Xây tác vụ purge dữ liệu hết retention có entrypoint và just recipe rõ ràng khi triển khai; không xóa từ GET.

**Nghiệm thu:** không giả mạo/đọc phiên khác; guest hoạt động; login/logout không lẫn lịch sử.

## 16. Phase 10 — Recommendations

**Thêm trong `modules/recommendations/`:**

```text
recommendations.module.ts
recommendations.controller.ts
recommendations.service.ts
recommendations.repository.ts
recommendation-ranking.ts
recommendation.constants.ts
recommendations.openapi.ts
dto/record-product-interactions.dto.ts
dto/query-product-recommendations.dto.ts
errors/
__tests__/recommendation-ranking.spec.ts
__tests__/recommendations.service.spec.ts
index.ts
```

**API:** POST `/recommendations/interactions`, GET `/recommendations/products`.

Event payload: clientEventId, productId, eventType, occurredAt, source. Backend tự resolve user/visitor.

- [ ] Limit batch, rate limit, kiểm tra thời gian, chống trùng, kiểm tra product.
- [ ] Không dùng event client làm nguồn doanh số/review/payment.
- [ ] Lịch sử → affinity category/địa phương → candidates public → tính điểm/recency → diversity vendor → stable sort.
- [ ] Trọng số có tên, giải thích và unit tests; chưa LLM.
- [ ] Cold start dùng tuyển chọn rồi sản phẩm mới, vẫn áp dụng public eligibility.
- [ ] Meta rõ: page, limit, total, totalPages, mode, recommendationId, algorithmVersion.
- [ ] Snapshot Redis gắn đúng chủ thể và TTL; từ chối snapshot của chủ thể khác.
- [ ] Trang sau recheck public eligibility; định nghĩa rõ total snapshot và trường hợp card bị ẩn.
- [ ] Không share personalized response bằng public cache/CDN.
- [ ] Redis snapshot failure có hành vi rõ (recompute/fallback); DB failure không được giả thành empty.

**Nghiệm thu:** hai người/visitor có lịch sử khác nhận ranking phù hợp; chưa lịch sử fallback; không rò dữ liệu/cached IDs.

## 17. Phase 11 — Authorization và audit xuyên suốt

**Sửa:** `packages/shared-types/src/auth/ability.ts`, `packages/shared-types/test/ability.test.ts`; thêm subject thực sự cần như Category, MediaAsset, FlashSale, Banner, Story. Đồng bộ Product subject nếu dùng status thay isPublished.

- [ ] Admin routes kiểm tra Platform Admin/manage all, không chỉ manage Product.
- [ ] Kiểm tra instance bằng CASL subject khi có ownership.
- [ ] Scope public độc lập với vai trò đang đăng nhập.
- [ ] RLS và mapper đều bảo vệ thông tin riêng tư; không coi mapper là tenant isolation.
- [ ] Mỗi bảng mới có đúng một policy, không chỉ kiểm tra “không quá một”.
- [ ] Tránh vòng policy products/certifications/vendors; counts ở query riêng, không trong vendor policy.
- [ ] Audit create/publish/unpublish/verify/revoke/operation change trong transaction.
- [ ] Không audit raw token/PII; chỉ metadata cần thiết.

Public catalogs/content chỉ đọc eligible rows. Vendor chỉ quản lý dữ liệu sở hữu khi API được mở. User/visitor chỉ đọc/ghi hành vi của chính mình. Bảng phiên không public. Mọi admin-mode crossing có reason và quyền đã kiểm tra.

## 18. Phase 12 — OpenAPI và lỗi xuyên suốt

- [ ] DTO Zod strict; validate tất cả query/body/path.
- [ ] ApiTags/Operation/Response và operationId ổn định; public/admin security đúng.
- [ ] Domain errors rõ, ví dụ PRODUCT_NOT_FOUND, PRODUCT_NOT_PUBLISHABLE, PRODUCT_CERTIFICATION_INVALID, VENDOR_NOT_READY_FOR_SALE, MEDIA_NOT_VERIFIED, FLASH_SALE_TIME_CONFLICT, FLASH_SALE_PRICE_INVALID.
- [ ] Success list service trả `{ items, meta }`, interceptor đổi thành `{ data, meta }`; không double-envelope.
- [ ] Empty list data:[]; no campaign data:null; lỗi RFC 9457.
- [ ] POST tạo tài nguyên trả 201 + Location; DELETE 204 không body. POST reuse/session và publication có status được định nghĩa tường minh.
- [ ] Chạy `just contract` sau mỗi cụm API, review generated response không unknown.
- [ ] Commit/bàn giao cả openapi.json và generated.ts; không viết tay.

**Sửa `apps/api/src/app.module.ts`** để đăng ký module khi đã có slice dùng được. Config mới đồng bộ schema + example. Không thay đổi alias nếu alias hiện có đủ dùng.

## 19. Phase 13 — Tests xuyên suốt

File integration đề xuất dưới `apps/api/test/`:

```text
catalog.integration.spec.ts
products-public.integration.spec.ts
products-admin.integration.spec.ts
product-publication.integration.spec.ts
promotions.integration.spec.ts
content.integration.spec.ts
browsing-sessions.integration.spec.ts
recommendations.integration.spec.ts
```

- [ ] Draft/archived/offline/expired/revoked không public.
- [ ] Publish thiếu ảnh/variant/chứng nhận bị chặn.
- [ ] Vendor A không đọc/ghi dữ liệu private của B.
- [ ] Public INSERT/UPDATE/DELETE bị chặn.
- [ ] Customer/vendor không gọi admin routes.
- [ ] Giá nguyên, safe number, đúng variant; sort/pagination/count ổn định.
- [ ] Flash sale start/end và overlap race; fake timers cho thời gian.
- [ ] Media sai MIME/magic bytes/size/object missing.
- [ ] Content CTA/body invalid, draft visibility.
- [ ] Visitor token sai/hết hạn, session/account transitions.
- [ ] Event duplicate, timestamp invalid, ranking và cold start.
- [ ] Cache/snapshot không rò giữa actor; unpublish loại card ngay khi đọc lại.
- [ ] Response contract runtime khớp OpenAPI/envelope.
- [ ] Query counts hợp lý, không N+1; EXPLAIN với dữ liệu đại diện cho index mới.

Runtime RLS tests dùng boilerplate_app; owner chỉ setup fixture. Integration không chạy file song song theo cấu hình hiện tại. Không kiểm thử ghi trên DB dữ liệu thật.

## 20. Phase 14 — Commands và kiểm tra phát hành

**Thêm recipe trong `justfile` khi bắt đầu triển khai:**

```just
test-integration:
  pnpm --filter @repo/api test:integration
```

Recipe này **chưa tồn tại chỉ vì được ghi trong plan**. Thêm rồi mới chạy `just test-integration`.

### Mỗi nhóm schema

```bash
just db-generate
```

Review/bổ sung RLS và grants trong migration mới trước khi tiếp tục:

```bash
just up
just db-migrate
just test-integration
```

### Mỗi cụm API

```bash
just contract
just typecheck
just lint
just test
```

### Mỗi đợt hoàn chỉnh

```bash
just verify
just test-integration
just secrets
```

- [ ] Verify không thay integration tests; gitleaks cần được cài để chạy secrets.
- [ ] Review generated migration và schema drift trước apply; không reset database để che drift.
- [ ] Seed chỉ dev/reference data; review seed hiện có vì có logic cập nhật mật khẩu account mẫu.
- [ ] Không triển khai migrations trong container startup.
- [ ] Giữ working tree changes của Antigravity; không sửa frontend trong phần backend.
- [ ] Không tự commit/push/deploy chỉ vì hoàn tất một phase.

## 21. Phase 15 — Bàn giao Antigravity

| Đợt | Nội dung                                           |
| :-- | :------------------------------------------------- |
| 1   | Media, catalog và ProductCard contract             |
| 2   | Products public, vendor cards, admin publication   |
| 3   | Hero, flash sale, stories                          |
| 4   | Browsing sessions, event tracking, recommendations |
| 5   | Regression và HomePage tích hợp hoàn chỉnh         |

Mỗi đợt:

- [ ] Endpoint/query và generated types.
- [ ] Response mẫu từ API thật, nullable fields, error codes.
- [ ] Empty/loading/error behavior và pagination meta.
- [ ] Cookie/credentials/CSRF khi có.
- [ ] Điều kiện ẩn dữ liệu và những thao tác chưa được hỗ trợ.
- [ ] Frontend giữ meta, không copy server state sang Zustand.
- [ ] UI text qua i18n; design tokens/variants khớp Figma, không mã màu hardcode.
- [ ] Không hiển thị null rating thành 0 sao; không giả best-selling/24h/review filters.
- [ ] Countdown dùng serverTime + endsAt.
- [ ] Tracking đúng hành vi, chống gửi lặp; không tuyên bố cart đã hoạt động.

## 22. Nhật ký triển khai

Ghi bằng chứng khi hoàn thành một bước; không đánh dấu toàn phase khi mới tạo file.

| Ngày       | Phase/bước | File/PR/commit                          | Kiểm tra đã chạy                                       | Kết quả/vướng mắc                      | Bước tiếp theo                                                        |
| :--------- | :--------- | :-------------------------------------- | :----------------------------------------------------- | :------------------------------------- | :-------------------------------------------------------------------- |
| 2026-10-06 | 0          | Hai tài liệu docs/feature/homepage-*.md | Review contract, field semantics và đường dẫn tài liệu | Chốt baseline backend; chưa apply code | Người dùng triển khai Phase 1; frontend tiếp nhận contract ở Phase 15 |

### Tiêu chí hoàn thành toàn bộ lộ trình

- [ ] Admin nhập và xuất bản đủ nội dung cho các section HomePage.
- [ ] Storefront đúng public eligibility ở mọi vai trò đăng nhập.
- [ ] Personalization user/visitor hoạt động và không lẫn dữ liệu.
- [ ] Không lộ PII/private media; public không có quyền ghi.
- [ ] Không có số liệu kinh doanh hoặc lời hứa vận chuyển giả.
- [ ] Generated contract khớp runtime, frontend tích hợp không tự viết DTO.
- [ ] Required checks và integration pass; các giới hạn đã được bàn giao rõ.

## Bản chốt implementation đến Phase 6 — 2026-10-08

- Response Zod/OpenAPI, explicit input validation, RLS 0006, atomic certification,
  same-transaction mutation readback, category cycles/references, real vendor counts.
- R2 dùng staging private + normalized immutable key, khác bucket public; phải
  cấu hình/kiểm chứng Cloudflare thật trước khi bật nhập dữ liệu.
- API admin products dùng vendorSlug cho bộ lọc. Publication là endpoint riêng.
- ProductsService có batch cards/variants nhận tx cho Promotions/Recommendations.
- Test HTTP mới chạy luồng tạo → variant/image → certification → publish →
  storefront → revoke, cùng negative authorization/input/media/readiness.
- Ghi chú lịch sử: đợt Phase 6 chưa triển khai Promotions. Đợt 2026-10-09 đã bổ sung
  Phase 7; tiếp tục Phase 8 theo homepage-next-phases.md.
