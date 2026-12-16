# Rules → tests traceability

Every approved rule must have a proving test before its phase gate. A rule
without a test blocks the gate.

| Rule | Test |
|---|---|
| Every table has RLS enabled | `supabase/tests/database/000_rls_enabled.sql` |
| Cross-school deny on core tables | `010_cross_school_core.sql` |
| Cross-school deny on students/guardians | `020_cross_school_students.sql` |
| Parent sees only verified children | `030_parent_scope.sql` |
| Teacher sees only assigned classes | `040_teacher_scope.sql` |
| Missing marks never become zero; score↔status check | `rules/100_marks_constraints.sql` (Phase 3) |
| Grading bands: no overlap, boundary resolves once | `rules/110_grading_bands.sql` (Phase 3) |
| 65.678 → 65.67; ranks 1,2,2,4; ties on exact value | `rules/120_ranking_golden.sql` (Phase 3) |
| Corrections keep original; re-rank after approval | `rules/130_corrections.sql` (Phase 3) |
| Publish fails without approvals; positions hidden w/o waiver | `rules/140_publish_gate.sql` (Phase 3) |
| No receipt without verified payment | `rules/200_receipt_requires_verified.sql` (Phase 4) |
| Duplicate webhook → one payment | `rules/210_webhook_idempotency.sql` (Phase 4) |
| Receipt numbers unique under concurrency | `rules/220_receipt_numbers.sql` (Phase 4) |
| Pending payments never reduce balance | `rules/230_balance_ignores_pending.sql` (Phase 4) |
| Requester cannot approve own adjustment/refund | `rules/240_self_approval.sql` (Phase 4) |
