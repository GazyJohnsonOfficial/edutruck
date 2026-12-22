import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  adminAcademicsFeed,
  adminAttendanceTrend,
  adminCommsFeed,
  adminPeopleFeed,
  adminSettingsFeed,
  adminStudentsFeed,
  adminWorkspaceExtras,
  type AdminFeedRow,
} from '@edutrack/api-client';
import { useActiveSchool } from '../../../lib/active-school';
import type {
  AbsenceFollowUpItem,
  AccessReviewItem,
  AcademicTerm,
  AcademicYearItem,
  ActiveUserSession,
  ApprovalThresholdItem,
  AssessmentTypeItem,
  AttendanceCorrectionItem,
  AttendanceRegisterRow,
  AttendanceTrendPoint,
  AuditLogEntry,
  CalendarEventItem,
  CollectorAuthorization,
  DataActivityRecord,
  FeeChangeRequest,
  FeeStructureItem,
  GeneratedLetterItem,
  GradingBand,
  GuardianRecord,
  HouseGroupItem,
  LinkVerificationItem,
  MarkCorrectionRequest,
  MarksSubmission,
  MessageInboxItem,
  NoticeItem,
  PaymentReceiptViewItem,
  PromotionBatchRecord,
  RecordCorrectionItem,
  RemarkTemplate,
  RoleChangeRequest,
  RoleDefinition,
  SchoolClass,
  SchoolSettingsState,
  StaffMember,
  StatusRequestItem,
  StudentDocument,
  StudentRecord,
  StudentStatus,
  SubjectAssignment,
  SupportRequestItem,
  TermClosingItem,
  UserAccount,
} from './schoolData';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const str = (v: unknown, fallback = '') => (v == null ? fallback : String(v));

/** ISO timestamp/date -> 'Dec 17, 2026' display string. */
export function fmtDate(v: unknown): string {
  if (v == null || v === '') return '—';
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** ISO timestamp -> '2h ago' style relative age. */
export function timeAgo(v: unknown): string {
  if (v == null || v === '') return '—';
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  const secs = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (secs < 3600) return `${Math.max(1, Math.floor(secs / 60))}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  const days = Math.floor(secs / 86400);
  if (days < 30) return `${days}d ago`;
  return fmtDate(v);
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0] ?? 'th');
}

function titleCase(v: string): string {
  return v
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}

function parseScoreRange(range: unknown): { from: number; to: number } {
  const m = String(range ?? '').match(/[-\d.]+/g);
  if (!m || m.length < 2) return { from: 0, to: 0 };
  return { from: Number(m[0]), to: Number(m[1]) };
}

const STUDENT_STATUS: Record<string, StudentStatus> = {
  active: 'Active',
  suspended: 'Suspended',
  withdrawn: 'Withdrawn',
  graduated: 'Graduated',
};

const GENDER: Record<string, StudentRecord['gender']> = {
  male: 'Male',
  female: 'Female',
};

// ---------------------------------------------------------------------------
// Feed -> view-model mappers
// ---------------------------------------------------------------------------

function mapStudent(r: AdminFeedRow): StudentRecord {
  const rank = r.classRank == null ? null : num(r.classRank);
  const size = num(r.classSize);
  const guardians = (r.guardians as AdminFeedRow[] | undefined) ?? [];
  const documents = ((r.documents as AdminFeedRow[] | undefined) ?? []).map(
    (d): StudentDocument => ({
      id: str(d.id),
      title: str(d.title),
      type: titleCase(str(d.type, 'Document')) as StudentDocument['type'],
      uploadedAt: fmtDate(d.uploadedAt),
      expiryDate: d.expiryDate ? fmtDate(d.expiryDate) : undefined,
      visibility: titleCase(str(d.visibility, 'staff')) as StudentDocument['visibility'],
      storagePath: d.storagePath ? str(d.storagePath) : undefined,
    }),
  );
  const notes = ((r.notes as AdminFeedRow[] | undefined) ?? []).map((n) => ({
    id: str(n.id),
    author: str(n.author, 'Staff'),
    date: fmtDate(n.date),
    visibility: titleCase(str(n.visibility, 'staff')) as never,
    content: str(n.content),
  }));
  const history = ((r.history as AdminFeedRow[] | undefined) ?? []).map((h) => ({
    id: str(h.id),
    date: fmtDate(h.date),
    actor: str(h.actor, 'System'),
    action: str(h.action),
    detail: str(h.detail),
  }));

  return {
    id: str(r.id),
    admissionNo: str(r.admissionNo),
    firstName: str(r.firstName),
    lastName: str(r.lastName),
    preferredName: r.preferredName ? str(r.preferredName) : undefined,
    house: r.house ? str(r.house) : undefined,
    nationality: r.nationality ? str(r.nationality) : undefined,
    intakeYear: r.intakeYear ? str(r.intakeYear) : undefined,
    gender: GENDER[str(r.gender).toLowerCase()] ?? 'Female',
    dob: str(r.dob),
    classId: str(r.classId),
    className: str(r.className, 'Unassigned'),
    stream: str(r.stream, '-'),
    status: STUDENT_STATUS[str(r.status).toLowerCase()] ?? 'Active',
    admissionDate: fmtDate(r.admissionDate),
    address: str(r.address),
    previousSchool: str(r.previousSchool),
    newIntake: Boolean(r.newIntake),
    feeCleared: Boolean(r.feeCleared),
    feeBilled: num(r.feeBilled),
    feePaid: num(r.feePaid),
    attendanceRate: num(r.attendanceRate),
    presentDays: num(r.presentDays),
    lateDays: num(r.lateDays),
    absentDays: num(r.absentDays),
    termAverage: num(r.termAverage),
    classPosition: rank != null && size > 0 ? `${ordinal(rank)} of ${size}` : '—',
    photoUrl: r.photoUrl ? str(r.photoUrl) : undefined,
    guardians: guardians.map((g) => ({
      guardianId: str(g.guardianId),
      name: str(g.name),
      relationship: str(g.relationship, 'Guardian'),
      phone: str(g.phone),
      verified: Boolean(g.verified),
      mayCollect: Boolean(g.mayCollect),
      receivesAlerts: Boolean(g.receivesAlerts),
      primaryContact: Boolean(g.primaryContact),
    })),
    documents,
    notes,
    history,
  };
}

function mapClass(r: AdminFeedRow): SchoolClass & { levelId?: string | undefined } {
  return {
    id: str(r.id),
    levelId: r.levelId ? str(r.levelId) : undefined,
    name: str(r.name),
    level: str(r.level),
    stream: str(r.stream, '-'),
    capacity: num(r.capacity),
    enrolled: num(r.enrolled),
    classTeacher: str(r.classTeacher, 'Unassigned'),
    room: str(r.room),
    registerMarkedToday: Boolean(r.registerMarkedToday),
    archived: Boolean(r.archived),
  };
}

function mapGuardian(r: AdminFeedRow): GuardianRecord {
  return {
    id: str(r.id),
    name: str(r.name),
    phone: str(r.phone),
    email: str(r.email),
    appStatus: str(r.appStatus, 'Not Set Up') as GuardianRecord['appStatus'],
    childrenNames: ((r.childrenNames as string[] | undefined) ?? []).map(String),
    contactIssue: r.contactIssue ? str(r.contactIssue) : undefined,
  };
}

function mapLinkQueue(r: AdminFeedRow): LinkVerificationItem {
  return {
    id: str(r.id),
    guardianName: str(r.guardianName),
    guardianPhone: str(r.guardianPhone),
    requestedStudent: str(r.requestedStudent),
    admissionNo: str(r.admissionNo),
    relationship: str(r.relationship, 'Guardian'),
    submittedDate: fmtDate(r.submittedDate),
    suppliedDob: r.suppliedDob ? fmtDate(r.suppliedDob) : '—',
    actualDob: fmtDate(r.actualDob),
    status: str(r.status, 'Pending') as LinkVerificationItem['status'],
    reason: r.reason ? str(r.reason) : undefined,
  };
}

function mapCollector(r: AdminFeedRow): CollectorAuthorization {
  return {
    id: str(r.id),
    studentName: str(r.studentName),
    collectorName: str(r.collectorName),
    relationship: str(r.relationship, 'Authorized'),
    phone: str(r.phone),
    validFrom: r.validFrom ? fmtDate(r.validFrom) : '—',
    validTo: r.validTo ? fmtDate(r.validTo) : '—',
    photoInitials: str(r.photoInitials, '?'),
    active: r.active == null ? true : Boolean(r.active),
  };
}

function mapAcademicYear(r: AdminFeedRow): AcademicYearItem {
  return {
    id: str(r.id),
    year: str(r.year),
    startDate: str(r.startDate).slice(0, 10),
    endDate: str(r.endDate).slice(0, 10),
    isCurrent: Boolean(r.isCurrent),
    locked: Boolean(r.locked),
  };
}

function mapTerm(r: AdminFeedRow): AcademicTerm {
  return {
    id: str(r.id),
    year: str(r.year),
    name: str(r.name),
    startDate: str(r.startDate).slice(0, 10),
    endDate: str(r.endDate).slice(0, 10),
    isCurrent: Boolean(r.isCurrent),
    locked: Boolean(r.locked),
  };
}

function mapSubject(
  r: AdminFeedRow,
): SubjectAssignment & { classId?: string | undefined; subjectId?: string | undefined } {
  return {
    id: str(r.id),
    classId: r.classId ? str(r.classId) : undefined,
    subjectId: r.subjectId ? str(r.subjectId) : undefined,
    code: str(r.code),
    name: str(r.name),
    type: str(r.type) === 'Elective' ? 'Elective' : 'Core',
    className: str(r.className),
    teacher: str(r.teacher, 'Unassigned'),
    weighting: num(r.weighting, 100),
  };
}

function mapAssessment(r: AdminFeedRow): AssessmentTypeItem {
  return {
    id: str(r.id),
    name: str(r.name),
    maxScore: num(r.maxScore),
    weight: num(r.weight),
    dueDate: fmtDate(r.dueDate),
  };
}

function mapGradingBand(r: AdminFeedRow): GradingBand {
  const { from, to } = parseScoreRange(r.scoreRange);
  return {
    id: str(r.id),
    from,
    to: to > from ? to - 0.01 : to,
    grade: str(r.grade),
    remark: str(r.remark),
    points: num(r.points),
  };
}

function mapRemarkTemplates(raw: unknown, bands: GradingBand[]): RemarkTemplate[] {
  const list = Array.isArray(raw) ? (raw as AdminFeedRow[]) : [];
  if (list.length > 0) {
    return list.map((t, i) => ({
      id: str(t.id, `rt-${i}`),
      bandLabel: str(t.bandLabel ?? t.band_label),
      minScore: num(t.minScore ?? t.min_score),
      maxScore: num(t.maxScore ?? t.max_score),
      classTeacherTemplate: str(t.classTeacherTemplate ?? t.class_teacher_template),
      headteacherTemplate: str(t.headteacherTemplate ?? t.headteacher_template),
    }));
  }
  return bands.map((b) => ({
    id: `rt-${b.id}`,
    bandLabel: b.grade,
    minScore: b.from,
    maxScore: b.to,
    classTeacherTemplate: '',
    headteacherTemplate: '',
  }));
}

function mapMarksSubmission(r: AdminFeedRow): MarksSubmission {
  const total = num(r.totalStudents);
  const scored = num(r.studentsScored);
  const exempt = num(r.exemptCount);
  return {
    id: str(r.id),
    className: str(r.className),
    subject: str(r.subject),
    teacher: str(r.teacher, 'Unassigned'),
    enteredBy: str(r.enteredBy, 'Unknown'),
    reviewedBy: r.reviewedBy ? str(r.reviewedBy) : undefined,
    status: str(r.status, 'Draft') as MarksSubmission['status'],
    submittedAge: r.submittedAt ? timeAgo(r.submittedAt) : '—',
    studentsScored: scored,
    totalStudents: total,
    missingCount: Math.max(0, total - scored - exempt),
    absentExemptStudents: ((r.absentExemptStudents as AdminFeedRow[] | undefined) ?? []).map(
      (a) => ({
        studentName: str(a.studentName),
        state: str(a.state) === 'Absent' ? ('Absent' as const) : ('Exempt' as const),
      }),
    ),
    averageScore: num(r.averageScore),
    lastTermAvg: num(r.lastTermAvg),
    outliers: ((r.outliers as string[] | undefined) ?? []).map(String),
    scores: ((r.scores as AdminFeedRow[] | undefined) ?? []).map((s) => ({
      studentName: str(s.studentName),
      classWork: num(s.classWork),
      test: num(s.test),
      exam: num(s.exam),
      total: num(s.total),
    })),
    reopenReason: r.reviewComment ? str(r.reviewComment) : undefined,
  };
}

function mapCorrection(r: AdminFeedRow): MarkCorrectionRequest {
  return {
    id: str(r.id),
    studentName: str(r.studentName, 'Unknown'),
    className: str(r.className, 'Unassigned'),
    subject: str(r.subject),
    teacher: str(r.teacher, 'Staff'),
    assessment: str(r.assessment, 'Assessment'),
    beforeScore: num(r.beforeScore),
    afterScore: num(r.afterScore),
    reason: str(r.reason),
    status: str(r.status, 'Pending') as MarkCorrectionRequest['status'],
  };
}

function mapRegister(r: AdminFeedRow): AttendanceRegisterRow {
  return {
    id: str(r.id),
    className: str(r.className),
    teacher: str(r.teacher, 'Unassigned'),
    present: num(r.present),
    late: num(r.late),
    absent: num(r.absent),
    markedAt: str(r.markedAt, 'Not submitted'),
    status: str(r.status) === 'Marked' ? 'Marked' : 'Pending',
    ...(r.verified ? { verified: true } : {}),
  };
}

function mapAttendanceCorrection(r: AdminFeedRow): AttendanceCorrectionItem {
  const state = (v: unknown): 'Present' | 'Late' | 'Absent' => {
    const s = str(v).toLowerCase();
    if (s === 'late') return 'Late';
    if (s === 'present') return 'Present';
    return 'Absent';
  };
  const from = state(r.fromState);
  const to = state(r.toState);
  return {
    id: str(r.id),
    studentName: str(r.studentName, 'Unknown'),
    className: str(r.className, 'Unassigned'),
    date: str(r.date),
    fromState: from === 'Late' ? 'Late' : 'Absent',
    toState: to === 'Absent' ? 'Late' : to,
    requestedBy: str(r.requestedBy, 'Staff'),
    reason: str(r.reason),
    status: str(r.status, 'Pending') as AttendanceCorrectionItem['status'],
  };
}

function mapAbsenceFollowUp(r: AdminFeedRow): AbsenceFollowUpItem {
  return {
    id: str(r.id),
    studentId: str(r.studentId),
    studentName: str(r.studentName),
    className: str(r.className, 'Unassigned'),
    consecutiveDays: num(r.consecutiveDays),
    pattern: str(r.pattern, 'Consecutive absences'),
    followedUp: Boolean(r.followedUp),
    lastContacted: r.lastContacted ? fmtDate(r.lastContacted) : undefined,
  };
}

function mapTermClosing(r: AdminFeedRow): TermClosingItem {
  return {
    id: str(r.id),
    label: str(r.label),
    required: Boolean(r.required),
    status: str(r.status, 'Not Done') as TermClosingItem['status'],
    detail: str(r.detail),
    waiveReason: r.waiveReason ? str(r.waiveReason) : undefined,
  };
}

function mapFeeRequest(r: AdminFeedRow): FeeChangeRequest {
  return {
    id: str(r.id),
    title: str(r.title),
    requestedBy: str(r.requestedBy, 'Staff'),
    date: fmtDate(r.date),
    status: str(r.status, 'Under Review') as FeeChangeRequest['status'],
    note: str(r.note),
  };
}

function mapStaff(r: AdminFeedRow): StaffMember & { membershipId?: string | undefined } {
  return {
    id: str(r.id),
    membershipId: r.membershipId ? str(r.membershipId) : undefined,
    name: str(r.name),
    department: str(r.department),
    title: str(r.title),
    email: str(r.email),
    phone: str(r.phone),
    status: str(r.status) === 'On Leave' ? 'On Leave' : 'On Duty',
    classes: ((r.classes as string[] | undefined) ?? []).map(String),
  };
}

function mapUser(r: AdminFeedRow): UserAccount {
  return {
    id: str(r.id),
    name: str(r.name),
    email: str(r.email),
    role: str(r.role, 'Staff'),
    scope: str(r.scope, 'Whole School'),
    status: str(r.status, 'Active') as UserAccount['status'],
    lastSignIn: r.lastSignIn ? timeAgo(r.lastSignIn) : '—',
    mfaEnabled: Boolean(r.mfaEnabled),
    coverDates: r.coverDates ? str(r.coverDates) : undefined,
  };
}

function mapRole(r: AdminFeedRow): RoleDefinition {
  const perms = ((r.permissions as AdminFeedRow[] | undefined) ?? []).map((p) => ({
    key: str(p.key),
    label: str(p.label, str(p.key)),
    enabled: Boolean(p.enabled),
    requiresOwnerApproval: Boolean(p.requiresOwnerApproval),
    adminHolds: Boolean(p.adminHolds),
  }));
  return {
    id: str(r.id),
    name: str(r.name),
    description: str(r.description),
    userCount: num(r.userCount),
    isSystemAdmin: Boolean(r.isSystemAdmin),
    permissions: perms,
  };
}

function mapRoleRequest(r: AdminFeedRow): RoleChangeRequest {
  return {
    id: str(r.id),
    userName: str(r.userName, 'Staff'),
    requestedRole: str(r.requestedRole),
    reason: str(r.reason),
    requestedBy: str(r.requestedBy, 'Staff'),
    sensitive: Boolean(r.sensitive),
    status: str(r.status, 'Pending') as RoleChangeRequest['status'],
    age: timeAgo(r.date ?? r.age),
  };
}

function mapAuditLog(r: AdminFeedRow): AuditLogEntry {
  return {
    id: str(r.id),
    timestamp: fmtDate(r.timestamp),
    user: str(r.user, 'System'),
    module: str(r.module, 'Academics') as AuditLogEntry['module'],
    action: str(r.action),
    detail: str(r.detail),
    device: r.device ? str(r.device) : undefined,
    sensitive: Boolean(r.sensitive),
  };
}

function mapNotice(r: AdminFeedRow): NoticeItem {
  return {
    id: str(r.id),
    title: str(r.title),
    audience: str(r.audience, 'All School'),
    channel: str(r.channel, 'In-App') as NoticeItem['channel'],
    status: str(r.status, 'Sent') as NoticeItem['status'],
    timestamp: fmtDate(r.timestamp),
    deliveredCount: r.deliveredCount == null ? undefined : num(r.deliveredCount),
    failedCount: r.failedCount == null ? undefined : num(r.failedCount),
    readCount: r.readCount == null ? undefined : num(r.readCount),
    body: str(r.body),
    attachmentName: r.attachmentName ? str(r.attachmentName) : undefined,
  };
}

function mapInbox(r: AdminFeedRow): MessageInboxItem {
  return {
    id: str(r.id),
    sender: str(r.sender, 'Unknown'),
    senderRole: str(r.senderRole) === 'Staff' ? 'Staff' : 'Parent',
    subject: str(r.subject),
    preview: str(r.preview),
    assignedTo: str(r.assignedTo, 'Unassigned'),
    status: str(r.status, 'Open') as MessageInboxItem['status'],
    time: timeAgo(r.time),
    internalNote: r.internalNote ? str(r.internalNote) : undefined,
  };
}

function mapEvent(r: AdminFeedRow): CalendarEventItem {
  return {
    id: str(r.id),
    title: str(r.title),
    date: str(r.date).slice(0, 10),
    category: str(r.category, 'Academic') as CalendarEventItem['category'],
    audience: str(r.audience, 'All School') as CalendarEventItem['audience'],
  };
}

function mapReceipt(r: AdminFeedRow): PaymentReceiptViewItem {
  const method = str(r.method);
  return {
    id: str(r.id),
    receiptNo: str(r.receiptNo),
    studentName: str(r.studentName),
    className: str(r.className, 'Unassigned'),
    amount: num(r.amount),
    method: method === 'Mobile Money' || method === 'Bank Transfer' ? method : 'Cashier Office',
    date: fmtDate(r.date),
    status: str(r.status) === 'Confirmed' ? 'Confirmed' : 'Pending',
  };
}

function mapDataHistory(r: AdminFeedRow): DataActivityRecord {
  return {
    id: str(r.id),
    type: str(r.type) === 'Export' ? 'Export' : 'Import',
    title: str(r.title),
    actor: str(r.actor, 'Staff'),
    timestamp: fmtDate(r.timestamp),
    rowCount: num(r.rowCount),
    status: str(r.status) === 'Undone' ? 'Undone' : 'Completed',
  };
}

function mapFeeStructure(r: AdminFeedRow): FeeStructureItem {
  return {
    id: str(r.id),
    classLevel: str(r.classLevel),
    tuition: num(r.tuition),
    development: num(r.development),
    examFee: num(r.examFee),
    total: num(r.total),
    discountRule: str(r.discountRule, 'None'),
  };
}

function mapApprovalThreshold(r: AdminFeedRow, i: number): ApprovalThresholdItem {
  return {
    id: str(r.id, `th-${i + 1}`),
    label: str(r.label),
    currentValue: str(r.currentValue ?? r.current_value),
    ownerOnly: r.ownerOnly == null ? true : Boolean(r.ownerOnly),
    pendingRequest:
      r.pendingRequest || r.pending_request
        ? str(r.pendingRequest ?? r.pending_request)
        : undefined,
  };
}

function mapSettings(r: AdminSettingsFeedRow): SchoolSettingsState {
  const s = r;
  const arr = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.map(String)
      : typeof v === 'string' && v
        ? v
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
  return {
    schoolName: str(s.schoolName, 'School'),
    motto: str(s.motto),
    phone: str(s.phone),
    email: str(s.email),
    address: str(s.address),
    language: (str(s.language) || 'English (UK)') as SchoolSettingsState['language'],
    logoUploadedName: str(s.logoUploadedName),
    stampUploadedName: str(s.stampUploadedName),
    signatureUploadedName: str(s.signatureUploadedName),
    admissionFormat: str(s.admissionFormat, 'ADM-{YEAR}-{SEQ}'),
    nextAdmissionSeq: num(s.nextAdmissionSeq, 1),
    roundingRule: str(
      s.roundingRule,
      'Truncated to 2 decimals',
    ) as SchoolSettingsState['roundingRule'],
    positionRule: str(
      s.positionRule,
      'Standard Competition (1,2,2,4)',
    ) as SchoolSettingsState['positionRule'],
    passMarkPercent: num(s.passMarkPercent, 50),
    registerMode:
      str(s.registerMode) === 'Per-Period Register' ? 'Per-Period Register' : 'Daily Register',
    lateCutoff: str(s.lateCutoff, '08:30'),
    correctionWindowMins: num(s.correctionWindowMins, 30),
    absenceReasons: arr(s.absenceReasons),
    quietHours: str(s.quietHours),
    smsSenderName: str(s.smsSenderName),
    smsTriggerAttendance: Boolean(s.smsTriggerAttendance),
    smsTriggerFeeReminder: Boolean(s.smsTriggerFeeReminder),
    smsTriggerReportPublished: Boolean(s.smsTriggerReportPublished),
    smsMonthlyLimit: num(s.smsMonthlyLimit),
    smsUsedThisMonth: num(s.smsUsedThisMonth),
    bulkSmsSecondApprovalThreshold: num(s.bulkSmsSecondApprovalThreshold, 200),
    whoMaySendBulk:
      str(s.whoMaySendBulk) === 'Headteacher Only'
        ? 'Headteacher Only'
        : 'Headteacher & Front Office',
    linkRequestRule:
      str(s.linkRequestRule) === 'Admin Verification Required'
        ? 'Admin Verification Required'
        : 'Strict DOB + Phone Match & Manual Approval',
    parentSeesPositions: s.parentSeesPositions == null ? true : Boolean(s.parentSeesPositions),
    parentSeesBalances: s.parentSeesBalances == null ? true : Boolean(s.parentSeesBalances),
    parentSeesAttendance: s.parentSeesAttendance == null ? true : Boolean(s.parentSeesAttendance),
    parentSeesRemarks: s.parentSeesRemarks == null ? true : Boolean(s.parentSeesRemarks),
    holdReportCardsForFees: Boolean(s.holdReportCardsForFees),
    mfaRequiredRoles: arr(s.mfaRequiredRoles),
    sessionTimeoutMins: num(s.sessionTimeoutMins, 480),
    passwordMinLength: num(s.passwordMinLength, 8),
    requireSpecialChar: s.requireSpecialChar == null ? true : Boolean(s.requireSpecialChar),
    signInAlertEmails: arr(s.signInAlertEmails).join(', '),
    showVerificationCodeOnDocs: Boolean(s.showVerificationCodeOnDocs),
    docFooterText: str(s.docFooterText),
    receiptTemplateHeader: str(s.receiptTemplateHeader),
    letterTemplateFooter: str(s.letterTemplateFooter),
    retentionYears: num(s.retentionYears, 7),
    integrations: ((s.integrations as AdminFeedRow[] | undefined) ?? []).map((i) => ({
      key: str(i.key),
      name: str(i.name),
      provider: str(i.provider),
      status: str(i.status, 'Not configured'),
      lastTest: str(i.lastTest),
    })),
  };
}

type AdminSettingsFeedRow = AdminFeedRow & { approvalThresholds?: unknown };

// ---------------------------------------------------------------------------
// Trend bucketing
// ---------------------------------------------------------------------------

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function bucketTrend(rows: { day: string; attendance_pct: unknown; marks_pct: unknown }[]) {
  const pts = rows.map((r) => ({
    day: String(r.day).slice(0, 10),
    attendancePct: num(r.attendance_pct),
    marksPct: num(r.marks_pct),
  }));
  const last7 = pts.slice(-7);
  const oneW = last7.map((p) => ({
    label: WEEKDAYS[new Date(`${p.day}T00:00:00`).getDay()] ?? p.day.slice(5),
    fullName: new Date(`${p.day}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' }),
    attendancePct: p.attendancePct,
    marksPct: p.marksPct,
  }));

  // 1M: last 4 ISO weeks averaged
  const oneM: AttendanceTrendPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    const slice = pts.slice(-(w + 1) * 7, -(w * 7) || undefined);
    const src = slice.length ? slice : pts.slice(-7);
    oneM.push({
      label: `Wk ${4 - w}`,
      fullName: `Week ${4 - w}`,
      attendancePct: Math.round(src.reduce((a, p) => a + p.attendancePct, 0) / src.length),
      marksPct: Math.round(src.reduce((a, p) => a + p.marksPct, 0) / src.length),
    });
  }

  // Term: group by month
  const termMap = new Map<string, { att: number; marks: number; n: number }>();
  for (const p of pts) {
    const key = p.day.slice(0, 7);
    const cur = termMap.get(key) ?? { att: 0, marks: 0, n: 0 };
    cur.att += p.attendancePct;
    cur.marks += p.marksPct;
    cur.n += 1;
    termMap.set(key, cur);
  }
  const term = [...termMap.entries()].map(([key, v]) => ({
    label: new Date(`${key}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' }),
    fullName: new Date(`${key}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long' }),
    attendancePct: Math.round(v.att / v.n),
    marksPct: Math.round(v.marks / v.n),
  }));

  return { '1W': oneW, '1M': oneM, Term: term.length ? term : oneW };
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface AdminData {
  students: StudentRecord[];
  classes: (SchoolClass & { levelId?: string | undefined })[];
  levels: { id: string; name: string; ordinal: number }[];
  guardians: GuardianRecord[];
  linkQueue: LinkVerificationItem[];
  collectors: CollectorAuthorization[];
  academicYears: AcademicYearItem[];
  terms: AcademicTerm[];
  subjects: (SubjectAssignment & {
    classId?: string | undefined;
    subjectId?: string | undefined;
  })[];
  assessments: AssessmentTypeItem[];
  gradingBands: GradingBand[];
  remarkTemplates: RemarkTemplate[];
  marksSubmissions: MarksSubmission[];
  corrections: MarkCorrectionRequest[];
  registers: AttendanceRegisterRow[];
  attendanceCorrections: AttendanceCorrectionItem[];
  absenceFollowUps: AbsenceFollowUpItem[];
  publishedClasses: string[];
  termClosing: TermClosingItem[];
  feeRequests: FeeChangeRequest[];
  staff: (StaffMember & { membershipId?: string | undefined })[];
  users: UserAccount[];
  roles: RoleDefinition[];
  roleRequests: RoleChangeRequest[];
  activeSessions: ActiveUserSession[];
  auditLogs: AuditLogEntry[];
  notices: NoticeItem[];
  inbox: MessageInboxItem[];
  events: CalendarEventItem[];
  paymentReceipts: PaymentReceiptViewItem[];
  feesCollectedToday: number;
  dataHistory: DataActivityRecord[];
  feeStructures: FeeStructureItem[];
  settings: SchoolSettingsState;
  approvalThresholds: ApprovalThresholdItem[];
  trendData: Record<'1W' | '1M' | 'Term', AttendanceTrendPoint[]>;
  currentTerm: AcademicTerm | undefined;
  currentYearId: string | undefined;
  statusRequests: StatusRequestItem[];
  promotionBatches: PromotionBatchRecord[];
  recordCorrections: RecordCorrectionItem[];
  housesGroups: HouseGroupItem[];
  generatedLetters: GeneratedLetterItem[];
  accessReviews: AccessReviewItem[];
  supportRequests: SupportRequestItem[];
}

export function useAdminData() {
  const schoolId = useActiveSchool((s) => s.schoolId);

  const studentsQ = useQuery({
    queryKey: ['admin', 'students', schoolId],
    queryFn: () => adminStudentsFeed(schoolId!),
    enabled: !!schoolId,
  });
  const academicsQ = useQuery({
    queryKey: ['admin', 'academics', schoolId],
    queryFn: () => adminAcademicsFeed(schoolId!),
    enabled: !!schoolId,
  });
  const peopleQ = useQuery({
    queryKey: ['admin', 'people', schoolId],
    queryFn: () => adminPeopleFeed(schoolId!),
    enabled: !!schoolId,
  });
  const commsQ = useQuery({
    queryKey: ['admin', 'comms', schoolId],
    queryFn: () => adminCommsFeed(schoolId!),
    enabled: !!schoolId,
  });
  const settingsQ = useQuery({
    queryKey: ['admin', 'settings', schoolId],
    queryFn: () => adminSettingsFeed(schoolId!),
    enabled: !!schoolId,
  });
  const trendQ = useQuery({
    queryKey: ['admin', 'trend', schoolId],
    queryFn: () => adminAttendanceTrend(schoolId!, 60),
    enabled: !!schoolId,
  });
  const extrasQ = useQuery({
    queryKey: ['admin', 'extras', schoolId],
    queryFn: () => adminWorkspaceExtras(schoolId!),
    enabled: !!schoolId,
  });

  const data = useMemo<AdminData | null>(() => {
    if (!studentsQ.data || !academicsQ.data || !peopleQ.data || !commsQ.data || !settingsQ.data) {
      return null;
    }
    const sf = studentsQ.data;
    const af = academicsQ.data;
    const pf = peopleQ.data;
    const cf = commsQ.data;
    const settingsRow = settingsQ.data as AdminSettingsFeedRow;
    const extras = extrasQ.data;

    const gradingBands = (af.grading_bands ?? []).map(mapGradingBand);
    const terms = (af.terms ?? []).map(mapTerm);
    const academicYears = (af.academic_years ?? []).map(mapAcademicYear);
    const currentTerm = terms.find((t) => t.isCurrent) ?? terms[0];
    const currentYearId = academicYears.find((y) => y.isCurrent)?.id;

    const trendRows = (trendQ.data ?? []) as {
      day: string;
      attendance_pct: unknown;
      marks_pct: unknown;
    }[];

    return {
      students: (sf.students ?? []).map(mapStudent),
      classes: (sf.classes ?? []).map(mapClass),
      levels: ((sf.levels as AdminFeedRow[] | undefined) ?? []).map((l) => ({
        id: str(l.id),
        name: str(l.name),
        ordinal: num(l.ordinal),
      })),
      guardians: (sf.guardians ?? []).map(mapGuardian),
      linkQueue: (sf.link_queue ?? []).map(mapLinkQueue),
      collectors: (sf.collectors ?? []).map(mapCollector),
      academicYears,
      terms,
      subjects: (af.subjects ?? []).map(mapSubject),
      assessments: (af.assessments ?? []).map(mapAssessment),
      gradingBands,
      remarkTemplates: mapRemarkTemplates(af.remark_templates, gradingBands),
      marksSubmissions: (af.marks_submissions ?? []).map(mapMarksSubmission),
      corrections: (af.corrections ?? [])
        .filter((c) => str(c.subject) !== 'Attendance')
        .map(mapCorrection),
      registers: (af.registers ?? []).map(mapRegister),
      attendanceCorrections: (af.attendance_corrections ?? []).map(mapAttendanceCorrection),
      absenceFollowUps: (af.absence_follow_ups ?? []).map(mapAbsenceFollowUp),
      publishedClasses: ((af.published_classes as string[] | undefined) ?? []).map(String),
      termClosing: (af.term_closing ?? []).map(mapTermClosing),
      feeRequests: (af.fee_requests ?? []).map(mapFeeRequest),
      staff: (pf.staff ?? []).map(mapStaff),
      users: (pf.users ?? []).map(mapUser),
      roles: (pf.roles ?? []).map(mapRole),
      roleRequests: (pf.role_requests ?? []).map(mapRoleRequest),
      activeSessions: ((pf.active_sessions as AdminFeedRow[] | undefined) ?? []).map((s) => ({
        id: str(s.id),
        userId: str(s.userId),
        device: str(s.device),
        location: str(s.location),
        ip: str(s.ip),
        time: str(s.time),
        current: Boolean(s.current),
      })),
      auditLogs: (pf.audit_logs ?? []).map(mapAuditLog),
      notices: (cf.notices ?? []).map(mapNotice),
      inbox: (cf.inbox ?? []).map(mapInbox),
      events: (cf.events ?? []).map(mapEvent),
      paymentReceipts: (cf.payment_receipts ?? []).map(mapReceipt),
      feesCollectedToday: ((cf.payment_receipts ?? []) as AdminFeedRow[])
        .filter((r) => {
          if (str(r.status) !== 'Confirmed') return false;
          const d = r.date ? new Date(String(r.date)) : null;
          return (
            d != null &&
            !Number.isNaN(d.getTime()) &&
            d.toDateString() === new Date().toDateString()
          );
        })
        .reduce((acc, r) => acc + num(r.amount), 0),
      dataHistory: (cf.data_history ?? []).map(mapDataHistory),
      feeStructures: (cf.fee_structures ?? []).map(mapFeeStructure),
      settings: mapSettings(settingsRow),
      approvalThresholds: (
        (settingsRow.approvalThresholds as AdminFeedRow[] | undefined) ?? []
      ).map(mapApprovalThreshold),
      trendData: bucketTrend(trendRows),
      currentTerm,
      currentYearId,
      statusRequests: extras?.statusRequests ?? [],
      promotionBatches: extras?.promotionBatches ?? [],
      recordCorrections: extras?.recordCorrections ?? [],
      housesGroups: extras?.housesGroups ?? [],
      generatedLetters: extras?.generatedLetters ?? [],
      accessReviews: extras?.accessReviews ?? [],
      supportRequests: extras?.supportRequests ?? [],
    };
  }, [
    studentsQ.data,
    academicsQ.data,
    peopleQ.data,
    commsQ.data,
    settingsQ.data,
    trendQ.data,
    extrasQ.data,
  ]);

  const isLoading =
    studentsQ.isLoading ||
    academicsQ.isLoading ||
    peopleQ.isLoading ||
    commsQ.isLoading ||
    settingsQ.isLoading ||
    extrasQ.isLoading;
  const isError =
    studentsQ.isError ||
    academicsQ.isError ||
    peopleQ.isError ||
    commsQ.isError ||
    settingsQ.isError;

  return { data, isLoading, isError, schoolId };
}
