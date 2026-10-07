---
title: Bàn giao triển khai HomePage OCOPify sau schema 2C
status: active
updated: 2026-10-07
---

# Bàn giao HomePage cho người dùng và Antigravity

## 1. Đọc trước khi tiếp tục

- Quy chuẩn: `AGENTS.md`, `docs/rules/`, `docs/adr/`.
- Contract và nghiệp vụ: [homepage-backend.md](homepage-backend.md).
- Toàn bộ lộ trình: [homepage-backend-plan.md](homepage-backend-plan.md).
- Repo thật là OCOPify, không thực hiện thay đổi tại repo boilerplate.
- Người dùng mặc định tự code; chỉ apply khi người dùng yêu cầu. Lượt bàn giao
  này được phép tạo hai tests 2C và cập nhật docs; không tự triển khai API.
- Antigravity phụ trách frontend; backend theo các lát cắt bên dưới.
- Không in secrets hoặc nội dung `.env`/MCP credentials khi thu thập context.

## 2. Hiện trạng

| Phần                              | Trạng thái                                   |
| --------------------------------- | -------------------------------------------- |
| 1 — DB runtime/context            | Đã triển khai; có tests transaction và RLS   |
| 2A — Media/catalog schema         | Migration 0003 và catalog-schema tests       |
| 2B — Products/vendor schema       | Migration 0004 và product-schema tests       |
| 2C — Promotions/content schema    | Migration 0005; hai tests mới trong lượt này |
| 2D — Visitor/interactions schema  | Chưa triển khai                              |
| Module API Media/Catalog/HomePage | Chưa nghiệm thu; không coi schema là API     |

Không sửa lại các migration đã apply. Các thiếu sót phát hiện sau này phải fix
forward. Không cần generate contract chỉ vì bổ sung tests/schema.

### Test files

- `catalog-schema.integration.spec.ts`: nền media, category, region, province.
- `product-schema.integration.spec.ts`: sản phẩm, variant, ảnh, chứng nhận.
- `promotions-schema.integration.spec.ts`: chiến dịch, giá sale, liên kết variant,
  RLS, grants, timestamps, exclusion constraint và transaction đồng thời.
- `content-schema.integration.spec.ts`: banner/story, CTA storage, quan hệ,
  nullability, constraints, timestamps và RLS.

Hai tests mới dùng DATABASE_URL runtime để kiểm tra. Fixture thông thường nằm
trong transaction rollback. Test concurrency có campaign commit thật, chỉ dùng
MIGRATION_DATABASE_URL để xóa đúng UUID fixture trong finally. Chạy trên database
kiểm thử riêng đã migrate; không chạy integration trên production.

## 3. Những điều chưa hoàn thành dù schema tests pass

1. Tám bảng 2B/2C hiện chỉ cho admin context. Không dùng admin context cho GET
   public để né policy. Thiết kế migration mở quyền cùng tests khi làm module.
2. RLS không được tạo vòng products → certifications/variants → products.
   Phải chốt hướng phụ thuộc policy trước khi mở public; đây là công việc còn mở.
3. Product public phải kiểm tra vendor active/READY_FOR_SALE/chưa xóa, category
   và tổ tiên hợp lệ, cert VERIFIED/current/còn hạn, variant mặc định active/giá
   dương, thumbnail public hợp lệ. Kiểm tra khi đọc, không chỉ lúc publish.
4. Giá sale phải nhỏ hơn giá variant, currency khớp; kiểm tra lại lúc đọc nếu giá
   variant thay đổi. CHECK hiện tại chỉ bảo vệ giá dương và phạm vi số nguyên.
5. Banner JSONB CHECK chỉ kiểm tra object và tổ hợp CTA. Cần Zod strict theo từng
   target type, kiểm tra đích và không cho URL/scheme tùy ý.
6. Story Markdown cần validation và renderer an toàn; không tin nội dung DB là
   HTML an toàn. Reading time được tính, không nhập số mẫu.
7. Không có đơn hàng, thanh toán, reviews, shipping hay giỏ hàng hoạt động.
8. Chứng nhận OCOP 3/4/5 sao độc lập với rating người mua. Sold=0, rating=null,
   ratingCount=0, không cam kết giao 24h nếu chưa có dữ liệu thật.

## 4. Thứ tự ưu tiên tiếp theo

**3 Media → 4 Catalog → 5 Vendors → 6 Products → 7 Promotions / 8 Content →
2D schema → 9 Browsing sessions → 10 Recommendations.**

Authorization, audit, OpenAPI, tests và bàn giao frontend thực hiện cùng từng
module; không để cuối dự án. Không thêm schema 2D trước chỉ vì muốn đủ các bảng.

### Phase 3 — Media: việc cần làm ngay tiếp theo

Đọc `integrations/storage/storage.interface.ts`, `r2-storage.service.ts`, các
call sites onboarding, `media-assets.ts`, env schema, AppConfig và storage tests.
Adapter hiện tại dùng một bucket; `isPublic` chủ yếu quyết định có trả public URL.
Không coi cờ này là cơ chế phân quyền object.

- Chốt private/staging và public storage thực tế, cấu hình env/example tương ứng.
- Giữ tương thích onboarding và tài liệu pháp lý hiện có.
- Bổ sung metadata/size/read để xác minh magic bytes và kích thước ảnh thật.
- Không coi presigned PUT hoặc MIME header là bằng chứng upload hợp lệ.
- Thiết kế promote sang object public không thể bị ghi đè bằng URL upload cũ.
  Dùng key đích riêng và cơ chế chống thay đổi object giữa xác minh/publish.
- Không gọi I/O R2 dài trong transaction DB. Recheck trạng thái khi commit.
- Xử lý confirmation lặp, upload chưa tồn tại, sai loại/kích thước, object orphan.
- Archive asset phải kiểm tra tham chiếu từ catalog, vendor, product và content.

Files module dự kiến: `media.module.ts`, `admin-media.controller.ts`,
`media.service.ts`, `media.repository.ts`, `media.mapper.ts`, `media.openapi.ts`,
`dto/`, `errors/`, `__tests__/`, `index.ts`. Không export repository.

Endpoints theo plan:

- POST `/api/v1/admin/media/uploads`.
- POST `/api/v1/admin/media/:id/confirmation`.
- GET `/api/v1/admin/media/:id`.
- DELETE `/api/v1/admin/media/:id`.

Nghiệm thu: upload ảnh thật trực tiếp R2, xác minh, public URL dùng được; file
sai bị từ chối; tài liệu private không public; không làm hỏng onboarding.

### Phase 4 — Catalog

- GET categories/regions/provinces; admin quản lý category.
- Chuẩn hóa nguồn địa danh; không seed địa giới phỏng đoán.
- Chặn chu trình cây, kiểm tra tổ tiên active, xử lý category đang có product.
- Response không chứa Tailwind class hoặc React component.

### Phase 5 — Vendors

- Profile public, logo/cover, tỉnh, featured và ready-for-sale.
- Giữ các cột địa chỉ cũ theo expand/contract.
- READY_FOR_SALE không yêu cầu đã có product published để tránh vòng điều kiện.
- Featured vendor công khai cần có product đủ điều kiện; whitelist response,
  không trả thông tin pháp lý private từ row vendor.

### Phase 6 — Products

- Admin CRUD, variant/gallery/certification, publication, public cards/detail.
- Service mở transaction; repository nhận tx; đổi default/current phải khóa
  product và thực hiện nguyên tử, không để hai request vượt điều kiện.
- Không dùng khả năng CASL manage Product dạng string để suy ra Platform Admin.
- Chứng nhận VERIFIED không được sửa âm thầm bằng chứng; thay thế và xác minh lại.
- Chốt public RLS không đệ quy trước API, test cả private/draft/expired/revoked.
- Mapper bigint → JSON number có kiểm tra safe integer; frontend dùng contract.

### Phase 7 — Promotions / Phase 8 — Content

- Promotions: chiến dịch hiện hành, countdown serverTime, danh sách variant sale.
- Dùng exclusion constraint làm chốt chống lịch chồng. Hai ghi cạnh tranh có thể
  gặp deadlock `40P01`; cần thiết kế thứ tự khóa hoặc retry toàn transaction có
  giới hạn. Lỗi chồng lịch `23P01` map domain conflict, không retry vô hạn.
- Content: admin/public banners và stories; validation CTA/Markdown; xác minh
  ảnh public; lịch banner `[starts_at, ends_at)`, ends_at NULL là không hết hạn.
- Catalog CTA chỉ nhận các filter trong contract đã chốt.

### Phase 2D / 9 / 10 — Cá nhân hóa

- Visitor token lưu hash, TTL 30 ngày; hành vi giữ 90 ngày.
- Chủ thể event là user XOR visitor; event idempotency theo chủ thể.
- Phiên/hành vi phải có policy sở hữu riêng, không áp public read-only để ghi.
- Snapshot gợi ý 5 phút; personalization dựa hành vi thật, có fallback khi mới vào.
- Không xây AI Worker/LLM ở lượt đầu; lọc lại public eligibility khi trả kết quả.

## 5. Bàn giao cho Antigravity

- DTO chỉ từ `@repo/api-contract`; không viết response types thủ công.
- Frontend dùng shared design system Figma, semantic tokens, cn/variants, i18n.
- Server state TanStack Query; Zustand cho client state; React Hook Form cho form.
- HTTP qua client chung; giữ meta pagination khi unwrap response.
- Chưa có API thì ghi rõ trạng thái tích hợp; không coi mock là dữ liệu thật.
- Bàn giao mỗi API: route, auth, request/response generated, pagination, domain
  errors, empty/loading/error states và ví dụ dữ liệu hợp lệ.
- Product card tách sao chứng nhận OCOP khỏi sao review. Không bịa sold/rating.

## 6. Commands và tiêu chí nghiệm thu

- Mọi lệnh build/test/migration qua `just`.
- Schema đổi: generate → review + RLS/triggers → migrate DB dev/test.
- API/DTO đổi: `just contract`, giữ cả openapi.json và generated.ts.
- TS đổi: `just lint`, `just typecheck`.
- Nghiệm thu: `just test-integration`, `just verify`.
- Đánh dấu phase hoàn thành theo bằng chứng; schema hoàn thành không có nghĩa
  public APIs và nghiệp vụ tương ứng đã hoàn thành.
