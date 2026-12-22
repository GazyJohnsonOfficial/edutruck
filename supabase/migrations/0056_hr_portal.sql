-- 0056_hr_portal.sql
-- Phase 8: Complete Staff Profiles, Documents, Payroll Runs & Immutable Lines,
-- Released Payslips, Leave Types/Balances/Overlap Enforcement, Staff Attendance,
-- Appraisals, Training Records & Self-Service Requests Portal.

begin;

-- ---------------------------------------------------------------------------
-- 1. Permissions & HR Role Grants
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive) values
  ('dashboard.hr', 'analytics', 'HR and staff operations dashboard', false)
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'dashboard.hr', 'staff.view', 'staff.manage', 'payroll.view', 'payroll.run',
  'leave.approve', 'appraisal.manage', 'training.manage', 'reports.export',
  'self.profile', 'self.leave', 'self.payslips'
]) as k
where r.key = 'hr' or r.name = 'HR'
on conflict (role_id, permission_key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'dashboard.hr'
from public.roles r
where r.key = 'director' or r.name = 'Director'
on conflict (role_id, permission_key) do nothing;

-- Keep app.seed_school_roles aligned for future schools (adds dashboard.hr)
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
    (p_school, 'hr', true),
    (p_school, 'welfare', false)
  on conflict (school_id, key) do nothing;

  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    ('director','moderation.signoff'),('director','rankings.waive'),('director','dashboard.hr'),
    ('headteacher','moderation.signoff'),
    ('hr','dashboard.hr')
  ) as g(role_key, permission_key) on r.school_id = p_school and r.key = g.role_key
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Extend Staff Profiles & Add Phase 8 Tables
-- ---------------------------------------------------------------------------
alter table public.staff_profiles
  add column if not exists contract_type text not null default 'permanent'
    check (contract_type in ('permanent','contract','part_time','national_service')),
  add column if not exists qualifications text not null default '',
  add column if not exists emergency_contact_name text not null default '',
  add column if not exists emergency_contact_phone text not null default '',
  add column if not exists bank_name text not null default '',
  add column if not exists bank_account_masked text not null default '',
  add column if not exists ssnit_no text not null default '',
  add column if not exists tin_no text not null default '',
  add column if not exists basic_pay_pesewas bigint not null default 0 check (basic_pay_pesewas >= 0),
  add column if not exists allowances_pesewas bigint not null default 0 check (allowances_pesewas >= 0),
  add column if not exists deductions_pesewas bigint not null default 0 check (deductions_pesewas >= 0);

create table public.staff_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  doc_type text not null check (doc_type in ('contract','qualification','id_card','tax_ssnit','medical','other')),
  title text not null,
  file_path text not null default '',
  expires_on date,
  uploaded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id)
);
create index staff_documents_school on public.staff_documents (school_id, membership_id);

create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  code text not null,
  name text not null,
  annual_days int not null default 15 check (annual_days >= 0),
  allow_negative boolean not null default false,
  requires_handover boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_id, code),
  unique (school_id, id)
);

create table public.leave_entitlements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  leave_type_id uuid not null,
  year int not null,
  allocated_days numeric(5,1) not null default 0 check (allocated_days >= 0),
  used_days numeric(5,1) not null default 0 check (used_days >= 0),
  created_at timestamptz not null default now(),
  unique (school_id, membership_id, leave_type_id, year),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id),
  foreign key (school_id, leave_type_id) references public.leave_types (school_id, id)
);

alter table public.leave_requests
  add column if not exists leave_type_id uuid,
  add column if not exists days_count numeric(5,1) not null default 1,
  add column if not exists handover_note text;

create table public.public_holidays (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  holiday_date date not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (school_id, holiday_date)
);

create table public.payroll_settings (
  school_id uuid primary key references public.schools (id),
  ssnit_employee_pct numeric(5,2) not null default 5.50,
  ssnit_employer_pct numeric(5,2) not null default 13.00,
  paye_standard_pct numeric(5,2) not null default 10.00,
  tier3_pct numeric(5,2) not null default 0.00,
  attendance_deduction_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.payroll_lines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payroll_run_id uuid not null,
  membership_id uuid not null,
  basic_pesewas bigint not null default 0,
  allowances_pesewas bigint not null default 0,
  gross_pesewas bigint not null default 0,
  statutory_deductions_pesewas bigint not null default 0,
  other_deductions_pesewas bigint not null default 0,
  net_pesewas bigint not null default 0,
  is_adjustment boolean not null default false,
  adjustment_note text,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, payroll_run_id) references public.payroll_runs (school_id, id),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id)
);
create index payroll_lines_run on public.payroll_lines (school_id, payroll_run_id);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payroll_run_id uuid not null,
  payroll_line_id uuid not null,
  membership_id uuid not null,
  payslip_no text not null,
  released_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (school_id, payslip_no),
  unique (payroll_line_id),
  foreign key (school_id, payroll_run_id) references public.payroll_runs (school_id, id),
  foreign key (school_id, payroll_line_id) references public.payroll_lines (school_id, id),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id)
);

create table public.training_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  title text not null,
  provider text not null default '',
  completed_on date,
  hours numeric(5,1) not null default 0,
  certificate_ref text not null default '',
  status text not null default 'completed' check (status in ('planned','in_progress','completed')),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id)
);

create table public.staff_detail_change_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  field_name text not null,
  requested_value text not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id)
);

-- Seed default leave types & payroll settings for existing schools
insert into public.leave_types (school_id, code, name, annual_days, allow_negative, requires_handover)
select s.id, t.code, t.name, t.days, false, true
from public.schools s
cross join (values
  ('ANNUAL', 'Annual Leave', 21),
  ('SICK', 'Sick Leave', 14),
  ('MATERNITY', 'Maternity / Paternity Leave', 84),
  ('STUDY', 'Study / Exam Leave', 10),
  ('COMPASSIONATE', 'Compassionate Leave', 5)
) as t(code, name, days)
on conflict (school_id, code) do nothing;

insert into public.payroll_settings (school_id)
select id from public.schools
on conflict (school_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Phase 8 Immutability & Payslip Guards + RLS
-- ---------------------------------------------------------------------------
create or replace function app.payroll_lines_immutable_guard() returns trigger
language plpgsql as $$
declare v_status text;
begin
  select status into v_status from public.payroll_runs where id = old.payroll_run_id;
  if v_status in ('approved','paid') then
    raise exception 'approved payroll lines are immutable; record an adjustment entry instead' using errcode = '42501';
  end if;
  return old;
end $$;

create trigger payroll_lines_immutable before update or delete on public.payroll_lines
  for each row execute function app.payroll_lines_immutable_guard();

do $$
declare t text;
begin
  foreach t in array array[
    'staff_documents','leave_types','leave_entitlements','public_holidays',
    'payroll_settings','payroll_lines','payslips','training_records','staff_detail_change_requests'
  ] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy staff_documents_select on public.staff_documents for select to authenticated
  using (app.has_permission(school_id,'staff.view') or app.has_permission(school_id,'dashboard.hr')
    or exists (select 1 from public.school_memberships m where m.id = staff_documents.membership_id and m.user_id = (select auth.uid())));

create policy leave_types_select on public.leave_types for select to authenticated using (app.is_member(school_id));
create policy leave_ent_select on public.leave_entitlements for select to authenticated
  using (app.has_permission(school_id,'leave.approve') or app.has_permission(school_id,'dashboard.hr')
    or exists (select 1 from public.school_memberships m where m.id = leave_entitlements.membership_id and m.user_id = (select auth.uid())));
create policy holidays_select on public.public_holidays for select to authenticated using (app.is_member(school_id));
create policy payroll_settings_select on public.payroll_settings for select to authenticated
  using (app.has_permission(school_id,'payroll.view') or app.has_permission(school_id,'dashboard.hr'));
create policy payroll_lines_select on public.payroll_lines for select to authenticated
  using (app.has_permission(school_id,'payroll.view') or app.has_permission(school_id,'dashboard.finance'));
create policy payslips_select on public.payslips for select to authenticated
  using (
    exists (select 1 from public.payroll_runs pr where pr.id = payslips.payroll_run_id and pr.status in ('approved','paid'))
    and (
      app.has_permission(school_id,'payroll.view')
      or exists (select 1 from public.school_memberships m where m.id = payslips.membership_id and m.user_id = (select auth.uid()))
    )
  );
create policy training_select on public.training_records for select to authenticated
  using (app.has_permission(school_id,'training.manage') or app.has_permission(school_id,'dashboard.hr')
    or exists (select 1 from public.school_memberships m where m.id = training_records.membership_id and m.user_id = (select auth.uid())));
create policy detail_chg_select on public.staff_detail_change_requests for select to authenticated
  using (app.has_permission(school_id,'staff.manage') or app.has_permission(school_id,'dashboard.hr')
    or exists (select 1 from public.school_memberships m where m.id = staff_detail_change_requests.membership_id and m.user_id = (select auth.uid())));

-- Audit triggers
create trigger staff_documents_audit after insert or update or delete on public.staff_documents for each row execute function app.audit_row();
create trigger payroll_lines_audit after insert or update or delete on public.payroll_lines for each row execute function app.audit_row();
create trigger payslips_audit after insert or update or delete on public.payslips for each row execute function app.audit_row();
create trigger training_records_audit after insert or update or delete on public.training_records for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- 4. Main HR Workspace Feed RPC
-- ---------------------------------------------------------------------------
create or replace function public.hr_workspace_feed(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_aal text := coalesce((select auth.jwt() ->> 'aal'), 'aal1');
  v_school record;
  v_profile record;
  v_membership_id uuid;
  v_mfa_enabled boolean := false;
  v_can_comp boolean := app.has_permission(p_school, 'payroll.view');
  v_ps record;
begin
  if not app.has_permission(p_school, 'dashboard.hr')
     and not app.has_permission(p_school, 'staff.view')
     and not app.has_permission(p_school, 'payroll.view') then
    raise exception 'missing permission: dashboard.hr' using errcode = '42501';
  end if;

  select id, name into v_school from public.schools where id = p_school;
  if v_school.id is null then raise exception 'school not found' using errcode = 'P0002'; end if;

  select id, full_name, email, phone_e164 as phone into v_profile from public.profiles where id = v_uid;
  select id into v_membership_id from public.school_memberships where school_id = p_school and user_id = v_uid and status = 'active' limit 1;
  select exists (select 1 from auth.mfa_factors f where f.user_id = v_uid) into v_mfa_enabled;
  select * into v_ps from public.payroll_settings where school_id = p_school;

  return (
    with
    staff_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'membershipId', sm.id,
        'userId', sm.user_id,
        'fullName', coalesce(nullif(pr.full_name, ''), pr.email, 'Staff Member'),
        'email', coalesce(pr.email, ''),
        'phone', coalesce(pr.phone_e164, ''),
        'roleNames', coalesce((
          select string_agg(r.name, ', ' order by r.name)
          from public.membership_roles mr
          join public.roles r on r.id = mr.role_id and r.school_id = mr.school_id
          where mr.membership_id = sm.id and mr.school_id = sm.school_id
        ), 'Staff'),
        'employeeNo', coalesce(sp.employee_no, ''),
        'department', coalesce(sp.department, ''),
        'jobTitle', coalesce(sp.job_title, ''),
        'contractType', coalesce(sp.contract_type, 'permanent'),
        'contractEnd', sp.contract_end,
        'hiredOn', sp.hired_on,
        'status', coalesce(sp.status, 'active'),
        'qualifications', coalesce(sp.qualifications, ''),
        'emergencyContactName', coalesce(sp.emergency_contact_name, ''),
        'emergencyContactPhone', coalesce(sp.emergency_contact_phone, ''),
        'bankName', case when v_can_comp then coalesce(sp.bank_name, '') else '' end,
        'bankAccountMasked', case when v_can_comp then coalesce(sp.bank_account_masked, '') else '' end,
        'ssnitNo', case when v_can_comp then coalesce(sp.ssnit_no, '') else '' end,
        'tinNo', case when v_can_comp then coalesce(sp.tin_no, '') else '' end,
        'basicPayPesewas', case when v_can_comp then coalesce(sp.basic_pay_pesewas, sp.monthly_salary_pesewas, 0) else 0 end,
        'allowancesPesewas', case when v_can_comp then coalesce(sp.allowances_pesewas, 0) else 0 end,
        'deductionsPesewas', case when v_can_comp then coalesce(sp.deductions_pesewas, 0) else 0 end,
        'monthlySalaryPesewas', case when v_can_comp then coalesce(sp.monthly_salary_pesewas, 0) else 0 end
      ) order by pr.full_name), '[]'::jsonb) as items
      from public.school_memberships sm
      join public.profiles pr on pr.id = sm.user_id
      left join public.staff_profiles sp on sp.membership_id = sm.id and sp.school_id = sm.school_id
      where sm.school_id = p_school and sm.status = 'active'
    ),
    docs_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id,
        'membershipId', d.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'docType', d.doc_type,
        'title', d.title,
        'filePath', d.file_path,
        'expiresOn', d.expires_on,
        'createdAt', d.created_at
      ) order by d.created_at desc), '[]'::jsonb) as items
      from public.staff_documents d
      join public.school_memberships sm on sm.id = d.membership_id
      join public.profiles pr on pr.id = sm.user_id
      where d.school_id = p_school
    ),
    leave_types_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', lt.id,
        'code', lt.code,
        'name', lt.name,
        'annualDays', lt.annual_days,
        'allowNegative', lt.allow_negative,
        'requiresHandover', lt.requires_handover
      ) order by lt.name), '[]'::jsonb) as items
      from public.leave_types lt
      where lt.school_id = p_school
    ),
    entitlements_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', le.id,
        'membershipId', le.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'leaveTypeId', le.leave_type_id,
        'leaveTypeName', lt.name,
        'year', le.year,
        'allocatedDays', le.allocated_days,
        'usedDays', le.used_days,
        'remainingDays', greatest(le.allocated_days - le.used_days, 0)
      ) order by pr.full_name, lt.name), '[]'::jsonb) as items
      from public.leave_entitlements le
      join public.school_memberships sm on sm.id = le.membership_id
      join public.profiles pr on pr.id = sm.user_id
      join public.leave_types lt on lt.id = le.leave_type_id
      where le.school_id = p_school
    ),
    leave_req_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', lr.id,
        'membershipId', lr.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'leaveTypeId', lr.leave_type_id,
        'leaveTypeName', coalesce(lt.name, 'General Leave'),
        'startsOn', lr.starts_on,
        'endsOn', lr.ends_on,
        'daysCount', lr.days_count,
        'reason', lr.reason,
        'handoverNote', lr.handover_note,
        'status', lr.status,
        'decisionNote', lr.decision_note,
        'isOwnRequest', lr.requested_by = v_uid,
        'createdAt', lr.created_at
      ) order by lr.created_at desc), '[]'::jsonb) as items
      from public.leave_requests lr
      join public.school_memberships sm on sm.id = lr.membership_id
      join public.profiles pr on pr.id = sm.user_id
      left join public.leave_types lt on lt.id = lr.leave_type_id
      where lr.school_id = p_school
    ),
    holidays_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', h.id,
        'holidayDate', h.holiday_date,
        'name', h.name
      ) order by h.holiday_date), '[]'::jsonb) as items
      from public.public_holidays h
      where h.school_id = p_school
    ),
    att_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', sa.id,
        'membershipId', sa.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'date', sa.date,
        'status', sa.status,
        'arrivalTime', sa.arrival_time,
        'coverNote', sa.cover_note
      ) order by sa.date desc, pr.full_name), '[]'::jsonb) as items
      from public.staff_attendance_records sa
      join public.school_memberships sm on sm.id = sa.membership_id
      join public.profiles pr on pr.id = sm.user_id
      where sa.school_id = p_school
    ),
    appraisals_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', ap.id,
        'membershipId', ap.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'cycle', ap.cycle,
        'status', ap.status,
        'dueOn', ap.due_on,
        'rating', ap.rating,
        'notes', ap.notes,
        'completedAt', ap.completed_at
      ) order by ap.cycle desc, pr.full_name), '[]'::jsonb) as items
      from public.staff_appraisals ap
      join public.school_memberships sm on sm.id = ap.membership_id
      join public.profiles pr on pr.id = sm.user_id
      where ap.school_id = p_school
    ),
    training_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', tr.id,
        'membershipId', tr.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'title', tr.title,
        'provider', tr.provider,
        'completedOn', tr.completed_on,
        'hours', tr.hours,
        'certificateRef', tr.certificate_ref,
        'status', tr.status,
        'notes', tr.notes
      ) order by tr.created_at desc), '[]'::jsonb) as items
      from public.training_records tr
      join public.school_memberships sm on sm.id = tr.membership_id
      join public.profiles pr on pr.id = sm.user_id
      where tr.school_id = p_school
    ),
    payroll_runs_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', prun.id,
        'periodYear', prun.period_year,
        'periodMonth', prun.period_month,
        'status', prun.status,
        'headcount', prun.headcount,
        'totalPesewas', case when v_can_comp then prun.total_pesewas else 0 end,
        'notes', prun.notes,
        'createdAt', prun.created_at,
        'includesCaller', exists (
          select 1 from public.payroll_lines pl where pl.payroll_run_id = prun.id and pl.membership_id = v_membership_id
        ),
        'payslipsReleasedCount', (select count(*) from public.payslips ps where ps.payroll_run_id = prun.id),
        'lines', case when v_can_comp then coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', pl.id,
            'membershipId', pl.membership_id,
            'staffName', coalesce(prf.full_name, 'Staff'),
            'basicPesewas', pl.basic_pesewas,
            'allowancesPesewas', pl.allowances_pesewas,
            'grossPesewas', pl.gross_pesewas,
            'statutoryDeductionsPesewas', pl.statutory_deductions_pesewas,
            'otherDeductionsPesewas', pl.other_deductions_pesewas,
            'netPesewas', pl.net_pesewas,
            'isAdjustment', pl.is_adjustment,
            'adjustmentNote', pl.adjustment_note
          ) order by prf.full_name, pl.created_at)
          from public.payroll_lines pl
          join public.school_memberships sm2 on sm2.id = pl.membership_id
          join public.profiles prf on prf.id = sm2.user_id
          where pl.payroll_run_id = prun.id
        ), '[]'::jsonb) else '[]'::jsonb end
      ) order by prun.period_year desc, prun.period_month desc), '[]'::jsonb) as items
      from public.payroll_runs prun
      where prun.school_id = p_school
    ),
    payslips_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', ps.id,
        'payslipNo', ps.payslip_no,
        'payrollRunId', ps.payroll_run_id,
        'membershipId', ps.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'periodYear', prun.period_year,
        'periodMonth', prun.period_month,
        'grossPesewas', case when v_can_comp or ps.membership_id = v_membership_id then pl.gross_pesewas else 0 end,
        'netPesewas', case when v_can_comp or ps.membership_id = v_membership_id then pl.net_pesewas else 0 end,
        'releasedAt', ps.released_at
      ) order by ps.released_at desc), '[]'::jsonb) as items
      from public.payslips ps
      join public.payroll_runs prun on prun.id = ps.payroll_run_id and prun.status in ('approved','paid')
      join public.payroll_lines pl on pl.id = ps.payroll_line_id
      join public.school_memberships sm on sm.id = ps.membership_id
      join public.profiles pr on pr.id = sm.user_id
      where ps.school_id = p_school
        and (v_can_comp or ps.membership_id = v_membership_id)
    ),
    changes_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', dc.id,
        'membershipId', dc.membership_id,
        'staffName', coalesce(pr.full_name, 'Staff'),
        'fieldName', dc.field_name,
        'requestedValue', dc.requested_value,
        'reason', dc.reason,
        'status', dc.status,
        'createdAt', dc.created_at
      ) order by dc.created_at desc), '[]'::jsonb) as items
      from public.staff_detail_change_requests dc
      join public.school_memberships sm on sm.id = dc.membership_id
      join public.profiles pr on pr.id = sm.user_id
      where dc.school_id = p_school
    ),
    audit_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', al.id,
        'at', al.at,
        'action', al.action,
        'tableName', al.table_name,
        'actorName', coalesce(pr.full_name, 'System')
      ) order by al.at desc), '[]'::jsonb) as items
      from (
        select * from public.audit_log a
        where a.school_id = p_school
          and a.table_name in ('staff_profiles','staff_documents','leave_requests','payroll_runs','payroll_lines','payslips','staff_appraisals','training_records')
        order by a.at desc limit 50
      ) al
      left join public.profiles pr on pr.id = al.actor_id
    )
    select jsonb_build_object(
      'school', jsonb_build_object('id', v_school.id, 'name', v_school.name),
      'profile', jsonb_build_object(
        'userId', v_profile.id,
        'membershipId', v_membership_id,
        'fullName', coalesce(v_profile.full_name, 'HR Manager'),
        'email', coalesce(v_profile.email, ''),
        'phone', coalesce(v_profile.phone, ''),
        'aal', v_aal,
        'mfaEnabled', v_mfa_enabled,
        'compensationUnlocked', v_can_comp
      ),
      'payrollSettings', jsonb_build_object(
        'ssnitEmployeePct', coalesce(v_ps.ssnit_employee_pct, 5.5),
        'ssnitEmployerPct', coalesce(v_ps.ssnit_employer_pct, 13.0),
        'payeStandardPct', coalesce(v_ps.paye_standard_pct, 10.0),
        'tier3Pct', coalesce(v_ps.tier3_pct, 0.0),
        'attendanceDeductionEnabled', coalesce(v_ps.attendance_deduction_enabled, false)
      ),
      'staff', (select items from staff_q),
      'documents', (select items from docs_q),
      'leaveTypes', (select items from leave_types_q),
      'leaveEntitlements', (select items from entitlements_q),
      'leaveRequests', (select items from leave_req_q),
      'holidays', (select items from holidays_q),
      'staffAttendance', (select items from att_q),
      'appraisals', (select items from appraisals_q),
      'trainingRecords', (select items from training_q),
      'payrollRuns', (select items from payroll_runs_q),
      'payslips', (select items from payslips_q),
      'detailChangeRequests', (select items from changes_q),
      'auditLogs', (select items from audit_q)
    )
  );
end $$;

-- ---------------------------------------------------------------------------
-- 5. HR Write RPCs
-- ---------------------------------------------------------------------------
create or replace function public.hr_save_staff_profile(
  p_school uuid,
  p_membership uuid,
  p_employee_no text default null,
  p_department text default '',
  p_job_title text default '',
  p_contract_type text default 'permanent',
  p_contract_end date default null,
  p_hired_on date default null,
  p_status text default 'active',
  p_qualifications text default '',
  p_emergency_contact_name text default '',
  p_emergency_contact_phone text default '',
  p_bank_name text default '',
  p_bank_account_masked text default '',
  p_ssnit_no text default '',
  p_tin_no text default '',
  p_basic_pay_pesewas bigint default 0,
  p_allowances_pesewas bigint default 0,
  p_deductions_pesewas bigint default 0
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_net bigint := greatest(coalesce(p_basic_pay_pesewas, 0) + coalesce(p_allowances_pesewas, 0) - coalesce(p_deductions_pesewas, 0), 0);
begin
  if not app.has_permission(p_school, 'staff.manage') then
    raise exception 'MFA & staff.manage permission required' using errcode = '42501';
  end if;

  insert into public.staff_profiles (
    school_id, membership_id, employee_no, department, job_title, contract_type, contract_end,
    hired_on, status, qualifications, emergency_contact_name, emergency_contact_phone,
    bank_name, bank_account_masked, ssnit_no, tin_no,
    basic_pay_pesewas, allowances_pesewas, deductions_pesewas, monthly_salary_pesewas
  )
  values (
    p_school, p_membership, nullif(trim(p_employee_no), ''), trim(coalesce(p_department, '')),
    trim(coalesce(p_job_title, '')), p_contract_type, p_contract_end, p_hired_on, p_status,
    trim(coalesce(p_qualifications, '')), trim(coalesce(p_emergency_contact_name, '')),
    trim(coalesce(p_emergency_contact_phone, '')), trim(coalesce(p_bank_name, '')),
    trim(coalesce(p_bank_account_masked, '')), trim(coalesce(p_ssnit_no, '')), trim(coalesce(p_tin_no, '')),
    greatest(coalesce(p_basic_pay_pesewas, 0), 0), greatest(coalesce(p_allowances_pesewas, 0), 0),
    greatest(coalesce(p_deductions_pesewas, 0), 0), v_net
  )
  on conflict (school_id, membership_id) do update
    set employee_no = excluded.employee_no,
        department = excluded.department,
        job_title = excluded.job_title,
        contract_type = excluded.contract_type,
        contract_end = excluded.contract_end,
        hired_on = excluded.hired_on,
        status = excluded.status,
        qualifications = excluded.qualifications,
        emergency_contact_name = excluded.emergency_contact_name,
        emergency_contact_phone = excluded.emergency_contact_phone,
        bank_name = excluded.bank_name,
        bank_account_masked = excluded.bank_account_masked,
        ssnit_no = excluded.ssnit_no,
        tin_no = excluded.tin_no,
        basic_pay_pesewas = excluded.basic_pay_pesewas,
        allowances_pesewas = excluded.allowances_pesewas,
        deductions_pesewas = excluded.deductions_pesewas,
        monthly_salary_pesewas = excluded.monthly_salary_pesewas
  returning id into v_id;

  perform app.audit_event(p_school, 'hr.staff_profile_saved', 'staff_profiles', v_id::text, null, jsonb_build_object('membership_id', p_membership));
  return v_id;
end $$;

create or replace function public.hr_add_staff_document(
  p_school uuid,
  p_membership uuid,
  p_doc_type text,
  p_title text,
  p_file_path text default '',
  p_expires_on date default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'staff.manage') and not app.has_permission(p_school, 'dashboard.hr') then
    raise exception 'missing permission to record staff document' using errcode = '42501';
  end if;
  insert into public.staff_documents (school_id, membership_id, doc_type, title, file_path, expires_on, uploaded_by)
  values (p_school, p_membership, p_doc_type, trim(p_title), trim(coalesce(p_file_path, '')), p_expires_on, (select auth.uid()))
  returning id into v_id;
  perform app.audit_event(p_school, 'hr.document_added', 'staff_documents', v_id::text);
  return v_id;
end $$;

create or replace function public.hr_log_document_view(p_school uuid, p_document uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_permission(p_school, 'dashboard.hr') and not app.has_permission(p_school, 'staff.view') then
    raise exception 'missing permission' using errcode = '42501';
  end if;
  perform app.audit_event(p_school, 'hr.document_viewed', 'staff_documents', p_document::text);
  return jsonb_build_object('logged', true);
end $$;

create or replace function public.hr_assign_leave_entitlement(
  p_school uuid,
  p_membership uuid,
  p_leave_type uuid,
  p_year int,
  p_allocated_days numeric
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'leave.approve') and not app.has_permission(p_school, 'dashboard.hr') then
    raise exception 'missing permission to set leave balance' using errcode = '42501';
  end if;
  insert into public.leave_entitlements (school_id, membership_id, leave_type_id, year, allocated_days)
  values (p_school, p_membership, p_leave_type, p_year, greatest(p_allocated_days, 0))
  on conflict (school_id, membership_id, leave_type_id, year) do update
    set allocated_days = excluded.allocated_days
  returning id into v_id;
  perform app.audit_event(p_school, 'hr.leave_entitlement_set', 'leave_entitlements', v_id::text);
  return v_id;
end $$;

create or replace function public.hr_add_public_holiday(p_school uuid, p_date date, p_name text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'leave.approve') and not app.has_permission(p_school, 'dashboard.hr') then
    raise exception 'missing permission' using errcode = '42501';
  end if;
  insert into public.public_holidays (school_id, holiday_date, name)
  values (p_school, p_date, trim(p_name))
  on conflict (school_id, holiday_date) do update set name = excluded.name
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.hr_decide_leave(
  p_school uuid,
  p_leave uuid,
  p_decision text,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rec record;
  v_days numeric;
  v_ent record;
  v_lt record;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  if not app.has_permission(p_school, 'leave.approve') then
    raise exception 'missing permission: leave.approve' using errcode = '42501';
  end if;
  select * into v_rec from public.leave_requests where id = p_leave and school_id = p_school for update;
  if v_rec.id is null or v_rec.status <> 'pending' then
    raise exception 'pending leave request not found' using errcode = 'P0001';
  end if;
  if v_rec.requested_by = (select auth.uid()) and p_decision = 'approved' then
    raise exception 'approver cannot approve their own leave request' using errcode = '42501';
  end if;

  if p_decision = 'approved' then
    -- Check overlapping approved leave for this staff member
    if exists (
      select 1 from public.leave_requests lr
      where lr.school_id = p_school
        and lr.membership_id = v_rec.membership_id
        and lr.id <> p_leave
        and lr.status = 'approved'
        and lr.starts_on <= v_rec.ends_on
        and lr.ends_on >= v_rec.starts_on
    ) then
      raise exception 'approved leave dates overlap with an existing approved leave' using errcode = 'P0001';
    end if;

    v_days := greatest((v_rec.ends_on - v_rec.starts_on) + 1, 1);
    if v_rec.leave_type_id is not null then
      select * into v_lt from public.leave_types where id = v_rec.leave_type_id;
      select * into v_ent from public.leave_entitlements
      where school_id = p_school and membership_id = v_rec.membership_id
        and leave_type_id = v_rec.leave_type_id and year = extract(year from v_rec.starts_on)::int;
      if v_ent.id is not null and not coalesce(v_lt.allow_negative, false)
         and (v_ent.allocated_days - v_ent.used_days) < v_days then
        raise exception 'insufficient leave balance for this request' using errcode = 'P0001';
      end if;
      if v_ent.id is not null then
        update public.leave_entitlements set used_days = used_days + v_days where id = v_ent.id;
      end if;
    end if;
  end if;

  update public.leave_requests
  set status = p_decision,
      decided_by = (select auth.uid()),
      decided_at = now(),
      decision_note = nullif(trim(p_note), '')
  where id = p_leave;

  perform app.audit_event(p_school, 'hr.leave_' || p_decision, 'leave_requests', p_leave::text);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.hr_record_attendance(
  p_school uuid,
  p_membership uuid,
  p_date date,
  p_status text,
  p_arrival_time text default null,
  p_note text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'dashboard.hr') and not app.has_permission(p_school, 'staff.manage') then
    raise exception 'missing permission' using errcode = '42501';
  end if;
  insert into public.staff_attendance_records (school_id, membership_id, date, status, arrival_time, cover_note, recorded_by)
  values (p_school, p_membership, p_date, p_status, nullif(trim(p_arrival_time), ''), nullif(trim(p_note), ''), (select auth.uid()))
  on conflict (school_id, membership_id, date) do update
    set status = excluded.status, arrival_time = excluded.arrival_time, cover_note = excluded.cover_note
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.hr_save_appraisal(
  p_school uuid,
  p_membership uuid,
  p_cycle text,
  p_status text,
  p_due_on date default null,
  p_rating numeric default null,
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'appraisal.manage') then
    raise exception 'missing permission: appraisal.manage' using errcode = '42501';
  end if;
  insert into public.staff_appraisals (school_id, membership_id, cycle, status, due_on, rating, notes, completed_at, created_by)
  values (p_school, p_membership, trim(p_cycle), p_status, p_due_on, p_rating, nullif(trim(p_notes), ''),
          case when p_status = 'completed' then now() else null end, (select auth.uid()))
  on conflict (school_id, membership_id, cycle) do update
    set status = excluded.status, due_on = excluded.due_on, rating = excluded.rating, notes = excluded.notes,
        completed_at = case when excluded.status = 'completed' then coalesce(staff_appraisals.completed_at, now()) else null end
  returning id into v_id;
  perform app.audit_event(p_school, 'hr.appraisal_saved', 'staff_appraisals', v_id::text);
  return v_id;
end $$;

create or replace function public.hr_save_training_record(
  p_school uuid,
  p_membership uuid,
  p_title text,
  p_provider text default '',
  p_completed_on date default null,
  p_hours numeric default 0,
  p_certificate_ref text default '',
  p_status text default 'completed',
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'training.manage') then
    raise exception 'missing permission: training.manage' using errcode = '42501';
  end if;
  insert into public.training_records (school_id, membership_id, title, provider, completed_on, hours, certificate_ref, status, notes)
  values (p_school, p_membership, trim(p_title), trim(coalesce(p_provider, '')), p_completed_on, greatest(p_hours, 0), trim(coalesce(p_certificate_ref, '')), p_status, nullif(trim(p_notes), ''))
  returning id into v_id;
  perform app.audit_event(p_school, 'hr.training_saved', 'training_records', v_id::text);
  return v_id;
end $$;

create or replace function public.hr_update_payroll_settings(
  p_school uuid,
  p_ssnit_employee numeric,
  p_ssnit_employer numeric,
  p_paye numeric,
  p_tier3 numeric,
  p_att_deduction boolean
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_permission(p_school, 'payroll.run') then
    raise exception 'MFA & payroll.run permission required' using errcode = '42501';
  end if;
  insert into public.payroll_settings (school_id, ssnit_employee_pct, ssnit_employer_pct, paye_standard_pct, tier3_pct, attendance_deduction_enabled)
  values (p_school, p_ssnit_employee, p_ssnit_employer, p_paye, p_tier3, p_att_deduction)
  on conflict (school_id) do update
    set ssnit_employee_pct = excluded.ssnit_employee_pct,
        ssnit_employer_pct = excluded.ssnit_employer_pct,
        paye_standard_pct = excluded.paye_standard_pct,
        tier3_pct = excluded.tier3_pct,
        attendance_deduction_enabled = excluded.attendance_deduction_enabled,
        updated_at = now();
  return jsonb_build_object('success', true);
end $$;

create or replace function public.hr_generate_payroll_draft(
  p_school uuid,
  p_year int,
  p_month int,
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_run_id uuid;
  v_existing record;
  v_ps record;
  v_rec record;
  v_gross bigint;
  v_stat bigint;
  v_net bigint;
  v_total bigint := 0;
  v_count int := 0;
begin
  if not app.has_permission(p_school, 'payroll.run') then
    raise exception 'MFA & payroll.run permission required' using errcode = '42501';
  end if;
  if p_month < 1 or p_month > 12 then raise exception 'invalid month' using errcode = '22023'; end if;

  select * into v_existing from public.payroll_runs
  where school_id = p_school and period_year = p_year and period_month = p_month;
  if v_existing.id is not null and v_existing.status in ('approved','paid') then
    raise exception 'payroll run for this month is already approved/locked; add adjustments instead' using errcode = 'P0001';
  end if;

  select * into v_ps from public.payroll_settings where school_id = p_school;

  insert into public.payroll_runs (school_id, period_year, period_month, status, headcount, total_pesewas, notes)
  values (p_school, p_year, p_month, 'draft', 0, 0, nullif(trim(p_notes), ''))
  on conflict (school_id, period_year, period_month) do update
    set status = 'draft', notes = excluded.notes
  returning id into v_run_id;

  delete from public.payroll_lines where payroll_run_id = v_run_id and school_id = p_school;

  for v_rec in
    select sp.membership_id,
           coalesce(nullif(sp.basic_pay_pesewas, 0), sp.monthly_salary_pesewas, 0) as basic_pay,
           coalesce(sp.allowances_pesewas, 0) as allowances,
           coalesce(sp.deductions_pesewas, 0) as other_ded
    from public.staff_profiles sp
    join public.school_memberships sm on sm.id = sp.membership_id and sm.school_id = sp.school_id
    where sp.school_id = p_school and sp.status = 'active' and sm.status = 'active'
  loop
    v_gross := v_rec.basic_pay + v_rec.allowances;
    v_stat := round(v_gross * ((coalesce(v_ps.ssnit_employee_pct, 5.5) + coalesce(v_ps.paye_standard_pct, 10.0) + coalesce(v_ps.tier3_pct, 0)) / 100.0))::bigint;
    v_net := greatest(v_gross - v_stat - v_rec.other_ded, 0);

    insert into public.payroll_lines (
      school_id, payroll_run_id, membership_id, basic_pesewas, allowances_pesewas,
      gross_pesewas, statutory_deductions_pesewas, other_deductions_pesewas, net_pesewas
    )
    values (p_school, v_run_id, v_rec.membership_id, v_rec.basic_pay, v_rec.allowances, v_gross, v_stat, v_rec.other_ded, v_net);

    v_total := v_total + v_net;
    v_count := v_count + 1;
  end loop;

  update public.payroll_runs set headcount = v_count, total_pesewas = v_total where id = v_run_id;
  perform app.audit_event(p_school, 'hr.payroll_draft_generated', 'payroll_runs', v_run_id::text);
  return v_run_id;
end $$;

create or replace function public.hr_approve_payroll_run(p_school uuid, p_run uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_caller_mem uuid;
  v_run record;
begin
  if not app.has_permission(p_school, 'payroll.run') then
    raise exception 'MFA & payroll.run permission required' using errcode = '42501';
  end if;
  select * into v_run from public.payroll_runs where id = p_run and school_id = p_school for update;
  if v_run.id is null or v_run.status <> 'draft' then
    raise exception 'draft payroll run not found' using errcode = 'P0001';
  end if;

  select id into v_caller_mem from public.school_memberships where school_id = p_school and user_id = v_uid limit 1;
  if v_caller_mem is not null and exists (
    select 1 from public.payroll_lines pl where pl.payroll_run_id = p_run and pl.membership_id = v_caller_mem
  ) then
    raise exception 'HR cannot approve a payroll run that includes their own pay (Director / second approver required)' using errcode = '42501';
  end if;

  update public.payroll_runs set status = 'approved' where id = p_run;
  perform app.audit_event(p_school, 'hr.payroll_approved', 'payroll_runs', p_run::text);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.hr_release_payslips(p_school uuid, p_run uuid)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_run record;
  v_cnt int := 0;
begin
  if not app.has_permission(p_school, 'payroll.run') then
    raise exception 'MFA & payroll.run permission required' using errcode = '42501';
  end if;
  select * into v_run from public.payroll_runs where id = p_run and school_id = p_school;
  if v_run.id is null or v_run.status not in ('approved','paid') then
    raise exception 'payslips can only be released after payroll approval' using errcode = 'P0001';
  end if;

  insert into public.payslips (school_id, payroll_run_id, payroll_line_id, membership_id, payslip_no)
  select p_school, p_run, pl.id, pl.membership_id,
         format('PS-%s%s-%s', v_run.period_year, lpad(v_run.period_month::text, 2, '0'), substr(pl.id::text, 1, 6))
  from public.payroll_lines pl
  where pl.payroll_run_id = p_run and pl.school_id = p_school and not pl.is_adjustment
  on conflict (payroll_line_id) do nothing;

  get diagnostics v_cnt = row_count;
  perform app.audit_event(p_school, 'hr.payslips_released', 'payroll_runs', p_run::text, null, jsonb_build_object('released_count', v_cnt));
  return v_cnt;
end $$;

create or replace function public.hr_add_payroll_adjustment(
  p_school uuid,
  p_run uuid,
  p_membership uuid,
  p_amount_pesewas bigint,
  p_note text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_run record;
begin
  if not app.has_permission(p_school, 'payroll.run') then
    raise exception 'MFA & payroll.run permission required' using errcode = '42501';
  end if;
  select * into v_run from public.payroll_runs where id = p_run and school_id = p_school;
  if v_run.id is null or v_run.status not in ('approved','paid') then
    raise exception 'adjustments apply to approved runs only' using errcode = 'P0001';
  end if;

  insert into public.payroll_lines (
    school_id, payroll_run_id, membership_id, basic_pesewas, allowances_pesewas, gross_pesewas,
    statutory_deductions_pesewas, other_deductions_pesewas, net_pesewas, is_adjustment, adjustment_note
  )
  values (p_school, p_run, p_membership, 0, greatest(p_amount_pesewas, 0), p_amount_pesewas, 0, 0, p_amount_pesewas, true, trim(p_note))
  returning id into v_id;

  update public.payroll_runs set total_pesewas = total_pesewas + p_amount_pesewas where id = p_run;
  perform app.audit_event(p_school, 'hr.payroll_adjustment_added', 'payroll_lines', v_id::text);
  return v_id;
end $$;

create or replace function public.hr_decide_detail_change(
  p_school uuid,
  p_request uuid,
  p_decision text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_permission(p_school, 'staff.manage') then
    raise exception 'MFA & staff.manage permission required' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  update public.staff_detail_change_requests
  set status = p_decision, decided_by = (select auth.uid()), decided_at = now()
  where id = p_request and school_id = p_school and status = 'pending';
  if not found then raise exception 'pending request not found' using errcode = 'P0001'; end if;
  perform app.audit_event(p_school, 'hr.detail_change_' || p_decision, 'staff_detail_change_requests', p_request::text);
  return jsonb_build_object('success', true);
end $$;

do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig
    from pg_proc
    where pronamespace = 'public'::regnamespace and proname like 'hr\_%'
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

commit;
