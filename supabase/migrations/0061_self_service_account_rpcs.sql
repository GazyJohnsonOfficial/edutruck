-- 0061_self_service_account_rpcs.sql
-- Adds self-service account profile updates and staff detail-change / own leave submission RPCs.

begin;

create or replace function public.self_update_account_profile(
  p_school uuid,
  p_full_name text,
  p_phone text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := trim(coalesce(p_full_name, ''));
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if length(v_name) < 2 then
    raise exception 'full name must be at least 2 characters' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.school_memberships sm
    where sm.school_id = p_school and sm.user_id = v_uid and sm.status = 'active'
  ) then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  update public.profiles
  set full_name = v_name,
      phone_e164 = v_phone
  where id = v_uid;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v_name)
  where id = v_uid;

  perform app.audit_event(p_school, 'account.profile_updated', 'profiles', v_uid::text, null,
    jsonb_build_object('full_name', v_name, 'phone_e164', v_phone));

  return jsonb_build_object('fullName', v_name, 'phone', coalesce(v_phone, ''));
end $$;

create or replace function public.hr_submit_detail_change(
  p_school uuid,
  p_field_name text,
  p_requested_value text,
  p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_mem_id uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select id into v_mem_id
  from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active'
  limit 1;
  if v_mem_id is null then
    raise exception 'active staff membership required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_field_name, ''))) = 0 or length(trim(coalesce(p_requested_value, ''))) = 0 then
    raise exception 'field name and requested value are required' using errcode = '22023';
  end if;

  insert into public.staff_detail_change_requests (
    school_id, membership_id, field_name, requested_value, reason, requested_by, status
  )
  values (
    p_school, v_mem_id, trim(p_field_name), trim(p_requested_value),
    coalesce(nullif(trim(p_reason), ''), 'Staff self-service update'), v_uid, 'pending'
  )
  returning id into v_id;

  perform app.audit_event(p_school, 'hr.detail_change_requested', 'staff_detail_change_requests', v_id::text);
  return v_id;
end $$;

create or replace function public.hr_submit_own_leave(
  p_school uuid,
  p_leave_type uuid default null,
  p_starts_on date default null,
  p_ends_on date default null,
  p_reason text default '',
  p_handover_note text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_mem_id uuid;
  v_days numeric;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select id into v_mem_id
  from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active'
  limit 1;
  if v_mem_id is null then
    raise exception 'active staff membership required' using errcode = '42501';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'valid leave date range required' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'leave reason is required' using errcode = '22023';
  end if;

  v_days := greatest((p_ends_on - p_starts_on) + 1, 1);

  insert into public.leave_requests (
    school_id, membership_id, leave_type_id, starts_on, ends_on, days_count,
    reason, handover_note, requested_by, status
  )
  values (
    p_school, v_mem_id, p_leave_type, p_starts_on, p_ends_on, v_days,
    trim(p_reason), nullif(trim(p_handover_note), ''), v_uid, 'pending'
  )
  returning id into v_id;

  perform app.audit_event(p_school, 'hr.leave_submitted', 'leave_requests', v_id::text);
  return v_id;
end $$;

grant execute on function public.self_update_account_profile(uuid, text, text) to authenticated;
grant execute on function public.hr_submit_detail_change(uuid, text, text, text) to authenticated;
grant execute on function public.hr_submit_own_leave(uuid, uuid, date, date, text, text) to authenticated;

commit;
