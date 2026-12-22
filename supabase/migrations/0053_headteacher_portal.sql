-- 0053_headteacher_portal.sql
-- Complete backend schema, strict RBAC, and RPCs for the Headteacher Portal.

begin;

-- ---------------------------------------------------------------------------
-- 1. Pure Headteacher Role Permissions (Section 12 separation of duties)
-- ---------------------------------------------------------------------------
delete from public.role_permissions rp
using public.roles r
where rp.role_id = r.id
  and (r.key = 'headteacher' or r.name = 'Headteacher')
  and rp.permission_key in (
    'dashboard.leadership',
    'dashboard.admin',
    'school.settings.manage',
    'settings.operational.edit',
    'students.create', 'students.edit', 'students.import', 'students.promote.apply',
    'guardians.view', 'guardians.link', 'guardians.verify', 'guardians.unlink', 'guardians.collectors',
    'users.view', 'users.invite', 'users.manage', 'users.deactivate',
    'roles.manage', 'roles.edit', 'roles.assign', 'access.review',
    'payments.record', 'payments.verify', 'receipts.issue',
    'fees.configure', 'fees.edit', 'fees.request', 'fees.view',
    'payroll.view', 'payroll.run',
    'terms.unlock', 'thresholds.edit',
    'marks.enter'
  );

insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'dashboard.leadership.view', 'approvals.inbox',
  'marks.monitor', 'marks.approve', 'marks.reopen', 'corrections.approve', 'results.process',
  'reportcards.preview', 'reportcards.remark', 'reportcards.publish', 'reportcards.withdraw',
  'students.view', 'students.promote.approve', 'students.status.decide', 'discipline.manage',
  'attendance.view', 'attendance.corrections.approve', 'attendance.policy.edit',
  'staff.workload.view', 'assignments.approve', 'leave.approve.first',
  'appraisal.teaching', 'observation.manage', 'staff.attendance.view',
  'performance.view.school', 'reports.view', 'reports.export',
  'escalations.manage', 'notices.approve', 'notices.send', 'notices.emergency',
  'calendar.approve', 'grading.edit', 'assessment.rules.edit', 'terms.close',
  'finance.snapshot.view', 'fees.status.view',
  'audit.view.sensitive',
  'classes.view', 'calendar.view', 'notices.view', 'staff.view',
  'self.profile', 'self.leave', 'self.payslips'
]) as k
where r.key = 'headteacher' or r.name = 'Headteacher'
on conflict (role_id, permission_key) do nothing;

-- Keep app.seed_school_roles aligned for future schools too
create or replace function app.seed_school_roles(p_school uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.roles (school_id, key, name, is_system)
  select p_school, t.key, t.name, true
  from (values
    ('director','Director'),
    ('administrator','Administrator'),
    ('teacher','Teacher'),
    ('headteacher','Headteacher'),
    ('accountant','Accountant / Cashier'),
    ('hr','HR'),
    ('store_staff','Store Staff')
  ) as t(key, name)
  on conflict (school_id, key) do nothing;

  -- Administrator role template (pure office & student records)
  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    ('administrator','dashboard.admin'),
    ('administrator','school.settings.manage'),
    ('administrator','settings.operational.edit'),
    ('administrator','settings.view'),
    ('administrator','integrations.view'),
    ('administrator','students.view'),('administrator','students.create'),('administrator','students.edit'),
    ('administrator','students.import'),('administrator','students.documents.view'),
    ('administrator','students.promote'),('administrator','students.promote.apply'),('administrator','students.status.record'),
    ('administrator','admissions.view'),('administrator','admissions.manage'),
    ('administrator','guardians.view'),('administrator','guardians.link'),('administrator','guardians.verify'),
    ('administrator','guardians.unlink'),('administrator','guardians.collectors'),
    ('administrator','classes.view'),('administrator','classes.manage'),('administrator','subjects.manage'),
    ('administrator','assessments.setup'),('administrator','calendar.view'),('administrator','calendar.manage'),
    ('administrator','users.view'),('administrator','users.invite'),('administrator','users.manage'),
    ('administrator','roles.manage'),('administrator','access.review'),('administrator','staff.view'),
    ('administrator','notices.view'),('administrator','notices.send'),('administrator','notices.bulk.request'),
    ('administrator','notifications.send'),('administrator','inbox.manage'),('administrator','templates.edit'),
    ('administrator','letters.generate'),
    ('administrator','attendance.view'),('administrator','attendance.edit'),('administrator','attendance.record'),
    ('administrator','attendance.corrections.apply'),
    ('administrator','results.view'),('administrator','reportcards.print'),
    ('administrator','reports.view'),('administrator','reports.export'),('administrator','reports.contacts.export'),
    ('administrator','reports.schedule'),
    ('administrator','audit.view'),('administrator','audit.view.own-scope'),
    ('administrator','data.quality.view'),('administrator','dataquality.view'),('administrator','data.quality.manage'),
    ('administrator','fees.status.view'),('administrator','support.requests'),
    ('administrator','self.profile'),('administrator','self.leave'),('administrator','self.payslips'),
    -- Headteacher role template
    ('headteacher','dashboard.leadership.view'),('headteacher','approvals.inbox'),
    ('headteacher','marks.monitor'),('headteacher','marks.approve'),('headteacher','marks.reopen'),
    ('headteacher','corrections.approve'),('headteacher','results.process'),
    ('headteacher','reportcards.preview'),('headteacher','reportcards.remark'),
    ('headteacher','reportcards.publish'),('headteacher','reportcards.withdraw'),
    ('headteacher','students.view'),('headteacher','students.promote.approve'),
    ('headteacher','students.status.decide'),('headteacher','discipline.manage'),
    ('headteacher','attendance.view'),('headteacher','attendance.corrections.approve'),
    ('headteacher','attendance.policy.edit'),
    ('headteacher','staff.workload.view'),('headteacher','assignments.approve'),
    ('headteacher','leave.approve.first'),('headteacher','appraisal.teaching'),
    ('headteacher','observation.manage'),('headteacher','staff.attendance.view'),
    ('headteacher','performance.view.school'),('headteacher','reports.view'),('headteacher','reports.export'),
    ('headteacher','escalations.manage'),('headteacher','notices.approve'),
    ('headteacher','notices.send'),('headteacher','notices.emergency'),
    ('headteacher','calendar.approve'),('headteacher','grading.edit'),
    ('headteacher','assessment.rules.edit'),('headteacher','terms.close'),
    ('headteacher','finance.snapshot.view'),('headteacher','fees.status.view'),
    ('headteacher','audit.view.sensitive'),('headteacher','classes.view'),
    ('headteacher','calendar.view'),('headteacher','notices.view'),('headteacher','staff.view'),
    ('headteacher','self.profile'),('headteacher','self.leave'),('headteacher','self.payslips')
  ) as g(role_key, permission_key) on r.key = g.role_key
  where r.school_id = p_school
  on conflict (role_id, permission_key) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Schema Extensions & New Headteacher Operational Tables
-- ---------------------------------------------------------------------------
alter table public.report_cards
  add column if not exists headteacher_remark text,
  add column if not exists headteacher_remark_by uuid references auth.users(id),
  add column if not exists headteacher_remark_at timestamptz,
  add column if not exists withdrawn_reason text,
  add column if not exists withdrawn_by uuid references auth.users(id),
  add column if not exists withdrawn_at timestamptz,
  add column if not exists fee_hold_override_reason text,
  add column if not exists fee_hold_overridden_by uuid references auth.users(id),
  add column if not exists out_of_date boolean not null default false;

alter table public.mark_sheets
  add column if not exists reopen_requested_by uuid references auth.users(id),
  add column if not exists reopen_requested_at timestamptz,
  add column if not exists reopen_reason text,
  add column if not exists approved_by uuid references auth.users(id),
  add column if not exists approved_at timestamptz,
  add column if not exists version int not null default 1;

alter table public.teaching_assignments
  add column if not exists approval_status text not null default 'approved' check (approval_status in ('pending','approved','rejected')),
  add column if not exists approved_by uuid references auth.users(id),
  add column if not exists approved_at timestamptz,
  add column if not exists cover_membership_id uuid references public.school_memberships(id),
  add column if not exists weekly_periods int not null default 4;

alter table public.leave_requests
  add column if not exists cover_plan text;

alter table public.message_inbox
  add column if not exists escalated_to_headteacher boolean not null default false,
  add column if not exists escalation_reason text,
  add column if not exists escalated_by uuid references auth.users(id),
  add column if not exists escalated_at timestamptz,
  add column if not exists headteacher_outcome text;

create table if not exists public.discipline_cases (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null,
  category text not null default 'Conduct',
  facts text not null,
  statements text,
  outcome text,
  sanction text,
  follow_up text,
  safeguarding_handoff boolean not null default false,
  status text not null default 'open' check (status in ('open','resolved','handoff_welfare')),
  decision_letter_ref text,
  incident_date date not null default current_date,
  opened_by uuid references auth.users(id),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lesson_observations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_membership_id uuid not null references public.school_memberships(id) on delete cascade,
  class_subject_id uuid references public.class_subjects(id) on delete set null,
  scheduled_on date not null default current_date,
  observed_on date,
  rating int check (rating is null or (rating >= 1 and rating <= 5)),
  strengths text,
  growth_areas text,
  follow_up_date date,
  status text not null default 'scheduled' check (status in ('scheduled','completed')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  membership_id uuid not null references public.school_memberships(id) on delete cascade,
  date date not null default current_date,
  status text not null check (status in ('present','late','absent','on_leave')),
  arrival_time text,
  cover_note text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (school_id, membership_id, date)
);

create table if not exists public.headteacher_meeting_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  guardian_id uuid references public.guardians(id) on delete set null,
  requested_by_name text not null,
  topic text not null,
  preferred_date date,
  proposed_slot text,
  outcome text,
  status text not null default 'pending' check (status in ('pending','scheduled','completed','declined')),
  handled_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.term_unlock_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null references public.terms(id) on delete cascade,
  reason text not null,
  requested_until timestamptz,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by uuid references auth.users(id),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- Enable RLS cleanly on all new tables
do $$
declare tbl text;
begin
  foreach tbl in array array[
    'discipline_cases','lesson_observations','staff_attendance_records',
    'headteacher_meeting_requests','term_unlock_requests'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists p_select on public.%I', tbl);
    execute format(
      'create policy p_select on public.%I for select to authenticated using (app.is_member(school_id))',
      tbl
    );
  end loop;
end $$;

-- Helper: assert user is Headteacher (or holds permission without being denied)
create or replace function app.assert_not_mark_entrant(p_school uuid, p_sheet uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub uuid;
  v_entered boolean;
begin
  select submitted_by into v_sub from public.mark_sheets where id = p_sheet and school_id = p_school;
  select exists (
    select 1 from public.marks m where m.sheet_id = p_sheet and m.entered_by = v_uid
  ) into v_entered;
  if v_sub = v_uid or v_entered then
    raise exception 'Conflict of duty: you cannot approve mark sets that you entered or submitted yourself' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Headteacher Consolidated Workspace Feed
-- ---------------------------------------------------------------------------
create or replace function public.headteacher_workspace_feed(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_year record;
  v_term record;
  v_settings jsonb;
  v_mfa_count int := 0;
  v_profile jsonb;
  v_school jsonb;
  v_marks_sheets jsonb;
  v_mark_corrections jsonb;
  v_att_corrections jsonb;
  v_status_requests jsonb;
  v_promotion_batches jsonb;
  v_report_cards jsonb;
  v_students jsonb;
  v_classes jsonb;
  v_subjects jsonb;
  v_staff jsonb;
  v_assignments jsonb;
  v_staff_attendance jsonb;
  v_leave_requests jsonb;
  v_observations jsonb;
  v_appraisals jsonb;
  v_discipline jsonb;
  v_behaviour_notes jsonb;
  v_escalations jsonb;
  v_meetings jsonb;
  v_notices jsonb;
  v_grading_schemes jsonb;
  v_assessments jsonb;
  v_remark_templates jsonb;
  v_terms jsonb;
  v_years jsonb;
  v_unlock_requests jsonb;
  v_audit_logs jsonb;
  v_roles_summary jsonb;
  v_finance jsonb;
  v_attendance_summary jsonb;
  v_results_summary jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.leadership.view') then
    raise exception 'missing permission: dashboard.leadership.view' using errcode = '42501';
  end if;

  if to_regclass('auth.mfa_factors') is not null then
    select count(*)::int into v_mfa_count from auth.mfa_factors where user_id = v_uid;
  end if;

  select jsonb_build_object(
    'userId', p.id,
    'fullName', p.full_name,
    'email', p.email,
    'mfaEnabled', v_mfa_count > 0,
    'aal', coalesce((select auth.jwt() ->> 'aal'), 'aal1')
  ) into v_profile
  from public.profiles p where p.id = v_uid;

  select * into v_year from public.academic_years
  where school_id = p_school and is_current = true
  order by starts_on desc limit 1;

  select * into v_term from public.terms
  where id = app.current_term_id(p_school);

  select coalesce(ss.settings, s.settings, '{}'::jsonb) into v_settings
  from public.schools s left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  select jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'academicYearId', v_year.id,
    'academicYear', v_year.name,
    'termId', v_term.id,
    'currentTerm', v_term.name,
    'termStatus', v_term.status,
    'termLocked', (v_term.locked_at is not null or v_term.status = 'locked'),
    'startsOn', v_term.starts_on,
    'endsOn', v_term.ends_on,
    'nextTermBeginsOn', v_term.next_term_begins_on,
    'attendancePolicy', jsonb_build_object(
      'registerType', coalesce(v_settings->'attendance'->>'registerType', 'daily'),
      'lateCutoff', coalesce(v_settings->'attendance'->>'lateCutoff', '08:30'),
      'correctionWindowDays', coalesce((v_settings->'attendance'->>'correctionWindowDays')::int, 2),
      'absenceThresholdDays', coalesce((v_settings->'attendance'->>'absenceThresholdDays')::int, 3)
    ),
    'academicPolicy', jsonb_build_object(
      'feeHoldForReportCards', coalesce((v_settings->'academic'->>'feeHoldForReportCards')::boolean, false),
      'showPositionToParents', coalesce((v_settings->'academic'->>'showPositionToParents')::boolean, true),
      'promotionPassMark', coalesce((v_settings->'academic'->>'promotionPassMark')::numeric, 50)
    )
  ) into v_school
  from public.schools s where s.id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', y.id, 'name', y.name, 'startsOn', y.starts_on, 'endsOn', y.ends_on, 'isCurrent', y.is_current
  ) order by y.starts_on desc), '[]'::jsonb)
  into v_years from public.academic_years y where y.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'yearId', t.academic_year_id, 'yearName', y.name, 'name', t.name,
    'ordinal', t.ordinal, 'startsOn', t.starts_on, 'endsOn', t.ends_on,
    'nextTermBeginsOn', t.next_term_begins_on, 'status', t.status,
    'isCurrent', (t.id = v_term.id), 'lockedAt', t.locked_at
  ) order by y.starts_on desc, t.ordinal asc), '[]'::jsonb)
  into v_terms
  from public.terms t join public.academic_years y on y.id = t.academic_year_id
  where t.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'stream', c.stream, 'levelName', coalesce(l.name, ''),
    'capacity', c.capacity, 'archived', coalesce(c.archived, false),
    'enrolledCount', (
      select count(*)::int from public.student_enrolments e
      join public.students st on st.id = e.student_id and st.school_id = e.school_id
      where e.school_id = p_school and e.class_id = c.id and e.status = 'enrolled' and st.status = 'active'
    )
  ) order by coalesce(l.ordinal, 999), c.name), '[]'::jsonb)
  into v_classes
  from public.classes c left join public.levels l on l.id = c.level_id
  where c.school_id = p_school and coalesce(c.archived, false) = false;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', su.id, 'code', su.code, 'name', su.name, 'isCompulsory', su.is_compulsory
  ) order by su.name), '[]'::jsonb)
  into v_subjects from public.subjects su where su.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ms.id,
    'classSubjectId', ms.class_subject_id,
    'classId', cs.class_id,
    'className', c.name,
    'subjectId', cs.subject_id,
    'subjectName', su.name,
    'termId', ms.term_id,
    'status', ms.status,
    'version', ms.version,
    'submittedBy', ms.submitted_by,
    'submittedByName', pr.full_name,
    'submittedAt', ms.submitted_at,
    'classReviewedAt', ms.class_reviewed_at,
    'classReviewComment', ms.class_review_comment,
    'reviewComment', ms.review_comment,
    'reopenReason', ms.reopen_reason,
    'reopenRequestedAt', ms.reopen_requested_at,
    'enteredCount', (select count(*)::int from public.marks mk where mk.sheet_id = ms.id),
    'missingCount', (
      select greatest(0, (
        select count(*)::int from public.student_enrolments e
        join public.students st on st.id = e.student_id and st.school_id = e.school_id
        where e.school_id = p_school and e.class_id = cs.class_id and e.status = 'enrolled' and st.status = 'active'
      ) - (select count(distinct mk.student_id)::int from public.marks mk where mk.sheet_id = ms.id))
    ),
    'meanScore', (select round(avg(mk.score)::numeric, 2) from public.marks mk where mk.sheet_id = ms.id and mk.status = 'entered'),
    'minScore', (select min(mk.score) from public.marks mk where mk.sheet_id = ms.id and mk.status = 'entered'),
    'maxScore', (select max(mk.score) from public.marks mk where mk.sheet_id = ms.id and mk.status = 'entered'),
    'isOwnEntry', (ms.submitted_by = v_uid or exists (select 1 from public.marks mk where mk.sheet_id = ms.id and mk.entered_by = v_uid))
  ) order by c.name, su.name), '[]'::jsonb)
  into v_marks_sheets
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id
  join public.classes c on c.id = cs.class_id
  join public.subjects su on su.id = cs.subject_id
  left join public.profiles pr on pr.id = ms.submitted_by
  where ms.school_id = p_school and (v_term.id is null or ms.term_id = v_term.id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mc.id, 'markId', mc.mark_id, 'studentName', st.first_name || ' ' || st.last_name,
    'admissionNo', st.admission_no, 'className', c.name, 'subjectName', su.name,
    'assessmentName', a.name, 'oldScore', mc.old_score, 'oldStatus', mc.old_status,
    'newScore', mc.new_score, 'newStatus', mc.new_status, 'reason', mc.reason,
    'evidencePath', mc.evidence_path, 'requestedByName', coalesce(pr.full_name, 'Teacher'),
    'status', mc.status, 'createdAt', mc.created_at
  ) order by mc.created_at desc), '[]'::jsonb)
  into v_mark_corrections
  from public.mark_corrections mc
  join public.marks mk on mk.id = mc.mark_id
  join public.assessments a on a.id = mk.assessment_id
  join public.class_subjects cs on cs.id = a.class_subject_id
  join public.classes c on c.id = cs.class_id
  join public.subjects su on su.id = cs.subject_id
  join public.students st on st.id = mk.student_id
  left join public.profiles pr on pr.id = mc.requested_by
  where mc.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ac.id, 'studentId', ac.student_id,
    'studentName', st.first_name || ' ' || st.last_name, 'admissionNo', st.admission_no,
    'date', ar.date, 'className', c.name, 'oldStatus', ac.old_status,
    'newStatus', ac.new_status, 'reason', ac.reason,
    'requestedByName', coalesce(pr.full_name, 'Staff'),
    'status', ac.status, 'createdAt', ac.created_at
  ) order by ac.created_at desc), '[]'::jsonb)
  into v_att_corrections
  from public.attendance_corrections ac
  join public.attendance_records ar on ar.id = ac.attendance_record_id
  join public.students st on st.id = ac.student_id
  join public.classes c on c.id = ar.class_id
  left join public.profiles pr on pr.id = ac.requested_by
  where ac.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'studentId', r.student_id, 'studentName', st.first_name || ' ' || st.last_name,
    'admissionNo', st.admission_no, 'className', coalesce(c.name, 'Unassigned'),
    'requestedStatus', r.requested_status, 'effectiveDate', r.effective_date,
    'reason', r.reason, 'status', r.status, 'decisionNote', r.decision_note,
    'createdAt', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_status_requests
  from public.student_status_requests r
  join public.students st on st.id = r.student_id
  left join public.student_enrolments e on e.student_id = st.id and e.school_id = r.school_id and e.status = 'enrolled'
  left join public.classes c on c.id = e.class_id
  where r.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pb.id, 'title', pb.title, 'sourceClassId', pb.source_class_id,
    'sourceClassName', coalesce(c.name, 'Class'), 'status', pb.status, 'createdAt', pb.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pi.id, 'studentId', pi.student_id,
        'studentName', st.first_name || ' ' || st.last_name, 'admissionNo', st.admission_no,
        'proposedClassId', pi.proposed_class_id,
        'proposedClassName', coalesce(tc.name, 'Next Class'),
        'disposition', pi.disposition, 'note', pi.note,
        'termAverage', tr.average
      ) order by st.last_name, st.first_name)
      from public.promotion_batch_items pi
      join public.students st on st.id = pi.student_id
      left join public.classes tc on tc.id = pi.proposed_class_id
      left join public.term_results tr on tr.student_id = st.id and tr.term_id = v_term.id and tr.superseded_at is null
      where pi.batch_id = pb.id
    ), '[]'::jsonb)
  ) order by pb.created_at desc), '[]'::jsonb)
  into v_promotion_batches
  from public.promotion_batches pb
  left join public.classes c on c.id = pb.source_class_id
  where pb.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', rc.id, 'studentId', rc.student_id, 'studentName', st.first_name || ' ' || st.last_name,
    'admissionNo', st.admission_no, 'classId', e.class_id, 'className', coalesce(c.name, 'Unassigned'),
    'termId', rc.term_id, 'status', rc.status, 'version', rc.version,
    'outOfDate', rc.out_of_date, 'publishedAt', rc.published_at,
    'referenceCode', rc.reference_code,
    'headteacherRemark', coalesce(rc.headteacher_remark, ''),
    'classTeacherRemark', coalesce(str.class_teacher_remark, ''),
    'termAverage', tr.average, 'classRank', tr.class_rank,
    'feeCleared', coalesce(st.fee_clearance_override, not exists (
      select 1 from public.bills b where b.school_id = p_school and b.student_id = st.id and b.status = 'issued'
    )),
    'withdrawnReason', rc.withdrawn_reason
  ) order by c.name, st.last_name, st.first_name), '[]'::jsonb)
  into v_report_cards
  from public.students st
  join public.student_enrolments e on e.student_id = st.id and e.school_id = st.school_id and e.status = 'enrolled'
  join public.classes c on c.id = e.class_id
  left join public.report_cards rc on rc.student_id = st.id and rc.school_id = st.school_id and rc.term_id = v_term.id
  left join public.student_term_remarks str on str.student_id = st.id and str.term_id = v_term.id
  left join public.term_results tr on tr.student_id = st.id and tr.term_id = v_term.id and tr.superseded_at is null
  where st.school_id = p_school and st.status = 'active' and st.deleted_at is null;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', st.id, 'admissionNo', st.admission_no, 'fullName', st.first_name || ' ' || st.last_name,
    'gender', st.gender, 'dob', st.dob, 'status', st.status,
    'classId', e.class_id, 'className', coalesce(c.name, 'Unassigned'),
    'termAverage', tr.average, 'classRank', tr.class_rank,
    'absences14d', (
      select count(*)::int from public.attendance_records ar
      where ar.school_id = p_school and ar.student_id = st.id and ar.status = 'absent' and ar.date >= current_date - 14
    ),
    'lates14d', (
      select count(*)::int from public.attendance_records ar
      where ar.school_id = p_school and ar.student_id = st.id and ar.status = 'late' and ar.date >= current_date - 14
    ),
    'feeCleared', coalesce(st.fee_clearance_override, not exists (
      select 1 from public.bills b where b.school_id = p_school and b.student_id = st.id and b.status = 'issued'
    )),
    'openCasesCount', (
      select count(*)::int from public.discipline_cases dc where dc.school_id = p_school and dc.student_id = st.id and dc.status = 'open'
    ),
    'guardianNames', coalesce((
      select string_agg(g.full_name || ' (' || g.phone_e164 || ')', ', ')
      from public.student_guardians sg join public.guardians g on g.id = sg.guardian_id
      where sg.student_id = st.id and sg.school_id = p_school and sg.verification_status = 'verified'
    ), 'No verified guardian')
  ) order by c.name, st.last_name, st.first_name), '[]'::jsonb)
  into v_students
  from public.students st
  left join public.student_enrolments e on e.student_id = st.id and e.school_id = st.school_id and e.status = 'enrolled'
  left join public.classes c on c.id = e.class_id
  left join public.term_results tr on tr.student_id = st.id and tr.term_id = v_term.id and tr.superseded_at is null
  where st.school_id = p_school and st.deleted_at is null;

  -- Teaching staff (zero salary/pay columns exposed!)
  select coalesce(jsonb_agg(jsonb_build_object(
    'membershipId', m.id,
    'userId', pr.id,
    'fullName', pr.full_name,
    'email', pr.email,
    'department', coalesce(sp.department, 'Academic'),
    'jobTitle', coalesce(sp.job_title, 'Teacher'),
    'classesCount', (select count(distinct ta.class_id)::int from public.teaching_assignments ta where ta.membership_id = m.id and ta.approval_status = 'approved'),
    'subjectsCount', (select count(*)::int from public.teaching_assignments ta where ta.membership_id = m.id and ta.approval_status = 'approved'),
    'weeklyPeriods', coalesce((select sum(ta.weekly_periods)::int from public.teaching_assignments ta where ta.membership_id = m.id and ta.approval_status = 'approved'), 0),
    'studentsLoad', (
      select count(distinct e.student_id)::int from public.teaching_assignments ta
      join public.student_enrolments e on e.class_id = ta.class_id and e.school_id = p_school and e.status = 'enrolled'
      where ta.membership_id = m.id and ta.approval_status = 'approved'
    )
  ) order by pr.full_name), '[]'::jsonb)
  into v_staff
  from public.school_memberships m
  join public.profiles pr on pr.id = m.user_id
  left join public.staff_profiles sp on sp.membership_id = m.id and sp.school_id = p_school
  join public.membership_roles mr on mr.membership_id = m.id
  join public.roles r on r.id = mr.role_id
  where m.school_id = p_school and m.status = 'active' and r.key in ('teacher','headteacher');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ta.id, 'membershipId', ta.membership_id, 'teacherName', pr.full_name,
    'classId', c.id, 'className', c.name, 'subjectId', su.id, 'subjectName', su.name,
    'isClassTeacher', ta.is_class_teacher, 'weeklyPeriods', ta.weekly_periods,
    'approvalStatus', ta.approval_status, 'coverMembershipId', ta.cover_membership_id
  ) order by ta.approval_status, c.name, su.name), '[]'::jsonb)
  into v_assignments
  from public.teaching_assignments ta
  join public.school_memberships m on m.id = ta.membership_id
  join public.profiles pr on pr.id = m.user_id
  join public.classes c on c.id = ta.class_id
  join public.subjects su on su.id = ta.subject_id
  where ta.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sa.id, 'membershipId', sa.membership_id, 'teacherName', pr.full_name,
    'date', sa.date, 'status', sa.status, 'arrivalTime', sa.arrival_time, 'coverNote', sa.cover_note
  ) order by sa.date desc, pr.full_name), '[]'::jsonb)
  into v_staff_attendance
  from public.staff_attendance_records sa
  join public.school_memberships m on m.id = sa.membership_id
  join public.profiles pr on pr.id = m.user_id
  where sa.school_id = p_school and sa.date >= current_date - 14;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', lr.id, 'membershipId', lr.membership_id, 'staffName', pr.full_name,
    'startsOn', lr.starts_on, 'endsOn', lr.ends_on, 'reason', lr.reason,
    'coverPlan', coalesce(lr.cover_plan, ''), 'status', lr.status,
    'decisionNote', lr.decision_note, 'createdAt', lr.created_at
  ) order by lr.created_at desc), '[]'::jsonb)
  into v_leave_requests
  from public.leave_requests lr
  join public.school_memberships m on m.id = lr.membership_id
  join public.profiles pr on pr.id = m.user_id
  where lr.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', lo.id, 'membershipId', lo.teacher_membership_id, 'teacherName', pr.full_name,
    'classSubjectId', lo.class_subject_id, 'scheduledOn', lo.scheduled_on,
    'observedOn', lo.observed_on, 'rating', lo.rating, 'strengths', lo.strengths,
    'growthAreas', lo.growth_areas, 'followUpDate', lo.follow_up_date, 'status', lo.status
  ) order by lo.scheduled_on desc), '[]'::jsonb)
  into v_observations
  from public.lesson_observations lo
  join public.school_memberships m on m.id = lo.teacher_membership_id
  join public.profiles pr on pr.id = m.user_id
  where lo.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ap.id, 'membershipId', ap.membership_id, 'teacherName', pr.full_name,
    'cycle', ap.cycle, 'status', ap.status, 'dueOn', ap.due_on,
    'rating', ap.rating, 'notes', ap.notes, 'completedAt', ap.completed_at
  ) order by ap.due_on desc), '[]'::jsonb)
  into v_appraisals
  from public.staff_appraisals ap
  join public.school_memberships m on m.id = ap.membership_id
  join public.profiles pr on pr.id = m.user_id
  where ap.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', dc.id, 'studentId', dc.student_id, 'studentName', st.first_name || ' ' || st.last_name,
    'admissionNo', st.admission_no, 'title', dc.title, 'category', dc.category,
    'facts', dc.facts, 'statements', dc.statements, 'outcome', dc.outcome,
    'sanction', dc.sanction, 'followUp', dc.follow_up,
    'safeguardingHandoff', dc.safeguarding_handoff, 'status', dc.status,
    'incidentDate', dc.incident_date, 'createdAt', dc.created_at
  ) order by dc.created_at desc), '[]'::jsonb)
  into v_discipline
  from public.discipline_cases dc
  join public.students st on st.id = dc.student_id
  where dc.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sn.id, 'studentId', sn.student_id, 'studentName', st.first_name || ' ' || st.last_name,
    'category', sn.category, 'note', sn.note, 'incidentDate', sn.incident_date, 'visibility', sn.visibility
  ) order by sn.created_at desc), '[]'::jsonb)
  into v_behaviour_notes
  from public.student_notes sn join public.students st on st.id = sn.student_id
  where sn.school_id = p_school limit 50;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mi.id, 'senderType', mi.sender_type, 'subject', mi.subject, 'body', mi.body,
    'status', mi.status, 'internalNote', mi.internal_note,
    'escalationReason', mi.escalation_reason, 'escalatedAt', mi.escalated_at,
    'headteacherOutcome', mi.headteacher_outcome, 'createdAt', mi.created_at
  ) order by coalesce(mi.escalated_at, mi.created_at) desc), '[]'::jsonb)
  into v_escalations
  from public.message_inbox mi
  where mi.school_id = p_school and mi.escalated_to_headteacher = true;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mr.id, 'requestedByName', mr.requested_by_name, 'topic', mr.topic,
    'preferredDate', mr.preferred_date, 'proposedSlot', mr.proposed_slot,
    'outcome', mr.outcome, 'status', mr.status, 'createdAt', mr.created_at
  ) order by mr.created_at desc), '[]'::jsonb)
  into v_meetings
  from public.headteacher_meeting_requests mr where mr.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id, 'title', coalesce(n.title, n.subject), 'body', n.body,
    'audience', n.audience, 'status', n.status, 'recipientCount', n.recipient_count,
    'channels', coalesce(n.channels, array['in_app']), 'scheduledAt', n.scheduled_at,
    'sentAt', n.sent_at
  ) order by coalesce(n.sent_at, n.scheduled_at, now()) desc), '[]'::jsonb)
  into v_notices from public.school_notices n where n.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', gs.id, 'name', gs.name, 'isActive', gs.is_active,
    'bands', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gb.id, 'grade', gb.grade, 'remark', gb.remark,
        'scoreRange', gb.score_range::text, 'points', gb.points
      ) order by lower(gb.score_range) desc)
      from public.grading_bands gb where gb.scheme_id = gs.id
    ), '[]'::jsonb)
  )), '[]'::jsonb)
  into v_grading_schemes from public.grading_schemes gs where gs.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'name', a.name, 'typeCode', at.code, 'typeName', at.name,
    'className', c.name, 'subjectName', su.name,
    'maxScore', a.max_score, 'weight', a.weight, 'dueDate', a.due_date
  ) order by c.name, su.name, a.name), '[]'::jsonb)
  into v_assessments
  from public.assessments a
  join public.assessment_types at on at.id = a.type_id
  join public.class_subjects cs on cs.id = a.class_subject_id
  join public.classes c on c.id = cs.class_id
  join public.subjects su on su.id = cs.subject_id
  where a.school_id = p_school and (v_term.id is null or a.term_id = v_term.id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', rt.id, 'scope', rt.scope, 'gradeLabel', rt.grade_label,
    'minScore', rt.min_score, 'maxScore', rt.max_score, 'templateText', rt.template_text
  ) order by rt.min_score desc), '[]'::jsonb)
  into v_remark_templates from public.remark_templates rt where rt.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ur.id, 'termId', ur.term_id, 'reason', ur.reason,
    'requestedUntil', ur.requested_until, 'status', ur.status, 'createdAt', ur.created_at
  ) order by ur.created_at desc), '[]'::jsonb)
  into v_unlock_requests from public.term_unlock_requests ur where ur.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', al.id, 'at', al.at, 'action', al.action, 'tableName', al.table_name,
    'recordId', al.record_id, 'reason', al.reason, 'actorName', coalesce(pr.full_name, 'System'),
    'before', al.old_data, 'after', al.new_data
  ) order by al.at desc), '[]'::jsonb)
  into v_audit_logs
  from (
    select * from public.audit_log where school_id = p_school order by at desc limit 80
  ) al
  left join public.profiles pr on pr.id = al.actor_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'roleKey', r.key, 'roleName', r.name,
    'memberCount', (select count(*)::int from public.membership_roles mr where mr.role_id = r.id),
    'permissionsCount', (select count(*)::int from public.role_permissions rp where rp.role_id = r.id)
  ) order by r.name), '[]'::jsonb)
  into v_roles_summary from public.roles r where r.school_id = p_school;

  select jsonb_build_object(
    'billedPesewas', coalesce((select sum(b.total_pesewas) from public.bills b where b.school_id = p_school and (v_term.id is null or b.term_id = v_term.id)), 0),
    'collectedPesewas', coalesce((select sum(p.amount_pesewas) from public.payments p where p.school_id = p_school and p.status = 'verified'), 0),
    'clearedCount', (
      select count(*)::int from public.students st where st.school_id = p_school and st.status = 'active' and coalesce(st.fee_clearance_override, not exists (select 1 from public.bills b where b.student_id = st.id and b.status = 'issued'))
    ),
    'activeStudentsCount', (select count(*)::int from public.students st where st.school_id = p_school and st.status = 'active')
  ) into v_finance;

  select jsonb_build_object(
    'presentToday', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.date = current_date and ar.status = 'present'),
    'lateToday', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.date = current_date and ar.status = 'late'),
    'absentToday', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.date = current_date and ar.status = 'absent'),
    'excusedToday', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.date = current_date and ar.status = 'excused'),
    'classesMarkedToday', (select count(distinct ar.class_id)::int from public.attendance_records ar where ar.school_id = p_school and ar.date = current_date)
  ) into v_attendance_summary;

  select jsonb_build_object(
    'processedCount', (select count(*)::int from public.term_results tr where tr.school_id = p_school and tr.term_id = v_term.id and tr.superseded_at is null),
    'schoolAverage', (select round(avg(tr.average)::numeric, 2) from public.term_results tr where tr.school_id = p_school and tr.term_id = v_term.id and tr.superseded_at is null),
    'passRate', (
      select round(100.0 * count(*) filter (where tr.average >= coalesce((v_settings->'academic'->>'promotionPassMark')::numeric, 50)) / nullif(count(*), 0), 1)
      from public.term_results tr where tr.school_id = p_school and tr.term_id = v_term.id and tr.superseded_at is null
    )
  ) into v_results_summary;

  return jsonb_build_object(
    'profile', v_profile,
    'school', v_school,
    'years', v_years,
    'terms', v_terms,
    'classes', v_classes,
    'subjects', v_subjects,
    'marksSheets', v_marks_sheets,
    'markCorrections', v_mark_corrections,
    'attendanceCorrections', v_att_corrections,
    'statusRequests', v_status_requests,
    'promotionBatches', v_promotion_batches,
    'reportCards', v_report_cards,
    'students', v_students,
    'staff', v_staff,
    'assignments', v_assignments,
    'staffAttendance', v_staff_attendance,
    'leaveRequests', v_leave_requests,
    'observations', v_observations,
    'appraisals', v_appraisals,
    'disciplineCases', v_discipline,
    'behaviourNotes', v_behaviour_notes,
    'escalations', v_escalations,
    'meetingRequests', v_meetings,
    'notices', v_notices,
    'gradingSchemes', v_grading_schemes,
    'assessments', v_assessments,
    'remarkTemplates', v_remark_templates,
    'unlockRequests', v_unlock_requests,
    'auditLogs', v_audit_logs,
    'rolesSummary', v_roles_summary,
    'financeSnapshot', v_finance,
    'attendanceSummary', v_attendance_summary,
    'resultsSummary', v_results_summary
  );
end $$;

-- ---------------------------------------------------------------------------
-- 4. Headteacher Action RPCs
-- ---------------------------------------------------------------------------
create or replace function public.headteacher_review_mark_sheet(
  p_school uuid, p_sheet uuid, p_decision text, p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_status text := lower(trim(p_decision));
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'MFA & marks.approve permission required' using errcode = '42501';
  end if;
  if v_status not in ('approved', 'returned') then
    raise exception 'decision must be approved or returned' using errcode = '22023';
  end if;
  if v_status = 'returned' and length(trim(coalesce(p_comment, ''))) < 3 then
    raise exception 'comment is required when returning marks' using errcode = '22023';
  end if;
  perform app.assert_not_mark_entrant(p_school, p_sheet);

  update public.mark_sheets
  set status = v_status,
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_comment = p_comment,
      approved_by = case when v_status = 'approved' then (select auth.uid()) else approved_by end,
      approved_at = case when v_status = 'approved' then now() else approved_at end,
      updated_at = now()
  where id = p_sheet and school_id = p_school;
  if not found then raise exception 'mark sheet not found' using errcode = 'P0002'; end if;

  insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id, comment)
  values (p_school, p_sheet, v_status, (select auth.uid()), p_comment);

  perform app.audit_event(p_school, 'marks.' || v_status, 'mark_sheets', p_sheet::text, null,
    jsonb_build_object('decision', v_status, 'comment', p_comment));
  return jsonb_build_object('success', true, 'status', v_status);
end $$;

create or replace function public.headteacher_reopen_mark_sheet(
  p_school uuid, p_sheet uuid, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.reopen') then
    raise exception 'MFA & marks.reopen permission required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason of at least 5 characters is required to reopen marks' using errcode = '22023';
  end if;

  update public.mark_sheets
  set status = 'draft', reopen_reason = trim(p_reason), version = version + 1, updated_at = now()
  where id = p_sheet and school_id = p_school;
  if not found then raise exception 'mark sheet not found' using errcode = 'P0002'; end if;

  insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id, comment)
  values (p_school, p_sheet, 'reopened', (select auth.uid()), trim(p_reason));

  perform app.audit_event(p_school, 'marks.reopened', 'mark_sheets', p_sheet::text, null,
    jsonb_build_object('reason', trim(p_reason)));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_decide_mark_correction(
  p_school uuid, p_correction uuid, p_decision text, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_corr public.mark_corrections%rowtype;
  v_dec text := lower(trim(p_decision));
  v_student uuid;
  v_term uuid;
begin
  if not app.has_permission(p_school, 'corrections.approve') then
    raise exception 'MFA & corrections.approve permission required' using errcode = '42501';
  end if;
  if v_dec not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  select * into v_corr from public.mark_corrections where id = p_correction and school_id = p_school for update;
  if v_corr.id is null then raise exception 'mark correction not found' using errcode = 'P0002'; end if;

  update public.mark_corrections
  set status = v_dec, approved_by = (select auth.uid()), decided_at = now()
  where id = p_correction;

  if v_dec = 'approved' then
    update public.marks
    set score = v_corr.new_score, status = v_corr.new_status, version = version + 1, updated_at = now()
    where id = v_corr.mark_id and school_id = p_school
    returning student_id into v_student;

    select a.term_id into v_term
    from public.marks mk join public.assessments a on a.id = mk.assessment_id
    where mk.id = v_corr.mark_id;

    update public.report_cards set out_of_date = true, updated_at = now()
    where school_id = p_school and student_id = v_student and term_id = v_term and status = 'published';
  end if;

  perform app.audit_event(p_school, 'correction.' || v_dec, 'mark_corrections', p_correction::text,
    jsonb_build_object('old', v_corr.old_score), jsonb_build_object('new', v_corr.new_score, 'note', p_note));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_process_results(p_school uuid, p_term uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
  v_st record;
  v_prev_avg numeric := null;
  v_rank int := 0;
  v_pos int := 0;
begin
  if not app.has_permission(p_school, 'results.process') then
    raise exception 'MFA & results.process permission required' using errcode = '42501';
  end if;

  update public.term_results set superseded_at = now()
  where school_id = p_school and term_id = p_term and superseded_at is null;

  for v_st in
    select
      st.id as student_id,
      e.class_id,
      trunc(avg(sub_score)::numeric, 2) as term_avg,
      count(*)::int as subj_count
    from public.students st
    join public.student_enrolments e on e.student_id = st.id and e.school_id = st.school_id and e.status = 'enrolled'
    join (
      select mk.student_id, cs.class_id,
        sum((mk.score / nullif(a.max_score, 0)) * a.weight) as sub_score
      from public.marks mk
      join public.mark_sheets ms on ms.id = mk.sheet_id and ms.status = 'approved' and ms.term_id = p_term
      join public.assessments a on a.id = mk.assessment_id
      join public.class_subjects cs on cs.id = ms.class_subject_id
      where mk.school_id = p_school and mk.status = 'entered' and mk.score is not null
      group by mk.student_id, cs.class_id, cs.subject_id
    ) sub on sub.student_id = st.id and sub.class_id = e.class_id
    where st.school_id = p_school and st.status = 'active'
    group by st.id, e.class_id
    order by e.class_id, term_avg desc
  loop
    v_pos := v_pos + 1;
    if v_prev_avg is distinct from v_st.term_avg then
      v_rank := v_pos;
      v_prev_avg := v_st.term_avg;
    end if;
    insert into public.term_results (school_id, term_id, student_id, class_id, average, subjects_counted, class_rank, ranking_status)
    values (p_school, p_term, v_st.student_id, v_st.class_id, v_st.term_avg, v_st.subj_count, v_rank, 'ranked');
    v_count := v_count + 1;
  end loop;

  perform app.audit_event(p_school, 'results.processed', 'terms', p_term::text, null, jsonb_build_object('ranked', v_count));
  return jsonb_build_object('success', true, 'processedCount', v_count);
end $$;

create or replace function public.headteacher_save_report_remark(
  p_school uuid, p_student uuid, p_term uuid, p_remark text, p_fee_override_reason text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'reportcards.remark') then
    raise exception 'missing permission: reportcards.remark' using errcode = '42501';
  end if;
  insert into public.report_cards (
    school_id, term_id, student_id, status, headteacher_remark, headteacher_remark_by, headteacher_remark_at,
    fee_hold_override_reason, fee_hold_overridden_by
  ) values (
    p_school, p_term, p_student, 'draft', trim(p_remark), (select auth.uid()), now(),
    nullif(trim(coalesce(p_fee_override_reason, '')), ''),
    case when nullif(trim(coalesce(p_fee_override_reason, '')), '') is not null then (select auth.uid()) else null end
  )
  on conflict (school_id, term_id, student_id) do update set
    headteacher_remark = excluded.headteacher_remark,
    headteacher_remark_by = excluded.headteacher_remark_by,
    headteacher_remark_at = now(),
    fee_hold_override_reason = coalesce(excluded.fee_hold_override_reason, public.report_cards.fee_hold_override_reason),
    fee_hold_overridden_by = coalesce(excluded.fee_hold_overridden_by, public.report_cards.fee_hold_overridden_by),
    updated_at = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.headteacher_publish_report_cards(
  p_school uuid, p_term uuid, p_class uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_unapproved int;
  v_published int := 0;
begin
  if not app.has_permission(p_school, 'reportcards.publish') then
    raise exception 'MFA & reportcards.publish permission required' using errcode = '42501';
  end if;

  select count(*)::int into v_unapproved
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id
  where ms.school_id = p_school and ms.term_id = p_term
    and (p_class is null or cs.class_id = p_class)
    and ms.status <> 'approved';
  if v_unapproved > 0 then
    raise exception '% subject mark sheet(s) are not yet approved', v_unapproved using errcode = '22023';
  end if;

  insert into public.report_cards (school_id, term_id, student_id, status, version, reference_code, published_at)
  select p_school, p_term, st.id, 'published', 1, 'RC-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8)), now()
  from public.students st
  join public.student_enrolments e on e.student_id = st.id and e.school_id = st.school_id and e.status = 'enrolled'
  where st.school_id = p_school and st.status = 'active' and (p_class is null or e.class_id = p_class)
  on conflict (school_id, term_id, student_id) do update set
    status = 'published',
    version = public.report_cards.version + 1,
    out_of_date = false,
    published_at = now(),
    updated_at = now();

  get diagnostics v_published = row_count;
  perform app.audit_event(p_school, 'reportcards.published', 'report_cards', p_term::text, null,
    jsonb_build_object('classId', p_class, 'publishedCount', v_published));
  return jsonb_build_object('success', true, 'publishedCount', v_published);
end $$;

create or replace function public.headteacher_withdraw_report_card(
  p_school uuid, p_card_id uuid, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'reportcards.withdraw') then
    raise exception 'MFA & reportcards.withdraw permission required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'withdrawal reason required' using errcode = '22023';
  end if;
  update public.report_cards
  set status = 'withdrawn', withdrawn_reason = trim(p_reason), withdrawn_by = (select auth.uid()), withdrawn_at = now(), updated_at = now()
  where id = p_card_id and school_id = p_school;
  if not found then raise exception 'report card not found' using errcode = 'P0002'; end if;

  perform app.audit_event(p_school, 'reportcards.withdrawn', 'report_cards', p_card_id::text, null, jsonb_build_object('reason', trim(p_reason)));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_decide_promotion_batch(
  p_school uuid, p_batch uuid, p_decision text, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dec text := lower(trim(p_decision));
begin
  if not app.has_permission(p_school, 'students.promote.approve') then
    raise exception 'MFA & students.promote.approve permission required' using errcode = '42501';
  end if;
  if v_dec not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  update public.promotion_batches
  set status = v_dec, approved_by = case when v_dec = 'approved' then (select auth.uid()) else approved_by end,
      approved_at = case when v_dec = 'approved' then now() else approved_at end
  where id = p_batch and school_id = p_school;
  if not found then raise exception 'promotion batch not found' using errcode = 'P0002'; end if;

  perform app.audit_event(p_school, 'promotion.' || v_dec, 'promotion_batches', p_batch::text, null, jsonb_build_object('note', p_note));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_decide_status_request(
  p_school uuid, p_request uuid, p_decision text, p_note text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dec text := lower(trim(p_decision));
begin
  if not app.has_permission(p_school, 'students.status.decide') then
    raise exception 'MFA & students.status.decide permission required' using errcode = '42501';
  end if;
  if v_dec not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'decision reason/note required' using errcode = '22023';
  end if;
  update public.student_status_requests
  set status = v_dec, decided_by = (select auth.uid()), decision_note = trim(p_note), decided_at = now()
  where id = p_request and school_id = p_school;
  if not found then raise exception 'status request not found' using errcode = 'P0002'; end if;

  perform app.audit_event(p_school, 'student_status.' || v_dec, 'student_status_requests', p_request::text, null, jsonb_build_object('note', trim(p_note)));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_upsert_discipline_case(
  p_school uuid, p_student uuid, p_title text, p_category text, p_facts text,
  p_sanction text default null, p_outcome text default null, p_follow_up text default null,
  p_safeguarding boolean default false, p_case_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'discipline.manage') then
    raise exception 'missing permission: discipline.manage' using errcode = '42501';
  end if;
  if p_case_id is not null then
    update public.discipline_cases
    set title = trim(p_title), category = coalesce(p_category, 'Conduct'), facts = trim(p_facts),
        sanction = p_sanction, outcome = p_outcome, follow_up = p_follow_up,
        safeguarding_handoff = p_safeguarding,
        status = case when p_safeguarding then 'handoff_welfare' when nullif(trim(coalesce(p_outcome, '')), '') is not null then 'resolved' else 'open' end,
        resolved_by = case when p_safeguarding or nullif(trim(coalesce(p_outcome, '')), '') is not null then (select auth.uid()) else resolved_by end,
        resolved_at = case when p_safeguarding or nullif(trim(coalesce(p_outcome, '')), '') is not null then now() else resolved_at end,
        updated_at = now()
    where id = p_case_id and school_id = p_school returning id into v_id;
  else
    insert into public.discipline_cases (
      school_id, student_id, title, category, facts, sanction, outcome, follow_up, safeguarding_handoff,
      status, opened_by
    ) values (
      p_school, p_student, trim(p_title), coalesce(p_category, 'Conduct'), trim(p_facts),
      p_sanction, p_outcome, p_follow_up, p_safeguarding,
      case when p_safeguarding then 'handoff_welfare' else 'open' end, (select auth.uid())
    ) returning id into v_id;
  end if;
  perform app.audit_event(p_school, 'discipline.recorded', 'discipline_cases', v_id::text, null, jsonb_build_object('safeguarding', p_safeguarding));
  return v_id;
end $$;

create or replace function public.headteacher_decide_attendance_correction(
  p_school uuid, p_correction uuid, p_decision text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_corr public.attendance_corrections%rowtype;
  v_dec text := lower(trim(p_decision));
begin
  if not app.has_permission(p_school, 'attendance.corrections.approve') then
    raise exception 'missing permission: attendance.corrections.approve' using errcode = '42501';
  end if;
  select * into v_corr from public.attendance_corrections where id = p_correction and school_id = p_school for update;
  if v_corr.id is null then raise exception 'attendance correction not found' using errcode = 'P0002'; end if;
  update public.attendance_corrections
  set status = v_dec, reviewed_by = app.current_membership_id(p_school), reviewed_at = now()
  where id = p_correction;
  if v_dec = 'approved' then
    update public.attendance_records set status = v_corr.new_status, updated_at = now()
    where id = v_corr.attendance_record_id and school_id = p_school;
  end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_update_attendance_policy(
  p_school uuid, p_register_type text, p_late_cutoff text, p_window_days int, p_absence_days int
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.policy.edit') then
    raise exception 'missing permission: attendance.policy.edit' using errcode = '42501';
  end if;
  insert into public.school_settings (school_id, settings)
  values (
    p_school,
    jsonb_build_object('attendance', jsonb_build_object(
      'registerType', p_register_type, 'lateCutoff', p_late_cutoff,
      'correctionWindowDays', p_window_days, 'absenceThresholdDays', p_absence_days
    ))
  )
  on conflict (school_id) do update set
    settings = jsonb_set(coalesce(public.school_settings.settings, '{}'::jsonb), '{attendance}',
      jsonb_build_object('registerType', p_register_type, 'lateCutoff', p_late_cutoff,
        'correctionWindowDays', p_window_days, 'absenceThresholdDays', p_absence_days), true),
    updated_at = now();
  perform app.audit_event(p_school, 'attendance_policy.updated', 'school_settings', p_school::text);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_decide_assignment(
  p_school uuid, p_assignment uuid, p_decision text, p_cover_membership uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_dec text := lower(trim(p_decision));
begin
  if not app.has_permission(p_school, 'assignments.approve') then
    raise exception 'missing permission: assignments.approve' using errcode = '42501';
  end if;
  update public.teaching_assignments
  set approval_status = v_dec, approved_by = (select auth.uid()), approved_at = now(),
      cover_membership_id = coalesce(p_cover_membership, cover_membership_id)
  where id = p_assignment and school_id = p_school;
  if not found then raise exception 'assignment not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_record_staff_attendance(
  p_school uuid, p_membership uuid, p_date date, p_status text, p_arrival text default null, p_cover text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'staff.attendance.view') then
    raise exception 'missing permission: staff.attendance.view' using errcode = '42501';
  end if;
  insert into public.staff_attendance_records (school_id, membership_id, date, status, arrival_time, cover_note, recorded_by)
  values (p_school, p_membership, p_date, p_status, p_arrival, p_cover, (select auth.uid()))
  on conflict (school_id, membership_id, date) do update set
    status = excluded.status, arrival_time = excluded.arrival_time, cover_note = excluded.cover_note
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.headteacher_decide_leave(
  p_school uuid, p_leave uuid, p_decision text, p_cover_plan text default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'leave.approve.first') then
    raise exception 'missing permission: leave.approve.first' using errcode = '42501';
  end if;
  update public.leave_requests
  set status = lower(trim(p_decision)), cover_plan = coalesce(p_cover_plan, cover_plan),
      decision_note = p_note, decided_by = (select auth.uid()), decided_at = now()
  where id = p_leave and school_id = p_school;
  if not found then raise exception 'leave request not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_save_observation(
  p_school uuid, p_membership uuid, p_scheduled date, p_observed date default null,
  p_rating int default null, p_strengths text default null, p_growth text default null,
  p_follow_up date default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'observation.manage') then
    raise exception 'missing permission: observation.manage' using errcode = '42501';
  end if;
  insert into public.lesson_observations (
    school_id, teacher_membership_id, scheduled_on, observed_on, rating, strengths, growth_areas, follow_up_date, status, created_by
  ) values (
    p_school, p_membership, p_scheduled, p_observed, p_rating, p_strengths, p_growth, p_follow_up,
    case when p_observed is not null then 'completed' else 'scheduled' end, (select auth.uid())
  ) returning id into v_id;
  return v_id;
end $$;

create or replace function public.headteacher_save_appraisal(
  p_school uuid, p_membership uuid, p_cycle text, p_rating int, p_notes text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'appraisal.teaching') then
    raise exception 'missing permission: appraisal.teaching' using errcode = '42501';
  end if;
  insert into public.staff_appraisals (school_id, membership_id, cycle, status, rating, notes, completed_at, created_by)
  values (p_school, p_membership, p_cycle, 'completed', p_rating, p_notes, now(), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.headteacher_handle_escalation(
  p_school uuid, p_message uuid, p_action text, p_note text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'escalations.manage') then
    raise exception 'missing permission: escalations.manage' using errcode = '42501';
  end if;
  update public.message_inbox
  set headteacher_outcome = trim(p_note),
      status = case when p_action = 'close' then 'closed' when p_action = 'assign_admin' then 'assigned' else 'answered' end
  where id = p_message and school_id = p_school;
  if not found then raise exception 'escalation not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_decide_meeting_request(
  p_school uuid, p_meeting uuid, p_status text, p_slot text default null, p_outcome text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'escalations.manage') then
    raise exception 'missing permission: escalations.manage' using errcode = '42501';
  end if;
  update public.headteacher_meeting_requests
  set status = lower(trim(p_status)), proposed_slot = coalesce(p_slot, proposed_slot),
      outcome = coalesce(p_outcome, outcome), handled_by = (select auth.uid()), updated_at = now()
  where id = p_meeting and school_id = p_school;
  if not found then raise exception 'meeting request not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_decide_notice(
  p_school uuid, p_notice uuid, p_decision text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notices.approve') then
    raise exception 'missing permission: notices.approve' using errcode = '42501';
  end if;
  update public.school_notices
  set status = case when p_decision = 'approved' then 'sent' else 'rejected' end,
      sent_at = case when p_decision = 'approved' then now() else sent_at end
  where id = p_notice and school_id = p_school;
  if not found then raise exception 'notice not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_send_notice(
  p_school uuid, p_title text, p_body text, p_audience text, p_is_emergency boolean default false, p_reason text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if p_is_emergency then
    if not app.has_permission(p_school, 'notices.emergency') then
      raise exception 'MFA & notices.emergency permission required' using errcode = '42501';
    end if;
    if length(trim(coalesce(p_reason, ''))) < 5 then
      raise exception 'reason is required for an emergency broadcast' using errcode = '22023';
    end if;
  elsif not app.has_permission(p_school, 'notices.send') then
    raise exception 'missing permission: notices.send' using errcode = '42501';
  end if;
  insert into public.school_notices (school_id, audience, title, subject, body, status, created_by, sent_at)
  values (p_school, case when p_audience in ('parents','staff','all') then p_audience else 'parents' end,
    trim(p_title), trim(p_title), trim(p_body), 'sent', (select auth.uid()), now())
  returning id into v_id;
  if p_is_emergency then
    perform app.audit_event(p_school, 'notice.emergency', 'school_notices', v_id::text, null, jsonb_build_object('reason', trim(p_reason)));
  end if;
  return v_id;
end $$;

create or replace function public.headteacher_save_grading_band(
  p_school uuid, p_scheme_name text, p_from int, p_to int, p_grade text, p_remark text, p_points numeric default 0
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_has_marks boolean;
  v_scheme uuid;
  v_id uuid;
begin
  if not app.has_permission(p_school, 'grading.edit') then
    raise exception 'MFA & grading.edit permission required' using errcode = '42501';
  end if;
  select exists (
    select 1 from public.marks mk join public.mark_sheets ms on ms.id = mk.sheet_id
    where mk.school_id = p_school and ms.term_id = app.current_term_id(p_school)
  ) into v_has_marks;
  if v_has_marks then
    raise exception 'Grading scheme is locked because marks already exist for the active term (request Owner unlock)' using errcode = '42501';
  end if;

  select id into v_scheme from public.grading_schemes where school_id = p_school and is_active = true limit 1;
  if v_scheme is null then
    insert into public.grading_schemes (school_id, name, is_active) values (p_school, p_scheme_name, true) returning id into v_scheme;
  end if;
  insert into public.grading_bands (school_id, scheme_id, grade, remark, score_range, points)
  values (p_school, v_scheme, trim(p_grade), trim(p_remark), int4range(p_from, p_to, '[]'), p_points)
  returning id into v_id;
  perform app.audit_event(p_school, 'grading.band_added', 'grading_bands', v_id::text);
  return v_id;
end $$;

create or replace function public.headteacher_lock_term(
  p_school uuid, p_term uuid, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'terms.close') then
    raise exception 'MFA & terms.close permission required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'sign-off reason required to lock term' using errcode = '22023';
  end if;
  update public.terms set status = 'locked', locked_at = now(), locked_by = (select auth.uid()), updated_at = now()
  where id = p_term and school_id = p_school;
  if not found then raise exception 'term not found' using errcode = 'P0002'; end if;
  perform app.audit_event(p_school, 'term.locked', 'terms', p_term::text, null, jsonb_build_object('reason', trim(p_reason)));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_request_unlock(
  p_school uuid, p_term uuid, p_reason text, p_until timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'dashboard.leadership.view') then
    raise exception 'missing permission: dashboard.leadership.view' using errcode = '42501';
  end if;
  insert into public.term_unlock_requests (school_id, term_id, reason, requested_until, requested_by)
  values (p_school, p_term, trim(p_reason), p_until, (select auth.uid()))
  returning id into v_id;
  perform app.audit_event(p_school, 'term.unlock_requested', 'term_unlock_requests', v_id::text, null, jsonb_build_object('reason', trim(p_reason)));
  return v_id;
end $$;

create or replace function public.headteacher_set_current_term(p_school uuid, p_term uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.approve') then
    raise exception 'missing permission: calendar.approve' using errcode = '42501';
  end if;
  update public.terms set status = 'open', updated_at = now() where id = p_term and school_id = p_school;
  perform app.audit_event(p_school, 'calendar.term_approved', 'terms', p_term::text);
  return jsonb_build_object('success', true);
end $$;

do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig
    from pg_proc
    where pronamespace = 'public'::regnamespace and proname like 'headteacher\_%'
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

commit;
