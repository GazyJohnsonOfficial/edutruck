-- 0040: real per-student academic history for the admin student profile.
-- Replaces the fabricated subject/score table in StudentsView with marks
-- aggregated per term and subject, graded against the active scheme.

create or replace function public.admin_student_academics(
  p_school uuid,
  p_student uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_scheme uuid;
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'missing permission: students.view' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.students where id = p_student and school_id = p_school
  ) then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  -- Prefer a level-specific active scheme, else any active scheme.
  select gs.id into v_scheme
  from public.grading_schemes gs
  where gs.school_id = p_school and gs.is_active
  order by (gs.level_id is not null) desc, gs.created_at
  limit 1;

  return (
    with entered as (
      select
        t.id as term_id,
        t.name as term_name,
        t.starts_on,
        t.ends_on,
        (t.status = 'closed') as locked,
        sb.name as subject_name,
        a.id as assessment_id,
        a.name as assessment_name,
        a.created_at as assessment_created,
        m.score,
        a.max_score
      from public.marks m
      join public.mark_sheets ms on ms.id = m.sheet_id and ms.school_id = m.school_id
      join public.assessments a on a.id = m.assessment_id and a.school_id = m.school_id
      join public.terms t on t.id = ms.term_id and t.school_id = ms.school_id
      join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
      join public.subjects sb on sb.id = cs.subject_id and sb.school_id = cs.school_id
      where m.school_id = p_school
        and m.student_id = p_student
        and m.status = 'entered'
        and m.score is not null
        and cs.in_average
    ),
    subj as (
      select
        term_id,
        subject_name,
        round(avg(score / nullif(max_score, 0) * 100), 1) as average_pct,
        count(*)::int as assessment_count
      from entered
      group by term_id, subject_name
    ),
    subj_json as (
      select
        s.term_id,
        s.subject_name,
        s.average_pct,
        s.assessment_count,
        (select b.grade from public.grading_bands b
         where b.scheme_id = v_scheme
           and b.score_range @> round(s.average_pct, 2)
         limit 1) as grade,
        (select b.remark from public.grading_bands b
         where b.scheme_id = v_scheme
           and b.score_range @> round(s.average_pct, 2)
         limit 1) as remark,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', e.assessment_name,
            'scoreText', app.score_display(e.score),
            'maxText', app.score_display(e.max_score),
            'pct', round(e.score / nullif(e.max_score, 0) * 100, 1)
          ) order by e.assessment_created)
          from entered e
          where e.term_id = s.term_id and e.subject_name = s.subject_name
        ), '[]'::jsonb) as assessments
      from subj s
    ),
    term_json as (
      select
        e.term_id,
        min(e.term_name) as term_name,
        min(e.starts_on) as starts_on,
        bool_or(e.locked) as locked,
        round(avg(sj.average_pct), 1) as average_pct,
        coalesce((
          select rc.status
          from public.report_cards rc
          where rc.school_id = p_school
            and rc.student_id = p_student
            and rc.term_id = e.term_id
          order by rc.version desc
          limit 1
        ), '') as report_status,
        coalesce(jsonb_agg(jsonb_build_object(
          'subjectName', sj.subject_name,
          'averagePct', sj.average_pct,
          'assessmentCount', sj.assessment_count,
          'grade', sj.grade,
          'remark', sj.remark,
          'assessments', sj.assessments
        ) order by sj.subject_name), '[]'::jsonb) as subjects
      from entered e
      join subj_json sj on sj.term_id = e.term_id
      group by e.term_id
    )
    select jsonb_build_object(
      'terms', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', tj.term_id,
          'name', tj.term_name,
          'startsOn', tj.starts_on,
          'locked', tj.locked,
          'averagePct', tj.average_pct,
          'reportStatus', tj.report_status,
          'subjects', tj.subjects
        ) order by tj.starts_on)
        from term_json tj
      ), '[]'::jsonb)
    )
  );
end $$;

revoke execute on function public.admin_student_academics(uuid, uuid) from public, anon;
grant execute on function public.admin_student_academics(uuid, uuid) to authenticated;
