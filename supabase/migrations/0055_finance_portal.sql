-- 0055_finance_portal.sql
-- Phase 4: Complete Fees, Billing, Payments, Cashier Sessions, Receipts,
-- Adjustments, Refunds, Daily Reconciliation & Arrears Reminders Portal.

begin;

-- ---------------------------------------------------------------------------
-- 1. Schema extensions for Phase 4 fee variants, categories, reprints & matching
-- ---------------------------------------------------------------------------
alter table public.fee_items
  add column if not exists category text not null default 'tuition';

alter table public.fee_structures
  add column if not exists student_type text not null default 'all'
    check (student_type in ('all','new','continuing')),
  add column if not exists due_on date;

alter table public.payments
  add column if not exists reference text,
  add column if not exists is_unmatched boolean not null default false;

alter table public.receipts
  add column if not exists reprint_count int not null default 0;

-- Ensure core Finance permission grants match Phase 4 role model
insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'dashboard.finance', 'fees.configure', 'bills.generate', 'statements.view',
  'discounts.request', 'payments.record', 'payments.verify', 'receipts.issue',
  'refunds.request', 'recon.perform', 'finance.reports', 'reports.export',
  'classes.view', 'calendar.view', 'students.view',
  'self.profile', 'self.leave', 'self.payslips'
]) as k
where r.key in ('accountant', 'bursar', 'cashier') or r.name ilike '%Accountant%'
on conflict (role_id, permission_key) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Main Finance Workspace Feed RPC
-- ---------------------------------------------------------------------------
create or replace function public.finance_workspace_feed(p_school uuid)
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
  v_year record;
  v_term record;
  v_profile record;
  v_membership_id uuid;
  v_mfa_enabled boolean := false;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'payments.record')
     and not app.has_permission(p_school, 'fees.configure') then
    raise exception 'missing permission: dashboard.finance' using errcode = '42501';
  end if;

  select id, name into v_school from public.schools where id = p_school;
  if v_school.id is null then
    raise exception 'school not found' using errcode = 'P0002';
  end if;

  select id, full_name, email, phone_e164 as phone into v_profile
  from public.profiles where id = v_uid;

  select id into v_membership_id
  from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active'
  limit 1;

  select exists (
    select 1 from auth.mfa_factors f where f.user_id = v_uid
  ) into v_mfa_enabled;

  select id, name into v_year
  from public.academic_years
  where school_id = p_school and is_current = true
  order by starts_on desc limit 1;

  if v_year.id is not null then
    select id, name, starts_on, ends_on into v_term
    from public.terms
    where school_id = p_school and academic_year_id = v_year.id
    order by (starts_on <= current_date and ends_on >= current_date) desc, ordinal desc
    limit 1;
  end if;

  return (
    with
    levels_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id,
        'name', l.name,
        'ordinal', l.ordinal
      ) order by l.ordinal), '[]'::jsonb) as items
      from public.levels l
      where l.school_id = p_school
    ),
    classes_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', c.name || case when c.stream <> '' then ' ' || c.stream else '' end,
        'levelId', c.level_id,
        'levelName', coalesce(lv.name, '')
      ) order by lv.ordinal nulls last, c.name), '[]'::jsonb) as items
      from public.classes c
      left join public.levels lv on lv.id = c.level_id and lv.school_id = c.school_id
      where c.school_id = p_school and coalesce(c.archived, false) = false
    ),
    years_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', y.id,
        'name', y.name,
        'isCurrent', y.is_current
      ) order by y.starts_on desc), '[]'::jsonb) as items
      from public.academic_years y
      where y.school_id = p_school
    ),
    terms_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'academicYearId', t.academic_year_id,
        'startsOn', t.starts_on,
        'endsOn', t.ends_on,
        'status', t.status
      ) order by t.starts_on desc), '[]'::jsonb) as items
      from public.terms t
      where t.school_id = p_school
    ),
    fee_items_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', fi.id,
        'code', fi.code,
        'name', fi.name,
        'category', fi.category,
        'isOptional', fi.is_optional
      ) order by fi.name), '[]'::jsonb) as items
      from public.fee_items fi
      where fi.school_id = p_school
    ),
    structures_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', fs.id,
        'name', fs.name,
        'academicYearId', fs.academic_year_id,
        'academicYearName', coalesce(ay.name, ''),
        'termId', fs.term_id,
        'termName', coalesce(tm.name, ''),
        'levelId', fs.level_id,
        'levelName', coalesce(lv.name, 'All Levels'),
        'classId', fs.class_id,
        'className', coalesce(cl.name, 'All Classes in Level'),
        'studentType', fs.student_type,
        'dueOn', fs.due_on,
        'status', fs.status,
        'totalPesewas', coalesce((select sum(fsi.amount_pesewas) from public.fee_structure_items fsi where fsi.structure_id = fs.id), 0),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', fsi.id,
            'feeItemId', fsi.fee_item_id,
            'feeItemName', fi.name,
            'feeItemCode', fi.code,
            'isOptional', fi.is_optional,
            'amountPesewas', fsi.amount_pesewas,
            'dueOn', fsi.due_on
          ) order by fi.name)
          from public.fee_structure_items fsi
          join public.fee_items fi on fi.id = fsi.fee_item_id and fi.school_id = fsi.school_id
          where fsi.structure_id = fs.id and fsi.school_id = fs.school_id
        ), '[]'::jsonb)
      ) order by fs.created_at desc), '[]'::jsonb) as items
      from public.fee_structures fs
      left join public.academic_years ay on ay.id = fs.academic_year_id
      left join public.terms tm on tm.id = fs.term_id
      left join public.levels lv on lv.id = fs.level_id
      left join public.classes cl on cl.id = fs.class_id
      where fs.school_id = p_school
    ),
    bills_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id,
        'billNo', b.bill_no,
        'studentId', b.student_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'admissionNo', st.admission_no,
        'className', coalesce(cl.name || case when cl.stream <> '' then ' ' || cl.stream else '' end, 'Unplaced'),
        'termId', b.term_id,
        'termName', coalesce(tm.name, ''),
        'structureName', coalesce(fs.name, 'Custom Bill'),
        'status', b.status,
        'issuedAt', b.issued_at,
        'rawTotalPesewas', b.total_pesewas,
        'billedPesewas', coalesce(sbb.billed_pesewas, b.total_pesewas),
        'paidPesewas', coalesce(sbb.paid_pesewas, 0),
        'balancePesewas', greatest(coalesce(sbb.billed_pesewas, b.total_pesewas) - coalesce(sbb.paid_pesewas, 0), 0),
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', bl.id,
            'description', bl.description,
            'amountPesewas', bl.amount_pesewas
          ) order by bl.created_at)
          from public.bill_lines bl
          where bl.bill_id = b.id and bl.school_id = b.school_id
        ), '[]'::jsonb)
      ) order by b.issued_at desc), '[]'::jsonb) as items
      from public.bills b
      join public.students st on st.id = b.student_id and st.school_id = b.school_id
      left join public.terms tm on tm.id = b.term_id
      left join public.fee_structures fs on fs.id = b.structure_id
      left join public.student_bill_balance sbb on sbb.bill_id = b.id and sbb.school_id = b.school_id
      left join public.student_enrolments se on se.student_id = st.id and se.school_id = st.school_id and se.status = 'enrolled'
      left join public.classes cl on cl.id = se.class_id
      where b.school_id = p_school
    ),
    students_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', st.id,
        'admissionNo', st.admission_no,
        'fullName', st.first_name || ' ' || st.last_name,
        'status', st.status,
        'classId', se.class_id,
        'className', coalesce(cl.name || case when cl.stream <> '' then ' ' || cl.stream else '' end, 'Unplaced'),
        'levelName', coalesce(lv.name, ''),
        'billedPesewas', coalesce(sb.billed_pesewas, 0),
        'paidPesewas', coalesce(sb.paid_pesewas, 0),
        'balancePesewas', coalesce(sb.balance_pesewas, 0),
        'primaryGuardianName', coalesce(g.full_name, 'Not linked'),
        'primaryGuardianPhone', coalesce(g.phone_e164, '')
      ) order by st.last_name, st.first_name), '[]'::jsonb) as items
      from public.students st
      left join public.student_enrolments se on se.student_id = st.id and se.school_id = st.school_id and se.status = 'enrolled'
      left join public.classes cl on cl.id = se.class_id
      left join public.levels lv on lv.id = cl.level_id
      left join public.student_balance sb on sb.student_id = st.id and sb.school_id = st.school_id
      left join lateral (
        select gr.full_name, gr.phone_e164
        from public.student_guardians gl
        join public.guardians gr on gr.id = gl.guardian_id and gr.school_id = gl.school_id
        where gl.school_id = st.school_id and gl.student_id = st.id and gl.verification_status = 'verified'
        order by gl.is_primary desc, gl.created_at asc
        limit 1
      ) g on true
      where st.school_id = p_school and st.status = 'active'
    ),
    payments_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', py.id,
        'studentId', py.student_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'admissionNo', st.admission_no,
        'payerName', coalesce(py.payer_name, ''),
        'payerPhone', coalesce(py.payer_phone, ''),
        'method', py.method,
        'amountPesewas', py.amount_pesewas,
        'status', py.status,
        'provider', py.provider,
        'providerRef', py.provider_ref,
        'reference', py.reference,
        'isUnmatched', py.is_unmatched,
        'failureReason', py.failure_reason,
        'cashierSessionId', py.cashier_session_id,
        'receiptId', rc.id,
        'receiptNo', rc.receipt_no,
        'isDuplicateReceipt', coalesce(rc.is_duplicate, false),
        'reprintCount', coalesce(rc.reprint_count, 0),
        'createdAt', py.created_at,
        'verifiedAt', py.verified_at
      ) order by py.created_at desc), '[]'::jsonb) as items
      from public.payments py
      join public.students st on st.id = py.student_id and st.school_id = py.school_id
      left join public.receipts rc on rc.payment_id = py.id and rc.school_id = py.school_id
      where py.school_id = p_school
    ),
    sessions_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', cs.id,
        'cashierMembershipId', cs.cashier_membership_id,
        'cashierName', coalesce(pr.full_name, 'Cashier'),
        'isMine', cs.cashier_membership_id = v_membership_id,
        'openedAt', cs.opened_at,
        'closedAt', cs.closed_at,
        'openingFloatPesewas', cs.opening_float_pesewas,
        'countedCashPesewas', cs.counted_cash_pesewas,
        'expectedCashPesewas', cs.expected_cash_pesewas,
        'variancePesewas', cs.variance_pesewas,
        'explanation', cs.explanation,
        'status', cs.status
      ) order by cs.opened_at desc), '[]'::jsonb) as items
      from public.cashier_sessions cs
      join public.school_memberships sm on sm.id = cs.cashier_membership_id
      join public.profiles pr on pr.id = sm.user_id
      where cs.school_id = p_school and cs.kind = 'fees'
    ),
    adjustments_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', aj.id,
        'billId', aj.bill_id,
        'billNo', b.bill_no,
        'studentName', st.first_name || ' ' || st.last_name,
        'kind', aj.kind,
        'amountPesewas', aj.amount_pesewas,
        'reason', aj.reason,
        'status', aj.status,
        'requestedByName', coalesce(pr.full_name, 'Staff'),
        'createdAt', aj.created_at,
        'decidedAt', aj.decided_at
      ) order by aj.created_at desc), '[]'::jsonb) as items
      from public.adjustments aj
      join public.bills b on b.id = aj.bill_id and b.school_id = aj.school_id
      join public.students st on st.id = b.student_id
      left join public.profiles pr on pr.id = aj.requested_by
      where aj.school_id = p_school
    ),
    refunds_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', rf.id,
        'paymentId', rf.payment_id,
        'billId', rf.bill_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'amountPesewas', rf.amount_pesewas,
        'reason', rf.reason,
        'status', rf.status,
        'requestedByName', coalesce(pr.full_name, 'Staff'),
        'createdAt', rf.created_at,
        'decidedAt', rf.decided_at
      ) order by rf.created_at desc), '[]'::jsonb) as items
      from public.refunds rf
      join public.payments py on py.id = rf.payment_id and py.school_id = rf.school_id
      join public.students st on st.id = py.student_id
      left join public.profiles pr on pr.id = rf.requested_by
      where rf.school_id = p_school
    ),
    recons_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', dr.id,
        'businessDate', dr.business_date,
        'expectedPesewas', dr.expected_pesewas,
        'countedPesewas', dr.counted_pesewas,
        'variancePesewas', dr.variance_pesewas,
        'explanation', dr.explanation,
        'status', dr.status,
        'createdAt', dr.created_at
      ) order by dr.business_date desc), '[]'::jsonb) as items
      from public.daily_reconciliations dr
      where dr.school_id = p_school
    ),
    reminders_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', rr.id,
        'kind', rr.kind,
        'sentCount', rr.sent_count,
        'costEstimatePesewas', coalesce(rr.cost_estimate_pesewas, 0),
        'createdAt', rr.created_at
      ) order by rr.created_at desc), '[]'::jsonb) as items
      from public.reminder_runs rr
      where rr.school_id = p_school
    ),
    daily_chart_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'label', to_char(d.dt, 'Mon DD'),
        'collectedPesewas', d.total_pesewas,
        'count', d.cnt
      ) order by d.dt), '[]'::jsonb) as items
      from (
        select date(py.verified_at at time zone 'Africa/Accra') as dt,
               sum(py.amount_pesewas) as total_pesewas,
               count(*) as cnt
        from public.payments py
        where py.school_id = p_school
          and py.status = 'verified'
          and py.verified_at is not null
          and py.verified_at >= now() - interval '14 days'
        group by date(py.verified_at at time zone 'Africa/Accra')
        order by dt
      ) d
    ),
    method_mix_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'method', m.method,
        'totalPesewas', m.total_pesewas,
        'count', m.cnt
      ) order by m.total_pesewas desc), '[]'::jsonb) as items
      from (
        select py.method, sum(py.amount_pesewas) as total_pesewas, count(*) as cnt
        from public.payments py
        where py.school_id = p_school and py.status = 'verified'
        group by py.method
      ) m
    ),
    audit_q as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', al.id,
        'at', al.at,
        'action', al.action,
        'tableName', al.table_name,
        'recordId', al.record_id,
        'actorName', coalesce(pr.full_name, 'System')
      ) order by al.at desc), '[]'::jsonb) as items
      from (
        select * from public.audit_log a
        where a.school_id = p_school
          and a.table_name in ('fee_items','fee_structures','bills','payments','receipts','adjustments','refunds','cashier_sessions','daily_reconciliations','reminder_runs')
        order by a.at desc limit 60
      ) al
      left join public.profiles pr on pr.id = al.actor_id
    )
    select jsonb_build_object(
      'school', jsonb_build_object(
        'id', v_school.id,
        'name', v_school.name,
        'academicYear', coalesce(v_year.name, ''),
        'academicYearId', v_year.id,
        'currentTerm', coalesce(v_term.name, ''),
        'termId', v_term.id,
        'startsOn', v_term.starts_on,
        'endsOn', v_term.ends_on
      ),
      'profile', jsonb_build_object(
        'userId', v_profile.id,
        'membershipId', v_membership_id,
        'fullName', coalesce(v_profile.full_name, 'Accountant'),
        'email', coalesce(v_profile.email, ''),
        'phone', coalesce(v_profile.phone, ''),
        'aal', v_aal,
        'mfaEnabled', v_mfa_enabled
      ),
      'academicYears', (select items from years_q),
      'terms', (select items from terms_q),
      'levels', (select items from levels_q),
      'classes', (select items from classes_q),
      'feeItems', (select items from fee_items_q),
      'feeStructures', (select items from structures_q),
      'bills', (select items from bills_q),
      'students', (select items from students_q),
      'payments', (select items from payments_q),
      'cashierSessions', (select items from sessions_q),
      'adjustments', (select items from adjustments_q),
      'refunds', (select items from refunds_q),
      'reconciliations', (select items from recons_q),
      'reminderRuns', (select items from reminders_q),
      'dailyChart', (select items from daily_chart_q),
      'methodMix', (select items from method_mix_q),
      'auditLogs', (select items from audit_q)
    )
  );
end $$;

-- ---------------------------------------------------------------------------
-- 3. Finance Write RPCs
-- ---------------------------------------------------------------------------
create or replace function public.finance_upsert_fee_item(
  p_school uuid,
  p_code text,
  p_name text,
  p_category text default 'tuition',
  p_is_optional boolean default false,
  p_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if not app.has_permission(p_school, 'fees.configure') then
    raise exception 'missing permission: fees.configure' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_code, ''))) < 2 or length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'code and name required' using errcode = '22023';
  end if;

  if p_id is not null then
    update public.fee_items
    set code = upper(trim(p_code)),
        name = trim(p_name),
        category = coalesce(nullif(trim(p_category), ''), 'tuition'),
        is_optional = coalesce(p_is_optional, false)
    where id = p_id and school_id = p_school
    returning id into v_id;
  else
    insert into public.fee_items (school_id, code, name, category, is_optional)
    values (p_school, upper(trim(p_code)), trim(p_name), coalesce(nullif(trim(p_category), ''), 'tuition'), coalesce(p_is_optional, false))
    returning id into v_id;
  end if;

  perform app.audit_event(p_school, 'fee_item.saved', 'fee_items', v_id::text, null, jsonb_build_object('code', upper(trim(p_code)), 'name', trim(p_name)));
  return v_id;
end $$;

create or replace function public.finance_save_fee_structure(
  p_school uuid,
  p_year uuid,
  p_term uuid,
  p_level uuid,
  p_class uuid,
  p_name text,
  p_student_type text default 'all',
  p_due_on date default null,
  p_status text default 'active',
  p_items jsonb default '[]'::jsonb,
  p_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_item jsonb;
begin
  if not app.has_permission(p_school, 'fees.configure') then
    raise exception 'missing permission: fees.configure' using errcode = '42501';
  end if;
  if p_status not in ('draft','active','archived') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  if p_student_type not in ('all','new','continuing') then
    raise exception 'invalid student_type' using errcode = '22023';
  end if;

  if p_id is not null then
    update public.fee_structures
    set academic_year_id = p_year,
        term_id = p_term,
        level_id = p_level,
        class_id = p_class,
        name = trim(p_name),
        student_type = p_student_type,
        due_on = p_due_on,
        status = p_status
    where id = p_id and school_id = p_school
    returning id into v_id;
    delete from public.fee_structure_items where structure_id = v_id and school_id = p_school;
  else
    insert into public.fee_structures (school_id, academic_year_id, term_id, level_id, class_id, name, student_type, due_on, status)
    values (p_school, p_year, p_term, p_level, p_class, trim(p_name), p_student_type, p_due_on, p_status)
    returning id into v_id;
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    insert into public.fee_structure_items (school_id, structure_id, fee_item_id, amount_pesewas, due_on)
    values (
      p_school,
      v_id,
      (v_item->>'feeItemId')::uuid,
      greatest((v_item->>'amountPesewas')::bigint, 0),
      p_due_on
    );
  end loop;

  perform app.audit_event(p_school, 'fee_structure.saved', 'fee_structures', v_id::text, null, jsonb_build_object('name', trim(p_name), 'status', p_status));
  return v_id;
end $$;

create or replace function public.finance_open_cashier_session(
  p_school uuid,
  p_opening_float_pesewas bigint default 0
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership uuid;
  v_id uuid;
begin
  if not app.has_permission(p_school, 'payments.record') then
    raise exception 'missing permission: payments.record' using errcode = '42501';
  end if;
  if p_opening_float_pesewas < 0 then
    raise exception 'opening float cannot be negative' using errcode = '22023';
  end if;

  select id into v_membership
  from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active' limit 1;
  if v_membership is null then
    raise exception 'active membership required' using errcode = '42501';
  end if;

  insert into public.cashier_sessions (school_id, kind, cashier_membership_id, opening_float_pesewas, status)
  values (p_school, 'fees', v_membership, p_opening_float_pesewas, 'open')
  returning id into v_id;

  perform app.audit_event(p_school, 'cashier_session.opened', 'cashier_sessions', v_id::text, null, jsonb_build_object('opening_float_pesewas', p_opening_float_pesewas));
  return v_id;
end $$;

create or replace function public.finance_close_cashier_session(
  p_school uuid,
  p_session uuid,
  p_counted_cash_pesewas bigint,
  p_explanation text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rec record;
  v_cash_collected bigint := 0;
  v_expected bigint := 0;
  v_variance bigint := 0;
begin
  if not app.has_permission(p_school, 'payments.record') and not app.has_permission(p_school, 'recon.perform') then
    raise exception 'missing permission to close cashier session' using errcode = '42501';
  end if;
  select * into v_rec from public.cashier_sessions where id = p_session and school_id = p_school for update;
  if v_rec.id is null or v_rec.status <> 'open' then
    raise exception 'open cashier session not found' using errcode = 'P0001';
  end if;

  select coalesce(sum(amount_pesewas), 0) into v_cash_collected
  from public.payments
  where school_id = p_school
    and cashier_session_id = p_session
    and method = 'cash'
    and status = 'verified';

  v_expected := coalesce(v_rec.opening_float_pesewas, 0) + v_cash_collected;
  v_variance := p_counted_cash_pesewas - v_expected;

  if v_variance <> 0 and length(trim(coalesce(p_explanation, ''))) < 4 then
    raise exception 'explanation required when counted cash differs from expected cash' using errcode = '22023';
  end if;

  update public.cashier_sessions
  set status = 'closed',
      closed_at = now(),
      counted_cash_pesewas = p_counted_cash_pesewas,
      expected_cash_pesewas = v_expected,
      variance_pesewas = v_variance,
      explanation = nullif(trim(p_explanation), '')
  where id = p_session and school_id = p_school;

  insert into public.daily_reconciliations (
    school_id, business_date, cashier_session_id, expected_pesewas, counted_pesewas, variance_pesewas, explanation, status
  )
  values (
    p_school, (now() at time zone 'Africa/Accra')::date, p_session, v_expected, p_counted_cash_pesewas, v_variance, nullif(trim(p_explanation), ''), 'open'
  )
  on conflict (school_id, business_date) do update
    set cashier_session_id = excluded.cashier_session_id,
        expected_pesewas = excluded.expected_pesewas,
        counted_pesewas = excluded.counted_pesewas,
        variance_pesewas = excluded.variance_pesewas,
        explanation = excluded.explanation,
        status = 'open';

  perform app.audit_event(p_school, 'cashier_session.closed', 'cashier_sessions', p_session::text, null, jsonb_build_object('expected', v_expected, 'counted', p_counted_cash_pesewas, 'variance', v_variance));
  return jsonb_build_object('expectedPesewas', v_expected, 'countedPesewas', p_counted_cash_pesewas, 'variancePesewas', v_variance);
end $$;

create or replace function public.finance_mark_payment_failed(
  p_school uuid,
  p_payment uuid,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.has_permission(p_school, 'payments.record') then
    raise exception 'missing permission: payments.record' using errcode = '42501';
  end if;
  update public.payments
  set status = 'failed', failure_reason = trim(coalesce(p_reason, 'Marked failed')), updated_at = now()
  where id = p_payment and school_id = p_school and status = 'pending';
  if not found then
    raise exception 'pending payment not found' using errcode = 'P0001';
  end if;
  perform app.audit_event(p_school, 'payment.failed', 'payments', p_payment::text, null, jsonb_build_object('reason', trim(p_reason)));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.finance_reprint_receipt(
  p_school uuid,
  p_receipt uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_no text;
  v_cnt int;
begin
  if not app.has_permission(p_school, 'receipts.issue') and not app.has_permission(p_school, 'payments.record') then
    raise exception 'missing permission: receipts.issue' using errcode = '42501';
  end if;

  update public.receipts
  set is_duplicate = true, reprint_count = reprint_count + 1
  where id = p_receipt and school_id = p_school
  returning receipt_no, reprint_count into v_no, v_cnt;

  if v_no is null then
    raise exception 'receipt not found' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'receipt.reprinted', 'receipts', p_receipt::text, null, jsonb_build_object('receipt_no', v_no, 'reprint_count', v_cnt));
  return jsonb_build_object('receiptNo', v_no, 'isDuplicate', true, 'reprintCount', v_cnt);
end $$;

create or replace function public.finance_request_adjustment(
  p_school uuid,
  p_bill uuid,
  p_kind text,
  p_amount_pesewas bigint,
  p_reason text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if not app.has_permission(p_school, 'discounts.request') then
    raise exception 'missing permission: discounts.request' using errcode = '42501';
  end if;
  if p_kind not in ('discount','waiver','charge') then
    raise exception 'invalid adjustment kind' using errcode = '22023';
  end if;
  if p_amount_pesewas <= 0 or length(trim(coalesce(p_reason, ''))) < 4 then
    raise exception 'positive amount and reason required' using errcode = '22023';
  end if;

  insert into public.adjustments (school_id, bill_id, kind, amount_pesewas, reason, requested_by, status)
  values (p_school, p_bill, p_kind, p_amount_pesewas, trim(p_reason), (select auth.uid()), 'pending')
  returning id into v_id;

  perform app.audit_event(p_school, 'adjustment.requested', 'adjustments', v_id::text, null, jsonb_build_object('kind', p_kind, 'amount_pesewas', p_amount_pesewas));
  return v_id;
end $$;

create or replace function public.finance_request_refund(
  p_school uuid,
  p_payment uuid,
  p_bill uuid,
  p_amount_pesewas bigint,
  p_reason text
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_pay record;
begin
  if not app.has_permission(p_school, 'refunds.request') then
    raise exception 'missing permission: refunds.request' using errcode = '42501';
  end if;
  select * into v_pay from public.payments where id = p_payment and school_id = p_school;
  if v_pay.id is null or v_pay.status <> 'verified' then
    raise exception 'only verified payments can be refunded' using errcode = 'P0001';
  end if;
  if p_amount_pesewas <= 0 or p_amount_pesewas > v_pay.amount_pesewas then
    raise exception 'invalid refund amount' using errcode = '22023';
  end if;

  insert into public.refunds (school_id, payment_id, bill_id, amount_pesewas, reason, requested_by, status)
  values (p_school, p_payment, p_bill, p_amount_pesewas, trim(p_reason), (select auth.uid()), 'pending')
  returning id into v_id;

  perform app.audit_event(p_school, 'refund.requested', 'refunds', v_id::text, null, jsonb_build_object('amount_pesewas', p_amount_pesewas));
  return v_id;
end $$;

create or replace function public.finance_send_arrears_reminders(
  p_school uuid,
  p_min_balance_pesewas bigint default 100,
  p_class_id uuid default null,
  p_message text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cnt int := 0;
  v_rec record;
  v_body text;
  v_run_id uuid;
begin
  if not app.has_permission(p_school, 'bills.generate') and not app.has_permission(p_school, 'finance.reports') then
    raise exception 'missing permission to send arrears reminders' using errcode = '42501';
  end if;

  for v_rec in
    select st.id as student_id,
           st.first_name || ' ' || st.last_name as student_name,
           sb.balance_pesewas,
           g.phone_e164 as guardian_phone
    from public.student_balance sb
    join public.students st on st.id = sb.student_id and st.school_id = sb.school_id
    left join public.student_enrolments se on se.student_id = st.id and se.school_id = st.school_id and se.status = 'enrolled'
    join lateral (
      select gr.phone_e164
      from public.student_guardians gl
      join public.guardians gr on gr.id = gl.guardian_id and gr.school_id = gl.school_id
      where gl.school_id = st.school_id and gl.student_id = st.id
        and gl.verification_status = 'verified' and coalesce(gr.phone_e164, '') <> ''
      order by gl.is_primary desc, gl.created_at asc
      limit 1
    ) g on true
    where sb.school_id = p_school
      and st.status = 'active'
      and sb.balance_pesewas >= greatest(p_min_balance_pesewas, 1)
      and (p_class_id is null or se.class_id = p_class_id)
  loop
    v_body := coalesce(
      nullif(trim(p_message), ''),
      format('Fee Reminder: Outstanding fee balance for %s is GH₵ %s. Kindly settle via the Bursar office or Parent Portal.',
        v_rec.student_name, to_char(v_rec.balance_pesewas / 100.0, 'FM9999990.00'))
    );
    insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
    values (p_school, 'sms', v_rec.guardian_phone, 'fee_arrears_reminder', jsonb_build_object('body', v_body, 'student_id', v_rec.student_id), 'pending', 'arrears:' || v_rec.student_id || ':' || to_char(now(), 'YYYYMMDDHH24MISSMS'));
    v_cnt := v_cnt + 1;
  end loop;

  insert into public.reminder_runs (school_id, kind, audience_filter, sent_count, cost_estimate_pesewas)
  values (
    p_school,
    'arrears_sms',
    jsonb_build_object('minBalancePesewas', p_min_balance_pesewas, 'classId', p_class_id),
    v_cnt,
    v_cnt * 15
  )
  returning id into v_run_id;

  perform app.audit_event(p_school, 'finance.reminders_sent', 'reminder_runs', v_run_id::text, null, jsonb_build_object('sent_count', v_cnt));
  return jsonb_build_object('runId', v_run_id, 'sentCount', v_cnt, 'costEstimatePesewas', v_cnt * 15);
end $$;

do $$
declare r record;
begin
  for r in
    select oid::regprocedure as sig
    from pg_proc
    where pronamespace = 'public'::regnamespace and proname like 'finance\_%'
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

commit;
