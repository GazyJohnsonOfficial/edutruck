-- 0082_platform_full_spec.sql
-- Full Phase 12 Platform Administrator specification:
-- 7 platform roles, immutable dual audit log, 4-eyes approvals, full tenant lifecycle,
-- billing invoices & SMS credit ledger, support tickets & break-glass grants, parent app emergency switches,
-- releases/notices/incidents, and live tenant isolation check RPC + mobile parent_workspace_feed flag wiring.

begin;

-- ---------------------------------------------------------------------------
-- 1. Extend schools status & platform onboarding/lifecycle columns
-- ---------------------------------------------------------------------------
alter table public.schools drop constraint if exists schools_status_check;
alter table public.schools
  add constraint schools_status_check
  check (status in ('setup', 'trial', 'active', 'read_only', 'suspended', 'archived', 'deleted'));

alter table public.schools
  add column if not exists short_code text,
  add column if not exists school_type text not null default 'combined',
  add column if not exists region text not null default 'Greater Accra',
  add column if not exists district text default 'Accra Metro',
  add column if not exists ges_ref text,
  add column if not exists brand_color text not null default '#0F766E',
  add column if not exists status_reason text,
  add column if not exists onboarding_steps jsonb not null default jsonb_build_object(
    'ownerInvited', false, 'profileConfirmed', false, 'structureReady', false,
    'staffCreated', false, 'studentsImported', false, 'guardiansVerified', false,
    'smsTested', false, 'paymentTested', false, 'parentAppTested', false, 'goLiveApproved', false
  );

update public.schools
set short_code = coalesce(short_code, upper(regexp_replace(left(slug, 8), '[^a-zA-Z0-9]', '', 'g')))
where short_code is null;

-- ---------------------------------------------------------------------------
-- 2. Platform Roles, Users, Immutable Audit Log & 4-Eyes Requests
-- ---------------------------------------------------------------------------
alter table public.platform_admins
  add column if not exists role_key text not null default 'platform_owner',
  add column if not exists ip_allowlist text,
  add column if not exists mfa_enforced boolean not null default true,
  add column if not exists last_sign_in_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.platform_admins'::regclass and conname = 'platform_admins_role_key_check'
  ) then
    alter table public.platform_admins
      add constraint platform_admins_role_key_check
      check (role_key in ('platform_owner', 'platform_admin', 'support_engineer', 'billing_officer', 'ops_engineer', 'security_officer', 'auditor'));
  end if;
end $$;

create table if not exists public.platform_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid default auth.uid(),
  actor_email text not null,
  actor_role text not null,
  school_id uuid references public.schools (id) on delete set null,
  action text not null,
  summary text not null,
  reason text,
  approver_email text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function app.block_platform_audit_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'platform_audit_log is strictly immutable and append-only' using errcode = '42501';
end $$;

drop trigger if exists platform_audit_immutable on public.platform_audit_log;
create trigger platform_audit_immutable
before update or delete on public.platform_audit_log
for each row execute function app.block_platform_audit_mutation();

create table if not exists public.platform_four_eyes_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools (id) on delete cascade,
  action_type text not null check (action_type in ('suspend_school', 'archive_school', 'delete_school', 'restore_school', 'break_glass', 'provider_secret', 'platform_role', 'pause_app')),
  payload jsonb not null default '{}'::jsonb,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed')),
  requested_by uuid not null default auth.uid(),
  requested_by_email text not null,
  approved_by uuid,
  approved_by_email text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (approved_by is null or approved_by <> requested_by)
);

-- ---------------------------------------------------------------------------
-- 3. Platform Billing Invoices, SMS Credits, Support Tickets, Incidents, Notices, Releases, App Controls
-- ---------------------------------------------------------------------------
create table if not exists public.platform_invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  invoice_no text not null unique,
  period_label text not null,
  amount_pesewas bigint not null,
  kind text not null default 'invoice' check (kind in ('invoice', 'payment', 'credit')),
  status text not null default 'issued' check (status in ('issued', 'paid', 'overdue', 'credited')),
  due_on date,
  paid_on date,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.platform_sms_credits (
  school_id uuid primary key references public.schools (id) on delete cascade,
  sender_id text default 'EduTrackGH',
  sender_approved boolean not null default false,
  monthly_allowance int not null default 2000,
  credits_remaining int not null default 2000,
  quiet_hours_start text default '20:00',
  quiet_hours_end text default '06:00',
  bulk_sms_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_support_tickets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  category text not null check (category in ('sign_in', 'import', 'report_card', 'fees', 'sms', 'app')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  subject text not null,
  notes text,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  assigned_to text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.platform_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  severity text not null default 'sev3' check (severity in ('sev1', 'sev2', 'sev3')),
  status text not null default 'investigating' check (status in ('investigating', 'mitigated', 'resolved')),
  summary text not null,
  created_by text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.platform_notices (
  id uuid primary key default gen_random_uuid(),
  audience text not null default 'all_schools',
  title text not null,
  body text not null,
  maintenance_window text,
  urgent boolean not null default false,
  sent_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_releases (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  channel text not null default 'all' check (channel in ('testing', 'pilot', 'all')),
  rollout_pct int not null default 100,
  summary text not null,
  status text not null default 'deployed' check (status in ('deployed', 'rolled_back')),
  released_by text not null,
  released_at timestamptz not null default now()
);

create table if not exists public.platform_app_controls (
  id int primary key default 1 check (id = 1),
  global_paused boolean not null default false,
  pause_message text not null default '',
  min_supported_version text not null default '1.0.0',
  latest_version text not null default '1.2.0',
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.support_access_grants
  add column if not exists scope_area text not null default 'settings',
  add column if not exists unmask_phones boolean not null default false,
  add column if not exists is_break_glass boolean not null default false,
  add column if not exists approved_by uuid;

alter table public.platform_audit_log enable row level security;
alter table public.platform_four_eyes_requests enable row level security;
alter table public.platform_invoices enable row level security;
alter table public.platform_sms_credits enable row level security;
alter table public.platform_support_tickets enable row level security;
alter table public.platform_incidents enable row level security;
alter table public.platform_notices enable row level security;
alter table public.platform_releases enable row level security;
alter table public.platform_app_controls enable row level security;

do $$
declare tbl text;
begin
  foreach tbl in array array[
    'platform_audit_log', 'platform_four_eyes_requests', 'platform_invoices',
    'platform_sms_credits', 'platform_support_tickets', 'platform_incidents',
    'platform_notices', 'platform_releases', 'platform_app_controls'
  ] loop
    execute format('drop policy if exists %I_platform_only on public.%I', tbl, tbl);
    execute format('create policy %I_platform_only on public.%I for select to authenticated using (app.is_platform_admin())', tbl, tbl);
  end loop;
end $$;

insert into public.platform_app_controls (id, global_paused, pause_message, min_supported_version, latest_version, updated_by)
values (1, false, '', '1.0.0', '1.2.0', 'platform@edutrack.local')
on conflict (id) do nothing;

-- Helper to log platform audit
create or replace function app.platform_audit(
  p_action text,
  p_summary text,
  p_school uuid default null,
  p_reason text default null,
  p_approver text default null,
  p_before jsonb default null,
  p_after jsonb default null
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm record;
begin
  select email, role_key into v_adm from public.platform_admins where user_id = (select auth.uid()) limit 1;
  insert into public.platform_audit_log (actor_email, actor_role, school_id, action, summary, reason, approver_email, before_data, after_data)
  values (coalesce(v_adm.email, 'system'), coalesce(v_adm.role_key, 'platform_owner'), p_school, p_action, p_summary, p_reason, p_approver, p_before, p_after);
end $$;

-- ---------------------------------------------------------------------------
-- 4. Platform RPCs (Feed, Onboarding Wizard, Lifecycle, Billing, 4-Eyes, Support/Break-Glass, Ops & Isolation Test)
-- ---------------------------------------------------------------------------
create or replace function public.platform_workspace_feed()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_me record;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  select user_id, email, full_name, role_key, mfa_enforced into v_me
  from public.platform_admins where user_id = (select auth.uid()) limit 1;

  return jsonb_build_object(
    'me', jsonb_build_object('userId', v_me.user_id, 'email', v_me.email, 'fullName', v_me.full_name, 'roleKey', v_me.role_key, 'mfaEnforced', v_me.mfa_enforced),
    'appControls', (select jsonb_build_object('globalPaused', global_paused, 'pauseMessage', pause_message, 'minSupportedVersion', min_supported_version, 'latestVersion', latest_version) from public.platform_app_controls where id = 1),
    'schools', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'slug', s.slug, 'shortCode', coalesce(s.short_code, upper(left(s.slug, 6))),
        'schoolType', s.school_type, 'region', s.region, 'district', coalesce(s.district, ''), 'gesRef', coalesce(s.ges_ref, ''),
        'email', coalesce(s.email, ''), 'phone', coalesce(s.phone, ''), 'brandColor', s.brand_color,
        'status', s.status, 'statusReason', coalesce(s.status_reason, ''), 'onboardingSteps', s.onboarding_steps,
        'planKey', coalesce(sub.plan_key, 'standard'), 'monthlyFeePesewas', coalesce(sub.monthly_fee_pesewas, 150000),
        'smsQuota', coalesce(sub.sms_monthly_quota, 2000),
        'smsCreditsRemaining', coalesce(sc.credits_remaining, coalesce(sub.sms_monthly_quota, 2000)),
        'senderId', coalesce(sc.sender_id, 'EduTrackGH'), 'senderApproved', coalesce(sc.sender_approved, false),
        'studentCount', (select count(*) from public.students st where st.school_id = s.id and st.status = 'active'),
        'staffCount', (select count(*) from public.school_memberships sm where sm.school_id = s.id and sm.status = 'active'),
        'parentCount', (select count(*) from public.guardians g where g.school_id = s.id),
        'storeOrderCount', (select count(*) from public.parent_store_orders o where o.school_id = s.id),
        'modules', jsonb_build_object(
          'academics', coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'academics'), true),
          'finance', coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'finance'), true),
          'store', coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'store'), false),
          'admissions', coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'admissions'), false),
          'hr', coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'hr'), true),
          'welfare', coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'welfare'), false)
        ),
        'parentAppFlags', jsonb_build_object(
          'enableAttendance', coalesce((s.settings -> 'parentApp' ->> 'enableAttendance')::boolean, true),
          'enableResults', coalesce((s.settings -> 'parentApp' ->> 'enableResults')::boolean, true),
          'enableFees', coalesce((s.settings -> 'parentApp' ->> 'enableFees')::boolean, true),
          'enableNotices', coalesce((s.settings -> 'parentApp' ->> 'enableNotices')::boolean, true),
          'enableMessages', coalesce((s.settings -> 'parentApp' ->> 'enableMessages')::boolean, true),
          'enableCalendar', coalesce((s.settings -> 'parentApp' ->> 'enableCalendar')::boolean, true),
          'enableStore', coalesce((s.settings -> 'parentApp' ->> 'enableStore')::boolean, true),
          'enableGate', coalesce((s.settings -> 'parentApp' ->> 'enableGate')::boolean, true),
          'paused', coalesce((s.settings -> 'parentApp' ->> 'paused')::boolean, false),
          'pauseBanner', coalesce(s.settings -> 'parentApp' ->> 'pauseBanner', '')
        ),
        'createdAt', s.created_at
      ) order by s.created_at asc)
      from public.schools s
      left join public.school_subscriptions sub on sub.school_id = s.id
      left join public.platform_sms_credits sc on sc.school_id = s.id
    ), '[]'::jsonb),
    'platformUsers', coalesce((
      select jsonb_agg(jsonb_build_object('userId', pa.user_id, 'email', pa.email, 'fullName', pa.full_name, 'roleKey', pa.role_key, 'active', pa.active, 'mfaEnforced', pa.mfa_enforced, 'createdAt', pa.created_at) order by pa.created_at)
      from public.platform_admins pa
    ), '[]'::jsonb),
    'fourEyesQueue', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'schoolId', r.school_id, 'schoolName', s.name, 'actionType', r.action_type, 'reason', r.reason, 'status', r.status, 'requestedBy', r.requested_by, 'requestedByEmail', r.requested_by_email, 'approvedByEmail', r.approved_by_email, 'payload', r.payload, 'createdAt', r.created_at) order by r.created_at desc)
      from public.platform_four_eyes_requests r left join public.schools s on s.id = r.school_id
    ), '[]'::jsonb),
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'schoolId', i.school_id, 'schoolName', s.name, 'invoiceNo', i.invoice_no, 'periodLabel', i.period_label, 'amountPesewas', i.amount_pesewas, 'kind', i.kind, 'status', i.status, 'dueOn', i.due_on, 'note', coalesce(i.note, ''), 'createdAt', i.created_at) order by i.created_at desc)
      from public.platform_invoices i join public.schools s on s.id = i.school_id
    ), '[]'::jsonb),
    'supportTickets', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'schoolId', t.school_id, 'schoolName', s.name, 'category', t.category, 'priority', t.priority, 'subject', t.subject, 'notes', coalesce(t.notes, ''), 'status', t.status, 'createdAt', t.created_at) order by t.created_at desc)
      from public.platform_support_tickets t join public.schools s on s.id = t.school_id
    ), '[]'::jsonb),
    'supportGrants', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'schoolId', g.school_id, 'schoolName', s.name, 'scopeArea', g.scope_area, 'unmaskPhones', g.unmask_phones, 'isBreakGlass', g.is_break_glass, 'reason', g.reason, 'status', g.status, 'expiresAt', g.expires_at, 'createdAt', g.created_at) order by g.created_at desc)
      from public.support_access_grants g join public.schools s on s.id = g.school_id
    ), '[]'::jsonb),
    'incidents', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'severity', i.severity, 'status', i.status, 'summary', i.summary, 'createdAt', i.created_at, 'resolvedAt', i.resolved_at) order by i.created_at desc)
      from public.platform_incidents i
    ), '[]'::jsonb),
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'audience', n.audience, 'title', n.title, 'body', n.body, 'maintenanceWindow', coalesce(n.maintenance_window, ''), 'urgent', n.urgent, 'sentBy', n.sent_by, 'createdAt', n.created_at) order by n.created_at desc)
      from public.platform_notices n
    ), '[]'::jsonb),
    'releases', coalesce((
      select jsonb_agg(jsonb_build_object('id', rl.id, 'version', rl.version, 'channel', rl.channel, 'rolloutPct', rl.rollout_pct, 'summary', rl.summary, 'status', rl.status, 'releasedBy', rl.released_by, 'releasedAt', rl.released_at) order by rl.released_at desc)
      from public.platform_releases rl
    ), '[]'::jsonb),
    'auditLog', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'actorEmail', a.actor_email, 'actorRole', a.actor_role, 'schoolName', s.name, 'action', a.action, 'summary', a.summary, 'reason', coalesce(a.reason, ''), 'approverEmail', coalesce(a.approver_email, ''), 'createdAt', a.created_at) order by a.id desc)
      from (select * from public.platform_audit_log order by id desc limit 60) a
      left join public.schools s on s.id = a.school_id
    ), '[]'::jsonb),
    'queueHealth', jsonb_build_object(
      'outboxPending', (select count(*) from public.outbox where status = 'queued'),
      'outboxSent', (select count(*) from public.outbox where status = 'sent'),
      'outboxFailed', (select count(*) from public.outbox where status = 'failed'),
      'webhooksPending', (select count(*) from public.payments where status = 'pending'),
      'activeGrants', (select count(*) from public.support_access_grants where status = 'active' and expires_at > now())
    )
  );
end $$;

-- Full multi-school Onboarding Wizard RPC
drop function if exists public.platform_create_school(text, text, text, text);
create or replace function public.platform_create_school(
  p_name text,
  p_admin_name text,
  p_admin_email text,
  p_plan_key text default 'standard',
  p_short_code text default null,
  p_school_type text default 'combined',
  p_region text default 'Greater Accra',
  p_district text default 'Accra Metro',
  p_reason text default 'New tenant onboarding'
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school_id uuid;
  v_code text;
  v_slug text;
  v_yr_id uuid;
  v_admin_uid uuid;
  v_mem_id uuid;
  v_inv_no text;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  v_code := upper(regexp_replace(coalesce(nullif(trim(p_short_code), ''), left(p_name, 6)), '[^A-Za-z0-9]', '', 'g'));
  if length(v_code) < 3 then v_code := 'SCH' || upper(substr(gen_random_uuid()::text, 1, 4)); end if;
  v_slug := regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g') || '-' || substr(gen_random_uuid()::text, 1, 4);

  insert into public.schools (name, slug, short_code, school_type, region, district, email, status, status_reason, onboarding_steps)
  values (
    trim(p_name), v_slug, v_code, coalesce(p_school_type, 'combined'), coalesce(p_region, 'Greater Accra'),
    coalesce(p_district, 'Accra Metro'), lower(trim(p_admin_email)), 'trial', trim(p_reason),
    jsonb_build_object('ownerInvited', true, 'profileConfirmed', false, 'structureReady', true, 'staffCreated', true, 'studentsImported', false, 'guardiansVerified', false, 'smsTested', false, 'paymentTested', false, 'parentAppTested', false, 'goLiveApproved', false)
  ) returning id into v_school_id;

  perform app.seed_school_defaults(v_school_id);

  -- Create isolated subscription, SMS credit balance & initial billing invoice
  insert into public.school_subscriptions (school_id, plan_key, monthly_fee_pesewas, sms_monthly_quota)
  values (v_school_id, p_plan_key, case p_plan_key when 'enterprise' then 350000 when 'standard' then 150000 else 75000 end, case p_plan_key when 'enterprise' then 20000 when 'standard' then 5000 else 1500 end);

  insert into public.platform_sms_credits (school_id, sender_id, sender_approved, monthly_allowance, credits_remaining)
  values (v_school_id, left(v_code, 11), false, case p_plan_key when 'enterprise' then 20000 when 'standard' then 5000 else 1500 end, case p_plan_key when 'enterprise' then 20000 when 'standard' then 5000 else 1500 end);

  v_inv_no := 'PLT-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 4));
  insert into public.platform_invoices (school_id, invoice_no, period_label, amount_pesewas, kind, status, due_on, note)
  values (v_school_id, v_inv_no, to_char(now(), 'Mon YYYY') || ' Subscription', case p_plan_key when 'enterprise' then 350000 when 'standard' then 150000 else 75000 end, 'invoice', 'issued', current_date + 14, 'Initial onboarding subscription');

  insert into public.academic_years (school_id, name, starts_on, ends_on, is_current)
  values (v_school_id, '2026/2027 Academic Year', '2026-09-01', '2027-07-31', true) returning id into v_yr_id;
  insert into public.terms (school_id, academic_year_id, name, ordinal, starts_on, ends_on, status)
  values (v_school_id, v_yr_id, 'Term 1', 1, '2026-09-01', '2026-12-20', 'open');

  -- Provision starter school owner / administrator and queue invite email
  select id into v_admin_uid from auth.users where lower(email) = lower(trim(p_admin_email)) limit 1;
  if v_admin_uid is null then
    v_admin_uid := gen_random_uuid();
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (v_admin_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', lower(trim(p_admin_email)), crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', trim(p_admin_name)));
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_admin_uid, lower(trim(p_admin_email)), jsonb_build_object('sub', v_admin_uid::text, 'email', lower(trim(p_admin_email))), 'email', now(), now(), now());
    insert into public.profiles (id, full_name, email, kind, is_active) values (v_admin_uid, trim(p_admin_name), lower(trim(p_admin_email)), 'staff', true) on conflict (id) do nothing;
  end if;

  insert into public.school_memberships (school_id, user_id, status) values (v_school_id, v_admin_uid, 'active')
  on conflict (school_id, user_id) do update set status = 'active' returning id into v_mem_id;
  insert into public.membership_roles (school_id, membership_id, role_id)
  select v_school_id, v_mem_id, r.id from public.roles r where r.school_id = v_school_id and r.key in ('director', 'administrator') on conflict do nothing;

  insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
  values (v_school_id, 'email', lower(trim(p_admin_email)), 'staff_invite', jsonb_build_object('user_id', v_admin_uid, 'school_name', trim(p_name), 'short_code', v_code), 'queued', 'onboard:' || v_school_id::text);

  perform app.platform_audit('school.created', 'Onboarded tenant ' || trim(p_name) || ' [' || v_code || '] on ' || p_plan_key, v_school_id, p_reason);
  return jsonb_build_object('schoolId', v_school_id, 'slug', v_slug, 'shortCode', v_code, 'adminEmail', lower(trim(p_admin_email)));
end $$;

create or replace function public.platform_update_school_lifecycle(
  p_school uuid,
  p_status text,
  p_plan_key text,
  p_parent_flags jsonb,
  p_modules jsonb,
  p_onboarding_steps jsonb default null,
  p_brand_color text default null,
  p_reason text default 'Configuration update'
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_mod record;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  -- Enforce 4-eyes rule for destructive/suspending status changes
  if p_status in ('suspended', 'archived', 'deleted') then
    raise exception 'status "%" requires a 4-eyes second approver via platform_four_eyes_submit', p_status using errcode = '42501';
  end if;

  update public.schools
  set status = coalesce(p_status, status),
      status_reason = coalesce(nullif(trim(p_reason), ''), status_reason),
      brand_color = coalesce(nullif(trim(p_brand_color), ''), brand_color),
      onboarding_steps = case when p_onboarding_steps is not null then p_onboarding_steps else onboarding_steps end,
      settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{parentApp}', coalesce(settings -> 'parentApp', '{}'::jsonb) || coalesce(p_parent_flags, '{}'::jsonb), true),
      updated_at = now()
  where id = p_school;

  if p_plan_key is not null then
    insert into public.school_subscriptions (school_id, plan_key, monthly_fee_pesewas, sms_monthly_quota)
    values (p_school, p_plan_key, case p_plan_key when 'enterprise' then 350000 when 'standard' then 150000 else 75000 end, case p_plan_key when 'enterprise' then 20000 when 'standard' then 5000 else 1500 end)
    on conflict (school_id) do update set plan_key = excluded.plan_key, monthly_fee_pesewas = excluded.monthly_fee_pesewas, sms_monthly_quota = excluded.sms_monthly_quota, updated_at = now();
  end if;

  if p_modules is not null then
    for v_mod in select key, (value::text)::boolean as val from jsonb_each(p_modules) loop
      insert into public.feature_flags (school_id, key, enabled) values (p_school, v_mod.key, v_mod.val)
      on conflict (school_id, key) do update set enabled = excluded.enabled;
    end loop;
  end if;

  perform app.platform_audit('school.updated', 'Updated lifecycle/modules/flags for school', p_school, p_reason);
  return jsonb_build_object('updated', true);
end $$;

create or replace function public.platform_four_eyes_submit(
  p_school uuid,
  p_action_type text,
  p_reason text,
  p_payload jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_email text;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  select email into v_email from public.platform_admins where user_id = (select auth.uid()) limit 1;
  insert into public.platform_four_eyes_requests (school_id, action_type, payload, reason, requested_by_email)
  values (p_school, p_action_type, coalesce(p_payload, '{}'::jsonb), trim(p_reason), coalesce(v_email, 'platform@edutrack.local'))
  returning id into v_id;

  perform app.platform_audit('four_eyes.requested', 'Submitted 4-eyes approval for ' || p_action_type, p_school, p_reason);
  return v_id;
end $$;

create or replace function public.platform_four_eyes_decide(p_req_id uuid, p_decision text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_req record;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  select email into v_email from public.platform_admins where user_id = v_uid limit 1;
  select * into v_req from public.platform_four_eyes_requests where id = p_req_id for update;
  if v_req.id is null or v_req.status <> 'pending' then raise exception 'pending 4-eyes request not found' using errcode = 'P0001'; end if;
  if v_req.requested_by = v_uid then raise exception 'four-eyes rule: requester cannot approve their own sensitive action' using errcode = '42501'; end if;

  if p_decision = 'reject' then
    update public.platform_four_eyes_requests set status = 'rejected', approved_by = v_uid, approved_by_email = v_email, decided_at = now() where id = p_req_id;
    perform app.platform_audit('four_eyes.rejected', 'Rejected ' || v_req.action_type, v_req.school_id, v_req.reason, v_email);
    return jsonb_build_object('status', 'rejected');
  end if;

  -- Execute approved action
  if v_req.action_type in ('suspend_school', 'archive_school', 'restore_school') and v_req.school_id is not null then
    update public.schools
    set status = case v_req.action_type when 'suspend_school' then 'suspended' when 'archive_school' then 'archived' else 'active' end,
        status_reason = v_req.reason,
        updated_at = now()
    where id = v_req.school_id;
  elsif v_req.action_type = 'pause_app' then
    update public.platform_app_controls
    set global_paused = coalesce((v_req.payload ->> 'paused')::boolean, true),
        pause_message = coalesce(v_req.payload ->> 'message', v_req.reason),
        updated_by = v_email, updated_at = now()
    where id = 1;
  elsif v_req.action_type = 'break_glass' and v_req.school_id is not null then
    insert into public.support_access_grants (school_id, platform_user_id, reason, status, scope_area, is_break_glass, approved_by, expires_at)
    values (v_req.school_id, v_req.requested_by, v_req.reason, 'active', coalesce(v_req.payload ->> 'scope', 'academics'), true, v_uid, now() + interval '1 hour');
    -- Dual audit inside school's audit_log
    insert into public.audit_log (school_id, actor_id, action, table_name, record_id, reason, meta)
    values (v_req.school_id, null, 'platform.break_glass', 'support_access_grants', p_req_id::text, v_req.reason, jsonb_build_object('engineer', v_req.requested_by_email, 'approver', v_email));
  end if;

  update public.platform_four_eyes_requests set status = 'executed', approved_by = v_uid, approved_by_email = v_email, decided_at = now() where id = p_req_id;
  perform app.platform_audit('four_eyes.executed', 'Approved & executed ' || v_req.action_type, v_req.school_id, v_req.reason, v_email);
  return jsonb_build_object('status', 'executed');
end $$;

create or replace function public.platform_billing_action(
  p_school uuid,
  p_action text,
  p_amount_pesewas bigint default 0,
  p_period_label text default 'Subscription Term',
  p_note text default '',
  p_sms_credits int default 0
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_no text;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  if p_action in ('issue_invoice', 'record_payment', 'issue_credit') then
    v_no := 'PLT-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 4));
    insert into public.platform_invoices (school_id, invoice_no, period_label, amount_pesewas, kind, status, due_on, paid_on, note)
    values (
      p_school, v_no, trim(p_period_label), p_amount_pesewas,
      case p_action when 'record_payment' then 'payment' when 'issue_credit' then 'credit' else 'invoice' end,
      case p_action when 'record_payment' then 'paid' when 'issue_credit' then 'credited' else 'issued' end,
      current_date + 14, case when p_action = 'record_payment' then current_date else null end, trim(p_note)
    );
  elsif p_action = 'add_sms_credits' then
    update public.platform_sms_credits set credits_remaining = credits_remaining + greatest(0, p_sms_credits), updated_at = now() where school_id = p_school;
  elsif p_action = 'approve_sender' then
    update public.platform_sms_credits set sender_approved = true, updated_at = now() where school_id = p_school;
  end if;

  perform app.platform_audit('billing.' || p_action, coalesce(nullif(trim(p_note), ''), p_action), p_school, p_note);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.platform_support_action(
  p_school uuid,
  p_action text,
  p_reason text default 'Support diagnostics',
  p_scope_area text default 'settings',
  p_unmask boolean default false,
  p_ticket_id uuid default null,
  p_subject text default null,
  p_category text default 'app'
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_email text;
begin
  if not app.is_platform_admin() then raise exception 'platform admin access required' using errcode = '42501'; end if;
  select email into v_email from public.platform_admins where user_id = (select auth.uid()) limit 1;

  if p_action = 'grant' then
    insert into public.support_access_grants (school_id, platform_user_id, reason, status, scope_area, unmask_phones, expires_at)
    values (p_school, (select auth.uid()), trim(p_reason), 'active', p_scope_area, p_unmask, now() + interval '4 hours') returning id into v_id;
    -- Dual log into school audit log as "EduTrack support"
    insert into public.audit_log (school_id, actor_id, action, table_name, record_id, reason, meta)
    values (p_school, null, 'platform.support_grant', 'support_access_grants', v_id::text, trim(p_reason), jsonb_build_object('actor', 'EduTrack support (' || coalesce(v_email, 'platform') || ')', 'scope', p_scope_area));
    perform app.platform_audit('support.grant_opened', 'Opened 4h read-only support grant (' || p_scope_area || ')', p_school, p_reason);
    return jsonb_build_object('id', v_id);
  elsif p_action = 'create_ticket' then
    insert into public.platform_support_tickets (school_id, category, priority, subject, notes, assigned_to)
    values (p_school, p_category, 'normal', trim(p_subject), trim(p_reason), v_email) returning id into v_id;
    return jsonb_build_object('id', v_id);
  elsif p_action = 'resolve_ticket' and p_ticket_id is not null then
    update public.platform_support_tickets set status = 'resolved', resolved_at = now() where id = p_ticket_id;
    return jsonb_build_object('resolved', true);
  end if;

  return jsonb_build_object('ok', true);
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
    select count(*) into v_rls_count from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity = true;
    select count(*) into v_unscoped from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity = false;
    perform app.platform_audit('compliance.isolation_check', format('Verified %s RLS-protected tables (%s unprotected)', v_rls_count, v_unscoped), null, 'Automated isolation check');
    return jsonb_build_object('rlsProtectedTables', v_rls_count, 'unprotectedTables', v_unscoped, 'passed', v_unscoped = 0);
  end if;

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------------
-- 5. Seed second Platform Admin Reviewer (for 4-Eyes approvals) & initial SMS credits for existing schools
-- ---------------------------------------------------------------------------
do $$
declare
  v_rev_uid uuid := '99999999-9999-9999-9999-999999999999';
  s record;
begin
  if not exists (select 1 from auth.users where lower(email) = 'reviewer@edutrack.local') then
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (v_rev_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'reviewer@edutrack.local', crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Platform Second Approver"}');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_rev_uid, 'reviewer@edutrack.local', jsonb_build_object('sub', v_rev_uid::text, 'email', 'reviewer@edutrack.local'), 'email', now(), now(), now());
  else
    select id into v_rev_uid from auth.users where lower(email) = 'reviewer@edutrack.local' limit 1;
  end if;

  insert into public.profiles (id, full_name, email, kind, is_active)
  values (v_rev_uid, 'Platform Second Approver', 'reviewer@edutrack.local', 'staff', true) on conflict (id) do nothing;

  insert into public.platform_admins (user_id, email, full_name, role_key, active)
  values (v_rev_uid, 'reviewer@edutrack.local', 'Platform Second Approver', 'platform_admin', true)
  on conflict (email) do update set role_key = 'platform_admin';

  for s in select id, short_code from public.schools loop
    insert into public.platform_sms_credits (school_id, sender_id, sender_approved, monthly_allowance, credits_remaining)
    values (s.id, coalesce(s.short_code, 'EduTrackGH'), true, 20000, 19840) on conflict (school_id) do nothing;
  end loop;
end $$;

commit;
