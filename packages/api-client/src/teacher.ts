import { getSupabase } from './supabase';
import { toAppError } from './errors';

async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toAppError(error);
  return data as T;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MarkStatus =
  'entered' | 'absent_approved' | 'absent_unapproved' | 'makeup_pending' | 'not_assessed';

export type MarkSheetStatus = 'draft' | 'submitted' | 'in_review' | 'returned' | 'approved';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type BehaviourCategory = 'positive' | 'concern' | 'general';

export interface TeacherAssignmentSummary {
  id: string;
  classId: string;
  className: string;
  stream: string | null;
  levelName: string | null;
  classSubjectId: string | null;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  isCompulsory: boolean;
  isClassTeacher: boolean;
  studentCount: number;
  sheetStatus: string;
}

export interface TeacherClassSummary {
  classId: string;
  className: string;
  levelName: string | null;
  isClassTeacher: boolean;
  studentCount: number;
  presentToday: number;
  lateToday: number;
  absentToday: number;
  excusedToday: number;
  registerMarkedToday: boolean;
}

export interface TeacherWorkspaceFeed {
  school: {
    id: string;
    name: string;
    address?: string | null;
    timezone: string;
    academicYearId: string | null;
    academicYear: string | null;
    termId: string | null;
    currentTerm: string | null;
    termStartsOn: string | null;
    termEndsOn: string | null;
    termLocked: boolean;
    attendanceSettings: {
      mode: string;
      lateCutoff: string;
      correctionWindowDays: number;
      periodAttendanceEnabled: boolean;
    };
    permissionsFlags: {
      subjectTeacherViewGuardians: boolean;
      subjectTeacherMessageParents: boolean;
      teacherSeePositions: boolean;
      teacherFeeClearedFlag: boolean;
      resourcesModuleEnabled: boolean;
    };
  };
  profile: {
    userId: string;
    fullName: string;
    email: string;
    employeeNo: string | null;
    department: string | null;
    jobTitle: string | null;
    mfaEnabled: boolean;
  };
  assignments: TeacherAssignmentSummary[];
  classesSummary: TeacherClassSummary[];
  sheets: Array<{
    id: string;
    classSubjectId: string;
    classId: string;
    className: string;
    subjectName: string;
    termId: string;
    status: MarkSheetStatus;
    submittedBy: string | null;
    submittedAt: string | null;
    classReviewedAt: string | null;
    classReviewComment: string | null;
    reviewedAt: string | null;
    reviewComment: string | null;
    updatedAt: string;
    enteredCount: number;
    totalExpected: number;
  }>;
  assessmentsDue: Array<{
    id: string;
    name: string;
    typeName: string;
    classSubjectId: string;
    className: string;
    subjectName: string;
    maxScore: number;
    weight: number;
    dueDate: string | null;
    daysLeft: number | null;
    overdue: boolean;
    sheetStatus: string;
  }>;
  corrections: {
    marks: Array<{
      id: string;
      markId: string;
      studentName: string;
      className: string;
      subjectName: string;
      assessmentName: string;
      oldScore: number | null;
      oldStatus: MarkStatus | null;
      newScore: number | null;
      newStatus: MarkStatus | null;
      reason: string;
      evidencePath: string | null;
      status: 'pending' | 'approved' | 'rejected';
      createdAt: string;
      decidedAt: string | null;
    }>;
    attendance: Array<{
      id: string;
      studentName: string;
      oldStatus: AttendanceStatus;
      newStatus: AttendanceStatus;
      reason: string;
      status: 'pending' | 'approved' | 'rejected';
      createdAt: string;
      reviewedAt: string | null;
    }>;
  };
  alerts: Array<{
    type: 'repeated_absence' | 'missing_guardian' | 'birthday';
    studentId: string;
    studentName: string;
    className: string;
    detail: string;
  }>;
  notices: Array<{
    id: string;
    title: string;
    body: string;
    audience: string;
    sentAt: string | null;
  }>;
  events: Array<{
    id: string;
    title: string;
    description: string | null;
    eventDate: string;
    eventType: string;
  }>;
  chartSeries: Array<{
    label: string;
    axisLabel: string;
    attendanceRate: number;
    presentCount: number;
    totalCount: number;
  }>;
  unreadMessagesCount: number;
  unreadNotificationsCount: number;
}

export interface TeacherMarkGridData {
  termId: string;
  termLocked: boolean;
  classId: string;
  className: string;
  classSubjectId: string;
  subjectName: string;
  subjectCode: string;
  canEdit: boolean;
  sheet: {
    id: string;
    status: MarkSheetStatus;
    submittedBy: string | null;
    submittedAt: string | null;
    classReviewedBy: string | null;
    classReviewedAt: string | null;
    classReviewComment: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    reviewComment: string | null;
    updatedAt: string;
  } | null;
  assessments: Array<{
    id: string;
    name: string;
    typeName: string;
    typeCode: string;
    maxScore: number;
    weight: number;
    dueDate: string | null;
  }>;
  students: Array<{
    id: string;
    admissionNo: string;
    firstName: string;
    lastName: string;
    enrolledAt: string;
    prevTermScoreDisplay: string | null;
  }>;
  marks: Array<{
    id: string;
    assessmentId: string;
    studentId: string;
    score: number | null;
    scoreDisplay: string | null;
    status: MarkStatus;
    reason: string | null;
    version: number;
    enteredBy: string | null;
    enteredByName: string | null;
    updatedAt: string;
  }>;
  gradingBands: Array<{
    grade: string;
    remark: string | null;
    from: number;
    to: number;
  }>;
  subjectRemarks: Array<{
    studentId: string;
    remark: string;
    updatedAt: string;
  }>;
  events: Array<{
    id: string;
    action: string;
    actorName: string | null;
    comment: string | null;
    createdAt: string;
  }>;
}

export interface TeacherMarkCellInput {
  assessment_id: string;
  student_id: string;
  score: string | number | null;
  status?: MarkStatus;
  reason?: string | null;
  clear?: boolean;
}

// ---------------------------------------------------------------------------
// RPC wrappers
// ---------------------------------------------------------------------------

export function teacherWorkspaceFeed(schoolId: string): Promise<TeacherWorkspaceFeed> {
  return rpc('teacher_workspace_feed', { p_school: schoolId });
}

export function teacherClassRoster(
  schoolId: string,
  classId: string,
  search?: string,
): Promise<{
  classId: string;
  isClassTeacher: boolean;
  students: Array<{
    id: string;
    admissionNo: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    preferredName: string | null;
    gender: string | null;
    dob: string | null;
    photoPath: string | null;
    status: string;
    enrolledOn: string | null;
    guardians: Array<{
      id: string;
      fullName: string;
      relationship: string;
      isPrimary: boolean;
      phone: string | null;
    }>;
  }>;
}> {
  return rpc('teacher_class_roster', {
    p_school: schoolId,
    p_class: classId,
    p_search: search ?? null,
  });
}

export function teacherStudentDetail(
  schoolId: string,
  studentId: string,
): Promise<Record<string, unknown>> {
  return rpc('teacher_student_detail', { p_school: schoolId, p_student: studentId });
}

export function teacherMarksGrid(
  schoolId: string,
  classSubjectId: string,
  termId?: string | null,
): Promise<TeacherMarkGridData> {
  return rpc('teacher_marks_grid', {
    p_school: schoolId,
    p_class_subject: classSubjectId,
    p_term: termId ?? null,
  });
}

export function teacherSaveMarks(
  sheetId: string,
  rows: TeacherMarkCellInput[],
  expectedUpdatedAt?: string | null,
): Promise<{ sheetId: string; savedCount: number; updatedAt: string }> {
  return rpc('teacher_save_marks', {
    p_sheet: sheetId,
    p_rows: rows,
    p_expected_updated_at: expectedUpdatedAt ?? null,
  });
}

export function teacherSubmitMarkSheet(
  sheetId: string,
): Promise<{ sheetId: string; status: string }> {
  return rpc('teacher_submit_mark_sheet', { p_sheet: sheetId });
}

export function teacherClassReviewSheet(
  sheetId: string,
  decision: 'reviewed' | 'returned',
  comment?: string | null,
): Promise<{ sheetId: string; decision: string }> {
  return rpc('teacher_class_review_sheet', {
    p_sheet: sheetId,
    p_decision: decision,
    p_comment: comment ?? null,
  });
}

export function teacherRequestMarkCorrection(params: {
  markId: string;
  newScore: number | null;
  newStatus: MarkStatus;
  reason: string;
  evidencePath?: string | null;
}): Promise<string> {
  return rpc('teacher_request_mark_correction', {
    p_mark: params.markId,
    p_new_score: params.newScore,
    p_new_status: params.newStatus,
    p_reason: params.reason,
    p_evidence_path: params.evidencePath ?? null,
  });
}

export function teacherSaveSubjectRemark(params: {
  schoolId: string;
  classSubjectId: string;
  termId: string;
  studentId: string;
  remark: string;
}): Promise<void> {
  return rpc('teacher_save_subject_remark', {
    p_school: params.schoolId,
    p_class_subject: params.classSubjectId,
    p_term: params.termId,
    p_student: params.studentId,
    p_remark: params.remark,
  });
}

export function teacherSaveClassRemark(params: {
  schoolId: string;
  termId: string;
  studentId: string;
  remark: string;
  conductRating?: string | null;
  attitudeRating?: string | null;
  interestNote?: string | null;
  attendanceComment?: string | null;
  promotionRecommendation?: string | null;
}): Promise<void> {
  return rpc('teacher_save_class_remark', {
    p_school: params.schoolId,
    p_term: params.termId,
    p_student: params.studentId,
    p_remark: params.remark,
    p_conduct: params.conductRating ?? null,
    p_attitude: params.attitudeRating ?? null,
    p_interest: params.interestNote ?? null,
    p_attendance_comment: params.attendanceComment ?? null,
    p_promotion: params.promotionRecommendation ?? null,
  });
}

export function teacherAttendanceData(
  schoolId: string,
  classId: string,
  date?: string,
  termId?: string | null,
): Promise<Record<string, unknown>> {
  return rpc('teacher_attendance_data', {
    p_school: schoolId,
    p_class: classId,
    p_date: date ?? new Date().toISOString().slice(0, 10),
    p_term: termId ?? null,
  });
}

export function teacherRecordAttendance(
  schoolId: string,
  classId: string,
  date: string,
  rows: Array<{ student_id: string; status: AttendanceStatus; reason?: string | null }>,
): Promise<{ recordedCount: number; date: string }> {
  return rpc('teacher_record_attendance', {
    p_school: schoolId,
    p_class: classId,
    p_date: date,
    p_rows: rows,
  });
}

export function teacherRecordPeriodAttendance(
  schoolId: string,
  classSubjectId: string,
  date: string,
  periodLabel: string,
  rows: Array<{ student_id: string; status: AttendanceStatus; reason?: string | null }>,
): Promise<{ recordedCount: number; date: string }> {
  return rpc('teacher_record_period_attendance', {
    p_school: schoolId,
    p_class_subject: classSubjectId,
    p_date: date,
    p_period: periodLabel,
    p_rows: rows,
  });
}

export function teacherRequestAttendanceCorrection(
  schoolId: string,
  attendanceId: string,
  newStatus: AttendanceStatus,
  reason: string,
): Promise<string> {
  return rpc('teacher_request_attendance_correction', {
    p_school: schoolId,
    p_attendance_id: attendanceId,
    p_new_status: newStatus,
    p_reason: reason,
  });
}

export function teacherClassOverview(
  schoolId: string,
  classId: string,
  termId?: string | null,
): Promise<Record<string, unknown>> {
  return rpc('teacher_class_overview', {
    p_school: schoolId,
    p_class: classId,
    p_term: termId ?? null,
  });
}

export function teacherReportCardPreview(
  schoolId: string,
  classId: string,
  termId?: string | null,
  studentId?: string | null,
): Promise<Record<string, unknown>> {
  return rpc('teacher_report_card_preview', {
    p_school: schoolId,
    p_class: classId,
    p_term: termId ?? null,
    p_student: studentId ?? null,
  });
}

export function teacherPerformanceStats(
  schoolId: string,
  classSubjectId: string,
  termId?: string | null,
): Promise<Record<string, unknown>> {
  return rpc('teacher_performance_stats', {
    p_school: schoolId,
    p_class_subject: classSubjectId,
    p_term: termId ?? null,
  });
}

export function teacherBehaviourAndMeetings(
  schoolId: string,
  classId: string,
  studentId?: string | null,
): Promise<Record<string, unknown>> {
  return rpc('teacher_behaviour_and_meetings', {
    p_school: schoolId,
    p_class: classId,
    p_student: studentId ?? null,
  });
}

export function teacherAddBehaviourNote(params: {
  schoolId: string;
  studentId: string;
  note: string;
  category?: BehaviourCategory;
  visibility?: 'staff' | 'admin';
  incidentDate?: string | null;
}): Promise<string> {
  return rpc('teacher_add_behaviour_note', {
    p_school: params.schoolId,
    p_student: params.studentId,
    p_note: params.note,
    p_category: params.category ?? 'positive',
    p_visibility: params.visibility ?? 'staff',
    p_incident_date: params.incidentDate ?? null,
  });
}

export function teacherAddParentMeeting(params: {
  schoolId: string;
  classId: string;
  studentId: string;
  guardianId?: string | null;
  meetingType: 'call' | 'in_person' | 'message';
  meetingDate: string;
  topic: string;
  followUp?: string | null;
}): Promise<string> {
  return rpc('teacher_add_parent_meeting', {
    p_school: params.schoolId,
    p_class: params.classId,
    p_student: params.studentId,
    p_guardian: params.guardianId ?? null,
    p_meeting_type: params.meetingType,
    p_meeting_date: params.meetingDate,
    p_topic: params.topic,
    p_follow_up: params.followUp ?? null,
  });
}

export function teacherCommsFeed(schoolId: string): Promise<Record<string, unknown>> {
  return rpc('teacher_comms_feed', { p_school: schoolId });
}

export function teacherSendMessage(params: {
  schoolId: string;
  recipientType: 'staff' | 'parent';
  recipientId: string;
  subject: string;
  body: string;
  studentId?: string | null;
  classId?: string | null;
}): Promise<string> {
  return rpc('teacher_send_message', {
    p_school: params.schoolId,
    p_recipient_type: params.recipientType,
    p_recipient_id: params.recipientId,
    p_subject: params.subject,
    p_body: params.body,
    p_student: params.studentId ?? null,
    p_class: params.classId ?? null,
  });
}

export function teacherReplyMessage(
  schoolId: string,
  messageId: string,
  body: string,
): Promise<string> {
  return rpc('teacher_reply_message', {
    p_school: schoolId,
    p_message_id: messageId,
    p_body: body,
  });
}

export function teacherSendClassNotice(params: {
  schoolId: string;
  classId: string;
  title: string;
  body: string;
  channels?: string[];
  scheduledAt?: string | null;
}): Promise<string> {
  return rpc('teacher_send_class_notice', {
    p_school: params.schoolId,
    p_class: params.classId,
    p_title: params.title,
    p_body: params.body,
    p_channels: params.channels ?? ['in_app'],
    p_scheduled_at: params.scheduledAt ?? null,
  });
}

export function teacherSelfService(schoolId: string): Promise<Record<string, unknown>> {
  return rpc('teacher_self_service', { p_school: schoolId });
}

export function teacherRequestLeave(params: {
  schoolId: string;
  startsOn: string;
  endsOn: string;
  reason: string;
}): Promise<string> {
  return rpc('teacher_request_leave', {
    p_school: params.schoolId,
    p_starts_on: params.startsOn,
    p_ends_on: params.endsOn,
    p_reason: params.reason,
  });
}

export function teacherUpdateNotificationPrefs(
  schoolId: string,
  prefs: Record<string, boolean>,
): Promise<Record<string, boolean>> {
  return rpc('teacher_update_notification_prefs', {
    p_school: schoolId,
    p_prefs: prefs,
  });
}

export interface TeachingResourceItem {
  id: string;
  kind: 'note' | 'assignment' | 'lesson_plan';
  title: string;
  description: string;
  dueDate: string | null;
  sharedWithParents: boolean;
  feedsAssessment: string | null;
  createdAt: string;
}

export function teacherResourcesFeed(
  schoolId: string,
  classSubjectId: string,
): Promise<{ resources: TeachingResourceItem[] }> {
  return rpc('teacher_resources_feed', {
    p_school: schoolId,
    p_class_subject: classSubjectId,
  });
}

export function teacherCreateResource(params: {
  schoolId: string;
  classSubjectId: string;
  kind: 'note' | 'assignment' | 'lesson_plan';
  title: string;
  description?: string;
  dueDate?: string | null;
  sharedWithParents?: boolean;
  feedsAssessment?: string | null;
}): Promise<string> {
  return rpc('teacher_create_resource', {
    p_school: params.schoolId,
    p_class_subject: params.classSubjectId,
    p_kind: params.kind,
    p_title: params.title,
    p_description: params.description ?? '',
    p_due_date: params.dueDate ?? null,
    p_shared_with_parents: params.sharedWithParents ?? false,
    p_feeds_assessment: params.feedsAssessment ?? null,
  });
}

export function teacherDeleteResource(schoolId: string, resourceId: string): Promise<void> {
  return rpc('teacher_delete_resource', {
    p_school: schoolId,
    p_resource_id: resourceId,
  });
}
