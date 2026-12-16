# ADR 0001: Technology stack

Status: accepted · Date: 2026-12-16

## Decision

- Monorepo: pnpm workspaces + Turborepo, TypeScript strict + `noUncheckedIndexedAccess`.
- Apps: `apps/staff` (Vite + React 19), `apps/parent` (PWA), `apps/platform` (Phase 12).
- Packages: `@edutrack/domain` (Zod schemas, permission keys, enums, money/score helpers),
  `@edutrack/api-client` (typed Supabase wrappers), `@edutrack/ui` (Tailwind v4 components).
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions). Business rules live in
  `app.*`/RPC functions; RLS is deny-by-default.
- Money: `bigint` pesewas (`_pesewas` suffix). Scores: `numeric(48,30)`, exposed to the
  client as display strings truncated to 2 decimals — never rounded, never parsed to float.
- Documents: separate Fastify worker (`workers/documents`) for PDF/Excel jobs via pgmq.

## Consequences

- PostgREST returns `numeric` as JSON numbers; every view exposing scores must cast `::text`.
- The service-role key may appear only in Edge Functions and the worker; CI enforces this.
