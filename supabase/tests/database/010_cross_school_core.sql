-- Cross-school isolation on core tables: a user who is administrator in
-- school B must not read or write anything in school A.
begin;
select plan(6);

select tests.create_supabase_user('admin_b@edutrack.test');

-- fixtures (as superuser, bypasses RLS)
insert into public.schools (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-000000000001','School A','school-a'),
  ('bbbbbbbb-0000-0000-0000-000000000002','School B','school-b');
select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000001');
select app.seed_school_defaults('bbbbbbbb-0000-0000-0000-000000000002');

insert into public.profiles (id, full_name, email, kind)
select id, 'Admin B', 'admin_b@edutrack.test', 'staff'
from auth.users where email = 'admin_b@edutrack.test';

insert into public.school_memberships (school_id, user_id, status)
select 'bbbbbbbb-0000-0000-0000-000000000002', id, 'active'
from auth.users where email = 'admin_b@edutrack.test';

insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, r.id
from public.school_memberships m
join public.roles r on r.school_id = m.school_id and r.key = 'administrator'
join auth.users u on u.id = m.user_id and u.email = 'admin_b@edutrack.test';

select tests.authenticate_as('admin_b@edutrack.test');

select is_empty(
  $$ select id from schools where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read school A');

select is_empty(
  $$ select id from school_memberships
     where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read memberships of A');

select is_empty(
  $$ select id from roles where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read roles of A');

select throws_ok(
  $$ insert into schools (name, slug) values ('Evil','evil') returning id $$,
  '42501', null,
  'authenticated user cannot create a school directly');

select is_empty(
  $$ select id from audit_log
     where school_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'admin of B cannot read audit log of A');

select ok(
  coalesce(array_length(public.my_permissions('bbbbbbbb-0000-0000-0000-000000000002'),1),0) > 0,
  'my_permissions returns keys for own school');

select * from finish();
rollback;
