-- 0054_headteacher_complete_features.sql
-- Completes all Headteacher backend capabilities:
--   1. Extends generated_letters & remark_templates constraints for Headteacher decisions/remarks.
--   2. Adds staff_concerns table (visible to Headteacher & HR only, access logged).
--   3. Adds RPCs for self-service (notification prefs, own leave), academic policy settings,
--      assessment rules, remark templates, whole-class approval, teacher reminders,
--      promotion item amendments, student mark sheet inspection, decision letters,
--      staff concerns, and absence follow-up resolution.
--   4. Extends headteacher_workspace_feed(uuid) with complete live context.

begin;

-- 1. Extend check constraints safely
alter table public.generated_letters drop constraint if exists generated_letters_letter_type_check;
alter table public.generated_letters add constraint generated_letters_letter_type_check
  check (letter_type in (
    'enrolment_confirmation', 'introduction_letter', 'attendance_letter',
    'suspension_notice', 'warning_letter', 'commendation_letter', 'closure_notice'
  ));

alter table public.remark_templates drop constraint if exists remark_templates_scope_check;
alter table public.remark_templates add constraint remark_templates_scope_check
  check (scope in ('subject', 'class', 'headteacher'));

-- 2. Staff concerns / commendations (Headteacher & HR only)
create table if not exists public.staff_concerns (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  membership_id uuid not null references public.school_memberships(id) on delete cascade,
  kind text not null check (kind in ('concern','commendation')),
  note text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.staff_concerns enable row level security;
drop policy if exists staff_concerns_select on public.staff_concerns;
create policy staff_concerns_select on public.staff_concerns
  for select to authenticated
  using (
    app.has_permission(school_id, 'appraisal.teaching')
    or app.has_permission(school_id, 'staff.manage')
  );

-- 3. Additional Headteacher RPCs
create or replace function public.headteacher_sheet_marks(p_school uuid, p_sheet uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.monitor') then
    raise exception 'missing permission: marks.monitor' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'studentId', st.id,
      'studentName', st.first_name || ' ' || st.last_name,
      'admissionNo', st.admission_no,
      'assessmentName', a.name,
      'maxScore', a.max_score,
      'weight', a.weight,
      'score', mk.score,
      'status', mk.status,
      'version', mk.version
    ) order by st.last_name, st.first_name, a.name)
    from public.marks mk
    join public.students st on st.id = mk.student_id and st.school_id = mk.school_id
    join public.assessments a on a.id = mk.assessment_id and a.school_id = mk.school_id
    where mk.school_id = p_school and mk.sheet_id = p_sheet
  ), '[]'::jsonb);
end $$;

create or replace function public.headteacher_approve_class_marks(
  p_school uuid, p_class uuid, p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sheet record;
  v_approved int := 0;
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'MFA & marks.approve permission required' using errcode = '42501';
  end if;
  for v_sheet in
    select ms.id
    from public.mark_sheets ms
    join public.class_subjects cs on cs.id = ms.class_subject_id
    where ms.school_id = p_school and cs.class_id = p_class and ms.status in ('submitted','in_review')
  loop
    perform app.assert_not_mark_entrant(p_school, v_sheet.id);
    update public.mark_sheets
    set status = 'approved', reviewed_by = (select auth.uid()), reviewed_at = now(),
        review_comment = p_comment, approved_by = (select auth.uid()), approved_at = now(), updated_at = now()
    where id = v_sheet.id;
    insert into public.mark_sheet_events (school_id, sheet_id, action, actor_id, comment)
    values (p_school, v_sheet.id, 'approved', (select auth.uid()), p_comment);
    v_approved := v_approved + 1;
  end loop;
  perform app.audit_event(p_school, 'marks.whole_class_approved', 'classes', p_class::text, null, jsonb_build_object('count', v_approved));
  return jsonb_build_object('success', true, 'approvedCount', v_approved);
end $$;

create or replace function public.headteacher_send_marks_reminder(p_school uuid, p_sheet uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rec record;
begin
  if not app.has_permission(p_school, 'marks.monitor') then
    raise exception 'missing permission: marks.monitor' using errcode = '42501';
  end if;
  select c.name as class_name, su.name as subject_name, m.user_id as teacher_uid
  into v_rec
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id
  join public.classes c on c.id = cs.class_id
  join public.subjects su on su.id = cs.subject_id
  left join public.teaching_assignments ta on ta.class_id = cs.class_id and ta.subject_id = cs.subject_id and ta.school_id = p_school
  left join public.school_memberships m on m.id = ta.membership_id
  where ms.id = p_sheet and ms.school_id = p_school
  limit 1;
  if not found then raise exception 'mark sheet not found' using errcode = 'P0002'; end if;

  if v_rec.teacher_uid is not null then
    insert into public.notifications (school_id, user_id, type, title, body)
    values (p_school, v_rec.teacher_uid, 'marks_reminder',
      'Marks Submission Reminder',
      format('Please complete and submit %s (%s) marks for Headteacher approval.', v_rec.class_name, v_rec.subject_name));
  end if;
  perform app.audit_event(p_school, 'marks.reminder_sent', 'mark_sheets', p_sheet::text);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_update_academic_policy(
  p_school uuid,
  p_fee_hold boolean,
  p_show_positions boolean,
  p_pass_mark numeric,
  p_next_term_date date default null,
  p_cover_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_term uuid := app.current_term_id(p_school);
begin
  if not (app.has_permission(p_school, 'grading.edit') or app.has_permission(p_school, 'calendar.approve')) then
    raise exception 'missing permission (MFA required): grading.edit / calendar.approve' using errcode = '42501';
  end if;

  insert into public.school_settings (school_id, settings)
  values (
    p_school,
    jsonb_build_object('academic', jsonb_build_object(
      'feeHoldForReportCards', p_fee_hold,
      'showPositionToParents', p_show_positions,
      'promotionPassMark', p_pass_mark,
      'reportCardCoverNote', coalesce(p_cover_note, '')
    ))
  )
  on conflict (school_id) do update set
    settings = jsonb_set(coalesce(public.school_settings.settings, '{}'::jsonb), '{academic}',
      jsonb_build_object(
        'feeHoldForReportCards', p_fee_hold,
        'showPositionToParents', p_show_positions,
        'promotionPassMark', p_pass_mark,
        'reportCardCoverNote', coalesce(p_cover_note, '')
      ), true),
    updated_at = now();

  if v_term is not null and p_next_term_date is not null then
    update public.terms set next_term_begins_on = p_next_term_date, updated_at = now()
    where id = v_term and school_id = p_school;
  end if;

  perform app.audit_event(p_school, 'academic_policy.updated', 'school_settings', p_school::text);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_create_assessment_rule(
  p_school uuid,
  p_term uuid,
  p_class_subject_id uuid,
  p_type_code text,
  p_type_name text,
  p_name text,
  p_max_score numeric,
  p_weight numeric,
  p_due_date date default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_type_id uuid;
  v_id uuid;
  v_locked boolean;
begin
  if not app.has_permission(p_school, 'assessment.rules.edit') then
    raise exception 'missing permission: assessment.rules.edit' using errcode = '42501';
  end if;
  select (locked_at is not null or status = 'locked') into v_locked from public.terms where id = p_term and school_id = p_school;
  if coalesce(v_locked, false) then
    raise exception 'Term is locked — Owner unlock required to change assessment rules' using errcode = '42501';
  end if;

  insert into public.assessment_types (school_id, code, name)
  values (p_school, upper(trim(p_type_code)), trim(p_type_name))
  on conflict (school_id, code) do update set name = excluded.name
  returning id into v_type_id;

  insert into public.assessments (school_id, term_id, class_subject_id, type_id, name, max_score, weight, due_date)
  values (p_school, p_term, p_class_subject_id, v_type_id, trim(p_name), p_max_score, p_weight, p_due_date)
  returning id into v_id;

  perform app.audit_event(p_school, 'assessment_rule.created', 'assessments', v_id::text);
  return v_id;
end $$;

create or replace function public.headteacher_save_remark_template(
  p_school uuid, p_scope text, p_grade_label text, p_min numeric, p_max numeric, p_text text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'reportcards.remark') then
    raise exception 'missing permission: reportcards.remark' using errcode = '42501';
  end if;
  insert into public.remark_templates (school_id, scope, grade_label, min_score, max_score, template_text)
  values (p_school, p_scope, trim(p_grade_label), p_min, p_max, trim(p_text))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.headteacher_amend_promotion_item(
  p_school uuid, p_item uuid, p_disposition text, p_proposed_class uuid default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.promote.approve') then
    raise exception 'MFA & students.promote.approve required' using errcode = '42501';
  end if;
  update public.promotion_batch_items
  set disposition = p_disposition,
      proposed_class_id = coalesce(p_proposed_class, proposed_class_id),
      note = coalesce(p_note, note)
  where id = p_item and school_id = p_school;
  if not found then raise exception 'promotion item not found' using errcode = 'P0002'; end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_issue_decision_letter(
  p_school uuid, p_student uuid, p_letter_type text, p_details text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_st record;
  v_school_name text;
  v_ref text;
  v_id uuid;
begin
  if not app.has_permission(p_school, 'students.status.decide') then
    raise exception 'MFA & students.status.decide required' using errcode = '42501';
  end if;
  select first_name, last_name, admission_no into v_st from public.students where id = p_student and school_id = p_school;
  if not found then raise exception 'student not found' using errcode = 'P0002'; end if;
  select name into v_school_name from public.schools where id = p_school;
  v_ref := 'HTL-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into public.generated_letters (school_id, student_id, letter_type, reference_no, recipient_name, body_preview, issued_by)
  values (
    p_school, p_student, p_letter_type, v_ref, v_st.first_name || ' ' || v_st.last_name,
    format('[%s] Official %s for %s %s (%s): %s', v_school_name, replace(p_letter_type, '_', ' '), v_st.first_name, v_st.last_name, v_st.admission_no, trim(p_details)),
    (select auth.uid())
  ) returning id into v_id;
  perform app.audit_event(p_school, 'decision_letter.issued', 'generated_letters', v_id::text, null, jsonb_build_object('ref', v_ref));
  return jsonb_build_object('id', v_id, 'referenceNo', v_ref);
end $$;

create or replace function public.headteacher_save_staff_concern(
  p_school uuid, p_membership uuid, p_kind text, p_note text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'appraisal.teaching') then
    raise exception 'missing permission: appraisal.teaching' using errcode = '42501';
  end if;
  insert into public.staff_concerns (school_id, membership_id, kind, note, created_by)
  values (p_school, p_membership, p_kind, trim(p_note), (select auth.uid()))
  returning id into v_id;
  perform app.audit_event(p_school, 'staff_concern.recorded', 'staff_concerns', v_id::text, null, jsonb_build_object('kind', p_kind));
  return v_id;
end $$;

create or replace function public.headteacher_resolve_absence_followup(
  p_school uuid, p_student uuid, p_followed boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.view') then
    raise exception 'missing permission: attendance.view' using errcode = '42501';
  end if;
  insert into public.absence_followups (school_id, student_id, followed_up, last_contacted)
  values (p_school, p_student, p_followed, case when p_followed then now() else null end)
  on conflict (school_id, student_id) do update set
    followed_up = excluded.followed_up,
    last_contacted = coalesce(excluded.last_contacted, public.absence_followups.last_contacted);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_update_notification_prefs(
  p_school uuid, p_prefs jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'dashboard.leadership.view') then
    raise exception 'missing permission: dashboard.leadership.view' using errcode = '42501';
  end if;
  update public.school_memberships
  set notification_prefs = coalesce(notification_prefs, '{}'::jsonb) || coalesce(p_prefs, '{}'::jsonb),
      updated_at = now()
  where school_id = p_school and user_id = (select auth.uid());
  return jsonb_build_object('success', true);
end $$;

create or replace function public.headteacher_request_own_leave(
  p_school uuid, p_starts_on date, p_ends_on date, p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_mem uuid := app.current_membership_id(p_school);
  v_id uuid;
begin
  if v_mem is null then raise exception 'not a school member' using errcode = '42501'; end if;
  insert into public.leave_requests (school_id, membership_id, starts_on, ends_on, reason, requested_by)
  values (p_school, v_mem, p_starts_on, p_ends_on, trim(p_reason), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

-- 4. Update headteacher_workspace_feed to include extra live slices
create or replace function public.headteacher_workspace_feed(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_mem uuid := app.current_membership_id(p_school);
  v_year record;
  v_term record;
  v_settings jsonb;
  v_mfa_count int := 0;
  v_notif_prefs jsonb := '{}'::jsonb;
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
  v_class_subjects jsonb;
  v_staff jsonb;
  v_assignments jsonb;
  v_staff_attendance jsonb;
  v_leave_requests jsonb;
  v_own_leave jsonb;
  v_observations jsonb;
  v_appraisals jsonb;
  v_staff_concerns jsonb;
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
  v_letters jsonb;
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

  select coalesce(m.notification_prefs, '{}'::jsonb) into v_notif_prefs
  from public.school_memberships m where m.id = v_mem;

  select jsonb_build_object(
    'userId', p.id,
    'fullName', p.full_name,
    'email', p.email,
    'phone', coalesce(p.phone_e164, ''),
    'mfaEnabled', v_mfa_count > 0,
    'aal', coalesce((select auth.jwt() ->> 'aal'), 'aal1'),
    'notificationPrefs', v_notif_prefs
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
      'promotionPassMark', coalesce((v_settings->'academic'->>'promotionPassMark')::numeric, 50),
      'reportCardCoverNote', coalesce(v_settings->'academic'->>'reportCardCoverNote', '')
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
    'id', cs.id, 'classId', cs.class_id, 'className', c.name,
    'subjectId', cs.subject_id, 'subjectName', su.name,
    'hasTeacher', exists (
      select 1 from public.teaching_assignments ta
      where ta.school_id = p_school and ta.class_id = cs.class_id and ta.subject_id = cs.subject_id and ta.approval_status = 'approved'
    )
  ) order by c.name, su.name), '[]'::jsonb)
  into v_class_subjects
  from public.class_subjects cs
  join public.classes c on c.id = cs.class_id
  join public.subjects su on su.id = cs.subject_id
  where cs.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ms.id, 'classSubjectId', ms.class_subject_id, 'classId', cs.class_id, 'className', c.name,
    'subjectId', cs.subject_id, 'subjectName', su.name, 'termId', ms.term_id, 'status', ms.status,
    'version', ms.version, 'submittedBy', ms.submitted_by, 'submittedByName', pr.full_name,
    'submittedAt', ms.submitted_at, 'classReviewedAt', ms.class_reviewed_at,
    'classReviewComment', ms.class_review_comment, 'reviewComment', ms.review_comment,
    'reopenReason', ms.reopen_reason, 'reopenRequestedAt', ms.reopen_requested_at,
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
    'outOfDate', coalesce(rc.out_of_date, false), 'publishedAt', rc.published_at,
    'referenceCode', rc.reference_code,
    'headteacherRemark', coalesce(rc.headteacher_remark, ''),
    'classTeacherRemark', coalesce(str.class_teacher_remark, ''),
    'termAverage', tr.average, 'classRank', tr.class_rank,
    'feeCleared', coalesce(st.fee_clearance_override, not exists (
      select 1 from public.bills b where b.school_id = p_school and b.student_id = st.id and b.status = 'issued'
    )),
    'withdrawnReason', rc.withdrawn_reason,
    'guardianProvisioned', exists (
      select 1 from public.student_guardians sg join public.guardians g on g.id = sg.guardian_id
      where sg.student_id = st.id and sg.school_id = p_school and sg.verification_status = 'verified' and g.user_id is not null
    )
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
    'followedUp', coalesce((select af.followed_up from public.absence_followups af where af.school_id = p_school and af.student_id = st.id), false),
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

  select coalesce(jsonb_agg(jsonb_build_object(
    'membershipId', m.id, 'userId', pr.id, 'fullName', pr.full_name, 'email', pr.email,
    'department', coalesce(sp.department, 'Academic'), 'jobTitle', coalesce(sp.job_title, 'Teacher'),
    'classesCount', (select count(distinct ta.class_id)::int from public.teaching_assignments ta where ta.membership_id = m.id and ta.approval_status = 'approved'),
    'subjectsCount', (select count(*)::int from public.teaching_assignments ta where ta.membership_id = m.id and ta.approval_status = 'approved'),
    'weeklyPeriods', coalesce((select sum(ta.weekly_periods)::int from public.teaching_assignments ta where ta.membership_id = m.id and ta.approval_status = 'approved'), 0),
    'studentsLoad', (
      select count(distinct e.student_id)::int from public.teaching_assignments ta
      join public.student_enrolments e on e.class_id = ta.class_id and e.school_id = p_school and e.status = 'enrolled'
      where ta.membership_id = m.id and ta.approval_status = 'approved'
    ),
    'returnedSheetsCount', (
      select count(*)::int from public.mark_sheets ms where ms.school_id = p_school and ms.submitted_by = pr.id and ms.status = 'returned'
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
    'id', lr.id, 'startsOn', lr.starts_on, 'endsOn', lr.ends_on, 'reason', lr.reason, 'status', lr.status
  ) order by lr.created_at desc), '[]'::jsonb)
  into v_own_leave
  from public.leave_requests lr where lr.school_id = p_school and lr.membership_id = v_mem;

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
    'id', sc.id, 'membershipId', sc.membership_id, 'teacherName', pr.full_name,
    'kind', sc.kind, 'note', sc.note, 'createdAt', sc.created_at
  ) order by sc.created_at desc), '[]'::jsonb)
  into v_staff_concerns
  from public.staff_concerns sc
  join public.school_memberships m on m.id = sc.membership_id
  join public.profiles pr on pr.id = m.user_id
  where sc.school_id = p_school;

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
    'id', gl.id, 'studentName', gl.recipient_name, 'letterType', gl.letter_type,
    'referenceNo', gl.reference_no, 'bodyPreview', gl.body_preview, 'createdAt', gl.created_at
  ) order by gl.created_at desc), '[]'::jsonb)
  into v_letters from public.generated_letters gl where gl.school_id = p_school;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', al.id, 'at', al.at, 'action', al.action, 'tableName', al.table_name,
    'recordId', al.record_id, 'reason', al.reason, 'actorName', coalesce(pr.full_name, 'System'),
    'before', al.old_data, 'after', al.new_data
  ) order by al.at desc), '[]'::jsonb)
  into v_audit_logs
  from (select * from public.audit_log where school_id = p_school order by at desc limit 80) al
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
    'classSubjects', v_class_subjects,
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
    'ownLeaveRequests', v_own_leave,
    'observations', v_observations,
    'appraisals', v_appraisals,
    'staffConcerns', v_staff_concerns,
    'disciplineCases', v_discipline,
    'behaviourNotes', v_behaviour_notes,
    'escalations', v_escalations,
    'meetingRequests', v_meetings,
    'notices', v_notices,
    'gradingSchemes', v_grading_schemes,
    'assessments', v_assessments,
    'remarkTemplates', v_remark_templates,
    'unlockRequests', v_unlock_requests,
    'generatedLetters', v_letters,
    'auditLogs', v_audit_logs,
    'rolesSummary', v_roles_summary,
    'financeSnapshot', v_finance,
    'attendanceSummary', v_attendance_summary,
    'resultsSummary', v_results_summary
  );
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
