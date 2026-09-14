# AGENTS.md — AI Agent Guidance & Operating Protocols

Welcome to **OCOPify Monorepo**. This file defines the mandatory conventions, verification harnesses, and command protocols for AI Assistants (Antigravity & Agents) working on this codebase.

> **The source of truth for coding rules is [`docs/rules/`](docs/rules/); architectural decisions live in [`docs/adr/`](docs/adr/).** This file only describes _how to operate_: commands, verification harness, and MCP setup. Where the two conflict, `docs/` wins.

---

## 1. Strict Command Protocol (`justfile`)

All build, test, linting, migration, and development commands **MUST** be executed through `just` recipes. Do NOT invoke `npm`, `yarn`, `pnpm`, or `pip` directly when a `just` command exists.

### Primary Commands Matrix

| Task Category                | Command             | Description                                                        |
| :--------------------------- | :------------------ | :----------------------------------------------------------------- |
| **Setup & Infra**            | `just install`      | Install all workspace dependencies (`pnpm install`)                |
|                              | `just up`           | Start local Postgres 16 + Redis 7 via `docker-compose`             |
|                              | `just down`         | Stop and remove local infra containers                             |
| **Development**              | `just dev`          | Start full monorepo dev servers (`web`, `api`, `mobile`)           |
|                              | `just api`          | Start backend NestJS API (`apps/api`)                              |
|                              | `just web`          | Start frontend React 19 + Vite SPA (`apps/web`)                    |
|                              | `just mobile`       | Start Expo mobile app (`apps/mobile`)                              |
|                              | `just worker`       | Start Python AI Worker (`apps/ai-worker`)                          |
| **Verification & Quality**   | `just typecheck`    | Run TypeScript typechecking across all workspaces                  |
|                              | `just lint`         | Run ESLint across all workspaces                                   |
|                              | `just test`         | Run unit & integration tests (Vitest)                              |
|                              | `just build`        | Build all workspaces                                               |
|                              | `just audit`        | Run dependency audit (`scripts/audit.mjs`)                         |
|                              | `just format-check` | Check formatting without writing                                   |
|                              | `just verify`       | Full suite: format-check → lint → typecheck → test → build → audit |
|                              | `just worker-check` | Python checks: ruff, ruff format, mypy, pytest, pip-audit          |
| **Database & API Contracts** | `just db-generate`  | Generate Drizzle migrations from schema (`drizzle-kit generate`)   |
|                              | `just db-migrate`   | Apply database migrations                                          |
|                              | `just db-seed`      | Seed dev data (two vendors, one user per role)                     |
|                              | `just db-studio`    | Launch Drizzle Studio                                              |
|                              | `just contract`     | Export OpenAPI spec & generate `@repo/api-contract`                |
| **Security & Utilities**     | `just secrets`      | Scan repository for leaked secrets using `gitleaks`                |
|                              | `just format`       | Format code using Prettier                                         |
|                              | `just clean`        | Clean build artifacts and node_modules                             |

> `just db-migrate`, `db-seed`, and `db-studio` require a running Postgres instance — run `just up` first.

---

## 2. Monorepo Architecture & Directory Scope

```
.
├── apps/
│   ├── api/          # NestJS modular monolith — Drizzle + RLS + CASL/ABAC
│   ├── web/          # React 19 + Vite 6 + Tailwind 4 SPA (NO Next.js — see ADR 0006)
│   ├── mobile/       # React Native / Expo app (expo-secure-store)
│   └── ai-worker/    # Python FastAPI AI worker (uv, ruff, mypy)
├── packages/
│   ├── api-contract/ # Auto-generated OpenAPI client SDK
│   ├── shared-types/ # Shared TypeScript interfaces & DTOs
│   ├── eslint-config/# Shared ESLint configurations
│   └── tsconfig/     # Shared TypeScript configurations
├── docs/
│   ├── rules/        # Per-domain coding rules — READ BEFORE EDITING CODE
│   └── adr/          # Architecture Decision Records
├── scripts/          # Repo tooling (audit.mjs)
└── .agents/          # Workspace AI Agent configurations & MCP settings
```

---

## 3. Mandatory Verification Harness (Self-Correction Loop)

Before marking any task as complete, the AI Agent **MUST** run the appropriate verification commands:

1. **For TypeScript/JS edits (`apps/web`, `apps/api`, `apps/mobile`, `packages/*`)**:
   - Run `just typecheck`
   - Run `just lint`
2. **For Python edits (`apps/ai-worker`)**:
   - Run `just worker-check`
3. **For API endpoint or DTO changes**:
   - Run `just contract`
4. **Before finalizing any non-trivial pull request or feature**:
   - Run `just verify`

_Rule: If any verification command fails, the AI MUST read the exact error traceback and resolve the underlying issue before declaring completion. Never suppress type errors with `any` or `@ts-ignore`._

---

## 4. Coding Conventions & Standards

The complete rules live in [`docs/rules/`](docs/rules/). Read the file matching the area you are editing. _(Rule documents are written in Vietnamese; filenames are kept verbatim.)_

| Area           | Required reading                                                                                                                                                            |
| :------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every change   | [`00-nguyen-tac-chung.md`](docs/rules/00-nguyen-tac-chung.md) (general principles), [`01-typescript.md`](docs/rules/01-typescript.md)                                       |
| `apps/api`     | [`02-backend-nestjs.md`](docs/rules/02-backend-nestjs.md), [`03-database-drizzle.md`](docs/rules/03-database-drizzle.md), [`06-api-design.md`](docs/rules/06-api-design.md) |
| `apps/web`     | [`04-frontend-react.md`](docs/rules/04-frontend-react.md)                                                                                                                   |
| `apps/mobile`  | [`05-mobile-expo.md`](docs/rules/05-mobile-expo.md)                                                                                                                         |
| Auth / secrets | [`07-security.md`](docs/rules/07-security.md)                                                                                                                               |
| Tests          | [`08-testing.md`](docs/rules/08-testing.md)                                                                                                                                 |
| Commits / CI   | [`09-git-va-ci.md`](docs/rules/09-git-va-ci.md), [`10-infra-devops.md`](docs/rules/10-infra-devops.md)                                                                      |

Binding architectural constraints (see [`docs/adr/`](docs/adr/)):

- **ADR 0001** — Modular monolith. Do not split into microservices.
- **ADR 0002** — **Drizzle**, not Prisma. All schema changes go through `just db-generate` + `just db-migrate`.
- **ADR 0003** — Data authorization is enforced by **Postgres RLS**, not by filtering in the application layer.
- **ADR 0004** — **CASL/ABAC**, not plain RBAC.
- **ADR 0005** — Service-to-service calls are signed with **HMAC**, not mTLS.
- **ADR 0006** — The web client is an **SPA**. Do not introduce Next.js, server components, or `app/`-style file-based routing.

Quick summary: TypeScript strict mode, never `any`, always declare explicit return types; import through the `@repo/*` workspace aliases; all client-server communication must be typed through `@repo/api-contract`; Python is strictly typed with `mypy` and formatted/linted with `ruff`.

---

## 5. MCP Integrations Guidelines

Reference configuration: [`.agents/mcp_config.example.json`](.agents/mcp_config.example.json). Copy it to `.agents/mcp_config.json` (git-ignored) and fill in real tokens.

### Figma MCP (`figma-developer-mcp`)

- **Brand Primary Color**: `#168a5b` (OCOP Primary Green).
- **Typography**: `Be Vietnam Pro` (`beVietnamPro`).
- **Component Design**: Match UI tokens, spacing, and variants from the Figma `OCOPify` design system (`sLdzayGzNkNAJdylyXy7o6`).
- Requires `FIGMA_API_KEY` — a Figma Personal Access Token.

### Supabase MCP (`@supabase/mcp-server-supabase`)

- Runs in `--read-only` mode. Requires `SUPABASE_ACCESS_TOKEN` (Personal Access Token) and `--project-ref=<project-ref>`.
- Always inspect live database schema, table relations, and **RLS policies** before writing queries or Drizzle schema changes.
- Note: the default dev environment uses local Postgres via `just up` (see `docker-compose.yml`). The Supabase MCP is only for inspecting the schema and policies of a real Supabase environment.

---

## 6. Security Protocols

- Never hardcode API keys, passwords, or personal access tokens directly in source files.
- Place local environment variables in `.env` (git-ignored); keep `.env.example` up to date.
- Store local MCP configuration overrides in `.agents/mcp_config.json` (git-ignored). **Only `.agents/mcp_config.example.json`, with placeholders, may be committed.**
- Verify credential hygiene by running `just secrets`. Install the scanner first: `brew install gitleaks`.
