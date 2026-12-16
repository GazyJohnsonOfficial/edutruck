-- 0002_permissions.sql
-- Permission catalogue, default role templates and the role-to-permission
-- matrix from docs/permission-matrix.md, plus invite_user / set_membership_roles.

-- ---------------------------------------------------------------------------
-- Permission catalogue (module.action keys)
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive) values
  -- core and security
  ('school.settings.manage','core','Edit school settings',false),
  ('users.invite','core','Invite staff',false),
  ('users.manage','core','Manage users and memberships',true),
  ('roles.manage','core','Create and edit roles',true),
  ('audit.view','core','View the audit log',true),
  ('notifications.send','core','Send notices and messages',false),
  -- students
  ('students.view','students','View student records',false),
  ('students.create','students','Create students',false),
  ('students.edit','students','Edit students',false),
  ('students.import','students','Bulk import students',false),
  ('students.promote','students','Promote students between classes',false),
  ('students.documents.view','students','View student documents',true),
  ('guardians.link','students','Link guardians to students',false),
  ('guardians.verify','students','Verify guardian links',false),
  -- admissions
  ('admissions.view','admissions','View applicants',false),
  ('admissions.manage','admissions','Manage applications',false),
  ('admissions.decide','admissions','Decide applications',true),
  -- attendance
  ('attendance.take','attendance','Take the daily register',false),
  ('attendance.view','attendance','View attendance records',false),
  ('attendance.correct','attendance','Correct attendance records',true),
  -- academic setup
  ('calendar.manage','academics','Manage years, terms and holidays',false),
  ('classes.manage','academics','Manage levels, classes and streams',false),
  ('subjects.manage','academics','Manage subjects',false),
  ('grading.configure','academics','Configure grading schemes',false),
  ('assessments.setup','academics','Set up assessments and weights',false),
  -- marks and results
  ('marks.enter','academics','Enter marks for assigned classes',false),
  ('marks.submit','academics','Submit mark sheets',false),
  ('marks.review','academics','Review submitted marks',false),
  ('marks.approve','academics','Approve marks',true),
  ('marks.correction.request','academics','Request a mark correction',false),
  ('marks.correction.approve','academics','Approve mark corrections',true),
  ('results.view','academics','View term results',false),
  ('reportcards.preview','academics','Preview report cards',false),
  ('reportcards.publish','academics','Publish report cards',true),
  ('rankings.waive','academics','Waive ranking release rules',true),
  -- finance: billing
  ('fees.configure','finance','Configure fee items and structures',false),
  ('bills.generate','finance','Generate bills',false),
  ('statements.view','finance','View statements',false),
  ('discounts.request','finance','Request discounts and adjustments',false),
  ('discounts.approve','finance','Approve discounts and adjustments',true),
  -- finance: money in
  ('payments.record','finance','Record payments',false),
  ('payments.verify','finance','Verify payments',true),
  ('receipts.issue','finance','Issue receipts',false),
  ('refunds.request','finance','Request refunds',false),
  ('refunds.approve','finance','Approve refunds',true),
  ('recon.perform','finance','Perform daily reconciliation',false),
  ('recon.approve','finance','Sign off reconciliation',true),
  -- finance: money out
  ('expenses.create','finance','Record expenses',false),
  ('expenses.approve','finance','Approve expenses',true),
  ('purchases.request','finance','Request purchases',false),
  ('purchases.approve','finance','Approve purchases',true),
  ('suppliers.manage','finance','Manage suppliers',true),
  ('supplier.payments.make','finance','Pay suppliers',true),
  ('budgets.manage','finance','Manage budgets',false),
  ('finance.reports','finance','View finance reports',false),
  -- staff and hr
  ('staff.view','hr','View staff records',true),
  ('staff.manage','hr','Manage staff records',true),
  ('payroll.view','hr','View payroll',true),
  ('payroll.run','hr','Run payroll',true),
  ('leave.approve','hr','Approve leave',false),
  ('appraisal.manage','hr','Manage appraisals',false),
  ('training.manage','hr','Manage training records',false),
  -- welfare and safety
  ('welfare.view','welfare','View welfare records',true),
  ('welfare.write','welfare','Write welfare records',true),
  ('health.view','welfare','View health records',true),
  ('safeguarding.view','welfare','View safeguarding records',true),
  ('release.record','welfare','Record student releases',false),
  ('release.override','welfare','Override release rules',true),
  -- school store
  ('store.products.manage','store','Manage store products and prices',false),
  ('store.sell','store','Sell at the point of sale',false),
  ('store.session.manage','store','Manage store cashier sessions',false),
  ('store.stock.receive','store','Receive stock',false),
  ('store.stock.approve','store','Approve stock adjustments',false),
  ('store.stocktake','store','Run stocktakes',false),
  ('store.returns.approve','store','Approve returns',false),
  ('store.reports','store','View store reports',false),
  -- analytics
  ('dashboard.leadership','analytics','Leadership dashboard',false),
  ('dashboard.academic','analytics','Academic dashboard',false),
  ('dashboard.finance','analytics','Finance dashboard',false),
  ('reports.export','analytics','Export reports',false),
  ('reports.export.sensitive','analytics','Export sensitive reports',true),
  -- self service
  ('self.profile','self','View and edit own profile',false),
  ('self.leave','self','Request own leave',false),
  ('self.payslips','self','View own payslips',false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Role templates and the role-to-permission matrix
-- ---------------------------------------------------------------------------
create or replace function app.seed_school_roles(p_school uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.roles (school_id, key, name, is_system)
  select p_school, t.key, t.name, true
  from (values
    ('director','Director'),
    ('administrator','Administrator'),
    ('teacher','Teacher'),
    ('headteacher','Headteacher'),
    ('accountant','Accountant / Cashier'),
    ('hr','HR'),
    ('store_staff','Store Staff')
  ) as t(key, name)
  on conflict (school_id, key) do nothing;

  -- role -> permission grants, from the approved matrix
  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    -- self-service: every staff role
    ('teacher','self.profile'),('teacher','self.leave'),('teacher','self.payslips'),
    ('headteacher','self.profile'),('headteacher','self.leave'),('headteacher','self.payslips'),
    ('accountant','self.profile'),('accountant','self.leave'),('accountant','self.payslips'),
    ('hr','self.profile'),('hr','self.leave'),('hr','self.payslips'),
    ('store_staff','self.profile'),('store_staff','self.leave'),('store_staff','self.payslips'),
    ('administrator','self.profile'),('administrator','self.leave'),('administrator','self.payslips'),
    ('director','self.profile'),('director','self.leave'),('director','self.payslips'),

    -- director: oversight and approvals, little day-to-day entry
    ('director','audit.view'),
    ('director','admissions.view'),('director','admissions.decide'),
    ('director','students.view'),('director','attendance.view'),
    ('director','results.view'),('director','reportcards.preview'),
    ('director','staff.view'),('director','payroll.view'),
    ('director','discounts.approve'),('director','refunds.approve'),
    ('director','recon.approve'),('director','expenses.approve'),
    ('director','purchases.approve'),('director','release.override'),
    ('director','reports.export'),('director','reports.export.sensitive'),
    ('director','dashboard.leadership'),('director','dashboard.academic'),
    ('director','dashboard.finance'),('director','finance.reports'),

    -- administrator: school setup, users, students, guardians
    ('administrator','school.settings.manage'),
    ('administrator','users.invite'),('administrator','users.manage'),
    ('administrator','roles.manage'),
    ('administrator','notifications.send'),
    ('administrator','students.view'),('administrator','students.create'),
    ('administrator','students.edit'),('administrator','students.import'),
    ('administrator','students.promote'),('administrator','students.documents.view'),
    ('administrator','guardians.link'),('administrator','guardians.verify'),
    ('administrator','admissions.view'),('administrator','admissions.manage'),
    ('administrator','attendance.view'),
    ('administrator','calendar.manage'),('administrator','classes.manage'),
    ('administrator','notifications.send'),

    -- teacher: own assigned scope only (scope enforced by RLS; no blanket
    -- students.view — teachers reach students through teaches_student)
    ('teacher','attendance.take'),('teacher','attendance.view'),
    ('teacher','marks.enter'),('teacher','marks.submit'),
    ('teacher','marks.correction.request'),('teacher','results.view'),

    -- headteacher: review, approve, publish, configure academics
    ('headteacher','students.view'),('headteacher','attendance.view'),
    ('headteacher','calendar.manage'),('headteacher','classes.manage'),
    ('headteacher','subjects.manage'),('headteacher','grading.configure'),
    ('headteacher','assessments.setup'),
    ('headteacher','marks.review'),('headteacher','marks.approve'),
    ('headteacher','marks.correction.approve'),('headteacher','results.view'),
    ('headteacher','reportcards.preview'),('headteacher','reportcards.publish'),
    ('headteacher','rankings.waive'),
    ('headteacher','notifications.send'),('headteacher','admissions.view'),
    ('headteacher','dashboard.academic'),

    -- accountant / cashier: billing, money in, reconciliation, spending requests
    ('accountant','fees.configure'),('accountant','bills.generate'),
    ('accountant','statements.view'),('accountant','discounts.request'),
    ('accountant','payments.record'),('accountant','payments.verify'),
    ('accountant','receipts.issue'),('accountant','refunds.request'),
    ('accountant','recon.perform'),
    ('accountant','expenses.create'),('accountant','purchases.request'),
    ('accountant','suppliers.manage'),('accountant','supplier.payments.make'),
    ('accountant','budgets.manage'),('accountant','finance.reports'),
    ('accountant','dashboard.finance'),('accountant','reports.export'),
    ('accountant','store.reports'),

    -- hr
    ('hr','staff.view'),('hr','staff.manage'),
    ('hr','payroll.view'),('hr','payroll.run'),
    ('hr','leave.approve'),('hr','appraisal.manage'),('hr','training.manage'),

    -- store staff
    ('store_staff','store.products.manage'),('store_staff','store.sell'),
    ('store_staff','store.session.manage'),('store_staff','store.stock.receive'),
    ('store_staff','store.stocktake'),('store_staff','store.reports'),
    ('store_staff','store.returns.approve')
  ) as g(role_key, permission_key)
    on r.school_id = p_school and r.key = g.role_key
  on conflict (role_id, permission_key) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- School provisioning helpers
-- ---------------------------------------------------------------------------
create or replace function app.seed_school_defaults(p_school uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.seed_school_roles(p_school);

  insert into public.school_settings (school_id) values (p_school)
    on conflict (school_id) do nothing;

  insert into public.feature_flags (school_id, key, enabled) values
    (p_school, 'academics', true),
    (p_school, 'finance', true),
    (p_school, 'store', false),
    (p_school, 'admissions', false),
    (p_school, 'hr', false),
    (p_school, 'welfare', false)
  on conflict (school_id, key) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- User administration RPCs
-- ---------------------------------------------------------------------------
-- A caller may assign a role if they hold every permission it grants, or if
-- they hold users.manage (user administration is delegated wholesale — without
-- this, no role could ever invite a teacher, since admins don't hold marks.*).
create or replace function app.role_grants_within_caller(p_school uuid, p_role_ids uuid[])
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_permission(p_school, 'users.manage')
    or not exists (
      select 1
      from role_permissions rp
      join roles r on r.id = rp.role_id
      where r.school_id = p_school
        and r.id = any(p_role_ids)
        and not app.has_permission(p_school, rp.permission_key)
    );
$$;

-- Invite an existing auth user into a school. The Edge Function
-- invite-user creates the auth.users row first, then calls this.
create or replace function public.invite_user(
  p_school uuid,
  p_user uuid,
  p_email text,
  p_full_name text,
  p_role_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_membership uuid;
begin
  if not app.has_permission(p_school, 'users.invite') then
    raise exception 'missing permission: users.invite' using errcode = '42501';
  end if;
  if p_role_ids is null or coalesce(array_length(p_role_ids, 1), 0) = 0 then
    raise exception 'at least one role is required' using errcode = '22023';
  end if;
  if not app.role_grants_within_caller(p_school, p_role_ids) then
    raise exception 'cannot assign roles with permissions you do not hold'
      using errcode = '42501';
  end if;

  -- profile row (kind staff). Email kept in sync.
  insert into public.profiles (id, full_name, email, kind)
  values (p_user, coalesce(nullif(p_full_name, ''), 'Staff member'), p_email, 'staff')
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = coalesce(public.profiles.email, excluded.email);

  insert into public.school_memberships (school_id, user_id, status, invited_by)
  values (p_school, p_user, 'invited', (select auth.uid()))
  on conflict (school_id, user_id) do nothing
  returning id into v_membership;

  if v_membership is null then
    select id into v_membership from public.school_memberships
      where school_id = p_school and user_id = p_user;
  end if;

  insert into public.membership_roles (school_id, membership_id, role_id)
  select p_school, v_membership, rid
  from unnest(p_role_ids) as rid
  on conflict do nothing;

  -- enqueue invite email through the outbox (idempotent per membership)
  insert into public.outbox (school_id, channel, to_address, template_key, payload, idempotency_key)
  values (p_school, 'email', p_email, 'staff_invite',
          jsonb_build_object('membership_id', v_membership, 'school_id', p_school),
          'invite:' || v_membership::text)
  on conflict (idempotency_key) do nothing;

  perform app.audit_event(p_school, 'user.invited', 'school_memberships', v_membership::text,
    null, jsonb_build_object('user_id', p_user, 'role_ids', p_role_ids));
  return v_membership;
end $$;

-- Replace the roles on a membership.
create or replace function public.set_membership_roles(
  p_membership uuid,
  p_role_ids uuid[]
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_school uuid;
begin
  select school_id into v_school from public.school_memberships where id = p_membership;
  if v_school is null then
    raise exception 'membership not found' using errcode = 'P0001';
  end if;
  if not app.has_permission(v_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;
  if not app.role_grants_within_caller(v_school, p_role_ids) then
    raise exception 'cannot assign roles with permissions you do not hold'
      using errcode = '42501';
  end if;

  delete from public.membership_roles where membership_id = p_membership;
  insert into public.membership_roles (school_id, membership_id, role_id)
  select v_school, p_membership, rid
  from unnest(p_role_ids) as rid
  on conflict do nothing;

  perform app.audit_event(v_school, 'membership.roles_changed', 'school_memberships',
    p_membership::text, null, jsonb_build_object('role_ids', p_role_ids));
end $$;

revoke execute on function app.role_grants_within_caller(uuid, uuid[]) from public, anon;
grant execute on function app.role_grants_within_caller(uuid, uuid[]) to authenticated, service_role;
revoke execute on function app.seed_school_roles(uuid) from public, anon;
grant execute on function app.seed_school_roles(uuid) to service_role;
revoke execute on function app.seed_school_defaults(uuid) from public, anon;
grant execute on function app.seed_school_defaults(uuid) to service_role;
revoke execute on function public.invite_user(uuid, uuid, text, text, uuid[]) from public, anon;
grant execute on function public.invite_user(uuid, uuid, text, text, uuid[]) to authenticated;
revoke execute on function public.set_membership_roles(uuid, uuid[]) from public, anon;
grant execute on function public.set_membership_roles(uuid, uuid[]) to authenticated;

-- Accept an invite: the invited user activates their own membership.
create or replace function public.accept_invite(p_membership uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_school uuid; v_user uuid; v_status text;
begin
  select school_id, user_id, status into v_school, v_user, v_status
  from public.school_memberships where id = p_membership;
  if v_school is null then raise exception 'membership not found' using errcode = 'P0001'; end if;
  if v_user <> (select auth.uid()) then
    raise exception 'cannot accept another user''s invite' using errcode = '42501';
  end if;
  if v_status <> 'invited' then
    raise exception 'membership is not pending' using errcode = 'P0001';
  end if;
  update public.school_memberships set status = 'active' where id = p_membership;
  perform app.audit_event(v_school, 'membership.accepted', 'school_memberships',
    p_membership::text);
end $$;

revoke execute on function public.accept_invite(uuid) from public, anon;
grant execute on function public.accept_invite(uuid) to authenticated;
