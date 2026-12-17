-- ============================================================================
-- 0036: admin_assign_subject_to_class ON CONFLICT spec didn't match the
-- class_subjects unique constraint (school_id, class_id, subject_id,
-- academic_year_id) -> 42P10 at runtime.
-- ============================================================================

create or replace function public.admin_assign_subject_to_class(
  p_school uuid,
  p_class_id uuid,
  p_subject_id uuid,
  p_academic_year_id uuid,
  p_weight numeric default 1.0,
  p_in_average boolean default true,
  p_in_ranking boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_class_subject_id uuid;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  insert into public.class_subjects (
    school_id, class_id, subject_id, academic_year_id, weight, in_average, in_ranking
  ) values (
    p_school, p_class_id, p_subject_id, p_academic_year_id, p_weight, p_in_average, p_in_ranking
  )
  on conflict (school_id, class_id, subject_id, academic_year_id) do update set
    weight = excluded.weight,
    in_average = excluded.in_average,
    in_ranking = excluded.in_ranking
  returning id into v_class_subject_id;

  return v_class_subject_id;
end;
$$;

grant execute on function public.admin_assign_subject_to_class(uuid, uuid, uuid, uuid, numeric, boolean, boolean) to authenticated;
