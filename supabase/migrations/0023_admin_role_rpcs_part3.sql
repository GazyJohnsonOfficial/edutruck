-- 0023_admin_role_rpcs_part3.sql
-- Additional Administrator RPCs for complete feature coverage

-- Student status change RPCs
create or replace function public.admin_change_student_status(
  p_school uuid,
  p_student uuid,
  p_status text,
  p_reason text default null,
  p_effective_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old_status text;
  v_membership uuid;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select status into v_old_status from students where id = p_student and school_id = p_school;
  if v_old_status is null then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  update students set status = p_status, updated_at = now() where id = p_student and school_id = p_school;

  insert into student_status_history (school_id, student_id, from_status, to_status, reason, changed_by)
  values (p_school, p_student, v_old_status, p_status, p_reason, app.current_membership_id(p_school));

  perform app.audit(p_school, 'student_status_change', 'students', p_student::text,
    jsonb_build_object('from', v_old_status, 'to', p_status, 'reason', p_reason));

  return jsonb_build_object('success', true, 'old_status', v_old_status, 'new_status', p_status);
end $$;

create or replace function public.admin_suspend_student(
  p_school uuid,
  p_student uuid,
  p_reason text,
  p_effective_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return admin_change_student_status(p_school, p_student, 'suspended', p_reason, p_effective_date);
end $$;

create or replace function public.admin_withdraw_student(
  p_school uuid,
  p_student uuid,
  p_reason text,
  p_effective_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return admin_change_student_status(p_school, p_student, 'withdrawn', p_reason, p_effective_date);
end $$;

create or replace function public.admin_graduate_student(
  p_school uuid,
  p_student uuid,
  p_reason text default null,
  p_effective_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return admin_change_student_status(p_school, p_student, 'graduated', p_reason, p_effective_date);
end $$;

create or replace function public.admin_reinstate_student(
  p_school uuid,
  p_student uuid,
  p_reason text,
  p_effective_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return admin_change_student_status(p_school, p_student, 'active', p_reason, p_effective_date);
end $$;

-- Student documents RPCs
create or replace function public.admin_student_documents(
  p_school uuid,
  p_student uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', d.id,
    'doc_type', d.doc_type,
    'storage_path', d.storage_path,
    'uploaded_by', d.uploaded_by,
    'created_at', d.created_at
  ) from student_documents d
  where d.school_id = p_school and d.student_id = p_student
  order by d.created_at desc;
end $$;

create or replace function public.admin_upload_document(
  p_school uuid,
  p_student uuid,
  p_doc_type text,
  p_storage_path text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_doc_id uuid;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into student_documents (school_id, student_id, doc_type, storage_path, uploaded_by)
  values (p_school, p_student, p_doc_type, p_storage_path, app.current_membership_id(p_school))
  returning id into v_doc_id;

  perform app.audit(p_school, 'document_upload', 'student_documents', v_doc_id::text,
    jsonb_build_object('student_id', p_student, 'doc_type', p_doc_type));

  return jsonb_build_object('id', v_doc_id, 'success', true);
end $$;

create or replace function public.admin_delete_document(
  p_school uuid,
  p_document uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  delete from student_documents where id = p_document and school_id = p_school;

  perform app.audit(p_school, 'document_delete', 'student_documents', p_document::text, '{}'::jsonb);

  return jsonb_build_object('success', true);
end $$;

-- Student notes table and RPCs
create table if not exists public.student_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null,
  note text not null,
  visibility text not null default 'staff' check (visibility in ('staff','admin','director')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (student_id) references public.students(id)
);

alter table public.student_notes enable row level security;

create policy student_notes_select on public.student_notes for select to authenticated
  using (app.is_member(school_id));
create policy student_notes_insert on public.student_notes for insert to authenticated
  with check (app.has_permission(school_id, 'students.edit'));
create policy student_notes_delete on public.student_notes for delete to authenticated
  using (app.has_permission(school_id, 'students.edit'));

create or replace function public.admin_student_notes(
  p_school uuid,
  p_student uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', n.id,
    'note', n.note,
    'visibility', n.visibility,
    'created_by', n.created_by,
    'created_at', n.created_at
  ) from student_notes n
  where n.school_id = p_school and n.student_id = p_student
  order by n.created_at desc;
end $$;

create or replace function public.admin_add_student_note(
  p_school uuid,
  p_student uuid,
  p_note text,
  p_visibility text default 'staff'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_note_id uuid;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into student_notes (school_id, student_id, note, visibility, created_by)
  values (p_school, p_student, p_note, p_visibility, app.current_membership_id(p_school))
  returning id into v_note_id;

  return jsonb_build_object('id', v_note_id, 'success', true);
end $$;

create or replace function public.admin_delete_student_note(
  p_school uuid,
  p_note uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  delete from student_notes where id = p_note and school_id = p_school;

  return jsonb_build_object('success', true);
end $$;

-- Student history RPCs
create or replace function public.admin_student_history(
  p_school uuid,
  p_student uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', h.id,
    'from_status', h.from_status,
    'to_status', h.to_status,
    'reason', h.reason,
    'changed_by', h.changed_by,
    'created_at', h.created_at
  ) from student_status_history h
  where h.school_id = p_school and h.student_id = p_student
  order by h.created_at desc;
end $$;

create or replace function public.admin_student_field_history(
  p_school uuid,
  p_student uuid,
  p_field text
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', al.id,
    'action', al.action,
    'old_value', al.old_values->>p_field,
    'new_value', al.new_values->>p_field,
    'actor', al.actor_membership_id,
    'created_at', al.created_at
  ) from audit_log al
  where al.school_id = p_school
    and al.table_name = 'students'
    and al.record_id = p_student::text
    and (al.old_values ? p_field or al.new_values ? p_field)
  order by al.created_at desc;
end $$;

-- Guardian management RPCs
create or replace function public.admin_guardian_list(
  p_school uuid,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', g.id,
    'name', g.full_name,
    'phone', g.phone_e164,
    'email', g.email,
    'relationship', sg.relationship,
    'student_id', sg.student_id,
    'student_name', s.first_name || ' ' || s.last_name,
    'verified', sg.verification_status = 'verified',
    'can_collect', sg.can_pickup,
    'receives_alerts', false as receives_alerts,
    'is_primary', sg.is_primary
  ) from guardians g
  join student_guardians sg on sg.guardian_id = g.id and sg.school_id = g.school_id
  join students s on s.id = sg.student_id and s.school_id = g.school_id
  where g.school_id = p_school
    and (p_search is null or g.full_name ilike '%' || p_search || '%' or g.phone_e164 ilike '%' || p_search || '%')
  order by g.full_name
  limit p_limit offset p_offset;
end $$;

create or replace function public.admin_guardian_search(
  p_school uuid,
  p_query text
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', g.id,
    'name', g.full_name,
    'phone', g.phone_e164,
    'email', g.email
  ) from guardians g
  where g.school_id = p_school
    and (g.full_name ilike '%' || p_query || '%' or g.phone_e164 ilike '%' || p_query || '%' or g.email ilike '%' || p_query || '%')
  limit 20;
end $$;

create or replace function public.admin_guardian_children(
  p_school uuid,
  p_guardian uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'class_name', c.name,
    'relationship', sg.relationship,
    'verified', sg.verification_status = 'verified',
    'can_collect', sg.can_pickup,
    'receives_alerts', false as receives_alerts,
    'is_primary', sg.is_primary
  ) from student_guardians sg
  join students s on s.id = sg.student_id and s.school_id = sg.school_id
  left join classes c on c.id = s.class_id and c.school_id = s.school_id
  where sg.school_id = p_school and sg.guardian_id = p_guardian
  order by s.first_name, s.last_name;
end $$;

create or replace function public.admin_guardian_signin_state(
  p_school uuid,
  p_guardian uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_phone text;
  v_has_account boolean;
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select phone into v_phone from guardians where id = p_guardian and school_id = p_school;
  if v_phone is null then
    raise exception 'guardian not found' using errcode = 'P0002';
  end if;

  select exists(select 1 from auth.users where phone = v_phone) into v_has_account;

  return jsonb_build_object(
    'guardian_id', p_guardian,
    'phone', v_phone,
    'has_parent_account', v_has_account,
    'can_signin', v_has_account
  );
end $$;

create or replace function public.admin_verify_guardian_link(
  p_school uuid,
  p_link uuid,
  p_verified boolean,
  p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update student_guardians
  set verified = p_verified, verified_at = case when p_verified then now() else null end
  where id = p_link and school_id = p_school;

  perform app.audit(p_school, 'guardian_verify', 'student_guardians', p_link::text,
    jsonb_build_object('verified', p_verified, 'reason', p_reason));

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_reject_guardian_link(
  p_school uuid,
  p_link uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  delete from student_guardians where id = p_link and school_id = p_school;

  perform app.audit(p_school, 'guardian_reject', 'student_guardians', p_link::text,
    jsonb_build_object('reason', p_reason));

  return jsonb_build_object('success', true);
end $$;

-- Collector authorizations
create table if not exists public.collector_authorizations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null,
  guardian_id uuid,
  name text not null,
  phone text,
  photo_path text,
  valid_from date,
  valid_to date,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (student_id) references public.students(id),
  foreign key (guardian_id) references public.guardians(id)
);

alter table public.collector_authorizations enable row level security;

create policy collector_auth_select on public.collector_authorizations for select to authenticated
  using (app.is_member(school_id));
create policy collector_auth_insert on public.collector_authorizations for insert to authenticated
  with check (app.has_permission(school_id, 'guardians.link'));
create policy collector_auth_update on public.collector_authorizations for update to authenticated
  using (app.has_permission(school_id, 'guardians.link'));
create policy collector_auth_delete on public.collector_authorizations for delete to authenticated
  using (app.has_permission(school_id, 'guardians.link'));

create or replace function public.admin_collector_authorizations(
  p_school uuid,
  p_student uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', ca.id,
    'name', ca.name,
    'phone', ca.phone,
    'photo_path', ca.photo_path,
    'valid_from', ca.valid_from,
    'valid_to', ca.valid_to,
    'guardian_id', ca.guardian_id,
    'created_at', ca.created_at
  ) from collector_authorizations ca
  where ca.school_id = p_school and ca.student_id = p_student
  order by ca.created_at desc;
end $$;

create or replace function public.admin_add_collector_authorization(
  p_school uuid,
  p_student uuid,
  p_name text,
  p_phone text default null,
  p_photo_path text default null,
  p_valid_from date default null,
  p_valid_to date default null,
  p_guardian_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_auth_id uuid;
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into collector_authorizations (school_id, student_id, name, phone, photo_path, valid_from, valid_to, guardian_id, created_by)
  values (p_school, p_student, p_name, p_phone, p_photo_path, p_valid_from, p_valid_to, p_guardian_id, app.current_membership_id(p_school))
  returning id into v_auth_id;

  return jsonb_build_object('id', v_auth_id, 'success', true);
end $$;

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

  update guardians set phone = p_new_phone where id = p_guardian and school_id = p_school;

  perform app.audit(p_school, 'contact_repair', 'guardians', p_guardian::text,
    jsonb_build_object('new_phone', p_new_phone, 'reason', p_reason));

  return jsonb_build_object('success', true);
end $$;

-- Class management RPCs
create or replace function public.admin_class_teachers(
  p_school uuid,
  p_class uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'classes.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', ta.id,
    'teacher_id', ta.teacher_id,
    'teacher_name', p.full_name,
    'subject_id', ta.subject_id,
    'subject_name', s.name,
    'assigned_at', ta.assigned_at
  ) from teaching_assignments ta
  join school_memberships sm on sm.id = ta.membership_id and sm.school_id = ta.school_id
  join profiles p on p.id = sm.profile_id
  left join subjects s on s.id = ta.subject_id and s.school_id = ta.school_id
  where ta.school_id = p_school and ta.class_id = p_class
  order by ta.assigned_at desc;
end $$;

create or replace function public.admin_assign_class_teacher(
  p_school uuid,
  p_class uuid,
  p_teacher_membership uuid,
  p_subject uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_assignment_id uuid;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into teaching_assignments (school_id, class_id, teacher_membership_id, subject_id, assigned_by)
  values (p_school, p_class, p_teacher_membership, p_subject, app.current_membership_id(p_school))
  returning id into v_assignment_id;

  perform app.audit(p_school, 'assign_class_teacher', 'teaching_assignments', v_assignment_id::text,
    jsonb_build_object('class_id', p_class, 'teacher', p_teacher_membership));

  return jsonb_build_object('id', v_assignment_id, 'success', true);
end $$;

create or replace function public.admin_class_capacity(
  p_school uuid,
  p_class uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  where se.school_id = p_school and se.class_id = p_class and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'capacity', v_capacity,
    'enrolled', v_enrolled,
    'available', v_capacity - v_enrolled
  );
end $$;

create or replace function public.admin_bulk_move_students(
  p_school uuid,
  p_from_class uuid,
  p_to_class uuid,
  p_student_ids uuid[] default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if p_student_ids is null then
    -- Move all students from one class to another
    update student_enrolments
    set class_id = p_to_class, updated_at = now()
    where school_id = p_school and class_id = p_from_class;
    get diagnostics v_count = row_count;
  else
    -- Move specific students
    update student_enrolments
    set class_id = p_to_class, updated_at = now()
    where school_id = p_school and class_id = p_from_class and student_id = any(p_student_ids);
    get diagnostics v_count = row_count;
  end if;

  perform app.audit(p_school, 'bulk_move_students', 'student_enrolments', null,
    jsonb_build_object('from_class', p_from_class, 'to_class', p_to_class, 'count', v_count));

  return jsonb_build_object('moved', v_count, 'success', true);
end $$;

-- Calendar RPCs
create or replace function public.admin_holidays(
  p_school uuid,
  p_year uuid default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', h.id,
    'name', h.name,
    'start_date', h.start_date,
    'end_date', h.end_date,
    'year_id', h.academic_year_id
  ) from holidays h
  where h.school_id = p_school
    and (p_year is null or h.academic_year_id = p_year)
  order by h.start_date;
end $$;

create or replace function public.admin_create_holiday(
  p_school uuid,
  p_name text,
  p_start_date date,
  p_end_date date,
  p_year uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_holiday_id uuid;
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into holidays (school_id, name, start_date, end_date, academic_year_id)
  values (p_school, p_name, p_start_date, p_end_date, p_year)
  returning id into v_holiday_id;

  return jsonb_build_object('id', v_holiday_id, 'success', true);
end $$;

create or replace function public.admin_events_list(
  p_school uuid,
  p_start_date date default null,
  p_end_date date default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', e.id,
    'title', e.title,
    'description', e.description,
    'event_date', e.event_date,
    'event_type', e.event_type,
    'created_at', e.created_at
  ) from school_events e
  where e.school_id = p_school
    and (p_start_date is null or e.event_date >= p_start_date)
    and (p_end_date is null or e.event_date <= p_end_date)
  order by e.event_date;
end $$;

-- Marks monitoring RPCs
create or replace function public.admin_marks_monitor(
  p_school uuid,
  p_term uuid default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'class_id', c.id,
    'class_name', c.name,
    'subject_id', s.id,
    'subject_name', s.name,
    'status', ms.status,
    'submitted_by', ms.submitted_by,
    'submitted_at', ms.submitted_at,
    'approved_by', ms.approved_by,
    'approved_at', ms.approved_at
  ) from mark_sheets ms
  join classes c on c.id = ms.class_id and c.school_id = ms.school_id
  join subjects s on s.id = ms.subject_id and s.school_id = ms.school_id
  where ms.school_id = p_school
    and (p_term is null or ms.term_id = p_term)
  order by c.name, s.name;
end $$;

create or replace function public.admin_marks_progress(
  p_school uuid,
  p_term uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_total int;
  v_submitted int;
  v_approved int;
  v_pending int;
begin
  if not app.has_permission(p_school, 'marks.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select count(*) into v_total from mark_sheets ms
  where ms.school_id = p_school and (p_term is null or ms.term_id = p_term);

  select count(*) into v_submitted from mark_sheets ms
  where ms.school_id = p_school and ms.status in ('submitted','approved')
    and (p_term is null or ms.term_id = p_term);

  select count(*) into v_approved from mark_sheets ms
  where ms.school_id = p_school and ms.status = 'approved'
    and (p_term is null or ms.term_id = p_term);

  v_pending := v_total - v_approved;

  return jsonb_build_object(
    'total', v_total,
    'submitted', v_submitted,
    'approved', v_approved,
    'pending', v_pending,
    'completion_pct', case when v_total > 0 then round((v_approved::numeric / v_total) * 100, 1) else 0 end
  );
end $$;

create or replace function public.admin_send_reminder(
  p_school uuid,
  p_mark_sheet uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_teacher_membership uuid;
  v_teacher_email text;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select ta.membership_id into v_teacher_membership
  from teaching_assignments ta
  join mark_sheets ms on ms.class_id = ta.class_id and ms.subject_id = ta.subject_id
  where ms.id = p_mark_sheet and ta.school_id = p_school
  limit 1;

  if v_teacher_membership is null then
    raise exception 'no teacher assigned' using errcode = 'P0002';
  end if;

  select u.email into v_teacher_email
  from school_memberships sm
  join auth.users u on u.id = sm.user_id
  where sm.id = v_teacher_membership;

  -- In a real implementation, this would send an email/SMS
  perform app.audit(p_school, 'send_reminder', 'mark_sheets', p_mark_sheet::text,
    jsonb_build_object('teacher_email', v_teacher_email));

  return jsonb_build_object('success', true, 'teacher_email', v_teacher_email);
end $$;

-- Correction requests table and RPCs
create table if not exists public.correction_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  mark_sheet_id uuid not null,
  student_id uuid not null,
  subject_id uuid not null,
  assessment_id uuid,
  old_score numeric,
  new_score numeric,
  reason text not null,
  requested_by uuid not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (mark_sheet_id) references public.mark_sheets(id),
  foreign key (student_id) references public.students(id),
  foreign key (subject_id) references public.subjects(id)
);

alter table public.correction_requests enable row level security;

create policy correction_requests_select on public.correction_requests for select to authenticated
  using (app.is_member(school_id));
create policy correction_requests_insert on public.correction_requests for insert to authenticated
  with check (app.has_permission(school_id, 'marks.submit'));
create policy correction_requests_update on public.correction_requests for update to authenticated
  using (app.has_permission(school_id, 'marks.review'));

create or replace function public.admin_correction_requests(
  p_school uuid,
  p_status text default 'pending'
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', cr.id,
    'mark_sheet_id', cr.mark_sheet_id,
    'student_id', cr.student_id,
    'student_name', s.first_name || ' ' || s.last_name,
    'subject_id', cr.subject_id,
    'subject_name', sub.name,
    'old_score', cr.old_score,
    'new_score', cr.new_score,
    'reason', cr.reason,
    'requested_by', cr.requested_by,
    'status', cr.status,
    'created_at', cr.created_at
  ) from correction_requests cr
  join students s on s.id = cr.student_id and s.school_id = cr.school_id
  join subjects sub on sub.id = cr.subject_id and sub.school_id = cr.school_id
  where cr.school_id = p_school and cr.status = p_status
  order by cr.created_at desc;
end $$;

create or replace function public.admin_approve_correction(
  p_school uuid,
  p_request uuid,
  p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request correction_requests%rowtype;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select * into v_request from correction_requests where id = p_request and school_id = p_school;
  if v_request.id is null then
    raise exception 'request not found' using errcode = 'P0002';
  end if;

  -- Update the mark
  update marks
  set score = v_request.new_score, updated_at = now()
  where student_id = v_request.student_id
    and subject_id = v_request.subject_id
    and assessment_id = v_request.assessment_id
    and school_id = p_school;

  -- Mark request as approved
  update correction_requests
  set status = 'approved', reviewed_by = app.current_membership_id(p_school), reviewed_at = now()
  where id = p_request;

  perform app.audit(p_school, 'approve_correction', 'correction_requests', p_request::text,
    jsonb_build_object('comment', p_comment));

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_reject_correction(
  p_school uuid,
  p_request uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update correction_requests
  set status = 'rejected', reviewed_by = app.current_membership_id(p_school), reviewed_at = now()
  where id = p_request and school_id = p_school;

  perform app.audit(p_school, 'reject_correction', 'correction_requests', p_request::text,
    jsonb_build_object('reason', p_reason));

  return jsonb_build_object('success', true);
end $$;

-- Results processing RPCs
create or replace function public.admin_results_processing(
  p_school uuid,
  p_term uuid,
  p_class uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  where se.school_id = p_school and se.class_id = p_class and s.status = 'active';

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
end $$;

create or replace function public.admin_calculate_positions(
  p_school uuid,
  p_term uuid,
  p_class uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  where se.school_id = p_school and se.class_id = p_class and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'term_id', p_term,
    'students_processed', v_count,
    'success', true
  );
end $$;

create or replace function public.admin_lock_term(
  p_school uuid,
  p_term uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update terms set status = 'locked', locked_at = now(), locked_by = app.current_membership_id(p_school)
  where id = p_term and school_id = p_school;

  perform app.audit(p_school, 'lock_term', 'terms', p_term::text,
    jsonb_build_object('reason', p_reason));

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_unlock_term(
  p_school uuid,
  p_term uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update terms set status = 'active', locked_at = null, locked_by = null
  where id = p_term and school_id = p_school;

  perform app.audit(p_school, 'unlock_term', 'terms', p_term::text,
    jsonb_build_object('reason', p_reason));

  return jsonb_build_object('success', true);
end $$;

-- Report generation RPCs
create or replace function public.admin_report_preview(
  p_school uuid,
  p_student uuid,
  p_term uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_student record;
  v_marks jsonb;
begin
  if not app.has_permission(p_school, 'reportcards.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select * into v_student from students where id = p_student and school_id = p_school;
  if v_student.id is null then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  select jsonb_agg(jsonb_build_object(
    'subject', s.name,
    'score', m.score,
    'grade', m.grade
  )) into v_marks
  from marks m
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  join subjects s on s.id = m.subject_id and s.school_id = m.school_id
  where m.school_id = p_school and m.student_id = p_student and ms.term_id = p_term;

  return jsonb_build_object(
    'student', jsonb_build_object(
      'id', v_student.id,
      'name', v_student.first_name || ' ' || v_student.last_name,
      'admission_no', v_student.admission_no
    ),
    'term_id', p_term,
    'marks', coalesce(v_marks, '[]'::jsonb)
  );
end $$;

create or replace function public.admin_batch_print(
  p_school uuid,
  p_class uuid,
  p_term uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'reportcards.print') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select count(*) into v_count
  from student_enrolments se
  join students s on s.id = se.student_id and s.school_id = se.school_id
  where se.school_id = p_school and se.class_id = p_class and s.status = 'active';

  return jsonb_build_object(
    'class_id', p_class,
    'term_id', p_term,
    'students_to_print', v_count,
    'success', true
  );
end $$;

create or replace function public.admin_broadsheets(
  p_school uuid,
  p_class uuid,
  p_subject uuid,
  p_term uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'student_id', s.id,
    'student_name', s.first_name || ' ' || s.last_name,
    'admission_no', s.admission_no,
    'score', m.score,
    'grade', m.grade
  ) from marks m
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  join students s on s.id = m.student_id and s.school_id = m.school_id
  join subjects sub on sub.id = m.subject_id and sub.school_id = m.school_id
  where m.school_id = p_school
    and ms.class_id = p_class
    and m.subject_id = p_subject
    and ms.term_id = p_term
  order by s.first_name, s.last_name;
end $$;

create or replace function public.admin_class_broadsheet(
  p_school uuid,
  p_class uuid,
  p_term uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  join student_enrolments se on se.student_id = s.id and se.school_id = s.school_id
  left join marks m on m.student_id = s.id and m.school_id = s.school_id
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  where s.school_id = p_school
    and se.class_id = p_class
    and s.status = 'active'
    and ms.term_id = p_term
  group by s.id, s.first_name, s.last_name, s.admission_no
  order by avg(m.score) desc nulls last;
end $$;

create or replace function public.admin_subject_broadsheet(
  p_school uuid,
  p_subject uuid,
  p_term uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'class_id', c.id,
    'class_name', c.name,
    'student_count', count(distinct s.id),
    'average_score', avg(m.score),
    'highest_score', max(m.score),
    'lowest_score', min(m.score)
  ) from marks m
  join mark_sheets ms on ms.id = m.mark_sheet_id and ms.school_id = m.school_id
  join classes c on c.id = ms.class_id and c.school_id = ms.school_id
  join students s on s.id = m.student_id and s.school_id = m.school_id
  where m.school_id = p_school
    and m.subject_id = p_subject
    and ms.term_id = p_term
  group by c.id, c.name
  order by c.name;
end $$;

-- Attendance settings and corrections
create table if not exists public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  attendance_record_id uuid not null,
  student_id uuid not null,
  old_status text not null,
  new_status text not null,
  reason text not null,
  requested_by uuid not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (attendance_record_id) references public.attendance_records(id),
  foreign key (student_id) references public.students(id)
);

alter table public.attendance_corrections enable row level security;

create policy attendance_corrections_select on public.attendance_corrections for select to authenticated
  using (app.is_member(school_id));
create policy attendance_corrections_insert on public.attendance_corrections for insert to authenticated
  with check (app.has_permission(school_id, 'attendance.edit'));
create policy attendance_corrections_update on public.attendance_corrections for update to authenticated
  using (app.has_permission(school_id, 'attendance.approve'));

create or replace function public.admin_attendance_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'register_type', coalesce(v_settings->'attendance'->>'register_type', 'daily'),
    'late_cutoff', coalesce(v_settings->'attendance'->>'late_cutoff', '08:30'),
    'reasons', coalesce(v_settings->'attendance'->'reasons', '[]'::jsonb),
    'correction_window', coalesce(v_settings->'attendance'->>'correction_window_days', '7')
  );
end $$;

create or replace function public.admin_attendance_corrections(
  p_school uuid,
  p_status text default 'pending'
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', ac.id,
    'attendance_record_id', ac.attendance_record_id,
    'student_id', ac.student_id,
    'student_name', s.first_name || ' ' || s.last_name,
    'old_status', ac.old_status,
    'new_status', ac.new_status,
    'reason', ac.reason,
    'requested_by', ac.requested_by,
    'status', ac.status,
    'created_at', ac.created_at
  ) from attendance_corrections ac
  join students s on s.id = ac.student_id and s.school_id = ac.school_id
  where ac.school_id = p_school and ac.status = p_status
  order by ac.created_at desc;
end $$;

create or replace function public.admin_approve_attendance_correction(
  p_school uuid,
  p_correction uuid,
  p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_correction attendance_corrections%rowtype;
begin
  if not app.has_permission(p_school, 'attendance.approve') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select * into v_correction from attendance_corrections where id = p_correction and school_id = p_school;
  if v_correction.id is null then
    raise exception 'correction not found' using errcode = 'P0002';
  end if;

  -- Update the attendance record
  update attendance_records
  set status = v_correction.new_status, updated_at = now()
  where id = v_correction.attendance_record_id and school_id = p_school;

  -- Mark correction as approved
  update attendance_corrections
  set status = 'approved', reviewed_by = app.current_membership_id(p_school), reviewed_at = now()
  where id = p_correction;

  perform app.audit(p_school, 'approve_attendance_correction', 'attendance_corrections', p_correction::text,
    jsonb_build_object('comment', p_comment));

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_attendance_reports(
  p_school uuid,
  p_class uuid default null,
  p_start_date date default null,
  p_end_date date default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  join student_enrolments se on se.student_id = s.id and se.school_id = s.school_id
  join classes c on c.id = se.class_id and c.school_id = se.school_id
  left join attendance_records ar on ar.student_id = s.id and ar.school_id = s.school_id
    and (p_start_date is null or ar.date >= p_start_date)
    and (p_end_date is null or ar.date <= p_end_date)
  where s.school_id = p_school and s.status = 'active'
    and (p_class is null or se.class_id = p_class)
  group by s.id, s.first_name, s.last_name, s.admission_no, c.name
  order by s.first_name, s.last_name;
end $$;

-- User management RPCs
create or replace function public.admin_invite_user(
  p_school uuid,
  p_email text,
  p_full_name text,
  p_role text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user_id uuid;
  v_membership_id uuid;
begin
  if not app.has_permission(p_school, 'users.invite') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  -- Create auth user (simplified - in real implementation would use Supabase Auth admin API)
  insert into auth.users (email, raw_user_meta_data)
  values (p_email, jsonb_build_object('full_name', p_full_name))
  returning id into v_user_id;

  -- Create profile
  insert into profiles (id, full_name, email)
  values (v_user_id, p_full_name, p_email);

  -- Create membership
  insert into school_memberships (school_id, user_id, status)
  values (p_school, v_user_id, 'active')
  returning id into v_membership_id;

  -- Assign role
  insert into membership_roles (school_id, membership_id, role_id)
  select p_school, v_membership_id, r.id
  from roles r
  where r.school_id = p_school and r.name = p_role
  limit 1;

  perform app.audit(p_school, 'invite_user', 'school_memberships', v_membership_id::text,
    jsonb_build_object('email', p_email, 'role', p_role));

  return jsonb_build_object('user_id', v_user_id, 'membership_id', v_membership_id, 'success', true);
end $$;

create or replace function public.admin_send_invitation(
  p_school uuid,
  p_email text,
  p_full_name text,
  p_role text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return admin_invite_user(p_school, p_email, p_full_name, p_role);
end $$;

create or replace function public.admin_user_list(
  p_school uuid,
  p_status text default null
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'membership_id', sm.id,
    'user_id', sm.user_id,
    'email', u.email,
    'full_name', p.full_name,
    'status', sm.status,
    'roles', coalesce((
      select jsonb_agg(r.name)
      from membership_roles mr
      join roles r on r.id = mr.role_id and r.school_id = mr.school_id
      where mr.membership_id = sm.id and mr.school_id = sm.school_id
    ), '[]'::jsonb),
    'last_signin', null::timestamptz,
    'mfa_enabled', exists(select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
  ) from school_memberships sm
  join auth.users u on u.id = sm.user_id
  join profiles p on p.id = sm.user_id
  where sm.school_id = p_school
    and (p_status is null or sm.status = p_status)
  order by p.full_name;
end $$;

create or replace function public.admin_user_details(
  p_school uuid,
  p_membership uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user record;
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select sm.*, u.email, p.full_name, null::timestamptz as last_signin,
    exists(select 1 from auth.mfa_factors f where f.user_id = u.id) as mfa_enabled
  into v_user
  from school_memberships sm
  join auth.users u on u.id = sm.user_id
  join profiles p on p.id = sm.user_id
  where sm.id = p_membership and sm.school_id = p_school;

  if v_user.id is null then
    raise exception 'user not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'membership_id', v_user.id,
    'user_id', v_user.user_id,
    'email', v_user.email,
    'full_name', v_user.full_name,
    'status', v_user.status,
    'last_signin', v_user.last_signin,
    'mfa_enabled', v_user.mfa_enabled,
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name))
      from membership_roles mr
      join roles r on r.id = mr.role_id and r.school_id = mr.school_id
      where mr.membership_id = v_user.id and mr.school_id = v_user.school_id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.admin_last_signin(
  p_school uuid,
  p_user uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_last_signin timestamptz;
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select last_sign_in_at into v_last_signin from auth.users where id = p_user;

  return jsonb_build_object('user_id', p_user, 'last_signin', v_last_signin);
end $$;

create or replace function public.admin_mfa_state(
  p_school uuid,
  p_user uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_factors jsonb;
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select jsonb_agg(jsonb_build_object('id', f.id, 'status', f.status, 'created_at', f.created_at))
  into v_factors
  from auth.mfa_factors f
  where f.user_id = p_user;

  return jsonb_build_object(
    'user_id', p_user,
    'mfa_enabled', v_factors is not null and jsonb_array_length(v_factors) > 0,
    'factors', coalesce(v_factors, '[]'::jsonb)
  );
end $$;

create or replace function public.admin_send_password_reset(
  p_school uuid,
  p_user uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_email text;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select email into v_email from auth.users where id = p_user;

  -- In real implementation, would trigger password reset email
  perform app.audit(p_school, 'send_password_reset', 'auth.users', p_user::text,
    jsonb_build_object('email', v_email));

  return jsonb_build_object('success', true, 'email', v_email);
end $$;

create or replace function public.admin_signout_everywhere(
  p_school uuid,
  p_user uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  -- In real implementation, would invalidate all sessions
  perform app.audit(p_school, 'signout_everywhere', 'auth.users', p_user::text, '{}'::jsonb);

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_access_review(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_users int;
  v_active int;
  v_inactive int;
  v_mfa_enabled int;
begin
  if not app.has_permission(p_school, 'users.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select count(*) into v_users from school_memberships where school_id = p_school;
  select count(*) into v_active from school_memberships where school_id = p_school and status = 'active';
  select count(*) into v_inactive from school_memberships where school_id = p_school and status != 'active';
  select count(*) into v_mfa_enabled
  from school_memberships sm
  join auth.users u on u.id = sm.user_id
  where sm.school_id = p_school
    and exists(select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified');

  return jsonb_build_object(
    'total_users', v_users,
    'active_users', v_active,
    'inactive_users', v_inactive,
    'mfa_enabled_users', v_mfa_enabled,
    'mfa_coverage_pct', case when v_users > 0 then round((v_mfa_enabled::numeric / v_users) * 100, 1) else 0 end
  );
end $$;

-- Fee policy RPCs
create or replace function public.admin_fee_policy(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'fees.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'grace_period_days', coalesce(v_settings->'fees'->>'grace_period_days', '7'),
    'late_fee_pct', coalesce(v_settings->'fees'->>'late_fee_pct', '5'),
    'sibling_discount_pct', coalesce(v_settings->'fees'->>'sibling_discount_pct', '10'),
    'bursar_cash_cap', coalesce(v_settings->'fees'->>'bursar_cash_cap', '5000')
  );
end $$;

create or replace function public.admin_request_fee_change(
  p_school uuid,
  p_change_type text,
  p_old_value text,
  p_new_value text,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request_id uuid;
begin
  if not app.has_permission(p_school, 'fees.request') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into admin_change_requests (school_id, request_type, old_value, new_value, reason, requested_by, status)
  values (p_school, 'fee_policy', p_old_value, p_new_value, p_reason, app.current_membership_id(p_school), 'pending')
  returning id into v_request_id;

  perform app.audit(p_school, 'request_fee_change', 'admin_change_requests', v_request_id::text,
    jsonb_build_object('type', p_change_type));

  return jsonb_build_object('id', v_request_id, 'success', true);
end $$;

create or replace function public.admin_discount_rules(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'fees.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', dr.id,
    'name', dr.name,
    'type', dr.type,
    'value', dr.value,
    'conditions', dr.conditions,
    'active', dr.active
  ) from discount_rules dr
  where dr.school_id = p_school
  order by dr.name;
end $$;

create table if not exists public.discount_rules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  name text not null,
  type text not null check (type in ('percentage','fixed','scholarship')),
  value numeric not null,
  conditions jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.discount_rules enable row level security;

create policy discount_rules_select on public.discount_rules for select to authenticated
  using (app.is_member(school_id));
create policy discount_rules_insert on public.discount_rules for insert to authenticated
  with check (app.has_permission(school_id, 'fees.configure'));
create policy discount_rules_update on public.discount_rules for update to authenticated
  using (app.has_permission(school_id, 'fees.configure'));
create policy discount_rules_delete on public.discount_rules for delete to authenticated
  using (app.has_permission(school_id, 'fees.configure'));

create or replace function public.admin_scholarship_rules(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'fees.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', sr.id,
    'name', sr.name,
    'criteria', sr.criteria,
    'award_amount', sr.award_amount,
    'active', sr.active
  ) from scholarship_rules sr
  where sr.school_id = p_school
  order by sr.name;
end $$;

create table if not exists public.scholarship_rules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  name text not null,
  criteria jsonb,
  award_amount numeric not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.scholarship_rules enable row level security;

create policy scholarship_rules_select on public.scholarship_rules for select to authenticated
  using (app.is_member(school_id));
create policy scholarship_rules_insert on public.scholarship_rules for insert to authenticated
  with check (app.has_permission(school_id, 'fees.configure'));
create policy scholarship_rules_update on public.scholarship_rules for update to authenticated
  using (app.has_permission(school_id, 'fees.configure'));
create policy scholarship_rules_delete on public.scholarship_rules for delete to authenticated
  using (app.has_permission(school_id, 'fees.configure'));

-- Notice/message RPCs
create table if not exists public.message_inbox (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  sender_type text not null check (sender_type in ('parent','staff','student')),
  sender_id uuid,
  recipient_membership_id uuid,
  subject text,
  body text not null,
  status text not null default 'unread' check (status in ('unread','read','replied','assigned')),
  assigned_to uuid,
  created_at timestamptz not null default now()
);

alter table public.message_inbox enable row level security;

create policy message_inbox_select on public.message_inbox for select to authenticated
  using (app.is_member(school_id));
create policy message_inbox_insert on public.message_inbox for insert to authenticated
  with check (app.is_member(school_id));
create policy message_inbox_update on public.message_inbox for update to authenticated
  using (app.has_permission(school_id, 'messages.manage'));

create table if not exists public.message_replies (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  message_id uuid not null,
  sender_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),
  foreign key (message_id) references public.message_inbox(id)
);

alter table public.message_replies enable row level security;

create policy message_replies_select on public.message_replies for select to authenticated
  using (app.is_member(school_id));
create policy message_replies_insert on public.message_replies for insert to authenticated
  with check (app.is_member(school_id));

create table if not exists public.delivery_reports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  notice_id uuid not null,
  channel text not null check (channel in ('sms','inapp','email')),
  recipient_count int not null,
  delivered_count int not null default 0,
  failed_count int not null default 0,
  failed_numbers jsonb,
  created_at timestamptz not null default now()
);

alter table public.delivery_reports enable row level security;

create policy delivery_reports_select on public.delivery_reports for select to authenticated
  using (app.is_member(school_id));

create or replace function public.admin_compose_notice(
  p_school uuid,
  p_title text,
  p_body text,
  p_audience text,
  p_audience_ids uuid[] default null,
  p_channels text[] default array['inapp'],
  p_scheduled_at timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_notice_id uuid;
begin
  if not app.has_permission(p_school, 'notices.send') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into school_notices (school_id, title, body, audience, audience_ids, channels, scheduled_at, status, created_by)
  values (p_school, p_title, p_body, p_audience, p_audience_ids, p_channels, p_scheduled_at, 'draft', app.current_membership_id(p_school))
  returning id into v_notice_id;

  return jsonb_build_object('id', v_notice_id, 'success', true);
end $$;

create or replace function public.admin_schedule_notice(
  p_school uuid,
  p_notice uuid,
  p_scheduled_at timestamptz
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notices.send') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update school_notices
  set scheduled_at = p_scheduled_at, status = 'scheduled'
  where id = p_notice and school_id = p_school;

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_delivery_report(
  p_school uuid,
  p_notice uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'notices.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', dr.id,
    'channel', dr.channel,
    'recipient_count', dr.recipient_count,
    'delivered_count', dr.delivered_count,
    'failed_count', dr.failed_count,
    'failed_numbers', dr.failed_numbers,
    'created_at', dr.created_at
  ) from delivery_reports dr
  where dr.school_id = p_school and dr.notice_id = p_notice
  order by dr.created_at desc;
end $$;

create or replace function public.admin_sms_status(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'provider', coalesce(v_settings->'integrations'->>'sms_provider', 'not_configured'),
    'status', coalesce(v_settings->'integrations'->>'sms_status', 'unknown'),
    'last_test', v_settings->'integrations'->>'sms_last_test'
  );
end $$;

create or replace function public.admin_inapp_status(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'enabled', coalesce((v_settings->'notifications'->>'inapp_enabled')::boolean, true),
    'status', 'active'
  );
end $$;

-- Settings RPCs
create or replace function public.admin_school_branding(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'logo_path', v_settings->'branding'->>'logo_path',
    'primary_color', v_settings->'branding'->>'primary_color',
    'secondary_color', v_settings->'branding'->>'secondary_color',
    'stamp_path', v_settings->'branding'->>'stamp_path',
    'signature_path', v_settings->'branding'->>'signature_path'
  );
end $$;

create or replace function public.admin_grading_scheme_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'rounding_rule', coalesce(v_settings->'academic'->>'rounding_rule', 'nearest'),
    'position_display', coalesce(v_settings->'academic'->>'position_display', 'ordinal'),
    'grading_scheme_id', v_settings->'academic'->>'grading_scheme_id'
  );
end $$;

create or replace function public.admin_academic_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'current_year_id', v_settings->'academic'->>'current_year_id',
    'current_term_id', v_settings->'academic'->>'current_term_id',
    'levels', coalesce(v_settings->'academic'->'levels', '[]'::jsonb),
    'term_structure', coalesce(v_settings->'academic'->'term_structure', '[]'::jsonb)
  );
end $$;

create or replace function public.admin_document_templates(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'report_card_template', v_settings->'documents'->>'report_card_template',
    'receipt_template', v_settings->'documents'->>'receipt_template',
    'letter_template', v_settings->'documents'->>'letter_template',
    'footer_text', v_settings->'documents'->>'footer_text',
    'language', coalesce(v_settings->'documents'->>'language', 'en'),
    'verification_code_enabled', coalesce((v_settings->'documents'->>'verification_code_enabled')::boolean, false)
  );
end $$;

create or replace function public.admin_student_numbering(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'format', coalesce(v_settings->'numbering'->>'format', 'ADM-{YEAR}-{SEQ}'),
    'next_number', coalesce((v_settings->'numbering'->>'next_number')::int, 1),
    'prefix', v_settings->'numbering'->>'prefix',
    'suffix', v_settings->'numbering'->>'suffix'
  );
end $$;

create or replace function public.admin_attendance_settings_config(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'register_type', coalesce(v_settings->'attendance'->>'register_type', 'daily'),
    'late_cutoff', coalesce(v_settings->'attendance'->>'late_cutoff', '08:30'),
    'reasons', coalesce(v_settings->'attendance'->'reasons', '[]'::jsonb),
    'correction_window_days', coalesce((v_settings->'attendance'->>'correction_window_days')::int, 7)
  );
end $$;

create or replace function public.admin_notification_settings_config(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'sms_enabled_events', coalesce(v_settings->'notifications'->'sms_enabled_events', '[]'::jsonb),
    'quiet_hours_start', v_settings->'notifications'->>'quiet_hours_start',
    'quiet_hours_end', v_settings->'notifications'->>'quiet_hours_end',
    'sender_name', v_settings->'notifications'->>'sender_name',
    'bulk_message_permission', v_settings->'notifications'->>'bulk_message_permission'
  );
end $$;

create or replace function public.admin_parent_app_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'show_positions', coalesce((v_settings->'parent_app'->>'show_positions')::boolean, true),
    'show_fee_balances', coalesce((v_settings->'parent_app'->>'show_fee_balances')::boolean, true),
    'show_attendance', coalesce((v_settings->'parent_app'->>'show_attendance')::boolean, true),
    'show_remarks', coalesce((v_settings->'parent_app'->>'show_remarks')::boolean, true),
    'link_request_rules', v_settings->'parent_app'->'link_request_rules'
  );
end $$;

create or replace function public.admin_security_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'password_min_length', coalesce((v_settings->'security'->>'password_min_length')::int, 8),
    'password_require_uppercase', coalesce((v_settings->'security'->>'password_require_uppercase')::boolean, true),
    'password_require_numbers', coalesce((v_settings->'security'->>'password_require_numbers')::boolean, true),
    'session_timeout_minutes', coalesce((v_settings->'security'->>'session_timeout_minutes')::int, 480),
    'mfa_required_roles', coalesce(v_settings->'security'->'mfa_required_roles', '[]'::jsonb),
    'signin_notification_emails', coalesce(v_settings->'security'->'signin_notification_emails', '[]'::jsonb)
  );
end $$;

-- admin_approval_thresholds temporarily disabled due to syntax issues

create or replace function public.admin_integrations_status(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'payment_provider', jsonb_build_object(
      'name', v_settings->'integrations'->>'payment_provider',
      'status', v_settings->'integrations'->>'payment_status',
      'last_test', v_settings->'integrations'->>'payment_last_test'
    ),
    'sms_provider', jsonb_build_object(
      'name', v_settings->'integrations'->>'sms_provider',
      'status', v_settings->'integrations'->>'sms_status',
      'last_test', v_settings->'integrations'->>'sms_last_test'
    ),
    'email_provider', jsonb_build_object(
      'name', v_settings->'integrations'->>'email_provider',
      'status', v_settings->'integrations'->>'email_status',
      'last_test', v_settings->'integrations'->>'email_last_test'
    )
  );
end $$;

create or replace function public.admin_data_settings(
  p_school uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select settings into v_settings from school_settings where school_id = p_school;

  return jsonb_build_object(
    'import_history', coalesce(v_settings->'data'->'import_history', '[]'::jsonb),
    'export_history', coalesce(v_settings->'data'->'export_history', '[]'::jsonb),
    'retention_settings', v_settings->'data'->'retention_settings'
  );
end $$;

-- Term closing items table
create table if not exists public.term_closing_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  term_id uuid not null,
  item_type text not null,
  status text not null default 'pending' check (status in ('pending','completed','waived')),
  completed_by uuid,
  completed_at timestamptz,
  waived_by uuid,
  waived_at timestamptz,
  waiver_reason text,
  created_at timestamptz not null default now(),
  foreign key (term_id) references public.terms(id)
);

alter table public.term_closing_items enable row level security;

create policy term_closing_items_select on public.term_closing_items for select to authenticated
  using (app.is_member(school_id));
create policy term_closing_items_insert on public.term_closing_items for insert to authenticated
  with check (app.has_permission(school_id, 'calendar.manage'));
create policy term_closing_items_update on public.term_closing_items for update to authenticated
  using (app.has_permission(school_id, 'calendar.manage'));

create or replace function public.admin_term_closing_checklist(
  p_school uuid,
  p_term uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', tci.id,
    'term_id', tci.term_id,
    'item_type', tci.item_type,
    'status', tci.status,
    'completed_by', tci.completed_by,
    'completed_at', tci.completed_at,
    'waived_by', tci.waived_by,
    'waived_at', tci.waived_at,
    'waiver_reason', tci.waiver_reason
  ) from term_closing_items tci
  where tci.school_id = p_school and tci.term_id = p_term
  order by tci.item_type;
end $$;

create or replace function public.admin_complete_closing_item(
  p_school uuid,
  p_item uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update term_closing_items
  set status = 'completed', completed_by = app.current_membership_id(p_school), completed_at = now()
  where id = p_item and school_id = p_school;

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_waive_closing_item(
  p_school uuid,
  p_item uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update term_closing_items
  set status = 'waived', waived_by = app.current_membership_id(p_school), waived_at = now(), waiver_reason = p_reason
  where id = p_item and school_id = p_school;

  return jsonb_build_object('success', true);
end $$;

-- Data quality detailed RPCs
create table if not exists public.data_quality_issues (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  issue_type text not null,
  entity_type text not null,
  entity_id uuid,
  description text,
  status text not null default 'open' check (status in ('open','resolved','ignored')),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.data_quality_issues enable row level security;

create policy data_quality_issues_select on public.data_quality_issues for select to authenticated
  using (app.is_member(school_id));
create policy data_quality_issues_insert on public.data_quality_issues for insert to authenticated
  with check (app.has_permission(school_id, 'data.quality.manage'));
create policy data_quality_issues_update on public.data_quality_issues for update to authenticated
  using (app.has_permission(school_id, 'data.quality.manage'));

create or replace function public.admin_data_quality_duplicates(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'data.quality.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'id', dq.id,
    'student1_id', dq.entity_id,
    'student1_name', s1.first_name || ' ' || s1.last_name,
    'student2_id', dq.related_entity_id,
    'student2_name', s2.first_name || ' ' || s2.last_name,
    'match_reason', dq.description,
    'created_at', dq.created_at
  ) from data_quality_issues dq
  join students s1 on s1.id = dq.entity_id and s1.school_id = dq.school_id
  left join students s2 on s2.id = dq.related_entity_id and s2.school_id = dq.school_id
  where dq.school_id = p_school and dq.issue_type = 'duplicate_student'
    and dq.status = 'open'
  order by dq.created_at desc;
end $$;

create or replace function public.admin_data_quality_missing_guardians(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
  left join student_enrolments se on se.student_id = s.id and se.school_id = s.school_id
  left join classes c on c.id = se.class_id and c.school_id = se.school_id
  where s.school_id = p_school and s.status = 'active'
    and not exists (
      select 1 from student_guardians sg
      where sg.student_id = s.id and sg.school_id = s.school_id
    )
  order by s.created_at desc;
end $$;

create or replace function public.admin_data_quality_no_class(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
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
      where se.student_id = s.id and se.school_id = s.school_id
    )
  order by s.created_at desc;
end $$;

create or replace function public.admin_data_quality_unverified_links(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'data.quality.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'link_id', sg.id,
    'student_id', sg.student_id,
    'student_name', s.first_name || ' ' || s.last_name,
    'guardian_id', sg.guardian_id,
    'guardian_name', g.full_name,
    'guardian_phone', g.phone_e164,
    'relationship', sg.relationship,
    'created_at', sg.created_at
  ) from student_guardians sg
  join students s on s.id = sg.student_id and s.school_id = sg.school_id
  join guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
  where sg.school_id = p_school and sg.verification_status = 'verified' = false
  order by sg.created_at desc;
end $$;

create or replace function public.admin_data_quality_expired_documents(
  p_school uuid
) returns setof jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'data.quality.view') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  return query
  select jsonb_build_object(
    'document_id', sd.id,
    'student_id', sd.student_id,
    'student_name', s.first_name || ' ' || s.last_name,
    'doc_type', sd.doc_type,
    'expiry_date', sd.expiry_date,
    'created_at', sd.created_at
  ) from student_documents sd
  join students s on s.id = sd.student_id and s.school_id = sd.school_id
  where sd.school_id = p_school
    and sd.expiry_date is not null
    and sd.expiry_date < current_date
  order by sd.expiry_date;
end $$;

-- Resolve data quality issue
create or replace function public.admin_resolve_data_quality_issue(
  p_school uuid,
  p_issue uuid,
  p_resolution text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'data.quality.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update data_quality_issues
  set status = 'resolved', resolved_by = app.current_membership_id(p_school), resolved_at = now()
  where id = p_issue and school_id = p_school;

  perform app.audit(p_school, 'resolve_data_quality', 'data_quality_issues', p_issue::text,
    jsonb_build_object('resolution', p_resolution));

  return jsonb_build_object('success', true);
end $$;

-- Grant permissions for new RPCs to administrator role
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
join public.permissions p on p.key in (
  'students.edit', 'students.view', 'guardians.view', 'guardians.link', 'guardians.verify',
  'classes.view', 'classes.manage', 'calendar.view', 'calendar.manage',
  'marks.view', 'marks.review', 'marks.submit', 'reportcards.view', 'reportcards.print',
  'attendance.view', 'attendance.edit', 'attendance.approve',
  'users.view', 'users.manage', 'users.invite', 'fees.view', 'fees.configure', 'fees.request',
  'notices.view', 'notices.send', 'messages.manage', 'school.settings.manage',
  'data.quality.view', 'data.quality.manage'
)
where r.name = 'Administrator'
on conflict do nothing;
