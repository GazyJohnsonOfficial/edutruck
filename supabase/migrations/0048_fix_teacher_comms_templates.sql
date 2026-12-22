-- 0048_fix_teacher_comms_templates.sql
-- Fix teacher_comms_feed template column projection to match public.message_templates (key, channel, body).

begin;

create or replace function public.teacher_comms_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership_id uuid;
  v_inbox jsonb;
  v_staff_recipients jsonb;
  v_templates jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  select id into v_membership_id from public.school_memberships
  where school_id = p_school and user_id = v_uid and status = 'active';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mi.id,
    'senderType', mi.sender_type,
    'senderId', mi.sender_id,
    'subject', mi.subject,
    'body', mi.body,
    'status', mi.status,
    'studentId', mi.student_id,
    'classId', mi.class_id,
    'createdAt', mi.created_at,
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mr.id,
        'senderId', mr.sender_id,
        'senderName', p.full_name,
        'body', mr.body,
        'createdAt', mr.created_at
      ) order by mr.created_at asc)
      from public.message_replies mr
      left join public.profiles p on p.id = mr.sender_id
      where mr.message_id = mi.id and mr.school_id = mi.school_id
    ), '[]'::jsonb)
  ) order by mi.created_at desc), '[]'::jsonb)
  into v_inbox
  from public.message_inbox mi
  where mi.school_id = p_school
    and (
      mi.sender_id = v_uid
      or mi.recipient_membership_id = v_membership_id
      or mi.assigned_to = v_uid
      or (mi.class_id is not null and app.is_class_teacher(p_school, mi.class_id))
      or (mi.student_id is not null and app.teaches_student(p_school, mi.student_id))
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'membershipId', m.id,
    'userId', m.user_id,
    'fullName', p.full_name,
    'roles', (select coalesce(array_agg(r.name order by r.name), '{}')
              from public.membership_roles mr join public.roles r on r.id = mr.role_id
              where mr.membership_id = m.id)
  ) order by p.full_name), '[]'::jsonb)
  into v_staff_recipients
  from public.school_memberships m
  join public.profiles p on p.id = m.user_id
  where m.school_id = p_school and m.status = 'active' and m.user_id <> v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', mt.id,
    'name', initcap(replace(mt.key, '_', ' ')),
    'category', mt.channel,
    'subject', initcap(replace(mt.key, '_', ' ')),
    'body', mt.body
  ) order by mt.key), '[]'::jsonb)
  into v_templates
  from public.message_templates mt where mt.school_id = p_school;

  return jsonb_build_object(
    'inbox', v_inbox,
    'staffRecipients', v_staff_recipients,
    'templates', v_templates
  );
end $$;

commit;
