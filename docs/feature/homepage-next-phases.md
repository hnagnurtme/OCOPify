---
title: Hướng dẫn triển khai HomePage sau Phase 8
status: ready-for-implementation
updated: 2026-10-10
---

# Triển khai HomePage từ Phase 8 đến bàn giao frontend

## 1. Điểm bắt đầu và quy trình mỗi lát cắt

Tài liệu này là **hướng dẫn triển khai, không phải danh sách tính năng đã có**.
Trạng thái code đến Phase 8 và các bước cấu hình R2 nằm trong
[homepage-handoff.md](homepage-handoff.md). Contract mục tiêu:
[homepage-backend.md](homepage-backend.md).

Phase 7 (Promotions) và Phase 8 (Content: Banners & Stories) đã hoàn tất và được nghiệm thu đầy đủ.
Thứ tự tiếp theo: **2D schema → 9 Browsing sessions → 10 Recommendations → nghiệm thu HomePage**.
Không mở recommendations trước khi vòng đời phiên/CSRF được kiểm thử.

Mỗi lát cắt làm đủ:

1. Đọc schema hiện tại, service public và docs/rules. Kiểm tra git status để không
   ghi đè code của thành viên khác.
2. Chốt request, response, lỗi, state transitions và quyền. Request Zod strict;
   response Zod + type inference, mapper whitelist; money minor integer an toàn.
3. Nếu đổi schema: sửa schema → just db-generate. Nếu chỉ đổi policy/functions:
   just db-custom <ten>. **Viết RLS vào migration mới trước khi db-migrate.**
   Không đoán tên/số migration; dùng file thực tế tool sinh ra.
4. Đọc SQL sinh ra; không sửa migration 0000–0006 đã apply. Xác nhận không có
   DROP dữ liệu ngoài phạm vi. Chạy just db-migrate trên local/test.
5. Viết integration RLS bằng boilerplate_app; thêm cả fixture đủ điều kiện public
   và fixture không đủ điều kiện. Chỉ test draft bị ẩn chưa chứng minh public đọc được.
6. Repository nhận tx; service sở hữu transaction. Module khác gọi service qua
   index.ts. Không import repository xuyên module, không mở tx mới để đọc dữ liệu
   vừa ghi trong tx chưa commit.
7. Controller mỏng; explicit ZodValidationPipe cho Body/Query, ApiBody/ApiQuery,
   ApiResponse có DTO. Public có Public decorator; admin có policy manage/all.
   Dùng access-token cho Swagger bearer auth.
8. Trả payload hoặc { items, meta }; interceptor bọc envelope. POST 201 có
   ResourceLocation; publication 200; DELETE 204. Lỗi domain được filter chuyển
   RFC 9457, không throw HttpException trong service.
9. Unit tests + HTTP integration với real DB/auth/guards. Mock outbound R2, không
   mock repository trong test chứng minh transaction/RLS.
10. just contract → just test-integration → just verify. Commit code cùng cả
    openapi.json/generated.ts và cập nhật checklist đúng bằng chứng.

Không commit thay đổi một phần API đang trả content?: never. Không xem
just verify là bằng chứng RLS integration đã pass.

## 2. Phase 7 — Promotions

### File cần tạo/sửa

Tạo modules/promotions/:

```text
promotions.module.ts
promotions.controller.ts
admin-promotions.controller.ts
promotions.service.ts
promotions.repository.ts
promotion.mapper.ts
promotions.response.ts
promotions.openapi.ts
dto/create-flash-sale.dto.ts
dto/update-flash-sale.dto.ts
dto/add-flash-sale-product.dto.ts
dto/update-flash-sale-product.dto.ts
dto/query-flash-sale-products.dto.ts
errors/promotion.errors.ts
__tests__/promotions.service.spec.ts
__tests__/promotions.integration.spec.ts
index.ts
```

Sửa AppModule, ERROR_CODES, tạo migration public policy. Không đổi schema giá
sang float/numeric. Schema 2C đã có ex_flash_sales_published_schedule với
tstzrange '[)' chống campaign published overlap: giữ constraint này làm lớp
bảo vệ đồng thời, không thay bằng kiểm tra application đơn thuần.

### API

| Method           | Path sau /api/v1                   | Nội dung                             |
| ---------------- | ---------------------------------- | ------------------------------------ |
| GET              | /flash-sales/current               | Campaign hiện hành hoặc null         |
| GET              | /flash-sales/:id/products          | FlashSaleProductCard[] + meta        |
| GET/POST         | /admin/flash-sales                 | List có pagination / tạo DRAFT       |
| GET/PATCH/DELETE | /admin/flash-sales/:id             | Detail gồm các entry / sửa / archive |
| POST             | /admin/flash-sales/:id/products    | Thêm entry gắn variant               |
| GET/PATCH/DELETE | /admin/flash-sale-products/:id     | Đọc / sửa giá-sort / archive entry   |
| POST/DELETE      | /admin/flash-sales/:id/publication | Publish / trở về DRAFT               |

Create campaign: name, slug, startsAt, endsAt. Patch không nhận status/publishedAt.
Create entry: variantId, priceMinor, sortOrder; flashSaleId lấy từ URL.
Patch entry không cho đổi campaign/variant, muốn đổi thì archive và tạo entry khác.
Giới hạn tối đa 100 entry/campaign trong phiên bản đầu; page limit tối đa 100.
Admin detail phải trả entry ID để frontend sửa/xóa; không chỉ trả tên campaign.

Public Campaign: id/name/slug/startsAt/endsAt/serverTime; ISO timestamp UTC.
Public FlashSaleProductCard:

```typescript
{
  id: string; // entry ID
  product: Omit<ProductCard, 'defaultVariantId' | 'defaultVariantName' | 'priceMinor' | 'currencyCode'>;
  variantId: string;
  variantName: string;
  regularPriceMinor: number;
  salePriceMinor: number;
  currencyCode: string;
  discountPercent: number;
}
```

Hai giá lấy từ **cùng variant**, không so giá sale với default variant của product
nếu chúng khác nhau. Tính phần trăm bằng bigint trước khi đổi về number:
floor((regular - sale) * 100 / regular). Không tự tính quota hoặc tiến độ đã bán.

### Transaction, đọc và RLS

- Active khi status=PUBLISHED, chưa xóa, startsAt <= database now < endsAt.
  current trả 200/null nếu không có; không cần cron để hết hạn.
- Chỉ chỉnh campaign/entry ở DRAFT. Muốn sửa campaign published phải unpublish.
  State transition ARCHIVED là kết thúc, không revive bằng PATCH.
- Khóa campaign khi đổi entry. Publish/update lịch dùng cùng cơ chế khóa ổn định,
  rồi kiểm tra overlap; mapping SQLSTATE 23P01 thành lỗi campaign overlap 409.
- Publish cần ít nhất một entry; **tất cả** entry còn hiệu lực phải có variant
  active, giá thường > sale > 0, VND khớp, product public hợp lệ.
- Dùng ProductsService.getPublicVariantsByIds(ids, tx) để dựng projection;
  cùng tx với service caller. Không mở transaction con và không gọi HTTP nội bộ.
- Query public phải recheck variant, giá và public eligibility lúc đọc. Nếu giá
  thường thay đổi làm ưu đãi không còn hợp lệ, entry bị ẩn. Checkout sau này phải
  kiểm tra lại và snapshot giá trong transaction riêng.
- Count/filter/pagination thực hiện ở SQL với cùng predicate; không lấy trang
  rồi lọc eligibility trong JavaScript và giữ total cũ.
- Một policy/table, public WITH CHECK không được mở. Flash sales public policy
  chỉ xét trạng thái/lịch của campaign; entries policy phụ thuộc campaign +
  variant + catalog_product_is_public. Không để campaign policy quay ngược
  query entries, gây recursion.
- Không ghi policy phụ thuộc current_setting user/vendor để hợp thức hóa GET
  public; endpoint dùng public context đã có.
- Archive entry chỉ deleted_at; archive campaign status ARCHIVED/deleted_at.
  Audit cùng transaction. Runtime vẫn bị revoke hard DELETE.

### Tests bắt buộc

- Trước startsAt, đúng startsAt, sát endsAt, đúng endsAt; null current.
- Hai transaction publish campaign overlap: tối đa một commit.
- Giá sale bằng/lớn hơn giá thường, khác variant, variant bị archive, cert hết
  hạn/revoked, vendor offline: không còn card public.
- Count khớp pagination, thứ tự sortOrder + ID ổn định.
- Admin CRUD/publish/unpublish qua HTTP, 201 Location và response types.
- Guest/customer/vendor không ghi admin; public không đọc DRAFT/ARCHIVED.
- Không làm hỏng promotions-schema.integration.spec.ts hiện có.

## 3. Phase 8 — Content

### Files và API

Tạo modules/content/ với content.module.ts, index.ts; tách hai slices nội bộ:

```text
banners.controller.ts / admin-banners.controller.ts
banners.service.ts / banners.repository.ts / banner.mapper.ts
stories.controller.ts / admin-stories.controller.ts
stories.service.ts / stories.repository.ts / story.mapper.ts
content.response.ts / content.openapi.ts
dto/{create,update,query}-banner.dto.ts
dto/{create,update,query}-story.dto.ts
errors/content.errors.ts
__tests__/content.integration.spec.ts
__tests__/content-validation.spec.ts
```

Public: GET /banners?placement=HOME_HERO, GET /stories?isFeatured=true&page=1&limit=3,
GET /stories/:slug. Admin: list/detail/create/update/archive cho banners/stories và
POST/DELETE publication. Story admin list có pagination. Giới hạn banner active
để tránh response không giới hạn; admin list vẫn phải cho quản lý toàn dữ liệu.

### Banner

Create: title, description, desktopAssetId, mobileAssetId nullable, cta nullable,
placement HOME_HERO, startsAt, endsAt nullable, sortOrder. Patch không nhận state.
CTA là discriminated union strict:

```typescript
type BannerTarget =
  | { type: 'PRODUCT'; label: string; productSlug: string }
  | { type: 'VENDOR'; label: string; vendorSlug: string }
  | { type: 'STORY'; label: string; storySlug: string }
  | { type: 'CATEGORY'; label: string; categorySlug: string }
  | {
      type: 'CATALOG';
      label: string;
      categorySlug?: string;
      regionCode?: string;
      provinceCode?: string;
      ocopStarRating?: 3 | 4 | 5;
      isFeatured?: boolean;
    };
```

Mapper chuyển CTA thành cta_label/target_type/target_value và ngược lại; không
trả JSONB tùy ý. Không nhận URL, javascript/data scheme, Tailwind class, icon JS
hay INFORMATION_PAGE. Nếu có cả regionCode và provinceCode, kiểm tra quan hệ đúng.

Publish và đọc public phải kiểm tra cả desktop/mobile asset PUBLIC/PUBLISHED
(không dùng PRIVATE/VERIFIED). Dùng MediaService.requirePublicImages(ids, tx) khi
gắn/publish để phối hợp với khóa archive. Kiểm tra target tồn tại và public;
sau đó target bị unpublish/offline thì **ẩn banner** đến khi target hợp lệ trở lại.
Không trả CTA đi vào resource private rồi để frontend tự xử lý.

Banner public: id,title,description,desktopImage,mobileImage,cta,sortOrder.
Lịch: startsAt <= now và endsAt null hoặc now < endsAt. sortOrder + ID ổn định.
MobileImage null → frontend dùng desktopImage.

### Story

Create/Patch: title, slug, excerpt, body Markdown, coverAssetId, vendorSlug nullable,
provinceCode nullable, isFeatured, featuredSortOrder. Dùng slug/code để resolve
liên kết nội bộ; không nhận vendorId/userId như nguồn xác lập quyền.

- Chỉ hỗ trợ Markdown, không HTML thô. Parser/validator cần kiểm tra raw HTML
  và URI schemes; không dùng regex đơn giản như một HTML sanitizer.
- Frontend render Markdown với raw HTML disabled và URL protocol whitelist.
  Không dùng dangerouslySetInnerHTML trực tiếp với body API.
- Publish cần nội dung không trắng, ảnh public hợp lệ, liên kết vendor/địa phương
  hợp lệ. Story gắn vendor offline hoặc địa phương inactive bị ẩn khỏi public.
- StoryCard đúng contract: id,slug,title,excerpt,cover,readingTimeMinutes,
  publishedAt,vendor nullable,location nullable. Detail thêm body/bodyFormat=MARKDOWN.
- Reading time tính theo nội dung, ví dụ ceil(wordCount/200) tối thiểu 1, hằng số
  có tên và unit test; không lấy số mẫu từ Figma.
- Public list/count sử dụng cùng predicate và stable order, không N+1 ảnh/vendor.
- RLS stories phụ thuộc media/vendor/province, không query ngược banners.
  RLS banners có thể phụ thuộc stories/products/categories. Vẽ dependency trước
  migration; một policy/table, FORCE RLS, public read-only.
- DRAFT chỉnh sửa tự do trong DTO. Khi sửa nội dung PUBLISHED, hoặc validate đầy
  đủ trong tx trước commit, hoặc yêu cầu unpublish trước; chọn và ghi rõ một
  hành vi, không tự để trạng thái published với dữ liệu không hợp lệ.
- Audit publication và thay đổi nội dung cùng tx; không nhét toàn body lớn/PII
  vào log ứng dụng.

### Tests

Guest chỉ thấy nội dung published đúng lịch. Target unpublish → banner ẩn;
private/deleted asset bị từ chối; mobile null fallback; CTA sai loại/extra key/
URL injection bị reject; Markdown raw HTML/unsafe link bị chặn. API 204/envelope/
pagination/Location đúng. Thêm positive public fixtures để kiểm RLS thật.

## 4. Schema 2D — Chỉ làm sau Promotions/Content

Thêm core/database/schema/browsing-sessions.ts, product-interactions.ts, export
schema/index.ts, migrations và hai bộ integration tương ứng.

Browsing sessions:

- id UUID; token_hash unique (SHA-256 của token ngẫu nhiên 32 bytes, không lưu raw).
- created_at, expires_at, revoked_at; TTL tuyệt đối 30 ngày; CHECK expiry > created.
- Không dùng IP/fingerprint như ID phiên, không gắn raw PII để cá nhân hóa.
- Public không SELECT/UPDATE/INSERT bảng này. Lookup token nội bộ đi qua service
  giới hạn mục đích, không cấp quyền public enumerate session.

Product interactions:

- id, client_event_id UUID, user_id nullable, browsing_session_id nullable,
  product_id, event_type PRODUCT_CLICK/PRODUCT_VIEW, source enum whitelist,
  occurred_at, received_at server.
- CHECK đúng một chủ thể user XOR session; FK thật, không ID dạng text tùy ý.
- Partial unique (user_id,client_event_id) và (browsing_session_id,client_event_id).
  Retry cùng ID không tạo event đôi; payload khác không sửa event trước.
- Index chủ thể + occurred_at + id; product_id + occurred_at. Retention 90 ngày.
- Chủ thể được service resolve, không nhận userId/sessionId trong DTO.
- RLS customer/visitor chỉ insert/read phạm vi đúng subject; không UPDATE/DELETE
  lịch sử bằng API khách. Admin maintenance được purge có kiểm soát.
- Session expired/revoked phải bị từ chối ghi ngay ở DB hoặc qua predicate hẹp
  đã kiểm thử; không chỉ tin trạng thái cookie client.
- Chốt FK khi purge: xóa interactions liên quan trước sessions hoặc CASCADE có
  chủ đích; không dùng soft delete để giữ vô hạn dữ liệu ngoài retention.

Viết SQL policies trước migrate; cập nhật grants cho bảng mới mà không cấp quyền
ghi public. Kiểm thử hai user + hai visitor + unset context và forged IDs.

## 5. Phase 9 — Browsing sessions và lifecycle

Tạo modules/browsing-sessions/ theo layout service/repository/controller/dto/errors,
cookie factory/interceptor, resolver/decorator và index.ts. API:

- POST /browsing-sessions: reuse cookie session còn hạn hoặc tạo session mới;
  trả ID/expiry cần thiết, **không trả raw token trong JSON**.
- DELETE /browsing-sessions/current: revoke server-side và clear cookie, 204.
- Không tạo/extend session từ GET recommendations.

Config + .env.example: cookie name/path/domain/SameSite/Secure, TTL. Production
Secure; HttpOnly; Path cố định. Raw opaque token chỉ trong cookie, hash DB.
Không ghi cookie vào logs, localStorage hoặc TanStack Query cache.

Resolver dùng core AccessTokenService/AuthorizationContextService, không gọi
AuthService ngược gây vòng phụ thuộc:

1. Có bearer hợp lệ → USER; header giả/hết hạn trả 401, không âm thầm downgrade.
2. Không bearer + cookie phiên hợp lệ → VISITOR.
3. Không chủ thể hợp lệ → ANONYMOUS, chỉ GET fallback; ghi events cần tạo phiên.

Lookup hash có thể dùng một internal admin transaction với reason rõ ràng, trả
metadata tối thiểu. Các thao tác events tiếp theo dùng customer/visitor tx, không
giữ admin context cho toàn request.

**CSRF là điều kiện nghiệm thu.** Middleware hiện tại bỏ qua khi không có CSRF
cookie; điều này không đủ để bảo vệ cookie visitor mới. Phải bổ sung kiểm tra
các write routes browsing/interactions và cơ chế cấp CSRF cookie/header hợp lệ,
kiểm tra Origin/SameSite/CORS đồng bộ. Test bằng app có setupSecurity + setupGlobals

- routing/middleware thực, không chỉ gọi service.

Login, đổi tài khoản, logout/logout-all và xóa visitor session phải clear/revoke
hoặc rotate visitor cookie theo cùng lifecycle; không nhập history visitor vào
user tự động. Không giữ snapshot USER A sau đăng xuất rồi đưa cho USER B.
Sửa auth call sites cụ thể và integration tests; không chỉ dặn frontend clear cache.

Purge: tạo service job/CLI nội bộ và just recipe; bounded batches, lock chống
chạy đồng thời, xóa events quá 90 ngày và session expired/revoked khi không còn
references. Không purge từ GET. Record kết quả không chứa raw token/PII.
Chưa deploy scheduler thì docs phải ghi entrypoint và lịch vận hành rõ ràng.

Tests: reuse/expiry/revoke, forged token, cross-session isolation, missing CSRF,
wrong Origin, login/logout/account switch, duplicate creation/retry và purge.

## 6. Phase 10 — Recommendations

Tạo modules/recommendations/: module/controller/service/repository, mapper/response/
openapi, recommendation-ranking.ts, recommendation.constants.ts, dto/ cho query
và batch events, errors/, tests/, index.ts. Không thêm LLM/AI worker cho thuật toán này.

### Ghi hành vi

POST /recommendations/interactions nhận batch tối đa 50 events:

```typescript
{
  clientEventId: string;
  productId: string;
  eventType: 'PRODUCT_CLICK' | 'PRODUCT_VIEW';
  occurredAt: string;
  source: /* enum đã chốt, ví dụ HOME_RECOMMENDATIONS/PRODUCT_DETAIL */ ;
}
```

Chốt enum source thực tế với frontend trong contract. Client timestamp chỉ chấp
nhận khoảng thời gian đã giới hạn (đề xuất không quá 7 ngày cũ/5 phút tương lai);
receivedAt luôn server. Validate product public trước insert. Idempotent duplicate
không làm tăng affinity. Rate-limit theo subject và IP; không dùng events để tính
soldCount/rating/doanh thu.

### Xếp hạng

GET /recommendations/products?page=1&limit=...&recommendationId=...:

- Thu thập hành vi subject trong 90 ngày, aggregation trong SQL, không load toàn
  events vào RAM. Product ẩn/hết hạn không được thành card.
- Phiên bản thuật toán có tên (ví dụ behavior-v1) và trọng số constants:
  VIEW/CLICK khác nhau, decay theo recency, affinity category/region, giới hạn
  tác động của lặp cùng product/ngày. Chốt số cụ thể bằng unit tests khi code.
- Cold start: featured rồi published mới; stable tie-break theo ID.
- Personalization ưu tiên affinity, sau đó diversity vendor/category.
  Không mô tả fallback tuyển chọn là AI đã học lịch sử.
- Candidates giới hạn có chủ đích, tài liệu ghi candidate cap và cách sampling.
  Dùng ProductsService batch projection và eligibility hiện có.
- Response meta: page,limit,total,totalPages,mode, recommendationId,algorithmVersion.
  mode tối thiểu PERSONALIZED/COLD_START/ANONYMOUS. Không có dữ liệu trả empty hợp lệ.

### Snapshot và cache

Redis snapshot TTL 5 phút chứa ordered IDs và owner scope (user/session/anonymous).
ID ngẫu nhiên không thay quyền sở hữu: user khác gửi recommendationId vẫn bị chặn.
Không cho client tự chọn owner/cache key. Cache-Control private,no-store trên
response cá nhân hóa; không dùng shared CDN cache cho Cookie/Authorization.

Page tiếp theo giữ snapshot order, nhưng batch recheck eligibility trước trả.
Chốt total là số IDs trong snapshot ban đầu; khi card bị ẩn, trang có thể ít hơn
limit, không tự đẩy IDs trang sau lên làm trùng/lệch pagination. Ghi nghĩa này vào
OpenAPI; nếu muốn total live phải đổi toàn bộ quy ước snapshot đồng bộ.

Snapshot hết hạn/mất trả lỗi ổn định để frontend restart từ page 1, không âm thầm
trộn ranking khác vào page cũ. Khi Redis lỗi ở page 1 có thể trả fallback có mode
rõ và không tuyên bố snapshot còn tồn tại. DB lỗi phải trả dependency error,
không giả thành danh sách rỗng. Test các hành vi này bằng lỗi thật được mock tại
adapter Redis, không catch mọi lỗi rồi return [].

Tests: hai users/visitors lịch sử khác ranking khác, empty history fallback,
decay/weights/diversity/tie-break, spoofed subject, duplicate event, cache ownership,
expiry, account switch, product mất eligibility giữa hai page và Redis failure.

## 7. Phase 11–15 — Làm xuyên suốt và nghiệm thu cuối

- Authorization matrix: public chỉ đọc; visitor/customer chỉ ghi event của mình;
  admin quản trị nội dung. Vendor CRUD catalog là phase riêng, chưa mở quyền
  chỉ vì frontend có portal.
- Audit admin mutations cùng tx. Bổ sung mã lỗi ổn định/OpenAPI problem responses.
- Contract tests xác nhận success schema/request schema/nullable/pagination;
  HTTP tests xác nhận runtime đúng contract, không bọc data hai lần.
- Chạy migration trên database test sạch và database nâng cấp từ 0006.
  Kiểm tra table owner, ENABLE/FORCE, đúng một policy/table, role app NOBYPASSRLS.
- just contract, just test-integration, just verify và just secrets khi công cụ
  gitleaks có sẵn; ghi command/result, không tự đánh dấu pass nếu chưa chạy.
- Tạo dữ liệu quản trị qua API theo flow thật; không seed số rating/sold/quota giả.
- Figma HomePage node 2:2 và Design System 61:4207 trong file
  sLdzayGzNkNAJdylyXy7o6 là nguồn đối chiếu UI. So khớp từng section và trạng thái
  loading/error/empty, không coi backend pass là UI đã khớp Figma.
- Frontend dùng generated DTO, HTTP client chung, TanStack Query, URL filters,
  React Hook Form cho forms, Zustand chỉ client state. Theme tokens/variants,
  cn/clsx và i18n theo docs; không hardcode hex/mẫu thông tin hoặc bỏ meta.
- Bàn giao một bảng endpoint → HomePage section → query keys → quyền → empty/error
  behavior. Chỉ wire route khi page hoàn chỉnh; tiếp tục tách feature slices.

Checklist cuối: hero, categories, map/geography, flash sale, gợi ý cá nhân hóa,
5 sao tiêu biểu, vendor nổi bật và câu chuyện đều gọi API thật; dữ liệu được nhập/
publish bằng admin API; các luồng riêng tư, CSRF và user switch có test; R2 thật
đã tách quyền và nghiệm thu. Những phần checkout/orders/reviews/shipping vẫn nằm
ngoài phạm vi này, giữ sold/rating/giao hàng đúng giới hạn đã chốt.
