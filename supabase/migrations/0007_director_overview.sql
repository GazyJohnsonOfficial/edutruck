-- 0007_director_overview.sql
-- Read models for the executive portal: school KPIs, the unified approvals
-- queue, audit feed, finance collection series and academic overview.
-- Every function is permission-gated and read-only; writes still go through
-- the workflow RPCs from earlier migrations.

-- ---------------------------------------------------------------------------
-- Executive KPIs (one round-trip for the dashboard cards)
-- ---------------------------------------------------------------------------
create or replace function public.director_kpis(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'missing permission: dashboard.leadership' using errcode = '42501';
  end if;

  with cur as (
    select y.id as year_id, t.id as term_id, t.name as term_name, y.name as year_name
    from academic_years y
    left join terms t on t.school_id = y.school_id and t.academic_year_id = y.id
    where y.school_id = p_school and y.is_current
    order by (t.starts_on <= current_date and t.ends_on >= current_date) desc nulls last,
             t.ordinal desc nulls last
    limit 1
  ),
  finance as (
    select
      coalesce((select sum(total_pesewas) from bills b
        where b.school_id = p_school and b.status = 'issued'), 0) as billed,
      coalesce((select sum(pa.amount_pesewas) from payment_allocations pa
        join payments p on p.school_id = pa.school_id and p.id = pa.payment_id
        where pa.school_id = p_school and p.status = 'verified'), 0) as collected
  ),
  appr as (
    select
      (select count(*) from adjustments a where a.school_id = p_school and a.status = 'pending')
    + (select count(*) from refunds r where r.school_id = p_school and r.status = 'pending')
    + (select count(*) from payments p where p.school_id = p_school and p.status = 'pending')
    + (select count(*) from mark_corrections mc where mc.school_id = p_school and mc.status = 'pending')
    + (select count(*) from mark_sheets ms where ms.school_id = p_school and ms.status = 'submitted') as n
  ),
  att as (
    select
      count(*) filter (where status in ('present','late')) as attended,
      count(*) as total
    from attendance_records
    where school_id = p_school and date = current_date
  )
  select jsonb_build_object(
    'students_active', (select count(*) from students s
      where s.school_id = p_school and s.status = 'active' and s.deleted_at is null),
    'enrolments_current', (select count(*) from student_enrolments e, cur
      where e.school_id = p_school and e.academic_year_id = cur.year_id),
    'classes_count', (select count(*) from classes c where c.school_id = p_school),
    'staff_count', (select count(distinct m.user_id) from school_memberships m
      where m.school_id = p_school and m.status = 'active'),
    'academic_year', (select year_name from cur),
    'current_term', (select term_name from cur),
    'fees_billed_pesewas', (select billed from finance),
    'fees_collected_pesewas', (select collected from finance),
    'fees_arrears_pesewas', greatest((select billed from finance) - (select collected from finance), 0),
    'pending_approvals', (select n from appr),
    'pending_marks_sheets', (select count(*) from mark_sheets ms
      where ms.school_id = p_school and ms.status = 'submitted'),
    'attendance_rate_today', case when (select total from att) > 0
      then round((select attended from att)::numeric / (select total from att) * 100, 1)
      else null end,
    'audit_events_24h', (select count(*) from audit_log al
      where al.school_id = p_school and al.at > now() - interval '24 hours')
  ) into v;

  return v;
end $$;

revoke execute on function public.director_kpis(uuid) from public, anon;
grant execute on function public.director_kpis(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Unified approvals queue. Each branch only appears when the caller holds the
-- matching approve permission, so the queue can never leak items a user
-- could not act on anyway.
-- ---------------------------------------------------------------------------
create or replace function public.approvals_queue(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  with items as (
    select * from (
      select a.id, 'Discount / adjustment'::text as category,
             'Adjustment (' || a.kind || ') on bill ' || b.bill_no as title,
             a.amount_pesewas, a.created_at, 'discounts.approve'::text as permission,
             'adjustments'::text as ref_kind, a.id as ref_id,
             p.full_name as requested_by_name
      from adjustments a
      join bills b on b.school_id = a.school_id and b.id = a.bill_id
      left join profiles p on p.id = a.requested_by
      where a.school_id = p_school and a.status = 'pending'
        and app.has_permission(p_school, 'discounts.approve')

      union all
      select r.id, 'Refund',
             'Refund of ' || r.amount_pesewas || ' pesewas — ' || coalesce(r.reason, 'payment refund'),
             r.amount_pesewas, r.created_at, 'refunds.approve',
             'refunds', r.id, p.full_name
      from refunds r
      left join profiles p on p.id = r.requested_by
      where r.school_id = p_school and r.status = 'pending'
        and app.has_permission(p_school, 'refunds.approve')

      union all
      select p.id, 'Payment verification',
             'Payment to verify — ' || p.method || ' ' || p.amount_pesewas || ' pesewas',
             p.amount_pesewas, p.created_at, 'payments.verify',
             'payments', p.id, coalesce(p.payer_name, pr.full_name)
      from payments p
      left join profiles pr on pr.id = p.recorded_by
      where p.school_id = p_school and p.status = 'pending'
        and app.has_permission(p_school, 'payments.verify')

      union all
      select mc.id, 'Mark correction',
             'Mark correction — ' || coalesce(mc.reason, 'score change request'),
             null::bigint, mc.created_at, 'marks.correction.approve',
             'mark_corrections', mc.id, p.full_name
      from mark_corrections mc
      left join profiles p on p.id = mc.requested_by
      where mc.school_id = p_school and mc.status = 'pending'
        and app.has_permission(p_school, 'marks.correction.approve')

      union all
      select ms.id, 'Marks review',
             'Mark sheet submitted — ' || c.name || ' · ' || subj.name,
             null::bigint, ms.submitted_at, 'marks.review',
             'mark_sheets', ms.id, p.full_name
      from mark_sheets ms
      join class_subjects cs on cs.school_id = ms.school_id and cs.id = ms.class_subject_id
      join subjects subj on subj.school_id = cs.school_id and subj.id = cs.subject_id
      join classes c on c.school_id = cs.school_id and c.id = cs.class_id
      left join profiles p on p.id = ms.submitted_by
      where ms.school_id = p_school and ms.status = 'submitted'
        and app.has_permission(p_school, 'marks.review')
    ) u
  )
  select coalesce(jsonb_agg(row_to_json(items)::jsonb order by items.created_at desc), '[]'::jsonb)
  into v
  from (select * from items order by created_at desc limit 50) items;

  return v;
end $$;

revoke execute on function public.approvals_queue(uuid) from public, anon;
grant execute on function public.approvals_queue(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Audit feed for the Governance → Audit view. Sensitive rows only surface to
-- callers holding audit.view; the feed itself is already permission-filtered.
-- ---------------------------------------------------------------------------
create or replace function public.audit_feed(
  p_school uuid,
  p_limit int default 50,
  p_table text default null,
  p_search text default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'audit.view') then
    raise exception 'missing permission: audit.view' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_to_json(f)::jsonb order by f.at desc), '[]'::jsonb)
  into v
  from (
    select al.id, al.at, al.action, al.table_name, al.record_id,
           al.old_data, al.new_data, al.reason, al.meta,
           p.full_name as actor_name
    from audit_log al
    left join profiles p on p.id = al.actor_id
    where al.school_id = p_school
      and (p_table is null or al.table_name = p_table)
      and (p_search is null or p_search = ''
           or al.action ilike '%' || p_search || '%'
           or coalesce(p.full_name, '') ilike '%' || p_search || '%'
           or coalesce(al.record_id, '') ilike '%' || p_search || '%')
    order by al.at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 500)
  ) f;

  return v;
end $$;

revoke execute on function public.audit_feed(uuid, int, text, text) from public, anon;
grant execute on function public.audit_feed(uuid, int, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Finance series: billed vs collected per month for the last N months.
-- ---------------------------------------------------------------------------
create or replace function public.finance_series(p_school uuid, p_months int default 12)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.finance')
     and not app.has_permission(p_school, 'finance.reports') then
    raise exception 'missing permission: dashboard.finance' using errcode = '42501';
  end if;

  with months as (
    select generate_series(
      date_trunc('month', now()) - (least(greatest(coalesce(p_months, 12), 1), 36) - 1) * interval '1 month',
      date_trunc('month', now()),
      interval '1 month'
    )::date as m
  ),
  billed as (
    select date_trunc('month', issued_at)::date as m, sum(total_pesewas) as v
    from bills where school_id = p_school and status = 'issued'
    group by 1
  ),
  collected as (
    select date_trunc('month', p.verified_at)::date as m, sum(pa.amount_pesewas) as v
    from payment_allocations pa
    join payments p on p.school_id = pa.school_id and p.id = pa.payment_id
    where pa.school_id = p_school and p.status = 'verified'
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'month', to_char(m.m, 'Mon YYYY'),
      'billed_pesewas', coalesce(b.v, 0),
      'collected_pesewas', coalesce(c.v, 0)
    ) order by m.m), '[]'::jsonb)
  into v
  from months m
  left join billed b on b.m = m.m
  left join collected c on c.m = m.m;

  return v;
end $$;

revoke execute on function public.finance_series(uuid, int) from public, anon;
grant execute on function public.finance_series(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------
-- Academic overview: per-class enrolment, mark-sheet progress and published
-- report cards for the current term.
-- ---------------------------------------------------------------------------
create or replace function public.academic_overview(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.academic')
     and not app.has_permission(p_school, 'results.view') then
    raise exception 'missing permission: dashboard.academic' using errcode = '42501';
  end if;

  with cur as (
    select y.id as year_id
    from academic_years y
    where y.school_id = p_school and y.is_current
    limit 1
  ),
  cur_term as (
    select t.id as term_id
    from terms t
    join academic_years y on y.school_id = t.school_id and y.id = t.academic_year_id
    where t.school_id = p_school and y.is_current
    order by (t.starts_on <= current_date and t.ends_on >= current_date) desc,
             t.ordinal desc
    limit 1
  )
  select coalesce(jsonb_agg(row_to_json(o)::jsonb order by o.class_name), '[]'::jsonb)
  into v
  from (
    select c.name as class_name,
           c.stream,
           (select count(*) from student_enrolments e, cur
             where e.school_id = c.school_id and e.class_id = c.id
               and e.academic_year_id = cur.year_id and e.status = 'enrolled') as enrolment,
           (select count(*) from class_subjects cs
             where cs.school_id = c.school_id and cs.class_id = c.id
               and cs.academic_year_id = (select year_id from cur)) as subjects,
           (select count(*) from mark_sheets ms
             join class_subjects cs on cs.school_id = ms.school_id and cs.id = ms.class_subject_id
             where ms.school_id = c.school_id and cs.class_id = c.id
               and ms.term_id = (select term_id from cur_term)
               and ms.status in ('submitted','approved')) as sheets_done,
           (select count(*) from mark_sheets ms
             join class_subjects cs on cs.school_id = ms.school_id and cs.id = ms.class_subject_id
             where ms.school_id = c.school_id and cs.class_id = c.id
               and ms.term_id = (select term_id from cur_term)) as sheets_total,
           (select count(*) from report_cards rc
             where rc.school_id = c.school_id
               and rc.term_id = (select term_id from cur_term)
               and rc.status = 'published'
               and rc.student_id in (
                 select e.student_id from student_enrolments e, cur
                 where e.school_id = c.school_id and e.class_id = c.id
                   and e.academic_year_id = cur.year_id and e.status = 'enrolled')) as report_cards_published
    from classes c
    where c.school_id = p_school
  ) o;

  return v;
end $$;

revoke execute on function public.academic_overview(uuid) from public, anon;
grant execute on function public.academic_overview(uuid) to authenticated;
