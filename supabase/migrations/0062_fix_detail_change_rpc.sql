-- 0062_fix_detail_change_rpc.sql
-- staff_detail_change_requests records membership_id rather than requested_by.

begin;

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
    school_id, membership_id, field_name, requested_value, reason, status
  )
  values (
    p_school, v_mem_id, trim(p_field_name), trim(p_requested_value),
    coalesce(nullif(trim(p_reason), ''), 'Staff self-service update'), 'pending'
  )
  returning id into v_id;

  perform app.audit_event(p_school, 'hr.detail_change_requested', 'staff_detail_change_requests', v_id::text);
  return v_id;
end $$;

commit;
