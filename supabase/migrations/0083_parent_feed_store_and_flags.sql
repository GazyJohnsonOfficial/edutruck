-- 0083_parent_feed_store_and_flags.sql
-- Connects Storekeeper visibility, Platform Admin school status/modules/flags & global pause banner directly to parent_workspace_feed
-- and enforces school active/trial status on parent orders.

begin;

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
    'platformControls', (
      select jsonb_build_object(
        'globalPaused', coalesce(global_paused, false),
        'pauseMessage', coalesce(pause_message, ''),
        'minSupportedVersion', coalesce(min_supported_version, '1.0.0'),
        'latestVersion', coalesce(latest_version, '1.2.0')
      ) from public.platform_app_controls where id = 1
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
        'shortCode', coalesce(s.short_code, upper(left(s.slug, 6))),
        'schoolStatus', s.status,
        'brandColor', coalesce(s.brand_color, '#0F766E'),
        'paused', coalesce((s.settings -> 'parentApp' ->> 'paused')::boolean, false),
        'pauseBanner', coalesce(s.settings -> 'parentApp' ->> 'pauseBanner', ''),
        'phone', coalesce(s.settings -> 'schoolProfile' ->> 'phone', s.phone, ''),
        'email', coalesce(s.settings -> 'schoolProfile' ->> 'email', s.email, ''),
        'address', coalesce(s.settings -> 'schoolProfile' ->> 'address', s.address, ''),
        'officeHours', coalesce(s.settings -> 'schoolProfile' ->> 'officeHours', 'Mon–Fri · 8:00 AM – 4:00 PM'),
        'showClassPosition', coalesce((s.settings -> 'parentApp' ->> 'showClassPosition')::boolean, true),
        'holdReportCardsForFees', coalesce((s.settings -> 'parentApp' ->> 'holdReportCardsForFees')::boolean, false),
        'enableAttendance', coalesce((s.settings -> 'parentApp' ->> 'enableAttendance')::boolean, true) and coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'academics'), true),
        'enableResults', coalesce((s.settings -> 'parentApp' ->> 'enableResults')::boolean, true) and coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'academics'), true),
        'enableFees', coalesce((s.settings -> 'parentApp' ->> 'enableFees')::boolean, true) and coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'finance'), true),
        'enableNotices', coalesce((s.settings -> 'parentApp' ->> 'enableNotices')::boolean, true),
        'enableMessages', coalesce((s.settings -> 'parentApp' ->> 'enableMessages')::boolean, true),
        'enableCalendar', coalesce((s.settings -> 'parentApp' ->> 'enableCalendar')::boolean, true),
        'enableStore', coalesce((s.settings -> 'parentApp' ->> 'enableStore')::boolean, true) and coalesce((select enabled from public.feature_flags ff where ff.school_id = s.id and ff.key = 'store'), true),
        'enableGate', coalesce((s.settings -> 'parentApp' ->> 'enableGate')::boolean, true),
        'currentTerm', coalesce(
          (select t.name from public.terms t where t.school_id = s.id and t.status = 'open' order by t.starts_on desc limit 1),
          (select t.name from public.terms t where t.school_id = s.id order by t.starts_on desc limit 1),
          ''
        )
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
          'fullName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
          'status', st.status,
          'gender', coalesce(st.gender, ''),
          'house', coalesce(st.house, ''),
          'photoUrl', coalesce(st.photo_path, ''),
          'relationship', sg.relationship,
          'isPrimaryGuardian', sg.is_primary,
          'isFeePayer', sg.is_fee_payer,
          'classId', cl.id,
          'className', coalesce(cl.name, 'Unassigned'),
          'classTeacherName', coalesce((
            select pr.full_name
            from public.teaching_assignments ta
            join public.school_memberships sm on sm.id = ta.membership_id
            join public.profiles pr on pr.id = sm.user_id
            where ta.school_id = cl.school_id and ta.class_id = cl.id and ta.is_class_teacher = true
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
        left join lateral (
          select se.class_id
          from public.student_enrolments se
          where se.school_id = st.school_id and se.student_id = st.id and se.status = 'enrolled'
          order by se.created_at desc
          limit 1
        ) cur_enr on true
        left join public.classes cl on cl.school_id = st.school_id and cl.id = cur_enr.class_id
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
          'studentName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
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
          tm.next_term_begins_on::text,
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
        'studentName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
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
        'studentName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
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
        'category', coalesce(sn.channels[1], sn.audience, 'General'),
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
        and coalesce(sn.status, 'sent') = 'sent'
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
        'photoNote', coalesce(ca.photo_note, ''),
        'status', coalesce(ca.status, 'approved')
      ) order by ca.created_at desc)
      from public.collector_authorizations ca
      where app.is_guardian_of(ca.school_id, ca.student_id)
    ), '[]'::jsonb),
    'pickupHistory', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gp.id,
        'studentId', gp.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
        'collectorName', gp.collector_name,
        'relationship', gp.relationship,
        'gateNote', coalesce(gp.gate_note, ''),
        'verifiedBy', gp.verified_by_name,
        'pickedUpAt', gp.picked_up_at
      ) order by gp.picked_up_at desc)
      from public.gate_pickup_logs gp
      join public.students st on st.school_id = gp.school_id and st.id = gp.student_id
      where app.is_guardian_of(gp.school_id, gp.student_id)
    ), '[]'::jsonb),
    'storeProducts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sp.id,
        'schoolId', sp.school_id,
        'sku', sp.sku,
        'name', sp.name,
        'category', sp.category,
        'pricePesewas', sp.price_pesewas,
        'stockQty', sp.stock_qty,
        'unit', sp.unit,
        'variantLabel', coalesce(sp.variant_label, '')
      ) order by sp.category, sp.name)
      from public.store_products sp
      where sp.school_id = any(v_school_ids) and sp.active = true and sp.visibility = 'all'
    ), '[]'::jsonb),
    'storeOrders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'schoolId', o.school_id,
        'studentId', o.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
        'orderNo', o.order_no,
        'paymentMode', o.payment_mode,
        'status', o.status,
        'totalPesewas', o.total_pesewas,
        'note', coalesce(o.note, ''),
        'createdAt', o.created_at,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'productName', oi.product_name,
            'qty', oi.qty,
            'unitPricePesewas', oi.unit_price_pesewas,
            'lineTotalPesewas', oi.line_total_pesewas
          ))
          from public.parent_store_order_items oi
          where oi.order_id = o.id
        ), '[]'::jsonb)
      ) order by o.created_at desc)
      from public.parent_store_orders o
      join public.students st on st.school_id = o.school_id and st.id = o.student_id
      where app.is_guardian_of(o.school_id, o.student_id)
    ), '[]'::jsonb),
    'polls', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pl.id,
        'schoolId', pl.school_id,
        'question', pl.question,
        'description', coalesce(pl.description, ''),
        'options', pl.options,
        'closesOn', pl.closes_on,
        'status', pl.status,
        'myVote', (
          select pv.selected_option from public.parent_poll_votes pv
          where pv.poll_id = pl.id and pv.user_id = v_uid limit 1
        )
      ) order by pl.created_at desc)
      from public.parent_polls pl
      where pl.school_id = any(v_school_ids)
    ), '[]'::jsonb),
    'admissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ad.id,
        'schoolId', ad.school_id,
        'childName', ad.child_name,
        'dateOfBirth', ad.date_of_birth,
        'gender', ad.gender,
        'targetClass', ad.target_class,
        'status', ad.status,
        'createdAt', ad.created_at
      ) order by ad.created_at desc)
      from public.parent_admission_applications ad
      where ad.guardian_user_id = v_uid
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
