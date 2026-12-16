-- Parent scope: a guardian sees only children with a VERIFIED link.
-- Pending links and other children in the same school stay invisible.
begin;
select plan(4);

select tests.create_supabase_user('parent@edutrack.test');

insert into public.schools (id, name, slug) values
  ('aaaaaaaa-0000-0000-0000-000000000001','School A','school-a');
select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000001');

-- guardian profile bound to the parent's auth user
insert into public.profiles (id, full_name, email, phone_e164, kind)
select id, 'Parent One', 'parent@edutrack.test', '+233240000001', 'guardian'
from auth.users where email = 'parent@edutrack.test';

insert into public.guardians (id, school_id, full_name, phone_e164, user_id)
select '99999999-0000-0000-0000-000000000001',
       'aaaaaaaa-0000-0000-0000-000000000001',
       'Parent One', '+233240000001', id
from auth.users where email = 'parent@edutrack.test';

-- three students in the same school
insert into public.students (id, school_id, admission_no, first_name, last_name) values
  ('aaaa0000-0000-0000-0000-0000000000a1','aaaaaaaa-0000-0000-0000-000000000001','P-001','Child','Verified'),
  ('aaaa0000-0000-0000-0000-0000000000a2','aaaaaaaa-0000-0000-0000-000000000001','P-002','Child','Pending'),
  ('aaaa0000-0000-0000-0000-0000000000a3','aaaaaaaa-0000-0000-0000-000000000001','P-003','Child','Unlinked');

insert into public.student_guardians
  (school_id, student_id, guardian_id, relationship, verification_status, verified_at)
values
  ('aaaaaaaa-0000-0000-0000-000000000001','aaaa0000-0000-0000-0000-0000000000a1',
   '99999999-0000-0000-0000-000000000001','mother','verified', now()),
  ('aaaaaaaa-0000-0000-0000-000000000001','aaaa0000-0000-0000-0000-0000000000a2',
   '99999999-0000-0000-0000-000000000001','mother','pending', null);

select tests.authenticate_as('parent@edutrack.test');

select is(
  (select count(*)::int from students), 1,
  'parent sees exactly one student');

select is(
  (select id from students limit 1),
  'aaaa0000-0000-0000-0000-0000000000a1'::uuid,
  'the visible student is the verified child');

select ok(
  app.is_guardian_of('aaaaaaaa-0000-0000-0000-000000000001',
                     'aaaa0000-0000-0000-0000-0000000000a1'::uuid),
  'is_guardian_of true for verified link');

select ok(
  not app.is_guardian_of('aaaaaaaa-0000-0000-0000-000000000001',
                         'aaaa0000-0000-0000-0000-0000000000a2'::uuid),
  'is_guardian_of false for pending link');

select * from finish();
rollback;
