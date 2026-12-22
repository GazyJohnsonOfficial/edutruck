-- 0070_sync_parent_staff_backend.sql
-- Complete bidirectional connection between the Parent Mobile App and Staff Portals:
-- 1. parent_send_message saves student_id on message_inbox and alerts staff
-- 2. parent_request_meeting syncs headteacher requests into headteacher_meeting_requests and mirrors decisions back
-- 3. parent_request_collector sets active = false while status = 'pending' and keeps status/active aligned
-- 4. parent_request_letter notifies administrators and auto-fulfills on generated_letters insert
-- 5. parent_request_child_link, parent_submit_unrecognized_inquiry, and parent_submit_absence_explanation notify staff
-- 6. verified payments trigger real-time receipt notifications for verified guardians

begin;

-- Helper: notify all active members holding given role keys in a school
create or replace function app.notify_school_roles(
  p_school uuid,
  p_role_keys text[],
  p_type text,
  p_title text,
  p_body text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications (school_id, user_id, type, title, body)
  select distinct p_school, sm.user_id, p_type, p_title, p_body
  from public.school_memberships sm
  join public.membership_roles mr on mr.membership_id = sm.id
  join public.roles r on r.id = mr.role_id
  where sm.school_id = p_school
    and sm.status = 'active'
    and r.key = any(p_role_keys);
end $$;

-- 1. Message inbox stores student_id & alerts administrator/teacher/accountant
create or replace function public.parent_send_message(
  p_school uuid,
  p_student_id uuid,
  p_subject text,
  p_body text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_subj text := coalesce(nullif(trim(p_subject), ''), 'Parent Inquiry');
begin
  if p_student_id is not null and not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian of student' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_body, ''))) < 2 then
    raise exception 'message body is required' using errcode = '22023';
  end if;

  insert into public.message_inbox (school_id, sender_type, sender_id, student_id, subject, body, status)
  values (p_school, 'parent', v_uid, p_student_id, v_subj, trim(p_body), 'unread')
  returning id into v_id;

  if lower(v_subj) like '%accountant%' or lower(v_subj) like '%bill%' or lower(v_subj) like '%receipt%' or lower(v_subj) like '%payment%' then
    perform app.notify_school_roles(p_school, array['accountant', 'administrator'], 'message', 'Parent Billing Message', v_subj);
  else
    perform app.notify_school_roles(p_school, array['administrator'], 'message', 'New Parent Message', v_subj);
  end if;

  return v_id;
end $$;

-- 2. Meeting requests bridge to headteacher_meeting_requests + reverse sync trigger
alter table public.parent_meeting_requests
  add column if not exists headteacher_request_id uuid references public.headteacher_meeting_requests(id) on delete set null;

create or replace function public.parent_request_meeting(
  p_school uuid,
  p_student_id uuid,
  p_with_role text,
  p_preferred_date date,
  p_preferred_time text,
  p_reason text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_gid uuid;
  v_gname text;
  v_ht_id uuid;
  v_id uuid;
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian' using errcode = '42501';
  end if;
  select g.id, g.full_name into v_gid, v_gname
  from public.guardians g where g.school_id = p_school and g.user_id = v_uid limit 1;

  if p_with_role = 'headteacher' then
    insert into public.headteacher_meeting_requests (
      school_id, student_id, guardian_id, requested_by_name, topic, preferred_date, status
    ) values (
      p_school, p_student_id, v_gid, coalesce(v_gname, 'Parent'), trim(p_reason), p_preferred_date, 'pending'
    ) returning id into v_ht_id;

    perform app.notify_school_roles(p_school, array['headteacher'], 'meeting', 'Parent Meeting Request', coalesce(v_gname, 'Parent') || ': ' || trim(p_reason));
  else
    perform app.notify_school_roles(p_school, array['administrator', 'teacher'], 'meeting', 'Parent Meeting Request', coalesce(v_gname, 'Parent') || ': ' || trim(p_reason));
  end if;

  insert into public.parent_meeting_requests (
    school_id, student_id, guardian_id, with_role, preferred_date, preferred_time, reason, headteacher_request_id
  ) values (
    p_school, p_student_id, v_gid, p_with_role, p_preferred_date, coalesce(nullif(trim(p_preferred_time), ''), '09:00'), trim(p_reason), v_ht_id
  ) returning id into v_id;

  return v_id;
end $$;

create or replace function app.sync_ht_meeting_to_parent()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.parent_meeting_requests
  set status = case new.status
        when 'scheduled' then 'confirmed'
        when 'completed' then 'completed'
        when 'declined' then 'declined'
        else 'pending'
      end,
      proposed_slot = coalesce(new.proposed_slot, proposed_slot)
  where headteacher_request_id = new.id;
  return new;
end $$;

drop trigger if exists trg_sync_ht_meeting_to_parent on public.headteacher_meeting_requests;
create trigger trg_sync_ht_meeting_to_parent
after update of status, proposed_slot on public.headteacher_meeting_requests
for each row execute function app.sync_ht_meeting_to_parent();

-- 3. Collector request stays active = false until approved
create or replace function public.parent_request_collector(
  p_school uuid,
  p_student_id uuid,
  p_name text,
  p_relationship text,
  p_phone text,
  p_valid_from date,
  p_valid_to date
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_gid uuid;
  v_id uuid;
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian' using errcode = '42501';
  end if;
  select g.id into v_gid from public.guardians g where g.school_id = p_school and g.user_id = v_uid limit 1;
  insert into public.collector_authorizations (
    school_id, student_id, guardian_id, name, relationship, phone, valid_from, valid_to, active, status, created_by
  ) values (
    p_school, p_student_id, v_gid, trim(p_name), trim(p_relationship), trim(p_phone), p_valid_from, p_valid_to, false, 'pending', v_uid
  ) returning id into v_id;

  perform app.notify_school_roles(p_school, array['administrator'], 'gate', 'Collector Approval Requested', trim(p_name) || ' (' || trim(p_relationship) || ') awaiting gate verification.');
  return v_id;
end $$;

create or replace function app.sync_collector_active_status()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.active = true and new.status = 'pending' then
    new.status := 'approved';
  elsif new.status = 'approved' then
    new.active := true;
  elsif new.status in ('declined', 'revoked') then
    new.active := false;
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_collector_active_status on public.collector_authorizations;
create trigger trg_sync_collector_active_status
before update of active, status on public.collector_authorizations
for each row execute function app.sync_collector_active_status();

-- 4. Letter requests notify admin and auto-complete when admin issues generated_letters
create or replace function public.parent_request_letter(
  p_school uuid,
  p_student_id uuid,
  p_letter_type text,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_gid uuid;
  v_id uuid;
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian' using errcode = '42501';
  end if;
  select g.id into v_gid from public.guardians g where g.school_id = p_school and g.user_id = v_uid limit 1;
  insert into public.letter_requests (school_id, student_id, guardian_id, letter_type, note)
  values (p_school, p_student_id, v_gid, p_letter_type, p_note)
  returning id into v_id;

  perform app.notify_school_roles(p_school, array['administrator'], 'document', 'Official Letter Requested', 'Parent requested ' || replace(p_letter_type, '_', ' ') || ' letter.');
  return v_id;
end $$;

create or replace function app.fulfill_letter_request_on_issue()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.letter_requests
  set status = 'ready', generated_letter_id = new.id
  where school_id = new.school_id
    and student_id = new.student_id
    and status in ('pending', 'processing')
    and (letter_type = new.letter_type or generated_letter_id is null);
  return new;
end $$;

drop trigger if exists trg_fulfill_letter_request on public.generated_letters;
create trigger trg_fulfill_letter_request
after insert on public.generated_letters
for each row execute function app.fulfill_letter_request_on_issue();

-- 5. Child link requests, unrecognized inquiries, and absence explanations notify staff
create or replace function public.parent_request_child_link(
  p_school uuid,
  p_student_name text,
  p_class_name text,
  p_relationship text,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_phone text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if length(trim(coalesce(p_student_name, ''))) < 2 then
    raise exception 'student name is required' using errcode = '22023';
  end if;

  select coalesce(pr.phone_e164, u.phone, '') into v_phone
  from public.profiles pr left join auth.users u on u.id = pr.id where pr.id = v_uid;

  insert into public.guardian_link_requests (school_id, guardian_user_id, phone_e164, student_name, class_name, relationship, note)
  values (p_school, v_uid, coalesce(v_phone, ''), trim(p_student_name), nullif(trim(coalesce(p_class_name, '')), ''), coalesce(nullif(trim(p_relationship), ''), 'parent'), p_note)
  returning id into v_id;

  perform app.notify_school_roles(p_school, array['administrator'], 'verification', 'Guardian Link Request', coalesce(v_phone, 'Parent') || ' requested link to ' || trim(p_student_name));
  return v_id;
end $$;

create or replace function public.parent_submit_absence_explanation(
  p_school uuid,
  p_student_id uuid,
  p_date date,
  p_reason text,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_gid uuid;
  v_id uuid;
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian of student' using errcode = '42501';
  end if;
  select g.id into v_gid from public.guardians g where g.school_id = p_school and g.user_id = v_uid limit 1;

  insert into public.student_absence_notes (school_id, student_id, guardian_id, attendance_date, reason, note)
  values (p_school, p_student_id, v_gid, p_date, trim(p_reason), p_note)
  on conflict (school_id, student_id, attendance_date, guardian_id)
  do update set reason = excluded.reason, note = excluded.note
  returning id into v_id;

  perform app.notify_school_roles(p_school, array['administrator', 'teacher'], 'attendance', 'Parent Absence Explanation', p_date::text || ': ' || trim(p_reason));
  return v_id;
end $$;

-- 6. Notify verified guardians automatically when a payment becomes verified
create or replace function app.notify_guardian_on_payment_verified()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'verified' and coalesce(old.status, '') <> 'verified' then
    insert into public.notifications (school_id, user_id, type, title, body)
    select distinct new.school_id, g.user_id, 'payment', 'Payment Verified & Receipt Ready',
      'Payment of GHS ' || trim(to_char(new.amount_pesewas::numeric / 100, '999,999,990.00')) || ' is verified.'
    from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
    where sg.school_id = new.school_id
      and sg.student_id = new.student_id
      and sg.verification_status = 'verified'
      and g.user_id is not null;
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_guardian_payment_verified on public.payments;
create trigger trg_notify_guardian_payment_verified
after update of status on public.payments
for each row execute function app.notify_guardian_on_payment_verified();

commit;
