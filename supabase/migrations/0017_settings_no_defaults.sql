-- 0017: school_settings_overview stops inventing configuration.
--
-- fee_policy and branding used to coalesce to hardcoded defaults (7 days,
-- 5%, 10%, GH₵5,000, brand colors, "School Crest") even when the school had
-- never configured them. Unset values now return null so the UI can show
-- an honest empty state. attendance_target_pct keeps its 95 default because
-- it is an operational threshold required by the outlier computation.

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
      'grace_period_days', (v_school.settings #>> '{fee_policy,grace_period_days}')::int,
      'late_penalty_pct', (v_school.settings #>> '{fee_policy,late_penalty_pct}')::numeric,
      'sibling_discount_pct', (v_school.settings #>> '{fee_policy,sibling_discount_pct}')::numeric,
      'bursar_daily_cash_limit', (v_school.settings #>> '{fee_policy,bursar_daily_cash_limit}')::numeric
    ),
    'branding', jsonb_build_object(
      'primary_color', v_school.settings #>> '{branding,primary_color}',
      'accent_color', v_school.settings #>> '{branding,accent_color}',
      'crest_label', v_school.settings #>> '{branding,crest_label}'
    )
  );
end $$;

revoke execute on function public.school_settings_overview(uuid) from public, anon;
grant execute on function public.school_settings_overview(uuid) to authenticated;
