-- 0001_core.sql
-- Foundation: identity, schools, memberships, roles, permissions, audit.
-- Deny-by-default RLS on every table. Business rules live in app.* functions.

create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists btree_gist;

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Trigger helpers
-- ---------------------------------------------------------------------------
create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Core tables
-- ---------------------------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug citext not null unique,
  status text not null default 'active' check (status in ('active','suspended','archived')),
  timezone text not null default 'Africa/Accra',
  currency char(3) not null default 'GHS',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email citext,
  phone_e164 text unique check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  kind text not null default 'staff' check (kind in ('staff','guardian')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  user_id uuid not null references public.profiles (id),
  status text not null default 'invited' check (status in ('invited','active','suspended','ended')),
  invited_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, user_id),
  unique (school_id, id)
);
create index memberships_user on public.school_memberships (user_id);
create index memberships_school on public.school_memberships (school_id);

create table public.permissions (
  key text primary key,
  module text not null,
  description text not null default '',
  is_sensitive boolean not null default false
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  key text not null,
  name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, key),
  unique (school_id, id)
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_key text not null references public.permissions (key),
  primary key (role_id, permission_key)
);
create index role_permissions_key on public.role_permissions (permission_key);

create table public.membership_roles (
  school_id uuid not null,
  membership_id uuid not null,
  role_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (membership_id, role_id),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id) on delete cascade,
  foreign key (school_id, role_id) references public.roles (school_id, id) on delete cascade
);
create index membership_roles_role on public.membership_roles (role_id);

create table public.permission_overrides (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  membership_id uuid not null,
  permission_key text not null references public.permissions (key),
  effect text not null check (effect in ('grant','deny')),
  reason text not null,
  approved_by uuid references public.profiles (id),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (membership_id, permission_key),
  foreign key (school_id, membership_id) references public.school_memberships (school_id, id) on delete cascade
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  school_id uuid,
  actor_id uuid,
  action text not null,
  table_name text,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  reason text,
  meta jsonb not null default '{}'::jsonb
);
create index audit_log_school_at on public.audit_log (school_id, at desc);
create index audit_log_record on public.audit_log (table_name, record_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  user_id uuid not null references public.profiles (id),
  type text not null,
  title text not null,
  body text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools (id),
  channel text not null check (channel in ('sms','email','push')),
  to_address text not null,
  template_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  provider_ref text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index outbox_pending on public.outbox (status, next_attempt_at) where status = 'pending';

create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools (id),  -- null = platform default
  key text not null,
  channel text not null check (channel in ('sms','email','push','in_app')),
  body text not null,
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  unique (school_id, key, channel, locale)
);

create table public.feature_flags (
  school_id uuid not null references public.schools (id) on delete cascade,
  key text not null,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (school_id, key)
);

create table public.school_settings (
  school_id uuid primary key references public.schools (id) on delete cascade,
  academic_year_label text,
  sms_monthly_cap int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- OTP challenges retained for a custom flow if the Send SMS hook is bypassed.
create table public.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  code_hash text not null,
  purpose text not null default 'login',
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index otp_challenges_phone on public.otp_challenges (phone_e164, created_at desc);

-- updated_at triggers
create trigger schools_touch before update on public.schools
  for each row execute function app.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();
create trigger memberships_touch before update on public.school_memberships
  for each row execute function app.touch_updated_at();
create trigger roles_touch before update on public.roles
  for each row execute function app.touch_updated_at();
create trigger school_settings_touch before update on public.school_settings
  for each row execute function app.touch_updated_at();
create trigger outbox_touch before update on public.outbox
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Access helpers (app schema is never exposed through the API)
-- ---------------------------------------------------------------------------
create or replace function app.is_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from school_memberships m
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
  );
$$;

-- Permission check including time-limited overrides and the aal2 rule for
-- sensitive keys. This is the single place access decisions are made.
create or replace function app.has_permission(p_school uuid, p_key text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from school_memberships m
    join membership_roles mr on mr.membership_id = m.id and mr.school_id = m.school_id
    join role_permissions rp on rp.role_id = mr.role_id
    join permissions p on p.key = rp.permission_key
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
      and rp.permission_key = p_key
      and (not p.is_sensitive or (select auth.jwt() ->> 'aal') = 'aal2')
      and not exists (
        select 1 from permission_overrides o
        where o.membership_id = m.id
          and o.permission_key = p_key
          and o.effect = 'deny'
          and (o.expires_at is null or o.expires_at > now())
      )
  )
  or exists (
    select 1
    from school_memberships m
    join permission_overrides o
      on o.membership_id = m.id and o.school_id = m.school_id
    join permissions p on p.key = o.permission_key
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
      and o.permission_key = p_key
      and o.effect = 'grant'
      and (o.expires_at is null or o.expires_at > now())
      and (not p.is_sensitive or (select auth.jwt() ->> 'aal') = 'aal2')
  );
$$;

-- All permission keys the caller effectively holds in a school.
create or replace function public.my_permissions(p_school uuid) returns text[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct k), '{}') from (
    select rp.permission_key as k
    from school_memberships m
    join membership_roles mr on mr.membership_id = m.id and mr.school_id = m.school_id
    join role_permissions rp on rp.role_id = mr.role_id
    join permissions p on p.key = rp.permission_key
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
      and (not p.is_sensitive or (select auth.jwt() ->> 'aal') = 'aal2')
      and not exists (
        select 1 from permission_overrides o
        where o.membership_id = m.id and o.permission_key = rp.permission_key
          and o.effect = 'deny'
          and (o.expires_at is null or o.expires_at > now())
      )
    union
    select o.permission_key
    from school_memberships m
    join permission_overrides o on o.membership_id = m.id and o.school_id = m.school_id
    join permissions p on p.key = o.permission_key
    where m.user_id = (select auth.uid())
      and m.school_id = p_school
      and m.status = 'active'
      and o.effect = 'grant'
      and (o.expires_at is null or o.expires_at > now())
      and (not p.is_sensitive or (select auth.jwt() ->> 'aal') = 'aal2')
  ) t;
$$;

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
create or replace function app.audit_row() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid;
begin
  v_school := coalesce(
    nullif(to_jsonb(new)->>'school_id', '')::uuid,
    nullif(to_jsonb(old)->>'school_id', '')::uuid
  );
  insert into audit_log (school_id, actor_id, action, table_name, record_id, old_data, new_data)
  values (
    v_school,
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id'),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create or replace function app.audit_event(
  p_school uuid,
  p_action text,
  p_table text,
  p_record text,
  p_old jsonb default null,
  p_new jsonb default null,
  p_reason text default null,
  p_meta jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into audit_log (school_id, actor_id, action, table_name, record_id, old_data, new_data, reason, meta)
  values (p_school, (select auth.uid()), p_action, p_table, p_record, p_old, p_new, p_reason, p_meta);
end $$;

-- Log a view of a sensitive record. Called by RPCs that return sensitive data.
create or replace function app.log_sensitive_view(
  p_school uuid,
  p_table text,
  p_record text,
  p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.audit_event(p_school, 'sensitive_view', p_table, p_record, null, null, p_reason);
end $$;

-- ---------------------------------------------------------------------------
-- Audit triggers on core tables
-- ---------------------------------------------------------------------------
create trigger memberships_audit after insert or update or delete on public.school_memberships
  for each row execute function app.audit_row();
create trigger roles_audit after insert or update or delete on public.roles
  for each row execute function app.audit_row();
create trigger membership_roles_audit after insert or update or delete on public.membership_roles
  for each row execute function app.audit_row();
create trigger role_permissions_audit after insert or update or delete on public.role_permissions
  for each row execute function app.audit_row();
create trigger permission_overrides_audit after insert or update or delete on public.permission_overrides
  for each row execute function app.audit_row();
create trigger schools_audit after insert or update or delete on public.schools
  for each row execute function app.audit_row();
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function app.audit_row();

-- ---------------------------------------------------------------------------
-- Grants: deny by default
-- ---------------------------------------------------------------------------
revoke all on public.schools, public.profiles, public.school_memberships, public.permissions,
  public.roles, public.role_permissions, public.membership_roles, public.permission_overrides,
  public.audit_log, public.notifications, public.outbox, public.message_templates,
  public.feature_flags, public.school_settings, public.otp_challenges from anon;

revoke insert, update, delete, truncate on public.audit_log from authenticated;
revoke update, delete on public.permissions from authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

revoke execute on all functions in schema app from public, anon;
grant execute on all functions in schema app to authenticated, service_role;
revoke execute on function public.my_permissions(uuid) from public, anon;
grant execute on function public.my_permissions(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_memberships enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.membership_roles enable row level security;
alter table public.permission_overrides enable row level security;
alter table public.audit_log enable row level security;
alter table public.notifications enable row level security;
alter table public.outbox enable row level security;
alter table public.message_templates enable row level security;
alter table public.feature_flags enable row level security;
alter table public.school_settings enable row level security;
alter table public.otp_challenges enable row level security;

create policy schools_select on public.schools for select to authenticated
  using (app.is_member(id));
create policy schools_update on public.schools for update to authenticated
  using (app.has_permission(id, 'school.settings.manage'))
  with check (app.has_permission(id, 'school.settings.manage'));

create policy profiles_self_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_admin_select on public.profiles for select to authenticated
  using (exists (select 1 from public.school_memberships m
    where m.user_id = profiles.id and app.has_permission(m.school_id, 'users.manage')));

create policy memberships_select on public.school_memberships for select to authenticated
  using (user_id = (select auth.uid()) or app.has_permission(school_id, 'users.manage'));
-- no write policies: changes go through invite_user / set_membership_roles RPCs

create policy permissions_select on public.permissions for select to authenticated using (true);

create policy roles_select on public.roles for select to authenticated
  using (app.is_member(school_id));
create policy roles_insert on public.roles for insert to authenticated
  with check (app.has_permission(school_id, 'roles.manage') and not is_system);
create policy roles_update on public.roles for update to authenticated
  using (app.has_permission(school_id, 'roles.manage') and not is_system)
  with check (app.has_permission(school_id, 'roles.manage') and not is_system);
-- system roles cannot be edited or deleted; clone them instead

create policy role_permissions_select on public.role_permissions for select to authenticated
  using (exists (select 1 from public.roles r
    where r.id = role_permissions.role_id and app.is_member(r.school_id)));
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (exists (select 1 from public.roles r
    where r.id = role_permissions.role_id
      and app.has_permission(r.school_id, 'roles.manage') and not r.is_system))
  with check (exists (select 1 from public.roles r
    where r.id = role_permissions.role_id
      and app.has_permission(r.school_id, 'roles.manage') and not r.is_system));

create policy membership_roles_select on public.membership_roles for select to authenticated
  using (app.has_permission(school_id, 'users.manage')
    or exists (select 1 from public.school_memberships m
      where m.id = membership_roles.membership_id
        and m.user_id = (select auth.uid())));

create policy overrides_select on public.permission_overrides for select to authenticated
  using (app.has_permission(school_id, 'users.manage')
    or exists (select 1 from public.school_memberships m
      where m.id = permission_overrides.membership_id
        and m.user_id = (select auth.uid())));
-- writes go through RPCs only

create policy audit_select on public.audit_log for select to authenticated
  using (school_id is not null and app.has_permission(school_id, 'audit.view'));

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- outbox is internal: readable by service_role only (dispatch Edge Function)
create policy outbox_service on public.outbox for all to service_role using (true) with check (true);

create policy templates_select on public.message_templates for select to authenticated
  using (school_id is null or app.is_member(school_id));
create policy templates_write on public.message_templates for all to authenticated
  using (school_id is not null and app.has_permission(school_id, 'notifications.send'))
  with check (school_id is not null and app.has_permission(school_id, 'notifications.send'));

create policy flags_select on public.feature_flags for select to authenticated
  using (app.is_member(school_id));
create policy flags_write on public.feature_flags for all to authenticated
  using (app.has_permission(school_id, 'school.settings.manage'))
  with check (app.has_permission(school_id, 'school.settings.manage'));

create policy settings_select on public.school_settings for select to authenticated
  using (app.is_member(school_id));
create policy settings_write on public.school_settings for all to authenticated
  using (app.has_permission(school_id, 'school.settings.manage'))
  with check (app.has_permission(school_id, 'school.settings.manage'));

create policy otp_service on public.otp_challenges for all to service_role using (true) with check (true);
