-- 0018: MFA factors table for TOTP authentication
--
-- Stores TOTP secrets for users who have enrolled in MFA.
-- This is a dev-stack shim; production would use Supabase Auth's built-in MFA.

create table if not exists auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  factor_type text not null default 'totp',
  secret text not null,
  friendly_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, factor_type)
);

-- Index for fast lookup by user
create index if not exists idx_mfa_factors_user_id on auth.mfa_factors(user_id);

-- RLS: users can only see their own factors
alter table auth.mfa_factors enable row level security;

create policy "Users can view own MFA factors"
  on auth.mfa_factors for select
  using (auth.uid() = user_id);

create policy "Users can insert own MFA factors"
  on auth.mfa_factors for insert
  with check (auth.uid() = user_id);

create policy "Users can update own MFA factors"
  on auth.mfa_factors for update
  using (auth.uid() = user_id);

create policy "Users can delete own MFA factors"
  on auth.mfa_factors for delete
  using (auth.uid() = user_id);
