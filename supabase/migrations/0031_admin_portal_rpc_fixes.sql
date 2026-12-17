-- 0031_admin_portal_rpc_fixes.sql
--
-- Fixes RPC/schema mismatches discovered while wiring the admin portal UI to
-- the real backend. Every function here replaces a broken or incomplete
-- definition from migrations 0019-0030.

-- ============================================================================
-- 1. ENROLMENT STATUS FIXES
-- student_enrolments.status check is ('enrolled','transferred','withdrawn',
-- 'graduated') and academic_year_id is NOT NULL — earlier RPCs wrote
-- 'active'/'ended' and omitted the year, so class assignment always failed.
-- ============================================================================

create or replace function public.admin_create_student(
  p_school uuid,
  p_admission_no text,
  p_first_name text,
  p_last_name text,
  p_dob date,
  p_gender text,
  p_middle_name text default null,
  p_class_id uuid default null,
  p_enrolled_on date default current_date,
  p_academic_year_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student_id uuid;
  v_year uuid;
begin
  if not app.has_permission(p_school, 'students.create') then
    raise exception 'missing permission: students.create' using errcode = '42501';
  end if;

  insert into public.students (
    school_id, admission_no, first_name, middle_name, last_name,
    dob, gender, status, enrolled_on
  ) values (
    p_school, p_admission_no, p_first_name, p_middle_name, p_last_name,
    p_dob, p_gender, 'active', p_enrolled_on
  ) returning id into v_student_id;

  if p_class_id is not null then
    v_year := coalesce(p_academic_year_id, app.current_year_id(p_school));
    if v_year is not null then
      insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status)
      values (p_school, v_student_id, v_year, p_class_id, 'enrolled');
    end if;
  end if;

  return v_student_id;
end;
$$;

create or replace function public.admin_change_student_class(
  p_school uuid,
  p_student_id uuid,
  p_new_class_id uuid,
  p_effective_date date default current_date
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year uuid;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;

  v_year := app.current_year_id(p_school);
  if v_year is null then
    raise exception 'no current academic year' using errcode = 'P0002';
  end if;

  -- Idempotent: update the current-year enrolment in place so repeated class
  -- changes within one year do not hit the (student, year) unique key.
  update public.student_enrolments
  set class_id = p_new_class_id, status = 'enrolled', updated_at = now()
  where school_id = p_school and student_id = p_student_id
    and academic_year_id = v_year and status = 'enrolled';

  if not found then
    insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status)
    values (p_school, p_student_id, v_year, p_new_class_id, 'enrolled');
  end if;
end;
$$;

-- ============================================================================
-- 2. ATTENDANCE RECORDING
-- attendance_records unique key is (school_id, student_id, date) — the old
-- ON CONFLICT target included class_id and always failed. Permission gate
-- uses attendance.take (the permission the admin role actually holds).
-- ============================================================================

create or replace function public.admin_record_attendance(
  p_school uuid,
  p_class_id uuid,
  p_date date,
  p_records jsonb
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
  v_record jsonb;
  v_status text;
begin
  if not app.has_permission(p_school, 'attendance.take') then
    raise exception 'missing permission: attendance.take' using errcode = '42501';
  end if;

  for v_record in select * from jsonb_array_elements(p_records) loop
    v_status := lower(coalesce(v_record ->> 'status', 'present'));
    if v_status not in ('present', 'late', 'absent', 'excused') then
      v_status := 'present';
    end if;

    insert into public.attendance_records (
      school_id, class_id, student_id, date, status, reason, recorded_by
    ) values (
      p_school,
      p_class_id,
      (v_record ->> 'student_id')::uuid,
      p_date,
      v_status,
      v_record ->> 'reason',
      auth.uid()
    )
    on conflict (school_id, student_id, date) do update set
      class_id = excluded.class_id,
      status = excluded.status,
      reason = excluded.reason,
      recorded_by = excluded.recorded_by,
      created_at = now();
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ============================================================================
-- 3. GUARDIAN LINKS
-- student_guardians uses verification_status ('pending','verified','revoked'),
-- not a boolean `verified` column.
-- ============================================================================

create or replace function public.admin_verify_guardian_link(
  p_school uuid,
  p_link uuid,
  p_verified boolean,
  p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update public.student_guardians set
    verification_status = case when p_verified then 'verified' else 'revoked' end,
    verified_at = case when p_verified then now() else null end,
    verified_by = case when p_verified then auth.uid() else null end,
    updated_at = now()
  where id = p_link and school_id = p_school;

  if not found then
    raise exception 'guardian link not found' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'guardian_verify', 'student_guardians', p_link::text,
    null, jsonb_build_object('verified', p_verified, 'reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

-- Unlink removes the row entirely so the student profile reflects the change.
create or replace function public.admin_unlink_guardian(
  p_school uuid,
  p_link uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  delete from public.student_guardians
  where id = p_link and school_id = p_school;

  if not found then
    raise exception 'guardian link not found' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'guardian_unlink', 'student_guardians', p_link::text,
    null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

-- Relationship values must satisfy the student_guardians check constraint.
create or replace function public.admin_link_guardian(
  p_school uuid,
  p_student uuid,
  p_guardian uuid,
  p_relationship text default 'guardian'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_link uuid;
  v_rel text;
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  v_rel := case lower(coalesce(p_relationship, 'guardian'))
    when 'mother' then 'mother'
    when 'father' then 'father'
    when 'sibling' then 'sibling'
    when 'grandparent' then 'grandparent'
    when 'guardian' then 'guardian'
    else 'other' end;

  insert into public.student_guardians (
    school_id, student_id, guardian_id, relationship,
    is_primary, can_pickup, verification_status, verified_by, verified_at, verification_method
  ) values (
    p_school, p_student, p_guardian, v_rel,
    false, true, 'verified', auth.uid(), now(), 'admin_manual'
  )
  on conflict do nothing
  returning id into v_link;

  perform app.audit_event(p_school, 'guardian_link', 'student_guardians',
    coalesce(v_link::text, 'exists'), null,
    jsonb_build_object('student', p_student, 'guardian', p_guardian, 'relationship', v_rel));
  return jsonb_build_object('success', true, 'linkId', v_link);
end $$;

-- admin_add_guardian: phone optional + relationship normalized
create or replace function public.admin_add_guardian(
  p_school uuid,
  p_student_id uuid,
  p_full_name text,
  p_relationship text,
  p_phone_e164 text default null,
  p_email text default null,
  p_is_primary boolean default false,
  p_is_fee_payer boolean default false,
  p_can_pickup boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_guardian_id uuid;
  v_link_id uuid;
  v_rel text;
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  v_rel := case lower(coalesce(p_relationship, 'guardian'))
    when 'mother' then 'mother'
    when 'father' then 'father'
    when 'sibling' then 'sibling'
    when 'grandparent' then 'grandparent'
    when 'guardian' then 'guardian'
    else 'other' end;

  insert into public.guardians (school_id, full_name, phone_e164, email)
  values (p_school, p_full_name, nullif(p_phone_e164, ''), p_email)
  on conflict (school_id, phone_e164) do update set
    full_name = excluded.full_name,
    email = coalesce(excluded.email, guardians.email)
  returning id into v_guardian_id;

  insert into public.student_guardians (
    school_id, student_id, guardian_id, relationship, is_primary,
    is_fee_payer, can_pickup, verification_status
  ) values (
    p_school, p_student_id, v_guardian_id, v_rel, p_is_primary,
    p_is_fee_payer, p_can_pickup, 'pending'
  ) returning id into v_link_id;

  return v_link_id;
end;
$$;

-- ============================================================================
-- 4. MARK CORRECTIONS
-- marks has no subject_id column; resolve the subject through the sheet's
-- class_subject. A null new_score marks the entries not_assessed.
-- ============================================================================

create or replace function public.admin_approve_correction(
  p_school uuid,
  p_request uuid,
  p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request public.correction_requests%rowtype;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select * into v_request from public.correction_requests
  where id = p_request and school_id = p_school;
  if v_request.id is null then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'request already decided' using errcode = '22023';
  end if;

  update public.marks m set
    score = v_request.new_score,
    status = case when v_request.new_score is null then 'not_assessed' else 'entered' end,
    updated_at = now()
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
  where m.sheet_id = ms.id and m.school_id = p_school
    and m.student_id = v_request.student_id
    and cs.subject_id = v_request.subject_id
    and (v_request.assessment_id is null or m.assessment_id = v_request.assessment_id);

  update public.correction_requests
  set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request;

  perform app.audit_event(p_school, 'approve_correction', 'correction_requests',
    p_request::text, null, jsonb_build_object('comment', p_comment));
  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 5. FEE CHANGE REQUESTS
-- admin_change_requests columns are (area, details, status, requested_by,
-- resolved_by, resolution_note) — the old insert used nonexistent columns.
-- ============================================================================

create or replace function public.admin_request_fee_change(
  p_school uuid,
  p_change_type text,
  p_old_value text,
  p_new_value text,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request_id uuid;
begin
  if not app.has_permission(p_school, 'fees.request') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into public.admin_change_requests (school_id, area, details, status, requested_by)
  values (
    p_school,
    'fee',
    concat_ws(' — ',
      nullif(concat_ws(': ', nullif(p_change_type, ''), nullif(concat_ws(' -> ', p_old_value, p_new_value), ' -> ')), ''),
      nullif(p_reason, '')),
    'pending',
    auth.uid()
  )
  returning id into v_request_id;

  perform app.audit_event(p_school, 'request_fee_change', 'admin_change_requests',
    v_request_id::text, null, jsonb_build_object('type', p_change_type));
  return jsonb_build_object('id', v_request_id, 'success', true);
end $$;

-- admin_change_requests.status check only allowed pending/resolved/rejected;
-- the decide RPC writes approved/rejected — widen the constraint.
alter table public.admin_change_requests
  drop constraint if exists admin_change_requests_status_check;
alter table public.admin_change_requests
  add constraint admin_change_requests_status_check
  check (status in ('pending','resolved','rejected','approved'));

-- ============================================================================
-- 6. NOTICES
-- school_notices.subject is NOT NULL and audience is checked to
-- ('parents','staff','all'); compose always wrote draft with no subject.
-- ============================================================================

drop function if exists public.admin_compose_notice(uuid, text, text, text, uuid[], text[], timestamptz);
create or replace function public.admin_compose_notice(
  p_school uuid,
  p_title text,
  p_body text,
  p_audience text,
  p_audience_ids uuid[] default null,
  p_channels text[] default array['inapp'],
  p_scheduled_at timestamptz default null,
  p_status text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_notice_id uuid;
  v_status text;
  v_audience text;
begin
  if not app.has_permission(p_school, 'notices.send') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  v_audience := case
    when p_audience in ('parents','staff','all') then p_audience
    else 'all' end;
  v_status := coalesce(
    case when p_status in ('sent','scheduled','draft') then p_status end,
    case when p_scheduled_at is not null then 'scheduled' else 'sent' end
  );

  insert into public.school_notices (
    school_id, subject, title, body, audience, audience_ids,
    channels, scheduled_at, status, sent_at, created_by
  ) values (
    p_school, p_title, p_title, p_body, v_audience, p_audience_ids,
    coalesce(p_channels, array['inapp']), p_scheduled_at, v_status, now(), auth.uid()
  )
  returning id into v_notice_id;

  perform app.audit_event(p_school, 'notice_compose', 'school_notices',
    v_notice_id::text, null, jsonb_build_object('title', p_title, 'status', v_status));
  return jsonb_build_object('id', v_notice_id, 'success', true);
end $$;

-- ============================================================================
-- 7. MESSAGE INBOX
-- message_inbox.status check is ('unread','read','replied','assigned'); widen
-- it for the portal statuses and fix assign/reply to target message_inbox
-- (the old versions updated the unrelated notifications table).
-- ============================================================================

alter table public.message_inbox
  drop constraint if exists message_inbox_status_check;
alter table public.message_inbox
  add constraint message_inbox_status_check
  check (status in ('unread','read','replied','assigned','open','answered','closed'));

create or replace function public.admin_set_message_status(
  p_school uuid,
  p_message uuid,
  p_status text,
  p_internal_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'messages.manage') then
    raise exception 'missing permission: messages.manage' using errcode = '42501';
  end if;
  if p_status not in ('open', 'answered', 'closed') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  update public.message_inbox set
    status = p_status,
    internal_note = coalesce(p_internal_note, internal_note)
  where id = p_message and school_id = p_school;

  if not found then
    raise exception 'message not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_assign_message(
  p_school uuid,
  p_message_id uuid,
  p_assigned_to uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'messages.manage') then
    raise exception 'missing permission: messages.manage' using errcode = '42501';
  end if;

  update public.message_inbox
  set assigned_to = p_assigned_to, status = 'assigned'
  where id = p_message_id and school_id = p_school;
end $$;

create or replace function public.admin_reply_message(
  p_school uuid,
  p_message_id uuid,
  p_body text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_reply_id uuid;
begin
  if not app.has_permission(p_school, 'messages.manage') then
    raise exception 'missing permission: messages.manage' using errcode = '42501';
  end if;

  insert into public.message_replies (school_id, message_id, sender_id, body)
  values (p_school, p_message_id, auth.uid(), p_body)
  returning id into v_reply_id;

  update public.message_inbox
  set status = 'answered'
  where id = p_message_id and school_id = p_school;

  return v_reply_id;
end $$;

-- ============================================================================
-- 8. ROLE ASSIGNMENT
-- membership_roles requires school_id and has no surrogate id column.
-- ============================================================================

create or replace function public.admin_assign_role(
  p_school uuid,
  p_user_id uuid,
  p_role_id uuid,
  p_starts_on date default current_date,
  p_ends_on date default null,
  p_scope jsonb default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_membership_id uuid;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;

  select id into v_membership_id
  from public.school_memberships
  where school_id = p_school and user_id = p_user_id;

  if v_membership_id is null then
    raise exception 'User is not a member of this school' using errcode = '42501';
  end if;

  insert into public.membership_roles (school_id, membership_id, role_id)
  values (p_school, v_membership_id, p_role_id)
  on conflict (membership_id, role_id) do nothing;

  perform app.audit_event(p_school, 'role_assign', 'membership_roles',
    v_membership_id::text, null,
    jsonb_build_object('user', p_user_id, 'role', p_role_id,
      'starts_on', p_starts_on, 'ends_on', p_ends_on, 'scope', p_scope));

  return v_membership_id;
end $$;

create or replace function public.admin_create_teacher_assignment(
  p_school uuid,
  p_teacher_membership_id uuid,
  p_class_id uuid,
  p_subject_id uuid,
  p_academic_year_id uuid
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_assignment_id uuid;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  insert into public.teaching_assignments (
    school_id, membership_id, class_id, subject_id, academic_year_id
  ) values (
    p_school, p_teacher_membership_id, p_class_id, p_subject_id, p_academic_year_id
  )
  on conflict (school_id, membership_id, class_id, subject_id, academic_year_id)
  do update set membership_id = excluded.membership_id
  returning id into v_assignment_id;

  return v_assignment_id;
end $$;

-- Assign (or re-assign) the teacher of a class+subject for the current year.
create or replace function public.admin_assign_teacher(
  p_school uuid,
  p_class_subject_id uuid,
  p_teacher_membership_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_class uuid;
  v_subject uuid;
  v_year uuid;
  v_was_class_teacher boolean;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  select cs.class_id, cs.subject_id, cs.academic_year_id
    into v_class, v_subject, v_year
  from public.class_subjects cs
  where cs.id = p_class_subject_id and cs.school_id = p_school;

  if v_class is null then
    raise exception 'class subject not found' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.teaching_assignments ta
    where ta.school_id = p_school and ta.class_id = v_class
      and ta.subject_id = v_subject and ta.academic_year_id = v_year
      and ta.is_class_teacher
  ) into v_was_class_teacher;

  delete from public.teaching_assignments ta
  where ta.school_id = p_school and ta.class_id = v_class
    and ta.subject_id = v_subject and ta.academic_year_id = v_year;

  insert into public.teaching_assignments (
    school_id, membership_id, class_id, subject_id, academic_year_id, is_class_teacher
  ) values (
    p_school, p_teacher_membership_id, v_class, v_subject, v_year, v_was_class_teacher
  );
end $$;

-- Assign a class teacher. subject_id is NOT NULL on teaching_assignments, so
-- when no subject is given we reuse the class's first subject assignment.
create or replace function public.admin_assign_class_teacher(
  p_school uuid,
  p_class uuid,
  p_teacher_membership uuid,
  p_subject uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year uuid;
  v_subject uuid;
  v_assignment_id uuid;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  v_year := app.current_year_id(p_school);
  if v_year is null then
    raise exception 'no current academic year' using errcode = 'P0002';
  end if;

  v_subject := coalesce(
    p_subject,
    (select cs.subject_id from public.class_subjects cs
     where cs.school_id = p_school and cs.class_id = p_class
       and cs.academic_year_id = v_year
     order by cs.created_at limit 1)
  );

  if v_subject is null then
    raise exception 'class has no subject assignments for the current year' using errcode = 'P0002';
  end if;

  insert into public.teaching_assignments (
    school_id, membership_id, class_id, subject_id, academic_year_id, is_class_teacher
  ) values (
    p_school, p_teacher_membership, p_class, v_subject, v_year, true
  )
  on conflict (school_id, membership_id, class_id, subject_id, academic_year_id)
  do update set is_class_teacher = true
  returning id into v_assignment_id;

  perform app.audit_event(p_school, 'assign_class_teacher', 'teaching_assignments',
    v_assignment_id::text, null,
    jsonb_build_object('class_id', p_class, 'teacher_membership', p_teacher_membership));
  return jsonb_build_object('id', v_assignment_id, 'success', true);
end $$;

-- ============================================================================
-- 9. TERMS LOCKING
-- terms.status check only allowed ('open','closed'); the lock RPCs wrote
-- 'locked'/'active' and referenced nonexistent locked_at/locked_by columns.
-- ============================================================================

alter table public.terms
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by uuid;

alter table public.terms drop constraint if exists terms_status_check;
alter table public.terms
  add constraint terms_status_check check (status in ('open','closed','locked'));

create or replace function public.admin_lock_term(
  p_school uuid,
  p_term uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update public.terms
  set status = 'locked', locked_at = now(), locked_by = app.current_membership_id(p_school)
  where id = p_term and school_id = p_school;

  perform app.audit_event(p_school, 'lock_term', 'terms', p_term::text,
    null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_unlock_term(
  p_school uuid,
  p_term uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update public.terms
  set status = 'open', locked_at = null, locked_by = null
  where id = p_term and school_id = p_school;

  perform app.audit_event(p_school, 'unlock_term', 'terms', p_term::text,
    null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_set_term_status(
  p_school uuid,
  p_term_id uuid,
  p_status text,
  p_reason text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_status text;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  v_status := case lower(coalesce(p_status, 'open'))
    when 'locked' then 'locked'
    when 'closed' then 'closed'
    else 'open' end;

  update public.terms
  set status = v_status,
      locked_at = case when v_status = 'locked' then now() else locked_at end,
      locked_by = case when v_status = 'locked' then app.current_membership_id(p_school) else locked_by end
  where id = p_term_id and school_id = p_school;
end $$;

-- ============================================================================
-- 10. MARKS REMINDER
-- mark_sheets links to subjects through class_subjects, not directly.
-- ============================================================================

create or replace function public.admin_send_reminder(
  p_school uuid,
  p_mark_sheet uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_teacher_membership uuid;
  v_teacher_email text;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select ta.membership_id into v_teacher_membership
  from public.teaching_assignments ta
  join public.mark_sheets ms on ms.class_subject_id = (
      select cs.id from public.class_subjects cs
      where cs.school_id = p_school and cs.class_id = ta.class_id and cs.subject_id = ta.subject_id
      limit 1
    )
  join public.class_subjects cs2 on cs2.id = ms.class_subject_id
  where ms.id = p_mark_sheet
    and ta.school_id = p_school
    and ta.class_id = cs2.class_id
    and ta.subject_id = cs2.subject_id
    and ta.academic_year_id = cs2.academic_year_id
  limit 1;

  if v_teacher_membership is null then
    raise exception 'no teacher assigned' using errcode = 'P0002';
  end if;

  select pr.email::text into v_teacher_email
  from public.school_memberships sm
  join public.profiles pr on pr.id = sm.user_id
  where sm.id = v_teacher_membership;

  perform app.audit_event(p_school, 'send_reminder', 'mark_sheets', p_mark_sheet::text,
    null, jsonb_build_object('teacher_email', v_teacher_email));
  return jsonb_build_object('success', true, 'teacher_email', v_teacher_email);
end $$;

-- ============================================================================
-- 11. REPORT CARDS
-- student_enrolments.status is 'enrolled' (not 'active') and report_cards
-- had no 'withdrawn' status.
-- ============================================================================

alter table public.report_cards drop constraint if exists report_cards_status_check;
alter table public.report_cards
  add constraint report_cards_status_check
  check (status in ('draft','approved','published','superseded','withdrawn'));

create or replace function public.admin_publish_report_cards(
  p_school uuid,
  p_class_id uuid,
  p_term_id uuid
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'reportcards.publish') then
    raise exception 'missing permission: reportcards.publish' using errcode = '42501';
  end if;

  update public.report_cards rc
  set status = 'published', published_at = now(), updated_at = now()
  from public.student_enrolments se
  where rc.student_id = se.student_id
    and se.class_id = p_class_id
    and se.school_id = p_school
    and se.status = 'enrolled'
    and rc.school_id = p_school
    and rc.term_id = p_term_id
    and rc.status in ('draft', 'approved');

  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.admin_withdraw_report_cards(
  p_school uuid,
  p_class_id uuid,
  p_term_id uuid,
  p_reason text
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'reportcards.withdraw') then
    raise exception 'missing permission: reportcards.withdraw' using errcode = '42501';
  end if;

  update public.report_cards rc
  set status = 'withdrawn', updated_at = now()
  from public.student_enrolments se
  where rc.student_id = se.student_id
    and se.class_id = p_class_id
    and se.school_id = p_school
    and se.status = 'enrolled'
    and rc.school_id = p_school
    and rc.term_id = p_term_id
    and rc.status = 'published';

  get diagnostics v_count = row_count;
  perform app.audit_event(p_school, 'withdraw_report_cards', 'report_cards',
    p_class_id::text, null, jsonb_build_object('term', p_term_id, 'reason', p_reason));
  return v_count;
end $$;

-- ============================================================================
-- 12. IMPORT BATCHES
-- status 'processing' violated the check constraint; commit never recorded
-- entity_id so rollback could not find created students.
-- ============================================================================

create or replace function public.admin_create_import_batch(
  p_school uuid,
  p_kind text,
  p_file_name text,
  p_total_rows int
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_batch_id uuid;
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  insert into public.import_batches (school_id, kind, status, created_by)
  values (p_school, p_kind, 'preview', auth.uid())
  returning id into v_batch_id;

  return v_batch_id;
end $$;

create or replace function public.admin_commit_import(
  p_school uuid,
  p_batch_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_imported int := 0;
  v_failed int := 0;
  v_row record;
  v_student_id uuid;
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  for v_row in select * from public.import_rows where batch_id = p_batch_id and school_id = p_school loop
    if jsonb_array_length(v_row.errors) = 0 then
      insert into public.students (
        school_id, admission_no, first_name, middle_name, last_name,
        dob, gender, status, enrolled_on
      ) values (
        p_school,
        v_row.raw ->> 'admission_no',
        v_row.raw ->> 'first_name',
        v_row.raw ->> 'middle_name',
        v_row.raw ->> 'last_name',
        (v_row.raw ->> 'dob')::date,
        v_row.raw ->> 'gender',
        'active',
        current_date
      )
      on conflict (school_id, admission_no) do nothing
      returning id into v_student_id;

      if v_student_id is null then
        select s.id into v_student_id from public.students s
        where s.school_id = p_school and s.admission_no = v_row.raw ->> 'admission_no';
      end if;

      update public.import_rows set entity_id = v_student_id
      where id = v_row.id;

      v_imported := v_imported + 1;
    else
      v_failed := v_failed + 1;
    end if;
  end loop;

  update public.import_batches
  set status = 'committed', committed_at = now()
  where id = p_batch_id;

  return jsonb_build_object('imported', v_imported, 'failed', v_failed);
end $$;

-- ============================================================================
-- 13. MISC FIXES
-- ============================================================================

-- auth.mfa_factors may not exist outside real Supabase; guard the delete.
create or replace function public.admin_reset_user_mfa(
  p_school uuid,
  p_user_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  if to_regclass('auth.mfa_factors') is not null then
    delete from auth.mfa_factors where user_id = p_user_id;
  end if;
end $$;

-- Events: add audience so the portal can target staff/parents.
drop function if exists public.admin_create_event(uuid, text, text, date, text);
create or replace function public.admin_create_event(
  p_school uuid,
  p_title text,
  p_description text,
  p_event_date date,
  p_event_type text default 'event',
  p_audience text default 'all'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_event_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.school_events (school_id, title, description, event_date, event_type, audience)
  values (
    p_school, p_title, p_description, p_event_date, p_event_type,
    case when p_audience in ('staff','parents','all') then p_audience else 'all' end
  )
  returning id into v_event_id;

  return v_event_id;
end $$;

-- ============================================================================
-- 14. GRANTS
-- ============================================================================

grant execute on function public.admin_create_student(uuid, text, text, text, date, text, text, uuid, date, uuid) to authenticated;
grant execute on function public.admin_change_student_class(uuid, uuid, uuid, date) to authenticated;
grant execute on function public.admin_record_attendance(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.admin_verify_guardian_link(uuid, uuid, boolean, text) to authenticated;
grant execute on function public.admin_unlink_guardian(uuid, uuid, text) to authenticated;
grant execute on function public.admin_link_guardian(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.admin_add_guardian(uuid, uuid, text, text, text, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.admin_approve_correction(uuid, uuid, text) to authenticated;
grant execute on function public.admin_request_fee_change(uuid, text, text, text, text) to authenticated;
grant execute on function public.admin_compose_notice(uuid, text, text, text, uuid[], text[], timestamptz, text) to authenticated;
grant execute on function public.admin_set_message_status(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_assign_message(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_reply_message(uuid, uuid, text) to authenticated;
grant execute on function public.admin_assign_role(uuid, uuid, uuid, date, date, jsonb) to authenticated;
grant execute on function public.admin_create_teacher_assignment(uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_assign_teacher(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_assign_class_teacher(uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_lock_term(uuid, uuid, text) to authenticated;
grant execute on function public.admin_unlock_term(uuid, uuid, text) to authenticated;
grant execute on function public.admin_set_term_status(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_send_reminder(uuid, uuid) to authenticated;
grant execute on function public.admin_publish_report_cards(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_withdraw_report_cards(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.admin_create_import_batch(uuid, text, text, int) to authenticated;
grant execute on function public.admin_commit_import(uuid, uuid) to authenticated;
grant execute on function public.admin_reset_user_mfa(uuid, uuid) to authenticated;
grant execute on function public.admin_create_event(uuid, text, text, date, text, text) to authenticated;

-- ============================================================================
-- 15. COMMS FEED — sender_type is parent/staff/student, not guardian
-- ============================================================================

create or replace function public.admin_comms_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year uuid := app.current_year_id(p_school);
  v_term uuid := app.current_term_id(p_school);
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'notices', coalesce((
      select jsonb_agg(row_to_json(d) order by d."timestamp" desc)
      from (
        select
          n.id,
          coalesce(n.title, n.subject) as "title",
          case
            when n.audience_ids is not null then 'Selected recipients'
            when n.audience = 'parents' then 'All Parents'
            when n.audience = 'staff' then 'All Staff'
            else 'All School'
          end as "audience",
          case
            when n.channels @> array['sms']::text[] and n.channels @> array['inapp']::text[] then 'In-App & SMS'
            when n.channels @> array['sms']::text[] then 'SMS'
            else 'In-App'
          end as "channel",
          case n.status when 'draft' then 'Draft' when 'scheduled' then 'Scheduled' else 'Sent' end as "status",
          coalesce(n.scheduled_at, n.sent_at) as "timestamp",
          (select dr.delivered_count from public.delivery_reports dr
           where dr.notice_id = n.id and dr.school_id = p_school
           order by dr.created_at desc limit 1) as "deliveredCount",
          (select dr.failed_count from public.delivery_reports dr
           where dr.notice_id = n.id and dr.school_id = p_school
           order by dr.created_at desc limit 1) as "failedCount",
          null::int as "readCount",
          n.body,
          null::text as "attachmentName"
        from public.school_notices n
        where n.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'inbox', coalesce((
      select jsonb_agg(row_to_json(d) order by d."time" desc)
      from (
        select
          mi.id,
          coalesce(pr.full_name, 'Unknown') ||
            case mi.sender_type when 'parent' then ' (Parent)' else ' (Staff)' end as "sender",
          case mi.sender_type when 'parent' then 'Parent' else 'Staff' end as "senderRole",
          mi.subject,
          left(mi.body, 140) as "preview",
          coalesce(ap.full_name, 'Unassigned') as "assignedTo",
          case mi.status when 'answered' then 'Answered' when 'closed' then 'Closed' else 'Open' end as "status",
          mi.created_at as "time",
          mi.internal_note as "internalNote"
        from public.message_inbox mi
        left join public.profiles pr on pr.id = mi.sender_id
        left join public.profiles ap on ap.id = mi.assigned_to
        where mi.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'events', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date")
      from (
        select
          e.id,
          e.title,
          e.event_date as "date",
          case e.event_type
            when 'holiday' then 'Holiday'
            when 'meeting' then 'Meeting'
            when 'exam' then 'Exam'
            else 'Academic'
          end as "category",
          case e.audience
            when 'staff' then 'Staff Only'
            when 'parents' then 'Parents & Staff'
            else 'All School'
          end as "audience"
        from public.school_events e
        where e.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'fee_requests', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date" desc)
      from (
        select
          acr.id,
          acr.details as "title",
          coalesce(pr.full_name, 'Staff') as "requestedBy",
          acr.created_at as "date",
          case acr.status when 'approved' then 'Implemented' else 'Under Review' end as "status",
          coalesce(acr.resolution_note, '') as "note"
        from public.admin_change_requests acr
        left join public.profiles pr on pr.id = acr.requested_by
        where acr.school_id = p_school and acr.area = 'fee'
      ) d
    ), '[]'::jsonb),

    'payment_receipts', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date" desc)
      from (
        select
          r.id,
          r.receipt_no as "receiptNo",
          (st.first_name || ' ' || st.last_name) as "studentName",
          coalesce(c.name, 'Unassigned') as "className",
          round(p.amount_pesewas / 100.0, 2) as "amount",
          coalesce(p.method, 'Cashier Office') as "method",
          r.issued_at as "date",
          case when p.status = 'verified' then 'Confirmed' else 'Pending' end as "status"
        from public.receipts r
        join public.payments p on p.id = r.payment_id and p.school_id = r.school_id
        join public.students st on st.id = p.student_id and st.school_id = p.school_id
        left join lateral (
          select se2.class_id from public.student_enrolments se2
          where se2.student_id = st.id and se2.school_id = p_school and se2.status = 'enrolled'
          order by (v_year is not null and se2.academic_year_id = v_year) desc, se2.created_at desc
          limit 1
        ) se on true
        left join public.classes c on c.id = se.class_id and c.school_id = p_school
        where r.school_id = p_school
        order by r.issued_at desc
        limit 100
      ) d
    ), '[]'::jsonb),

    'data_history', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          ib.id::text as id,
          'Import' as "type",
          'Student import batch (' || ib.kind || ')' as "title",
          coalesce(pr.full_name, 'Staff') as "actor",
          ib.created_at as "timestamp",
          (select count(*)::int from public.import_rows ir where ir.batch_id = ib.id) as "rowCount",
          case when ib.status = 'rolled_back' then 'Undone' else 'Completed' end as "status"
        from public.import_batches ib
        left join public.profiles pr on pr.id = ib.created_by
        where ib.school_id = p_school
        union all
        select
          el.id::text as id,
          'Export' as "type",
          coalesce(el.report_key, 'Report export') as "title",
          coalesce(pr.full_name, 'Staff') as "actor",
          el.created_at as "timestamp",
          coalesce((el.filters->>'row_count')::int, 0) as "rowCount",
          'Completed' as "status"
        from public.export_log el
        left join public.profiles pr on pr.id = el.exported_by
        where el.school_id = p_school
        order by 5 desc
        limit 50
      ) d
    ), '[]'::jsonb),

    'fee_structures', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          fs.id,
          coalesce(l.name, c.name, fs.name) as "classLevel",
          coalesce(sum(fsi.amount_pesewas) filter (where fi.name ilike '%tuition%') / 100.0, 0) as "tuition",
          coalesce(sum(fsi.amount_pesewas) filter (where fi.name ilike '%development%' or fi.name ilike '%levy%') / 100.0, 0) as "development",
          coalesce(sum(fsi.amount_pesewas) filter (where fi.name ilike '%exam%') / 100.0, 0) as "examFee",
          coalesce(sum(fsi.amount_pesewas) / 100.0, 0) as "total",
          coalesce((
            select string_agg(dr.name, ', ')
            from public.discount_rules dr
            where dr.school_id = p_school and dr.active
          ), 'None') as "discountRule"
        from public.fee_structures fs
        left join public.levels l on l.id = fs.level_id and l.school_id = fs.school_id
        left join public.classes c on c.id = fs.class_id and c.school_id = fs.school_id
        left join public.fee_structure_items fsi on fsi.structure_id = fs.id and fsi.school_id = fs.school_id
        left join public.fee_items fi on fi.id = fsi.fee_item_id and fi.school_id = fsi.school_id
        where fs.school_id = p_school
        group by fs.id, l.name, c.name, fs.name
      ) d
    ), '[]'::jsonb),

    'absence_follow_ups', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          'af-' || af.student_id as id,
          af.student_id as "studentId",
          (st.first_name || ' ' || st.last_name) as "studentName",
          coalesce(c.name, 'Unassigned') as "className",
          3 as "consecutiveDays",
          'Consecutive absences this term' as "pattern",
          af.followed_up as "followedUp",
          af.last_contacted as "lastContacted"
        from public.absence_followups af
        join public.students st on st.id = af.student_id and st.school_id = af.school_id
        left join lateral (
          select se2.class_id from public.student_enrolments se2
          where se2.student_id = st.id and se2.school_id = p_school and se2.status = 'enrolled'
          order by (v_year is not null and se2.academic_year_id = v_year) desc, se2.created_at desc
          limit 1
        ) se on true
        left join public.classes c on c.id = se.class_id and c.school_id = p_school
        where af.school_id = p_school and af.followed_up = false
      ) d
    ), '[]'::jsonb)
  );
end $$;

grant execute on function public.admin_comms_feed(uuid) to authenticated;

-- ============================================================================
-- 16. ACADEMICS FEED — terms.locked must treat 'locked' status as locked
-- ============================================================================
-- Replaces the 0030 wrapper; keeps the subjects override and adds a terms
-- override where locked = status in ('closed','locked').

create or replace function public.admin_academics_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_year uuid := app.current_year_id(p_school);
  v_term uuid := app.current_term_id(p_school);
begin
  v_base := public.admin_academics_feed_v2(p_school);

  return v_base || jsonb_build_object(
    'terms', coalesce((
      select jsonb_agg(row_to_json(d) order by d."startDate")
      from (
        select
          t.id,
          y.name as "year",
          t.name,
          t.starts_on as "startDate",
          t.ends_on as "endDate",
          (t.id = v_term) as "isCurrent",
          (t.status in ('closed','locked')) as "locked"
        from public.terms t
        join public.academic_years y on y.id = t.academic_year_id and y.school_id = t.school_id
        where t.school_id = p_school
      ) d
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          cs.id,
          cs.class_id as "classId",
          cs.subject_id as "subjectId",
          s.code,
          s.name,
          case when s.is_compulsory then 'Core' else 'Elective' end as "type",
          c.name as "className",
          coalesce((
            select pr.full_name
            from public.teaching_assignments ta
            join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
            join public.profiles pr on pr.id = m.user_id
            where ta.class_id = cs.class_id and ta.subject_id = cs.subject_id
              and ta.school_id = p_school and ta.academic_year_id = v_year
            limit 1
          ), 'Unassigned') as "teacher",
          greatest(1, round(coalesce(cs.weight, 1) * 100))::int as "weighting"
        from public.class_subjects cs
        join public.subjects s on s.id = cs.subject_id and s.school_id = cs.school_id
        join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
        where cs.school_id = p_school
          and (v_year is null or cs.academic_year_id = v_year)
        order by c.name, s.name
      ) d
    ), '[]'::jsonb)
  );
end $$;

grant execute on function public.admin_academics_feed(uuid) to authenticated;
