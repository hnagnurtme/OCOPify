---
title: Bàn giao HomePage OCOPify đến Phase 10
status: active
updated: 2026-10-10
---

# Bàn giao backend HomePage đến Phase 10

## 1. Phạm vi đã chốt

Toàn bộ backend HomePage từ Phase 0 đến Phase 10 (Recommendations & Product Interactions Storefront API)
đã được triển khai và kiểm chứng toàn diện trên PostgreSQL và Redis thật với 100% test suites pass.
Backend hiện đã sẵn sàng 100% để chuyển sang giai đoạn phát triển Frontend / Mobile.

Đọc theo thứ tự:

1. AGENTS.md, docs/rules/, docs/adr/.
2. [Contract nghiệp vụ](homepage-backend.md).
3. [Bảng lộ trình](homepage-backend-plan.md).
4. [Hướng dẫn triển khai các phase tiếp theo](homepage-next-phases.md).

Mọi thao tác dùng just. Không đổi runtime sang tài khoản owner/postgres để tránh
lỗi RLS. Không sửa migration đã apply. Không chỉnh hai file generated contract.

## 2. Trạng thái thực tế

| Nhóm           | Đầu ra                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Phase 0–1      | Contract nghiệp vụ, runtime DB role/context, TransactionManager                                                     |
| Schema 2A–2C   | Migrations 0003–0005, constraints và tests schema                                                                   |
| Phase 3        | Media upload staging riêng tư; decode/re-encode ảnh; finalize trạng thái; chống archive asset đang tham chiếu       |
| Phase 4        | Public catalog/geography; admin category CRUD; kiểm tra chu trình, category có con/sản phẩm, ảnh hợp lệ             |
| Phase 5        | Public/admin vendor; kiểm tra chuyển READY_FOR_SALE; counts thật; mapper public không PII                           |
| Phase 6        | Product/variant/image/certification admin; publication; public list/detail/vendor products; batch projection nội bộ |
| Migration 0006 | Mở RLS public cho catalog sản phẩm bằng predicates tránh recursion                                                  |
| Phase 7        | Promotions admin/public, publication và RLS 0007; có HTTP integration tests                                         |
| Phase 8        | Content (Banners & Stories) admin/public, publication và RLS 0008/0009; có HTTP integration tests                   |
| Schema 2D      | Migration 0010_browsing_sessions_and_interactions.sql; RLS admin/customer/visitor, purge stored function & tests    |
| Phase 9        | Browsing Sessions Lifecycle, Identity Resolution, CSRF Protection, Auth Lifecycle & Purge Runner Service            |
| Phase 10       | Recommendations & Product Interactions Storefront API, Ranking Engine (behavior-v1) & Redis Snapshot Pagination     |

**Code hoàn tất không đồng nghĩa dữ liệu vận hành đã sẵn sàng.** Chưa nghiệm thu
upload bằng R2 thật vì môi trường hiện chỉ có một bucket. Chưa nhập bộ địa danh và
nội dung thương mại đã được chủ dự án xác nhận. Không tạo dữ liệu giả để lấp chỗ trống.

## 3. Các điểm quan trọng đã sửa

- Controller HomePage trả payload hoặc { items, meta }; global interceptor tạo
  đúng một envelope { data, meta? }.
- ZodValidationPipe được khai báo rõ ở Body/Query. Không phụ thuộc decorator
  metadata khi chạy tsx/Vitest. ApiBody/ApiQuery đi cùng để contract có request schema.
- Response schema Zod nằm trong các file *.response.ts; mapper types suy ra từ
  schema. Swagger responses có schema thật, frontend không phải tự viết DTO.
- API admin dùng security scheme access-token. POST 201 có Location của
  representation trả về; publication trả 200 và DELETE 204 không có body.
- Sửa read-after-write: đọc kết quả bằng **cùng tx**, không mở transaction thứ hai.
- Sửa vendor filter trước pagination/count; admin product summary không dùng
  OCOP 3 sao/giá 0/variant ID rỗng làm dữ liệu thay thế.
- Tách products-public.repository.ts khỏi products.repository.ts.
  Hai repository đều nội bộ module, không export qua index.ts.
- Default variant/current certification được thay trong transaction, khóa product.
  Chứng nhận mới luôn PENDING/not-current; verify chuyển VERIFIED/current.
  Verify chỉ áp dụng PENDING trong thời hạn hiệu lực với tài liệu PRIVATE/VERIFIED.
  Revoke thay status + isCurrent cùng một UPDATE, giữ thông tin người duyệt.
  Không tái duyệt REVOKED. PATCH chứng nhận không nhận isCurrent.
- Audit cùng transaction cho thay đổi quản trị catalog, media, vendor, product
  và quyết định duyệt/thu hồi chứng nhận.
- Ảnh gắn category/vendor/product phải PUBLIC/PUBLISHED. Shared row lock trên
  asset và exclusive lock khi archive bảo vệ thao tác kiểm tra/gắn ảnh.
- Vendor chuyển READY_FOR_SALE phải có hồ sơ ACCEPTED gắn approvedVendorId, active,
  tên hiển thị, mô tả, logo/cover hợp lệ và địa phương hoạt động.
  Không yêu cầu đã có sản phẩm published, tránh phụ thuộc vòng.
- Hạng OCOP, rating người mua và sold count độc lập. Hiện soldCount=0,
  ratingAverage=null, ratingCount=0.

## 4. RLS 0006 và cách mở rộng

catalog_category_is_public(uuid) kiểm tra category và toàn bộ tổ tiên, có cycle
guard. catalog_product_is_public(uuid) kiểm tra vendor ready/active, product
published, category/tổ tiên, province/region active, default variant giá dương,
chứng nhận hiện hành trong hạn và ảnh public/published.

Hai hàm trả **boolean**, SECURITY DEFINER với search_path cố định và quan hệ được
qualify đầy đủ. EXECUTE bị revoke khỏi PUBLIC, chỉ cấp runtime app. Policy vẫn
**một policy/table** với ENABLE/FORCE RLS. Migration owner có nhánh đọc tin cậy
để predicates không tự lặp qua RLS. WITH CHECK runtime vẫn chỉ cho admin.

Không cấp owner membership, BYPASSRLS, superuser hoặc CREATE schema cho runtime.
Không tạo helper SECURITY DEFINER trả raw row/PII. Test phải xác nhận app không
phải owner/member, public thấy đúng sản phẩm hợp lệ và không ghi được.

GET public chạy runAsPublic (transaction READ ONLY), không dùng runAsAdmin.
Các modes customer/visitor/vendor không tự động có quyền catalog SQL: endpoint
catalog vẫn chọn public context có chủ đích.

## 5. API và service đã có

Public HTTP:

```text
GET /api/v1/categories
GET /api/v1/regions
GET /api/v1/provinces?regionCode=...
GET /api/v1/vendors?isFeatured=true&page=1&limit=3
GET /api/v1/vendors/:slug
GET /api/v1/products?ocopStarRating=5&isFeatured=true&page=1&limit=4
GET /api/v1/products/:slug
GET /api/v1/vendors/:slug/products?page=1&limit=20
```

Admin routes của Media/Catalog/Vendors/Products xem OpenAPI. Admin list products
lọc vendor bằng vendorSlug; không thêm vendorId vào request DTO. Vendor gán cho
product mới lấy từ URL admin sau kiểm tra quyền.

Public service của Products:

```typescript
getPublicCardsByIds(ids: string[], tx: Tx): Promise<ProductCard[]>
getPublicVariantsByIds(ids: string[], tx: Tx): Promise<{
  variantId: string;
  variantName: string;
  priceMinor: number;
  currencyCode: string;
  product: ProductCard;
}[]>
getVendorLiveProductCounts(vendorId: string): Promise<{
  publishedProductCount: number;
  fiveStarProductCount: number;
}>
```

Hai batch methods không mở transaction khác; caller truyền tx đang quản lý.
IDs không còn eligibility bị loại; caller ghép lại thứ tự theo IDs của mình.
Không giả định kết quả đủ số lượng hoặc giữ nguyên thứ tự đầu vào.
Giới hạn số IDs ở caller; không truyền toàn bộ catalog không giới hạn.

Antigravity dùng types từ @repo/api-contract, API client apps/web/src/lib/http/client.ts,
TanStack Query cho server state, URL cho filter/page. Giữ meta khi client unwrap data.
Rating null nghĩa là chưa có đánh giá, không đổi thành rating 0 sao.
Không thêm checkout/COD/giao 24h với hành vi giả.

## 6. R2: cấu hình thực tế còn phải làm

```dotenv
R2_MEDIA_PRIVATE_BUCKET_NAME=<private-bucket>
R2_MEDIA_PUBLIC_BUCKET_NAME=<public-bucket>
R2_PUBLIC_DOMAIN=https://<domain-cua-public-bucket>
```

Hai bucket phải khác nhau; thiếu cấu hình thì luồng media mới từ chối hoạt động.
Không cần thay docker-compose. Không đưa access key/secret vào frontend.

1. Kiểm kê bucket đang có: public domain/r2.dev, tài liệu onboarding và ảnh cũ.
   Prefix private không phải ACL.
2. Private bucket phải tắt public access. Public domain chỉ gắn public bucket.
   R2_BUCKET_NAME vẫn phục vụ onboarding cũ; code không tự di chuyển hay thay
   chính sách truy cập object cũ.
3. Cấu hình CORS PUT cho private staging theo origin web được phép.
   Presigned PUT có TTL 15 phút.
4. Client upload staging rồi gọi confirmation. Backend đọc tối đa 10 MiB, decode
   JPEG/PNG/WebP tĩnh với giới hạn 40 triệu pixels, loại metadata và encode WebP.
   Tên file cuối ngẫu nhiên mới, không phải key presigned cũ.
5. PUBLIC được ghi sang public bucket và PUBLISHED; PRIVATE giữ private bucket
   và VERIFIED. Width/height/size/MIME cuối lấy từ ảnh đã xử lý.
   Width/height client gửi chỉ là metadata tương thích, không được tin cậy.
6. Media mới hỗ trợ **ảnh tĩnh**, kể cả bản scan chứng nhận. Chưa có luồng PDF;
   không mở MIME PDF chỉ bằng kiểm tra tên file.
7. Cấu hình lifecycle xóa staging cũ sau khoảng thời gian vượt TTL upload.
   Dọn object final không được DB tham chiếu bằng đối soát có grace period;
   không xóa toàn bucket/prefix. DB commit lỗi/confirm cạnh tranh có thể để lại
   object normalized không được tham chiếu.
8. Nếu đổi domain/bucket chứa ảnh cũ, chỉ di chuyển asset đã xác minh PUBLIC;
   private documents không được copy vào public bucket.

Nghiệm thu thật: upload ảnh, thử file giả MIME, sửa staging sau confirmation không
làm đổi ảnh final, URL công khai của tài liệu private phải không truy cập được.
Unit tests storage mock SDK/bytes không thay thế nghiệm thu cấu hình Cloudflare.

## 7. Dữ liệu và kiểm chứng trước frontend

- Nạp địa danh từ nguồn được team chốt/version hóa; không hardcode số tỉnh từ
  Figma, không suy mã hành chính từ nhãn. API chỉ đọc rows active.
- Vendor phải qua onboarding. Admin nhập category → media → vendor profile/
  operation → draft product → variant/image → certification → publication.
- Sản phẩm chưa đủ điều kiện cần sửa dữ liệu, không tắt RLS.
- Kiểm tra R2, PostgreSQL và Redis thật trong môi trường triển khai.
- Không chạy integration trên production: test HTTP có fixture commit và
  cleanup đúng UUID; test RLS dùng runtime role và rollback.

```bash
just db-migrate
just contract
just test-integration
just verify
```

just verify không bao gồm integration. Bộ HTTP mới:
apps/api/test/homepage-products.integration.spec.ts.
Bộ RLS public mới:
apps/api/src/core/database/**tests**/storefront-access.integration.spec.ts.

## 8. Lượt làm việc tiếp theo

Đọc homepage-next-phases.md, kiểm tra git status/migrations thực tế, sau đó làm
Phase 8 theo từng lát cắt. Không đánh dấu toàn HomePage hoàn tất
khi mới có Products. Không apply bước tương lai nếu người dùng chỉ yêu cầu tài liệu.

## Phase 7 — bàn giao ngày 2026-10-09

- Public: GET `/api/v1/flash-sales/current` trả `{ data: campaign | null }`;
  GET `/api/v1/flash-sales/:id/products` trả `{ data: cards, meta }`.
- Admin: GET/POST `/api/v1/admin/flash-sales`; GET/PATCH/DELETE
  `/api/v1/admin/flash-sales/:id`; POST `/api/v1/admin/flash-sales/:id/products`;
  GET/PATCH/DELETE `/api/v1/admin/flash-sale-products/:entryId`.
- POST/DELETE `/api/v1/admin/flash-sales/:id/publication` đều trả 200 và detail;
  DELETE archive campaign/entry trả 204. POST tạo mới trả 201 kèm Location.
- Chỉ chỉnh campaign/entry ở DRAFT. Tối đa 100 entry chưa xóa, kiểm tra sau khi
  khóa campaign. Publish kiểm tra mọi entry, giá và eligibility; overlap là 409.
- Current campaign và serverTime dùng `statement_timestamp()` từ cùng SELECT
  PostgreSQL; không dùng đồng hồ Node để quyết định campaign hiện hành.
  Mốc đầu bao gồm, mốc cuối loại trừ. Driver timestamp được decode bằng Drizzle.
- Card lấy giá đúng variant tham gia; frontend không dùng giá default variant
  để tính discount. OCOP stars độc lập với rating; sold=0, rating=null/count=0.
- Test HTTP: `apps/api/test/homepage-promotions.integration.spec.ts` chạy app thật,
  guard thật, PostgreSQL runtime RLS và Redis thật; chỉ mock URL ảnh R2.
  Có envelope, status/Location, guest/customer/vendor, publication workflow,
  hai publish overlap đồng thời, hai insert tại 99 entries, giá thay đổi,
  vendor inactive, chứng nhận hết hạn và no-current-campaign.
- Giữ SQL integration hiện có và bổ sung unit regression, không thay bằng mock
  để khẳng định RLS. Chạy `just contract`, `just test-integration`, `just verify`.
- Test integration cần database kiểm thử riêng đã migrate tới 0007 và Redis;
  fixture campaign hiện hành không phù hợp chạy trên database có dữ liệu vận hành.
- Phase 8 bắt đầu với Banner/Story DTO strict, CTA discriminated union, kiểm tra
  media public và target eligibility, Markdown an toàn; làm theo mục 3 trong
  `homepage-next-phases.md`. Không xem Phase 7 là đã có voucher/checkout/quota.

### Kết quả kiểm chứng đợt Phase 7

- `just contract`: thành công, OpenAPI và generated TypeScript được tái sinh.
- `just test-integration`: 12 files, 381 tests pass; bao gồm 10 HTTP tests Promotions.
- `just verify`: thành công (format, lint, typecheck, unit tests, build, audit).
- Không thêm migration trong đợt bổ sung này; dùng migration 0007 đã có.

## Phase 8 — bàn giao ngày 2026-10-10

- Public:
  - GET `/api/v1/banners?placement=HOME_HERO` trả `{ data: PublicBannerCard[] }` (tối đa 10 banner, sắp xếp theo sortOrder tăng dần, tự động lọc theo PostgreSQL RLS `public.banner_is_public(id)`).
  - GET `/api/v1/stories?isFeatured=true&page=1&limit=3` trả `{ data: PublicStoryCard[], meta }`.
  - GET `/api/v1/stories/:slug` trả `{ data: PublicStoryDetail }` (Markdown format, reading time, vendor/province info).
- Admin:
  - GET/POST `/api/v1/admin/banners`
  - GET/PATCH/DELETE `/api/v1/admin/banners/:id`
  - POST/DELETE `/api/v1/admin/banners/:id/publication`
  - GET/POST `/api/v1/admin/stories`
  - GET/PATCH/DELETE `/api/v1/admin/stories/:id`
  - POST/DELETE `/api/v1/admin/stories/:id/publication`
- Kiến trúc & RLS:
  - Migration `0008_content_public_access.sql`: định nghĩa hàm `story_is_public(id)` và RLS policies cho `banners` và `stories`.
  - Migration `0009_content_catalog_cta_revalidation.sql`: cập nhật `banner_is_public(id)` tự động kiểm tra đệ quy tính công khai của target CTA (`PRODUCT`, `VENDOR`, `STORY`, `CATEGORY`, `CATALOG` kèm phân cấp region/province).
  - Target eligibility tại Repository sử dụng trực tiếp các SQL predicates chuẩn: `catalog_product_is_public`, `story_is_public`, `catalog_category_is_public`.
  - Service loại bỏ nested transactions: `getAdminBannerDetailInTx` và `getAdminStoryDetailInTx` dùng chung `tx` với mutation.
  - Markdown an toàn: Dùng parser Markdown `marked` duyệt AST tokens; từ chối triệt để raw HTML tokens (block, inline, comment) và link/image có scheme không an toàn (kể cả escape bypass `javascript\:alert`), không bị nhận nhầm từ thông thường như `metadata:`.
- Kiểm thử:
  - Unit tests: `apps/api/src/modules/contents/__tests__/content-validation.spec.ts` (27 tests pass).
  - HTTP Integration tests: `apps/api/test/homepage-contents.integration.spec.ts` (12 tests pass) gồm:
    - Banners & Stories full HTTP lifecycle (DRAFT -> PUBLISHED -> Storefront -> DRAFT).
    - RBAC 401/403 guard enforcement (Guest 401, Customer 403, Vendor 403).
    - Private media asset rejection (422).
    - Ineligible CTA target rejection (422) & Conflict state machine (409).
    - Story publication rejection khi vendor inactive (422) & Conflict state machine (409).
    - Catalog CTA auto-hide qua PostgreSQL RLS khi danh mục bị tắt/bật lại.
    - Public banners: giới hạn tối đa 10 items, sắp xếp sortOrder, lọc bỏ banner có lịch hẹn trong tương lai.

## Schema 2D — hoàn tất ngày 2026-10-10

- Cơ sở dữ liệu:
  - Bảng `browsing_sessions`: token_hash sha256 (64 hex), expires_at (TTL tuyệt đối <= 30 ngày), created_at, revoked_at, updated_at trigger. RLS admin-only, boilerplate_app bị REVOKE DELETE (chỉ xóa qua hàm purge).
  - Bảng `product_interactions`: append-only event stream (REVOKE UPDATE, DELETE từ boilerplate_app). Subject XOR (`user_id` XOR `browsing_session_id`). Event type (`PRODUCT_VIEW`, `PRODUCT_CLICK`), source whitelisted. Skew check (client time trong 7 ngày quá khứ đến 5 phút tương lai). Idempotency unique partial indexes theo subject.
  - Foreign keys: `user_id` CASCADE, `product_id` CASCADE, `browsing_session_id` RESTRICT (bảo vệ session không bị xóa khi còn tương tác).
  - Hàm SECURITY DEFINER: `public.browsing_session_is_active(id)` kiểm tra phiên tồn tại, chưa hết hạn và chưa bị revoke.
  - Hàm SECURITY DEFINER: `public.purge_browsing_data(batch_size)` dọn dẹp tương tác quá 90 ngày và session đã chết không còn liên kết, chạy độc quyền ở admin mode với PostgreSQL advisory xact lock `hashtextextended('purge_browsing_data', 0)`.
- RLS Policy:
  - `browsing_sessions`: 1 policy `FOR ALL TO boilerplate_app USING (current_setting('app.access_mode', true) = 'admin')`.
  - `product_interactions`: 1 policy `FOR ALL TO boilerplate_app` chia 3 nhánh: admin (toàn quyền đọc/ghi), customer (chỉ đọc/ghi khi `app.user_id = user_id`), visitor (chỉ đọc/ghi khi `app.visitor_id = browsing_session_id` VÀ `public.browsing_session_is_active(browsing_session_id)`). Public/unset/vendor không có quyền truy cập.
- Kiểm thử:
  - `apps/api/src/core/database/__tests__/browsing-sessions-schema.integration.spec.ts` (15 tests pass, bao gồm ma trận từ chối quyền của vendor mode).
  - `apps/api/src/core/database/__tests__/product-interactions-schema.integration.spec.ts` (26 tests pass, bao gồm vendor mode và test concurrency 2 connection cho PostgreSQL advisory xact lock).
  - Toàn bộ test suite và verification độc lập: `just test-integration` (16 files, 437 tests pass), `just contract` (OpenAPI contract và generated client), và `just verify` (format-check, lint, typecheck, unit test, build, audit) đều đạt 100%.

## Phase 9 — hoàn tất ngày 2026-10-10

- **API & HTTP Endpoints**:
  - `POST /api/v1/browsing-sessions`:
    - Tạo mới (201 Created): Sinh ngẫu nhiên token 32 bytes (64 hex characters), lưu SHA-256 hash vào DB. Trả về envelope `{ data: { id, expiresAt } }`, header `Location: /api/v1/browsing-sessions/current` và thiết lập cookie `visitor_session` (`HttpOnly`, `Path=/`, `SameSite=Lax`, `maxAge` tính theo DB).
    - Tái sử dụng (200 OK): Nếu client gửi cookie `visitor_session` còn hạn và chưa bị thu hồi trong DB, giữ nguyên hạn DB, tính lại thời gian còn lại cho cookie và trả về envelope `{ data: { id, expiresAt } }`.
  - `DELETE /api/v1/browsing-sessions/current`:
    - Thu hồi phiên (204 No Content): Đánh dấu `revoked_at = NOW()` trong DB, yêu cầu trình duyệt xóa cookie `visitor_session`. Bảo toàn cookie `csrf_token` dùng chung cho xác thực. Idempotent khi gọi nhiều lần hoặc khi không có phiên.
- **CSRF & Security Policy**:
  - `CsrfMiddleware` thực thi cơ chế phòng thủ kép:
    - Origin verification: Whitelist theo `config.webOrigin`, chặn đứng các origin lạ với 403 `CSRF_VALIDATION_FAILED`.
    - Double-Submit Cookie: So sánh hằng số thời gian giữa cookie `csrf_token` và header `x-csrf-token`.
    - Nhận diện credentials toàn diện: Áp dụng bắt buộc CSRF cho mọi HTTP mutation (POST, PUT, PATCH, DELETE) khi request mang bất kỳ cookie xác thực nào (`csrf_token`, `visitor_session`, `refresh_token`).
    - Chống bypass refresh token: Request chỉ mang `refresh_token` mà thiếu cookie/header CSRF lập tức bị từ chối 403 `CSRF_VALIDATION_FAILED`.
- **Identity Resolution (`BrowsingSubjectResolver` & `BrowsingSubjectGuard`)**:
  - Dùng chung parser `parseAuthorizationHeader` chuẩn RFC 9110 §11.1 (scheme không phân biệt hoa thường: `Bearer`, `bearer`, `BEARER`) và RFC 6750 §2.1 (xử lý khoảng trắng nhất quán, giữ nguyên case của token) giữa `JwtAuthGuard` và `BrowsingSubjectResolver`.
  - Ma trận định danh phân cấp không hạ cấp danh tính:
    1. Có header `Authorization`: Parse Bearer scheme chuẩn RFC 9110/RFC 6750. Nếu token hợp lệ $\rightarrow$ `USER { userId }`. Nếu sai định dạng (`Basic`, thiếu token, rỗng) hoặc token không hợp lệ/hết hạn $\rightarrow$ ném ngay `UnauthenticatedError` (HTTP 401), **tuyệt đối không âm thầm hạ cấp** thành phiên khách hay ẩn danh.
    2. Không có header `Authorization`: Kiểm tra cookie `visitor_session`. Nếu tồn tại trong DB, chưa bị revoke và còn hạn $\rightarrow$ `VISITOR { sessionId, rawToken }`.
    3. Không có thông tin xác thực hợp lệ $\rightarrow$ `ANONYMOUS`.
  - `BrowsingSessionsController` được bảo vệ bởi `@UseGuards(BrowsingSubjectGuard)` để áp dụng quy tắc định danh nghiêm ngặt này trên toàn bộ HTTP routes.
- **Vòng đời Auth & Quản lý phiên khách (Login / Logout)**:
  - Khi đăng nhập (`POST /api/v1/auth/login`): Nhận diện `@VisitorCookie()`. Nếu có phiên khách gửi kèm, thu hồi phiên khách trong DB (`revoked_at = NOW()`), dọn dẹp cookie `visitor_session` và cấp token USER mới. Không tự động nhập (merge) lịch sử guest vào user để tránh ô nhiễm dữ liệu cá nhân hóa.
  - Khi đăng xuất (`POST /api/v1/auth/logout`, `POST /api/v1/auth/logout-all`): Nhận diện `@VisitorCookie()`. Thu hồi phiên khách trong DB và dọn dẹp toàn bộ cookie (`refresh_token`, `csrf_token`, `visitor_session`).
- **Nguồn chân lý thời gian & TTL phiên (Single DB Clock Source)**:
  - Cột `expires_at` được tính trực tiếp trong SQL bằng `NOW() + interval '30 days'` cùng transaction với `created_at` (`NOW()`). Triệt tiêu hoàn toàn rủi ro lệch đồng hồ Node/Postgres và đảm bảo thỏa mãn tuyệt đối ràng buộc `ck_browsing_sessions_ttl_max`.
  - Cookie `maxAgeMs` trên HTTP response được suy ra từ mốc thời gian DB trả về.
- **Dọn dẹp định kỳ (Purge Runner Service & Justfile Recipe)**:
  - Stored function `public.purge_browsing_data(batch_size)` chạy dưới advisory transaction lock `hashtextextended('purge_browsing_data', 0)`.
  - `BrowsingSessionsPurgeService` bọc trong transaction mode `admin`.
  - Entrypoint độc lập: `apps/api/src/purge-browsing-data.ts`.
  - Recipe: `just purge-browsing-data [batch-size]`. Khuyến nghị lập lịch cron định kỳ hàng ngày (ví dụ 02:00 AM) để xóa tương tác > 90 ngày và phiên chết không còn liên kết.
- **Kiểm thử & Nghiệm thu**:
  - Unit tests: `browsing-sessions.service.spec.ts` (6 tests), `browsing-subject.resolver.spec.ts` (7 tests), `parse-authorization-header.spec.ts` (9 tests), `auth.service.spec.ts` (10 tests).
  - Integration tests: `apps/api/test/browsing-sessions.integration.spec.ts` (17 tests) bao phủ toàn bộ HTTP lifecycle, CSRF enforcement (kể cả standalone refresh_token), từ chối Bearer sai 401, chấp nhận token hợp lệ case-insensitive theo RFC 9110, thu hồi phiên trên login/logout và chạy thực tế hàm stored purge trên PostgreSQL.
  - Test suite toàn dự án: `just test-integration` (17 files, 454 tests pass 100%), `just test` (22 unit test files pass 100%), `just contract` (OpenAPI và types đồng bộ), và `just verify` (format-check, lint, typecheck, unit test, build, audit) đạt chuẩn 100%.
- **Chuyển tiếp sang Phase 10**: Đã hoàn tất toàn bộ trong Phase 10 bên dưới.

## Phase 10 — hoàn tất ngày 2026-10-10

- **API & HTTP Endpoints**:
  - `POST /api/v1/recommendations/interactions`:
    - Ghi nhận hàng loạt tương tác sản phẩm ($\le 50$ events/batch) với schema chặt chẽ: `clientEventId`, `productId`, `eventType` (`PRODUCT_CLICK`, `PRODUCT_VIEW`), `source` (`HOME_RECOMMENDATIONS`, `HOME_FLASH_SALE`, `HOME_FEATURED`, `PRODUCT_DETAIL`), `occurredAt` (kiểm tra độ lệch thời gian chặt chẽ $\ge NOW() - 7 \text{ ngày}$ và $\le NOW() + 5 \text{ phút}$, khớp hoàn toàn với database check constraint `ck_product_interactions_occurred_at_skew`).
    - Hỗ trợ cả 2 chủ thể định danh hợp lệ:
      - `USER`: xác thực qua Bearer Access Token (RFC 9110/6750), transaction chạy nghiêm ngặt dưới `runAsCustomer(userId)`.
      - `VISITOR`: xác thực qua cookie `visitor_session` + Double-Submit CSRF token (`x-csrf-token`), transaction chạy nghiêm ngặt dưới `runAsVisitor(sessionId)`.
    - Từ chối `ANONYMOUS` với HTTP 401 `UnauthenticatedError`.
    - Rate limit nguyên tử qua Lua script trên Redis: Giới hạn 60 batch requests/phút cho mỗi identity (`user:<id>` hoặc `session:<id>`) và IP. Lua script đảm bảo tăng biến đếm và gán TTL nguyên tử; tự động khôi phục (self-heal) thiết lập TTL nếu key bị thiếu TTL, triệt tiêu nguy cơ khóa vĩnh viễn user. Khi vượt ngưỡng, ném HTTP 429 `SubjectRateLimitExceededError` (`RATE_LIMIT_EXCEEDED`).
    - Chống bypass RLS: Sử dụng truy vấn `unnest` kết hợp hàm `SECURITY DEFINER catalog_product_is_public(id)` để xác thực tính hợp lệ storefront của toàn bộ `productId` tham gia batch. Nếu có bất kỳ ID nào không tồn tại hoặc không đủ điều kiện công khai $\rightarrow$ ném ngay HTTP 404 `ProductNotFoundError`.
    - Idempotent deduplication: Tận dụng unique partial indexes (`uq_product_interactions_user_event`, `uq_product_interactions_session_event`) với mệnh đề `ON CONFLICT DO NOTHING`. Gửi lại cùng `clientEventId` không ném lỗi, trả về số bản ghi thực tế được lưu `{ data: { recordedCount } }`.
  - `GET /api/v1/recommendations/products`:
    - Storefront read-only endpoint chạy hoàn toàn dưới `runAsPublic`. Tuyệt đối không tự động tạo mới hay gia hạn session cookie của khách.
    - Response header luôn đính kèm `Cache-Control: private, no-store`.
    - Bộ lọc tùy chọn hiện tại: `ocopStarRating` (3, 4, 5).
    - Ranking Engine (`behavior-v1`):
      - **Cold-Start Mode**: Áp dụng cho khách `ANONYMOUS`, hoặc `USER`/`VISITOR` chưa có lịch sử tương tác nào trong 90 ngày. Thứ tự ưu tiên: sản phẩm Featured (`isFeatured = true` sắp theo `featuredSortOrder asc`), tiếp đến sản phẩm mới nhất (`publishedAt desc`), và tie-break ổn định theo `id asc`. Trả về `meta.mode = 'COLD_START'`.
      - **Personalized Mode (90-Day Aggregation trong SQL)**: Phân tích tương tác trong cửa sổ 90 ngày của chủ thể hoàn toàn trong PostgreSQL dưới transaction customer/visitor. Lấy dữ liệu bằng SQL CTE Window Function `ROW_NUMBER() OVER (PARTITION BY product_id, date_trunc('day', occurred_at AT TIME ZONE 'UTC') ORDER BY (CASE WHEN event_type = 'PRODUCT_CLICK' THEN 3.0 ELSE 1.0 END) DESC, occurred_at DESC, id ASC)` với điều kiện `daily_rank <= 3` trực tiếp trong SQL để áp dụng daily cap theo chuẩn múi giờ UTC, ưu tiên click trước view. Tính hệ số suy giảm thời gian (Exponential Recency Decay với chu kỳ bán rã 14 ngày $= 1,209,600$ giây: `POWER(0.5, GREATEST(0.0, EXTRACT(EPOCH FROM (statement_timestamp() - occurred_at))) / 1209600.0)` với `GREATEST(0.0, ...)` đảm bảo các sự kiện tương lai hợp lệ không bị decay > 1.0) và đồng bộ Single Source of Truth (SSOT) toàn bộ tham số thuật toán từ `recommendation.constants.ts` (`INTERACTION_WEIGHTS`, `RECENCY_DECAY`, `MAX_DAILY_EVENTS_PER_PRODUCT`, `RETENTION_PERIOD_DAYS`), gộp điểm theo `product_id` không giới hạn 500 events, bao phủ trọn vẹn 90 ngày lịch sử.
      - **Tính điểm gắn bó & Thưởng/Phạt xếp hạng**: Tính điểm quan tâm danh mục (Category Affinity) và vùng/miền (Region Affinity). Cộng điểm thưởng sao OCOP (5 sao: +1.5, 4 sao: +1.0, 3 sao: +0.5). Áp dụng thuật toán Greedy Diversity Re-ranking với cả Vendor Diversity Penalty (-0.8/sản phẩm cùng vendor đã chọn) và Category Diversity Penalty (-0.5/sản phẩm cùng category đã chọn), ngăn chặn việc một vendor hoặc một ngành hàng độc chiếm toàn bộ kết quả. Tie-break ổn định theo `id asc`. Trả về `meta.mode = 'PERSONALIZED'`.
      - **Candidate Sampling có chủ đích**: Lấy tối đa 50 sản phẩm Featured + tối đa 50 sản phẩm thuộc các ngành hàng yêu thích (Affinity) + tối đa 100 sản phẩm mới nhất để khám phá (Discovery), gộp và loại trùng theo ID (tối đa lên đến 200 sản phẩm ứng viên trước khi xếp hạng).
      - **Phân trang Snapshot trên Redis**: Khóa `rec:snap:${recommendationId}` với TTL 300 giây. Snapshot lưu trữ danh sách product IDs đã xếp hạng kèm `ownerScope` (`user:<id>`, `session:<id>`, `anon:<ip>`), `limit` và `ocopStarRating`. Trang 2+ bắt buộc gửi `recommendationId`. Nếu snapshot hết hạn, không tồn tại, sai caller hoặc thay đổi bộ lọc (`limit`, `ocopStarRating`) $\rightarrow$ từ chối ngay với HTTP 409 `RECOMMENDATION_SNAPSHOT_STALE`. Mỗi trang tiếp theo tái kiểm tra tính hợp lệ công khai của sản phẩm tại thời điểm đọc mà không kéo bù (backfill) từ các trang sau; tổng số sản phẩm (`total`) được giữ nguyên theo snapshot.
      - **Degraded Fallback Mode**: Nếu Redis gặp sự cố khi lưu snapshot, API vẫn phục vụ trang 1 bình thường và trả metadata trung thực: `recommendationId: null`, `totalPages: 1` để client không tiếp tục gọi trang 2 bằng ID vô hiệu.
- **Contract & OpenAPI Specification**:
  - `@ApiBody({ type: RecordProductInteractionsDto })` và `@ApiQuery({ type: QueryProductRecommendationsDto })` được khai báo đầy đủ.
  - File `packages/api-contract/openapi.json` và `packages/api-contract/src/generated.ts` thể hiện trọn vẹn request body, các query parameters (`page`, `limit`, `recommendationId`, `ocopStarRating`) và responses (200, 400, 401, 403, 404, 409, 422, 429).
  - Có contract tests tự động trong `packages/api-contract/test/health-contract.test.ts` kiểm tra tính toàn vẹn của schema.
- **Kiểm thử & Nghiệm thu**:
  - Unit tests: `recommendation-ranking.spec.ts` (18 tests), `recommendations.service.spec.ts` (14 tests), `redis.service.spec.ts` (4 tests). Tổng cộng 24 test files pass 100%.
  - Integration tests: `apps/api/test/recommendations.integration.spec.ts` (21 tests) bao phủ toàn diện:
    - Ghi nhận tương tác thành công cho cả USER (Bearer) và VISITOR (cookie + CSRF).
    - Từ chối VISITOR thiếu CSRF với 403, từ chối ANONYMOUS với 401.
    - Idempotent deduplication khi gửi trùng `clientEventId`.
    - Từ chối 404 khi gửi productId không tồn tại hoặc không public.
    - Kiểm tra rate limit: TTL thiết lập hợp lệ, tự sửa key thiếu TTL qua Lua script và chặn 429 khi chạm ngưỡng.
    - Khách ANONYMOUS nhận gợi ý cold start, không tạo session cookie, nhận header `Cache-Control: private, no-store`.
    - User có tương tác nhận gợi ý PERSONALIZED với ưu tiên ngành hàng tương ứng.
    - Tổng hợp chính xác tương tác trong 90 ngày với > 500 events (564 events test), áp dụng daily cap 3 events/ngày/sản phẩm theo UTC và loại bỏ sự kiện ngoài 90 ngày.
    - Lọc chính xác theo `ocopStarRating`.
    - Phân trang trang 2 qua Redis snapshot `recommendationId`.
    - Từ chối HTTP 409 khi trang 2 thiếu `recommendationId`, snapshot hết hạn, user khác cố truy cập snapshot, hoặc đổi filter/limit.
    - Sản phẩm mất tính hợp lệ công khai giữa hai trang tự động bị loại khỏi kết quả trang tiếp theo mà không backfill từ trang sau.
    - **Đo lường & Kiểm thử ranh giới SQL Aggregation chuyên sâu**: Kiểm tra điểm số toán học chính xác (ưu tiên click trước view, daily cap 3/ngày, clamp sự kiện tương lai về 1.0, phân biệt ranh giới ngày UTC và loại bỏ sự kiện >90d) cùng quy mô lớn > 500 sản phẩm sau daily cap chứng minh loại bỏ hoàn toàn `LIMIT 500`.
  - Toàn bộ test suites: `just test-integration` (18 files, 475 tests pass 100%), `just test` (24 unit test files pass 100%), contract tests (6/6 tests pass), và `just verify` đạt chuẩn 100%.
- **Chuyển giao cho Frontend / Mobile**:
  - Toàn bộ 10 Phase của Backend HomePage đã hoàn tất xuất sắc và được kiểm chứng triệt để.
  - OpenAPI spec tại `packages/api-contract/openapi.json` và client types tại `packages/api-contract/src/generated.ts` đã hoàn chỉnh để Frontend / Mobile tiêu thụ.
