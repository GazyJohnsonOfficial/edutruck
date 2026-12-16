-- local-shim.sql — DEV ONLY. Emulates the Supabase-managed `auth` and
-- `storage` schemas plus the anon/authenticated/service_role roles so the
-- EduTrack migrations can run on a plain local PostgreSQL.
--
-- This file must NEVER be applied to a real Supabase project — Supabase
-- provides these objects itself. Apply it only to a scratch local database.
--
-- Identity model for tests: instead of JWTs, the caller sets two custom
-- settings inside a transaction:
--   set local app.user_id = '<uuid>';   -- acts as auth.uid()
--   set local app.jwt     = '{"aal":"aal2"}';
-- Then `set local role authenticated` to exercise RLS as a real user.

-- Roles that Supabase provides -------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

-- auth schema ------------------------------------------------------------------
create schema if not exists auth;

create extension if not exists pgcrypto;

-- Column set mirrors what seed.sql inserts (real Supabase auth.users has more;
-- only the columns our seed/migrations touch are required here).
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  instance_id uuid,
  aud text,
  role text,
  email text,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table auth.users add column if not exists instance_id uuid;
alter table auth.users add column if not exists aud text;
alter table auth.users add column if not exists role text;
alter table auth.users add column if not exists email text;
alter table auth.users add column if not exists encrypted_password text;
alter table auth.users add column if not exists email_confirmed_at timestamptz;
alter table auth.users add column if not exists raw_app_meta_data jsonb not null default '{}'::jsonb;
alter table auth.users add column if not exists raw_user_meta_data jsonb not null default '{}'::jsonb;
alter table auth.users add column if not exists created_at timestamptz not null default now();
alter table auth.users add column if not exists updated_at timestamptz not null default now();

create table if not exists auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  provider_id text,
  identity_data jsonb,
  provider text,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('app.user_id', true), '')::uuid,
    nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  )
$$;

create or replace function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(
    nullif(current_setting('app.jwt', true), '')::jsonb,
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  )
$$;

-- PostgREST login role (dev-stack only): connects, then `set role`s to the
-- role named in the JWT `role` claim. NOINHERIT so privileges come only via
-- explicit SET ROLE, matching Supabase's authenticator.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit password 'edutrack-dev-authenticator';
  end if;
end $$;
grant anon, authenticated, service_role to authenticator;

-- storage schema (minimal: buckets + objects + foldername) ---------------------
create schema if not exists storage;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  created_at timestamptz not null default now()
);

create or replace function storage.foldername(name text) returns text[]
language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;

-- Table/sequence/function privileges ------------------------------------------------
-- Supabase pre-grants broad privileges on public-schema objects to its API roles
-- and relies on RLS for row filtering. Replicate that here so migrations (which
-- assume those grants exist) behave the same on plain Postgres.
grant usage on schema auth to service_role;
grant all on auth.users, auth.identities to service_role;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public
  grant execute on functions to anon, authenticated, service_role;
