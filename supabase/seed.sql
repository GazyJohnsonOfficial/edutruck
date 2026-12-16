-- seed.sql — fictional data only. Never put real school data here.
-- Runs on `supabase db reset` and `supabase start` (local + staging only).

-- ---------------------------------------------------------------------------
-- Demo auth users (password: DemoPass123!)
-- ---------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-000000000000',
   'authenticated','authenticated','director@school-a.test',
   crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}','{"full_name":"Ama Director"}'),
  ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-000000000000',
   'authenticated','authenticated','admin@school-a.test',
   crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}','{"full_name":"Kofi Admin"}'),
  ('33333333-3333-3333-3333-333333333333','00000000-0000-0000-0000-000000000000',
   'authenticated','authenticated','teacher@school-a.test',
   crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}','{"full_name":"Efua Teacher"}'),
  ('44444444-4444-4444-4444-444444444444','00000000-0000-0000-0000-000000000000',
   'authenticated','authenticated','head@school-a.test',
   crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}','{"full_name":"Yaw Headteacher"}'),
  ('55555555-5555-5555-5555-555555555555','00000000-0000-0000-0000-000000000000',
   'authenticated','authenticated','accountant@school-a.test',
   crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}','{"full_name":"Abena Accountant"}'),
  ('66666666-6666-6666-6666-666666666666','00000000-0000-0000-0000-000000000000',
   'authenticated','authenticated','admin@school-b.test',
   crypt('DemoPass123!', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}','{"full_name":"Nana Admin B"}')
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.email,
       jsonb_build_object('sub', u.id::text, 'email', u.email),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@school-%.test'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Two fictional schools
-- ---------------------------------------------------------------------------
insert into public.schools (id, name, slug, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001','Great Step Academy','great-step-academy','active'),
  ('bbbbbbbb-0000-0000-0000-000000000002','Riverside Academy','riverside-academy','active')
on conflict (id) do nothing;

select app.seed_school_defaults('aaaaaaaa-0000-0000-0000-000000000001');
select app.seed_school_defaults('bbbbbbbb-0000-0000-0000-000000000002');

-- profiles + memberships for demo users
insert into public.profiles (id, full_name, email, kind, is_active) values
  ('11111111-1111-1111-1111-111111111111','Ama Director','director@school-a.test','staff',true),
  ('22222222-2222-2222-2222-222222222222','Kofi Admin','admin@school-a.test','staff',true),
  ('33333333-3333-3333-3333-333333333333','Efua Teacher','teacher@school-a.test','staff',true),
  ('44444444-4444-4444-4444-444444444444','Yaw Headteacher','head@school-a.test','staff',true),
  ('55555555-5555-5555-5555-555555555555','Abena Accountant','accountant@school-a.test','staff',true),
  ('66666666-6666-6666-6666-666666666666','Nana Admin B','admin@school-b.test','staff',true)
on conflict (id) do nothing;

do $$
declare
  v_school_a uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_school_b uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
begin
  -- memberships (active so demo users can sign in immediately)
  insert into public.school_memberships (school_id, user_id, status) values
    (v_school_a,'11111111-1111-1111-1111-111111111111','active'),
    (v_school_a,'22222222-2222-2222-2222-222222222222','active'),
    (v_school_a,'33333333-3333-3333-3333-333333333333','active'),
    (v_school_a,'44444444-4444-4444-4444-444444444444','active'),
    (v_school_a,'55555555-5555-5555-5555-555555555555','active'),
    (v_school_b,'66666666-6666-6666-6666-666666666666','active')
  on conflict (school_id, user_id) do nothing;

  -- role assignments
  insert into public.membership_roles (school_id, membership_id, role_id)
  select m.school_id, m.id, r.id
  from public.school_memberships m
  join public.roles r on r.school_id = m.school_id
  where (m.user_id = '11111111-1111-1111-1111-111111111111' and r.key = 'director')
     or (m.user_id = '22222222-2222-2222-2222-222222222222' and r.key = 'administrator')
     or (m.user_id = '33333333-3333-3333-3333-333333333333' and r.key = 'teacher')
     or (m.user_id = '44444444-4444-4444-4444-444444444444' and r.key = 'headteacher')
     or (m.user_id = '55555555-5555-5555-5555-555555555555' and r.key = 'accountant')
     or (m.user_id = '66666666-6666-6666-6666-666666666666' and r.key = 'administrator')
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Academic structure for school A: levels, classes, year, terms
-- ---------------------------------------------------------------------------
do $$
declare
  v_a uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_b uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  v_year uuid := gen_random_uuid();
  v_t1 uuid := gen_random_uuid();
  v_t2 uuid := gen_random_uuid();
  v_t3 uuid := gen_random_uuid();
  v_kg uuid; v_pri uuid; v_jhs uuid;
  v_l record;
begin
  insert into public.levels (school_id, name, ordinal) values
    (v_a,'KG',1),(v_a,'Primary',2),(v_a,'JHS',3)
  on conflict do nothing;

  insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_current)
  values (v_year, v_a, '2025/2026', '2025-09-08', '2026-07-31', true)
  on conflict do nothing;
  -- on re-runs the insert is skipped (one-current-year rule); resolve the real id
  select id into v_year from public.academic_years
    where school_id = v_a and name = '2025/2026';

  insert into public.terms (id, school_id, academic_year_id, name, ordinal, starts_on, ends_on, next_term_begins_on)
  values
    (v_t1, v_a, v_year, 'Term 1', 1, '2025-09-08', '2025-12-19', '2026-01-07'),
    (v_t2, v_a, v_year, 'Term 2', 2, '2026-01-07', '2026-04-10', '2026-04-27'),
    (v_t3, v_a, v_year, 'Term 3', 3, '2026-04-27', '2026-07-31', null)
  on conflict do nothing;

  -- classes per level (name + stream unique)
  for v_l in
    select l.id as level_id, l.name as level_name
    from public.levels l where l.school_id = v_a
  loop
    if v_l.level_name = 'KG' then
      insert into public.classes (school_id, level_id, name, stream)
      select v_a, v_l.level_id, c, '' from unnest(array['KG 1','KG 2']) c
      on conflict do nothing;
    elsif v_l.level_name = 'Primary' then
      insert into public.classes (school_id, level_id, name, stream)
      select v_a, v_l.level_id, c, '' from unnest(array['Basic 1','Basic 2','Basic 3','Basic 4','Basic 5','Basic 6']) c
      on conflict do nothing;
    else
      insert into public.classes (school_id, level_id, name, stream)
      select v_a, v_l.level_id, c, '' from unnest(array['JHS 1','JHS 2','JHS 3']) c
      on conflict do nothing;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Fictional students + guardians for school A
-- ---------------------------------------------------------------------------
do $$
declare
  v_a uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_year uuid;
  v_class record;
  v_first text[] := array['Ama','Kwame','Akosua','Kofi','Abena','Yaw','Efua','Kojo','Adwoa','Fiifi','Maame','Kwesi','Esi','Nana','Akua','Selorm'];
  v_last  text[] := array['Mensah','Osei','Boateng','Asante','Owusu','Appiah','Darko','Amoah','Tetteh','Quaye'];
  i int; j int; sid uuid; gid uuid; adm text;
begin
  select id into v_year from public.academic_years
    where school_id = v_a and is_current;

  for v_class in
    select c.id, c.name from public.classes c
    where c.school_id = v_a and c.name in ('KG 1','Basic 1','Basic 4','JHS 1')
  loop
    for i in 1..8 loop
      sid := gen_random_uuid();
      adm := 'GSA-' || lpad((1000 + (i) + (length(v_class.name) * 10))::text, 5, '0');
      insert into public.students
        (id, school_id, admission_no, first_name, last_name, dob, gender, status, enrolled_on)
      values (sid, v_a, adm,
        v_first[1 + (i % array_length(v_first,1))],
        v_last[1 + ((i + length(v_class.name)) % array_length(v_last,1))],
        ('2014-01-01'::date + (i * 37)),
        case when i % 2 = 0 then 'female' else 'male' end,
        'active', '2025-09-08')
      on conflict (school_id, admission_no) do nothing;

      insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status)
      select v_a, sid, v_year, v_class.id, 'enrolled'
      where exists (select 1 from public.students s where s.id = sid and s.school_id = v_a)
      on conflict do nothing;

      -- skip guardian fixtures if the student row already existed
      if not exists (select 1 from public.students s where s.id = sid) then
        continue;
      end if;

      -- one guardian per student (verified for even i)
      gid := gen_random_uuid();
      insert into public.guardians
        (id, school_id, full_name, phone_e164, email)
      values (gid, v_a,
        'Guardian of ' || v_class.name || ' ' || i,
        '+23324' || lpad((1000000 + i + length(v_class.name) * 100)::text, 7, '0'),
        null)
      on conflict do nothing;

      insert into public.student_guardians
        (school_id, student_id, guardian_id, relationship, is_primary, is_fee_payer,
         can_pickup, verification_status, verified_by, verified_at, verification_method)
      values (v_a, sid, gid, 'guardian', true, true, true,
        case when i % 2 = 0 then 'verified' else 'pending' end,
        case when i % 2 = 0 then '22222222-2222-2222-2222-222222222222'::uuid else null end,
        case when i % 2 = 0 then now() else null end,
        case when i % 2 = 0 then 'in_person' else null end)
      on conflict do nothing;
    end loop;
  end loop;

  -- a couple of fee items + a structure for school A
  insert into public.fee_items (id, school_id, code, name, is_optional) values
    (gen_random_uuid(), v_a, 'TUIT', 'Tuition', false),
    (gen_random_uuid(), v_a, 'PTA',  'PTA Levy', false),
    (gen_random_uuid(), v_a, 'FEED', 'Feeding', true)
  on conflict do nothing;
end $$;

-- school B gets a minimal footprint for isolation tests
insert into public.levels (school_id, name, ordinal)
select 'bbbbbbbb-0000-0000-0000-000000000002','Primary',1
on conflict do nothing;
