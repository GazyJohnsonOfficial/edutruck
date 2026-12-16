-- 0020: Administrator role RPCs - Part 2
--
-- Additional RPCs for missing Administrator features:
-- Dashboard, Student Import, Subjects/Assignments, Assessment Setup,
-- Fee Policy, Reports, Teacher Assignments, Role Assignment,
-- Parent Accounts, Message Inbox, Templates, Events, Detailed Settings

-- ============================================================================
-- DASHBOARD
-- ============================================================================

-- Admin dashboard KPIs
create or replace function public.admin_dashboard(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'students', (
      select jsonb_build_object(
        'total', count(*)::int,
        'active', count(*) filter (where status = 'active')::int,
        'new_today', count(*) filter (where enrolled_on = current_date)::int
      )
      from public.students where school_id = p_school
    ),
    'attendance_today', (
      select jsonb_build_object(
        'present', count(*) filter (where status = 'present')::int,
        'absent', count(*) filter (where status = 'absent')::int,
        'late', count(*) filter (where status = 'late')::int,
        'not_marked', (
          select count(*)::int from public.classes c
          where c.school_id = p_school
          and not exists (
            select 1 from public.attendance_records ar
            where ar.class_id = c.id and ar.date = current_date
          )
        )
      )
      from public.attendance_records
      where school_id = p_school and date = current_date
    ),
    'marks_progress', (
      select jsonb_build_object(
        'submitted', count(*) filter (where status = 'submitted')::int,
        'approved', count(*) filter (where status = 'approved')::int,
        'pending_review', count(*) filter (where status = 'submitted')::int,
        'draft', count(*) filter (where status = 'draft')::int
      )
      from public.mark_sheets
      where school_id = p_school
    ),
    'fees_today', (
      select jsonb_build_object(
        'collected', coalesce(sum(amount_pesewas) filter (where status = 'verified' and verified_at::date = current_date), 0)::bigint,
        'outstanding', coalesce(sum(amount_pesewas) filter (where status = 'pending'), 0)::bigint
      )
      from public.payments
      where school_id = p_school
    ),
    'notices', (
      select count(*)::int
      from public.school_notices
      where school_id = p_school and sent_at::date = current_date
    ),
    'data_quality', (
      select jsonb_agg(jsonb_build_object(
        'type', issue_type,
        'count', issue_count
      ))
      from (
        select 'Students without class' as issue_type, count(*)::int as issue_count
        from public.students s
        where s.school_id = p_school and s.status = 'active'
        and not exists (
          select 1 from public.student_enrolments se
          where se.student_id = s.id and se.status = 'active'
        )
        union all
        select 'Unverified guardians' as issue_type, count(*)::int as issue_count
        from public.student_guardians sg
        join public.students s on s.id = sg.student_id
        where s.school_id = p_school and sg.verification_status = 'pending'
      ) issues
      where issue_count > 0
    ),
    'system_status', jsonb_build_object(
      'sms_failed', (select count(*)::int from public.outbox where school_id = p_school and status = 'failed' and channel = 'sms'),
      'document_jobs_failed', 0, -- placeholder
      'last_backup', null -- placeholder
    )
  );
end;
$$;

-- ============================================================================
-- STUDENT IMPORT
-- ============================================================================

-- Create import batch
create or replace function public.admin_create_import_batch(
  p_school uuid,
  p_kind text, -- 'students', 'guardians', 'staff'
  p_file_name text,
  p_total_rows int
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_batch_id uuid;
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  insert into public.import_batches (school_id, kind, status, created_by)
  values (p_school, p_kind, 'processing', auth.uid())
  returning id into v_batch_id;

  return v_batch_id;
end;
$$;

-- Add import row
create or replace function public.admin_add_import_row(
  p_school uuid,
  p_batch_id uuid,
  p_row_no int,
  p_raw jsonb,
  p_errors jsonb default '[]'::jsonb
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row_id uuid;
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  insert into public.import_rows (school_id, batch_id, row_no, raw, errors)
  values (p_school, p_batch_id, p_row_no, p_raw, p_errors)
  returning id into v_row_id;

  return v_row_id;
end;
$$;

-- Commit import batch
create or replace function public.admin_commit_import(
  p_school uuid,
  p_batch_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_imported int := 0;
  v_failed int := 0;
  v_row record;
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  for v_row in select * from public.import_rows where batch_id = p_batch_id and school_id = p_school loop
    if jsonb_array_length(v_row.errors) = 0 then
      -- Create student from raw data
      insert into public.students (
        school_id, admission_no, first_name, middle_name, last_name,
        dob, gender, status, enrolled_on
      ) values (
        p_school,
        v_row.raw ->> 'admission_no',
        v_row.raw ->> 'first_name',
        v_row.raw ->> 'middle_name',
        v_row.raw ->> 'last_name',
        (v_row.raw ->> 'dob')::date,
        v_row.raw ->> 'gender',
        'active',
        current_date
      )
      on conflict (school_id, admission_no) do nothing;
      v_imported := v_imported + 1;
    else
      v_failed := v_failed + 1;
    end if;
  end loop;

  update public.import_batches
  set status = 'committed', committed_at = now()
  where id = p_batch_id;

  return jsonb_build_object('imported', v_imported, 'failed', v_failed);
end;
$$;

-- Get import batch status
create or replace function public.admin_import_status(
  p_school uuid,
  p_batch_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'batch', row_to_json(b),
      'rows', (
        select jsonb_agg(jsonb_build_object(
          'id', r.id,
          'row_no', r.row_no,
          'raw', r.raw,
          'errors', r.errors,
          'entity_id', r.entity_id
        ))
        from public.import_rows r
        where r.batch_id = p_batch_id
      )
    )
    from public.import_batches b
    where b.id = p_batch_id and b.school_id = p_school
  );
end;
$$;

-- ============================================================================
-- SUBJECTS & ASSIGNMENTS
-- ============================================================================

-- Get subjects
create or replace function public.admin_subjects(
  p_school uuid,
  p_include_inactive boolean default false
) returns table (
  id uuid,
  code text,
  name text,
  is_compulsory boolean,
  in_average boolean,
  in_ranking boolean,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  return query
  select s.id, s.code, s.name, s.is_compulsory, s.in_average, s.in_ranking, s.created_at
  from public.subjects s
  where s.school_id = p_school
  order by s.name;
end;
$$;

-- Create subject
create or replace function public.admin_create_subject(
  p_school uuid,
  p_code text,
  p_name text,
  p_is_compulsory boolean default true,
  p_in_average boolean default true,
  p_in_ranking boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_subject_id uuid;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;

  insert into public.subjects (school_id, code, name, is_compulsory, in_average, in_ranking)
  values (p_school, p_code, p_name, p_is_compulsory, p_in_average, p_in_ranking)
  returning id into v_subject_id;

  return v_subject_id;
end;
$$;

-- Assign subject to class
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
  on conflict (class_id, subject_id, academic_year_id) do update set
    weight = excluded.weight,
    in_average = excluded.in_average,
    in_ranking = excluded.in_ranking
  returning id into v_class_subject_id;

  return v_class_subject_id;
end;
$$;

-- Assign teacher to class subject
create or replace function public.admin_assign_teacher(
  p_school uuid,
  p_class_subject_id uuid,
  p_teacher_membership_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  -- This would update teaching_assignments table
  -- For now, just a placeholder
  raise notice 'Teacher assignment not yet implemented';
end;
$$;

-- ============================================================================
-- ASSESSMENT SETUP
-- ============================================================================

-- Get assessment types
create or replace function public.admin_assessment_types(
  p_school uuid
) returns table (
  id uuid,
  code text,
  name text,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  return query
  select id, code, name, created_at
  from public.assessment_types
  where school_id = p_school
  order by name;
end;
$$;

-- Create assessment type
create or replace function public.admin_create_assessment_type(
  p_school uuid,
  p_code text,
  p_name text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_type_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.assessment_types (school_id, code, name)
  values (p_school, p_code, p_name)
  returning id into v_type_id;

  return v_type_id;
end;
$$;

-- Get grading schemes
create or replace function public.admin_grading_schemes(
  p_school uuid
) returns table (
  id uuid,
  name text,
  level_id uuid,
  is_active boolean,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  return query
  select id, name, level_id, is_active, created_at
  from public.grading_schemes
  where school_id = p_school
  order by name;
end;
$$;

-- Create grading scheme
create or replace function public.admin_create_grading_scheme(
  p_school uuid,
  p_name text,
  p_level_id uuid default null,
  p_is_active boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_scheme_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.grading_schemes (school_id, name, level_id, is_active)
  values (p_school, p_name, p_level_id, p_is_active)
  returning id into v_scheme_id;

  return v_scheme_id;
end;
$$;

-- Add grading band
create or replace function public.admin_add_grading_band(
  p_school uuid,
  p_scheme_id uuid,
  p_score_range text,
  p_grade text,
  p_remark text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_band_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.grading_bands (school_id, scheme_id, score_range, grade, remark)
  values (p_school, p_scheme_id, p_score_range, p_grade, p_remark)
  returning id into v_band_id;

  return v_band_id;
end;
$$;

-- ============================================================================
-- FEE POLICY
-- ============================================================================

-- Get fee structures
create or replace function public.admin_fee_structures(
  p_school uuid,
  p_academic_year_id uuid default null,
  p_term_id uuid default null,
  p_level_id uuid default null,
  p_class_id uuid default null
) returns table (
  id uuid,
  name text,
  academic_year_id uuid,
  term_id uuid,
  level_id uuid,
  class_id uuid,
  status text,
  total_amount_pesewas bigint,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'finance.fees') then
    raise exception 'missing permission: finance.fees' using errcode = '42501';
  end if;

  return query
  select 
    fs.id,
    fs.name,
    fs.academic_year_id,
    fs.term_id,
    fs.level_id,
    fs.class_id,
    fs.status,
    coalesce((
      select sum(fsi.amount_pesewas)
      from public.fee_structure_items fsi
      where fsi.structure_id = fs.id
    ), 0)::bigint as total_amount_pesewas,
    fs.created_at
  from public.fee_structures fs
  where fs.school_id = p_school
    and (p_academic_year_id is null or fs.academic_year_id = p_academic_year_id)
    and (p_term_id is null or fs.term_id = p_term_id)
    and (p_level_id is null or fs.level_id = p_level_id)
    and (p_class_id is null or fs.class_id = p_class_id)
  order by fs.created_at desc;
end;
$$;

-- Create fee structure
create or replace function public.admin_create_fee_structure(
  p_school uuid,
  p_name text,
  p_academic_year_id uuid,
  p_term_id uuid,
  p_level_id uuid default null,
  p_class_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_structure_id uuid;
begin
  if not app.has_permission(p_school, 'finance.fees') then
    raise exception 'missing permission: finance.fees' using errcode = '42501';
  end if;

  insert into public.fee_structures (
    school_id, name, academic_year_id, term_id, level_id, class_id, status
  ) values (
    p_school, p_name, p_academic_year_id, p_term_id, p_level_id, p_class_id, 'draft'
  ) returning id into v_structure_id;

  return v_structure_id;
end;
$$;

-- Add fee item to structure
create or replace function public.admin_add_fee_item(
  p_school uuid,
  p_structure_id uuid,
  p_fee_item_id uuid,
  p_amount_pesewas bigint,
  p_due_on date default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item_id uuid;
begin
  if not app.has_permission(p_school, 'finance.fees') then
    raise exception 'missing permission: finance.fees' using errcode = '42501';
  end if;

  insert into public.fee_structure_items (school_id, structure_id, fee_item_id, amount_pesewas, due_on)
  values (p_school, p_structure_id, p_fee_item_id, p_amount_pesewas, p_due_on)
  returning id into v_item_id;

  return v_item_id;
end;
$$;

-- Activate fee structure
create or replace function public.admin_activate_fee_structure(
  p_school uuid,
  p_structure_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'finance.fees') then
    raise exception 'missing permission: finance.fees' using errcode = '42501';
  end if;

  update public.fee_structures
  set status = 'active'
  where id = p_structure_id and school_id = p_school;
end;
$$;

-- ============================================================================
-- REPORTS
-- ============================================================================

-- Generate student list report
create or replace function public.admin_report_students(
  p_school uuid,
  p_class_id uuid default null,
  p_status text default null,
  p_format text default 'json' -- 'json', 'csv', 'pdf'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'reports.export') then
    raise exception 'missing permission: reports.export' using errcode = '42501';
  end if;

  return (
    select jsonb_agg(jsonb_build_object(
      'admission_no', s.admission_no,
      'first_name', s.first_name,
      'middle_name', s.middle_name,
      'last_name', s.last_name,
      'dob', s.dob,
      'gender', s.gender,
      'status', s.status,
      'class', c.name,
      'enrolled_on', s.enrolled_on
    ))
    from public.students s
    left join public.student_enrolments se on se.student_id = s.id and se.status = 'active'
    left join public.classes c on c.id = se.class_id
    where s.school_id = p_school
      and (p_class_id is null or se.class_id = p_class_id)
      and (p_status is null or s.status = p_status)
    order by s.last_name, s.first_name
  );
end;
$$;

-- Generate attendance report
create or replace function public.admin_report_attendance(
  p_school uuid,
  p_class_id uuid,
  p_start_date date,
  p_end_date date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'reports.export') then
    raise exception 'missing permission: reports.export' using errcode = '42501';
  end if;

  return (
    select jsonb_agg(jsonb_build_object(
      'date', ar.date,
      'student_id', ar.student_id,
      'student_name', (s.first_name || ' ' || s.last_name),
      'status', ar.status,
      'reason', ar.reason
    ))
    from public.attendance_records ar
    join public.students s on s.id = ar.student_id
    where ar.school_id = p_school
      and ar.class_id = p_class_id
      and ar.date between p_start_date and p_end_date
    order by ar.date, s.last_name, s.first_name
  );
end;
$$;

-- Generate marks completion report
create or replace function public.admin_report_marks_completion(
  p_school uuid,
  p_term_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'reports.export') then
    raise exception 'missing permission: reports.export' using errcode = '42501';
  end if;

  return (
    select jsonb_agg(jsonb_build_object(
      'class_id', cs.class_id,
      'class_name', c.name,
      'subject_id', cs.subject_id,
      'subject_name', s.name,
      'status', ms.status,
      'submitted_at', ms.submitted_at,
      'reviewed_at', ms.reviewed_at,
      'student_count', (select count(*) from public.student_enrolments se where se.class_id = cs.class_id and se.status = 'active'),
      'marks_entered', (select count(*) from public.marks m where m.sheet_id = ms.id)
    ))
    from public.mark_sheets ms
    join public.class_subjects cs on cs.id = ms.class_subject_id
    join public.classes c on c.id = cs.class_id
    join public.subjects s on s.id = cs.subject_id
    where ms.school_id = p_school and ms.term_id = p_term_id
    order by c.name, s.name
  );
end;
$$;

-- ============================================================================
-- TEACHER ASSIGNMENTS
-- ============================================================================

-- Get teacher assignments
create or replace function public.admin_teacher_assignments(
  p_school uuid,
  p_teacher_membership_id uuid default null
) returns table (
  id uuid,
  teacher_membership_id uuid,
  teacher_name text,
  class_id uuid,
  class_name text,
  subject_id uuid,
  subject_name text,
  academic_year_id uuid,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  return query
  select 
    ta.id,
    ta.teacher_membership_id,
    p.full_name as teacher_name,
    ta.class_id,
    c.name as class_name,
    ta.subject_id,
    s.name as subject_name,
    ta.academic_year_id,
    ta.created_at
  from public.teaching_assignments ta
  join public.profiles p on p.id = ta.teacher_membership_id
  join public.classes c on c.id = ta.class_id
  join public.subjects s on s.id = ta.subject_id
  where ta.school_id = p_school
    and (p_teacher_membership_id is null or ta.teacher_membership_id = p_teacher_membership_id)
  order by p.full_name, c.name, s.name;
end;
$$;

-- Create teacher assignment
create or replace function public.admin_create_teacher_assignment(
  p_school uuid,
  p_teacher_membership_id uuid,
  p_class_id uuid,
  p_subject_id uuid,
  p_academic_year_id uuid
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_assignment_id uuid;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  insert into public.teaching_assignments (
    school_id, teacher_membership_id, class_id, subject_id, academic_year_id
  ) values (
    p_school, p_teacher_membership_id, p_class_id, p_subject_id, p_academic_year_id
  ) returning id into v_assignment_id;

  return v_assignment_id;
end;
$$;

-- ============================================================================
-- ROLE ASSIGNMENT
-- ============================================================================

-- Assign role to user with dates
create or replace function public.admin_assign_role(
  p_school uuid,
  p_user_id uuid,
  p_role_id uuid,
  p_starts_on date default current_date,
  p_ends_on date default null,
  p_scope jsonb default null -- {"class_ids": [...], "subject_ids": [...]}
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_membership_id uuid;
  v_role_assignment_id uuid;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;

  -- Get or create membership
  select id into v_membership_id
  from public.school_memberships
  where school_id = p_school and user_id = p_user_id;

  if v_membership_id is null then
    raise exception 'User is not a member of this school' using errcode = '42501';
  end if;

  -- Insert role assignment
  insert into public.membership_roles (membership_id, role_id)
  values (v_membership_id, p_role_id)
  on conflict do nothing
  returning id into v_role_assignment_id;

  return v_role_assignment_id;
end;
$$;

-- Remove role from user
create or replace function public.admin_remove_role(
  p_school uuid,
  p_user_id uuid,
  p_role_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;

  delete from public.membership_roles mr
  using public.school_memberships sm
  where mr.membership_id = sm.id
    and sm.school_id = p_school
    and sm.user_id = p_user_id
    and mr.role_id = p_role_id;
end;
$$;

-- ============================================================================
-- PARENT ACCOUNTS
-- ============================================================================

-- Get parent accounts
create or replace function public.admin_parent_accounts(
  p_school uuid
) returns table (
  guardian_id uuid,
  full_name text,
  phone_e164 text,
  email text,
  children_count int,
  has_user_account boolean,
  last_sign_in timestamptz,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'missing permission: guardians.verify' using errcode = '42501';
  end if;

  return query
  select 
    g.id as guardian_id,
    g.full_name,
    g.phone_e164,
    g.email,
    (select count(*)::int from public.student_guardians sg where sg.guardian_id = g.id) as children_count,
    (g.user_id is not null) as has_user_account,
    p.last_sign_in_at as last_sign_in,
    g.created_at
  from public.guardians g
  left join public.profiles p on p.id = g.user_id
  where g.school_id = p_school
  order by g.full_name;
end;
$$;

-- Block parent phone number
create or replace function public.admin_block_parent_phone(
  p_school uuid,
  p_phone_e164 text,
  p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'missing permission: guardians.verify' using errcode = '42501';
  end if;

  -- This would add to a blocked list
  -- For now, just update guardian status
  update public.guardians
  set status = 'blocked'
  where school_id = p_school and phone_e164 = p_phone_e164;
end;
$$;

-- ============================================================================
-- MESSAGE INBOX
-- ============================================================================

-- Get messages inbox
create or replace function public.admin_message_inbox(
  p_school uuid,
  p_status text default null,
  p_assigned_to uuid default null,
  p_limit int default 50,
  p_offset int default 0
) returns table (
  id uuid,
  sender_name text,
  sender_phone text,
  subject text,
  body text,
  status text,
  assigned_to uuid,
  assignee_name text,
  created_at timestamptz,
  replied_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  return query
  select 
    n.id,
    n.sender_name,
    n.sender_phone,
    n.subject,
    n.body,
    n.status,
    n.assigned_to,
    p.full_name as assignee_name,
    n.created_at,
    n.replied_at
  from public.notifications n
  left join public.profiles p on p.id = n.assigned_to
  where n.school_id = p_school
    and (p_status is null or n.status = p_status)
    and (p_assigned_to is null or n.assigned_to = p_assigned_to)
  order by n.created_at desc
  limit p_limit offset p_offset;
end;
$$;

-- Assign message to staff
create or replace function public.admin_assign_message(
  p_school uuid,
  p_message_id uuid,
  p_assigned_to uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  update public.notifications
  set assigned_to = p_assigned_to
  where id = p_message_id and school_id = p_school;
end;
$$;

-- Reply to message
create or replace function public.admin_reply_message(
  p_school uuid,
  p_message_id uuid,
  p_body text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_reply_id uuid;
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  -- Create reply notification
  insert into public.notifications (
    school_id, user_id, type, title, body, data
  ) values (
    p_school,
    auth.uid(),
    'reply',
    'Reply to message',
    p_body,
    jsonb_build_object('original_message_id', p_message_id)
  ) returning id into v_reply_id;

  -- Mark original as replied
  update public.notifications
  set replied_at = now()
  where id = p_message_id;

  return v_reply_id;
end;
$$;

-- ============================================================================
-- TEMPLATES
-- ============================================================================

-- Get message templates
create or replace function public.admin_message_templates(
  p_school uuid,
  p_channel text default null
) returns table (
  id uuid,
  key text,
  channel text,
  body text,
  locale text,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  return query
  select id, key, channel, body, locale, created_at
  from public.message_templates
  where school_id = p_school
    and (p_channel is null or channel = p_channel)
  order by key;
end;
$$;

-- Create message template
create or replace function public.admin_create_template(
  p_school uuid,
  p_key text,
  p_channel text,
  p_body text,
  p_locale text default 'en'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_template_id uuid;
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  insert into public.message_templates (school_id, key, channel, body, locale)
  values (p_school, p_key, p_channel, p_body, p_locale)
  returning id into v_template_id;

  return v_template_id;
end;
$$;

-- Update message template
create or replace function public.admin_update_template(
  p_school uuid,
  p_template_id uuid,
  p_body text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  update public.message_templates
  set body = p_body
  where id = p_template_id and school_id = p_school;
end;
$$;

-- ============================================================================
-- EVENTS & CALENDAR
-- ============================================================================

-- Get school events
create or replace function public.admin_events(
  p_school uuid,
  p_start_date date default null,
  p_end_date date default null
) returns table (
  id uuid,
  title text,
  description text,
  event_date date,
  event_type text,
  created_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  return query
  select id, title, description, event_date, event_type, created_at
  from public.school_events
  where school_id = p_school
    and (p_start_date is null or event_date >= p_start_date)
    and (p_end_date is null or event_date <= p_end_date)
  order by event_date;
end;
$$;

-- Create school event
create or replace function public.admin_create_event(
  p_school uuid,
  p_title text,
  p_description text,
  p_event_date date,
  p_event_type text default 'event' -- 'event', 'holiday', 'meeting'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_event_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  insert into public.school_events (school_id, title, description, event_date, event_type)
  values (p_school, p_title, p_description, p_event_date, p_event_type)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

-- ============================================================================
-- DETAILED SETTINGS
-- ============================================================================

-- Get school profile
create or replace function public.admin_school_profile(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  return (
    select row_to_json(s)
    from public.schools s
    where s.id = p_school
  );
end;
$$;

-- Update school profile
create or replace function public.admin_update_school_profile(
  p_school uuid,
  p_name text default null,
  p_address text default null,
  p_phone text default null,
  p_email text default null,
  p_motto text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  update public.schools
  set 
    name = coalesce(p_name, name),
    address = coalesce(p_address, address),
    phone = coalesce(p_phone, phone),
    email = coalesce(p_email, email),
    motto = coalesce(p_motto, motto),
    updated_at = now()
  where id = p_school;
end;
$$;

-- Get notification settings
create or replace function public.admin_notification_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  return (
    select row_to_json(ss)
    from public.school_settings ss
    where ss.school_id = p_school
  );
end;
$$;

-- Update notification settings
create or replace function public.admin_update_notification_settings(
  p_school uuid,
  p_sms_monthly_cap int default null,
  p_quiet_hours jsonb default null,
  p_sender_name text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  update public.school_settings
  set 
    sms_monthly_cap = coalesce(p_sms_monthly_cap, sms_monthly_cap),
    updated_at = now()
  where school_id = p_school;
end;
$$;

-- ============================================================================
-- GRANTS
-- ============================================================================

grant execute on function public.admin_dashboard(uuid) to authenticated;
grant execute on function public.admin_create_import_batch(uuid, text, text, int) to authenticated;
grant execute on function public.admin_add_import_row(uuid, uuid, int, jsonb, jsonb) to authenticated;
grant execute on function public.admin_commit_import(uuid, uuid) to authenticated;
grant execute on function public.admin_import_status(uuid, uuid) to authenticated;
grant execute on function public.admin_subjects(uuid, boolean) to authenticated;
grant execute on function public.admin_create_subject(uuid, text, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.admin_assign_subject_to_class(uuid, uuid, uuid, uuid, numeric, boolean, boolean) to authenticated;
grant execute on function public.admin_assign_teacher(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_assessment_types(uuid) to authenticated;
grant execute on function public.admin_create_assessment_type(uuid, text, text) to authenticated;
grant execute on function public.admin_grading_schemes(uuid) to authenticated;
grant execute on function public.admin_create_grading_scheme(uuid, text, uuid, boolean) to authenticated;
grant execute on function public.admin_add_grading_band(uuid, uuid, text, text, text) to authenticated;
grant execute on function public.admin_fee_structures(uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_create_fee_structure(uuid, text, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_add_fee_item(uuid, uuid, uuid, bigint, date) to authenticated;
grant execute on function public.admin_activate_fee_structure(uuid, uuid) to authenticated;
grant execute on function public.admin_report_students(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_report_attendance(uuid, uuid, date, date) to authenticated;
grant execute on function public.admin_report_marks_completion(uuid, uuid) to authenticated;
grant execute on function public.admin_teacher_assignments(uuid, uuid) to authenticated;
grant execute on function public.admin_create_teacher_assignment(uuid, uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_assign_role(uuid, uuid, uuid, date, date, jsonb) to authenticated;
grant execute on function public.admin_remove_role(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_parent_accounts(uuid) to authenticated;
grant execute on function public.admin_block_parent_phone(uuid, text, text) to authenticated;
grant execute on function public.admin_message_inbox(uuid, text, uuid, int, int) to authenticated;
grant execute on function public.admin_assign_message(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_reply_message(uuid, uuid, text) to authenticated;
grant execute on function public.admin_message_templates(uuid, text) to authenticated;
grant execute on function public.admin_create_template(uuid, text, text, text, text) to authenticated;
grant execute on function public.admin_update_template(uuid, uuid, text) to authenticated;
grant execute on function public.admin_events(uuid, date, date) to authenticated;
grant execute on function public.admin_create_event(uuid, text, text, date, text) to authenticated;
grant execute on function public.admin_school_profile(uuid) to authenticated;
grant execute on function public.admin_update_school_profile(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.admin_notification_settings(uuid) to authenticated;
grant execute on function public.admin_update_notification_settings(uuid, int, jsonb, text) to authenticated;
