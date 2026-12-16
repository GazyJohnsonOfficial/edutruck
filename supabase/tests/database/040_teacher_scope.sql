-- Teacher scope: a teacher reaches only students in classes they teach.
begin;
select plan(4);

select tests.create_supabase_user('teacher_t@edutrack.test');

insert into public.schools (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-000000000001','School A','school-a');
select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000001');

insert into public.profiles (id, full_name, email, kind)
select id, 'Teacher T', 'teacher_t@edutrack.test', 'staff'
from auth.users where email = 'teacher_t@edutrack.test';

insert into public.school_memberships (school_id, user_id, status)
select 'aaaaaaaa-0000-0000-0000-000000000001', id, 'active'
from auth.users where email = 'teacher_t@edutrack.test';

insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, r.id
from public.school_memberships m
join public.roles r on r.school_id = m.school_id and r.key = 'teacher'
join auth.users u on u.id = m.user_id and u.email = 'teacher_t@edutrack.test';

-- academic structure: one current year, two classes, two students
insert into public.levels (id, school_id, name, ordinal)
values ('bbbb0000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','Primary',1);

insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_current)
values ('cccc0000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',
        '2025/2026','2025-09-08','2026-07-31', true);

insert into public.classes (id, school_id, level_id, name) values
  ('dddd0000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',
   'bbbb0000-0000-0000-0000-000000000001','Basic 1'),
  ('dddd0000-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001',
   'bbbb0000-0000-0000-0000-000000000001','Basic 2');

insert into public.subjects (id, school_id, code, name)
values ('eeee0000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','MATH','Mathematics');

insert into public.students (id, school_id, admission_no, first_name, last_name) values
  ('aaaa0000-0000-0000-0000-0000000000b1','aaaaaaaa-0000-0000-0000-000000000001','T-001','Taught','Student'),
  ('aaaa0000-0000-0000-0000-0000000000b2','aaaaaaaa-0000-0000-0000-000000000001','T-002','Other','Student');

insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001','aaaa0000-0000-0000-0000-0000000000b1',
   'cccc0000-0000-0000-0000-000000000001','dddd0000-0000-0000-0000-000000000001','enrolled'),
  ('aaaaaaaa-0000-0000-0000-000000000001','aaaa0000-0000-0000-0000-0000000000b2',
   'cccc0000-0000-0000-0000-000000000001','dddd0000-0000-0000-0000-000000000002','enrolled');

-- teacher assigned to Basic 1 / Mathematics in the current year
insert into public.teaching_assignments
  (school_id, membership_id, class_id, subject_id, academic_year_id)
select 'aaaaaaaa-0000-0000-0000-000000000001', m.id,
       'dddd0000-0000-0000-0000-000000000001',
       'eeee0000-0000-0000-0000-000000000001',
       'cccc0000-0000-0000-0000-000000000001'
from public.school_memberships m
join auth.users u on u.id = m.user_id and u.email = 'teacher_t@edutrack.test';

select tests.authenticate_as('teacher_t@edutrack.test');

select is(
  (select count(*)::int from students), 1,
  'teacher sees only students in their class');

select is(
  (select id from students limit 1),
  'aaaa0000-0000-0000-0000-0000000000b1'::uuid,
  'the visible student is the taught one');

select ok(
  app.teaches_student('aaaaaaaa-0000-0000-0000-000000000001',
                      'aaaa0000-0000-0000-0000-0000000000b1'::uuid),
  'teaches_student true for assigned class');

select ok(
  not app.teaches_student('aaaaaaaa-0000-0000-0000-000000000001',
                          'aaaa0000-0000-0000-0000-0000000000b2'::uuid),
  'teaches_student false for other class');

select * from finish();
rollback;
