-- 0016: attendance target threshold becomes a real school setting.
--
-- The outlier benchmark was a hardcoded 95% in the frontend. It now lives in
-- schools.settings -> 'attendance' -> 'target_pct' (default 95) and is exposed
-- by school_settings_overview and attendance_outliers so every surface uses
-- the same configured value.

create or replace function public.attendance_outliers(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v jsonb;
  v_target numeric;
begin
  if not app.has_permission(p_school, 'attendance.view')
     and not app.has_permission(p_school, 'dashboard.academic') then
    raise exception 'missing permission: attendance.view' using errcode = '42501';
  end if;

  select coalesce((s.settings #>> '{attendance,target_pct}')::numeric, 95)
  into v_target
  from schools s where s.id = p_school;
  v_target := coalesce(v_target, 95);

  select coalesce(jsonb_agg(row_to_json(o)::jsonb order by o.rate asc), '[]'::jsonb)
  into v
  from (
    select c.name || case when c.stream <> '' then ' — ' || c.stream else '' end as class_name,
           count(*) as total,
           count(*) filter (where ar.status in ('present','late')) as attended,
           round(100.0 * count(*) filter (where ar.status in ('present','late'))
                 / nullif(count(*),0), 1) as rate,
           v_target as target_pct
    from attendance_records ar
    join student_enrolments e on e.school_id = ar.school_id
      and e.student_id = ar.student_id and e.status = 'enrolled'
    join classes c on c.school_id = e.school_id and c.id = e.class_id
    where ar.school_id = p_school and ar.date = current_date
    group by c.id, c.name, c.stream
  ) o;

  return v;
end $$;

revoke execute on function public.attendance_outliers(uuid) from public, anon;
grant execute on function public.attendance_outliers(uuid) to authenticated;

create or replace function public.school_settings_overview(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v jsonb;
  v_school record;
  v_year record;
  v_term record;
  v_next_break date;
  v_scheme uuid;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;
  if not (app.has_permission(p_school, 'school.settings.manage')
          or app.has_permission(p_school, 'dashboard.leadership')
          or app.has_permission(p_school, 'dashboard.academic')
          or app.has_permission(p_school, 'dashboard.finance')) then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  select s.name, s.settings into v_school from schools s where s.id = p_school;

  select y.id, y.name into v_year
  from academic_years y where y.school_id = p_school and y.is_current limit 1;

  select t.id, t.name, t.starts_on, t.ends_on into v_term
  from terms t
  where t.school_id = p_school
    and (v_year.id is null or t.academic_year_id = v_year.id)
  order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
           t.ordinal desc limit 1;

  -- next break = start of the next term after the current one
  select t.starts_on into v_next_break
  from terms t
  where t.school_id = p_school
    and (v_term.id is null or t.ordinal > (
      select ordinal from terms where id = v_term.id))
  order by t.ordinal limit 1;

  select gs.id into v_scheme
  from grading_schemes gs
  where gs.school_id = p_school and gs.is_active limit 1;

  select coalesce(jsonb_agg(row_to_json(g)::jsonb order by g.sort_key), '[]'::jsonb)
  into v
  from (
    select gb.grade,
           lower(gb.score_range)::text || ' – ' || upper(gb.score_range)::text as range_txt,
           coalesce(gb.remark, '') as remark,
           lower(gb.score_range) as sort_key
    from grading_bands gb
    where v_scheme is not null and gb.scheme_id = v_scheme
  ) g;

  return jsonb_build_object(
    'school_name', v_school.name,
    'motto', coalesce(v_school.settings->>'motto', ''),
    'academic_year', coalesce(v_year.name, v_school.settings->>'academic_year_label', ''),
    'current_term', coalesce(v_term.name, ''),
    'term_dates', case when v_term.id is not null
      then to_char(v_term.starts_on, 'DD Mon YYYY') || ' → ' ||
           to_char(v_term.ends_on, 'DD Mon YYYY') else '—' end,
    'next_break', coalesce(to_char(v_next_break, 'DD Mon YYYY'), '—'),
    'grading_scheme', v,
    'attendance_target_pct', coalesce(
      (v_school.settings #>> '{attendance,target_pct}')::numeric, 95),
    'fee_policy', jsonb_build_object(
      'grace_period_days', coalesce((v_school.settings #>> '{fee_policy,grace_period_days}')::int, 7),
      'late_penalty_pct', coalesce((v_school.settings #>> '{fee_policy,late_penalty_pct}')::numeric, 5),
      'sibling_discount_pct', coalesce((v_school.settings #>> '{fee_policy,sibling_discount_pct}')::numeric, 10),
      'bursar_daily_cash_limit', coalesce((v_school.settings #>> '{fee_policy,bursar_daily_cash_limit}')::numeric, 5000)
    ),
    'branding', jsonb_build_object(
      'primary_color', coalesce(v_school.settings #>> '{branding,primary_color}', '#FF6A1A'),
      'accent_color', coalesce(v_school.settings #>> '{branding,accent_color}', '#191919'),
      'crest_label', coalesce(v_school.settings #>> '{branding,crest_label}', 'School Crest')
    )
  );
end $$;

revoke execute on function public.school_settings_overview(uuid) from public, anon;
grant execute on function public.school_settings_overview(uuid) to authenticated;
