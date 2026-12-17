-- 0038: student_enrolments.status is enrolled/transferred/withdrawn/graduated;
-- admin RPCs filtered enrolment status on 'active' which never matches; fixed to 'enrolled'.

CREATE OR REPLACE FUNCTION public.admin_bulk_promote(p_school uuid, p_from_class_ids uuid[], p_to_class_mapping jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
        where class_id = v_from and status = 'enrolled'
      );
      get diagnostics v_count = row_count;
    end if;
  end loop;

  return v_count;
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_class_list(p_school uuid, p_level_id uuid DEFAULT NULL::uuid, p_include_inactive boolean DEFAULT false)
 RETURNS TABLE(id uuid, name text, stream text, level_id uuid, level_name text, capacity integer, student_count integer, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
     where se.class_id = c.id and se.status = 'enrolled') as student_count,
    c.created_at
  from public.classes c
  join public.levels l on l.id = c.level_id
  where c.school_id = p_school
    and (p_level_id is null or c.level_id = p_level_id)
  order by l.name, c.name;
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_dashboard(p_school uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
          where se.student_id = s.id and se.status = 'enrolled'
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
$function$;
CREATE OR REPLACE FUNCTION public.admin_data_quality(p_school uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
        where se.student_id = s.id and se.status = 'enrolled'
      )
      
      union all
      
      select 
        'Students without guardians'::text as issue_type,
        count(*)::int as issue_count,
        'Active students with no guardian linked'::text as details
      from public.students s
      where s.school_id = p_school and s.status = 'enrolled'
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
           where se.class_id = c.id and se.status = 'enrolled') > c.capacity
    )
    select jsonb_agg(jsonb_build_object(
      'type', issue_type,
      'count', issue_count,
      'details', details
    )) from issues where issue_count > 0
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_data_quality_no_class(p_school uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app.has_permission(p_school, 'data.quality.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'status', s.status,
    'created_at', s.created_at
  ) from students s
  where s.school_id = p_school and s.status = 'active'
    and not exists (
      select 1 from student_enrolments se
      where se.student_id = s.id and se.school_id = s.school_id and se.status = 'enrolled'
    )
  order by s.created_at desc;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_mark_sheets(p_school uuid, p_class_id uuid DEFAULT NULL::uuid, p_subject_id uuid DEFAULT NULL::uuid, p_status text DEFAULT NULL::text, p_term_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, class_subject_id uuid, class_id uuid, class_name text, subject_id uuid, subject_name text, term_id uuid, status text, submitted_by uuid, submitted_at timestamp with time zone, reviewed_by uuid, reviewed_at timestamp with time zone, review_comment text, student_count integer, marks_entered integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
     where se.class_id = cs.class_id and se.status = 'enrolled') as student_count,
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
$function$;
CREATE OR REPLACE FUNCTION public.admin_report_cards(p_school uuid, p_class_id uuid, p_term_id uuid, p_status text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, student_id uuid, student_name text, admission_no text, status text, published_at timestamp with time zone, pdf_path text, reference_code text, version integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  join public.student_enrolments se on se.student_id = rc.student_id and se.class_id = p_class_id and se.status = 'enrolled'
  where rc.school_id = p_school
    and rc.term_id = p_term_id
    and (p_status is null or rc.status = p_status)
  order by s.last_name, s.first_name;
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_report_marks_completion(p_school uuid, p_term_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      'student_count', (select count(*) from public.student_enrolments se where se.class_id = cs.class_id and se.status = 'enrolled'),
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
$function$;
CREATE OR REPLACE FUNCTION public.admin_report_students(p_school uuid, p_class_id uuid DEFAULT NULL::uuid, p_status text DEFAULT NULL::text, p_format text DEFAULT 'json'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    left join public.student_enrolments se on se.student_id = s.id and se.status = 'enrolled'
    left join public.classes c on c.id = se.class_id
    where s.school_id = p_school
      and (p_class_id is null or se.class_id = p_class_id)
      and (p_status is null or s.status = p_status)
    order by s.last_name, s.first_name
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_send_notice(p_school uuid, p_subject text, p_body text, p_audience text, p_class_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    where se.class_id = p_class_id and se.status = 'enrolled' and s.school_id = p_school;
  end if;

  insert into public.school_notices (
    school_id, audience, subject, body, recipient_count, created_by, sent_at
  ) values (
    p_school, p_audience, p_subject, p_body, v_recipient_count, auth.uid(), now()
  ) returning id into v_notice_id;

  return v_notice_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_student_list(p_school uuid, p_search text DEFAULT NULL::text, p_class_id uuid DEFAULT NULL::uuid, p_status text DEFAULT NULL::text, p_level_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, admission_no text, first_name text, middle_name text, last_name text, dob date, gender text, status text, class_id uuid, class_name text, level_name text, enrolled_on date, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  left join public.student_enrolments se on se.student_id = s.id and se.status = 'enrolled'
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
$function$;
-- enrolment joins missing status filter -> enrolled only

CREATE OR REPLACE FUNCTION public.admin_attendance_reports(p_school uuid, p_class uuid DEFAULT NULL::uuid, p_start_date date DEFAULT NULL::date, p_end_date date DEFAULT NULL::date)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app.has_permission(p_school, 'attendance.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'class_name', c.name,
    'total_days', count(ar.id),
    'present_days', count(*) filter (where ar.status = 'present'),
    'absent_days', count(*) filter (where ar.status = 'absent'),
    'late_days', count(*) filter (where ar.status = 'late'),
    'attendance_pct', round((count(*) filter (where ar.status in ('present','late'))::numeric / nullif(count(ar.id), 0)) * 100, 1)
  ) from students s
  join student_enrolments se on se.student_id = s.id and se.school_id = s.school_id and se.status = 'enrolled'
  join classes c on c.id = se.class_id and c.school_id = se.school_id
  left join attendance_records ar on ar.student_id = s.id and ar.school_id = s.school_id
    and (p_start_date is null or ar.date >= p_start_date)
    and (p_end_date is null or ar.date <= p_end_date)
  where s.school_id = p_school and s.status = 'active'
    and (p_class is null or se.class_id = p_class)
  group by s.id, s.first_name, s.last_name, s.admission_no, c.name
  order by s.first_name, s.last_name;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_batch_print(p_school uuid, p_class uuid, p_term uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'reportcards.print') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select count(*) into v_count
  from student_enrolments se
  join students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school and se.class_id = p_class and se.status = 'enrolled' and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'term_id', p_term,
    'students_to_print', v_count,
    'success', true
  );
end $function$;
CREATE OR REPLACE FUNCTION public.admin_calculate_positions(p_school uuid, p_term uuid, p_class uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  -- This would calculate positions based on total scores
  -- For now, return a placeholder
  select count(*) into v_count
  from student_enrolments se
  join students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school and se.class_id = p_class and se.status = 'enrolled' and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'term_id', p_term,
    'students_processed', v_count,
    'success', true
  );
end $function$;
CREATE OR REPLACE FUNCTION public.admin_class_broadsheet(p_school uuid, p_class uuid, p_term uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app.has_permission(p_school, 'marks.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'total_score', coalesce(sum(m.score), 0),
    'average_score', coalesce(avg(m.score), 0)
  ) from students s
  join student_enrolments se on se.student_id = s.id and se.school_id = s.school_id and se.status = 'enrolled'
  left join marks m on m.student_id = s.id and m.school_id = s.school_id
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  where s.school_id = p_school
    and se.class_id = p_class
    and s.status = 'active'
    and ms.term_id = p_term
  group by s.id, s.first_name, s.last_name, s.admission_no
  order by avg(m.score) desc nulls last;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_class_capacity(p_school uuid, p_class uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_capacity int;
  v_enrolled int;
begin
  if not app.has_permission(p_school, 'classes.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select capacity into v_capacity from classes where id = p_class and school_id = p_school;
  select count(*) into v_enrolled from student_enrolments se
  join students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school and se.class_id = p_class and se.status = 'enrolled' and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'capacity', v_capacity,
    'enrolled', v_enrolled,
    'available', v_capacity - v_enrolled
  );
end $function$;
CREATE OR REPLACE FUNCTION public.admin_results_processing(p_school uuid, p_term uuid, p_class uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_students int;
  v_marks int;
  v_avg numeric;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select count(distinct se.student_id) into v_students
  from student_enrolments se
  join students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school and se.class_id = p_class and se.status = 'enrolled' and s.status = 'active';

  select count(*) into v_marks
  from marks m
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  where m.school_id = p_school and ms.term_id = p_term
    and (p_class is null or ms.class_id = p_class);

  select avg(m.score) into v_avg
  from marks m
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  where m.school_id = p_school and ms.term_id = p_term
    and (p_class is null or ms.class_id = p_class);

  return jsonb_build_object(
    'students', v_students,
    'marks_recorded', v_marks,
    'average_score', round(v_avg, 2),
    'term_id', p_term,
    'class_id', p_class
  );
end $function$;
CREATE OR REPLACE FUNCTION public.admin_data_quality_missing_guardians(p_school uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app.has_permission(p_school, 'data.quality.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'class_name', c.name,
    'created_at', s.created_at
  ) from students s
  left join student_enrolments se on se.student_id = s.id and se.school_id = s.school_id and se.status = 'enrolled'
  left join classes c on c.id = se.class_id and c.school_id = se.school_id
  where s.school_id = p_school and s.status = 'active'
    and not exists (
      select 1 from student_guardians sg
      where sg.student_id = s.id and sg.school_id = s.school_id
    )
  order by s.created_at desc;
end $function$;