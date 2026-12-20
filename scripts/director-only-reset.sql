-- director-only-reset.sql
-- Wipes ALL school data and every user except director@school-a.test.
-- Keeps: auth.users/profiles/membership chain for the director, the
-- Great Step Academy school row, global catalogs (permissions, roles,
-- role_permissions) and school feature flags. Academic calendar, levels,
-- grading schemes and fee/branding settings are NOT kept — they are
-- school configuration the owner has not defined yet.

begin;

-- 1. All entity/transaction data (both schools).
truncate table
  absence_followups, academic_program_reviews, academic_programs,
  adjustments, admin_change_requests, approval_delegations,
  assessment_types, assessments, attendance_corrections,
  attendance_records, attendance_register_verifications, audit_log,
  bill_lines, bill_sequences, bills, budget_lines, cashier_sessions,
  class_subjects, classes, collector_authorizations,
  correction_requests, daily_reconciliations, data_quality_issues,
  delivery_reports, discount_rules, expenses, export_log, fee_items,
  fee_structure_items, fee_structures, guardians, import_batches,
  import_rows, leave_requests, mark_corrections, mark_sheets, marks,
  message_inbox, message_replies, message_templates, notifications,
  otp_challenges, outbox, payment_allocations, payment_attempts,
  payments, payroll_runs, permission_overrides, petty_cash_entries,
  provider_events, ranking_waivers, receipt_sequences, receipts,
  refunds, reminder_runs, report_card_versions, report_cards,
  report_schedules, scholarship_rules, school_events, school_notices,
  staff_appraisals, staff_profiles, stock_receipts, store_products,
  store_sale_items, store_sales, student_documents, student_enrolments,
  student_guardians, student_notes, student_status_history, students,
  subject_results, subjects, teaching_assignments, term_closing_items,
  term_results
cascade;

delete from auth.mfa_factors;
delete from auth.recovery_tokens;

-- 2. Identity chain: keep only the director user + Great Step Academy.
delete from membership_roles
 where membership_id in (
   select id from school_memberships
    where user_id <> '11111111-1111-1111-1111-111111111111'::uuid
       or school_id <> 'aaaaaaaa-0000-0000-0000-000000000001'::uuid
 );
delete from school_memberships
 where user_id <> '11111111-1111-1111-1111-111111111111'::uuid
    or school_id <> 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from profiles where id <> '11111111-1111-1111-1111-111111111111'::uuid;

-- 3. Remove Riverside Academy and its config.
delete from roles where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from feature_flags where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from school_settings where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from academic_years where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from terms where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from levels where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from schools where id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;

-- 3b. Great Step Academy's seeded academic structure (years, terms, levels)
-- and any leftover grading schemes — none of it was owner-configured.
delete from terms where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from academic_years where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from grading_bands where scheme_id in (
  select id from grading_schemes where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid
);
delete from grading_schemes where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from levels where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;

-- 4. Finally the non-director auth users.
delete from auth.users where id <> '11111111-1111-1111-1111-111111111111'::uuid;

commit;
