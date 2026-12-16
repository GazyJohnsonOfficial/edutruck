// Permission catalogue keys — module.action format.
// Source of truth for seed data: supabase/migrations/*_permissions.sql.
// Keep in sync with docs/permission-matrix.md.

export const PERMISSIONS = {
  // Core and security
  schoolSettingsManage: 'school.settings.manage',
  usersInvite: 'users.invite',
  usersManage: 'users.manage',
  rolesManage: 'roles.manage',
  auditView: 'audit.view',
  notificationsSend: 'notifications.send',
  // Students
  studentsView: 'students.view',
  studentsCreate: 'students.create',
  studentsEdit: 'students.edit',
  studentsImport: 'students.import',
  studentsPromote: 'students.promote',
  studentsDocumentsView: 'students.documents.view',
  guardiansLink: 'guardians.link',
  guardiansVerify: 'guardians.verify',
  // Admissions
  admissionsView: 'admissions.view',
  admissionsManage: 'admissions.manage',
  admissionsDecide: 'admissions.decide',
  // Attendance
  attendanceTake: 'attendance.take',
  attendanceView: 'attendance.view',
  attendanceCorrect: 'attendance.correct',
  // Academic setup
  calendarManage: 'calendar.manage',
  classesManage: 'classes.manage',
  subjectsManage: 'subjects.manage',
  gradingConfigure: 'grading.configure',
  assessmentsSetup: 'assessments.setup',
  // Marks and results
  marksEnter: 'marks.enter',
  marksSubmit: 'marks.submit',
  marksReview: 'marks.review',
  marksApprove: 'marks.approve',
  marksCorrectionRequest: 'marks.correction.request',
  marksCorrectionApprove: 'marks.correction.approve',
  resultsView: 'results.view',
  reportcardsPreview: 'reportcards.preview',
  reportcardsPublish: 'reportcards.publish',
  rankingsWaive: 'rankings.waive',
  // Finance: billing
  feesConfigure: 'fees.configure',
  billsGenerate: 'bills.generate',
  statementsView: 'statements.view',
  discountsRequest: 'discounts.request',
  discountsApprove: 'discounts.approve',
  // Finance: money in
  paymentsRecord: 'payments.record',
  paymentsVerify: 'payments.verify',
  receiptsIssue: 'receipts.issue',
  refundsRequest: 'refunds.request',
  refundsApprove: 'refunds.approve',
  reconPerform: 'recon.perform',
  reconApprove: 'recon.approve',
  // Finance: money out
  expensesCreate: 'expenses.create',
  expensesApprove: 'expenses.approve',
  purchasesRequest: 'purchases.request',
  purchasesApprove: 'purchases.approve',
  suppliersManage: 'suppliers.manage',
  supplierPaymentsMake: 'supplier.payments.make',
  budgetsManage: 'budgets.manage',
  financeReports: 'finance.reports',
  // Staff and HR
  staffView: 'staff.view',
  staffManage: 'staff.manage',
  payrollView: 'payroll.view',
  payrollRun: 'payroll.run',
  leaveApprove: 'leave.approve',
  appraisalManage: 'appraisal.manage',
  trainingManage: 'training.manage',
  // Welfare and safety
  welfareView: 'welfare.view',
  welfareWrite: 'welfare.write',
  healthView: 'health.view',
  safeguardingView: 'safeguarding.view',
  releaseRecord: 'release.record',
  releaseOverride: 'release.override',
  // School store
  storeProductsManage: 'store.products.manage',
  storeSell: 'store.sell',
  storeSessionManage: 'store.session.manage',
  storeStockReceive: 'store.stock.receive',
  storeStockApprove: 'store.stock.approve',
  storeStocktake: 'store.stocktake',
  storeReturnsApprove: 'store.returns.approve',
  storeReports: 'store.reports',
  // Analytics
  dashboardLeadership: 'dashboard.leadership',
  dashboardAcademic: 'dashboard.academic',
  dashboardFinance: 'dashboard.finance',
  reportsExport: 'reports.export',
  reportsExportSensitive: 'reports.export.sensitive',
  // Self-service (own records only)
  selfProfile: 'self.profile',
  selfLeave: 'self.leave',
  selfPayslips: 'self.payslips',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_KEYS = Object.values(PERMISSIONS) as PermissionKey[];

// Permissions whose holders must also satisfy MFA (aal2) — enforced in has_permission().
export const SENSITIVE_PERMISSIONS: ReadonlySet<PermissionKey> = new Set([
  PERMISSIONS.usersManage,
  PERMISSIONS.rolesManage,
  PERMISSIONS.auditView,
  PERMISSIONS.paymentsVerify,
  PERMISSIONS.refundsApprove,
  PERMISSIONS.payrollView,
  PERMISSIONS.staffView,
  PERMISSIONS.welfareView,
  PERMISSIONS.healthView,
  PERMISSIONS.safeguardingView,
  PERMISSIONS.payrollRun,
  PERMISSIONS.reportsExportSensitive,
]);
