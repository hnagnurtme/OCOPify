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

db-studio:
  pnpm db:studio

clean:
  pnpm clean
