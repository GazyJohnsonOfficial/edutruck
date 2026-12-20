-- Cross-school and privilege-escalation checks for SECURITY DEFINER admin RPCs.
begin;
select plan(6);

select tests.create_supabase_user('admin_a_sec@edutrack.test');
select tests.create_supabase_user('admin_b_sec@edutrack.test');
select tests.create_supabase_user('inviter_b_sec@edutrack.test');

insert into public.schools (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-000000000001','School A','school-a-sec'),
  ('bbbbbbbb-0000-0000-0000-000000000002','School B','school-b-sec')
on conflict (id) do nothing;
select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000001');
select app.seed_school_defaults('bbbbbbbb-0000-0000-0000-000000000002');

insert into public.profiles (id, full_name, email, kind)
select id, email, email, 'staff'
from auth.users
where email in ('admin_a_sec@edutrack.test','admin_b_sec@edutrack.test','inviter_b_sec@edutrack.test');

insert into public.school_memberships (school_id, user_id, status)
select 'aaaaaaaa-0000-0000-0000-000000000001', id, 'active'
from auth.users where email = 'admin_a_sec@edutrack.test';

insert into public.school_memberships (school_id, user_id, status)
select 'bbbbbbbb-0000-0000-0000-000000000002', id, 'active'
from auth.users where email in ('admin_b_sec@edutrack.test','inviter_b_sec@edutrack.test');

-- Give admin_a_sec and admin_b_sec administrator role
insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, r.id
from public.school_memberships m
join public.roles r on r.school_id = m.school_id and r.key = 'administrator'
join auth.users u on u.id = m.user_id
where u.email in ('admin_a_sec@edutrack.test','admin_b_sec@edutrack.test');

-- Give inviter_b_sec a custom role with ONLY users.invite
with cr as (
  insert into public.roles (id, school_id, key, name, is_system)
  values ('cccccccc-0000-0000-0000-000000000003','bbbbbbbb-0000-0000-0000-000000000002','inviter_only','Inviter Only',false)
  returning id
), rp as (
  insert into public.role_permissions (role_id, permission_key)
  select id, 'users.invite' from cr
)
insert into public.membership_roles (school_id, membership_id, role_id)
select m.school_id, m.id, (select id from cr)
from public.school_memberships m
join auth.users u on u.id = m.user_id
where u.email = 'inviter_b_sec@edutrack.test';

-- Create an MFA factor on admin_a_sec and a custom role in School A
insert into auth.mfa_factors (user_id, factor_type, secret, friendly_name)
select id, 'totp', 'JBSWY3DPEHPK3PXP', 'Test TOTP'
from auth.users where email = 'admin_a_sec@edutrack.test';

insert into public.roles (id, school_id, key, name, is_system)
values ('dddddddd-0000-0000-0000-000000000004','aaaaaaaa-0000-0000-0000-000000000001','custom_a','Custom A',false);

-- Authenticate as admin_b_sec with aal2 claim
select tests.authenticate_as('admin_b_sec@edutrack.test');
select set_config('request.jwt.claims',
  json_build_object(
    'sub', (select id from auth.users where email = 'admin_b_sec@edutrack.test'),
    'role', 'authenticated',
    'aal', 'aal2'
  )::text, true);

select throws_ok(
  $$ select public.admin_set_role_permission(
       'bbbbbbbb-0000-0000-0000-000000000002',
       'dddddddd-0000-0000-0000-000000000004',
       'students.view', true) $$,
  'P0002', null,
  'admin B cannot modify role permissions of school A');

select throws_ok(
  $$ select public.admin_set_role_permission(
       'bbbbbbbb-0000-0000-0000-000000000002',
       (select id from public.roles where school_id = 'bbbbbbbb-0000-0000-0000-000000000002' and key = 'teacher'),
       'students.view', true) $$,
  '42501', null,
  'system roles cannot be edited directly');

select throws_ok(
  $$ select public.admin_reset_user_mfa(
       'bbbbbbbb-0000-0000-0000-000000000002',
       (select id from auth.users where email = 'admin_a_sec@edutrack.test')) $$,
  'P0002', null,
  'admin B cannot reset MFA of school A user');

select throws_ok(
  $$ select public.admin_assign_role(
       'bbbbbbbb-0000-0000-0000-000000000002',
       (select id from auth.users where email = 'admin_b_sec@edutrack.test'),
       'dddddddd-0000-0000-0000-000000000004') $$,
  'P0002', null,
  'admin B cannot assign role from school A');

select throws_ok(
  $$ select public.admin_send_password_reset(
       'bbbbbbbb-0000-0000-0000-000000000002',
       (select id from auth.users where email = 'admin_a_sec@edutrack.test')) $$,
  'P0002', null,
  'admin B cannot trigger password reset for school A user');

-- Authenticate as inviter_b_sec (holds only users.invite)
select tests.authenticate_as('inviter_b_sec@edutrack.test');
select set_config('request.jwt.claims',
  json_build_object(
    'sub', (select id from auth.users where email = 'inviter_b_sec@edutrack.test'),
    'role', 'authenticated',
    'aal', 'aal2'
  )::text, true);

select throws_ok(
  $$ select public.admin_invite_user(
       'bbbbbbbb-0000-0000-0000-000000000002',
       'escalated@edutrack.test', 'Escalated', 'director') $$,
  '42501', null,
  'user with only users.invite cannot invite as director');

select * from finish();
rollback;
