-- 0010_operational.sql
-- Operational modules behind the executive portal's Finance, Operations and
-- Governance sections: expenses, budgets, approval delegations, notices,
-- report schedules, the controlled export log and admin change requests.
-- Also adds the permission keys those modules need and a staff directory
-- read model (memberships are otherwise invisible to non-admin roles).

-- ---------------------------------------------------------------------------
-- New permission keys
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive) values
  ('delegations.manage','core','Delegate and revoke approval authority',true),
  ('reports.schedule','analytics','Schedule recurring report delivery',false)
on conflict (key) do nothing;

-- Backfill grants for schools that already have roles.
insert into public.role_permissions (role_id, permission_key)
select r.id, g.permission_key
from public.roles r
join (values
  ('director','delegations.manage'),
  ('director','reports.schedule'),
  ('director','notifications.send')
) as g(role_key, permission_key) on r.key = g.role_key
on conflict (role_id, permission_key) do nothing;

-- Keep seed_school_roles in sync for future schools.
create or replace function app.seed_school_roles(p_school uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.roles (school_id, key, name, is_system)
  select p_school, t.key, t.name, true
  from (values
    ('director','Director'),
    ('administrator','Administrator'),
    ('teacher','Teacher'),
    ('headteacher','Headteacher'),
    ('accountant','Accountant / Cashier'),
    ('hr','HR'),
    ('store_staff','Store Staff')
  ) as t(key, name)
  on conflict (school_id, key) do nothing;

  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    ('teacher','self.profile'),('teacher','self.leave'),('teacher','self.payslips'),
    ('headteacher','self.profile'),('headteacher','self.leave'),('headteacher','self.payslips'),
    ('accountant','self.profile'),('accountant','self.leave'),('accountant','self.payslips'),
    ('hr','self.profile'),('hr','self.leave'),('hr','self.payslips'),
    ('store_staff','self.profile'),('store_staff','self.leave'),('store_staff','self.payslips'),
    ('administrator','self.profile'),('administrator','self.leave'),('administrator','self.payslips'),
    ('director','self.profile'),('director','self.leave'),('director','self.payslips'),

    ('director','audit.view'),
    ('director','admissions.view'),('director','admissions.decide'),
    ('director','students.view'),('director','attendance.view'),
    ('director','results.view'),('director','reportcards.preview'),
    ('director','staff.view'),('director','payroll.view'),
    ('director','discounts.approve'),('director','refunds.approve'),
    ('director','recon.approve'),('director','expenses.approve'),
    ('director','purchases.approve'),('director','release.override'),
    ('director','reports.export'),('director','reports.export.sensitive'),
    ('director','reports.schedule'),('director','delegations.manage'),
    ('director','notifications.send'),
    ('director','dashboard.leadership'),('director','dashboard.academic'),
    ('director','dashboard.finance'),('director','finance.reports'),

    ('administrator','school.settings.manage'),
    ('administrator','users.invite'),('administrator','users.manage'),
    ('administrator','roles.manage'),
    ('administrator','notifications.send'),
    ('administrator','students.view'),('administrator','students.create'),
    ('administrator','students.edit'),('administrator','students.import'),
    ('administrator','students.promote'),('administrator','students.documents.view'),
    ('administrator','guardians.link'),('administrator','guardians.verify'),
    ('administrator','admissions.view'),('administrator','admissions.manage'),
    ('administrator','attendance.view'),
    ('administrator','calendar.manage'),('administrator','classes.manage'),
    ('administrator','notifications.send'),

    ('teacher','attendance.take'),('teacher','attendance.view'),
    ('teacher','marks.enter'),('teacher','marks.submit'),
    ('teacher','marks.correction.request'),('teacher','results.view'),

    ('headteacher','students.view'),('headteacher','attendance.view'),
    ('headteacher','calendar.manage'),('headteacher','classes.manage'),
    ('headteacher','subjects.manage'),('headteacher','grading.configure'),
    ('headteacher','assessments.setup'),
    ('headteacher','marks.review'),('headteacher','marks.approve'),
    ('headteacher','marks.correction.approve'),('headteacher','results.view'),
    ('headteacher','reportcards.preview'),('headteacher','reportcards.publish'),
    ('headteacher','rankings.waive'),
    ('headteacher','notifications.send'),('headteacher','admissions.view'),
    ('headteacher','dashboard.academic'),

    ('accountant','fees.configure'),('accountant','bills.generate'),
    ('accountant','statements.view'),('accountant','discounts.request'),
    ('accountant','payments.record'),('accountant','payments.verify'),
    ('accountant','receipts.issue'),('accountant','refunds.request'),
    ('accountant','recon.perform'),
    ('accountant','expenses.create'),('accountant','purchases.request'),
    ('accountant','suppliers.manage'),('accountant','supplier.payments.make'),
    ('accountant','budgets.manage'),('accountant','finance.reports'),
    ('accountant','dashboard.finance'),('accountant','reports.export'),
    ('accountant','store.reports'),

    ('hr','staff.view'),('hr','staff.manage'),
    ('hr','payroll.view'),('hr','payroll.run'),
    ('hr','leave.approve'),('hr','appraisal.manage'),('hr','training.manage'),

    ('store_staff','store.products.manage'),('store_staff','store.sell'),
    ('store_staff','store.session.manage'),('store_staff','store.stock.receive'),
    ('store_staff','store.stocktake'),('store_staff','store.reports'),
    ('store_staff','store.returns.approve')
  ) as g(role_key, permission_key)
    on r.school_id = p_school and r.key = g.role_key
  on conflict (role_id, permission_key) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Expenses (money out) — pending -> approved/rejected -> settled
-- ---------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  cost_center text not null,
  vendor text,
  description text not null,
  amount_pesewas bigint not null check (amount_pesewas > 0),
  spent_on date not null default current_date,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','settled')),
  requested_by uuid not null default auth.uid(),
  approved_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (school_id, id)
);
create index expenses_school_status on public.expenses (school_id, status);

create or replace function app.expense_guard() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' then
    if new.approved_by is null or new.approved_by = new.requested_by then
      raise exception 'expense approver must differ from requester' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger expenses_guard before insert or update on public.expenses
  for each row execute function app.expense_guard();

alter table public.expenses enable row level security;

create policy expenses_select on public.expenses for select to authenticated
  using (app.has_permission(school_id,'expenses.create')
      or app.has_permission(school_id,'expenses.approve')
      or app.has_permission(school_id,'finance.reports')
      or app.has_permission(school_id,'dashboard.finance'));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (app.has_permission(school_id,'expenses.create'));
create policy expenses_update on public.expenses for update to authenticated
  using (app.has_permission(school_id,'expenses.approve'))
  with check (app.has_permission(school_id,'expenses.approve'));

create trigger expenses_audit after insert or update or delete on public.expenses
  for each row execute function app.audit_row();

create or replace function public.decide_expense(
  p_expense uuid, p_decision text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_requested_by uuid;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  select school_id, status, requested_by into v_school, v_status, v_requested_by
  from expenses where id = p_expense for update;
  if v_school is null then raise exception 'expense not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'expenses.approve') then
    raise exception 'missing permission: expenses.approve' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'expense is not pending' using errcode = 'P0001';
  end if;
  if p_decision = 'approved' and v_requested_by = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
  end if;

  update expenses
    set status = p_decision,
        approved_by = case when p_decision = 'approved' then (select auth.uid()) else approved_by end,
        decided_at = now()
    where id = p_expense;
  perform app.audit_event(v_school, 'expense.' || p_decision, 'expenses',
    p_expense::text, null, null);
end $$;

revoke execute on function public.decide_expense(uuid, text) from public, anon;
grant execute on function public.decide_expense(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Budget lines per cost center (term-scoped when a term is given)
-- ---------------------------------------------------------------------------
create table public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid,
  cost_center text not null,
  approved_pesewas bigint not null check (approved_pesewas >= 0),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id)
);

alter table public.budget_lines enable row level security;

create policy budgets_select on public.budget_lines for select to authenticated
  using (app.has_permission(school_id,'budgets.manage')
      or app.has_permission(school_id,'finance.reports')
      or app.has_permission(school_id,'dashboard.finance'));
create policy budgets_write on public.budget_lines for all to authenticated
  using (app.has_permission(school_id,'budgets.manage'))
  with check (app.has_permission(school_id,'budgets.manage'));

create trigger budget_lines_audit after insert or update or delete on public.budget_lines
  for each row execute function app.audit_row();

-- Budget vs actual: approved budget per cost center vs approved+settled spend.
create or replace function public.budget_vs_actual(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'finance.reports')
     and not app.has_permission(p_school, 'budgets.manage') then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  with centers as (
    select cost_center from budget_lines where school_id = p_school
    union
    select cost_center from expenses
    where school_id = p_school and status in ('approved','settled')
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'cost_center', c.cost_center,
      'budget_pesewas', coalesce(b.v, 0),
      'actual_pesewas', coalesce(a.v, 0)
    ) order by c.cost_center), '[]'::jsonb)
  into v
  from centers c
  left join (
    select cost_center, sum(approved_pesewas) as v
    from budget_lines where school_id = p_school group by cost_center
  ) b on b.cost_center = c.cost_center
  left join (
    select cost_center, sum(amount_pesewas) as v
    from expenses
    where school_id = p_school and status in ('approved','settled')
    group by cost_center
  ) a on a.cost_center = c.cost_center;

  return v;
end $$;

revoke execute on function public.budget_vs_actual(uuid) from public, anon;
grant execute on function public.budget_vs_actual(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Approval delegations (director away authority)
-- ---------------------------------------------------------------------------
create table public.approval_delegations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  delegator_membership_id uuid not null,
  delegate_membership_id uuid not null,
  starts_on date not null,
  ends_on date not null,
  scope text not null,
  reason text not null,
  status text not null default 'scheduled'
    check (status in ('scheduled','active','ended','revoked')),
  created_by uuid not null default auth.uid(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (school_id, id),
  foreign key (school_id, delegator_membership_id)
    references public.school_memberships (school_id, id),
  foreign key (school_id, delegate_membership_id)
    references public.school_memberships (school_id, id)
);

alter table public.approval_delegations enable row level security;

create policy delegations_select on public.approval_delegations for select to authenticated
  using (app.has_permission(school_id,'delegations.manage')
      or app.has_permission(school_id,'audit.view'));
-- writes only via RPCs

create trigger delegations_audit after insert or update or delete on public.approval_delegations
  for each row execute function app.audit_row();

create or replace function public.create_delegation(
  p_delegate_membership uuid, p_starts date, p_ends date,
  p_scope text, p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_delegator uuid; v_new uuid;
begin
  -- resolve the school from the delegate's membership, then require the
  -- caller to hold delegations.manage there and find their own membership.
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
     starts_on, ends_on, scope, reason, status)
  values (v_school, v_delegator, p_delegate_membership, p_starts, p_ends,
          p_scope, p_reason,
          case when p_starts <= current_date then 'active' else 'scheduled' end)
  returning id into v_new;

  perform app.audit_event(v_school, 'delegation.created', 'approval_delegations',
    v_new::text, null, jsonb_build_object('scope', p_scope, 'ends_on', p_ends));
  return v_new;
end $$;

create or replace function public.revoke_delegation(p_delegation uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_school uuid; v_status text;
begin
  select school_id, status into v_school, v_status
  from approval_delegations where id = p_delegation for update;
  if v_school is null then raise exception 'delegation not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'delegations.manage') then
    raise exception 'missing permission: delegations.manage' using errcode = '42501';
  end if;
  if v_status in ('ended','revoked') then
    raise exception 'delegation already %', v_status using errcode = 'P0001';
  end if;
  update approval_delegations
    set status = 'revoked', revoked_at = now()
    where id = p_delegation;
  perform app.audit_event(v_school, 'delegation.revoked', 'approval_delegations',
    p_delegation::text, null, null);
end $$;

revoke execute on function public.create_delegation(uuid, date, date, text, text) from public, anon;
grant execute on function public.create_delegation(uuid, date, date, text, text) to authenticated;
revoke execute on function public.revoke_delegation(uuid) from public, anon;
grant execute on function public.revoke_delegation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- School notices (director/headteacher/administrator broadcasts)
-- ---------------------------------------------------------------------------
create table public.school_notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  audience text not null check (audience in ('parents','staff','all')),
  subject text not null,
  body text not null,
  recipient_count int not null default 0,
  created_by uuid not null default auth.uid(),
  sent_at timestamptz not null default now(),
  unique (school_id, id)
);

alter table public.school_notices enable row level security;

create policy notices_select on public.school_notices for select to authenticated
  using (app.is_member(school_id));
create policy notices_insert on public.school_notices for insert to authenticated
  with check (app.has_permission(school_id,'notifications.send'));

create trigger school_notices_audit after insert or update or delete on public.school_notices
  for each row execute function app.audit_row();

create or replace function public.send_notice(
  p_audience text, p_subject text, p_body text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_new uuid; v_count int;
begin
  if p_audience not in ('parents','staff','all') then
    raise exception 'audience must be parents, staff or all' using errcode = '22023';
  end if;
  -- school resolved from the caller's active membership context: callers pass
  -- it implicitly via permission check on every membership is ambiguous, so
  -- require the caller to have exactly one active membership OR accept p via meta.
  -- Simpler contract: the RPC is invoked per school through the api layer which
  -- cannot pass school — resolve from the membership that holds notifications.send.
  select m.school_id into v_school
  from school_memberships m
  where m.user_id = (select auth.uid()) and m.status = 'active'
    and app.has_permission(m.school_id, 'notifications.send')
  order by m.created_at
  limit 1;
  if v_school is null then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  select case p_audience
    when 'staff' then count(*)
    when 'parents' then (select count(*) from student_guardians sg
                          join guardians g on g.school_id = sg.school_id and g.id = sg.guardian_id
                          where sg.school_id = v_school)
    else (select count(*) from school_memberships m2 where m2.school_id = v_school and m2.status='active')
      + (select count(*) from student_guardians sg
         join guardians g on g.school_id = sg.school_id and g.id = sg.guardian_id
         where sg.school_id = v_school)
  end into v_count;

  insert into school_notices (school_id, audience, subject, body, recipient_count)
  values (v_school, p_audience, p_subject, p_body, coalesce(v_count,0))
  returning id into v_new;

  perform app.audit_event(v_school, 'notice.sent', 'school_notices',
    v_new::text, null, jsonb_build_object('audience', p_audience, 'subject', p_subject));
  return v_new;
end $$;

revoke execute on function public.send_notice(text, text, text) from public, anon;
grant execute on function public.send_notice(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled report delivery
-- ---------------------------------------------------------------------------
create table public.report_schedules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  report_key text not null,
  cadence text not null check (cadence in ('weekly','monthly','end_of_term','paused')),
  recipients text[] not null default '{}',
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, report_key),
  unique (school_id, id)
);

alter table public.report_schedules enable row level security;

create policy report_schedules_select on public.report_schedules for select to authenticated
  using (app.has_permission(school_id,'reports.schedule')
      or app.has_permission(school_id,'reports.export')
      or app.has_permission(school_id,'finance.reports'));
create policy report_schedules_write on public.report_schedules for all to authenticated
  using (app.has_permission(school_id,'reports.schedule'))
  with check (app.has_permission(school_id,'reports.schedule'));

create trigger report_schedules_touch before update on public.report_schedules
  for each row execute function app.touch_updated_at();
create trigger report_schedules_audit after insert or update or delete on public.report_schedules
  for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Controlled export log — every report export is recorded; sensitive exports
-- additionally require reports.export.sensitive and an MFA-verified session.
-- ---------------------------------------------------------------------------
create table public.export_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  report_key text not null,
  format text not null check (format in ('csv','pdf','xlsx')),
  sensitive boolean not null default false,
  filters jsonb not null default '{}'::jsonb,
  exported_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (school_id, id)
);

alter table public.export_log enable row level security;

create policy export_log_select on public.export_log for select to authenticated
  using (app.has_permission(school_id,'audit.view')
      or app.has_permission(school_id,'reports.export'));
-- inserts only via log_report_export()

create trigger export_log_audit after insert on public.export_log
  for each row execute function app.audit_row();

create or replace function public.log_report_export(
  p_school uuid, p_report_key text, p_format text,
  p_sensitive boolean, p_filters jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_new uuid;
begin
  if p_format not in ('csv','pdf','xlsx') then
    raise exception 'format must be csv, pdf or xlsx' using errcode = '22023';
  end if;
  if not app.has_permission(p_school, 'reports.export') then
    raise exception 'missing permission: reports.export' using errcode = '42501';
  end if;
  if p_sensitive and not app.has_permission(p_school, 'reports.export.sensitive') then
    raise exception 'missing permission: reports.export.sensitive' using errcode = '42501';
  end if;

  insert into export_log (school_id, report_key, format, sensitive, filters)
  values (p_school, p_report_key, p_format, p_sensitive, coalesce(p_filters,'{}'::jsonb))
  returning id into v_new;
  return v_new;
end $$;

revoke execute on function public.log_report_export(uuid, text, text, boolean, jsonb) from public, anon;
grant execute on function public.log_report_export(uuid, text, text, boolean, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin change requests — director asks the administrator to change roles or
-- settings; preserves separation of duties (requester cannot resolve).
-- ---------------------------------------------------------------------------
create table public.admin_change_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  area text not null,
  details text not null,
  status text not null default 'pending'
    check (status in ('pending','resolved','rejected')),
  requested_by uuid not null default auth.uid(),
  resolved_by uuid,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (school_id, id)
);

alter table public.admin_change_requests enable row level security;

create policy change_requests_select on public.admin_change_requests for select to authenticated
  using (app.is_member(school_id)
      or app.has_permission(school_id,'audit.view')
      or app.has_permission(school_id,'school.settings.manage')
      or app.has_permission(school_id,'roles.manage'));
create policy change_requests_insert on public.admin_change_requests for insert to authenticated
  with check (app.is_member(school_id));
create policy change_requests_update on public.admin_change_requests for update to authenticated
  using (app.has_permission(school_id,'school.settings.manage')
      or app.has_permission(school_id,'roles.manage'))
  with check (app.has_permission(school_id,'school.settings.manage')
      or app.has_permission(school_id,'roles.manage'));

create trigger change_requests_audit after insert or update or delete on public.admin_change_requests
  for each row execute function app.audit_row();

create or replace function public.resolve_change_request(
  p_request uuid, p_decision text, p_note text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_requested_by uuid;
begin
  if p_decision not in ('resolved','rejected') then
    raise exception 'decision must be resolved or rejected' using errcode = '22023';
  end if;
  select school_id, status, requested_by into v_school, v_status, v_requested_by
  from admin_change_requests where id = p_request for update;
  if v_school is null then raise exception 'request not found' using errcode = 'P0001'; end if;
  if not (app.has_permission(v_school,'school.settings.manage')
          or app.has_permission(v_school,'roles.manage')) then
    raise exception 'missing permission' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'request is not pending' using errcode = 'P0001';
  end if;
  if v_requested_by = (select auth.uid()) then
    raise exception 'requester cannot resolve own request' using errcode = '42501';
  end if;

  update admin_change_requests
    set status = p_decision, resolved_by = (select auth.uid()),
        resolution_note = p_note, resolved_at = now()
    where id = p_request;
  perform app.audit_event(v_school, 'admin_request.' || p_decision,
    'admin_change_requests', p_request::text, null, null);
end $$;

revoke execute on function public.resolve_change_request(uuid, text, text) from public, anon;
grant execute on function public.resolve_change_request(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Staff directory — names/roles for members the caller may see. Membership
-- rows themselves are RLS-restricted, so this security-definer read model is
-- the only way non-admin roles can resolve colleague names.
-- ---------------------------------------------------------------------------
create or replace function public.staff_directory(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_to_json(d)::jsonb order by d.full_name), '[]'::jsonb)
  into v
  from (
    select m.id as membership_id, m.user_id, p.full_name, p.email::text as email,
           m.status,
           coalesce((
             select jsonb_agg(r.key order by r.key)
             from membership_roles mr
             join roles r on r.school_id = mr.school_id and r.id = mr.role_id
             where mr.membership_id = m.id
           ), '[]'::jsonb) as roles
    from school_memberships m
    join profiles p on p.id = m.user_id
    where m.school_id = p_school
  ) d;

  return v;
end $$;

revoke execute on function public.staff_directory(uuid) from public, anon;
grant execute on function public.staff_directory(uuid) to authenticated;
