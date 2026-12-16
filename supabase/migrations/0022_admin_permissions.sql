-- 0022: Add missing Administrator permissions
--
-- Ensures all permissions required by admin_* RPCs exist and are assigned
-- to the Administrator role.

-- Add permissions that don't exist yet
insert into public.permissions (key, module, description, is_sensitive) values
  ('dashboard.admin', 'analytics', 'Admin dashboard', false),
  ('students.import', 'students', 'Import students', false),
  ('students.documents.view', 'students', 'View student documents', false),
  ('guardians.link', 'guardians', 'Link guardians to students', false),
  ('guardians.verify', 'guardians', 'Verify guardian links', false),
  ('admissions.view', 'admissions', 'View admissions', false),
  ('admissions.manage', 'admissions', 'Manage admissions', false),
  ('attendance.view', 'attendance', 'View attendance', false),
  ('calendar.manage', 'calendar', 'Manage academic calendar', false),
  ('classes.manage', 'classes', 'Manage classes', false),
  ('marks.review', 'marks', 'Review marks', false),
  ('marks.approve', 'marks', 'Approve marks', false),
  ('marks.reopen', 'marks', 'Reopen mark sheets', false),
  ('reportcards.manage', 'reportcards', 'Manage report cards', false),
  ('reportcards.publish', 'reportcards', 'Publish report cards', false),
  ('reportcards.withdraw', 'reportcards', 'Withdraw report cards', false),
  ('users.manage', 'users', 'Manage users', true),
  ('roles.manage', 'roles', 'Manage roles', true),
  ('notifications.send', 'notifications', 'Send notifications', false),
  ('school.settings.manage', 'settings', 'Manage school settings', false),
  ('finance.fees', 'finance', 'Manage fee structures', false),
  ('reports.export', 'reports', 'Export reports', false)
on conflict (key) do nothing;

-- Assign all these permissions to Administrator role
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join public.permissions p
where r.name = 'Administrator'
  and p.key in (
    'dashboard.admin',
    'students.import',
    'students.documents.view',
    'guardians.link',
    'guardians.verify',
    'admissions.view',
    'admissions.manage',
    'attendance.view',
    'calendar.manage',
    'classes.manage',
    'marks.review',
    'marks.approve',
    'marks.reopen',
    'reportcards.manage',
    'reportcards.publish',
    'reportcards.withdraw',
    'users.manage',
    'roles.manage',
    'notifications.send',
    'school.settings.manage',
    'finance.fees',
    'reports.export'
  )
on conflict do nothing;
