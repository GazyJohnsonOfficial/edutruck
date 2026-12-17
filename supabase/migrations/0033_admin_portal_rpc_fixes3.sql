-- 0033_admin_portal_rpc_fixes3.sql
--
-- * admin_set_mark_state: record a student as Absent/Exempt across all
--   assessments of a mark sheet (used by the marks monitor "missing marks"
--   action). Inserts status rows where the student has no mark yet.
-- * admin_commit_import: also enrol class_id and link a guardian when the
--   import row carries those fields.

-- ============================================================================
-- 1. MARK STATE (ABSENT / EXEMPT)
-- ============================================================================

create or replace function public.admin_set_mark_state(
  p_school uuid,
  p_sheet uuid,
  p_student uuid,
  p_state text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_status text;
  v_class_subject uuid;
  v_term uuid;
  v_updated int := 0;
  v_inserted int := 0;
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;

  v_status := case lower(coalesce(p_state, ''))
    when 'absent' then 'absent_approved'
    when 'exempt' then 'not_assessed'
    else null end;
  if v_status is null then
    raise exception 'state must be absent or exempt' using errcode = '22023';
  end if;

  select ms.class_subject_id, ms.term_id into v_class_subject, v_term
  from public.mark_sheets ms
  where ms.id = p_sheet and ms.school_id = p_school;
  if v_class_subject is null then
    raise exception 'mark sheet not found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.student_enrolments e
    join public.class_subjects cs on cs.id = v_class_subject
    where e.school_id = p_school and e.student_id = p_student
      and e.class_id = cs.class_id and e.status = 'enrolled'
  ) then
    raise exception 'student is not enrolled in this class' using errcode = '22023';
  end if;

  update public.marks m set
    status = v_status,
    score = null,
    reason = 'Marked ' || p_state || ' by administrator',
    updated_at = now()
  where m.school_id = p_school and m.sheet_id = p_sheet and m.student_id = p_student
    and m.status = 'entered';
  get diagnostics v_updated = row_count;

  insert into public.marks (school_id, sheet_id, assessment_id, student_id, score, status, reason)
  select p_school, p_sheet, a.id, p_student, null, v_status,
         'Marked ' || p_state || ' by administrator'
  from public.assessments a
  where a.school_id = p_school and a.class_subject_id = v_class_subject and a.term_id = v_term
    and not exists (
      select 1 from public.marks m2
      where m2.school_id = p_school and m2.assessment_id = a.id and m2.student_id = p_student
    )
  on conflict (school_id, assessment_id, student_id) do nothing;
  get diagnostics v_inserted = row_count;

  perform app.audit_event(p_school, 'mark_state_' || p_state, 'marks', p_sheet::text,
    null, jsonb_build_object('student', p_student, 'state', p_state));

  return jsonb_build_object('success', true, 'updated', v_updated, 'inserted', v_inserted);
end $$;

-- ============================================================================
-- 2. IMPORT COMMIT — enrol class + link guardian when present in raw row
-- ============================================================================

create or replace function public.admin_commit_import(
  p_school uuid,
  p_batch_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_imported int := 0;
  v_failed int := 0;
  v_row record;
  v_student_id uuid;
  v_class_id uuid;
  v_guardian_id uuid;
  v_year uuid := app.current_year_id(p_school);
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  for v_row in select * from public.import_rows where batch_id = p_batch_id and school_id = p_school loop
    if jsonb_array_length(v_row.errors) = 0 then
      insert into public.students (
        school_id, admission_no, first_name, middle_name, last_name,
        dob, gender, status, enrolled_on, previous_school
      ) values (
        p_school,
        v_row.raw ->> 'admission_no',
        v_row.raw ->> 'first_name',
        v_row.raw ->> 'middle_name',
        v_row.raw ->> 'last_name',
        (v_row.raw ->> 'dob')::date,
        v_row.raw ->> 'gender',
        'active',
        current_date,
        nullif(v_row.raw ->> 'previous_school', '')
      )
      on conflict (school_id, admission_no) do nothing
      returning id into v_student_id;

      if v_student_id is null then
        select s.id into v_student_id from public.students s
        where s.school_id = p_school and s.admission_no = v_row.raw ->> 'admission_no';
      end if;

      -- class enrolment (explicit id or class name)
      v_class_id := nullif(v_row.raw ->> 'class_id', '')::uuid;
      if v_class_id is null and nullif(v_row.raw ->> 'class_name', '') is not null then
        select c.id into v_class_id from public.classes c
        where c.school_id = p_school and c.name = v_row.raw ->> 'class_name'
        order by c.created_at limit 1;
      end if;
      if v_class_id is not null and v_student_id is not null and v_year is not null
         and not exists (
           select 1 from public.student_enrolments e2
           where e2.school_id = p_school and e2.student_id = v_student_id
             and e2.academic_year_id = v_year
         ) then
        insert into public.student_enrolments (school_id, student_id, class_id, academic_year_id, status)
        values (p_school, v_student_id, v_class_id, v_year, 'enrolled');
      end if;

      -- guardian link (pending verification, never automatic)
      if v_student_id is not null
         and nullif(v_row.raw ->> 'guardian_name', '') is not null then
        v_guardian_id := null;
        if nullif(v_row.raw ->> 'guardian_phone', '') is not null then
          select g.id into v_guardian_id from public.guardians g
          where g.school_id = p_school and g.phone_e164 = v_row.raw ->> 'guardian_phone'
          limit 1;
        end if;
        if v_guardian_id is null then
          insert into public.guardians (school_id, full_name, phone_e164)
          values (
            p_school,
            v_row.raw ->> 'guardian_name',
            nullif(v_row.raw ->> 'guardian_phone', '')
          )
          returning id into v_guardian_id;
        end if;
        if v_guardian_id is not null and not exists (
          select 1 from public.student_guardians sg
          where sg.school_id = p_school and sg.student_id = v_student_id
            and sg.guardian_id = v_guardian_id
        ) then
          insert into public.student_guardians (school_id, student_id, guardian_id, relationship, verification_status)
          values (p_school, v_student_id, v_guardian_id, 'guardian', 'pending');
        end if;
      end if;

      update public.import_rows set entity_id = v_student_id
      where id = v_row.id;

      v_imported := v_imported + 1;
    else
      v_failed := v_failed + 1;
    end if;
  end loop;

  update public.import_batches
  set status = 'committed', committed_at = now()
  where id = p_batch_id;

  perform app.audit_event(p_school, 'import_commit', 'import_batches', p_batch_id::text,
    null, jsonb_build_object('imported', v_imported, 'failed', v_failed));

  return jsonb_build_object('imported', v_imported, 'failed', v_failed);
end $$;

-- ============================================================================
-- 3. GRANTS
-- ============================================================================

grant execute on function public.admin_set_mark_state(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.admin_commit_import(uuid, uuid) to authenticated;
