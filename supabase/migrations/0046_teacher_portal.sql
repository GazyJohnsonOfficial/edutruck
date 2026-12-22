-- 0046_teacher_portal.sql
-- Complete backend foundation for the Teacher role (Subject Teacher + Class Teacher):
--   1. Granular teacher permission keys & updated app.seed_school_roles()
--   2. Additive schema extensions (assessments.due_date, mark_sheet_events,
--      subject_remarks, student_term_remarks, remark_templates, parent_meetings,
--      period_attendance_records, mark_corrections.evidence_path, student_notes category)
--   3. Scope helpers (app.is_class_teacher, app.teacher_teaches_class) & RLS policies
--   4. Scoped, permission-checked, audit-logged Teacher RPC suite (teacher_*)

begin;

-- ============================================================================
-- 1. GRANULAR TEACHER PERMISSIONS
-- ============================================================================
insert into public.permissions (key, module, description, is_sensitive) values
  ('students.view.assigned', 'students', 'View students in assigned classes and subjects', false),
  ('students.view.class', 'students', 'View full class student profile for assigned form class', false),
  ('guardians.view.class', 'students', 'View verified guardians for assigned form class', false),
  ('attendance.take.period', 'academics', 'Take per-lesson period attendance for taught subjects', false),
  ('attendance.corrections.request', 'academics', 'Request post-window attendance corrections', false),
  ('marks.import', 'academics', 'Import draft marks from spreadsheet for assigned subjects', false),
  ('marks.review.class', 'academics', 'Review subject mark sheets within assigned form class', false),
  ('remarks.subject', 'academics', 'Enter subject remarks for assigned subjects', false),
  ('remarks.class', 'academics', 'Enter class teacher remarks and conduct ratings', false),
  ('behaviour.record', 'academics', 'Record positive and concern behaviour notes for assigned class', false),
  ('reportcards.preview.class', 'academics', 'Preview draft report cards for assigned class', false),
  ('messages.staff', 'comms', 'Send and receive staff messages', false),
  ('messages.parents.class', 'comms', 'Message verified guardians in assigned class', false),
  ('messages.parents.assigned', 'comms', 'Message verified guardians of taught students when enabled', false),
  ('performance.view.assigned', 'academics', 'View performance analytics for assigned classes and subjects', false),
  ('performance.positions.view', 'academics', 'View student rankings within assigned classes and subjects', false),
  ('reports.view.own', 'academics', 'View own marks, class list, and attendance reports', false),
  ('reports.export.own', 'academics', 'Export own marks sheets and class reports', false)
on conflict (key) do update set
  module = excluded.module,
  description = excluded.description,
  is_sensitive = excluded.is_sensitive;

-- Grant standard teacher capabilities to existing teacher & administrator roles.
insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'students.view.assigned',
  'students.view.class',
  'guardians.view.class',
  'attendance.corrections.request',
  'marks.import',
  'marks.review.class',
  'remarks.subject',
  'remarks.class',
  'behaviour.record',
  'reportcards.preview.class',
  'messages.staff',
  'messages.parents.class',
  'performance.view.assigned',
  'reports.view.own',
  'reports.export.own'
]) as k
where r.key = 'teacher'
on conflict (role_id, permission_key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'students.view.assigned',
  'students.view.class',
  'guardians.view.class',
  'attendance.take.period',
  'attendance.corrections.request',
  'marks.import',
  'marks.review.class',
  'remarks.subject',
  'remarks.class',
  'behaviour.record',
  'reportcards.preview.class',
  'messages.staff',
  'messages.parents.class',
  'messages.parents.assigned',
  'performance.view.assigned',
  'performance.positions.view',
  'reports.view.own',
  'reports.export.own'
]) as k
where r.key = 'administrator'
on conflict (role_id, permission_key) do nothing;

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

  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    ('teacher','self.profile'),('teacher','self.leave'),('teacher','self.payslips'),
    ('headteacher','self.profile'),('headteacher','self.leave'),('headteacher','self.payslips'),
    ('accountant','self.profile'),('accountant','self.leave'),('accountant','self.payslips'),
    ('hr','self.profile'),('hr','self.leave'),('hr','self.payslips'),
    ('store_staff','self.profile'),('store_staff','self.leave'),('store_staff','self.payslips'),
    ('administrator','self.profile'),('administrator','self.leave'),('administrator','self.payslips'),
    ('director','self.profile'),('director','self.leave'),('director','self.payslips'),

    ('director','audit.view'),
    ('director','admissions.view'),('director','admissions.decide'),
    ('director','students.view'),('director','attendance.view'),
    ('director','results.view'),('director','reportcards.preview'),
    ('director','staff.view'),('director','payroll.view'),
    ('director','discounts.approve'),('director','refunds.approve'),
    ('director','recon.approve'),('director','expenses.approve'),
    ('director','purchases.approve'),('director','release.override'),
    ('director','reports.export'),('director','reports.export.sensitive'),
    ('director','reports.schedule'),('director','delegations.manage'),
    ('director','notifications.send'),
    ('director','dashboard.leadership'),('director','dashboard.academic'),
    ('director','dashboard.finance'),('director','finance.reports'),

    ('administrator','school.settings.manage'),
    ('administrator','users.invite'),('administrator','users.manage'),
    ('administrator','roles.manage'),
    ('administrator','notifications.send'),
    ('administrator','students.view'),('administrator','students.create'),
    ('administrator','students.edit'),('administrator','students.import'),
    ('administrator','students.promote'),('administrator','students.documents.view'),
    ('administrator','guardians.link'),('administrator','guardians.verify'),
    ('administrator','admissions.view'),('administrator','admissions.manage'),
    ('administrator','attendance.view'),
    ('administrator','calendar.manage'),('administrator','classes.manage'),

    ('teacher','attendance.take'),('teacher','attendance.view'),
    ('teacher','attendance.corrections.request'),
    ('teacher','students.view.assigned'),('teacher','students.view.class'),
    ('teacher','guardians.view.class'),
    ('teacher','marks.enter'),('teacher','marks.import'),
    ('teacher','marks.submit'),('teacher','marks.review.class'),
    ('teacher','marks.correction.request'),('teacher','results.view'),
    ('teacher','remarks.subject'),('teacher','remarks.class'),
    ('teacher','behaviour.record'),('teacher','reportcards.preview.class'),
    ('teacher','messages.staff'),('teacher','messages.parents.class'),
    ('teacher','performance.view.assigned'),
    ('teacher','reports.view.own'),('teacher','reports.export.own'),

    ('headteacher','students.view'),('headteacher','attendance.view'),
    ('headteacher','calendar.manage'),('headteacher','classes.manage'),
    ('headteacher','subjects.manage'),('headteacher','grading.configure'),
    ('headteacher','assessments.setup'),
    ('headteacher','marks.review'),('headteacher','marks.approve'),
    ('headteacher','marks.correction.approve'),('headteacher','results.view'),
    ('headteacher','reportcards.preview'),('headteacher','reportcards.publish'),
    ('headteacher','rankings.waive'),
    ('headteacher','notifications.send'),('headteacher','admissions.view'),
    ('headteacher','dashboard.academic'),

    ('accountant','fees.configure'),('accountant','bills.generate'),
    ('accountant','statements.view'),('accountant','discounts.request'),
    ('accountant','payments.record'),('accountant','payments.verify'),
    ('accountant','receipts.issue'),('accountant','refunds.request'),
    ('accountant','recon.perform'),
    ('accountant','expenses.create'),('accountant','purchases.request'),
    ('accountant','suppliers.manage'),('accountant','supplier.payments.make'),
    ('accountant','budgets.manage'),('accountant','finance.reports'),
    ('accountant','dashboard.finance'),('accountant','reports.export'),
    ('accountant','store.reports'),

    ('hr','staff.view'),('hr','staff.manage'),
    ('hr','payroll.view'),('hr','payroll.run'),
    ('hr','leave.approve'),('hr','appraisal.manage'),('hr','training.manage'),

    ('store_staff','store.products.manage'),('store_staff','store.sell'),
    ('store_staff','store.session.manage'),('store_staff','store.stock.receive'),
    ('store_staff','store.stocktake'),('store_staff','store.reports'),
    ('store_staff','store.returns.approve')
  ) as g(role_key, permission_key)
    on r.school_id = p_school and r.key = g.role_key
  on conflict (role_id, permission_key) do nothing;
end $$;

-- ============================================================================
-- 2. SCHEMA EXTENSIONS FOR TEACHER WORKFLOWS
-- ============================================================================

alter table public.assessments
  add column if not exists due_date date;

alter table public.mark_sheets
  add column if not exists class_reviewed_by uuid,
  add column if not exists class_reviewed_at timestamptz,
  add column if not exists class_review_comment text,
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by uuid;

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.mark_sheets'::regclass and conname = 'mark_sheets_status_check'
  ) then
    alter table public.mark_sheets drop constraint mark_sheets_status_check;
  end if;
  alter table public.mark_sheets
    add constraint mark_sheets_status_check
    check (status in ('draft','submitted','in_review','returned','approved'));
end $$;

create table if not exists public.mark_sheet_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  sheet_id uuid not null,
  action text not null check (action in ('created','saved','submitted','class_reviewed','returned','approved','reopened')),
  actor_id uuid default auth.uid(),
  comment text,
  created_at timestamptz not null default now(),
  foreign key (school_id, sheet_id) references public.mark_sheets (school_id, id) on delete cascade
);
create index if not exists mark_sheet_events_lookup on public.mark_sheet_events (school_id, sheet_id, created_at desc);

alter table public.mark_corrections
  add column if not exists evidence_path text;

create table if not exists public.subject_remarks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  class_subject_id uuid not null,
  student_id uuid not null,
  remark text not null,
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, term_id, class_subject_id, student_id),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id)
);

create table if not exists public.student_term_remarks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  student_id uuid not null,
  class_id uuid not null,
  class_teacher_remark text not null default '',
  conduct_rating text,
  attitude_rating text,
  interest_note text,
  attendance_comment text,
  promotion_recommendation text,
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, term_id, student_id),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id)
);

create table if not exists public.remark_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  scope text not null default 'class' check (scope in ('subject','class')),
  grade_label text not null,
  min_score numeric(5,2) not null default 0,
  max_score numeric(5,2) not null default 100,
  template_text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.student_notes
  add column if not exists category text not null default 'positive',
  add column if not exists incident_date date not null default current_date;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.student_notes'::regclass and conname = 'student_notes_category_check'
  ) then
    alter table public.student_notes
      add constraint student_notes_category_check
      check (category in ('positive','concern','general'));
  end if;
end $$;

create table if not exists public.parent_meetings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  guardian_id uuid,
  meeting_type text not null default 'call' check (meeting_type in ('call','in_person','message')),
  meeting_date date not null default current_date,
  topic text not null,
  follow_up text,
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, class_id) references public.classes (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, guardian_id) references public.guardians (school_id, id)
);
create index if not exists parent_meetings_class on public.parent_meetings (school_id, class_id, meeting_date desc);

create table if not exists public.period_attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_subject_id uuid not null,
  term_id uuid,
  student_id uuid not null,
  lesson_date date not null,
  period_label text not null default 'Period 1',
  status text not null check (status in ('present','absent','late','excused')),
  reason text,
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, class_subject_id, student_id, lesson_date, period_label),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index if not exists period_att_lookup on public.period_attendance_records (school_id, class_subject_id, lesson_date);

alter table public.message_inbox
  add column if not exists student_id uuid,
  add column if not exists class_id uuid;

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app' and p.proname='touch_updated_at') then
    if not exists (select 1 from pg_trigger where tgname='subject_remarks_touch') then
      create trigger subject_remarks_touch before update on public.subject_remarks for each row execute function app.touch_updated_at();
    end if;
    if not exists (select 1 from pg_trigger where tgname='student_term_remarks_touch') then
      create trigger student_term_remarks_touch before update on public.student_term_remarks for each row execute function app.touch_updated_at();
    end if;
    if not exists (select 1 from pg_trigger where tgname='remark_templates_touch') then
      create trigger remark_templates_touch before update on public.remark_templates for each row execute function app.touch_updated_at();
    end if;
    if not exists (select 1 from pg_trigger where tgname='period_attendance_records_touch') then
      create trigger period_attendance_records_touch before update on public.period_attendance_records for each row execute function app.touch_updated_at();
    end if;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app' and p.proname='audit_row') then
    if not exists (select 1 from pg_trigger where tgname='subject_remarks_audit') then
      create trigger subject_remarks_audit after insert or update or delete on public.subject_remarks for each row execute function app.audit_row();
    end if;
    if not exists (select 1 from pg_trigger where tgname='student_term_remarks_audit') then
      create trigger student_term_remarks_audit after insert or update or delete on public.student_term_remarks for each row execute function app.audit_row();
    end if;
    if not exists (select 1 from pg_trigger where tgname='parent_meetings_audit') then
      create trigger parent_meetings_audit after insert or update or delete on public.parent_meetings for each row execute function app.audit_row();
    end if;
    if not exists (select 1 from pg_trigger where tgname='period_attendance_records_audit') then
      create trigger period_attendance_records_audit after insert or update or delete on public.period_attendance_records for each row execute function app.audit_row();
    end if;
  end if;
end $$;

-- ============================================================================
-- 3. SCOPE HELPERS & RLS POLICIES
-- ============================================================================

create or replace function app.is_class_teacher(p_school uuid, p_class uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.teaching_assignments ta
    join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
    join public.academic_years y on y.id = ta.academic_year_id and y.school_id = ta.school_id and y.is_current
    where m.user_id = (select auth.uid())
      and ta.school_id = p_school
      and ta.class_id = p_class
      and ta.is_class_teacher = true
      and m.status = 'active'
  );
$$;

create or replace function app.teacher_teaches_class(p_school uuid, p_class uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.teaching_assignments ta
    join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
    join public.academic_years y on y.id = ta.academic_year_id and y.school_id = ta.school_id and y.is_current
    where m.user_id = (select auth.uid())
      and ta.school_id = p_school
      and ta.class_id = p_class
      and m.status = 'active'
  );
$$;

revoke execute on function app.is_class_teacher(uuid, uuid) from public, anon;
grant execute on function app.is_class_teacher(uuid, uuid) to authenticated, service_role;
revoke execute on function app.teacher_teaches_class(uuid, uuid) from public, anon;
grant execute on function app.teacher_teaches_class(uuid, uuid) to authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array[
    'mark_sheet_events',
    'subject_remarks',
    'student_term_remarks',
    'remark_templates',
    'parent_meetings',
    'period_attendance_records'
  ] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists mark_sheet_events_select on public.mark_sheet_events;
create policy mark_sheet_events_select on public.mark_sheet_events for select to authenticated
  using (
    app.has_permission(school_id, 'marks.review')
    or app.has_permission(school_id, 'marks.approve')
    or exists (
      select 1 from public.mark_sheets ms
      join public.class_subjects cs on cs.id = ms.class_subject_id
      where ms.id = sheet_id and ms.school_id = mark_sheet_events.school_id
        and (app.teaches_class_subject(ms.school_id, ms.class_subject_id)
             or app.is_class_teacher(ms.school_id, cs.class_id))
    )
  );

drop policy if exists subject_remarks_select on public.subject_remarks;
create policy subject_remarks_select on public.subject_remarks for select to authenticated
  using (
    app.has_permission(school_id, 'results.view')
    or app.teaches_class_subject(school_id, class_subject_id)
    or app.is_guardian_of(school_id, student_id)
  );

drop policy if exists subject_remarks_write on public.subject_remarks;
create policy subject_remarks_write on public.subject_remarks for all to authenticated
  using (
    app.teaches_class_subject(school_id, class_subject_id)
    or app.has_permission(school_id, 'marks.approve')
  )
  with check (
    app.teaches_class_subject(school_id, class_subject_id)
    or app.has_permission(school_id, 'marks.approve')
  );

drop policy if exists student_term_remarks_select on public.student_term_remarks;
create policy student_term_remarks_select on public.student_term_remarks for select to authenticated
  using (
    app.has_permission(school_id, 'results.view')
    or app.is_class_teacher(school_id, class_id)
    or app.is_guardian_of(school_id, student_id)
  );

drop policy if exists student_term_remarks_write on public.student_term_remarks;
create policy student_term_remarks_write on public.student_term_remarks for all to authenticated
  using (
    app.is_class_teacher(school_id, class_id)
    or app.has_permission(school_id, 'reportcards.publish')
    or app.has_permission(school_id, 'marks.approve')
  )
  with check (
    app.is_class_teacher(school_id, class_id)
    or app.has_permission(school_id, 'reportcards.publish')
    or app.has_permission(school_id, 'marks.approve')
  );

drop policy if exists remark_templates_select on public.remark_templates;
create policy remark_templates_select on public.remark_templates for select to authenticated
  using (app.is_member(school_id));

drop policy if exists remark_templates_write on public.remark_templates;
create policy remark_templates_write on public.remark_templates for all to authenticated
  using (app.has_permission(school_id, 'grading.configure') or app.has_permission(school_id, 'school.settings.manage'))
  with check (app.has_permission(school_id, 'grading.configure') or app.has_permission(school_id, 'school.settings.manage'));

drop policy if exists parent_meetings_select on public.parent_meetings;
create policy parent_meetings_select on public.parent_meetings for select to authenticated
  using (
    app.has_permission(school_id, 'students.view')
    or app.is_class_teacher(school_id, class_id)
  );

drop policy if exists parent_meetings_insert on public.parent_meetings;
create policy parent_meetings_insert on public.parent_meetings for insert to authenticated
  with check (
    app.is_class_teacher(school_id, class_id)
    or app.has_permission(school_id, 'students.edit')
  );

drop policy if exists period_attendance_select on public.period_attendance_records;
create policy period_attendance_select on public.period_attendance_records for select to authenticated
  using (
    app.has_permission(school_id, 'attendance.view')
    or app.teaches_class_subject(school_id, class_subject_id)
    or app.is_guardian_of(school_id, student_id)
  );

drop policy if exists period_attendance_write on public.period_attendance_records;
create policy period_attendance_write on public.period_attendance_records for all to authenticated
  using (
    app.teaches_class_subject(school_id, class_subject_id)
    or app.has_permission(school_id, 'attendance.correct')
  )
  with check (
    app.teaches_class_subject(school_id, class_subject_id)
    or app.has_permission(school_id, 'attendance.correct')
  );

-- Allow class teachers to read/append behaviour notes (append-only; never update/delete)
drop policy if exists student_notes_teacher_select on public.student_notes;
create policy student_notes_teacher_select on public.student_notes for select to authenticated
  using (
    visibility = 'staff'
    and app.teaches_student(school_id, student_id)
    and exists (
      select 1 from public.student_enrolments e
      where e.school_id = student_notes.school_id
        and e.student_id = student_notes.student_id
        and e.status = 'enrolled'
        and app.is_class_teacher(student_notes.school_id, e.class_id)
    )
  );

drop policy if exists student_notes_teacher_insert on public.student_notes;
create policy student_notes_teacher_insert on public.student_notes for insert to authenticated
  with check (
    visibility in ('staff', 'admin')
    and app.has_permission(school_id, 'behaviour.record')
    and exists (
      select 1 from public.student_enrolments e
      where e.school_id = student_notes.school_id
        and e.student_id = student_notes.student_id
        and e.status = 'enrolled'
        and app.is_class_teacher(student_notes.school_id, e.class_id)
    )
  );

-- ============================================================================
-- 4. TEACHER BACKEND RPC SUITE
-- ============================================================================

-- Helper: resolve current term for a school cleanly.
create or replace function app.current_term_id(p_school uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id
  from public.terms t
  join public.academic_years y on y.id = t.academic_year_id and y.school_id = t.school_id
  where t.school_id = p_school
    and y.is_current = true
  order by
    case when current_date between t.starts_on and t.ends_on then 0 else 1 end,
    case when t.status = 'open' then 0 else 1 end,
    t.ordinal asc
  limit 1;
$$;

revoke execute on function app.current_term_id(uuid) from public, anon;
grant execute on function app.current_term_id(uuid) to authenticated, service_role;

-- 4.1 Dashboard & Workspace Bootstrap
create or replace function public.teacher_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership_id uuid;
  v_school jsonb;
  v_year record;
  v_term record;
  v_assignments jsonb;
  v_classes_summary jsonb;
  v_sheets jsonb;
  v_assessments_due jsonb;
  v_corrections jsonb;
  v_notices jsonb;
  v_events jsonb;
  v_alerts jsonb;
  v_unread_msgs int := 0;
  v_unread_notifs int := 0;
  v_settings jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  select m.id into v_membership_id
  from public.school_memberships m
  where m.school_id = p_school and m.user_id = v_uid and m.status = 'active';

  if v_membership_id is null then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  select coalesce(ss.settings, s.settings, '{}'::jsonb) into v_settings
  from public.schools s
  left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  select * into v_year from public.academic_years
  where school_id = p_school and is_current = true
  order by starts_on desc limit 1;

  select t.* into v_term
  from public.terms t
  where t.id = app.current_term_id(p_school);

  select jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'timezone', s.timezone,
    'academicYearId', v_year.id,
    'academicYear', v_year.name,
    'termId', v_term.id,
    'currentTerm', v_term.name,
    'termStartsOn', v_term.starts_on,
    'termEndsOn', v_term.ends_on,
    'termLocked', (v_term.locked_at is not null or v_term.status = 'locked'),
    'attendanceSettings', jsonb_build_object(
      'mode', coalesce(v_settings->'attendance'->>'registerType', 'daily'),
      'lateCutoff', coalesce(v_settings->'attendance'->>'lateCutoff', '08:30'),
      'correctionWindowDays', coalesce((v_settings->'attendance'->>'correctionWindowDays')::int, 0),
      'periodAttendanceEnabled', coalesce((v_settings->'attendance'->>'periodAttendanceEnabled')::boolean, false)
    ),
    'permissionsFlags', jsonb_build_object(
      'subjectTeacherViewGuardians', coalesce((v_settings->'teacher'->>'subjectTeacherViewGuardians')::boolean, false),
      'subjectTeacherMessageParents', coalesce((v_settings->'teacher'->>'subjectTeacherMessageParents')::boolean, false),
      'teacherSeePositions', coalesce((v_settings->'teacher'->>'teacherSeePositions')::boolean, false),
      'teacherFeeClearedFlag', coalesce((v_settings->'teacher'->>'teacherFeeClearedFlag')::boolean, false)
    )
  ) into v_school
  from public.schools s where s.id = p_school;

  -- Assigned class-subjects for current academic year
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ta.id,
    'classId', c.id,
    'className', c.name,
    'stream', c.stream,
    'levelName', l.name,
    'classSubjectId', cs.id,
    'subjectId', su.id,
    'subjectCode', su.code,
    'subjectName', su.name,
    'isCompulsory', su.is_compulsory,
    'isClassTeacher', ta.is_class_teacher,
    'studentCount', (
      select count(*)::int from public.student_enrolments e
      join public.students st on st.id = e.student_id and st.school_id = e.school_id
      where e.school_id = p_school and e.class_id = c.id
        and e.academic_year_id = ta.academic_year_id
        and e.status = 'enrolled' and st.status = 'active' and st.deleted_at is null
    ),
    'sheetStatus', coalesce((
      select ms.status from public.mark_sheets ms
      where ms.school_id = p_school and ms.class_subject_id = cs.id and ms.term_id = v_term.id
      limit 1
    ), 'not_started')
  ) order by l.ordinal, c.name, su.name), '[]'::jsonb)
  into v_assignments
  from public.teaching_assignments ta
  join public.classes c on c.id = ta.class_id and c.school_id = ta.school_id
  left join public.levels l on l.id = c.level_id and l.school_id = c.school_id
  join public.subjects su on su.id = ta.subject_id and su.school_id = ta.school_id
  left join public.class_subjects cs on cs.school_id = ta.school_id
    and cs.class_id = ta.class_id and cs.subject_id = ta.subject_id
    and cs.academic_year_id = ta.academic_year_id
  where ta.school_id = p_school
    and ta.membership_id = v_membership_id
    and (v_year.id is null or ta.academic_year_id = v_year.id);

  -- Unique assigned classes & today's attendance snapshot
  select coalesce(jsonb_agg(jsonb_build_object(
    'classId', cl.class_id,
    'className', cl.class_name,
    'levelName', cl.level_name,
    'isClassTeacher', cl.is_ct,
    'studentCount', cl.student_count,
    'presentToday', cl.present_today,
    'lateToday', cl.late_today,
    'absentToday', cl.absent_today,
    'excusedToday', cl.excused_today,
    'registerMarkedToday', (cl.present_today + cl.late_today + cl.absent_today + cl.excused_today) > 0
  ) order by cl.ordinal, cl.class_name), '[]'::jsonb)
  into v_classes_summary
  from (
    select c.id as class_id, c.name as class_name, l.name as level_name, coalesce(l.ordinal, 999) as ordinal,
      bool_or(ta.is_class_teacher) as is_ct,
      (select count(*)::int from public.student_enrolments e
       join public.students st on st.id = e.student_id and st.school_id = e.school_id
       where e.school_id = p_school and e.class_id = c.id
         and e.academic_year_id = v_year.id and e.status = 'enrolled' and st.status = 'active' and st.deleted_at is null) as student_count,
      (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.class_id = c.id and ar.date = current_date and ar.status = 'present') as present_today,
      (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.class_id = c.id and ar.date = current_date and ar.status = 'late') as late_today,
      (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.class_id = c.id and ar.date = current_date and ar.status = 'absent') as absent_today,
      (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.class_id = c.id and ar.date = current_date and ar.status = 'excused') as excused_today
    from public.teaching_assignments ta
    join public.classes c on c.id = ta.class_id and c.school_id = ta.school_id
    left join public.levels l on l.id = c.level_id and l.school_id = c.school_id
    where ta.school_id = p_school and ta.membership_id = v_membership_id
      and (v_year.id is null or ta.academic_year_id = v_year.id)
    group by c.id, c.name, l.name, l.ordinal
  ) cl;

  -- Mark sheets in teacher's scope for current term
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ms.id,
    'classSubjectId', ms.class_subject_id,
    'classId', cs.class_id,
    'className', c.name,
    'subjectName', su.name,
    'termId', ms.term_id,
    'status', ms.status,
    'submittedBy', ms.submitted_by,
    'submittedAt', ms.submitted_at,
    'classReviewedAt', ms.class_reviewed_at,
    'classReviewComment', ms.class_review_comment,
    'reviewedAt', ms.reviewed_at,
    'reviewComment', ms.review_comment,
    'updatedAt', ms.updated_at,
    'enteredCount', (select count(*)::int from public.marks m where m.sheet_id = ms.id),
    'totalExpected', (
      (select count(*)::int from public.assessments a where a.class_subject_id = cs.id and a.term_id = ms.term_id)
      *
      (select count(*)::int from public.student_enrolments e
       join public.students st on st.id = e.student_id and st.school_id = e.school_id
       where e.school_id = p_school and e.class_id = cs.class_id and e.academic_year_id = cs.academic_year_id
         and e.status = 'enrolled' and st.status = 'active' and st.deleted_at is null)
    )
  ) order by c.name, su.name), '[]'::jsonb)
  into v_sheets
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
  join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
  join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
  where ms.school_id = p_school
    and (v_term.id is null or ms.term_id = v_term.id)
    and (app.teaches_class_subject(p_school, cs.id) or app.is_class_teacher(p_school, cs.class_id));

  -- Assessments & deadlines
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'name', a.name,
    'typeName', at.name,
    'classSubjectId', cs.id,
    'className', c.name,
    'subjectName', su.name,
    'maxScore', a.max_score,
    'weight', a.weight,
    'dueDate', a.due_date,
    'daysLeft', case when a.due_date is null then null else (a.due_date - current_date) end,
    'overdue', (a.due_date is not null and a.due_date < current_date),
    'sheetStatus', coalesce((select ms.status from public.mark_sheets ms where ms.class_subject_id = cs.id and ms.term_id = a.term_id limit 1), 'draft')
  ) order by a.due_date nulls last, c.name, su.name), '[]'::jsonb)
  into v_assessments_due
  from public.assessments a
  join public.assessment_types at on at.id = a.type_id and at.school_id = a.school_id
  join public.class_subjects cs on cs.id = a.class_subject_id and cs.school_id = a.school_id
  join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
  join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
  where a.school_id = p_school
    and (v_term.id is null or a.term_id = v_term.id)
    and app.teaches_class_subject(p_school, cs.id);

  -- Teacher's own mark + attendance correction requests
  select jsonb_build_object(
    'marks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mc.id,
        'markId', mc.mark_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'className', c.name,
        'subjectName', su.name,
        'assessmentName', a.name,
        'oldScore', mc.old_score,
        'oldStatus', mc.old_status,
        'newScore', mc.new_score,
        'newStatus', mc.new_status,
        'reason', mc.reason,
        'evidencePath', mc.evidence_path,
        'status', mc.status,
        'createdAt', mc.created_at,
        'decidedAt', mc.decided_at
      ) order by mc.created_at desc)
      from public.mark_corrections mc
      join public.marks mk on mk.id = mc.mark_id and mk.school_id = mc.school_id
      join public.assessments a on a.id = mk.assessment_id and a.school_id = mk.school_id
      join public.class_subjects cs on cs.id = a.class_subject_id and cs.school_id = a.school_id
      join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
      join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
      join public.students st on st.id = mk.student_id and st.school_id = mk.school_id
      where mc.school_id = p_school and mc.requested_by = v_uid
    ), '[]'::jsonb),
    'attendance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ac.id,
        'studentName', st.first_name || ' ' || st.last_name,
        'oldStatus', ac.old_status,
        'newStatus', ac.new_status,
        'reason', ac.reason,
        'status', ac.status,
        'createdAt', ac.created_at,
        'reviewedAt', ac.reviewed_at
      ) order by ac.created_at desc)
      from public.attendance_corrections ac
      join public.students st on st.id = ac.student_id and st.school_id = ac.school_id
      where ac.school_id = p_school and ac.requested_by = v_uid
    ), '[]'::jsonb)
  ) into v_corrections;

  -- Class teacher student alerts (repeated absences, birthdays, missing verified guardian)
  select coalesce(jsonb_agg(al), '[]'::jsonb) into v_alerts
  from (
    select jsonb_build_object(
      'type', 'repeated_absence',
      'studentId', st.id,
      'studentName', st.first_name || ' ' || st.last_name,
      'className', c.name,
      'detail', count(*)::text || ' absences in the last 14 days'
    ) as al
    from public.attendance_records ar
    join public.students st on st.id = ar.student_id and st.school_id = ar.school_id
    join public.classes c on c.id = ar.class_id and c.school_id = ar.school_id
    where ar.school_id = p_school
      and ar.status = 'absent'
      and ar.date >= (current_date - 14)
      and app.is_class_teacher(p_school, ar.class_id)
    group by st.id, st.first_name, st.last_name, c.name
    having count(*) >= 3
    union all
    select jsonb_build_object(
      'type', 'missing_guardian',
      'studentId', st.id,
      'studentName', st.first_name || ' ' || st.last_name,
      'className', c.name,
      'detail', 'No verified guardian contact linked'
    ) as al
    from public.student_enrolments e
    join public.students st on st.id = e.student_id and st.school_id = e.school_id
    join public.classes c on c.id = e.class_id and c.school_id = e.school_id
    where e.school_id = p_school
      and e.academic_year_id = v_year.id
      and e.status = 'enrolled'
      and st.status = 'active'
      and app.is_class_teacher(p_school, c.id)
      and not exists (
        select 1 from public.student_guardians sg
        where sg.school_id = p_school and sg.student_id = st.id and sg.verification_status = 'verified'
      )
    union all
    select jsonb_build_object(
      'type', 'birthday',
      'studentId', st.id,
      'studentName', st.first_name || ' ' || st.last_name,
      'className', c.name,
      'detail', 'Birthday on ' || to_char(st.dob, 'Mon DD')
    ) as al
    from public.student_enrolments e
    join public.students st on st.id = e.student_id and st.school_id = e.school_id
    join public.classes c on c.id = e.class_id and c.school_id = e.school_id
    where e.school_id = p_school
      and e.academic_year_id = v_year.id
      and e.status = 'enrolled'
      and st.status = 'active'
      and st.dob is not null
      and to_char(st.dob, 'MM-DD') = to_char(current_date, 'MM-DD')
      and app.is_class_teacher(p_school, c.id)
  ) sub;

  -- Staff notices & events
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'title', coalesce(n.title, n.subject),
    'body', n.body,
    'audience', n.audience,
    'sentAt', coalesce(n.sent_at, n.scheduled_at)
  ) order by coalesce(n.sent_at, n.scheduled_at) desc), '[]'::jsonb)
  into v_notices
  from public.school_notices n
  where n.school_id = p_school and n.audience in ('staff', 'all') and n.status <> 'draft';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ev.id,
    'title', ev.title,
    'description', ev.description,
    'eventDate', ev.event_date,
    'eventType', ev.event_type
  ) order by ev.event_date asc), '[]'::jsonb)
  into v_events
  from public.school_events ev
  where ev.school_id = p_school and ev.event_date >= (current_date - 7) and coalesce(ev.audience, 'all') in ('staff', 'all');

  select count(*)::int into v_unread_msgs
  from public.message_inbox mi
  where mi.school_id = p_school
    and mi.status = 'unread'
    and (mi.recipient_membership_id = v_membership_id
         or mi.assigned_to = v_uid
         or (mi.class_id is not null and app.is_class_teacher(p_school, mi.class_id)));

  select count(*)::int into v_unread_notifs
  from public.notifications nf
  where nf.school_id = p_school and nf.user_id = v_uid and nf.read_at is null;

  return jsonb_build_object(
    'school', v_school,
    'assignments', v_assignments,
    'classesSummary', v_classes_summary,
    'sheets', v_sheets,
    'assessmentsDue', v_assessments_due,
    'corrections', v_corrections,
    'alerts', v_alerts,
    'notices', v_notices,
    'events', v_events,
    'unreadMessagesCount', v_unread_msgs,
    'unreadNotificationsCount', v_unread_notifs
  );
end $$;

-- 4.2 Class Roster & Guardian Contacts (strictly scoped; never leaks fee amounts or unverified guardians)
create or replace function public.teacher_class_roster(
  p_school uuid,
  p_class uuid,
  p_search text default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_is_ct boolean := app.is_class_teacher(p_school, p_class);
  v_subj_guardians boolean := false;
  v_year_id uuid;
  v_students jsonb;
begin
  if not (app.teacher_teaches_class(p_school, p_class) or app.has_permission(p_school, 'students.view')) then
    raise exception 'not assigned to this class' using errcode = '42501';
  end if;

  select coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'teacher'->>'subjectTeacherViewGuardians')::boolean, false)
  into v_subj_guardians
  from public.schools s left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  select id into v_year_id from public.academic_years
  where school_id = p_school and is_current = true order by starts_on desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', st.id,
    'admissionNo', st.admission_no,
    'firstName', st.first_name,
    'middleName', st.middle_name,
    'lastName', st.last_name,
    'preferredName', st.preferred_name,
    'gender', st.gender,
    'dob', st.dob,
    'photoPath', st.photo_path,
    'status', st.status,
    'enrolledOn', st.enrolled_on,
    'guardians', case
      when v_is_ct or v_subj_guardians then coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', g.id,
          'fullName', g.full_name,
          'relationship', sg.relationship,
          'isPrimary', sg.is_primary,
          'phone', case when v_is_ct then g.phone_e164 else null end
        ) order by sg.is_primary desc, g.full_name)
        from public.student_guardians sg
        join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
        where sg.school_id = p_school and sg.student_id = st.id
          and sg.verification_status = 'verified'
      ), '[]'::jsonb)
      else '[]'::jsonb
    end
  ) order by st.last_name, st.first_name), '[]'::jsonb)
  into v_students
  from public.student_enrolments e
  join public.students st on st.id = e.student_id and st.school_id = e.school_id
  where e.school_id = p_school
    and e.class_id = p_class
    and (v_year_id is null or e.academic_year_id = v_year_id)
    and e.status = 'enrolled'
    and st.status = 'active'
    and st.deleted_at is null
    and (
      p_search is null or trim(p_search) = ''
      or st.first_name ilike '%' || trim(p_search) || '%'
      or st.last_name ilike '%' || trim(p_search) || '%'
      or st.admission_no ilike '%' || trim(p_search) || '%'
    );

  return jsonb_build_object(
    'classId', p_class,
    'isClassTeacher', v_is_ct,
    'students', v_students
  );
end $$;

-- 4.3 Scoped Student Detail View (subject teacher: own subject only; class teacher: full class profile, verified guardians, staff notes, no fee amounts)
create or replace function public.teacher_student_detail(p_school uuid, p_student uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_class_id uuid;
  v_is_ct boolean := false;
  v_fee_flag_enabled boolean := false;
  v_subj_guardians boolean := false;
  v_student jsonb;
  v_marks jsonb;
  v_attendance jsonb;
  v_notes jsonb;
  v_guardians jsonb;
begin
  if not (app.teaches_student(p_school, p_student) or app.has_permission(p_school, 'students.view')) then
    raise exception 'student is outside your teaching assignment' using errcode = '42501';
  end if;

  select e.class_id into v_class_id
  from public.student_enrolments e
  join public.academic_years y on y.id = e.academic_year_id and y.school_id = e.school_id and y.is_current
  where e.school_id = p_school and e.student_id = p_student and e.status = 'enrolled'
  limit 1;

  v_is_ct := (v_class_id is not null and app.is_class_teacher(p_school, v_class_id));

  select
    coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'teacher'->>'teacherFeeClearedFlag')::boolean, false),
    coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'teacher'->>'subjectTeacherViewGuardians')::boolean, false)
  into v_fee_flag_enabled, v_subj_guardians
  from public.schools s left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  select jsonb_build_object(
    'id', st.id,
    'admissionNo', st.admission_no,
    'firstName', st.first_name,
    'middleName', st.middle_name,
    'lastName', st.last_name,
    'preferredName', st.preferred_name,
    'dob', st.dob,
    'gender', st.gender,
    'photoPath', st.photo_path,
    'status', st.status,
    'classId', v_class_id,
    'className', (select name from public.classes where id = v_class_id),
    'isClassTeacherView', v_is_ct,
    'feeClearedFlag', case when v_is_ct and v_fee_flag_enabled then st.fee_clearance_override else null end
  ) into v_student
  from public.students st where st.school_id = p_school and st.id = p_student;

  -- Subject results (all subjects if class teacher; only taught subjects if subject teacher)
  select coalesce(jsonb_agg(jsonb_build_object(
    'termName', t.name,
    'subjectName', su.name,
    'finalScoreDisplay', case when sr.final_score is null then null else app.score_display(sr.final_score) end,
    'grade', sr.grade
  ) order by t.starts_on desc, su.name), '[]'::jsonb)
  into v_marks
  from public.subject_results sr
  join public.terms t on t.id = sr.term_id and t.school_id = sr.school_id
  join public.class_subjects cs on cs.id = sr.class_subject_id and cs.school_id = sr.school_id
  join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
  where sr.school_id = p_school and sr.student_id = p_student and sr.superseded_at is null
    and (v_is_ct or app.teaches_class_subject(p_school, cs.id));

  -- Daily attendance (class teacher only) or period attendance for own subjects
  if v_is_ct then
    select coalesce(jsonb_agg(jsonb_build_object(
      'date', ar.date,
      'status', ar.status,
      'reason', ar.reason
    ) order by ar.date desc), '[]'::jsonb)
    into v_attendance
    from public.attendance_records ar
    where ar.school_id = p_school and ar.student_id = p_student
    limit 60;

    select coalesce(jsonb_agg(jsonb_build_object(
      'id', sn.id,
      'category', sn.category,
      'incidentDate', sn.incident_date,
      'note', sn.note,
      'visibility', sn.visibility,
      'createdAt', sn.created_at
    ) order by sn.incident_date desc, sn.created_at desc), '[]'::jsonb)
    into v_notes
    from public.student_notes sn
    where sn.school_id = p_school and sn.student_id = p_student and sn.visibility = 'staff';
  else
    v_attendance := '[]'::jsonb;
    v_notes := '[]'::jsonb;
  end if;

  if v_is_ct or v_subj_guardians then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id,
      'fullName', g.full_name,
      'relationship', sg.relationship,
      'isPrimary', sg.is_primary,
      'phone', case when v_is_ct then g.phone_e164 else null end
    ) order by sg.is_primary desc), '[]'::jsonb)
    into v_guardians
    from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where sg.school_id = p_school and sg.student_id = p_student and sg.verification_status = 'verified';
  else
    v_guardians := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'student', v_student,
    'subjectResults', v_marks,
    'attendance', v_attendance,
    'behaviourNotes', v_notes,
    'guardians', v_guardians
  );
end $$;

-- 4.4 Marks Entry Grid Loader (auto-creates draft sheet if missing for active term/class_subject)
create or replace function public.teacher_marks_grid(
  p_school uuid,
  p_class_subject uuid,
  p_term uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_term_id uuid := coalesce(p_term, app.current_term_id(p_school));
  v_cs record;
  v_sheet record;
  v_scheme_id uuid;
  v_assessments jsonb;
  v_students jsonb;
  v_marks jsonb;
  v_bands jsonb;
  v_remarks jsonb;
  v_events jsonb;
  v_term_locked boolean := false;
begin
  select cs.*, c.name as class_name, c.level_id, su.name as subject_name, su.code as subject_code
  into v_cs
  from public.class_subjects cs
  join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
  join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
  where cs.id = p_class_subject and cs.school_id = p_school;

  if v_cs.id is null then
    raise exception 'class subject not found' using errcode = 'P0002';
  end if;
  if v_term_id is null then
    raise exception 'no active term configured' using errcode = 'P0001';
  end if;

  if not (app.teaches_class_subject(p_school, p_class_subject)
          or app.is_class_teacher(p_school, v_cs.class_id)
          or app.has_permission(p_school, 'marks.review')
          or app.has_permission(p_school, 'marks.approve')) then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;

  select (t.locked_at is not null or t.status = 'locked') into v_term_locked
  from public.terms t where t.id = v_term_id and t.school_id = p_school;

  select * into v_sheet from public.mark_sheets
  where school_id = p_school and class_subject_id = p_class_subject and term_id = v_term_id;

  if v_sheet.id is null and app.teaches_class_subject(p_school, p_class_subject) then
    insert into public.mark_sheets (school_id, class_subject_id, term_id, status)
    values (p_school, p_class_subject, v_term_id, 'draft')
    on conflict (school_id, class_subject_id, term_id) do nothing
    returning * into v_sheet;

    if v_sheet.id is null then
      select * into v_sheet from public.mark_sheets
      where school_id = p_school and class_subject_id = p_class_subject and term_id = v_term_id;
    else
      insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id)
      values (p_school, v_sheet.id, 'created', (select auth.uid()));
    end if;
  end if;

  select gs.id into v_scheme_id from public.grading_schemes gs
  where gs.school_id = p_school and gs.is_active = true
    and (gs.level_id = v_cs.level_id or gs.level_id is null)
  order by case when gs.level_id = v_cs.level_id then 0 else 1 end
  limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'name', a.name,
    'typeName', at.name,
    'typeCode', at.code,
    'maxScore', a.max_score,
    'weight', a.weight,
    'dueDate', a.due_date
  ) order by a.created_at, a.name), '[]'::jsonb)
  into v_assessments
  from public.assessments a
  join public.assessment_types at on at.id = a.type_id and at.school_id = a.school_id
  where a.school_id = p_school and a.class_subject_id = p_class_subject and a.term_id = v_term_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', st.id,
    'admissionNo', st.admission_no,
    'firstName', st.first_name,
    'lastName', st.last_name,
    'enrolledAt', e.created_at,
    'prevTermScoreDisplay', (
      select app.score_display(sr.final_score)
      from public.subject_results sr
      join public.terms pt on pt.id = sr.term_id and pt.school_id = sr.school_id
      where sr.school_id = p_school and sr.student_id = st.id
        and sr.class_subject_id = p_class_subject and sr.term_id <> v_term_id
        and sr.superseded_at is null and sr.final_score is not null
      order by pt.starts_on desc limit 1
    )
  ) order by st.last_name, st.first_name), '[]'::jsonb)
  into v_students
  from public.student_enrolments e
  join public.students st on st.id = e.student_id and st.school_id = e.school_id
  where e.school_id = p_school and e.class_id = v_cs.class_id
    and e.academic_year_id = v_cs.academic_year_id
    and e.status = 'enrolled' and st.status = 'active' and st.deleted_at is null;

  if v_sheet.id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', mk.id,
      'assessmentId', mk.assessment_id,
      'studentId', mk.student_id,
      'score', mk.score,
      'scoreDisplay', case when mk.score is null then null else app.score_display(mk.score) end,
      'status', mk.status,
      'reason', mk.reason,
      'version', mk.version,
      'enteredBy', mk.entered_by,
      'enteredByName', p.full_name,
      'updatedAt', mk.updated_at
    )), '[]'::jsonb)
    into v_marks
    from public.marks mk
    left join public.profiles p on p.id = mk.entered_by
    where mk.school_id = p_school and mk.sheet_id = v_sheet.id;

    select coalesce(jsonb_agg(jsonb_build_object(
      'id', ev.id,
      'action', ev.action,
      'actorName', p.full_name,
      'comment', ev.comment,
      'createdAt', ev.created_at
    ) order by ev.created_at desc), '[]'::jsonb)
    into v_events
    from public.mark_sheet_events ev
    left join public.profiles p on p.id = ev.actor_id
    where ev.school_id = p_school and ev.sheet_id = v_sheet.id;
  else
    v_marks := '[]'::jsonb;
    v_events := '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'grade', b.grade,
    'remark', b.remark,
    'from', lower(b.score_range)::numeric,
    'to', upper(b.score_range)::numeric
  ) order by lower(b.score_range) desc), '[]'::jsonb)
  into v_bands
  from public.grading_bands b where b.scheme_id = v_scheme_id and b.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'studentId', sr.student_id,
    'remark', sr.remark,
    'updatedAt', sr.updated_at
  )), '[]'::jsonb)
  into v_remarks
  from public.subject_remarks sr
  where sr.school_id = p_school and sr.class_subject_id = p_class_subject and sr.term_id = v_term_id;

  return jsonb_build_object(
    'termId', v_term_id,
    'termLocked', v_term_locked,
    'classId', v_cs.class_id,
    'className', v_cs.class_name,
    'classSubjectId', v_cs.id,
    'subjectName', v_cs.subject_name,
    'subjectCode', v_cs.subject_code,
    'canEdit', (app.teaches_class_subject(p_school, p_class_subject)
                and not v_term_locked
                and coalesce(v_sheet.status, 'draft') in ('draft', 'returned')),
    'sheet', case when v_sheet.id is null then null else jsonb_build_object(
      'id', v_sheet.id,
      'status', v_sheet.status,
      'submittedBy', v_sheet.submitted_by,
      'submittedAt', v_sheet.submitted_at,
      'classReviewedBy', v_sheet.class_reviewed_by,
      'classReviewedAt', v_sheet.class_reviewed_at,
      'classReviewComment', v_sheet.class_review_comment,
      'reviewedBy', v_sheet.reviewed_by,
      'reviewedAt', v_sheet.reviewed_at,
      'reviewComment', v_sheet.review_comment,
      'updatedAt', v_sheet.updated_at
    ) end,
    'assessments', v_assessments,
    'students', v_students,
    'marks', v_marks,
    'gradingBands', v_bands,
    'subjectRemarks', v_remarks,
    'events', v_events
  );
end $$;

-- 4.5 Validated, concurrency-safe Marks Save (preserves exact numeric(48,30); checks 0..max_score)
create or replace function public.teacher_save_marks(
  p_sheet uuid,
  p_rows jsonb,
  p_expected_updated_at timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sheet public.mark_sheets%rowtype;
  v_term_locked boolean := false;
  v_uid uuid := (select auth.uid());
  v_bad record;
  v_new_updated_at timestamptz;
  v_count int := 0;
begin
  select * into v_sheet from public.mark_sheets where id = p_sheet for update;
  if v_sheet.id is null then
    raise exception 'sheet not found' using errcode = 'P0002';
  end if;

  if not app.has_permission(v_sheet.school_id, 'marks.enter')
     or not app.teaches_class_subject(v_sheet.school_id, v_sheet.class_subject_id) then
    raise exception 'not assigned or missing permission: marks.enter' using errcode = '42501';
  end if;

  select (t.locked_at is not null or t.status = 'locked') into v_term_locked
  from public.terms t where t.id = v_sheet.term_id;
  if coalesce(v_term_locked, false) then
    raise exception 'term is locked and marks cannot be edited' using errcode = 'P0001';
  end if;

  if v_sheet.status not in ('draft', 'returned') then
    raise exception 'sheet is locked in status %; request a correction or wait for return', v_sheet.status using errcode = 'P0001';
  end if;

  if p_expected_updated_at is not null and date_trunc('milliseconds', v_sheet.updated_at) > date_trunc('milliseconds', p_expected_updated_at) then
    raise exception 'concurrent edit detected: newer marks were saved by another session' using errcode = '40001';
  end if;

  -- Validate every row before saving anything
  for v_bad in
    select
      (r->>'assessment_id')::uuid as assessment_id,
      (r->>'student_id')::uuid as student_id,
      nullif(trim(coalesce(r->>'score', '')), '')::numeric as score_val,
      coalesce(nullif(r->>'status', ''), 'entered') as status_val,
      a.max_score,
      a.id as found_assessment,
      e.id as found_enrolment
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
    left join public.assessments a
      on a.id = (r->>'assessment_id')::uuid
      and a.school_id = v_sheet.school_id
      and a.class_subject_id = v_sheet.class_subject_id
      and a.term_id = v_sheet.term_id
    left join public.class_subjects cs on cs.id = v_sheet.class_subject_id
    left join public.student_enrolments e
      on e.student_id = (r->>'student_id')::uuid
      and e.school_id = v_sheet.school_id
      and e.class_id = cs.class_id
      and e.academic_year_id = cs.academic_year_id
      and e.status = 'enrolled'
  loop
    if v_bad.found_assessment is null then
      raise exception 'assessment does not belong to this mark sheet' using errcode = '22023';
    end if;
    if v_bad.found_enrolment is null then
      raise exception 'student is not actively enrolled in this class' using errcode = '22023';
    end if;
    if v_bad.status_val not in ('entered','absent_approved','absent_unapproved','makeup_pending','not_assessed') then
      raise exception 'invalid mark status %', v_bad.status_val using errcode = '22023';
    end if;
    if v_bad.status_val = 'entered' then
      if v_bad.score_val is null or v_bad.score_val < 0 or v_bad.score_val > v_bad.max_score then
        raise exception 'score must be between 0 and %', v_bad.max_score using errcode = '22023';
      end if;
    elsif v_bad.score_val is not null then
      raise exception 'non-entered mark status cannot have a numeric score' using errcode = '22023';
    end if;
  end loop;

  -- Empty cells (blank score AND blank status) delete any prior draft mark so blank stays blank (never 0)
  delete from public.marks m
  using jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  where m.school_id = v_sheet.school_id
    and m.sheet_id = p_sheet
    and m.assessment_id = (r->>'assessment_id')::uuid
    and m.student_id = (r->>'student_id')::uuid
    and coalesce(nullif(r->>'status', ''), 'entered') = 'entered'
    and nullif(trim(coalesce(r->>'score', '')), '') is null
    and coalesce((r->>'clear')::boolean, false) = true;

  insert into public.marks (school_id, sheet_id, assessment_id, student_id, score, status, reason, entered_by)
  select
    v_sheet.school_id,
    p_sheet,
    (r->>'assessment_id')::uuid,
    (r->>'student_id')::uuid,
    case
      when coalesce(nullif(r->>'status', ''), 'entered') = 'entered'
        then nullif(trim(coalesce(r->>'score', '')), '')::numeric(48,30)
      else null
    end,
    coalesce(nullif(r->>'status', ''), 'entered'),
    nullif(trim(coalesce(r->>'reason', '')), ''),
    v_uid
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  where not (coalesce((r->>'clear')::boolean, false) = true)
  on conflict (school_id, assessment_id, student_id) do update set
    sheet_id = excluded.sheet_id,
    score = excluded.score,
    status = excluded.status,
    reason = excluded.reason,
    entered_by = v_uid,
    version = public.marks.version + 1,
    updated_at = now();

  get diagnostics v_count = row_count;

  update public.mark_sheets
  set updated_at = now()
  where id = p_sheet
  returning updated_at into v_new_updated_at;

  insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id, comment)
  values (v_sheet.school_id, p_sheet, 'saved', v_uid, v_count::text || ' cell(s) updated');

  perform app.audit_event(v_sheet.school_id, 'marks.saved', 'mark_sheets', p_sheet::text,
    null, jsonb_build_object('rows', v_count));

  return jsonb_build_object('sheetId', p_sheet, 'savedCount', v_count, 'updatedAt', v_new_updated_at);
end $$;

-- 4.6 Submit Mark Sheet (blocks blanks; allows absent/exempt)
create or replace function public.teacher_submit_mark_sheet(p_sheet uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sheet public.mark_sheets%rowtype;
  v_missing int := 0;
  v_uid uuid := (select auth.uid());
begin
  select * into v_sheet from public.mark_sheets where id = p_sheet for update;
  if v_sheet.id is null then
    raise exception 'sheet not found' using errcode = 'P0002';
  end if;
  if not app.has_permission(v_sheet.school_id, 'marks.submit')
     or not app.teaches_class_subject(v_sheet.school_id, v_sheet.class_subject_id) then
    raise exception 'not assigned or missing permission: marks.submit' using errcode = '42501';
  end if;
  if v_sheet.status not in ('draft', 'returned') then
    raise exception 'sheet cannot be submitted from status %', v_sheet.status using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.assessments a
    where a.school_id = v_sheet.school_id and a.class_subject_id = v_sheet.class_subject_id and a.term_id = v_sheet.term_id
  ) then
    raise exception 'no assessments defined for this subject and term' using errcode = 'P0001';
  end if;

  select count(*)::int into v_missing
  from public.assessments a
  join public.class_subjects cs on cs.id = a.class_subject_id
  join public.student_enrolments e on e.class_id = cs.class_id
    and e.academic_year_id = cs.academic_year_id and e.school_id = cs.school_id and e.status = 'enrolled'
  join public.students st on st.id = e.student_id and st.school_id = e.school_id and st.status = 'active' and st.deleted_at is null
  left join public.marks m on m.assessment_id = a.id and m.student_id = e.student_id and m.sheet_id = p_sheet
  where a.school_id = v_sheet.school_id and a.class_subject_id = v_sheet.class_subject_id and a.term_id = v_sheet.term_id
    and m.id is null;

  if v_missing > 0 then
    raise exception 'cannot submit: % blank cell(s) remain (mark every student with a score or absent/exempt status)', v_missing using errcode = 'P0001';
  end if;

  update public.mark_sheets
  set status = 'submitted',
      submitted_by = v_uid,
      submitted_at = now(),
      class_reviewed_by = null,
      class_reviewed_at = null,
      class_review_comment = null,
      updated_at = now()
  where id = p_sheet;

  insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id)
  values (v_sheet.school_id, p_sheet, 'submitted', v_uid);

  perform app.audit_event(v_sheet.school_id, 'marks.submitted', 'mark_sheets', p_sheet::text);

  return jsonb_build_object('sheetId', p_sheet, 'status', 'submitted');
end $$;

-- 4.7 Class Teacher Review / Return Before Final Approval (enforces reviewer != submitter)
create or replace function public.teacher_class_review_sheet(
  p_sheet uuid,
  p_decision text,
  p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sheet public.mark_sheets%rowtype;
  v_class_id uuid;
  v_uid uuid := (select auth.uid());
begin
  if p_decision not in ('reviewed', 'returned') then
    raise exception 'decision must be reviewed or returned' using errcode = '22023';
  end if;

  select ms.*, cs.class_id into v_sheet
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
  where ms.id = p_sheet for update of ms;

  if v_sheet.id is null then
    raise exception 'mark sheet not found' using errcode = 'P0002';
  end if;

  select cs.class_id into v_class_id from public.class_subjects cs where cs.id = v_sheet.class_subject_id;

  if not (app.is_class_teacher(v_sheet.school_id, v_class_id)
          and (app.has_permission(v_sheet.school_id, 'marks.review.class') or app.has_permission(v_sheet.school_id, 'marks.review'))) then
    raise exception 'only the assigned class teacher can review marks for this class' using errcode = '42501';
  end if;

  if v_sheet.status <> 'submitted' then
    raise exception 'only submitted sheets can be reviewed at class level' using errcode = 'P0001';
  end if;

  if v_sheet.submitted_by = v_uid then
    raise exception 'separation of duties: you cannot review marks you submitted' using errcode = '42501';
  end if;

  if p_decision = 'returned' and length(trim(coalesce(p_comment, ''))) < 3 then
    raise exception 'a comment explaining what to fix is required when returning marks' using errcode = '22023';
  end if;

  if p_decision = 'reviewed' then
    update public.mark_sheets
    set class_reviewed_by = v_uid,
        class_reviewed_at = now(),
        class_review_comment = nullif(trim(coalesce(p_comment, '')), ''),
        updated_at = now()
    where id = p_sheet;

    insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id, comment)
    values (v_sheet.school_id, p_sheet, 'class_reviewed', v_uid, p_comment);
  else
    update public.mark_sheets
    set status = 'returned',
        reviewed_by = v_uid,
        reviewed_at = now(),
        review_comment = trim(p_comment),
        updated_at = now()
    where id = p_sheet;

    insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id, comment)
    values (v_sheet.school_id, p_sheet, 'returned', v_uid, trim(p_comment));

    if v_sheet.submitted_by is not null then
      insert into public.notifications (school_id, user_id, type, title, body, data)
      values (
        v_sheet.school_id,
        v_sheet.submitted_by,
        'marks.returned',
        'Mark sheet returned by class teacher',
        trim(p_comment),
        jsonb_build_object('sheet_id', p_sheet)
      );
    end if;
  end if;

  perform app.audit_event(v_sheet.school_id, 'marks.class_' || p_decision, 'mark_sheets', p_sheet::text,
    null, jsonb_build_object('comment', p_comment));

  return jsonb_build_object('sheetId', p_sheet, 'decision', p_decision);
end $$;

-- 4.8 Mark Correction Request (original mark stays intact; optional script photo attachment)
create or replace function public.teacher_request_mark_correction(
  p_mark uuid,
  p_new_score numeric,
  p_new_status text,
  p_reason text,
  p_evidence_path text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_mark public.marks%rowtype;
  v_sheet public.mark_sheets%rowtype;
  v_max numeric;
  v_id uuid;
begin
  select * into v_mark from public.marks where id = p_mark;
  if v_mark.id is null then
    raise exception 'mark record not found' using errcode = 'P0002';
  end if;

  select * into v_sheet from public.mark_sheets where id = v_mark.sheet_id;
  if not app.has_permission(v_mark.school_id, 'marks.correction.request')
     or not app.teaches_class_subject(v_mark.school_id, v_sheet.class_subject_id) then
    raise exception 'not assigned or missing permission: marks.correction.request' using errcode = '42501';
  end if;

  if v_sheet.status <> 'approved' then
    raise exception 'sheet is not approved yet (edit the draft or returned sheet directly)' using errcode = 'P0001';
  end if;

  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'correction reason (at least 5 characters) is required' using errcode = '22023';
  end if;

  if p_new_status not in ('entered','absent_approved','absent_unapproved','makeup_pending','not_assessed') then
    raise exception 'invalid target status %', p_new_status using errcode = '22023';
  end if;

  select max_score into v_max from public.assessments where id = v_mark.assessment_id;
  if p_new_status = 'entered' then
    if p_new_score is null or p_new_score < 0 or p_new_score > v_max then
      raise exception 'corrected score must be between 0 and %', v_max using errcode = '22023';
    end if;
  elsif p_new_score is not null then
    raise exception 'non-entered status cannot include a numeric score' using errcode = '22023';
  end if;

  insert into public.mark_corrections (
    school_id, mark_id, old_score, old_status, new_score, new_status,
    reason, evidence_path, requested_by, status
  ) values (
    v_mark.school_id, v_mark.id, v_mark.score, v_mark.status,
    case when p_new_status = 'entered' then p_new_score else null end,
    p_new_status, trim(p_reason), nullif(trim(coalesce(p_evidence_path, '')), ''),
    (select auth.uid()), 'pending'
  ) returning id into v_id;

  perform app.audit_event(v_mark.school_id, 'marks.correction_requested', 'mark_corrections', v_id::text);
  return v_id;
end $$;

-- 4.9 Subject & Class Remarks
create or replace function public.teacher_save_subject_remark(
  p_school uuid,
  p_class_subject uuid,
  p_term uuid,
  p_student uuid,
  p_remark text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (app.teaches_class_subject(p_school, p_class_subject)
          and (app.has_permission(p_school, 'remarks.subject') or app.has_permission(p_school, 'marks.enter'))) then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;

  insert into public.subject_remarks (school_id, term_id, class_subject_id, student_id, remark, updated_by)
  values (p_school, p_term, p_class_subject, p_student, trim(coalesce(p_remark, '')), (select auth.uid()))
  on conflict (school_id, term_id, class_subject_id, student_id) do update set
    remark = excluded.remark,
    updated_by = excluded.updated_by,
    updated_at = now();
end $$;

create or replace function public.teacher_save_class_remark(
  p_school uuid,
  p_term uuid,
  p_student uuid,
  p_remark text,
  p_conduct text default null,
  p_attitude text default null,
  p_interest text default null,
  p_attendance_comment text default null,
  p_promotion text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_class_id uuid;
begin
  select e.class_id into v_class_id
  from public.student_enrolments e
  join public.terms t on t.id = p_term and t.school_id = e.school_id
  where e.school_id = p_school and e.student_id = p_student
    and e.academic_year_id = t.academic_year_id and e.status = 'enrolled'
  limit 1;

  if v_class_id is null or not app.is_class_teacher(p_school, v_class_id) then
    raise exception 'only the assigned class teacher can enter form remarks for this student' using errcode = '42501';
  end if;
  if not (app.has_permission(p_school, 'remarks.class') or app.has_permission(p_school, 'results.view')) then
    raise exception 'missing permission: remarks.class' using errcode = '42501';
  end if;

  insert into public.student_term_remarks (
    school_id, term_id, student_id, class_id, class_teacher_remark,
    conduct_rating, attitude_rating, interest_note, attendance_comment,
    promotion_recommendation, updated_by
  ) values (
    p_school, p_term, p_student, v_class_id, trim(coalesce(p_remark, '')),
    nullif(trim(coalesce(p_conduct, '')), ''),
    nullif(trim(coalesce(p_attitude, '')), ''),
    nullif(trim(coalesce(p_interest, '')), ''),
    nullif(trim(coalesce(p_attendance_comment, '')), ''),
    nullif(trim(coalesce(p_promotion, '')), ''),
    (select auth.uid())
  )
  on conflict (school_id, term_id, student_id) do update set
    class_teacher_remark = excluded.class_teacher_remark,
    conduct_rating = excluded.conduct_rating,
    attitude_rating = excluded.attitude_rating,
    interest_note = excluded.interest_note,
    attendance_comment = excluded.attendance_comment,
    promotion_recommendation = excluded.promotion_recommendation,
    updated_by = excluded.updated_by,
    updated_at = now();
end $$;

-- 4.10 Attendance (Daily Register for Class Teacher, Period Register optional, Window enforcement)
create or replace function public.teacher_attendance_data(
  p_school uuid,
  p_class uuid,
  p_date date default current_date,
  p_term uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_is_ct boolean := app.is_class_teacher(p_school, p_class);
  v_term_id uuid := coalesce(p_term, app.current_term_id(p_school));
  v_window_days int := 0;
  v_can_edit_date boolean := false;
  v_year_id uuid;
  v_rows jsonb;
  v_weekly jsonb;
begin
  if not (app.teacher_teaches_class(p_school, p_class) or app.has_permission(p_school, 'attendance.view')) then
    raise exception 'not assigned to this class' using errcode = '42501';
  end if;

  select coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'attendance'->>'correctionWindowDays')::int, 0)
  into v_window_days
  from public.schools s left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  v_can_edit_date := v_is_ct and p_date <= current_date and (current_date - p_date) <= greatest(0, v_window_days);

  select id into v_year_id from public.academic_years
  where school_id = p_school and is_current = true order by starts_on desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'studentId', st.id,
    'admissionNo', st.admission_no,
    'firstName', st.first_name,
    'lastName', st.last_name,
    'attendanceId', ar.id,
    'status', ar.status,
    'reason', ar.reason,
    'recordedAt', ar.created_at
  ) order by st.last_name, st.first_name), '[]'::jsonb)
  into v_rows
  from public.student_enrolments e
  join public.students st on st.id = e.student_id and st.school_id = e.school_id
  left join public.attendance_records ar on ar.school_id = p_school and ar.class_id = p_class and ar.student_id = st.id and ar.date = p_date
  where e.school_id = p_school and e.class_id = p_class
    and (v_year_id is null or e.academic_year_id = v_year_id)
    and e.status = 'enrolled' and st.status = 'active' and st.deleted_at is null;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', w.dt,
    'present', w.present_cnt,
    'late', w.late_cnt,
    'absent', w.absent_cnt,
    'excused', w.excused_cnt
  ) order by w.dt desc), '[]'::jsonb)
  into v_weekly
  from (
    select
      d::date as dt,
      count(*) filter (where ar.status = 'present')::int as present_cnt,
      count(*) filter (where ar.status = 'late')::int as late_cnt,
      count(*) filter (where ar.status = 'absent')::int as absent_cnt,
      count(*) filter (where ar.status = 'excused')::int as excused_cnt
    from generate_series(current_date - 6, current_date, interval '1 day') d
    left join public.attendance_records ar on ar.school_id = p_school and ar.class_id = p_class and ar.date = d::date
    group by d
  ) w;

  return jsonb_build_object(
    'classId', p_class,
    'date', p_date,
    'termId', v_term_id,
    'isClassTeacher', v_is_ct,
    'correctionWindowDays', v_window_days,
    'canEditDate', v_can_edit_date,
    'rows', v_rows,
    'weeklySummary', v_weekly
  );
end $$;

create or replace function public.teacher_record_attendance(
  p_school uuid,
  p_class uuid,
  p_date date,
  p_rows jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_window_days int := 0;
  v_uid uuid := (select auth.uid());
  v_count int := 0;
begin
  if not app.has_permission(p_school, 'attendance.take') or not app.is_class_teacher(p_school, p_class) then
    raise exception 'only the assigned class teacher can mark the daily register' using errcode = '42501';
  end if;
  if p_date > current_date then
    raise exception 'cannot record attendance for a future date' using errcode = '22023';
  end if;

  select coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'attendance'->>'correctionWindowDays')::int, 0)
  into v_window_days
  from public.schools s left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  if (current_date - p_date) > greatest(0, v_window_days) and not app.has_permission(p_school, 'attendance.correct') then
    raise exception 'date is outside the teacher correction window (% day(s)); submit an attendance correction request', v_window_days using errcode = 'P0001';
  end if;

  insert into public.attendance_records (school_id, class_id, student_id, date, status, reason, recorded_by)
  select
    p_school,
    p_class,
    (r->>'student_id')::uuid,
    p_date,
    coalesce(r->>'status', 'present'),
    nullif(trim(coalesce(r->>'reason', '')), ''),
    v_uid
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  join public.student_enrolments e on e.school_id = p_school and e.class_id = p_class and e.student_id = (r->>'student_id')::uuid and e.status = 'enrolled'
  join public.students st on st.id = e.student_id and st.school_id = e.school_id and st.status = 'active' and st.deleted_at is null
  on conflict (school_id, student_id, date) do update set
    status = excluded.status,
    reason = excluded.reason,
    recorded_by = v_uid;

  get diagnostics v_count = row_count;
  perform app.audit_event(p_school, 'attendance.recorded', 'attendance_records', p_class::text, null,
    jsonb_build_object('date', p_date, 'count', v_count));

  return jsonb_build_object('recordedCount', v_count, 'date', p_date);
end $$;

create or replace function public.teacher_record_period_attendance(
  p_school uuid,
  p_class_subject uuid,
  p_date date,
  p_period text,
  p_rows jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cs public.class_subjects%rowtype;
  v_term_id uuid := app.current_term_id(p_school);
  v_uid uuid := (select auth.uid());
  v_count int := 0;
begin
  select * into v_cs from public.class_subjects where id = p_class_subject and school_id = p_school;
  if v_cs.id is null then
    raise exception 'class subject not found' using errcode = 'P0002';
  end if;
  if not app.teaches_class_subject(p_school, p_class_subject)
     or not (app.has_permission(p_school, 'attendance.take.period') or app.has_permission(p_school, 'attendance.take')) then
    raise exception 'not assigned to this lesson' using errcode = '42501';
  end if;
  if p_date > current_date then
    raise exception 'cannot mark period attendance in the future' using errcode = '22023';
  end if;

  insert into public.period_attendance_records (
    school_id, class_subject_id, term_id, student_id, lesson_date, period_label, status, reason, recorded_by
  )
  select
    p_school, p_class_subject, v_term_id, (r->>'student_id')::uuid, p_date,
    coalesce(nullif(trim(p_period), ''), 'Period 1'),
    coalesce(r->>'status', 'present'),
    nullif(trim(coalesce(r->>'reason', '')), ''),
    v_uid
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
  join public.student_enrolments e on e.school_id = p_school and e.class_id = v_cs.class_id and e.student_id = (r->>'student_id')::uuid and e.status = 'enrolled'
  on conflict (school_id, class_subject_id, student_id, lesson_date, period_label) do update set
    status = excluded.status,
    reason = excluded.reason,
    recorded_by = v_uid,
    updated_at = now();

  get diagnostics v_count = row_count;
  return jsonb_build_object('recordedCount', v_count, 'date', p_date);
end $$;

create or replace function public.teacher_request_attendance_correction(
  p_school uuid,
  p_attendance_id uuid,
  p_new_status text,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rec public.attendance_records%rowtype;
  v_id uuid;
begin
  select * into v_rec from public.attendance_records where id = p_attendance_id and school_id = p_school;
  if v_rec.id is null then
    raise exception 'attendance record not found' using errcode = 'P0002';
  end if;
  if not app.is_class_teacher(p_school, v_rec.class_id)
     or not (app.has_permission(p_school, 'attendance.corrections.request') or app.has_permission(p_school, 'attendance.take')) then
    raise exception 'not authorized for this class' using errcode = '42501';
  end if;
  if p_new_status not in ('present','absent','late','excused') then
    raise exception 'invalid status %', p_new_status using errcode = '22023';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason must be at least 5 characters' using errcode = '22023';
  end if;

  insert into public.attendance_corrections (
    school_id, attendance_record_id, student_id, old_status, new_status, reason, requested_by, status
  ) values (
    p_school, v_rec.id, v_rec.student_id, v_rec.status, p_new_status, trim(p_reason), (select auth.uid()), 'pending'
  ) returning id into v_id;

  perform app.audit_event(p_school, 'attendance.correction_requested', 'attendance_corrections', v_id::text);
  return v_id;
end $$;

-- 4.11 Class Teacher Overview, Remarks & Report Card Preview
create or replace function public.teacher_class_overview(
  p_school uuid,
  p_class uuid,
  p_term uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_term_id uuid := coalesce(p_term, app.current_term_id(p_school));
  v_subjects jsonb;
  v_students jsonb;
begin
  if not app.is_class_teacher(p_school, p_class) then
    raise exception 'only the assigned class teacher can inspect whole-class overview' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'classSubjectId', cs.id,
    'subjectName', su.name,
    'subjectCode', su.code,
    'teacherName', p.full_name,
    'sheetId', ms.id,
    'status', coalesce(ms.status, 'not_started'),
    'submittedBy', ms.submitted_by,
    'submittedAt', ms.submitted_at,
    'classReviewedAt', ms.class_reviewed_at,
    'reviewedAt', ms.reviewed_at,
    'canClassReview', (ms.status = 'submitted' and ms.submitted_by is distinct from (select auth.uid()))
  ) order by su.name), '[]'::jsonb)
  into v_subjects
  from public.class_subjects cs
  join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
  left join public.teaching_assignments ta on ta.school_id = cs.school_id
    and ta.class_id = cs.class_id and ta.subject_id = cs.subject_id and ta.academic_year_id = cs.academic_year_id
  left join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
  left join public.profiles p on p.id = m.user_id
  left join public.mark_sheets ms on ms.school_id = cs.school_id and ms.class_subject_id = cs.id and ms.term_id = v_term_id
  where cs.school_id = p_school and cs.class_id = p_class;

  select coalesce(jsonb_agg(jsonb_build_object(
    'studentId', st.id,
    'admissionNo', st.admission_no,
    'fullName', st.first_name || ' ' || st.last_name,
    'termAverageDisplay', case when tr.average is null then null else app.score_display(tr.average) end,
    'subjectsCounted', coalesce(tr.subjects_counted, 0),
    'classRank', case when app.ranking_released(p_school, v_term_id, p_class) then tr.class_rank else null end,
    'classTeacherRemark', r.class_teacher_remark,
    'conductRating', r.conduct_rating,
    'attitudeRating', r.attitude_rating,
    'interestNote', r.interest_note,
    'attendanceComment', r.attendance_comment,
    'promotionRecommendation', r.promotion_recommendation
  ) order by st.last_name, st.first_name), '[]'::jsonb)
  into v_students
  from public.student_enrolments e
  join public.students st on st.id = e.student_id and st.school_id = e.school_id
  left join public.term_results tr on tr.school_id = p_school and tr.term_id = v_term_id and tr.student_id = st.id and tr.superseded_at is null
  left join public.student_term_remarks r on r.school_id = p_school and r.term_id = v_term_id and r.student_id = st.id
  where e.school_id = p_school and e.class_id = p_class and e.status = 'enrolled' and st.status = 'active' and st.deleted_at is null;

  return jsonb_build_object('termId', v_term_id, 'classId', p_class, 'subjects', v_subjects, 'students', v_students);
end $$;

create or replace function public.teacher_report_card_preview(
  p_school uuid,
  p_class uuid,
  p_term uuid default null,
  p_student uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_term_id uuid := coalesce(p_term, app.current_term_id(p_school));
  v_term record;
  v_cards jsonb;
begin
  if not (app.is_class_teacher(p_school, p_class) or app.has_permission(p_school, 'reportcards.preview')) then
    raise exception 'only the assigned class teacher can preview class report cards' using errcode = '42501';
  end if;

  select * into v_term from public.terms where id = v_term_id and school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'studentId', st.id,
    'admissionNo', st.admission_no,
    'fullName', st.first_name || ' ' || st.last_name,
    'className', c.name,
    'termName', v_term.name,
    'nextTermBeginsOn', v_term.next_term_begins_on,
    'averageDisplay', case when tr.average is null then null else app.score_display(tr.average) end,
    'classRank', case when app.ranking_released(p_school, v_term_id, p_class) then tr.class_rank else null end,
    'rankingReleased', app.ranking_released(p_school, v_term_id, p_class),
    'reportStatus', coalesce(rc.status, 'draft'),
    'referenceCode', rc.reference_code,
    'attendance', jsonb_build_object(
      'present', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.student_id = st.id and ar.date between v_term.starts_on and v_term.ends_on and ar.status = 'present'),
      'late', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.student_id = st.id and ar.date between v_term.starts_on and v_term.ends_on and ar.status = 'late'),
      'absent', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.student_id = st.id and ar.date between v_term.starts_on and v_term.ends_on and ar.status = 'absent'),
      'excused', (select count(*)::int from public.attendance_records ar where ar.school_id = p_school and ar.student_id = st.id and ar.date between v_term.starts_on and v_term.ends_on and ar.status = 'excused')
    ),
    'remarks', jsonb_build_object(
      'classTeacherRemark', r.class_teacher_remark,
      'conductRating', r.conduct_rating,
      'attitudeRating', r.attitude_rating,
      'interestNote', r.interest_note,
      'promotionRecommendation', r.promotion_recommendation
    ),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'subjectName', su.name,
        'finalScoreDisplay', case when sr.final_score is null then null else app.score_display(sr.final_score) end,
        'grade', sr.grade,
        'subjectRank', case when app.ranking_released(p_school, v_term_id, p_class) then sr.subject_rank else null end,
        'subjectRemark', subr.remark
      ) order by su.name)
      from public.class_subjects cs
      join public.subjects su on su.id = cs.subject_id and su.school_id = cs.school_id
      left join public.subject_results sr on sr.school_id = p_school and sr.term_id = v_term_id and sr.student_id = st.id and sr.class_subject_id = cs.id and sr.superseded_at is null
      left join public.subject_remarks subr on subr.school_id = p_school and subr.term_id = v_term_id and subr.student_id = st.id and subr.class_subject_id = cs.id
      where cs.school_id = p_school and cs.class_id = p_class
    ), '[]'::jsonb),
    'blockers', (
      select jsonb_agg(b) from (
        select 'Missing class teacher remark' as b where nullif(trim(coalesce(r.class_teacher_remark, '')), '') is null
        union all
        select 'Term results not computed yet' as b where tr.id is null
        union all
        select 'Unapproved subject marks in class' as b where exists (
          select 1 from public.class_subjects cs
          left join public.mark_sheets ms on ms.class_subject_id = cs.id and ms.term_id = v_term_id and ms.school_id = cs.school_id
          where cs.school_id = p_school and cs.class_id = p_class and coalesce(ms.status, 'draft') <> 'approved'
        )
      ) blk
    )
  ) order by st.last_name, st.first_name), '[]'::jsonb)
  into v_cards
  from public.student_enrolments e
  join public.students st on st.id = e.student_id and st.school_id = e.school_id
  join public.classes c on c.id = e.class_id and c.school_id = e.school_id
  left join public.term_results tr on tr.school_id = p_school and tr.term_id = v_term_id and tr.student_id = st.id and tr.superseded_at is null
  left join public.student_term_remarks r on r.school_id = p_school and r.term_id = v_term_id and r.student_id = st.id
  left join public.report_cards rc on rc.school_id = p_school and rc.term_id = v_term_id and rc.student_id = st.id and rc.status <> 'superseded'
  where e.school_id = p_school and e.class_id = p_class and e.status = 'enrolled'
    and st.status = 'active' and st.deleted_at is null
    and (p_student is null or st.id = p_student);

  return jsonb_build_object('termId', v_term_id, 'classId', p_class, 'cards', v_cards);
end $$;

-- 4.12 Subject & Class Performance Analytics (scoped to teacher's subjects/classes; provisional when unapproved)
create or replace function public.teacher_performance_stats(
  p_school uuid,
  p_class_subject uuid,
  p_term uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_term_id uuid := coalesce(p_term, app.current_term_id(p_school));
  v_sheet_status text;
  v_can_positions boolean := false;
  v_summary jsonb;
  v_assessments jsonb;
  v_students jsonb;
begin
  if not app.teaches_class_subject(p_school, p_class_subject)
     and not app.has_permission(p_school, 'results.view') then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;

  select coalesce(status, 'draft') into v_sheet_status
  from public.mark_sheets
  where school_id = p_school and class_subject_id = p_class_subject and term_id = v_term_id;

  select app.has_permission(p_school, 'performance.positions.view')
    or coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'teacher'->>'teacherSeePositions')::boolean, false)
  into v_can_positions
  from public.schools s left join public.school_settings ss on ss.school_id = s.id
  where s.id = p_school;

  with calc as (
    select
      e.student_id,
      st.admission_no,
      st.first_name || ' ' || st.last_name as full_name,
      sum(case when m.status = 'entered' then (m.score / a.max_score) * a.weight else 0 end) as total_score,
      count(*) filter (where m.status = 'entered') as entered_assessments,
      bool_or(m.status = 'makeup_pending') as has_makeup
    from public.class_subjects cs
    join public.student_enrolments e on e.school_id = cs.school_id and e.class_id = cs.class_id and e.academic_year_id = cs.academic_year_id and e.status = 'enrolled'
    join public.students st on st.id = e.student_id and st.school_id = e.school_id and st.status = 'active' and st.deleted_at is null
    left join public.assessments a on a.school_id = cs.school_id and a.class_subject_id = cs.id and a.term_id = v_term_id
    left join public.marks m on m.school_id = cs.school_id and m.assessment_id = a.id and m.student_id = st.id
    where cs.id = p_class_subject and cs.school_id = p_school
    group by e.student_id, st.admission_no, st.first_name, st.last_name
  ),
  ranked as (
    select *,
      case when entered_assessments > 0 and not has_makeup then rank() over (order by total_score desc) else null end as pos
    from calc
  )
  select
    jsonb_build_object(
      'provisional', coalesce(v_sheet_status, 'draft') <> 'approved',
      'sheetStatus', coalesce(v_sheet_status, 'not_started'),
      'studentCount', count(*)::int,
      'scoredCount', count(*) filter (where entered_assessments > 0 and not has_makeup)::int,
      'meanDisplay', coalesce(app.score_display(avg(total_score) filter (where entered_assessments > 0 and not has_makeup)), '0.00'),
      'highestDisplay', coalesce(app.score_display(max(total_score) filter (where entered_assessments > 0 and not has_makeup)), '0.00'),
      'lowestDisplay', coalesce(app.score_display(min(total_score) filter (where entered_assessments > 0 and not has_makeup)), '0.00'),
      'passRatePct', coalesce(round(100.0 * count(*) filter (where entered_assessments > 0 and not has_makeup and total_score >= 50) / nullif(count(*) filter (where entered_assessments > 0 and not has_makeup), 0), 1), 0)
    ),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'studentId', r.student_id,
        'admissionNo', r.admission_no,
        'fullName', r.full_name,
        'totalDisplay', case when r.entered_assessments > 0 and not r.has_makeup then app.score_display(r.total_score) else null end,
        'position', case when v_can_positions then r.pos else null end
      ) order by r.total_score desc, r.full_name)
      from ranked r
    ), '[]'::jsonb)
  into v_summary, v_students
  from ranked;

  select coalesce(jsonb_agg(jsonb_build_object(
    'assessmentId', s.id,
    'name', s.name,
    'maxScore', s.max_score,
    'weight', s.weight,
    'meanScoreDisplay', s.mean_display,
    'enteredCount', s.entered_cnt,
    'absentCount', s.absent_cnt,
    'exemptCount', s.exempt_cnt
  ) order by s.created_at), '[]'::jsonb)
  into v_assessments
  from (
    select
      a.id,
      a.name,
      a.max_score,
      a.weight,
      a.created_at,
      coalesce(app.score_display(avg(m.score) filter (where m.status = 'entered')), '0.00') as mean_display,
      count(m.id) filter (where m.status = 'entered')::int as entered_cnt,
      count(m.id) filter (where m.status in ('absent_approved','absent_unapproved'))::int as absent_cnt,
      count(m.id) filter (where m.status = 'not_assessed')::int as exempt_cnt
    from public.assessments a
    left join public.marks m on m.assessment_id = a.id and m.school_id = a.school_id
    where a.school_id = p_school and a.class_subject_id = p_class_subject and a.term_id = v_term_id
    group by a.id, a.name, a.max_score, a.weight, a.created_at
  ) s;

  return jsonb_build_object(
    'summary', v_summary,
    'assessments', v_assessments,
    'students', v_students
  );
end $$;

-- 4.13 Class Teacher Behaviour Notes (append-only) & Parent Meetings Log
create or replace function public.teacher_behaviour_and_meetings(
  p_school uuid,
  p_class uuid,
  p_student uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_notes jsonb;
  v_meetings jsonb;
begin
  if not app.is_class_teacher(p_school, p_class) then
    raise exception 'only the assigned class teacher can manage class behaviour & meeting logs' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sn.id,
    'studentId', sn.student_id,
    'studentName', st.first_name || ' ' || st.last_name,
    'category', sn.category,
    'incidentDate', sn.incident_date,
    'note', sn.note,
    'visibility', sn.visibility,
    'recordedByName', p.full_name,
    'createdAt', sn.created_at
  ) order by sn.incident_date desc, sn.created_at desc), '[]'::jsonb)
  into v_notes
  from public.student_notes sn
  join public.students st on st.id = sn.student_id and st.school_id = sn.school_id
  join public.student_enrolments e on e.school_id = sn.school_id and e.student_id = st.id and e.class_id = p_class and e.status = 'enrolled'
  left join public.profiles p on p.id = sn.created_by
  where sn.school_id = p_school and sn.visibility = 'staff'
    and (p_student is null or sn.student_id = p_student);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pm.id,
    'studentId', pm.student_id,
    'studentName', st.first_name || ' ' || st.last_name,
    'guardianId', pm.guardian_id,
    'guardianName', g.full_name,
    'meetingType', pm.meeting_type,
    'meetingDate', pm.meeting_date,
    'topic', pm.topic,
    'followUp', pm.follow_up,
    'recordedByName', p.full_name,
    'createdAt', pm.created_at
  ) order by pm.meeting_date desc, pm.created_at desc), '[]'::jsonb)
  into v_meetings
  from public.parent_meetings pm
  join public.students st on st.id = pm.student_id and st.school_id = pm.school_id
  left join public.guardians g on g.id = pm.guardian_id and g.school_id = pm.school_id
  left join public.profiles p on p.id = pm.recorded_by
  where pm.school_id = p_school and pm.class_id = p_class
    and (p_student is null or pm.student_id = p_student);

  return jsonb_build_object('notes', v_notes, 'meetings', v_meetings);
end $$;

create or replace function public.teacher_add_behaviour_note(
  p_school uuid,
  p_student uuid,
  p_note text,
  p_category text default 'positive',
  p_visibility text default 'staff',
  p_incident_date date default current_date
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_class_id uuid;
  v_id uuid;
begin
  select e.class_id into v_class_id
  from public.student_enrolments e
  join public.academic_years y on y.id = e.academic_year_id and y.school_id = e.school_id and y.is_current
  where e.school_id = p_school and e.student_id = p_student and e.status = 'enrolled'
  limit 1;

  if v_class_id is null or not app.is_class_teacher(p_school, v_class_id)
     or not app.has_permission(p_school, 'behaviour.record') then
    raise exception 'not authorized to record behaviour notes for this student' using errcode = '42501';
  end if;
  if p_category not in ('positive','concern','general') then
    raise exception 'invalid note category %', p_category using errcode = '22023';
  end if;
  if p_visibility not in ('staff','admin') then
    raise exception 'teacher behaviour notes visibility must be staff or admin' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'note text is required' using errcode = '22023';
  end if;

  insert into public.student_notes (school_id, student_id, note, visibility, category, incident_date, created_by)
  values (p_school, p_student, trim(p_note), p_visibility, p_category, coalesce(p_incident_date, current_date), (select auth.uid()))
  returning id into v_id;

  return v_id;
end $$;

create or replace function public.teacher_add_parent_meeting(
  p_school uuid,
  p_class uuid,
  p_student uuid,
  p_guardian uuid,
  p_meeting_type text,
  p_meeting_date date,
  p_topic text,
  p_follow_up text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
begin
  if not app.is_class_teacher(p_school, p_class) then
    raise exception 'only the assigned class teacher can log parent meetings' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.student_enrolments e
    where e.school_id = p_school and e.class_id = p_class and e.student_id = p_student and e.status = 'enrolled'
  ) then
    raise exception 'student is not enrolled in this class' using errcode = '22023';
  end if;
  if p_guardian is not null and not exists (
    select 1 from public.student_guardians sg
    where sg.school_id = p_school and sg.student_id = p_student and sg.guardian_id = p_guardian and sg.verification_status = 'verified'
  ) then
    raise exception 'guardian link is not verified for this student' using errcode = '42501';
  end if;

  insert into public.parent_meetings (
    school_id, class_id, student_id, guardian_id, meeting_type, meeting_date, topic, follow_up, recorded_by
  ) values (
    p_school, p_class, p_student, p_guardian, coalesce(p_meeting_type, 'call'),
    coalesce(p_meeting_date, current_date), trim(p_topic), nullif(trim(coalesce(p_follow_up, '')), ''), (select auth.uid())
  ) returning id into v_id;

  return v_id;
end $$;

-- 4.14 Scoped Teacher Inbox, Messaging, & Class Announcements
create or replace function public.teacher_comms_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership_id uuid;
  v_inbox jsonb;
  v_staff_recipients jsonb;
  v_templates jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  select id into v_membership_id from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mi.id,
    'senderType', mi.sender_type,
    'senderId', mi.sender_id,
    'subject', mi.subject,
    'body', mi.body,
    'status', mi.status,
    'studentId', mi.student_id,
    'classId', mi.class_id,
    'createdAt', mi.created_at,
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mr.id,
        'senderId', mr.sender_id,
        'senderName', p.full_name,
        'body', mr.body,
        'createdAt', mr.created_at
      ) order by mr.created_at asc)
      from public.message_replies mr
      left join public.profiles p on p.id = mr.sender_id
      where mr.message_id = mi.id and mr.school_id = mi.school_id
    ), '[]'::jsonb)
  ) order by mi.created_at desc), '[]'::jsonb)
  into v_inbox
  from public.message_inbox mi
  where mi.school_id = p_school
    and (
      mi.sender_id = v_uid
      or mi.recipient_membership_id = v_membership_id
      or mi.assigned_to = v_uid
      or (mi.class_id is not null and app.is_class_teacher(p_school, mi.class_id))
      or (mi.student_id is not null and app.teaches_student(p_school, mi.student_id))
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'membershipId', m.id,
    'userId', m.user_id,
    'fullName', p.full_name,
    'roles', (select coalesce(array_agg(r.name order by r.name), '{}')
              from public.membership_roles mr join public.roles r on r.id = mr.role_id
              where mr.membership_id = m.id)
  ) order by p.full_name), '[]'::jsonb)
  into v_staff_recipients
  from public.school_memberships m
  join public.profiles p on p.id = m.user_id
  where m.school_id = p_school and m.status = 'active' and m.user_id <> v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mt.id, 'name', mt.name, 'category', mt.category, 'subject', mt.subject, 'body', mt.body
  ) order by mt.name), '[]'::jsonb)
  into v_templates
  from public.message_templates mt where mt.school_id = p_school;

  return jsonb_build_object(
    'inbox', v_inbox,
    'staffRecipients', v_staff_recipients,
    'templates', v_templates
  );
end $$;

create or replace function public.teacher_send_message(
  p_school uuid,
  p_recipient_type text,
  p_recipient_id uuid,
  p_subject text,
  p_body text,
  p_student uuid default null,
  p_class uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_allow_subj_parents boolean := false;
  v_guardian_email text;
begin
  if length(trim(coalesce(p_body, ''))) < 2 then
    raise exception 'message body is required' using errcode = '22023';
  end if;

  if p_recipient_type = 'staff' then
    if not app.has_permission(p_school, 'messages.staff') then
      raise exception 'missing permission: messages.staff' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.school_memberships m
      where m.school_id = p_school and m.id = p_recipient_id and m.status = 'active'
    ) then
      raise exception 'recipient staff member not found in school' using errcode = 'P0002';
    end if;

    insert into public.message_inbox (
      school_id, sender_type, sender_id, recipient_membership_id, student_id, class_id, subject, body, status
    ) values (
      p_school, 'staff', v_uid, p_recipient_id, p_student, p_class, trim(coalesce(p_subject, 'Staff message')), trim(p_body), 'unread'
    ) returning id into v_id;

    return v_id;
  elsif p_recipient_type = 'parent' then
    if p_student is null then
      raise exception 'student context is required when messaging a guardian' using errcode = '22023';
    end if;
    if not app.teaches_student(p_school, p_student) then
      raise exception 'cannot message guardians outside your taught students' using errcode = '42501';
    end if;

    select coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'teacher'->>'subjectTeacherMessageParents')::boolean, false)
    into v_allow_subj_parents
    from public.schools s left join public.school_settings ss on ss.school_id = s.id where s.id = p_school;

    if not (
      (p_class is not null and app.is_class_teacher(p_school, p_class) and app.has_permission(p_school, 'messages.parents.class'))
      or (app.has_permission(p_school, 'messages.parents.assigned') or v_allow_subj_parents)
    ) then
      raise exception 'guardian messaging is restricted to assigned class teachers unless enabled' using errcode = '42501';
    end if;

    select g.email::text into v_guardian_email
    from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where sg.school_id = p_school and sg.student_id = p_student and sg.guardian_id = p_recipient_id
      and sg.verification_status = 'verified';

    if not found then
      raise exception 'guardian is not verified for this student' using errcode = '42501';
    end if;

    insert into public.message_inbox (
      school_id, sender_type, sender_id, student_id, class_id, subject, body, status
    ) values (
      p_school, 'staff', v_uid, p_student, p_class, trim(coalesce(p_subject, 'Class message')), trim(p_body), 'open'
    ) returning id into v_id;

    if nullif(trim(coalesce(v_guardian_email, '')), '') is not null then
      insert into public.outbox (school_id, channel, to_address, template_key, payload)
      values (p_school, 'email', v_guardian_email, 'guardian_message',
        jsonb_build_object('subject', trim(coalesce(p_subject, 'Class message')), 'body', trim(p_body), 'student_id', p_student));
    end if;

    perform app.audit_event(p_school, 'teacher.message_parent', 'message_inbox', v_id::text, null,
      jsonb_build_object('student_id', p_student));
    return v_id;
  else
    raise exception 'recipient_type must be staff or parent' using errcode = '22023';
  end if;
end $$;

create or replace function public.teacher_reply_message(
  p_school uuid,
  p_message_id uuid,
  p_body text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership_id uuid;
  v_mi public.message_inbox%rowtype;
  v_reply_id uuid;
begin
  select * into v_mi from public.message_inbox where id = p_message_id and school_id = p_school;
  if v_mi.id is null then
    raise exception 'message not found' using errcode = 'P0002';
  end if;

  select id into v_membership_id from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active';

  if not (
    v_mi.sender_id = v_uid
    or v_mi.recipient_membership_id = v_membership_id
    or v_mi.assigned_to = v_uid
    or (v_mi.class_id is not null and app.is_class_teacher(p_school, v_mi.class_id))
    or (v_mi.student_id is not null and app.teaches_student(p_school, v_mi.student_id))
  ) then
    raise exception 'not authorized to reply to this thread' using errcode = '42501';
  end if;

  insert into public.message_replies (school_id, message_id, sender_id, body)
  values (p_school, p_message_id, v_uid, trim(p_body))
  returning id into v_reply_id;

  update public.message_inbox set status = 'replied' where id = p_message_id and school_id = p_school;
  return v_reply_id;
end $$;

create or replace function public.teacher_send_class_notice(
  p_school uuid,
  p_class uuid,
  p_title text,
  p_body text,
  p_channels text[] default array['in_app'],
  p_scheduled_at timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_cnt int := 0;
begin
  if not app.is_class_teacher(p_school, p_class) or not app.has_permission(p_school, 'messages.parents.class') then
    raise exception 'only the assigned class teacher can send class announcements' using errcode = '42501';
  end if;

  select count(distinct g.id)::int into v_cnt
  from public.student_enrolments e
  join public.student_guardians sg on sg.school_id = e.school_id and sg.student_id = e.student_id and sg.verification_status = 'verified'
  join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
  where e.school_id = p_school and e.class_id = p_class and e.status = 'enrolled';

  insert into public.school_notices (
    school_id, audience, audience_ids, title, subject, body, channels, scheduled_at, status, recipient_count, created_by, sent_at
  ) values (
    p_school, 'parents', array[p_class], trim(p_title), trim(p_title), trim(p_body),
    coalesce(p_channels, array['in_app']), p_scheduled_at,
    case when p_scheduled_at is not null then 'scheduled' else 'sent' end,
    v_cnt, (select auth.uid()), case when p_scheduled_at is null then now() else null end
  ) returning id into v_id;

  perform app.audit_event(p_school, 'teacher.class_notice', 'school_notices', v_id::text);
  return v_id;
end $$;

-- 4.15 Teacher Self-Service (Own profile, leave requests, own payslips)
create or replace function public.teacher_self_service(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership_id uuid;
  v_profile jsonb;
  v_leaves jsonb;
begin
  select id into v_membership_id from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active';
  if v_membership_id is null then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'userId', p.id,
    'fullName', p.full_name,
    'email', p.email,
    'employeeNo', sp.employee_no,
    'department', sp.department,
    'jobTitle', sp.job_title,
    'hiredOn', sp.hired_on,
    'contractEnd', sp.contract_end,
    'status', sp.status
  ) into v_profile
  from public.profiles p
  left join public.staff_profiles sp on sp.school_id = p_school and sp.membership_id = v_membership_id
  where p.id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', lr.id,
    'startsOn', lr.starts_on,
    'endsOn', lr.ends_on,
    'reason', lr.reason,
    'status', lr.status,
    'decisionNote', lr.decision_note,
    'createdAt', lr.created_at,
    'decidedAt', lr.decided_at
  ) order by lr.created_at desc), '[]'::jsonb)
  into v_leaves
  from public.leave_requests lr
  where lr.school_id = p_school and lr.membership_id = v_membership_id;

  return jsonb_build_object('profile', v_profile, 'leaveRequests', v_leaves, 'payslips', '[]'::jsonb);
end $$;

create or replace function public.teacher_request_leave(
  p_school uuid,
  p_starts_on date,
  p_ends_on date,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership_id uuid;
  v_id uuid;
begin
  if not app.has_permission(p_school, 'self.leave') then
    raise exception 'missing permission: self.leave' using errcode = '42501';
  end if;
  select id into v_membership_id from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active';
  if v_membership_id is null then
    raise exception 'active school membership required' using errcode = '42501';
  end if;
  if p_ends_on < p_starts_on then
    raise exception 'end date must be on or after start date' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'leave reason is required' using errcode = '22023';
  end if;

  insert into public.leave_requests (school_id, membership_id, starts_on, ends_on, reason, requested_by, status)
  values (p_school, v_membership_id, p_starts_on, p_ends_on, trim(p_reason), v_uid, 'pending')
  returning id into v_id;

  return v_id;
end $$;

-- Explicit EXECUTE grants for all new Teacher RPCs
do $$
declare fn text;
begin
  foreach fn in array array[
    'public.teacher_workspace_feed(uuid)',
    'public.teacher_class_roster(uuid,uuid,text)',
    'public.teacher_student_detail(uuid,uuid)',
    'public.teacher_marks_grid(uuid,uuid,uuid)',
    'public.teacher_save_marks(uuid,jsonb,timestamptz)',
    'public.teacher_submit_mark_sheet(uuid)',
    'public.teacher_class_review_sheet(uuid,text,text)',
    'public.teacher_request_mark_correction(uuid,numeric,text,text,text)',
    'public.teacher_save_subject_remark(uuid,uuid,uuid,uuid,text)',
    'public.teacher_save_class_remark(uuid,uuid,uuid,text,text,text,text,text,text)',
    'public.teacher_attendance_data(uuid,uuid,date,uuid)',
    'public.teacher_record_attendance(uuid,uuid,date,jsonb)',
    'public.teacher_record_period_attendance(uuid,uuid,date,text,jsonb)',
    'public.teacher_request_attendance_correction(uuid,uuid,text,text)',
    'public.teacher_class_overview(uuid,uuid,uuid)',
    'public.teacher_report_card_preview(uuid,uuid,uuid,uuid)',
    'public.teacher_performance_stats(uuid,uuid,uuid)',
    'public.teacher_behaviour_and_meetings(uuid,uuid,uuid)',
    'public.teacher_add_behaviour_note(uuid,uuid,text,text,text,date)',
    'public.teacher_add_parent_meeting(uuid,uuid,uuid,uuid,text,date,text,text)',
    'public.teacher_comms_feed(uuid)',
    'public.teacher_send_message(uuid,text,uuid,text,text,uuid,uuid)',
    'public.teacher_reply_message(uuid,uuid,text)',
    'public.teacher_send_class_notice(uuid,uuid,text,text,text[],timestamptz)',
    'public.teacher_self_service(uuid)',
    'public.teacher_request_leave(uuid,date,date,text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;

commit;
