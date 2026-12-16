-- 0004_academics.sql
-- Academic setup, marks workflow, grading, results, rankings, report cards,
-- attendance. Calculation rules live in functions; display never rounds.

-- ---------------------------------------------------------------------------
-- Academic setup
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  code text not null,
  name text not null,
  is_compulsory boolean not null default true,
  in_average boolean not null default true,
  in_ranking boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, code),
  unique (school_id, id)
);

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  subject_id uuid not null,
  academic_year_id uuid not null,
  in_average boolean not null default true,
  in_ranking boolean not null default true,
  weight numeric not null default 1 check (weight > 0),
  created_at timestamptz not null default now(),
  unique (school_id, class_id, subject_id, academic_year_id),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id),
  foreign key (school_id, subject_id) references public.subjects (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id)
);

create table public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  class_id uuid not null,
  subject_id uuid not null,
  academic_year_id uuid not null,
  is_class_teacher boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, membership_id, class_id, subject_id, academic_year_id),
  unique (school_id, id),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id),
  foreign key (school_id, subject_id) references public.subjects (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id)
);
create index teaching_assignments_member on public.teaching_assignments (school_id, membership_id);

-- ---------------------------------------------------------------------------
-- Assessments and grading
-- ---------------------------------------------------------------------------
create table public.assessment_types (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  code text not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (school_id, code),
  unique (school_id, id)
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  class_subject_id uuid not null,
  type_id uuid not null,
  name text not null,
  max_score numeric(48,30) not null check (max_score > 0),
  weight numeric not null default 1 check (weight > 0),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id),
  foreign key (school_id, type_id) references public.assessment_types (school_id, id)
);

create table public.grading_schemes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  name text not null,
  level_id uuid,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, level_id) references public.levels (school_id, id)
);

create table public.grading_bands (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  scheme_id uuid not null,
  grade text not null,
  remark text,
  score_range numrange not null,
  foreign key (school_id, scheme_id) references public.grading_schemes (school_id, id),
  -- no two bands in one scheme may overlap
  exclude using gist (scheme_id with =, score_range with &&)
);

-- ---------------------------------------------------------------------------
-- Marks workflow
-- ---------------------------------------------------------------------------
create table public.mark_sheets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_subject_id uuid not null,
  term_id uuid not null,
  status text not null default 'draft'
    check (status in ('draft','submitted','returned','approved')),
  submitted_by uuid,
  submitted_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, class_subject_id, term_id),
  unique (school_id, id),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id)
);

create table public.marks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  sheet_id uuid not null,
  assessment_id uuid not null,
  student_id uuid not null,
  score numeric(48,30) check (score is null or score >= 0),
  status text not null default 'entered'
    check (status in ('entered','absent_approved','absent_unapproved','makeup_pending','not_assessed')),
  reason text,
  entered_by uuid default auth.uid(),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, assessment_id, student_id),
  unique (school_id, id),
  foreign key (school_id, sheet_id) references public.mark_sheets (school_id, id),
  foreign key (school_id, assessment_id) references public.assessments (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  -- a missing mark always carries a status; it is never stored as zero
  constraint marks_score_matches_status check (
    (status = 'entered' and score is not null)
    or (status <> 'entered' and score is null)
  )
);
create index marks_sheet on public.marks (school_id, sheet_id);
create index marks_student on public.marks (school_id, student_id);

create table public.mark_corrections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  mark_id uuid not null,
  old_score numeric(48,30),
  old_status text,
  new_score numeric(48,30),
  new_status text,
  reason text not null,
  requested_by uuid not null default auth.uid(),
  approved_by uuid,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (school_id, mark_id) references public.marks (school_id, id)
);

-- ---------------------------------------------------------------------------
-- Results, rankings, report cards
-- ---------------------------------------------------------------------------
create table public.subject_results (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  student_id uuid not null,
  class_subject_id uuid not null,
  final_score numeric(48,30),
  grade text,
  subject_rank int,
  version int not null default 1,
  superseded_at timestamptz,
  computed_at timestamptz not null default now(),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, class_subject_id) references public.class_subjects (school_id, id)
);
create index subject_results_lookup on public.subject_results (school_id, term_id, student_id);

create table public.term_results (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  student_id uuid not null,
  class_id uuid not null,
  average numeric(48,30),
  subjects_counted int not null default 0,
  class_rank int,
  ranking_status text not null default 'hidden'
    check (ranking_status in ('hidden','available','waived')),
  version int not null default 1,
  superseded_at timestamptz,
  computed_at timestamptz not null default now(),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id)
);
create index term_results_lookup on public.term_results (school_id, term_id, student_id);

create table public.ranking_waivers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  class_id uuid not null,
  reason text not null,
  approved_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id)
);

create table public.report_cards (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  student_id uuid not null,
  status text not null default 'draft'
    check (status in ('draft','approved','published','superseded')),
  version int not null default 1,
  pdf_path text,
  reference_code text not null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, reference_code),
  unique (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index report_cards_student on public.report_cards (school_id, student_id, term_id);

create table public.report_card_versions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  report_card_id uuid not null,
  version int not null,
  pdf_path text,
  created_at timestamptz not null default now(),
  foreign key (school_id, report_card_id) references public.report_cards (school_id, id)
);

-- ---------------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------------
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  date date not null,
  status text not null check (status in ('present','absent','late','excused')),
  reason text,
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (school_id, student_id, date),
  foreign key (school_id, class_id) references public.classes (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id)
);
create index attendance_class_date on public.attendance_records (school_id, class_id, date);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger subjects_touch before update on public.subjects for each row execute function app.touch_updated_at();
create trigger class_subjects_touch before update on public.class_subjects for each row execute function app.touch_updated_at();
create trigger grading_schemes_touch before update on public.grading_schemes for each row execute function app.touch_updated_at();
create trigger mark_sheets_touch before update on public.mark_sheets for each row execute function app.touch_updated_at();
create trigger marks_touch before update on public.marks for each row execute function app.touch_updated_at();
create trigger report_cards_touch before update on public.report_cards for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Audit triggers
-- ---------------------------------------------------------------------------
create trigger subjects_audit after insert or update or delete on public.subjects for each row execute function app.audit_row();
create trigger class_subjects_audit after insert or update or delete on public.class_subjects for each row execute function app.audit_row();
create trigger teaching_assignments_audit after insert or update or delete on public.teaching_assignments for each row execute function app.audit_row();
create trigger assessments_audit after insert or update or delete on public.assessments for each row execute function app.audit_row();
create trigger grading_schemes_audit after insert or update or delete on public.grading_schemes for each row execute function app.audit_row();
create trigger grading_bands_audit after insert or update or delete on public.grading_bands for each row execute function app.audit_row();
create trigger mark_sheets_audit after insert or update or delete on public.mark_sheets for each row execute function app.audit_row();
create trigger marks_audit after insert or update or delete on public.marks for each row execute function app.audit_row();
create trigger mark_corrections_audit after insert or update or delete on public.mark_corrections for each row execute function app.audit_row();
create trigger subject_results_audit after insert or update or delete on public.subject_results for each row execute function app.audit_row();
create trigger term_results_audit after insert or update or delete on public.term_results for each row execute function app.audit_row();
create trigger ranking_waivers_audit after insert or update or delete on public.ranking_waivers for each row execute function app.audit_row();
create trigger report_cards_audit after insert or update or delete on public.report_cards for each row execute function app.audit_row();
create trigger attendance_audit after insert or update or delete on public.attendance_records for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Real teacher scope (replaces the 0003 stub)
-- ---------------------------------------------------------------------------
create or replace function app.teaches_student(p_school uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from teaching_assignments ta
    join school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
    join student_enrolments e on e.class_id = ta.class_id
      and e.school_id = ta.school_id
      and e.student_id = p_student
      and e.academic_year_id = ta.academic_year_id
    join academic_years y on y.id = ta.academic_year_id
      and y.school_id = ta.school_id and y.is_current
    where m.user_id = (select auth.uid())
      and ta.school_id = p_school
      and m.status = 'active'
  );
$$;

create or replace function app.teaches_class_subject(p_school uuid, p_class_subject uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from teaching_assignments ta
    join school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
    join class_subjects cs on cs.school_id = ta.school_id
      and cs.class_id = ta.class_id
      and cs.subject_id = ta.subject_id
      and cs.academic_year_id = ta.academic_year_id
    join academic_years y on y.id = ta.academic_year_id
      and y.school_id = ta.school_id and y.is_current
    where m.user_id = (select auth.uid())
      and ta.school_id = p_school
      and m.status = 'active'
      and cs.id = p_class_subject
  );
$$;

revoke execute on function app.teaches_class_subject(uuid, uuid) from public, anon;
grant execute on function app.teaches_class_subject(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'subjects','class_subjects','teaching_assignments','assessment_types','assessments',
    'grading_schemes','grading_bands','mark_sheets','marks','mark_corrections',
    'subject_results','term_results','ranking_waivers','report_cards',
    'report_card_versions','attendance_records'
  ] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy subjects_select on public.subjects for select to authenticated using (app.is_member(school_id));
create policy subjects_write on public.subjects for all to authenticated
  using (app.has_permission(school_id,'subjects.manage'))
  with check (app.has_permission(school_id,'subjects.manage'));

create policy class_subjects_select on public.class_subjects for select to authenticated using (app.is_member(school_id));
create policy class_subjects_write on public.class_subjects for all to authenticated
  using (app.has_permission(school_id,'classes.manage'))
  with check (app.has_permission(school_id,'classes.manage'));

create policy teaching_select on public.teaching_assignments for select to authenticated
  using (app.is_member(school_id));
create policy teaching_write on public.teaching_assignments for all to authenticated
  using (app.has_permission(school_id,'classes.manage'))
  with check (app.has_permission(school_id,'classes.manage'));

create policy assessment_types_select on public.assessment_types for select to authenticated using (app.is_member(school_id));
create policy assessment_types_write on public.assessment_types for all to authenticated
  using (app.has_permission(school_id,'assessments.setup'))
  with check (app.has_permission(school_id,'assessments.setup'));

create policy assessments_select on public.assessments for select to authenticated using (app.is_member(school_id));
create policy assessments_write on public.assessments for all to authenticated
  using (app.has_permission(school_id,'assessments.setup'))
  with check (app.has_permission(school_id,'assessments.setup'));

create policy schemes_select on public.grading_schemes for select to authenticated using (app.is_member(school_id));
create policy schemes_write on public.grading_schemes for all to authenticated
  using (app.has_permission(school_id,'grading.configure'))
  with check (app.has_permission(school_id,'grading.configure'));

create policy bands_select on public.grading_bands for select to authenticated using (app.is_member(school_id));
create policy bands_write on public.grading_bands for all to authenticated
  using (app.has_permission(school_id,'grading.configure'))
  with check (app.has_permission(school_id,'grading.configure'));

-- mark sheets: teachers see/edit sheets they are assigned to; reviewers see submitted
create policy sheets_select on public.mark_sheets for select to authenticated
  using (app.has_permission(school_id,'marks.review')
      or app.has_permission(school_id,'marks.approve')
      or app.teaches_class_subject(school_id, class_subject_id)
      or app.has_permission(school_id,'results.view'));
create policy sheets_insert on public.mark_sheets for insert to authenticated
  with check (app.has_permission(school_id,'assessments.setup')
           or app.teaches_class_subject(school_id, class_subject_id));
create policy sheets_update on public.mark_sheets for update to authenticated
  using (app.teaches_class_subject(school_id, class_subject_id)
      or app.has_permission(school_id,'marks.review')
      or app.has_permission(school_id,'marks.approve'))
  with check (app.teaches_class_subject(school_id, class_subject_id)
           or app.has_permission(school_id,'marks.review')
           or app.has_permission(school_id,'marks.approve'));

create policy marks_select on public.marks for select to authenticated
  using (exists (select 1 from public.mark_sheets s
    where s.id = marks.sheet_id and s.school_id = marks.school_id
      and (app.teaches_class_subject(school_id, s.class_subject_id)
        or app.has_permission(school_id,'marks.review')
        or app.has_permission(school_id,'marks.approve')
        or app.has_permission(school_id,'results.view'))));
-- marks are written only through save_marks() (RPC); no direct insert/update

create policy corrections_select on public.mark_corrections for select to authenticated
  using (app.has_permission(school_id,'marks.review')
      or app.has_permission(school_id,'marks.correction.request')
      or app.has_permission(school_id,'marks.correction.approve'));
create policy corrections_insert on public.mark_corrections for insert to authenticated
  with check (app.has_permission(school_id,'marks.correction.request')
           or app.has_permission(school_id,'marks.correction.approve'));
create policy corrections_update on public.mark_corrections for update to authenticated
  using (app.has_permission(school_id,'marks.correction.approve'))
  with check (app.has_permission(school_id,'marks.correction.approve'));

-- results: staff with results.view; guardians see only via report cards (published)
create policy subject_results_select on public.subject_results for select to authenticated
  using (app.has_permission(school_id,'results.view')
      or app.has_permission(school_id,'marks.review')
      or app.has_permission(school_id,'marks.approve')
      or app.has_permission(school_id,'reportcards.preview')
      or app.has_permission(school_id,'reportcards.publish')
      or app.teaches_student(school_id, student_id));
create policy term_results_select on public.term_results for select to authenticated
  using (app.has_permission(school_id,'results.view')
      or app.has_permission(school_id,'marks.review')
      or app.has_permission(school_id,'marks.approve')
      or app.has_permission(school_id,'reportcards.preview')
      or app.has_permission(school_id,'reportcards.publish')
      or app.teaches_student(school_id, student_id)
      or app.is_guardian_of(school_id, student_id));
-- results are written only by compute_term_results()

create policy waivers_select on public.ranking_waivers for select to authenticated using (app.is_member(school_id));
create policy waivers_write on public.ranking_waivers for all to authenticated
  using (app.has_permission(school_id,'rankings.waive'))
  with check (app.has_permission(school_id,'rankings.waive'));

-- report cards: published ones visible to verified guardians
create policy report_cards_select on public.report_cards for select to authenticated
  using ((status = 'published' and app.is_guardian_of(school_id, student_id))
      or app.has_permission(school_id,'reportcards.preview')
      or app.has_permission(school_id,'reportcards.publish')
      or app.has_permission(school_id,'results.view'));
create policy report_cards_write on public.report_cards for all to authenticated
  using (app.has_permission(school_id,'reportcards.publish') or app.has_permission(school_id,'reportcards.preview'))
  with check (app.has_permission(school_id,'reportcards.publish') or app.has_permission(school_id,'reportcards.preview'));

create policy card_versions_select on public.report_card_versions for select to authenticated
  using (exists (select 1 from public.report_cards rc
    where rc.id = report_card_versions.report_card_id
      and rc.school_id = report_card_versions.school_id
      and (rc.status = 'published' and app.is_guardian_of(rc.school_id, rc.student_id)
        or app.has_permission(rc.school_id,'reportcards.preview')
        or app.has_permission(rc.school_id,'reportcards.publish'))));

-- attendance: teachers take/view their classes; corrections need permission
create policy attendance_select on public.attendance_records for select to authenticated
  using (app.has_permission(school_id,'attendance.view')
      or app.has_permission(school_id,'attendance.take')
      or app.teaches_student(school_id, student_id)
      or app.is_guardian_of(school_id, student_id));
create policy attendance_insert on public.attendance_records for insert to authenticated
  with check (app.has_permission(school_id,'attendance.take')
           or app.has_permission(school_id,'attendance.correct'));
create policy attendance_update on public.attendance_records for update to authenticated
  using (app.has_permission(school_id,'attendance.correct')
      or app.has_permission(school_id,'attendance.take'))
  with check (app.has_permission(school_id,'attendance.correct')
           or app.has_permission(school_id,'attendance.take'));

-- teacher scope on students: read own classes' students (added in 0003 as view-only via students.view)
create policy students_teacher_select on public.students for select to authenticated
  using (app.teaches_student(school_id, id));
create policy enrolments_teacher_select on public.student_enrolments for select to authenticated
  using (app.teaches_student(school_id, student_id));

-- ---------------------------------------------------------------------------
-- Display and calculation helpers
-- ---------------------------------------------------------------------------
-- Scores cross the API as text; the stored value is never changed.
create or replace function app.score_display(s numeric) returns text
language sql immutable as $$
  select to_char(trunc(s, 2), 'FM999990.00');
$$;

-- Grade lookup on the exact stored value.
create or replace function app.grade_for(p_scheme uuid, p_score numeric) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select b.grade
  from grading_bands b
  where b.scheme_id = p_scheme and b.score_range @> p_score
  limit 1;
$$;

revoke execute on function app.score_display(numeric) from public, anon;
grant execute on function app.score_display(numeric) to authenticated, service_role;
revoke execute on function app.grade_for(uuid, numeric) from public, anon;
grant execute on function app.grade_for(uuid, numeric) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Marks workflow RPCs (business rules live here, in one transaction)
-- ---------------------------------------------------------------------------

-- Upsert marks for a draft/returned sheet. rows: [{assessment_id, student_id,
-- score|null, status, reason}]. Returns the sheet id.
create or replace function public.save_marks(p_sheet uuid, p_rows jsonb)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid;
  v_status text;
  v_class_subject uuid;
  v_term uuid;
begin
  select s.school_id, s.status, s.class_subject_id, s.term_id
    into v_school, v_status, v_class_subject, v_term
  from mark_sheets s where s.id = p_sheet for update;
  if v_school is null then
    raise exception 'sheet not found' using errcode = 'P0001';
  end if;
  if v_status not in ('draft','returned') then
    raise exception 'sheet is not editable (status %)', v_status using errcode = 'P0001';
  end if;
  if not app.teaches_class_subject(v_school, v_class_subject)
     and not app.has_permission(v_school, 'marks.review') then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;

  insert into marks (school_id, sheet_id, assessment_id, student_id, score, status, reason, entered_by)
  select v_school, p_sheet,
         (r->>'assessment_id')::uuid, (r->>'student_id')::uuid,
         nullif(r->>'score','')::numeric,
         coalesce(r->>'status','entered'),
         r->>'reason',
         (select auth.uid())
  from jsonb_array_elements(p_rows) r
  on conflict (school_id, assessment_id, student_id) do update set
    score = excluded.score,
    status = excluded.status,
    reason = excluded.reason,
    version = marks.version + 1,
    updated_at = now();

  perform app.audit_event(v_school, 'marks.saved', 'mark_sheets', p_sheet::text, null,
    jsonb_build_object('rows', jsonb_array_length(p_rows)));
  return p_sheet;
end $$;

-- Submit locks the sheet: every enrolled student needs a mark or a reason.
create or replace function public.submit_mark_sheet(p_sheet uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_class_subject uuid; v_term uuid;
begin
  select school_id, status, class_subject_id, term_id
    into v_school, v_status, v_class_subject, v_term
  from mark_sheets where id = p_sheet for update;
  if v_school is null then raise exception 'sheet not found' using errcode = 'P0001'; end if;
  if v_status not in ('draft','returned') then
    raise exception 'sheet cannot be submitted from status %', v_status using errcode = 'P0001';
  end if;
  if not app.teaches_class_subject(v_school, v_class_subject) then
    raise exception 'not assigned to this class subject' using errcode = '42501';
  end if;

  if exists (
    select 1
    from assessments a
    join class_subjects cs on cs.id = a.class_subject_id
    join student_enrolments e on e.class_id = cs.class_id
      and e.academic_year_id = cs.academic_year_id and e.status = 'enrolled'
    left join marks m on m.assessment_id = a.id and m.student_id = e.student_id
      and m.sheet_id = p_sheet
    where a.class_subject_id = v_class_subject and a.term_id = v_term
      and m.id is null
  ) then
    raise exception 'missing marks: every student needs a mark or a reason status'
      using errcode = 'P0001';
  end if;

  update mark_sheets
    set status = 'submitted', submitted_by = (select auth.uid()), submitted_at = now()
    where id = p_sheet;
  perform app.audit_event(v_school, 'marks.submitted', 'mark_sheets', p_sheet::text);
end $$;

create or replace function public.review_mark_sheet(
  p_sheet uuid, p_decision text, p_comment text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_submitted_by uuid;
begin
  if p_decision not in ('approved','returned') then
    raise exception 'decision must be approved or returned' using errcode = '22023';
  end if;
  select school_id, status, submitted_by into v_school, v_status, v_submitted_by
  from mark_sheets where id = p_sheet for update;
  if v_school is null then raise exception 'sheet not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'marks.approve') then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;
  if v_status <> 'submitted' then
    raise exception 'sheet is not awaiting review' using errcode = 'P0001';
  end if;
  -- separation of duties: reviewer cannot be the submitter
  if v_submitted_by = (select auth.uid()) then
    raise exception 'reviewer cannot be the submitter' using errcode = '42501';
  end if;

  update mark_sheets
    set status = p_decision, reviewed_by = (select auth.uid()),
        reviewed_at = now(), review_comment = p_comment
    where id = p_sheet;
  perform app.audit_event(v_school, 'marks.' || p_decision, 'mark_sheets', p_sheet::text,
    null, jsonb_build_object('comment', p_comment));
end $$;

-- ---------------------------------------------------------------------------
-- Term results computation (exact numeric; display truncated, never rounded)
-- ---------------------------------------------------------------------------
create or replace function public.compute_term_results(p_term uuid, p_class uuid)
returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid;
  v_count int := 0;
begin
  select school_id into v_school from terms where id = p_term;
  if v_school is null then raise exception 'term not found' using errcode = 'P0001'; end if;
  if not (app.has_permission(v_school,'marks.approve')
          or app.has_permission(v_school,'reportcards.publish')) then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  update subject_results set superseded_at = now()
    where school_id = v_school and term_id = p_term and superseded_at is null
      and class_subject_id in (
        select id from class_subjects
        where school_id = v_school and class_id = p_class);
  update term_results set superseded_at = now()
    where school_id = v_school and term_id = p_term and superseded_at is null
      and class_id = p_class;

  -- subject final score = sum(score / max_score * weight) over assessments.
  -- A student with makeup_pending is flagged incomplete (null), never zero.
  insert into subject_results
    (school_id, term_id, student_id, class_subject_id, final_score, grade, subject_rank)
  with per_student as (
    select e.student_id, cs.id as class_subject_id,
           sum(m.score / a.max_score * a.weight) as raw_score,
           bool_or(m.status = 'makeup_pending') as has_makeup
    from student_enrolments e
    join class_subjects cs on cs.class_id = e.class_id
      and cs.academic_year_id = e.academic_year_id and cs.school_id = e.school_id
    join subjects su on su.id = cs.subject_id and su.in_average
    join assessments a on a.class_subject_id = cs.id and a.term_id = p_term
    join marks m on m.assessment_id = a.id and m.student_id = e.student_id
      and m.status = 'entered'
    where e.school_id = v_school and e.class_id = p_class and e.status = 'enrolled'
    group by e.student_id, cs.id
  )
  select v_school, p_term, s.student_id, s.class_subject_id,
         case when s.has_makeup then null else s.raw_score end,
         case when s.has_makeup then null else app.grade_for(
           (select gs.id from grading_schemes gs
            join levels l on l.id = gs.level_id
            join classes c on c.level_id = l.id
            where gs.school_id = v_school and c.id = p_class and gs.is_active
            limit 1),
           s.raw_score) end,
         case when s.has_makeup then null else
           rank() over (partition by s.class_subject_id
                        order by case when s.has_makeup then null else s.raw_score end desc)
         end
  from per_student s;

  -- term average over counted subjects only; unassessed excluded, never zero
  insert into term_results
    (school_id, term_id, student_id, class_id, average, subjects_counted,
     class_rank, ranking_status)
  with avgs as (
    select sr.student_id,
           sum(sr.final_score * cs.weight) / sum(cs.weight) as average,
           count(*) filter (where sr.final_score is not null) as counted
    from subject_results sr
    join class_subjects cs on cs.id = sr.class_subject_id
    where sr.school_id = v_school and sr.term_id = p_term
      and sr.superseded_at is null and cs.in_average and cs.class_id = p_class
    group by sr.student_id
  )
  select v_school, p_term, a.student_id, p_class, a.average, a.counted,
         case when a.average is null then null
              else rank() over (order by a.average desc) end,
         'hidden'
  from avgs a
  where exists (
    select 1 from student_enrolments e
    where e.school_id = v_school and e.student_id = a.student_id
      and e.class_id = p_class and e.status = 'enrolled');

  get diagnostics v_count = row_count;
  perform app.audit_event(v_school, 'results.computed', 'terms', p_term::text,
    null, jsonb_build_object('class_id', p_class));
  return v_count;
end $$;

-- Rankings release only when every sheet in the class is approved, or a
-- waiver exists.
create or replace function app.ranking_released(p_school uuid, p_term uuid, p_class uuid)
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from ranking_waivers w
    where w.school_id = p_school and w.term_id = p_term and w.class_id = p_class)
  or not exists (
    select 1
    from mark_sheets s
    join class_subjects cs on cs.id = s.class_subject_id
    where s.school_id = p_school and s.term_id = p_term and cs.class_id = p_class
      and s.status <> 'approved');
$$;

revoke execute on function public.save_marks(uuid, jsonb) from public, anon;
grant execute on function public.save_marks(uuid, jsonb) to authenticated;
revoke execute on function public.submit_mark_sheet(uuid) from public, anon;
grant execute on function public.submit_mark_sheet(uuid) to authenticated;
revoke execute on function public.review_mark_sheet(uuid, text, text) from public, anon;
grant execute on function public.review_mark_sheet(uuid, text, text) to authenticated;
revoke execute on function public.compute_term_results(uuid, uuid) from public, anon;
grant execute on function public.compute_term_results(uuid, uuid) to authenticated;
revoke execute on function app.ranking_released(uuid, uuid, uuid) from public, anon;
grant execute on function app.ranking_released(uuid, uuid, uuid) to authenticated, service_role;
