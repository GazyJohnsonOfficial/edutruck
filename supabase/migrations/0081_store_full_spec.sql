-- 0081_store_full_spec.sql
-- Completes Phase 9 Storekeeper & Shop full operational model:
-- locations, immutable stock_movements ledger, price_history, adjustments, returns,
-- stocktakes, department issues, POS methods & sequential receipts, plus opening-stock onboarding.

begin;

-- ---------------------------------------------------------------------------
-- 1. Extend store_products & store_sales cleanly
-- ---------------------------------------------------------------------------
alter table public.store_products
  add column if not exists unit text not null default 'piece',
  add column if not exists variant_label text,
  add column if not exists avg_cost_pesewas bigint not null default 0,
  add column if not exists last_cost_pesewas bigint not null default 0,
  add column if not exists visibility text not null default 'all',
  add column if not exists target_level text,
  add column if not exists expiry_tracked boolean not null default false,
  add column if not exists next_expiry_date date;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.store_products'::regclass and conname = 'store_products_visibility_check'
  ) then
    alter table public.store_products
      add constraint store_products_visibility_check
      check (visibility in ('all', 'hidden_from_parents', 'retired'));
  end if;
end $$;

alter table public.store_sales
  add column if not exists receipt_no text,
  add column if not exists payment_method text not null default 'cash',
  add column if not exists discount_pesewas bigint not null default 0,
  add column if not exists student_id uuid;

-- ---------------------------------------------------------------------------
-- 2. Locations, Immutable Stock Ledger, Price History, Adjustments, Returns, Stocktakes, Dept Issues
-- ---------------------------------------------------------------------------
create table if not exists public.store_locations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null,
  location_type text not null check (location_type in ('storeroom', 'shop_counter', 'held_orders', 'damaged')),
  is_default_pos boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

create table if not exists public.store_stock_movements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  product_id uuid not null,
  location_id uuid references public.store_locations (id) on delete set null,
  qty_delta int not null,
  movement_type text not null check (
    movement_type in (
      'receipt', 'sale', 'return_in', 'supplier_return',
      'transfer_out', 'transfer_in', 'hold', 'release',
      'adjustment', 'stocktake', 'department_issue'
    )
  ),
  unit_cost_pesewas bigint not null default 0,
  reference_type text,
  reference_id text,
  reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, product_id) references public.store_products (school_id, id) on delete cascade
);
create index if not exists store_stock_movements_idx on public.store_stock_movements (school_id, product_id, created_at desc);

create table if not exists public.store_price_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  product_id uuid not null,
  old_price_pesewas bigint not null,
  new_price_pesewas bigint not null,
  reason text,
  changed_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, product_id) references public.store_products (school_id, id) on delete cascade
);

create table if not exists public.store_adjustments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  product_id uuid not null,
  qty_delta int not null check (qty_delta <> 0),
  reason_type text not null check (reason_type in ('damage', 'loss', 'expiry', 'correction', 'found', 'sample')),
  note text not null,
  status text not null default 'pending' check (status in ('pending', 'applied', 'rejected')),
  requested_by uuid default auth.uid(),
  approved_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (school_id, product_id) references public.store_products (school_id, id) on delete cascade
);

create table if not exists public.store_returns (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  sale_id uuid not null references public.store_sales (id) on delete cascade,
  product_id uuid not null,
  qty int not null check (qty > 0),
  reason text not null,
  restock_condition text not null default 'resaleable' check (restock_condition in ('resaleable', 'damaged')),
  refund_method text not null default 'cash' check (refund_method in ('cash', 'store_account', 'momo')),
  refund_pesewas bigint not null check (refund_pesewas >= 0),
  processed_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, product_id) references public.store_products (school_id, id) on delete cascade
);

create table if not exists public.store_stocktakes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  title text not null,
  count_type text not null default 'spot' check (count_type in ('full', 'cycle', 'spot')),
  status text not null default 'submitted' check (status in ('counting', 'submitted', 'approved', 'rejected')),
  counted_by uuid default auth.uid(),
  approved_by uuid,
  notes text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists public.store_stocktake_lines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  stocktake_id uuid not null references public.store_stocktakes (id) on delete cascade,
  product_id uuid not null,
  expected_qty int not null,
  counted_qty int not null check (counted_qty >= 0),
  variance_qty int not null,
  foreign key (school_id, product_id) references public.store_products (school_id, id) on delete cascade
);

create table if not exists public.store_department_issues (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  department text not null,
  requester_name text not null,
  product_id uuid not null,
  qty int not null check (qty > 0),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'issued', 'rejected')),
  requested_by uuid default auth.uid(),
  approved_by uuid,
  issued_by uuid,
  created_at timestamptz not null default now(),
  foreign key (school_id, product_id) references public.store_products (school_id, id) on delete cascade
);

alter table public.store_locations enable row level security;
alter table public.store_stock_movements enable row level security;
alter table public.store_price_history enable row level security;
alter table public.store_adjustments enable row level security;
alter table public.store_returns enable row level security;
alter table public.store_stocktakes enable row level security;
alter table public.store_stocktake_lines enable row level security;
alter table public.store_department_issues enable row level security;

do $$
declare tbl text;
begin
  foreach tbl in array array[
    'store_locations', 'store_stock_movements', 'store_price_history',
    'store_adjustments', 'store_returns', 'store_stocktakes',
    'store_stocktake_lines', 'store_department_issues'
  ] loop
    execute format('drop policy if exists %I_select on public.%I', tbl, tbl);
    execute format(
      'create policy %I_select on public.%I for select to authenticated using (app.has_permission(school_id, ''store.reports.read'') or app.has_permission(school_id, ''store.sell'') or app.has_permission(school_id, ''store.products.manage'') or app.has_permission(school_id, ''dashboard.finance'') or app.has_permission(school_id, ''dashboard.leadership''))',
      tbl, tbl
    );
  end loop;
end $$;

-- Protect store_stock_movements as append-only ledger
create or replace function app.block_store_ledger_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'store_stock_movements is append-only; post a reversal or adjustment instead' using errcode = '42501';
end $$;

drop trigger if exists store_stock_movements_immutable on public.store_stock_movements;
create trigger store_stock_movements_immutable
before update or delete on public.store_stock_movements
for each row execute function app.block_store_ledger_mutation();

-- Seed default locations & baseline ledger entries for existing schools/products
do $$
declare s record;
begin
  for s in select id from public.schools loop
    insert into public.store_locations (school_id, name, location_type, is_default_pos) values
      (s.id, 'Main Storeroom', 'storeroom', false),
      (s.id, 'Shop Counter 1', 'shop_counter', true),
      (s.id, 'Held Parent Orders', 'held_orders', false),
      (s.id, 'Damaged & Quarantine', 'damaged', false)
    on conflict (school_id, name) do nothing;
  end loop;

  insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, unit_cost_pesewas, reference_type, reason)
  select sp.school_id,
         sp.id,
         (select id from public.store_locations l where l.school_id = sp.school_id and l.location_type = 'shop_counter' limit 1),
         sp.stock_qty,
         'receipt',
         sp.avg_cost_pesewas,
         'opening_balance',
         'Initial baseline stock sync'
  from public.store_products sp
  where sp.stock_qty > 0
    and not exists (select 1 from public.store_stock_movements m where m.product_id = sp.id and m.school_id = sp.school_id);
end $$;

-- ---------------------------------------------------------------------------
-- 3. Storekeeper RPCs (Products w/ Opening Stock, POS, Transfers, Returns, Adjustments, Stocktakes, Issues)
-- ---------------------------------------------------------------------------
drop function if exists public.store_upsert_product(uuid, uuid, text, text, text, bigint, int, boolean);
create or replace function public.store_upsert_product(
  p_school uuid,
  p_id uuid,
  p_sku text,
  p_name text,
  p_category text,
  p_price_pesewas bigint,
  p_reorder_level int default 5,
  p_active boolean default true,
  p_unit text default 'piece',
  p_barcode text default null,
  p_variant_label text default null,
  p_cost_pesewas bigint default 0,
  p_visibility text default 'all',
  p_opening_qty int default 0,
  p_expiry_date date default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_old_price bigint;
  v_cur_qty int;
  v_loc uuid;
begin
  if not app.has_permission(p_school, 'store.products.manage') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission: store.products.manage' using errcode = '42501';
  end if;
  if p_price_pesewas < 0 then
    raise exception 'price cannot be negative' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.store_products (
      school_id, sku, name, category, price_pesewas, reorder_level, active,
      unit, barcode, variant_label, avg_cost_pesewas, last_cost_pesewas,
      visibility, expiry_tracked, next_expiry_date, stock_qty
    ) values (
      p_school, trim(p_sku), trim(p_name), trim(p_category), p_price_pesewas, coalesce(p_reorder_level, 5), p_active,
      coalesce(nullif(trim(p_unit), ''), 'piece'), nullif(trim(coalesce(p_barcode, '')), ''),
      nullif(trim(coalesce(p_variant_label, '')), ''), coalesce(p_cost_pesewas, 0), coalesce(p_cost_pesewas, 0),
      coalesce(nullif(trim(p_visibility), ''), 'all'), (p_expiry_date is not null), p_expiry_date, greatest(0, coalesce(p_opening_qty, 0))
    ) returning id into v_id;

    if coalesce(p_opening_qty, 0) > 0 then
      select id into v_loc from public.store_locations where school_id = p_school and location_type = 'shop_counter' limit 1;
      insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, unit_cost_pesewas, reference_type, reference_id, reason)
      values (p_school, v_id, v_loc, p_opening_qty, 'receipt', coalesce(p_cost_pesewas, 0), 'opening_stock', v_id::text, 'Opening stock at product creation');
      insert into public.stock_receipts (school_id, product_id, qty, unit_cost_pesewas, note)
      values (p_school, v_id, p_opening_qty, coalesce(p_cost_pesewas, 0), 'Opening stock at creation');
    end if;
  else
    select price_pesewas, stock_qty into v_old_price, v_cur_qty
    from public.store_products where id = p_id and school_id = p_school;
    if v_old_price is null then raise exception 'product not found' using errcode = 'P0001'; end if;
    if coalesce(p_visibility, 'all') = 'retired' and coalesce(v_cur_qty, 0) > 0 then
      raise exception 'cannot retire product with remaining stock (% units on hand)', v_cur_qty using errcode = 'P0001';
    end if;

    update public.store_products
    set sku = trim(p_sku), name = trim(p_name), category = trim(p_category),
        price_pesewas = p_price_pesewas, reorder_level = coalesce(p_reorder_level, 5), active = p_active,
        unit = coalesce(nullif(trim(p_unit), ''), unit),
        barcode = nullif(trim(coalesce(p_barcode, '')), ''),
        variant_label = nullif(trim(coalesce(p_variant_label, '')), ''),
        avg_cost_pesewas = case when coalesce(p_cost_pesewas, 0) > 0 then p_cost_pesewas else avg_cost_pesewas end,
        last_cost_pesewas = case when coalesce(p_cost_pesewas, 0) > 0 then p_cost_pesewas else last_cost_pesewas end,
        visibility = coalesce(nullif(trim(p_visibility), ''), visibility),
        expiry_tracked = (p_expiry_date is not null or expiry_tracked),
        next_expiry_date = coalesce(p_expiry_date, next_expiry_date),
        updated_at = now()
    where id = p_id and school_id = p_school
    returning id into v_id;

    if v_old_price <> p_price_pesewas then
      insert into public.store_price_history (school_id, product_id, old_price_pesewas, new_price_pesewas, reason)
      values (p_school, v_id, v_old_price, p_price_pesewas, 'Catalogue price update');
    end if;
  end if;

  perform app.audit_event(p_school, 'store.product_upserted', 'store_products', v_id::text, null, jsonb_build_object('sku', p_sku, 'name', p_name, 'price', p_price_pesewas));
  return v_id;
end $$;

create or replace function public.store_sell_pos(
  p_school uuid,
  p_items jsonb,
  p_payment_method text default 'cash',
  p_student_id uuid default null,
  p_discount_pesewas bigint default 0,
  p_session_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sale uuid;
  v_total bigint := 0;
  v_item jsonb;
  v_product record;
  v_qty int;
  v_receipt text;
  v_loc uuid;
begin
  if not app.has_permission(p_school, 'store.sell') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission: store.sell' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'basket must contain at least one item' using errcode = '22023';
  end if;
  if p_payment_method = 'store_account' and p_student_id is null then
    raise exception 'select a student when charging to a store account' using errcode = '22023';
  end if;

  select id into v_loc from public.store_locations where school_id = p_school and location_type = 'shop_counter' limit 1;
  v_receipt := 'STR-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 5));

  insert into public.store_sales (school_id, cashier_session_id, sold_by, total_pesewas, status, payment_method, discount_pesewas, student_id, receipt_no)
  values (p_school, p_session_id, (select auth.uid()), 0, 'completed', coalesce(p_payment_method, 'cash'), greatest(0, coalesce(p_discount_pesewas, 0)), p_student_id, v_receipt)
  returning id into v_sale;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'invalid qty' using errcode = '22023'; end if;
    select id, name, price_pesewas, stock_qty, avg_cost_pesewas into v_product
    from public.store_products
    where school_id = p_school and id = (v_item->>'product_id')::uuid and active
    for update;
    if v_product.id is null then raise exception 'product not found or inactive' using errcode = 'P0001'; end if;
    if v_product.stock_qty < v_qty then raise exception 'insufficient stock for %', v_product.name using errcode = 'P0001'; end if;

    update public.store_products set stock_qty = stock_qty - v_qty, updated_at = now() where school_id = p_school and id = v_product.id;

    insert into public.store_sale_items (school_id, sale_id, product_id, qty, unit_price_pesewas, line_total_pesewas)
    values (p_school, v_sale, v_product.id, v_qty, v_product.price_pesewas, v_product.price_pesewas * v_qty);

    insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, unit_cost_pesewas, reference_type, reference_id, reason)
    values (p_school, v_product.id, v_loc, -v_qty, 'sale', v_product.avg_cost_pesewas, 'store_sale', v_receipt, 'POS Counter Sale (' || coalesce(p_payment_method, 'cash') || ')');

    v_total := v_total + (v_product.price_pesewas * v_qty);
  end loop;

  v_total := greatest(0, v_total - greatest(0, coalesce(p_discount_pesewas, 0)));
  update public.store_sales set total_pesewas = v_total where id = v_sale;
  perform app.audit_event(p_school, 'store.pos_sale', 'store_sales', v_sale::text, null, jsonb_build_object('receiptNo', v_receipt, 'totalPesewas', v_total, 'method', p_payment_method));
  return jsonb_build_object('saleId', v_sale, 'receiptNo', v_receipt, 'totalPesewas', v_total);
end $$;

create or replace function public.store_request_adjustment(
  p_school uuid,
  p_product_id uuid,
  p_qty_delta int,
  p_reason_type text,
  p_note text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_prod record;
  v_loc uuid;
  v_auto boolean;
begin
  if not app.has_permission(p_school, 'store.products.manage') and not app.has_permission(p_school, 'store.stock.receive') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing store permission' using errcode = '42501';
  end if;
  select id, stock_qty, avg_cost_pesewas into v_prod from public.store_products where id = p_product_id and school_id = p_school;
  if v_prod.id is null then raise exception 'product not found' using errcode = 'P0001'; end if;
  if v_prod.stock_qty + p_qty_delta < 0 then raise exception 'adjustment would make stock negative' using errcode = 'P0001'; end if;

  -- Within small threshold (abs(qty) <= 2 and value <= 50 GHS) applies immediately and logs; larger waits for Accountant/Director
  v_auto := (abs(p_qty_delta) <= 2 and abs(p_qty_delta) * coalesce(v_prod.avg_cost_pesewas, 0) <= 5000);

  insert into public.store_adjustments (school_id, product_id, qty_delta, reason_type, note, status, requested_by, approved_by, decided_at)
  values (p_school, p_product_id, p_qty_delta, p_reason_type, trim(p_note), case when v_auto then 'applied' else 'pending' end, v_uid, case when v_auto then v_uid else null end, case when v_auto then now() else null end)
  returning id into v_id;

  if v_auto then
    update public.store_products set stock_qty = stock_qty + p_qty_delta, updated_at = now() where id = p_product_id and school_id = p_school;
    select id into v_loc from public.store_locations where school_id = p_school and location_type = 'shop_counter' limit 1;
    insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, unit_cost_pesewas, reference_type, reference_id, reason)
    values (p_school, p_product_id, v_loc, p_qty_delta, 'adjustment', v_prod.avg_cost_pesewas, 'store_adjustment', v_id::text, p_reason_type || ': ' || trim(p_note));
  else
    perform app.notify_school_roles(p_school, array['accountant', 'director'], 'store', 'Store Adjustment Needs Approval', p_reason_type || ' (' || p_qty_delta::text || ' units): ' || trim(p_note));
  end if;

  return v_id;
end $$;

create or replace function public.store_decide_adjustment(p_school uuid, p_adj_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_adj record;
  v_loc uuid;
begin
  if not app.has_permission(p_school, 'dashboard.finance') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'accountant or director approval required' using errcode = '42501';
  end if;
  select * into v_adj from public.store_adjustments where id = p_adj_id and school_id = p_school for update;
  if v_adj.id is null or v_adj.status <> 'pending' then raise exception 'pending adjustment not found' using errcode = 'P0001'; end if;
  if v_adj.requested_by = v_uid then raise exception 'requester cannot approve their own stock adjustment' using errcode = '42501'; end if;

  if p_decision = 'approve' then
    update public.store_products set stock_qty = greatest(0, stock_qty + v_adj.qty_delta), updated_at = now() where id = v_adj.product_id and school_id = p_school;
    select id into v_loc from public.store_locations where school_id = p_school and location_type = 'shop_counter' limit 1;
    insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, reference_type, reference_id, reason)
    values (p_school, v_adj.product_id, v_loc, v_adj.qty_delta, 'adjustment', 'store_adjustment', v_adj.id::text, 'Approved: ' || v_adj.reason_type);
    update public.store_adjustments set status = 'applied', approved_by = v_uid, decided_at = now() where id = v_adj.id;
  else
    update public.store_adjustments set status = 'rejected', approved_by = v_uid, decided_at = now() where id = v_adj.id;
  end if;

  return jsonb_build_object('updated', true);
end $$;

create or replace function public.store_record_return(
  p_school uuid,
  p_sale_id uuid,
  p_product_id uuid,
  p_qty int,
  p_reason text,
  p_condition text default 'resaleable',
  p_refund_method text default 'cash'
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sold int;
  v_prev_ret int;
  v_unit_price bigint;
  v_id uuid;
  v_loc uuid;
begin
  if not app.has_permission(p_school, 'store.sell') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing store permission' using errcode = '42501';
  end if;
  select coalesce(sum(qty), 0), max(unit_price_pesewas) into v_sold, v_unit_price
  from public.store_sale_items where sale_id = p_sale_id and product_id = p_product_id and school_id = p_school;
  if coalesce(v_sold, 0) = 0 then raise exception 'product was not part of that sale' using errcode = 'P0001'; end if;

  select coalesce(sum(qty), 0) into v_prev_ret
  from public.store_returns where sale_id = p_sale_id and product_id = p_product_id and school_id = p_school;
  if p_qty + v_prev_ret > v_sold then
    raise exception 'return qty exceeds original sold qty (%)', v_sold using errcode = 'P0001';
  end if;

  insert into public.store_returns (school_id, sale_id, product_id, qty, reason, restock_condition, refund_method, refund_pesewas)
  values (p_school, p_sale_id, p_product_id, p_qty, trim(p_reason), p_condition, p_refund_method, p_qty * coalesce(v_unit_price, 0))
  returning id into v_id;

  if p_condition = 'resaleable' then
    update public.store_products set stock_qty = stock_qty + p_qty, updated_at = now() where id = p_product_id and school_id = p_school;
    select id into v_loc from public.store_locations where school_id = p_school and location_type = 'shop_counter' limit 1;
  else
    select id into v_loc from public.store_locations where school_id = p_school and location_type = 'damaged' limit 1;
  end if;

  insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, reference_type, reference_id, reason)
  values (p_school, p_product_id, v_loc, case when p_condition = 'resaleable' then p_qty else 0 end, 'return_in', 'store_return', v_id::text, trim(p_reason) || ' (' || p_condition || ')');

  return v_id;
end $$;

create or replace function public.store_create_stocktake(
  p_school uuid,
  p_title text,
  p_count_type text,
  p_lines jsonb,
  p_notes text default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_l jsonb;
  v_exp int;
  v_cnt int;
begin
  if not app.has_permission(p_school, 'store.products.manage') and not app.has_permission(p_school, 'store.sell') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing store permission' using errcode = '42501';
  end if;
  insert into public.store_stocktakes (school_id, title, count_type, status, notes)
  values (p_school, trim(p_title), coalesce(p_count_type, 'spot'), 'submitted', p_notes) returning id into v_id;

  for v_l in select * from jsonb_array_elements(p_lines) loop
    v_cnt := (v_l->>'counted_qty')::int;
    if v_cnt < 0 then raise exception 'counted qty cannot be negative' using errcode = '22023'; end if;
    select stock_qty into v_exp from public.store_products where id = (v_l->>'product_id')::uuid and school_id = p_school;
    insert into public.store_stocktake_lines (school_id, stocktake_id, product_id, expected_qty, counted_qty, variance_qty)
    values (p_school, v_id, (v_l->>'product_id')::uuid, coalesce(v_exp, 0), v_cnt, v_cnt - coalesce(v_exp, 0));
  end loop;

  perform app.notify_school_roles(p_school, array['accountant', 'director'], 'store', 'Stocktake Submitted for Review', trim(p_title));
  return v_id;
end $$;

create or replace function public.store_decide_stocktake(p_school uuid, p_stocktake_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_st record;
  v_line record;
  v_loc uuid;
begin
  if not app.has_permission(p_school, 'dashboard.finance') and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'accountant or director approval required' using errcode = '42501';
  end if;
  select * into v_st from public.store_stocktakes where id = p_stocktake_id and school_id = p_school for update;
  if v_st.id is null or v_st.status <> 'submitted' then raise exception 'submitted stocktake not found' using errcode = 'P0001'; end if;
  if v_st.counted_by = v_uid then raise exception 'counter cannot approve their own stocktake' using errcode = '42501'; end if;

  if p_decision = 'approve' then
    select id into v_loc from public.store_locations where school_id = p_school and location_type = 'shop_counter' limit 1;
    for v_line in select * from public.store_stocktake_lines where stocktake_id = v_st.id and variance_qty <> 0 loop
      update public.store_products set stock_qty = v_line.counted_qty, updated_at = now() where id = v_line.product_id and school_id = p_school;
      insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, reference_type, reference_id, reason)
      values (p_school, v_line.product_id, v_loc, v_line.variance_qty, 'stocktake', 'stocktake', v_st.id::text, 'Stocktake approved variance');
    end loop;
    update public.store_stocktakes set status = 'approved', approved_by = v_uid, decided_at = now() where id = v_st.id;
  else
    update public.store_stocktakes set status = 'rejected', approved_by = v_uid, decided_at = now() where id = v_st.id;
  end if;

  return jsonb_build_object('updated', true);
end $$;

create or replace function public.store_issue_department_action(
  p_school uuid,
  p_action text,
  p_issue_id uuid default null,
  p_department text default null,
  p_requester_name text default null,
  p_product_id uuid default null,
  p_qty int default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_iss record;
  v_prod record;
  v_loc uuid;
begin
  if p_action = 'request' then
    if not app.has_permission(p_school, 'store.sell') and not app.has_permission(p_school, 'store.products.manage') and not app.has_permission(p_school, 'dashboard.leadership') then
      raise exception 'missing permission' using errcode = '42501';
    end if;
    insert into public.store_department_issues (school_id, department, requester_name, product_id, qty, reason, status, requested_by)
    values (p_school, trim(p_department), trim(p_requester_name), p_product_id, p_qty, trim(p_reason), 'requested', v_uid)
    returning id into v_id;
    return jsonb_build_object('id', v_id, 'status', 'requested');
  end if;

  select * into v_iss from public.store_department_issues where id = p_issue_id and school_id = p_school for update;
  if v_iss.id is null then raise exception 'department issue request not found' using errcode = 'P0001'; end if;

  if p_action = 'issue' then
    select id, stock_qty, name into v_prod from public.store_products where id = v_iss.product_id and school_id = p_school for update;
    if v_prod.stock_qty < v_iss.qty then raise exception 'insufficient stock for %', v_prod.name using errcode = 'P0001'; end if;
    select id into v_loc from public.store_locations where school_id = p_school and location_type = 'storeroom' limit 1;
    update public.store_products set stock_qty = stock_qty - v_iss.qty, updated_at = now() where id = v_iss.product_id and school_id = p_school;
    insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, reference_type, reference_id, reason)
    values (p_school, v_iss.product_id, v_loc, -v_iss.qty, 'department_issue', 'department_issue', v_iss.id::text, v_iss.department || ' — ' || v_iss.reason);
    update public.store_department_issues set status = 'issued', issued_by = v_uid where id = v_iss.id;
    return jsonb_build_object('updated', true, 'status', 'issued');
  end if;

  update public.store_department_issues set status = 'rejected', approved_by = v_uid where id = v_iss.id;
  return jsonb_build_object('updated', true, 'status', 'rejected');
end $$;

-- ---------------------------------------------------------------------------
-- 4. Upgrade store_workspace_feed with full Storekeeper spec data
-- ---------------------------------------------------------------------------
create or replace function public.store_workspace_feed(p_school uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_today date := current_date;
begin
  if not app.has_permission(p_school, 'store.sell')
     and not app.has_permission(p_school, 'store.products.manage')
     and not app.has_permission(p_school, 'store.reports.read')
     and not app.has_permission(p_school, 'dashboard.leadership')
     and not app.has_permission(p_school, 'dashboard.finance') then
    raise exception 'missing store permission' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'school', (select jsonb_build_object('id', id, 'name', name, 'status', status) from public.schools where id = p_school),
    'profile', (select jsonb_build_object('userId', id, 'fullName', full_name, 'email', email) from public.profiles where id = (select auth.uid())),
    'summary', jsonb_build_object(
      'productsCount', (select count(*) from public.store_products where school_id = p_school and active and visibility <> 'retired'),
      'lowStockCount', (select count(*) from public.store_products where school_id = p_school and active and visibility <> 'retired' and stock_qty <= reorder_level),
      'outOfStockCount', (select count(*) from public.store_products where school_id = p_school and active and visibility <> 'retired' and stock_qty = 0),
      'stockValueSellingPesewas', (select coalesce(sum(stock_qty * price_pesewas), 0) from public.store_products where school_id = p_school and active),
      'stockValueCostPesewas', (select coalesce(sum(stock_qty * avg_cost_pesewas), 0) from public.store_products where school_id = p_school and active),
      'todaySalesPesewas', (select coalesce(sum(total_pesewas), 0) from public.store_sales where school_id = p_school and created_at::date = v_today),
      'monthSalesPesewas', (select coalesce(sum(total_pesewas), 0) from public.store_sales where school_id = p_school and date_trunc('month', created_at) = date_trunc('month', now())),
      'pendingOrdersCount', (select count(*) from public.parent_store_orders where school_id = p_school and status in ('placed', 'preparing', 'ready')),
      'pendingApprovalsCount', (
        (select count(*) from public.store_adjustments where school_id = p_school and status = 'pending')
        + (select count(*) from public.store_stocktakes where school_id = p_school and status = 'submitted')
      )
    ),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sp.id, 'sku', sp.sku, 'barcode', coalesce(sp.barcode, ''), 'name', sp.name, 'category', sp.category,
        'unit', sp.unit, 'variantLabel', coalesce(sp.variant_label, ''),
        'pricePesewas', sp.price_pesewas, 'avgCostPesewas', sp.avg_cost_pesewas,
        'stockQty', sp.stock_qty, 'reorderLevel', sp.reorder_level, 'active', sp.active,
        'visibility', sp.visibility, 'nextExpiryDate', sp.next_expiry_date
      ) order by sp.category, sp.name)
      from public.store_products sp where sp.school_id = p_school
    ), '[]'::jsonb),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'locationType', l.location_type, 'isDefaultPos', l.is_default_pos) order by l.created_at)
      from public.store_locations l where l.school_id = p_school
    ), '[]'::jsonb),
    'movements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'productName', sp.name, 'sku', sp.sku, 'qtyDelta', m.qty_delta, 'movementType', m.movement_type,
        'referenceType', coalesce(m.reference_type, ''), 'referenceId', coalesce(m.reference_id, ''),
        'reason', coalesce(m.reason, ''), 'actorName', coalesce(pr.full_name, 'Store Staff'), 'createdAt', m.created_at
      ) order by m.created_at desc)
      from (select * from public.store_stock_movements where school_id = p_school order by created_at desc limit 60) m
      join public.store_products sp on sp.id = m.product_id and sp.school_id = m.school_id
      left join public.profiles pr on pr.id = m.created_by
    ), '[]'::jsonb),
    'stockReceipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sr.id, 'productName', sp.name, 'qty', sr.qty, 'unitCostPesewas', sr.unit_cost_pesewas, 'note', coalesce(sr.note, ''), 'receivedOn', sr.received_on
      ) order by sr.created_at desc)
      from public.stock_receipts sr join public.store_products sp on sp.id = sr.product_id and sp.school_id = sr.school_id
      where sr.school_id = p_school
    ), '[]'::jsonb),
    'sales', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ss.id, 'receiptNo', coalesce(ss.receipt_no, substr(ss.id::text, 1, 8)), 'paymentMethod', ss.payment_method,
        'discountPesewas', ss.discount_pesewas, 'totalPesewas', ss.total_pesewas, 'status', ss.status, 'createdAt', ss.created_at,
        'itemCount', (select coalesce(sum(ssi.qty), 0) from public.store_sale_items ssi where ssi.sale_id = ss.id),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('productId', ssi.product_id, 'productName', sp.name, 'qty', ssi.qty, 'unitPricePesewas', ssi.unit_price_pesewas, 'lineTotalPesewas', ssi.line_total_pesewas))
          from public.store_sale_items ssi join public.store_products sp on sp.id = ssi.product_id where ssi.sale_id = ss.id
        ), '[]'::jsonb)
      ) order by ss.created_at desc)
      from (select * from public.store_sales where school_id = p_school order by created_at desc limit 40) ss
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cs.id, 'status', cs.status, 'openingFloatPesewas', cs.opening_float_pesewas,
        'countedCashPesewas', cs.counted_cash_pesewas, 'expectedCashPesewas', cs.expected_cash_pesewas,
        'variancePesewas', cs.variance_pesewas, 'openedAt', cs.opened_at, 'closedAt', cs.closed_at
      ) order by cs.opened_at desc)
      from public.cashier_sessions cs where cs.school_id = p_school and cs.kind = 'store'
    ), '[]'::jsonb),
    'adjustments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'productName', sp.name, 'qtyDelta', a.qty_delta, 'reasonType', a.reason_type,
        'note', a.note, 'status', a.status, 'requestedBy', a.requested_by, 'requesterName', coalesce(pr.full_name, 'Store Staff'), 'createdAt', a.created_at
      ) order by a.created_at desc)
      from public.store_adjustments a
      join public.store_products sp on sp.id = a.product_id and sp.school_id = a.school_id
      left join public.profiles pr on pr.id = a.requested_by
      where a.school_id = p_school
    ), '[]'::jsonb),
    'returns', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'productName', sp.name, 'qty', r.qty, 'reason', r.reason,
        'condition', r.restock_condition, 'refundMethod', r.refund_method, 'refundPesewas', r.refund_pesewas, 'createdAt', r.created_at
      ) order by r.created_at desc)
      from public.store_returns r join public.store_products sp on sp.id = r.product_id and sp.school_id = r.school_id
      where r.school_id = p_school
    ), '[]'::jsonb),
    'stocktakes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id, 'title', st.title, 'countType', st.count_type, 'status', st.status, 'countedBy', st.counted_by,
        'counterName', coalesce(pr.full_name, 'Store Staff'), 'createdAt', st.created_at,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object('productName', sp.name, 'expectedQty', sl.expected_qty, 'countedQty', sl.counted_qty, 'varianceQty', sl.variance_qty))
          from public.store_stocktake_lines sl join public.store_products sp on sp.id = sl.product_id where sl.stocktake_id = st.id
        ), '[]'::jsonb)
      ) order by st.created_at desc)
      from public.store_stocktakes st left join public.profiles pr on pr.id = st.counted_by where st.school_id = p_school
    ), '[]'::jsonb),
    'departmentIssues', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', di.id, 'department', di.department, 'requesterName', di.requester_name,
        'productName', sp.name, 'qty', di.qty, 'reason', di.reason, 'status', di.status, 'createdAt', di.created_at
      ) order by di.created_at desc)
      from public.store_department_issues di join public.store_products sp on sp.id = di.product_id and sp.school_id = di.school_id
      where di.school_id = p_school
    ), '[]'::jsonb),
    'suppliers', coalesce((
      select jsonb_agg(jsonb_build_object('id', sp.id, 'name', sp.name, 'category', sp.category, 'phone', coalesce(sp.phone, ''), 'email', coalesce(sp.email, ''), 'active', sp.active) order by sp.name)
      from public.suppliers sp where sp.school_id = p_school
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'admissionNo', coalesce(st.admission_no, ''), 'fullName', trim(concat_ws(' ', st.first_name, st.last_name))) order by st.first_name)
      from public.students st where st.school_id = p_school and st.status = 'active'
    ), '[]'::jsonb),
    'parentOrders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'orderNo', o.order_no, 'studentId', o.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'guardianName', coalesce(g.full_name, 'Guardian'),
        'paymentMode', o.payment_mode, 'status', o.status, 'totalPesewas', o.total_pesewas, 'note', coalesce(o.note, ''), 'createdAt', o.created_at,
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

-- Record movement on GRN stock receipts too
create or replace function public.receive_stock(p_product uuid, p_qty integer, p_unit_cost_pesewas bigint default 0, p_note text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_school uuid; v_id uuid; v_loc uuid;
begin
  select school_id into v_school from public.store_products where id = p_product;
  if v_school is null then raise exception 'product not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'store.stock.receive') and not app.has_permission(v_school, 'dashboard.leadership') then
    raise exception 'missing permission: store.stock.receive' using errcode = '42501';
  end if;
  if p_qty <= 0 then raise exception 'qty must be positive' using errcode = '22023'; end if;

  insert into public.stock_receipts (school_id, product_id, qty, unit_cost_pesewas, note)
  values (v_school, p_product, p_qty, p_unit_cost_pesewas, p_note) returning id into v_id;

  update public.store_products
  set stock_qty = stock_qty + p_qty,
      avg_cost_pesewas = case when p_unit_cost_pesewas > 0 then p_unit_cost_pesewas else avg_cost_pesewas end,
      last_cost_pesewas = case when p_unit_cost_pesewas > 0 then p_unit_cost_pesewas else last_cost_pesewas end,
      updated_at = now()
  where school_id = v_school and id = p_product;

  select id into v_loc from public.store_locations where school_id = v_school and location_type = 'storeroom' limit 1;
  insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, unit_cost_pesewas, reference_type, reference_id, reason)
  values (v_school, p_product, v_loc, p_qty, 'receipt', coalesce(p_unit_cost_pesewas, 0), 'stock_receipt', v_id::text, coalesce(p_note, 'Goods received note'));

  perform app.audit_event(v_school, 'store.stock_received', 'stock_receipts', v_id::text, null, jsonb_build_object('product_id', p_product, 'qty', p_qty));
  return v_id;
end $$;

commit;
