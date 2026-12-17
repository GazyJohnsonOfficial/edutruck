-- 0034: Class archiving + fee-clearance override for the admin portal
--
-- 1. classes.archived — soft-archive flag (classes with records are archived,
--    never deleted).
-- 2. admin_set_class_archived — toggle the flag.
-- 3. students.fee_clearance_override — manual cleared/hold override; the
--    students feed exposes it and combines it with the computed balance flag.
-- 4. Feed wrappers expose classes.archived and students.feeClearanceOverride.

-- ============================================================================
-- 1. SCHEMA
-- ============================================================================

alter table public.classes
  add column if not exists archived boolean not null default false;

alter table public.students
  add column if not exists fee_clearance_override boolean;

-- ============================================================================
-- 2. RPCs
-- ============================================================================

create or replace function public.admin_set_class_archived(
  p_school uuid,
  p_class_id uuid,
  p_archived boolean default true
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old boolean;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  select archived into v_old from public.classes
  where id = p_class_id and school_id = p_school;
  if not found then
    raise exception 'class not found' using errcode = 'P0002';
  end if;

  update public.classes
  set archived = p_archived, updated_at = now()
  where id = p_class_id and school_id = p_school;

  perform app.audit_event(
    p_school, 'class_archive', 'classes', p_class_id::text,
    jsonb_build_object('archived', v_old),
    jsonb_build_object('archived', p_archived)
  );

  return jsonb_build_object('success', true, 'archived', p_archived);
end $$;

create or replace function public.admin_set_fee_clearance(
  p_school uuid,
  p_student uuid,
  p_cleared boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old boolean;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;

  select fee_clearance_override into v_old from public.students
  where id = p_student and school_id = p_school;
  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  update public.students
  set fee_clearance_override = p_cleared, updated_at = now()
  where id = p_student and school_id = p_school;

  perform app.audit_event(
    p_school, 'fee_clearance_override', 'students', p_student::text,
    jsonb_build_object('fee_clearance_override', v_old),
    jsonb_build_object('fee_clearance_override', p_cleared)
  );

  return jsonb_build_object('success', true, 'cleared', p_cleared);
end $$;

-- ============================================================================
-- 3. FEED WRAPPERS
-- ============================================================================

-- students feed: expose feeClearanceOverride and let it win over the
-- balance-computed feeCleared flag. The 0032 wrapper is renamed so this
-- file owns the public name.
alter function public.admin_students_feed(uuid, text) rename to admin_students_feed_0032;
revoke execute on function public.admin_students_feed_0032(uuid, text) from public, anon;

create or replace function public.admin_students_feed(
  p_school uuid,
  p_search text default null
)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
begin
  v_base := public.admin_students_feed_0032(p_school, p_search);

  return v_base || jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(
        elem
        || jsonb_build_object('feeClearanceOverride', s.fee_clearance_override)
        || jsonb_build_object(
             'feeCleared',
             coalesce(s.fee_clearance_override, (elem ->> 'feeCleared')::boolean)
           )
      )
      from jsonb_array_elements(coalesce(v_base -> 'students', '[]'::jsonb)) elem
      left join public.students s
        on s.id = (elem ->> 'id')::uuid and s.school_id = p_school
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          c.id,
          c.name,
          l.id as "levelId",
          l.name as "level",
          c.stream,
          c.capacity,
          c.archived,
          (select count(*)::int from public.student_enrolments e
           where e.class_id = c.id and e.school_id = p_school and e.status = 'enrolled') as "enrolled",
          (select pr.full_name
           from public.teaching_assignments ta
           join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
           join public.profiles pr on pr.id = m.user_id
           where ta.class_id = c.id and ta.school_id = p_school and ta.is_class_teacher
           limit 1) as "classTeacher",
          '' as "room",
          exists (select 1 from public.attendance_records ar
                  where ar.class_id = c.id and ar.school_id = p_school and ar.date = current_date) as "registerMarkedToday"
        from public.classes c
        join public.levels l on l.id = c.level_id and l.school_id = c.school_id
        where c.school_id = p_school
        order by l.ordinal, c.name, c.stream
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- academics feed: expose classes.archived. The live wrapper calls
-- admin_academics_feed_v2; rename it and wrap.
alter function public.admin_academics_feed(uuid) rename to admin_academics_feed_0031;
revoke execute on function public.admin_academics_feed_0031(uuid) from public, anon;

create or replace function public.admin_academics_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_year uuid := app.current_year_id(p_school);
begin
  v_base := public.admin_academics_feed_0031(p_school);

  return v_base || jsonb_build_object(
    'classes', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          c.id,
          c.name,
          l.id as "levelId",
          l.name as "level",
          c.stream,
          c.capacity,
          c.archived,
          (select count(*)::int from public.student_enrolments e
           where e.class_id = c.id and e.school_id = p_school and e.status = 'enrolled'
             and (v_year is null or e.academic_year_id = v_year)) as "enrolled",
          (select pr.full_name
           from public.teaching_assignments ta
           join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
           join public.profiles pr on pr.id = m.user_id
           where ta.class_id = c.id and ta.school_id = p_school and ta.is_class_teacher
           limit 1) as "classTeacher",
          '' as "room",
          exists (select 1 from public.attendance_records ar
                  where ar.class_id = c.id and ar.school_id = p_school and ar.date = current_date) as "registerMarkedToday"
        from public.classes c
        join public.levels l on l.id = c.level_id and l.school_id = c.school_id
        where c.school_id = p_school
        order by l.ordinal, c.name, c.stream
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ============================================================================
-- 4. GRANTS
-- ============================================================================

grant execute on function public.admin_set_class_archived(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_set_fee_clearance(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_students_feed(uuid, text) to authenticated;
grant execute on function public.admin_academics_feed(uuid) to authenticated;
