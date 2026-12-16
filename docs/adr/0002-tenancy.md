# ADR 0002: Multi-tenancy approach

Status: accepted · Date: 2026-12-16

## Decision

One shared database. Every school-owned row carries `school_id`; composite foreign keys
`(school_id, parent_id)` make cross-school references impossible at the constraint level.
Row-level security on every table calls `app.has_permission()` / scope helpers
(`app.teaches_student`, `app.is_guardian_of`).

## Consequences

- Cheap policies: `school_id` is indexed everywhere and denormalised onto child tables
  (e.g. `marks.school_id`) so policies never join upward.
- A second school is just rows — no per-school infrastructure until Phase 12.
- Revisit separate databases only if a school has a contractual/regulatory reason.
