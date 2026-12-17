-- 0028_admin_portal_fixes.sql
--
-- Follow-up to 0027:
--   * grading_bands.points column (UI manages band points)
--   * wrap feed RPCs to inject extra keys without duplicating large bodies
--   * grading band mutations accept points

-- ============================================================================
-- 1. SCHEMA
-- ============================================================================

alter table public.grading_bands
  add column if not exists points numeric not null default 0;

-- ============================================================================
-- 2. FEED WRAPPERS
-- ============================================================================

-- Rename base feeds, then wrap to override specific keys.
alter function public.admin_academics_feed(uuid) rename to admin_academics_feed_base;
alter function public.admin_settings_feed(uuid) rename to admin_settings_feed_base;

revoke execute on function public.admin_academics_feed_base(uuid) from public, anon;
revoke execute on function public.admin_settings_feed_base(uuid) from public, anon;

create or replace function public.admin_academics_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_year uuid := app.current_year_id(p_school);
begin
  v_base := public.admin_academics_feed_base(p_school);

  -- override grading_bands with points included
  return v_base || jsonb_build_object(
    'grading_bands', coalesce((
      select jsonb_agg(row_to_json(d) order by d."grade")
      from (
        select
          gb.id,
          gb.score_range::text as "scoreRange",
          gb.grade,
          gb.remark,
          gb.points
        from public.grading_bands gb
        join public.grading_schemes gs on gs.id = gb.scheme_id and gs.school_id = gb.school_id
        where gb.school_id = p_school and gs.is_active
      ) d
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.admin_settings_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_settings jsonb := '{}'::jsonb;
begin
  v_base := public.admin_settings_feed_base(p_school);
  select coalesce(ss.settings, '{}'::jsonb) into v_settings
  from public.school_settings ss where ss.school_id = p_school;

  return v_base || jsonb_build_object(
    'approvalThresholds', coalesce(v_settings #> '{approval_thresholds}', '[]'::jsonb)
  );
end $$;

grant execute on function public.admin_academics_feed(uuid) to authenticated;
grant execute on function public.admin_settings_feed(uuid) to authenticated;

-- ============================================================================
-- 3. GRADING BAND MUTATIONS
-- ============================================================================

create or replace function public.admin_update_grading_band(
  p_school uuid,
  p_band uuid,
  p_fields jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  update public.grading_bands gb set
    grade = coalesce(p_fields ->> 'grade', gb.grade),
    remark = coalesce(p_fields ->> 'remark', gb.remark),
    points = coalesce((p_fields ->> 'points')::numeric, gb.points),
    score_range = case
      when p_fields ? 'scoreRange' and p_fields ->> 'scoreRange' is not null
        then (p_fields ->> 'scoreRange')::numrange
      when p_fields ? 'from' and p_fields ? 'to'
        then numrange((p_fields ->> 'from')::numeric, (p_fields ->> 'to')::numeric, '[)')
      else gb.score_range
    end
  where gb.id = p_band and gb.school_id = p_school;

  perform app.audit_event(p_school, 'grading_band_update', 'grading_bands', p_band::text, null, p_fields);
  return jsonb_build_object('success', true);
end $$;

-- 6-arg overload accepting points (5-arg version retained for compatibility)
create or replace function public.admin_add_grading_band(
  p_school uuid,
  p_scheme_id uuid,
  p_score_range text,
  p_grade text,
  p_remark text,
  p_points numeric
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_band_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.grading_bands (school_id, scheme_id, score_range, grade, remark, points)
  values (p_school, p_scheme_id, p_score_range::numrange, p_grade, p_remark, p_points)
  returning id into v_band_id;

  return v_band_id;
end $$;

-- ============================================================================
-- 4. GRANTS
-- ============================================================================

grant execute on function public.admin_update_grading_band(uuid, uuid, jsonb) to authenticated;
grant execute on function public.admin_add_grading_band(uuid, uuid, text, text, text, numeric) to authenticated;
