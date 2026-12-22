-- 0049_fix_teacher_comms_outbox.sql
-- Fix NOT NULL idempotency_key when queuing outbox messages from teacher_send_message,
-- fix school_notices.sent_at NOT NULL when scheduling class announcements, and queue
-- outbox email/SMS deliveries for verified guardians when requested.

begin;

create or replace function public.teacher_send_message(
  p_school uuid,
  p_recipient_type text,
  p_recipient_id uuid,
  p_subject text,
  p_body text,
  p_student uuid default null,
  p_class uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_allow_subj_parents boolean := false;
  v_guardian_email text;
begin
  if length(trim(coalesce(p_body, ''))) < 2 then
    raise exception 'message body is required' using errcode = '22023';
  end if;

  if p_recipient_type = 'staff' then
    if not app.has_permission(p_school, 'messages.staff') then
      raise exception 'missing permission: messages.staff' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.school_memberships m
      where m.school_id = p_school and m.id = p_recipient_id and m.status = 'active'
    ) then
      raise exception 'recipient staff member not found in school' using errcode = 'P0002';
    end if;

    insert into public.message_inbox (
      school_id, sender_type, sender_id, recipient_membership_id, student_id, class_id, subject, body, status
    ) values (
      p_school, 'staff', v_uid, p_recipient_id, p_student, p_class, trim(coalesce(p_subject, 'Staff message')), trim(p_body), 'unread'
    ) returning id into v_id;

    return v_id;
  elsif p_recipient_type = 'parent' then
    if p_student is null then
      raise exception 'student context is required when messaging a guardian' using errcode = '22023';
    end if;
    if not app.teaches_student(p_school, p_student) then
      raise exception 'cannot message guardians outside your taught students' using errcode = '42501';
    end if;

    select coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'teacher'->>'subjectTeacherMessageParents')::boolean, false)
    into v_allow_subj_parents
    from public.schools s left join public.school_settings ss on ss.school_id = s.id where s.id = p_school;

    if not (
      (p_class is not null and app.is_class_teacher(p_school, p_class) and app.has_permission(p_school, 'messages.parents.class'))
      or (app.has_permission(p_school, 'messages.parents.assigned') or v_allow_subj_parents)
    ) then
      raise exception 'guardian messaging is restricted to assigned class teachers unless enabled' using errcode = '42501';
    end if;

    select g.email::text into v_guardian_email
    from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where sg.school_id = p_school and sg.student_id = p_student and sg.guardian_id = p_recipient_id
      and sg.verification_status = 'verified';

    if not found then
      raise exception 'guardian is not verified for this student' using errcode = '42501';
    end if;

    insert into public.message_inbox (
      school_id, sender_type, sender_id, student_id, class_id, subject, body, status
    ) values (
      p_school, 'staff', v_uid, p_student, p_class, trim(coalesce(p_subject, 'Class message')), trim(p_body), 'open'
    ) returning id into v_id;

    if nullif(trim(coalesce(v_guardian_email, '')), '') is not null then
      insert into public.outbox (
        school_id, channel, to_address, template_key, idempotency_key, payload
      )
      values (
        p_school,
        'email',
        v_guardian_email,
        'guardian_message',
        'teacher_msg:' || v_id::text,
        jsonb_build_object(
          'subject', trim(coalesce(p_subject, 'Class message')),
          'body', trim(p_body),
          'student_id', p_student
        )
      )
      on conflict (idempotency_key) do nothing;
    end if;

    perform app.audit_event(p_school, 'teacher.message_parent', 'message_inbox', v_id::text, null,
      jsonb_build_object('student_id', p_student));
    return v_id;
  else
    raise exception 'recipient_type must be staff or parent' using errcode = '22023';
  end if;
end $$;

create or replace function public.teacher_send_class_notice(
  p_school uuid,
  p_class uuid,
  p_title text,
  p_body text,
  p_channels text[] default array['in_app'],
  p_scheduled_at timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_cnt int := 0;
  v_channels text[] := coalesce(p_channels, array['in_app']);
  v_send_at timestamptz := coalesce(p_scheduled_at, now());
begin
  if not app.is_class_teacher(p_school, p_class) or not app.has_permission(p_school, 'messages.parents.class') then
    raise exception 'only the assigned class teacher can send class announcements' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_title, ''))) < 2 or length(trim(coalesce(p_body, ''))) < 2 then
    raise exception 'notice title and body are required' using errcode = '22023';
  end if;

  select count(distinct g.id)::int into v_cnt
  from public.student_enrolments e
  join public.student_guardians sg on sg.school_id = e.school_id and sg.student_id = e.student_id and sg.verification_status = 'verified'
  join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
  where e.school_id = p_school and e.class_id = p_class and e.status = 'enrolled';

  insert into public.school_notices (
    school_id, audience, audience_ids, title, subject, body, channels, scheduled_at, status, recipient_count, created_by, sent_at
  ) values (
    p_school, 'parents', array[p_class], trim(p_title), trim(p_title), trim(p_body),
    v_channels, p_scheduled_at,
    case when p_scheduled_at is not null then 'scheduled' else 'sent' end,
    v_cnt, (select auth.uid()), v_send_at
  ) returning id into v_id;

  if 'email' = any(v_channels) then
    insert into public.outbox (school_id, channel, to_address, template_key, idempotency_key, next_attempt_at, payload)
    select distinct
      p_school,
      'email',
      g.email::text,
      'class_notice',
      'teacher_notice:' || v_id::text || ':email:' || g.id::text,
      v_send_at,
      jsonb_build_object('title', trim(p_title), 'body', trim(p_body), 'class_id', p_class)
    from public.student_enrolments e
    join public.student_guardians sg on sg.school_id = e.school_id and sg.student_id = e.student_id and sg.verification_status = 'verified'
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where e.school_id = p_school and e.class_id = p_class and e.status = 'enrolled'
      and nullif(trim(coalesce(g.email::text, '')), '') is not null
    on conflict (idempotency_key) do nothing;
  end if;

  if 'sms' = any(v_channels) then
    insert into public.outbox (school_id, channel, to_address, template_key, idempotency_key, next_attempt_at, payload)
    select distinct
      p_school,
      'sms',
      g.phone_e164::text,
      'class_notice',
      'teacher_notice:' || v_id::text || ':sms:' || g.id::text,
      v_send_at,
      jsonb_build_object('title', trim(p_title), 'body', trim(p_body), 'class_id', p_class)
    from public.student_enrolments e
    join public.student_guardians sg on sg.school_id = e.school_id and sg.student_id = e.student_id and sg.verification_status = 'verified'
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where e.school_id = p_school and e.class_id = p_class and e.status = 'enrolled'
      and nullif(trim(coalesce(g.phone_e164::text, '')), '') is not null
    on conflict (idempotency_key) do nothing;
  end if;

  perform app.audit_event(p_school, 'teacher.class_notice', 'school_notices', v_id::text);
  return v_id;
end $$;

commit;
