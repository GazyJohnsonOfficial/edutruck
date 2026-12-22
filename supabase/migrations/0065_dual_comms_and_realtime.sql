-- 0065_dual_comms_and_realtime.sql
-- 1. Real-time Postgres NOTIFY triggers for notifications, messaging, outbox, approvals, and workflow updates
-- 2. Unified SMS + Email dual-channel delivery support ('both', 'email', 'sms', 'in_app') with clean pre-API SMS staging visibility
-- 3. Real-time direct staff messaging RPCs across all staff portals

begin;

-- ---------------------------------------------------------------------------
-- 1. Real-Time Trigger Emitter (PG LISTEN/NOTIFY -> /realtime/v1/events SSE)
-- ---------------------------------------------------------------------------
create or replace function app.emit_realtime_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb := to_jsonb(coalesce(NEW, OLD));
  v_school_id text := nullif(v_row ->> 'school_id', '');
  v_user_id text := coalesce(nullif(v_row ->> 'user_id', ''), nullif(v_row ->> 'recipient_user_id', ''));
begin
  perform pg_notify(
    'edutrack_realtime',
    json_build_object(
      'table', TG_TABLE_NAME,
      'op', TG_OP,
      'schoolId', v_school_id,
      'userId', v_user_id,
      'id', v_row ->> 'id',
      'at', now()
    )::text
  );
  return coalesce(NEW, OLD);
exception when others then
  return coalesce(NEW, OLD);
end $$;

do $$
declare
  t text;
  tables text[] := array[
    'notifications',
    'school_notices',
    'outbox',
    'message_inbox',
    'message_replies',
    'fee_payments',
    'leave_requests',
    'staff_detail_change_requests',
    'mark_sheets'
  ];
begin
  foreach t in array tables loop
    if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = t) then
      execute format('drop trigger if exists %I on public.%I', t || '_realtime_notify', t);
      execute format(
        'create trigger %I after insert or update on public.%I for each row execute function app.emit_realtime_change()',
        t || '_realtime_notify',
        t
      );
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Upgrade portal_send_communication for Email + SMS Dual Dispatch ('both')
-- ---------------------------------------------------------------------------
create or replace function public.portal_send_communication(
  p_school uuid,
  p_channel text,
  p_audience text,
  p_subject text,
  p_body text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_notice_id uuid;
  v_staff_count int := 0;
  v_parent_count int := 0;
  v_email_count int := 0;
  v_sms_count int := 0;
  v_channels text[];
  v_rec record;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'dashboard.hr')
     and not app.has_permission(p_school, 'notifications.send')
     and not app.has_permission(p_school, 'notices.send') then
    raise exception 'missing permission to send notices' using errcode = '42501';
  end if;
  if p_channel not in ('both', 'in_app', 'email', 'sms') then
    raise exception 'channel must be both, in_app, email, or sms' using errcode = '22023';
  end if;
  if p_audience not in ('staff', 'parents', 'all') then
    raise exception 'audience must be staff, parents, or all' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_subject, ''))) < 2 or length(trim(coalesce(p_body, ''))) < 3 then
    raise exception 'subject and message body are required' using errcode = '22023';
  end if;

  v_channels := case p_channel
    when 'both' then array['inapp', 'email', 'sms']
    when 'email' then array['inapp', 'email']
    when 'sms' then array['inapp', 'sms']
    else array['inapp']
  end;

  if p_audience in ('staff', 'all') then
    select count(*) into v_staff_count
    from public.school_memberships sm
    where sm.school_id = p_school and sm.status = 'active';
  end if;

  if p_audience in ('parents', 'all') then
    select count(distinct g.id) into v_parent_count
    from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where sg.school_id = p_school and sg.verification_status = 'verified';
  end if;

  insert into public.school_notices (school_id, audience, subject, title, body, channels, status, recipient_count, created_by, sent_at)
  values (p_school, p_audience, trim(p_subject), trim(p_subject), trim(p_body), v_channels, 'sent', v_staff_count + v_parent_count, v_uid, now())
  returning id into v_notice_id;

  -- Real-time in-app notifications + Email/SMS outbox for active staff
  if p_audience in ('staff', 'all') then
    for v_rec in
      select distinct sm.user_id, pr.email, pr.phone_e164, pr.full_name
      from public.school_memberships sm
      join public.profiles pr on pr.id = sm.user_id
      where sm.school_id = p_school and sm.status = 'active'
    loop
      insert into public.notifications (school_id, user_id, type, title, body, data)
      values (
        p_school,
        v_rec.user_id,
        'notice',
        trim(p_subject),
        left(trim(p_body), 240),
        jsonb_build_object('notice_id', v_notice_id, 'channel', p_channel, 'audience', p_audience)
      );

      if p_channel in ('both', 'email') and coalesce(v_rec.email, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'email', v_rec.email, 'staff_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body), 'full_name', coalesce(v_rec.full_name, '')),
          'pending', 'notice:' || v_notice_id || ':staff-email:' || v_rec.user_id
        )
        on conflict (idempotency_key) do nothing;
        v_email_count := v_email_count + 1;
      end if;

      if p_channel in ('both', 'sms') and coalesce(v_rec.phone_e164, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'sms', v_rec.phone_e164, 'staff_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body), 'recipient_name', coalesce(v_rec.full_name, '')),
          'pending', 'notice:' || v_notice_id || ':staff-sms:' || v_rec.user_id
        )
        on conflict (idempotency_key) do nothing;
        v_sms_count := v_sms_count + 1;
      end if;
    end loop;
  end if;

  -- Verified guardian Email + SMS deliveries
  if p_audience in ('parents', 'all') and p_channel in ('both', 'sms', 'email') then
    for v_rec in
      select distinct g.id, g.email, g.phone_e164, g.full_name
      from public.student_guardians sg
      join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
      where sg.school_id = p_school and sg.verification_status = 'verified'
    loop
      if p_channel in ('both', 'email') and coalesce(v_rec.email::text, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'email', v_rec.email::text, 'guardian_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body), 'full_name', coalesce(v_rec.full_name, '')),
          'pending', 'notice:' || v_notice_id || ':parent-email:' || v_rec.id
        )
        on conflict (idempotency_key) do nothing;
        v_email_count := v_email_count + 1;
      end if;

      if p_channel in ('both', 'sms') and coalesce(v_rec.phone_e164, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'sms', v_rec.phone_e164, 'guardian_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body), 'recipient_name', coalesce(v_rec.full_name, '')),
          'pending', 'notice:' || v_notice_id || ':parent-sms:' || v_rec.id
        )
        on conflict (idempotency_key) do nothing;
        v_sms_count := v_sms_count + 1;
      end if;
    end loop;
  end if;

  perform app.audit_event(
    p_school,
    'portal.communication_sent',
    'school_notices',
    v_notice_id::text,
    null,
    jsonb_build_object('channel', p_channel, 'audience', p_audience, 'emailQueued', v_email_count, 'smsQueued', v_sms_count)
  );

  return jsonb_build_object(
    'noticeId', v_notice_id,
    'recipientCount', v_staff_count + v_parent_count,
    'queuedOutboxCount', v_email_count + v_sms_count,
    'emailQueuedCount', v_email_count,
    'smsQueuedCount', v_sms_count
  );
end $$;

-- ---------------------------------------------------------------------------
-- 3. Upgrade Director send_notice & Admin admin_compose_notice to also fire
--    real-time notifications + Email & SMS outbox deliveries cleanly
-- ---------------------------------------------------------------------------
create or replace function public.send_notice(
  p_audience text, p_subject text, p_body text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid;
  v_res jsonb;
begin
  select m.school_id into v_school
  from public.school_memberships m
  where m.user_id = (select auth.uid()) and m.status = 'active'
    and app.has_permission(m.school_id, 'notifications.send')
  order by m.created_at
  limit 1;

  if v_school is null then
    raise exception 'missing permission: notifications.send' using errcode = '42501';
  end if;

  v_res := public.portal_send_communication(v_school, 'both', p_audience, p_subject, p_body);
  return (v_res ->> 'noticeId')::uuid;
end $$;

create or replace function public.admin_compose_notice(
  p_school uuid,
  p_title text,
  p_body text,
  p_audience text,
  p_audience_ids uuid[] default null,
  p_channels text[] default array['inapp'],
  p_scheduled_at timestamptz default null,
  p_status text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_notice_id uuid;
  v_status text;
  v_audience text;
  v_ch text[];
  v_send_email boolean;
  v_send_sms boolean;
  v_rec record;
begin
  if not app.has_permission(p_school, 'notices.send') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  v_audience := case when p_audience in ('parents','staff','all') then p_audience else 'all' end;
  v_status := coalesce(
    case when p_status in ('sent','scheduled','draft') then p_status end,
    case when p_scheduled_at is not null then 'scheduled' else 'sent' end
  );
  v_ch := coalesce(p_channels, array['inapp']);
  v_send_email := 'email' = any(v_ch);
  v_send_sms := 'sms' = any(v_ch);

  insert into public.school_notices (
    school_id, subject, title, body, audience, audience_ids,
    channels, scheduled_at, status, sent_at, created_by
  ) values (
    p_school, p_title, p_title, p_body, v_audience, p_audience_ids,
    v_ch, p_scheduled_at, v_status, now(), auth.uid()
  )
  returning id into v_notice_id;

  if v_status = 'sent' then
    if v_audience in ('staff', 'all') then
      for v_rec in
        select distinct sm.user_id, pr.email, pr.phone_e164, pr.full_name
        from public.school_memberships sm
        join public.profiles pr on pr.id = sm.user_id
        where sm.school_id = p_school and sm.status = 'active'
      loop
        insert into public.notifications (school_id, user_id, type, title, body, data)
        values (p_school, v_rec.user_id, 'notice', p_title, left(p_body, 240), jsonb_build_object('notice_id', v_notice_id));

        if v_send_email and coalesce(v_rec.email, '') <> '' then
          insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
          values (p_school, 'email', v_rec.email, 'staff_notice',
            jsonb_build_object('subject', p_title, 'body', p_body, 'full_name', coalesce(v_rec.full_name, '')),
            'pending', 'admin_notice:' || v_notice_id || ':email:' || v_rec.user_id)
          on conflict (idempotency_key) do nothing;
        end if;
        if v_send_sms and coalesce(v_rec.phone_e164, '') <> '' then
          insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
          values (p_school, 'sms', v_rec.phone_e164, 'staff_notice',
            jsonb_build_object('subject', p_title, 'body', p_body),
            'pending', 'admin_notice:' || v_notice_id || ':sms:' || v_rec.user_id)
          on conflict (idempotency_key) do nothing;
        end if;
      end loop;
    end if;

    if v_audience in ('parents', 'all') and (v_send_email or v_send_sms) then
      for v_rec in
        select distinct g.id, g.email, g.phone_e164, g.full_name
        from public.student_guardians sg
        join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
        where sg.school_id = p_school and sg.verification_status = 'verified'
      loop
        if v_send_email and coalesce(v_rec.email::text, '') <> '' then
          insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
          values (p_school, 'email', v_rec.email::text, 'guardian_notice',
            jsonb_build_object('subject', p_title, 'body', p_body, 'full_name', coalesce(v_rec.full_name, '')),
            'pending', 'admin_notice:' || v_notice_id || ':pemail:' || v_rec.id)
          on conflict (idempotency_key) do nothing;
        end if;
        if v_send_sms and coalesce(v_rec.phone_e164, '') <> '' then
          insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
          values (p_school, 'sms', v_rec.phone_e164, 'guardian_notice',
            jsonb_build_object('subject', p_title, 'body', p_body),
            'pending', 'admin_notice:' || v_notice_id || ':psms:' || v_rec.id)
          on conflict (idempotency_key) do nothing;
        end if;
      end loop;
    end if;
  end if;

  perform app.audit_event(p_school, 'notice_compose', 'school_notices',
    v_notice_id::text, null, jsonb_build_object('title', p_title, 'status', v_status));
  return jsonb_build_object('id', v_notice_id, 'success', true);
end $$;

-- ---------------------------------------------------------------------------
-- 4. Upgrade portal_communication_feed + Direct Staff Messaging RPC
-- ---------------------------------------------------------------------------
create or replace function public.portal_communication_feed(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not app.is_member(p_school) then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sn.id,
        'audience', sn.audience,
        'subject', coalesce(nullif(sn.subject, ''), nullif(sn.title, ''), 'Notice'),
        'body', sn.body,
        'channels', coalesce(sn.channels, array['inapp']),
        'recipientCount', sn.recipient_count,
        'senderName', coalesce(pr.full_name, 'Staff'),
        'sentAt', sn.sent_at
      ) order by sn.sent_at desc)
      from (
        select * from public.school_notices where school_id = p_school order by sent_at desc limit 25
      ) sn
      left join public.profiles pr on pr.id = sn.created_by
    ), '[]'::jsonb),
    'outboxStats', (
      select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'sent', count(*) filter (where status = 'sent'),
        'failed', count(*) filter (where status = 'failed'),
        'emailPending', count(*) filter (where channel = 'email' and status = 'pending'),
        'emailSent', count(*) filter (where channel = 'email' and status = 'sent'),
        'emailFailed', count(*) filter (where channel = 'email' and status = 'failed'),
        'smsPending', count(*) filter (where channel = 'sms' and status = 'pending'),
        'smsSent', count(*) filter (where channel = 'sms' and status = 'sent'),
        'smsFailed', count(*) filter (where channel = 'sms' and status = 'failed')
      )
      from public.outbox
      where school_id = p_school
    ),
    'recentDeliveries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'channel', o.channel,
        'toAddress', o.to_address,
        'templateKey', o.template_key,
        'status', o.status,
        'gatewayState', coalesce(o.payload ->> 'gateway_state', case when o.status = 'pending' then 'queued' else o.status end),
        'lastError', o.payload ->> 'last_error',
        'createdAt', o.created_at,
        'updatedAt', o.updated_at
      ) order by o.created_at desc)
      from (
        select * from public.outbox where school_id = p_school order by created_at desc limit 20
      ) o
    ), '[]'::jsonb),
    'staffRecipients', coalesce((
      select jsonb_agg(jsonb_build_object(
        'membershipId', sm.id,
        'userId', sm.user_id,
        'fullName', pr.full_name,
        'email', pr.email,
        'roleNames', coalesce((
          select string_agg(r.name, ', ' order by r.name)
          from public.membership_roles mr
          join public.roles r on r.id = mr.role_id
          where mr.membership_id = sm.id
        ), 'Staff')
      ) order by pr.full_name)
      from public.school_memberships sm
      join public.profiles pr on pr.id = sm.user_id
      where sm.school_id = p_school and sm.status = 'active' and sm.user_id <> v_uid
    ), '[]'::jsonb),
    'directMessages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mi.id,
        'senderName', coalesce(sp.full_name, 'Staff'),
        'recipientName', coalesce(rp.full_name, 'Office'),
        'subject', coalesce(mi.subject, 'Direct Message'),
        'body', mi.body,
        'status', mi.status,
        'isMine', mi.sender_id = v_uid,
        'createdAt', mi.created_at
      ) order by mi.created_at desc)
      from (
        select m.*
        from public.message_inbox m
        left join public.school_memberships rm on rm.id = m.recipient_membership_id
        where m.school_id = p_school
          and (m.sender_id = v_uid or rm.user_id = v_uid or m.assigned_to = v_uid)
        order by m.created_at desc
        limit 20
      ) mi
      left join public.profiles sp on sp.id = mi.sender_id
      left join public.school_memberships rms on rms.id = mi.recipient_membership_id
      left join public.profiles rp on rp.id = rms.user_id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.portal_send_direct_message(
  p_school uuid,
  p_recipient_membership uuid,
  p_subject text,
  p_body text,
  p_notify_email boolean default true
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sender_name text;
  v_rec_user_id uuid;
  v_rec_email text;
  v_rec_name text;
  v_msg_id uuid;
begin
  if not app.is_member(p_school) then
    raise exception 'active school membership required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_body, ''))) < 2 then
    raise exception 'message body is required' using errcode = '22023';
  end if;

  select sm.user_id, pr.email, pr.full_name
  into v_rec_user_id, v_rec_email, v_rec_name
  from public.school_memberships sm
  join public.profiles pr on pr.id = sm.user_id
  where sm.id = p_recipient_membership and sm.school_id = p_school and sm.status = 'active';

  if v_rec_user_id is null then
    raise exception 'recipient staff member not found in school' using errcode = 'P0002';
  end if;

  select full_name into v_sender_name from public.profiles where id = v_uid;

  insert into public.message_inbox (
    school_id, sender_type, sender_id, recipient_membership_id, subject, body, status
  ) values (
    p_school, 'staff', v_uid, p_recipient_membership, coalesce(nullif(trim(p_subject), ''), 'Direct Message'), trim(p_body), 'unread'
  )
  returning id into v_msg_id;

  insert into public.notifications (school_id, user_id, type, title, body, data)
  values (
    p_school,
    v_rec_user_id,
    'message',
    coalesce(v_sender_name, 'Colleague') || ': ' || coalesce(nullif(trim(p_subject), ''), 'New Message'),
    left(trim(p_body), 220),
    jsonb_build_object('message_id', v_msg_id, 'sender_id', v_uid)
  );

  if p_notify_email and coalesce(v_rec_email, '') <> '' then
    insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
    values (
      p_school, 'email', v_rec_email, 'staff_message',
      jsonb_build_object(
        'subject', 'Direct Message from ' || coalesce(v_sender_name, 'Staff') || ': ' || coalesce(nullif(trim(p_subject), ''), 'Message'),
        'body', trim(p_body),
        'full_name', coalesce(v_rec_name, '')
      ),
      'pending', 'dm:' || v_msg_id::text || ':email'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  return v_msg_id;
end $$;

grant execute on function public.portal_send_direct_message(uuid, uuid, text, text, boolean) to authenticated;

commit;
