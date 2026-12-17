-- ============================================================================
-- 0035: admin_create_term wrote status 'upcoming', which violates
-- terms_status_check ('open','closed','locked'). New terms are 'open';
-- currency is derived from app.current_term_id, not the status column.
-- ============================================================================

create or replace function public.admin_create_term(
  p_school uuid,
  p_academic_year_id uuid,
  p_name text,
  p_ordinal int,
  p_starts_on date,
  p_ends_on date,
  p_next_term_begins_on date default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_term_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.terms (
    school_id, academic_year_id, name, ordinal, starts_on, ends_on, next_term_begins_on, status
  ) values (
    p_school, p_academic_year_id, p_name, p_ordinal, p_starts_on, p_ends_on, p_next_term_begins_on, 'open'
  ) returning id into v_term_id;

  return v_term_id;
end;
$$;

grant execute on function public.admin_create_term(uuid, uuid, text, int, date, date, date) to authenticated;
