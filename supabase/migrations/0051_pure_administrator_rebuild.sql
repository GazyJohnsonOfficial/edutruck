-- 0051_pure_administrator_rebuild.sql
-- Re-aligns Administrator RBAC strictly with the School Administrator & Office Records role:
--   - Strips Headteacher (marks approval/reopening, corrections approval, grading policy,
--     results processing, report card publishing/withdrawing, term closing/locking, student
--     suspension/withdrawal/graduation decisions), Finance, and Teacher-only permissions
--     from `administrator`.
--   - Re-hardens Headteacher/Finance RPCs so Administrator cannot call them directly.
--   - Adds pure-Administrator workflow tables & RPCs:
--       * student_status_requests (prepare for Headteacher, apply after approval)
--       * promotion_batches + promotion_batch_items (build list -> Headteacher approves -> Admin applies)
--       * student_record_corrections (audited profile fixes requiring doc + reason for name/DOB)
--       * school_houses_groups (Houses, clubs & groups)
--       * generated_letters (numbered enrolment, introduction & attendance letters)
--       * access_reviews (persisted periodic role & user access review checklists)
--       * support_requests (platform support requests with page & status)
--       * attendance correction window routing (apply inside window, forward outside window)
--       * bulk/policy notice approval request + guardian phone change MFA check
--       * admin_workspace_extras(p_school) consolidated feed

begin;

-- ---------------------------------------------------------------------------
-- 1. Pure Administrator & Headteacher permission catalogue additions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, module, description, is_sensitive) values
  ('students.status.record', 'students', 'Record student status decisions made by Headteacher', false),
  ('students.status.decide', 'students', 'Decide student suspension, withdrawal, graduation, or reinstatement', true),
  ('students.promote.apply', 'students', 'Apply Headteacher-approved year-end promotion list', true),
  ('guardians.unlink', 'guardians', 'Unlink a guardian from a student with audited reason', true),
  ('guardians.collectors', 'guardians', 'Manage authorised student collectors', false),
  ('reports.view', 'reports', 'View administrator and school reports', false),
  ('reports.contacts.export', 'reports', 'Export guardian contact details', true),
  ('terms.close', 'academics', 'Close and lock an academic term (Headteacher)', true),
  ('terms.unlock', 'academics', 'Unlock a locked term (Owner)', true),
  ('results.process', 'academics', 'Compute term averages and class rankings (Headteacher)', false),
  ('grading.edit', 'academics', 'Modify grading schemes and bands (Headteacher)', false),
  ('reportcards.withdraw', 'academics', 'Withdraw published report cards (Headteacher)', false),
  ('thresholds.edit', 'settings', 'Modify approval thresholds (Owner)', true),
  ('notices.bulk.request', 'comms', 'Submit bulk or policy notices for Headteacher approval', false),
  ('inbox.manage', 'comms', 'Manage office inbox threads and escalate to Headteacher', false),
  ('templates.edit', 'comms', 'Manage message and letter templates', false),
  ('letters.generate', 'comms', 'Generate numbered office letters and certificates', false),
  ('attendance.corrections.apply', 'attendance', 'Apply attendance corrections inside correction window', false),
  ('access.review', 'users', 'Complete periodic user and role access reviews', false),
  ('settings.operational.edit', 'settings', 'Update school operational settings', true),
  ('settings.view', 'settings', 'View operational school settings', false),
  ('integrations.view', 'settings', 'View messaging, email, and payment integration status', false),
  ('audit.view.own-scope', 'oversight', 'View audit trail for administrator-managed records', false),
  ('dataquality.view', 'oversight', 'View school data quality issues', false),
  ('fees.status.view', 'finance', 'View student fee cleared flag only', false),
  ('support.requests', 'oversight', 'Submit platform support tickets', false)
on conflict (key) do nothing;

-- Ensure existing Headteacher / Director roles hold leadership/headteacher powers before stripping Admin
insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'marks.approve', 'marks.reopen', 'marks.review', 'marks.correction.approve',
  'results.process', 'results.view',
  'reportcards.preview', 'reportcards.publish', 'reportcards.withdraw',
  'grading.configure', 'grading.edit',
  'terms.close', 'students.status.decide', 'admissions.decide',
  'attendance.correct', 'attendance.view', 'rankings.waive'
]) as k
where r.key in ('headteacher', 'director')
on conflict (role_id, permission_key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array['terms.unlock', 'thresholds.edit']) as k
where r.key = 'director'
on conflict (role_id, permission_key) do nothing;

-- Strip every forbidden Headteacher, Finance, and Teacher-only permission from Administrator
delete from public.role_permissions rp
using public.roles r
where rp.role_id = r.id
  and (r.key = 'administrator' or r.name = 'Administrator')
  and rp.permission_key in (
    'marks.approve', 'marks.reopen', 'marks.review', 'marks.review.class',
    'marks.submit', 'marks.import', 'marks.enter', 'marks.view',
    'marks.correction.request', 'marks.correction.approve',
    'grading.configure', 'grading.edit',
    'results.process',
    'reportcards.publish', 'reportcards.withdraw', 'reportcards.manage',
    'reportcards.preview', 'reportcards.preview.class',
    'rankings.waive',
    'terms.close', 'terms.unlock',
    'students.status.decide', 'admissions.decide',
    'fees.configure', 'fees.request', 'fees.view', 'finance.fees',
    'payments.record', 'payments.verify', 'receipts.issue',
    'discounts.request', 'discounts.approve', 'refunds.request', 'refunds.approve',
    'bills.generate', 'statements.view', 'finance.reports',
    'payroll.view', 'payroll.run', 'staff.manage', 'thresholds.edit',
    'attendance.approve', 'attendance.take', 'attendance.take.period',
    'attendance.corrections.request',
    'behaviour.record', 'remarks.class', 'remarks.subject',
    'performance.view.assigned', 'performance.positions.view',
    'messages.staff', 'messages.parents.class', 'messages.parents.assigned',
    'reports.view.own', 'reports.export.own',
    'students.view.assigned', 'students.view.class', 'guardians.view.class'
  );

-- Grant clean pure-Administrator permissions
insert into public.role_permissions (role_id, permission_key)
select r.id, k
from public.roles r
cross join unnest(array[
  'dashboard.admin',
  'school.settings.manage',
  'settings.operational.edit',
  'settings.view',
  'integrations.view',
  'students.view', 'students.create', 'students.edit', 'students.import',
  'students.documents.view', 'students.promote', 'students.promote.apply',
  'students.status.record',
  'admissions.view', 'admissions.manage',
  'guardians.view', 'guardians.link', 'guardians.verify', 'guardians.unlink', 'guardians.collectors',
  'classes.view', 'classes.manage', 'subjects.manage', 'assessments.setup',
  'calendar.view', 'calendar.manage',
  'users.view', 'users.invite', 'users.manage', 'roles.manage', 'access.review', 'staff.view',
  'notices.view', 'notices.send', 'notices.bulk.request', 'notifications.send',
  'inbox.manage', 'templates.edit', 'letters.generate',
  'attendance.view', 'attendance.edit', 'attendance.record', 'attendance.corrections.apply',
  'results.view', 'reportcards.print',
  'reports.view', 'reports.export', 'reports.contacts.export', 'reports.schedule',
  'audit.view', 'audit.view.own-scope',
  'data.quality.view', 'dataquality.view', 'data.quality.manage',
  'fees.status.view',
  'support.requests',
  'self.profile', 'self.leave', 'self.payslips'
]) as k
where r.key = 'administrator' or r.name = 'Administrator'
on conflict (role_id, permission_key) do nothing;

-- Keep app.seed_school_roles aligned for all future schools
create or replace function app.seed_school_roles(p_school uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

  insert into public.role_permissions (role_id, permission_key)
  select r.id, g.permission_key
  from public.roles r
  join (values
    ('teacher','self.profile'),('teacher','self.leave'),('teacher','self.payslips'),
    ('headteacher','self.profile'),('headteacher','self.leave'),('headteacher','self.payslips'),
    ('accountant','self.profile'),('accountant','self.leave'),('accountant','self.payslips'),
    ('hr','self.profile'),('hr','self.leave'),('hr','self.payslips'),
    ('store_staff','self.profile'),('store_staff','self.leave'),('store_staff','self.payslips'),
    ('administrator','self.profile'),('administrator','self.leave'),('administrator','self.payslips'),
    ('director','self.profile'),('director','self.leave'),('director','self.payslips'),

    ('director','audit.view'),
    ('director','admissions.view'),('director','admissions.decide'),
    ('director','students.view'),('director','attendance.view'),
    ('director','results.view'),('director','reportcards.preview'),
    ('director','staff.view'),('director','payroll.view'),
    ('director','discounts.approve'),('director','refunds.approve'),
    ('director','recon.approve'),('director','expenses.approve'),
    ('director','purchases.approve'),('director','release.override'),
    ('director','reports.export'),('director','reports.export.sensitive'),
    ('director','reports.schedule'),('director','delegations.manage'),
    ('director','notifications.send'),
    ('director','dashboard.leadership'),('director','dashboard.academic'),
    ('director','dashboard.finance'),('director','finance.reports'),
    ('director','terms.unlock'),('director','thresholds.edit'),

    -- Pure School Administrator permission set (Section 13)
    ('administrator','dashboard.admin'),
    ('administrator','school.settings.manage'),('administrator','settings.operational.edit'),
    ('administrator','settings.view'),('administrator','integrations.view'),
    ('administrator','users.view'),('administrator','users.invite'),('administrator','users.manage'),
    ('administrator','roles.manage'),('administrator','access.review'),('administrator','staff.view'),
    ('administrator','notices.view'),('administrator','notices.send'),('administrator','notices.bulk.request'),
    ('administrator','notifications.send'),('administrator','inbox.manage'),
    ('administrator','templates.edit'),('administrator','letters.generate'),
    ('administrator','students.view'),('administrator','students.create'),('administrator','students.edit'),
    ('administrator','students.import'),('administrator','students.documents.view'),
    ('administrator','students.promote'),('administrator','students.promote.apply'),
    ('administrator','students.status.record'),
    ('administrator','guardians.view'),('administrator','guardians.link'),
    ('administrator','guardians.verify'),('administrator','guardians.unlink'),('administrator','guardians.collectors'),
    ('administrator','admissions.view'),('administrator','admissions.manage'),
    ('administrator','attendance.view'),('administrator','attendance.edit'),
    ('administrator','attendance.record'),('administrator','attendance.corrections.apply'),
    ('administrator','calendar.view'),('administrator','calendar.manage'),
    ('administrator','classes.view'),('administrator','classes.manage'),
    ('administrator','subjects.manage'),('administrator','assessments.setup'),
    ('administrator','results.view'),('administrator','reportcards.print'),
    ('administrator','reports.view'),('administrator','reports.export'),
    ('administrator','reports.contacts.export'),('administrator','reports.schedule'),
    ('administrator','audit.view'),('administrator','audit.view.own-scope'),
    ('administrator','data.quality.view'),('administrator','dataquality.view'),('administrator','data.quality.manage'),
    ('administrator','fees.status.view'),('administrator','support.requests'),

    ('teacher','attendance.take'),('teacher','attendance.view'),
    ('teacher','attendance.corrections.request'),
    ('teacher','students.view.assigned'),('teacher','students.view.class'),
    ('teacher','guardians.view.class'),
    ('teacher','marks.enter'),('teacher','marks.import'),
    ('teacher','marks.submit'),('teacher','marks.review.class'),
    ('teacher','marks.correction.request'),('teacher','results.view'),
    ('teacher','remarks.subject'),('teacher','remarks.class'),
    ('teacher','behaviour.record'),('teacher','reportcards.preview.class'),
    ('teacher','messages.staff'),('teacher','messages.parents.class'),
    ('teacher','performance.view.assigned'),
    ('teacher','reports.view.own'),('teacher','reports.export.own'),

    ('headteacher','students.view'),('headteacher','attendance.view'),
    ('headteacher','attendance.correct'),
    ('headteacher','marks.review'),('headteacher','marks.approve'),('headteacher','marks.reopen'),
    ('headteacher','marks.correction.approve'),('headteacher','results.view'),('headteacher','results.process'),
    ('headteacher','reportcards.preview'),('headteacher','reportcards.publish'),('headteacher','reportcards.withdraw'),
    ('headteacher','rankings.waive'),('headteacher','grading.configure'),('headteacher','grading.edit'),
    ('headteacher','terms.close'),('headteacher','students.status.decide'),('headteacher','admissions.decide'),
    ('headteacher','dashboard.academic'),('headteacher','staff.view'),
    ('headteacher','audit.view'),('headteacher','notifications.send'),

    ('accountant','students.view'),('accountant','fees.configure'),('accountant','bills.generate'),
    ('accountant','statements.view'),('accountant','discounts.request'),
    ('accountant','payments.record'),('accountant','payments.verify'),('accountant','receipts.issue'),
    ('accountant','refunds.request'),('accountant','recon.perform'),
    ('accountant','expenses.create'),('accountant','purchases.request'),
    ('accountant','suppliers.manage'),('accountant','supplier.payments.make'),
    ('accountant','budgets.manage'),('accountant','dashboard.finance'),('accountant','finance.reports'),

    ('hr','staff.view'),('hr','staff.manage'),('hr','payroll.view'),('hr','payroll.run'),
    ('hr','leave.approve'),('hr','appraisal.manage'),('hr','training.manage'),

    ('store_staff','students.view'),('store_staff','store.products.manage'),('store_staff','store.sell'),
    ('store_staff','store.session.manage'),('store_staff','store.stock.receive'),
    ('store_staff','store.stocktake'),('store_staff','store.reports')
  ) as g(role_key, permission_key) on g.role_key = r.key
  join public.permissions p on p.key = g.permission_key
  where r.school_id = p_school
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Enforce strict Headteacher / Owner / Finance boundaries on legacy RPCs
-- ---------------------------------------------------------------------------
create or replace function public.admin_return_mark_sheet(
  p_school uuid, p_mark_sheet_id uuid, p_comments text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.approve') then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;
  update public.mark_sheets
  set status = 'returned', reviewed_by = (select auth.uid()), reviewed_at = now(), review_comment = p_comments, updated_at = now()
  where id = p_mark_sheet_id and school_id = p_school;
end $$;

create or replace function public.admin_reopen_mark_sheet(
  p_school uuid, p_mark_sheet_id uuid, p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.reopen') then
    raise exception 'missing permission: marks.reopen' using errcode = '42501';
  end if;
  update public.mark_sheets
  set status = 'draft', review_comment = p_reason, updated_at = now()
  where id = p_mark_sheet_id and school_id = p_school;
  perform app.audit_event(p_school, 'marks.reopen', 'mark_sheets', p_mark_sheet_id::text, null, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.admin_review_mark_sheet(
  p_school uuid, p_sheet uuid, p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (app.has_permission(p_school, 'marks.review') or app.has_permission(p_school, 'marks.approve')) then
    raise exception 'missing permission: marks.review' using errcode = '42501';
  end if;
  update public.mark_sheets
  set status = 'reviewed', reviewed_by = (select auth.uid()), reviewed_at = now(), review_comment = p_comment, updated_at = now()
  where id = p_sheet and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_set_mark_state(
  p_school uuid, p_sheet uuid, p_student uuid, p_state text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (app.has_permission(p_school, 'marks.review') or app.has_permission(p_school, 'marks.approve')) then
    raise exception 'missing permission: marks.approve' using errcode = '42501';
  end if;
  update public.marks
  set status = case lower(p_state) when 'absent' then 'absent_approved' else 'not_assessed' end,
      score = null,
      updated_at = now()
  where sheet_id = p_sheet and student_id = p_student and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_approve_correction(
  p_school uuid, p_request uuid, p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request public.correction_requests%rowtype;
  v_requester_user uuid;
begin
  if not app.has_permission(p_school, 'marks.correction.approve') then
    raise exception 'missing permission: marks.correction.approve' using errcode = '42501';
  end if;
  select * into v_request from public.correction_requests where id = p_request and school_id = p_school for update;
  if v_request.id is null then raise exception 'request not found' using errcode = 'P0002'; end if;
  if v_request.status <> 'pending' then raise exception 'request already decided' using errcode = '22023'; end if;
  select sm.user_id into v_requester_user from public.school_memberships sm where sm.id = v_request.requested_by and sm.school_id = p_school;
  if v_request.requested_by = (select auth.uid()) or v_requester_user = (select auth.uid()) then
    raise exception 'approver cannot be the requester' using errcode = '42501';
  end if;

  update public.marks m
  set score = v_request.new_score, status = case when v_request.new_score is null then 'not_assessed' else 'entered' end, updated_at = now()
  from public.mark_sheets ms
  join public.class_subjects cs on cs.id = ms.class_subject_id and cs.school_id = ms.school_id
  where m.sheet_id = ms.id and m.school_id = p_school and m.student_id = v_request.student_id
    and cs.subject_id = v_request.subject_id
    and (v_request.assessment_id is null or m.assessment_id = v_request.assessment_id);

  update public.correction_requests
  set status = 'approved', reviewed_by = app.current_membership_id(p_school), reviewed_at = now(), review_comment = p_comment
  where id = p_request;

  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_reject_correction(
  p_school uuid, p_request uuid, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'marks.correction.approve') then
    raise exception 'missing permission: marks.correction.approve' using errcode = '42501';
  end if;
  update public.correction_requests
  set status = 'rejected', reviewed_by = app.current_membership_id(p_school), reviewed_at = now(), review_comment = p_reason
  where id = p_request and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_lock_term(
  p_school uuid, p_term uuid, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'terms.close') then
    raise exception 'missing permission: terms.close' using errcode = '42501';
  end if;
  update public.terms set status = 'locked', locked_at = now(), locked_by = app.current_membership_id(p_school)
  where id = p_term and school_id = p_school;
  perform app.audit_event(p_school, 'lock_term', 'terms', p_term::text, null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_unlock_term(
  p_school uuid, p_term uuid, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'terms.unlock') then
    raise exception 'missing permission: terms.unlock' using errcode = '42501';
  end if;
  update public.terms set status = 'open', locked_at = null, locked_by = null
  where id = p_term and school_id = p_school;
  perform app.audit_event(p_school, 'unlock_term', 'terms', p_term::text, null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_set_term_status(
  p_school uuid, p_term_id uuid, p_status text, p_reason text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cur text;
  v_status text;
begin
  select status into v_cur from public.terms where id = p_term_id and school_id = p_school;
  v_status := case lower(coalesce(p_status, 'open')) when 'locked' then 'locked' when 'closed' then 'closed' else 'open' end;

  if v_status = 'locked' or v_status = 'closed' then
    if not app.has_permission(p_school, 'terms.close') then
      raise exception 'missing permission: terms.close' using errcode = '42501';
    end if;
  elsif v_cur in ('locked', 'closed') and v_status = 'open' then
    if not app.has_permission(p_school, 'terms.unlock') then
      raise exception 'missing permission: terms.unlock' using errcode = '42501';
    end if;
  elsif not app.has_permission(p_school, 'calendar.manage') then
    raise exception 'missing permission: calendar.manage' using errcode = '42501';
  end if;

  update public.terms
  set status = v_status,
      locked_at = case when v_status = 'locked' then now() else null end,
      locked_by = case when v_status = 'locked' then app.current_membership_id(p_school) else null end
  where id = p_term_id and school_id = p_school;
end $$;

create or replace function public.admin_complete_closing_item(p_school uuid, p_item uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'terms.close') then
    raise exception 'missing permission: terms.close' using errcode = '42501';
  end if;
  update public.term_closing_items set status = 'completed', updated_at = now() where id = p_item and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_waive_closing_item(p_school uuid, p_item uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'terms.close') then
    raise exception 'missing permission: terms.close' using errcode = '42501';
  end if;
  update public.term_closing_items set status = 'waived', waive_reason = p_reason, updated_at = now() where id = p_item and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_change_student_status(
  p_school uuid, p_student uuid, p_status text, p_reason text default null, p_effective_date date default current_date
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old_status text;
begin
  if not app.has_permission(p_school, 'students.status.decide') then
    raise exception 'missing permission: students.status.decide (submit a status request to Headteacher instead)' using errcode = '42501';
  end if;
  select status into v_old_status from public.students where id = p_student and school_id = p_school;
  if v_old_status is null then raise exception 'student not found' using errcode = 'P0002'; end if;
  update public.students set status = p_status, updated_at = now() where id = p_student and school_id = p_school;
  insert into public.student_status_history (school_id, student_id, from_status, to_status, reason, changed_by)
  values (p_school, p_student, v_old_status, p_status, coalesce(p_reason, 'Status decision'), (select auth.uid()));
  perform app.audit_event(p_school, 'student_status_change', 'students', p_student::text,
    jsonb_build_object('status', v_old_status), jsonb_build_object('status', p_status, 'reason', p_reason));
  return jsonb_build_object('success', true, 'old_status', v_old_status, 'new_status', p_status);
end $$;

create or replace function public.admin_create_grading_scheme(
  p_school uuid, p_name text, p_level_id uuid default null, p_is_active boolean default true
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not (app.has_permission(p_school, 'grading.configure') or app.has_permission(p_school, 'grading.edit')) then
    raise exception 'missing permission: grading.configure' using errcode = '42501';
  end if;
  insert into public.grading_schemes (school_id, name, level_id, is_active)
  values (p_school, p_name, p_level_id, p_is_active) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_add_grading_band(
  p_school uuid, p_scheme_id uuid, p_score_range text, p_grade text, p_remark text, p_points numeric
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not (app.has_permission(p_school, 'grading.configure') or app.has_permission(p_school, 'grading.edit')) then
    raise exception 'missing permission: grading.configure' using errcode = '42501';
  end if;
  insert into public.grading_bands (school_id, scheme_id, score_range, grade, remark, points)
  values (p_school, p_scheme_id, p_score_range::numrange, p_grade, p_remark, p_points) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_add_grading_band(
  p_school uuid, p_scheme_id uuid, p_score_range text, p_grade text, p_remark text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return public.admin_add_grading_band(p_school, p_scheme_id, p_score_range, p_grade, p_remark, 0);
end $$;

create or replace function public.admin_update_grading_band(
  p_school uuid, p_band uuid, p_fields jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (app.has_permission(p_school, 'grading.configure') or app.has_permission(p_school, 'grading.edit')) then
    raise exception 'missing permission: grading.configure' using errcode = '42501';
  end if;
  update public.grading_bands
  set grade = coalesce(p_fields->>'grade', grade),
      remark = coalesce(p_fields->>'remark', remark),
      points = coalesce((p_fields->>'points')::numeric, points),
      score_range = coalesce((p_fields->>'score_range')::numrange, score_range)
  where id = p_band and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_request_fee_change(
  p_school uuid, p_change_type text, p_old_value text, p_new_value text, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'fees.configure') then
    raise exception 'missing permission: fees.configure' using errcode = '42501';
  end if;
  perform app.audit_event(p_school, 'fee_change_request', 'fee_structures', p_change_type,
    jsonb_build_object('old', p_old_value), jsonb_build_object('new', p_new_value, 'reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_set_fee_clearance(
  p_school uuid, p_student uuid, p_cleared boolean
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'fees.configure') then
    raise exception 'missing permission: fees.configure' using errcode = '42501';
  end if;
  update public.students set fee_clearance_override = p_cleared, updated_at = now()
  where id = p_student and school_id = p_school;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_approve_attendance_correction(
  p_school uuid, p_correction uuid, p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_correction public.attendance_corrections%rowtype;
begin
  if not app.has_permission(p_school, 'attendance.correct') then
    raise exception 'missing permission: attendance.correct' using errcode = '42501';
  end if;
  select * into v_correction from public.attendance_corrections where id = p_correction and school_id = p_school;
  if v_correction.id is null then raise exception 'correction not found' using errcode = 'P0002'; end if;
  update public.attendance_records set status = v_correction.new_status, updated_at = now()
  where id = v_correction.attendance_record_id and school_id = p_school;
  update public.attendance_corrections
  set status = 'approved', reviewed_by = app.current_membership_id(p_school), reviewed_at = now()
  where id = p_correction;
  perform app.audit_event(p_school, 'approve_attendance_correction', 'attendance_corrections', p_correction::text,
    null, jsonb_build_object('comment', p_comment));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_reject_attendance_correction(
  p_school uuid, p_correction uuid, p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'attendance.correct') then
    raise exception 'missing permission: attendance.correct' using errcode = '42501';
  end if;
  update public.attendance_corrections
  set status = 'rejected', reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_correction and school_id = p_school;
  perform app.audit_event(p_school, 'attendance_correction_reject', 'attendance_corrections', p_correction::text,
    null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('success', true);
end $$;

-- Protect last administrator & prevent self role-elevation (Section 7)
create or replace function public.admin_deactivate_user(
  p_school uuid, p_user_id uuid, p_reason text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_is_admin boolean := false;
  v_other_active_admins int := 0;
begin
  if not app.has_permission(p_school, 'users.manage') then
    raise exception 'missing permission: users.manage' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.school_memberships m
    join public.membership_roles mr on mr.membership_id = m.id
    join public.roles r on r.id = mr.role_id
    where m.school_id = p_school and m.user_id = p_user_id and m.status = 'active' and r.key = 'administrator'
  ) into v_is_admin;

  if v_is_admin then
    select count(distinct m.user_id)::int into v_other_active_admins
    from public.school_memberships m
    join public.membership_roles mr on mr.membership_id = m.id
    join public.roles r on r.id = mr.role_id
    where m.school_id = p_school and m.status = 'active' and r.key = 'administrator' and m.user_id <> p_user_id;

    if v_other_active_admins < 1 then
      raise exception 'cannot deactivate the last active administrator in this school' using errcode = '42501';
    end if;
  end if;

  update public.school_memberships
  set status = 'suspended', updated_at = now()
  where school_id = p_school and user_id = p_user_id;

  if to_regclass('auth.sessions') is not null then
    delete from auth.sessions where user_id = p_user_id;
  end if;

  perform app.audit_event(p_school, 'user.deactivate', 'school_memberships', p_user_id::text,
    jsonb_build_object('status', 'active'), jsonb_build_object('status', 'suspended', 'reason', p_reason));
end $$;

create or replace function public.admin_assign_role(
  p_school uuid, p_user_id uuid, p_role_id uuid,
  p_starts_on date default current_date, p_ends_on date default null, p_scope jsonb default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_membership_id uuid;
  v_role_key text;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;
  select r.key into v_role_key from public.roles r where r.id = p_role_id and r.school_id = p_school;
  if v_role_key is null then
    raise exception 'role not found in this school' using errcode = 'P0002';
  end if;
  if p_user_id = (select auth.uid()) and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'an administrator cannot change or approve their own role' using errcode = '42501';
  end if;
  if v_role_key = 'headteacher' and not app.has_permission(p_school, 'dashboard.leadership') then
    raise exception 'only the school owner can assign or modify the headteacher role' using errcode = '42501';
  end if;
  if not app.role_grants_within_caller(p_school, array[p_role_id]) then
    raise exception 'cannot assign role with permissions you do not hold' using errcode = '42501';
  end if;

  select id into v_membership_id from public.school_memberships
  where school_id = p_school and user_id = p_user_id;
  if v_membership_id is null then
    raise exception 'User is not a member of this school' using errcode = '42501';
  end if;

  insert into public.membership_roles (school_id, membership_id, role_id)
  values (p_school, v_membership_id, p_role_id)
  on conflict (membership_id, role_id) do nothing;

  perform app.audit_event(p_school, 'role_assign', 'membership_roles', v_membership_id::text, null,
    jsonb_build_object('user', p_user_id, 'role', p_role_id, 'starts_on', p_starts_on, 'ends_on', p_ends_on, 'scope', p_scope));
  return v_membership_id;
end $$;

create or replace function public.admin_remove_role(
  p_school uuid, p_user_id uuid, p_role_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_membership_id uuid;
  v_role_key text;
  v_other_admins int := 0;
begin
  if not app.has_permission(p_school, 'roles.manage') then
    raise exception 'missing permission: roles.manage' using errcode = '42501';
  end if;
  select r.key into v_role_key from public.roles r where r.id = p_role_id and r.school_id = p_school;
  if v_role_key is null then raise exception 'role not found in this school' using errcode = 'P0002'; end if;
  if not app.role_grants_within_caller(p_school, array[p_role_id]) then
    raise exception 'cannot remove role with permissions you do not hold' using errcode = '42501';
  end if;

  if v_role_key = 'administrator' then
    select count(distinct m.user_id)::int into v_other_admins
    from public.school_memberships m
    join public.membership_roles mr on mr.membership_id = m.id
    where m.school_id = p_school and m.status = 'active' and mr.role_id = p_role_id and m.user_id <> p_user_id;
    if v_other_admins < 1 then
      raise exception 'cannot remove the last active administrator in this school' using errcode = '42501';
    end if;
  end if;

  select sm.id into v_membership_id from public.school_memberships sm where sm.school_id = p_school and sm.user_id = p_user_id;
  if v_membership_id is null then raise exception 'User is not a member of this school' using errcode = 'P0002'; end if;

  delete from public.membership_roles mr where mr.school_id = p_school and mr.membership_id = v_membership_id and mr.role_id = p_role_id;
  perform app.audit_event(p_school, 'role_remove', 'membership_roles', v_membership_id::text, null,
    jsonb_build_object('user', p_user_id, 'role', p_role_id));
end $$;

-- ---------------------------------------------------------------------------
-- 3. New Pure-Administrator Tables (Status prep, Promotions, Record fixes,
--    Houses/Groups, Letters, Access Reviews, Support Requests)
-- ---------------------------------------------------------------------------
create table if not exists public.student_status_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  requested_status text not null check (requested_status in ('suspended','withdrawn','graduated','active')),
  effective_date date not null default current_date,
  reason text not null,
  supporting_doc_path text,
  status text not null default 'pending_headteacher' check (status in ('pending_headteacher','approved','rejected','applied')),
  requested_by uuid default auth.uid(),
  decided_by uuid,
  decision_note text,
  decided_at timestamptz,
  applied_by uuid,
  applied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists student_status_requests_lookup on public.student_status_requests (school_id, created_at desc);

create table if not exists public.promotion_batches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  academic_year_id uuid,
  source_class_id uuid not null,
  title text not null,
  status text not null default 'draft' check (status in ('draft','submitted_to_headteacher','approved','rejected','applied')),
  created_by uuid default auth.uid(),
  submitted_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  applied_by uuid,
  applied_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.promotion_batch_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  batch_id uuid not null references public.promotion_batches (id) on delete cascade,
  student_id uuid not null,
  proposed_class_id uuid,
  disposition text not null default 'promote' check (disposition in ('promote','repeat','leaver','graduate')),
  note text,
  unique (batch_id, student_id)
);

create table if not exists public.student_record_corrections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  requested_by_label text not null default 'Staff / Parent',
  field_name text not null,
  old_value text,
  new_value text not null,
  reason text not null,
  document_path text,
  status text not null default 'pending' check (status in ('pending','applied','rejected')),
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.school_houses_groups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  kind text not null check (kind in ('house','club','group')),
  name text not null,
  patron_name text,
  description text,
  member_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.generated_letters (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null,
  letter_type text not null check (letter_type in ('enrolment_confirmation','introduction_letter','attendance_letter')),
  reference_no text not null,
  recipient_name text,
  body_preview text not null,
  issued_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (school_id, reference_no)
);

create table if not exists public.access_reviews (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  reviewer_id uuid default auth.uid(),
  reviewer_name text not null,
  users_reviewed int not null default 0,
  issues_flagged int not null default 0,
  checklist jsonb not null default '{}'::jsonb,
  summary text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  created_by uuid default auth.uid(),
  page_path text not null,
  subject text not null,
  details text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now()
);

do $$
declare tbl text;
begin
  foreach tbl in array array[
    'student_status_requests','promotion_batches','promotion_batch_items',
    'student_record_corrections','school_houses_groups','generated_letters',
    'access_reviews','support_requests'
  ] loop
    execute format('revoke all on public.%I from anon', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %I_school_member on public.%I', tbl, tbl);
    execute format('create policy %I_school_member on public.%I for all to authenticated using (app.is_member(school_id)) with check (app.is_member(school_id))', tbl, tbl);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Pure-Administrator Workflow RPCs
-- ---------------------------------------------------------------------------

-- 4.1 Prepare status change for Headteacher decision; apply after approval
create or replace function public.admin_prepare_status_request(
  p_school uuid,
  p_student uuid,
  p_requested_status text,
  p_reason text,
  p_effective_date date default current_date,
  p_doc_path text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not (app.has_permission(p_school, 'students.status.record') or app.has_permission(p_school, 'students.edit')) then
    raise exception 'missing permission: students.status.record' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason of at least 5 characters is required' using errcode = '22023';
  end if;
  insert into public.student_status_requests (
    school_id, student_id, requested_status, reason, effective_date, supporting_doc_path, requested_by
  ) values (
    p_school, p_student, lower(p_requested_status), trim(p_reason), coalesce(p_effective_date, current_date), nullif(trim(coalesce(p_doc_path,'')),''), (select auth.uid())
  ) returning id into v_id;

  perform app.audit_event(p_school, 'student_status.prepare', 'student_status_requests', v_id::text, null,
    jsonb_build_object('student_id', p_student, 'requested_status', lower(p_requested_status)));
  return v_id;
end $$;

create or replace function public.admin_apply_status_request(
  p_school uuid, p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_req public.student_status_requests%rowtype;
  v_old text;
begin
  if not (app.has_permission(p_school, 'students.status.record') or app.has_permission(p_school, 'students.status.decide')) then
    raise exception 'missing permission: students.status.record' using errcode = '42501';
  end if;
  select * into v_req from public.student_status_requests where id = p_request_id and school_id = p_school for update;
  if v_req.id is null then raise exception 'status request not found' using errcode = 'P0002'; end if;
  if v_req.status <> 'approved' then
    raise exception 'headteacher approval is required before applying a status change' using errcode = '42501';
  end if;

  select status into v_old from public.students where id = v_req.student_id and school_id = p_school;
  update public.students set status = v_req.requested_status, updated_at = now()
  where id = v_req.student_id and school_id = p_school;

  insert into public.student_status_history (school_id, student_id, from_status, to_status, reason, changed_by)
  values (p_school, v_req.student_id, v_old, v_req.requested_status, v_req.reason, (select auth.uid()));

  update public.student_status_requests set status = 'applied', applied_by = (select auth.uid()), applied_at = now()
  where id = p_request_id;

  perform app.audit_event(p_school, 'student_status.apply', 'students', v_req.student_id::text,
    jsonb_build_object('status', v_old), jsonb_build_object('status', v_req.requested_status, 'request_id', p_request_id));
  return jsonb_build_object('success', true);
end $$;

-- 4.2 Promotion Preparation -> Headteacher approval -> Apply
create or replace function public.admin_save_promotion_batch(
  p_school uuid,
  p_source_class_id uuid,
  p_title text,
  p_items jsonb
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_batch_id uuid;
  v_year_id uuid;
  v_item jsonb;
begin
  if not (app.has_permission(p_school, 'students.promote.apply') or app.has_permission(p_school, 'students.promote')) then
    raise exception 'missing permission: students.promote.apply' using errcode = '42501';
  end if;
  select id into v_year_id from public.academic_years where school_id = p_school and is_current = true limit 1;

  insert into public.promotion_batches (school_id, academic_year_id, source_class_id, title, status, created_by)
  values (p_school, v_year_id, p_source_class_id, trim(coalesce(p_title, 'Year-End Promotion List')), 'draft', (select auth.uid()))
  returning id into v_batch_id;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    insert into public.promotion_batch_items (school_id, batch_id, student_id, proposed_class_id, disposition, note)
    values (
      p_school,
      v_batch_id,
      (v_item->>'student_id')::uuid,
      nullif(v_item->>'proposed_class_id', '')::uuid,
      coalesce(v_item->>'disposition', 'promote'),
      v_item->>'note'
    );
  end loop;

  perform app.audit_event(p_school, 'promotion.save_draft', 'promotion_batches', v_batch_id::text);
  return v_batch_id;
end $$;

create or replace function public.admin_submit_promotion_batch(p_school uuid, p_batch_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (app.has_permission(p_school, 'students.promote.apply') or app.has_permission(p_school, 'students.promote')) then
    raise exception 'missing permission: students.promote.apply' using errcode = '42501';
  end if;
  update public.promotion_batches
  set status = 'submitted_to_headteacher', submitted_at = now()
  where id = p_batch_id and school_id = p_school and status = 'draft';
  if not found then raise exception 'draft promotion batch not found' using errcode = 'P0002'; end if;
  perform app.audit_event(p_school, 'promotion.submit_to_headteacher', 'promotion_batches', p_batch_id::text);
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_apply_promotion_batch(p_school uuid, p_batch_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_batch public.promotion_batches%rowtype;
  v_it public.promotion_batch_items%rowtype;
  v_moved int := 0;
begin
  if not app.has_permission(p_school, 'students.promote.apply') then
    raise exception 'missing sensitive permission (MFA required): students.promote.apply' using errcode = '42501';
  end if;
  select * into v_batch from public.promotion_batches where id = p_batch_id and school_id = p_school for update;
  if v_batch.id is null then raise exception 'promotion batch not found' using errcode = 'P0002'; end if;
  if v_batch.status <> 'approved' then
    raise exception 'promotion list must be approved by Headteacher before applying' using errcode = '42501';
  end if;

  for v_it in select * from public.promotion_batch_items where batch_id = p_batch_id and school_id = p_school loop
    if v_it.disposition = 'promote' and v_it.proposed_class_id is not null then
      update public.student_enrolments set class_id = v_it.proposed_class_id, updated_at = now()
      where school_id = p_school and student_id = v_it.student_id and status = 'enrolled';
      v_moved := v_moved + 1;
    elsif v_it.disposition = 'graduate' then
      update public.students set status = 'graduated', updated_at = now()
      where school_id = p_school and id = v_it.student_id;
      v_moved := v_moved + 1;
    elsif v_it.disposition = 'leaver' then
      update public.students set status = 'withdrawn', updated_at = now()
      where school_id = p_school and id = v_it.student_id;
      v_moved := v_moved + 1;
    end if;
  end loop;

  update public.promotion_batches set status = 'applied', applied_by = (select auth.uid()), applied_at = now() where id = p_batch_id;
  perform app.audit_event(p_school, 'promotion.apply', 'promotion_batches', p_batch_id::text, null, jsonb_build_object('moved', v_moved));
  return jsonb_build_object('success', true, 'appliedCount', v_moved);
end $$;

-- 4.3 Student record correction (requires doc + reason for name or DOB)
create or replace function public.admin_apply_record_correction(
  p_school uuid,
  p_student uuid,
  p_field_name text,
  p_new_value text,
  p_reason text,
  p_document_path text default null,
  p_requested_by_label text default 'Office Correction'
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old text;
  v_id uuid;
  v_field text := lower(trim(p_field_name));
begin
  if not app.has_permission(p_school, 'students.edit') then
    raise exception 'missing permission: students.edit' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'correction reason of at least 5 characters is required' using errcode = '22023';
  end if;
  if v_field in ('first_name','last_name','dob') and nullif(trim(coalesce(p_document_path,'')), '') is null then
    raise exception 'supporting document reference is required for name or date of birth changes' using errcode = '22023';
  end if;

  if v_field = 'first_name' then
    select first_name into v_old from public.students where id = p_student and school_id = p_school;
    update public.students set first_name = trim(p_new_value), updated_at = now() where id = p_student and school_id = p_school;
  elsif v_field = 'last_name' then
    select last_name into v_old from public.students where id = p_student and school_id = p_school;
    update public.students set last_name = trim(p_new_value), updated_at = now() where id = p_student and school_id = p_school;
  elsif v_field = 'dob' then
    select dob::text into v_old from public.students where id = p_student and school_id = p_school;
    update public.students set dob = trim(p_new_value)::date, updated_at = now() where id = p_student and school_id = p_school;
  elsif v_field = 'address' then
    select address into v_old from public.students where id = p_student and school_id = p_school;
    update public.students set address = trim(p_new_value), updated_at = now() where id = p_student and school_id = p_school;
  elsif v_field = 'preferred_name' then
    select preferred_name into v_old from public.students where id = p_student and school_id = p_school;
    update public.students set preferred_name = trim(p_new_value), updated_at = now() where id = p_student and school_id = p_school;
  else
    raise exception 'unsupported correction field: %', v_field using errcode = '22023';
  end if;

  insert into public.student_record_corrections (
    school_id, student_id, requested_by_label, field_name, old_value, new_value, reason, document_path, status, handled_by, handled_at
  ) values (
    p_school, p_student, coalesce(nullif(trim(p_requested_by_label),''), 'Office'), v_field, v_old, trim(p_new_value), trim(p_reason), nullif(trim(coalesce(p_document_path,'')),''), 'applied', (select auth.uid()), now()
  ) returning id into v_id;

  perform app.audit_event(p_school, 'student_record.correction', 'students', p_student::text,
    jsonb_build_object('field', v_field, 'value', v_old),
    jsonb_build_object('field', v_field, 'value', trim(p_new_value), 'reason', trim(p_reason), 'doc', p_document_path));
  return v_id;
end $$;

-- 4.4 Houses & Groups
create or replace function public.admin_upsert_house_group(
  p_school uuid, p_kind text, p_name text, p_patron text default null, p_description text default null, p_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;
  if p_id is not null then
    update public.school_houses_groups
    set kind = p_kind, name = trim(p_name), patron_name = p_patron, description = p_description
    where id = p_id and school_id = p_school returning id into v_id;
  else
    insert into public.school_houses_groups (school_id, kind, name, patron_name, description)
    values (p_school, p_kind, trim(p_name), p_patron, p_description) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.admin_delete_house_group(p_school uuid, p_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_school, 'classes.manage') then
    raise exception 'missing permission: classes.manage' using errcode = '42501';
  end if;
  delete from public.school_houses_groups where id = p_id and school_id = p_school;
end $$;

-- 4.5 Letters & Certificates (numbered + logged)
create or replace function public.admin_generate_letter(
  p_school uuid, p_student uuid, p_letter_type text, p_recipient text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_st record;
  v_school_name text;
  v_cls_name text;
  v_ref text;
  v_body text;
  v_id uuid;
begin
  if not app.has_permission(p_school, 'letters.generate') then
    raise exception 'missing permission: letters.generate' using errcode = '42501';
  end if;
  select st.first_name, st.last_name, st.admission_no, st.status, st.enrolled_on
  into v_st from public.students st where st.id = p_student and st.school_id = p_school;
  if v_st.admission_no is null then raise exception 'student not found' using errcode = 'P0002'; end if;

  select name into v_school_name from public.schools where id = p_school;
  select c.name into v_cls_name from public.student_enrolments e
  join public.classes c on c.id = e.class_id
  where e.school_id = p_school and e.student_id = p_student and e.status = 'enrolled' limit 1;

  v_ref := 'LTR-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  if p_letter_type not in ('enrolment_confirmation', 'introduction_letter', 'attendance_letter') then
    raise exception 'unsupported letter type' using errcode = '22023';
  end if;

  v_body := case p_letter_type
    when 'enrolment_confirmation' then format('This is to confirm that %s %s (Admission No: %s) is an active student of %s enrolled in %s.', v_st.first_name, v_st.last_name, v_st.admission_no, v_school_name, coalesce(v_cls_name, 'Unassigned'))
    when 'introduction_letter' then format('Please accord %s %s (Admission No: %s), a bona fide student of %s (%s), all necessary assistance%s.', v_st.first_name, v_st.last_name, v_st.admission_no, v_school_name, coalesce(v_cls_name, 'Class TBD'), case when nullif(trim(coalesce(p_recipient,'')), '') is not null then ' addressed to ' || trim(p_recipient) else '' end)
    when 'attendance_letter' then format('Attendance confirmation for %s %s (Admission No: %s) at %s, current class %s.', v_st.first_name, v_st.last_name, v_st.admission_no, v_school_name, coalesce(v_cls_name, 'Class TBD'))
    else ''
  end;

  insert into public.generated_letters (school_id, student_id, letter_type, reference_no, recipient_name, body_preview, issued_by)
  values (p_school, p_student, p_letter_type, v_ref, p_recipient, v_body, (select auth.uid()))
  returning id into v_id;

  perform app.audit_event(p_school, 'letter.generate', 'generated_letters', v_id::text, null,
    jsonb_build_object('student_id', p_student, 'type', p_letter_type, 'ref', v_ref));
  return jsonb_build_object('id', v_id, 'referenceNo', v_ref, 'bodyPreview', v_body);
end $$;

-- 4.6 Access Reviews + Support Requests
create or replace function public.admin_submit_access_review(
  p_school uuid, p_users_reviewed int, p_issues_flagged int, p_checklist jsonb, p_summary text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_name text;
begin
  if not (app.has_permission(p_school, 'access.review') or app.has_permission(p_school, 'users.manage')) then
    raise exception 'missing permission: access.review' using errcode = '42501';
  end if;
  select coalesce(full_name, email, 'Administrator') into v_name from public.profiles where id = (select auth.uid());
  insert into public.access_reviews (school_id, reviewer_id, reviewer_name, users_reviewed, issues_flagged, checklist, summary)
  values (p_school, (select auth.uid()), coalesce(v_name, 'Administrator'), p_users_reviewed, p_issues_flagged, coalesce(p_checklist, '{}'::jsonb), trim(p_summary))
  returning id into v_id;
  perform app.audit_event(p_school, 'access_review.completed', 'access_reviews', v_id::text);
  return v_id;
end $$;

create or replace function public.admin_create_support_request(
  p_school uuid, p_page_path text, p_subject text, p_details text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not (app.has_permission(p_school, 'support.requests') or app.is_member(p_school)) then
    raise exception 'not a school member' using errcode = '42501';
  end if;
  insert into public.support_requests (school_id, created_by, page_path, subject, details)
  values (p_school, (select auth.uid()), p_page_path, trim(p_subject), trim(p_details))
  returning id into v_id;
  return v_id;
end $$;

-- 4.7 Attendance Correction Prepare / Window Enforcement (Section 9)
create or replace function public.admin_apply_attendance_correction_within_window(
  p_school uuid, p_correction uuid, p_comment text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_corr public.attendance_corrections%rowtype;
  v_rec_date date;
  v_window_days int := 2;
begin
  if not (app.has_permission(p_school, 'attendance.corrections.apply') or app.has_permission(p_school, 'attendance.edit')) then
    raise exception 'missing permission: attendance.corrections.apply' using errcode = '42501';
  end if;
  select * into v_corr from public.attendance_corrections where id = p_correction and school_id = p_school for update;
  if v_corr.id is null then raise exception 'attendance correction not found' using errcode = 'P0002'; end if;

  select ar.date into v_rec_date from public.attendance_records ar where ar.id = v_corr.attendance_record_id and ar.school_id = p_school;
  select coalesce((coalesce(ss.settings, s.settings, '{}'::jsonb)->'attendance'->>'correctionWindowDays')::int, 2)
  into v_window_days from public.schools s left join public.school_settings ss on ss.school_id = s.id where s.id = p_school;

  if v_rec_date is not null and (current_date - v_rec_date) <= greatest(0, v_window_days) then
    update public.attendance_records set status = v_corr.new_status, updated_at = now()
    where id = v_corr.attendance_record_id and school_id = p_school;
    update public.attendance_corrections
    set status = 'approved', reviewed_by = app.current_membership_id(p_school), reviewed_at = now()
    where id = p_correction;
    perform app.audit_event(p_school, 'attendance_correction.applied_in_window', 'attendance_corrections', p_correction::text);
    return jsonb_build_object('outcome', 'applied', 'withinWindow', true);
  else
    perform app.audit_event(p_school, 'attendance_correction.forwarded_to_headteacher', 'attendance_corrections', p_correction::text,
      null, jsonb_build_object('reason', 'Outside correction window', 'note', p_comment));
    return jsonb_build_object('outcome', 'forwarded_to_headteacher', 'withinWindow', false);
  end if;
end $$;

-- 4.8 Sensitive Guardian Phone Update + Request Bulk Notice Approval (Sections 5 & 8)
create or replace function public.admin_update_guardian_phone_sensitive(
  p_school uuid, p_guardian uuid, p_new_phone text, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old_phone text;
begin
  if not app.has_permission(p_school, 'guardians.verify') then
    raise exception 'MFA verification required (guardians.verify)' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason is required when changing a guardian phone number' using errcode = '22023';
  end if;
  select phone_e164 into v_old_phone from public.guardians where id = p_guardian and school_id = p_school;
  if not found then raise exception 'guardian not found' using errcode = 'P0002'; end if;

  update public.guardians set phone_e164 = trim(p_new_phone), updated_at = now()
  where id = p_guardian and school_id = p_school;

  perform app.audit_event(p_school, 'guardian.phone_changed', 'guardians', p_guardian::text,
    jsonb_build_object('phone', v_old_phone), jsonb_build_object('phone', trim(p_new_phone), 'reason', trim(p_reason)));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.admin_request_bulk_notice(
  p_school uuid, p_title text, p_body text, p_audience text, p_channels text[], p_scheduled_at timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not (app.has_permission(p_school, 'notices.bulk.request') or app.has_permission(p_school, 'notifications.send')) then
    raise exception 'missing permission: notices.bulk.request' using errcode = '42501';
  end if;
  insert into public.school_notices (
    school_id, audience, title, subject, body, channels, scheduled_at, status, recipient_count, created_by, sent_at
  ) values (
    p_school,
    case when p_audience = 'Staff' then 'staff' when p_audience = 'Whole School' then 'all' else 'parents' end,
    trim(p_title), trim(p_title), trim(p_body),
    coalesce(p_channels, array['in_app']),
    p_scheduled_at, 'draft', 0, (select auth.uid()), coalesce(p_scheduled_at, now())
  ) returning id into v_id;

  perform app.audit_event(p_school, 'notice.headteacher_approval_requested', 'school_notices', v_id::text);
  return v_id;
end $$;

-- 4.9 Consolidated Pure-Administrator Extras Feed
create or replace function public.admin_workspace_extras(p_school uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.is_member(p_school) then
    raise exception 'not a member of this school' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'statusRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'studentId', r.student_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'admissionNo', st.admission_no,
        'requestedStatus', r.requested_status,
        'effectiveDate', r.effective_date,
        'reason', r.reason,
        'status', r.status,
        'decisionNote', r.decision_note,
        'createdAt', r.created_at
      ) order by r.created_at desc)
      from public.student_status_requests r
      join public.students st on st.id = r.student_id and st.school_id = r.school_id
      where r.school_id = p_school
    ), '[]'::jsonb),
    'promotionBatches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pb.id,
        'title', pb.title,
        'sourceClassId', pb.source_class_id,
        'sourceClassName', c.name,
        'status', pb.status,
        'createdAt', pb.created_at,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', pi.id,
            'studentId', pi.student_id,
            'studentName', st.first_name || ' ' || st.last_name,
            'admissionNo', st.admission_no,
            'proposedClassId', pi.proposed_class_id,
            'disposition', pi.disposition,
            'note', pi.note
          ) order by st.last_name, st.first_name)
          from public.promotion_batch_items pi
          join public.students st on st.id = pi.student_id and st.school_id = pi.school_id
          where pi.batch_id = pb.id
        ), '[]'::jsonb)
      ) order by pb.created_at desc)
      from public.promotion_batches pb
      left join public.classes c on c.id = pb.source_class_id and c.school_id = pb.school_id
      where pb.school_id = p_school
    ), '[]'::jsonb),
    'recordCorrections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', rc.id,
        'studentId', rc.student_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'requestedByLabel', rc.requested_by_label,
        'fieldName', rc.field_name,
        'oldValue', rc.old_value,
        'newValue', rc.new_value,
        'reason', rc.reason,
        'documentPath', rc.document_path,
        'status', rc.status,
        'createdAt', rc.created_at
      ) order by rc.created_at desc)
      from public.student_record_corrections rc
      join public.students st on st.id = rc.student_id and st.school_id = rc.school_id
      where rc.school_id = p_school
    ), '[]'::jsonb),
    'housesGroups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', hg.id,
        'kind', hg.kind,
        'name', hg.name,
        'patronName', hg.patron_name,
        'description', hg.description,
        'memberCount', hg.member_count
      ) order by hg.kind, hg.name)
      from public.school_houses_groups hg
      where hg.school_id = p_school
    ), '[]'::jsonb),
    'generatedLetters', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gl.id,
        'studentId', gl.student_id,
        'studentName', st.first_name || ' ' || st.last_name,
        'letterType', gl.letter_type,
        'referenceNo', gl.reference_no,
        'recipientName', gl.recipient_name,
        'bodyPreview', gl.body_preview,
        'createdAt', gl.created_at
      ) order by gl.created_at desc)
      from public.generated_letters gl
      join public.students st on st.id = gl.student_id and st.school_id = gl.school_id
      where gl.school_id = p_school
    ), '[]'::jsonb),
    'accessReviews', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ar.id,
        'reviewerName', ar.reviewer_name,
        'usersReviewed', ar.users_reviewed,
        'issuesFlagged', ar.issues_flagged,
        'checklist', ar.checklist,
        'summary', ar.summary,
        'createdAt', ar.created_at
      ) order by ar.created_at desc)
      from public.access_reviews ar
      where ar.school_id = p_school
    ), '[]'::jsonb),
    'supportRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sr.id,
        'pagePath', sr.page_path,
        'subject', sr.subject,
        'details', sr.details,
        'status', sr.status,
        'createdAt', sr.created_at
      ) order by sr.created_at desc)
      from public.support_requests sr
      where sr.school_id = p_school
    ), '[]'::jsonb)
  );
end $$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'public.admin_prepare_status_request(uuid,uuid,text,text,date,text)',
    'public.admin_apply_status_request(uuid,uuid)',
    'public.admin_save_promotion_batch(uuid,uuid,text,jsonb)',
    'public.admin_submit_promotion_batch(uuid,uuid)',
    'public.admin_apply_promotion_batch(uuid,uuid)',
    'public.admin_apply_record_correction(uuid,uuid,text,text,text,text,text)',
    'public.admin_upsert_house_group(uuid,text,text,text,text,uuid)',
    'public.admin_delete_house_group(uuid,uuid)',
    'public.admin_generate_letter(uuid,uuid,text,text)',
    'public.admin_submit_access_review(uuid,int,int,jsonb,text)',
    'public.admin_create_support_request(uuid,text,text,text)',
    'public.admin_apply_attendance_correction_within_window(uuid,uuid,text)',
    'public.admin_update_guardian_phone_sensitive(uuid,uuid,text,text)',
    'public.admin_request_bulk_notice(uuid,text,text,text,text[],timestamptz)',
    'public.admin_workspace_extras(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end $$;

commit;
