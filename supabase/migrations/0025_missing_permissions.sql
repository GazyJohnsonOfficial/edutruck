-- 0025_missing_permissions.sql
-- Add missing permissions required by admin RPCs

-- Insert missing permissions
insert into public.permissions (key, module, description, is_sensitive) values
  ('guardians.view', 'guardians', 'View guardian information', false),
  ('users.view', 'users', 'View user accounts', false),
  ('marks.view', 'marks', 'View marks and assessments', false),
  ('attendance.edit', 'attendance', 'Edit attendance records', false),
  ('attendance.approve', 'attendance', 'Approve attendance corrections', false),
  ('data.quality.view', 'data', 'View data quality issues', false),
  ('data.quality.manage', 'data', 'Manage data quality issues', false),
  ('messages.manage', 'messages', 'Manage message inbox', false),
  ('notices.send', 'notices', 'Send notices', false),
  ('notices.view', 'notices', 'View notices', false),
  ('fees.view', 'fees', 'View fee information', false),
  ('fees.request', 'fees', 'Request fee changes', false),
  ('reportcards.view', 'reportcards', 'View report cards', false),
  ('reportcards.print', 'reportcards', 'Print report cards', false)
on conflict (key) do nothing;

-- Grant permissions to Administrator role
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
join public.permissions p on p.key in (
  'guardians.view', 'users.view', 'marks.view',
  'attendance.edit', 'attendance.approve',
  'data.quality.view', 'data.quality.manage',
  'messages.manage', 'notices.send', 'notices.view',
  'fees.view', 'fees.request',
  'reportcards.view', 'reportcards.print'
)
where r.name = 'Administrator'
on conflict do nothing;
