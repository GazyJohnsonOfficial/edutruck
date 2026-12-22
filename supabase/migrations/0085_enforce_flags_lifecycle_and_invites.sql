-- 0085_enforce_flags_lifecycle_and_invites.sql
-- 1. Enable Great Step Academy's purchased modules in feature_flags.
-- 2. Enforce school status (active/trial/setup/read_only) & feature_flags inside app.has_permission.
-- 3. Guard parent mutations against global pause / suspended / read_only schools.
-- 4. Update platform_create_school so new real school owners receive a one-time invite recovery token (never a static password).

begin;

-- 1. Ensure Great Step Academy (Enterprise) has all modules enabled
insert into public.feature_flags (school_id, key, enabled)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'academics', true),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'finance', true),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'hr', true),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'store', true),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admissions', true),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'welfare', true)
on conflict (school_id, key) do update set enabled = true;

-- 2. Module enablement helper & centralized permission gate
create or replace function app.module_for_permission(p_key text)
returns text language sql immutable as $$
  select case
    when p_key like 'store.%' then 'store'
    when p_key like 'hr.%' or p_key like 'payroll.%' or p_key = 'dashboard.hr' then 'hr'
    when p_key like 'marks.%' or p_key like 'academics.%' or p_key like 'grades.%' then 'academics'
    when p_key like 'bills.%' or p_key like 'payments.%' or p_key like 'receipts.%' or p_key = 'dashboard.finance' then 'finance'
    when p_key like 'admissions.%' then 'admissions'
    when p_key like 'welfare.%' then 'welfare'
    else null
  end;
$$;

create or replace function app.has_permission(p_school uuid, p_key text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select
    exists (
      select 1 from public.schools s
      where s.id = p_school
        and s.status in ('setup', 'trial', 'active', 'read_only')
    )
    and coalesce((
      select ff.enabled
      from public.feature_flags ff
      where ff.school_id = p_school
        and ff.key = app.module_for_permission(p_key)
      limit 1
    ), true)
    and (
      exists (
        select 1
        from public.school_memberships m
        join public.membership_roles mr on mr.membership_id = m.id and mr.school_id = m.school_id
        join public.role_permissions rp on rp.role_id = mr.role_id
        join public.permissions p on p.key = rp.permission_key
        where m.user_id = (select auth.uid())
          and m.school_id = p_school
          and m.status = 'active'
          and rp.permission_key = p_key
          and (not p.is_sensitive or (select auth.jwt() ->> 'aal') = 'aal2')
          and not exists (
            select 1 from public.permission_overrides o
            where o.membership_id = m.id
              and o.permission_key = p_key
              and o.effect = 'deny'
              and (o.expires_at is null or o.expires_at > now())
          )
      )
      or exists (
        select 1
        from public.school_memberships m
        join public.permission_overrides o
          on o.membership_id = m.id and o.school_id = m.school_id
        join public.permissions p on p.key = o.permission_key
        where m.user_id = (select auth.uid())
          and m.school_id = p_school
          and m.status = 'active'
          and o.permission_key = p_key
          and o.effect = 'grant'
          and (o.expires_at is null or o.expires_at > now())
          and (not p.is_sensitive or (select auth.jwt() ->> 'aal') = 'aal2')
      )
    );
$$;

-- 3. Parent app status / emergency pause check helper + order/admission guards
create or replace function app.assert_parent_app_writable(p_school uuid, p_module text default null)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_global record;
  v_school record;
  v_mod_enabled boolean;
begin
  select global_paused, pause_message into v_global from public.platform_app_controls where id = 1;
  if coalesce(v_global.global_paused, false) then
    raise exception '%', coalesce(nullif(v_global.pause_message, ''), 'EduTrack mobile access is currently paused for maintenance.') using errcode = '42501';
  end if;

  select status, coalesce((settings -> 'parentApp' ->> 'paused')::boolean, false) as app_paused, settings -> 'parentApp' ->> 'pauseBanner' as pause_banner
  into v_school from public.schools where id = p_school;
  if v_school.status is null or v_school.status in ('suspended', 'archived', 'deleted', 'read_only') or v_school.app_paused then
    raise exception '%', coalesce(nullif(v_school.pause_banner, ''), 'School portal is currently in read-only or paused state.') using errcode = '42501';
  end if;

  if p_module is not null then
    select enabled into v_mod_enabled from public.feature_flags where school_id = p_school and key = p_module limit 1;
    if v_mod_enabled is false then
      raise exception 'This module is disabled for this school.' using errcode = '42501';
    end if;
  end if;
end $$;

create or replace function public.parent_submit_admission(
  p_school uuid,
  p_child_name text,
  p_dob date,
  p_gender text,
  p_target_class text,
  p_prev_school text default null,
  p_birth_cert_ref text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  perform app.assert_parent_app_writable(p_school, 'admissions');
  if length(trim(coalesce(p_child_name, ''))) < 2 then
    raise exception 'child full name required' using errcode = '22023';
  end if;

  insert into public.parent_admission_applications (
    school_id, guardian_user_id, child_name, date_of_birth, gender, target_class, previous_school, birth_cert_ref
  ) values (
    p_school, v_uid, trim(p_child_name), p_dob, coalesce(nullif(trim(p_gender), ''), 'Unspecified'), trim(p_target_class),
    nullif(trim(coalesce(p_prev_school, '')), ''), nullif(trim(coalesce(p_birth_cert_ref, '')), '')
  ) returning id into v_id;

  perform app.notify_school_roles(p_school, array['administrator'], 'admissions', 'New Sibling Admission Application', trim(p_child_name) || ' applied for ' || trim(p_target_class));
  return v_id;
end $$;

-- 4. Upgrade platform_create_school: plan-based modules + one-time owner invite token (no hardcoded static owner password)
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
  v_raw_token text;
  v_tok_hash text;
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

  -- Set modules according to subscription tier
  insert into public.feature_flags (school_id, key, enabled) values
    (v_school_id, 'academics', true),
    (v_school_id, 'finance', true),
    (v_school_id, 'hr', p_plan_key in ('standard', 'enterprise')),
    (v_school_id, 'store', p_plan_key in ('standard', 'enterprise')),
    (v_school_id, 'admissions', p_plan_key in ('standard', 'enterprise')),
    (v_school_id, 'welfare', p_plan_key = 'enterprise')
  on conflict (school_id, key) do update set enabled = excluded.enabled;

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

  -- Provision starter owner account with cryptographic random placeholder password + real 72-hour invite setup token
  select id into v_admin_uid from auth.users where lower(email) = lower(trim(p_admin_email)) limit 1;
  if v_admin_uid is null then
    v_admin_uid := gen_random_uuid();
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (v_admin_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', lower(trim(p_admin_email)), crypt(gen_random_uuid()::text, gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', trim(p_admin_name)));
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_admin_uid, lower(trim(p_admin_email)), jsonb_build_object('sub', v_admin_uid::text, 'email', lower(trim(p_admin_email))), 'email', now(), now(), now());
    insert into public.profiles (id, full_name, email, kind, is_active) values (v_admin_uid, trim(p_admin_name), lower(trim(p_admin_email)), 'staff', true) on conflict (id) do nothing;
  end if;

  v_raw_token := encode(gen_random_bytes(24), 'base64');
  v_raw_token := replace(replace(replace(v_raw_token, '+', '-'), '/', '_'), '=', '');
  v_tok_hash := encode(digest(v_raw_token, 'sha256'), 'hex');
  insert into auth.recovery_tokens (token_hash, user_id, expires_at)
  values (v_tok_hash, v_admin_uid, now() + interval '72 hours');

  insert into public.school_memberships (school_id, user_id, status) values (v_school_id, v_admin_uid, 'active')
  on conflict (school_id, user_id) do update set status = 'active' returning id into v_mem_id;
  insert into public.membership_roles (school_id, membership_id, role_id)
  select v_school_id, v_mem_id, r.id from public.roles r where r.school_id = v_school_id and r.key in ('director', 'administrator') on conflict do nothing;

  insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
  values (v_school_id, 'email', lower(trim(p_admin_email)), 'staff_invite', jsonb_build_object('user_id', v_admin_uid, 'school_name', trim(p_name), 'short_code', v_code, 'invite_path', '/reset-password?token=' || v_raw_token), 'queued', 'onboard:' || v_school_id::text);

  perform app.platform_audit('school.created', 'Onboarded tenant ' || trim(p_name) || ' [' || v_code || '] on ' || p_plan_key, v_school_id, p_reason);
  return jsonb_build_object('schoolId', v_school_id, 'slug', v_slug, 'shortCode', v_code, 'adminEmail', lower(trim(p_admin_email)), 'inviteQueued', true);
end $$;

commit;
