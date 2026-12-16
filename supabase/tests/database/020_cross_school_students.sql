-- Cross-school isolation on student data and guardian links.
begin;
select plan(5);

select tests.create_supabase_user('admin_b2@edutrack.test');

insert into public.schools (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-000000000001','School A','school-a'),
  ('bbbbbbbb-0000-0000-0000-000000000002','School B','school-b');
select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000001');
select app.seed_school_defaults('bbbbbbbb-0000-0000-0000-000000000002');

insert into public.profiles (id, full_name, email, kind)
select id, 'Admin B2', 'admin_b2@edutrack.test', 'staff'
from auth.users where email = 'admin_b2@edutrack.test';

insert into public.school_memberships (school_id, user_id, status)
select 'bbbbbbbb-0000-0000-0000-000000000002', id, 'active'
from auth.users where email = 'admin_b2@edutrack.test';

insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, r.id
from public.school_memberships m
join public.roles r on r.school_id = m.school_id and r.key = 'administrator'
join auth.users u on u.id = m.user_id and u.email = 'admin_b2@edutrack.test';

-- a student in school A only
insert into public.students (school_id, admission_no, first_name, last_name)
values ('aaaaaaaa-0000-0000-0000-000000000001','A-001','Ama','Serwaa');

select tests.authenticate_as('admin_b2@edutrack.test');

select is_empty(
  $$ select id from students where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read students of A');

select throws_ok(
  $$ insert into students (school_id, admission_no, first_name, last_name)
     values ('aaaaaaaa-0000-0000-0000-000000000001','X1','Test','Student') $$,
  '42501', null, 'admin of B cannot insert into A');

select is_empty(
  $$ update students set first_name = 'Changed'
     where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' returning id $$,
  'admin of B cannot update students of A');

select is_empty(
  $$ select id from guardians
     where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read guardians of A');

select is_empty(
  $$ select id from student_guardians
     where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read guardian links of A');

select * from finish();
rollback;
