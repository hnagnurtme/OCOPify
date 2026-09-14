---
title: Backend Core & RLS
description: Kiến trúc 5 tầng NestJS, Drizzle ORM, Postgres RLS, envelope & error filter
status: stable
updated: 2026-09-14
owner: Platform Team
---

# Kế hoạch Boilerplate 02: Backend Core, Drizzle ORM & Postgres RLS

> **Mục tiêu:** Xây dựng khung NestJS Modular Monolith 5 tầng, tích hợp Drizzle ORM với PostgreSQL Row Level Security (RLS) transaction-local, hệ thống lọc exception RFC 9457 và response envelope chuẩn.

---

## 1. Cấu trúc 5 Tầng Backend (`apps/api/src/`)

```
src/
├── config/                  # TẦNG 1: Validate biến môi trường bằng Zod
│   ├── env.schema.ts
│   ├── app.config.ts
│   └── database.config.ts
│
├── common/                  # TẦNG 2: Tiện ích thuần túy, KHÔNG dính DB/Redis/HTTP/FS
│   ├── constants/           # error-codes, regex
│   ├── decorators/          # @Public(), @CurrentUser(), @Paginated()
│   ├── dto/                 # PageQueryDto, CursorPageDto
│   └── utils/               # money, date, slug, crypto
│
├── core/                    # TẦNG 3: Hạ tầng kỹ thuật, nạp 1 lần tại AppModule
│   ├── database/            # DrizzleModule, TransactionManager, RLS context
│   ├── logger/              # LoggerModule (Pino + dynamic mixin)
│   ├── telemetry/           # OpenTelemetry SDK bootstrap
│   ├── interceptors/        # TransformInterceptor ({ data, meta })
│   └── filters/             # GlobalExceptionFilter (RFC 9457)
│
├── integrations/            # TẦNG 4: Outbound Adapters gọi hệ thống ngoài (Xem Kế hoạch 07)
│   ├── ai-worker/           # Client gọi sang VPS AI FastAPI (Ký số HMAC, timeout, retry)
│   ├── stripe/              # Stripe Client & Webhook handler
│   └── storage/             # Cloudflare R2 S3 Client (Presigned URLs)
│
└── modules/                 # TẦNG 5: Các lát cắt nghiệp vụ (Feature Slices)
    ├── health/              # /healthz (Liveness) & /readyz (Readiness)
    ├── auth/                # JWT strategies, Guards, Hash
    └── users/               # CRUD User cơ bản làm mẫu (Inject integrations client khi cần)
```

---

## 2. Drizzle ORM & Quản lý Multi-vendor RLS

### 2.1 Thiết lập Database Roles trong PostgreSQL

Hệ thống sử dụng **3 database roles** riêng biệt:

1. `boilerplate_owner`: Dùng riêng cho Drizzle Migrations (`drizzle-kit migrate`), có quyền DDL tạo bảng, index, triggers.
2. `boilerplate_app`: Dùng cho ứng dụng NestJS runtime kết nối bình thường, không bypass được RLS (`NOBYPASSRLS`).
3. `boilerplate_readonly`: Dùng cho báo cáo, phân tích đọc dữ liệu (Read-only replicas).

### 2.2 Access Mode — Nguồn sự thật duy nhất cho RLS

> ⚠️ **Sai lầm chết người cần tránh:** Nhiều hệ thống tạo 2 policy PERMISSIVE riêng biệt (một cho vendor, một cho public). PostgreSQL **OR** các policy PERMISSIVE lại với nhau. Hậu quả: khi Vendor A đang thao tác trong Vendor Portal, policy public vẫn cho qua, và `SELECT * FROM products` trả về cả sản phẩm đã xuất bản của Vendor B → **thủng cách ly**.
>
> Giải pháp: **chỉ dùng 1 policy duy nhất trên mỗi bảng**, và đưa _chế độ truy cập_ vào session context.

Mọi transaction bắt buộc khai báo `app.access_mode`, nhận đúng 1 trong 3 giá trị:

| `app.access_mode` | Ngữ cảnh                                      | Biến kèm theo   | Phạm vi dữ liệu                             |
| :---------------- | :-------------------------------------------- | :-------------- | :------------------------------------------ |
| `vendor`          | Vendor Portal (VENDOR_ADMIN / VENDOR_STAFF)   | `app.vendor_id` | Chỉ dữ liệu của đúng vendor đó, đọc lẫn ghi |
| `public`          | Public Storefront (khách vãng lai / CUSTOMER) | —               | Chỉ bản ghi đã xuất bản, **read-only**      |
| `admin`           | Platform Admin (kiểm duyệt, hỗ trợ)           | —               | Toàn hệ thống, đọc lẫn ghi                  |

Không có giá trị mặc định. Nếu transaction quên khai báo, `current_setting('app.access_mode', true)` trả `NULL`, mọi nhánh trong policy đều `false` → truy vấn trả 0 dòng và mọi ghi đều bị chặn. Đây là hành vi **fail-closed** có chủ đích: quên khai báo thì hỏng ngay ở test, không âm thầm rò rỉ dữ liệu.

### 2.3 Transaction-local Session Context

- Ngữ cảnh request (`accessMode`, `vendorId`, `userId`, `traceId`) được lưu trong `AsyncLocalStorage` qua `nestjs-cls`.
- `TransactionManager` mở transaction và nạp context **bằng tham số hóa**, tuyệt đối không nội suy chuỗi vào SQL:

```typescript
// core/database/transaction.manager.ts
await db.transaction(async (tx) => {
  await tx.execute(
    sql`SELECT set_config('app.access_mode', ${ctx.accessMode}, true),
               set_config('app.vendor_id',   ${ctx.vendorId ?? ''}, true)`,
  );
  return work(tx);
});
```

_(Tham số thứ 3 là `true` → biến chỉ sống trong transaction hiện tại và tự hủy khi commit/rollback. Bắt buộc, vì connection pool tái sử dụng connection cho request khác.)_

**Ràng buộc kèm theo:**

- Mọi truy vấn nghiệp vụ **phải** nằm trong transaction do `TransactionManager` mở. Query chạy ngoài transaction sẽ không có context → fail-closed.
- `DATABASE_URL` lúc runtime **phải** trỏ tới role `boilerplate_app`. Role `boilerplate_owner` là chủ sở hữu bảng nên có thể bỏ qua RLS nếu thiếu `FORCE ROW LEVEL SECURITY` — chỉ dùng cho migration.
- Nếu dùng PgBouncer, bắt buộc **transaction pooling mode** (session mode sẽ giữ GUC rò sang request khác khi thiếu `is_local = true`).

### 2.4 Mẫu Định nghĩa Bảng có RLS trong Drizzle

```typescript
import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core';

export const vendors = pgTable('vendors', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: uuid('id').primaryKey().defaultRandom(),
  vendorId: uuid('vendor_id')
    .notNull()
    .references(() => vendors.id),
  title: text('title').notNull(),
  isPublished: boolean('is_published').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
```

Migration SQL tương ứng — **một policy duy nhất** cho cả 3 chế độ:

```sql
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "products" FORCE ROW LEVEL SECURITY;

CREATE POLICY products_access_policy ON "products"
  FOR ALL
  TO boilerplate_app
  USING (
    -- Platform Admin: toàn quyền
    current_setting('app.access_mode', true) = 'admin'
    -- Vendor Portal: đúng vendor của mình
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
    -- Public Storefront: chỉ bản ghi đã xuất bản
    OR (
      current_setting('app.access_mode', true) = 'public'
      AND is_published = true
    )
  )
  WITH CHECK (
    -- Chú ý: KHÔNG có nhánh 'public' ở đây → chế độ public là read-only tuyệt đối
    current_setting('app.access_mode', true) = 'admin'
    OR (
      current_setting('app.access_mode', true) = 'vendor'
      AND vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid
    )
  );
```

Với bảng **không có** cột `is_published` (ví dụ `vendor_payout_accounts`), bỏ hẳn nhánh `public` → bảng đó vô hình với Storefront.

### 2.5 Checklist Bắt buộc Khi Thêm Bảng Mới

Mỗi bảng nghiệp vụ có cột `vendor_id` bắt buộc đi kèm trong cùng một migration:

- [ ] `ENABLE ROW LEVEL SECURITY` **và** `FORCE ROW LEVEL SECURITY`.
- [ ] Đúng **một** policy `FOR ALL`, đặt tên `<table>_access_policy`.
- [ ] Nhánh `WITH CHECK` không chứa `public`.
- [ ] Index trên `vendor_id` (policy chạy trên mọi câu truy vấn, thiếu index là seq scan toàn bảng).
- [ ] Integration test cách ly: tạo dữ liệu 2 vendor, assert vendor A không đọc/ghi được dữ liệu vendor B ở cả 3 access mode.

### 2.6 Kiểm tra Tự động — Không Bảng Nào Bị Bỏ Sót

Con người sẽ quên. Chốt chặn bằng một test chạy trong CI:

```sql
-- Phải trả về 0 dòng. Khác 0 → CI fail.
SELECT c.relname AS bang_thieu_rls
FROM pg_class c
JOIN pg_namespace n  ON n.oid = c.relnamespace
JOIN pg_attribute a  ON a.attrelid = c.oid
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND a.attname = 'vendor_id'
  AND a.attnum > 0
  AND NOT a.attisdropped
  AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity);
```

Chạy cùng bộ integration test bằng Testcontainers (xem [08-testing.md](rules/08-testing.md)).

---

## 3. Envelope & Exception Filter

### 3.1 `TransformInterceptor`

Mọi API response thành công đều tự động được bọc:

```json
{
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}
```

Header phản hồi:

- `x-trace-id: 0af7651916cd43dd8448eb211c80319c`

### 3.2 `GlobalExceptionFilter` (RFC 9457)

Mọi lỗi HTTP / Hệ thống đều trả về:

```json
{
  "type": "https://api.boilerplate.com/errors/RESOURCE_NOT_FOUND",
  "title": "Not Found",
  "status": 404,
  "detail": "Vendor with ID '...' does not exist",
  "instance": "/api/v1/vendors/...",
  "code": "RESOURCE_NOT_FOUND",
  "invalidParams": []
}
```

Content-Type: `application/problem+json`.

---

## 4. Fail-Fast Environment Validation

Trong `src/config/env.schema.ts`:

```typescript
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),
});

export type EnvConfig = z.infer<typeof envSchema>;
```

Trong `main.ts`: Parse `envSchema.parse(process.env)` trước khi khởi tạo `NestFactory`. Nếu thiếu biến môi trường, in ra bảng lỗi chi tiết và `process.exit(1)`.

---

## 5. Checklist Thực thi

- [ ] `pnpm dev` khởi động: thiếu 1 biến env bất kỳ ➔ process exit(1) kèm bảng lỗi Zod, không chạy nửa vời.
- [ ] `DATABASE_URL` runtime trỏ role `boilerplate_app`; xác nhận `SELECT rolbypassrls FROM pg_roles WHERE rolname='boilerplate_app'` trả `false`.
- [ ] Test cách ly: seed 2 vendor, ở `access_mode = 'vendor'` của A, `SELECT` không thấy dòng nào của B, `UPDATE` dòng của B trả 0 rows affected.
- [ ] Test fail-closed: chạy query **không** khai báo `app.access_mode` ➔ trả 0 dòng, không lỗi ngầm.
- [ ] Test `public` read-only: `access_mode = 'public'` ➔ `SELECT` thấy hàng đã xuất bản, `INSERT`/`UPDATE` bị từ chối.
- [ ] Query quét RLS ở mục 2.6 trả về 0 dòng.
- [ ] Gọi 1 endpoint lỗi bất kỳ ➔ `Content-Type: application/problem+json`, body đúng RFC 9457, có header `x-trace-id`.
