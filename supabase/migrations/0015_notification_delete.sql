-- 0015: notification delete/clear for the notifications centre.
-- Users may only remove their own notifications; enforced inside the RPC.

create or replace function public.delete_notification(p_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.notifications
  where id = p_id and user_id = (select auth.uid());
end;
$$;

create or replace function public.clear_read_notifications()
returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count integer;
begin
  with del as (
    delete from public.notifications
    where user_id = (select auth.uid()) and read_at is not null
    returning 1
  )
  select count(*) into v_count from del;
  return v_count;
end;
$$;

grant execute on function public.delete_notification(uuid) to authenticated;
grant execute on function public.clear_read_notifications() to authenticated;
