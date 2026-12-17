-- 0029_admin_trend.sql
-- Daily attendance/marks trend for the admin dashboard chart.

create or replace function public.admin_attendance_trend(
  p_school uuid,
  p_days int default 30
) returns table (
  day date,
  attendance_pct numeric,
  marks_pct numeric
)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_term uuid := app.current_term_id(p_school);
  v_start date := current_date - (p_days - 1);
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  return query
  with days as (
    select generate_series(v_start, current_date, interval '1 day')::date as d
  ),
  att as (
    select
      ar.date as d,
      round(100.0 * count(*) filter (where ar.status in ('present', 'late'))
        / nullif(count(*), 0), 1) as pct
    from public.attendance_records ar
    where ar.school_id = p_school and ar.date >= v_start
    group by ar.date
  ),
  enrolled as (
    select count(distinct e.student_id)::numeric as n
    from public.student_enrolments e
    join public.academic_years y on y.id = e.academic_year_id and y.school_id = e.school_id
    where e.school_id = p_school and e.status = 'enrolled' and y.is_current
  ),
  marks_cum as (
    select
      d.d,
      (select count(distinct m.student_id)
       from public.marks m
       join public.assessments a on a.id = m.assessment_id and a.school_id = m.school_id
       where m.school_id = p_school and m.status = 'entered' and a.created_at::date <= d.d
      )::numeric as scored
    from days d
  )
  select
    days.d,
    coalesce(att.pct, 0),
    round(100.0 * coalesce(marks_cum.scored, 0) / nullif((select n from enrolled), 0), 1)
  from days
  left join att on att.d = days.d
  left join marks_cum on marks_cum.d = days.d
  order by days.d;
end $$;

grant execute on function public.admin_attendance_trend(uuid, int) to authenticated;
