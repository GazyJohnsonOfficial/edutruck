import { getSupabase } from './supabase';
import { toAppError } from './errors';

async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toAppError(error);
  return data as T;
}

export interface HeadteacherWorkspaceFeed {
  profile: {
    userId: string;
    fullName: string;
    email: string;
    phone: string;
    mfaEnabled: boolean;
    aal: 'aal1' | 'aal2' | string;
    notificationPrefs: Record<string, boolean>;
  };
  school: {
    id: string;
    name: string;
    academicYearId: string | null;
    academicYear: string | null;
    termId: string | null;
    currentTerm: string | null;
    termStatus: string | null;
    termLocked: boolean;
    startsOn: string | null;
    endsOn: string | null;
    nextTermBeginsOn: string | null;
    attendancePolicy: {
      registerType: 'daily' | 'period' | string;
      lateCutoff: string;
      correctionWindowDays: number;
      absenceThresholdDays: number;
    };
    academicPolicy: {
      feeHoldForReportCards: boolean;
      showPositionToParents: boolean;
      promotionPassMark: number;
      reportCardCoverNote: string;
    };
  };
  years: Array<{
    id: string;
    name: string;
    startsOn: string;
    endsOn: string;
    isCurrent: boolean;
  }>;
  terms: Array<{
    id: string;
    yearId: string;
    yearName: string;
    name: string;
    ordinal: number;
    startsOn: string;
    endsOn: string;
    nextTermBeginsOn: string | null;
    status: 'open' | 'closed' | 'locked' | string;
    isCurrent: boolean;
    lockedAt: string | null;
  }>;
  classes: Array<{
    id: string;
    name: string;
    stream: string | null;
    levelName: string;
    capacity: number | null;
    archived: boolean;
    enrolledCount: number;
  }>;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    isCompulsory: boolean;
  }>;
  classSubjects: Array<{
    id: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    hasTeacher: boolean;
  }>;
  marksSheets: Array<{
    id: string;
    classSubjectId: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    termId: string;
    status: 'draft' | 'submitted' | 'in_review' | 'returned' | 'approved' | string;
    version: number;
    submittedBy: string | null;
    submittedByName: string | null;
    submittedAt: string | null;
    classReviewedAt: string | null;
    classReviewComment: string | null;
    reviewComment: string | null;
    reopenReason: string | null;
    reopenRequestedAt: string | null;
    enteredCount: number;
    missingCount: number;
    meanScore: number | null;
    minScore: number | null;
    maxScore: number | null;
    isOwnEntry: boolean;
  }>;
  markCorrections: Array<{
    id: string;
    markId: string;
    studentName: string;
    admissionNo: string;
    className: string;
    subjectName: string;
    assessmentName: string;
    oldScore: number | null;
    oldStatus: string;
    newScore: number | null;
    newStatus: string;
    reason: string;
    evidencePath: string | null;
    requestedByName: string;
    status: 'pending' | 'approved' | 'rejected' | string;
    createdAt: string;
  }>;
  attendanceCorrections: Array<{
    id: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    date: string;
    className: string;
    oldStatus: string;
    newStatus: string;
    reason: string;
    requestedByName: string;
    status: 'pending' | 'approved' | 'rejected' | string;
    createdAt: string;
  }>;
  statusRequests: Array<{
    id: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    className: string;
    requestedStatus: 'suspended' | 'withdrawn' | 'graduated' | 'active' | string;
    effectiveDate: string;
    reason: string;
    status: 'pending_headteacher' | 'approved' | 'rejected' | 'applied' | string;
    decisionNote: string | null;
    createdAt: string;
  }>;
  promotionBatches: Array<{
    id: string;
    title: string;
    sourceClassId: string | null;
    sourceClassName: string;
    status: 'draft' | 'submitted_to_headteacher' | 'approved' | 'rejected' | 'applied' | string;
    createdAt: string;
    items: Array<{
      id: string;
      studentId: string;
      studentName: string;
      admissionNo: string;
      proposedClassId: string | null;
      proposedClassName: string;
      disposition: 'promote' | 'repeat' | 'graduate' | 'leaver' | string;
      note: string | null;
      termAverage: number | null;
    }>;
  }>;
  reportCards: Array<{
    id: string | null;
    studentId: string;
    studentName: string;
    admissionNo: string;
    classId: string;
    className: string;
    termId: string | null;
    status: 'draft' | 'approved' | 'published' | 'superseded' | 'withdrawn' | null;
    version: number | null;
    outOfDate: boolean;
    publishedAt: string | null;
    referenceCode: string | null;
    headteacherRemark: string;
    classTeacherRemark: string;
    termAverage: number | null;
    classRank: number | null;
    feeCleared: boolean;
    withdrawnReason: string | null;
    guardianProvisioned: boolean;
  }>;
  students: Array<{
    id: string;
    admissionNo: string;
    fullName: string;
    gender: string;
    dob: string | null;
    status: string;
    classId: string | null;
    className: string;
    termAverage: number | null;
    classRank: number | null;
    absences14d: number;
    lates14d: number;
    followedUp: boolean;
    feeCleared: boolean;
    openCasesCount: number;
    guardianNames: string;
  }>;
  staff: Array<{
    membershipId: string;
    userId: string;
    fullName: string;
    email: string;
    department: string;
    jobTitle: string;
    classesCount: number;
    subjectsCount: number;
    weeklyPeriods: number;
    studentsLoad: number;
    returnedSheetsCount: number;
  }>;
  assignments: Array<{
    id: string;
    membershipId: string;
    teacherName: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    isClassTeacher: boolean;
    weeklyPeriods: number;
    approvalStatus: 'pending' | 'approved' | 'rejected' | string;
    coverMembershipId: string | null;
  }>;
  staffAttendance: Array<{
    id: string;
    membershipId: string;
    teacherName: string;
    date: string;
    status: 'present' | 'late' | 'absent' | 'on_leave' | string;
    arrivalTime: string | null;
    coverNote: string | null;
  }>;
  leaveRequests: Array<{
    id: string;
    membershipId: string;
    staffName: string;
    startsOn: string;
    endsOn: string;
    reason: string;
    coverPlan: string;
    status: 'pending' | 'approved' | 'rejected' | string;
    decisionNote: string | null;
    createdAt: string;
  }>;
  ownLeaveRequests: Array<{
    id: string;
    startsOn: string;
    endsOn: string;
    reason: string;
    status: string;
  }>;
  observations: Array<{
    id: string;
    membershipId: string;
    teacherName: string;
    classSubjectId: string | null;
    scheduledOn: string;
    observedOn: string | null;
    rating: number | null;
    strengths: string | null;
    growthAreas: string | null;
    followUpDate: string | null;
    status: 'scheduled' | 'completed' | string;
  }>;
  appraisals: Array<{
    id: string;
    membershipId: string;
    teacherName: string;
    cycle: string;
    status: string;
    dueOn: string;
    rating: number | null;
    notes: string | null;
    completedAt: string | null;
  }>;
  staffConcerns: Array<{
    id: string;
    membershipId: string;
    teacherName: string;
    kind: 'concern' | 'commendation' | string;
    note: string;
    createdAt: string;
  }>;
  disciplineCases: Array<{
    id: string;
    studentId: string;
    studentName: string;
    admissionNo: string;
    title: string;
    category: string;
    facts: string;
    statements: string | null;
    outcome: string | null;
    sanction: string | null;
    followUp: string | null;
    safeguardingHandoff: boolean;
    status: 'open' | 'resolved' | 'handoff_welfare' | string;
    incidentDate: string;
    createdAt: string;
  }>;
  behaviourNotes: Array<{
    id: string;
    studentId: string;
    studentName: string;
    category: string;
    note: string;
    incidentDate: string;
    visibility: string;
  }>;
  escalations: Array<{
    id: string;
    senderType: string;
    subject: string;
    body: string;
    status: string;
    internalNote: string | null;
    escalationReason: string | null;
    escalatedAt: string | null;
    headteacherOutcome: string | null;
    createdAt: string;
  }>;
  meetingRequests: Array<{
    id: string;
    requestedByName: string;
    topic: string;
    preferredDate: string | null;
    proposedSlot: string | null;
    outcome: string | null;
    status: 'pending' | 'scheduled' | 'completed' | 'declined' | string;
    createdAt: string;
  }>;
  notices: Array<{
    id: string;
    title: string;
    body: string;
    audience: string;
    status: string;
    recipientCount: number;
    channels: string[];
    scheduledAt: string | null;
    sentAt: string | null;
  }>;
  gradingSchemes: Array<{
    id: string;
    name: string;
    isActive: boolean;
    bands: Array<{
      id: string;
      grade: string;
      remark: string;
      scoreRange: string;
      points: number;
    }>;
  }>;
  assessments: Array<{
    id: string;
    name: string;
    typeCode: string;
    typeName: string;
    className: string;
    subjectName: string;
    maxScore: number;
    weight: number;
    dueDate: string | null;
  }>;
  remarkTemplates: Array<{
    id: string;
    scope: string;
    gradeLabel: string;
    minScore: number;
    maxScore: number;
    templateText: string;
  }>;
  unlockRequests: Array<{
    id: string;
    termId: string;
    reason: string;
    requestedUntil: string | null;
    status: string;
    createdAt: string;
  }>;
  generatedLetters: Array<{
    id: string;
    studentName: string;
    letterType: string;
    referenceNo: string;
    bodyPreview: string;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    at: string;
    action: string;
    tableName: string;
    recordId: string;
    reason: string | null;
    actorName: string;
    before: unknown;
    after: unknown;
  }>;
  rolesSummary: Array<{
    roleKey: string;
    roleName: string;
    memberCount: number;
    permissionsCount: number;
  }>;
  financeSnapshot: {
    billedPesewas: number;
    collectedPesewas: number;
    clearedCount: number;
    activeStudentsCount: number;
  };
  attendanceSummary: {
    presentToday: number;
    lateToday: number;
    absentToday: number;
    excusedToday: number;
    classesMarkedToday: number;
  };
  resultsSummary: {
    processedCount: number;
    schoolAverage: number | null;
    passRate: number | null;
  };
}

export function headteacherWorkspaceFeed(schoolId: string): Promise<HeadteacherWorkspaceFeed> {
  return rpc<HeadteacherWorkspaceFeed>('headteacher_workspace_feed', { p_school: schoolId });
}

export function headteacherReviewMarkSheet(
  schoolId: string,
  sheetId: string,
  decision: 'approved' | 'returned',
  comment?: string,
) {
  return rpc<{ success: boolean; status: string }>('headteacher_review_mark_sheet', {
    p_school: schoolId,
    p_sheet: sheetId,
    p_decision: decision,
    p_comment: comment ?? null,
  });
}

export function headteacherReopenMarkSheet(schoolId: string, sheetId: string, reason: string) {
  return rpc<{ success: boolean }>('headteacher_reopen_mark_sheet', {
    p_school: schoolId,
    p_sheet: sheetId,
    p_reason: reason,
  });
}

export function headteacherDecideMarkCorrection(
  schoolId: string,
  correctionId: string,
  decision: 'approved' | 'rejected',
  note?: string,
) {
  return rpc<{ success: boolean }>('headteacher_decide_mark_correction', {
    p_school: schoolId,
    p_correction: correctionId,
    p_decision: decision,
    p_note: note ?? null,
  });
}

export function headteacherProcessResults(schoolId: string, termId: string) {
  return rpc<{ success: boolean; processedCount: number }>('headteacher_process_results', {
    p_school: schoolId,
    p_term: termId,
  });
}

export function headteacherSaveReportRemark(
  schoolId: string,
  studentId: string,
  termId: string,
  remark: string,
  feeOverrideReason?: string,
) {
  return rpc<string>('headteacher_save_report_remark', {
    p_school: schoolId,
    p_student: studentId,
    p_term: termId,
    p_remark: remark,
    p_fee_override_reason: feeOverrideReason ?? null,
  });
}

export function headteacherPublishReportCards(schoolId: string, termId: string, classId?: string) {
  return rpc<{ success: boolean; publishedCount: number }>('headteacher_publish_report_cards', {
    p_school: schoolId,
    p_term: termId,
    p_class: classId ?? null,
  });
}

export function headteacherWithdrawReportCard(schoolId: string, cardId: string, reason: string) {
  return rpc<{ success: boolean }>('headteacher_withdraw_report_card', {
    p_school: schoolId,
    p_card_id: cardId,
    p_reason: reason,
  });
}

export function headteacherDecidePromotionBatch(
  schoolId: string,
  batchId: string,
  decision: 'approved' | 'rejected',
  note?: string,
) {
  return rpc<{ success: boolean }>('headteacher_decide_promotion_batch', {
    p_school: schoolId,
    p_batch: batchId,
    p_decision: decision,
    p_note: note ?? null,
  });
}

export function headteacherDecideStatusRequest(
  schoolId: string,
  requestId: string,
  decision: 'approved' | 'rejected',
  note: string,
) {
  return rpc<{ success: boolean }>('headteacher_decide_status_request', {
    p_school: schoolId,
    p_request: requestId,
    p_decision: decision,
    p_note: note,
  });
}

export function headteacherUpsertDisciplineCase(input: {
  schoolId: string;
  studentId: string;
  title: string;
  category: string;
  facts: string;
  sanction?: string | undefined;
  outcome?: string | undefined;
  followUp?: string | undefined;
  safeguarding?: boolean | undefined;
  caseId?: string | undefined;
}) {
  return rpc<string>('headteacher_upsert_discipline_case', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_title: input.title,
    p_category: input.category,
    p_facts: input.facts,
    p_sanction: input.sanction ?? null,
    p_outcome: input.outcome ?? null,
    p_follow_up: input.followUp ?? null,
    p_safeguarding: input.safeguarding ?? false,
    p_case_id: input.caseId ?? null,
  });
}

export function headteacherDecideAttendanceCorrection(
  schoolId: string,
  correctionId: string,
  decision: 'approved' | 'rejected',
) {
  return rpc<{ success: boolean }>('headteacher_decide_attendance_correction', {
    p_school: schoolId,
    p_correction: correctionId,
    p_decision: decision,
  });
}

export function headteacherUpdateAttendancePolicy(
  schoolId: string,
  registerType: 'daily' | 'period',
  lateCutoff: string,
  windowDays: number,
  absenceDays: number,
) {
  return rpc<{ success: boolean }>('headteacher_update_attendance_policy', {
    p_school: schoolId,
    p_register_type: registerType,
    p_late_cutoff: lateCutoff,
    p_window_days: windowDays,
    p_absence_days: absenceDays,
  });
}

export function headteacherDecideAssignment(
  schoolId: string,
  assignmentId: string,
  decision: 'approved' | 'rejected',
  coverMembershipId?: string,
) {
  return rpc<{ success: boolean }>('headteacher_decide_assignment', {
    p_school: schoolId,
    p_assignment: assignmentId,
    p_decision: decision,
    p_cover_membership: coverMembershipId ?? null,
  });
}

export function headteacherRecordStaffAttendance(input: {
  schoolId: string;
  membershipId: string;
  date: string;
  status: 'present' | 'late' | 'absent' | 'on_leave';
  arrivalTime?: string | undefined;
  coverNote?: string | undefined;
}) {
  return rpc<string>('headteacher_record_staff_attendance', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_date: input.date,
    p_status: input.status,
    p_arrival: input.arrivalTime ?? null,
    p_cover: input.coverNote ?? null,
  });
}

export function headteacherDecideLeave(
  schoolId: string,
  leaveId: string,
  decision: 'approved' | 'rejected',
  coverPlan?: string,
  note?: string,
) {
  return rpc<{ success: boolean }>('headteacher_decide_leave', {
    p_school: schoolId,
    p_leave: leaveId,
    p_decision: decision,
    p_cover_plan: coverPlan ?? null,
    p_note: note ?? null,
  });
}

export function headteacherSaveObservation(input: {
  schoolId: string;
  membershipId: string;
  scheduledOn: string;
  observedOn?: string | undefined;
  rating?: number | undefined;
  strengths?: string | undefined;
  growthAreas?: string | undefined;
  followUpDate?: string | undefined;
}) {
  return rpc<string>('headteacher_save_observation', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_scheduled: input.scheduledOn,
    p_observed: input.observedOn ?? null,
    p_rating: input.rating ?? null,
    p_strengths: input.strengths ?? null,
    p_growth: input.growthAreas ?? null,
    p_follow_up: input.followUpDate ?? null,
  });
}

export function headteacherSaveAppraisal(input: {
  schoolId: string;
  membershipId: string;
  cycle: string;
  rating: number;
  notes: string;
}) {
  return rpc<string>('headteacher_save_appraisal', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_cycle: input.cycle,
    p_rating: input.rating,
    p_notes: input.notes,
  });
}

export function headteacherHandleEscalation(
  schoolId: string,
  messageId: string,
  action: 'reply' | 'assign_admin' | 'close',
  note: string,
) {
  return rpc<{ success: boolean }>('headteacher_handle_escalation', {
    p_school: schoolId,
    p_message: messageId,
    p_action: action,
    p_note: note,
  });
}

export function headteacherDecideMeetingRequest(
  schoolId: string,
  meetingId: string,
  status: 'scheduled' | 'completed' | 'declined',
  slot?: string,
  outcome?: string,
) {
  return rpc<{ success: boolean }>('headteacher_decide_meeting_request', {
    p_school: schoolId,
    p_meeting: meetingId,
    p_status: status,
    p_slot: slot ?? null,
    p_outcome: outcome ?? null,
  });
}

export function headteacherDecideNotice(
  schoolId: string,
  noticeId: string,
  decision: 'approved' | 'rejected',
) {
  return rpc<{ success: boolean }>('headteacher_decide_notice', {
    p_school: schoolId,
    p_notice: noticeId,
    p_decision: decision,
  });
}

export function headteacherSendNotice(input: {
  schoolId: string;
  title: string;
  body: string;
  audience: 'parents' | 'staff' | 'all';
  isEmergency?: boolean | undefined;
  reason?: string | undefined;
}) {
  return rpc<string>('headteacher_send_notice', {
    p_school: input.schoolId,
    p_title: input.title,
    p_body: input.body,
    p_audience: input.audience,
    p_is_emergency: input.isEmergency ?? false,
    p_reason: input.reason ?? null,
  });
}

export function headteacherSaveGradingBand(input: {
  schoolId: string;
  schemeName: string;
  fromScore: number;
  toScore: number;
  grade: string;
  remark: string;
  points?: number;
}) {
  return rpc<string>('headteacher_save_grading_band', {
    p_school: input.schoolId,
    p_scheme_name: input.schemeName,
    p_from: input.fromScore,
    p_to: input.toScore,
    p_grade: input.grade,
    p_remark: input.remark,
    p_points: input.points ?? 0,
  });
}

export function headteacherLockTerm(schoolId: string, termId: string, reason: string) {
  return rpc<{ success: boolean }>('headteacher_lock_term', {
    p_school: schoolId,
    p_term: termId,
    p_reason: reason,
  });
}

export function headteacherRequestUnlock(
  schoolId: string,
  termId: string,
  reason: string,
  until?: string,
) {
  return rpc<string>('headteacher_request_unlock', {
    p_school: schoolId,
    p_term: termId,
    p_reason: reason,
    p_until: until ?? null,
  });
}

export function headteacherSetCurrentTerm(schoolId: string, termId: string) {
  return rpc<{ success: boolean }>('headteacher_set_current_term', {
    p_school: schoolId,
    p_term: termId,
  });
}

export interface SheetMarkDetailRow {
  studentId: string;
  studentName: string;
  admissionNo: string;
  assessmentName: string;
  maxScore: number;
  weight: number;
  score: number | null;
  status: string;
  version: number;
}

export function headteacherSheetMarks(
  schoolId: string,
  sheetId: string,
): Promise<SheetMarkDetailRow[]> {
  return rpc<SheetMarkDetailRow[]>('headteacher_sheet_marks', {
    p_school: schoolId,
    p_sheet: sheetId,
  });
}

export function headteacherApproveClassMarks(schoolId: string, classId: string, comment?: string) {
  return rpc<{ success: boolean; approvedCount: number }>('headteacher_approve_class_marks', {
    p_school: schoolId,
    p_class: classId,
    p_comment: comment ?? null,
  });
}

export function headteacherSendMarksReminder(schoolId: string, sheetId: string) {
  return rpc<{ success: boolean }>('headteacher_send_marks_reminder', {
    p_school: schoolId,
    p_sheet: sheetId,
  });
}

export function headteacherUpdateAcademicPolicy(input: {
  schoolId: string;
  feeHoldForReportCards: boolean;
  showPositionToParents: boolean;
  promotionPassMark: number;
  nextTermDate?: string | undefined;
  coverNote?: string | undefined;
}) {
  return rpc<{ success: boolean }>('headteacher_update_academic_policy', {
    p_school: input.schoolId,
    p_fee_hold: input.feeHoldForReportCards,
    p_show_positions: input.showPositionToParents,
    p_pass_mark: input.promotionPassMark,
    p_next_term_date: input.nextTermDate ?? null,
    p_cover_note: input.coverNote ?? null,
  });
}

export function headteacherCreateAssessmentRule(input: {
  schoolId: string;
  termId: string;
  classSubjectId: string;
  typeCode: string;
  typeName: string;
  name: string;
  maxScore: number;
  weight: number;
  dueDate?: string | undefined;
}) {
  return rpc<string>('headteacher_create_assessment_rule', {
    p_school: input.schoolId,
    p_term: input.termId,
    p_class_subject_id: input.classSubjectId,
    p_type_code: input.typeCode,
    p_type_name: input.typeName,
    p_name: input.name,
    p_max_score: input.maxScore,
    p_weight: input.weight,
    p_due_date: input.dueDate ?? null,
  });
}

export function headteacherSaveRemarkTemplate(input: {
  schoolId: string;
  scope: 'headteacher' | 'class' | 'subject';
  gradeLabel: string;
  minScore: number;
  maxScore: number;
  text: string;
}) {
  return rpc<string>('headteacher_save_remark_template', {
    p_school: input.schoolId,
    p_scope: input.scope,
    p_grade_label: input.gradeLabel,
    p_min: input.minScore,
    p_max: input.maxScore,
    p_text: input.text,
  });
}

export function headteacherAmendPromotionItem(input: {
  schoolId: string;
  itemId: string;
  disposition: 'promote' | 'repeat' | 'graduate' | 'leaver';
  proposedClassId?: string | undefined;
  note?: string | undefined;
}) {
  return rpc<{ success: boolean }>('headteacher_amend_promotion_item', {
    p_school: input.schoolId,
    p_item: input.itemId,
    p_disposition: input.disposition,
    p_proposed_class: input.proposedClassId ?? null,
    p_note: input.note ?? null,
  });
}

export function headteacherIssueDecisionLetter(input: {
  schoolId: string;
  studentId: string;
  letterType: 'suspension_notice' | 'warning_letter' | 'commendation_letter' | 'closure_notice';
  details: string;
}) {
  return rpc<{ id: string; referenceNo: string }>('headteacher_issue_decision_letter', {
    p_school: input.schoolId,
    p_student: input.studentId,
    p_letter_type: input.letterType,
    p_details: input.details,
  });
}

export function headteacherSaveStaffConcern(input: {
  schoolId: string;
  membershipId: string;
  kind: 'concern' | 'commendation';
  note: string;
}) {
  return rpc<string>('headteacher_save_staff_concern', {
    p_school: input.schoolId,
    p_membership: input.membershipId,
    p_kind: input.kind,
    p_note: input.note,
  });
}

export function headteacherResolveAbsenceFollowup(
  schoolId: string,
  studentId: string,
  followed: boolean,
) {
  return rpc<{ success: boolean }>('headteacher_resolve_absence_followup', {
    p_school: schoolId,
    p_student: studentId,
    p_followed: followed,
  });
}

export function headteacherUpdateNotificationPrefs(
  schoolId: string,
  prefs: Record<string, boolean>,
) {
  return rpc<{ success: boolean }>('headteacher_update_notification_prefs', {
    p_school: schoolId,
    p_prefs: prefs,
  });
}

export function headteacherRequestOwnLeave(input: {
  schoolId: string;
  startsOn: string;
  endsOn: string;
  reason: string;
}) {
  return rpc<string>('headteacher_request_own_leave', {
    p_school: input.schoolId,
    p_starts_on: input.startsOn,
    p_ends_on: input.endsOn,
    p_reason: input.reason,
  });
}
