import { getSupabase } from './supabase';
import { toAppError } from './errors';

// Admin portal RPCs. Feed functions return composite jsonb view-models built
// by migrations 0027-0030; row shapes are camelCase and consumed by the
// mapping layer in apps/staff/src/features/admin/data/use-admin-data.ts.

async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toAppError(error);
  return data as T;
}

// ---------------------------------------------------------------------------
// Feed shapes (subset of keys the portal consumes)
// ---------------------------------------------------------------------------

export interface AdminFeedRow {
  [key: string]: unknown;
}

export interface AdminStudentsFeed {
  students: AdminFeedRow[];
  classes: AdminFeedRow[];
  levels: AdminFeedRow[];
  guardians: AdminFeedRow[];
  link_queue: AdminFeedRow[];
  collectors: AdminFeedRow[];
}

export interface AdminAcademicsFeed {
  academic_years: AdminFeedRow[];
  terms: AdminFeedRow[];
  subjects: AdminFeedRow[];
  assessments: AdminFeedRow[];
  grading_bands: AdminFeedRow[];
  remark_templates: AdminFeedRow[];
  marks_submissions: AdminFeedRow[];
  corrections: AdminFeedRow[];
  registers: AdminFeedRow[];
  attendance_corrections: AdminFeedRow[];
  absence_follow_ups: AdminFeedRow[];
  published_classes: string[];
  term_closing: AdminFeedRow[];
  fee_requests: AdminFeedRow[];
}

export interface AdminPeopleFeed {
  staff: AdminFeedRow[];
  users: AdminFeedRow[];
  roles: AdminFeedRow[];
  role_requests: AdminFeedRow[];
  active_sessions: AdminFeedRow[];
  audit_logs: AdminFeedRow[];
}

export interface AdminCommsFeed {
  notices: AdminFeedRow[];
  inbox: AdminFeedRow[];
  events: AdminFeedRow[];
  fee_requests: AdminFeedRow[];
  payment_receipts: AdminFeedRow[];
  data_history: AdminFeedRow[];
  fee_structures: AdminFeedRow[];
  absence_follow_ups: AdminFeedRow[];
}

export interface AdminSettingsFeed extends AdminFeedRow {
  approvalThresholds: AdminFeedRow[];
}

export interface AttendanceTrendPoint {
  day: string;
  attendance_pct: number | string | null;
  marks_pct: number | string | null;
}

// ---------------------------------------------------------------------------
// Feeds
// ---------------------------------------------------------------------------

export function adminStudentsFeed(schoolId: string, search?: string) {
  return rpc<AdminStudentsFeed>('admin_students_feed', {
    p_school: schoolId,
    p_search: search ?? null,
  });
}

export function adminAcademicsFeed(schoolId: string) {
  return rpc<AdminAcademicsFeed>('admin_academics_feed', { p_school: schoolId });
}

export function adminPeopleFeed(schoolId: string) {
  return rpc<AdminPeopleFeed>('admin_people_feed', { p_school: schoolId });
}

export function adminCommsFeed(schoolId: string) {
  return rpc<AdminCommsFeed>('admin_comms_feed', { p_school: schoolId });
}

export function adminSettingsFeed(schoolId: string) {
  return rpc<AdminSettingsFeed>('admin_settings_feed', { p_school: schoolId });
}

export function adminAttendanceTrend(schoolId: string, days = 30) {
  return rpc<AttendanceTrendPoint[]>('admin_attendance_trend', {
    p_school: schoolId,
    p_days: days,
  });
}

export function adminDashboard(schoolId: string) {
  return rpc<AdminFeedRow>('admin_dashboard', { p_school: schoolId });
}

// ---------------------------------------------------------------------------
// Students & guardians
// ---------------------------------------------------------------------------

export function adminCreateStudent(input: {
  schoolId: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  dob: string;
  gender: string;
  middleName?: string | null;
  classId?: string | null;
  academicYearId?: string | null;
}) {
  return rpc<string>('admin_create_student', {
    p_school: input.schoolId,
    p_admission_no: input.admissionNo,
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_dob: input.dob,
    p_gender: input.gender,
    p_middle_name: input.middleName ?? null,
    p_class_id: input.classId ?? null,
    p_academic_year_id: input.academicYearId ?? null,
  });
}

export function adminUpdateStudent(input: {
  schoolId: string;
  studentId: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  dob?: string;
  gender?: string;
  status?: string;
}) {
  return rpc<void>('admin_update_student', {
    p_school: input.schoolId,
    p_student_id: input.studentId,
    p_first_name: input.firstName ?? null,
    p_middle_name: input.middleName ?? null,
    p_last_name: input.lastName ?? null,
    p_dob: input.dob ?? null,
    p_gender: input.gender ?? null,
    p_status: input.status ?? null,
  });
}

export function adminUpdateStudentProfile(
  schoolId: string,
  studentId: string,
  fields: Record<string, unknown>,
) {
  return rpc<{ success: boolean }>('admin_update_student_profile', {
    p_school: schoolId,
    p_student: studentId,
    p_fields: fields,
  });
}

export function adminChangeStudentClass(schoolId: string, studentId: string, classId: string) {
  return rpc<void>('admin_change_student_class', {
    p_school: schoolId,
    p_student_id: studentId,
    p_new_class_id: classId,
  });
}

export function adminChangeStudentStatus(
  schoolId: string,
  studentId: string,
  status: string,
  reason?: string,
) {
  return rpc<{ success: boolean }>('admin_change_student_status', {
    p_school: schoolId,
    p_student: studentId,
    p_status: status,
    p_reason: reason ?? null,
  });
}

export function adminMergeStudents(schoolId: string, keepId: string, removeId: string) {
  return rpc<{ success: boolean }>('admin_merge_students', {
    p_school: schoolId,
    p_keep: keepId,
    p_remove: removeId,
  });
}

export function adminStudentGuardians(schoolId: string, studentId: string) {
  return rpc<AdminFeedRow[]>('admin_student_guardians', {
    p_school: schoolId,
    p_student_id: studentId,
  });
}

export function adminVerifyGuardianLink(
  schoolId: string,
  linkId: string,
  verified: boolean,
  reason?: string,
) {
  return rpc<{ success: boolean }>('admin_verify_guardian_link', {
    p_school: schoolId,
    p_link: linkId,
    p_verified: verified,
    p_reason: reason ?? null,
  });
}

export function adminUnlinkGuardian(schoolId: string, linkId: string, reason?: string) {
  return rpc<{ success: boolean }>('admin_unlink_guardian', {
    p_school: schoolId,
    p_link: linkId,
    p_reason: reason ?? null,
  });
}

export function adminLinkGuardian(
  schoolId: string,
  studentId: string,
  guardianId: string,
  relationship?: string,
) {
  return rpc<{ success: boolean; linkId?: string }>('admin_link_guardian', {
    p_school: schoolId,
    p_student: studentId,
    p_guardian: guardianId,
    p_relationship: relationship ?? 'guardian',
  });
}

export function adminAddGuardian(input: {
  schoolId: string;
  studentId: string;
  fullName: string;
  relationship?: string;
  phone?: string;
  email?: string;
  isPrimary?: boolean;
  isFeePayer?: boolean;
  canPickup?: boolean;
}) {
  return rpc<string>('admin_add_guardian', {
    p_school: input.schoolId,
    p_student_id: input.studentId,
    p_full_name: input.fullName,
    p_relationship: input.relationship ?? 'guardian',
    p_phone_e164: input.phone ?? null,
    p_email: input.email ?? null,
    p_is_primary: input.isPrimary ?? false,
    p_is_fee_payer: input.isFeePayer ?? false,
    p_can_pickup: input.canPickup ?? true,
  });
}

export function adminSetCollectorActive(schoolId: string, id: string, active: boolean) {
  return rpc<{ success: boolean }>('admin_set_collector_active', {
    p_school: schoolId,
    p_id: id,
    p_active: active,
  });
}

export function adminAddCollectorAuthorization(input: {
  schoolId: string;
  studentId: string;
  name: string;
  phone?: string;
  validFrom?: string;
  validTo?: string;
  guardianId?: string;
}) {
  return rpc<{ success: boolean }>('admin_add_collector_authorization', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_name: input.name,
    p_phone: input.phone ?? null,
    p_valid_from: input.validFrom ?? null,
    p_valid_to: input.validTo ?? null,
    p_guardian_id: input.guardianId ?? null,
  });
}

export function adminContactRepair(
  schoolId: string,
  guardianId: string,
  newPhone: string,
  reason?: string,
) {
  return rpc<{ success: boolean }>('admin_contact_repair', {
    p_school: schoolId,
    p_guardian: guardianId,
    p_new_phone: newPhone,
    p_reason: reason ?? null,
  });
}

export function adminSetParentAccountStatus(schoolId: string, guardianId: string, status: string) {
  return rpc<{ success: boolean }>('admin_set_parent_account_status', {
    p_school: schoolId,
    p_guardian: guardianId,
    p_status: status,
  });
}

export function adminUpdateDocumentExpiry(schoolId: string, documentId: string, expiresOn: string) {
  return rpc<{ success: boolean }>('admin_update_document_expiry', {
    p_school: schoolId,
    p_document: documentId,
    p_expires_on: expiresOn,
  });
}

export function adminDeleteDocument(schoolId: string, documentId: string) {
  return rpc<{ success: boolean }>('admin_delete_document', {
    p_school: schoolId,
    p_document: documentId,
  });
}

export function adminAddStudentNote(
  schoolId: string,
  studentId: string,
  note: string,
  visibility?: string,
) {
  return rpc<{ success: boolean }>('admin_add_student_note', {
    p_school: schoolId,
    p_student: studentId,
    p_note: note,
    p_visibility: visibility ?? 'staff',
  });
}

export function adminDeleteStudentNote(schoolId: string, noteId: string) {
  return rpc<{ success: boolean }>('admin_delete_student_note', {
    p_school: schoolId,
    p_note: noteId,
  });
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export function adminCreateImportBatch(
  schoolId: string,
  kind: string,
  fileName: string,
  totalRows: number,
) {
  return rpc<string>('admin_create_import_batch', {
    p_school: schoolId,
    p_kind: kind,
    p_file_name: fileName,
    p_total_rows: totalRows,
  });
}

export function adminAddImportRow(
  schoolId: string,
  batchId: string,
  rowNo: number,
  raw: Record<string, unknown>,
  errors: unknown[] = [],
) {
  return rpc<string>('admin_add_import_row', {
    p_school: schoolId,
    p_batch_id: batchId,
    p_row_no: rowNo,
    p_raw: raw,
    p_errors: errors,
  });
}

export function adminCommitImport(schoolId: string, batchId: string) {
  return rpc<{ imported: number; failed: number }>('admin_commit_import', {
    p_school: schoolId,
    p_batch_id: batchId,
  });
}

export function adminImportStatus(schoolId: string, batchId: string) {
  return rpc<AdminFeedRow>('admin_import_status', {
    p_school: schoolId,
    p_batch_id: batchId,
  });
}

export function adminRollbackImport(schoolId: string, batchId: string) {
  return rpc<{ success: boolean }>('admin_rollback_import', {
    p_school: schoolId,
    p_batch: batchId,
  });
}

// ---------------------------------------------------------------------------
// Academics
// ---------------------------------------------------------------------------

export function adminCreateAcademicYear(
  schoolId: string,
  name: string,
  startsOn: string,
  endsOn: string,
  isCurrent = false,
) {
  return rpc<string>('admin_create_academic_year', {
    p_school: schoolId,
    p_name: name,
    p_starts_on: startsOn,
    p_ends_on: endsOn,
    p_is_current: isCurrent,
  });
}

export function adminCreateTerm(
  schoolId: string,
  academicYearId: string,
  name: string,
  ordinal: number,
  startsOn: string,
  endsOn: string,
) {
  return rpc<string>('admin_create_term', {
    p_school: schoolId,
    p_academic_year_id: academicYearId,
    p_name: name,
    p_ordinal: ordinal,
    p_starts_on: startsOn,
    p_ends_on: endsOn,
  });
}

export function adminSetTermStatus(
  schoolId: string,
  termId: string,
  status: string,
  reason?: string,
) {
  return rpc<void>('admin_set_term_status', {
    p_school: schoolId,
    p_term_id: termId,
    p_status: status,
    p_reason: reason ?? null,
  });
}

export function adminSetCurrentYear(schoolId: string, yearId: string) {
  return rpc<{ success: boolean }>('admin_set_current_year', {
    p_school: schoolId,
    p_year: yearId,
  });
}

export function adminSetCurrentTerm(schoolId: string, termId: string) {
  return rpc<{ success: boolean }>('admin_set_current_term', {
    p_school: schoolId,
    p_term: termId,
  });
}

export function adminLockTerm(schoolId: string, termId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_lock_term', {
    p_school: schoolId,
    p_term: termId,
    p_reason: reason,
  });
}

export function adminUnlockTerm(schoolId: string, termId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_unlock_term', {
    p_school: schoolId,
    p_term: termId,
    p_reason: reason,
  });
}

export function adminCreateClass(
  schoolId: string,
  name: string,
  levelId: string,
  stream?: string,
  capacity?: number,
) {
  return rpc<string>('admin_create_class', {
    p_school: schoolId,
    p_name: name,
    p_level_id: levelId,
    p_stream: stream ?? null,
    p_capacity: capacity ?? null,
  });
}

export function adminUpdateClass(
  schoolId: string,
  classId: string,
  fields: { name?: string; stream?: string; capacity?: number },
) {
  return rpc<void>('admin_update_class', {
    p_school: schoolId,
    p_class_id: classId,
    p_name: fields.name ?? null,
    p_stream: fields.stream ?? null,
    p_capacity: fields.capacity ?? null,
  });
}

export function adminAssignClassTeacher(schoolId: string, classId: string, membershipId: string) {
  return rpc<{ success: boolean }>('admin_assign_class_teacher', {
    p_school: schoolId,
    p_class: classId,
    p_teacher_membership: membershipId,
  });
}

export function adminCreateSubject(
  schoolId: string,
  code: string,
  name: string,
  isCompulsory = true,
) {
  return rpc<string>('admin_create_subject', {
    p_school: schoolId,
    p_code: code,
    p_name: name,
    p_is_compulsory: isCompulsory,
  });
}

export function adminAssignSubjectToClass(
  schoolId: string,
  classId: string,
  subjectId: string,
  academicYearId: string,
  weight = 1,
) {
  return rpc<string>('admin_assign_subject_to_class', {
    p_school: schoolId,
    p_class_id: classId,
    p_subject_id: subjectId,
    p_academic_year_id: academicYearId,
    p_weight: weight,
  });
}

export function adminCreateTeacherAssignment(
  schoolId: string,
  membershipId: string,
  classId: string,
  subjectId: string,
  academicYearId: string,
) {
  return rpc<string>('admin_create_teacher_assignment', {
    p_school: schoolId,
    p_teacher_membership_id: membershipId,
    p_class_id: classId,
    p_subject_id: subjectId,
    p_academic_year_id: academicYearId,
  });
}

export function adminAssignTeacher(schoolId: string, classSubjectId: string, membershipId: string) {
  return rpc<void>('admin_assign_teacher', {
    p_school: schoolId,
    p_class_subject_id: classSubjectId,
    p_teacher_membership_id: membershipId,
  });
}

export function adminCreateAssessmentType(schoolId: string, code: string, name: string) {
  return rpc<string>('admin_create_assessment_type', {
    p_school: schoolId,
    p_code: code,
    p_name: name,
  });
}

export function adminCreateGradingScheme(schoolId: string, name: string, isActive = true) {
  return rpc<string>('admin_create_grading_scheme', {
    p_school: schoolId,
    p_name: name,
    p_is_active: isActive,
  });
}

export function adminAddGradingBand(
  schoolId: string,
  schemeId: string,
  scoreRange: string,
  grade: string,
  remark?: string,
  points = 0,
) {
  return rpc<string>('admin_add_grading_band', {
    p_school: schoolId,
    p_scheme_id: schemeId,
    p_score_range: scoreRange,
    p_grade: grade,
    p_remark: remark ?? null,
    p_points: points,
  });
}

export function adminUpdateGradingBand(
  schoolId: string,
  bandId: string,
  fields: Record<string, unknown>,
) {
  return rpc<{ success: boolean }>('admin_update_grading_band', {
    p_school: schoolId,
    p_band: bandId,
    p_fields: fields,
  });
}

export function adminCopyAssessments(schoolId: string, fromTermId: string, toTermId: string) {
  return rpc<{ success: boolean; copied: number }>('admin_copy_assessments', {
    p_school: schoolId,
    p_from_term: fromTermId,
    p_to_term: toTermId,
  });
}

// ---------------------------------------------------------------------------
// Marks & report cards
// ---------------------------------------------------------------------------

export function adminApproveMarkSheet(schoolId: string, sheetId: string, comments?: string) {
  return rpc<void>('admin_approve_mark_sheet', {
    p_school: schoolId,
    p_mark_sheet_id: sheetId,
    p_comments: comments ?? null,
  });
}

export function adminReturnMarkSheet(schoolId: string, sheetId: string, comments: string) {
  return rpc<void>('admin_return_mark_sheet', {
    p_school: schoolId,
    p_mark_sheet_id: sheetId,
    p_comments: comments,
  });
}

export function adminReopenMarkSheet(schoolId: string, sheetId: string, reason: string) {
  return rpc<void>('admin_reopen_mark_sheet', {
    p_school: schoolId,
    p_mark_sheet_id: sheetId,
    p_reason: reason,
  });
}

export function adminSendMarksReminder(schoolId: string, sheetId: string) {
  return rpc<{ success: boolean }>('admin_send_reminder', {
    p_school: schoolId,
    p_mark_sheet: sheetId,
  });
}

export function adminApproveCorrection(schoolId: string, requestId: string, comment?: string) {
  return rpc<{ success: boolean }>('admin_approve_correction', {
    p_school: schoolId,
    p_request: requestId,
    p_comment: comment ?? null,
  });
}

export function adminRejectCorrection(schoolId: string, requestId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_reject_correction', {
    p_school: schoolId,
    p_request: requestId,
    p_reason: reason,
  });
}

export function adminPublishReportCards(schoolId: string, classId: string, termId: string) {
  return rpc<number>('admin_publish_report_cards', {
    p_school: schoolId,
    p_class_id: classId,
    p_term_id: termId,
  });
}

export function adminWithdrawReportCards(
  schoolId: string,
  classId: string,
  termId: string,
  reason: string,
) {
  return rpc<number>('admin_withdraw_report_cards', {
    p_school: schoolId,
    p_class_id: classId,
    p_term_id: termId,
    p_reason: reason,
  });
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export function adminRecordAttendance(
  schoolId: string,
  classId: string,
  date: string,
  records: { student_id: string; status: string; reason?: string }[],
) {
  return rpc<number>('admin_record_attendance', {
    p_school: schoolId,
    p_class_id: classId,
    p_date: date,
    p_records: records,
  });
}

export function adminApproveAttendanceCorrection(
  schoolId: string,
  correctionId: string,
  comment?: string,
) {
  return rpc<{ success: boolean }>('admin_approve_attendance_correction', {
    p_school: schoolId,
    p_correction: correctionId,
    p_comment: comment ?? null,
  });
}

export function adminRejectAttendanceCorrection(
  schoolId: string,
  correctionId: string,
  reason?: string,
) {
  return rpc<{ success: boolean }>('admin_reject_attendance_correction', {
    p_school: schoolId,
    p_correction: correctionId,
    p_reason: reason ?? null,
  });
}

export function adminToggleAbsenceFollowup(schoolId: string, studentId: string, followed: boolean) {
  return rpc<{ success: boolean }>('admin_toggle_absence_followup', {
    p_school: schoolId,
    p_student: studentId,
    p_followed: followed,
  });
}

// ---------------------------------------------------------------------------
// Term closing
// ---------------------------------------------------------------------------

export function adminCompleteClosingItem(schoolId: string, itemId: string) {
  return rpc<{ success: boolean }>('admin_complete_closing_item', {
    p_school: schoolId,
    p_item: itemId,
  });
}

export function adminWaiveClosingItem(schoolId: string, itemId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_waive_closing_item', {
    p_school: schoolId,
    p_item: itemId,
    p_reason: reason,
  });
}

// ---------------------------------------------------------------------------
// Users, roles & security
// ---------------------------------------------------------------------------

export function adminInviteUser(schoolId: string, email: string, fullName: string, role: string) {
  return rpc<{ success: boolean }>('admin_invite_user', {
    p_school: schoolId,
    p_email: email,
    p_full_name: fullName,
    p_role: role,
  });
}

export function adminDeactivateUser(schoolId: string, userId: string, reason: string) {
  return rpc<void>('admin_deactivate_user', {
    p_school: schoolId,
    p_user_id: userId,
    p_reason: reason,
  });
}

export function adminReactivateUser(schoolId: string, userId: string) {
  return rpc<void>('admin_reactivate_user', {
    p_school: schoolId,
    p_user_id: userId,
  });
}

export function adminResetUserMfa(schoolId: string, userId: string) {
  return rpc<void>('admin_reset_user_mfa', {
    p_school: schoolId,
    p_user_id: userId,
  });
}

export function adminSendPasswordReset(schoolId: string, userId: string) {
  return rpc<{ success: boolean }>('admin_send_password_reset', {
    p_school: schoolId,
    p_user: userId,
  });
}

export function adminSignoutEverywhere(schoolId: string, userId: string) {
  return rpc<{ success: boolean }>('admin_signout_everywhere', {
    p_school: schoolId,
    p_user: userId,
  });
}

export function adminAssignRole(
  schoolId: string,
  userId: string,
  roleId: string,
  startsOn?: string,
  endsOn?: string,
  scope?: Record<string, unknown>,
) {
  return rpc<string>('admin_assign_role', {
    p_school: schoolId,
    p_user_id: userId,
    p_role_id: roleId,
    p_starts_on: startsOn ?? null,
    p_ends_on: endsOn ?? null,
    p_scope: scope ?? null,
  });
}

export function adminCreateRole(
  schoolId: string,
  name: string,
  description: string,
  permissionKeys: string[],
) {
  return rpc<{ success: boolean; roleId: string }>('admin_create_role', {
    p_school: schoolId,
    p_name: name,
    p_description: description,
    p_permission_keys: permissionKeys,
  });
}

export function adminSetRolePermission(
  schoolId: string,
  roleId: string,
  permission: string,
  enabled: boolean,
) {
  return rpc<{ success: boolean }>('admin_set_role_permission', {
    p_school: schoolId,
    p_role: roleId,
    p_permission: permission,
    p_enabled: enabled,
  });
}

export function adminDecideChangeRequest(
  schoolId: string,
  requestId: string,
  status: 'approved' | 'rejected',
  note?: string,
) {
  return rpc<{ success: boolean }>('admin_decide_change_request', {
    p_school: schoolId,
    p_request: requestId,
    p_status: status,
    p_note: note ?? null,
  });
}

// ---------------------------------------------------------------------------
// Comms
// ---------------------------------------------------------------------------

export function adminComposeNotice(input: {
  schoolId: string;
  title: string;
  body: string;
  audience: string;
  audienceIds?: string[];
  channels?: string[];
  scheduledAt?: string;
  status?: 'sent' | 'scheduled' | 'draft';
}) {
  return rpc<{ success: boolean }>('admin_compose_notice', {
    p_school: input.schoolId,
    p_title: input.title,
    p_body: input.body,
    p_audience: input.audience,
    p_audience_ids: input.audienceIds ?? null,
    p_channels: input.channels ?? ['inapp'],
    p_scheduled_at: input.scheduledAt ?? null,
    p_status: input.status ?? null,
  });
}

export function adminSetMessageStatus(
  schoolId: string,
  messageId: string,
  status: string,
  internalNote?: string,
) {
  return rpc<{ success: boolean }>('admin_set_message_status', {
    p_school: schoolId,
    p_message: messageId,
    p_status: status,
    p_internal_note: internalNote ?? null,
  });
}

export function adminAssignMessage(schoolId: string, messageId: string, assignedTo: string) {
  return rpc<void>('admin_assign_message', {
    p_school: schoolId,
    p_message_id: messageId,
    p_assigned_to: assignedTo,
  });
}

export function adminReplyMessage(schoolId: string, messageId: string, body: string) {
  return rpc<string>('admin_reply_message', {
    p_school: schoolId,
    p_message_id: messageId,
    p_body: body,
  });
}

export function adminCreateEvent(
  schoolId: string,
  title: string,
  description: string,
  eventDate: string,
  eventType = 'event',
  audience = 'all',
) {
  return rpc<string>('admin_create_event', {
    p_school: schoolId,
    p_title: title,
    p_description: description,
    p_event_date: eventDate,
    p_event_type: eventType,
    p_audience: audience,
  });
}

export function adminRequestFeeChange(
  schoolId: string,
  changeType: string,
  oldValue: string,
  newValue: string,
  reason: string,
) {
  return rpc<{ success: boolean }>('admin_request_fee_change', {
    p_school: schoolId,
    p_change_type: changeType,
    p_old_value: oldValue,
    p_new_value: newValue,
    p_reason: reason,
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function adminMergeSchoolSettings(schoolId: string, patch: Record<string, unknown>) {
  return rpc<{ success: boolean }>('admin_merge_school_settings', {
    p_school: schoolId,
    p_patch: patch,
  });
}

export function adminRequestOwnerChange(schoolId: string, area: string, details: string) {
  return rpc<{ success: boolean; requestId: string }>('admin_request_owner_change', {
    p_school: schoolId,
    p_area: area,
    p_details: details,
  });
}

export function adminGradingSchemes(schoolId: string) {
  return rpc<AdminFeedRow[]>('admin_grading_schemes', { p_school: schoolId });
}

export function adminUpdateSchoolProfile(input: {
  schoolId: string;
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  motto?: string;
}) {
  return rpc<void>('admin_update_school_profile', {
    p_school: input.schoolId,
    p_name: input.name ?? null,
    p_address: input.address ?? null,
    p_phone: input.phone ?? null,
    p_email: input.email ?? null,
    p_motto: input.motto ?? null,
  });
}

// ---------------------------------------------------------------------------
// Portal gap wrappers (migrations 0032-0033)
// ---------------------------------------------------------------------------

export async function uploadStudentDocumentFile(
  schoolId: string,
  studentId: string,
  file: File,
): Promise<string> {
  const supabase = getSupabase();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const path = `${schoolId}/${studentId}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage.from('documents').upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) throw toAppError(error);
  return path;
}

export async function getSignedDocumentUrl(storagePath: string): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(storagePath, 60);
  if (error) throw toAppError(error);
  if (!data?.signedUrl) throw new Error('Unable to generate signed document URL');
  return data.signedUrl;
}

export function adminUploadDocument(input: {
  schoolId: string;
  studentId: string;
  docType: string;
  storagePath?: string;
  title?: string;
  visibility?: string;
  expiresOn?: string;
}) {
  return rpc<{ id: string; success: boolean }>('admin_upload_document', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_doc_type: input.docType,
    p_storage_path: input.storagePath ?? '',
    p_title: input.title ?? null,
    p_visibility: input.visibility ?? 'staff',
    p_expires_on: input.expiresOn ?? null,
  });
}

export function adminCreateAssessment(input: {
  schoolId: string;
  name: string;
  maxScore: number;
  weightPercent: number;
  classSubjectId: string;
  termId?: string;
}) {
  return rpc<string>('admin_create_assessment', {
    p_school: input.schoolId,
    p_name: input.name,
    p_max_score: input.maxScore,
    p_weight_percent: input.weightPercent,
    p_class_subject_id: input.classSubjectId,
    p_term_id: input.termId ?? null,
  });
}

export function adminUpdateGuardianLinkFlags(
  schoolId: string,
  linkId: string,
  flags: { canPickup?: boolean; isPrimary?: boolean },
) {
  return rpc<{ success: boolean }>('admin_update_guardian_link_flags', {
    p_school: schoolId,
    p_link: linkId,
    p_can_pickup: flags.canPickup ?? null,
    p_is_primary: flags.isPrimary ?? null,
  });
}

export function adminLogAction(
  schoolId: string,
  module: string,
  action: string,
  detail?: string,
  sensitive = false,
) {
  return rpc<{ success: boolean }>('admin_log_action', {
    p_school: schoolId,
    p_module: module,
    p_action: action,
    p_detail: detail ?? null,
    p_sensitive: sensitive,
  });
}

export function adminStudentNumbering(schoolId: string) {
  return rpc<{ format?: string; next_number?: number; prefix?: string; suffix?: string }>(
    'admin_student_numbering',
    { p_school: schoolId },
  );
}

export function adminSetMarkState(
  schoolId: string,
  sheetId: string,
  studentId: string,
  state: 'Absent' | 'Exempt',
) {
  return rpc<{ success: boolean }>('admin_set_mark_state', {
    p_school: schoolId,
    p_sheet: sheetId,
    p_student: studentId,
    p_state: state.toLowerCase(),
  });
}

export function adminSuspendStudent(schoolId: string, studentId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_suspend_student', {
    p_school: schoolId,
    p_student: studentId,
    p_reason: reason,
  });
}

export function adminWithdrawStudent(schoolId: string, studentId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_withdraw_student', {
    p_school: schoolId,
    p_student: studentId,
    p_reason: reason,
  });
}

export function adminGraduateStudent(schoolId: string, studentId: string, reason?: string) {
  return rpc<{ success: boolean }>('admin_graduate_student', {
    p_school: schoolId,
    p_student: studentId,
    p_reason: reason ?? null,
  });
}

export function adminReinstateStudent(schoolId: string, studentId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_reinstate_student', {
    p_school: schoolId,
    p_student: studentId,
    p_reason: reason,
  });
}

export function adminBulkMoveStudents(
  schoolId: string,
  fromClassId: string,
  toClassId: string,
  studentIds: string[],
) {
  return rpc<{ success: boolean }>('admin_bulk_move_students', {
    p_school: schoolId,
    p_from_class: fromClassId,
    p_to_class: toClassId,
    p_student_ids: studentIds,
  });
}

export function adminRejectGuardianLink(schoolId: string, linkId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_reject_guardian_link', {
    p_school: schoolId,
    p_link: linkId,
    p_reason: reason,
  });
}

export function adminDeactivateGuardian(schoolId: string, linkId: string, reason: string) {
  return rpc<{ success: boolean }>('admin_deactivate_guardian', {
    p_school: schoolId,
    p_link_id: linkId,
    p_reason: reason,
  });
}

export function adminBlockParentPhone(schoolId: string, phoneE164: string, reason: string) {
  return rpc<{ success: boolean }>('admin_block_parent_phone', {
    p_school: schoolId,
    p_phone_e164: phoneE164,
    p_reason: reason,
  });
}

export function adminVerifyGuardian(
  schoolId: string,
  linkId: string,
  method: string,
  notes?: string,
) {
  return rpc<{ success: boolean }>('admin_verify_guardian', {
    p_school: schoolId,
    p_link_id: linkId,
    p_verification_method: method,
    p_notes: notes ?? null,
  });
}

export function adminResolveDataQualityIssue(
  schoolId: string,
  issueId: string,
  resolution: string,
) {
  return rpc<{ success: boolean }>('admin_resolve_data_quality_issue', {
    p_school: schoolId,
    p_issue: issueId,
    p_resolution: resolution,
  });
}

export function adminLogReportExport(
  schoolId: string,
  reportKey: string,
  format: string,
  sensitive: boolean,
) {
  return rpc<{ success: boolean }>('log_report_export', {
    p_school: schoolId,
    p_report_key: reportKey,
    p_format: format,
    p_sensitive: sensitive,
    p_filters: {},
  });
}

export function adminSetClassArchived(schoolId: string, classId: string, archived: boolean) {
  return rpc<{ success: boolean; archived: boolean }>('admin_set_class_archived', {
    p_school: schoolId,
    p_class_id: classId,
    p_archived: archived,
  });
}

export function adminSetFeeClearance(schoolId: string, studentId: string, cleared: boolean) {
  return rpc<{ success: boolean; cleared: boolean }>('admin_set_fee_clearance', {
    p_school: schoolId,
    p_student: studentId,
    p_cleared: cleared,
  });
}

export function adminReviewMarkSheet(schoolId: string, sheetId: string, comment?: string) {
  return rpc<{ success: boolean; already_reviewed?: boolean }>('admin_review_mark_sheet', {
    p_school: schoolId,
    p_sheet: sheetId,
    ...(comment ? { p_comment: comment } : {}),
  });
}

export function adminVerifyRegister(schoolId: string, classId: string, date?: string) {
  return rpc<{ success: boolean }>('admin_verify_register', {
    p_school: schoolId,
    p_class_id: classId,
    ...(date ? { p_date: date } : {}),
  });
}

export function adminSendRegisterReminder(schoolId: string, classId: string) {
  return rpc<{ success: boolean; teacher_name?: string; teacher_email?: string }>(
    'admin_send_register_reminder',
    { p_school: schoolId, p_class_id: classId },
  );
}

export interface StudentAcademicsSubject {
  subjectName: string;
  averagePct: number;
  assessmentCount: number;
  grade: string | null;
  remark: string | null;
  assessments: { name: string; scoreText: string; maxText: string; pct: number }[];
}

export interface StudentAcademicsTerm {
  id: string;
  name: string;
  startsOn: string;
  locked: boolean;
  averagePct: number;
  reportStatus: string;
  subjects: StudentAcademicsSubject[];
}

export function adminStudentAcademics(schoolId: string, studentId: string) {
  return rpc<{ terms: StudentAcademicsTerm[] }>('admin_student_academics', {
    p_school: schoolId,
    p_student: studentId,
  });
}

export interface StudentAttendanceDay {
  date: string;
  dow: string;
  status: 'present' | 'absent' | 'late' | 'excused' | '';
}

export function adminStudentAttendanceDays(schoolId: string, studentId: string, days = 20) {
  return rpc<StudentAttendanceDay[]>('admin_student_attendance_days', {
    p_school: schoolId,
    p_student: studentId,
    p_days: days,
  });
}

// ---------------------------------------------------------------------------
// Pure School Administrator RPCs (0051_pure_administrator_rebuild)
// ---------------------------------------------------------------------------

export interface AdminWorkspaceExtras {
  statusRequests: {
    id: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    requestedStatus: string;
    effectiveDate: string;
    reason: string;
    status: string;
    decisionNote?: string | null;
    createdAt: string;
  }[];
  promotionBatches: {
    id: string;
    title: string;
    sourceClassId: string;
    sourceClassName: string | null;
    status: string;
    createdAt: string;
    items: {
      id: string;
      studentId: string;
      studentName: string;
      admissionNo: string;
      proposedClassId: string | null;
      disposition: string;
      note: string | null;
    }[];
  }[];
  recordCorrections: {
    id: string;
    studentId: string;
    studentName: string;
    requestedByLabel: string;
    fieldName: string;
    oldValue: string | null;
    newValue: string;
    reason: string;
    documentPath: string | null;
    status: string;
    createdAt: string;
  }[];
  housesGroups: {
    id: string;
    kind: string;
    name: string;
    patronName: string | null;
    description: string | null;
    memberCount: number;
  }[];
  generatedLetters: {
    id: string;
    studentId: string;
    studentName: string;
    letterType: string;
    referenceNo: string;
    recipientName: string | null;
    bodyPreview: string;
    createdAt: string;
  }[];
  accessReviews: {
    id: string;
    reviewerName: string;
    usersReviewed: number;
    issuesFlagged: number;
    checklist: Record<string, unknown>;
    summary: string;
    createdAt: string;
  }[];
  supportRequests: {
    id: string;
    pagePath: string;
    subject: string;
    details: string;
    status: string;
    createdAt: string;
  }[];
}

export function adminWorkspaceExtras(schoolId: string) {
  return rpc<AdminWorkspaceExtras>('admin_workspace_extras', {
    p_school: schoolId,
  });
}

export function adminPrepareStatusRequest(input: {
  schoolId: string;
  studentId: string;
  requestedStatus: 'suspended' | 'withdrawn' | 'graduated' | 'active';
  reason: string;
  effectiveDate?: string;
  docPath?: string;
}) {
  return rpc<string>('admin_prepare_status_request', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_requested_status: input.requestedStatus,
    p_reason: input.reason,
    p_effective_date: input.effectiveDate ?? null,
    p_doc_path: input.docPath ?? null,
  });
}

export function adminApplyStatusRequest(schoolId: string, requestId: string) {
  return rpc<{ success: boolean }>('admin_apply_status_request', {
    p_school: schoolId,
    p_request_id: requestId,
  });
}

export function adminSavePromotionBatch(
  schoolId: string,
  sourceClassId: string,
  title: string,
  items: {
    student_id: string;
    proposed_class_id?: string | null;
    disposition: string;
    note?: string | null;
  }[],
) {
  return rpc<string>('admin_save_promotion_batch', {
    p_school: schoolId,
    p_source_class_id: sourceClassId,
    p_title: title,
    p_items: items,
  });
}

export function adminSubmitPromotionBatch(schoolId: string, batchId: string) {
  return rpc<{ success: boolean }>('admin_submit_promotion_batch', {
    p_school: schoolId,
    p_batch_id: batchId,
  });
}

export function adminApplyPromotionBatch(schoolId: string, batchId: string) {
  return rpc<{ success: boolean; appliedCount: number }>('admin_apply_promotion_batch', {
    p_school: schoolId,
    p_batch_id: batchId,
  });
}

export function adminApplyRecordCorrection(input: {
  schoolId: string;
  studentId: string;
  fieldName: 'first_name' | 'last_name' | 'dob' | 'address' | 'preferred_name';
  newValue: string;
  reason: string;
  documentPath?: string;
  requestedByLabel?: string;
}) {
  return rpc<string>('admin_apply_record_correction', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_field_name: input.fieldName,
    p_new_value: input.newValue,
    p_reason: input.reason,
    p_document_path: input.documentPath ?? null,
    p_requested_by_label: input.requestedByLabel ?? 'Office Correction',
  });
}

export function adminUpsertHouseGroup(input: {
  schoolId: string;
  kind: 'house' | 'club' | 'group';
  name: string;
  patron?: string;
  description?: string;
  id?: string;
}) {
  return rpc<string>('admin_upsert_house_group', {
    p_school: input.schoolId,
    p_kind: input.kind,
    p_name: input.name,
    p_patron: input.patron ?? null,
    p_description: input.description ?? null,
    p_id: input.id ?? null,
  });
}

export function adminDeleteHouseGroup(schoolId: string, id: string) {
  return rpc<void>('admin_delete_house_group', {
    p_school: schoolId,
    p_id: id,
  });
}

export function adminGenerateLetter(input: {
  schoolId: string;
  studentId: string;
  letterType: 'enrolment_confirmation' | 'introduction_letter' | 'attendance_letter';
  recipient?: string;
}) {
  return rpc<{ id: string; referenceNo: string; bodyPreview: string }>('admin_generate_letter', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_letter_type: input.letterType,
    p_recipient: input.recipient ?? null,
  });
}

export function adminSubmitAccessReview(input: {
  schoolId: string;
  usersReviewed: number;
  issuesFlagged: number;
  checklist: Record<string, unknown>;
  summary: string;
}) {
  return rpc<string>('admin_submit_access_review', {
    p_school: input.schoolId,
    p_users_reviewed: input.usersReviewed,
    p_issues_flagged: input.issuesFlagged,
    p_checklist: input.checklist,
    p_summary: input.summary,
  });
}

export function adminCreateSupportRequest(input: {
  schoolId: string;
  pagePath: string;
  subject: string;
  details: string;
}) {
  return rpc<string>('admin_create_support_request', {
    p_school: input.schoolId,
    p_page_path: input.pagePath,
    p_subject: input.subject,
    p_details: input.details,
  });
}

export function adminApplyAttendanceCorrectionWithinWindow(
  schoolId: string,
  correctionId: string,
  comment?: string,
) {
  return rpc<{ outcome: 'applied' | 'forwarded_to_headteacher'; withinWindow: boolean }>(
    'admin_apply_attendance_correction_within_window',
    {
      p_school: schoolId,
      p_correction: correctionId,
      p_comment: comment ?? null,
    },
  );
}

export function adminUpdateGuardianPhoneSensitive(
  schoolId: string,
  guardianId: string,
  newPhone: string,
  reason: string,
) {
  return rpc<{ success: boolean }>('admin_update_guardian_phone_sensitive', {
    p_school: schoolId,
    p_guardian: guardianId,
    p_new_phone: newPhone,
    p_reason: reason,
  });
}

export function adminRequestBulkNotice(input: {
  schoolId: string;
  title: string;
  body: string;
  audience: string;
  channels: string[];
  scheduledAt?: string | null;
}) {
  return rpc<string>('admin_request_bulk_notice', {
    p_school: input.schoolId,
    p_title: input.title,
    p_body: input.body,
    p_audience: input.audience,
    p_channels: input.channels,
    p_scheduled_at: input.scheduledAt ?? null,
  });
}
