# Project notes for agents

## Stack
pnpm + Turborepo monorepo. Apps: `apps/staff`, `apps/parent`, `apps/platform`.
Packages: `@edutrack/domain`, `@edutrack/api-client`, `@edutrack/ui`.
Backend: Supabase (Postgres/Auth/Storage/Edge Functions). Worker: `workers/documents`.

## Commands
- Install: `pnpm install`
- Dev: `pnpm dev` (turbo)
- Lint/typecheck/test/build: `pnpm lint|typecheck|test|build`
- DB: `supabase start` (needs Docker), `supabase db reset`, `supabase test db`
- Types: `supabase gen types typescript --local > packages/domain/src/database.types.ts`
- Checks: `pnpm check:no-service-key`, `pnpm check:bundle-budget`

## Hard rules (from docs/)
- Money = bigint pesewas; scores = numeric(48,30), display truncated never rounded.
- `school_id` on every school-owned row; composite FKs; deny-by-default RLS.
- Business rules in RPCs (`public.*`) and helpers (`app.*`); components never
  call supabase-js directly — go through `packages/api-client`.
- Migration without a pgTAP test does not merge. Fictional data only in seed.
- Service-role key never in `apps/` (CI enforced).

## Local Postgres (no Docker/Supabase CLI)
`scripts/db-local.mjs` runs migrations + RLS checks against plain PostgreSQL
using `supabase/local-shim.sql` (dev-only emulation of auth/storage schemas).
Env: PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE (defaults localhost:5432
postgres/admin/edutrack).
- `node scripts/db-local.mjs migrate|verify|reset`
- This verifies schema/RLS/RPCs only — the apps still need real Supabase for
  Auth/Realtime/Storage.
