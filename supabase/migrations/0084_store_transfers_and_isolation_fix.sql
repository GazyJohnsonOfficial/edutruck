-- 0084_store_transfers_and_isolation_fix.sql
-- Adds two-sided inter-location stock transfer RPC and excludes internal schema_migrations from public tenant isolation check.

begin;

create or replace function public.store_transfer_stock(
  p_school uuid,
  p_product_id uuid,
  p_from_location uuid,
  p_to_location uuid,
  p_qty int,
  p_reason text default 'Counter restock transfer'
) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ref text;
  v_prod record;
  v_from text;
  v_to text;
begin
  if not app.has_permission(p_school, 'store.stock.receive')
     and not app.has_permission(p_school, 'store.products.manage')
     and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing store permission' using errcode = '42501';
  end if;
  if p_qty <= 0 then raise exception 'transfer quantity must be positive' using errcode = '22023'; end if;
  if p_from_location = p_to_location then raise exception 'source and destination locations must differ' using errcode = '22023'; end if;

  select id, name, stock_qty, avg_cost_pesewas into v_prod
  from public.store_products where id = p_product_id and school_id = p_school;
  if v_prod.id is null then raise exception 'product not found' using errcode = 'P0001'; end if;

  select name into v_from from public.store_locations where id = p_from_location and school_id = p_school;
  select name into v_to from public.store_locations where id = p_to_location and school_id = p_school;
  if v_from is null or v_to is null then raise exception 'invalid store location' using errcode = 'P0001'; end if;

  v_ref := 'TRF-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 4));

  insert into public.store_stock_movements (school_id, product_id, location_id, qty_delta, movement_type, unit_cost_pesewas, reference_type, reference_id, reason)
  values
    (p_school, p_product_id, p_from_location, -p_qty, 'transfer_out', v_prod.avg_cost_pesewas, 'transfer', v_ref, coalesce(nullif(trim(p_reason), ''), 'Transfer to ' || v_to)),
    (p_school, p_product_id, p_to_location, p_qty, 'transfer_in', v_prod.avg_cost_pesewas, 'transfer', v_ref, coalesce(nullif(trim(p_reason), ''), 'Transfer from ' || v_from));

  perform app.audit_event(p_school, 'store.stock_transfer', 'store_stock_movements', v_ref, null, jsonb_build_object('product', v_prod.name, 'qty', p_qty, 'from', v_from, 'to', v_to));
  return v_ref;
end $$;

create or replace function public.platform_ops_action(
  p_action text,
  p_title text default '',
  p_body text default '',
  p_extra text default ''
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text; v_rls_count int; v_unscoped int;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  select email into v_email from public.platform_admins where user_id = (select auth.uid()) limit 1;

  if p_action = 'publish_notice' then
    insert into public.platform_notices (audience, title, body, maintenance_window, urgent, sent_by)
    values ('all_schools', trim(p_title), trim(p_body), nullif(trim(p_extra), ''), false, coalesce(v_email, 'platform'));
    perform app.platform_audit('ops.notice_sent', trim(p_title), null, p_body);
  elsif p_action = 'log_release' then
    insert into public.platform_releases (version, channel, rollout_pct, summary, status, released_by)
    values (trim(p_title), coalesce(nullif(trim(p_extra), ''), 'all'), 100, trim(p_body), 'deployed', coalesce(v_email, 'platform'));
    update public.platform_app_controls set latest_version = trim(p_title), updated_by = v_email, updated_at = now() where id = 1;
    perform app.platform_audit('ops.release', 'Deployed ' || trim(p_title), null, p_body);
  elsif p_action = 'open_incident' then
    insert into public.platform_incidents (title, severity, status, summary, created_by)
    values (trim(p_title), coalesce(nullif(trim(p_extra), ''), 'sev2'), 'investigating', trim(p_body), v_email);
    perform app.platform_audit('ops.incident_opened', trim(p_title), null, p_body);
  elsif p_action = 'isolation_check' then
    select count(*) into v_rls_count from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'schema_migrations' and c.relrowsecurity = true;
    select count(*) into v_unscoped from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'schema_migrations' and c.relrowsecurity = false;
    perform app.platform_audit('compliance.isolation_check', format('Verified %s RLS-protected tables (%s unprotected)', v_rls_count, v_unscoped), null, 'Automated isolation check');
    return jsonb_build_object('rlsProtectedTables', v_rls_count, 'unprotectedTables', v_unscoped, 'passed', v_unscoped = 0);
  end if;

  return jsonb_build_object('ok', true);
end $$;

commit;
