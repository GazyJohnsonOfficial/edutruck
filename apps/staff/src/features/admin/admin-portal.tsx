import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BellRing,
  Check,
  ChevronDown,
  Download,
  Shield,
} from 'lucide-react';
import {
  adminAddGradingBand,
  adminAddGuardian,
  adminAddImportRow,
  adminApproveAttendanceCorrection,
  adminApproveCorrection,
  adminApproveMarkSheet,
  adminAssignClassTeacher,
  adminAssignMessage,
  adminAssignRole,
  adminAssignSubjectToClass,
  adminAssignTeacher,
  adminBulkMoveStudents,
  adminChangeStudentClass,
  adminChangeStudentStatus,
  adminCommitImport,
  adminCompleteClosingItem,
  adminComposeNotice,
  adminContactRepair,
  adminCopyAssessments,
  adminCreateAcademicYear,
  adminCreateAssessmentType,
  adminCreateClass,
  adminCreateEvent,
  adminCreateImportBatch,
  adminCreateRole,
  adminCreateStudent,
  adminCreateSubject,
  adminCreateTerm,
  adminCreateTeacherAssignment,
  adminDeactivateUser,
  adminDecideChangeRequest,
  adminDeleteDocument,
  adminDeleteStudentNote,
  adminGraduateStudent,
  adminGradingSchemes,
  adminInviteUser,
  adminLinkGuardian,
  adminLockTerm,
  adminLogAction,
  adminLogReportExport,
  adminMergeSchoolSettings,
  adminMergeStudents,
  adminRecordAttendance,
  adminReactivateUser,
  adminReviewMarkSheet,
  adminRejectAttendanceCorrection,
  adminRejectCorrection,
  adminRejectGuardianLink,
  adminReinstateStudent,
  adminReopenMarkSheet,
  adminRequestFeeChange,
  adminRequestOwnerChange,
  adminResetUserMfa,
  adminReturnMarkSheet,
  adminRollbackImport,
  adminSendMarksReminder,
  adminSendPasswordReset,
  adminSendRegisterReminder,
  adminSetClassArchived,
  adminSetCollectorActive,
  adminSetFeeClearance,
  adminSetCurrentTerm,
  adminSetCurrentYear,
  adminSetMarkState,
  adminSetMessageStatus,
  adminSetParentAccountStatus,
  adminSetRolePermission,
  adminVerifyRegister,
  adminSignoutEverywhere,
  adminStudentAcademics,
  adminStudentAttendanceDays,
  adminStudentGuardians,
  adminStudentNumbering,
  adminSuspendStudent,
  adminToggleAbsenceFollowup,
  adminUnlinkGuardian,
  adminUpdateDocumentExpiry,
  adminUpdateGradingBand,
  adminUpdateGuardianLinkFlags,
  adminUpdateSchoolProfile,
  adminUpdateStudentProfile,
  adminUploadDocument,
  adminVerifyGuardianLink,
  adminWaiveClosingItem,
  adminWithdrawReportCards,
  adminWithdrawStudent,
  adminPublishReportCards,
  adminAddStudentNote,
  getMyProfile,
  getSupabase,
  uploadStudentDocumentFile,
} from '@edutrack/api-client';
import { useAdminData } from './data/use-admin-data';
import { useMemberships } from '../permissions/use-permissions';
import { signOut, useSession } from '../../lib/session';
import type {
  AuditLogEntry,
  CalendarEventItem,
  FeeChangeRequest,
  GradingBand,
  NoticeItem,
  RemarkTemplate,
  RoleChangeRequest,
  RoleDefinition,
  SchoolClass,
  SchoolNavTab,
  SchoolSettingsState,
  StudentDocument,
  StudentNote,
  StudentRecord,
  StudentStatus,
  SubjectAssignment,
} from './data/schoolData';
import { SchoolNavbar, type ActiveConsoleRole } from './components/SchoolNavbar';
import { DashboardView } from './components/DashboardView';
import { StudentsView } from './components/StudentsView';
import { AcademicsView } from './components/AcademicsView';
import { PeopleAccessView } from './components/PeopleAccessView';
import { CommsReportsView, SchoolSettingsView } from './components/CommsReportsSettingsView';
import {
  HelpGuideModal,
  MfaStepUpModal,
  MobileNavDrawer,
  SchoolNotificationsPopover,
  SchoolSearchModal,
  UserProfileDropdown,
} from './components/SchoolOverlays';

const MOBILE_TABS: { id: SchoolNavTab; label: string }[] = [
  { id: 'Dashboard', label: 'Dashboard' },
  { id: 'Students', label: 'Students' },
  { id: 'Academics', label: 'Academics' },
  { id: 'People', label: 'Users & Staff' },
  { id: 'Comms', label: 'Comms & Reports' },
  { id: 'Settings', label: 'Settings' },
];

interface MfaPendingState {
  title: string;
  permissionKey: string;
  detail: string;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const toIsoDate = (value?: string): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

const GENDER_TO_DB: Record<StudentRecord['gender'], string> = { Male: 'male', Female: 'female' };
const STATUS_TO_DB: Record<StudentStatus, string> = {
  Active: 'active',
  Suspended: 'suspended',
  Withdrawn: 'withdrawn',
  Graduated: 'graduated',
};

const DOC_VIS_TO_DB: Record<StudentDocument['visibility'], string> = {
  'Admin Only': 'admin',
  'Teachers & Admin': 'staff',
  'Parents & Staff': 'parents',
};
const NOTE_VIS_TO_DB: Record<StudentNote['visibility'], string> = {
  'Admin Only': 'admin',
  'Class Teacher & Admin': 'staff',
  'All Staff': 'staff',
};
const DOC_TYPE_TO_DB: Record<StudentDocument['type'], string> = {
  'Birth Record': 'birth_record',
  'Previous Report': 'previous_report',
  'Medical Form': 'medical_form',
  'Transfer Letter': 'transfer_letter',
};

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';

function greetingLabel(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

async function verifyTotpCode(code: string): Promise<void> {
  const supabase = getSupabase();
  const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
  if (listErr) throw listErr;
  const totp = factors?.totp?.[0];
  if (!totp) throw new Error('No authenticator factor enrolled on this account.');
  const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totp.id });
  if (chErr) throw chErr;
  const { error: vErr } = await supabase.auth.mfa.verify({
    factorId: totp.id,
    challengeId: challenge.id,
    code,
  });
  if (vErr) throw vErr;
}

export function AdminPortal() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, schoolId } = useAdminData();
  const membershipsQ = useMemberships();
  const { session } = useSession();
  const profileQ = useQuery({ queryKey: ['admin', 'profile'], queryFn: getMyProfile });
  const userName = profileQ.data?.full_name ?? 'Administrator';
  const userEmail = profileQ.data?.email ?? '';

  const [activeTab, setActiveTab] = useState<SchoolNavTab>('Dashboard');
  const [subSectionHint, setSubSectionHint] = useState<string | undefined>(undefined);
  const [periodScope, setPeriodScope] = useState<string>('Today');
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const periodRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);

  const [helpOpen, setHelpOpen] = useState(false);
  const [mfaPending, setMfaPending] = useState<{
    action: MfaPendingState;
    confirm: () => void | Promise<void>;
  } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);
  const lastImportBatch = useRef<string | null>(null);

  const heldRoles = useMemo(() => {
    const m = (membershipsQ.data ?? []).find((item) => item.membership.school_id === schoolId);
    const list = m?.roles?.map((r) => ({ key: r.key, name: r.name })) ?? [];
    return list.length > 0 ? list : [{ key: 'administrator', name: 'Administrator' }];
  }, [membershipsQ.data, schoolId]);

  const activeRole: ActiveConsoleRole =
    heldRoles.find((r) => r.key === 'administrator')?.name ?? heldRoles[0]?.name ?? 'Administrator';

  const handleSwitchRole = (roleKey: string) => {
    if (!schoolId) return;
    if (roleKey === 'administrator') return;
    if (roleKey === 'director') {
      navigate(`/app?school=${schoolId}`);
      return;
    }
    navigate(`/app/home/${roleKey}?school=${schoolId}`);
  };

  // -------------------------------------------------------------------------
  // Effects
  // -------------------------------------------------------------------------

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (periodRef.current && !periodRef.current.contains(e.target as Node)) {
        setPeriodMenuOpen(false);
      }
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // -------------------------------------------------------------------------
  // Data helpers
  // -------------------------------------------------------------------------

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin'] });

  const call = async (p: Promise<unknown>): Promise<boolean> => {
    try {
      await p;
      await refresh();
      return true;
    } catch (err) {
      setToastMessage(err instanceof Error ? err.message : 'Action failed');
      return false;
    }
  };

  const students = useMemo(() => data?.students ?? [], [data]);
  const classes = useMemo(() => data?.classes ?? [], [data]);
  const levels = useMemo(() => data?.levels ?? [], [data]);
  const guardians = useMemo(() => data?.guardians ?? [], [data]);
  const linkQueue = useMemo(() => data?.linkQueue ?? [], [data]);
  const collectors = useMemo(() => data?.collectors ?? [], [data]);
  const academicYears = useMemo(() => data?.academicYears ?? [], [data]);
  const terms = useMemo(() => data?.terms ?? [], [data]);
  const subjects = useMemo(() => data?.subjects ?? [], [data]);
  const staff = useMemo(() => data?.staff ?? [], [data]);
  const users = useMemo(() => data?.users ?? [], [data]);
  const roles = useMemo(() => data?.roles ?? [], [data]);
  const roleRequests = useMemo(() => data?.roleRequests ?? [], [data]);
  const activeSessions = useMemo(() => {
    const feed = data?.activeSessions ?? [];
    if (feed.length > 0) return feed;
    if (!session?.user) return [];
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const browser = /Edg\//.test(ua)
      ? 'Edge'
      : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Safari\//.test(ua)
      ? 'Safari'
      : 'Browser';
    const os = /Windows/.test(ua)
      ? 'Windows'
      : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Mac OS X|Macintosh/.test(ua)
      ? 'macOS'
      : /Linux/.test(ua)
      ? 'Linux'
      : 'Device';
    return [
      {
        id: 'current-browser',
        userId: session.user.id,
        device: `${browser} · ${os}`,
        location: 'Current browser',
        ip: 'Active session',
        time: 'Active now',
        current: true,
      },
    ];
  }, [data?.activeSessions, session]);
  const marksSubmissions = useMemo(() => data?.marksSubmissions ?? [], [data]);
  const corrections = useMemo(() => data?.corrections ?? [], [data]);
  const registers = useMemo(() => data?.registers ?? [], [data]);
  const attendanceCorrections = useMemo(() => data?.attendanceCorrections ?? [], [data]);
  const absenceFollowUps = useMemo(() => data?.absenceFollowUps ?? [], [data]);
  const termClosing = useMemo(() => data?.termClosing ?? [], [data]);
  const feeRequests = useMemo(() => data?.feeRequests ?? [], [data]);
  const notices = useMemo(() => data?.notices ?? [], [data]);
  const inbox = useMemo(() => data?.inbox ?? [], [data]);
  const events = useMemo(() => data?.events ?? [], [data]);
  const paymentReceipts = useMemo(() => data?.paymentReceipts ?? [], [data]);
  const dataHistory = useMemo(() => data?.dataHistory ?? [], [data]);
  const feeStructures = useMemo(() => data?.feeStructures ?? [], [data]);
  const settings = useMemo(() => data?.settings, [data]);
  const approvalThresholds = useMemo(() => data?.approvalThresholds ?? [], [data]);
  const publishedClasses = useMemo(() => data?.publishedClasses ?? [], [data]);
  const currentTerm = data?.currentTerm;
  const currentYearId = data?.currentYearId;
  const trendData = data?.trendData;

  const classById = (id: string) => classes.find((c) => c.id === id);
  const classByName = (name: string) => classes.find((c) => c.name === name);
  const levelByName = (name: string) => levels.find((l) => l.name === name);
  const staffByName = (name: string) =>
    staff.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
  const userByName = (name: string) =>
    users.find((u) => u.name.toLowerCase() === name.trim().toLowerCase());
  const roleByName = (name: string) =>
    roles.find((r) => r.name.toLowerCase() === name.trim().toLowerCase());

  // -------------------------------------------------------------------------
  // MFA + audit helpers
  // -------------------------------------------------------------------------

  const requestMfa = (
    title: string,
    permissionKey: string,
    detail: string,
    action: () => void | Promise<void>,
  ) => {
    setMfaPending({ action: { title, permissionKey, detail }, confirm: action });
  };

  const audit = (module: AuditLogEntry['module'], action: string, detail: string, sensitive = false) => {
    if (!schoolId) return;
    void adminLogAction(schoolId, module, action, detail, sensitive).catch(() => undefined);
  };

  const handleNavigate = (tab: SchoolNavTab, subSection?: string) => {
    setSubSectionHint(subSection);
    setActiveTab(tab);
  };

  // -------------------------------------------------------------------------
  // Shared marks/link/correction handlers
  // -------------------------------------------------------------------------

  const handleApproveMarks = (id: string) => {
    const sub = marksSubmissions.find((m) => m.id === id);
    if (!sub || !schoolId) return;
    if ((sub.missingCount ?? 0) > 0) {
      setToastMessage('Resolve missing marks (enter score or mark Absent/Exempt) before approving.');
      return;
    }
    requestMfa(
      `Approve ${sub.className} ${sub.subject} Marks`,
      'marks.approve',
      `Approving ${sub.studentsScored}/${sub.totalStudents} student marks submitted by ${sub.teacher}.`,
      async () => {
        if (await call(adminApproveMarkSheet(schoolId, id))) {
          audit('Marks', 'Approved Marks', `${sub.className} ${sub.subject}`, true);
          setToastMessage(`Approved ${sub.className} ${sub.subject} marks`);
        }
      },
    );
  };

  const handleReturnMarks = (id: string, comment = 'Returned for verification') => {
    const sub = marksSubmissions.find((m) => m.id === id);
    if (!sub || !schoolId) return;
    void call(adminReturnMarkSheet(schoolId, id, comment)).then((ok) => {
      if (ok) {
        audit('Marks', 'Returned Marks', `${sub.className} ${sub.subject}: ${comment}`);
        setToastMessage(`Returned marks to ${sub.teacher}`);
      }
    });
  };

  const resolveGuardianLinkId = async (studentId: string, guardianRecordId: string) => {
    if (!schoolId) return null;
    const links = await adminStudentGuardians(schoolId, studentId);
    const rows = (Array.isArray(links) ? links : []) as Record<string, unknown>[];
    const link = rows.find(
      (l) => String(l.guardian_id ?? l.guardianId ?? '') === guardianRecordId,
    );
    return link ? String(link.id) : null;
  };

  const handleVerifyLink = (id: string, approve: boolean, reason?: string) => {
    const req = linkQueue.find((l) => l.id === id);
    if (!req || !schoolId) return;
    const execute = async () => {
      const ok = approve
        ? await call(adminVerifyGuardianLink(schoolId, id, true, reason))
        : await call(adminRejectGuardianLink(schoolId, id, reason ?? 'Rejected by administrator'));
      if (ok) {
        audit(
          'Guardians',
          approve ? 'Approved Guardian Link' : 'Rejected Guardian Link',
          `${req.guardianName} -> ${req.requestedStudent}${reason ? ` (${reason})` : ''}`,
          approve,
        );
        setToastMessage(approve ? 'Guardian link verified & active' : 'Guardian link rejected');
      }
    };
    if (approve) {
      requestMfa(
        'Verify Guardian-Student Link',
        'guardians.verify',
        `Grant ${req.guardianName} (${req.relationship}) portal & collection access for ${req.requestedStudent}.`,
        execute,
      );
    } else {
      void execute();
    }
  };

  const handleResolveCorrection = (id: string, approve: boolean) => {
    const req = corrections.find((c) => c.id === id);
    if (!schoolId) return;
    const execute = async () => {
      const ok = approve
        ? await call(adminApproveCorrection(schoolId, id))
        : await call(adminRejectCorrection(schoolId, id, 'Rejected by administrator'));
      if (ok) {
        audit(
          'Marks',
          approve ? 'Approved Mark Correction' : 'Rejected Mark Correction',
          `Correction ${id} (${req?.studentName ?? ''} ${req?.subject ?? ''})`,
          approve,
        );
        setToastMessage(approve ? 'Mark correction approved' : 'Mark correction rejected');
      }
    };
    if (approve) {
      requestMfa(
        'Approve Post-Submission Mark Correction',
        'marks.correction_approve',
        `${req?.studentName ?? 'Student'} (${req?.className ?? ''} ${req?.subject ?? ''}): ${req?.beforeScore} -> ${req?.afterScore}.`,
        execute,
      );
    } else {
      void execute();
    }
  };

  const handleResolveAttendanceCorrection = (id: string, approve: boolean) => {
    if (!schoolId) return;
    void call(
      approve
        ? adminApproveAttendanceCorrection(schoolId, id)
        : adminRejectAttendanceCorrection(schoolId, id, 'Rejected by administrator'),
    ).then((ok) => {
      if (ok) {
        audit('Academics', approve ? 'Approved Attendance Edit' : 'Rejected Attendance Edit', `Request ${id}`);
        setToastMessage(approve ? 'Attendance correction approved' : 'Attendance correction rejected');
      }
    });
  };

  const handleResolveRoleRequest = (id: string, action: 'Approve' | 'Reject' | 'Send to Owner') => {
    const req = roleRequests.find((r) => r.id === id);
    if (!req || !schoolId) return;
    if (action === 'Approve' && req.sensitive) {
      setToastMessage('Sensitive role elevations must be routed to the School Owner.');
      return;
    }
    const nextStatus: RoleChangeRequest['status'] =
      action === 'Approve' ? 'Approved' : action === 'Reject' ? 'Rejected' : 'Sent to Owner';
    const execute = async () => {
      if (action === 'Send to Owner') {
        const ok = await call(
          adminRequestOwnerChange(
            schoolId,
            'role_request',
            `${req.userName} -> ${req.requestedRole}: ${req.reason}`,
          ),
        );
        if (ok) {
          audit('Users & Roles', 'Routed Role Request to Owner', `${req.userName} -> ${req.requestedRole}`, true);
          setToastMessage(`Routed ${req.userName} role request to School Owner`);
        }
        return;
      }
      const ok = await call(
        adminDecideChangeRequest(schoolId, id, action === 'Approve' ? 'approved' : 'rejected'),
      );
      if (ok) {
        audit('Users & Roles', `Role Request ${nextStatus}`, `${req.userName} -> ${req.requestedRole}`, action === 'Approve');
        setToastMessage(`Role request ${nextStatus.toLowerCase()}`);
      }
    };
    if (action === 'Approve') {
      requestMfa(
        'Approve Role Elevation Request',
        'roles.assign',
        `Assign ${req.requestedRole} to ${req.userName}.`,
        execute,
      );
    } else {
      void execute();
    }
  };

  // -------------------------------------------------------------------------
  // Export / logout
  // -------------------------------------------------------------------------

  const handleExportSchoolSummary = () => {
    if (!settings || !schoolId) return;
    const runExport = () => {
      const csv = [
        `# School: ${settings.schoolName}`,
        `# Export: School Summary CSV`,
        `# Date: ${new Date().toISOString().slice(0, 10)}`,
        'AdmissionNo,Student,Class,Status,Attendance%,TermAverage,FeeCleared',
        ...students.map(
          (s) =>
            `${s.admissionNo},"${s.firstName} ${s.lastName}",${s.className},${s.status},${s.attendanceRate},${s.termAverage},${s.feeCleared}`,
        ),
      ].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'school-summary.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      void adminLogReportExport(schoolId, 'school_summary', 'csv', students.length >= 25).catch(() => undefined);
      audit('Students', 'Exported Summary Report', `Exported ${students.length} student records`);
      setToastMessage('Exported school summary (CSV)');
    };
    if (students.length >= 25) {
      requestMfa(
        'Export Large Student Dataset',
        'reports.export_sensitive',
        `Exporting ${students.length} student summary records.`,
        runExport,
      );
    } else {
      runExport();
    }
  };

  const handleSecureLogout = () => {
    setProfileOpen(false);
    setNotificationsOpen(false);
    setDrawerOpen(false);
    audit('Users & Roles', 'Signed Out', 'Administrator session securely signed out', true);
    void signOut().finally(() => navigate('/login', { replace: true }));
  };

  // -------------------------------------------------------------------------
  // Student create / update / import
  // -------------------------------------------------------------------------

  const nextAdmissionNo = async (): Promise<string> => {
    if (!schoolId) return '';
    const yearLabel = currentTerm?.year ?? String(new Date().getFullYear());
    const yearDigits = (yearLabel.match(/\d{4}/) ?? [String(new Date().getFullYear())])[0];
    try {
      const numbering = await adminStudentNumbering(schoolId);
      const format = numbering.format ?? 'ADM-{YEAR}-{SEQ}';
      const seq = Number(numbering.next_number ?? 1);
      const rendered = format
        .replaceAll('{YEAR}', yearDigits)
        .replaceAll('{SEQ}', String(seq).padStart(4, '0'))
        .replaceAll('{PREFIX}', numbering.prefix ?? '')
        .replaceAll('{SUFFIX}', numbering.suffix ?? '');
      void adminMergeSchoolSettings(schoolId, {
        numbering: { next_number: seq + 1 },
      }).catch(() => undefined);
      return rendered;
    } catch {
      return `ADM-${yearDigits}-${String(Date.now()).slice(-5)}`;
    }
  };

  const handleCreateStudent = async (st: StudentRecord) => {
    if (!schoolId) return;
    const admissionNo = await nextAdmissionNo();
    const ok = await call(
      adminCreateStudent({
        schoolId,
        admissionNo,
        firstName: st.firstName,
        lastName: st.lastName,
        dob: toIsoDate(st.dob) ?? st.dob,
        gender: GENDER_TO_DB[st.gender] ?? 'female',
        classId: st.classId || null,
        academicYearId: currentYearId ?? null,
      }),
    );
    if (!ok) return;
    // Link the first guardian entered on the form (pending verification).
    const g = st.guardians[0];
    if (g?.name) {
      const created = students.find((s) => s.admissionNo === st.admissionNo);
      void (async () => {
        // The feed refetches asynchronously; resolve the new id via admission no.
        await refresh();
        const rows = queryClient.getQueryData(['admin', 'students', schoolId]) as
          | { students?: { id: string; admissionNo: string }[] }
          | undefined;
        const newId = rows?.students?.find((s) => s.admissionNo === admissionNo)?.id ?? created?.id;
        if (newId) {
          await adminAddGuardian({
            schoolId,
            studentId: newId,
            fullName: g.name,
            ...(g.phone && g.phone !== 'Pending phone' ? { phone: g.phone } : {}),
            isPrimary: true,
            canPickup: g.mayCollect,
          }).catch(() => undefined);
          await refresh();
        }
      })();
    }
    audit('Students', 'Enrolled Student', `${st.firstName} ${st.lastName} (${admissionNo})`);
    setToastMessage(`Enrolled ${st.firstName} ${st.lastName} (${admissionNo})`);
  };

  const syncStudentSubRecords = async (prev: StudentRecord, updated: StudentRecord) => {
    if (!schoolId) return;
    // Documents
    for (const doc of updated.documents) {
      const old = prev.documents.find((d) => d.id === doc.id);
      if (!old) {
        let storagePath = doc.storagePath;
        if (doc.file) {
          storagePath = await uploadStudentDocumentFile(schoolId, updated.id, doc.file);
        }
        await adminUploadDocument({
          schoolId,
          studentId: updated.id,
          docType: DOC_TYPE_TO_DB[doc.type] ?? 'document',
          ...(storagePath ? { storagePath } : {}),
          title: doc.title,
          visibility: DOC_VIS_TO_DB[doc.visibility] ?? 'staff',
          ...(toIsoDate(doc.expiryDate) ? { expiresOn: toIsoDate(doc.expiryDate)! } : {}),
        });
      } else if (toIsoDate(doc.expiryDate) !== toIsoDate(old.expiryDate)) {
        const exp = toIsoDate(doc.expiryDate);
        if (exp) await adminUpdateDocumentExpiry(schoolId, doc.id, exp);
      }
    }
    for (const doc of prev.documents) {
      if (!updated.documents.find((d) => d.id === doc.id)) {
        await adminDeleteDocument(schoolId, doc.id);
      }
    }
    // Notes
    for (const note of updated.notes) {
      if (!prev.notes.find((n) => n.id === note.id)) {
        await adminAddStudentNote(schoolId, updated.id, note.content, NOTE_VIS_TO_DB[note.visibility] ?? 'staff');
      }
    }
    for (const note of prev.notes) {
      if (!updated.notes.find((n) => n.id === note.id)) {
        await adminDeleteStudentNote(schoolId, note.id);
      }
    }
    // Guardian flag / verification / phone diffs (guardianId = guardians.id)
    for (const g of updated.guardians) {
      const old = prev.guardians.find((o) => o.guardianId === g.guardianId);
      if (!old) continue; // new guardian links are created via dedicated callbacks
      const flagsChanged =
        g.mayCollect !== old.mayCollect ||
        g.primaryContact !== old.primaryContact ||
        g.receivesAlerts !== old.receivesAlerts;
      if (g.verified !== old.verified) {
        const linkId = await resolveGuardianLinkId(updated.id, g.guardianId);
        if (linkId) {
          await adminVerifyGuardianLink(schoolId, linkId, g.verified, 'Updated via student profile').catch(() => undefined);
        }
      }
      if (flagsChanged) {
        const linkId = await resolveGuardianLinkId(updated.id, g.guardianId);
        if (linkId) {
          await adminUpdateGuardianLinkFlags(schoolId, linkId, {
            canPickup: g.mayCollect,
            isPrimary: g.primaryContact || g.receivesAlerts,
          }).catch(() => undefined);
        }
      }
      if (g.phone !== old.phone) {
        await adminContactRepair(schoolId, g.guardianId, g.phone, 'Updated via student profile').catch(() => undefined);
      }
    }
  };

  const handleUpdateStudent = async (updated: StudentRecord, historyDetail: string) => {
    if (!schoolId) return;
    const prev = students.find((s) => s.id === updated.id);
    const fields: Record<string, unknown> = {};
    if (prev) {
      if (updated.firstName !== prev.firstName) fields.firstName = updated.firstName;
      if (updated.lastName !== prev.lastName) fields.lastName = updated.lastName;
      if ((updated.preferredName ?? '') !== (prev.preferredName ?? '')) fields.preferredName = updated.preferredName ?? null;
      if ((updated.house ?? '') !== (prev.house ?? '')) fields.house = updated.house ?? null;
      if ((updated.nationality ?? '') !== (prev.nationality ?? '')) fields.nationality = updated.nationality ?? null;
      if ((updated.intakeYear ?? '') !== (prev.intakeYear ?? '')) fields.intakeYear = updated.intakeYear ?? null;
      if (toIsoDate(updated.dob) !== toIsoDate(prev.dob)) fields.dob = toIsoDate(updated.dob);
      if (updated.gender !== prev.gender) fields.gender = GENDER_TO_DB[updated.gender];
      if (updated.address !== prev.address) fields.address = updated.address;
      if (updated.previousSchool !== prev.previousSchool) fields.previousSchool = updated.previousSchool;
      if ((updated.photoUrl ?? '') !== (prev.photoUrl ?? '')) fields.photoUrl = updated.photoUrl ?? null;
    }
    const jobs: Promise<unknown>[] = [];
    if (Object.keys(fields).length > 0) {
      jobs.push(adminUpdateStudentProfile(schoolId, updated.id, fields));
    }
    if (prev && updated.status !== prev.status) {
      jobs.push(
        adminChangeStudentStatus(schoolId, updated.id, STATUS_TO_DB[updated.status] ?? 'active', historyDetail),
      );
    }
    if (prev && updated.classId !== prev.classId && updated.classId) {
      jobs.push(adminChangeStudentClass(schoolId, updated.id, updated.classId));
    }
    if (prev) {
      jobs.push(syncStudentSubRecords(prev, updated));
    }
    const ok = await call(Promise.all(jobs));
    if (ok) {
      audit('Students', 'Updated Student Record', `${updated.firstName} ${updated.lastName}: ${historyDetail}`);
      setToastMessage('Saved student record update');
    }
  };

  const handleBulkUpdateClass = (ids: string[], classId: string) => {
    const target = classById(classId);
    if (!target || !schoolId) return;
    const execute = async () => {
      // Group by current class so each bulk_move gets a single from_class.
      const byClass = new Map<string, string[]>();
      for (const id of ids) {
        const s = students.find((x) => x.id === id);
        const from = s?.classId ?? '';
        byClass.set(from, [...(byClass.get(from) ?? []), id]);
      }
      const jobs: Promise<unknown>[] = [];
      for (const [from, group] of byClass) {
        if (from === classId) continue;
        if (from) {
          jobs.push(adminBulkMoveStudents(schoolId, from, classId, group));
        } else {
          for (const sid of group) jobs.push(adminChangeStudentClass(schoolId, sid, classId));
        }
      }
      const ok = await call(Promise.all(jobs));
      if (ok) {
        audit('Students', 'Bulk Class Change', `Moved ${ids.length} student(s) to ${target.name}`, ids.length > 1);
        setToastMessage(`Moved ${ids.length} student(s) to ${target.name}`);
      }
    };
    if (ids.length > 1) {
      requestMfa(
        'Confirm Bulk Class Move / Promotion',
        'students.promote',
        `Move ${ids.length} selected students into ${target.name}.`,
        execute,
      );
    } else {
      void execute();
    }
  };

  const handleBulkUpdateStatus = (ids: string[], status: StudentStatus, reason: string) => {
    if (!schoolId) return;
    requestMfa(
      `Confirm Student Status -> ${status}`,
      'students.status',
      `Change status of ${ids.length} student(s) to ${status} (${reason}).`,
      async () => {
        const jobs = ids.map((id) => {
          switch (status) {
            case 'Suspended':
              return adminSuspendStudent(schoolId, id, reason);
            case 'Withdrawn':
              return adminWithdrawStudent(schoolId, id, reason);
            case 'Graduated':
              return adminGraduateStudent(schoolId, id, reason);
            default:
              return adminReinstateStudent(schoolId, id, reason);
          }
        });
        const ok = await call(Promise.all(jobs));
        if (ok) {
          audit('Students', 'Status Change', `Updated ${ids.length} student(s) to ${status} (${reason})`, true);
          setToastMessage(`Updated status to ${status}`);
        }
      },
    );
  };

  const handleImportStudents = (newRows: StudentRecord[]) => {
    if (!schoolId) return;
    requestMfa(
      'Commit Excel Student Import',
      'students.import',
      `Commit ${newRows.length} validated student record(s) into school roster.`,
      async () => {
        try {
          const batchId = await adminCreateImportBatch(schoolId, 'students', 'portal-import', newRows.length);
          const numbering = await adminStudentNumbering(schoolId).catch(() => null);
          let seq = Number(numbering?.next_number ?? 1);
          const yearDigits = (currentTerm?.year.match(/\d{4}/) ?? [String(new Date().getFullYear())])[0];
          const format = numbering?.format ?? 'ADM-{YEAR}-{SEQ}';
          for (const [i, st] of newRows.entries()) {
            const admissionNo = format
              .replaceAll('{YEAR}', yearDigits)
              .replaceAll('{SEQ}', String(seq++).padStart(4, '0'))
              .replaceAll('{PREFIX}', numbering?.prefix ?? '')
              .replaceAll('{SUFFIX}', numbering?.suffix ?? '');
            await adminAddImportRow(schoolId, batchId, i + 1, {
              admission_no: admissionNo,
              first_name: st.firstName,
              middle_name: null,
              last_name: st.lastName,
              dob: toIsoDate(st.dob) ?? st.dob,
              gender: GENDER_TO_DB[st.gender] ?? 'female',
              class_name: st.className && st.className !== 'Unassigned' ? st.className : null,
              guardian_name: st.guardians[0]?.name ?? null,
              guardian_phone: st.guardians[0]?.phone ?? null,
              previous_school: st.previousSchool || null,
            });
          }
          if (numbering) {
            void adminMergeSchoolSettings(schoolId, { numbering: { next_number: seq } }).catch(() => undefined);
          }
          const res = await adminCommitImport(schoolId, batchId);
          lastImportBatch.current = batchId;
          await refresh();
          audit('Students', 'Excel Import Committed', `Imported ${res.imported} student(s)`, true);
          setToastMessage(`Imported ${res.imported} student(s)`);
        } catch (err) {
          setToastMessage(err instanceof Error ? err.message : 'Import failed');
        }
      },
    );
  };

  const handleUndoImport = (ids: string[]) => {
    if (!schoolId || !lastImportBatch.current) {
      setToastMessage('No recent import batch to undo.');
      return;
    }
    void call(adminRollbackImport(schoolId, lastImportBatch.current)).then((ok) => {
      if (ok) {
        lastImportBatch.current = null;
        audit('Students', 'Undid Excel Import', `Rolled back ${ids.length} imported student(s)`);
        setToastMessage(`Undid import of ${ids.length} student(s)`);
      }
    });
  };

  const handleUnlinkGuardian = (studentId: string, guardianId: string, reason: string) => {
    const st = students.find((s) => s.id === studentId);
    const gName = st?.guardians.find((g) => g.guardianId === guardianId)?.name ?? guardianId;
    if (!schoolId) return;
    requestMfa(
      'Unlink Guardian from Student',
      'students.unlink',
      `Remove ${gName} from ${st?.firstName ?? ''} ${st?.lastName ?? ''} (${reason}).`,
      async () => {
        const linkId = await resolveGuardianLinkId(studentId, guardianId);
        if (!linkId) {
          setToastMessage('Guardian link not found.');
          return;
        }
        const ok = await call(adminUnlinkGuardian(schoolId, linkId, reason));
        if (ok) {
          audit('Guardians', 'Unlinked Guardian', `${gName} removed from ${st?.admissionNo ?? studentId}: ${reason}`, true);
          setToastMessage(`Unlinked ${gName}`);
        }
      },
    );
  };

  const handleToggleCollector = (id: string) => {
    const collector = collectors.find((c) => c.id === id);
    if (!collector || !schoolId) return;
    void call(adminSetCollectorActive(schoolId, id, !collector.active)).then((ok) => {
      if (ok) {
        audit('Guardians', 'Updated Collector Authorization', `Toggled collector ${collector.collectorName}`);
        setToastMessage('Updated collector authorization');
      }
    });
  };

  const handleRepairGuardianPhone = (id: string, newPhone: string, reason?: string) => {
    const guardian = guardians.find((g) => g.id === id);
    if (!schoolId) return;
    requestMfa(
      'Edit Verified Guardian Phone',
      'guardians.phone_edit',
      `Change ${guardian?.name ?? id} phone to ${newPhone}${reason ? ` (${reason})` : ''}.`,
      async () => {
        const ok = await call(adminContactRepair(schoolId, id, newPhone, reason ?? 'Phone repair'));
        if (ok) {
          audit(
            'Guardians',
            'Repaired Guardian Phone',
            `${guardian?.name ?? id}: ${guardian?.phone ?? ''} -> ${newPhone}${reason ? ` (${reason})` : ''}`,
            true,
          );
          setToastMessage(`Updated phone number to ${newPhone}`);
        }
      },
    );
  };

  const handleQuickLinkGuardian = (studentId: string, guardianId: string, relationship = 'Guardian') => {
    const guardian = guardians.find((g) => g.id === guardianId);
    const student = students.find((s) => s.id === studentId);
    if (!guardian || !student || !schoolId) return;
    void call(adminLinkGuardian(schoolId, studentId, guardianId, relationship)).then((ok) => {
      if (ok) {
        audit('Guardians', 'Linked Guardian', `${guardian.name} (${relationship}) -> ${student.firstName} ${student.lastName}`);
        setToastMessage(`Linked ${guardian.name} to ${student.firstName} ${student.lastName}`);
      }
    });
  };

  const handleVerifyExistingGuardian = async (studentId: string, guardianId: string) => {
    const student = students.find((s) => s.id === studentId);
    if (!schoolId) return;
    const linkId = await resolveGuardianLinkId(studentId, guardianId);
    if (!linkId) {
      setToastMessage('Guardian link not found.');
      return;
    }
    const ok = await call(adminVerifyGuardianLink(schoolId, linkId, true, 'Verified via Data Quality'));
    if (ok) {
      audit('Guardians', 'Verified Guardian Link', `Verified link for ${student?.firstName} ${student?.lastName}`);
      setToastMessage('Verified guardian link');
    }
  };

  const handleMergeDuplicate = (keepId: string, removeId: string) => {
    if (!schoolId) return;
    const kept = students.find((s) => s.id === keepId);
    const removed = students.find((s) => s.id === removeId);
    void call(adminMergeStudents(schoolId, keepId, removeId)).then((ok) => {
      if (ok) {
        audit('Students', 'Merged Duplicate Record', `Kept ${kept?.admissionNo}, archived ${removed?.admissionNo}`);
        setToastMessage(`Merged ${removed?.admissionNo} into ${kept?.admissionNo}`);
      }
    });
  };

  const handleRenewDocument = (studentId: string, docId: string) => {
    if (!schoolId) return;
    const student = students.find((s) => s.id === studentId);
    const doc = student?.documents.find((d) => d.id === docId);
    const base = doc?.expiryDate ? new Date(doc.expiryDate) : new Date();
    if (Number.isNaN(base.getTime())) return;
    base.setFullYear(base.getFullYear() + 1);
    const exp = base.toISOString().slice(0, 10);
    void call(adminUpdateDocumentExpiry(schoolId, docId, exp)).then((ok) => {
      if (ok) {
        audit('Students', 'Renewed Expired Document', `Extended expiry for ${student?.firstName} ${student?.lastName}`);
        setToastMessage('Document expiry renewed for 1 year');
      }
    });
  };

  const handleRequestDocReupload = (studentName: string, docTitle: string) => {
    audit('Comms', 'Requested Document Re-upload', `Sent upload request to ${studentName} guardian (${docTitle})`);
    setToastMessage(`Sent document re-upload request for ${studentName}`);
  };

  // -------------------------------------------------------------------------
  // Derived alerts for the navbar popover
  // -------------------------------------------------------------------------

  const alerts = useMemo(() => {
    const list: {
      id: string;
      title: string;
      detail: string;
      time: string;
      unread: boolean;
      tab: SchoolNavTab;
    }[] = [];
    const pendingMarks = marksSubmissions.filter((m) => m.status === 'Submitted').length;
    if (pendingMarks > 0) {
      list.push({
        id: 'al-marks',
        title: `${pendingMarks} Marks Submission${pendingMarks > 1 ? 's' : ''} Ready`,
        detail: 'Mark sheets awaiting administrator approval.',
        time: 'Now',
        unread: true,
        tab: 'Academics',
      });
    }
    const pendingLinks = linkQueue.filter((l) => l.status === 'Pending').length;
    if (pendingLinks > 0) {
      list.push({
        id: 'al-links',
        title: `${pendingLinks} Guardian Link Request${pendingLinks > 1 ? 's' : ''}`,
        detail: 'Manual verification required before linking.',
        time: 'Now',
        unread: true,
        tab: 'Students',
      });
    }
    const pendingCorr = corrections.filter((c) => c.status === 'Pending').length;
    if (pendingCorr > 0) {
      list.push({
        id: 'al-corr',
        title: `${pendingCorr} Correction Request${pendingCorr > 1 ? 's' : ''} Pending`,
        detail: 'Review mark corrections awaiting a decision.',
        time: 'Now',
        unread: true,
        tab: 'Academics',
      });
    }
    const pendingRoles = roleRequests.filter((r) => r.status === 'Pending').length;
    if (pendingRoles > 0) {
      list.push({
        id: 'al-roles',
        title: `${pendingRoles} Role Request${pendingRoles > 1 ? 's' : ''} Pending`,
        detail: 'Role elevation requests awaiting review.',
        time: 'Now',
        unread: true,
        tab: 'People',
      });
    }
    const pendingAttCorr = attendanceCorrections.filter((c) => c.status === 'Pending').length;
    if (pendingAttCorr > 0) {
      list.push({
        id: 'al-attcorr',
        title: `${pendingAttCorr} Attendance Correction${pendingAttCorr > 1 ? 's' : ''} Pending`,
        detail: 'Register edits awaiting approval.',
        time: 'Now',
        unread: true,
        tab: 'Academics',
      });
    }
    return list.map((a) => ({ ...a, unread: !readAlertIds.includes(a.id) }));
  }, [marksSubmissions, linkQueue, corrections, roleRequests, attendanceCorrections, readAlertIds]);

  const unreadAlertsCount = alerts.filter((a) => a.unread).length;
  const openImportsCount = termClosing.find((t) => /import/i.test(t.label))?.status === 'Done' ? 0 : 0;

  // -------------------------------------------------------------------------
  // Loading / error states
  // -------------------------------------------------------------------------

  if (isLoading || !data || !settings) {
    return (
      <div className="flex h-[60vh] items-center justify-center text-sm text-slate-500">
        {isError ? 'Failed to load school data. Check permissions and try again.' : 'Loading school data…'}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-[60vh] items-center justify-center text-sm text-rose-600">
        Failed to load school data. Check permissions and try again.
      </div>
    );
  }

  const currentTermLabel = currentTerm ? `${currentTerm.year} ${currentTerm.name}` : '';

  return (
    <div className="min-h-screen w-full bg-[#F6F7FA] text-[#0F172A]">
      <SchoolNavbar
        activeTab={activeTab}
        schoolName={settings.schoolName}
        currentTermLabel={currentTermLabel}
        activeRole={activeRole}
        onSwitchRole={handleSwitchRole}
        onSelectTab={(tab) => handleNavigate(tab)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onToggleNotifications={() => {
          setNotificationsOpen((v) => !v);
          setProfileOpen(false);
        }}
        onToggleProfile={() => {
          setProfileOpen((v) => !v);
          setNotificationsOpen(false);
        }}
        onOpenDrawer={() => {
          setDrawerOpen(true);
          setProfileOpen(false);
          setNotificationsOpen(false);
        }}
        profileOpen={profileOpen}
        unreadCount={unreadAlertsCount}
        userName={userName}
      />

      <div className="w-full px-3 sm:px-4 lg:px-5 py-4 sm:py-5 overflow-x-clip">
        <nav
          aria-label="Mobile School Navigation"
          className="flex lg:hidden items-center gap-4 overflow-x-auto border-b border-[#E4E7EC] mb-4 -mx-1 px-1"
        >
          {MOBILE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleNavigate(t.id)}
              className={`relative py-2.5 text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === t.id ? 'text-[#0F172A] font-semibold' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
              {activeTab === t.id && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#5B3DF5] rounded-t-full"
                />
              )}
            </button>
          ))}
        </nav>

        <div className="mb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          {activeTab === 'Dashboard' ? (
            <div className="min-w-0">
              <h1 className="text-[24px] sm:text-[28px] lg:text-[30px] font-semibold text-[#0F172A] tracking-tight leading-tight text-balance">
                {greetingLabel()}, {userName}
              </h1>
              <p className="text-[13px] text-[#64748B] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-relaxed">
                <span className="font-medium text-[#334155]">{settings.schoolName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{currentTermLabel}</span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="w-full sm:w-auto">Whole-school operations &amp; academic control</span>
              </p>
            </div>
          ) : (
            <div className="min-w-0">
              <h1 className="text-[22px] sm:text-[24px] font-semibold text-[#0F172A] tracking-tight leading-tight">
                {activeTab === 'Students' && 'Students & Guardians'}
                {activeTab === 'Academics' && 'Academics & Term Control'}
                {activeTab === 'People' && 'Users, Roles & Staff'}
                {activeTab === 'Comms' && 'Communications, Reports & Finance'}
                {activeTab === 'Settings' && 'School Settings'}
              </h1>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative" ref={roleRef}>
              {heldRoles.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setRoleMenuOpen((v) => !v)}
                    title="Switch active school role"
                    className="h-9 px-3 rounded-lg border bg-white border-[#E4E7EC] hover:bg-[#F8F9FC] text-[#0F172A] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 shrink-0 text-[#5B3DF5]" />
                    <span>{activeRole}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
                  </button>

                  {roleMenuOpen && (
                    <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-64 bg-white rounded-xl border border-[#E4E7EC] shadow-lg p-1.5 z-40 space-y-0.5">
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                        Switch School Role
                      </p>
                      {heldRoles.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setRoleMenuOpen(false);
                            handleSwitchRole(opt.key);
                          }}
                          className={`w-full px-2.5 py-2 rounded-lg text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                            opt.name === activeRole ? 'bg-[#F3F4F8]' : 'hover:bg-[#F8F9FC]'
                          }`}
                        >
                          <div>
                            <p className="text-[12.5px] font-semibold text-[#0F172A]">{opt.name}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {opt.key === 'administrator' ? 'Active portal' : 'Open role workspace'}
                            </p>
                          </div>
                          {opt.name === activeRole && (
                            <Check className="w-4 h-4 text-[#5B3DF5] shrink-0 mt-0.5" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="h-9 px-3 rounded-lg border bg-white border-[#E4E7EC] text-[#0F172A] text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <Shield className="w-3.5 h-3.5 shrink-0 text-[#5B3DF5]" />
                  <span>{activeRole}</span>
                </div>
              )}
            </div>

            <div className="relative" ref={periodRef}>
              <button
                type="button"
                onClick={() => setPeriodMenuOpen((v) => !v)}
                className="h-9 px-3 rounded-lg bg-white border border-[#E4E7EC] hover:bg-[#F8F9FC] text-[#0F172A] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{periodScope}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
              </button>

              {periodMenuOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-40 bg-white rounded-xl border border-[#E4E7EC] shadow-lg p-1 z-30">
                  {(['Today', 'This Week', currentTerm?.name ?? 'This Term'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setPeriodScope(opt);
                        setPeriodMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg text-left text-[12.5px] text-[#0F172A] hover:bg-[#F3F4F8] flex items-center justify-between cursor-pointer"
                    >
                      <span className={periodScope === opt ? 'font-semibold' : ''}>{opt}</span>
                      {periodScope === opt && <Check className="w-3.5 h-3.5 text-[#5B3DF5]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportSchoolSummary}
              className="h-9 px-3.5 rounded-lg bg-white border border-[#E4E7EC] hover:bg-[#F8F9FC] text-[#0F172A] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('Comms', 'compose')}
              className="ask-finexa-btn h-9 px-4 rounded-lg text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Send Notice</span>
            </button>
          </div>
        </div>

        <main>
          {activeTab === 'Dashboard' && (
            <DashboardView
              periodScope={periodScope}
              currentTermName={currentTerm?.name}
              students={students}
              classes={classes}
              staff={staff}
              registers={registers}
              marksSubmissions={marksSubmissions}
              linkQueue={linkQueue}
              corrections={corrections}
              attendanceCorrections={attendanceCorrections}
              roleRequests={roleRequests}
              feeRequests={feeRequests}
              notices={notices}
              events={events}
              publishedClassesCount={publishedClasses.length}
              currentUserName={userName}
              feesCollectedToday={data.feesCollectedToday}
              trendData={trendData ?? { '1W': [], '1M': [], Term: [] }}
              onNavigate={handleNavigate}
              onRemindTeacher={(sub) => {
                if (!schoolId) return;
                void call(adminSendMarksReminder(schoolId, sub.id)).then((ok) => {
                  if (ok) {
                    audit('Marks', 'Sent Marks Reminder', `Reminded ${sub.teacher} for ${sub.className} ${sub.subject}`);
                    setToastMessage(`Sent marks submission reminder to ${sub.teacher}`);
                  }
                });
              }}
              onInlineApproveMarks={handleApproveMarks}
              onInlineReturnMarks={(id) => handleReturnMarks(id, 'Returned from Task Inbox')}
              onInlineVerifyLink={(id, approve) =>
                handleVerifyLink(id, approve, approve ? 'Verified inline' : 'Details mismatch')
              }
              onInlineResolveCorrection={handleResolveCorrection}
              onInlineResolveAttendanceCorrection={handleResolveAttendanceCorrection}
              onInlineResolveRoleRequest={handleResolveRoleRequest}
            />
          )}

          {activeTab === 'Students' && (
            <StudentsView
              key={subSectionHint ?? 'students'}
              initialSubTab={subSectionHint}
              students={students}
              classes={classes}
              guardians={guardians}
              linkQueue={linkQueue}
              collectors={collectors}
              passMarkPercent={settings.passMarkPercent}
              schoolName={settings.schoolName}
              onCreateStudent={(st) => void handleCreateStudent(st)}
              onUpdateStudent={(updated, historyDetail) => void handleUpdateStudent(updated, historyDetail)}
              onBulkUpdateClass={handleBulkUpdateClass}
              onBulkUpdateStatus={handleBulkUpdateStatus}
              onImportStudents={handleImportStudents}
              onUndoImport={handleUndoImport}
              onVerifyLink={handleVerifyLink}
              onUnlinkGuardian={handleUnlinkGuardian}
              onToggleCollector={handleToggleCollector}
              onRepairGuardianPhone={handleRepairGuardianPhone}
              onQuickLinkGuardian={handleQuickLinkGuardian}
              onVerifyExistingGuardian={(studentId, guardianId) => void handleVerifyExistingGuardian(studentId, guardianId)}
              onMergeDuplicate={handleMergeDuplicate}
              onRenewDocument={handleRenewDocument}
              onRequestDocReupload={handleRequestDocReupload}
              fetchStudentAcademics={async (studentId) => {
                if (!schoolId) return [];
                const res = await adminStudentAcademics(schoolId, studentId);
                return res.terms ?? [];
              }}
              fetchStudentAttendance={async (studentId) => {
                if (!schoolId) return [];
                return adminStudentAttendanceDays(schoolId, studentId, 20);
              }}
              onBulkSendNotice={(studentIds) => {
                audit('Comms', 'Prepared Bulk Notice', `Notice prepared for ${studentIds.length} student(s)`);
                handleNavigate('Comms', 'compose');
              }}
              onToast={setToastMessage}
            />
          )}

          {activeTab === 'Academics' && (
            <AcademicsView
              key={subSectionHint ?? 'academics'}
              initialSubTab={subSectionHint}
              academicYears={academicYears}
              terms={terms}
              classes={classes}
              subjects={subjects}
              assessments={data.assessments}
              gradingBands={data.gradingBands}
              remarkTemplates={data.remarkTemplates}
              marksSubmissions={marksSubmissions}
              corrections={corrections}
              registers={registers}
              attendanceCorrections={attendanceCorrections}
              absenceFollowUps={absenceFollowUps}
              staff={staff}
              feeRequests={feeRequests}
              termClosing={termClosing}
              students={students}
              publishedClasses={publishedClasses}
              openImportsCount={openImportsCount}
              settings={settings}
              schoolName={settings.schoolName}
              currentUserName={userName}
              activeRole={activeRole}
              onCreateAcademicYear={(yr) => {
                if (!schoolId) return;
                void call(
                  adminCreateAcademicYear(schoolId, yr.year, yr.startDate, yr.endDate, yr.isCurrent),
                ).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Created Academic Year', `${yr.year} (${yr.startDate} – ${yr.endDate})`);
                    setToastMessage(`Created academic year ${yr.year}`);
                  }
                });
              }}
              onSetCurrentYear={(id) => {
                if (!schoolId) return;
                const yr = academicYears.find((y) => y.id === id);
                void call(adminSetCurrentYear(schoolId, id)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Changed Current Academic Year', `Set active year to ${yr?.year ?? id}`);
                    setToastMessage(`Set current academic year to ${yr?.year ?? id}`);
                  }
                });
              }}
              onCreateTerm={(term) => {
                if (!schoolId) return;
                const yearId =
                  academicYears.find((y) => y.year === term.year)?.id ?? currentYearId;
                if (!yearId) {
                  setToastMessage('Create the academic year first.');
                  return;
                }
                const ordinal = terms.filter((t) => t.year === term.year).length + 1;
                void call(
                  adminCreateTerm(schoolId, yearId, term.name, ordinal, term.startDate, term.endDate),
                ).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Created Academic Term', `${term.year} ${term.name} (${term.startDate} – ${term.endDate})`);
                    setToastMessage(`Created ${term.year} · ${term.name}`);
                  }
                });
              }}
              onSetCurrentTerm={(id) => {
                if (!schoolId) return;
                void call(adminSetCurrentTerm(schoolId, id)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Changed Current Term', `Set active term ID ${id}`);
                    setToastMessage('Updated active academic term');
                  }
                });
              }}
              onToggleTermLock={(id) => {
                const target = terms.find((t) => t.id === id);
                if (!target || !schoolId) return;
                if (target.locked) {
                  setToastMessage('Unlocking a locked term requires Owner approval.');
                  return;
                }
                requestMfa(
                  `Lock Academic Term (${target.name})`,
                  'term.lock',
                  `Locking ${target.year} ${target.name} will freeze all marks, report cards, and registers.`,
                  async () => {
                    if (await call(adminLockTerm(schoolId, id, 'Locked by administrator'))) {
                      audit('Academics', 'Locked Term', `Locked ${target.name}`, true);
                      setToastMessage(`Locked ${target.name}`);
                    }
                  },
                );
              }}
              onCreateClass={(cls: SchoolClass) => {
                if (!schoolId) return;
                const levelId =
                  (cls as SchoolClass & { levelId?: string }).levelId ?? levelByName(cls.level)?.id;
                if (!levelId) {
                  setToastMessage(`Unknown level "${cls.level}".`);
                  return;
                }
                void (async () => {
                  try {
                    const classId = await adminCreateClass(schoolId, cls.name, levelId, cls.stream || undefined, cls.capacity || undefined);
                    const teacher = cls.classTeacher && cls.classTeacher !== 'Unassigned' ? staffByName(cls.classTeacher) : undefined;
                    if (teacher?.membershipId) {
                      await adminAssignClassTeacher(schoolId, classId, teacher.membershipId).catch(() => undefined);
                    }
                    await refresh();
                    audit('Academics', 'Created Class', `${cls.name} (${cls.stream})`);
                    setToastMessage(`Created ${cls.name}`);
                  } catch (err) {
                    setToastMessage(err instanceof Error ? err.message : 'Failed to create class');
                  }
                })();
              }}
              onCopyClassesToNextYear={() => {
                audit('Academics', 'Copy Classes', 'Classes are year-agnostic and carry over automatically');
                setToastMessage('Classes carry over to the next academic year automatically — no copy needed.');
              }}
              onArchiveClass={(classId) => {
                const target = classById(classId);
                if (!target || !schoolId) return;
                const archiving = !target.archived;
                void call(adminSetClassArchived(schoolId, classId, archiving)).then((ok) => {
                  if (ok) {
                    audit(
                      'Academics',
                      archiving ? 'Archived Class' : 'Restored Class',
                      `${target.name} (${target.stream})`,
                    );
                    setToastMessage(
                      archiving ? `Archived ${target.name}` : `Restored ${target.name}`,
                    );
                  }
                });
              }}
              onAddSubject={(sub: SubjectAssignment) => {
                if (!schoolId || !currentYearId) {
                  setToastMessage('No current academic year selected.');
                  return;
                }
                const extra = sub as SubjectAssignment & { classId?: string; subjectId?: string };
                const classId = extra.classId ?? classByName(sub.className)?.id;
                if (!classId) {
                  setToastMessage(`Unknown class "${sub.className}".`);
                  return;
                }
                void (async () => {
                  try {
                    // Reuse an existing subject with the same code/name when possible.
                    let subjectId = subjects.find(
                      (s) => s.classId === classId && (s.code === sub.code || s.name === sub.name),
                    )?.subjectId ?? extra.subjectId;
                    if (!subjectId) {
                      subjectId = await adminCreateSubject(schoolId, sub.code, sub.name, sub.type === 'Core');
                    }
                    const csId = await adminAssignSubjectToClass(
                      schoolId, classId, subjectId, currentYearId, Math.max(0.01, (sub.weighting || 100) / 100),
                    );
                    const teacher = sub.teacher && sub.teacher !== 'TBD' && sub.teacher !== 'Unassigned'
                      ? staffByName(sub.teacher)
                      : undefined;
                    const membershipId = teacher?.membershipId;
                    if (membershipId) {
                      await adminCreateTeacherAssignment(schoolId, membershipId, classId, subjectId, currentYearId)
                        .catch(() => adminAssignTeacher(schoolId, csId, membershipId).catch(() => undefined));
                    }
                    await refresh();
                    audit('Academics', 'Added Subject Assignment', `${sub.code} ${sub.name} -> ${sub.className} (${sub.teacher})`);
                    setToastMessage(`Added ${sub.name} for ${sub.className}`);
                  } catch (err) {
                    setToastMessage(err instanceof Error ? err.message : 'Failed to add subject');
                  }
                })();
              }}
              onAddAssessment={(item) => {
                if (!schoolId) return;
                const code = slug(item.name).toUpperCase().slice(0, 12);
                void call(adminCreateAssessmentType(schoolId, code, item.name)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Added Assessment Type', `${item.name} (Max ${item.maxScore}, Weight ${item.weight}%)`);
                    setToastMessage(`Added assessment "${item.name}"`);
                  }
                });
              }}
              onAddGradingBand={(band: GradingBand) => {
                if (!schoolId) return;
                void (async () => {
                  try {
                    const schemes = await adminGradingSchemes(schoolId);
                    const scheme = (Array.isArray(schemes) ? schemes : []).find(
                      (s) => s.is_active ?? s.isActive,
                    ) ?? (Array.isArray(schemes) ? schemes[0] : undefined);
                    if (!scheme?.id) {
                      setToastMessage('No grading scheme found — create one first.');
                      return;
                    }
                    const scoreRange = `[${band.from},${(band.to + 0.01).toFixed(2)})`;
                    const ok = await call(
                      adminAddGradingBand(schoolId, String(scheme.id), scoreRange, band.grade, band.remark, band.points),
                    );
                    if (ok) {
                      audit('Academics', 'Added Grading Band', `${band.grade} (${band.from}–${band.to}: ${band.remark})`);
                      setToastMessage(`Added grade band ${band.grade}`);
                    }
                  } catch (err) {
                    setToastMessage(err instanceof Error ? err.message : 'Failed to add band');
                  }
                })();
              }}
              onUpdateGradingBand={(band: GradingBand) => {
                if (!schoolId) return;
                const scoreRange = `[${band.from},${(band.to + 0.01).toFixed(2)})`;
                void call(
                  adminUpdateGradingBand(schoolId, band.id, {
                    score_range: scoreRange,
                    grade: band.grade,
                    remark: band.remark,
                    points: band.points,
                  }),
                ).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Updated Grading Band', `${band.grade}: ${band.from}–${band.to}`);
                    setToastMessage(`Updated grade band ${band.grade}`);
                  }
                });
              }}
              onUpdateRemarkTemplate={(tpl: RemarkTemplate) => {
                if (!schoolId || !data) return;
                const templates = data.remarkTemplates.map((t) => (t.id === tpl.id ? tpl : t));
                void call(
                  adminMergeSchoolSettings(schoolId, {
                    academic: {
                      remark_templates: templates.map((t) => ({
                        id: t.id,
                        bandLabel: t.bandLabel,
                        minScore: t.minScore,
                        maxScore: t.maxScore,
                        classTeacherTemplate: t.classTeacherTemplate,
                        headteacherTemplate: t.headteacherTemplate,
                      })),
                    },
                  }),
                ).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Updated Remark Template', `Updated template for ${tpl.bandLabel}`);
                    setToastMessage(`Updated remark template for ${tpl.bandLabel}`);
                  }
                });
              }}
              onUpdatePassMark={(pct) => {
                if (!schoolId) return;
                const prevPct = settings.passMarkPercent;
                void call(
                  adminMergeSchoolSettings(schoolId, { academic: { pass_mark_percent: pct } }),
                ).then((ok) => {
                  if (ok) {
                    audit('Settings', 'Updated Pass Mark', `${prevPct}% -> ${pct}%`);
                    setToastMessage(`Updated promotion pass mark to ${pct}%`);
                  }
                });
              }}
              onReviewMarks={(id) => {
                const sub = marksSubmissions.find((m) => m.id === id);
                if (!schoolId) return;
                void call(adminReviewMarkSheet(schoolId, id)).then((ok) => {
                  if (ok) {
                    audit('Marks', 'Marked Submission Reviewed', `${sub?.className} ${sub?.subject}`);
                    setToastMessage(`Marked ${sub?.className} ${sub?.subject} as Reviewed`);
                  }
                });
              }}
              onApproveMarks={handleApproveMarks}
              onBatchApproveMarks={(ids) => {
                const eligible = ids.filter((id) => {
                  const s = marksSubmissions.find((m) => m.id === id);
                  return s && (s.missingCount ?? 0) === 0;
                });
                if (eligible.length === 0) {
                  setToastMessage('No eligible submissions (check missing marks first).');
                  return;
                }
                if (!schoolId) return;
                requestMfa(
                  `Batch Approve ${eligible.length} Mark Sheet(s)`,
                  'marks.approve',
                  `Approve ${eligible.length} verified mark submission(s).`,
                  async () => {
                    const results = await Promise.allSettled(
                      eligible.map((id) => adminApproveMarkSheet(schoolId, id)),
                    );
                    const okCount = results.filter((r) => r.status === 'fulfilled').length;
                    await refresh();
                    audit('Marks', 'Batch Approved Marks', `Approved ${okCount} submission(s)`, true);
                    setToastMessage(`Batch approved ${okCount} mark sheet(s)`);
                  },
                );
              }}
              onReturnMarks={handleReturnMarks}
              onReopenMarks={(id, reason) => {
                const sub = marksSubmissions.find((m) => m.id === id);
                if (!schoolId) return;
                requestMfa(
                  'Reopen Marks Submission',
                  'marks.reopen',
                  `Reopen ${sub?.className ?? ''} ${sub?.subject ?? ''}: ${reason}`,
                  async () => {
                    if (await call(adminReopenMarkSheet(schoolId, id, reason))) {
                      audit('Marks', 'Reopened Submission', `${sub?.className} ${sub?.subject} — ${reason}`, true);
                      setToastMessage('Reopened submission (original scores preserved in log)');
                    }
                  },
                );
              }}
              onMarkMissingAbsentExempt={(submissionId, studentName, state) => {
                if (!schoolId) return;
                const student = students.find(
                  (s) => `${s.firstName} ${s.lastName}`.toLowerCase() === studentName.trim().toLowerCase(),
                );
                if (!student) {
                  setToastMessage(`Student "${studentName}" not found.`);
                  return;
                }
                void call(adminSetMarkState(schoolId, submissionId, student.id, state)).then((ok) => {
                  if (ok) {
                    audit('Marks', `Marked Student ${state}`, `${studentName} recorded as ${state} on ${submissionId}`);
                    setToastMessage(`Recorded ${studentName} as ${state}`);
                  }
                });
              }}
              onRemindTeacher={(sub) => {
                if (!schoolId) return;
                void call(adminSendMarksReminder(schoolId, sub.id)).then((ok) => {
                  if (ok) {
                    audit('Marks', 'Sent Marks Reminder', `Reminded ${sub.teacher}`);
                    setToastMessage(`Reminder sent to ${sub.teacher}`);
                  }
                });
              }}
              onResolveCorrection={handleResolveCorrection}
              onPublishClassReports={(className, publish) => {
                if (!schoolId || !currentTerm?.id) {
                  setToastMessage('No current term selected.');
                  return;
                }
                const cls = classByName(className);
                if (!cls) {
                  setToastMessage(`Class "${className}" not found.`);
                  return;
                }
                requestMfa(
                  publish ? `Publish ${className} Report Cards` : `Withdraw ${className} Report Cards`,
                  'reports.publish',
                  publish
                    ? `Make ${className} report cards visible on the Parent App.`
                    : `Withdraw ${className} report cards from Parent App visibility.`,
                  async () => {
                    const ok = publish
                      ? await call(adminPublishReportCards(schoolId, cls.id, currentTerm.id))
                      : await call(adminWithdrawReportCards(schoolId, cls.id, currentTerm.id, 'Withdrawn by administrator'));
                    if (ok) {
                      audit(
                        'Academics',
                        publish ? 'Published Report Cards' : 'Withdrew Report Cards',
                        `${className} (${publish ? 'Parent App live' : 'Withdrawn'})`,
                        true,
                      );
                      setToastMessage(
                        publish ? `Published ${className} report cards to parents` : `Withdrew ${className} report cards`,
                      );
                    }
                  },
                );
              }}
              onPublishAllClasses={() => {
                if (!schoolId || !currentTerm?.id) {
                  setToastMessage('No current term selected.');
                  return;
                }
                const targets = classes.filter((c) => !c.archived);
                requestMfa(
                  'Publish All Class Report Cards',
                  'reports.publish',
                  `Publish report cards for all ${targets.length} active classes.`,
                  async () => {
                    const results = await Promise.allSettled(
                      targets.map((c) => adminPublishReportCards(schoolId, c.id, currentTerm.id)),
                    );
                    const okCount = results.filter((r) => r.status === 'fulfilled').length;
                    await refresh();
                    audit('Academics', 'Published All Report Cards', `Published ${okCount} classes`, true);
                    setToastMessage('Published report cards for all classes');
                  },
                );
              }}
              onResolveAttendanceCorrection={handleResolveAttendanceCorrection}
              onMarkRegisterVerified={(registerId) => {
                const reg = registers.find((r) => r.id === registerId);
                const classId = registerId.startsWith('reg-') ? registerId.slice(4) : null;
                if (!schoolId || !classId) {
                  setToastMessage('Could not resolve the class for this register.');
                  return;
                }
                void call(adminVerifyRegister(schoolId, classId)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Verified Offline Register', `Confirmed register received for ${reg?.className ?? registerId}`);
                    setToastMessage(`Confirmed attendance register for ${reg?.className ?? 'class'}`);
                  }
                });
              }}
              onRemindRegister={(registerId) => {
                const reg = registers.find((r) => r.id === registerId);
                const classId = registerId.startsWith('reg-') ? registerId.slice(4) : null;
                if (!schoolId || !classId) {
                  setToastMessage('Could not resolve the class for this register.');
                  return;
                }
                void call(adminSendRegisterReminder(schoolId, classId)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Sent Register Reminder', `Reminded ${reg?.teacher ?? 'class teacher'} for ${reg?.className ?? registerId}`);
                    setToastMessage(`Register reminder sent to ${reg?.teacher ?? 'class teacher'}`);
                  }
                });
              }}
              onSaveClassRegister={(registerId, counts, note, entries) => {
                const reg = registers.find((r) => r.id === registerId);
                const classId = registerId.startsWith('reg-') ? registerId.slice(4) : null;
                if (!schoolId || !classId) {
                  setToastMessage('Could not resolve the class for this register.');
                  return;
                }
                const today = new Date().toISOString().slice(0, 10);
                void (async () => {
                  if (entries && entries.length > 0) {
                    const ok = await call(
                      adminRecordAttendance(
                        schoolId,
                        classId,
                        today,
                        entries.map((e) => ({
                          student_id: e.studentId,
                          status: e.status,
                          ...(e.reason ? { reason: e.reason } : {}),
                        })),
                      ),
                    );
                    if (!ok) return;
                  }
                  audit(
                    'Academics',
                    'Recorded Class Register (Cover)',
                    `${reg?.className ?? registerId}: ${counts.present}P/${counts.late}L/${counts.absent}A${note ? ` — ${note}` : ''}`,
                  );
                  await refresh();
                  setToastMessage(`Saved cover register for ${reg?.className ?? 'class'}`);
                })();
              }}
              onToggleAbsenceFollowUp={(id) => {
                const item = absenceFollowUps.find((f) => f.id === id);
                if (!item || !schoolId) return;
                void call(adminToggleAbsenceFollowup(schoolId, item.studentId, !item.followedUp)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Updated Absence Follow-Up', `Toggled follow-up for ${item.studentName}`);
                    setToastMessage('Updated guardian absence follow-up');
                  }
                });
              }}
              onUpdateAttendanceRules={(nextRules) => {
                if (!schoolId) return;
                const patch = {
                  attendance: {
                    register_type: nextRules.registerMode === 'Per-Period Register' ? 'period' : 'daily',
                    late_cutoff: nextRules.lateCutoff,
                    correction_window_mins: nextRules.correctionWindowMins,
                    reasons: nextRules.absenceReasons,
                  },
                };
                const prevSummary = `Mode=${settings.registerMode}, Cutoff=${settings.lateCutoff}, Window=${settings.correctionWindowMins}m`;
                const nextSummary = `Mode=${nextRules.registerMode}, Cutoff=${nextRules.lateCutoff}, Window=${nextRules.correctionWindowMins}m`;
                void call(adminMergeSchoolSettings(schoolId, patch)).then((ok) => {
                  if (ok) {
                    audit('Settings', 'Updated Attendance Rules', `${prevSummary} -> ${nextSummary}`);
                    setToastMessage('Updated attendance register rules');
                  }
                });
              }}
              onUpdateTermClosingItem={(id, status, waiveReason) => {
                if (!schoolId) return;
                const run = async () => {
                  if (status === 'Done') {
                    return call(adminCompleteClosingItem(schoolId, id));
                  }
                  if (status === 'Waived') {
                    return call(adminWaiveClosingItem(schoolId, id, waiveReason ?? 'Waived'));
                  }
                  audit('Academics', 'Updated Closing Checklist', `${id} -> ${status}`);
                  await refresh();
                  return true;
                };
                void run().then((ok) => {
                  if (ok) {
                    audit('Academics', 'Updated Closing Checklist', `${id} -> ${status}${waiveReason ? ` (${waiveReason})` : ''}`);
                    setToastMessage(`Updated closing check to ${status}`);
                  }
                });
              }}
              onLockTermFromChecklist={(termId, reason) => {
                const target = terms.find((t) => t.id === termId);
                if (!schoolId) return;
                requestMfa(
                  `Lock Term (${target?.name ?? termId})`,
                  'term.lock',
                  `Final term lock from closing checklist — ${reason}`,
                  async () => {
                    if (await call(adminLockTerm(schoolId, termId, reason))) {
                      audit('Academics', 'Locked Academic Term', `${target?.name ?? termId} — ${reason}`, true);
                      setToastMessage(`${target?.name ?? 'Term'} locked successfully`);
                    }
                  },
                );
              }}
              onRequestUnlockTerm={(termId, reason, unlockUntil) => {
                const target = terms.find((t) => t.id === termId);
                if (!schoolId) return;
                void call(
                  adminRequestOwnerChange(
                    schoolId,
                    'term_unlock',
                    `${target?.name ?? termId}: unlock until ${unlockUntil} — ${reason}`,
                  ),
                ).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Requested Term Unlock', `${target?.name ?? termId} (until ${unlockUntil}) — ${reason}`, true);
                    setToastMessage(`Unlock request for ${target?.name ?? 'term'} routed to Owner for approval`);
                  }
                });
              }}
              onCopyAssessments={() => {
                if (!schoolId || !currentTerm?.id) {
                  setToastMessage('No current term selected.');
                  return;
                }
                const sorted = [...terms].sort(
                  (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
                );
                const idx = sorted.findIndex((t) => t.id === currentTerm.id);
                const fromTerm = idx > 0 ? sorted[idx - 1] : undefined;
                if (!fromTerm) {
                  setToastMessage('No previous term to copy from.');
                  return;
                }
                void call(adminCopyAssessments(schoolId, fromTerm.id, currentTerm.id)).then((ok) => {
                  if (ok) {
                    audit('Academics', 'Copied Assessment Setup', `Copied setup from ${fromTerm.name}`);
                    setToastMessage('Copied assessment setup from last term');
                  }
                });
              }}
              onToast={setToastMessage}
            />
          )}

          {activeTab === 'People' && (
            <PeopleAccessView
              key={subSectionHint ?? 'people'}
              initialSubTab={subSectionHint}
              staff={staff}
              users={users}
              roles={roles}
              roleRequests={roleRequests}
              activeSessions={activeSessions}
              classes={classes}
              subjects={subjects}
              guardians={guardians}
              auditLogs={data.auditLogs}
              currentUserName={userName}
              onInviteUser={(u) => {
                if (!schoolId) return;
                void call(adminInviteUser(schoolId, u.email, u.name, u.role)).then((ok) => {
                  if (ok) {
                    audit('Users & Roles', 'Invited User', `${u.name} (${u.role}) -> ${u.email}`);
                    setToastMessage(`Sent onboarding invitation to ${u.email}`);
                  }
                });
              }}
              onToggleUserStatus={(id) => {
                const target = users.find((u) => u.id === id);
                if (!target || !schoolId) return;
                const activeAdmins = users.filter((u) => u.role === 'Administrator' && u.status === 'Active');
                if (target.role === 'Administrator' && target.status === 'Active' && activeAdmins.length <= 1) {
                  setToastMessage('Cannot deactivate the last active Administrator account.');
                  return;
                }
                const nextStatus = target.status === 'Deactivated' ? 'Active' : 'Deactivated';
                requestMfa(
                  `${nextStatus} User Account`,
                  'users.status',
                  `Change ${target.name} (${target.role}) status to ${nextStatus}.`,
                  async () => {
                    const ok =
                      nextStatus === 'Active'
                        ? await call(adminReactivateUser(schoolId, id))
                        : await call(adminDeactivateUser(schoolId, id, 'Deactivated by administrator'));
                    if (ok) {
                      audit('Users & Roles', `${nextStatus} Account`, target.name, true);
                      setToastMessage(`${target.name} is now ${nextStatus}`);
                    }
                  },
                );
              }}
              onAssignUserRole={(userId, roleName, scope, coverDates) => {
                const target = users.find((u) => u.id === userId);
                const role = roleByName(roleName);
                if (!role || !schoolId) {
                  setToastMessage(`Role "${roleName}" not found.`);
                  return;
                }
                requestMfa(
                  'Assign User Role & Scope',
                  'roles.assign',
                  `${target?.name ?? userId}: ${target?.role ?? ''} -> ${roleName} (${scope}).`,
                  async () => {
                    const ok = await call(
                      adminAssignRole(schoolId, userId, role.id, undefined, undefined, {
                        scope,
                        coverDates: coverDates || undefined,
                      }),
                    );
                    if (ok) {
                      audit(
                        'Users & Roles',
                        'Assigned User Role',
                        `${target?.name}: ${target?.role} -> ${roleName} (${scope}${coverDates ? `, Cover: ${coverDates}` : ''})`,
                        true,
                      );
                      setToastMessage(`Updated role assignment for ${target?.name}`);
                    }
                  },
                );
              }}
              onResetUserMfa={(id) => {
                const target = users.find((u) => u.id === id);
                if (!schoolId) return;
                requestMfa(
                  'Reset User MFA Authenticator',
                  'users.mfa_reset',
                  `Confirm identity check completed before resetting MFA for ${target?.name ?? id}.`,
                  async () => {
                    const ok = await call(adminResetUserMfa(schoolId, id));
                    if (ok) {
                      audit('Users & Roles', 'Reset MFA', `Reset MFA for ${target?.name} after identity check`, true);
                      setToastMessage(`MFA reset for ${target?.name}; re-enrollment required on sign-in`);
                    }
                  },
                );
              }}
              onResetUserPassword={(id) => {
                const target = users.find((u) => u.id === id);
                if (!schoolId) return;
                requestMfa(
                  'Send Password Reset',
                  'users.manage',
                  `Send a password reset link to ${target?.name ?? id} (${target?.email ?? ''}).`,
                  async () => {
                    const ok = await call(adminSendPasswordReset(schoolId, id));
                    if (ok) {
                      audit('Users & Roles', 'Sent Password Reset', `${target?.name} (${target?.email})`, true);
                      setToastMessage(`Password reset link sent to ${target?.email ?? target?.name}`);
                    }
                  },
                );
              }}
              onRevokeAllUserSessions={(userId, userName) => {
                if (!schoolId) return;
                requestMfa(
                  `Revoke Active Sessions for ${userName}`,
                  'users.revoke_sessions',
                  `Sign ${userName} out of all active devices immediately.`,
                  async () => {
                    const ok = await call(adminSignoutEverywhere(schoolId, userId));
                    if (ok) {
                      audit('Users & Roles', 'Signed User Out Everywhere', `Revoked all sessions for ${userName}`, true);
                      setToastMessage(`Revoked all active sessions for ${userName}`);
                    }
                  },
                );
              }}
              onResolveRoleRequest={handleResolveRoleRequest}
              onCreateRole={(newRole: RoleDefinition) => {
                if (!schoolId) return;
                const keys = newRole.permissions.filter((p) => p.enabled).map((p) => p.key);
                requestMfa(
                  `Create Custom Role (${newRole.name})`,
                  'roles.create',
                  `Create role "${newRole.name}" within Administrator safe limits.`,
                  async () => {
                    const ok = await call(adminCreateRole(schoolId, newRole.name, newRole.description, keys));
                    if (ok) {
                      audit('Users & Roles', 'Created Custom Role', `${newRole.name} (within safe limits)`, true);
                      setToastMessage(`Created role "${newRole.name}"`);
                    }
                  },
                );
              }}
              onToggleRolePermission={(roleId, permKey) => {
                const role = roles.find((r) => r.id === roleId);
                const perm = role?.permissions.find((p) => p.key === permKey);
                if (!perm || !schoolId) return;
                requestMfa(
                  'Modify Role Permission',
                  'roles.permissions',
                  `Toggle permission "${permKey}" on role ${roleId}.`,
                  async () => {
                    const ok = await call(adminSetRolePermission(schoolId, roleId, permKey, !perm.enabled));
                    if (ok) {
                      audit('Users & Roles', 'Edited Role Permission', `${roleId}: toggled ${permKey}`, true);
                      setToastMessage('Updated role permission within safe limits');
                    }
                  },
                );
              }}
              onAssignTeacherSubject={(subjectId, teacherName) => {
                const targetSub = subjects.find((s) => s.id === subjectId);
                const teacher = staffByName(teacherName);
                if (!teacher?.membershipId || !schoolId) {
                  setToastMessage(`No staff membership found for "${teacherName}".`);
                  return;
                }
                void call(adminAssignTeacher(schoolId, subjectId, teacher.membershipId)).then((ok) => {
                  if (ok) {
                    audit(
                      'Users & Roles',
                      'Updated Teacher Assignment',
                      `${targetSub?.className} ${targetSub?.name}: ${targetSub?.teacher} -> ${teacherName}`,
                    );
                    setToastMessage(`Assigned ${teacherName} to ${targetSub?.className} ${targetSub?.name}`);
                  }
                });
              }}
              onUpdateGuardianAppStatus={(id, appStatus) => {
                if (!schoolId) return;
                const statusMap: Record<string, string> = {
                  Active: 'active',
                  Invited: 'invited',
                  Blocked: 'blocked',
                };
                const mapped = statusMap[appStatus];
                if (!mapped) {
                  setToastMessage('This guardian has no parent app account to update.');
                  return;
                }
                void call(adminSetParentAccountStatus(schoolId, id, mapped)).then((ok) => {
                  if (ok) {
                    audit('Guardians', 'Updated Parent Account', `${id} -> ${appStatus}`);
                    setToastMessage(`Parent account set to ${appStatus}`);
                  }
                });
              }}
              onLogAction={(mod, act, det) => audit(mod, act, det)}
              onToast={setToastMessage}
            />
          )}

          {activeTab === 'Comms' && (
            <CommsReportsView
              key={subSectionHint ?? 'comms'}
              initialSubTab={subSectionHint}
              notices={notices}
              inbox={inbox}
              events={events}
              students={students}
              classes={classes}
              guardians={guardians}
              marksSubmissions={marksSubmissions}
              corrections={corrections}
              users={users}
              dataHistory={dataHistory}
              feeStructures={feeStructures}
              feeRequests={feeRequests}
              paymentReceipts={paymentReceipts}
              feesCollectedToday={data.feesCollectedToday}
              absenceFollowUps={absenceFollowUps}
              settings={settings}
              onSendNotice={(n: NoticeItem, options?: { isBulkSms?: boolean; isEmergency?: boolean }) => {
                if (!schoolId) return;
                const dispatch = async () => {
                  const classMatch = classes.find((c) => `${c.name} Parents` === n.audience);
                  const audience = n.audience.includes('Staff') && !n.audience.includes('Parent')
                    ? 'staff'
                    : n.audience === 'All Parents & Staff' || n.audience === 'All School'
                    ? 'all'
                    : 'parents';
                  const audienceIds = classMatch ? [classMatch.id] : null;
                  const channels =
                    n.channel === 'In-App & SMS' ? ['inapp', 'sms'] : n.channel === 'SMS' ? ['sms'] : ['inapp'];
                  const scheduledAt =
                    n.status === 'Scheduled' && n.timestamp.startsWith('Scheduled ')
                      ? new Date(n.timestamp.slice(9)).toISOString()
                      : null;
                  const ok = await call(
                    adminComposeNotice({
                      schoolId,
                      title: n.title,
                      body: n.body,
                      audience,
                      ...(audienceIds ? { audienceIds } : {}),
                      channels,
                      ...(scheduledAt ? { scheduledAt } : {}),
                      status: n.status === 'Draft' ? 'draft' : scheduledAt ? 'scheduled' : 'sent',
                    }),
                  );
                  if (ok) {
                    audit(
                      'Comms',
                      options?.isEmergency ? 'Sent Emergency Alert' : `${n.status} Notice`,
                      `${n.title} (${n.audience})`,
                      Boolean(options?.isBulkSms || options?.isEmergency),
                    );
                    setToastMessage(
                      options?.isEmergency
                        ? 'Emergency alert dispatched immediately'
                        : n.status === 'Scheduled'
                        ? 'Notice scheduled'
                        : 'Notice sent',
                    );
                  }
                };
                if (options?.isBulkSms || options?.isEmergency) {
                  requestMfa(
                    options?.isEmergency ? 'Dispatch Urgent Safety Alert' : 'Confirm Bulk SMS Notice',
                    'comms.bulk_sms',
                    `${n.title} -> ${n.audience} (${n.channel})`,
                    dispatch,
                  );
                } else {
                  void dispatch();
                }
              }}
              onUpdateInboxItem={(id, status, internalNote) => {
                if (!schoolId) return;
                const mapped = status.toLowerCase() as 'open' | 'answered' | 'closed';
                void call(adminSetMessageStatus(schoolId, id, mapped, internalNote)).then((ok) => {
                  if (ok) {
                    audit('Comms', `Inbox Status -> ${status}`, `Inquiry ${id}${internalNote ? ' (Note updated)' : ''}`);
                    setToastMessage(`Inquiry marked as ${status}`);
                  }
                });
              }}
              onAssignInbox={(id, staffName) => {
                const assignee = userByName(staffName);
                if (!assignee || !schoolId) {
                  setToastMessage(`No user account found for "${staffName}".`);
                  return;
                }
                void call(adminAssignMessage(schoolId, id, assignee.id)).then((ok) => {
                  if (ok) {
                    audit('Comms', 'Assigned Inquiry', `Inquiry ${id} assigned to ${staffName}`);
                    setToastMessage(`Assigned message to ${staffName}`);
                  }
                });
              }}
              onRepairGuardianPhone={(guardianId, phone) => {
                const g = guardians.find((item) => item.id === guardianId);
                if (!schoolId) return;
                requestMfa(
                  'Repair Guardian Phone Number',
                  'guardians.phone_edit',
                  `Update ${g?.name ?? guardianId} to ${phone}.`,
                  async () => {
                    const ok = await call(adminContactRepair(schoolId, guardianId, phone, 'Phone repair from comms'));
                    if (ok) {
                      audit('Guardians', 'Repaired Guardian Phone', `${guardianId} -> ${phone}`, true);
                      setToastMessage('Repaired guardian phone number');
                    }
                  },
                );
              }}
              onRecordReportExport={(reportTitle, rowCount) => {
                if (!schoolId) return;
                const sensitive =
                  reportTitle.toLowerCase().includes('guardian') ||
                  reportTitle.toLowerCase().includes('contact') ||
                  rowCount >= 25;
                void adminLogReportExport(schoolId, slug(reportTitle), 'csv', sensitive).catch(() => undefined);
                audit('Comms', 'Exported Report', `${reportTitle} (${rowCount} rows)`);
              }}
              onMfaExportGuard={(title, rowCount, runDownload) => {
                const isContactOrLarge =
                  title.toLowerCase().includes('guardian') ||
                  title.toLowerCase().includes('contact') ||
                  rowCount >= 25;
                if (isContactOrLarge) {
                  requestMfa(
                    `Authorize Export: ${title}`,
                    'reports.export_sensitive',
                    `Export contains ${rowCount} row(s) of personal or directory records.`,
                    runDownload,
                  );
                } else {
                  runDownload();
                }
              }}
              onToggleStudentFeeCleared={(studentId) => {
                const st = students.find((s) => s.id === studentId);
                if (!st || !schoolId) return;
                const next = !st.feeCleared;
                void call(adminSetFeeClearance(schoolId, studentId, next)).then((ok) => {
                  if (ok) {
                    audit(
                      'Comms',
                      'Updated Fee Clearance Flag',
                      `${st.firstName} ${st.lastName}: ${st.feeCleared ? 'Cleared' : 'Hold'} -> ${next ? 'Cleared' : 'Hold'} (manual override)`,
                    );
                    setToastMessage(
                      next
                        ? `Marked ${st.firstName} ${st.lastName} as fee-cleared`
                        : `Placed ${st.firstName} ${st.lastName} on fee hold`,
                    );
                  }
                });
              }}
              onSubmitFeeRequest={(req: FeeChangeRequest) => {
                if (!schoolId) return;
                void call(
                  adminRequestFeeChange(schoolId, 'policy_update', 'Current policy', req.title, req.note || req.title),
                ).then((ok) => {
                  if (ok) {
                    audit('Comms', 'Submitted Fee Change Request', req.title);
                    setToastMessage('Fee change request sent to Accountant');
                  }
                });
              }}
              onAddEvent={(ev: CalendarEventItem) => {
                if (!schoolId) return;
                const typeMap: Record<string, string> = {
                  Holiday: 'holiday',
                  Meeting: 'meeting',
                  Exam: 'exam',
                  Academic: 'academic',
                };
                const audienceMap: Record<string, string> = {
                  'All School': 'all',
                  'Staff Only': 'staff',
                  'Parents & Staff': 'parents',
                };
                void call(
                  adminCreateEvent(
                    schoolId,
                    ev.title,
                    ev.category,
                    ev.date,
                    typeMap[ev.category] ?? 'event',
                    audienceMap[ev.audience] ?? 'all',
                  ),
                ).then((ok) => {
                  if (ok) {
                    audit('Comms', 'Published Calendar Event', `${ev.title} (${ev.date})`);
                    setToastMessage(`Published event "${ev.title}"`);
                  }
                });
              }}
              onToast={setToastMessage}
            />
          )}

          {activeTab === 'Settings' && (
            <SchoolSettingsView
              settings={settings}
              students={students}
              dataHistory={dataHistory}
              approvalThresholds={approvalThresholds}
              onRequestThresholdChange={(id, requestedValue, reason) => {
                const th = approvalThresholds.find((t) => t.id === id);
                if (!schoolId) return;
                void call(
                  adminRequestOwnerChange(
                    schoolId,
                    'approval_threshold',
                    `${th?.label ?? id}: "${th?.currentValue}" -> "${requestedValue}" (${reason})`,
                  ),
                ).then((ok) => {
                  if (ok) {
                    audit(
                      'Settings',
                      'Requested Threshold Change (Owner)',
                      `${th?.label ?? id}: "${th?.currentValue}" -> "${requestedValue}" (${reason})`,
                      true,
                    );
                    setToastMessage('Threshold change request routed to School Owner for sign-off');
                  }
                });
              }}
              onSaveSettings={(next: SchoolSettingsState, summary: string) => {
                if (!schoolId) return;
                requestMfa(
                  'Apply School Configuration Change',
                  'settings.update',
                  summary,
                  async () => {
                    const [qStart = '', qEnd = ''] = next.quietHours.split(/[–—-]/).map((s) => s.trim());
                    const smsEvents: string[] = [];
                    if (next.smsTriggerAttendance) smsEvents.push('attendance');
                    if (next.smsTriggerFeeReminder) smsEvents.push('fee_reminder');
                    if (next.smsTriggerReportPublished) smsEvents.push('report_published');
                    const patch = {
                      academic: {
                        pass_mark_percent: next.passMarkPercent,
                        rounding_rule:
                          next.roundingRule === 'Nearest Whole'
                            ? 'nearest'
                            : next.roundingRule === '1 Decimal Place'
                            ? 'one_decimal'
                            : 'truncated',
                        position_display:
                          next.positionRule === 'Dense Ranking (1,1,2)'
                            ? 'dense'
                            : next.positionRule === 'Hidden from Parents'
                            ? 'hidden'
                            : 'standard',
                      },
                      numbering: {
                        format: next.admissionFormat,
                        next_number: next.nextAdmissionSeq,
                      },
                      attendance: {
                        register_type: next.registerMode === 'Per-Period Register' ? 'period' : 'daily',
                        late_cutoff: next.lateCutoff,
                        correction_window_mins: next.correctionWindowMins,
                        reasons: next.absenceReasons,
                      },
                      notifications: {
                        quiet_hours_start: qStart || null,
                        quiet_hours_end: qEnd || null,
                        sender_name: next.smsSenderName,
                        sms_enabled_events: smsEvents,
                        bulk_approval_threshold: next.bulkSmsSecondApprovalThreshold,
                        bulk_message_permission:
                          next.whoMaySendBulk === 'Headteacher Only' ? 'headteacher_only' : 'staff',
                        sms_monthly_limit: next.smsMonthlyLimit,
                      },
                      parent_app: {
                        link_request_rules: {
                          mode:
                            next.linkRequestRule === 'Admin Verification Required'
                              ? 'admin_verification'
                              : 'strict',
                        },
                        show_positions: next.parentSeesPositions,
                        show_fee_balances: next.parentSeesBalances,
                        show_attendance: next.parentSeesAttendance,
                        show_remarks: next.parentSeesRemarks,
                        hold_report_cards_for_fees: next.holdReportCardsForFees,
                      },
                      security: {
                        mfa_required_roles: next.mfaRequiredRoles,
                        session_timeout_minutes: next.sessionTimeoutMins,
                        password_min_length: next.passwordMinLength,
                        password_require_special_chars: next.requireSpecialChar,
                        signin_notification_emails: next.signInAlertEmails
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                      documents: {
                        language:
                          next.language === 'English (US)' ? 'en-US' : next.language === 'French' ? 'fr' : 'en-GB',
                        verification_code_enabled: next.showVerificationCodeOnDocs,
                        footer_text: next.docFooterText,
                        receipt_header: next.receiptTemplateHeader,
                        letter_footer: next.letterTemplateFooter,
                      },
                      data: { retention_years: next.retentionYears },
                      branding: {
                        logo_path: next.logoUploadedName || null,
                        stamp_path: next.stampUploadedName || null,
                        signature_path: next.signatureUploadedName || null,
                      },
                    };
                    const jobs: Promise<unknown>[] = [
                      adminMergeSchoolSettings(schoolId, patch),
                      adminUpdateSchoolProfile({
                        schoolId,
                        name: next.schoolName,
                        motto: next.motto,
                        phone: next.phone,
                        email: next.email,
                        address: next.address,
                      }),
                    ];
                    const ok = await call(Promise.all(jobs));
                    if (ok) {
                      const changedKeys = (Object.keys(next) as (keyof SchoolSettingsState)[]).filter(
                        (k) => JSON.stringify(settings[k]) !== JSON.stringify(next[k]),
                      );
                      const diffText =
                        changedKeys.length > 0
                          ? changedKeys
                              .slice(0, 3)
                              .map((k) => `${String(k)}: "${String(settings[k])}" -> "${String(next[k])}"`)
                              .join('; ')
                          : summary;
                      audit('Settings', 'Updated School Settings', `${summary} [${diffText}]`, true);
                      setToastMessage('Settings saved and logged with old -> new values');
                    }
                  },
                );
              }}
              onToast={setToastMessage}
            />
          )}
        </main>
      </div>

      <SchoolSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        students={students}
        staff={staff}
        classes={classes}
        onNavigate={handleNavigate}
      />

      <SchoolNotificationsPopover
        open={notificationsOpen}
        items={alerts}
        onMarkAllRead={() => {
          setReadAlertIds(alerts.map((a) => a.id));
          setToastMessage('All alerts marked as read');
        }}
        onClose={() => setNotificationsOpen(false)}
        onNavigate={handleNavigate}
      />

      <UserProfileDropdown
        open={profileOpen}
        schoolName={settings.schoolName}
        userName={userName}
        userEmail={userEmail}
        activeRole={activeRole}
        activeSessions={activeSessions}
        onEndSession={(sessionId) => {
          void getSupabase()
            .auth.signOut({ scope: 'others' })
            .then(async () => {
              audit('Users & Roles', 'Ended Device Session', `Terminated other sessions (from ${sessionId})`, true);
              await refresh();
              setToastMessage('Ended secondary device sessions');
            })
            .catch((err) => setToastMessage(err instanceof Error ? err.message : 'Failed to end session'));
        }}
        onEndOtherSessions={() => {
          void getSupabase()
            .auth.signOut({ scope: 'others' })
            .then(async () => {
              audit('Users & Roles', 'Ended Other Device Sessions', 'Signed out all secondary devices', true);
              await refresh();
              setToastMessage('Ended all other active devices');
            })
            .catch((err) => setToastMessage(err instanceof Error ? err.message : 'Failed to end sessions'));
        }}
        onMfaVerified={() => {
          void queryClient.invalidateQueries({ queryKey: ['permissions'] });
          void refresh();
        }}
        onClose={() => setProfileOpen(false)}
        onNavigate={handleNavigate}
        onLogout={handleSecureLogout}
      />

      <MobileNavDrawer
        open={drawerOpen}
        activeTab={activeTab}
        schoolName={settings.schoolName}
        userName={userName}
        activeRole={activeRole}
        heldRoles={heldRoles}
        onSwitchRole={handleSwitchRole}
        onClose={() => setDrawerOpen(false)}
        onSelectTab={(tab) => handleNavigate(tab)}
        onLogout={handleSecureLogout}
      />

      <MfaStepUpModal
        pendingAction={mfaPending?.action ?? null}
        onClose={() => setMfaPending(null)}
        onVerify={async (code) => {
          await verifyTotpCode(code);
          await queryClient.invalidateQueries({ queryKey: ['permissions'] });
          const confirm = mfaPending?.confirm;
          const title = mfaPending?.action.title ?? '';
          const perm = mfaPending?.action.permissionKey ?? '';
          setMfaPending(null);
          audit('Users & Roles', 'MFA Step-Up Verified', `Authorized "${title}" (${perm})`, true);
          await confirm?.();
        }}
      />

      <HelpGuideModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-4 sm:bottom-5 inset-x-4 sm:inset-x-auto sm:right-5 z-50 bg-[#0F172A] text-white px-4 py-2.5 rounded-xl text-[13px] font-medium shadow-lg flex items-center justify-center sm:justify-start gap-2"
        >
          <Check className="w-4 h-4 text-[#10B981] shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default AdminPortal;
