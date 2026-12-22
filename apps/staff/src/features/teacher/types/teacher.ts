export type MarkCode = number | 'AB' | 'EX' | undefined;

export type MarkStatus =
  'entered' | 'absent_approved' | 'absent_unapproved' | 'makeup_pending' | 'not_assessed';

export type MarkSheetStatus = 'draft' | 'submitted' | 'in_review' | 'returned' | 'approved';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';

export interface TeacherProfile {
  id: string;
  staffId: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  photoUrl: string | null;
  department: string;
  mfaEnabled: boolean;
  schoolName: string;
  schoolAddress: string | null;
  currentTerm: string;
  academicYear: string;
}

export interface ClassAssignment {
  id: string;
  classId: string;
  className: string;
  levelName: string | null;
  stream: string | null;
  classSubjectId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  isClassTeacher: boolean;
  studentCount: number;
  periodRegisterRequired: boolean;
  nextMarksDeadline: string | null;
  marksStatus: MarkSheetStatus | 'not_started';
}

export interface GuardianContact {
  id: string;
  name: string;
  relation: string;
  phone: string | null;
  isPrimary: boolean;
  isVerified: boolean;
}

export interface Student {
  id: string;
  admissionNo: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  preferredName?: string | null;
  gender: 'M' | 'F' | string | null;
  photoUrl?: string | null;
  classId: string;
  className: string;
  clearedFlag?: boolean | null;
  birthday: string | null;
  guardians: GuardianContact[];
  status: string;
}

export interface AssessmentDef {
  id: string;
  code: string;
  name: string;
  typeName: string;
  maxScore: number;
  weightPct: number;
  dueDate: string | null;
  status: 'open' | 'overdue' | 'locked';
}

export interface GradingBand {
  grade: string;
  remark: string | null;
  from: number;
  to: number;
}

export interface StudentMarkEntry {
  studentId: string;
  /** Keyed by assessment.id -> numeric score, 'AB', 'EX', or undefined (blank) */
  scores: Record<string, MarkCode>;
  /** Raw DB mark id keyed by assessment.id (needed for post-approval correction requests) */
  markIds?: Record<string, string>;
  /** Optional raw DB status keyed by assessment.id */
  statuses?: Record<string, MarkStatus>;
  reasons?: Record<string, string | null>;
  lastTermTotal?: number | null;
  subjectRemark?: string;
}

export interface MarksSet {
  id: string;
  classId: string;
  className: string;
  classSubjectId: string;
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
}

export interface CorrectionRequest {
  id: string;
  markId: string;
  studentName: string;
  admissionNo?: string;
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
}

export interface RegisterEntry {
  studentId: string;
  attendanceId?: string | null;
  status: AttendanceStatus;
  reason?: string | null;
}

export interface DailyRegister {
  classId: string;
  date: string;
  canEditDate: boolean;
  correctionWindowDays: number;
  entries: Record<string, RegisterEntry>;
  weeklySummary: Array<{
    date: string;
    present: number;
    late: number;
    absent: number;
    excused: number;
  }>;
}

export interface SubjectCompleteness {
  classSubjectId: string;
  subjectName: string;
  subjectCode: string;
  teacherName: string | null;
  sheetId: string | null;
  status: MarkSheetStatus | 'not_started';
  submittedBy: string | null;
  submittedAt: string | null;
  classReviewedAt: string | null;
  reviewedAt: string | null;
  canClassReview: boolean;
}

export interface ReportRemarkEntry {
  studentId: string;
  fullName?: string;
  admissionNo?: string;
  termAverageDisplay?: string | null;
  subjectsCounted?: number;
  classRank?: number | null;
  conductRating: string;
  attitudeRating: string;
  interestComment: string;
  attendanceComment: string;
  formTeacherRemark: string;
  promotionRecommendation: string;
  isComplete: boolean;
}

export interface BehaviourNote {
  id: string;
  studentId: string;
  studentName: string;
  category: 'positive' | 'concern' | 'general';
  incidentDate: string;
  note: string;
  visibility: 'staff' | 'admin';
  recordedByName: string | null;
  createdAt: string;
}

export interface ParentMeetingLog {
  id: string;
  studentId: string;
  studentName: string;
  guardianId: string | null;
  guardianName: string | null;
  meetingType: 'call' | 'in_person' | 'message';
  meetingDate: string;
  topic: string;
  followUp: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface StudentAlert {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  type: 'repeated_absence' | 'missing_guardian' | 'birthday';
  detail: string;
}

export interface StaffMessageReply {
  id: string;
  senderId: string;
  senderName: string | null;
  body: string;
  createdAt: string;
}

export interface StaffMessage {
  id: string;
  senderType: 'parent' | 'staff' | 'student';
  senderId: string;
  subject: string;
  body: string;
  status: string;
  studentId: string | null;
  classId: string | null;
  createdAt: string;
  replies: StaffMessageReply[];
}

export interface StaffRecipient {
  membershipId: string;
  userId: string;
  fullName: string;
  roles: string[];
}

export interface MessageTemplate {
  id: string;
  name: string;
  category: string;
  subject: string;
  body: string;
}

export interface SchoolNotice {
  id: string;
  title: string;
  body: string;
  audience: string;
  sentAt: string | null;
}

export interface SchoolEventItem {
  id: string;
  title: string;
  description: string | null;
  eventDate: string;
  eventType: string;
}

export interface TeacherTask {
  id: string;
  title: string;
  subtitle: string;
  deadline: string;
  overdue: boolean;
  targetPage:
    | 'marks_grid'
    | 'returned_marks'
    | 'daily_register'
    | 'report_remarks'
    | 'messages_inbox'
    | 'corrections';
  classSubjectId?: string;
}

export interface ChartPoint {
  label: string;
  axisLabel: string;
  attendanceRate: number;
  presentCount: number;
  totalCount: number;
}
