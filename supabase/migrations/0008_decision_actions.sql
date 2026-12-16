-- 0008_decision_actions.sql
-- Write-side RPCs for the executive approvals queue, plus a corrected
-- approvals_queue that only lists items the caller can actually decide
-- (marks.approve, not marks.review) and never the caller's own submissions.

-- ---------------------------------------------------------------------------
-- Adjustments (discounts / waivers / charges)
-- ---------------------------------------------------------------------------
create or replace function public.decide_adjustment(
  p_adjustment uuid, p_decision text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_requested_by uuid;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  select school_id, status, requested_by into v_school, v_status, v_requested_by
  from adjustments where id = p_adjustment for update;
  if v_school is null then raise exception 'adjustment not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'discounts.approve') then
    raise exception 'missing permission: discounts.approve' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'adjustment is not pending' using errcode = 'P0001';
  end if;
  if p_decision = 'approved' and v_requested_by = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
  end if;

  update adjustments
    set status = p_decision,
        approved_by = case when p_decision = 'approved' then (select auth.uid()) else approved_by end,
        decided_at = now()
    where id = p_adjustment;
  perform app.audit_event(v_school, 'adjustment.' || p_decision, 'adjustments',
    p_adjustment::text, null, null);
end $$;

revoke execute on function public.decide_adjustment(uuid, text) from public, anon;
grant execute on function public.decide_adjustment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Refunds
-- ---------------------------------------------------------------------------
create or replace function public.decide_refund(
  p_refund uuid, p_decision text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_requested_by uuid;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  select school_id, status, requested_by into v_school, v_status, v_requested_by
  from refunds where id = p_refund for update;
  if v_school is null then raise exception 'refund not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'refunds.approve') then
    raise exception 'missing permission: refunds.approve' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'refund is not pending' using errcode = 'P0001';
  end if;
  if p_decision = 'approved' and v_requested_by = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
  end if;

  update refunds
    set status = p_decision,
        approved_by = case when p_decision = 'approved' then (select auth.uid()) else approved_by end,
        decided_at = now()
    where id = p_refund;
  perform app.audit_event(v_school, 'refund.' || p_decision, 'refunds',
    p_refund::text, null, null);
end $$;

revoke execute on function public.decide_refund(uuid, text) from public, anon;
grant execute on function public.decide_refund(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Mark corrections: approving applies the proposed score/status to the mark.
-- ---------------------------------------------------------------------------
create or replace function public.decide_mark_correction(
  p_correction uuid, p_decision text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_requested_by uuid;
  v_mark uuid; v_new_score numeric; v_new_status text;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  select school_id, status, requested_by, mark_id, new_score, new_status
    into v_school, v_status, v_requested_by, v_mark, v_new_score, v_new_status
  from mark_corrections where id = p_correction for update;
  if v_school is null then raise exception 'correction not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'marks.correction.approve') then
    raise exception 'missing permission: marks.correction.approve' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'correction is not pending' using errcode = 'P0001';
  end if;
  if p_decision = 'approved' and v_requested_by = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
  end if;

  if p_decision = 'approved' then
    update marks
      set score = v_new_score, status = v_new_status,
          reason = (select reason from mark_corrections where id = p_correction),
          version = version + 1, updated_at = now()
      where school_id = v_school and id = v_mark;
  end if;

  update mark_corrections
    set status = p_decision,
        approved_by = case when p_decision = 'approved' then (select auth.uid()) else approved_by end,
        decided_at = now()
    where id = p_correction;
  perform app.audit_event(v_school, 'mark_correction.' || p_decision, 'mark_corrections',
    p_correction::text, null, null);
end $$;

revoke execute on function public.decide_mark_correction(uuid, text) from public, anon;
grant execute on function public.decide_mark_correction(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Payments: verify_payment() approves; this rejects a pending payment
-- (provider mismatch, duplicate, suspected fraud). pending -> failed only.
-- ---------------------------------------------------------------------------
create or replace function public.reject_payment(
  p_payment uuid, p_reason text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text;
begin
  select school_id, status into v_school, v_status
  from payments where id = p_payment for update;
  if v_school is null then raise exception 'payment not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'payments.verify') then
    raise exception 'missing permission: payments.verify' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'payment is not pending' using errcode = 'P0001';
  end if;

  update payments set status = 'failed', failure_reason = p_reason,
    verified_by = (select auth.uid()), verified_at = now()
    where id = p_payment;
  perform app.audit_event(v_school, 'payment.rejected', 'payments',
    p_payment::text, null, jsonb_build_object('reason', p_reason));
end $$;

revoke execute on function public.reject_payment(uuid, text) from public, anon;
grant execute on function public.reject_payment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Corrected approvals queue: the marks branch requires marks.approve (the
-- permission review_mark_sheet actually checks) and excludes sheets the
-- caller submitted themselves (separation of duties).
-- ---------------------------------------------------------------------------
create or replace function public.approvals_queue(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  with items as (
    select * from (
      select a.id, 'Discount / adjustment'::text as category,
             'Adjustment (' || a.kind || ') on bill ' || b.bill_no as title,
             a.amount_pesewas, a.created_at, 'discounts.approve'::text as permission,
             'adjustments'::text as ref_kind, a.id as ref_id,
             p.full_name as requested_by_name
      from adjustments a
      join bills b on b.school_id = a.school_id and b.id = a.bill_id
      left join profiles p on p.id = a.requested_by
      where a.school_id = p_school and a.status = 'pending'
        and app.has_permission(p_school, 'discounts.approve')

      union all
      select r.id, 'Refund',
             'Refund of ' || r.amount_pesewas || ' pesewas — ' || coalesce(r.reason, 'payment refund'),
             r.amount_pesewas, r.created_at, 'refunds.approve',
             'refunds', r.id, p.full_name
      from refunds r
      left join profiles p on p.id = r.requested_by
      where r.school_id = p_school and r.status = 'pending'
        and app.has_permission(p_school, 'refunds.approve')

      union all
      select p.id, 'Payment verification',
             'Payment to verify — ' || p.method || ' ' || p.amount_pesewas || ' pesewas',
             p.amount_pesewas, p.created_at, 'payments.verify',
             'payments', p.id, coalesce(p.payer_name, pr.full_name)
      from payments p
      left join profiles pr on pr.id = p.recorded_by
      where p.school_id = p_school and p.status = 'pending'
        and app.has_permission(p_school, 'payments.verify')

      union all
      select mc.id, 'Mark correction',
             'Mark correction — ' || coalesce(mc.reason, 'score change request'),
             null::bigint, mc.created_at, 'marks.correction.approve',
             'mark_corrections', mc.id, p.full_name
      from mark_corrections mc
      left join profiles p on p.id = mc.requested_by
      where mc.school_id = p_school and mc.status = 'pending'
        and app.has_permission(p_school, 'marks.correction.approve')

      union all
      select ms.id, 'Marks review',
             'Mark sheet submitted — ' || c.name || ' · ' || subj.name,
             null::bigint, ms.submitted_at, 'marks.approve',
             'mark_sheets', ms.id, p.full_name
      from mark_sheets ms
      join class_subjects cs on cs.school_id = ms.school_id and cs.id = ms.class_subject_id
      join subjects subj on subj.school_id = cs.school_id and subj.id = cs.subject_id
      join classes c on c.school_id = cs.school_id and c.id = cs.class_id
      left join profiles p on p.id = ms.submitted_by
      where ms.school_id = p_school and ms.status = 'submitted'
        and ms.submitted_by is distinct from auth.uid()
        and app.has_permission(p_school, 'marks.approve')
    ) u
  )
  select coalesce(jsonb_agg(row_to_json(items)::jsonb order by items.created_at desc), '[]'::jsonb)
  into v
  from (select * from items order by created_at desc limit 50) items;

  return v;
end $$;

revoke execute on function public.approvals_queue(uuid) from public, anon;
grant execute on function public.approvals_queue(uuid) to authenticated;
