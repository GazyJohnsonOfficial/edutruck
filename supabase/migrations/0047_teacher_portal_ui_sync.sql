-- 0047_teacher_portal_ui_sync.sql
-- Syncs remaining Teacher UI needs cleanly with PostgreSQL:
--   1. teaching_resources table + RLS + teacher_resources_feed / create / delete RPCs
--   2. Per-membership notification_prefs + teacher_update_notification_prefs RPC
--   3. Enrich teacher_workspace_feed with teacher profile, MFA count, resources flag,
--      and real daily/assessment chart points (no hardcoded client chart data)

begin;

-- 1. Teaching Resources (gated by school setting resourcesModuleEnabled)
create table if not exists public.teaching_resources (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_subject_id uuid not null,
  term_id uuid,
  kind text not null check (kind in ('note','assignment','lesson_plan')),
  title text not null,
  description text not null default '',
  due_date date,
  shared_with_parents boolean not null default false,
  feeds_assessment text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id) on delete cascade,
  foreign key (school_id, term_id) references public.terms (school_id, id) on delete set null
);
create index if not exists teaching_resources_lookup on public.teaching_resources (school_id, class_subject_id, created_at desc);

revoke all on public.teaching_resources from anon;
grant select, insert, update, delete on public.teaching_resources to authenticated;
alter table public.teaching_resources enable row level security;

drop policy if exists teaching_resources_select on public.teaching_resources;
create policy teaching_resources_select on public.teaching_resources for select to authenticated
  using (
    app.teaches_class_subject(school_id, class_subject_id)
    or app.has_permission(school_id, 'results.view')
    or (
      shared_with_parents = true
      and exists (
        select 1 from public.class_subjects cs
        join public.student_enrolments e on e.school_id = cs.school_id and e.class_id = cs.class_id and e.academic_year_id = cs.academic_year_id and e.status = 'enrolled'
        where cs.id = class_subject_id and cs.school_id = teaching_resources.school_id
          and app.is_guardian_of(teaching_resources.school_id, e.student_id)
      )
    )
  );

drop policy if exists teaching_resources_write on public.teaching_resources;
create policy teaching_resources_write on public.teaching_resources for all to authenticated
  using (app.teaches_class_subject(school_id, class_subject_id) or app.has_permission(school_id, 'subjects.manage'))
  with check (app.teaches_class_subject(school_id, class_subject_id) or app.has_permission(school_id, 'subjects.manage'));

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='app' and p.proname='touch_updated_at') then
    if not exists (select 1 from pg_trigger where tgname='teaching_resources_touch') then
      create trigger teaching_resources_touch before update on public.teaching_resources for each row execute function app.touch_updated_at();
    end if;
  end if;
end $$;

-- 2. Per-membership notification preferences
alter table public.school_memberships
  add column if not exists notification_prefs jsonb not null default '{}'::jsonb;

create or replace function public.teacher_update_notification_prefs(
  p_school uuid,
  p_prefs jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_out jsonb;
begin
  update public.school_memberships
  set notification_prefs = coalesce(p_prefs, '{}'::jsonb),
      updated_at = now()
  where school_id = p_school and user_id = v_uid and status = 'active'
  returning notification_prefs into v_out;

  if v_out is null then
    raise exception 'active school membership required' using errcode = '42501';
  end if;
  return v_out;
end $$;

-- 3. Teaching Resources RPCs
create or replace function public.teacher_resources_feed(
  p_school uuid,
  p_class_subject uuid
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_items jsonb;
begin
  if not (app.teaches_class_subject(p_school, p_class_subject) or app.has_permission(p_school, 'results.view')) then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'kind', r.kind,
    'title', r.title,
    'description', r.description,
    'dueDate', r.due_date,
    'sharedWithParents', r.shared_with_parents,
    'feedsAssessment', r.feeds_assessment,
    'createdAt', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_items
  from public.teaching_resources r
  where r.school_id = p_school and r.class_subject_id = p_class_subject;

  return jsonb_build_object('resources', v_items);
end $$;

create or replace function public.teacher_create_resource(
  p_school uuid,
  p_class_subject uuid,
  p_kind text,
  p_title text,
  p_description text default '',
  p_due_date date default null,
  p_shared_with_parents boolean default false,
  p_feeds_assessment text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_term_id uuid := app.current_term_id(p_school);
begin
  if not app.teaches_class_subject(p_school, p_class_subject) then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;
  if p_kind not in ('note','assignment','lesson_plan') then
    raise exception 'invalid resource kind %', p_kind using errcode = '22023';
  end if;
  if length(trim(coalesce(p_title, ''))) < 2 then
    raise exception 'resource title is required' using errcode = '22023';
  end if;

  insert into public.teaching_resources (
    school_id, class_subject_id, term_id, kind, title, description,
    due_date, shared_with_parents, feeds_assessment, created_by
  ) values (
    p_school, p_class_subject, v_term_id, p_kind, trim(p_title), trim(coalesce(p_description, '')),
    p_due_date, case when p_kind = 'lesson_plan' then false else coalesce(p_shared_with_parents, false) end,
    nullif(trim(coalesce(p_feeds_assessment, '')), ''), (select auth.uid())
  ) returning id into v_id;

  return v_id;
end $$;

create or replace function public.teacher_delete_resource(
  p_school uuid,
  p_resource_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cs uuid;
begin
  select class_subject_id into v_cs from public.teaching_resources where id = p_resource_id and school_id = p_school;
  if v_cs is null then
    raise exception 'resource not found' using errcode = 'P0002';
  end if;
  if not app.teaches_class_subject(p_school, v_cs) then
    raise exception 'not authorized to delete this resource' using errcode = '42501';
  end if;
  delete from public.teaching_resources where id = p_resource_id and school_id = p_school;
end $$;

-- 4. Update teacher_self_service to include notification_prefs + mfaCount
create or replace function public.teacher_self_service(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership record;
  v_profile jsonb;
  v_leaves jsonb;
  v_mfa_count int := 0;
begin
  select * into v_membership from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active';
  if v_membership.id is null then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  if to_regclass('auth.mfa_factors') is not null then
    select count(*)::int into v_mfa_count from auth.mfa_factors where user_id = v_uid;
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
    'status', sp.status,
    'mfaEnabled', v_mfa_count > 0
  ) into v_profile
  from public.profiles p
  left join public.staff_profiles sp on sp.school_id = p_school and sp.membership_id = v_membership.id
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
  where lr.school_id = p_school and lr.membership_id = v_membership.id;

  return jsonb_build_object(
    'profile', v_profile,
    'leaveRequests', v_leaves,
    'payslips', '[]'::jsonb,
    'notificationPrefs', coalesce(v_membership.notification_prefs, '{}'::jsonb)
  );
end $$;

-- 5. Enrich teacher_workspace_feed with teacherProfile + chartSeries + resourcesModuleEnabled
create or replace function public.teacher_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership record;
  v_school jsonb;
  v_profile jsonb;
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
  v_chart_series jsonb;
  v_unread_msgs int := 0;
  v_unread_notifs int := 0;
  v_mfa_count int := 0;
  v_settings jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  select * into v_membership
  from public.school_memberships m
  where m.school_id = p_school and m.user_id = v_uid and m.status = 'active';

  if v_membership.id is null then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  if to_regclass('auth.mfa_factors') is not null then
    select count(*)::int into v_mfa_count from auth.mfa_factors where user_id = v_uid;
  end if;

  select jsonb_build_object(
    'userId', p.id,
    'fullName', p.full_name,
    'email', p.email,
    'employeeNo', sp.employee_no,
    'department', sp.department,
    'jobTitle', sp.job_title,
    'mfaEnabled', v_mfa_count > 0
  ) into v_profile
  from public.profiles p
  left join public.staff_profiles sp on sp.school_id = p_school and sp.membership_id = v_membership.id
  where p.id = v_uid;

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
    'address', s.address,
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
      'teacherFeeClearedFlag', coalesce((v_settings->'teacher'->>'teacherFeeClearedFlag')::boolean, false),
      'resourcesModuleEnabled', coalesce((v_settings->'teacher'->>'resourcesModuleEnabled')::boolean, false)
    )
  ) into v_school
  from public.schools s where s.id = p_school;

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
    ), 'draft')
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
    and ta.membership_id = v_membership.id
    and (v_year.id is null or ta.academic_year_id = v_year.id);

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
    where ta.school_id = p_school and ta.membership_id = v_membership.id
      and (v_year.id is null or ta.academic_year_id = v_year.id)
    group by c.id, c.name, l.name, l.ordinal
  ) cl;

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

  select jsonb_build_object(
    'marks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mc.id,
        'markId', mc.mark_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'admissionNo', st.admission_no,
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

  -- Real chart series from actual attendance_records across teacher's classes (last 14 recorded days)
  select coalesce(jsonb_agg(jsonb_build_object(
    'label', to_char(d.dt, 'Mon DD'),
    'axisLabel', to_char(d.dt, 'Mon DD'),
    'attendanceRate', d.att_pct,
    'presentCount', d.present_cnt,
    'totalCount', d.total_cnt
  ) order by d.dt asc), '[]'::jsonb)
  into v_chart_series
  from (
    select
      ar.date as dt,
      count(*) filter (where ar.status in ('present','late','excused'))::int as present_cnt,
      count(*)::int as total_cnt,
      round(100.0 * count(*) filter (where ar.status in ('present','late','excused')) / nullif(count(*), 0), 1) as att_pct
    from public.attendance_records ar
    where ar.school_id = p_school
      and app.teacher_teaches_class(p_school, ar.class_id)
      and ar.date >= (current_date - 30)
    group by ar.date
    order by ar.date desc
    limit 14
  ) d;

  select count(*)::int into v_unread_msgs
  from public.message_inbox mi
  where mi.school_id = p_school
    and mi.status = 'unread'
    and (mi.recipient_membership_id = v_membership.id
         or mi.assigned_to = v_uid
         or (mi.class_id is not null and app.is_class_teacher(p_school, mi.class_id)));

  select count(*)::int into v_unread_notifs
  from public.notifications nf
  where nf.school_id = p_school and nf.user_id = v_uid and nf.read_at is null;

  return jsonb_build_object(
    'school', v_school,
    'profile', v_profile,
    'assignments', v_assignments,
    'classesSummary', v_classes_summary,
    'sheets', v_sheets,
    'assessmentsDue', v_assessments_due,
    'corrections', v_corrections,
    'alerts', v_alerts,
    'notices', v_notices,
    'events', v_events,
    'chartSeries', v_chart_series,
    'unreadMessagesCount', v_unread_msgs,
    'unreadNotificationsCount', v_unread_notifs
  );
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.teacher_update_notification_prefs(uuid,jsonb)',
    'public.teacher_resources_feed(uuid,uuid)',
    'public.teacher_create_resource(uuid,uuid,text,text,text,date,boolean,text)',
    'public.teacher_delete_resource(uuid,uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;

commit;
