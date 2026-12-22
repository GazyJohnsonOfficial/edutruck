-- 0066_parent_pwa_portal.sql
-- Phase 5: EduTrack Parent Mobile App (PWA) tables, strict guardian RLS, and mobile RPCs.

begin;

-- 1. Ensure auth.users & profiles have phone column if missing on local shim
alter table auth.users add column if not exists phone text;
alter table public.profiles add column if not exists phone_e164 text;

-- 2. Parent devices & preferences
create table if not exists public.parent_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  phone_e164 text not null,
  device_label text not null default 'Mobile Browser',
  user_agent text,
  is_trusted boolean not null default true,
  last_active_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists parent_devices_user_idx on public.parent_devices (user_id, revoked_at);

alter table public.parent_devices enable row level security;
drop policy if exists parent_devices_own on public.parent_devices;
create policy parent_devices_own on public.parent_devices for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.guardian_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  language text not null default 'en' check (language in ('en', 'tw', 'ga', 'ew')),
  low_data_mode boolean not null default false,
  hide_amounts_when_locked boolean not null default true,
  quiet_hours_start text not null default '21:00',
  quiet_hours_end text not null default '06:00',
  app_lock_enabled boolean not null default false,
  inactivity_minutes int not null default 5 check (inactivity_minutes between 1 and 60),
  notify_prefs jsonb not null default '{
    "absence": true,
    "late": true,
    "results": true,
    "fees_due": true,
    "payment_success": true,
    "notices": true,
    "messages": true
  }'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.guardian_preferences enable row level security;
drop policy if exists guardian_prefs_own on public.guardian_preferences;
create policy guardian_prefs_own on public.guardian_preferences for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 3. Parent absence explanations
create table if not exists public.student_absence_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  guardian_id uuid not null,
  attendance_date date not null,
  reason text not null,
  note text,
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'noted')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (school_id, student_id, attendance_date, guardian_id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
alter table public.student_absence_notes enable row level security;
drop policy if exists absence_notes_select on public.student_absence_notes;
create policy absence_notes_select on public.student_absence_notes for select to authenticated
  using (app.is_member(school_id) or app.is_guardian_of(school_id, student_id));

-- 4. Notice acknowledgements
create table if not exists public.notice_acknowledgements (
  notice_id uuid not null references public.school_notices (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);
alter table public.notice_acknowledgements enable row level security;
drop policy if exists notice_ack_own on public.notice_acknowledgements;
create policy notice_ack_own on public.notice_acknowledgements for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 5. Parent meeting requests
create table if not exists public.parent_meeting_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  guardian_id uuid not null,
  with_role text not null default 'class_teacher' check (with_role in ('class_teacher', 'headteacher', 'accountant')),
  preferred_date date not null,
  preferred_time text not null default '09:00',
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'proposed', 'confirmed', 'cancelled')),
  proposed_slot text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
alter table public.parent_meeting_requests enable row level security;
drop policy if exists meeting_req_select on public.parent_meeting_requests;
create policy meeting_req_select on public.parent_meeting_requests for select to authenticated
  using (app.is_member(school_id) or app.is_guardian_of(school_id, student_id));

-- 6. Forms & consents
create table if not exists public.parent_consent_forms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  title text not null,
  description text not null,
  class_id uuid,
  due_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.parent_consent_forms enable row level security;
drop policy if exists consent_forms_select on public.parent_consent_forms;
create policy consent_forms_select on public.parent_consent_forms for select to authenticated
  using (
    app.is_member(school_id) or exists (
      select 1
      from public.student_guardians sg
      join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
      where sg.school_id = parent_consent_forms.school_id
        and sg.verification_status = 'verified'
        and g.user_id = (select auth.uid())
    )
  );

create table if not exists public.parent_consent_signatures (
  form_id uuid not null references public.parent_consent_forms (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  confirm_code text,
  signed_at timestamptz not null default now(),
  primary key (form_id, student_id, user_id)
);
alter table public.parent_consent_signatures enable row level security;
drop policy if exists consent_sig_select on public.parent_consent_signatures;
create policy consent_sig_select on public.parent_consent_signatures for select to authenticated
  using (app.is_member(school_id) or user_id = (select auth.uid()));

-- 7. Letter & child-link & wrong-detail requests + unrecognized inquiries
create table if not exists public.letter_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  guardian_id uuid not null,
  letter_type text not null check (letter_type in ('enrolment_confirmation', 'introduction_letter', 'attendance_letter')),
  note text,
  status text not null default 'requested' check (status in ('requested', 'ready', 'rejected')),
  generated_letter_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);
alter table public.letter_requests enable row level security;
drop policy if exists letter_req_select on public.letter_requests;
create policy letter_req_select on public.letter_requests for select to authenticated
  using (app.is_member(school_id) or app.is_guardian_of(school_id, student_id));

create table if not exists public.guardian_link_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  guardian_user_id uuid not null references public.profiles (id) on delete cascade,
  phone_e164 text not null,
  student_name text not null,
  class_name text,
  relationship text not null default 'parent',
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
alter table public.guardian_link_requests enable row level security;
drop policy if exists guardian_link_req_select on public.guardian_link_requests;
create policy guardian_link_req_select on public.guardian_link_requests for select to authenticated
  using (app.is_member(school_id) or guardian_user_id = (select auth.uid()));

create table if not exists public.unrecognized_phone_inquiries (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text not null,
  guardian_name text not null,
  child_name text not null,
  class_name text,
  status text not null default 'new' check (status in ('new', 'reviewed')),
  created_at timestamptz not null default now()
);
alter table public.unrecognized_phone_inquiries enable row level security;

-- Extend collector_authorizations with relationship & status so parents can submit for approval
alter table public.collector_authorizations
  add column if not exists relationship text not null default 'family',
  add column if not exists status text not null default 'approved' check (status in ('pending', 'approved', 'rejected'));

-- Attach realtime notify triggers onto parent-relevant tables
do $$
declare
  t text;
  tables text[] := array[
    'student_absence_notes',
    'parent_meeting_requests',
    'letter_requests',
    'guardian_link_requests',
    'collector_authorizations',
    'payments',
    'report_cards',
    'attendance_records'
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
-- Helper: ensure current guardian row exists for caller + get guardian ids
-- ---------------------------------------------------------------------------
create or replace function public.parent_submit_unrecognized_inquiry(
  p_phone text,
  p_guardian_name text,
  p_child_name text,
  p_class_name text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_phone text := trim(coalesce(p_phone, ''));
begin
  if v_phone !~ '^\+233[235][0-9]{8}$' then
    raise exception 'enter a valid Ghana +233 phone number' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_guardian_name, ''))) < 2 or length(trim(coalesce(p_child_name, ''))) < 2 then
    raise exception 'guardian name and child name are required' using errcode = '22023';
  end if;

  insert into public.unrecognized_phone_inquiries (phone_e164, guardian_name, child_name, class_name)
  values (v_phone, trim(p_guardian_name), trim(p_child_name), nullif(trim(coalesce(p_class_name, '')), ''));

  return jsonb_build_object('submitted', true);
end $$;

-- ---------------------------------------------------------------------------
-- Main Parent Workspace Feed RPC (strictly guardian-scoped!)
-- ---------------------------------------------------------------------------
create or replace function public.parent_workspace_feed(p_school uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_phone text;
  v_full_name text;
  v_email text;
  v_guardian_ids uuid[];
  v_school_ids uuid[];
  v_primary_school uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select pr.full_name, coalesce(pr.phone_e164, u.phone, ''), pr.email
  into v_full_name, v_phone, v_email
  from public.profiles pr
  left join auth.users u on u.id = pr.id
  where pr.id = v_uid;

  -- Link any provisioned guardian records matching user_id
  select array_agg(g.id), array_agg(distinct g.school_id)
  into v_guardian_ids, v_school_ids
  from public.guardians g
  where g.user_id = v_uid;

  v_guardian_ids := coalesce(v_guardian_ids, array[]::uuid[]);
  v_school_ids := coalesce(v_school_ids, array[]::uuid[]);

  if p_school is not null and p_school = any(v_school_ids) then
    v_primary_school := p_school;
  else
    v_primary_school := v_school_ids[1];
  end if;

  if v_primary_school is null then
    select id into v_primary_school from public.schools order by created_at asc limit 1;
  end if;

  -- Ensure preferences row exists
  insert into public.guardian_preferences (user_id) values (v_uid) on conflict (user_id) do nothing;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'userId', v_uid,
      'fullName', coalesce(v_full_name, 'Parent / Guardian'),
      'phone', coalesce(v_phone, ''),
      'email', coalesce(v_email, ''),
      'primarySchoolId', v_primary_school
    ),
    'preferences', (
      select jsonb_build_object(
        'language', gp.language,
        'lowDataMode', gp.low_data_mode,
        'hideAmountsWhenLocked', gp.hide_amounts_when_locked,
        'quietHoursStart', gp.quiet_hours_start,
        'quietHoursEnd', gp.quiet_hours_end,
        'appLockEnabled', gp.app_lock_enabled,
        'inactivityMinutes', gp.inactivity_minutes,
        'notifyPrefs', gp.notify_prefs
      )
      from public.guardian_preferences gp where gp.user_id = v_uid
    ),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'deviceLabel', d.device_label,
        'isTrusted', d.is_trusted,
        'lastActiveAt', d.last_active_at,
        'createdAt', d.created_at
      ) order by d.last_active_at desc)
      from public.parent_devices d
      where d.user_id = v_uid and d.revoked_at is null
    ), '[]'::jsonb),
    'schools', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'phone', coalesce(s.settings -> 'schoolProfile' ->> 'phone', ''),
        'email', coalesce(s.settings -> 'schoolProfile' ->> 'email', ''),
        'address', coalesce(s.settings -> 'schoolProfile' ->> 'address', ''),
        'showClassPosition', coalesce((s.settings -> 'parentApp' ->> 'showClassPosition')::boolean, true),
        'holdReportCardsForFees', coalesce((s.settings -> 'parentApp' ->> 'holdReportCardsForFees')::boolean, false),
        'currentTerm', coalesce((select t.name from public.terms t where t.school_id = s.id and t.is_current = true limit 1), '')
      ) order by s.name)
      from public.schools s
      where s.id = any(v_school_ids) or s.id = v_primary_school
    ), '[]'::jsonb),
    'children', coalesce((
      select jsonb_agg(child_obj order by child_obj ->> 'fullName')
      from (
        select jsonb_build_object(
          'id', st.id,
          'schoolId', st.school_id,
          'schoolName', sc.name,
          'admissionNo', coalesce(st.admission_no, ''),
          'fullName', st.full_name,
          'status', st.status,
          'gender', coalesce(st.gender, ''),
          'house', coalesce(st.house, ''),
          'photoUrl', coalesce(st.photo_url, ''),
          'relationship', sg.relationship,
          'isPrimaryGuardian', sg.is_primary,
          'isFeePayer', sg.is_fee_payer,
          'classId', cl.id,
          'className', coalesce(cl.name, 'Unassigned'),
          'classTeacherName', coalesce((
            select pr.full_name
            from public.profiles pr
            where pr.id = cl.class_teacher_user_id
            limit 1
          ), 'Class Teacher'),
          -- Privacy rule: co-guardian NAMES only, never numbers
          'coGuardians', coalesce((
            select jsonb_agg(jsonb_build_object('name', g2.full_name, 'relationship', sg2.relationship))
            from public.student_guardians sg2
            join public.guardians g2 on g2.id = sg2.guardian_id and g2.school_id = sg2.school_id
            where sg2.school_id = st.school_id
              and sg2.student_id = st.id
              and sg2.verification_status = 'verified'
          ), '[]'::jsonb),
          'billedPesewas', coalesce((
            select sum(b.total_pesewas)::bigint
            from public.bills b
            where b.school_id = st.school_id and b.student_id = st.id and b.status = 'issued'
          ), 0) - coalesce((
            select sum(case when a.kind in ('discount', 'waiver') then a.amount_pesewas else -a.amount_pesewas end)::bigint
            from public.adjustments a
            join public.bills b on b.id = a.bill_id and b.school_id = a.school_id
            where b.school_id = st.school_id and b.student_id = st.id and a.status = 'approved'
          ), 0),
          'paidPesewas', coalesce((
            select sum(p.amount_pesewas)::bigint
            from public.payments p
            where p.school_id = st.school_id and p.student_id = st.id and p.status = 'verified'
          ), 0)
        ) as child_obj
        from public.student_guardians sg
        join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
        join public.students st on st.id = sg.student_id and st.school_id = sg.school_id
        join public.schools sc on sc.id = st.school_id
        left join public.student_enrolments se on se.school_id = st.school_id and se.student_id = st.id and se.is_current = true
        left join public.classes cl on cl.school_id = se.school_id and cl.id = se.class_id
        where g.user_id = v_uid
          and sg.verification_status = 'verified'
          and app.is_guardian_of(st.school_id, st.id)
      ) c
    ), '[]'::jsonb),
    'pendingLinks', coalesce((
      select jsonb_agg(item order by item ->> 'createdAt' desc)
      from (
        select jsonb_build_object(
          'id', sg.id,
          'schoolId', sg.school_id,
          'studentName', st.full_name,
          'relationship', sg.relationship,
          'status', sg.verification_status,
          'createdAt', sg.created_at
        ) as item
        from public.student_guardians sg
        join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
        join public.students st on st.id = sg.student_id and st.school_id = sg.school_id
        where g.user_id = v_uid and sg.verification_status = 'pending'
        union all
        select jsonb_build_object(
          'id', glr.id,
          'schoolId', glr.school_id,
          'studentName', glr.student_name || coalesce(' (' || glr.class_name || ')', ''),
          'relationship', glr.relationship,
          'status', glr.status,
          'createdAt', glr.created_at
        ) as item
        from public.guardian_link_requests glr
        where glr.guardian_user_id = v_uid
      ) pl
    ), '[]'::jsonb),
    'attendance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ar.id,
        'schoolId', ar.school_id,
        'studentId', ar.student_id,
        'date', ar.date,
        'status', ar.status,
        'reason', coalesce(ar.reason, ''),
        'recordedBy', coalesce(pr.full_name, 'Class Teacher'),
        'recordedAt', ar.created_at
      ) order by ar.date desc)
      from public.attendance_records ar
      left join public.profiles pr on pr.id = ar.recorded_by
      where app.is_guardian_of(ar.school_id, ar.student_id)
        and ar.date >= current_date - interval '120 days'
    ), '[]'::jsonb),
    'absenceNotes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', an.id,
        'studentId', an.student_id,
        'date', an.attendance_date,
        'reason', an.reason,
        'note', coalesce(an.note, ''),
        'status', an.status,
        'createdAt', an.created_at
      ) order by an.created_at desc)
      from public.student_absence_notes an
      where app.is_guardian_of(an.school_id, an.student_id)
    ), '[]'::jsonb),
    'reportCards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', rc.id,
        'schoolId', rc.school_id,
        'studentId', rc.student_id,
        'termId', rc.term_id,
        'termName', tm.name,
        'academicYearName', ay.name,
        'status', rc.status,
        'version', rc.version,
        'referenceCode', rc.reference_code,
        'publishedAt', rc.published_at,
        'averageScore', trunc(coalesce(tr.average, 0), 2)::text,
        'classRank', case
          when coalesce((sc.settings -> 'parentApp' ->> 'showClassPosition')::boolean, true)
          then tr.class_rank else null end,
        'headteacherRemark', coalesce(rc.headteacher_remark, ''),
        'classTeacherRemark', coalesce(str.class_teacher_remark, ''),
        'nextTermDate', coalesce(
          (select t2.starts_on::text from public.terms t2 where t2.school_id = rc.school_id and t2.starts_on > tm.ends_on order by t2.starts_on asc limit 1),
          ''
        ),
        'isHeldForFees', (
          coalesce((sc.settings -> 'parentApp' ->> 'holdReportCardsForFees')::boolean, false)
          and (
            coalesce((select sum(b.total_pesewas) from public.bills b where b.school_id = rc.school_id and b.student_id = rc.student_id and b.status = 'issued'), 0)
            - coalesce((select sum(p.amount_pesewas) from public.payments p where p.school_id = rc.school_id and p.student_id = rc.student_id and p.status = 'verified'), 0)
          ) > 0
        ),
        'subjects', case
          when (
            coalesce((sc.settings -> 'parentApp' ->> 'holdReportCardsForFees')::boolean, false)
            and (
              coalesce((select sum(b.total_pesewas) from public.bills b where b.school_id = rc.school_id and b.student_id = rc.student_id and b.status = 'issued'), 0)
              - coalesce((select sum(p.amount_pesewas) from public.payments p where p.school_id = rc.school_id and p.student_id = rc.student_id and p.status = 'verified'), 0)
            ) > 0
          ) then '[]'::jsonb
          else coalesce((
            select jsonb_agg(jsonb_build_object(
              'subjectName', sb.name,
              'score', trunc(coalesce(sr.final_score, 0), 2)::text,
              'grade', coalesce(sr.grade, '—'),
              'remark', coalesce(srem.remark, '')
            ) order by sb.name)
            from public.subject_results sr
            join public.class_subjects cs on cs.school_id = sr.school_id and cs.id = sr.class_subject_id
            join public.subjects sb on sb.school_id = cs.school_id and sb.id = cs.subject_id
            left join public.subject_remarks srem on srem.school_id = sr.school_id and srem.term_id = sr.term_id and srem.class_subject_id = sr.class_subject_id and srem.student_id = sr.student_id
            where sr.school_id = rc.school_id and sr.term_id = rc.term_id and sr.student_id = rc.student_id and sr.superseded_at is null
          ), '[]'::jsonb)
        end
      ) order by rc.published_at desc nulls last)
      from public.report_cards rc
      join public.schools sc on sc.id = rc.school_id
      join public.terms tm on tm.school_id = rc.school_id and tm.id = rc.term_id
      join public.academic_years ay on ay.school_id = rc.school_id and ay.id = tm.academic_year_id
      left join public.term_results tr on tr.school_id = rc.school_id and tr.term_id = rc.term_id and tr.student_id = rc.student_id and tr.superseded_at is null
      left join public.student_term_remarks str on str.school_id = rc.school_id and str.term_id = rc.term_id and str.student_id = rc.student_id
      where rc.status in ('published', 'superseded')
        and app.is_guardian_of(rc.school_id, rc.student_id)
    ), '[]'::jsonb),
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'schoolId', b.school_id,
        'studentId', b.student_id,
        'studentName', st.full_name,
        'termName', tm.name,
        'billNo', b.bill_no,
        'rawTotalPesewas', b.total_pesewas,
        'discountPesewas', coalesce((select sum(a.amount_pesewas) from public.adjustments a where a.bill_id = b.id and a.status = 'approved' and a.kind in ('discount','waiver')), 0),
        'discounts', coalesce((
          select jsonb_agg(jsonb_build_object('kind', a.kind, 'amountPesewas', a.amount_pesewas))
          from public.adjustments a where a.bill_id = b.id and a.status = 'approved'
        ), '[]'::jsonb),
        'issuedAt', b.issued_at,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object('id', bl.id, 'description', bl.description, 'amountPesewas', bl.amount_pesewas))
          from public.bill_lines bl where bl.bill_id = b.id and bl.school_id = b.school_id
        ), '[]'::jsonb)
      ) order by b.issued_at desc)
      from public.bills b
      join public.students st on st.school_id = b.school_id and st.id = b.student_id
      join public.terms tm on tm.school_id = b.school_id and tm.id = b.term_id
      where b.status = 'issued' and app.is_guardian_of(b.school_id, b.student_id)
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'schoolId', p.school_id,
        'studentId', p.student_id,
        'studentName', st.full_name,
        'amountPesewas', p.amount_pesewas,
        'method', p.method,
        'status', p.status,
        'provider', coalesce(p.provider, ''),
        'providerRef', coalesce(p.provider_ref, ''),
        'failureReason', coalesce(p.failure_reason, ''),
        'createdAt', p.created_at,
        'verifiedAt', p.verified_at,
        'receiptNo', rc.receipt_no,
        'receiptId', rc.id,
        'isDuplicateReceipt', coalesce(rc.is_duplicate, false)
      ) order by p.created_at desc)
      from public.payments p
      join public.students st on st.school_id = p.school_id and st.id = p.student_id
      left join public.receipts rc on rc.payment_id = p.id and rc.school_id = p.school_id
      where app.is_guardian_of(p.school_id, p.student_id)
    ), '[]'::jsonb),
    'feeSchedules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', fs.id,
        'name', fs.name,
        'termName', tm.name,
        'totalPesewas', coalesce((select sum(fsi.amount_pesewas) from public.fee_structure_items fsi where fsi.structure_id = fs.id), 0),
        'dueOn', fs.due_on
      ) order by fs.created_at desc)
      from public.fee_structures fs
      join public.terms tm on tm.school_id = fs.school_id and tm.id = fs.term_id
      where fs.school_id = any(v_school_ids) and fs.status = 'active'
    ), '[]'::jsonb),
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sn.id,
        'schoolId', sn.school_id,
        'audience', sn.audience,
        'subject', coalesce(nullif(sn.subject, ''), nullif(sn.title, ''), 'School Notice'),
        'body', sn.body,
        'senderName', coalesce(pr.full_name, 'School Office'),
        'sentAt', sn.sent_at,
        'acknowledged', exists(select 1 from public.notice_acknowledgements na where na.notice_id = sn.id and na.user_id = v_uid)
      ) order by sn.sent_at desc)
      from public.school_notices sn
      left join public.profiles pr on pr.id = sn.created_by
      where sn.school_id = any(v_school_ids)
        and sn.audience in ('parents', 'all')
        and sn.status = 'sent'
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ev.id,
        'title', ev.title,
        'description', coalesce(ev.description, ''),
        'eventDate', ev.event_date,
        'eventType', ev.event_type
      ) order by ev.event_date asc)
      from public.school_events ev
      where ev.school_id = any(v_school_ids) and ev.event_date >= current_date - interval '14 days'
    ), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mi.id,
        'subject', coalesce(mi.subject, 'School Message'),
        'body', mi.body,
        'status', mi.status,
        'createdAt', mi.created_at,
        'replies', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', mr.id,
            'senderName', coalesce(rpr.full_name, 'School Staff'),
            'body', mr.body,
            'createdAt', mr.created_at
          ) order by mr.created_at asc)
          from public.message_replies mr
          left join public.profiles rpr on rpr.id = mr.sender_id
          where mr.message_id = mi.id
        ), '[]'::jsonb)
      ) order by mi.created_at desc)
      from public.message_inbox mi
      where mi.school_id = any(v_school_ids) and mi.sender_id = v_uid
    ), '[]'::jsonb),
    'meetingRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mr.id,
        'studentId', mr.student_id,
        'withRole', mr.with_role,
        'preferredDate', mr.preferred_date,
        'preferredTime', mr.preferred_time,
        'reason', mr.reason,
        'status', mr.status,
        'proposedSlot', coalesce(mr.proposed_slot, '')
      ) order by mr.created_at desc)
      from public.parent_meeting_requests mr
      where app.is_guardian_of(mr.school_id, mr.student_id)
    ), '[]'::jsonb),
    'consentForms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cf.id,
        'title', cf.title,
        'description', cf.description,
        'dueOn', cf.due_on,
        'signedStudents', coalesce((
          select jsonb_agg(cs.student_id)
          from public.parent_consent_signatures cs
          where cs.form_id = cf.id and cs.user_id = v_uid
        ), '[]'::jsonb)
      ) order by cf.created_at desc)
      from public.parent_consent_forms cf
      where cf.school_id = any(v_school_ids)
    ), '[]'::jsonb),
    'letterRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', lr.id,
        'studentId', lr.student_id,
        'letterType', lr.letter_type,
        'status', lr.status,
        'createdAt', lr.created_at
      ) order by lr.created_at desc)
      from public.letter_requests lr
      where app.is_guardian_of(lr.school_id, lr.student_id)
    ), '[]'::jsonb),
    'collectors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ca.id,
        'studentId', ca.student_id,
        'name', ca.name,
        'relationship', coalesce(ca.relationship, 'family'),
        'phone', coalesce(ca.phone, ''),
        'validFrom', ca.valid_from,
        'validTo', ca.valid_to,
        'status', coalesce(ca.status, 'approved')
      ) order by ca.created_at desc)
      from public.collector_authorizations ca
      where app.is_guardian_of(ca.school_id, ca.student_id)
    ), '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id,
        'type', n.type,
        'title', n.title,
        'body', n.body,
        'readAt', n.read_at,
        'createdAt', n.created_at
      ) order by n.created_at desc)
      from (
        select * from public.notifications where user_id = v_uid order by created_at desc limit 30
      ) n
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Guardian Actions & Mutations
-- ---------------------------------------------------------------------------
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

  return v_id;
end $$;

create or replace function public.parent_initiate_payment(
  p_school uuid,
  p_student_id uuid,
  p_amount_pesewas bigint,
  p_method text,
  p_network text,
  p_payer_phone text,
  p_idempotency_key text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text;
  v_existing public.payments%rowtype;
  v_pay_id uuid;
  v_ref text;
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian of student' using errcode = '42501';
  end if;
  if p_amount_pesewas <= 0 then
    raise exception 'payment amount must be positive' using errcode = '22023';
  end if;
  if p_method not in ('mobile_money', 'card', 'online') then
    raise exception 'unsupported payment method' using errcode = '22023';
  end if;

  -- Idempotency check prevents double-tap duplicate payment
  select * into v_existing from public.payments
  where school_id = p_school and idempotency_key = p_idempotency_key limit 1;
  if v_existing.id is not null then
    return jsonb_build_object(
      'paymentId', v_existing.id,
      'status', v_existing.status,
      'providerRef', v_existing.provider_ref,
      'duplicateBlocked', true
    );
  end if;

  select full_name into v_name from public.profiles where id = v_uid;
  v_ref := 'PAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.payments (
    school_id, student_id, payer_name, payer_phone, method, amount_pesewas,
    status, provider, provider_ref, idempotency_key, recorded_by
  ) values (
    p_school, p_student_id, coalesce(v_name, 'Parent'), trim(coalesce(p_payer_phone, '')),
    p_method, p_amount_pesewas, 'pending', coalesce(nullif(p_network, ''), 'paystack'), v_ref, p_idempotency_key, v_uid
  )
  returning id into v_pay_id;

  insert into public.notifications (school_id, user_id, type, title, body)
  values (p_school, v_uid, 'payment', 'Payment Pending Confirmation', 'Reference ' || v_ref || ' started. Pending verification by the school.');

  return jsonb_build_object(
    'paymentId', v_pay_id,
    'status', 'pending',
    'providerRef', v_ref,
    'duplicateBlocked', false
  );
end $$;

create or replace function public.parent_check_payment_status(
  p_school uuid,
  p_payment_id uuid
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_row public.payments%rowtype;
begin
  select * into v_row from public.payments where id = p_payment_id and school_id = p_school;
  if v_row.id is null or not app.is_guardian_of(p_school, v_row.student_id) then
    raise exception 'payment not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'paymentId', v_row.id,
    'status', v_row.status,
    'providerRef', v_row.provider_ref,
    'failureReason', coalesce(v_row.failure_reason, '')
  );
end $$;

create or replace function public.parent_verify_receipt_code(p_receipt_no text)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := (select auth.uid());
  v_res jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select jsonb_build_object(
    'valid', true,
    'receiptNo', rc.receipt_no,
    'issuedAt', rc.issued_at,
    'amountPesewas', p.amount_pesewas,
    'method', p.method,
    'studentName', st.full_name,
    'schoolName', sc.name
  ) into v_res
  from public.receipts rc
  join public.payments p on p.id = rc.payment_id and p.school_id = rc.school_id
  join public.students st on st.id = p.student_id and st.school_id = p.school_id
  join public.schools sc on sc.id = rc.school_id
  where upper(rc.receipt_no) = upper(trim(coalesce(p_receipt_no, '')))
    and app.is_guardian_of(p.school_id, p.student_id)
  limit 1;

  return coalesce(v_res, jsonb_build_object('valid', false));
end $$;

create or replace function public.parent_acknowledge_notice(p_school uuid, p_notice_id uuid)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.notice_acknowledgements (notice_id, user_id)
  values (p_notice_id, v_uid) on conflict do nothing;
  return true;
end $$;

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
begin
  if p_student_id is not null and not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian of student' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_body, ''))) < 2 then
    raise exception 'message body is required' using errcode = '22023';
  end if;

  insert into public.message_inbox (school_id, sender_type, sender_id, subject, body, status)
  values (p_school, 'parent', v_uid, coalesce(nullif(trim(p_subject), ''), 'Parent Inquiry'), trim(p_body), 'unread')
  returning id into v_id;

  return v_id;
end $$;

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
  v_id uuid;
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian' using errcode = '42501';
  end if;
  select g.id into v_gid from public.guardians g where g.school_id = p_school and g.user_id = v_uid limit 1;

  insert into public.parent_meeting_requests (school_id, student_id, guardian_id, with_role, preferred_date, preferred_time, reason)
  values (p_school, p_student_id, v_gid, p_with_role, p_preferred_date, coalesce(nullif(trim(p_preferred_time), ''), '09:00'), trim(p_reason))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.parent_sign_consent_form(
  p_school uuid,
  p_form_id uuid,
  p_student_id uuid,
  p_confirm_code text
) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := (select auth.uid());
begin
  if not app.is_guardian_of(p_school, p_student_id) then
    raise exception 'not verified guardian' using errcode = '42501';
  end if;
  insert into public.parent_consent_signatures (form_id, school_id, student_id, user_id, confirm_code)
  values (p_form_id, p_school, p_student_id, v_uid, trim(coalesce(p_confirm_code, 'PIN')))
  on conflict do nothing;
  return true;
end $$;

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
  return v_id;
end $$;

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
  insert into public.collector_authorizations (school_id, student_id, guardian_id, name, relationship, phone, valid_from, valid_to, status, created_by)
  values (p_school, p_student_id, v_gid, trim(p_name), trim(p_relationship), trim(p_phone), p_valid_from, p_valid_to, 'pending', v_uid)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.parent_update_preferences(p_preferences jsonb)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.guardian_preferences (
    user_id, language, low_data_mode, hide_amounts_when_locked, quiet_hours_start,
    quiet_hours_end, app_lock_enabled, inactivity_minutes, notify_prefs
  ) values (
    v_uid,
    coalesce(p_preferences ->> 'language', 'en'),
    coalesce((p_preferences ->> 'lowDataMode')::boolean, false),
    coalesce((p_preferences ->> 'hideAmountsWhenLocked')::boolean, true),
    coalesce(p_preferences ->> 'quietHoursStart', '21:00'),
    coalesce(p_preferences ->> 'quietHoursEnd', '06:00'),
    coalesce((p_preferences ->> 'appLockEnabled')::boolean, false),
    coalesce((p_preferences ->> 'inactivityMinutes')::int, 5),
    coalesce(p_preferences -> 'notifyPrefs', '{"absence":true,"late":true,"results":true,"fees_due":true,"payment_success":true,"notices":true,"messages":true}'::jsonb)
  )
  on conflict (user_id) do update set
    language = excluded.language,
    low_data_mode = excluded.low_data_mode,
    hide_amounts_when_locked = excluded.hide_amounts_when_locked,
    quiet_hours_start = excluded.quiet_hours_start,
    quiet_hours_end = excluded.quiet_hours_end,
    app_lock_enabled = excluded.app_lock_enabled,
    inactivity_minutes = excluded.inactivity_minutes,
    notify_prefs = excluded.notify_prefs,
    updated_at = now();
  return true;
end $$;

create or replace function public.parent_signout_device(p_device_id uuid default null)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  update public.parent_devices
  set revoked_at = now()
  where user_id = v_uid
    and revoked_at is null
    and (p_device_id is null or id = p_device_id);
  return true;
end $$;

grant execute on function public.parent_submit_unrecognized_inquiry(text, text, text, text) to anon, authenticated;
grant execute on function public.parent_workspace_feed(uuid) to authenticated;
grant execute on function public.parent_request_child_link(uuid, text, text, text, text) to authenticated;
grant execute on function public.parent_submit_absence_explanation(uuid, uuid, date, text, text) to authenticated;
grant execute on function public.parent_initiate_payment(uuid, uuid, bigint, text, text, text, text) to authenticated;
grant execute on function public.parent_check_payment_status(uuid, uuid) to authenticated;
grant execute on function public.parent_verify_receipt_code(text) to authenticated;
grant execute on function public.parent_acknowledge_notice(uuid, uuid) to authenticated;
grant execute on function public.parent_send_message(uuid, uuid, text, text) to authenticated;
grant execute on function public.parent_request_meeting(uuid, uuid, text, date, text, text) to authenticated;
grant execute on function public.parent_sign_consent_form(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.parent_request_letter(uuid, uuid, text, text) to authenticated;
grant execute on function public.parent_request_collector(uuid, uuid, text, text, text, date, date) to authenticated;
grant execute on function public.parent_update_preferences(jsonb) to authenticated;
grant execute on function public.parent_signout_device(uuid) to authenticated;

commit;
