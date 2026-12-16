-- 0014_role_catalog.sql — read model for the Director "Roles & Access"
-- read-only view: each school role with its active holders and the real
-- permission keys/descriptions granted via role_permissions.

create or replace function public.school_role_catalog(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'staff.view')
     and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  with holder_names as (
    select mr.role_id,
           coalesce(nullif(p.full_name, ''), p.email::text, 'Unknown') as holder_name
    from membership_roles mr
    join school_memberships m
      on m.school_id = mr.school_id and m.id = mr.membership_id and m.status = 'active'
    join profiles p on p.id = m.user_id
    where mr.school_id = p_school
  ),
  role_perms as (
    select ro.id as role_id,
           jsonb_agg(
             jsonb_build_object(
               'key', pm.key,
               'module', pm.module,
               'description', pm.description,
               'is_sensitive', pm.is_sensitive
             )
             order by pm.module, pm.key
           ) as permissions
    from roles ro
    join role_permissions rp on rp.role_id = ro.id
    join permissions pm on pm.key = rp.permission_key
    where ro.school_id = p_school
    group by ro.id
  )
  select coalesce(jsonb_agg(row_to_json(r)::jsonb order by r.sort_key), '[]'::jsonb)
  into v
  from (
    select ro.id as role_id,
           ro.key,
           ro.name,
           ro.is_system,
           coalesce((
             select jsonb_agg(h.holder_name order by h.holder_name)
             from holder_names h where h.role_id = ro.id
           ), '[]'::jsonb) as holders,
           coalesce(rp.permissions, '[]'::jsonb) as permissions,
           case ro.key
             when 'director' then 1
             when 'administrator' then 2
             when 'headteacher' then 3
             else 10
           end as sort_key
    from roles ro
    left join role_perms rp on rp.role_id = ro.id
    where ro.school_id = p_school
  ) r;

  return v;
end $$;

revoke execute on function public.school_role_catalog(uuid) from public, anon;
grant execute on function public.school_role_catalog(uuid) to authenticated;
