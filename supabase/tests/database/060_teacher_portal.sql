-- 060_teacher_portal.sql — pgTAP assertions for Teacher portal isolation, marks workflow,
-- separation of duties, verified-guardian privacy, and exact decimal truncation.
begin;
select plan(12);

select tests.create_supabase_user('sub_teacher@edutrack.test');
select tests.create_supabase_user('form_teacher@edutrack.test');

insert into public.schools (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-000000000099','Teacher Test Academy','teacher-test-academy');
select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000099');

insert into public.profiles (id, full_name, email, kind)
select id, split_part(email, '@', 1), email, 'staff'
from auth.users where email in ('sub_teacher@edutrack.test', 'form_teacher@edutrack.test');

insert into public.school_memberships (school_id, user_id, status)
select 'aaaaaaaa-0000-0000-0000-000000000099', id, 'active'
from auth.users where email in ('sub_teacher@edutrack.test', 'form_teacher@edutrack.test');

insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, r.id
from public.school_memberships m
join public.roles r on r.school_id = m.school_id and r.key = 'teacher'
join auth.users u on u.id = m.user_id and u.email in ('sub_teacher@edutrack.test', 'form_teacher@edutrack.test');

insert into public.levels (id, school_id, name, ordinal)
values ('bbbb0000-0000-0000-0000-000000000099','aaaaaaaa-0000-0000-0000-000000000099','JHS',1);

insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_current)
values ('cccc0000-0000-0000-0000-000000000099','aaaaaaaa-0000-0000-0000-000000000099','2026/2027','2026-09-01','2027-07-31',true);

insert into public.terms (id, school_id, academic_year_id, name, ordinal, starts_on, ends_on, status)
values ('cccc1111-0000-0000-0000-000000000099','aaaaaaaa-0000-0000-0000-000000000099','cccc0000-0000-0000-0000-000000000099','Term 1',1,'2026-09-01','2026-12-20','open');

insert into public.classes (id, school_id, level_id, name) values
  ('dddd0000-0000-0000-0000-000000000091','aaaaaaaa-0000-0000-0000-000000000099','bbbb0000-0000-0000-0000-000000000099','JHS 1A'),
  ('dddd0000-0000-0000-0000-000000000092','aaaaaaaa-0000-0000-0000-000000000099','bbbb0000-0000-0000-0000-000000000099','JHS 1B');

insert into public.subjects (id, school_id, code, name) values
  ('eeee0000-0000-0000-0000-000000000091','aaaaaaaa-0000-0000-0000-000000000099','MATH','Mathematics'),
  ('eeee0000-0000-0000-0000-000000000092','aaaaaaaa-0000-0000-0000-000000000099','ENG','English');

insert into public.class_subjects (id, school_id, class_id, subject_id, academic_year_id) values
  ('eeee1111-0000-0000-0000-000000000091','aaaaaaaa-0000-0000-0000-000000000099','dddd0000-0000-0000-0000-000000000091','eeee0000-0000-0000-0000-000000000091','cccc0000-0000-0000-0000-000000000099'),
  ('eeee1111-0000-0000-0000-000000000092','aaaaaaaa-0000-0000-0000-000000000099','dddd0000-0000-0000-0000-000000000091','eeee0000-0000-0000-0000-000000000092','cccc0000-0000-0000-0000-000000000099');

insert into public.assessment_types (id, school_id, code, name)
values ('ffff0000-0000-0000-0000-000000000091','aaaaaaaa-0000-0000-0000-000000000099','EXAM','End of Term Exam');

insert into public.assessments (id, school_id, term_id, class_subject_id, type_id, name, max_score, weight)
values ('ffff1111-0000-0000-0000-000000000091','aaaaaaaa-0000-0000-0000-000000000099','cccc1111-0000-0000-0000-000000000099','eeee1111-0000-0000-0000-000000000091','ffff0000-0000-0000-0000-000000000091','Final Exam',100,100);

insert into public.students (id, school_id, admission_no, first_name, last_name, status) values
  ('aaaa0000-0000-0000-0000-000000000091','aaaaaaaa-0000-0000-0000-000000000099','ADM-091','Kofi','Mensah','active'),
  ('aaaa0000-0000-0000-0000-000000000092','aaaaaaaa-0000-0000-0000-000000000099','ADM-092','Ama','Boateng','active'),
  ('aaaa0000-0000-0000-0000-000000000093','aaaaaaaa-0000-0000-0000-000000000099','ADM-093','Unassigned','Student','active');

insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status) values
  ('aaaaaaaa-0000-0000-0000-000000000099','aaaa0000-0000-0000-0000-000000000091','cccc0000-0000-0000-0000-000000000099','dddd0000-0000-0000-0000-000000000091','enrolled'),
  ('aaaaaaaa-0000-0000-0000-0000-000000000099','aaaa0000-0000-0000-0000-000000000092','cccc0000-0000-0000-0000-000000000099','dddd0000-0000-0000-0000-000000000091','enrolled'),
  ('aaaaaaaa-0000-0000-0000-000000000099','aaaa0000-0000-0000-0000-000000000093','cccc0000-0000-0000-0000-000000000099','dddd0000-0000-0000-0000-000000000092','enrolled');

insert into public.guardians (id, school_id, full_name, phone_e164) values
  ('11119999-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000099','Verified Parent','+233200000001'),
  ('11119999-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000099','Unverified Parent','+233200000002');

insert into public.student_guardians (school_id, student_id, guardian_id, relationship, is_primary, verification_status) values
  ('aaaaaaaa-0000-0000-0000-000000000099','aaaa0000-0000-0000-0000-000000000091','11119999-0000-0000-0000-000000000001','mother',true,'verified'),
  ('aaaaaaaa-0000-0000-0000-000000000099','aaaa0000-0000-0000-0000-000000000091','11119999-0000-0000-0000-000000000002','guardian',false,'pending');

-- sub_teacher teaches Math in JHS 1A (NOT class teacher); form_teacher teaches English in JHS 1A AND is class teacher
insert into public.teaching_assignments (school_id, membership_id, class_id, subject_id, academic_year_id, is_class_teacher)
select 'aaaaaaaa-0000-0000-0000-000000000099', m.id, 'dddd0000-0000-0000-0000-000000000091',
       'eeee0000-0000-0000-0000-000000000091', 'cccc0000-0000-0000-0000-000000000099', false
from public.school_memberships m join auth.users u on u.id = m.user_id and u.email = 'sub_teacher@edutrack.test';

insert into public.teaching_assignments (school_id, membership_id, class_id, subject_id, academic_year_id, is_class_teacher)
select 'aaaaaaaa-0000-0000-0000-000000000099', m.id, 'dddd0000-0000-0000-0000-000000000091',
       'eeee0000-0000-0000-0000-000000000092', 'cccc0000-0000-0000-0000-000000000099', true
from public.school_memberships m join auth.users u on u.id = m.user_id and u.email = 'form_teacher@edutrack.test';

-- 1. Subject teacher signs in
select tests.authenticate_as('sub_teacher@edutrack.test');

select throws_ok(
  $$select public.teacher_class_roster('aaaaaaaa-0000-0000-0000-000000000099'::uuid, 'dddd0000-0000-0000-0000-000000000092'::uuid)$$,
  '42501', null, 'subject teacher cannot open roster of unassigned class'
);

select is(
  jsonb_array_length(
    (public.teacher_class_roster('aaaaaaaa-0000-0000-0000-000000000099'::uuid, 'dddd0000-0000-0000-0000-000000000091'::uuid)->'students')->0->'guardians'
  ),
  0,
  'subject teacher does not see guardian contacts by default'
);

select throws_ok(
  $$select public.teacher_record_attendance('aaaaaaaa-0000-0000-0000-000000000099'::uuid, 'dddd0000-0000-0000-0000-000000000091'::uuid, current_date, '[]'::jsonb)$$,
  '42501', null, 'subject-only teacher cannot mark daily class attendance'
);

-- Load grid (creates draft sheet) and validate score bounds + blank submit blocker
select is(
  (public.teacher_marks_grid('aaaaaaaa-0000-0000-0000-000000000099'::uuid, 'eeee1111-0000-0000-0000-000000000091'::uuid, 'cccc1111-0000-0000-0000-000000000099'::uuid)->'sheet'->>'status'),
  'draft',
  'teacher_marks_grid auto-creates draft sheet'
);

select throws_ok(
  $$select public.teacher_save_marks(
      (select id from public.mark_sheets where class_subject_id = 'eeee1111-0000-0000-0000-000000000091'::uuid),
      jsonb_build_array(jsonb_build_object('assessment_id','ffff1111-0000-0000-0000-000000000091','student_id','aaaa0000-0000-0000-0000-000000000091','score','120','status','entered'))
    )$$,
  '22023', null, 'marks above max_score are rejected'
);

-- Save one score (65.678), leaving second student blank -> submit must fail!
select is(
  (public.teacher_save_marks(
    (select id from public.mark_sheets where class_subject_id = 'eeee1111-0000-0000-0000-000000000091'::uuid),
    jsonb_build_array(jsonb_build_object('assessment_id','ffff1111-0000-0000-0000-000000000091','student_id','aaaa0000-0000-0000-0000-000000000091','score','65.678','status','entered'))
  )->>'savedCount')::int,
  1,
  'valid mark with exact precision saves'
);

select is(
  (select ((public.teacher_marks_grid('aaaaaaaa-0000-0000-0000-000000000099'::uuid, 'eeee1111-0000-0000-0000-000000000091'::uuid, 'cccc1111-0000-0000-0000-000000000099'::uuid)->'marks')->0->>'scoreDisplay')),
  '65.67',
  '65.678 displays truncated to 65.67 without rounding'
);

select throws_ok(
  $$select public.teacher_submit_mark_sheet((select id from public.mark_sheets where class_subject_id = 'eeee1111-0000-0000-0000-000000000091'::uuid))$$,
  'P0001', null, 'cannot submit mark sheet while any student cell is blank'
);

-- Mark second student absent_approved and submit cleanly
select is(
  (public.teacher_save_marks(
    (select id from public.mark_sheets where class_subject_id = 'eeee1111-0000-0000-0000-000000000091'::uuid),
    jsonb_build_array(jsonb_build_object('assessment_id','ffff1111-0000-0000-0000-000000000091','student_id','aaaa0000-0000-0000-0000-000000000092','score',null,'status','absent_approved','reason','Medical leave'))
  )->>'savedCount')::int,
  1,
  'absent_approved status saves without zero score'
);

select is(
  (public.teacher_submit_mark_sheet((select id from public.mark_sheets where class_subject_id = 'eeee1111-0000-0000-0000-000000000091'::uuid))->>'status'),
  'submitted',
  'sheet submits once all students have scores or missing-mark reasons'
);

-- 2. Class teacher reviews submitted sheet, sees ONLY verified guardians, and takes daily register
select tests.authenticate_as('form_teacher@edutrack.test');

select is(
  jsonb_array_length(
    (select st->'guardians' from jsonb_array_elements(public.teacher_class_roster('aaaaaaaa-0000-0000-0000-000000000099'::uuid, 'dddd0000-0000-0000-0000-000000000091'::uuid)->'students') st where st->>'id' = 'aaaa0000-0000-0000-0000-000000000091')
  ),
  1,
  'class teacher sees only verified guardians (pending link excluded)'
);

select is(
  (public.teacher_class_review_sheet((select id from public.mark_sheets where class_subject_id = 'eeee1111-0000-0000-0000-000000000091'::uuid), 'reviewed', 'Looks consistent')->>'decision'),
  'reviewed',
  'class teacher can review another subject teacher sheet in their class'
);

select * from finish();
rollback;
