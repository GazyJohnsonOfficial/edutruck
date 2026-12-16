-- 0013_settings_store_pettycash.sql
-- Remaining Director-portal backends:
--   * school_settings_overview read model (calendar, grading, fee policy,
--     branding — assembled from schools.settings jsonb + academic tables)
--   * petty cash float tracking
--   * discount & refund ledger read model
--   * school store module (products, POS sales, stock receipts, overview)

-- ---------------------------------------------------------------------------
-- School settings snapshot (read-only for the Director)
-- ---------------------------------------------------------------------------
create or replace function public.school_settings_overview(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v jsonb;
  v_school record;
  v_year record;
  v_term record;
  v_next_break date;
  v_scheme uuid;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;
  if not (app.has_permission(p_school, 'school.settings.manage')
          or app.has_permission(p_school, 'dashboard.leadership')
          or app.has_permission(p_school, 'dashboard.academic')
          or app.has_permission(p_school, 'dashboard.finance')) then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  select s.name, s.settings into v_school from schools s where s.id = p_school;

  select y.id, y.name into v_year
  from academic_years y where y.school_id = p_school and y.is_current limit 1;

  select t.id, t.name, t.starts_on, t.ends_on into v_term
  from terms t
  where t.school_id = p_school
    and (v_year.id is null or t.academic_year_id = v_year.id)
  order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
           t.ordinal desc limit 1;

  -- next break = start of the next term after the current one
  select t.starts_on into v_next_break
  from terms t
  where t.school_id = p_school
    and (v_term.id is null or t.ordinal > (
      select ordinal from terms where id = v_term.id))
  order by t.ordinal limit 1;

  select gs.id into v_scheme
  from grading_schemes gs
  where gs.school_id = p_school and gs.is_active limit 1;

  select coalesce(jsonb_agg(row_to_json(g)::jsonb order by g.sort_key), '[]'::jsonb)
  into v
  from (
    select gb.grade,
           lower(gb.score_range)::text || ' – ' || upper(gb.score_range)::text as range_txt,
           coalesce(gb.remark, '') as remark,
           lower(gb.score_range) as sort_key
    from grading_bands gb
    where v_scheme is not null and gb.scheme_id = v_scheme
  ) g;

  return jsonb_build_object(
    'school_name', v_school.name,
    'motto', coalesce(v_school.settings->>'motto', ''),
    'academic_year', coalesce(v_year.name, v_school.settings->>'academic_year_label', ''),
    'current_term', coalesce(v_term.name, ''),
    'term_dates', case when v_term.id is not null
      then to_char(v_term.starts_on, 'DD Mon YYYY') || ' → ' ||
           to_char(v_term.ends_on, 'DD Mon YYYY') else '—' end,
    'next_break', coalesce(to_char(v_next_break, 'DD Mon YYYY'), '—'),
    'grading_scheme', v,
    'fee_policy', jsonb_build_object(
      'grace_period_days', coalesce((v_school.settings #>> '{fee_policy,grace_period_days}')::int, 7),
      'late_penalty_pct', coalesce((v_school.settings #>> '{fee_policy,late_penalty_pct}')::numeric, 5),
      'sibling_discount_pct', coalesce((v_school.settings #>> '{fee_policy,sibling_discount_pct}')::numeric, 10),
      'bursar_daily_cash_limit', coalesce((v_school.settings #>> '{fee_policy,bursar_daily_cash_limit}')::numeric, 5000)
    ),
    'branding', jsonb_build_object(
      'primary_color', coalesce(v_school.settings #>> '{branding,primary_color}', '#FF6A1A'),
      'accent_color', coalesce(v_school.settings #>> '{branding,accent_color}', '#191919'),
      'crest_label', coalesce(v_school.settings #>> '{branding,crest_label}', 'School Crest')
    )
  );
end $$;

revoke execute on function public.school_settings_overview(uuid) from public, anon;
grant execute on function public.school_settings_overview(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Petty cash float (bursar cash-in-drawer oversight)
-- ---------------------------------------------------------------------------
create table public.petty_cash_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  direction text not null check (direction in ('in','out')),
  amount_pesewas bigint not null check (amount_pesewas > 0),
  reason text not null,
  spent_on date not null default current_date,
  recorded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (school_id, id)
);
create index petty_cash_school on public.petty_cash_entries (school_id, spent_on desc);

alter table public.petty_cash_entries enable row level security;

create policy petty_cash_select on public.petty_cash_entries for select to authenticated
  using (app.has_permission(school_id,'expenses.create')
      or app.has_permission(school_id,'expenses.approve')
      or app.has_permission(school_id,'finance.reports')
      or app.has_permission(school_id,'dashboard.finance'));
create policy petty_cash_insert on public.petty_cash_entries for insert to authenticated
  with check (app.has_permission(school_id,'expenses.create'));

create trigger petty_cash_audit after insert or update or delete on public.petty_cash_entries
  for each row execute function app.audit_row();

create or replace function public.petty_cash_summary(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v record;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'finance.reports')
     and not app.has_permission(p_school, 'expenses.create') then
    raise exception 'missing permission' using errcode = '42501';
  end if;
  select coalesce(sum(case when direction = 'in' then amount_pesewas
                           else -amount_pesewas end), 0) as balance_pesewas,
         max(created_at) as last_entry_at
    into v
  from petty_cash_entries where school_id = p_school;
  return jsonb_build_object(
    'balance_pesewas', v.balance_pesewas,
    'last_entry_at', v.last_entry_at
  );
end $$;

revoke execute on function public.petty_cash_summary(uuid) from public, anon;
grant execute on function public.petty_cash_summary(uuid) to authenticated;

create or replace function public.record_petty_cash(
  p_direction text, p_amount_pesewas bigint, p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_id uuid; v_balance bigint;
begin
  if p_direction not in ('in','out') then
    raise exception 'direction must be in or out' using errcode = '22023';
  end if;
  if p_amount_pesewas <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;
  select m.school_id into v_school
  from school_memberships m
  where m.user_id = (select auth.uid()) and m.status = 'active'
    and app.has_permission(m.school_id, 'expenses.create')
  order by m.created_at limit 1;
  if v_school is null then
    raise exception 'missing permission: expenses.create' using errcode = '42501';
  end if;

  if p_direction = 'out' then
    select coalesce(sum(case when direction = 'in' then amount_pesewas
                             else -amount_pesewas end), 0) into v_balance
    from petty_cash_entries where school_id = v_school;
    if v_balance - p_amount_pesewas < 0 then
      raise exception 'petty cash balance would go negative' using errcode = 'P0001';
    end if;
  end if;

  insert into petty_cash_entries (school_id, direction, amount_pesewas, reason)
  values (v_school, p_direction, p_amount_pesewas, p_reason)
  returning id into v_id;

  perform app.audit_event(v_school, 'petty_cash.' || p_direction, 'petty_cash_entries',
    v_id::text, null,
    jsonb_build_object('amount_pesewas', p_amount_pesewas, 'reason', p_reason));
  return v_id;
end $$;

revoke execute on function public.record_petty_cash(text, bigint, text) from public, anon;
grant execute on function public.record_petty_cash(text, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Discount & refund ledger (finance view)
-- ---------------------------------------------------------------------------
create or replace function public.discount_refund_ledger(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'finance.reports')
     and not app.has_permission(p_school, 'discounts.approve')
     and not app.has_permission(p_school, 'refunds.approve')
     and not app.has_permission(p_school, 'dashboard.finance') then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  with entries as (
    select a.id, 'Discount'::text as entry_type,
           trim(concat_ws(' ', s.first_name, s.last_name)) as student_name,
           a.reason, a.amount_pesewas,
           coalesce(a.decided_at, a.created_at) as entry_date,
           case when a.status = 'approved' then 'Approved' else 'Pending Sign-Off' end as status
    from adjustments a
    join bills b on b.school_id = a.school_id and b.id = a.bill_id
    join students s on s.school_id = b.school_id and s.id = b.student_id
    where a.school_id = p_school and a.kind = 'discount'

    union all

    select r.id, 'Refund',
           coalesce(p.payer_name,
             trim(concat_ws(' ', s.first_name, s.last_name)), '—'),
           r.reason, r.amount_pesewas,
           coalesce(r.decided_at, r.created_at),
           case when r.status = 'approved' then 'Approved' else 'Pending Sign-Off' end
    from refunds r
    left join payments p on p.school_id = r.school_id and p.id = r.payment_id
    left join students s on s.school_id = p.school_id and s.id = p.student_id
    where r.school_id = p_school
  )
  select coalesce(jsonb_agg(row_to_json(e)::jsonb order by e.entry_date desc), '[]'::jsonb)
  into v from (select * from entries order by entry_date desc limit 100) e;

  return v;
end $$;

revoke execute on function public.discount_refund_ledger(uuid) from public, anon;
grant execute on function public.discount_refund_ledger(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- School store module
-- ---------------------------------------------------------------------------
create table public.store_products (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  sku text not null default '',
  name text not null,
  category text not null default 'General',
  price_pesewas bigint not null default 0 check (price_pesewas >= 0),
  stock_qty int not null default 0 check (stock_qty >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);
create index store_products_school on public.store_products (school_id, active);

create table public.stock_receipts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  product_id uuid not null,
  qty int not null check (qty > 0),
  unit_cost_pesewas bigint not null default 0 check (unit_cost_pesewas >= 0),
  note text,
  received_by uuid not null default auth.uid(),
  received_on date not null default current_date,
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, product_id)
    references public.store_products (school_id, id)
);

create table public.store_sales (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  cashier_session_id uuid,
  sold_by uuid not null default auth.uid(),
  total_pesewas bigint not null default 0 check (total_pesewas >= 0),
  status text not null default 'completed' check (status in ('completed','voided')),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, cashier_session_id)
    references public.cashier_sessions (school_id, id)
);
create index store_sales_school on public.store_sales (school_id, created_at desc);

create table public.store_sale_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  sale_id uuid not null,
  product_id uuid not null,
  qty int not null check (qty > 0),
  unit_price_pesewas bigint not null check (unit_price_pesewas >= 0),
  line_total_pesewas bigint not null check (line_total_pesewas >= 0),
  created_at timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, sale_id)
    references public.store_sales (school_id, id) on delete cascade,
  foreign key (school_id, product_id)
    references public.store_products (school_id, id)
);
create index store_sale_items_sale on public.store_sale_items (school_id, sale_id);

alter table public.store_products enable row level security;
alter table public.stock_receipts enable row level security;
alter table public.store_sales enable row level security;
alter table public.store_sale_items enable row level security;

create policy store_products_select on public.store_products for select to authenticated
  using (app.has_permission(school_id,'store.products.manage')
      or app.has_permission(school_id,'store.sell')
      or app.has_permission(school_id,'store.reports')
      or app.has_permission(school_id,'dashboard.leadership'));
create policy store_products_insert on public.store_products for insert to authenticated
  with check (app.has_permission(school_id,'store.products.manage'));
create policy store_products_update on public.store_products for update to authenticated
  using (app.has_permission(school_id,'store.products.manage'))
  with check (app.has_permission(school_id,'store.products.manage'));

create policy stock_receipts_select on public.stock_receipts for select to authenticated
  using (app.has_permission(school_id,'store.stock.receive')
      or app.has_permission(school_id,'store.stock.approve')
      or app.has_permission(school_id,'store.reports')
      or app.has_permission(school_id,'dashboard.leadership'));
-- inserts via receive_stock RPC

create policy store_sales_select on public.store_sales for select to authenticated
  using (app.has_permission(school_id,'store.reports')
      or app.has_permission(school_id,'store.sell')
      or app.has_permission(school_id,'dashboard.leadership')
      or app.has_permission(school_id,'dashboard.finance'));
-- inserts via store_sell RPC

create policy store_sale_items_select on public.store_sale_items for select to authenticated
  using (app.has_permission(school_id,'store.reports')
      or app.has_permission(school_id,'store.sell')
      or app.has_permission(school_id,'dashboard.leadership'));

create trigger store_products_touch before update on public.store_products
  for each row execute function app.touch_updated_at();
create trigger store_products_audit after insert or update or delete on public.store_products
  for each row execute function app.audit_row();
create trigger stock_receipts_audit after insert or update or delete on public.stock_receipts
  for each row execute function app.audit_row();
create trigger store_sales_audit after insert or update or delete on public.store_sales
  for each row execute function app.audit_row();

create or replace function public.store_sell(
  p_items jsonb, p_session uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_sale uuid; v_total bigint := 0; v_item jsonb;
  v_product record; v_qty int;
begin
  select m.school_id into v_school
  from school_memberships m
  where m.user_id = (select auth.uid()) and m.status = 'active'
    and app.has_permission(m.school_id, 'store.sell')
  order by m.created_at limit 1;
  if v_school is null then
    raise exception 'missing permission: store.sell' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'sale must contain at least one item' using errcode = '22023';
  end if;

  insert into store_sales (school_id, cashier_session_id, total_pesewas)
  values (v_school, p_session, 0)
  returning id into v_sale;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty <= 0 then
      raise exception 'invalid qty' using errcode = '22023';
    end if;
    select id, name, price_pesewas, stock_qty into v_product
    from store_products
    where school_id = v_school and id = (v_item->>'product_id')::uuid and active
    for update;
    if v_product.id is null then
      raise exception 'product not found' using errcode = 'P0001';
    end if;
    if v_product.stock_qty < v_qty then
      raise exception 'insufficient stock for %', v_product.name using errcode = 'P0001';
    end if;

    update store_products set stock_qty = stock_qty - v_qty
    where school_id = v_school and id = v_product.id;

    insert into store_sale_items
      (school_id, sale_id, product_id, qty, unit_price_pesewas, line_total_pesewas)
    values (v_school, v_sale, v_product.id, v_qty, v_product.price_pesewas,
            v_product.price_pesewas * v_qty);
    v_total := v_total + v_product.price_pesewas * v_qty;
  end loop;

  update store_sales set total_pesewas = v_total where id = v_sale;

  perform app.audit_event(v_school, 'store.sale', 'store_sales',
    v_sale::text, null,
    jsonb_build_object('total_pesewas', v_total, 'items', jsonb_array_length(p_items)));
  return v_sale;
end $$;

revoke execute on function public.store_sell(jsonb, uuid) from public, anon;
grant execute on function public.store_sell(jsonb, uuid) to authenticated;

create or replace function public.receive_stock(
  p_product uuid, p_qty int, p_unit_cost_pesewas bigint default 0, p_note text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid; v_id uuid;
begin
  select school_id into v_school from store_products where id = p_product;
  if v_school is null then raise exception 'product not found' using errcode = 'P0001'; end if;
  if not app.has_permission(v_school, 'store.stock.receive') then
    raise exception 'missing permission: store.stock.receive' using errcode = '42501';
  end if;
  if p_qty <= 0 then raise exception 'qty must be positive' using errcode = '22023'; end if;

  insert into stock_receipts (school_id, product_id, qty, unit_cost_pesewas, note)
  values (v_school, p_product, p_qty, p_unit_cost_pesewas, p_note)
  returning id into v_id;

  update store_products set stock_qty = stock_qty + p_qty
  where school_id = v_school and id = p_product;

  perform app.audit_event(v_school, 'store.stock_received', 'stock_receipts',
    v_id::text, null,
    jsonb_build_object('product_id', p_product, 'qty', p_qty));
  return v_id;
end $$;

revoke execute on function public.receive_stock(uuid, int, bigint, text) from public, anon;
grant execute on function public.receive_stock(uuid, int, bigint, text) to authenticated;

create or replace function public.store_overview(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'store.reports')
     and not app.has_permission(p_school, 'dashboard.leadership')
     and not app.has_permission(p_school, 'dashboard.finance') then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'products_count', (select count(*) from store_products
                       where school_id = p_school and active),
    'low_stock_count', (select count(*) from store_products
                        where school_id = p_school and active and stock_qty <= 5),
    'today_sale_count', (select count(*) from store_sales
                         where school_id = p_school and status = 'completed'
                           and created_at::date = current_date),
    'today_sales_pesewas', (select coalesce(sum(total_pesewas),0) from store_sales
                            where school_id = p_school and status = 'completed'
                              and created_at::date = current_date),
    'month_sales_pesewas', (select coalesce(sum(total_pesewas),0) from store_sales
                            where school_id = p_school and status = 'completed'
                              and created_at >= date_trunc('month', current_date)),
    'last_sale_at', (select max(created_at) from store_sales
                     where school_id = p_school and status = 'completed')
  ) into v;

  return v;
end $$;

revoke execute on function public.store_overview(uuid) from public, anon;
grant execute on function public.store_overview(uuid) to authenticated;
