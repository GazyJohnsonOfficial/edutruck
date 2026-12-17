-- 0030_admin_portal_ids.sql
--
-- * Fix admin_contact_repair (guardians.phone -> phone_e164)
-- * Wrap feed RPCs to expose foreign keys the portal needs for create/assign:
--     students feed  -> classes.levelId + top-level levels list
--     academics feed -> subjects.classId / subjectId
--     people feed    -> staff.membershipId

-- ============================================================================
-- 1. FIX admin_contact_repair
-- ============================================================================

create or replace function public.admin_contact_repair(
  p_school uuid,
  p_guardian uuid,
  p_new_phone text,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update public.guardians set phone_e164 = p_new_phone, updated_at = now()
  where id = p_guardian and school_id = p_school;

  perform app.audit_event(p_school, 'contact_repair', 'guardians', p_guardian::text,
    null, jsonb_build_object('new_phone', p_new_phone, 'reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 2. FEED WRAPPERS (rename base, override keys)
-- ============================================================================

alter function public.admin_students_feed(uuid, text) rename to admin_students_feed_base;
alter function public.admin_academics_feed(uuid) rename to admin_academics_feed_v2;
alter function public.admin_people_feed(uuid) rename to admin_people_feed_base;

revoke execute on function public.admin_students_feed_base(uuid, text) from public, anon;
revoke execute on function public.admin_academics_feed_v2(uuid) from public, anon;
revoke execute on function public.admin_people_feed_base(uuid) from public, anon;

-- students feed: classes get levelId; add levels list
create or replace function public.admin_students_feed(
  p_school uuid,
  p_search text default null
)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_year uuid := app.current_year_id(p_school);
begin
  v_base := public.admin_students_feed_base(p_school, p_search);

  return v_base || jsonb_build_object(
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'ordinal', l.ordinal) order by l.ordinal)
      from public.levels l where l.school_id = p_school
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

-- academics feed: subjects get classId/subjectId (v2 already adds grading points)
create or replace function public.admin_academics_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_year uuid := app.current_year_id(p_school);
begin
  v_base := public.admin_academics_feed_v2(p_school);

  return v_base || jsonb_build_object(
    'subjects', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          cs.id,
          cs.class_id as "classId",
          cs.subject_id as "subjectId",
          s.code,
          s.name,
          case when s.is_compulsory then 'Core' else 'Elective' end as "type",
          c.name as "className",
          coalesce((
            select pr.full_name
            from public.teaching_assignments ta
            join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
            join public.profiles pr on pr.id = m.user_id
            where ta.class_id = cs.class_id and ta.subject_id = cs.subject_id
              and ta.school_id = p_school and ta.academic_year_id = v_year
            limit 1
          ), 'Unassigned') as "teacher",
          greatest(1, round(coalesce(cs.weight, 1) * 100))::int as "weighting"
        from public.class_subjects cs
        join public.subjects s on s.id = cs.subject_id and s.school_id = cs.school_id
        join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
        where cs.school_id = p_school
          and (v_year is null or cs.academic_year_id = v_year)
        order by c.name, s.name
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- people feed: staff get membershipId
create or replace function public.admin_people_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
begin
  v_base := public.admin_people_feed_base(p_school);

  return v_base || jsonb_build_object(
    'staff', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          sp.id,
          sp.membership_id as "membershipId",
          pr.full_name as "name",
          coalesce(sp.department, '') as "department",
          coalesce(sp.job_title, '') as "title",
          pr.email::text as "email",
          pr.phone_e164 as "phone",
          case
            when exists (
              select 1 from public.leave_requests lr
              where lr.membership_id = sp.membership_id and lr.school_id = p_school
                and lr.status = 'approved' and lr.starts_on <= current_date and lr.ends_on >= current_date
            ) then 'On Leave'
            else 'On Duty'
          end as "status",
          coalesce((
            select jsonb_agg(distinct c.name)
            from public.teaching_assignments ta
            join public.classes c on c.id = ta.class_id and c.school_id = ta.school_id
            where ta.membership_id = sp.membership_id and ta.school_id = p_school
          ), '[]'::jsonb) as "classes"
        from public.staff_profiles sp
        join public.school_memberships m on m.id = sp.membership_id and m.school_id = sp.school_id
        join public.profiles pr on pr.id = m.user_id
        where sp.school_id = p_school
        order by pr.full_name
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ============================================================================
-- 3. GRANTS
-- ============================================================================

grant execute on function public.admin_students_feed(uuid, text) to authenticated;
grant execute on function public.admin_academics_feed(uuid) to authenticated;
grant execute on function public.admin_people_feed(uuid) to authenticated;
grant execute on function public.admin_contact_repair(uuid, uuid, text, text) to authenticated;
