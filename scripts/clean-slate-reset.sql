-- clean-slate-reset.sql
-- Wipes ALL demo, fake, entity, financial, academic, communication, and
-- test/audit records across all tables while keeping the active school
-- (Great Step Academy) and clean portal access accounts
-- (teacher@school-a.test, director@school-a.test, admin@school-a.test)
-- ready for sign-in with zero records.

begin;

-- 1. Wipe all entity, academic, financial, operational, comms, and log tables.
truncate table
  absence_followups,
  academic_program_reviews,
  academic_programs,
  adjustments,
  admin_change_requests,
  approval_delegations,
  assessment_types,
  assessments,
  attendance_corrections,
  attendance_records,
  attendance_register_verifications,
  audit_log,
  bill_lines,
  bill_sequences,
  bills,
  budget_lines,
  cashier_sessions,
  class_subjects,
  classes,
  collector_authorizations,
  correction_requests,
  daily_reconciliations,
  data_quality_issues,
  delivery_reports,
  discount_rules,
  expenses,
  export_log,
  fee_items,
  fee_structure_items,
  fee_structures,
  guardians,
  import_batches,
  import_rows,
  leave_requests,
  mark_corrections,
  mark_sheet_events,
  mark_sheets,
  marks,
  message_inbox,
  message_replies,
  message_templates,
  notifications,
  otp_challenges,
  outbox,
  parent_meetings,
  payment_allocations,
  payment_attempts,
  payments,
  payroll_runs,
  period_attendance_records,
  permission_overrides,
  petty_cash_entries,
  provider_events,
  ranking_waivers,
  receipt_sequences,
  receipts,
  refunds,
  remark_templates,
  reminder_runs,
  report_card_versions,
  report_cards,
  report_schedules,
  scholarship_rules,
  school_events,
  school_notices,
  staff_appraisals,
  staff_profiles,
  stock_receipts,
  store_products,
  store_sale_items,
  store_sales,
  student_documents,
  student_enrolments,
  student_guardians,
  student_notes,
  student_status_history,
  student_term_remarks,
  students,
  subject_remarks,
  subject_results,
  subjects,
  teaching_assignments,
  teaching_resources,
  term_closing_items,
  term_results
cascade;

-- 2. Clear leftover MFA enrollments, recovery tokens, and duplicate identities.
delete from auth.mfa_factors;
delete from auth.recovery_tokens;

-- 3. Remove any non-portal users (keeping director, admin & teacher on Great Step Academy).
delete from membership_roles
 where membership_id in (
   select m.id from school_memberships m
   join auth.users u on u.id = m.user_id
   where lower(u.email) not in ('director@school-a.test', 'admin@school-a.test', 'teacher@school-a.test')
      or m.school_id <> 'aaaaaaaa-0000-0000-0000-000000000001'::uuid
 );

delete from school_memberships
 where user_id not in (
   select id from auth.users
   where lower(email) in ('director@school-a.test', 'admin@school-a.test', 'teacher@school-a.test')
 )
    or school_id <> 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;

delete from profiles
 where id not in (
   select id from auth.users
   where lower(email) in ('director@school-a.test', 'admin@school-a.test', 'teacher@school-a.test')
 );

-- Deduplicate auth.identities so each kept account has a single clean identity row.
delete from auth.identities a
 using auth.identities b
 where a.user_id = b.user_id
   and a.provider = b.provider
   and a.id > b.id;

delete from auth.users
 where lower(email) not in ('director@school-a.test', 'admin@school-a.test', 'teacher@school-a.test');

-- 4. Ensure teacher@school-a.test login exists cleanly with Teacher role on Great Step Academy.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data
)
values (
  '33333333-3333-3333-3333-333333333333',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'teacher@school-a.test',
  crypt('DemoPass123!', gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Efua Teacher"}'
)
on conflict (id) do update
  set encrypted_password = crypt('DemoPass123!', gen_salt('bf')),
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
      updated_at = now();

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(),
  u.id,
  u.email,
  jsonb_build_object('sub', u.id::text, 'email', u.email),
  'email',
  now(), now(), now()
from auth.users u
where lower(u.email) = 'teacher@school-a.test'
  and not exists (
    select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email'
  );

insert into public.profiles (id, full_name, email, kind, is_active)
select u.id, 'Efua Teacher', u.email, 'staff', true
from auth.users u
where lower(u.email) = 'teacher@school-a.test'
on conflict (id) do update
  set is_active = true;

insert into public.school_memberships (school_id, user_id, status, notification_prefs)
select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, u.id, 'active', '{}'::jsonb
from auth.users u
where lower(u.email) = 'teacher@school-a.test'
on conflict (school_id, user_id) do update
  set status = 'active',
      notification_prefs = '{}'::jsonb;

insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, r.id
from public.school_memberships m
join auth.users u on u.id = m.user_id
join public.roles r on r.school_id = m.school_id and r.key = 'teacher'
where m.school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid
  and lower(u.email) = 'teacher@school-a.test'
on conflict do nothing;

-- 5. Remove secondary demo school (Riverside Academy) completely.
delete from roles where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from feature_flags where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from school_settings where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from academic_years where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from terms where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from levels where school_id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;
delete from schools where id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid;

-- 6. Clear seeded/demo academic structure & settings on Great Step Academy.
delete from terms where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from academic_years where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from grading_bands where scheme_id in (
  select id from grading_schemes where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid
);
delete from grading_schemes where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
delete from levels where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;

update public.school_settings
   set academic_year_label = null,
       sms_monthly_cap = null,
       settings = '{}'::jsonb,
       updated_at = now()
 where school_id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;

update public.schools
   set settings = '{}'::jsonb,
       address = null,
       phone = null,
       email = null,
       motto = null,
       updated_at = now()
 where id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;

-- Clear any audit entries generated by the settings reset above.
delete from public.audit_log;

commit;
