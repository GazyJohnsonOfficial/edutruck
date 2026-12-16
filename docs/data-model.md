# EduTrack data model (summary)

Kept in sync with `supabase/migrations/`. Conventions: `snake_case`, plural tables,
`<table>_id` FKs, `_pesewas` money (bigint), `_at` timestamps, `school_id` on every
school-owned row, composite FKs `(school_id, parent_id)`.

## Core (0001)

`schools` · `profiles` (id = auth.users.id; kind staff|guardian) ·
`school_memberships` (user↔school, status invited|active|suspended|ended) ·
`permissions` (catalogue) · `roles` + `role_permissions` (per-school bundles) ·
`membership_roles` · `permission_overrides` (time-limited grant/deny) ·
`audit_log` (append-only, trigger-written) · `notifications` · `outbox` ·
`message_templates` · `feature_flags` · `school_settings` · `otp_challenges`

## Students (0003)

`levels` → `classes` · `academic_years` (one `is_current`) → `terms` ·
`students` (unique admission_no per school, never hard-deleted) ·
`student_status_history` · `student_enrolments` (unique per student+year) ·
`guardians` (shared by siblings; `user_id` set on OTP verify) ·
`student_guardians` (verification_status pending|verified|revoked — parent access
requires `verified`) · `student_documents` · `import_batches`/`import_rows`

## Academics (0004)

`subjects` · `class_subjects` · `teaching_assignments` (drives teacher scope) ·
`assessment_types` · `assessments` · `grading_schemes`/`grading_bands`
(`numrange` + exclusion constraint: no overlaps) · `mark_sheets`
(draft→submitted→returned→approved) · `marks` (`numeric(48,30)`, score↔status check:
missing marks carry a reason, never zero) · `mark_corrections` ·
`subject_results`/`term_results` (versioned, `superseded_at`) ·
`ranking_waivers` · `report_cards`/`report_card_versions` · `attendance_records`

## Finance (0005)

`fee_items` · `fee_structures`/`fee_structure_items` · `bills`/`bill_lines` ·
`adjustments` (discount|waiver|charge; approver ≠ requester) · `cashier_sessions`
(fees|store) · `payments` (pending→verified|failed; verified→reversed only) ·
`payment_allocations` (≤ payment, deferred check) · `payment_attempts` ·
`provider_events` (unique provider+event = webhook idempotency) ·
`receipt_sequences`/`receipts` (receipt only after verification) · `refunds` ·
`daily_reconciliations` · `reminder_runs`

Views: `student_bill_balance`, `student_balance` (security_invoker; verified money only).

## Storage (0006)

Private buckets: `documents`, `photos`, `report-cards`, `receipts`, `exports`.
Paths `{school_id}/{student_id}/{file}`; policies mirror table permissions.
