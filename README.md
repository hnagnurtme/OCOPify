# OCOPify

OCOPify is a commerce platform for OCOP products. This monorepo holds the NestJS API, the React web app, the Expo mobile app, the Python AI worker, and shared packages.

## Architecture

![OCOPify production architecture](docs/assets/architecture.png)

Details: [docs/08-kien-truc-he-thong-production.md](docs/08-kien-truc-he-thong-production.md).

## Stack

| Area      | Technology                                                    |
| :-------- | :------------------------------------------------------------ |
| Backend   | NestJS, Drizzle ORM, PostgreSQL 16 (RLS), Redis 7, BullMQ     |
| Web       | React 19, Vite, Tailwind CSS v4, TanStack Query               |
| Mobile    | Expo, React Native                                            |
| AI worker | FastAPI, Gemini / Groq                                        |
| Infra     | AWS Lightsail, Docker Compose, Cloudflare (Pages, Tunnel, R2) |
| Ops       | Grafana Alloy, Grafana Cloud, daily `pg_dump` backup to R2    |

## Repository layout

```text
apps/       api · web · mobile · ai-worker
packages/   api-contract · shared-types · eslint-config · tsconfig
infra/      terraform · ansible · alloy · postgres
docs/       design docs, rules, ADRs, decision records
scripts/    deploy, backup, restore, repo automation
```

## Getting started

```bash
just install   # install dependencies
just up        # start local Postgres and Redis
just dev       # run all dev servers
just verify    # format, lint, typecheck, test, build, audit
```

Full setup: [setup.md](setup.md). Run `just --list` for every recipe.

## Documentation

- [docs/README.md](docs/README.md): technical documentation index
- [docs/09-quy-trinh-phat-trien.md](docs/09-quy-trinh-phat-trien.md): command policy, feature workflow, AI agent rules, testing, security
- [docs/rules](docs/rules): coding rules (binding)
- [docs/adr](docs/adr): architecture decisions
- [docs/ai](docs/ai): multi-agent workflow and decision records
