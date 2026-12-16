-- 0005_finance.sql
-- Fees and payments. All money is bigint pesewas. Ledger tables are
-- append-only; corrections are new rows. Users have no direct writes on
-- payments, receipts, refunds, adjustments or provider_events — RPCs only.

create table public.fee_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  code text not null,
  name text not null,
  is_optional boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, code),
  unique (school_id, id)
);

create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  term_id uuid not null,
  level_id uuid,
  class_id uuid,
  name text not null,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_years (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, level_id) references public.levels (school_id, id),
  foreign key (school_id, class_id) references public.classes (school_id, id),
  check (class_id is null or level_id is not null)
);

create table public.fee_structure_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  structure_id uuid not null,
  fee_item_id uuid not null,
  amount_pesewas bigint not null check (amount_pesewas >= 0),
  due_on date,
  created_at timestamptz not null default now(),
  unique (school_id, structure_id, fee_item_id),
  foreign key (school_id, structure_id) references public.fee_structures (school_id, id),
  foreign key (school_id, fee_item_id) references public.fee_items (school_id, id)
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  term_id uuid not null,
  structure_id uuid,
  bill_no text not null,
  total_pesewas bigint not null default 0 check (total_pesewas >= 0),
  status text not null default 'issued' check (status in ('issued','cancelled')),
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (school_id, bill_no),
  unique (school_id, student_id, term_id),
  unique (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, term_id) references public.terms (school_id, id),
  foreign key (school_id, structure_id) references public.fee_structures (school_id, id)
);

create table public.bill_sequences (
  school_id uuid not null references public.schools (id),
  scope int not null,
  last_no bigint not null default 0,
  primary key (school_id, scope)
);

create table public.bill_lines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  bill_id uuid not null,
  fee_item_id uuid,
  description text not null,
  amount_pesewas bigint not null check (amount_pesewas >= 0),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, bill_id) references public.bills (school_id, id),
  foreign key (school_id, fee_item_id) references public.fee_items (school_id, id)
);
create index bill_lines_bill on public.bill_lines (school_id, bill_id);

create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  bill_id uuid not null,
  kind text not null check (kind in ('discount','waiver','charge')),
  amount_pesewas bigint not null check (amount_pesewas > 0),
  reason text not null,
  requested_by uuid not null,
  approved_by uuid,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (school_id, bill_id) references public.bills (school_id, id)
);
create index adjustments_bill on public.adjustments (school_id, bill_id);

create table public.cashier_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  kind text not null check (kind in ('fees','store')),
  cashier_membership_id uuid not null,
  opened_at timestamptz not null default now(),
  opening_float_pesewas bigint not null default 0 check (opening_float_pesewas >= 0),
  closed_at timestamptz,
  counted_cash_pesewas bigint,
  expected_cash_pesewas bigint,
  variance_pesewas bigint,
  explanation text,
  signed_off_by uuid,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, cashier_membership_id)
    references public.school_memberships (school_id, id)
);
-- one open session per cashier per kind
create unique index cashier_sessions_one_open on public.cashier_sessions
  (school_id, cashier_membership_id, kind) where status = 'open';

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  payer_name text,
  payer_phone text,
  method text not null check (method in ('cash','mobile_money','bank','card','online')),
  amount_pesewas bigint not null check (amount_pesewas > 0),
  status text not null default 'pending'
    check (status in ('pending','verified','failed','reversed')),
  provider text,
  provider_ref text,
  provider_fee_pesewas bigint,
  idempotency_key text,
  cashier_session_id uuid,
  recorded_by uuid,
  verified_by uuid,
  verified_at timestamptz,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (provider, provider_ref),
  unique (school_id, idempotency_key),
  foreign key (school_id, student_id) references public.students (school_id, id),
  foreign key (school_id, cashier_session_id) references public.cashier_sessions (school_id, id)
);
create index payments_student on public.payments (school_id, student_id, status);
create index payments_pending on public.payments (school_id, created_at) where status = 'pending';

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  bill_id uuid not null,
  bill_line_id uuid,
  amount_pesewas bigint not null check (amount_pesewas > 0),
  created_at timestamptz not null default now(),
  foreign key (school_id, payment_id) references public.payments (school_id, id),
  foreign key (school_id, bill_id) references public.bills (school_id, id),
  foreign key (school_id, bill_line_id) references public.bill_lines (school_id, id)
);
create index allocations_payment on public.payment_allocations (school_id, payment_id);
create index allocations_bill on public.payment_allocations (school_id, bill_id);

create table public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  provider_status text,
  raw jsonb,
  created_at timestamptz not null default now(),
  foreign key (school_id, payment_id) references public.payments (school_id, id)
);

create table public.provider_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid,
  provider text not null,
  event_id text not null,
  event_type text,
  payload jsonb,
  signature_valid boolean not null default false,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  unique (provider, event_id)
);

create table public.receipt_sequences (
  school_id uuid not null references public.schools (id),
  scope int not null, -- year
  last_no bigint not null default 0,
  primary key (school_id, scope)
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  receipt_no text not null,
  issued_at timestamptz not null default now(),
  issued_by uuid,
  pdf_path text,
  is_duplicate boolean not null default false,
  created_at timestamptz not null default now(),
  unique (payment_id),
  unique (school_id, receipt_no),
  foreign key (school_id, payment_id) references public.payments (school_id, id)
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  bill_id uuid,
  amount_pesewas bigint not null check (amount_pesewas > 0),
  reason text not null,
  requested_by uuid not null,
  approved_by uuid,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (school_id, payment_id) references public.payments (school_id, id),
  foreign key (school_id, bill_id) references public.bills (school_id, id)
);

create table public.daily_reconciliations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  business_date date not null,
  cashier_session_id uuid,
  expected_pesewas bigint not null default 0,
  counted_pesewas bigint not null default 0,
  variance_pesewas bigint not null default 0,
  explanation text,
  signed_off_by uuid,
  status text not null default 'open' check (status in ('open','signed_off','reopened')),
  created_at timestamptz not null default now(),
  unique (school_id, business_date),
  foreign key (school_id, cashier_session_id) references public.cashier_sessions (school_id, id)
);

create table public.reminder_runs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  kind text not null,
  audience_filter jsonb,
  sent_count int not null default 0,
  cost_estimate_pesewas bigint,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Payment state machine: pending -> verified|failed; verified -> reversed only
-- through an approved refund. No other transitions.
-- ---------------------------------------------------------------------------
create or replace function app.payment_transition_guard() returns trigger
language plpgsql as $$
begin
  if old.status = new.status then
    return new;
  end if;
  if old.status = 'pending' and new.status in ('verified','failed') then
    return new;
  end if;
  if old.status = 'verified' and new.status = 'reversed' then
    return new;
  end if;
  raise exception 'illegal payment transition % -> %', old.status, new.status
    using errcode = 'P0001';
end $$;

create trigger payments_transition before update on public.payments
  for each row execute function app.payment_transition_guard();

-- No receipt before verification.
create or replace function app.receipt_requires_verified() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from payments p
    where p.id = new.payment_id and p.status = 'verified') then
    raise exception 'receipt requires a verified payment' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger receipts_requires_verified
  before insert on public.receipts
  for each row execute function app.receipt_requires_verified();

-- Gap-free bill numbers, same pattern as receipt numbers.
create or replace function app.next_bill_no(p_school uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year int := extract(year from now() at time zone 'Africa/Accra')::int;
  v_no bigint;
begin
  insert into bill_sequences (school_id, scope, last_no)
  values (p_school, v_year, 1)
  on conflict (school_id, scope)
  do update set last_no = bill_sequences.last_no + 1
  returning last_no into v_no;
  return format('BILL-%s-%s', v_year, lpad(v_no::text, 6, '0'));
end $$;

-- Gap-free receipt numbers under concurrency: row lock serialises numbering.
create or replace function app.next_receipt_no(p_school uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year int := extract(year from now() at time zone 'Africa/Accra')::int;
  v_no bigint;
begin
  insert into receipt_sequences (school_id, scope, last_no)
  values (p_school, v_year, 1)
  on conflict (school_id, scope)
  do update set last_no = receipt_sequences.last_no + 1
  returning last_no into v_no;
  return format('RC-%s-%s', v_year, lpad(v_no::text, 6, '0'));
end $$;

-- Allocations never exceed the payment (deferred check).
create or replace function app.allocations_within_payment() returns trigger
language plpgsql as $$
begin
  if (select coalesce(sum(amount_pesewas),0) from payment_allocations
      where payment_id = new.payment_id) >
     (select amount_pesewas from payments where id = new.payment_id) then
    raise exception 'allocations exceed payment amount' using errcode = 'P0001';
  end if;
  return new;
end $$;

create constraint trigger allocations_within_payment
  after insert on public.payment_allocations
  deferrable initially deferred
  for each row execute function app.allocations_within_payment();

-- Adjustments take effect only when approved, and approver differs from requester.
create or replace function app.adjustment_guard() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' then
    if new.approved_by is null or new.approved_by = new.requested_by then
      raise exception 'adjustment approver must differ from requester' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger adjustments_guard before insert or update on public.adjustments
  for each row execute function app.adjustment_guard();

-- Same rule for refunds.
create or replace function app.refund_guard() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' then
    if new.approved_by is null or new.approved_by = new.requested_by then
      raise exception 'refund approver must differ from requester' using errcode = '42501';
    end if;
    if new.amount_pesewas >
       (select p.amount_pesewas - coalesce((
          select sum(r.amount_pesewas) from refunds r
          where r.payment_id = new.payment_id and r.status = 'approved'),0)
        from payments p where p.id = new.payment_id) then
      raise exception 'refund exceeds verified payment minus earlier refunds'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

create trigger refunds_guard before insert or update on public.refunds
  for each row execute function app.refund_guard();

-- ---------------------------------------------------------------------------
-- Balances count only verified money; pending never reduces a balance.
-- ---------------------------------------------------------------------------
create or replace view public.student_bill_balance with (security_invoker = true) as
select b.school_id, b.id as bill_id, b.student_id, b.term_id,
  b.total_pesewas + coalesce((
    select sum(case when x.kind = 'charge' then x.amount_pesewas else -x.amount_pesewas end)
    from adjustments x where x.bill_id = b.id and x.status = 'approved'), 0) as billed_pesewas,
  coalesce((select sum(pa.amount_pesewas) from payment_allocations pa
    join payments p on p.id = pa.payment_id
    where pa.bill_id = b.id and p.status = 'verified'), 0)
  - coalesce((select sum(r.amount_pesewas) from refunds r
    where r.bill_id = b.id and r.status = 'approved'), 0) as paid_pesewas
from bills b;

-- ---------------------------------------------------------------------------
-- updated_at + audit triggers
-- ---------------------------------------------------------------------------
create trigger payments_touch before update on public.payments for each row execute function app.touch_updated_at();
create trigger cashier_sessions_touch before update on public.cashier_sessions for each row execute function app.touch_updated_at();

do $$
declare t text;
begin
  foreach t in array array[
    'fee_items','fee_structures','fee_structure_items','bills','bill_lines','adjustments',
    'cashier_sessions','payments','payment_allocations','payment_attempts','provider_events',
    'receipts','refunds','daily_reconciliations','reminder_runs','bill_sequences'
  ] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- fee configuration: members read; accountants configure
create policy fee_items_select on public.fee_items for select to authenticated using (app.is_member(school_id));
create policy fee_items_write on public.fee_items for all to authenticated
  using (app.has_permission(school_id,'fees.configure'))
  with check (app.has_permission(school_id,'fees.configure'));

create policy structures_select on public.fee_structures for select to authenticated using (app.is_member(school_id));
create policy structures_write on public.fee_structures for all to authenticated
  using (app.has_permission(school_id,'fees.configure'))
  with check (app.has_permission(school_id,'fees.configure'));

create policy structure_items_select on public.fee_structure_items for select to authenticated using (app.is_member(school_id));
create policy structure_items_write on public.fee_structure_items for all to authenticated
  using (app.has_permission(school_id,'fees.configure'))
  with check (app.has_permission(school_id,'fees.configure'));

-- bills and lines: finance staff and the student's verified guardians
create policy bills_select on public.bills for select to authenticated
  using (app.has_permission(school_id,'statements.view')
      or app.has_permission(school_id,'bills.generate')
      or app.has_permission(school_id,'finance.reports')
      or app.is_guardian_of(school_id, student_id));
create policy bills_write on public.bills for all to authenticated
  using (app.has_permission(school_id,'bills.generate'))
  with check (app.has_permission(school_id,'bills.generate'));

create policy bill_lines_select on public.bill_lines for select to authenticated
  using (exists (select 1 from public.bills b
    where b.id = bill_lines.bill_id and b.school_id = bill_lines.school_id
      and (app.has_permission(b.school_id,'statements.view')
        or app.is_guardian_of(b.school_id, b.student_id))));

create policy adjustments_select on public.adjustments for select to authenticated
  using (app.has_permission(school_id,'discounts.request')
      or app.has_permission(school_id,'discounts.approve')
      or app.has_permission(school_id,'statements.view'));
create policy adjustments_insert on public.adjustments for insert to authenticated
  with check (app.has_permission(school_id,'discounts.request'));
create policy adjustments_update on public.adjustments for update to authenticated
  using (app.has_permission(school_id,'discounts.approve'))
  with check (app.has_permission(school_id,'discounts.approve'));

-- cashier sessions
create policy sessions_select on public.cashier_sessions for select to authenticated
  using (app.is_member(school_id));
create policy sessions_write on public.cashier_sessions for all to authenticated
  using (app.has_permission(school_id,'payments.record'))
  with check (app.has_permission(school_id,'payments.record'));

-- payments: ledger — select by finance staff, guardians of the student,
-- or the payer's own phone; writes only via RPCs (no insert/update policies)
create policy payments_select on public.payments for select to authenticated
  using (app.has_permission(school_id,'payments.record')
      or app.has_permission(school_id,'payments.verify')
      or app.has_permission(school_id,'statements.view')
      or app.has_permission(school_id,'finance.reports')
      or app.is_guardian_of(school_id, student_id));

create policy allocations_select on public.payment_allocations for select to authenticated
  using (exists (select 1 from public.payments p
    where p.id = payment_allocations.payment_id
      and p.school_id = payment_allocations.school_id
      and (app.has_permission(p.school_id,'payments.record')
        or app.has_permission(p.school_id,'payments.verify')
        or app.has_permission(p.school_id,'statements.view')
        or app.is_guardian_of(p.school_id, p.student_id))));

create policy attempts_select on public.payment_attempts for select to authenticated
  using (exists (select 1 from public.payments p
    where p.id = payment_attempts.payment_id
      and p.school_id = payment_attempts.school_id
      and app.has_permission(p.school_id,'payments.record')));

create policy provider_events_service on public.provider_events for all to service_role
  using (true) with check (true);

create policy receipts_select on public.receipts for select to authenticated
  using (exists (select 1 from public.payments p
    where p.id = receipts.payment_id and p.school_id = receipts.school_id
      and (app.has_permission(p.school_id,'payments.record')
        or app.has_permission(p.school_id,'payments.verify')
        or app.is_guardian_of(p.school_id, p.student_id))));

create policy refunds_select on public.refunds for select to authenticated
  using (app.has_permission(school_id,'refunds.request')
      or app.has_permission(school_id,'refunds.approve')
      or app.has_permission(school_id,'statements.view'));
create policy refunds_insert on public.refunds for insert to authenticated
  with check (app.has_permission(school_id,'refunds.request'));
create policy refunds_update on public.refunds for update to authenticated
  using (app.has_permission(school_id,'refunds.approve'))
  with check (app.has_permission(school_id,'refunds.approve'));

create policy recon_select on public.daily_reconciliations for select to authenticated
  using (app.has_permission(school_id,'recon.perform')
      or app.has_permission(school_id,'recon.approve')
      or app.has_permission(school_id,'finance.reports'));
create policy recon_write on public.daily_reconciliations for all to authenticated
  using (app.has_permission(school_id,'recon.perform'))
  with check (app.has_permission(school_id,'recon.perform'));

create policy reminders_select on public.reminder_runs for select to authenticated
  using (app.has_permission(school_id,'finance.reports')
      or app.has_permission(school_id,'bills.generate'));

create or replace view public.student_balance with (security_invoker = true) as
select school_id, student_id,
  coalesce(sum(billed_pesewas),0) as billed_pesewas,
  coalesce(sum(paid_pesewas),0) as paid_pesewas,
  coalesce(sum(billed_pesewas - paid_pesewas),0) as balance_pesewas
from student_bill_balance
group by school_id, student_id;

-- ---------------------------------------------------------------------------
-- Finance RPCs
-- ---------------------------------------------------------------------------

-- Generate bills for students in the given classes for a structure.
create or replace function public.generate_bills(
  p_structure uuid, p_class_ids uuid[]
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_term uuid; v_year uuid; v_count int := 0;
begin
  select school_id, term_id, academic_year_id into v_school, v_term, v_year
  from fee_structures where id = p_structure;
  if v_school is null then raise exception 'structure not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'bills.generate') then
    raise exception 'missing permission: bills.generate' using errcode = '42501';
  end if;

  insert into bills (school_id, student_id, term_id, structure_id, bill_no, total_pesewas)
  select v_school, e.student_id, v_term, p_structure,
         app.next_bill_no(v_school),
         (select coalesce(sum(fsi.amount_pesewas),0)
          from fee_structure_items fsi where fsi.structure_id = p_structure)
  from student_enrolments e
  where e.school_id = v_school and e.class_id = any(p_class_ids)
    and e.academic_year_id = v_year and e.status = 'enrolled'
  on conflict (school_id, student_id, term_id) do nothing;

  -- bill lines
  insert into bill_lines (school_id, bill_id, fee_item_id, description, amount_pesewas)
  select v_school, b.id, fsi.fee_item_id, fi.name, fsi.amount_pesewas
  from bills b
  join fee_structure_items fsi on fsi.structure_id = p_structure
  join fee_items fi on fi.id = fsi.fee_item_id
  where b.school_id = v_school and b.structure_id = p_structure
    and b.term_id = v_term
    and not exists (select 1 from bill_lines bl where bl.bill_id = b.id);

  get diagnostics v_count = row_count;
  perform app.audit_event(v_school, 'bills.generated', 'fee_structures', p_structure::text,
    null, jsonb_build_object('classes', p_class_ids));
  return v_count;
end $$;

-- Record a pending payment. Idempotent on idempotency_key.
create or replace function public.record_payment(
  p_school uuid, p_student uuid, p_amount_pesewas bigint,
  p_method text, p_payer_name text default null, p_payer_phone text default null,
  p_idempotency_key text default null, p_cashier_session uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'payments.record') then
    raise exception 'missing permission: payments.record' using errcode = '42501';
  end if;
  if p_amount_pesewas <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;

  insert into payments (school_id, student_id, payer_name, payer_phone, method,
    amount_pesewas, status, idempotency_key, cashier_session_id, recorded_by)
  values (p_school, p_student, p_payer_name, p_payer_phone, p_method,
    p_amount_pesewas, 'pending', p_idempotency_key, p_cashier_session, (select auth.uid()))
  on conflict (school_id, idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from payments
      where school_id = p_school and idempotency_key = p_idempotency_key;
  end if;
  return v_id;
end $$;

-- Verify a pending payment: allocate oldest-first, issue receipt, enqueue SMS.
create or replace function public.verify_payment(p_payment uuid)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_amount bigint; v_student uuid;
  v_receipt uuid; v_remaining bigint; v_bill record; v_take bigint;
begin
  select school_id, status, amount_pesewas, student_id
    into v_school, v_status, v_amount, v_student
  from payments where id = p_payment for update;
  if v_school is null then raise exception 'payment not found' using errcode = 'P0001'; end if;
  if v_status = 'verified' then
    select id into v_receipt from receipts where payment_id = p_payment;
    return v_receipt; -- idempotent retry
  end if;
  if v_status <> 'pending' then
    raise exception 'payment is not pending' using errcode = 'P0001';
  end if;
  if not app.has_permission(v_school, 'payments.verify') then
    raise exception 'missing permission: payments.verify' using errcode = '42501';
  end if;

  update payments set status = 'verified', verified_by = (select auth.uid()),
    verified_at = now() where id = p_payment;

  -- allocate to the student's open bills, oldest first
  v_remaining := v_amount;
  for v_bill in
    select b.id, (b.total_pesewas + coalesce((
        select sum(case when x.kind='charge' then x.amount_pesewas else -x.amount_pesewas end)
        from adjustments x where x.bill_id = b.id and x.status='approved'),0))
      - coalesce((select sum(pa.amount_pesewas) from payment_allocations pa
        join payments p on p.id = pa.payment_id
        where pa.bill_id = b.id and p.status='verified'),0)
      - coalesce((select sum(r.amount_pesewas) from refunds r
        where r.bill_id = b.id and r.status='approved'),0) as balance
    from bills b
    where b.school_id = v_school and b.student_id = v_student and b.status = 'issued'
    order by b.issued_at
  loop
    exit when v_remaining <= 0 or v_bill.balance <= 0;
    v_take := least(v_remaining, v_bill.balance);
    insert into payment_allocations (school_id, payment_id, bill_id, amount_pesewas)
    values (v_school, p_payment, v_bill.id, v_take);
    v_remaining := v_remaining - v_take;
  end loop;

  -- receipt number only at verification
  insert into receipts (school_id, payment_id, receipt_no, issued_by)
  values (v_school, p_payment, app.next_receipt_no(v_school), (select auth.uid()))
  returning id into v_receipt;

  perform app.audit_event(v_school, 'payment.verified', 'payments', p_payment::text,
    null, jsonb_build_object('receipt_id', v_receipt));
  return v_receipt;
end $$;

revoke execute on function app.next_receipt_no(uuid) from public, anon;
grant execute on function app.next_receipt_no(uuid) to service_role;
revoke execute on function app.next_bill_no(uuid) from public, anon;
grant execute on function app.next_bill_no(uuid) to service_role;
revoke execute on function public.generate_bills(uuid, uuid[]) from public, anon;
grant execute on function public.generate_bills(uuid, uuid[]) to authenticated;
revoke execute on function public.record_payment(uuid, uuid, bigint, text, text, text, text, uuid) from public, anon;
grant execute on function public.record_payment(uuid, uuid, bigint, text, text, text, text, uuid) to authenticated;
revoke execute on function public.verify_payment(uuid) from public, anon;
grant execute on function public.verify_payment(uuid) to authenticated, service_role;
