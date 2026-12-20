-- 0044: Harden SECURITY DEFINER admin RPCs, enforce separation of duties,
--       and replace remaining placeholder RPCs.

-- ============================================================================
-- 1. ROLE & USER MANAGEMENT HARDENING
-- ============================================================================

-- Prevent cross-school permission tampering and system-role mutation.
create or replace function public.admin_set_role_permission(
  p_school uuid,
  p_role uuid,
  p_permission text,
  p_enabled boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_is_system boolean;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;

  select r.is_system into v_is_system
  from public.roles r
  where r.id = p_role and r.school_id = p_school;
  if not found then
    raise exception 'role not found in this school' using errcode = 'P0002';
  end if;
  if v_is_system then
    raise exception 'system roles cannot be edited; clone the role instead' using errcode = '42501';
  end if;

  if not exists (select 1 from public.permissions p where p.key = p_permission) then
    raise exception 'unknown permission: %', p_permission using errcode = '22023';
  end if;

  if p_enabled and not app.has_permission(p_school, p_permission) then
    raise exception 'cannot grant permission you do not hold: %', p_permission using errcode = '42501';
  end if;

  if p_enabled then
    insert into public.role_permissions (role_id, permission_key)
    values (p_role, p_permission)
    on conflict do nothing;
  else
    delete from public.role_permissions
    where role_id = p_role and permission_key = p_permission;
  end if;

  perform app.audit_event(p_school, 'role_permission', 'role_permissions', p_role::text, null,
    jsonb_build_object('permission', p_permission, 'enabled', p_enabled));
  return jsonb_build_object('success', true);
end $$;

-- Scope role assignment to roles owned by p_school and within caller's grant.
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

  if not exists (
    select 1 from public.roles r where r.id = p_role_id and r.school_id = p_school
  ) then
    raise exception 'role not found in this school' using errcode = 'P0002';
  end if;

  if not app.role_grants_within_caller(p_school, array[p_role_id]) then
    raise exception 'cannot assign role with permissions you do not hold' using errcode = '42501';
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

-- Scope role removal to roles owned by p_school and audit it.
create or replace function public.admin_remove_role(
  p_school uuid,
  p_user_id uuid,
  p_role_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_membership_id uuid;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.roles r where r.id = p_role_id and r.school_id = p_school
  ) then
    raise exception 'role not found in this school' using errcode = 'P0002';
  end if;

  if not app.role_grants_within_caller(p_school, array[p_role_id]) then
    raise exception 'cannot remove role with permissions you do not hold' using errcode = '42501';
  end if;

  select sm.id into v_membership_id
  from public.school_memberships sm
  where sm.school_id = p_school and sm.user_id = p_user_id;

  if v_membership_id is null then
    raise exception 'User is not a member of this school' using errcode = 'P0002';
  end if;

  delete from public.membership_roles mr
  where mr.school_id = p_school
    and mr.membership_id = v_membership_id
    and mr.role_id = p_role_id;

  perform app.audit_event(p_school, 'role_remove', 'membership_roles',
    v_membership_id::text, null,
    jsonb_build_object('user', p_user_id, 'role', p_role_id));
end $$;

-- Prevent cross-school MFA deletion; verify target belongs only to this school
-- (or disallow wiping global MFA when user holds active memberships elsewhere).
create or replace function public.admin_reset_user_mfa(
  p_school uuid,
  p_user_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = p_user_id
  ) then
    raise exception 'user is not a member of this school' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.school_memberships m
    where m.user_id = p_user_id and m.school_id <> p_school and m.status = 'active'
  ) then
    raise exception 'cannot reset global MFA for a user active in another school' using errcode = '42501';
  end if;

  if to_regclass('auth.mfa_factors') is not null then
    delete from auth.mfa_factors where user_id = p_user_id;
  end if;

  perform app.audit_event(p_school, 'mfa_reset', 'auth.mfa_factors', p_user_id::text, null, '{}'::jsonb);
end $$;

-- Enforce role_grants_within_caller on admin_invite_user, reuse existing users
-- cleanly, create auth.identities when inserting new auth users, and enqueue outbox invite.
create or replace function public.admin_invite_user(
  p_school uuid,
  p_email text,
  p_full_name text,
  p_role text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role_id uuid;
  v_user_id uuid;
  v_membership_id uuid;
begin
  if not app.has_permission(p_school, 'users.invite') then
    raise exception 'missing permission: users.invite' using errcode = '42501';
  end if;
  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'valid email is required' using errcode = '22023';
  end if;

  select r.id into v_role_id
  from public.roles r
  where r.school_id = p_school
    and (r.name = p_role or r.key = lower(p_role))
  limit 1;
  if v_role_id is null then
    raise exception 'role not found in this school: %', p_role using errcode = 'P0002';
  end if;

  if not app.role_grants_within_caller(p_school, array[v_role_id]) then
    raise exception 'cannot assign roles with permissions you do not hold' using errcode = '42501';
  end if;

  select u.id into v_user_id from auth.users u where lower(u.email) = v_email limit 1;
  if v_user_id is null then
    insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (
      gen_random_uuid(),
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_email,
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', coalesce(nullif(trim(p_full_name), ''), 'Staff member')),
      now(),
      now()
    )
    returning id into v_user_id;

    if to_regclass('auth.identities') is not null then
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
      values (
        gen_random_uuid(),
        v_user_id,
        v_email,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email),
        'email',
        now(),
        now()
      )
      on conflict do nothing;
    end if;
  end if;

  insert into public.profiles (id, full_name, email, kind)
  values (v_user_id, coalesce(nullif(trim(p_full_name), ''), 'Staff member'), v_email, 'staff')
  on conflict (id) do update set
    full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name),
    email = coalesce(public.profiles.email, excluded.email);

  insert into public.school_memberships (school_id, user_id, status, invited_by)
  values (p_school, v_user_id, 'invited', (select auth.uid()))
  on conflict (school_id, user_id) do nothing
  returning id into v_membership_id;

  if v_membership_id is null then
    select id into v_membership_id from public.school_memberships
    where school_id = p_school and user_id = v_user_id;
  end if;

  insert into public.membership_roles (school_id, membership_id, role_id)
  values (p_school, v_membership_id, v_role_id)
  on conflict (membership_id, role_id) do nothing;

  insert into public.outbox (school_id, channel, to_address, template_key, payload, idempotency_key)
  values (
    p_school, 'email', v_email, 'staff_invite',
    jsonb_build_object('membership_id', v_membership_id, 'school_id', p_school, 'role', p_role),
    'invite:' || v_membership_id::text
  )
  on conflict (idempotency_key) do nothing;

  perform app.audit_event(p_school, 'invite_user', 'school_memberships', v_membership_id::text,
    null, jsonb_build_object('email', v_email, 'role', p_role, 'role_id', v_role_id));

  return jsonb_build_object('user_id', v_user_id, 'membership_id', v_membership_id, 'success', true);
end $$;

-- Scope password reset & signout everywhere to members of p_school, and
-- enqueue outbox / revoke auth sessions where available.
create or replace function public.admin_send_password_reset(
  p_school uuid,
  p_user uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_email text;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select u.email::text into v_email
  from public.school_memberships m
  join auth.users u on u.id = m.user_id
  where m.school_id = p_school and m.user_id = p_user;

  if v_email is null then
    raise exception 'user not found in this school' using errcode = 'P0002';
  end if;

  insert into public.outbox (school_id, channel, to_address, template_key, payload)
  values (
    p_school, 'email', v_email, 'password_reset',
    jsonb_build_object('user_id', p_user, 'requested_by', (select auth.uid()))
  );

  perform app.audit_event(p_school, 'send_password_reset', 'auth.users', p_user::text,
    null, jsonb_build_object('email', v_email));

  return jsonb_build_object('success', true, 'email', v_email);
end $$;

create or replace function public.admin_signout_everywhere(
  p_school uuid,
  p_user uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_revoked int := 0;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = p_user
  ) then
    raise exception 'user not found in this school' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.school_memberships m
    where m.user_id = p_user and m.school_id <> p_school and m.status = 'active'
  ) then
    raise exception 'cannot revoke global sessions for a user active in another school' using errcode = '42501';
  end if;

  if to_regclass('auth.sessions') is not null then
    delete from auth.sessions where user_id = p_user;
    get diagnostics v_revoked = row_count;
  end if;

  if to_regclass('auth.refresh_tokens') is not null then
    delete from auth.refresh_tokens where user_id = p_user::text;
  end if;

  perform app.audit_event(p_school, 'signout_everywhere', 'auth.users', p_user::text,
    null, jsonb_build_object('sessions_revoked', v_revoked));

  return jsonb_build_object('success', true, 'sessions_revoked', v_revoked);
end $$;

-- ============================================================================
-- 2. MESSAGE REPLY + IMPORT COMMIT TENANCY HARDENING
-- ============================================================================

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

  if not exists (
    select 1 from public.message_inbox where id = p_message_id and school_id = p_school
  ) then
    raise exception 'message not found in this school' using errcode = 'P0002';
  end if;

  insert into public.message_replies (school_id, message_id, sender_id, body)
  values (p_school, p_message_id, (select auth.uid()), p_body)
  returning id into v_reply_id;

  update public.message_inbox
  set status = 'answered'
  where id = p_message_id and school_id = p_school;

  return v_reply_id;
end $$;

-- ============================================================================
-- 3. SEPARATION OF DUTIES ON MARK APPROVALS & CORRECTIONS
-- ============================================================================

create or replace function public.admin_approve_mark_sheet(
  p_school uuid,
  p_mark_sheet_id uuid,
  p_comments text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sheet public.mark_sheets%rowtype;
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;

  select * into v_sheet from public.mark_sheets
  where id = p_mark_sheet_id and school_id = p_school for update;
  if not found then
    raise exception 'mark sheet not found' using errcode = 'P0002';
  end if;
  if v_sheet.status <> 'submitted' then
    raise exception 'only submitted mark sheets can be approved' using errcode = 'P0001';
  end if;
  if v_sheet.submitted_by = (select auth.uid()) then
    raise exception 'approver cannot be the submitter' using errcode = '42501';
  end if;

  update public.mark_sheets
  set
    status = 'approved',
    reviewed_by = (select auth.uid()),
    reviewed_at = now(),
    review_comment = p_comments,
    updated_at = now()
  where id = p_mark_sheet_id and school_id = p_school;

  perform app.audit_event(p_school, 'marks.approved', 'mark_sheets', p_mark_sheet_id::text,
    null, jsonb_build_object('comment', p_comments));
end $$;

create or replace function public.admin_approve_correction(
  p_school uuid,
  p_request uuid,
  p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request public.correction_requests%rowtype;
  v_requester_user uuid;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select * into v_request from public.correction_requests
  where id = p_request and school_id = p_school for update;
  if v_request.id is null then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'request already decided' using errcode = '22023';
  end if;

  select sm.user_id into v_requester_user
  from public.school_memberships sm
  where sm.id = v_request.requested_by and sm.school_id = p_school;

  if v_request.requested_by = (select auth.uid()) or v_requester_user = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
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
  set status = 'approved', reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_request and school_id = p_school;

  perform app.audit_event(p_school, 'approve_correction', 'correction_requests',
    p_request::text, null, jsonb_build_object('comment', p_comment));
  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 4. REPLACE PLACEHOLDER & BROKEN ACADEMIC RPCs
-- ============================================================================

-- Real teacher assignment upsert (replaces 0020 notice placeholder).
create or replace function public.admin_assign_teacher(
  p_school uuid,
  p_class_subject_id uuid,
  p_teacher_membership_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cs public.class_subjects%rowtype;
begin
  if not (app.has_permission(p_school, 'users.manage')
       or app.has_permission(p_school, 'classes.manage')) then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  select * into v_cs from public.class_subjects
  where id = p_class_subject_id and school_id = p_school;
  if not found then
    raise exception 'class subject not found in this school' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.school_memberships m
    where m.id = p_teacher_membership_id and m.school_id = p_school and m.status = 'active'
  ) then
    raise exception 'teacher membership not active in this school' using errcode = 'P0002';
  end if;

  insert into public.teaching_assignments (
    school_id, membership_id, class_id, subject_id, academic_year_id
  ) values (
    p_school, p_teacher_membership_id, v_cs.class_id, v_cs.subject_id, v_cs.academic_year_id
  )
  on conflict (school_id, membership_id, class_id, subject_id, academic_year_id) do nothing;

  perform app.audit_event(p_school, 'teacher_assigned', 'teaching_assignments',
    p_class_subject_id::text, null,
    jsonb_build_object('membership_id', p_teacher_membership_id, 'class_id', v_cs.class_id, 'subject_id', v_cs.subject_id));
end $$;

-- Real ranking/position calculation delegating to compute_term_results().
create or replace function public.admin_calculate_positions(
  p_school uuid,
  p_term uuid,
  p_class uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
  v_released boolean := false;
begin
  if not (app.has_permission(p_school, 'marks.approve')
       or app.has_permission(p_school, 'reportcards.publish')) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if not exists (select 1 from public.terms where id = p_term and school_id = p_school) then
    raise exception 'term not found in this school' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.classes where id = p_class and school_id = p_school) then
    raise exception 'class not found in this school' using errcode = 'P0002';
  end if;

  v_count := public.compute_term_results(p_term, p_class);
  v_released := app.ranking_released(p_school, p_term, p_class);

  if v_released then
    update public.term_results
    set ranking_status = case
      when exists (
        select 1 from public.ranking_waivers w
        where w.school_id = p_school and w.term_id = p_term and w.class_id = p_class
      ) then 'waived'
      else 'available'
    end
    where school_id = p_school and term_id = p_term and class_id = p_class and superseded_at is null;
  end if;

  return jsonb_build_object(
    'class_id', p_class,
    'term_id', p_term,
    'students_processed', v_count,
    'rankings_released', v_released,
    'success', true
  );
end $$;

-- Fix broken m.mark_sheet_id / ms.class_id references from 0038.
create or replace function public.admin_class_broadsheet(
  p_school uuid,
  p_class uuid,
  p_term uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (app.has_permission(p_school, 'marks.view')
       or app.has_permission(p_school, 'results.view')) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'total_score', coalesce(sum(m.score), 0),
    'average_score', coalesce(avg(m.score), 0)
  )
  from public.students s
  join public.student_enrolments se
    on se.student_id = s.id and se.school_id = s.school_id and se.status = 'enrolled'
  left join (
    select m.student_id, m.score
    from public.marks m
    join public.mark_sheets ms
      on ms.id = m.sheet_id and ms.school_id = m.school_id
    where m.school_id = p_school
      and m.status = 'entered'
      and ms.term_id = p_term
  ) m on m.student_id = s.id
  where s.school_id = p_school
    and se.class_id = p_class
    and s.status = 'active'
  group by s.id, s.first_name, s.last_name, s.admission_no
  order by avg(m.score) desc nulls last;
end $$;

create or replace function public.admin_class_capacity(
  p_school uuid,
  p_class uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_capacity int;
  v_enrolled int;
begin
  if not (app.has_permission(p_school, 'classes.view')
       or app.has_permission(p_school, 'classes.manage')) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select capacity into v_capacity from public.classes where id = p_class and school_id = p_school;
  if not found then
    raise exception 'class not found in this school' using errcode = 'P0002';
  end if;

  select count(*) into v_enrolled
  from public.student_enrolments se
  join public.students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school and se.class_id = p_class and se.status = 'enrolled' and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'capacity', v_capacity,
    'enrolled', v_enrolled,
    'available', case when v_capacity is null then null else v_capacity - v_enrolled end
  );
end $$;

create or replace function public.admin_results_processing(
  p_school uuid,
  p_term uuid,
  p_class uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_students int;
  v_marks int;
  v_avg numeric;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select count(distinct se.student_id) into v_students
  from public.student_enrolments se
  join public.students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school
    and (p_class is null or se.class_id = p_class)
    and se.status = 'enrolled'
    and s.status = 'active';

  select count(*), avg(m.score) into v_marks, v_avg
  from public.marks m
  join public.mark_sheets ms on ms.id = m.sheet_id and ms.school_id = m.school_id
  join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
  where m.school_id = p_school
    and ms.term_id = p_term
    and m.status = 'entered'
    and (p_class is null or cs.class_id = p_class);

  return jsonb_build_object(
    'term_id', p_term,
    'class_id', p_class,
    'students', coalesce(v_students, 0),
    'marks_entered', coalesce(v_marks, 0),
    'average_score', v_avg
  );
end $$;

-- Ensure explicit grants remain intact
revoke execute on function public.admin_set_role_permission(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.admin_set_role_permission(uuid, uuid, text, boolean) to authenticated;
revoke execute on function public.admin_assign_role(uuid, uuid, uuid, date, date, jsonb) from public, anon;
grant execute on function public.admin_assign_role(uuid, uuid, uuid, date, date, jsonb) to authenticated;
revoke execute on function public.admin_remove_role(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_remove_role(uuid, uuid, uuid) to authenticated;
revoke execute on function public.admin_reset_user_mfa(uuid, uuid) from public, anon;
grant execute on function public.admin_reset_user_mfa(uuid, uuid) to authenticated;
revoke execute on function public.admin_invite_user(uuid, text, text, text) from public, anon;
grant execute on function public.admin_invite_user(uuid, text, text, text) to authenticated;
revoke execute on function public.admin_send_password_reset(uuid, uuid) from public, anon;
grant execute on function public.admin_send_password_reset(uuid, uuid) to authenticated;
revoke execute on function public.admin_signout_everywhere(uuid, uuid) from public, anon;
grant execute on function public.admin_signout_everywhere(uuid, uuid) to authenticated;
revoke execute on function public.admin_reply_message(uuid, uuid, text) from public, anon;
grant execute on function public.admin_reply_message(uuid, uuid, text) to authenticated;
revoke execute on function public.admin_approve_mark_sheet(uuid, uuid, text) from public, anon;
grant execute on function public.admin_approve_mark_sheet(uuid, uuid, text) to authenticated;
revoke execute on function public.admin_approve_correction(uuid, uuid, text) from public, anon;
grant execute on function public.admin_approve_correction(uuid, uuid, text) to authenticated;
revoke execute on function public.admin_assign_teacher(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_assign_teacher(uuid, uuid, uuid) to authenticated;
revoke execute on function public.admin_calculate_positions(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_calculate_positions(uuid, uuid, uuid) to authenticated;
revoke execute on function public.admin_class_broadsheet(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_class_broadsheet(uuid, uuid, uuid) to authenticated;
revoke execute on function public.admin_class_capacity(uuid, uuid) from public, anon;
grant execute on function public.admin_class_capacity(uuid, uuid) to authenticated;
revoke execute on function public.admin_results_processing(uuid, uuid, uuid) from public, anon;
grant execute on function public.admin_results_processing(uuid, uuid, uuid) to authenticated;
