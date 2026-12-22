-- 0078_fix_classes_filter.sql
-- classes table uses archived_at is null (no status column).

begin;

create or replace function public.operations_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member(p_school) then raise exception 'not a school member' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'admissionNo', st.admission_no,
        'fullName', trim(concat_ws(' ', st.first_name, st.middle_name, st.last_name)),
        'className', coalesce((
          select cl.name from public.student_enrolments se join public.classes cl on cl.id = se.class_id
          where se.student_id = st.id and se.school_id = st.school_id and se.status = 'enrolled'
          order by se.created_at desc limit 1
        ), 'Unassigned')
      ) order by st.first_name, st.last_name)
      from public.students st where st.school_id = p_school and st.status = 'active'
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', cl.id, 'name', cl.name) order by cl.name)
      from public.classes cl where cl.school_id = p_school and cl.archived_at is null
    ), '[]'::jsonb),
    'collectors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ca.id, 'studentId', ca.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'name', ca.name, 'relationship', coalesce(ca.relationship, 'family'),
        'phone', coalesce(ca.phone, ''), 'photoNote', coalesce(ca.photo_note, ''),
        'validFrom', ca.valid_from, 'validTo', ca.valid_to, 'status', coalesce(ca.status, 'pending')
      ) order by ca.created_at desc)
      from public.collector_authorizations ca
      join public.students st on st.id = ca.student_id and st.school_id = ca.school_id
      where ca.school_id = p_school
    ), '[]'::jsonb),
    'pickupLogs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gp.id, 'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'collectorName', gp.collector_name, 'relationship', gp.relationship,
        'gateNote', coalesce(gp.gate_note, ''), 'verifiedBy', gp.verified_by_name, 'pickedUpAt', gp.picked_up_at
      ) order by gp.picked_up_at desc)
      from public.gate_pickup_logs gp
      join public.students st on st.id = gp.student_id and st.school_id = gp.school_id
      where gp.school_id = p_school
    ), '[]'::jsonb),
    'admissions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ad.id, 'childName', ad.child_name, 'dateOfBirth', ad.date_of_birth,
        'gender', ad.gender, 'targetClass', ad.target_class,
        'previousSchool', coalesce(ad.previous_school, ''), 'birthCertRef', coalesce(ad.birth_cert_ref, ''),
        'status', ad.status, 'createdAt', ad.created_at
      ) order by ad.created_at desc)
      from public.parent_admission_applications ad where ad.school_id = p_school
    ), '[]'::jsonb),
    'welfareCases', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', wc.id, 'studentId', wc.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'category', wc.category, 'severity', wc.severity, 'summary', wc.summary,
        'actionPlan', coalesce(wc.action_plan, ''), 'status', wc.status, 'createdAt', wc.created_at
      ) order by wc.created_at desc)
      from public.welfare_cases wc
      join public.students st on st.id = wc.student_id and st.school_id = wc.school_id
      where wc.school_id = p_school
    ), '[]'::jsonb),
    'healthVisits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', hv.id, 'studentId', hv.student_id,
        'studentName', trim(concat_ws(' ', st.first_name, st.last_name)),
        'complaint', hv.complaint, 'allergyFlag', coalesce(hv.allergy_flag, ''),
        'treatmentNote', hv.treatment_note, 'guardianNotified', hv.guardian_notified, 'visitedAt', hv.visited_at
      ) order by hv.visited_at desc)
      from public.health_visits hv
      join public.students st on st.id = hv.student_id and st.school_id = hv.school_id
      where hv.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.analytics_workspace_feed(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member(p_school) then raise exception 'not a school member' using errcode = '42501'; end if;
  return jsonb_build_object(
    'financialSummary', jsonb_build_object(
      'billedPesewas', coalesce((select sum(total_pesewas) from public.bills where school_id = p_school and status = 'issued'), 0),
      'collectedPesewas', coalesce((select sum(amount_pesewas) from public.payments where school_id = p_school and status = 'verified'), 0),
      'budgetAllocatedPesewas', coalesce((select sum(allocated_pesewas) from public.department_budgets where school_id = p_school), 0),
      'poCommittedPesewas', coalesce((select sum(total_pesewas) from public.purchase_orders where school_id = p_school and status in ('approved','received','paid')), 0),
      'storeRevenuePesewas', coalesce((select sum(total_pesewas) from public.store_sales where school_id = p_school and status = 'completed'), 0)
    ),
    'attendanceTrend', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', d,
        'present', pres,
        'total', tot,
        'ratePct', case when tot = 0 then 0 else round((pres::numeric / tot) * 100, 1) end
      ) order by d asc)
      from (
        select ar.date as d,
               count(*) filter (where ar.status in ('present','late')) as pres,
               count(*) as tot
        from public.attendance_records ar
        where ar.school_id = p_school and ar.date >= current_date - interval '14 days'
        group by ar.date
      ) q
    ), '[]'::jsonb),
    'classPerformance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'className', cl.name,
        'avgScore', coalesce(round(avg(tr.average), 2), 0),
        'studentCount', count(distinct tr.student_id)
      ) order by cl.name)
      from public.classes cl
      left join public.student_enrolments se on se.class_id = cl.id and se.school_id = cl.school_id and se.status = 'enrolled'
      left join public.term_results tr on tr.student_id = se.student_id and tr.school_id = se.school_id and tr.superseded_at is null
      where cl.school_id = p_school and cl.archived_at is null
      group by cl.id, cl.name
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'admissionNo', st.admission_no, 'fullName', trim(concat_ws(' ', st.first_name, st.last_name))) order by st.first_name)
      from public.students st where st.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

commit;
