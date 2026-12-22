-- 0072_parent_full_parity.sql
-- Enriches parent_workspace_feed and adds missing Phase 4 & 5 Parent Mobile App RPCs:
-- 1. Fee Schedule item breakdown, bill dueOn dates, discount reasons, and feature visibility flags
-- 2. Official issued letter payload (reference_no + body_preview) for PDF viewing & sharing
-- 3. parent_confirm_meeting_slot + parent_report_wrong_detail + optional message attachment metadata

begin;

alter table public.message_inbox
  add column if not exists attachment_name text;

alter table public.collector_authorizations
  add column if not exists photo_note text;

-- Drop old 4-arg version before adding default-null 5th param p_attachment_name
drop function if exists public.parent_send_message(uuid, uuid, text, text);

create or replace function public.parent_send_message(
  p_school uuid,
  p_student_id uuid,
  p_subject text,
  p_body text,
  p_attachment_name text default null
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

  insert into public.message_inbox (school_id, sender_type, sender_id, student_id, subject, body, attachment_name, status)
  values (p_school, 'parent', v_uid, p_student_id, v_subj, trim(p_body), nullif(trim(coalesce(p_attachment_name, '')), ''), 'unread')
  returning id into v_id;

  if lower(v_subj) like '%accountant%' or lower(v_subj) like '%bill%' or lower(v_subj) like '%receipt%' or lower(v_subj) like '%payment%' then
    perform app.notify_school_roles(p_school, array['accountant', 'administrator'], 'message', 'Parent Billing Message', v_subj);
  else
    perform app.notify_school_roles(p_school, array['administrator'], 'message', 'New Parent Message', v_subj);
  end if;

  return v_id;
end $$;

create or replace function public.parent_confirm_meeting_slot(
  p_school uuid,
  p_meeting_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rec record;
begin
  select * into v_rec
  from public.parent_meeting_requests
  where id = p_meeting_id and school_id = p_school;

  if v_rec.id is null or not app.is_guardian_of(p_school, v_rec.student_id) then
    raise exception 'meeting request not found' using errcode = '42501';
  end if;

  update public.parent_meeting_requests
  set status = 'confirmed'
  where id = p_meeting_id;

  if v_rec.headteacher_request_id is not null then
    update public.headteacher_meeting_requests
    set status = 'scheduled'
    where id = v_rec.headteacher_request_id;
  end if;

  perform app.notify_school_roles(
    p_school,
    array['headteacher', 'administrator'],
    'meeting',
    'Parent Confirmed Meeting Slot',
    coalesce(v_rec.proposed_slot, v_rec.preferred_date::text || ' ' || v_rec.preferred_time)
  );

  return jsonb_build_object('confirmed', true, 'status', 'confirmed');
end $$;

create or replace function public.parent_report_wrong_detail(
  p_school uuid,
  p_student_id uuid,
  p_field text,
  p_detail text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_subj text := 'Record Correction Request: ' || coalesce(nullif(trim(p_field), ''), 'Student Detail');
begin
  return public.parent_send_message(p_school, p_student_id, v_subj, p_detail, null);
end $$;

-- Enrich parent_workspace_feed with full Phase 4 & 5 details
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
        'officeHours', coalesce(s.settings -> 'schoolProfile' ->> 'officeHours', 'Mon–Fri · 8:00 AM – 4:00 PM'),
        'showClassPosition', coalesce((s.settings -> 'parentApp' ->> 'showClassPosition')::boolean, true),
        'holdReportCardsForFees', coalesce((s.settings -> 'parentApp' ->> 'holdReportCardsForFees')::boolean, false),
        'enableAttendance', coalesce((s.settings -> 'parentApp' ->> 'enableAttendance')::boolean, true),
        'enableResults', coalesce((s.settings -> 'parentApp' ->> 'enableResults')::boolean, true),
        'enableFees', coalesce((s.settings -> 'parentApp' ->> 'enableFees')::boolean, true),
        'enableNotices', coalesce((s.settings -> 'parentApp' ->> 'enableNotices')::boolean, true),
        'enableMessages', coalesce((s.settings -> 'parentApp' ->> 'enableMessages')::boolean, true),
        'enableCalendar', coalesce((s.settings -> 'parentApp' ->> 'enableCalendar')::boolean, true),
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
        and ar.date >= current_date - interval '180 days'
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
        'dueOn', coalesce(fs.due_on::text, tm.ends_on::text, ''),
        'rawTotalPesewas', b.total_pesewas,
        'discountPesewas', coalesce((select sum(a.amount_pesewas) from public.adjustments a where a.bill_id = b.id and a.status = 'approved' and a.kind in ('discount','waiver')), 0),
        'discounts', coalesce((
          select jsonb_agg(jsonb_build_object('kind', a.kind, 'reason', a.reason, 'amountPesewas', a.amount_pesewas))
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
      left join public.fee_structures fs on fs.id = b.structure_id and fs.school_id = b.school_id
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
        'dueOn', fs.due_on,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', fi.name,
            'amountPesewas', fsi.amount_pesewas,
            'isOptional', fi.is_optional,
            'dueOn', fsi.due_on
          ) order by fi.name)
          from public.fee_structure_items fsi
          join public.fee_items fi on fi.id = fsi.fee_item_id and fi.school_id = fsi.school_id
          where fsi.structure_id = fs.id and fsi.school_id = fs.school_id
        ), '[]'::jsonb)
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
        'category', coalesce(nullif(sn.channel, ''), 'General'),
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
        'studentId', mi.student_id,
        'subject', coalesce(mi.subject, 'School Message'),
        'body', mi.body,
        'attachmentName', coalesce(mi.attachment_name, ''),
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
        'createdAt', lr.created_at,
        'referenceNo', coalesce(gl.reference_no, ''),
        'bodyPreview', coalesce(gl.body_preview, '')
      ) order by lr.created_at desc)
      from public.letter_requests lr
      left join public.generated_letters gl on gl.id = lr.generated_letter_id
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

commit;
