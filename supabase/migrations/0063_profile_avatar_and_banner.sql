-- 0063_profile_avatar_and_banner.sql
-- Adds customizable profile avatar_url & banner_url on public.profiles,
-- includes them in finance_workspace_feed & hr_workspace_feed, and adds self_update_account_media RPC.

begin;

alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists banner_url text;

create or replace function public.self_update_account_media(
  p_school uuid,
  p_avatar_url text default null,
  p_banner_url text default null,
  p_clear_avatar boolean default false,
  p_clear_banner boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_avatar text;
  v_banner text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.school_memberships sm
    where sm.school_id = p_school and sm.user_id = v_uid and sm.status = 'active'
  ) then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  if length(coalesce(p_avatar_url, '')) > 750000 or length(coalesce(p_banner_url, '')) > 1200000 then
    raise exception 'image payload too large' using errcode = '22023';
  end if;

  update public.profiles
  set avatar_url = case
        when p_clear_avatar then null
        when p_avatar_url is not null then nullif(trim(p_avatar_url), '')
        else avatar_url
      end,
      banner_url = case
        when p_clear_banner then null
        when p_banner_url is not null then nullif(trim(p_banner_url), '')
        else banner_url
      end
  where id = v_uid
  returning coalesce(avatar_url, ''), coalesce(banner_url, '') into v_avatar, v_banner;

  perform app.audit_event(p_school, 'account.media_updated', 'profiles', v_uid::text);

  return jsonb_build_object('avatarUrl', v_avatar, 'bannerUrl', v_banner);
end $$;

grant execute on function public.self_update_account_media(uuid, text, text, boolean, boolean) to authenticated;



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
  v_school_id uuid;
  v_school_name text;
  v_year_id uuid;
  v_year_name text;
  v_term_id uuid;
  v_term_name text;
  v_term_starts date;
  v_term_ends date;
  v_prof_id uuid;
  v_prof_name text;
  v_prof_email text;
  v_prof_phone text;
  v_prof_avatar text;
  v_prof_banner text;
  v_membership_id uuid;
  v_mfa_enabled boolean := false;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'payments.record')
     and not app.has_permission(p_school, 'fees.configure') then
    raise exception 'missing permission: dashboard.finance' using errcode = '42501';
  end if;

  select id, name into v_school_id, v_school_name
  from public.schools where id = p_school;
  if v_school_id is null then
    raise exception 'school not found' using errcode = 'P0002';
  end if;

  select id, full_name, email, phone_e164, avatar_url, banner_url
  into v_prof_id, v_prof_name, v_prof_email, v_prof_phone, v_prof_avatar, v_prof_banner
  from public.profiles where id = v_uid;

  select id into v_membership_id
  from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active'
  limit 1;

  select exists (
    select 1 from auth.mfa_factors f where f.user_id = v_uid
  ) into v_mfa_enabled;

  select id, name into v_year_id, v_year_name
  from public.academic_years
  where school_id = p_school and is_current = true
  order by starts_on desc limit 1;

  if v_year_id is not null then
    select id, name, starts_on, ends_on
    into v_term_id, v_term_name, v_term_starts, v_term_ends
    from public.terms
    where school_id = p_school and academic_year_id = v_year_id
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
        'id', v_school_id,
        'name', v_school_name,
        'academicYear', coalesce(v_year_name, ''),
        'academicYearId', v_year_id,
        'currentTerm', coalesce(v_term_name, ''),
        'termId', v_term_id,
        'startsOn', v_term_starts,
        'endsOn', v_term_ends
      ),
      'profile', jsonb_build_object(
        'userId', v_prof_id,
        'membershipId', v_membership_id,
        'fullName', coalesce(v_prof_name, 'Accountant'),
        'email', coalesce(v_prof_email, ''),
        'phone', coalesce(v_prof_phone, ''),
        'avatarUrl', coalesce(v_prof_avatar, ''),
        'bannerUrl', coalesce(v_prof_banner, ''),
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
  v_school_id uuid;
  v_school_name text;
  v_prof_id uuid;
  v_prof_name text;
  v_prof_email text;
  v_prof_phone text;
  v_prof_avatar text;
  v_prof_banner text;
  v_membership_id uuid;
  v_mfa_enabled boolean := false;
  v_can_comp boolean := app.has_permission(p_school, 'payroll.view');
  v_ssnit_emp numeric := 5.5;
  v_ssnit_er numeric := 13.0;
  v_paye_pct numeric := 10.0;
  v_tier3_pct numeric := 0.0;
  v_att_ded boolean := false;
begin
  if not app.has_permission(p_school, 'dashboard.hr')
     and not app.has_permission(p_school, 'staff.view')
     and not app.has_permission(p_school, 'payroll.view') then
    raise exception 'missing permission: dashboard.hr' using errcode = '42501';
  end if;

  select id, name into v_school_id, v_school_name from public.schools where id = p_school;
  if v_school_id is null then raise exception 'school not found' using errcode = 'P0002'; end if;

  select id, full_name, email, phone_e164, avatar_url, banner_url
  into v_prof_id, v_prof_name, v_prof_email, v_prof_phone, v_prof_avatar, v_prof_banner
  from public.profiles where id = v_uid;

  select id into v_membership_id
  from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active'
  limit 1;

  select exists (select 1 from auth.mfa_factors f where f.user_id = v_uid) into v_mfa_enabled;

  select
    coalesce(ps.ssnit_employee_pct, 5.5),
    coalesce(ps.ssnit_employer_pct, 13.0),
    coalesce(ps.paye_standard_pct, 10.0),
    coalesce(ps.tier3_pct, 0.0),
    coalesce(ps.attendance_deduction_enabled, false)
  into v_ssnit_emp, v_ssnit_er, v_paye_pct, v_tier3_pct, v_att_ded
  from public.payroll_settings ps
  where ps.school_id = p_school;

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
      'school', jsonb_build_object('id', v_school_id, 'name', v_school_name),
      'profile', jsonb_build_object(
        'userId', v_prof_id,
        'membershipId', v_membership_id,
        'fullName', coalesce(v_prof_name, 'HR Manager'),
        'email', coalesce(v_prof_email, ''),
        'phone', coalesce(v_prof_phone, ''),
        'avatarUrl', coalesce(v_prof_avatar, ''),
        'bannerUrl', coalesce(v_prof_banner, ''),
        'aal', v_aal,
        'mfaEnabled', v_mfa_enabled,
        'compensationUnlocked', v_can_comp
      ),
      'payrollSettings', jsonb_build_object(
        'ssnitEmployeePct', coalesce(v_ssnit_emp, 5.5),
        'ssnitEmployerPct', coalesce(v_ssnit_er, 13.0),
        'payeStandardPct', coalesce(v_paye_pct, 10.0),
        'tier3Pct', coalesce(v_tier3_pct, 0.0),
        'attendanceDeductionEnabled', coalesce(v_att_ded, false)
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

commit;
