-- 0086_fix_outbox_pending_status.sql
-- Fixes outbox status ('pending' instead of 'queued') inside platform_create_school and platform_workspace_feed.

begin;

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
  values (v_school_id, 'email', lower(trim(p_admin_email)), 'staff_invite', jsonb_build_object('user_id', v_admin_uid, 'school_name', trim(p_name), 'short_code', v_code, 'invite_path', '/reset-password?token=' || v_raw_token), 'pending', 'onboard:' || v_school_id::text);

  perform app.platform_audit('school.created', 'Onboarded tenant ' || trim(p_name) || ' [' || v_code || '] on ' || p_plan_key, v_school_id, p_reason);
  return jsonb_build_object('schoolId', v_school_id, 'slug', v_slug, 'shortCode', v_code, 'adminEmail', lower(trim(p_admin_email)), 'inviteQueued', true);
end $$;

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
      'outboxPending', (select count(*) from public.outbox where status in ('pending', 'sending')),
      'outboxSent', (select count(*) from public.outbox where status = 'sent'),
      'outboxFailed', (select count(*) from public.outbox where status = 'failed'),
      'webhooksPending', (select count(*) from public.payments where status = 'pending'),
      'activeGrants', (select count(*) from public.support_access_grants where status = 'active' and expires_at > now())
    )
  );
end $$;

commit;
