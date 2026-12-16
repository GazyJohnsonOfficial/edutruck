-- 0019: Administrator role RPCs
--
-- Comprehensive RPCs for the Administrator/Headteacher role covering:
-- Students, Guardians, Classes, Academic Calendar, Marks Workflow,
-- Report Cards, Attendance, User Management, Notices, Settings, Term Closing, Data Quality

-- ============================================================================
-- STUDENT MANAGEMENT
-- ============================================================================

-- Get student list with filters
create or replace function public.admin_student_list(
  p_school uuid,
  p_search text default null,
  p_class_id uuid default null,
  p_status text default null,
  p_level_id uuid default null,
  p_limit int default 50,
  p_offset int default 0
) returns table (
  id uuid,
  admission_no text,
  first_name text,
  middle_name text,
  last_name text,
  dob date,
  gender text,
  status text,
  class_id uuid,
  class_name text,
  level_name text,
  enrolled_on date,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'missing permission: students.view' using errcode = '42501';
  end if;

  return query
  select 
    s.id,
    s.admission_no,
    s.first_name,
    s.middle_name,
    s.last_name,
    s.dob,
    s.gender,
    s.status,
    se.class_id,
    c.name as class_name,
    l.name as level_name,
    s.enrolled_on,
    s.created_at
  from public.students s
  left join public.student_enrolments se on se.student_id = s.id and se.status = 'active'
  left join public.classes c on c.id = se.class_id
  left join public.levels l on l.id = c.level_id
  where s.school_id = p_school
    and (p_search is null or 
         s.first_name ilike '%' || p_search || '%' or 
         s.last_name ilike '%' || p_search || '%' or 
         s.admission_no ilike '%' || p_search || '%')
    and (p_class_id is null or se.class_id = p_class_id)
    and (p_status is null or s.status = p_status)
    and (p_level_id is null or c.level_id = p_level_id)
  order by s.last_name, s.first_name
  limit p_limit offset p_offset;
end;
$$;

-- Create student
create or replace function public.admin_create_student(
  p_school uuid,
  p_admission_no text,
  p_first_name text,
  p_last_name text,
  p_dob date,
  p_gender text,
  p_middle_name text default null,
  p_class_id uuid default null,
  p_enrolled_on date default current_date,
  p_academic_year_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student_id uuid;
begin
  if not app.has_permission(p_school, 'students.create') then
    raise exception 'missing permission: students.create' using errcode = '42501';
  end if;

  insert into public.students (
    school_id, admission_no, first_name, middle_name, last_name, 
    dob, gender, status, enrolled_on
  ) values (
    p_school, p_admission_no, p_first_name, p_middle_name, p_last_name,
    p_dob, p_gender, 'active', p_enrolled_on
  ) returning id into v_student_id;

  if p_class_id is not null then
    insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status)
    values (p_school, v_student_id, p_academic_year_id, p_class_id, 'active');
  end if;

  return v_student_id;
end;
$$;

-- Update student
create or replace function public.admin_update_student(
  p_school uuid,
  p_student_id uuid,
  p_first_name text default null,
  p_middle_name text default null,
  p_last_name text default null,
  p_dob date default null,
  p_gender text default null,
  p_status text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;

  update public.students
  set 
    first_name = coalesce(p_first_name, first_name),
    middle_name = coalesce(p_middle_name, middle_name),
    last_name = coalesce(p_last_name, last_name),
    dob = coalesce(p_dob, dob),
    gender = coalesce(p_gender, gender),
    status = coalesce(p_status, status),
    updated_at = now()
  where id = p_student_id and school_id = p_school;
end;
$$;

-- Change student class
create or replace function public.admin_change_student_class(
  p_school uuid,
  p_student_id uuid,
  p_new_class_id uuid,
  p_effective_date date default current_date
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;

  -- End current enrolment
  update public.student_enrolments
  set status = 'ended'
  where student_id = p_student_id and status = 'active';

  -- Create new enrolment
  insert into public.student_enrolments (school_id, student_id, class_id, status)
  values (p_school, p_student_id, p_new_class_id, 'active');
end;
$$;

-- Bulk promote students
create or replace function public.admin_bulk_promote(
  p_school uuid,
  p_from_class_ids uuid[],
  p_to_class_mapping jsonb -- {"from_class_id": "to_class_id"}
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
  v_from uuid;
  v_to uuid;
begin
  if not app.has_permission(p_school, 'students.promote') then
    raise exception 'missing permission: students.promote' using errcode = '42501';
  end if;

  foreach v_from in array p_from_class_ids loop
    v_to := (p_to_class_mapping ->> v_from::text)::uuid;
    if v_to is not null then
      update public.student_enrolments
      set class_id = v_to, updated_at = now()
      where student_id in (
        select student_id from public.student_enrolments
        where class_id = v_from and status = 'active'
      );
      get diagnostics v_count = row_count;
    end if;
  end loop;

  return v_count;
end;
$$;

-- ============================================================================
-- GUARDIAN MANAGEMENT
-- ============================================================================

-- Get guardians for a student
create or replace function public.admin_student_guardians(
  p_school uuid,
  p_student_id uuid
) returns table (
  id uuid,
  guardian_id uuid,
  full_name text,
  relationship text,
  phone_e164 text,
  email text,
  is_primary boolean,
  is_fee_payer boolean,
  can_pickup boolean,
  verification_status text,
  verified_at timestamptz,
  verified_by uuid
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'missing permission: students.view' using errcode = '42501';
  end if;

  return query
  select 
    sg.id,
    sg.guardian_id,
    g.full_name,
    sg.relationship,
    g.phone_e164,
    g.email,
    sg.is_primary,
    sg.is_fee_payer,
    sg.can_pickup,
    sg.verification_status,
    sg.verified_at,
    sg.verified_by
  from public.student_guardians sg
  join public.guardians g on g.id = sg.guardian_id
  where sg.student_id = p_student_id
  order by sg.is_primary desc, g.full_name;
end;
$$;

-- Add guardian to student
create or replace function public.admin_add_guardian(
  p_school uuid,
  p_student_id uuid,
  p_full_name text,
  p_relationship text,
  p_phone_e164 text,
  p_email text default null,
  p_is_primary boolean default false,
  p_is_fee_payer boolean default false,
  p_can_pickup boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_guardian_id uuid;
  v_link_id uuid;
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  -- Create or get guardian
  insert into public.guardians (school_id, full_name, phone_e164, email)
  values (p_school, p_full_name, p_phone_e164, p_email)
  on conflict (school_id, phone_e164) do update set
    full_name = excluded.full_name,
    email = coalesce(excluded.email, guardians.email)
  returning id into v_guardian_id;

  -- Link to student
  insert into public.student_guardians (
    school_id, student_id, guardian_id, relationship, is_primary, 
    is_fee_payer, can_pickup, verification_status
  ) values (
    p_school, p_student_id, v_guardian_id, p_relationship, p_is_primary,
    p_is_fee_payer, p_can_pickup, 'pending'
  ) returning id into v_link_id;

  return v_link_id;
end;
$$;

-- Verify guardian link
create or replace function public.admin_verify_guardian(
  p_school uuid,
  p_link_id uuid,
  p_verification_method text, -- 'document', 'school_record', 'in_person'
  p_notes text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'missing permission: guardians.verify' using errcode = '42501';
  end if;

  update public.student_guardians
  set 
    verification_status = 'verified',
    verified_at = now(),
    verified_by = auth.uid(),
    verification_method = p_verification_method
  where id = p_link_id and school_id = p_school;
end;
$$;

-- Deactivate guardian link
create or replace function public.admin_deactivate_guardian(
  p_school uuid,
  p_link_id uuid,
  p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  update public.student_guardians
  set 
    verification_status = 'inactive',
    updated_at = now()
  where id = p_link_id and school_id = p_school;
end;
$$;

-- ============================================================================
-- CLASS MANAGEMENT
-- ============================================================================

-- Get classes with student counts
create or replace function public.admin_class_list(
  p_school uuid,
  p_level_id uuid default null,
  p_include_inactive boolean default false
) returns table (
  id uuid,
  name text,
  stream text,
  level_id uuid,
  level_name text,
  capacity int,
  student_count int,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  return query
  select 
    c.id,
    c.name,
    c.stream,
    c.level_id,
    l.name as level_name,
    c.capacity,
    (select count(*)::int from public.student_enrolments se 
     where se.class_id = c.id and se.status = 'active') as student_count,
    c.created_at
  from public.classes c
  join public.levels l on l.id = c.level_id
  where c.school_id = p_school
    and (p_level_id is null or c.level_id = p_level_id)
  order by l.name, c.name;
end;
$$;

-- Create class
create or replace function public.admin_create_class(
  p_school uuid,
  p_name text,
  p_level_id uuid,
  p_stream text default null,
  p_capacity int default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_class_id uuid;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  insert into public.classes (school_id, name, level_id, stream, capacity)
  values (p_school, p_name, p_level_id, p_stream, p_capacity)
  returning id into v_class_id;

  return v_class_id;
end;
$$;

-- Update class
create or replace function public.admin_update_class(
  p_school uuid,
  p_class_id uuid,
  p_name text default null,
  p_stream text default null,
  p_capacity int default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  update public.classes
  set 
    name = coalesce(p_name, name),
    stream = coalesce(p_stream, stream),
    capacity = coalesce(p_capacity, capacity),
    updated_at = now()
  where id = p_class_id and school_id = p_school;
end;
$$;

-- ============================================================================
-- ACADEMIC CALENDAR
-- ============================================================================

-- Get academic years
create or replace function public.admin_academic_years(
  p_school uuid
) returns table (
  id uuid,
  name text,
  starts_on date,
  ends_on date,
  is_current boolean,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  return query
  select ay.id, ay.name, ay.starts_on, ay.ends_on, ay.is_current, ay.created_at
  from public.academic_years ay
  where ay.school_id = p_school
  order by ay.starts_on desc;
end;
$$;

-- Create academic year
create or replace function public.admin_create_academic_year(
  p_school uuid,
  p_name text,
  p_starts_on date,
  p_ends_on date,
  p_is_current boolean default false
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  -- If setting as current, unset others
  if p_is_current then
    update public.academic_years set is_current = false where school_id = p_school;
  end if;

  insert into public.academic_years (school_id, name, starts_on, ends_on, is_current)
  values (p_school, p_name, p_starts_on, p_ends_on, p_is_current)
  returning id into v_year_id;

  return v_year_id;
end;
$$;

-- Get terms for academic year
create or replace function public.admin_terms(
  p_school uuid,
  p_academic_year_id uuid default null
) returns table (
  id uuid,
  academic_year_id uuid,
  name text,
  ordinal int,
  starts_on date,
  ends_on date,
  next_term_begins_on date,
  status text,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  return query
  select 
    t.id,
    t.academic_year_id,
    t.name,
    t.ordinal,
    t.starts_on,
    t.ends_on,
    t.next_term_begins_on,
    t.status,
    t.created_at
  from public.terms t
  join public.academic_years ay on ay.id = t.academic_year_id
  where ay.school_id = p_school
    and (p_academic_year_id is null or t.academic_year_id = p_academic_year_id)
  order by t.ordinal;
end;
$$;

-- Create term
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
    p_school, p_academic_year_id, p_name, p_ordinal, p_starts_on, p_ends_on, p_next_term_begins_on, 'upcoming'
  ) returning id into v_term_id;

  return v_term_id;
end;
$$;

-- Update term status (lock/unlock)
create or replace function public.admin_set_term_status(
  p_school uuid,
  p_term_id uuid,
  p_status text, -- 'upcoming', 'current', 'closed', 'locked'
  p_reason text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  update public.terms
  set status = p_status
  where id = p_term_id and school_id = p_school;
end;
$$;

-- ============================================================================
-- MARKS WORKFLOW
-- ============================================================================

-- Get mark sheets for review
create or replace function public.admin_mark_sheets(
  p_school uuid,
  p_class_id uuid default null,
  p_subject_id uuid default null,
  p_status text default null,
  p_term_id uuid default null
) returns table (
  id uuid,
  class_subject_id uuid,
  class_id uuid,
  class_name text,
  subject_id uuid,
  subject_name text,
  term_id uuid,
  status text,
  submitted_by uuid,
  submitted_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_comment text,
  student_count int,
  marks_entered int
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'missing permission: marks.review' using errcode = '42501';
  end if;

  return query
  select 
    ms.id,
    ms.class_subject_id,
    cs.class_id,
    c.name as class_name,
    cs.subject_id,
    s.name as subject_name,
    ms.term_id,
    ms.status,
    ms.submitted_by,
    ms.submitted_at,
    ms.reviewed_by,
    ms.reviewed_at,
    ms.review_comment,
    (select count(*)::int from public.student_enrolments se 
     where se.class_id = cs.class_id and se.status = 'active') as student_count,
    (select count(*)::int from public.marks m 
     where m.sheet_id = ms.id) as marks_entered
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id
  join public.classes c on c.id = cs.class_id
  join public.subjects s on s.id = cs.subject_id
  where ms.school_id = p_school
    and (p_class_id is null or cs.class_id = p_class_id)
    and (p_subject_id is null or cs.subject_id = p_subject_id)
    and (p_status is null or ms.status = p_status)
    and (p_term_id is null or ms.term_id = p_term_id)
  order by ms.created_at desc;
end;
$$;

-- Approve mark sheet
create or replace function public.admin_approve_mark_sheet(
  p_school uuid,
  p_mark_sheet_id uuid,
  p_comments text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;

  update public.mark_sheets
  set 
    status = 'approved',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_comment = p_comments
  where id = p_mark_sheet_id and school_id = p_school;
end;
$$;

-- Return mark sheet for revision
create or replace function public.admin_return_mark_sheet(
  p_school uuid,
  p_mark_sheet_id uuid,
  p_comments text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;

  update public.mark_sheets
  set 
    status = 'returned',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    review_comment = p_comments
  where id = p_mark_sheet_id and school_id = p_school;
end;
$$;

-- Reopen mark sheet
create or replace function public.admin_reopen_mark_sheet(
  p_school uuid,
  p_mark_sheet_id uuid,
  p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.reopen') then
    raise exception 'missing permission: marks.reopen' using errcode = '42501';
  end if;

  update public.mark_sheets
  set 
    status = 'draft',
    updated_at = now()
  where id = p_mark_sheet_id and school_id = p_school;
end;
$$;

-- ============================================================================
-- REPORT CARDS
-- ============================================================================

-- Get report cards for a class
create or replace function public.admin_report_cards(
  p_school uuid,
  p_class_id uuid,
  p_term_id uuid,
  p_status text default null
) returns table (
  id uuid,
  student_id uuid,
  student_name text,
  admission_no text,
  status text,
  published_at timestamptz,
  pdf_path text,
  reference_code text,
  version int
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'reportcards.manage') then
    raise exception 'missing permission: reportcards.manage' using errcode = '42501';
  end if;

  return query
  select 
    rc.id,
    rc.student_id,
    (s.first_name || ' ' || coalesce(s.middle_name || ' ', '') || s.last_name) as student_name,
    s.admission_no,
    rc.status,
    rc.published_at,
    rc.pdf_path,
    rc.reference_code,
    rc.version
  from public.report_cards rc
  join public.students s on s.id = rc.student_id
  join public.student_enrolments se on se.student_id = rc.student_id and se.class_id = p_class_id and se.status = 'active'
  where rc.school_id = p_school
    and rc.term_id = p_term_id
    and (p_status is null or rc.status = p_status)
  order by s.last_name, s.first_name;
end;
$$;

-- Publish report cards for a class
create or replace function public.admin_publish_report_cards(
  p_school uuid,
  p_class_id uuid,
  p_term_id uuid
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'reportcards.publish') then
    raise exception 'missing permission: reportcards.publish' using errcode = '42501';
  end if;

  update public.report_cards rc
  set 
    status = 'published',
    published_at = now()
  from public.student_enrolments se
  where rc.student_id = se.student_id
    and se.class_id = p_class_id
    and se.status = 'active'
    and rc.school_id = p_school
    and rc.term_id = p_term_id
    and rc.status = 'draft';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Withdraw report cards
create or replace function public.admin_withdraw_report_cards(
  p_school uuid,
  p_class_id uuid,
  p_term_id uuid,
  p_reason text
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'reportcards.withdraw') then
    raise exception 'missing permission: reportcards.withdraw' using errcode = '42501';
  end if;

  update public.report_cards rc
  set 
    status = 'withdrawn'
  from public.student_enrolments se
  where rc.student_id = se.student_id
    and se.class_id = p_class_id
    and se.status = 'active'
    and rc.school_id = p_school
    and rc.term_id = p_term_id
    and rc.status = 'published';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ============================================================================
-- ATTENDANCE
-- ============================================================================

-- Get attendance records for a class
create or replace function public.admin_attendance(
  p_school uuid,
  p_class_id uuid,
  p_date date,
  p_term_id uuid default null
) returns table (
  id uuid,
  student_id uuid,
  student_name text,
  admission_no text,
  status text,
  reason text,
  recorded_by uuid,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.view') then
    raise exception 'missing permission: attendance.view' using errcode = '42501';
  end if;

  return query
  select 
    ar.id,
    ar.student_id,
    (s.first_name || ' ' || coalesce(s.middle_name || ' ', '') || s.last_name) as student_name,
    s.admission_no,
    ar.status,
    ar.reason,
    ar.recorded_by,
    ar.created_at
  from public.attendance_records ar
  join public.students s on s.id = ar.student_id
  where ar.school_id = p_school
    and ar.class_id = p_class_id
    and ar.date = p_date
  order by s.last_name, s.first_name;
end;
$$;

-- Record attendance
create or replace function public.admin_record_attendance(
  p_school uuid,
  p_class_id uuid,
  p_date date,
  p_records jsonb -- [{"student_id": "...", "status": "present", "reason": "..."}]
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
  v_record jsonb;
begin
  if not app.has_permission(p_school, 'attendance.record') then
    raise exception 'missing permission: attendance.record' using errcode = '42501';
  end if;

  for v_record in select * from jsonb_array_elements(p_records) loop
    insert into public.attendance_records (
      school_id, class_id, student_id, date, status, reason, recorded_by
    ) values (
      p_school,
      p_class_id,
      (v_record ->> 'student_id')::uuid,
      p_date,
      v_record ->> 'status',
      v_record ->> 'reason',
      auth.uid()
    )
    on conflict (school_id, class_id, student_id, date) do update set
      status = excluded.status,
      reason = excluded.reason,
      recorded_by = excluded.recorded_by,
      created_at = now();
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ============================================================================
-- USER & ROLE MANAGEMENT
-- ============================================================================

-- Get staff list with roles
create or replace function public.admin_staff_list(
  p_school uuid,
  p_search text default null,
  p_role_id uuid default null,
  p_status text default null
) returns table (
  user_id uuid,
  full_name text,
  email text,
  roles text[],
  status text,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  return query
  select 
    sm.user_id,
    p.full_name,
    p.email,
    array_agg(r.name) as roles,
    sm.status,
    sm.created_at
  from public.school_memberships sm
  join public.profiles p on p.id = sm.user_id
  left join public.membership_roles mr on mr.membership_id = sm.id
  left join public.roles r on r.id = mr.role_id
  where sm.school_id = p_school
    and (p_search is null or 
         p.full_name ilike '%' || p_search || '%' or 
         p.email ilike '%' || p_search || '%')
    and (p_role_id is null or mr.role_id = p_role_id)
    and (p_status is null or sm.status = p_status)
  group by sm.user_id, p.full_name, p.email, sm.status, sm.created_at
  order by p.full_name;
end;
$$;

-- Deactivate user
create or replace function public.admin_deactivate_user(
  p_school uuid,
  p_user_id uuid,
  p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  update public.school_memberships
  set status = 'suspended'
  where school_id = p_school and user_id = p_user_id;
end;
$$;

-- Reactivate user
create or replace function public.admin_reactivate_user(
  p_school uuid,
  p_user_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  update public.school_memberships
  set status = 'active'
  where school_id = p_school and user_id = p_user_id;
end;
$$;

-- Reset user MFA
create or replace function public.admin_reset_user_mfa(
  p_school uuid,
  p_user_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  delete from auth.mfa_factors where user_id = p_user_id;
end;
$$;

-- ============================================================================
-- NOTICES & MESSAGES
-- ============================================================================

-- Get notices
create or replace function public.admin_notices(
  p_school uuid,
  p_audience text default null, -- 'all', 'parents', 'staff', 'class'
  p_status text default null,
  p_limit int default 50,
  p_offset int default 0
) returns table (
  id uuid,
  subject text,
  body text,
  audience text,
  recipient_count int,
  sent_by uuid,
  sender_name text,
  sent_at timestamptz,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  return query
  select 
    n.id,
    n.subject,
    n.body,
    n.audience,
    n.recipient_count,
    n.created_by,
    p.full_name as sender_name,
    n.sent_at,
    n.created_at
  from public.school_notices n
  left join public.profiles p on p.id = n.created_by
  where n.school_id = p_school
    and (p_audience is null or n.audience = p_audience)
  order by n.created_at desc
  limit p_limit offset p_offset;
end;
$$;

-- Send notice
create or replace function public.admin_send_notice(
  p_school uuid,
  p_subject text,
  p_body text,
  p_audience text, -- 'all', 'parents', 'staff', 'class'
  p_class_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_notice_id uuid;
  v_recipient_count int := 0;
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  -- Calculate recipient count based on audience
  if p_audience = 'all' then
    select count(*) into v_recipient_count from public.school_memberships where school_id = p_school and status = 'active';
  elsif p_audience = 'staff' then
    select count(*) into v_recipient_count from public.school_memberships sm
    join public.membership_roles mr on mr.membership_id = sm.id
    join public.roles r on r.id = mr.role_id
    where sm.school_id = p_school and sm.status = 'active' and r.name != 'Parent';
  elsif p_audience = 'parents' then
    select count(*) into v_recipient_count from public.guardians g
    join public.student_guardians sg on sg.guardian_id = g.id
    join public.students s on s.id = sg.student_id
    where s.school_id = p_school;
  elsif p_audience = 'class' and p_class_id is not null then
    select count(*) into v_recipient_count from public.student_enrolments se
    join public.students s on s.id = se.student_id
    where se.class_id = p_class_id and se.status = 'active' and s.school_id = p_school;
  end if;

  insert into public.school_notices (
    school_id, audience, subject, body, recipient_count, created_by, sent_at
  ) values (
    p_school, p_audience, p_subject, p_body, v_recipient_count, auth.uid(), now()
  ) returning id into v_notice_id;

  return v_notice_id;
end;
$$;

-- ============================================================================
-- SCHOOL SETTINGS
-- ============================================================================

-- Get school settings
create or replace function public.admin_school_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'school', (select row_to_json(s) from public.schools s where s.id = p_school),
      'settings', (select row_to_json(ss) from public.school_settings ss where ss.school_id = p_school),
      'feature_flags', (select jsonb_agg(row_to_json(ff)) from public.feature_flags ff where ff.school_id = p_school)
    )
  );
end;
$$;

-- Update school settings
create or replace function public.admin_update_school_settings(
  p_school uuid,
  p_academic_year_label text default null,
  p_sms_monthly_cap int default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  update public.school_settings
  set 
    academic_year_label = coalesce(p_academic_year_label, academic_year_label),
    sms_monthly_cap = coalesce(p_sms_monthly_cap, sms_monthly_cap),
    updated_at = now()
  where school_id = p_school;
end;
$$;

-- ============================================================================
-- TERM CLOSING
-- ============================================================================

-- Get term closing checklist
create or replace function public.admin_term_closing_checklist(
  p_school uuid,
  p_term_id uuid
) returns table (
  check_item text,
  is_complete boolean,
  details text
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  return query
  select * from (
    -- All marks submitted
    select 
      'All marks submitted' as check_item,
      not exists (
        select 1 from public.mark_sheets ms
        where ms.term_id = p_term_id and ms.status in ('draft', 'submitted')
      ) as is_complete,
      (select count(*)::text from public.mark_sheets ms 
       where ms.term_id = p_term_id and ms.status in ('draft', 'submitted')) || ' mark sheets pending' as details
    
    union all
    
    -- All marks approved
    select 
      'All marks approved' as check_item,
      not exists (
        select 1 from public.mark_sheets ms
        where ms.term_id = p_term_id and ms.status = 'submitted'
      ) as is_complete,
      (select count(*)::text from public.mark_sheets ms 
       where ms.term_id = p_term_id and ms.status = 'submitted') || ' awaiting approval' as details
    
    union all
    
    -- Report cards generated
    select 
      'Report cards generated' as check_item,
      exists (
        select 1 from public.report_cards rc
        where rc.term_id = p_term_id
      ) as is_complete,
      (select count(*)::text from public.report_cards rc 
       where rc.term_id = p_term_id) || ' report cards' as details
    
    union all
    
    -- Attendance complete
    select 
      'Attendance records complete' as check_item,
      not exists (
        select 1 from public.classes c
        where c.school_id = p_school
        and not exists (
          select 1 from public.attendance_records ar
          where ar.class_id = c.id
        )
      ) as is_complete,
      'Check attendance records' as details
    
    union all
    
    -- Fees reconciled
    select 
      'Fees reconciled' as check_item,
      not exists (
        select 1 from public.cashier_sessions cs
        where cs.school_id = p_school and cs.status = 'open'
      ) as is_complete,
      'Check cashier sessions' as details
  ) checklist;
end;
$$;

-- ============================================================================
-- DATA QUALITY
-- ============================================================================

-- Get data quality issues
create or replace function public.admin_data_quality(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'missing permission: students.view' using errcode = '42501';
  end if;

  return (
    with issues as (
      select 
        'Students without class'::text as issue_type,
        count(*)::int as issue_count,
        'Active students not enrolled in any class'::text as details
      from public.students s
      where s.school_id = p_school and s.status = 'active'
      and not exists (
        select 1 from public.student_enrolments se
        where se.student_id = s.id and se.status = 'active'
      )
      
      union all
      
      select 
        'Students without guardians'::text as issue_type,
        count(*)::int as issue_count,
        'Active students with no guardian linked'::text as details
      from public.students s
      where s.school_id = p_school and s.status = 'active'
      and not exists (
        select 1 from public.student_guardians sg
        where sg.student_id = s.id
      )
      
      union all
      
      select 
        'Unverified guardian links'::text as issue_type,
        count(*)::int as issue_count,
        'Guardian links awaiting verification'::text as details
      from public.student_guardians sg
      join public.students s on s.id = sg.student_id
      where s.school_id = p_school and sg.verification_status = 'pending'
      
      union all
      
      select 
        'Potential duplicate students'::text as issue_type,
        count(*)::int as issue_count,
        'Students with same name and date of birth'::text as details
      from (
        select first_name, last_name, dob, count(*)
        from public.students
        where school_id = p_school
        group by first_name, last_name, dob
        having count(*) > 1
      ) dupes
      
      union all
      
      select 
        'Classes over capacity'::text as issue_type,
        count(*)::int as issue_count,
        'Classes exceeding maximum capacity'::text as details
      from public.classes c
      where c.school_id = p_school and c.capacity is not null
      and (select count(*) from public.student_enrolments se 
           where se.class_id = c.id and se.status = 'active') > c.capacity
    )
    select jsonb_agg(jsonb_build_object(
      'type', issue_type,
      'count', issue_count,
      'details', details
    )) from issues where issue_count > 0
  );
end;
$$;

-- ============================================================================
-- GRANTS
-- ============================================================================

grant execute on function public.admin_student_list(uuid, text, uuid, text, uuid, int, int) to authenticated;
grant execute on function public.admin_create_student(uuid, text, text, text, date, text, text, uuid, date, uuid) to authenticated;
grant execute on function public.admin_update_student(uuid, uuid, text, text, text, date, text, text) to authenticated;
grant execute on function public.admin_change_student_class(uuid, uuid, uuid, date) to authenticated;
grant execute on function public.admin_bulk_promote(uuid, uuid[], jsonb) to authenticated;
grant execute on function public.admin_student_guardians(uuid, uuid) to authenticated;
grant execute on function public.admin_add_guardian(uuid, uuid, text, text, text, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.admin_verify_guardian(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_deactivate_guardian(uuid, uuid, text) to authenticated;
grant execute on function public.admin_class_list(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_create_class(uuid, text, uuid, text, int) to authenticated;
grant execute on function public.admin_update_class(uuid, uuid, text, text, int) to authenticated;
grant execute on function public.admin_academic_years(uuid) to authenticated;
grant execute on function public.admin_create_academic_year(uuid, text, date, date, boolean) to authenticated;
grant execute on function public.admin_terms(uuid, uuid) to authenticated;
grant execute on function public.admin_create_term(uuid, uuid, text, int, date, date, date) to authenticated;
grant execute on function public.admin_set_term_status(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_mark_sheets(uuid, uuid, uuid, text, uuid) to authenticated;
grant execute on function public.admin_approve_mark_sheet(uuid, uuid, text) to authenticated;
grant execute on function public.admin_return_mark_sheet(uuid, uuid, text) to authenticated;
grant execute on function public.admin_reopen_mark_sheet(uuid, uuid, text) to authenticated;
grant execute on function public.admin_report_cards(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.admin_publish_report_cards(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_withdraw_report_cards(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.admin_attendance(uuid, uuid, date, uuid) to authenticated;
grant execute on function public.admin_record_attendance(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.admin_staff_list(uuid, text, uuid, text) to authenticated;
grant execute on function public.admin_deactivate_user(uuid, uuid, text) to authenticated;
grant execute on function public.admin_reactivate_user(uuid, uuid) to authenticated;
grant execute on function public.admin_reset_user_mfa(uuid, uuid) to authenticated;
grant execute on function public.admin_notices(uuid, text, text, int, int) to authenticated;
grant execute on function public.admin_send_notice(uuid, text, text, text, uuid) to authenticated;
grant execute on function public.admin_school_settings(uuid) to authenticated;
grant execute on function public.admin_update_school_settings(uuid, text, int) to authenticated;
grant execute on function public.admin_term_closing_checklist(uuid, uuid) to authenticated;
grant execute on function public.admin_data_quality(uuid) to authenticated;
