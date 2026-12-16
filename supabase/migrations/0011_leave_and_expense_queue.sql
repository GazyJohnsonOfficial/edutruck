-- 0011_leave_and_expense_queue.sql
-- Staff leave requests (HR module basics) and pending expenses in the
-- executive approvals queue.

-- ---------------------------------------------------------------------------
-- Leave requests
-- ---------------------------------------------------------------------------
create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  starts_on date not null,
  ends_on date not null,
  reason text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  requested_by uuid not null default auth.uid(),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (school_id, id),
  foreign key (school_id, membership_id)
    references public.school_memberships (school_id, id)
);
create index leave_requests_school on public.leave_requests (school_id, status);

alter table public.leave_requests enable row level security;

create policy leave_select on public.leave_requests for select to authenticated
  using (app.has_permission(school_id,'leave.approve')
      or app.has_permission(school_id,'staff.view')
      or exists (select 1 from school_memberships m
        where m.school_id = leave_requests.school_id
          and m.id = leave_requests.membership_id
          and m.user_id = (select auth.uid())));
create policy leave_insert on public.leave_requests for insert to authenticated
  with check (app.has_permission(school_id,'self.leave')
      and exists (select 1 from school_memberships m
        where m.school_id = leave_requests.school_id
          and m.id = leave_requests.membership_id
          and m.user_id = (select auth.uid())));
create policy leave_update on public.leave_requests for update to authenticated
  using (app.has_permission(school_id,'leave.approve'))
  with check (app.has_permission(school_id,'leave.approve'));

create trigger leave_requests_audit after insert or update or delete on public.leave_requests
  for each row execute function app.audit_row();

create or replace function public.decide_leave(
  p_leave uuid, p_decision text, p_note text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_status text; v_requested_by uuid;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'decision must be approved or rejected' using errcode = '22023';
  end if;
  select school_id, status, requested_by into v_school, v_status, v_requested_by
  from leave_requests where id = p_leave for update;
  if v_school is null then raise exception 'leave request not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'leave.approve') then
    raise exception 'missing permission: leave.approve' using errcode = '42501';
  end if;
  if v_status <> 'pending' then
    raise exception 'leave request is not pending' using errcode = 'P0001';
  end if;
  if v_requested_by = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
  end if;

  update leave_requests
    set status = p_decision, decided_by = (select auth.uid()),
        decided_at = now(), decision_note = p_note
    where id = p_leave;
  perform app.audit_event(v_school, 'leave.' || p_decision, 'leave_requests',
    p_leave::text, null, null);
end $$;

revoke execute on function public.decide_leave(uuid, text, text) from public, anon;
grant execute on function public.decide_leave(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Approvals queue: add pending expenses (expenses.approve branch).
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

      union all
      select ex.id, 'Expense approval',
             'Expense — ' || ex.description || coalesce(' (' || ex.cost_center || ')', ''),
             ex.amount_pesewas, ex.created_at, 'expenses.approve',
             'expenses', ex.id, p.full_name
      from expenses ex
      left join profiles p on p.id = ex.requested_by
      where ex.school_id = p_school and ex.status = 'pending'
        and app.has_permission(p_school, 'expenses.approve')
    ) u
  )
  select coalesce(jsonb_agg(row_to_json(items)::jsonb order by items.created_at desc), '[]'::jsonb)
  into v
  from (select * from items order by created_at desc limit 50) items;

  return v;
end $$;

revoke execute on function public.approvals_queue(uuid) from public, anon;
grant execute on function public.approvals_queue(uuid) to authenticated;
