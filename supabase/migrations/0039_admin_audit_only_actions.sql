-- 0039: wire remaining audit-only dashboard actions to real backend state
--  1. admin_review_mark_sheet      — persist "Reviewed" workflow state on mark_sheets
--  2. attendance_register_verifications + admin_verify_register — persist "Verify Offline"
--  3. admin_send_register_reminder — real reminder path (audit + teacher lookup)
--  4. academics feed: expose Reviewed status + register verified flag
--  5. settings feed: expose real integration provider status

-- ============================================================================
-- 1. REGISTER VERIFICATIONS TABLE
-- ============================================================================

create table if not exists public.attendance_register_verifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  class_id uuid not null,
  register_date date not null default current_date,
  verified_by uuid,
  verified_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  unique (school_id, class_id, register_date),
  foreign key (school_id, class_id) references public.classes (school_id, id)
);

alter table public.attendance_register_verifications enable row level security;

create policy attendance_register_verifications_select
  on public.attendance_register_verifications for select to authenticated
  using (app.is_member(school_id));

-- ============================================================================
-- 2. MARK SHEET REVIEW
-- mark_sheets.status stays 'submitted'; reviewed_by/at mark the Reviewed step.
-- ============================================================================

create or replace function public.admin_review_mark_sheet(
  p_school uuid,
  p_sheet uuid,
  p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_sheet public.mark_sheets%rowtype;
begin
  if not app.has_permission(p_school, 'marks.review') then
    raise exception 'missing permission: marks.review' using errcode = '42501';
  end if;

  select * into v_sheet from public.mark_sheets
  where id = p_sheet and school_id = p_school for update;
  if not found then
    raise exception 'mark sheet not found' using errcode = 'P0002';
  end if;
  if v_sheet.status <> 'submitted' then
    raise exception 'only submitted mark sheets can be reviewed' using errcode = 'P0001';
  end if;
  if v_sheet.reviewed_at is not null then
    return jsonb_build_object('success', true, 'already_reviewed', true);
  end if;

  update public.mark_sheets
  set reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_comment = coalesce(p_comment, review_comment),
      updated_at = now()
  where id = p_sheet and school_id = p_school;

  perform app.audit_event(p_school, 'mark_sheet.reviewed', 'mark_sheets', p_sheet::text,
    null, jsonb_build_object('comment', p_comment));

  return jsonb_build_object('success', true);
end $$;

-- ============================================================================
-- 3. REGISTER VERIFY + REMINDER
-- ============================================================================

create or replace function public.admin_verify_register(
  p_school uuid,
  p_class_id uuid,
  p_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.edit') then
    raise exception 'missing permission: attendance.edit' using errcode = '42501';
  end if;

  if not exists (select 1 from public.classes where id = p_class_id and school_id = p_school) then
    raise exception 'class not found' using errcode = 'P0002';
  end if;

  insert into public.attendance_register_verifications
    (school_id, class_id, register_date, verified_by, verified_at)
  values (p_school, p_class_id, p_date, (select auth.uid()), now())
  on conflict (school_id, class_id, register_date)
  do update set verified_by = excluded.verified_by, verified_at = now();

  perform app.audit_event(p_school, 'register.verified_offline', 'classes', p_class_id::text,
    null, jsonb_build_object('date', p_date));

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_send_register_reminder(
  p_school uuid,
  p_class_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_teacher record;
begin
  if not app.has_permission(p_school, 'attendance.edit') then
    raise exception 'missing permission: attendance.edit' using errcode = '42501';
  end if;

  select pr.full_name as teacher_name, pr.email::text as teacher_email
  into v_teacher
  from public.teaching_assignments ta
  join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
  join public.profiles pr on pr.id = m.user_id
  where ta.class_id = p_class_id and ta.school_id = p_school and ta.is_class_teacher
  limit 1;

  if v_teacher is null then
    raise exception 'no class teacher assigned' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'register.reminder_sent', 'classes', p_class_id::text,
    null, jsonb_build_object('teacher', v_teacher.teacher_name, 'email', v_teacher.teacher_email));

  return jsonb_build_object(
    'success', true,
    'teacher_name', v_teacher.teacher_name,
    'teacher_email', v_teacher.teacher_email
  );
end $$;

-- ============================================================================
-- 4. ACADEMICS FEED WRAPPER
--    status 'Submitted' + reviewed_at -> 'Reviewed'
--    registers gain 'verified' flag
-- ============================================================================

alter function public.admin_academics_feed(uuid) rename to admin_academics_feed_0034;
revoke execute on function public.admin_academics_feed_0034(uuid) from public, anon;

create or replace function public.admin_academics_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  v_base := public.admin_academics_feed_0034(p_school);

  return v_base
    || jsonb_build_object(
      'marks_submissions', coalesce((
        select jsonb_agg(
          case
            when elem->>'status' = 'Submitted'
                 and coalesce(elem->>'reviewedAt', '') <> ''
              then elem || jsonb_build_object('status', 'Reviewed')
            else elem
          end
        )
        from jsonb_array_elements(coalesce(v_base->'marks_submissions', '[]'::jsonb)) elem
      ), '[]'::jsonb),
      'registers', coalesce((
        select jsonb_agg(
          elem || jsonb_build_object('verified', coalesce(ver.verified, false))
        )
        from jsonb_array_elements(coalesce(v_base->'registers', '[]'::jsonb)) elem
        left join lateral (
          select true as verified
          from public.attendance_register_verifications arv
          where arv.school_id = p_school
            and arv.register_date = current_date
            and arv.class_id = substring(elem->>'id' from 5)::uuid
          limit 1
        ) ver on true
      ), '[]'::jsonb)
    );
end $$;

-- ============================================================================
-- 5. SETTINGS FEED WRAPPER — real integration provider status
-- ============================================================================

alter function public.admin_settings_feed(uuid) rename to admin_settings_feed_0028;
revoke execute on function public.admin_settings_feed_0028(uuid) from public, anon;

create or replace function public.admin_settings_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base jsonb;
  v_settings jsonb := '{}'::jsonb;
begin
  v_base := public.admin_settings_feed_0028(p_school);

  select coalesce(ss.settings, '{}'::jsonb) into v_settings
  from public.school_settings ss where ss.school_id = p_school;

  return v_base || jsonb_build_object(
    'integrations', jsonb_build_array(
      jsonb_build_object(
        'key', 'sms',
        'name', 'SMS Gateway',
        'provider', coalesce(v_settings #>> '{integrations,sms_provider}', ''),
        'status', coalesce(v_settings #>> '{integrations,sms_status}', 'Not configured'),
        'lastTest', coalesce(v_settings #>> '{integrations,sms_last_test}', '')
      ),
      jsonb_build_object(
        'key', 'email',
        'name', 'Transactional Email Provider',
        'provider', coalesce(v_settings #>> '{integrations,email_provider}', ''),
        'status', coalesce(v_settings #>> '{integrations,email_status}', 'Not configured'),
        'lastTest', coalesce(v_settings #>> '{integrations,email_last_test}', '')
      ),
      jsonb_build_object(
        'key', 'payments',
        'name', 'Payment Reconciliation Webhook',
        'provider', coalesce(v_settings #>> '{integrations,payment_provider}', ''),
        'status', coalesce(v_settings #>> '{integrations,payment_status}', 'Not configured'),
        'lastTest', coalesce(v_settings #>> '{integrations,payment_last_test}', '')
      )
    )
  );
end $$;

-- ============================================================================
-- 6. GRANTS
-- ============================================================================

grant execute on function public.admin_review_mark_sheet(uuid, uuid, text) to authenticated;
grant execute on function public.admin_verify_register(uuid, uuid, date) to authenticated;
grant execute on function public.admin_send_register_reminder(uuid, uuid) to authenticated;
grant execute on function public.admin_academics_feed(uuid) to authenticated;
grant execute on function public.admin_settings_feed(uuid) to authenticated;
