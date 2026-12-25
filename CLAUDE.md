# CLAUDE.md

## Stack & Ports
- Monorepo: `apps/web` (React/Vite, `:5173`, proxies `/api` -> `:3000`), `apps/api` (Express/TypeScript via `tsx`, `:3000`), PostgreSQL 16 via Docker/Colima (`:5432`), Prisma ORM.

## Startup & Setup
1. `colima start` -> `docker compose up -d`
2. `npm run dev` in `apps/api`, then `npm run dev` in `apps/web`
- Required env vars: `JWT_SECRET`, `USER_HASH_SALT`, `PROFILE_ENCRYPTION_KEY` (`openssl rand -base64 32`), plus Google OAuth IDs if using Google sign-in.

## Contracts & DB
- Contracts live in `apps/api/src/contracts`; `apps/web/src/contracts` is generated. Run `npm run contracts:sync` after edits; CI runs `npm run contracts:check`.
- Migrations: `npx prisma generate` and `npx prisma migrate dev --name <what>` in `apps/api` (commit migrations; production uses `migrate deploy`).

## Feature Specs (On-Demand)
- Read `docs/product-notes.md` only when working on Benchmarks, Exchange Rates, Bill PDFs, or the Expense/Bills wizard.
