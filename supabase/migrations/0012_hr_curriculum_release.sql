-- 0012_hr_curriculum_release.sql
-- Backend for the remaining Director portal sections:
--   * HR staff records (department, contract expiry, salary, appraisal)
--   * payroll runs
--   * academic programs / exam moderation sign-off
--   * item-level approval delegation
--   * report-card release override

-- ---------------------------------------------------------------------------
-- New permissions + retroactive role grants (and future-school grants via
-- app.seed_school_defaults replacement below)
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive) values
  ('moderation.signoff','academics','Sign off exam moderation packs',true)
on conflict (key) do nothing;

-- existing schools: grant to the roles that hold the related capabilities
insert into public.role_permissions (role_id, permission_key)
select r.id, 'moderation.signoff'
from public.roles r where r.key in ('director','headteacher')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'rankings.waive'
from public.roles r where r.key = 'director'
on conflict do nothing;

-- future schools: extend seed_school_defaults so new grants apply there too
create or replace function app.seed_school_defaults(p_school uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.seed_school_roles(p_school);

  insert into public.school_settings (school_id) values (p_school)
    on conflict (school_id) do nothing;

  insert into public.feature_flags (school_id, key, enabled) values
    (p_school, 'academics', true),
    (p_school, 'finance', true),
    (p_school, 'store', false),
    (p_school, 'admissions', false),
    (p_school, 'hr', false),
    (p_school, 'welfare', false)
  on conflict (school_id, key) do nothing;

  -- permissions added after 0002: keep the seeded role matrix in sync
  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    ('director','moderation.signoff'),('director','rankings.waive'),
    ('headteacher','moderation.signoff')
  ) as g(role_key, permission_key) on r.school_id = p_school and r.key = g.role_key
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- HR: staff employment profiles
-- ---------------------------------------------------------------------------
create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  employee_no text,
  department text not null default '',
  job_title text not null default '',
  contract_end date,
  monthly_salary_pesewas bigint not null default 0 check (monthly_salary_pesewas >= 0),
  hired_on date,
  status text not null default 'active'
    check (status in ('active','on_leave','suspended','terminated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, membership_id),
  unique (school_id, id),
  foreign key (school_id, membership_id)
    references public.school_memberships (school_id, id)
);
create index staff_profiles_school on public.staff_profiles (school_id, status);

alter table public.staff_profiles enable row level security;

create policy staff_profiles_select on public.staff_profiles for select to authenticated
  using (app.has_permission(school_id,'staff.view')
      or app.has_permission(school_id,'payroll.view')
      or app.has_permission(school_id,'staff.manage')
      or exists (select 1 from school_memberships m
        where m.school_id = staff_profiles.school_id
          and m.id = staff_profiles.membership_id
          and m.user_id = (select auth.uid())));
-- writes only via upsert_staff_profile RPC

create trigger staff_profiles_touch before update on public.staff_profiles
  for each row execute function app.touch_updated_at();
create trigger staff_profiles_audit after insert or update or delete on public.staff_profiles
  for each row execute function app.audit_row();

create or replace function public.upsert_staff_profile(
  p_membership uuid,
  p_department text default '',
  p_job_title text default '',
  p_contract_end date default null,
  p_monthly_salary_pesewas bigint default 0,
  p_employee_no text default null,
  p_hired_on date default null,
  p_status text default 'active'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_id uuid;
begin
  select school_id into v_school
  from school_memberships where id = p_membership and status = 'active';
  if v_school is null then raise exception 'membership not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'staff.manage') then
    raise exception 'missing permission: staff.manage' using errcode = '42501';
  end if;
  if p_status not in ('active','on_leave','suspended','terminated') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  if p_monthly_salary_pesewas < 0 then
    raise exception 'salary cannot be negative' using errcode = '22023';
  end if;

  insert into staff_profiles
    (school_id, membership_id, employee_no, department, job_title,
     contract_end, monthly_salary_pesewas, hired_on, status)
  values (v_school, p_membership, p_employee_no, p_department, p_job_title,
          p_contract_end, p_monthly_salary_pesewas, p_hired_on, p_status)
  on conflict (school_id, membership_id) do update
    set employee_no = excluded.employee_no,
        department = excluded.department,
        job_title = excluded.job_title,
        contract_end = excluded.contract_end,
        monthly_salary_pesewas = excluded.monthly_salary_pesewas,
        hired_on = excluded.hired_on,
        status = excluded.status
  returning id into v_id;

  perform app.audit_event(v_school, 'staff_profile.upserted', 'staff_profiles',
    v_id::text, null, null);
  return v_id;
end $$;

revoke execute on function public.upsert_staff_profile(uuid, text, text, date, bigint, text, date, text)
  from public, anon;
grant execute on function public.upsert_staff_profile(uuid, text, text, date, bigint, text, date, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- HR: staff appraisals (one row per review cycle per member)
-- ---------------------------------------------------------------------------
create table public.staff_appraisals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  cycle text not null,
  status text not null default 'pending'
    check (status in ('pending','in_review','completed','overdue')),
  due_on date,
  completed_at timestamptz,
  rating numeric(4,2) check (rating is null or (rating >= 0 and rating <= 5)),
  notes text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, membership_id, cycle),
  unique (school_id, id),
  foreign key (school_id, membership_id)
    references public.school_memberships (school_id, id)
);
create index staff_appraisals_school on public.staff_appraisals (school_id, status);

alter table public.staff_appraisals enable row level security;

create policy appraisals_select on public.staff_appraisals for select to authenticated
  using (app.has_permission(school_id,'staff.view')
      or app.has_permission(school_id,'appraisal.manage')
      or app.has_permission(school_id,'payroll.view'));
-- writes via future HR RPCs / direct insert for appraisal.manage holders
create policy appraisals_insert on public.staff_appraisals for insert to authenticated
  with check (app.has_permission(school_id,'appraisal.manage'));
create policy appraisals_update on public.staff_appraisals for update to authenticated
  using (app.has_permission(school_id,'appraisal.manage'))
  with check (app.has_permission(school_id,'appraisal.manage'));

create trigger staff_appraisals_touch before update on public.staff_appraisals
  for each row execute function app.touch_updated_at();
create trigger staff_appraisals_audit after insert or update or delete on public.staff_appraisals
  for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- HR: payroll runs (snapshot of approved salaries for a period)
-- ---------------------------------------------------------------------------
create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  period_year int not null,
  period_month int not null check (period_month between 1 and 12),
  status text not null default 'approved'
    check (status in ('draft','approved','paid','cancelled')),
  headcount int not null default 0,
  total_pesewas bigint not null default 0 check (total_pesewas >= 0),
  run_by uuid not null default auth.uid(),
  notes text,
  created_at timestamptz not null default now(),
  unique (school_id, period_year, period_month),
  unique (school_id, id)
);

alter table public.payroll_runs enable row level security;

create policy payroll_runs_select on public.payroll_runs for select to authenticated
  using (app.has_permission(school_id,'payroll.view')
      or app.has_permission(school_id,'staff.view')
      or app.has_permission(school_id,'dashboard.finance'));
-- writes only via run_payroll RPC

create trigger payroll_runs_audit after insert or update or delete on public.payroll_runs
  for each row execute function app.audit_row();

create or replace function public.run_payroll(
  p_year int, p_month int, p_notes text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_total bigint; v_count int; v_id uuid;
begin
  -- resolve school from the caller's active memberships (single-school UX)
  select m.school_id into v_school
  from school_memberships m
  where m.user_id = (select auth.uid()) and m.status = 'active'
    and app.has_permission(m.school_id, 'payroll.run')
  order by m.created_at limit 1;
  if v_school is null then
    raise exception 'missing permission: payroll.run' using errcode = '42501';
  end if;
  if p_month < 1 or p_month > 12 then
    raise exception 'invalid month' using errcode = '22023';
  end if;

  select coalesce(sum(sp.monthly_salary_pesewas),0), count(*)
    into v_total, v_count
  from staff_profiles sp
  join school_memberships m on m.school_id = sp.school_id and m.id = sp.membership_id
  where sp.school_id = v_school and sp.status = 'active' and m.status = 'active';

  insert into payroll_runs
    (school_id, period_year, period_month, status, headcount, total_pesewas, notes)
  values (v_school, p_year, p_month, 'approved', v_count, v_total, p_notes)
  on conflict (school_id, period_year, period_month) do update
    set total_pesewas = excluded.total_pesewas,
        headcount = excluded.headcount,
        status = 'approved',
        notes = excluded.notes
  returning id into v_id;

  perform app.audit_event(v_school, 'payroll.run', 'payroll_runs',
    v_id::text, null,
    jsonb_build_object('year', p_year, 'month', p_month,
                       'total_pesewas', v_total, 'headcount', v_count));
  return v_id;
end $$;

revoke execute on function public.run_payroll(int, int, text) from public, anon;
grant execute on function public.run_payroll(int, int, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Staff overview read model (Operations > Staff Overview table)
-- ---------------------------------------------------------------------------
create or replace function public.staff_overview(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'staff.view')
     and not app.has_permission(p_school, 'payroll.view')
     and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission: staff.view' using errcode = '42501';
  end if;

  with members as (
    select m.id as membership_id, m.user_id, m.status as membership_status,
           p.full_name
    from school_memberships m
    join profiles p on p.id = m.user_id
    where m.school_id = p_school and m.status = 'active'
  ),
  roles_agg as (
    select mr.membership_id,
           string_agg(r.name, ', ' order by r.name) as role_names
    from membership_roles mr
    join roles r on r.school_id = mr.school_id and r.id = mr.role_id
    group by mr.membership_id
  ),
  latest_appraisal as (
    select distinct on (a.membership_id)
           a.membership_id, a.status as appraisal_status, a.due_on, a.cycle
    from staff_appraisals a
    where a.school_id = p_school
    order by a.membership_id, a.cycle desc
  ),
  on_leave as (
    select distinct l.membership_id
    from leave_requests l
    where l.school_id = p_school and l.status = 'approved'
      and l.starts_on <= current_date and l.ends_on >= current_date
  )
  select coalesce(jsonb_agg(row_to_json(r)::jsonb
      order by r.full_name), '[]'::jsonb)
  into v
  from (
    select
      mb.membership_id,
      mb.full_name,
      coalesce(ra.role_names, 'Staff') as role_names,
      coalesce(sp.department, '') as department,
      coalesce(sp.job_title, '') as job_title,
      sp.contract_end,
      (sp.contract_end is not null
        and sp.contract_end <= current_date + 30
        and sp.contract_end >= current_date) as contract_expiring_soon,
      coalesce(sp.monthly_salary_pesewas, 0) as monthly_salary_pesewas,
      coalesce(la.appraisal_status, 'pending') as appraisal_status,
      la.due_on as appraisal_due_on,
      la.cycle as appraisal_cycle,
      (ol.membership_id is not null) as on_leave_today,
      (coalesce(sp.status,'active') = 'active') as active
    from members mb
    left join roles_agg ra on ra.membership_id = mb.membership_id
    left join staff_profiles sp on sp.school_id = p_school
      and sp.membership_id = mb.membership_id
    left join latest_appraisal la on la.membership_id = mb.membership_id
    left join on_leave ol on ol.membership_id = mb.membership_id
  ) r;

  return v;
end $$;

revoke execute on function public.staff_overview(uuid) from public, anon;
grant execute on function public.staff_overview(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Academic programs + per-term exam moderation reviews
-- ---------------------------------------------------------------------------
create table public.academic_programs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  code text not null,
  division_name text not null,
  department_head text not null default '',
  category text not null default 'Humanities',
  created_at timestamptz not null default now(),
  unique (school_id, code),
  unique (school_id, id)
);

create table public.academic_program_reviews (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  program_id uuid not null,
  term_id uuid not null,
  syllabus_coverage_pct numeric(5,2) not null default 0
    check (syllabus_coverage_pct between 0 and 100),
  moderation_target_pct numeric(5,2) not null default 100
    check (moderation_target_pct between 0 and 100),
  pass_benchmark_pct numeric(5,2) not null default 50
    check (pass_benchmark_pct between 0 and 100),
  grant_allocation_pesewas bigint not null default 0 check (grant_allocation_pesewas >= 0),
  status text not null default 'pending'
    check (status in ('pending','verified','follow_up')),
  notes text,
  signed_off_by uuid,
  signed_off_at timestamptz,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, program_id, term_id),
  unique (school_id, id),
  foreign key (school_id, program_id)
    references public.academic_programs (school_id, id),
  foreign key (school_id, term_id)
    references public.terms (school_id, id)
);
create index program_reviews_school on public.academic_program_reviews (school_id, term_id);

alter table public.academic_programs enable row level security;
alter table public.academic_program_reviews enable row level security;

create policy programs_select on public.academic_programs for select to authenticated
  using (app.has_permission(school_id,'dashboard.academic')
      or app.has_permission(school_id,'dashboard.leadership')
      or app.has_permission(school_id,'subjects.manage'));
create policy programs_insert on public.academic_programs for insert to authenticated
  with check (app.has_permission(school_id,'subjects.manage'));
create policy programs_update on public.academic_programs for update to authenticated
  using (app.has_permission(school_id,'subjects.manage'))
  with check (app.has_permission(school_id,'subjects.manage'));

create policy reviews_select on public.academic_program_reviews for select to authenticated
  using (app.has_permission(school_id,'dashboard.academic')
      or app.has_permission(school_id,'dashboard.leadership')
      or app.has_permission(school_id,'subjects.manage'));
create policy reviews_insert on public.academic_program_reviews for insert to authenticated
  with check (app.has_permission(school_id,'subjects.manage'));
create policy reviews_update on public.academic_program_reviews for update to authenticated
  using (app.has_permission(school_id,'subjects.manage')
      or app.has_permission(school_id,'moderation.signoff'))
  with check (app.has_permission(school_id,'subjects.manage')
      or app.has_permission(school_id,'moderation.signoff'));

create trigger programs_touch before update on public.academic_programs
  for each row execute function app.touch_updated_at();
create trigger reviews_touch before update on public.academic_program_reviews
  for each row execute function app.touch_updated_at();
create trigger programs_audit after insert or update or delete on public.academic_programs
  for each row execute function app.audit_row();
create trigger reviews_audit after insert or update or delete on public.academic_program_reviews
  for each row execute function app.audit_row();

create or replace function public.academic_program_overview(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.academic')
     and not app.has_permission(p_school, 'dashboard.leadership')
     and not app.has_permission(p_school, 'subjects.manage') then
    raise exception 'missing permission: dashboard.academic' using errcode = '42501';
  end if;

  with cur_term as (
    select t.id as term_id
    from terms t join academic_years y
      on y.school_id = t.school_id and y.id = t.academic_year_id
    where t.school_id = p_school and y.is_current
    order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
             t.ordinal desc limit 1
  )
  select coalesce(jsonb_agg(row_to_json(r)::jsonb order by r.code), '[]'::jsonb)
  into v
  from (
    select
      p.id as program_id,
      p.division_name,
      p.code,
      p.department_head,
      p.category,
      coalesce(rv.syllabus_coverage_pct, 0) as syllabus_coverage_pct,
      coalesce(rv.moderation_target_pct, 100) as moderation_target_pct,
      coalesce(rv.pass_benchmark_pct, 50) as pass_benchmark_pct,
      coalesce(rv.grant_allocation_pesewas, 0) as grant_allocation_pesewas,
      coalesce(rv.status, 'pending') as moderation_status,
      coalesce(rv.notes, '') as flagged_gap,
      rv.id as review_id,
      rv.term_id
    from academic_programs p
    left join cur_term ct on true
    left join academic_program_reviews rv
      on rv.school_id = p.school_id and rv.program_id = p.id
      and rv.term_id = ct.term_id
    where p.school_id = p_school
  ) r;

  return v;
end $$;

revoke execute on function public.academic_program_overview(uuid) from public, anon;
grant execute on function public.academic_program_overview(uuid) to authenticated;

create or replace function public.save_program_review(
  p_program uuid,
  p_syllabus_coverage_pct numeric,
  p_moderation_target_pct numeric default 100,
  p_pass_benchmark_pct numeric default 50,
  p_grant_allocation_pesewas bigint default 0,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_term uuid; v_id uuid;
begin
  select school_id into v_school from academic_programs where id = p_program;
  if v_school is null then raise exception 'program not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'subjects.manage') then
    raise exception 'missing permission: subjects.manage' using errcode = '42501';
  end if;

  select t.id into v_term
  from terms t join academic_years y
    on y.school_id = t.school_id and y.id = t.academic_year_id
  where t.school_id = v_school and y.is_current
  order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
           t.ordinal desc limit 1;
  if v_term is null then
    raise exception 'no current term' using errcode = 'P0001';
  end if;

  insert into academic_program_reviews
    (school_id, program_id, term_id, syllabus_coverage_pct,
     moderation_target_pct, pass_benchmark_pct, grant_allocation_pesewas, notes)
  values (v_school, p_program, v_term, p_syllabus_coverage_pct,
          p_moderation_target_pct, p_pass_benchmark_pct,
          p_grant_allocation_pesewas, p_notes)
  on conflict (school_id, program_id, term_id) do update
    set syllabus_coverage_pct = excluded.syllabus_coverage_pct,
        moderation_target_pct = excluded.moderation_target_pct,
        pass_benchmark_pct = excluded.pass_benchmark_pct,
        grant_allocation_pesewas = excluded.grant_allocation_pesewas,
        notes = excluded.notes,
        status = 'pending',
        signed_off_by = null,
        signed_off_at = null
  returning id into v_id;

  perform app.audit_event(v_school, 'program_review.saved', 'academic_program_reviews',
    v_id::text, null, null);
  return v_id;
end $$;

revoke execute on function public.save_program_review(uuid, numeric, numeric, numeric, bigint, text)
  from public, anon;
grant execute on function public.save_program_review(uuid, numeric, numeric, numeric, bigint, text)
  to authenticated;

create or replace function public.sign_off_moderation(p_review uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_school uuid;
begin
  select school_id into v_school
  from academic_program_reviews where id = p_review for update;
  if v_school is null then raise exception 'review not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'moderation.signoff') then
    raise exception 'missing permission: moderation.signoff' using errcode = '42501';
  end if;

  update academic_program_reviews
    set status = 'verified',
        signed_off_by = (select auth.uid()),
        signed_off_at = now()
    where id = p_review;
  perform app.audit_event(v_school, 'moderation.signoff', 'academic_program_reviews',
    p_review::text, null, null);
end $$;

revoke execute on function public.sign_off_moderation(uuid) from public, anon;
grant execute on function public.sign_off_moderation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Item-level delegation: record which specific approval item was delegated
-- ---------------------------------------------------------------------------
alter table public.approval_delegations
  add column if not exists item_kind text,
  add column if not exists item_id uuid,
  add column if not exists item_title text;

create or replace function public.delegate_approval_item(
  p_delegate_membership uuid,
  p_item_kind text,
  p_item_id uuid,
  p_item_title text,
  p_starts date,
  p_ends date,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_delegator uuid; v_new uuid;
begin
  select m.school_id into v_school
  from school_memberships m
  where m.id = p_delegate_membership and m.status = 'active';
  if v_school is null then raise exception 'delegate membership not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'delegations.manage') then
    raise exception 'missing permission: delegations.manage' using errcode = '42501';
  end if;
  if p_ends < p_starts then
    raise exception 'end date before start date' using errcode = '22023';
  end if;
  select m.id into v_delegator
  from school_memberships m
  where m.school_id = v_school and m.user_id = (select auth.uid()) and m.status = 'active'
  limit 1;
  if v_delegator is null then
    raise exception 'no active membership to delegate from' using errcode = '42501';
  end if;

  insert into approval_delegations
    (school_id, delegator_membership_id, delegate_membership_id,
     starts_on, ends_on, scope, reason, status,
     item_kind, item_id, item_title)
  values (v_school, v_delegator, p_delegate_membership, p_starts, p_ends,
          'Item', p_reason,
          case when p_starts <= current_date then 'active' else 'scheduled' end,
          p_item_kind, p_item_id, p_item_title)
  returning id into v_new;

  perform app.audit_event(v_school, 'delegation.item_created', 'approval_delegations',
    v_new::text, null,
    jsonb_build_object('item_kind', p_item_kind, 'item_title', p_item_title));
  return v_new;
end $$;

revoke execute on function public.delegate_approval_item(uuid, text, uuid, text, date, date, text)
  from public, anon;
grant execute on function public.delegate_approval_item(uuid, text, uuid, text, date, date, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Report-card release override (Director MFA release of a class cohort)
-- ---------------------------------------------------------------------------
create or replace function public.release_report_cards(p_class uuid) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_term uuid; v_count int := 0;
begin
  select school_id into v_school from classes where id = p_class;
  if v_school is null then raise exception 'class not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'reportcards.publish')
     and not app.has_permission(v_school, 'rankings.waive') then
    raise exception 'missing permission: reportcards.publish or rankings.waive'
      using errcode = '42501';
  end if;

  select t.id into v_term
  from terms t join academic_years y
    on y.school_id = t.school_id and y.id = t.academic_year_id
  where t.school_id = v_school and y.is_current
  order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
           t.ordinal desc limit 1;
  if v_term is null then
    raise exception 'no current term' using errcode = 'P0001';
  end if;

  -- ensure a report card exists for every enrolled student, then publish
  insert into report_cards
    (school_id, term_id, student_id, status, version, reference_code, published_at)
  select v_school, v_term, e.student_id, 'published', 1,
         'RC-' || upper(substr(replace(e.student_id::text, '-', ''), 1, 8))
           || '-' || upper(substr(replace(v_term::text, '-', ''), 1, 8)),
         now()
  from student_enrolments e
  where e.school_id = v_school and e.class_id = p_class
    and e.academic_year_id = (
      select y.id from academic_years y
      where y.school_id = v_school and y.is_current limit 1)
    and e.status = 'enrolled'
  on conflict (school_id, reference_code) do update
    set status = 'published', published_at = now(), updated_at = now();

  get diagnostics v_count = row_count;

  -- publish any pre-existing cards for the cohort that are still draft/approved
  update report_cards rc
    set status = 'published', published_at = now(), updated_at = now()
  from student_enrolments e
  where rc.school_id = v_school and rc.term_id = v_term
    and rc.student_id = e.student_id
    and e.school_id = v_school and e.class_id = p_class
    and e.status = 'enrolled'
    and rc.status in ('draft','approved');

  perform app.audit_event(v_school, 'reportcards.released', 'classes',
    p_class::text, null,
    jsonb_build_object('term_id', v_term, 'cards_touched', v_count));
  return v_count;
end $$;

revoke execute on function public.release_report_cards(uuid) from public, anon;
grant execute on function public.release_report_cards(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- class_performance: expose class_id so the portal can target release_report_cards
-- ---------------------------------------------------------------------------
create or replace function public.class_performance(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.academic')
     and not app.has_permission(p_school, 'results.view') then
    raise exception 'missing permission: dashboard.academic' using errcode = '42501';
  end if;

  with cur as (
    select y.id as year_id
    from academic_years y where y.school_id = p_school and y.is_current limit 1
  ),
  cur_term as (
    select t.id as term_id, t.ordinal
    from terms t join academic_years y
      on y.school_id = t.school_id and y.id = t.academic_year_id
    where t.school_id = p_school and y.is_current
    order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
             t.ordinal desc limit 1
  ),
  prev_term as (
    select t.id as term_id
    from terms t
    where t.school_id = p_school
      and t.academic_year_id = (select year_id from cur)
      and t.ordinal < (select ordinal from cur_term)
    order by t.ordinal desc limit 1
  ),
  enrolled as (
    select e.class_id, count(*) as n
    from student_enrolments e, cur
    where e.school_id = p_school and e.academic_year_id = cur.year_id
      and e.status = 'enrolled'
    group by e.class_id
  ),
  means as (
    select tr.class_id,
           avg(tr.average) filter (where tr.term_id = (select term_id from cur_term)) as mean_now,
           avg(tr.average) filter (where tr.term_id = (select term_id from prev_term)) as mean_prev
    from term_results tr
    where tr.school_id = p_school and tr.superseded_at is null
    group by tr.class_id
  ),
  att as (
    select e.class_id,
           round(100.0 * count(*) filter (where ar.status in ('present','late'))
                 / nullif(count(*),0), 1) as rate
    from attendance_records ar
    join student_enrolments e on e.school_id = ar.school_id
      and e.student_id = ar.student_id and e.academic_year_id = (select year_id from cur)
      and e.status = 'enrolled'
    where ar.school_id = p_school
      and ar.date >= (select starts_on from terms where id = (select term_id from cur_term))
      and ar.date <= (select ends_on from terms where id = (select term_id from cur_term))
    group by e.class_id
  ),
  sheets as (
    select cs.class_id, subj.name as subject,
           max(ms.status) as sheet_status,
           count(ms.id) as sheets
    from class_subjects cs
    join subjects subj on subj.school_id = cs.school_id and subj.id = cs.subject_id
    left join mark_sheets ms on ms.school_id = cs.school_id
      and ms.class_subject_id = cs.id and ms.term_id = (select term_id from cur_term)
    where cs.school_id = p_school
      and cs.academic_year_id = (select year_id from cur)
    group by cs.class_id, subj.name
  ),
  missing as (
    select class_id, jsonb_agg(subject order by subject) as subjects
    from sheets
    where sheet_status is null or sheet_status in ('draft','returned')
    group by class_id
  ),
  pub as (
    select e.class_id,
           count(*) filter (where rc.status = 'published') as published,
           count(distinct e.student_id) as total
    from cur
    join student_enrolments e on e.academic_year_id = cur.year_id
    left join report_cards rc on rc.school_id = e.school_id
      and rc.student_id = e.student_id and rc.term_id = (select term_id from cur_term)
      and rc.status = 'published'
    where e.school_id = p_school and e.status = 'enrolled'
    group by e.class_id
  ),
  arrears as (
    select e.class_id, coalesce(sum(greatest(v.billed_pesewas - v.paid_pesewas, 0)),0) as amt
    from student_bill_balance v
    join student_enrolments e on e.school_id = v.school_id
      and e.student_id = v.student_id and e.academic_year_id = (select year_id from cur)
      and e.status = 'enrolled'
    where v.school_id = p_school
    group by e.class_id
  )
  select coalesce(jsonb_agg(row_to_json(r)::jsonb
      order by r.mean_score desc nulls last, r.class_name), '[]'::jsonb)
  into v
  from (
    select o.*,
           rank() over (order by o.mean_score desc nulls last) as rank
    from (
    select
      c.name || case when c.stream <> '' then ' — ' || c.stream else '' end as class_name,
      c.id as class_id,
      coalesce((
        select p.full_name
        from teaching_assignments ta
        join school_memberships m on m.school_id = ta.school_id and m.id = ta.membership_id
        join profiles p on p.id = m.user_id
        where ta.school_id = c.school_id and ta.class_id = c.id
          and ta.is_class_teacher and ta.academic_year_id = (select year_id from cur)
        limit 1
      ), 'Unassigned') as grade_lead,
      coalesce(en.n, 0) as students,
      coalesce(round(mn.mean_now::numeric, 1), 0) as mean_score,
      coalesce(round(mn.mean_prev::numeric, 1), 0) as prev_term_score,
      round(coalesce(att.rate, 0), 1) as attendance_rate,
      coalesce(ar.amt, 0) as arrears_amount_pesewas,
      coalesce(mg.subjects, '[]'::jsonb) as missing_subjects,
      case
        when coalesce(pub.total,0) > 0 and pub.published >= pub.total then 'Published'
        when mg.class_id is not null then 'Missing Marks'
        else 'Ready for Release'
      end as report_status
    from classes c
    left join enrolled en on en.class_id = c.id
    left join means mn on mn.class_id = c.id
    left join att on att.class_id = c.id
    left join missing mg on mg.class_id = c.id
    left join pub on pub.class_id = c.id
    left join arrears ar on ar.class_id = c.id
    where c.school_id = p_school
    ) o
  ) r;

  return v;
end $$;

revoke execute on function public.class_performance(uuid) from public, anon;
grant execute on function public.class_performance(uuid) to authenticated;
