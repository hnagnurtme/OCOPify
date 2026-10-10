default:
  @just --list

# Install JavaScript workspace dependencies from the committed lockfile.
install:
  pnpm install --frozen-lockfile

# Postgres 16 + Redis 7 for local development.
up:
  docker compose up -d

down:
  docker compose down

# Production/Staging container stack (Postgres, Redis, API, AI-Worker from GHCR)
prod-up:
  docker compose -f docker-compose.prod.yml up -d

prod-down:
  docker compose -f docker-compose.prod.yml down

prod-pull:
  docker compose -f docker-compose.prod.yml pull

# Stop docker containers and kill running dev servers (api, web, mobile, ai)
stop:
  docker compose stop
  -lsof -ti :3000,5173,8081,8000 | xargs kill -9 >/dev/null 2>&1

format:
  pnpm format

format-check:
  pnpm format:check

lint:
  pnpm lint

typecheck:
  pnpm typecheck

test:
  pnpm test

# Integration tests require a separate, migrated test database.
test-integration:
  pnpm --filter @repo/api test:integration

# Update the lockfile after intentional dependency changes.
install-update:
  pnpm install --no-frozen-lockfile

build:
  pnpm build

verify: format-check lint typecheck test build audit

audit:
  pnpm audit:ci

secrets:
  pnpm secrets:scan

contract:
  pnpm contract:generate

dev:
  pnpm dev

start:
  pnpm start

api:
  pnpm --filter @repo/api dev

web:
  pnpm --filter @repo/web dev

mobile:
  pnpm --filter @repo/mobile dev

worker:
  cd apps/ai-worker && uv run uvicorn app.main:app --reload

worker-check:
  cd apps/ai-worker && uv run ruff check . && uv run ruff format --check . && uv run mypy app && uv run pytest && uv run pip-audit

db-generate:
  pnpm db:generate

db-migrate:
  pnpm db:migrate

# Development data: two vendors and one user per role.
db-seed:
  pnpm db:seed

# Master data from crawler: 34 provinces, categories, 196 vendors, 360 products, certs, stories, banners, flash sale.
db-seed-master:
  pnpm --filter @repo/api db:seed-master

# Upload external CDN media assets to Cloudflare R2 and update database records.
upload-r2 limit="":
  pnpm --filter @repo/api upload:r2 {{ if limit != "" { "--limit=" + limit } else { "" } }}

db-studio:
  pnpm db:studio

clean:
  pnpm clean

# Generate a tracked migration for policies/functions without schema changes.
db-custom name:
  cd apps/api && pnpm exec drizzle-kit generate --custom --name {{name}}

# Format only the explicitly selected files.
format-files +files:
  pnpm exec prettier --write {{files}}

# Fix lint only for explicitly selected API files (paths relative to apps/api).
lint-api-files +files:
  cd apps/api && pnpm exec eslint --fix {{files}}

purge-browsing-data batch_size="1000":
  cd apps/api && pnpm exec tsx src/purge-browsing-data.ts {{batch_size}}
