-- 0052_security_hardening.sql
-- Hardens database security across built roles:
--   1. Enables RLS on receipt_sequences (restricted to service_role).
--   2. Aligns is_sensitive = true for all MFA-protected Admin & Headteacher permissions.
--   3. Restricts teacher_workspace_feed(uuid) to members holding Teacher permissions.
--   4. Checks payments.verify before inspecting payment state in verify_payment(uuid).
--   5. Revokes public/authenticated direct EXECUTE on internal _base/_00xx helper RPCs.

begin;

-- 1. Enable RLS on receipt_sequences
alter table if exists public.receipt_sequences enable row level security;
drop policy if exists receipt_sequences_service on public.receipt_sequences;
create policy receipt_sequences_service on public.receipt_sequences
  to service_role using (true) with check (true);

-- 2. Align sensitive permissions catalog (enforces JWT aal2 in app.has_permission)
insert into public.permissions (key, module, description, is_sensitive) values
  ('dashboard.leadership.view', 'dashboard', 'View Headteacher leadership dashboard', false),
  ('approvals.inbox', 'dashboard', 'View and act on Headteacher approvals inbox', false),
  ('marks.monitor', 'academics', 'Monitor school-wide class and subject mark sheets', false),
  ('marks.reopen', 'academics', 'Reopen submitted or approved mark sheets with reason', true),
  ('corrections.approve', 'academics', 'Approve or reject post-approval mark correction requests', true),
  ('results.process', 'academics', 'Compute term averages, grades, and class rankings', true),
  ('reportcards.remark', 'academics', 'Record Headteacher remarks on student report cards', false),
  ('reportcards.withdraw', 'academics', 'Withdraw published report cards with reason', true),
  ('students.promote.approve', 'students', 'Approve or amend year-end promotion lists', true),
  ('discipline.manage', 'students', 'Manage serious student discipline cases', false),
  ('attendance.corrections.approve', 'attendance', 'Approve or reject post-window attendance corrections', false),
  ('attendance.policy.edit', 'attendance', 'Decide school attendance register and window rules', false),
  ('staff.workload.view', 'staff', 'View teacher workload, periods, and assignment gaps', false),
  ('assignments.approve', 'staff', 'Approve or reject teacher class/subject assignments', false),
  ('leave.approve.first', 'staff', 'First-level leave approval for teaching staff', false),
  ('appraisal.teaching', 'staff', 'Conduct teaching staff appraisals without payroll exposure', false),
  ('observation.manage', 'staff', 'Schedule and record classroom lesson observations', false),
  ('staff.attendance.view', 'staff', 'View teaching staff attendance and cover needs', false),
  ('performance.view.school', 'academics', 'View school-wide academic analytics', false),
  ('escalations.manage', 'comms', 'Handle parent and staff escalations to Headteacher', false),
  ('notices.approve', 'comms', 'Approve or reject bulk and policy notices', false),
  ('notices.emergency', 'comms', 'Send emergency broadcast notice to all parents', true),
  ('calendar.approve', 'academics', 'Approve school calendar, term dates, and exam weeks', false),
  ('assessment.rules.edit', 'academics', 'Define assessment types, max scores, and weights', false),
  ('finance.snapshot.view', 'finance', 'View read-only school finance summary', false),
  ('audit.view.sensitive', 'oversight', 'View audit trail for sensitive academic/status actions', false)
on conflict (key) do update set
  is_sensitive = excluded.is_sensitive or public.permissions.is_sensitive;

update public.permissions
set is_sensitive = true
where key in (
  'guardians.verify',
  'guardians.unlink',
  'students.import',
  'students.promote.apply',
  'students.promote.approve',
  'students.status.decide',
  'users.deactivate',
  'users.manage',
  'roles.manage',
  'settings.operational.edit',
  'reports.contacts.export',
  'marks.approve',
  'marks.reopen',
  'corrections.approve',
  'results.process',
  'reportcards.publish',
  'reportcards.withdraw',
  'notices.emergency',
  'grading.edit',
  'terms.close',
  'terms.unlock'
);

-- 3. Harden teacher_workspace_feed(uuid) to require Teacher permissions
create or replace function public.teacher_workspace_feed(p_school uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = public, pg_temp
as $function$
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

  if not (
    app.has_permission(p_school, 'marks.enter')
    or app.has_permission(p_school, 'students.view.assigned')
    or app.has_permission(p_school, 'attendance.take')
  ) then
    raise exception 'missing teacher workspace permission' using errcode = '42501';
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
      join public.class_subjects cs on cs.id = a.class_subject_id and cs.school_id = mk.school_id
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
  where n.school_id = p_school
    and n.status <> 'draft'
    and (
      n.audience in ('staff', 'all')
      or n.created_by = v_uid
      or (
        n.audience = 'parents'
        and exists (
          select 1
          from unnest(coalesce(n.audience_ids, '{}'::uuid[])) as cid
          where app.is_class_teacher(p_school, cid)
        )
      )
    );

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
end $function$;

-- 4. Check payments.verify before inspecting status in verify_payment(uuid)
create or replace function public.verify_payment(p_payment uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_school uuid; v_status text; v_amount bigint; v_student uuid;
  v_receipt uuid; v_remaining bigint; v_bill record; v_take bigint;
begin
  select school_id, status, amount_pesewas, student_id
    into v_school, v_status, v_amount, v_student
  from payments where id = p_payment for update;
  if v_school is null then raise exception 'payment not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'payments.verify') then
    raise exception 'missing permission: payments.verify' using errcode = '42501';
  end if;
  if v_status = 'verified' then
    select id into v_receipt from receipts where payment_id = p_payment;
    return v_receipt;
  end if;
  if v_status <> 'pending' then
    raise exception 'payment is not pending' using errcode = 'P0001';
  end if;

  update payments set status = 'verified', verified_by = (select auth.uid()),
    verified_at = now() where id = p_payment;

  v_remaining := v_amount;
  for v_bill in
    select b.id, (b.total_pesewas + coalesce((
        select sum(case when x.kind='charge' then x.amount_pesewas else -x.amount_pesewas end)
        from adjustments x where x.bill_id = b.id and x.status='approved'),0))
      - coalesce((select sum(pa.amount_pesewas) from payment_allocations pa
        join payments p on p.id = pa.payment_id
        where pa.bill_id = b.id and p.status='verified'),0)
      - coalesce((select sum(r.amount_pesewas) from refunds r
        where r.bill_id = b.id and r.status='approved'),0) as balance
    from bills b
    where b.school_id = v_school and b.student_id = v_student and b.status = 'issued'
    order by b.issued_at
  loop
    exit when v_remaining <= 0 or v_bill.balance <= 0;
    v_take := least(v_remaining, v_bill.balance);
    insert into payment_allocations (school_id, payment_id, bill_id, amount_pesewas)
    values (v_school, p_payment, v_bill.id, v_take);
    v_remaining := v_remaining - v_take;
  end loop;

  insert into receipts (school_id, payment_id, receipt_no, issued_by)
  values (v_school, p_payment, app.next_receipt_no(v_school), (select auth.uid()))
  returning id into v_receipt;

  perform app.audit_event(v_school, 'payment.verified', 'payments', p_payment::text,
    null, jsonb_build_object('receipt_id', v_receipt));
  return v_receipt;
end $function$;

-- 5. Revoke direct execute on internal _base / _00xx feed helpers
do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig
    from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname ~ '_(base|v2|0028|0031|0032|0034)$'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

commit;
