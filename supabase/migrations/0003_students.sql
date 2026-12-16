-- 0003_students.sql
-- Student register: levels, classes, academic calendar basics, students,
-- enrolments, guardians with verification, documents, import batches.

-- ---------------------------------------------------------------------------
-- Academic structure (classes and calendar come before enrolments)
-- ---------------------------------------------------------------------------
create table public.levels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  name text not null,
  ordinal int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, ordinal),
  unique (school_id, id)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  level_id uuid not null,
  name text not null,
  stream text not null default '',
  capacity int check (capacity is null or capacity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, level_id, name, stream),
  unique (school_id, id),
  foreign key (school_id, level_id) references public.levels (school_id, id)
);
create index classes_level on public.classes (school_id, level_id);

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on),
  unique (school_id, id)
);
-- one current year per school
create unique index academic_years_one_current on public.academic_years (school_id)
  where is_current;

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  name text not null,
  ordinal int not null,
  starts_on date not null,
  ends_on date not null,
  next_term_begins_on date,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on),
  unique (school_id, academic_year_id, ordinal),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id)
);
create index terms_year on public.terms (school_id, academic_year_id);

-- ---------------------------------------------------------------------------
-- Students
-- ---------------------------------------------------------------------------
create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  admission_no text not null,
  first_name text not null,
  middle_name text,
  last_name text not null,
  dob date,
  gender text check (gender is null or gender in ('male','female','other')),
  photo_path text,
  status text not null default 'active'
    check (status in ('active','suspended','graduated','withdrawn')),
  enrolled_on date,
  previous_school text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  deleted_at timestamptz,
  unique (school_id, admission_no),
  unique (school_id, id)
);
create index students_name_trgm on public.students using gin
  ((first_name || ' ' || coalesce(middle_name,'') || ' ' || last_name) gin_trgm_ops);
create index students_school_status on public.students (school_id, status);

create table public.student_status_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  from_status text,
  to_status text not null,
  reason text,
  changed_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index status_history_student on public.student_status_history (school_id, student_id);

create table public.student_enrolments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  status text not null default 'enrolled' check (status in ('enrolled','transferred','withdrawn','graduated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, student_id, academic_year_id),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id)
);
create index enrolments_class on public.student_enrolments (school_id, academic_year_id, class_id);

-- ---------------------------------------------------------------------------
-- Guardians (one record shared by siblings) and verified links
-- ---------------------------------------------------------------------------
create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  full_name text not null,
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  alt_phone text check (alt_phone is null or alt_phone ~ '^\+[1-9][0-9]{7,14}$'),
  email citext,
  address text,
  user_id uuid references public.profiles (id), -- set when phone verified by OTP
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);
create index guardians_phone on public.guardians (school_id, phone_e164);
create index guardians_user on public.guardians (user_id) where user_id is not null;

create table public.student_guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  guardian_id uuid not null,
  relationship text not null check (relationship in
    ('mother','father','guardian','sibling','grandparent','other')),
  is_primary boolean not null default false,
  is_fee_payer boolean not null default false,
  can_pickup boolean not null default false,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','revoked')),
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  verification_method text,
  evidence_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, guardian_id) references public.guardians (school_id, id)
);
create index student_guardians_guardian on public.student_guardians (school_id, guardian_id);
create index student_guardians_student on public.student_guardians (school_id, student_id);

create table public.student_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  doc_type text not null,
  storage_path text not null, -- {school_id}/{student_id}/{file}
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index student_documents_student on public.student_documents (school_id, student_id);

-- ---------------------------------------------------------------------------
-- Bulk import
-- ---------------------------------------------------------------------------
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  kind text not null default 'students',
  status text not null default 'preview'
    check (status in ('preview','committed','rolled_back','failed')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  committed_at timestamptz
);

create table public.import_rows (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  batch_id uuid not null references public.import_batches (id) on delete cascade,
  row_no int not null,
  raw jsonb not null,
  errors jsonb not null default '[]'::jsonb,
  entity_id uuid,
  created_at timestamptz not null default now(),
  unique (batch_id, row_no)
);
create index import_rows_batch on public.import_rows (batch_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger levels_touch before update on public.levels for each row execute function app.touch_updated_at();
create trigger classes_touch before update on public.classes for each row execute function app.touch_updated_at();
create trigger academic_years_touch before update on public.academic_years for each row execute function app.touch_updated_at();
create trigger terms_touch before update on public.terms for each row execute function app.touch_updated_at();
create trigger students_touch before update on public.students for each row execute function app.touch_updated_at();
create trigger enrolments_touch before update on public.student_enrolments for each row execute function app.touch_updated_at();
create trigger guardians_touch before update on public.guardians for each row execute function app.touch_updated_at();
create trigger student_guardians_touch before update on public.student_guardians for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Audit triggers
-- ---------------------------------------------------------------------------
create trigger students_audit after insert or update or delete on public.students
  for each row execute function app.audit_row();
create trigger guardians_audit after insert or update or delete on public.guardians
  for each row execute function app.audit_row();
create trigger student_guardians_audit after insert or update or delete on public.student_guardians
  for each row execute function app.audit_row();
create trigger enrolments_audit after insert or update or delete on public.student_enrolments
  for each row execute function app.audit_row();
create trigger classes_audit after insert or update or delete on public.classes
  for each row execute function app.audit_row();
create trigger levels_audit after insert or update or delete on public.levels
  for each row execute function app.audit_row();
create trigger academic_years_audit after insert or update or delete on public.academic_years
  for each row execute function app.audit_row();
create trigger terms_audit after insert or update or delete on public.terms
  for each row execute function app.audit_row();
create trigger status_history_audit after insert or update or delete on public.student_status_history
  for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Scope helpers (must exist before the policies that call them)
-- ---------------------------------------------------------------------------
-- A verified guardian link grants access. A matching surname or phone
-- alone never does.
create or replace function app.is_guardian_of(p_school uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from student_guardians sg
    join guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where sg.school_id = p_school
      and sg.student_id = p_student
      and sg.verification_status = 'verified'
      and g.user_id = (select auth.uid())
  );
$$;

-- Teacher scope: fully defined in 0004 once teaching_assignments exists.
-- Stub returns false until then so policies compile.
create or replace function app.teaches_student(p_school uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select false;
$$;

revoke execute on function app.is_guardian_of(uuid, uuid) from public, anon;
grant execute on function app.is_guardian_of(uuid, uuid) to authenticated, service_role;
revoke execute on function app.teaches_student(uuid, uuid) from public, anon;
grant execute on function app.teaches_student(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'levels','classes','academic_years','terms','students','student_status_history',
    'student_enrolments','guardians','student_guardians','student_documents',
    'import_batches','import_rows'
  ] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- calendar and structure: members read; managers write
create policy levels_select on public.levels for select to authenticated using (app.is_member(school_id));
create policy levels_write on public.levels for all to authenticated
  using (app.has_permission(school_id,'classes.manage'))
  with check (app.has_permission(school_id,'classes.manage'));

create policy classes_select on public.classes for select to authenticated using (app.is_member(school_id));
create policy classes_write on public.classes for all to authenticated
  using (app.has_permission(school_id,'classes.manage'))
  with check (app.has_permission(school_id,'classes.manage'));

create policy years_select on public.academic_years for select to authenticated using (app.is_member(school_id));
create policy years_write on public.academic_years for all to authenticated
  using (app.has_permission(school_id,'calendar.manage'))
  with check (app.has_permission(school_id,'calendar.manage'));

create policy terms_select on public.terms for select to authenticated using (app.is_member(school_id));
create policy terms_write on public.terms for all to authenticated
  using (app.has_permission(school_id,'calendar.manage'))
  with check (app.has_permission(school_id,'calendar.manage'));

-- students: staff with students.view (or teacher scope added in 0004), guardians via verified link
create policy students_select on public.students for select to authenticated
  using (app.has_permission(school_id,'students.view')
      or app.is_guardian_of(school_id, id));
create policy students_insert on public.students for insert to authenticated
  with check (app.has_permission(school_id,'students.create'));
create policy students_update on public.students for update to authenticated
  using (app.has_permission(school_id,'students.edit'))
  with check (app.has_permission(school_id,'students.edit'));
-- students are retired by status, never hard-deleted: no delete policy

create policy status_history_select on public.student_status_history for select to authenticated
  using (app.has_permission(school_id,'students.view'));
create policy status_history_insert on public.student_status_history for insert to authenticated
  with check (app.has_permission(school_id,'students.edit'));

create policy enrolments_select on public.student_enrolments for select to authenticated
  using (app.has_permission(school_id,'students.view')
      or app.teaches_student(school_id, student_id)
      or app.is_guardian_of(school_id, student_id));
create policy enrolments_write on public.student_enrolments for all to authenticated
  using (app.has_permission(school_id,'students.edit') or app.has_permission(school_id,'students.promote'))
  with check (app.has_permission(school_id,'students.edit') or app.has_permission(school_id,'students.promote'));

-- guardians: staff manage; a guardian sees own record
create policy guardians_select on public.guardians for select to authenticated
  using (app.has_permission(school_id,'students.view')
      or user_id = (select auth.uid()));
create policy guardians_write on public.guardians for all to authenticated
  using (app.has_permission(school_id,'guardians.link') or app.has_permission(school_id,'students.edit'))
  with check (app.has_permission(school_id,'guardians.link') or app.has_permission(school_id,'students.edit'));

-- student_guardians: staff verify; guardian sees links for own verified children
create policy student_guardians_select on public.student_guardians for select to authenticated
  using (app.has_permission(school_id,'students.view')
      or app.is_guardian_of(school_id, student_id)
      or exists (select 1 from public.guardians g
        where g.id = student_guardians.guardian_id
          and g.school_id = student_guardians.school_id
          and g.user_id = (select auth.uid())));
create policy student_guardians_write on public.student_guardians for all to authenticated
  using (app.has_permission(school_id,'guardians.link'))
  with check (app.has_permission(school_id,'guardians.link'));

create policy documents_select on public.student_documents for select to authenticated
  using (app.has_permission(school_id,'students.documents.view'));
create policy documents_write on public.student_documents for all to authenticated
  using (app.has_permission(school_id,'students.edit') or app.has_permission(school_id,'students.documents.view'))
  with check (app.has_permission(school_id,'students.edit') or app.has_permission(school_id,'students.documents.view'));

create policy import_select on public.import_batches for select to authenticated
  using (app.has_permission(school_id,'students.import') or app.has_permission(school_id,'students.view'));
create policy import_write on public.import_batches for all to authenticated
  using (app.has_permission(school_id,'students.import'))
  with check (app.has_permission(school_id,'students.import'));

create policy import_rows_select on public.import_rows for select to authenticated
  using (exists (select 1 from public.import_batches b
    where b.id = import_rows.batch_id
      and (app.has_permission(b.school_id,'students.import') or app.has_permission(b.school_id,'students.view'))));
create policy import_rows_write on public.import_rows for all to authenticated
  using (exists (select 1 from public.import_batches b
    where b.id = import_rows.batch_id and app.has_permission(b.school_id,'students.import')))
  with check (exists (select 1 from public.import_batches b
    where b.id = import_rows.batch_id and app.has_permission(b.school_id,'students.import')));
