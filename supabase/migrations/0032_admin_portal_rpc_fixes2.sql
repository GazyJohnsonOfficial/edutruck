-- 0032_admin_portal_rpc_fixes2.sql
--
-- Second round of fixes for the admin portal wiring:
--   * student_documents.title + extended upload RPC (UI records metadata only)
--   * student_notes.created_by stores profile id so the feed resolves author
--   * guardian link flag updates (can_pickup / is_primary)
--   * assessment creation (type + assessment row for a class subject)
--   * settings merge also updates school_settings.sms_monthly_cap column
--   * generic client-side audit action RPC + people feed module override

-- ============================================================================
-- 1. DOCUMENT METADATA
-- ============================================================================

alter table public.student_documents
  add column if not exists title text;

-- storage_path stays NOT NULL in schema but the portal records metadata-only
-- entries until real file upload is wired; default to empty string.
alter table public.student_documents
  alter column storage_path set default '';

create or replace function public.admin_upload_document(
  p_school uuid,
  p_student uuid,
  p_doc_type text,
  p_storage_path text default '',
  p_title text default null,
  p_visibility text default 'staff',
  p_expires_on date default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_doc_id uuid;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if p_visibility not in ('admin', 'staff', 'teachers', 'parents') then
    p_visibility := 'staff';
  end if;

  insert into student_documents (school_id, student_id, doc_type, storage_path, uploaded_by, title, visibility, expires_on)
  values (
    p_school, p_student, p_doc_type, coalesce(p_storage_path, ''),
    app.current_membership_id(p_school), p_title, p_visibility, p_expires_on
  )
  returning id into v_doc_id;

  perform app.audit(p_school, 'document_upload', 'student_documents', v_doc_id::text,
    jsonb_build_object('student_id', p_student, 'doc_type', p_doc_type));

  return jsonb_build_object('id', v_doc_id, 'success', true);
end $$;

-- ============================================================================
-- 2. STUDENT NOTES — created_by must be the profile id (feed joins profiles)
-- ============================================================================

create or replace function public.admin_add_student_note(
  p_school uuid,
  p_student uuid,
  p_note text,
  p_visibility text default 'staff'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_note_id uuid;
  v_vis text;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  v_vis := case lower(coalesce(p_visibility, 'staff'))
    when 'admin' then 'admin'
    when 'admin only' then 'admin'
    when 'class teacher & admin' then 'staff'
    when 'all staff' then 'staff'
    when 'staff' then 'staff'
    else 'staff' end;

  insert into student_notes (school_id, student_id, note, visibility, created_by)
  values (p_school, p_student, p_note, v_vis, auth.uid())
  returning id into v_note_id;

  return jsonb_build_object('id', v_note_id, 'success', true);
end $$;

-- ============================================================================
-- 3. GUARDIAN LINK FLAGS
-- ============================================================================

create or replace function public.admin_update_guardian_link_flags(
  p_school uuid,
  p_link uuid,
  p_can_pickup boolean default null,
  p_is_primary boolean default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  update public.student_guardians set
    can_pickup = coalesce(p_can_pickup, can_pickup),
    is_primary = coalesce(p_is_primary, is_primary),
    updated_at = now()
  where id = p_link and school_id = p_school;

  if not found then
    raise exception 'guardian link not found' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'guardian_link_flags', 'student_guardians', p_link::text,
    null, jsonb_build_object('can_pickup', p_can_pickup, 'is_primary', p_is_primary));
  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 4. ASSESSMENT CREATION
-- assessments need term_id + class_subject_id + type_id; the portal form
-- supplies name/max/weight and a class-subject picker.
-- ============================================================================

create or replace function public.admin_create_assessment(
  p_school uuid,
  p_name text,
  p_max_score numeric,
  p_weight_percent numeric,
  p_class_subject_id uuid,
  p_term_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_term uuid;
  v_type uuid;
  v_code text;
  v_assessment uuid;
begin
  if not app.has_permission(p_school, 'assessments.setup') then
    raise exception 'missing permission: assessments.setup' using errcode = '42501';
  end if;

  v_term := coalesce(p_term_id, app.current_term_id(p_school));
  if v_term is null then
    raise exception 'no current term' using errcode = 'P0002';
  end if;

  select id into v_type from public.assessment_types
  where school_id = p_school and lower(name) = lower(p_name)
  limit 1;

  if v_type is null then
    v_code := upper(left(regexp_replace(p_name, '[^A-Za-z0-9]', '', 'g'), 12));
    if v_code = '' then v_code := 'ASM'; end if;
    insert into public.assessment_types (school_id, code, name)
    values (p_school, v_code, p_name)
    on conflict (school_id, code) do update set name = excluded.name
    returning id into v_type;
  end if;

  insert into public.assessments (
    school_id, term_id, class_subject_id, type_id, name, max_score, weight
  ) values (
    p_school, v_term, p_class_subject_id, v_type, p_name,
    p_max_score, greatest(0.01, p_weight_percent / 100.0)
  )
  returning id into v_assessment;

  perform app.audit_event(p_school, 'assessment_create', 'assessments', v_assessment::text,
    null, jsonb_build_object('name', p_name, 'class_subject', p_class_subject_id));
  return v_assessment;
end $$;

-- ============================================================================
-- 5. SETTINGS MERGE — also sync sms_monthly_cap column
-- ============================================================================

create or replace function public.admin_merge_school_settings(
  p_school uuid,
  p_patch jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_merged jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  insert into public.school_settings (school_id, settings)
  values (p_school, '{}'::jsonb)
  on conflict (school_id) do nothing;

  update public.school_settings ss
  set settings = coalesce((
    select jsonb_object_agg(
      k.key,
      case
        when jsonb_typeof(ss.settings -> k.key) = 'object' and jsonb_typeof(k.value) = 'object'
          then ss.settings -> k.key || k.value
        else k.value
      end
    )
    from jsonb_each(p_patch) k
  ), ss.settings),
  sms_monthly_cap = case
    when p_patch #> '{notifications,sms_monthly_limit}' is not null
      then (p_patch #>> '{notifications,sms_monthly_limit}')::int
    else sms_monthly_cap
  end,
  updated_at = now()
  where ss.school_id = p_school
  returning settings into v_merged;

  perform app.audit_event(p_school, 'settings_merged', 'school_settings', p_school::text, null, p_patch);
  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 6. GENERIC CLIENT AUDIT ACTION
-- ============================================================================

create or replace function public.admin_log_action(
  p_school uuid,
  p_module text,
  p_action text,
  p_detail text default null,
  p_sensitive boolean default false
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  perform app.audit_event(
    p_school,
    left(coalesce(p_action, 'action'), 120),
    'portal_action',
    null,
    null,
    jsonb_build_object('detail', p_detail),
    p_detail,
    jsonb_build_object('module', p_module, 'sensitive', p_sensitive)
  );
  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 7. PEOPLE FEED — audit module override from meta->>'module'
-- ============================================================================
-- Redefines the 0030 wrapper; identical except audit_logs now prefers the
-- module recorded by admin_log_action.

create or replace function public.admin_people_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_year uuid := app.current_year_id(p_school);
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
    ), '[]'::jsonb),
    'audit_logs', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          al.id::text as id,
          al.at as "timestamp",
          coalesce(pr.full_name, 'System') as "user",
          case
            when al.meta ->> 'module' is not null then al.meta ->> 'module'
            when al.table_name in ('student_guardians','guardians') then 'Guardians'
            when al.table_name in ('students','student_enrolments','student_documents','student_notes') then 'Students'
            when al.table_name in ('mark_sheets','marks','mark_corrections','correction_requests','attendance_records','attendance_corrections','terms','academic_years','classes','subjects','class_subjects','assessments','grading_schemes','grading_bands') then 'Academics'
            when al.table_name in ('marks','mark_sheets','correction_requests') then 'Marks'
            when al.table_name in ('school_memberships','membership_roles','roles','role_permissions','profiles') then 'Users & Roles'
            when al.table_name in ('schools','school_settings','feature_flags') then 'Settings'
            when al.table_name in ('school_notices','message_inbox','message_replies','outbox','notifications') then 'Comms'
            else 'Academics'
          end as "module",
          al.action as "action",
          coalesce(al.reason, al.table_name) as "detail",
          'Web Console' as "device",
          (al.meta ->> 'sensitive')::boolean
            or al.table_name in ('students','school_memberships','membership_roles','roles','role_permissions','schools','school_settings','mark_sheets','marks','correction_requests') as "sensitive"
        from public.audit_log al
        left join public.profiles pr on pr.id = al.actor_id
        where al.school_id = p_school
        order by al.at desc
        limit 100
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ============================================================================
-- 8. STUDENTS FEED — documents expose title
-- ============================================================================
-- Redefines the 0030 wrapper; identical except the documents subquery prefers
-- d.title over d.doc_type.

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
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(elem || jsonb_build_object(
        'documents', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', d.id,
            'title', coalesce(d.title, d.doc_type),
            'type', d.doc_type,
            'uploadedAt', d.created_at,
            'expiryDate', d.expires_on,
            'visibility', d.visibility
          ) order by d.created_at desc)
          from public.student_documents d
          where d.student_id = (elem ->> 'id')::uuid and d.school_id = p_school
        ), '[]'::jsonb)
      ))
      from jsonb_array_elements(coalesce(v_base -> 'students', '[]'::jsonb)) elem
    ), '[]'::jsonb)
  );
end $$;

-- ============================================================================
-- 9. GRANTS
-- ============================================================================

grant execute on function public.admin_upload_document(uuid, uuid, text, text, text, text, date) to authenticated;
grant execute on function public.admin_add_student_note(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_update_guardian_link_flags(uuid, uuid, boolean, boolean) to authenticated;
grant execute on function public.admin_create_assessment(uuid, text, numeric, numeric, uuid, uuid) to authenticated;
grant execute on function public.admin_merge_school_settings(uuid, jsonb) to authenticated;
grant execute on function public.admin_log_action(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.admin_people_feed(uuid) to authenticated;
grant execute on function public.admin_students_feed(uuid, text) to authenticated;
