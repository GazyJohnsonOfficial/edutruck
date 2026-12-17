-- 0026_fix_admin_rpcs.sql
-- Fix column references and function signatures in admin RPCs

-- Fix admin_guardian_list - use correct column names
create or replace function public.admin_guardian_list(
  p_school uuid,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', g.id,
    'name', g.full_name,
    'phone', g.phone_e164,
    'email', g.email,
    'relationship', sg.relationship,
    'student_id', sg.student_id,
    'student_name', s.first_name || ' ' || s.last_name,
    'verified', sg.verification_status = 'verified',
    'can_collect', sg.can_pickup,
    'receives_alerts', false,
    'is_primary', sg.is_primary
  ) from guardians g
  join student_guardians sg on sg.guardian_id = g.id and sg.school_id = g.school_id
  join students s on s.id = sg.student_id and s.school_id = g.school_id
  where g.school_id = p_school
    and (p_search is null or g.full_name ilike '%' || p_search || '%' or g.phone_e164 ilike '%' || p_search || '%')
  order by g.full_name
  limit p_limit offset p_offset;
end $$;

-- Fix admin_user_list - handle missing last_sign_in_at
create or replace function public.admin_user_list(
  p_school uuid,
  p_status text default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'membership_id', sm.id,
    'user_id', sm.user_id,
    'email', u.email,
    'full_name', p.full_name,
    'status', sm.status,
    'roles', coalesce((
      select jsonb_agg(r.name)
      from membership_roles mr
      join roles r on r.id = mr.role_id and r.school_id = mr.school_id
      where mr.membership_id = sm.id and mr.school_id = sm.school_id
    ), '[]'::jsonb),
    'last_signin', null::timestamptz,
    'mfa_enabled', exists(select 1 from auth.mfa_factors f where f.user_id = u.id)
  ) from school_memberships sm
  join auth.users u on u.id = sm.user_id
  join profiles p on p.id = sm.user_id
  where sm.school_id = p_school
    and (p_status is null or sm.status = p_status)
  order by p.full_name;
end $$;

-- Fix admin_user_details - handle missing last_sign_in_at
create or replace function public.admin_user_details(
  p_school uuid,
  p_membership uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user record;
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select sm.*, u.email, p.full_name, null::timestamptz as last_signin,
    exists(select 1 from auth.mfa_factors f where f.user_id = u.id) as mfa_enabled
  into v_user
  from school_memberships sm
  join auth.users u on u.id = sm.user_id
  join profiles p on p.id = sm.user_id
  where sm.id = p_membership and sm.school_id = p_school;

  if v_user.id is null then
    raise exception 'user not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'membership_id', v_user.id,
    'user_id', v_user.user_id,
    'email', v_user.email,
    'full_name', v_user.full_name,
    'status', v_user.status,
    'last_signin', v_user.last_signin,
    'mfa_enabled', v_user.mfa_enabled,
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name))
      from membership_roles mr
      join roles r on r.id = mr.role_id and r.school_id = mr.school_id
      where mr.membership_id = v_user.id and mr.school_id = v_user.school_id
    ), '[]'::jsonb)
  );
end $$;

-- Fix admin_teacher_assignments - use correct column name
drop function if exists public.admin_teacher_assignments(uuid, uuid);
create or replace function public.admin_teacher_assignments(
  p_school uuid,
  p_teacher_membership_id uuid default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', ta.id,
    'teacher_membership_id', ta.membership_id,
    'teacher_name', p.full_name,
    'class_id', ta.class_id,
    'class_name', c.name,
    'subject_id', ta.subject_id,
    'subject_name', s.name,
    'academic_year_id', ta.academic_year_id,
    'created_at', ta.created_at
  ) from teaching_assignments ta
  join school_memberships sm on sm.id = ta.membership_id and sm.school_id = ta.school_id
  join profiles p on p.id = sm.user_id
  left join classes c on c.id = ta.class_id and c.school_id = ta.school_id
  left join subjects s on s.id = ta.subject_id and s.school_id = ta.school_id
  where ta.school_id = p_school
    and (p_teacher_membership_id is null or ta.membership_id = p_teacher_membership_id)
  order by ta.created_at desc;
end $$;

-- Fix admin_assessment_types - fix ambiguous column reference
create or replace function public.admin_assessment_types(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'assessments.setup') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', at.id,
    'code', at.code,
    'name', at.name,
    'created_at', at.created_at
  ) from assessment_types at
  where at.school_id = p_school
  order by at.name;
end $$;

-- Fix admin_grading_schemes - fix ambiguous column reference
create or replace function public.admin_grading_schemes(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'grading.configure') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', gs.id,
    'name', gs.name,
    'level_id', gs.level_id,
    'is_active', gs.is_active,
    'created_at', gs.created_at
  ) from grading_schemes gs
  where gs.school_id = p_school
  order by gs.name;
end $$;

-- Fix admin_notices - fix column reference
create or replace function public.admin_notices(
  p_school uuid,
  p_audience text default null,
  p_status text default null,
  p_limit int default 50,
  p_offset int default 0
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notices.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', n.id,
    'subject', n.subject,
    'body', n.body,
    'audience', n.audience,
    'recipient_count', n.recipient_count,
    'sent_by', n.created_by,
    'sender_name', p.full_name,
    'sent_at', n.sent_at,
    'created_at', n.sent_at
  ) from school_notices n
  left join profiles p on p.id = n.created_by
  where n.school_id = p_school
    and (p_audience is null or n.audience = p_audience)
    and (p_status is null or (p_status = 'sent' and n.sent_at is not null) or (p_status = 'draft' and n.sent_at is null))
  order by n.sent_at desc
  limit p_limit offset p_offset;
end $$;

-- Fix admin_message_inbox - fix column references
create or replace function public.admin_message_inbox(
  p_school uuid,
  p_status text default null,
  p_assigned_to uuid default null,
  p_limit int default 50,
  p_offset int default 0
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'messages.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', mi.id,
    'sender_name', coalesce(g.full_name, p.full_name, 'Unknown'),
    'sender_phone', coalesce(g.phone_e164, p.phone_e164),
    'subject', mi.subject,
    'body', mi.body,
    'status', mi.status,
    'assigned_to', mi.assigned_to,
    'assignee_name', ap.full_name,
    'created_at', mi.created_at,
    'replied_at', null::timestamptz
  ) from message_inbox mi
  left join guardians g on g.id = mi.sender_id and g.school_id = mi.school_id
  left join profiles p on p.id = mi.sender_id
  left join profiles ap on ap.id = mi.assigned_to
  where mi.school_id = p_school
    and (p_status is null or mi.status = p_status)
    and (p_assigned_to is null or mi.assigned_to = p_assigned_to)
  order by mi.created_at desc
  limit p_limit offset p_offset;
end $$;

-- Fix admin_staff_list - recreate with correct return type
drop function if exists public.admin_staff_list(uuid, text, uuid, text);
create or replace function public.admin_staff_list(
  p_school uuid,
  p_search text default null,
  p_role_id uuid default null,
  p_status text default null
) returns table(user_id uuid, full_name text, email text, roles text[], status text, created_at timestamp with time zone)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  return query
  select 
    sm.user_id,
    p.full_name,
    p.email::text,
    array_agg(r.name) as roles,
    sm.status,
    sm.created_at
  from public.school_memberships sm
  join public.profiles p on p.id = sm.user_id
  left join public.membership_roles mr on mr.membership_id = sm.id
  left join public.roles r on r.id = mr.role_id
  where sm.school_id = p_school
    and (p_search is null or 
         p.full_name ilike '%' || p_search || '%' or 
         p.email::text ilike '%' || p_search || '%')
    and (p_role_id is null or mr.role_id = p_role_id)
    and (p_status is null or sm.status = p_status)
  group by sm.user_id, p.full_name, p.email::text, sm.status, sm.created_at
  order by p.full_name;
end $$;

-- Fix admin_parent_accounts - fix column references
create or replace function public.admin_parent_accounts(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'guardian_id', g.id,
    'full_name', g.full_name,
    'phone_e164', g.phone_e164,
    'email', g.email,
    'children_count', (
      select count(*) from student_guardians sg
      where sg.guardian_id = g.id and sg.school_id = g.school_id
    ),
    'has_user_account', g.user_id is not null,
    'last_sign_in', null::timestamptz,
    'created_at', g.created_at
  ) from guardians g
  where g.school_id = p_school
  order by g.full_name;
end $$;
