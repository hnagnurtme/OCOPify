---
title: Observability & CI/CD
description: Pino structured logging, OpenTelemetry, Grafana Alloy và quy trình CI/CD GitHub Actions
status: stable
updated: 2026-12-21
owner: Platform Team
---

# 06 — Observability, Logging & CI/CD Pipeline

> **Mục tiêu:** Thiết lập hệ thống giám sát phân tán (Pino, OpenTelemetry, Grafana Alloy/Cloud) và pipeline tự động kiểm chứng, đóng gói, phát hành (CI/CD) trên GitHub Actions.

---

## 1. Structured Logging với Pino (`nestjs-pino`)

Mọi log đều xuất ra dạng JSON một dòng (JSON lines) ở production và tự động gắn ngữ cảnh truy vết `traceId` (W3C Trace Context) cùng `vendorId` từ `AsyncLocalStorage` (`nestjs-cls`):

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

## 2. OpenTelemetry & Grafana Alloy Monitoring

### 2.1 Distributed Tracing (`@opentelemetry/sdk-node`)

- Khởi tạo tại `apps/api/src/core/telemetry/tracer.ts` trước khi import các NestJS module để kích hoạt auto-instrumentation cho HTTP, Express, PostgreSQL (`pg`) và Redis.
- Chuẩn W3C tự động lan truyền `traceparent` xuyên suốt `apps/web` → `apps/api` → `apps/ai-worker`.
- Khi `OTEL_EXPORTER_OTLP_ENDPOINT` để trống ở local, span vẫn được sinh ra để `traceId` hiển thị nhất quán trong log và RFC 9457 error response.

### 2.2 Giám sát Production (Grafana Alloy + Grafana Cloud)

Trên máy chủ production (AWS Lightsail), **Grafana Alloy** chạy cùng Docker Compose để thu thập và đẩy dữ liệu lên Grafana Cloud (xem [DR-0059](ai/decisions/0059-giam-sat-bang-grafana-alloy-va-grafana-cloud.md)):

- **Metrics:** CPU/RAM/Disk host, Docker containers, PostgreSQL 16 và Redis 7.
- **Logs & Traces:** Thu gom log container JSON và OTLP traces từ `api` & `ai-worker`.
- **Alerting & Synthetic Monitoring:** Cảnh báo SLO burn-rate (API, checkout, AI worker), đầy đĩa, restart container, và probe `/healthz` từ bên ngoài AWS.

---

## 3. Luồng CI/CD Tổng thể (GitHub Actions)

```mermaid
flowchart LR
    PR["Pull Request -> main / develop"] --> CI_FILTER["Detect Changes (dorny/paths-filter)"]
    CI_FILTER -->|"docs_only"| CI_DOCS["secret-scan + commitlint"]
    CI_FILTER -->|"code changes"| CI_FULL["secret-scan + commitlint + quality + typecheck + unit + integration + python + openapi-drift"]
    CI_DOCS --> GATE["CI Gate (Branch Protection)"]
    CI_FULL --> GATE

    GATE -->|"Merge vào main"| PUSH_MAIN["Push main: chạy full CI + build Docker images (GHCR)"]
    PUSH_MAIN --> TAG["Tạo Release Tag (v1.x.y)"]
    TAG --> CD_BUILD["Build & Push linux/amd64 images (api, ai-worker)"]
    CD_BUILD -->|"vars.DEPLOY_VM_ENABLED = true"| DEPLOY["Deploy lên AWS Lightsail (Docker Compose)"]
```

---

## 4. CI Pipeline (`.github/workflows/ci.yml`)

Pipeline dùng `dorny/paths-filter` để chỉ chạy các job tương ứng với vùng thay đổi trên PR (PR chỉ sửa `docs/**` bỏ qua các job build/test code để chạy nhanh), còn khi **push trực tiếp/merge vào `main`** luôn chạy toàn bộ bộ kiểm tra:

| Job             | Mục đích & Chốt chặn                                                                                                                      | Quy tắc cưỡng chế                                   |
| :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------- |
| `secret-scan`   | Quét lộ secret bằng Gitleaks (fail-fast)                                                                                                  | [rules/07-security.md](rules/07-security.md) A1     |
| `changes`       | Phân tích phạm vi thay đổi (`docs_only`, `shared`, `api`, `web`, `worker`, `infra`)                                                       | [rules/09-git-va-ci.md](rules/09-git-va-ci.md) E1   |
| `commitlint`    | Kiểm tra Conventional Commits trên các commit của PR                                                                                      | [rules/09-git-va-ci.md](rules/09-git-va-ci.md) B1   |
| `quality`       | Prettier `format:check` + ESLint (`--max-warnings=0`, ranh giới tầng)                                                                     | rules 00–04                                         |
| `typecheck`     | `tsc --noEmit` trên toàn bộ packages/apps                                                                                                 | [rules/01-typescript.md](rules/01-typescript.md)    |
| `test-unit`     | Vitest unit tests + `pnpm audit:ci`                                                                                                       | [rules/08-testing.md](rules/08-testing.md)          |
| `integration`   | Test trên Postgres 16 + Redis 7 thật, chạy bằng role `boilerplate_app` + kiểm tra 100% bảng có `vendor_id` bật `FORCE ROW LEVEL SECURITY` | [rules/08-testing.md](rules/08-testing.md) C, D     |
| `python`        | `just worker-check` (`ruff`, `mypy`, `pytest`, `pip-audit`) cho `apps/ai-worker`                                                          | [rules/08-testing.md](rules/08-testing.md) F        |
| `openapi-drift` | Chạy `just contract` và kiểm tra không có `git diff` lệch hợp đồng                                                                        | [rules/06-api-design.md](rules/06-api-design.md) F2 |
| `ci-gate`       | Job tổng hợp duy nhất gắn vào GitHub Branch Protection                                                                                    | [rules/09-git-va-ci.md](rules/09-git-va-ci.md) E    |

> **Hai nguyên tắc bất di bất dịch trong `integration`:**
>
> 1. Migration chạy bằng `MIGRATION_DATABASE_URL` (`postgres` → `SET ROLE boilerplate_owner`), nhưng integration test bắt buộc chạy bằng `DATABASE_URL` (`boilerplate_app`, `NOBYPASSRLS`) để chứng minh RLS thật sự chặn dữ liệu chéo.
> 2. Không job nào được đặt `continue-on-error: true`.

---

## 5. CD Pipeline (`.github/workflows/cd.yml`)

- **Build & Publish GHCR:** Xây dựng image `linux/amd64` cho `api` và `ai-worker`, gắn tag `sha-<short>`, nhánh (`main`/`develop`), `latest` (trên `main`) và release tag `v*`. Web SPA được Cloudflare Pages build và triển khai tự động riêng.
- **Triển khai theo Release Tag:** Job `deploy-backend` chỉ triển khai lên AWS Lightsail khi:
  - Đẩy một release tag dạng `v*` (ví dụ `git tag -a v1.2.1 -m 'v1.2.1' origin/main && git push origin v1.2.1`), **hoặc**
  - Chạy thủ công `workflow_dispatch` trên `main` (thường dùng để rollback nhanh với `skip_build: true` và `tag: sha-<commit>`).
- **Kill Switch an toàn:** Triển khai VM chỉ chạy khi repository variable `DEPLOY_VM_ENABLED` có giá trị `'true'`.

---

## 6. Checklist Thực thi

- [x] Mọi log production xuất dạng JSON một dòng, tự động có `traceId` và `vendorId`.
- [x] Header `Authorization`, `Cookie` và `body.password` được redact khỏi log.
- [x] `/healthz` kiểm tra liveness (không chạm DB); `/readyz` kiểm tra Postgres + Redis.
- [x] CI chạy `secret-scan`, `commitlint`, `quality`, `typecheck`, `test-unit`, `integration` (kèm RLS coverage check), `python`, `openapi-drift` và tổng hợp về `CI Gate`.
- [x] CD chỉ build image `linux/amd64` lên GHCR và chỉ deploy VM khi có release tag `v*` + `DEPLOY_VM_ENABLED=true`.
- [x] Grafana Alloy thu thập metrics, logs, traces và đẩy lên Grafana Cloud cùng Synthetic Monitoring.
