---
title: Observability & CI/CD
description: Pino structured logging, OpenTelemetry, GitHub Actions
status: draft
updated: 2026-09-14
owner: Platform Team
---

# Kế hoạch Boilerplate 06: Observability, Logging & CI/CD Pipeline

> **Mục tiêu:** Thiết lập hệ thống giám sát phân tán (OpenTelemetry, Pino Structured Logging) và pipeline tự động kiểm thử toàn diện trên GitHub Actions.

---

## 1. Structured Logging với Pino (`nestjs-pino`)

### 1.1 Dynamic Mixin Injection

Mọi log message được xuất ra dưới dạng JSON và tự động inject `traceId` từ W3C context và `vendorId` từ `AsyncLocalStorage`:

```typescript
import { LoggerModule } from 'nestjs-pino';
import { ClsService } from 'nestjs-cls';
import { trace } from '@opentelemetry/api';

export const AppLoggerModule = LoggerModule.forRootAsync({
  inject: [ClsService],
  useFactory: (cls: ClsService) => ({
    pinoHttp: {
      mixin: () => {
        const span = trace.getActiveSpan();
        const traceId = span ? span.spanContext().traceId : cls.get('traceId');
        const vendorId = cls.get('vendorId');
        return { traceId, vendorId };
      },
      redact: ['req.headers.authorization', 'req.headers.cookie', 'body.password'],
      transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
    },
  }),
});
```

---

## 2. OpenTelemetry Tracing

- Tích hợp `@opentelemetry/sdk-node` tại file `src/core/telemetry/tracer.ts`.
- Thực thi khởi động trước khi import bất kỳ NestJS module nào:
  ```typescript
  import { initTracer } from './core/telemetry/tracer';
  initTracer(); // Kích hoạt auto-instrumentation cho HTTP, Express, pg, redis
  ```
- Chuẩn W3C: Tự động trích xuất và truyền `traceparent` header giữa các dịch vụ.

---

## 3. GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)

Pipeline gồm **6 job**, chạy song song ở nơi có thể:

| Job             | Chặn cái gì                                                                     | Cưỡng chế quy tắc                                   |
| :-------------- | :------------------------------------------------------------------------------ | :-------------------------------------------------- |
| `secret-scan`   | Secret lọt vào repo                                                             | [rules/07-security.md](rules/07-security.md) A1     |
| `commitlint`    | Commit không theo Conventional Commits                                          | [rules/09-git-va-ci.md](rules/09-git-va-ci.md) B1   |
| `verify`        | Format · Lint (gồm ranh giới kiến trúc) · Typecheck · Build · Unit test · Audit | rules 00–04                                         |
| `integration`   | Lỗi chỉ lộ ra với Postgres thật, **và bảng quên bật RLS**                       | [rules/08-testing.md](rules/08-testing.md) C, D     |
| `python`        | `apps/ai-worker` không được kiểm tra                                            | [rules/08-testing.md](rules/08-testing.md) F        |
| `openapi-drift` | API contract lệch với code                                                      | [rules/06-api-design.md](rules/06-api-design.md) F2 |

File đầy đủ nằm tại [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). Ba điểm đáng chú ý trong cấu hình:

**1. Integration test chạy bằng role `app`, migration chạy bằng role `owner`.**

```yaml
env:
  MIGRATION_DATABASE_URL: postgres://postgres:postgres@localhost:5432/boilerplate_test
  DATABASE_URL: postgres://boilerplate_app:app@localhost:5432/boilerplate_test
```

> ⚠️ Chạy test bằng role owner sẽ khiến test **xanh trong khi RLS hoàn toàn không hoạt động** — tệ hơn là không có test, vì nó tạo cảm giác an toàn giả.

**2. Cổng RLS coverage — chốt chặn cho việc con người sẽ quên.**

```yaml
- name: RLS coverage — không bảng nào bị bỏ sót
  run: |
    MISSING=$(psql "$MIGRATION_DATABASE_URL" -tAc "
      SELECT count(*) FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid
      WHERE n.nspname='public' AND c.relkind='r'
        AND a.attname='vendor_id' AND a.attnum>0 AND NOT a.attisdropped
        AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity);")
    if [ "$MISSING" != "0" ]; then
      echo "::error::Có $MISSING bảng chứa vendor_id chưa bật RLS."
      exit 1
    fi
```

**3. Không job nào được `continue-on-error: true`.** Cổng kiểm tra cho phép thất bại là đồ trang trí. Xem [rules/09-git-va-ci.md](rules/09-git-va-ci.md) E4.

---

## 4. Checklist Thực thi

- [ ] Mọi log ở production là JSON một dòng, có `traceId` và `vendorId`.
- [ ] Gọi 1 request có `Authorization` header ➔ log **không** chứa giá trị token (redact hoạt động).
- [ ] Đăng nhập bằng mật khẩu ➔ grep log không thấy mật khẩu.
- [ ] Một request đi từ `apps/web` ➔ `apps/api` ➔ `apps/ai-worker` có **cùng** một `traceId`.
- [ ] `/healthz` trả 200 khi process sống; `/readyz` trả 503 khi Postgres hoặc Redis chết.
- [ ] Cố tình push code vi phạm ranh giới tầng ➔ CI fail ở bước lint.
- [ ] Cố tình để 1 lỗi type ➔ CI fail ở bước typecheck.
