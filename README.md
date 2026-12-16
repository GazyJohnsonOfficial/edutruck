# EduTrack

Multi-school school management platform for Great Step Academy (Ghana) — students,
marks and report cards, fees and Mobile Money payments, and a parent app.

Docs: `documentation/` (scope, blueprint, permission model). Engineering docs in `docs/`.

## Layout

```
apps/staff        Staff web app (React + Vite)
apps/parent       Parent PWA (mobile-first, offline cache)
apps/platform     Platform admin (Phase 12)
packages/domain   Zod schemas, permission keys, enums, money/score helpers
packages/api-client  Typed Supabase wrappers + AppError
packages/ui       Shared Tailwind components
supabase/         config.toml, migrations/, functions/, tests/, seed.sql
workers/documents Fastify PDF/Excel worker (pgmq consumer)
e2e/              Playwright specs by role
```

## Setup

Prereqs: Node LTS, pnpm, Docker, Supabase CLI.

```bash
pnpm install
supabase start          # requires Docker
supabase db reset       # applies migrations + fictional seed
pnpm dev                # turbo dev across apps
```

Staff app: http://localhost:5173 · Parent: :5174 · Platform: :5175

Demo logins (seed data, password `DemoPass123!`):
`admin@school-a.test`, `director@school-a.test`, `teacher@school-a.test`,
`head@school-a.test`, `accountant@school-a.test`, `admin@school-b.test`.

## Rules that must never break

- Money is integer pesewas; scores are `numeric(48,30)` shown truncated to 2 dp.
- Every school-owned row has `school_id`; composite FKs; RLS deny-by-default.
- No receipt without a verified payment; pending money never reduces a balance.
- Missing marks carry a reason status — never an automatic zero.
- Separation of duties: requester ≠ approver, enforced in the database.
- Migrations ship with pgTAP tests; a migration without tests is not merged.
