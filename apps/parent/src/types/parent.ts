export interface SchoolInfo {
  id: string;
  name: string;
  schoolStatus?: string;
  paused?: boolean;
  pauseBanner?: string;
  enableStore?: boolean;
  enableGate?: boolean;
  phone: string;
  email: string;
  address: string;
  showClassPosition: boolean;
  holdReportCardsForFees: boolean;
  currentTerm: string;
}

export interface ParentPreferences {
  language: 'en' | 'tw' | 'ga' | 'ew';
  lowDataMode: boolean;
  hideAmountsWhenLocked: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  appLockEnabled: boolean;
  inactivityMinutes: number;
  notifyPrefs: {
    absence: boolean;
    late: boolean;
    results: boolean;
    fees_due: boolean;
    payment_success: boolean;
    notices: boolean;
    messages: boolean;
  };
}

export interface ParentChild {
  id: string;
  schoolId: string;
  schoolName: string;
  admissionNo: string;
  fullName: string;
  status: string;
  gender: string;
  house: string;
  photoUrl: string;
  relationship: string;
  isPrimaryGuardian: boolean;
  isFeePayer: boolean;
  classId: string | null;
  className: string;
  classTeacherName: string;
  coGuardians: Array<{ name: string; relationship: string }>;
  billedPesewas: number;
  paidPesewas: number;
}

export interface ParentPendingLink {
  id: string;
  schoolId: string;
  studentName: string;
  relationship: string;
  status: string;
  createdAt: string;
}

export interface ParentAttendanceRow {
  id: string;
  schoolId: string;
  studentId: string;
  date: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  reason: string;
  recordedBy: string;
  recordedAt: string;
}

export interface ParentReportCard {
  id: string;
  schoolId: string;
  studentId: string;
  termId: string;
  termName: string;
  academicYearName: string;
  status: 'published' | 'superseded';
  version: number;
  referenceCode: string;
  publishedAt: string | null;
  averageScore: string;
  classRank: number | null;
  headteacherRemark: string;
  classTeacherRemark: string;
  nextTermDate: string;
  isHeldForFees: boolean;
  subjects: Array<{
    subjectName: string;
    score: string;
    grade: string;
    remark: string;
  }>;
}

export interface ParentBill {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  termName: string;
  billNo: string;
  rawTotalPesewas: number;
  discountPesewas: number;
  discounts: Array<{ kind: string; amountPesewas: number }>;
  issuedAt: string;
  lines: Array<{ id: string; description: string; amountPesewas: number }>;
}

export interface ParentPayment {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  amountPesewas: number;
  method: string;
  status: 'pending' | 'verified' | 'failed' | 'reversed';
  provider: string;
  providerRef: string;
  failureReason: string;
  createdAt: string;
  verifiedAt: string | null;
  receiptNo: string | null;
  receiptId: string | null;
  isDuplicateReceipt: boolean;
}

export interface ParentFeed {
  platformControls?: {
    globalPaused?: boolean;
    pauseMessage?: string;
  };
  profile: {
    userId: string;
    fullName: string;
    phone: string;
    email: string;
    primarySchoolId: string | null;
  };
  preferences: ParentPreferences;
  devices: Array<{
    id: string;
    deviceLabel: string;
    isTrusted: boolean;
    lastActiveAt: string;
    createdAt: string;
  }>;
  schools: SchoolInfo[];
  children: ParentChild[];
  pendingLinks: ParentPendingLink[];
  attendance: ParentAttendanceRow[];
  absenceNotes: Array<{
    id: string;
    studentId: string;
    date: string;
    reason: string;
    note: string;
    status: string;
    createdAt: string;
  }>;
  reportCards: ParentReportCard[];
  bills: ParentBill[];
  payments: ParentPayment[];
  feeSchedules: Array<{
    id: string;
    name: string;
    termName: string;
    totalPesewas: number;
    dueOn: string | null;
  }>;
  notices: Array<{
    id: string;
    schoolId: string;
    audience: string;
    subject: string;
    body: string;
    senderName: string;
    sentAt: string;
    acknowledged: boolean;
  }>;
  events: Array<{
    id: string;
    title: string;
    description: string;
    eventDate: string;
    eventType: 'event' | 'holiday' | 'meeting';
  }>;
  messages: Array<{
    id: string;
    subject: string;
    body: string;
    status: string;
    createdAt: string;
    replies: Array<{
      id: string;
      senderName: string;
      body: string;
      createdAt: string;
    }>;
  }>;
  meetingRequests: Array<{
    id: string;
    studentId: string;
    withRole: string;
    preferredDate: string;
    preferredTime: string;
    reason: string;
    status: string;
    proposedSlot: string;
  }>;
  consentForms: Array<{
    id: string;
    title: string;
    description: string;
    dueOn: string | null;
    signedStudents: string[];
  }>;
  letterRequests: Array<{
    id: string;
    studentId: string;
    letterType: string;
    status: string;
    createdAt: string;
  }>;
  collectors: Array<{
    id: string;
    studentId: string;
    name: string;
    relationship: string;
    phone: string;
    validFrom: string | null;
    validTo: string | null;
    status: string;
  }>;
  storeProducts?: Array<{
    id: string;
    schoolId: string;
    sku: string;
    name: string;
    category: string;
    pricePesewas: number;
    stockQty: number;
  }>;
  storeOrders?: Array<{
    id: string;
    schoolId: string;
    studentId: string;
    studentName: string;
    orderNo: string;
    paymentMode: string;
    status: string;
    totalPesewas: number;
    note: string;
    createdAt: string;
    items: Array<{ productName: string; qty: number; lineTotalPesewas: number }>;
  }>;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    readAt: string | null;
    createdAt: string;
  }>;
}

export type ParentTab = 'home' | 'children' | 'fees' | 'school' | 'account';
