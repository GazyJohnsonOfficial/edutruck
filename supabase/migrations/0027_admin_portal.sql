-- 0027_admin_portal.sql
--
-- Admin portal integration:
--   1. Helpers referenced by 0023 but never defined (app.current_membership_id, app.audit)
--   2. Schema fixes for columns referenced by earlier RPCs but never created
--   3. Composite feed RPCs returning the view-model shapes the admin portal needs
--   4. Mutation RPCs for portal actions that had no backend equivalent

-- ============================================================================
-- 1. HELPERS
-- ============================================================================

create or replace function app.current_membership_id(p_school uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id from public.school_memberships m
  where m.school_id = p_school and m.user_id = (select auth.uid()) and m.status = 'active'
  limit 1;
$$;
revoke execute on function app.current_membership_id(uuid) from public, anon;
grant execute on function app.current_membership_id(uuid) to authenticated, service_role;

-- app.audit(action, table, record, detail-jsonb) wrapper used across 0023 RPCs
create or replace function app.audit(
  p_school uuid,
  p_action text,
  p_table text,
  p_record text,
  p_detail jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.audit_event(p_school, p_action, p_table, p_record, null, p_detail);
end $$;
revoke execute on function app.audit(uuid, text, text, text, jsonb) from public, anon;
grant execute on function app.audit(uuid, text, text, text, jsonb) to authenticated, service_role;

-- ============================================================================
-- 2. SCHEMA FIXES
-- ============================================================================

-- school_settings.settings jsonb store read by the 0023 settings RPCs
alter table public.school_settings
  add column if not exists settings jsonb not null default '{}'::jsonb;

-- profile fields referenced by admin_update_school_profile
alter table public.schools
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists motto text;

-- guardians.status referenced by admin_block_parent_phone
alter table public.guardians
  add column if not exists status text not null default 'active';

-- extra student profile fields used by the portal UI
alter table public.students
  add column if not exists preferred_name text,
  add column if not exists house text,
  add column if not exists nationality text,
  add column if not exists intake_year text;

-- document metadata used by the portal UI
alter table public.student_documents
  add column if not exists expires_on date,
  add column if not exists visibility text not null default 'staff';

-- collector authorization fields used by the portal UI
alter table public.collector_authorizations
  add column if not exists active boolean not null default true,
  add column if not exists relationship text;

-- notice fields used by admin_compose_notice / portal UI
alter table public.school_notices
  add column if not exists title text,
  add column if not exists audience_ids uuid[],
  add column if not exists channels text[] not null default array['inapp']::text[],
  add column if not exists scheduled_at timestamptz,
  add column if not exists status text not null default 'sent';

-- event audience used by the portal UI
alter table public.school_events
  add column if not exists audience text not null default 'all';

-- internal note on inbox items used by the portal UI
alter table public.message_inbox
  add column if not exists internal_note text;

-- guardian follow-up flag for absence patterns
create unique index if not exists student_guardians_unique_link
  on public.student_guardians (school_id, student_id, guardian_id);

create table if not exists public.absence_followups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  followed_up boolean not null default false,
  last_contacted timestamptz,
  created_at timestamptz not null default now(),
  unique (school_id, student_id)
);
alter table public.absence_followups enable row level security;
drop policy if exists absence_followups_all on public.absence_followups;
create policy absence_followups_all on public.absence_followups for all to authenticated
  using (app.has_permission(school_id, 'students.view'))
  with check (app.has_permission(school_id, 'students.view'));

-- ============================================================================
-- 3. FEED RPCs
-- ============================================================================

-- Current academic year / term helpers reused by feeds
create or replace function app.current_year_id(p_school uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select y.id from public.academic_years y
  where y.school_id = p_school and y.is_current limit 1;
$$;

create or replace function app.current_term_id(p_school uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select (ss.settings #>> '{academic,current_term_id}')::uuid
     from public.school_settings ss where ss.school_id = p_school),
    (select t.id from public.terms t
     where t.school_id = p_school and t.starts_on <= current_date and t.ends_on >= current_date
     order by t.starts_on desc limit 1),
    (select t.id from public.terms t
     join public.academic_years y on y.id = t.academic_year_id and y.school_id = t.school_id
     where t.school_id = p_school and y.is_current
     order by t.ordinal desc limit 1)
  );
$$;
revoke execute on function app.current_year_id(uuid) from public, anon;
revoke execute on function app.current_term_id(uuid) from public, anon;
grant execute on function app.current_year_id(uuid) to authenticated, service_role;
grant execute on function app.current_term_id(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Students feed: students + classes + guardians + link queue + collectors
-- ---------------------------------------------------------------------------
drop function if exists public.admin_students_feed(uuid);
create or replace function public.admin_students_feed(
  p_school uuid,
  p_search text default null
)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year uuid := app.current_year_id(p_school);
  v_term uuid := app.current_term_id(p_school);
  v_term_start date;
  v_term_end date;
  v_year_start date;
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  select t.starts_on, t.ends_on into v_term_start, v_term_end
  from public.terms t where t.id = v_term;
  select y.starts_on into v_year_start from public.academic_years y where y.id = v_year;

  return jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(row_to_json(d) order by d."lastName", d."firstName")
      from (
        select
          s.id,
          s.admission_no as "admissionNo",
          s.first_name as "firstName",
          s.middle_name as "middleName",
          s.last_name as "lastName",
          s.preferred_name as "preferredName",
          s.house,
          s.nationality,
          s.intake_year as "intakeYear",
          s.gender,
          s.dob,
          s.photo_path as "photoUrl",
          s.status,
          s.enrolled_on as "admissionDate",
          s.previous_school as "previousSchool",
          s.address,
          se.class_id as "classId",
          coalesce(c.name, 'Unassigned') as "className",
          coalesce(c.stream, '-') as "stream",
          (s.enrolled_on is not null and v_year_start is not null and s.enrolled_on >= v_year_start) as "newIntake",
          coalesce(sb.balance_pesewas, 0) <= 0 as "feeCleared",
          round(coalesce(sb.billed_pesewas, 0) / 100.0, 2) as "feeBilled",
          round(coalesce(sb.paid_pesewas, 0) / 100.0, 2) as "feePaid",
          coalesce(att.present_days, 0) as "presentDays",
          coalesce(att.late_days, 0) as "lateDays",
          coalesce(att.absent_days, 0) as "absentDays",
          coalesce(att.attendance_rate, 0) as "attendanceRate",
          round(coalesce(tr.average, 0)::numeric, 2) as "termAverage",
          tr.class_rank as "classRank",
          tr.class_size as "classSize",
          (
            select coalesce(jsonb_agg(jsonb_build_object(
              'guardianId', g.id,
              'name', g.full_name,
              'relationship', sg.relationship,
              'phone', g.phone_e164,
              'verified', sg.verification_status = 'verified',
              'mayCollect', sg.can_pickup,
              'receivesAlerts', sg.is_primary,
              'primaryContact', sg.is_primary
            ) order by sg.is_primary desc, g.full_name), '[]'::jsonb)
            from public.student_guardians sg
            join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
            where sg.student_id = s.id and sg.school_id = p_school
          ) as "guardians",
          (
            select coalesce(jsonb_agg(jsonb_build_object(
              'id', d.id,
              'title', d.doc_type,
              'type', d.doc_type,
              'uploadedAt', d.created_at,
              'expiryDate', d.expires_on,
              'visibility', d.visibility
            ) order by d.created_at desc), '[]'::jsonb)
            from public.student_documents d
            where d.student_id = s.id and d.school_id = p_school
          ) as "documents",
          (
            select coalesce(jsonb_agg(jsonb_build_object(
              'id', n.id,
              'author', coalesce(pr.full_name, 'Staff'),
              'date', n.created_at,
              'visibility', n.visibility,
              'content', n.note
            ) order by n.created_at desc), '[]'::jsonb)
            from public.student_notes n
            left join public.profiles pr on pr.id = n.created_by
            where n.student_id = s.id and n.school_id = p_school
          ) as "notes",
          (
            select coalesce(jsonb_agg(jsonb_build_object(
              'id', h.id,
              'date', h.created_at,
              'actor', coalesce(pr.full_name, 'System'),
              'action', 'Status: ' || coalesce(h.from_status, '-') || ' -> ' || h.to_status,
              'detail', coalesce(h.reason, '')
            ) order by h.created_at desc), '[]'::jsonb)
            from public.student_status_history h
            left join public.profiles pr on pr.id = h.changed_by
            where h.student_id = s.id and h.school_id = p_school
          ) as "history"
        from public.students s
        left join lateral (
          select se2.class_id
          from public.student_enrolments se2
          where se2.student_id = s.id and se2.school_id = s.school_id and se2.status = 'enrolled'
          order by (v_year is not null and se2.academic_year_id = v_year) desc, se2.created_at desc
          limit 1
        ) se on true
        left join public.classes c on c.id = se.class_id and c.school_id = s.school_id
        left join public.student_balance sb
          on sb.student_id = s.id and sb.school_id = s.school_id
        left join lateral (
          select
            count(*) filter (where ar.status = 'present') as present_days,
            count(*) filter (where ar.status = 'late') as late_days,
            count(*) filter (where ar.status in ('absent', 'excused')) as absent_days,
            round(100.0 * count(*) filter (where ar.status in ('present', 'late'))
              / nullif(count(*), 0), 1) as attendance_rate
          from public.attendance_records ar
          where ar.student_id = s.id and ar.school_id = p_school
            and (v_term_start is null or ar.date >= v_term_start)
            and (v_term_end is null or ar.date <= v_term_end)
        ) att on true
        left join lateral (
          select
            tr2.average,
            tr2.class_rank,
            (select count(*)::int from public.term_results tr3
             where tr3.school_id = p_school and tr3.term_id = tr2.term_id and tr3.class_id = tr2.class_id
               and tr3.superseded_at is null) as class_size
          from public.term_results tr2
          where tr2.school_id = p_school and tr2.student_id = s.id
            and tr2.term_id = v_term and tr2.superseded_at is null
          limit 1
        ) tr on true
        where s.school_id = p_school
          and s.deleted_at is null
          and (p_search is null or p_search = ''
               or s.first_name ilike '%' || p_search || '%'
               or s.last_name ilike '%' || p_search || '%'
               or s.admission_no ilike '%' || p_search || '%'
               or coalesce(s.preferred_name, '') ilike '%' || p_search || '%')
        order by s.last_name, s.first_name
        limit 1000
      ) d
    ), '[]'::jsonb),

    'classes', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          c.id,
          c.name,
          l.name as "level",
          c.stream,
          c.capacity,
          (select count(*)::int from public.student_enrolments e
           where e.class_id = c.id and e.school_id = p_school and e.status = 'enrolled'
             and (v_year is null or e.academic_year_id = v_year)) as "enrolled",
          (select pr.full_name
           from public.teaching_assignments ta
           join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
           join public.profiles pr on pr.id = m.user_id
           where ta.class_id = c.id and ta.school_id = p_school and ta.is_class_teacher
           limit 1) as "classTeacher",
          '' as "room",
          exists (select 1 from public.attendance_records ar
                  where ar.class_id = c.id and ar.school_id = p_school and ar.date = current_date) as "registerMarkedToday"
        from public.classes c
        join public.levels l on l.id = c.level_id and l.school_id = c.school_id
        where c.school_id = p_school
        order by l.ordinal, c.name, c.stream
      ) d
    ), '[]'::jsonb),

    'guardians', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          g.id,
          g.full_name as "name",
          g.phone_e164 as "phone",
          g.email::text as "email",
          case
            when g.status = 'blocked' then 'Blocked'
            when g.user_id is null then 'Not Set Up'
            when m.status = 'invited' then 'Invited'
            else 'Active'
          end as "appStatus",
          coalesce((
            select jsonb_agg(s.first_name || ' ' || s.last_name order by s.first_name)
            from public.student_guardians sg
            join public.students s on s.id = sg.student_id and s.school_id = sg.school_id
            where sg.guardian_id = g.id and sg.school_id = p_school
          ), '[]'::jsonb) as "childrenNames",
          case when g.status = 'blocked' then 'Number blocked by administrator' else null end as "contactIssue"
        from public.guardians g
        left join public.school_memberships m on m.school_id = g.school_id and m.user_id = g.user_id
        where g.school_id = p_school
        order by g.full_name
      ) d
    ), '[]'::jsonb),

    'link_queue', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          sg.id,
          g.full_name as "guardianName",
          g.phone_e164 as "guardianPhone",
          (s.first_name || ' ' || s.last_name) as "requestedStudent",
          s.admission_no as "admissionNo",
          sg.relationship,
          sg.created_at as "submittedDate",
          null::text as "suppliedDob",
          s.dob as "actualDob",
          case sg.verification_status
            when 'verified' then 'Approved'
            when 'revoked' then 'Rejected'
            else 'Pending'
          end as "status",
          sg.verification_method as "reason"
        from public.student_guardians sg
        join public.guardians g on g.id = sg.guardian_id and g.school_id = sg.school_id
        join public.students s on s.id = sg.student_id and s.school_id = sg.school_id
        where sg.school_id = p_school
        order by case sg.verification_status when 'pending' then 0 else 1 end, sg.created_at desc
      ) d
    ), '[]'::jsonb),

    'collectors', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          ca.id,
          (st.first_name || ' ' || st.last_name) as "studentName",
          ca.name as "collectorName",
          coalesce(ca.relationship, 'Authorized') as "relationship",
          ca.phone,
          ca.valid_from as "validFrom",
          ca.valid_to as "validTo",
          upper(left(ca.name, 1) || coalesce(left(g.full_name, 1), '')) as "photoInitials",
          ca.active
        from public.collector_authorizations ca
        join public.students st on st.id = ca.student_id and st.school_id = ca.school_id
        left join public.guardians g on g.id = ca.guardian_id and g.school_id = ca.school_id
        where ca.school_id = p_school
        order by st.last_name, ca.name
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Academics feed: calendar, subjects, assessments, marks, attendance, closing
-- ---------------------------------------------------------------------------
create or replace function public.admin_academics_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year uuid := app.current_year_id(p_school);
  v_term uuid := app.current_term_id(p_school);
  v_term_start date;
  v_term_end date;
  v_settings jsonb;
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  select t.starts_on, t.ends_on into v_term_start, v_term_end
  from public.terms t where t.id = v_term;
  select coalesce(ss.settings, '{}'::jsonb) into v_settings
  from public.school_settings ss where ss.school_id = p_school;

  return jsonb_build_object(
    'academic_years', coalesce((
      select jsonb_agg(row_to_json(d) order by d."startDate" desc)
      from (
        select
          y.id,
          y.name as "year",
          y.starts_on as "startDate",
          y.ends_on as "endDate",
          y.is_current as "isCurrent",
          not exists (
            select 1 from public.terms t
            where t.academic_year_id = y.id and t.school_id = p_school and t.status = 'open'
          ) as "locked"
        from public.academic_years y
        where y.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'terms', coalesce((
      select jsonb_agg(row_to_json(d) order by d."startDate")
      from (
        select
          t.id,
          y.name as "year",
          t.name,
          t.starts_on as "startDate",
          t.ends_on as "endDate",
          (t.id = v_term) as "isCurrent",
          (t.status = 'closed') as "locked"
        from public.terms t
        join public.academic_years y on y.id = t.academic_year_id and y.school_id = t.school_id
        where t.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'subjects', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          cs.id,
          s.code,
          s.name,
          case when s.is_compulsory then 'Core' else 'Elective' end as "type",
          c.name as "className",
          coalesce((
            select pr.full_name
            from public.teaching_assignments ta
            join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
            join public.profiles pr on pr.id = m.user_id
            where ta.class_id = cs.class_id and ta.subject_id = cs.subject_id
              and ta.school_id = p_school and ta.academic_year_id = v_year
            limit 1
          ), 'Unassigned') as "teacher",
          greatest(1, round(coalesce(cs.weight, 1) * 100))::int as "weighting"
        from public.class_subjects cs
        join public.subjects s on s.id = cs.subject_id and s.school_id = cs.school_id
        join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
        where cs.school_id = p_school
          and (v_year is null or cs.academic_year_id = v_year)
        order by c.name, s.name
      ) d
    ), '[]'::jsonb),

    'assessments', coalesce((
      select jsonb_agg(row_to_json(d) order by d."dueDate")
      from (
        select
          a.id,
          at2.name || coalesce(' — ' || c.name, '') as "name",
          a.max_score as "maxScore",
          round(coalesce(a.weight, 0) * 100) as "weight",
          a.created_at as "dueDate"
        from public.assessments a
        left join public.assessment_types at2 on at2.id = a.type_id and at2.school_id = a.school_id
        left join public.class_subjects cs on cs.id = a.class_subject_id and cs.school_id = a.school_id
        left join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
        where a.school_id = p_school and a.term_id = v_term
        union all
        select
          at2.id,
          at2.name,
          null::numeric as "maxScore",
          null::numeric as "weight",
          at2.created_at as "dueDate"
        from public.assessment_types at2
        where at2.school_id = p_school
          and not exists (select 1 from public.assessments a2 where a2.type_id = at2.id and a2.school_id = p_school)
      ) d
    ), '[]'::jsonb),

    'grading_bands', coalesce((
      select jsonb_agg(row_to_json(d) order by d."grade")
      from (
        select
          gb.id,
          gb.score_range::text as "scoreRange",
          gb.grade,
          gb.remark
        from public.grading_bands gb
        join public.grading_schemes gs on gs.id = gb.scheme_id and gs.school_id = gb.school_id
        where gb.school_id = p_school and gs.is_active
      ) d
    ), '[]'::jsonb),

    'remark_templates', coalesce(v_settings #> '{academic,remark_templates}', '[]'::jsonb),

    'marks_submissions', coalesce((
      select jsonb_agg(row_to_json(d) order by d."className", d."subject")
      from (
        select
          ms.id,
          c.name as "className",
          s.name as "subject",
          coalesce(teacher_name.full_name, entered_name.full_name, 'Unassigned') as "teacher",
          coalesce(entered_name.full_name, 'Unknown') as "enteredBy",
          coalesce(reviewed_name.full_name, '') as "reviewedBy",
          case ms.status
            when 'draft' then 'Draft'
            when 'submitted' then 'Submitted'
            when 'returned' then 'Returned'
            when 'approved' then 'Approved'
            else 'Draft'
          end as "status",
          ms.submitted_at as "submittedAt",
          ms.reviewed_at as "reviewedAt",
          ms.review_comment as "reviewComment",
          (select count(*)::int from public.marks m
           where m.sheet_id = ms.id and m.school_id = p_school and m.status = 'entered') as "studentsScored",
          (select count(*)::int from public.student_enrolments e
           where e.class_id = c.id and e.school_id = p_school and e.status = 'enrolled'
             and (v_year is null or e.academic_year_id = v_year)) as "totalStudents",
          (
            select count(*)::int from public.marks m
            where m.sheet_id = ms.id and m.school_id = p_school and m.status <> 'entered'
          ) as "exemptCount",
          (
            select coalesce(jsonb_agg(jsonb_build_object(
              'studentName', st.first_name || ' ' || st.last_name,
              'state', case m.status
                when 'absent_unapproved' then 'Absent'
                else 'Exempt' end
            )), '[]'::jsonb)
            from public.marks m
            join public.students st on st.id = m.student_id and st.school_id = m.school_id
            where m.sheet_id = ms.id and m.school_id = p_school and m.status <> 'entered'
          ) as "absentExemptStudents",
          (
            select round(avg(m.score / nullif(a.max_score, 0) * 100), 1)
            from public.marks m
            join public.assessments a on a.id = m.assessment_id and a.school_id = m.school_id
            where m.sheet_id = ms.id and m.school_id = p_school and m.status = 'entered'
          ) as "averageScore",
          (
            select round(avg(m.score / nullif(a.max_score, 0) * 100), 1)
            from public.marks m
            join public.assessments a on a.id = m.assessment_id and a.school_id = m.school_id
            join public.mark_sheets ms2 on ms2.id = m.sheet_id and ms2.school_id = m.school_id
            join public.terms t2 on t2.id = ms2.term_id and t2.school_id = ms2.school_id
            where m.school_id = p_school and m.status = 'entered'
              and ms2.class_subject_id = ms.class_subject_id
              and t2.starts_on = (
                select max(t3.starts_on) from public.terms t3
                where t3.school_id = p_school
                  and t3.starts_on < (select t4.starts_on from public.terms t4 where t4.id = ms.term_id)
              )
          ) as "lastTermAvg",
          '[]'::jsonb as "outliers",
          coalesce((
            with mk as (
              select
                m.student_id,
                m.score,
                row_number() over (partition by m.student_id order by a.created_at) as rn,
                sum(m.score) over (partition by m.student_id) as total_score
              from public.marks m
              join public.assessments a on a.id = m.assessment_id and a.school_id = m.school_id
              where m.sheet_id = ms.id and m.school_id = p_school and m.status = 'entered'
            ),
            per_student as (
              select
                mk.student_id,
                max(case when mk.rn = 1 then mk.score end) as class_work,
                max(case when mk.rn = 2 then mk.score end) as test_score,
                max(case when mk.rn = 3 then mk.score end) as exam_score,
                max(mk.total_score) as total_score
              from mk
              group by mk.student_id
            )
            select jsonb_agg(jsonb_build_object(
              'studentName', st.first_name || ' ' || st.last_name,
              'classWork', coalesce(ps.class_work, 0),
              'test', coalesce(ps.test_score, 0),
              'exam', coalesce(ps.exam_score, 0),
              'total', coalesce(ps.total_score, 0)
            ))
            from per_student ps
            join public.students st on st.id = ps.student_id and st.school_id = p_school
          ), '[]'::jsonb) as "scores"
        from public.mark_sheets ms
        join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
        join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
        join public.subjects s on s.id = cs.subject_id and s.school_id = cs.school_id
        left join public.profiles entered_name on entered_name.id = ms.submitted_by
        left join public.profiles reviewed_name on reviewed_name.id = ms.reviewed_by
        left join lateral (
          select pr.full_name
          from public.teaching_assignments ta
          join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
          join public.profiles pr on pr.id = m.user_id
          where ta.class_id = cs.class_id and ta.subject_id = cs.subject_id
            and ta.school_id = p_school and ta.academic_year_id = v_year
          limit 1
        ) teacher_name on true
        where ms.school_id = p_school and ms.term_id = v_term
      ) d
    ), '[]'::jsonb),

    'corrections', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          cr.id,
          (st.first_name || ' ' || st.last_name) as "studentName",
          c.name as "className",
          s.name as "subject",
          coalesce(req.full_name, 'Staff') as "teacher",
          coalesce(at2.name, 'Assessment') as "assessment",
          cr.old_score as "beforeScore",
          cr.new_score as "afterScore",
          cr.reason,
          case cr.status when 'approved' then 'Approved' when 'rejected' then 'Rejected' else 'Pending' end as "status"
        from public.correction_requests cr
        left join public.students st on st.id = cr.student_id and st.school_id = cr.school_id
        left join public.subjects s on s.id = cr.subject_id and s.school_id = cr.school_id
        left join public.class_subjects cs on cs.id = (
          select cs2.id from public.class_subjects cs2
          where cs2.school_id = p_school and cs2.subject_id = cr.subject_id limit 1
        )
        left join public.classes c on c.id = cs.class_id and c.school_id = cs.school_id
        left join public.assessments a on a.id = cr.assessment_id and a.school_id = cr.school_id
        left join public.assessment_types at2 on at2.id = a.type_id and at2.school_id = a.school_id
        left join public.profiles req on req.id = cr.requested_by
        where cr.school_id = p_school
        union all
        select
          ac.id,
          (st.first_name || ' ' || st.last_name) as "studentName",
          c.name as "className",
          'Attendance' as "subject",
          coalesce(req.full_name, 'Staff') as "teacher",
          'Attendance Register' as "assessment",
          null::numeric as "beforeScore",
          null::numeric as "afterScore",
          ac.reason,
          case ac.status when 'approved' then 'Approved' when 'rejected' then 'Rejected' else 'Pending' end as "status"
        from public.attendance_corrections ac
        left join public.students st on st.id = ac.student_id and st.school_id = ac.school_id
        left join public.classes c on c.id = (
          select ar.class_id from public.attendance_records ar where ar.id = ac.attendance_record_id limit 1
        )
        left join public.profiles req on req.id = ac.requested_by
        where ac.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'registers', coalesce((
      select jsonb_agg(row_to_json(d) order by d."className")
      from (
        select
          'reg-' || c.id as id,
          c.name as "className",
          coalesce(teacher_name.full_name, 'Unassigned') as "teacher",
          coalesce(cnt.present, 0) as "present",
          coalesce(cnt.late, 0) as "late",
          coalesce(cnt.absent, 0) as "absent",
          coalesce(to_char(cnt.marked_at, 'HH12:MI AM'), 'Not submitted') as "markedAt",
          case when coalesce(cnt.total, 0) > 0 then 'Marked' else 'Pending' end as "status"
        from public.classes c
        left join lateral (
          select pr.full_name
          from public.teaching_assignments ta
          join public.school_memberships m on m.id = ta.membership_id and m.school_id = ta.school_id
          join public.profiles pr on pr.id = m.user_id
          where ta.class_id = c.id and ta.school_id = p_school and ta.is_class_teacher
          limit 1
        ) teacher_name on true
        left join lateral (
          select
            count(*) filter (where ar.status = 'present') as present,
            count(*) filter (where ar.status = 'late') as late,
            count(*) filter (where ar.status in ('absent', 'excused')) as absent,
            count(*) as total,
            max(ar.created_at) as marked_at
          from public.attendance_records ar
          where ar.class_id = c.id and ar.school_id = p_school and ar.date = current_date
        ) cnt on true
        where c.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'attendance_corrections', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          ac.id,
          (st.first_name || ' ' || st.last_name) as "studentName",
          c.name as "className",
          coalesce(ar.date::text, '') as "date",
          coalesce(ac.old_status, 'absent') as "fromState",
          coalesce(ac.new_status, 'present') as "toState",
          coalesce(req.full_name, 'Staff') as "requestedBy",
          ac.reason,
          case ac.status when 'approved' then 'Approved' when 'rejected' then 'Rejected' else 'Pending' end as "status"
        from public.attendance_corrections ac
        left join public.students st on st.id = ac.student_id and st.school_id = ac.school_id
        left join public.attendance_records ar on ar.id = ac.attendance_record_id
        left join public.classes c on c.id = ar.class_id and c.school_id = ac.school_id
        left join public.profiles req on req.id = ac.requested_by
        where ac.school_id = p_school
        order by ac.created_at desc
      ) d
    ), '[]'::jsonb),

    'absence_follow_ups', coalesce((
      with ranked as (
        select
          ar.student_id,
          ar.status,
          row_number() over (partition by ar.student_id order by ar.date desc) as rn
        from public.attendance_records ar
        where ar.school_id = p_school and ar.date < current_date
      ),
      bounds as (
        select
          student_id,
          min(rn) filter (where status <> 'absent') as ok_rn,
          count(*) as total_records
        from ranked
        group by student_id
      )
      select jsonb_agg(row_to_json(d))
      from (
        select
          'af-' || b.student_id as id,
          b.student_id as "studentId",
          (st.first_name || ' ' || st.last_name) as "studentName",
          coalesce(c.name, 'Unassigned') as "className",
          (coalesce(b.ok_rn, b.total_records + 1) - 1) as "consecutiveDays",
          'Consecutive absences this term' as "pattern",
          coalesce(af.followed_up, false) as "followedUp",
          af.last_contacted as "lastContacted"
        from bounds b
        join public.students st on st.id = b.student_id and st.school_id = p_school
        left join lateral (
          select se2.class_id from public.student_enrolments se2
          where se2.student_id = st.id and se2.school_id = p_school and se2.status = 'enrolled'
          order by (v_year is not null and se2.academic_year_id = v_year) desc, se2.created_at desc
          limit 1
        ) se on true
        left join public.classes c on c.id = se.class_id and c.school_id = p_school
        left join public.absence_followups af on af.student_id = st.id and af.school_id = p_school
        where (coalesce(b.ok_rn, b.total_records + 1) - 1) >= 3
        order by "consecutiveDays" desc
      ) d
    ), '[]'::jsonb),

    'published_classes', coalesce((
      select jsonb_agg(distinct c.name)
      from public.report_cards rc
      join public.terms t on t.id = rc.term_id and t.school_id = rc.school_id
      join public.student_enrolments se on se.student_id = rc.student_id and se.school_id = rc.school_id and se.status = 'enrolled'
      join public.classes c on c.id = se.class_id and c.school_id = rc.school_id
      where rc.school_id = p_school and rc.term_id = v_term and rc.status = 'published'
    ), '[]'::jsonb),

    'term_closing', coalesce((
      select jsonb_agg(row_to_json(d) order by d."label")
      from (
        select
          tci.id::text as id,
          initcap(replace(tci.item_type, '_', ' ')) as "label",
          tci.item_type <> 'optional_notice' as "required",
          case tci.status when 'completed' then 'Done' when 'waived' then 'Waived' else 'Not Done' end as "status",
          coalesce(tci.waiver_reason, '') as "detail",
          tci.waiver_reason as "waiveReason"
        from public.term_closing_items tci
        where tci.school_id = p_school and tci.term_id = v_term
        union all
        select
          'auto-' || gen_random_uuid()::text as id,
          'All marks approved' as "label",
          true as "required",
          case when not exists (
            select 1 from public.mark_sheets ms
            where ms.school_id = p_school and ms.term_id = v_term and ms.status in ('draft', 'submitted', 'returned')
          ) then 'Done' else 'Not Done' end as "status",
          '' as "detail",
          null::text as "waiveReason"
        where not exists (select 1 from public.term_closing_items tci where tci.school_id = p_school and tci.term_id = v_term)
      ) d
    ), '[]'::jsonb),

    'fee_requests', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date" desc)
      from (
        select
          acr.id,
          acr.details as "title",
          coalesce(pr.full_name, 'Staff') as "requestedBy",
          acr.created_at as "date",
          case acr.status when 'approved' then 'Implemented' when 'rejected' then 'Sent to Accountant' else 'Under Review' end as "status",
          coalesce(acr.resolution_note, '') as "note"
        from public.admin_change_requests acr
        left join public.profiles pr on pr.id = acr.requested_by
        where acr.school_id = p_school and acr.area = 'fee'
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- People feed: staff, users, roles, role requests, sessions, audit
-- ---------------------------------------------------------------------------
create or replace function public.admin_people_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_admin_role uuid;
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  select r.id into v_admin_role
  from public.roles r
  where r.school_id = p_school and r.is_system and (r.key ilike '%admin%' or r.name ilike '%admin%')
  limit 1;

  return jsonb_build_object(
    'staff', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          sp.id,
          pr.full_name as "name",
          coalesce(sp.department, '') as "department",
          coalesce(sp.job_title, '') as "title",
          pr.email::text as "email",
          pr.phone_e164 as "phone",
          case
            when exists (
              select 1 from public.leave_requests lr
              where lr.membership_id = sp.membership_id and lr.school_id = p_school
                and lr.status = 'approved' and lr.starts_on <= current_date and lr.ends_on >= current_date
            ) then 'On Leave'
            else 'On Duty'
          end as "status",
          coalesce((
            select jsonb_agg(distinct c.name)
            from public.teaching_assignments ta
            join public.classes c on c.id = ta.class_id and c.school_id = ta.school_id
            where ta.membership_id = sp.membership_id and ta.school_id = p_school
          ), '[]'::jsonb) as "classes"
        from public.staff_profiles sp
        join public.school_memberships m on m.id = sp.membership_id and m.school_id = sp.school_id
        join public.profiles pr on pr.id = m.user_id
        where sp.school_id = p_school
        order by pr.full_name
      ) d
    ), '[]'::jsonb),

    'users', coalesce((
      select jsonb_agg(row_to_json(d) order by d."name")
      from (
        select
          pr.id,
          m.id as "membershipId",
          pr.full_name as "name",
          pr.email::text as "email",
          coalesce((
            select string_agg(r.name, ', ' order by r.name)
            from public.membership_roles mr
            join public.roles r on r.id = mr.role_id and r.school_id = mr.school_id
            where mr.membership_id = m.id
          ), 'Staff') as "role",
          'Whole School' as "scope",
          case
            when m.status = 'invited' then 'Invited'
            when m.status = 'active' and pr.is_active then 'Active'
            else 'Deactivated'
          end as "status",
          null::text as "lastSignIn",
          exists (select 1 from auth.mfa_factors f where f.user_id = pr.id) as "mfaEnabled",
          null::text as "coverDates"
        from public.school_memberships m
        join public.profiles pr on pr.id = m.user_id
        where m.school_id = p_school and pr.kind = 'staff'
      ) d
    ), '[]'::jsonb),

    'roles', coalesce((
      select jsonb_agg(row_to_json(d) order by d."name")
      from (
        select
          r.id,
          r.name,
          coalesce(r.key, '') as "key",
          '' as "description",
          (select count(*)::int from public.membership_roles mr where mr.role_id = r.id) as "userCount",
          (r.is_system and (r.key ilike '%admin%' or r.name ilike '%admin%')) as "isSystemAdmin",
          coalesce((
            select jsonb_agg(jsonb_build_object(
              'key', p.key,
              'label', p.description,
              'enabled', exists (
                select 1 from public.role_permissions rp
                where rp.role_id = r.id and rp.permission_key = p.key
              ),
              'requiresOwnerApproval', p.is_sensitive,
              'adminHolds', v_admin_role is not null and exists (
                select 1 from public.role_permissions rp2
                where rp2.role_id = v_admin_role and rp2.permission_key = p.key
              )
            ) order by p.module, p.key)
            from public.permissions p
          ), '[]'::jsonb) as "permissions"
        from public.roles r
        where r.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'role_requests', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date" desc)
      from (
        select
          acr.id,
          coalesce(pr.full_name, 'Staff') as "userName",
          acr.details as "requestedRole",
          acr.details as "reason",
          coalesce(req.full_name, 'Staff') as "requestedBy",
          (acr.details ilike '%sensitive%' or acr.details ilike '%admin%') as "sensitive",
          case acr.status when 'approved' then 'Approved' when 'rejected' then 'Rejected' else 'Pending' end as "status",
          acr.created_at as "date"
        from public.admin_change_requests acr
        left join public.profiles pr on pr.id = acr.requested_by
        left join public.profiles req on req.id = acr.requested_by
        where acr.school_id = p_school and acr.area = 'role'
      ) d
    ), '[]'::jsonb),

    'active_sessions', '[]'::jsonb,

    'audit_logs', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          al.id::text as id,
          al.at as "timestamp",
          coalesce(pr.full_name, 'System') as "user",
          case
            when al.table_name in ('student_guardians','guardians') then 'Guardians'
            when al.table_name in ('students','student_enrolments','student_documents','student_notes') then 'Students'
            when al.table_name in ('mark_sheets','marks','mark_corrections','correction_requests','attendance_records','attendance_corrections','terms','academic_years','classes','subjects','class_subjects','assessments','grading_schemes','grading_bands') then 'Academics'
            when al.table_name in ('marks','mark_sheets','correction_requests') then 'Marks'
            when al.table_name in ('school_memberships','membership_roles','roles','role_permissions','profiles') then 'Users & Roles'
            when al.table_name in ('schools','school_settings','feature_flags') then 'Settings'
            when al.table_name in ('school_notices','message_inbox','message_replies','outbox','notifications') then 'Comms'
            else 'Academics'
          end as "module",
          al.action as "action",
          coalesce(al.reason, al.table_name) as "detail",
          'Web Console' as "device",
          (al.table_name in ('students','school_memberships','membership_roles','roles','role_permissions','schools','school_settings','mark_sheets','marks','correction_requests')) as "sensitive"
        from public.audit_log al
        left join public.profiles pr on pr.id = al.actor_id
        where al.school_id = p_school
        order by al.at desc
        limit 100
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Comms feed: notices, inbox, events, fee requests, receipts, history, fees
-- ---------------------------------------------------------------------------
create or replace function public.admin_comms_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_year uuid := app.current_year_id(p_school);
  v_term uuid := app.current_term_id(p_school);
begin
  if not app.has_permission(p_school, 'dashboard.admin') then
    raise exception 'missing permission: dashboard.admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'notices', coalesce((
      select jsonb_agg(row_to_json(d) order by d."timestamp" desc)
      from (
        select
          n.id,
          coalesce(n.title, n.subject) as "title",
          case
            when n.audience_ids is not null then 'Selected recipients'
            when n.audience = 'parents' then 'All Parents'
            when n.audience = 'staff' then 'All Staff'
            else 'All School'
          end as "audience",
          case
            when n.channels @> array['sms']::text[] and n.channels @> array['inapp']::text[] then 'In-App & SMS'
            when n.channels @> array['sms']::text[] then 'SMS'
            else 'In-App'
          end as "channel",
          case n.status when 'draft' then 'Draft' when 'scheduled' then 'Scheduled' else 'Sent' end as "status",
          coalesce(n.scheduled_at, n.sent_at) as "timestamp",
          (select dr.delivered_count from public.delivery_reports dr
           where dr.notice_id = n.id and dr.school_id = p_school
           order by dr.created_at desc limit 1) as "deliveredCount",
          (select dr.failed_count from public.delivery_reports dr
           where dr.notice_id = n.id and dr.school_id = p_school
           order by dr.created_at desc limit 1) as "failedCount",
          null::int as "readCount",
          n.body,
          null::text as "attachmentName"
        from public.school_notices n
        where n.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'inbox', coalesce((
      select jsonb_agg(row_to_json(d) order by d."time" desc)
      from (
        select
          mi.id,
          coalesce(pr.full_name, 'Unknown') ||
            case mi.sender_type when 'guardian' then ' (Parent)' else ' (Staff)' end as "sender",
          case mi.sender_type when 'guardian' then 'Parent' else 'Staff' end as "senderRole",
          mi.subject,
          left(mi.body, 140) as "preview",
          coalesce(ap.full_name, 'Unassigned') as "assignedTo",
          case mi.status when 'answered' then 'Answered' when 'closed' then 'Closed' else 'Open' end as "status",
          mi.created_at as "time",
          mi.internal_note as "internalNote"
        from public.message_inbox mi
        left join public.profiles pr on pr.id = mi.sender_id
        left join public.profiles ap on ap.id = mi.assigned_to
        where mi.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'events', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date")
      from (
        select
          e.id,
          e.title,
          e.event_date as "date",
          case e.event_type
            when 'holiday' then 'Holiday'
            when 'meeting' then 'Meeting'
            when 'exam' then 'Exam'
            else 'Academic'
          end as "category",
          case e.audience
            when 'staff' then 'Staff Only'
            when 'parents' then 'Parents & Staff'
            else 'All School'
          end as "audience"
        from public.school_events e
        where e.school_id = p_school
      ) d
    ), '[]'::jsonb),

    'fee_requests', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date" desc)
      from (
        select
          acr.id,
          acr.details as "title",
          coalesce(pr.full_name, 'Staff') as "requestedBy",
          acr.created_at as "date",
          case acr.status when 'approved' then 'Implemented' else 'Under Review' end as "status",
          coalesce(acr.resolution_note, '') as "note"
        from public.admin_change_requests acr
        left join public.profiles pr on pr.id = acr.requested_by
        where acr.school_id = p_school and acr.area = 'fee'
      ) d
    ), '[]'::jsonb),

    'payment_receipts', coalesce((
      select jsonb_agg(row_to_json(d) order by d."date" desc)
      from (
        select
          r.id,
          r.receipt_no as "receiptNo",
          (st.first_name || ' ' || st.last_name) as "studentName",
          coalesce(c.name, 'Unassigned') as "className",
          round(p.amount_pesewas / 100.0, 2) as "amount",
          coalesce(p.method, 'Cashier Office') as "method",
          r.issued_at as "date",
          case when p.status = 'verified' then 'Confirmed' else 'Pending' end as "status"
        from public.receipts r
        join public.payments p on p.id = r.payment_id and p.school_id = r.school_id
        join public.students st on st.id = p.student_id and st.school_id = p.school_id
        left join lateral (
          select se2.class_id from public.student_enrolments se2
          where se2.student_id = st.id and se2.school_id = p_school and se2.status = 'enrolled'
          order by (v_year is not null and se2.academic_year_id = v_year) desc, se2.created_at desc
          limit 1
        ) se on true
        left join public.classes c on c.id = se.class_id and c.school_id = p_school
        where r.school_id = p_school
        order by r.issued_at desc
        limit 100
      ) d
    ), '[]'::jsonb),

    'data_history', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          ib.id::text as id,
          'Import' as "type",
          'Student import batch (' || ib.kind || ')' as "title",
          coalesce(pr.full_name, 'Staff') as "actor",
          ib.created_at as "timestamp",
          (select count(*)::int from public.import_rows ir where ir.batch_id = ib.id) as "rowCount",
          case when ib.status = 'rolled_back' then 'Undone' else 'Completed' end as "status"
        from public.import_batches ib
        left join public.profiles pr on pr.id = ib.created_by
        where ib.school_id = p_school
        union all
        select
          el.id::text as id,
          'Export' as "type",
          coalesce(el.report_key, 'Report export') as "title",
          coalesce(pr.full_name, 'Staff') as "actor",
          el.created_at as "timestamp",
          coalesce((el.filters->>'row_count')::int, 0) as "rowCount",
          'Completed' as "status"
        from public.export_log el
        left join public.profiles pr on pr.id = el.exported_by
        where el.school_id = p_school
        order by 5 desc
        limit 50
      ) d
    ), '[]'::jsonb),

    'fee_structures', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          fs.id,
          coalesce(l.name, c.name, fs.name) as "classLevel",
          coalesce(sum(fsi.amount_pesewas) filter (where fi.name ilike '%tuition%') / 100.0, 0) as "tuition",
          coalesce(sum(fsi.amount_pesewas) filter (where fi.name ilike '%development%' or fi.name ilike '%levy%') / 100.0, 0) as "development",
          coalesce(sum(fsi.amount_pesewas) filter (where fi.name ilike '%exam%') / 100.0, 0) as "examFee",
          coalesce(sum(fsi.amount_pesewas) / 100.0, 0) as "total",
          coalesce((
            select string_agg(dr.name, ', ')
            from public.discount_rules dr
            where dr.school_id = p_school and dr.active
          ), 'None') as "discountRule"
        from public.fee_structures fs
        left join public.levels l on l.id = fs.level_id and l.school_id = fs.school_id
        left join public.classes c on c.id = fs.class_id and c.school_id = fs.school_id
        left join public.fee_structure_items fsi on fsi.structure_id = fs.id and fsi.school_id = fs.school_id
        left join public.fee_items fi on fi.id = fsi.fee_item_id and fi.school_id = fsi.school_id
        where fs.school_id = p_school
        group by fs.id, l.name, c.name, fs.name
      ) d
    ), '[]'::jsonb),

    'absence_follow_ups', coalesce((
      select jsonb_agg(row_to_json(d))
      from (
        select
          'af-' || af.student_id as id,
          af.student_id as "studentId",
          (st.first_name || ' ' || st.last_name) as "studentName",
          coalesce(c.name, 'Unassigned') as "className",
          3 as "consecutiveDays",
          'Consecutive absences this term' as "pattern",
          af.followed_up as "followedUp",
          af.last_contacted as "lastContacted"
        from public.absence_followups af
        join public.students st on st.id = af.student_id and st.school_id = af.school_id
        left join lateral (
          select se2.class_id from public.student_enrolments se2
          where se2.student_id = st.id and se2.school_id = p_school and se2.status = 'enrolled'
          order by (v_year is not null and se2.academic_year_id = v_year) desc, se2.created_at desc
          limit 1
        ) se on true
        left join public.classes c on c.id = se.class_id and c.school_id = p_school
        where af.school_id = p_school and af.followed_up = false
      ) d
    ), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Settings feed: full SchoolSettingsState assembled from real stores
-- ---------------------------------------------------------------------------
create or replace function public.admin_settings_feed(p_school uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school public.schools%rowtype;
  v_settings jsonb := '{}'::jsonb;
  v_sms_used int;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  select * into v_school from public.schools where id = p_school;
  select coalesce(ss.settings, '{}'::jsonb) into v_settings
  from public.school_settings ss where ss.school_id = p_school;

  select count(*)::int into v_sms_used
  from public.outbox
  where school_id = p_school and channel = 'sms'
    and status in ('sent', 'delivered')
    and created_at >= date_trunc('month', current_date);

  return jsonb_build_object(
    'schoolName', v_school.name,
    'motto', coalesce(v_school.motto, v_school.settings->>'motto', ''),
    'phone', coalesce(v_school.phone, ''),
    'email', coalesce(v_school.email, ''),
    'address', coalesce(v_school.address, ''),
    'language', case v_settings #>> '{documents,language}'
      when 'en-US' then 'English (US)'
      when 'fr' then 'French'
      else 'English (UK)' end,
    'logoUploadedName', coalesce(v_settings #>> '{branding,logo_path}', ''),
    'stampUploadedName', coalesce(v_settings #>> '{branding,stamp_path}', ''),
    'signatureUploadedName', coalesce(v_settings #>> '{branding,signature_path}', ''),
    'admissionFormat', coalesce(v_settings #>> '{numbering,format}', 'ADM-{YEAR}-{SEQ}'),
    'nextAdmissionSeq', coalesce((v_settings #>> '{numbering,next_number}')::int, 1),
    'roundingRule', case v_settings #>> '{academic,rounding_rule}'
      when 'nearest' then 'Nearest Whole'
      when 'one_decimal' then '1 Decimal Place'
      else 'Truncated to 2 decimals' end,
    'positionRule', case v_settings #>> '{academic,position_display}'
      when 'dense' then 'Dense Ranking (1,1,2)'
      when 'hidden' then 'Hidden from Parents'
      else 'Standard Competition (1,2,2,4)' end,
    'passMarkPercent', coalesce((v_settings #>> '{academic,pass_mark_percent}')::int, 50),
    'registerMode', case v_settings #>> '{attendance,register_type}'
      when 'period' then 'Per-Period Register'
      else 'Daily Register' end,
    'lateCutoff', coalesce(v_settings #>> '{attendance,late_cutoff}', '08:30'),
    'correctionWindowMins', coalesce((v_settings #>> '{attendance,correction_window_mins}')::int, 30),
    'absenceReasons', coalesce(v_settings #> '{attendance,reasons}', '[]'::jsonb),
    'quietHours', concat_ws(' – ',
      nullif(v_settings #>> '{notifications,quiet_hours_start}', ''),
      nullif(v_settings #>> '{notifications,quiet_hours_end}', '')),
    'smsSenderName', coalesce(v_settings #>> '{notifications,sender_name}', ''),
    'smsTriggerAttendance', coalesce((v_settings #> '{notifications,sms_enabled_events}') ? 'attendance', false),
    'smsTriggerFeeReminder', coalesce((v_settings #> '{notifications,sms_enabled_events}') ? 'fee_reminder', false),
    'smsTriggerReportPublished', coalesce((v_settings #> '{notifications,sms_enabled_events}') ? 'report_published', false),
    'smsMonthlyLimit', coalesce((select sms_monthly_cap from public.school_settings where school_id = p_school), 0),
    'smsUsedThisMonth', v_sms_used,
    'bulkSmsSecondApprovalThreshold', coalesce((v_settings #>> '{notifications,bulk_approval_threshold}')::int, 200),
    'whoMaySendBulk', case v_settings #>> '{notifications,bulk_message_permission}'
      when 'headteacher_only' then 'Headteacher Only'
      else 'Headteacher & Front Office' end,
    'linkRequestRule', case v_settings #>> '{parent_app,link_request_rules,mode}'
      when 'admin_verification' then 'Admin Verification Required'
      else 'Strict DOB + Phone Match & Manual Approval' end,
    'parentSeesPositions', coalesce((v_settings #>> '{parent_app,show_positions}')::boolean, true),
    'parentSeesBalances', coalesce((v_settings #>> '{parent_app,show_fee_balances}')::boolean, true),
    'parentSeesAttendance', coalesce((v_settings #>> '{parent_app,show_attendance}')::boolean, true),
    'parentSeesRemarks', coalesce((v_settings #>> '{parent_app,show_remarks}')::boolean, true),
    'holdReportCardsForFees', coalesce((v_settings #>> '{parent_app,hold_report_cards_for_fees}')::boolean, false),
    'mfaRequiredRoles', coalesce(v_settings #> '{security,mfa_required_roles}', '[]'::jsonb),
    'sessionTimeoutMins', coalesce((v_settings #>> '{security,session_timeout_minutes}')::int, 480),
    'passwordMinLength', coalesce((v_settings #>> '{security,password_min_length}')::int, 8),
    'requireSpecialChar', coalesce((v_settings #>> '{security,password_require_special_chars}')::boolean, true),
    'signInAlertEmails', coalesce(v_settings #> '{security,signin_notification_emails}', '[]'::jsonb),
    'showVerificationCodeOnDocs', coalesce((v_settings #>> '{documents,verification_code_enabled}')::boolean, false),
    'docFooterText', coalesce(v_settings #>> '{documents,footer_text}', ''),
    'receiptTemplateHeader', coalesce(v_settings #>> '{documents,receipt_header}', ''),
    'letterTemplateFooter', coalesce(v_settings #>> '{documents,letter_footer}', ''),
    'retentionYears', coalesce((v_settings #>> '{data,retention_years}')::int, 7)
  );
end $$;

-- ============================================================================
-- 4. MUTATION RPCs FOR PORTAL GAPS
-- ============================================================================

-- Merge a patch into school_settings.settings (two-level deep merge)
create or replace function public.admin_merge_school_settings(
  p_school uuid,
  p_patch jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_merged jsonb;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  insert into public.school_settings (school_id, settings)
  values (p_school, '{}'::jsonb)
  on conflict (school_id) do nothing;

  update public.school_settings ss
  set settings = coalesce((
    select jsonb_object_agg(
      k.key,
      case
        when jsonb_typeof(ss.settings -> k.key) = 'object' and jsonb_typeof(k.value) = 'object'
          then ss.settings -> k.key || k.value
        else k.value
      end
    )
    from jsonb_each(p_patch) k
  ), ss.settings),
  updated_at = now()
  where ss.school_id = p_school
  returning settings into v_merged;

  perform app.audit_event(p_school, 'settings_merged', 'school_settings', p_school::text, null, p_patch);
  return jsonb_build_object('success', true);
end $$;

-- Update extended student profile fields
create or replace function public.admin_update_student_profile(
  p_school uuid,
  p_student uuid,
  p_fields jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;

  update public.students s set
    first_name = coalesce(p_fields ->> 'firstName', p_fields ->> 'first_name', s.first_name),
    middle_name = coalesce(p_fields ->> 'middleName', p_fields ->> 'middle_name', s.middle_name),
    last_name = coalesce(p_fields ->> 'lastName', p_fields ->> 'last_name', s.last_name),
    preferred_name = coalesce(p_fields ->> 'preferredName', p_fields ->> 'preferred_name', s.preferred_name),
    dob = coalesce((p_fields ->> 'dob')::date, s.dob),
    gender = coalesce(p_fields ->> 'gender', s.gender),
    address = coalesce(p_fields ->> 'address', s.address),
    previous_school = coalesce(p_fields ->> 'previousSchool', p_fields ->> 'previous_school', s.previous_school),
    house = coalesce(p_fields ->> 'house', s.house),
    nationality = coalesce(p_fields ->> 'nationality', s.nationality),
    intake_year = coalesce(p_fields ->> 'intakeYear', p_fields ->> 'intake_year', s.intake_year),
    photo_path = coalesce(p_fields ->> 'photoUrl', p_fields ->> 'photo_path', s.photo_path),
    updated_at = now()
  where s.id = p_student and s.school_id = p_school;

  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'student_profile_update', 'students', p_student::text, null, p_fields);
  return jsonb_build_object('success', true);
end $$;

-- Merge a duplicate student record into the keeper
create or replace function public.admin_merge_students(
  p_school uuid,
  p_keep uuid,
  p_remove uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int := 0;
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;
  if p_keep = p_remove then
    raise exception 'cannot merge a student into itself' using errcode = '22023';
  end if;

  update public.student_guardians set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  get diagnostics v_count = row_count;

  update public.student_documents set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.student_notes set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.collector_authorizations set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.marks set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.attendance_records set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.bills set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.payments set student_id = p_keep
    where school_id = p_school and student_id = p_remove;
  update public.student_enrolments se set student_id = p_keep
    where se.school_id = p_school and se.student_id = p_remove
      and not exists (
        select 1 from public.student_enrolments se2
        where se2.school_id = p_school and se2.student_id = p_keep
          and se2.academic_year_id = se.academic_year_id
      );
  delete from public.student_enrolments where school_id = p_school and student_id = p_remove;

  update public.students set
    status = 'withdrawn',
    deleted_at = now(),
    updated_at = now()
  where id = p_remove and school_id = p_school;

  insert into public.student_status_history (school_id, student_id, from_status, to_status, reason, changed_by)
  select p_school, p_keep, 'duplicate', 'merged', 'Merged duplicate record ' || p_remove::text, auth.uid();

  perform app.audit_event(p_school, 'student_merge', 'students', p_keep::text, null,
    jsonb_build_object('removed', p_remove));
  return jsonb_build_object('success', true);
end $$;

-- Unlink (revoke) a guardian link
create or replace function public.admin_unlink_guardian(
  p_school uuid,
  p_link uuid,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  update public.student_guardians sg set
    verification_status = 'revoked',
    updated_at = now()
  where sg.id = p_link and sg.school_id = p_school;

  if not found then
    raise exception 'guardian link not found' using errcode = 'P0002';
  end if;

  perform app.audit_event(p_school, 'guardian_unlink', 'student_guardians', p_link::text, null,
    jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

-- Directly link an existing guardian to a student (admin-verified)
create or replace function public.admin_link_guardian(
  p_school uuid,
  p_student uuid,
  p_guardian uuid,
  p_relationship text default 'guardian'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_link uuid;
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  insert into public.student_guardians (
    school_id, student_id, guardian_id, relationship,
    is_primary, can_pickup, verification_status, verified_by, verified_at, verification_method
  ) values (
    p_school, p_student, p_guardian, p_relationship,
    false, true, 'verified', auth.uid(), now(), 'admin_manual'
  )
  on conflict do nothing
  returning id into v_link;

  perform app.audit_event(p_school, 'guardian_link', 'student_guardians',
    coalesce(v_link::text, 'exists'), null,
    jsonb_build_object('student', p_student, 'guardian', p_guardian, 'relationship', p_relationship));
  return jsonb_build_object('success', true, 'linkId', v_link);
end $$;

-- Toggle collector authorization active flag
create or replace function public.admin_set_collector_active(
  p_school uuid,
  p_id uuid,
  p_active boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'guardians.link') then
    raise exception 'missing permission: guardians.link' using errcode = '42501';
  end if;

  update public.collector_authorizations set active = p_active
  where id = p_id and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

-- Create a custom role (safe-limits: only grants permissions the caller holds)
create or replace function public.admin_create_role(
  p_school uuid,
  p_name text,
  p_description text,
  p_permission_keys text[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_role uuid;
  v_key text;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;

  insert into public.roles (school_id, key, name, is_system)
  values (p_school, lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '_', 'g')), p_name, false)
  returning id into v_role;

  foreach v_key in array coalesce(p_permission_keys, '{}') loop
    if app.has_permission(p_school, v_key) then
      insert into public.role_permissions (role_id, permission_key)
      values (v_role, v_key)
      on conflict do nothing;
    end if;
  end loop;

  perform app.audit_event(p_school, 'role_create', 'roles', v_role::text, null,
    jsonb_build_object('name', p_name, 'permissions', p_permission_keys));
  return jsonb_build_object('success', true, 'roleId', v_role);
end $$;

-- Toggle a permission on a role
create or replace function public.admin_set_role_permission(
  p_school uuid,
  p_role uuid,
  p_permission text,
  p_enabled boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;
  if p_enabled and not app.has_permission(p_school, p_permission) then
    raise exception 'cannot grant permission you do not hold: %', p_permission using errcode = '42501';
  end if;

  if p_enabled then
    insert into public.role_permissions (role_id, permission_key)
    values (p_role, p_permission)
    on conflict do nothing;
  else
    delete from public.role_permissions
    where role_id = p_role and permission_key = p_permission;
  end if;

  perform app.audit_event(p_school, 'role_permission', 'role_permissions', p_role::text, null,
    jsonb_build_object('permission', p_permission, 'enabled', p_enabled));
  return jsonb_build_object('success', true);
end $$;

-- Update inbox item status / internal note
create or replace function public.admin_set_message_status(
  p_school uuid,
  p_message uuid,
  p_status text,
  p_internal_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'messages.manage') then
    raise exception 'missing permission: messages.manage' using errcode = '42501';
  end if;
  if p_status not in ('open', 'answered', 'closed') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  update public.message_inbox set
    status = p_status,
    internal_note = coalesce(p_internal_note, internal_note)
  where id = p_message and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

-- Toggle absence follow-up flag
create or replace function public.admin_toggle_absence_followup(
  p_school uuid,
  p_student uuid,
  p_followed boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.view') then
    raise exception 'missing permission: students.view' using errcode = '42501';
  end if;

  insert into public.absence_followups (school_id, student_id, followed_up, last_contacted)
  values (p_school, p_student, p_followed, case when p_followed then now() end)
  on conflict (school_id, student_id) do update
    set followed_up = p_followed,
        last_contacted = case when p_followed then now() else absence_followups.last_contacted end;

  return jsonb_build_object('success', true);
end $$;

-- Copy assessment setup from one term to another
create or replace function public.admin_copy_assessments(
  p_school uuid,
  p_from_term uuid,
  p_to_term uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_count int;
begin
  if not app.has_permission(p_school, 'assessments.setup') then
    raise exception 'missing permission: assessments.setup' using errcode = '42501';
  end if;

  insert into public.assessments (school_id, term_id, class_subject_id, type_id, name, max_score, weight)
  select a.school_id, p_to_term, a.class_subject_id, a.type_id, a.name, a.max_score, a.weight
  from public.assessments a
  where a.school_id = p_school and a.term_id = p_from_term
    and not exists (
      select 1 from public.assessments a2
      where a2.school_id = p_school and a2.term_id = p_to_term and a2.class_subject_id = a.class_subject_id
    );
  get diagnostics v_count = row_count;

  perform app.audit_event(p_school, 'copy_assessments', 'assessments', p_to_term::text, null,
    jsonb_build_object('from_term', p_from_term, 'count', v_count));
  return jsonb_build_object('success', true, 'copied', v_count);
end $$;

-- Roll back an import batch
create or replace function public.admin_rollback_import(
  p_school uuid,
  p_batch uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_kind text;
begin
  if not app.has_permission(p_school, 'students.import') then
    raise exception 'missing permission: students.import' using errcode = '42501';
  end if;

  select kind into v_kind from public.import_batches
  where id = p_batch and school_id = p_school;
  if v_kind is null then
    raise exception 'import batch not found' using errcode = 'P0002';
  end if;

  if v_kind = 'students' then
    update public.students s set deleted_at = now(), status = 'withdrawn', updated_at = now()
    where s.school_id = p_school
      and s.id in (
        select ir.entity_id from public.import_rows ir
        where ir.batch_id = p_batch and ir.entity_id is not null
      );
  end if;

  update public.import_batches set status = 'rolled_back', committed_at = null
  where id = p_batch and school_id = p_school;

  perform app.audit_event(p_school, 'import_rollback', 'import_batches', p_batch::text);
  return jsonb_build_object('success', true);
end $$;

-- Decide an admin change request (role requests, fee requests, thresholds)
create or replace function public.admin_decide_change_request(
  p_school uuid,
  p_request uuid,
  p_status text,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;
  if p_status not in ('approved', 'rejected') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  update public.admin_change_requests set
    status = p_status,
    resolved_by = auth.uid(),
    resolved_at = now(),
    resolution_note = p_note
  where id = p_request and school_id = p_school;

  perform app.audit_event(p_school, 'change_request_decision', 'admin_change_requests',
    p_request::text, null, jsonb_build_object('status', p_status, 'note', p_note));
  return jsonb_build_object('success', true);
end $$;

-- Set the current academic year
create or replace function public.admin_set_current_year(
  p_school uuid,
  p_year uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  update public.academic_years set is_current = false
  where school_id = p_school and is_current;
  update public.academic_years set is_current = true
  where id = p_year and school_id = p_school;

  perform app.audit_event(p_school, 'set_current_year', 'academic_years', p_year::text);
  return jsonb_build_object('success', true);
end $$;

-- Set the current term (stored in school_settings + used by feeds)
create or replace function public.admin_set_current_term(
  p_school uuid,
  p_term uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  perform public.admin_merge_school_settings(p_school,
    jsonb_build_object('academic', jsonb_build_object('current_term_id', p_term::text)));

  perform app.audit_event(p_school, 'set_current_term', 'terms', p_term::text);
  return jsonb_build_object('success', true);
end $$;

-- Update a grading band
create or replace function public.admin_update_grading_band(
  p_school uuid,
  p_band uuid,
  p_fields jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  update public.grading_bands gb set
    grade = coalesce(p_fields ->> 'grade', gb.grade),
    remark = coalesce(p_fields ->> 'remark', gb.remark),
    score_range = case
      when p_fields ? 'scoreRange' and p_fields ->> 'scoreRange' is not null
        then (p_fields ->> 'scoreRange')::numrange
      when p_fields ? 'from' and p_fields ? 'to'
        then numrange((p_fields ->> 'from')::numeric, (p_fields ->> 'to')::numeric, '[)')
      else gb.score_range
    end
  where gb.id = p_band and gb.school_id = p_school;

  perform app.audit_event(p_school, 'grading_band_update', 'grading_bands', p_band::text, null, p_fields);
  return jsonb_build_object('success', true);
end $$;

-- Reject an attendance correction
create or replace function public.admin_reject_attendance_correction(
  p_school uuid,
  p_correction uuid,
  p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.approve') then
    raise exception 'missing permission: attendance.approve' using errcode = '42501';
  end if;

  update public.attendance_corrections set
    status = 'rejected',
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_correction and school_id = p_school;

  perform app.audit_event(p_school, 'attendance_correction_reject', 'attendance_corrections',
    p_correction::text, null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

-- Set parent account app status (block / invite / activate)
create or replace function public.admin_set_parent_account_status(
  p_school uuid,
  p_guardian uuid,
  p_status text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid;
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'missing permission: guardians.verify' using errcode = '42501';
  end if;
  if p_status not in ('active', 'invited', 'blocked') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  select g.user_id into v_user from public.guardians g
  where g.id = p_guardian and g.school_id = p_school;

  update public.guardians set status = p_status
  where id = p_guardian and school_id = p_school;

  if v_user is not null then
    update public.school_memberships set status =
      case p_status when 'active' then 'active' when 'invited' then 'invited' else 'suspended' end
    where school_id = p_school and user_id = v_user;
  end if;

  perform app.audit_event(p_school, 'parent_account_status', 'guardians', p_guardian::text, null,
    jsonb_build_object('status', p_status));
  return jsonb_build_object('success', true);
end $$;

-- Renew a student document expiry
create or replace function public.admin_update_document_expiry(
  p_school uuid,
  p_document uuid,
  p_expires_on date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;

  update public.student_documents set expires_on = p_expires_on
  where id = p_document and school_id = p_school;

  perform app.audit_event(p_school, 'document_renew', 'student_documents', p_document::text, null,
    jsonb_build_object('expires_on', p_expires_on));
  return jsonb_build_object('success', true);
end $$;

-- Generic approval-threshold / owner-request entry
create or replace function public.admin_request_owner_change(
  p_school uuid,
  p_area text,
  p_details text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
begin
  if not app.has_permission(p_school, 'school.settings.manage') then
    raise exception 'missing permission: school.settings.manage' using errcode = '42501';
  end if;

  insert into public.admin_change_requests (school_id, area, details, status, requested_by)
  values (p_school, p_area, p_details, 'pending', auth.uid())
  returning id into v_id;

  perform app.audit_event(p_school, 'owner_change_request', 'admin_change_requests', v_id::text, null,
    jsonb_build_object('area', p_area, 'details', p_details));
  return jsonb_build_object('success', true, 'requestId', v_id);
end $$;

-- ============================================================================
-- 5. GRANTS
-- ============================================================================

grant execute on function public.admin_students_feed(uuid, text) to authenticated;
grant execute on function public.admin_academics_feed(uuid) to authenticated;
grant execute on function public.admin_people_feed(uuid) to authenticated;
grant execute on function public.admin_comms_feed(uuid) to authenticated;
grant execute on function public.admin_settings_feed(uuid) to authenticated;

grant execute on function public.admin_merge_school_settings(uuid, jsonb) to authenticated;
grant execute on function public.admin_update_student_profile(uuid, uuid, jsonb) to authenticated;
grant execute on function public.admin_merge_students(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_unlink_guardian(uuid, uuid, text) to authenticated;
grant execute on function public.admin_link_guardian(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.admin_set_collector_active(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_create_role(uuid, text, text, text[]) to authenticated;
grant execute on function public.admin_set_role_permission(uuid, uuid, text, boolean) to authenticated;
grant execute on function public.admin_set_message_status(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_toggle_absence_followup(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_copy_assessments(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_rollback_import(uuid, uuid) to authenticated;
grant execute on function public.admin_decide_change_request(uuid, uuid, text, text) to authenticated;
grant execute on function public.admin_set_current_year(uuid, uuid) to authenticated;
grant execute on function public.admin_set_current_term(uuid, uuid) to authenticated;
grant execute on function public.admin_update_grading_band(uuid, uuid, jsonb) to authenticated;
grant execute on function public.admin_reject_attendance_correction(uuid, uuid, text) to authenticated;
grant execute on function public.admin_set_parent_account_status(uuid, uuid, text) to authenticated;
grant execute on function public.admin_update_document_expiry(uuid, uuid, date) to authenticated;
grant execute on function public.admin_request_owner_change(uuid, text, text) to authenticated;
