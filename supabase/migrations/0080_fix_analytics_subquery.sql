-- 0080_fix_analytics_subquery.sql
-- Un-nest jsonb_agg(avg(...)) via inner grouped subquery in analytics_workspace_feed.

begin;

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
        'className', cp.class_name,
        'avgScore', cp.avg_score,
        'studentCount', cp.student_count
      ) order by cp.class_name)
      from (
        select cl.name as class_name,
               coalesce(round(avg(tr.average), 2), 0) as avg_score,
               count(distinct tr.student_id) as student_count
        from public.classes cl
        left join public.student_enrolments se on se.class_id = cl.id and se.school_id = cl.school_id and se.status = 'enrolled'
        left join public.term_results tr on tr.student_id = se.student_id and tr.school_id = se.school_id and tr.superseded_at is null
        where cl.school_id = p_school and cl.archived = false
        group by cl.id, cl.name
      ) cp
    ), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'admissionNo', st.admission_no, 'fullName', trim(concat_ws(' ', st.first_name, st.last_name))) order by st.first_name)
      from public.students st where st.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

commit;
