-- 0064_portal_comms_and_notifications.sql
-- Adds communication dispatch & feed RPCs plus mark-all-read support for HR and Finance portals.

begin;

create or replace function public.portal_mark_all_notifications_read(p_school uuid)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cnt int := 0;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  update public.notifications
  set read_at = now()
  where school_id = p_school and user_id = v_uid and read_at is null;
  get diagnostics v_cnt = row_count;
  return v_cnt;
end $$;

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
  v_outbox_count int := 0;
  v_rec record;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'dashboard.hr')
     and not app.has_permission(p_school, 'notifications.send') then
    raise exception 'missing permission to send notices' using errcode = '42501';
  end if;
  if p_channel not in ('in_app', 'email', 'sms') then
    raise exception 'channel must be in_app, email, or sms' using errcode = '22023';
  end if;
  if p_audience not in ('staff', 'parents', 'all') then
    raise exception 'audience must be staff, parents, or all' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_subject, ''))) < 2 or length(trim(coalesce(p_body, ''))) < 3 then
    raise exception 'subject and message body are required' using errcode = '22023';
  end if;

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

  insert into public.school_notices (school_id, audience, subject, body, recipient_count, created_by)
  values (p_school, p_audience, trim(p_subject), trim(p_body), v_staff_count + v_parent_count, v_uid)
  returning id into v_notice_id;

  -- Dispatch in-app notifications to active staff members when targeting staff or all
  if p_audience in ('staff', 'all') then
    for v_rec in
      select distinct sm.user_id, pr.email, pr.phone_e164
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

      if p_channel = 'email' and coalesce(v_rec.email, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'email', v_rec.email, 'staff_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body)),
          'pending', 'notice:' || v_notice_id || ':staff-email:' || v_rec.user_id
        )
        on conflict (idempotency_key) do nothing;
        v_outbox_count := v_outbox_count + 1;
      elsif p_channel = 'sms' and coalesce(v_rec.phone_e164, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'sms', v_rec.phone_e164, 'staff_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body)),
          'pending', 'notice:' || v_notice_id || ':staff-sms:' || v_rec.user_id
        )
        on conflict (idempotency_key) do nothing;
        v_outbox_count := v_outbox_count + 1;
      end if;
    end loop;
  end if;

  -- Queue outbox deliveries to verified guardians when targeting parents or all
  if p_audience in ('parents', 'all') and p_channel in ('sms', 'email') then
    for v_rec in
      select distinct g.id, g.email, g.phone_e164
      from public.student_guardians sg
      join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
      where sg.school_id = p_school and sg.verification_status = 'verified'
    loop
      if p_channel = 'email' and coalesce(v_rec.email::text, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'email', v_rec.email::text, 'guardian_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body)),
          'pending', 'notice:' || v_notice_id || ':parent-email:' || v_rec.id
        )
        on conflict (idempotency_key) do nothing;
        v_outbox_count := v_outbox_count + 1;
      elsif p_channel = 'sms' and coalesce(v_rec.phone_e164, '') <> '' then
        insert into public.outbox (school_id, channel, to_address, template_key, payload, status, idempotency_key)
        values (
          p_school, 'sms', v_rec.phone_e164, 'guardian_notice',
          jsonb_build_object('subject', trim(p_subject), 'body', trim(p_body)),
          'pending', 'notice:' || v_notice_id || ':parent-sms:' || v_rec.id
        )
        on conflict (idempotency_key) do nothing;
        v_outbox_count := v_outbox_count + 1;
      end if;
    end loop;
  end if;

  perform app.audit_event(
    p_school,
    'portal.communication_sent',
    'school_notices',
    v_notice_id::text,
    null,
    jsonb_build_object('channel', p_channel, 'audience', p_audience, 'queued', v_outbox_count)
  );

  return jsonb_build_object(
    'noticeId', v_notice_id,
    'recipientCount', v_staff_count + v_parent_count,
    'queuedOutboxCount', v_outbox_count
  );
end $$;

create or replace function public.portal_communication_feed(p_school uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not app.is_member(p_school) then
    raise exception 'active school membership required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sn.id,
        'audience', sn.audience,
        'subject', sn.subject,
        'body', sn.body,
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
        'failed', count(*) filter (where status = 'failed')
      )
      from public.outbox
      where school_id = p_school
    )
  );
end $$;

grant execute on function public.portal_mark_all_notifications_read(uuid) to authenticated;
grant execute on function public.portal_send_communication(uuid, text, text, text, text) to authenticated;
grant execute on function public.portal_communication_feed(uuid) to authenticated;

commit;
