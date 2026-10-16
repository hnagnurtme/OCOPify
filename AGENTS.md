# AGENTS.md — AI Agent Guidance & Operating Protocols

> **Source of truth for coding rules:** [`docs/rules/`](docs/rules/) (written in Vietnamese). **Architectural decisions:** [`docs/adr/`](docs/adr/). This file covers only what an agent would likely get wrong without help. Where docs conflict with this file, `docs/` wins.
>
> **Read first, every session:** [`docs/rules/12-ai-agent-protocol.md`](docs/rules/12-ai-agent-protocol.md) — source-of-truth hierarchy, what an agent may decide alone, what it must escalate, Figma and CodeGraph rules, Decision Records. Running several agents in parallel: [`docs/ai/`](docs/ai/) and the live lane board [`docs/ai/LANES.md`](docs/ai/LANES.md).

---

## 1. Command Protocol — Never Bypass `just`

All build, test, lint, migration, and dev commands **MUST** go through `just`. Never call `pnpm`, `npm`, `uv`, or `drizzle-kit` directly when a `just` recipe exists.

| Command                                 | What it actually runs                                                                             |
| :-------------------------------------- | :------------------------------------------------------------------------------------------------ |
| `just install`                          | `pnpm install --frozen-lockfile`                                                                  |
| `just up` / `just down`                 | `docker compose up -d` / `docker compose down` (Postgres 16 + Redis 7)                            |
| `just api` / `just web` / `just mobile` | `pnpm --filter @repo/<app> dev`                                                                   |
| `just worker`                           | `cd apps/ai-worker && uv run uvicorn app.main:app --reload`                                       |
| `just worker-check`                     | ruff check → ruff format --check → mypy app → pytest → pip-audit (all via `uv run`)               |
| `just db-generate`                      | `drizzle-kit generate`                                                                            |
| `just db-migrate`                       | `tsx src/core/database/migrate.ts` — **not** `drizzle-kit migrate`                                |
| `just contract`                         | export OpenAPI from NestJS → generate `packages/api-contract/src/generated.ts`                    |
| `just verify`                           | format-check → lint → typecheck → test → build → audit (in that order)                            |
| `just secrets`                          | `gitleaks detect --config .gitleaks.toml --no-banner --redact` — requires `brew install gitleaks` |

- `just db-migrate`, `just db-seed`, `just db-studio` require a running Postgres — run `just up` first.
- `just test` runs **unit tests only**. Integration tests: `pnpm test:integration` (inside `apps/api`).
- Node `>=20.18.0`; package manager `pnpm@9.15.4` (enforced by `packageManager` field).

---

## 2. Verification Harness — Run Before Declaring Done

| Changed area                             | Required commands                                                  |
| :--------------------------------------- | :----------------------------------------------------------------- |
| Any TS/JS file                           | `just typecheck` + `just lint`                                     |
| Python (`apps/ai-worker`)                | `just worker-check`                                                |
| Any API endpoint, DTO, or response shape | `just contract` then commit both `openapi.json` and `generated.ts` |
| Non-trivial feature or PR                | `just verify`                                                      |

Lint runs with `--max-warnings=0` in CI — zero warnings allowed. Fix the root cause; never suppress with `any` or `@ts-ignore`.

---

## 3. Database — The Two-URL Rule (Critical Gotcha)

There are two `DATABASE_URL`-style variables that **must never be swapped**:

| Variable                 | Role                                                               | Used by               |
| :----------------------- | :----------------------------------------------------------------- | :-------------------- |
| `DATABASE_URL`           | `boilerplate_app` (DML, `NOBYPASSRLS`)                             | NestJS app at runtime |
| `MIGRATION_DATABASE_URL` | `postgres` superuser → drops to `boilerplate_owner` via `SET ROLE` | `migrate.ts` only     |

Pointing the app at the owner role **silently disables RLS for all queries** — data leaks across vendors with no errors.

**Migration sequence** (`apps/api/src/core/database/migrate.ts`):

1. Connect with `MIGRATION_DATABASE_URL` (superuser, `max: 1` pool so `SET ROLE` is session-local)
2. Run `sql/00-roles.sql` — creates `boilerplate_owner` and `boilerplate_app` roles
3. `SET ROLE boilerplate_owner` — tables end up owned by this role, not the superuser
4. Apply Drizzle migrations from `apps/api/drizzle/`
5. Run `sql/99-grants.sql`

**Schema files** (edit these, never the generated migration SQL):
`apps/api/src/core/database/schema/` — `users.ts`, `vendors.ts`, `sessions.ts`, `audit-logs.ts`, `index.ts`

**Never edit** `apps/api/drizzle/` migration files or `drizzle/meta/` after they are merged to `main`. Fix forward with a new migration.

**Type conventions** (enforced by CI grep):

- Money: `bigint` in minor units, column named `price_minor`, companion `currency_code char(3)` defaulting to `'VND'`. Never `numeric`/`float`.
- Timestamps: always `timestamp('...', { withTimezone: true })`. Bare `timestamp()` is rejected.
- Enums: `text` + `CHECK` constraint. Not `pgEnum` — `ALTER TYPE ADD VALUE` cannot run inside a transaction and cannot be rolled back.
- Soft deletes: `deleted_at timestamptz`, not `is_deleted boolean`.
- Boolean columns: `is_` / `has_` prefix. Timestamp columns: `_at` suffix.

---

## 4. RLS — Invariants That Break Silently

Every table needs **both** `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. Without `FORCE`, the table-owner role bypasses its own policies (the migration role owns all tables).

**Exactly one policy per table.** Two `PERMISSIVE` policies are `OR`-ed by Postgres — this caused a real security incident (ADR-0003).

RLS is controlled by the session variable `app.access_mode` set via `set_config(..., true)` (`true` = is_local, resets at transaction end). The three values: `'admin'`, `'vendor'`, `'public'`. The `public` mode is unconditionally read-only (no `WITH CHECK`).

**All business queries must go through `TransactionManager`**:

```typescript
// Correct
this.txManager.run({ accessMode: 'vendor', vendorId: user.vendorId }, async (tx) => { ... });
this.txManager.runInRequestContext(async (tx) => { ... });

// NEVER in business code
this.txManager.raw; // escape hatch only
db.select();        // direct db access — bypasses RLS setup
```

A query outside a `TransactionManager`-managed transaction sees `app.access_mode` unset → **returns zero rows silently** (fail-closed). This manifests as "data disappeared" and is extremely hard to debug.

**RLS testing requirement:** Integration tests must connect as `boilerplate_app`, not `postgres`/owner. Tests using the owner role pass while the policy is completely broken. `vitest.integration.config.ts` sets `fileParallelism: false` — integration specs cannot run in parallel.

**RLS policies are hand-written** below the generated DDL inside the same migration `.sql` file. This is explicitly permitted by rule `03-database-drizzle.md F1`.

---

## 5. API Contract — Do Not Edit Generated Files

`just contract` runs two steps:

1. Starts NestJS with dummy env vars (no real Postgres/Redis — connections are lazy) and writes `packages/api-contract/openapi.json`
2. Generates `packages/api-contract/src/generated.ts` from that JSON

**Never manually edit:**

- `packages/api-contract/openapi.json`
- `packages/api-contract/src/generated.ts`

CI runs an `openapi-drift` job that regenerates and fails on any `git diff`. After any API shape change, run `just contract` and commit both files before opening a PR.

The frontend must consume types **exclusively** from `@repo/api-contract`. Hand-writing response shapes diverges silently.

---

## 6. Backend Architecture — 5-Layer Rule

Dependency direction (one-way, enforced by `eslint-plugin-boundaries`):

```
config ← common ← core ← integrations ← modules
```

- `config/`: Zod env schema (`src/config/env.schema.ts`). Every env var must appear in both this file and `apps/api/.env.example` — CI checks they match. No `.default()` for secrets.
- `common/`: Pure helpers, shared decorators, shared DTOs. Cannot import `core`, `integrations`, or `modules`.
- `core/`: Drizzle, Pino logger, OpenTelemetry, `TransactionManager`, global filters/interceptors/guards.
- `integrations/`: All outbound HTTP (`axios`, AWS SDK, OpenAI). Importing `axios` inside `modules/` is a linter error.
- `modules/`: Business slices. Cannot call `db.select()` directly.

**Module structure** (`modules/<feature>/`):

```
<feature>.module.ts
<feature>.controller.ts
<feature>.service.ts
<feature>.repository.ts
dto/
errors/
index.ts   ← the ONLY public surface; Repository is never exported from index
```

Services throw domain errors, **not** `HttpException`. `GlobalExceptionFilter` maps them to RFC 9457 responses. Do not `throw new NotFoundException()` in a service.

**CASL critical pitfall:** `ability.can('update', 'Product')` with a string subject ignores all conditions and returns `true`. Ownership checks require `subject('Product', entity)` — always.

---

## 7. API Design Conventions

- All endpoints prefixed `/api/v1`. No unversioned endpoints.
- `vendorId` must **never** appear in request DTOs — always read from the JWT via `@CurrentUser()`. CI grep fails if it appears in any `*.dto.ts`.
- All endpoints are authenticated by default (global `JwtAuthGuard`). Public endpoints require `@Public()` — omitting it gives a silent `401`.
- `ValidationPipe` is global with `whitelist: true` + `forbidNonWhitelisted: true`. Extra fields are rejected.
- `201 POST` must include a `Location` header. `204 DELETE` has no body.

**Response envelope — always:**

```json
{ "data": <payload> }
{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 137, "totalPages": 7 } }
```

Never return a bare array — no place to add `meta` later without a breaking change.

**Error format:** RFC 9457 with `Content-Type: application/problem+json`. Must include `code` (stable `SCREAMING_SNAKE_CASE`), `traceId`, and `invalidParams` for validation failures.

**Health endpoints** (excluded from `/api` prefix):

- `/healthz` — liveness: must NOT check DB. Failure → container restart.
- `/readyz` — readiness: checks DB + Redis. Failure → traffic removed.

---

## 8. TypeScript Strict Flags — Non-Negotiable

From `packages/tsconfig/base.json` (do not disable at app level):

- `noUncheckedIndexedAccess: true` — `arr[0]` is `T | undefined`. Every array access needs a guard.
- `exactOptionalPropertyTypes: true` — `{ foo?: string }` means the property can be absent or `string`, not `string | undefined`.
- `verbatimModuleSyntax: true` — type-only imports **must** use `import type { X }`. Especially important with NestJS decorators to avoid circular runtime imports.
- `useUnknownInCatchVariables: true` — `catch (error: unknown)`, never assume `.message` exists.
- `noPropertyAccessFromIndexSignature: true` — index signatures require bracket notation.

Banned by ESLint:

- `any` (`@typescript-eslint/no-explicit-any: 'error'`) — use `unknown` at boundaries, narrow with Zod.
- Non-null assertion `!` — except `createContext(null!)` for React contexts.
- `as` assertions on object literals — use Zod parsing for runtime narrowing.
- `../` relative imports crossing directory boundaries — use `@/` or `@repo/` aliases.
- `No React.FC` — TypeScript infers component return types from `.tsx` files.

---

## 9. Testing Quirks

**Two separate Vitest configs in `apps/api`:**

- `vitest.config.ts` — unit tests (`**/*.spec.ts`, excludes `*.integration.spec.ts`). Runs with `--sequence.shuffle`.
- `vitest.integration.config.ts` — integration tests (`**/*.integration.spec.ts`). `fileParallelism: false`. `testTimeout: 30_000`. Requires live Postgres + Redis.

`just test` = unit tests only. Integration tests require `just up` first.

**Coverage thresholds (Vitest enforces):**

- `src/common/utils/**`: lines/functions/statements 95%, branches 90%
- `src/modules/**`: lines/functions/statements 80%, branches 70%
- `src/core/database/schema/**` is excluded from coverage entirely.

**AI worker tests:** `uv run pytest` from `apps/ai-worker/`. `pythonpath = ["."]` is set in `pyproject.toml`. Do not call real LLM providers in tests — mock at the provider boundary.

---

## 10. Package Aliases — Must Be Declared in Three Places

Adding a new alias requires updating all three simultaneously or builds/IDE break silently.

**`apps/api`:** `tsconfig.json` paths + `vitest.config.ts` `resolve.alias` + `vitest.integration.config.ts` `resolve.alias`
**`apps/web`:** `tsconfig.json` paths + `vite.config.ts` `resolve.alias` + ESLint import resolver

Canonical aliases:

| App           | Alias                                                                | Target           |
| :------------ | :------------------------------------------------------------------- | :--------------- |
| `apps/api`    | `@/config`, `@/common`, `@/core`, `@/integrations`, `@/modules`      | `src/<layer>`    |
| `apps/web`    | `@/app`, `@/config`, `@/lib`, `@/shared`, `@/entities`, `@/features` | `src/<layer>`    |
| `apps/mobile` | same as web + `@/navigation`                                         | `src/<layer>`    |
| monorepo-wide | `@repo/shared-types`, `@repo/api-contract`                           | `packages/*/src` |

---

## 11. Frontend Architecture

**HTTP layer:** All API calls go through `apps/web/src/lib/http/client.ts`. Never use raw `fetch` or `axios` in components.

**Dependency direction** (enforced by `eslint-plugin-boundaries`):

```
app → features → entities → shared → lib → config
```

Feature A cannot import `features/B/components/Something`. Only `features/B` (its `index.ts` barrel).

**State management:**

- TanStack Query — server state (never copy to Zustand)
- Zustand — global client state only (theme, in-RAM access token)
- URL search params — filters/pagination
- `useState` — local UI state

**`shared/ui/`** contains shadcn primitives — do not edit these files. Add variants via `cva` or wrap in `shared/components/`.

**Routes** wired in `apps/web/src/app/router.tsx` last, after the page is ready. All routes use `lazy()` + `<Suspense>`.

**i18n** locale files: `apps/web/src/lib/i18n/locales/{en,vi}/auth.json`.

---

## 12. Mobile — Metro Gotcha

The app uses `app.config.ts` (not `app.json`) — required for per-profile env injection.

`metro.config.js` must configure `watchFolders`, `nodeModulesPaths`, and `unstable_enablePackageExports = true` for pnpm symlinks. Without this, Metro loads two React instances → "Invalid hook call" at runtime.

Storage rules:

- Refresh token → `expo-secure-store` with `keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY` (intentionally does not survive device migration)
- Access token → RAM only (Zustand, no persist middleware)
- Never `AsyncStorage` for secrets

---

## 13. Python AI Worker

**Package manager: `uv`** — never activate the venv manually, always `uv run <cmd>`.
All `uv run` commands must execute from `apps/ai-worker/` (justfile `cd`s there explicitly).

- Python `>=3.12`, mypy `strict = true` targeting `app/` only
- ruff: line-length 100, target `py312`
- pytest: `pythonpath = ["."]` in `pyproject.toml`

**HMAC requirement (ADR-0005):** The canonical string for M2M signatures must be constructed byte-for-byte identically on both sides. Most common failure: JSON key ordering differs between serializers. Keep the raw body for webhook signature verification — do not re-serialize parsed JSON.

---

## 14. CI Pipeline

- CI only runs on push/PR to `main` and `develop`. No CI on other branches.
- Editing only `docs/**`, `*.md`, or `AGENTS.md` on a PR to `develop` skips all code quality jobs (`docs_only=true`). PRs into `main` always run the full suite.
- Only one branch-protection check needed: **`CI Gate`** (aggregates all jobs).
- Migrations must **not** run in the container startup command — multiple replicas would race.
- Docker images are built for `api` and `ai-worker` only. Web deployment is Cloudflare Pages (automatic).

---

## 15. Feature Implementation Order

When adding a feature that touches both backend and frontend, this order is required:

1. Schema change → `just db-generate` → `just db-migrate`
2. Hand-write RLS policies below the generated DDL in the migration `.sql` file
3. Write integration tests for RLS isolation (two vendors; verify cross-vendor isolation for read, write, and public modes)
4. Implement DTOs, repository, service, controller (with OpenAPI decorators)
5. `just contract` → commit both `openapi.json` and `generated.ts`
6. Frontend consumes types from `@repo/api-contract` only
7. Wire routes in `apps/web/src/app/router.tsx` last

---

## 16. Naming Conventions

- Domain terms `Seller`, `Shop`, `Item` are **banned**. Use: `Vendor`, `Vendor`, `Product`.
- Roles: `PLATFORM_ADMIN`, `VENDOR_ADMIN`, `VENDOR_STAFF`, `CUSTOMER`.
- Files: `kebab-case` with role suffix — `product.service.ts`, `use-products.ts`.
- Classes/types/interfaces: `PascalCase`, no `I` prefix (`ProductRepository`, not `IProductRepository`).
- Boolean vars: `is`/`has`/`can`/`should` prefix.
- Async finders: `findX` returns `null`; `findXOrThrow` throws.

---

## 17. Coding Rules Reference

| Area            | Read                                                                                                     |
| :-------------- | :------------------------------------------------------------------------------------------------------- |
| Every change    | `docs/rules/00-nguyen-tac-chung.md`, `docs/rules/01-typescript.md`, `docs/rules/12-ai-agent-protocol.md` |
| `apps/api`      | `docs/rules/02-backend-nestjs.md`, `docs/rules/03-database-drizzle.md`, `docs/rules/06-api-design.md`    |
| `apps/web`      | `docs/rules/04-frontend-react.md`                                                                        |
| `apps/mobile`   | `docs/rules/05-mobile-expo.md`                                                                           |
| Auth / secrets  | `docs/rules/07-security.md`                                                                              |
| Tests           | `docs/rules/08-testing.md`                                                                               |
| Commits / CI    | `docs/rules/09-git-va-ci.md`, `docs/rules/10-infra-devops.md`                                            |
| UI / Figma      | `docs/rules/11-ui-design-system.md`, `docs/ai/03-figma-ui-workflow.md`                                   |
| Parallel agents | `docs/ai/00-orchestration.md`, `docs/ai/LANES.md`                                                        |

ADR constraints in brief:

- **ADR-0001**: Modular monolith — do not split into microservices.
- **ADR-0002**: Drizzle, not Prisma.
- **ADR-0003**: Authorization via Postgres RLS, not app-layer filtering.
- **ADR-0004**: CASL/ABAC, not plain RBAC.
- **ADR-0005**: M2M calls signed with HMAC, not mTLS.
- **ADR-0006**: SPA — no Next.js, server components, or `app/`-style routing.

---

## 18. MCP & Security

- `.agents/mcp_config.json` is git-ignored. Only `.agents/mcp_config.example.json` (with placeholders) may be committed.
- **Figma MCP:** brand primary `#168a5b`, font `Be Vietnam Pro`, design system file `sLdzayGzNkNAJdylyXy7o6`.
- **Supabase MCP:** `--read-only` mode; for inspecting live schema and RLS policies only. Local dev uses Docker Postgres (`just up`).
- `VITE_*` env vars are embedded in the build output — never put secrets there.
- `ARGON2_MEMORY_COST` must be `>=19456` (OWASP minimum). Do not lower it.
- File uploads use presigned URLs (client → API for URL → client uploads directly to R2). Files must not pass through the API body. Magic bytes verify file type, not extension.
- Idempotency-Key is required for: orders, payments, refunds, AI worker calls, bulk notifications.
- Run `just secrets` to check for leaked credentials (`brew install gitleaks` required).

## 19. Git Commit Policy

When making commits on behalf of the user (e.g. via `git-master` skill or any omo workflow):

- **Never add** `Co-authored-by:` trailers or `Ultraworked with [Sisyphus]` footers to commit messages.
- **Never add** any AI attribution lines to commit bodies.
- Commit messages must contain only: subject line, optional body, and conventional commit fields.
- The commit author is always the human developer — not the AI agent.

<!-- CODEGRAPH_START -->

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->
