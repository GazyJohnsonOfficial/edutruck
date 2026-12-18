-- 0041: real per-student attendance days for the admin student profile.
-- Replaces the fabricated "Recent 20 School Days" strip in StudentsView.

create or replace function public.admin_student_attendance_days(
  p_school uuid,
  p_student uuid,
  p_days int default 20
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'missing permission: students.view' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.students where id = p_student and school_id = p_school
  ) then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  return (
    with wd as (
      select gs::date as day
      from generate_series(current_date - (p_days * 2) - 10, current_date, interval '1 day') gs
      where extract(isodow from gs) < 6
      order by gs desc
      limit greatest(1, least(p_days, 60))
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'date', to_char(w.day, 'YYYY-MM-DD'),
      'dow', to_char(w.day, 'Dy'),
      'status', coalesce(ar.status, '')
    ) order by w.day), '[]'::jsonb)
    from wd w
    left join public.attendance_records ar
      on ar.school_id = p_school
     and ar.student_id = p_student
     and ar.date = w.day
  );
end $$;

revoke execute on function public.admin_student_attendance_days(uuid, uuid, int) from public, anon;
grant execute on function public.admin_student_attendance_days(uuid, uuid, int) to authenticated;
