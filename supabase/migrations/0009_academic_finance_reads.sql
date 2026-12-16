-- 0009_academic_finance_reads.sql
-- Deeper read models for the executive portal: per-class performance,
-- subject trends, term-on-term academic trends, daily collections,
-- attendance outliers, arrears by class and payment-method mix.
-- All read-only and permission-gated; RLS remains the enforcement layer.

-- ---------------------------------------------------------------------------
-- Per-class performance for the current term (Academic Overview table).
-- ---------------------------------------------------------------------------
create or replace function public.class_performance(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.academic')
     and not app.has_permission(p_school, 'results.view') then
    raise exception 'missing permission: dashboard.academic' using errcode = '42501';
  end if;

  with cur as (
    select y.id as year_id
    from academic_years y where y.school_id = p_school and y.is_current limit 1
  ),
  cur_term as (
    select t.id as term_id, t.ordinal
    from terms t join academic_years y
      on y.school_id = t.school_id and y.id = t.academic_year_id
    where t.school_id = p_school and y.is_current
    order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
             t.ordinal desc limit 1
  ),
  prev_term as (
    select t.id as term_id
    from terms t
    where t.school_id = p_school
      and t.academic_year_id = (select year_id from cur)
      and t.ordinal < (select ordinal from cur_term)
    order by t.ordinal desc limit 1
  ),
  enrolled as (
    select e.class_id, count(*) as n
    from student_enrolments e, cur
    where e.school_id = p_school and e.academic_year_id = cur.year_id
      and e.status = 'enrolled'
    group by e.class_id
  ),
  means as (
    select tr.class_id,
           avg(tr.average) filter (where tr.term_id = (select term_id from cur_term)) as mean_now,
           avg(tr.average) filter (where tr.term_id = (select term_id from prev_term)) as mean_prev
    from term_results tr
    where tr.school_id = p_school and tr.superseded_at is null
    group by tr.class_id
  ),
  att as (
    select e.class_id,
           round(100.0 * count(*) filter (where ar.status in ('present','late'))
                 / nullif(count(*),0), 1) as rate
    from attendance_records ar
    join student_enrolments e on e.school_id = ar.school_id
      and e.student_id = ar.student_id and e.academic_year_id = (select year_id from cur)
      and e.status = 'enrolled'
    where ar.school_id = p_school
      and ar.date >= (select starts_on from terms where id = (select term_id from cur_term))
      and ar.date <= (select ends_on from terms where id = (select term_id from cur_term))
    group by e.class_id
  ),
  sheets as (
    select cs.class_id, subj.name as subject,
           max(ms.status) as sheet_status,
           count(ms.id) as sheets
    from class_subjects cs
    join subjects subj on subj.school_id = cs.school_id and subj.id = cs.subject_id
    left join mark_sheets ms on ms.school_id = cs.school_id
      and ms.class_subject_id = cs.id and ms.term_id = (select term_id from cur_term)
    where cs.school_id = p_school
      and cs.academic_year_id = (select year_id from cur)
    group by cs.class_id, subj.name
  ),
  missing as (
    select class_id, jsonb_agg(subject order by subject) as subjects
    from sheets
    where sheet_status is null or sheet_status in ('draft','returned')
    group by class_id
  ),
  pub as (
    select e.class_id,
           count(*) filter (where rc.status = 'published') as published,
           count(distinct e.student_id) as total
    from cur
    join student_enrolments e on e.academic_year_id = cur.year_id
    left join report_cards rc on rc.school_id = e.school_id
      and rc.student_id = e.student_id and rc.term_id = (select term_id from cur_term)
      and rc.status = 'published'
    where e.school_id = p_school and e.status = 'enrolled'
    group by e.class_id
  ),
  arrears as (
    select e.class_id, coalesce(sum(greatest(v.billed_pesewas - v.paid_pesewas, 0)),0) as amt
    from student_bill_balance v
    join student_enrolments e on e.school_id = v.school_id
      and e.student_id = v.student_id and e.academic_year_id = (select year_id from cur)
      and e.status = 'enrolled'
    where v.school_id = p_school
    group by e.class_id
  )
  select coalesce(jsonb_agg(row_to_json(r)::jsonb
      order by r.mean_score desc nulls last, r.class_name), '[]'::jsonb)
  into v
  from (
    select o.*,
           rank() over (order by o.mean_score desc nulls last) as rank
    from (
    select
      c.name || case when c.stream <> '' then ' — ' || c.stream else '' end as class_name,
      coalesce((
        select p.full_name
        from teaching_assignments ta
        join school_memberships m on m.school_id = ta.school_id and m.id = ta.membership_id
        join profiles p on p.id = m.user_id
        where ta.school_id = c.school_id and ta.class_id = c.id
          and ta.is_class_teacher and ta.academic_year_id = (select year_id from cur)
        limit 1
      ), 'Unassigned') as grade_lead,
      coalesce(en.n, 0) as students,
      coalesce(round(mn.mean_now::numeric, 1), 0) as mean_score,
      coalesce(round(mn.mean_prev::numeric, 1), 0) as prev_term_score,
      round(coalesce(att.rate, 0), 1) as attendance_rate,
      coalesce(ar.amt, 0) as arrears_amount_pesewas,
      coalesce(mg.subjects, '[]'::jsonb) as missing_subjects,
      case
        when coalesce(pub.total,0) > 0 and pub.published >= pub.total then 'Published'
        when mg.class_id is not null then 'Missing Marks'
        else 'Ready for Release'
      end as report_status
    from classes c
    left join enrolled en on en.class_id = c.id
    left join means mn on mn.class_id = c.id
    left join att on att.class_id = c.id
    left join missing mg on mg.class_id = c.id
    left join pub on pub.class_id = c.id
    left join arrears ar on ar.class_id = c.id
    where c.school_id = p_school
    ) o
  ) r;

  return v;
end $$;

revoke execute on function public.class_performance(uuid) from public, anon;
grant execute on function public.class_performance(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Subject performance: term average, prior-term average, pass rate.
-- ---------------------------------------------------------------------------
create or replace function public.subject_performance(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.academic')
     and not app.has_permission(p_school, 'results.view') then
    raise exception 'missing permission: dashboard.academic' using errcode = '42501';
  end if;

  with cur as (
    select y.id as year_id from academic_years y
    where y.school_id = p_school and y.is_current limit 1
  ),
  cur_term as (
    select t.id as term_id, t.ordinal from terms t
    join academic_years y on y.school_id = t.school_id and y.id = t.academic_year_id
    where t.school_id = p_school and y.is_current
    order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
             t.ordinal desc limit 1
  ),
  prev_term as (
    select t.id as term_id from terms t
    where t.school_id = p_school
      and t.academic_year_id = (select year_id from cur)
      and t.ordinal < (select ordinal from cur_term)
    order by t.ordinal desc limit 1
  )
  select coalesce(jsonb_agg(row_to_json(o)::jsonb order by o.term_avg desc nulls last), '[]'::jsonb)
  into v
  from (
    select s.name as subject,
           ''::text as department,
           round(avg(sr.final_score) filter (where sr.term_id = (select term_id from cur_term))::numeric, 1) as term_avg,
           round(avg(sr.final_score) filter (where sr.term_id = (select term_id from prev_term))::numeric, 1) as prev_avg,
           round(100.0 * count(*) filter (
             where sr.term_id = (select term_id from cur_term) and sr.final_score >= 50
           ) / nullif(count(*) filter (where sr.term_id = (select term_id from cur_term) and sr.final_score is not null),0), 1) as pass_rate
    from subjects s
    left join subject_results sr on sr.school_id = s.school_id
      and sr.class_subject_id in (
        select cs.id from class_subjects cs
        where cs.school_id = s.school_id and cs.subject_id = s.id)
      and sr.superseded_at is null
    where s.school_id = p_school and s.in_average
    group by s.name
  ) o;

  return v;
end $$;

revoke execute on function public.subject_performance(uuid) from public, anon;
grant execute on function public.subject_performance(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Term-on-term trends: school mean, pass rate, attendance per term.
-- ---------------------------------------------------------------------------
create or replace function public.academic_trends(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.academic')
     and not app.has_permission(p_school, 'results.view') then
    raise exception 'missing permission: dashboard.academic' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_to_json(o)::jsonb order by o.starts_on), '[]'::jsonb)
  into v
  from (
    select t.name || ' ' || y.name as term_label,
           t.starts_on,
           round(avg(tr.average)::numeric, 1) as school_mean,
           round(100.0 * count(*) filter (where tr.average >= 50)
                 / nullif(count(*) filter (where tr.average is not null),0), 1) as pass_rate,
           round(100.0 * count(*) filter (where ar.status in ('present','late'))
                 / nullif(count(*),0), 1) as attendance_rate
    from terms t
    join academic_years y on y.school_id = t.school_id and y.id = t.academic_year_id
    left join term_results tr on tr.school_id = t.school_id
      and tr.term_id = t.id and tr.superseded_at is null
    left join attendance_records ar on ar.school_id = t.school_id
      and ar.date between t.starts_on and t.ends_on
    where t.school_id = p_school
    group by t.id, t.name, y.name, t.starts_on
    order by t.starts_on desc
    limit 8
  ) o;

  -- return chronological order for charting
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.starts_on), '[]'::jsonb)
  into v
  from (select * from jsonb_to_recordset(v) as x(
      term_label text, starts_on date, school_mean numeric,
      pass_rate numeric, attendance_rate numeric)) x;

  return v;
end $$;

revoke execute on function public.academic_trends(uuid) from public, anon;
grant execute on function public.academic_trends(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Daily verified collections for the KPI drill-down (last N days).
-- ---------------------------------------------------------------------------
create or replace function public.daily_collections(p_school uuid, p_days int default 7)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'finance.reports') then
    raise exception 'missing permission: dashboard.finance' using errcode = '42501';
  end if;

  with days as (
    select generate_series(
      current_date - (least(greatest(coalesce(p_days,7),1),62) - 1),
      current_date, interval '1 day'
    )::date as d
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'date', to_char(d.d, 'YYYY-MM-DD'),
      'label', to_char(d.d, 'Dy'),
      'collected_pesewas', coalesce(c.v, 0),
      'payment_count', coalesce(c.n, 0)
    ) order by d.d), '[]'::jsonb)
  into v
  from days d
  left join (
    select verified_at::date as d, sum(amount_pesewas) as v, count(*) as n
    from payments
    where school_id = p_school and status = 'verified' and verified_at is not null
    group by 1
  ) c on c.d = d.d;

  return v;
end $$;

revoke execute on function public.daily_collections(uuid, int) from public, anon;
grant execute on function public.daily_collections(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------
-- Today's attendance rate per class (outliers vs the 95% benchmark).
-- ---------------------------------------------------------------------------
create or replace function public.attendance_outliers(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'attendance.view')
     and not app.has_permission(p_school, 'dashboard.academic') then
    raise exception 'missing permission: attendance.view' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_to_json(o)::jsonb order by o.rate asc), '[]'::jsonb)
  into v
  from (
    select c.name || case when c.stream <> '' then ' — ' || c.stream else '' end as class_name,
           count(*) as total,
           count(*) filter (where ar.status in ('present','late')) as attended,
           round(100.0 * count(*) filter (where ar.status in ('present','late'))
                 / nullif(count(*),0), 1) as rate
    from attendance_records ar
    join student_enrolments e on e.school_id = ar.school_id
      and e.student_id = ar.student_id and e.status = 'enrolled'
    join classes c on c.school_id = e.school_id and c.id = e.class_id
    where ar.school_id = p_school and ar.date = current_date
    group by c.id, c.name, c.stream
  ) o;

  return v;
end $$;

revoke execute on function public.attendance_outliers(uuid) from public, anon;
grant execute on function public.attendance_outliers(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Outstanding balances per class (aged arrears view).
-- ---------------------------------------------------------------------------
create or replace function public.arrears_by_class(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'finance.reports')
     and not app.has_permission(p_school, 'statements.view') then
    raise exception 'missing permission' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_to_json(o)::jsonb order by o.arrears_pesewas desc), '[]'::jsonb)
  into v
  from (
    select c.name || case when c.stream <> '' then ' — ' || c.stream else '' end as class_name,
           sum(greatest(v.billed_pesewas - v.paid_pesewas, 0)) as arrears_pesewas
    from student_bill_balance v
    join student_enrolments e on e.school_id = v.school_id
      and e.student_id = v.student_id and e.status = 'enrolled'
    join classes c on c.school_id = e.school_id and c.id = e.class_id
    where v.school_id = p_school
    group by c.id, c.name, c.stream
    having sum(greatest(v.billed_pesewas - v.paid_pesewas, 0)) > 0
  ) o;

  return v;
end $$;

revoke execute on function public.arrears_by_class(uuid) from public, anon;
grant execute on function public.arrears_by_class(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Verified payment mix by method.
-- ---------------------------------------------------------------------------
create or replace function public.payment_method_mix(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'finance.reports') then
    raise exception 'missing permission: dashboard.finance' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'method', s.method,
      'total_pesewas', s.total,
      'share_pct', s.share_pct
    ) order by s.total desc), '[]'::jsonb)
  into v
  from (
    select m.method, m.total,
           round(100.0 * m.total / nullif(sum(m.total) over (), 0), 1) as share_pct
    from (
      select method, sum(amount_pesewas) as total
      from payments
      where school_id = p_school and status = 'verified'
      group by method
    ) m
  ) s;

  return v;
end $$;

revoke execute on function public.payment_method_mix(uuid) from public, anon;
grant execute on function public.payment_method_mix(uuid) to authenticated;
