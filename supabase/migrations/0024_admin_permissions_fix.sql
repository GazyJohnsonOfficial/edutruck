-- 0024_admin_permissions_fix.sql
-- Add missing permissions to Administrator role

-- Grant all necessary permissions to Administrator role
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
join public.permissions p on p.key in (
  -- Dashboard
  'dashboard.admin',
  
  -- Students
  'students.view', 'students.create', 'students.edit', 'students.import', 'students.promote', 'students.documents.view',
  
  -- Guardians
  'guardians.view', 'guardians.link', 'guardians.verify',
  
  -- Classes
  'classes.manage',
  
  -- Calendar
  'calendar.manage',
  
  -- Subjects
  'subjects.manage',
  
  -- Assessment
  'assessments.setup', 'grading.configure',
  
  -- Marks
  'marks.view', 'marks.enter', 'marks.submit', 'marks.review', 'marks.approve', 'marks.reopen',
  'marks.correction.request', 'marks.correction.approve',
  
  -- Report Cards
  'reportcards.view', 'reportcards.preview', 'reportcards.publish', 'reportcards.withdraw', 'reportcards.manage', 'reportcards.print',
  
  -- Attendance
  'attendance.view', 'attendance.take', 'attendance.edit', 'attendance.approve', 'attendance.correct',
  
  -- Staff
  'staff.view', 'staff.manage',
  
  -- Users
  'users.view', 'users.manage', 'users.invite',
  
  -- Roles
  'roles.manage',
  
  -- Fees
  'fees.view', 'fees.configure', 'fees.request',
  
  -- Finance
  'finance.fees', 'finance.reports', 'statements.view', 'bills.generate',
  
  -- Payments
  'payments.record', 'payments.verify', 'receipts.issue',
  
  -- Discounts/Refunds
  'discounts.request', 'discounts.approve', 'refunds.request', 'refunds.approve',
  
  -- Notices/Messages
  'notices.view', 'notices.send', 'messages.manage',
  
  -- Reports
  'reports.export', 'reports.schedule', 'results.view',
  
  -- School Settings
  'school.settings.manage',
  
  -- Audit
  'audit.view',
  
  -- Data Quality
  'data.quality.view', 'data.quality.manage',
  
  -- Admissions
  'admissions.view', 'admissions.manage', 'admissions.decide',
  
  -- Self
  'self.profile', 'self.leave', 'self.payslips'
)
where r.name = 'Administrator'
on conflict do nothing;
