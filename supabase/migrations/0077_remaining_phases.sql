-- 0077_remaining_phases.sql
-- Completes all remaining EduTrack modules:
--   * Phase 9 (Staff): Storekeeper Portal (store_workspace_feed, product/stocktake/session/order fulfilment)
--   * Phase 7: Spending Controls & Procurement (suppliers, purchase_orders, department_budgets)
--   * Phase 10 (Staff): Gate Security Release, Admissions Conversion & Welfare/Health Logs
--   * Phase 11: Cross-Portal Analytics & Cumulative Student Transcripts
--   * Phase 12: Multi-School Platform Admin Portal (platform_admins, school_subscriptions, support_access_grants)
-- Plus demo credentials: store@school-a.test (DemoPass123!) and platform@edutrack.local (DemoPass123!)

begin;

-- ---------------------------------------------------------------------------
-- 0. Permissions & Roles Sync (store_staff + administrator/accountant/director/headteacher)
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'store.products.manage', 'store.sell', 'store.session.manage',
  'store.stock.receive', 'store.stock.approve', 'store.stocktake',
  'store.returns.approve', 'store.reports', 'calendar.view', 'notices.view',
  'self.profile', 'self.leave', 'self.payslips'
]) as k
where r.key = 'store_staff'
on conflict (role_id, permission_key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'suppliers.manage', 'supplier.payments.make', 'purchases.request', 'purchases.approve',
  'budgets.manage', 'expenses.create', 'expenses.approve', 'store.reports'
]) as k
where r.key in ('director', 'accountant')
on conflict (role_id, permission_key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'admissions.view', 'admissions.manage', 'admissions.decide',
  'release.record', 'release.override', 'welfare.view', 'welfare.write', 'health.view', 'safeguarding.view'
]) as k
where r.key in ('administrator', 'headteacher', 'director')
on conflict (role_id, permission_key) do nothing;

-- ---------------------------------------------------------------------------
-- 1. Phase 9: Store Extensions & Storekeeper Workspace RPCs
-- ---------------------------------------------------------------------------
alter table public.store_products
  add column if not exists reorder_level int not null default 5,
  add column if not exists barcode text default '';

create or replace function public.store_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_school record;
  v_profile record;
begin
  if not (app.has_permission(p_school, 'store.sell')
          or app.has_permission(p_school, 'store.products.manage')
          or app.has_permission(p_school, 'store.reports')
          or app.has_permission(p_school, 'dashboard.leadership')) then
    raise exception 'missing permission: store access' using errcode = '42501';
  end if;

  select id, name into v_school from public.schools where id = p_school;
  select id, full_name, email into v_profile from public.profiles where id = v_uid;

  return jsonb_build_object(
    'school', jsonb_build_object('id', v_school.id, 'name', v_school.name),
    'profile', jsonb_build_object('userId', v_uid, 'fullName', coalesce(v_profile.full_name, 'Store Staff'), 'email', coalesce(v_profile.email, '')),
    'summary', jsonb_build_object(
      'productsCount', (select count(*) from public.store_products where school_id = p_school and active),
      'lowStockCount', (select count(*) from public.store_products where school_id = p_school and active and stock_qty <= reorder_level),
      'todaySalesPesewas', (select coalesce(sum(total_pesewas), 0) from public.store_sales where school_id = p_school and status = 'completed' and created_at::date = current_date),
      'monthSalesPesewas', (select coalesce(sum(total_pesewas), 0) from public.store_sales where school_id = p_school and status = 'completed' and created_at >= date_trunc('month', current_date)),
      'pendingOrdersCount', (select count(*) from public.parent_store_orders where school_id = p_school and status in ('placed', 'preparing', 'ready'))
    ),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sp.id,
        'sku', sp.sku,
        'barcode', coalesce(sp.barcode, ''),
        'name', sp.name,
        'category', sp.category,
        'pricePesewas', sp.price_pesewas,
        'stockQty', sp.stock_qty,
        'reorderLevel', sp.reorder_level,
        'active', sp.active
      ) order by sp.category, sp.name)
      from public.store_products sp where sp.school_id = p_school
    ), '[]'::jsonb),
    'stockReceipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sr.id,
        'productName', sp.name,
        'qty', sr.qty,
        'unitCostPesewas', sr.unit_cost_pesewas,
        'note', coalesce(sr.note, ''),
        'receivedOn', sr.received_on
      ) order by sr.created_at desc)
      from public.stock_receipts sr
      join public.store_products sp on sp.id = sr.product_id and sp.school_id = sr.school_id
      where sr.school_id = p_school
    ), '[]'::jsonb),
    'sales', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ss.id,
        'totalPesewas', ss.total_pesewas,
        'status', ss.status,
        'createdAt', ss.created_at,
        'itemCount', (select coalesce(sum(ssi.qty), 0) from public.store_sale_items ssi where ssi.sale_id = ss.id)
      ) order by ss.created_at desc)
      from (select * from public.store_sales where school_id = p_school order by created_at desc limit 40) ss
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cs.id,
        'status', cs.status,
        'openingFloatPesewas', cs.opening_float_pesewas,
        'countedCashPesewas', cs.counted_cash_pesewas,
        'expectedCashPesewas', cs.expected_cash_pesewas,
        'variancePesewas', cs.variance_pesewas,
        'openedAt', cs.opened_at,
        'closedAt', cs.closed_at
      ) order by cs.opened_at desc)
      from public.cashier_sessions cs
      where cs.school_id = p_school and cs.kind = 'store'
    ), '[]'::jsonb),
    'parentOrders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'orderNo', o.order_no,
        'studentId', o.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'guardianName', coalesce(g.full_name, 'Guardian'),
        'paymentMode', o.payment_mode,
        'status', o.status,
        'totalPesewas', o.total_pesewas,
        'note', coalesce(o.note, ''),
        'createdAt', o.created_at,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('productName', oi.product_name, 'qty', oi.qty, 'lineTotalPesewas', oi.line_total_pesewas))
          from public.parent_store_order_items oi where oi.order_id = o.id
        ), '[]'::jsonb)
      ) order by o.created_at desc)
      from public.parent_store_orders o
      join public.students st on st.id = o.student_id and st.school_id = o.school_id
      left join public.guardians g on g.id = o.guardian_id
      where o.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.store_upsert_product(
  p_school uuid,
  p_id uuid,
  p_sku text,
  p_name text,
  p_category text,
  p_price_pesewas bigint,
  p_reorder_level int default 5,
  p_active boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'store.products.manage') then
    raise exception 'missing permission: store.products.manage' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.store_products (school_id, sku, name, category, price_pesewas, reorder_level, active)
    values (p_school, trim(p_sku), trim(p_name), trim(p_category), p_price_pesewas, p_reorder_level, p_active)
    returning id into v_id;
  else
    update public.store_products
    set sku = trim(p_sku), name = trim(p_name), category = trim(p_category),
        price_pesewas = p_price_pesewas, reorder_level = p_reorder_level, active = p_active
    where id = p_id and school_id = p_school
    returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.store_open_close_session(
  p_school uuid,
  p_action text,
  p_amount_pesewas bigint default 0,
  p_explanation text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_mem uuid;
  v_sess record;
  v_sales bigint := 0;
  v_id uuid;
begin
  if not app.has_permission(p_school, 'store.session.manage') and not app.has_permission(p_school, 'store.sell') then
    raise exception 'missing permission: store.session.manage' using errcode = '42501';
  end if;
  select id into v_mem from public.school_memberships where school_id = p_school and user_id = v_uid and status = 'active' limit 1;
  if v_mem is null then raise exception 'active school membership required' using errcode = '42501'; end if;

  if p_action = 'open' then
    insert into public.cashier_sessions (school_id, kind, cashier_membership_id, opening_float_pesewas, status)
    values (p_school, 'store', v_mem, greatest(p_amount_pesewas, 0), 'open')
    returning id into v_id;
    return v_id;
  else
    select * into v_sess from public.cashier_sessions
    where school_id = p_school and cashier_membership_id = v_mem and kind = 'store' and status = 'open'
    order by opened_at desc limit 1;
    if v_sess.id is null then raise exception 'no open store session' using errcode = 'P0002'; end if;

    select coalesce(sum(total_pesewas), 0) into v_sales
    from public.store_sales
    where school_id = p_school and cashier_session_id = v_sess.id and status = 'completed';

    update public.cashier_sessions
    set status = 'closed',
        closed_at = now(),
        counted_cash_pesewas = p_amount_pesewas,
        expected_cash_pesewas = v_sess.opening_float_pesewas + v_sales,
        variance_pesewas = p_amount_pesewas - (v_sess.opening_float_pesewas + v_sales),
        explanation = nullif(trim(coalesce(p_explanation, '')), '')
    where id = v_sess.id;
    return v_sess.id;
  end if;
end $$;

create or replace function public.store_update_parent_order_status(
  p_school uuid,
  p_order_id uuid,
  p_status text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ord record;
  v_line record;
begin
  if not app.has_permission(p_school, 'store.sell') and not app.has_permission(p_school, 'store.products.manage') then
    raise exception 'missing store permission' using errcode = '42501';
  end if;
  if p_status not in ('placed', 'preparing', 'ready', 'collected', 'cancelled') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  select * into v_ord from public.parent_store_orders where id = p_order_id and school_id = p_school for update;
  if v_ord.id is null then raise exception 'order not found' using errcode = 'P0002'; end if;

  if p_status = 'cancelled' and v_ord.status <> 'cancelled' then
    for v_line in select * from public.parent_store_order_items where order_id = p_order_id loop
      update public.store_products set stock_qty = stock_qty + v_line.qty where id = v_line.product_id and school_id = p_school;
    end loop;
  end if;

  update public.parent_store_orders set status = p_status, updated_at = now() where id = p_order_id;

  -- Notify guardian real-time when order is ready or collected
  if p_status in ('ready', 'collected', 'cancelled') then
    insert into public.notifications (school_id, user_id, type, title, body)
    select p_school, g.user_id, 'store',
      'Store Order ' || v_ord.order_no || ' · ' || upper(p_status),
      case p_status
        when 'ready' then 'Your school store pickup order is packed and ready at the store desk.'
        when 'collected' then 'Order ' || v_ord.order_no || ' marked as collected.'
        else 'Order ' || v_ord.order_no || ' was cancelled.'
      end
    from public.guardians g where g.id = v_ord.guardian_id and g.user_id is not null;
  end if;

  return jsonb_build_object('updated', true, 'status', p_status);
end $$;

-- ---------------------------------------------------------------------------
-- 2. Phase 7: Spending Controls, Suppliers, Purchase Orders & Budgets
-- ---------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null,
  category text not null default 'General Supplies',
  phone text,
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.department_budgets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  department text not null,
  term_label text not null default 'Term 1 2026',
  allocated_pesewas bigint not null check (allocated_pesewas >= 0),
  created_at timestamptz not null default now(),
  unique (school_id, department, term_label)
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id),
  po_no text not null,
  department text not null default 'Administration',
  description text not null,
  total_pesewas bigint not null check (total_pesewas > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'received', 'paid', 'rejected')),
  requested_by uuid default auth.uid(),
  approved_by uuid,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (school_id, po_no)
);

alter table public.suppliers enable row level security;
alter table public.department_budgets enable row level security;
alter table public.purchase_orders enable row level security;

drop policy if exists suppliers_select on public.suppliers;
create policy suppliers_select on public.suppliers for select to authenticated using (app.is_member(school_id));
drop policy if exists budgets_select on public.department_budgets;
create policy budgets_select on public.department_budgets for select to authenticated using (app.is_member(school_id));
drop policy if exists po_select on public.purchase_orders;
create policy po_select on public.purchase_orders for select to authenticated using (app.is_member(school_id));

create or replace function public.spending_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member(p_school) then raise exception 'not a school member' using errcode = '42501'; end if;
  return jsonb_build_object(
    'suppliers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'category', s.category, 'phone', coalesce(s.phone, ''), 'email', coalesce(s.email, ''), 'active', s.active
      ) order by s.name)
      from public.suppliers s where s.school_id = p_school
    ), '[]'::jsonb),
    'budgets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'department', b.department, 'termLabel', b.term_label, 'allocatedPesewas', b.allocated_pesewas,
        'committedPesewas', coalesce((select sum(po.total_pesewas) from public.purchase_orders po where po.school_id = p_school and po.department = b.department and po.status in ('approved','received','paid')), 0)
      ) order by b.department)
      from public.department_budgets b where b.school_id = p_school
    ), '[]'::jsonb),
    'purchaseOrders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', po.id, 'poNo', po.po_no, 'supplierName', sp.name, 'department', po.department,
        'description', po.description, 'totalPesewas', po.total_pesewas, 'status', po.status, 'createdAt', po.created_at
      ) order by po.created_at desc)
      from public.purchase_orders po
      join public.suppliers sp on sp.id = po.supplier_id
      where po.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.spending_create_supplier(p_school uuid, p_name text, p_category text, p_phone text default null, p_email text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'suppliers.manage') and not app.has_permission(p_school, 'dashboard.finance') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission: suppliers.manage' using errcode = '42501';
  end if;
  insert into public.suppliers (school_id, name, category, phone, email)
  values (p_school, trim(p_name), trim(p_category), p_phone, p_email) returning id into v_id;
  return v_id;
end $$;

create or replace function public.spending_create_po(p_school uuid, p_supplier_id uuid, p_department text, p_description text, p_total_pesewas bigint)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_no text;
begin
  if not app.has_permission(p_school, 'purchases.request') and not app.has_permission(p_school, 'dashboard.finance') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission: purchases.request' using errcode = '42501';
  end if;
  v_no := 'PO-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 4));
  insert into public.purchase_orders (school_id, supplier_id, po_no, department, description, total_pesewas)
  values (p_school, p_supplier_id, v_no, trim(p_department), trim(p_description), p_total_pesewas) returning id into v_id;
  return v_id;
end $$;

create or replace function public.spending_decide_po(p_school uuid, p_po_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'purchases.approve') and not app.has_permission(p_school, 'dashboard.leadership') and not app.has_permission(p_school, 'dashboard.finance') then
    raise exception 'missing permission: purchases.approve' using errcode = '42501';
  end if;
  update public.purchase_orders set status = p_status, approved_by = (select auth.uid()), decided_at = now()
  where id = p_po_id and school_id = p_school;
  return jsonb_build_object('updated', true, 'status', p_status);
end $$;

create or replace function public.spending_upsert_budget(p_school uuid, p_department text, p_term_label text, p_allocated_pesewas bigint)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'budgets.manage') and not app.has_permission(p_school, 'dashboard.leadership') and not app.has_permission(p_school, 'dashboard.finance') then
    raise exception 'missing permission: budgets.manage' using errcode = '42501';
  end if;
  insert into public.department_budgets (school_id, department, term_label, allocated_pesewas)
  values (p_school, trim(p_department), trim(p_term_label), p_allocated_pesewas)
  on conflict (school_id, department, term_label) do update set allocated_pesewas = excluded.allocated_pesewas
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Phase 10: Staff Operations — Gate Release, Admissions & Welfare/Health
-- ---------------------------------------------------------------------------
create table if not exists public.welfare_cases (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  category text not null check (category in ('welfare', 'safeguarding', 'counselling', 'financial_support')),
  severity text not null default 'moderate' check (severity in ('low', 'moderate', 'urgent')),
  summary text not null,
  action_plan text,
  status text not null default 'open' check (status in ('open', 'monitoring', 'closed')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);

create table if not exists public.health_visits (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  complaint text not null,
  allergy_flag text,
  treatment_note text not null,
  guardian_notified boolean not null default false,
  recorded_by uuid default auth.uid(),
  visited_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);

alter table public.welfare_cases enable row level security;
alter table public.health_visits enable row level security;
drop policy if exists welfare_cases_select on public.welfare_cases;
create policy welfare_cases_select on public.welfare_cases for select to authenticated
  using (app.has_permission(school_id, 'welfare.view') or app.has_permission(school_id, 'safeguarding.view') or app.has_permission(school_id, 'dashboard.leadership'));
drop policy if exists health_visits_select on public.health_visits;
create policy health_visits_select on public.health_visits for select to authenticated
  using (app.has_permission(school_id, 'health.view') or app.has_permission(school_id, 'welfare.view') or app.has_permission(school_id, 'dashboard.leadership'));

create or replace function public.operations_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member(p_school) then raise exception 'not a school member' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'admissionNo', st.admission_no,
        'fullName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
        'className', coalesce((
          select cl.name from public.student_enrolments se join public.classes cl on cl.id = se.class_id
          where se.student_id = st.id and se.school_id = st.school_id and se.status = 'enrolled'
          order by se.created_at desc limit 1
        ), 'Unassigned')
      ) order by st.first_name, st.last_name)
      from public.students st where st.school_id = p_school and st.status = 'active'
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', cl.id, 'name', cl.name) order by cl.name)
      from public.classes cl where cl.school_id = p_school and cl.status = 'active'
    ), '[]'::jsonb),
    'collectors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ca.id, 'studentId', ca.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'name', ca.name, 'relationship', coalesce(ca.relationship, 'family'),
        'phone', coalesce(ca.phone, ''), 'photoNote', coalesce(ca.photo_note, ''),
        'validFrom', ca.valid_from, 'validTo', ca.valid_to, 'status', coalesce(ca.status, 'pending')
      ) order by ca.created_at desc)
      from public.collector_authorizations ca
      join public.students st on st.id = ca.student_id and st.school_id = ca.school_id
      where ca.school_id = p_school
    ), '[]'::jsonb),
    'pickupLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gp.id, 'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'collectorName', gp.collector_name, 'relationship', gp.relationship,
        'gateNote', coalesce(gp.gate_note, ''), 'verifiedBy', gp.verified_by_name, 'pickedUpAt', gp.picked_up_at
      ) order by gp.picked_up_at desc)
      from public.gate_pickup_logs gp
      join public.students st on st.id = gp.student_id and st.school_id = gp.school_id
      where gp.school_id = p_school
    ), '[]'::jsonb),
    'admissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ad.id, 'childName', ad.child_name, 'dateOfBirth', ad.date_of_birth,
        'gender', ad.gender, 'targetClass', ad.target_class,
        'previousSchool', coalesce(ad.previous_school, ''), 'birthCertRef', coalesce(ad.birth_cert_ref, ''),
        'status', ad.status, 'createdAt', ad.created_at
      ) order by ad.created_at desc)
      from public.parent_admission_applications ad where ad.school_id = p_school
    ), '[]'::jsonb),
    'welfareCases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', wc.id, 'studentId', wc.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'category', wc.category, 'severity', wc.severity, 'summary', wc.summary,
        'actionPlan', coalesce(wc.action_plan, ''), 'status', wc.status, 'createdAt', wc.created_at
      ) order by wc.created_at desc)
      from public.welfare_cases wc
      join public.students st on st.id = wc.student_id and st.school_id = wc.school_id
      where wc.school_id = p_school
    ), '[]'::jsonb),
    'healthVisits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', hv.id, 'studentId', hv.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'complaint', hv.complaint, 'allergyFlag', coalesce(hv.allergy_flag, ''),
        'treatmentNote', hv.treatment_note, 'guardianNotified', hv.guardian_notified, 'visitedAt', hv.visited_at
      ) order by hv.visited_at desc)
      from public.health_visits hv
      join public.students st on st.id = hv.student_id and st.school_id = hv.school_id
      where hv.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.operations_decide_collector(p_school uuid, p_collector_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_col record;
begin
  if not app.has_permission(p_school, 'guardians.collectors') and not app.has_permission(p_school, 'release.record') and not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission' using errcode = '42501';
  end if;
  update public.collector_authorizations
  set status = p_status, active = (p_status = 'approved')
  where id = p_collector_id and school_id = p_school
  returning * into v_col;

  if v_col.guardian_id is not null then
    insert into public.notifications (school_id, user_id, type, title, body)
    select p_school, g.user_id, 'gate',
      'Collector Request ' || upper(p_status),
      v_col.name || ' gate authorisation status is now ' || p_status || '.'
    from public.guardians g where g.id = v_col.guardian_id and g.user_id is not null;
  end if;
  return jsonb_build_object('updated', true);
end $$;

create or replace function public.operations_release_student(
  p_school uuid,
  p_student_id uuid,
  p_collector_name text,
  p_relationship text,
  p_id_verified boolean,
  p_is_override boolean default false,
  p_gate_note text default ''
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_staff_name text;
  v_id uuid;
begin
  if not p_id_verified and not p_is_override then
    raise exception 'Physical ID verification is required before student release' using errcode = 'P0001';
  end if;
  if p_is_override and length(trim(coalesce(p_gate_note, ''))) < 3 then
    raise exception 'Emergency override requires a written reason' using errcode = '22023';
  end if;

  select full_name into v_staff_name from public.profiles where id = v_uid;
  insert into public.gate_pickup_logs (
    school_id, student_id, collector_name, relationship, gate_note, verified_by_name
  ) values (
    p_school, p_student_id, trim(p_collector_name), trim(p_relationship),
    case when p_is_override then '[OVERRIDE] ' || trim(p_gate_note) else trim(coalesce(p_gate_note, 'Physical ID verified')) end,
    coalesce(v_staff_name, 'Gate Staff')
  ) returning id into v_id;

  perform app.audit_event(p_school, case when p_is_override then 'gate.release.override' else 'gate.release' end, 'gate_pickup_logs', v_id::text, null, jsonb_build_object('collector', p_collector_name, 'override', p_is_override));
  return v_id;
end $$;

create or replace function public.operations_decide_admission(
  p_school uuid,
  p_app_id uuid,
  p_status text,
  p_class_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_app record;
  v_parts text[];
  v_first text;
  v_last text;
  v_adm_no text;
  v_student_id uuid;
  v_year_id uuid;
  v_gender text;
begin
  select * into v_app from public.parent_admission_applications where id = p_app_id and school_id = p_school for update;
  if v_app.id is null then raise exception 'application not found' using errcode = 'P0002'; end if;

  update public.parent_admission_applications set status = p_status where id = p_app_id;

  if p_status = 'admitted' and p_class_id is not null then
    v_parts := regexp_split_to_array(trim(v_app.child_name), '\s+');
    v_first := v_parts[1];
    v_last := case when array_length(v_parts, 1) > 1 then array_to_string(v_parts[2:array_length(v_parts, 1)], ' ') else v_first end;
    v_adm_no := 'ADM-' || to_char(now(), 'YY') || '-' || upper(substr(gen_random_uuid()::text, 1, 5));
    v_gender := case when lower(v_app.gender) in ('male','female') then lower(v_app.gender) else 'other' end;

    insert into public.students (school_id, admission_no, first_name, last_name, dob, gender, previous_school, status, enrolled_on)
    values (p_school, v_adm_no, v_first, v_last, v_app.date_of_birth, v_gender, v_app.previous_school, 'active', current_date)
    returning id into v_student_id;

    select id into v_year_id from public.academic_years where school_id = p_school and is_current = true limit 1;
    if v_year_id is null then select id into v_year_id from public.academic_years where school_id = p_school limit 1; end if;

    if v_year_id is not null then
      insert into public.student_enrolments (school_id, student_id, class_id, academic_year_id, status)
      values (p_school, v_student_id, p_class_id, v_year_id, 'enrolled');
    end if;

    -- Automatically link guardian who applied
    insert into public.student_guardians (school_id, student_id, guardian_id, relationship, is_primary, is_fee_payer, can_pickup, verification_status, verified_at)
    select p_school, v_student_id, g.id, 'mother', true, true, true, 'verified', now()
    from public.guardians g where g.school_id = p_school and g.user_id = v_app.guardian_user_id limit 1;
  end if;

  return jsonb_build_object('updated', true, 'status', p_status, 'studentId', v_student_id);
end $$;

create or replace function public.operations_create_welfare_case(p_school uuid, p_student_id uuid, p_category text, p_severity text, p_summary text, p_action_plan text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  insert into public.welfare_cases (school_id, student_id, category, severity, summary, action_plan)
  values (p_school, p_student_id, p_category, p_severity, trim(p_summary), nullif(trim(coalesce(p_action_plan, '')), ''))
  returning id into v_id;
  perform app.audit_event(p_school, 'welfare.case.created', 'welfare_cases', v_id::text, null, jsonb_build_object('category', p_category, 'severity', p_severity));
  return v_id;
end $$;

create or replace function public.operations_log_health_visit(p_school uuid, p_student_id uuid, p_complaint text, p_allergy_flag text, p_treatment text, p_notify boolean default true)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  insert into public.health_visits (school_id, student_id, complaint, allergy_flag, treatment_note, guardian_notified)
  values (p_school, p_student_id, trim(p_complaint), nullif(trim(coalesce(p_allergy_flag, '')), ''), trim(p_treatment), p_notify)
  returning id into v_id;
  perform app.audit_event(p_school, 'health.visit.logged', 'health_visits', v_id::text, null, jsonb_build_object('complaint', p_complaint));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Phase 11: Analytics & Cumulative Transcripts
-- ---------------------------------------------------------------------------
create or replace function public.analytics_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member(p_school) then raise exception 'not a school member' using errcode = '42501'; end if;
  return jsonb_build_object(
    'financialSummary', jsonb_build_object(
      'billedPesewas', coalesce((select sum(total_pesewas) from public.bills where school_id = p_school and status = 'issued'), 0),
      'collectedPesewas', coalesce((select sum(amount_pesewas) from public.payments where school_id = p_school and status = 'verified'), 0),
      'budgetAllocatedPesewas', coalesce((select sum(allocated_pesewas) from public.department_budgets where school_id = p_school), 0),
      'poCommittedPesewas', coalesce((select sum(total_pesewas) from public.purchase_orders where school_id = p_school and status in ('approved','received','paid')), 0),
      'storeRevenuePesewas', coalesce((select sum(total_pesewas) from public.store_sales where school_id = p_school and status = 'completed'), 0)
    ),
    'attendanceTrend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', d,
        'present', pres,
        'total', tot,
        'ratePct', case when tot = 0 then 0 else round((pres::numeric / tot) * 100, 1) end
      ) order by d asc)
      from (
        select ar.date as d,
               count(*) filter (where ar.status in ('present','late')) as pres,
               count(*) as tot
        from public.attendance_records ar
        where ar.school_id = p_school and ar.date >= current_date - interval '14 days'
        group by ar.date
      ) q
    ), '[]'::jsonb),
    'classPerformance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'className', cl.name,
        'avgScore', coalesce(round(avg(tr.average), 2), 0),
        'studentCount', count(distinct tr.student_id)
      ) order by cl.name)
      from public.classes cl
      left join public.student_enrolments se on se.class_id = cl.id and se.school_id = cl.school_id and se.status = 'enrolled'
      left join public.term_results tr on tr.student_id = se.student_id and tr.school_id = se.school_id and tr.superseded_at is null
      where cl.school_id = p_school and cl.status = 'active'
      group by cl.id, cl.name
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'admissionNo', st.admission_no, 'fullName', trim(concat_ws(' ', st.first_name, st.last_name))) order by st.first_name)
      from public.students st where st.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.analytics_student_transcript(p_school uuid, p_student_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_st record;
begin
  if not app.is_member(p_school) then raise exception 'not a school member' using errcode = '42501'; end if;
  select id, admission_no, trim(concat_ws(' ', first_name, middle_name, last_name)) as full_name, status
  into v_st from public.students where id = p_student_id and school_id = p_school;
  if v_st.id is null then raise exception 'student not found' using errcode = 'P0002'; end if;

  return jsonb_build_object(
    'student', jsonb_build_object('id', v_st.id, 'admissionNo', v_st.admission_no, 'fullName', v_st.full_name, 'status', v_st.status),
    'terms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'termName', tm.name,
        'academicYear', ay.name,
        'averageScore', trunc(coalesce(tr.average, 0), 2)::text,
        'classRank', tr.class_rank,
        'subjects', coalesce((
          select jsonb_agg(jsonb_build_object('subjectName', sb.name, 'score', trunc(coalesce(sr.final_score, 0), 2)::text, 'grade', coalesce(sr.grade, '—')) order by sb.name)
          from public.subject_results sr
          join public.class_subjects cs on cs.id = sr.class_subject_id
          join public.subjects sb on sb.id = cs.subject_id
          where sr.school_id = p_school and sr.term_id = tm.id and sr.student_id = p_student_id and sr.superseded_at is null
        ), '[]'::jsonb)
      ) order by ay.starts_on, tm.ordinal)
      from public.term_results tr
      join public.terms tm on tm.id = tr.term_id
      join public.academic_years ay on ay.id = tm.academic_year_id
      where tr.school_id = p_school and tr.student_id = p_student_id and tr.superseded_at is null
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- 5. Phase 12: Multi-School Platform Admin Portal
-- ---------------------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email citext not null unique,
  full_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.school_subscriptions (
  school_id uuid primary key references public.schools (id) on delete cascade,
  plan_key text not null default 'standard' check (plan_key in ('starter', 'standard', 'enterprise')),
  monthly_fee_pesewas bigint not null default 150000,
  sms_monthly_quota int not null default 2000,
  updated_at timestamptz not null default now()
);

create table if not exists public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  platform_user_id uuid not null references public.platform_admins (user_id),
  reason text not null,
  status text not null default 'pending_school_approval' check (status in ('pending_school_approval', 'active', 'expired', 'revoked')),
  expires_at timestamptz not null default now() + interval '4 hours',
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
alter table public.school_subscriptions enable row level security;
alter table public.support_access_grants enable row level security;

create or replace function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id = (select auth.uid()) and pa.active = true
  );
$$;

create or replace function public.platform_workspace_feed()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_platform_admin() then
    raise exception 'platform admin access required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'schools', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'slug', s.slug,
        'status', s.status,
        'planKey', coalesce(sub.plan_key, 'standard'),
        'monthlyFeePesewas', coalesce(sub.monthly_fee_pesewas, 150000),
        'smsQuota', coalesce(sub.sms_monthly_quota, 2000),
        'studentCount', (select count(*) from public.students st where st.school_id = s.id and st.status = 'active'),
        'staffCount', (select count(*) from public.school_memberships sm where sm.school_id = s.id and sm.status = 'active'),
        'storeOrderCount', (select count(*) from public.parent_store_orders o where o.school_id = s.id),
        'parentAppFlags', jsonb_build_object(
          'enableAttendance', coalesce((s.settings -> 'parentApp' ->> 'enableAttendance')::boolean, true),
          'enableResults', coalesce((s.settings -> 'parentApp' ->> 'enableResults')::boolean, true),
          'enableFees', coalesce((s.settings -> 'parentApp' ->> 'enableFees')::boolean, true),
          'enableNotices', coalesce((s.settings -> 'parentApp' ->> 'enableNotices')::boolean, true),
          'enableMessages', coalesce((s.settings -> 'parentApp' ->> 'enableMessages')::boolean, true),
          'enableCalendar', coalesce((s.settings -> 'parentApp' ->> 'enableCalendar')::boolean, true)
        ),
        'createdAt', s.created_at
      ) order by s.created_at asc)
      from public.schools s
      left join public.school_subscriptions sub on sub.school_id = s.id
    ), '[]'::jsonb),
    'supportGrants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'schoolId', g.school_id, 'schoolName', s.name,
        'reason', g.reason, 'status', g.status, 'expiresAt', g.expires_at, 'createdAt', g.created_at
      ) order by g.created_at desc)
      from public.support_access_grants g join public.schools s on s.id = g.school_id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.platform_create_school(
  p_name text,
  p_admin_name text,
  p_admin_email text,
  p_plan_key text default 'standard'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school_id uuid;
  v_slug text;
  v_yr_id uuid;
  v_admin_uid uuid;
  v_mem_id uuid;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  v_slug := regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g') || '-' || substr(gen_random_uuid()::text, 1, 4);

  insert into public.schools (name, slug, status) values (trim(p_name), v_slug, 'active') returning id into v_school_id;
  perform app.seed_school_defaults(v_school_id);

  insert into public.school_subscriptions (school_id, plan_key, monthly_fee_pesewas)
  values (v_school_id, p_plan_key, case p_plan_key when 'enterprise' then 350000 when 'standard' then 150000 else 75000 end);

  insert into public.academic_years (school_id, name, starts_on, ends_on, is_current)
  values (v_school_id, '2026/2027 Academic Year', '2026-09-01', '2027-07-31', true)
  returning id into v_yr_id;

  insert into public.terms (school_id, academic_year_id, name, ordinal, starts_on, ends_on, status)
  values (v_school_id, v_yr_id, 'Term 1', 1, '2026-09-01', '2026-12-20', 'open');

  -- Provision starter admin user cleanly if not already in auth.users
  select id into v_admin_uid from auth.users where lower(email) = lower(trim(p_admin_email)) limit 1;
  if v_admin_uid is null then
    v_admin_uid := gen_random_uuid();
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (v_admin_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', lower(trim(p_admin_email)), crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', trim(p_admin_name)));
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_admin_uid, lower(trim(p_admin_email)), jsonb_build_object('sub', v_admin_uid::text, 'email', lower(trim(p_admin_email))), 'email', now(), now(), now());
    insert into public.profiles (id, full_name, email, kind, is_active) values (v_admin_uid, trim(p_admin_name), lower(trim(p_admin_email)), 'staff', true) on conflict (id) do nothing;
  end if;

  insert into public.school_memberships (school_id, user_id, status) values (v_school_id, v_admin_uid, 'active') returning id into v_mem_id;
  insert into public.membership_roles (school_id, membership_id, role_id)
  select v_school_id, v_mem_id, r.id from public.roles r where r.school_id = v_school_id and r.key = 'administrator';

  return jsonb_build_object('schoolId', v_school_id, 'slug', v_slug, 'adminEmail', lower(trim(p_admin_email)));
end $$;

create or replace function public.platform_update_school_flags(
  p_school uuid,
  p_status text,
  p_plan_key text,
  p_parent_flags jsonb
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  update public.schools
  set status = coalesce(p_status, status),
      settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{parentApp}', coalesce(settings -> 'parentApp', '{}'::jsonb) || coalesce(p_parent_flags, '{}'::jsonb), true)
  where id = p_school;

  insert into public.school_subscriptions (school_id, plan_key, monthly_fee_pesewas)
  values (p_school, p_plan_key, case p_plan_key when 'enterprise' then 350000 when 'standard' then 150000 else 75000 end)
  on conflict (school_id) do update set plan_key = excluded.plan_key, monthly_fee_pesewas = excluded.monthly_fee_pesewas, updated_at = now();

  return jsonb_build_object('updated', true);
end $$;

create or replace function public.platform_request_support_grant(p_school uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  insert into public.support_access_grants (school_id, platform_user_id, reason)
  values (p_school, (select auth.uid()), trim(p_reason)) returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Seed Storekeeper, Platform Admin & Sample Phase 7/10/12 Data for Great Step
-- ---------------------------------------------------------------------------
do $$
declare
  v_school uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_store_uid uuid := '77777777-7777-7777-7777-777777777777';
  v_plat_uid uuid := '88888888-8888-8888-8888-888888888888';
  v_store_mem uuid;
  v_sup_id uuid;
  v_st_id uuid;
begin
  -- Storekeeper login: store@school-a.test / DemoPass123!
  if not exists (select 1 from auth.users where lower(email) = 'store@school-a.test') then
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (v_store_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'store@school-a.test', crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Kwame Storekeeper"}');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_store_uid, 'store@school-a.test', jsonb_build_object('sub', v_store_uid::text, 'email', 'store@school-a.test'), 'email', now(), now(), now());
  else
    select id into v_store_uid from auth.users where lower(email) = 'store@school-a.test' limit 1;
  end if;

  insert into public.profiles (id, full_name, email, kind, is_active)
  values (v_store_uid, 'Kwame Storekeeper', 'store@school-a.test', 'staff', true)
  on conflict (id) do nothing;

  if exists (select 1 from public.schools where id = v_school) then
    insert into public.school_memberships (school_id, user_id, status)
    values (v_school, v_store_uid, 'active')
    on conflict (school_id, user_id) do update set status = 'active'
    returning id into v_store_mem;

    insert into public.membership_roles (school_id, membership_id, role_id)
    select v_school, v_store_mem, r.id from public.roles r where r.school_id = v_school and r.key = 'store_staff'
    on conflict do nothing;

    -- Sample Phase 7 Suppliers, Budgets & PO
    if not exists (select 1 from public.suppliers where school_id = v_school) then
      insert into public.suppliers (school_id, name, category, phone, email)
      values (v_school, 'Accra Stationery & Print Co.', 'Books & Stationery', '+233201112233', 'orders@accrastationery.gh')
      returning id into v_sup_id;
      insert into public.suppliers (school_id, name, category, phone, email)
      values (v_school, 'Kumasi Textile Uniforms Ltd.', 'School Uniforms', '+233245556677', 'sales@kumasitextiles.gh');

      insert into public.department_budgets (school_id, department, term_label, allocated_pesewas) values
        (v_school, 'Academics & Library', 'Term 1 2026', 1500000),
        (v_school, 'School Store & Uniforms', 'Term 1 2026', 2500000),
        (v_school, 'ICT & Science Lab', 'Term 1 2026', 1200000)
      on conflict do nothing;

      insert into public.purchase_orders (school_id, supplier_id, po_no, department, description, total_pesewas, status)
      values (v_school, v_sup_id, 'PO-2612-001', 'Academics & Library', '200 Term 2 Exercise Books & Chalk Packs', 240000, 'approved');
    end if;

    -- Sample Phase 10 Welfare & Health Visit
    select id into v_st_id from public.students where school_id = v_school limit 1;
    if v_st_id is not null and not exists (select 1 from public.health_visits where school_id = v_school) then
      insert into public.health_visits (school_id, student_id, complaint, allergy_flag, treatment_note, guardian_notified)
      values (v_school, v_st_id, 'Mild midday headache during PE', 'No known drug allergies', 'Rested 30 mins in sick bay with water; returned to class', true);
    end if;

    insert into public.school_subscriptions (school_id, plan_key, monthly_fee_pesewas)
    values (v_school, 'enterprise', 350000) on conflict (school_id) do nothing;
  end if;

  -- Platform Admin login: platform@edutrack.local / DemoPass123!
  if not exists (select 1 from auth.users where lower(email) = 'platform@edutrack.local') then
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (v_plat_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'platform@edutrack.local', crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"EduTrack Platform Admin"}');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_plat_uid, 'platform@edutrack.local', jsonb_build_object('sub', v_plat_uid::text, 'email', 'platform@edutrack.local'), 'email', now(), now(), now());
  else
    select id into v_plat_uid from auth.users where lower(email) = 'platform@edutrack.local' limit 1;
  end if;

  insert into public.profiles (id, full_name, email, kind, is_active)
  values (v_plat_uid, 'EduTrack Platform Admin', 'platform@edutrack.local', 'staff', true)
  on conflict (id) do nothing;

  insert into public.platform_admins (user_id, email, full_name, active)
  values (v_plat_uid, 'platform@edutrack.local', 'EduTrack Platform Admin', true)
  on conflict (email) do nothing;
end $$;

commit;
