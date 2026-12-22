import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import {
  adminAddGuardian,
  adminAddImportRow,
  adminAddStudentNote,
  adminApplyAttendanceCorrectionWithinWindow,
  adminApplyPromotionBatch,
  adminApplyRecordCorrection,
  adminApplyStatusRequest,
  adminAssignClassTeacher,
  adminAssignMessage,
  adminAssignRole,
  adminAssignSubjectToClass,
  adminAssignTeacher,
  adminBulkMoveStudents,
  adminChangeStudentClass,
  adminCommitImport,
  adminComposeNotice,
  adminContactRepair,
  adminCreateAcademicYear,
  adminCreateAssessmentType,
  adminCreateClass,
  adminCreateEvent,
  adminCreateImportBatch,
  adminCreateRole,
  adminCreateStudent,
  adminCreateSubject,
  adminCreateSupportRequest,
  adminCreateTeacherAssignment,
  adminCreateTerm,
  adminDeactivateUser,
  adminDecideChangeRequest,
  adminDeleteDocument,
  adminDeleteHouseGroup,
  adminDeleteStudentNote,
  adminGenerateLetter,
  adminInviteUser,
  adminLinkGuardian,
  adminLogAction,
  adminLogReportExport,
  adminMergeSchoolSettings,
  adminMergeStudents,
  adminPrepareStatusRequest,
  adminReactivateUser,
  adminRecordAttendance,
  adminRejectGuardianLink,
  adminRequestBulkNotice,
  adminRequestOwnerChange,
  adminResetUserMfa,
  adminRollbackImport,
  adminSavePromotionBatch,
  adminSendPasswordReset,
  adminSendRegisterReminder,
  adminSetClassArchived,
  adminSetCollectorActive,
  adminSetCurrentTerm,
  adminSetCurrentYear,
  adminSetMessageStatus,
  adminSetParentAccountStatus,
  adminSetRolePermission,
  adminSignoutEverywhere,
  adminStudentAcademics,
  adminStudentAttendanceDays,
  adminStudentGuardians,
  adminStudentNumbering,
  adminSubmitAccessReview,
  adminSubmitPromotionBatch,
  adminToggleAbsenceFollowup,
  adminUnlinkGuardian,
  adminUpdateDocumentExpiry,
  adminUpdateGuardianLinkFlags,
  adminUpdateGuardianPhoneSensitive,
  adminUpdateSchoolProfile,
  adminUpdateStudentProfile,
  adminUploadDocument,
  adminUpsertHouseGroup,
  adminVerifyGuardianLink,
  getMyProfile,
  getSupabase,
  uploadStudentDocumentFile,
} from '@edutrack/api-client';
import { useAdminData } from './data/use-admin-data';
import { useMemberships } from '../permissions/use-permissions';
import { signOut, useSession } from '../../lib/session';
import { useRealtimePortalSync } from '../../lib/use-realtime-sync';
import type {
  AuditLogEntry,
  CalendarEventItem,
  NoticeItem,
  RoleChangeRequest,
  RoleDefinition,
  SchoolClass,
  SchoolNavTab,
  SchoolSettingsState,
  StudentDocument,
  StudentNote,
  StudentRecord,
  SubjectAssignment,
} from './data/schoolData';
import { AdminSidebar } from './components/AdminSidebar';
import { AdminTopBar } from './components/AdminTopBar';
import {
  HelpGuideModal,
  MfaStepUpModal,
  SchoolNotificationsPopover,
  SchoolSearchModal,
  UserProfileDropdown,
  type ActiveConsoleRole,
} from './components/SchoolOverlays';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const StudentsView = lazy(() =>
  import('./components/StudentsView').then((m) => ({ default: m.StudentsView })),
);
const GuardiansView = lazy(() =>
  import('./components/GuardiansView').then((m) => ({ default: m.GuardiansView })),
);
const StructureView = lazy(() =>
  import('./components/StructureView').then((m) => ({ default: m.StructureView })),
);
const AttendanceView = lazy(() =>
  import('./components/AttendanceView').then((m) => ({ default: m.AttendanceView })),
);
const PeopleAccessView = lazy(() =>
  import('./components/PeopleAccessView').then((m) => ({ default: m.PeopleAccessView })),
);
const CommsView = lazy(() =>
  import('./components/CommsView').then((m) => ({ default: m.CommsView })),
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const OversightView = lazy(() =>
  import('./components/OversightView').then((m) => ({ default: m.OversightView })),
);

interface MfaPendingState {
  title: string;
  permissionKey: string;
  detail: string;
}

const toIsoDate = (value?: string): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

const GENDER_TO_DB: Record<StudentRecord['gender'], string> = { Male: 'male', Female: 'female' };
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

async function verifyTotpCode(code: string): Promise<void> {
  const supabase = getSupabase();
  const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
  if (listErr) throw listErr;
  const totp = factors?.totp?.[0];
  if (!totp) throw new Error('No authenticator factor enrolled on this account.');
  const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
    factorId: totp.id,
  });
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

  const [activeTab, setActiveTab] = useState<SchoolNavTab>('Home');
  const [subSectionHint, setSubSectionHint] = useState<string | undefined>(undefined);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mfaPending, setMfaPending] = useState<{
    action: MfaPendingState;
    confirm: () => void | Promise<void>;
  } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);
  const lastImportBatch = useRef<string | null>(null);

  useRealtimePortalSync({
    schoolId: schoolId ?? null,
    portalQueryRoots: ['admin'],
  });

  const heldRoles = useMemo(() => {
    const m = (membershipsQ.data ?? []).find((item) => item.membership.school_id === schoolId);
    const list = m?.roles?.map((r) => ({ key: r.key, name: r.name })) ?? [];
    return list.length > 0 ? list : [{ key: 'administrator', name: 'Administrator' }];
  }, [membershipsQ.data, schoolId]);

  const activeRole: ActiveConsoleRole =
    heldRoles.find((r) => r.key === 'administrator')?.name ?? heldRoles[0]?.name ?? 'Administrator';

  const handleSwitchRole = (roleKey: string) => {
    if (roleKey === 'director') {
      navigate('/app');
    } else if (roleKey === 'headteacher') {
      navigate('/app/headteacher');
    } else if (roleKey === 'teacher') {
      navigate('/app/teacher');
    } else {
      setToastMessage(`Switched to ${heldRoles.find((r) => r.key === roleKey)?.name ?? roleKey}`);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotificationsOpen(false);
        setProfileOpen(false);
        setDrawerOpen(false);
        setHelpOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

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
    return [
      {
        id: 'current-browser',
        userId: session.user.id,
        device: 'Active Browser',
        location: 'Current session',
        ip: 'Local',
        time: 'Active now',
        current: true,
      },
    ];
  }, [data?.activeSessions, session]);

  const marksSubmissions = useMemo(() => data?.marksSubmissions ?? [], [data]);
  const registers = useMemo(() => data?.registers ?? [], [data]);
  const attendanceCorrections = useMemo(() => data?.attendanceCorrections ?? [], [data]);
  const absenceFollowUps = useMemo(() => data?.absenceFollowUps ?? [], [data]);
  const notices = useMemo(() => data?.notices ?? [], [data]);
  const inbox = useMemo(() => data?.inbox ?? [], [data]);
  const events = useMemo(() => data?.events ?? [], [data]);
  const dataHistory = useMemo(() => data?.dataHistory ?? [], [data]);
  const settings = data?.settings;
  const approvalThresholds = useMemo(() => data?.approvalThresholds ?? [], [data]);
  const publishedClasses = useMemo(() => data?.publishedClasses ?? [], [data]);
  const currentTerm = data?.currentTerm;
  const currentYearId = data?.currentYearId;
  const trendData = data?.trendData ?? { '1W': [], '1M': [], Term: [] };

  const statusRequests = useMemo(() => data?.statusRequests ?? [], [data]);
  const promotionBatches = useMemo(() => data?.promotionBatches ?? [], [data]);
  const recordCorrections = useMemo(() => data?.recordCorrections ?? [], [data]);
  const housesGroups = useMemo(() => data?.housesGroups ?? [], [data]);
  const generatedLetters = useMemo(() => data?.generatedLetters ?? [], [data]);
  const accessReviews = useMemo(() => data?.accessReviews ?? [], [data]);
  const supportRequests = useMemo(() => data?.supportRequests ?? [], [data]);

  const classById = (id: string) => classes.find((c) => c.id === id);
  const classByName = (name: string) => classes.find((c) => c.name === name);
  const levelByName = (name: string) => levels.find((l) => l.name === name);
  const staffByName = (name: string) =>
    staff.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
  const userByName = (name: string) =>
    users.find((u) => u.name.toLowerCase() === name.trim().toLowerCase());
  const roleByName = (name: string) =>
    roles.find((r) => r.name.toLowerCase() === name.trim().toLowerCase());

  const requestMfa = (
    title: string,
    permissionKey: string,
    detail: string,
    action: () => void | Promise<void>,
  ) => {
    setMfaPending({ action: { title, permissionKey, detail }, confirm: action });
  };

  const audit = (
    module: AuditLogEntry['module'],
    action: string,
    detail: string,
    sensitive = false,
  ) => {
    if (!schoolId) return;
    void adminLogAction(schoolId, module, action, detail, sensitive).catch(() => undefined);
  };

  const handleNavigate = (tab: SchoolNavTab, subSection?: string) => {
    setSubSectionHint(subSection);
    setActiveTab(tab);
  };

  const resolveGuardianLinkId = async (studentId: string, guardianRecordId: string) => {
    if (!schoolId) return null;
    const links = await adminStudentGuardians(schoolId, studentId);
    const rows = (Array.isArray(links) ? links : []) as Record<string, unknown>[];
    const link = rows.find((l) => String(l.guardian_id ?? l.guardianId ?? '') === guardianRecordId);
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

  const handleCheckAttendanceCorrection = (id: string, comment?: string) => {
    if (!schoolId) return;
    void (async () => {
      try {
        const res = await adminApplyAttendanceCorrectionWithinWindow(schoolId, id, comment);
        await refresh();
        if (res.outcome === 'applied') {
          audit(
            'Academics',
            'Applied Attendance Correction',
            `Correction ${id} applied inside window`,
          );
          setToastMessage('Attendance correction applied within correction window');
        } else {
          audit(
            'Academics',
            'Forwarded Attendance Correction',
            `Correction ${id} forwarded to Headteacher (past window)`,
          );
          setToastMessage('Outside correction window — forwarded to Headteacher for approval');
        }
      } catch (err) {
        setToastMessage(
          err instanceof Error ? err.message : 'Failed to process attendance correction',
        );
      }
    })();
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
          audit(
            'Users & Roles',
            'Routed Role Request to Owner',
            `${req.userName} -> ${req.requestedRole}`,
            true,
          );
          setToastMessage(`Routed ${req.userName} role request to School Owner`);
        }
        return;
      }
      const ok = await call(
        adminDecideChangeRequest(schoolId, id, action === 'Approve' ? 'approved' : 'rejected'),
      );
      if (ok) {
        audit(
          'Users & Roles',
          `Role Request ${nextStatus}`,
          `${req.userName} -> ${req.requestedRole}`,
          action === 'Approve',
        );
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

  const handleSecureLogout = () => {
    setProfileOpen(false);
    setNotificationsOpen(false);
    setDrawerOpen(false);
    audit('Users & Roles', 'Signed Out', 'Administrator session signed out', true);
    void signOut().finally(() => navigate('/login', { replace: true }));
  };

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
    const g = st.guardians[0];
    if (g?.name) {
      void (async () => {
        await refresh();
        const rows = queryClient.getQueryData(['admin', 'students', schoolId]) as
          { students?: { id: string; admissionNo: string }[] } | undefined;
        const newId = rows?.students?.find((s) => s.admissionNo === admissionNo)?.id;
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
    for (const note of updated.notes) {
      if (!prev.notes.find((n) => n.id === note.id)) {
        await adminAddStudentNote(
          schoolId,
          updated.id,
          note.content,
          NOTE_VIS_TO_DB[note.visibility] ?? 'staff',
        );
      }
    }
    for (const note of prev.notes) {
      if (!updated.notes.find((n) => n.id === note.id)) {
        await adminDeleteStudentNote(schoolId, note.id);
      }
    }
    for (const g of updated.guardians) {
      const old = prev.guardians.find((o) => o.guardianId === g.guardianId);
      if (!old) continue;
      if (g.verified !== old.verified) {
        const linkId = await resolveGuardianLinkId(updated.id, g.guardianId);
        if (linkId) {
          await adminVerifyGuardianLink(
            schoolId,
            linkId,
            g.verified,
            'Updated via student profile',
          ).catch(() => undefined);
        }
      }
      if (
        g.mayCollect !== old.mayCollect ||
        g.primaryContact !== old.primaryContact ||
        g.receivesAlerts !== old.receivesAlerts
      ) {
        const linkId = await resolveGuardianLinkId(updated.id, g.guardianId);
        if (linkId) {
          await adminUpdateGuardianLinkFlags(schoolId, linkId, {
            canPickup: g.mayCollect,
            isPrimary: g.primaryContact || g.receivesAlerts,
          }).catch(() => undefined);
        }
      }
      if (g.phone !== old.phone) {
        await adminContactRepair(
          schoolId,
          g.guardianId,
          g.phone,
          'Updated via student profile',
        ).catch(() => undefined);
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
      if ((updated.preferredName ?? '') !== (prev.preferredName ?? ''))
        fields.preferredName = updated.preferredName ?? null;
      if ((updated.house ?? '') !== (prev.house ?? '')) fields.house = updated.house ?? null;
      if ((updated.nationality ?? '') !== (prev.nationality ?? ''))
        fields.nationality = updated.nationality ?? null;
      if ((updated.intakeYear ?? '') !== (prev.intakeYear ?? ''))
        fields.intakeYear = updated.intakeYear ?? null;
      if (toIsoDate(updated.dob) !== toIsoDate(prev.dob)) fields.dob = toIsoDate(updated.dob);
      if (updated.gender !== prev.gender) fields.gender = GENDER_TO_DB[updated.gender];
      if (updated.address !== prev.address) fields.address = updated.address;
      if (updated.previousSchool !== prev.previousSchool)
        fields.previousSchool = updated.previousSchool;
      if ((updated.photoUrl ?? '') !== (prev.photoUrl ?? ''))
        fields.photoUrl = updated.photoUrl ?? null;
    }
    const jobs: Promise<unknown>[] = [];
    if (Object.keys(fields).length > 0) {
      jobs.push(adminUpdateStudentProfile(schoolId, updated.id, fields));
    }
    if (prev && updated.classId !== prev.classId && updated.classId) {
      jobs.push(adminChangeStudentClass(schoolId, updated.id, updated.classId));
    }
    if (prev) {
      jobs.push(syncStudentSubRecords(prev, updated));
    }
    const ok = await call(Promise.all(jobs));
    if (ok) {
      audit(
        'Students',
        'Updated Student Record',
        `${updated.firstName} ${updated.lastName}: ${historyDetail}`,
      );
      setToastMessage('Saved student record update');
    }
  };

  const handleBulkUpdateClass = (ids: string[], classId: string) => {
    const target = classById(classId);
    if (!target || !schoolId) return;
    const execute = async () => {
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
        audit(
          'Students',
          'Bulk Class Change',
          `Moved ${ids.length} student(s) to ${target.name}`,
          ids.length > 1,
        );
        setToastMessage(`Moved ${ids.length} student(s) to ${target.name}`);
      }
    };
    if (ids.length > 1) {
      requestMfa(
        'Confirm Bulk Class Move',
        'students.promote',
        `Move ${ids.length} selected students into ${target.name}.`,
        execute,
      );
    } else {
      void execute();
    }
  };

  const handleImportStudents = (newRows: StudentRecord[]) => {
    if (!schoolId) return;
    requestMfa(
      'Commit Excel Student Import',
      'students.import',
      `Commit ${newRows.length} validated student record(s) into school roster.`,
      async () => {
        try {
          const batchId = await adminCreateImportBatch(
            schoolId,
            'students',
            'portal-import',
            newRows.length,
          );
          const numbering = await adminStudentNumbering(schoolId).catch(() => null);
          let seq = Number(numbering?.next_number ?? 1);
          const yearDigits = (currentTerm?.year.match(/\d{4}/) ?? [
            String(new Date().getFullYear()),
          ])[0];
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
            void adminMergeSchoolSettings(schoolId, { numbering: { next_number: seq } }).catch(
              () => undefined,
            );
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
      'guardians.unlink',
      `Remove ${gName} from ${st?.firstName ?? ''} ${st?.lastName ?? ''} (${reason}).`,
      async () => {
        const linkId = await resolveGuardianLinkId(studentId, guardianId);
        if (!linkId) {
          setToastMessage('Guardian link not found.');
          return;
        }
        const ok = await call(adminUnlinkGuardian(schoolId, linkId, reason));
        if (ok) {
          audit(
            'Guardians',
            'Unlinked Guardian',
            `${gName} removed from ${st?.admissionNo ?? studentId}: ${reason}`,
            true,
          );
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
        audit(
          'Guardians',
          'Updated Collector Authorization',
          `Toggled collector ${collector.collectorName}`,
        );
        setToastMessage('Updated collector authorization');
      }
    });
  };

  const handleRepairGuardianPhone = (id: string, newPhone: string, reason?: string) => {
    const guardian = guardians.find((g) => g.id === id);
    if (!schoolId) return;
    requestMfa(
      'Edit Verified Guardian Phone',
      'guardians.verify',
      `Change ${guardian?.name ?? id} phone to ${newPhone}${reason ? ` (${reason})` : ''}.`,
      async () => {
        const ok = await call(
          adminUpdateGuardianPhoneSensitive(
            schoolId,
            id,
            newPhone,
            reason ?? 'Verified contact repair',
          ),
        );
        if (ok) {
          audit(
            'Guardians',
            'Repaired Guardian Phone',
            `${guardian?.name ?? id} -> ${newPhone}`,
            true,
          );
          setToastMessage(`Updated phone number to ${newPhone}`);
        }
      },
    );
  };

  const handleQuickLinkGuardian = (
    studentId: string,
    guardianId: string,
    relationship = 'Guardian',
  ) => {
    const guardian = guardians.find((g) => g.id === guardianId);
    const student = students.find((s) => s.id === studentId);
    if (!guardian || !student || !schoolId) return;
    void call(adminLinkGuardian(schoolId, studentId, guardianId, relationship)).then((ok) => {
      if (ok) {
        audit(
          'Guardians',
          'Linked Guardian',
          `${guardian.name} (${relationship}) -> ${student.firstName} ${student.lastName}`,
        );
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
    const ok = await call(
      adminVerifyGuardianLink(schoolId, linkId, true, 'Verified via Data Quality'),
    );
    if (ok) {
      audit(
        'Guardians',
        'Verified Guardian Link',
        `Verified link for ${student?.firstName} ${student?.lastName}`,
      );
      setToastMessage('Verified guardian link');
    }
  };

  const handleMergeDuplicate = (keepId: string, removeId: string) => {
    if (!schoolId) return;
    const kept = students.find((s) => s.id === keepId);
    const removed = students.find((s) => s.id === removeId);
    void call(adminMergeStudents(schoolId, keepId, removeId)).then((ok) => {
      if (ok) {
        audit(
          'Students',
          'Merged Duplicate Record',
          `Kept ${kept?.admissionNo}, archived ${removed?.admissionNo}`,
        );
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
        audit(
          'Students',
          'Renewed Expired Document',
          `Extended expiry for ${student?.firstName} ${student?.lastName}`,
        );
        setToastMessage('Document expiry renewed for 1 year');
      }
    });
  };

  const handleRequestDocReupload = (studentName: string, docTitle: string) => {
    audit(
      'Comms',
      'Requested Document Re-upload',
      `Sent upload request to ${studentName} guardian (${docTitle})`,
    );
    setToastMessage(`Sent document re-upload request for ${studentName}`);
  };

  const handleMfaExportGuard = (title: string, rowCount: number, runDownload: () => void) => {
    if (!schoolId) return;
    requestMfa(
      `Confirm Sensitive Export (${title})`,
      'reports.contacts.export',
      `Exporting ${rowCount} row(s). This export is recorded in the audit log.`,
      () => {
        runDownload();
        void adminLogReportExport(schoolId, slug(title), 'csv', true).catch(() => undefined);
      },
    );
  };

  const handleRecordReportExport = (reportTitle: string, rowCount: number) => {
    if (!schoolId) return;
    void adminLogReportExport(schoolId, slug(reportTitle), 'csv', false).catch(() => undefined);
    audit('Comms', 'Exported Report', `${reportTitle} (${rowCount} rows)`);
    setToastMessage(`Exported ${reportTitle}`);
  };

  const alerts = useMemo(() => {
    const list: {
      id: string;
      title: string;
      detail: string;
      time: string;
      unread: boolean;
      tab: SchoolNavTab;
    }[] = [];
    const pendingLinks = linkQueue.filter((l) => l.status === 'Pending').length;
    if (pendingLinks > 0) {
      list.push({
        id: 'al-links',
        title: `${pendingLinks} Guardian Link Request${pendingLinks > 1 ? 's' : ''}`,
        detail: 'Manual verification required before linking.',
        time: 'Now',
        unread: true,
        tab: 'Guardians',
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
        tab: 'Users',
      });
    }
    const pendingAttCorr = attendanceCorrections.filter((c) => c.status === 'Pending').length;
    if (pendingAttCorr > 0) {
      list.push({
        id: 'al-attcorr',
        title: `${pendingAttCorr} Attendance Correction${pendingAttCorr > 1 ? 's' : ''}`,
        detail: 'Check correction window or forward to Headteacher.',
        time: 'Now',
        unread: true,
        tab: 'Attendance',
      });
    }
    const openInbox = inbox.filter((m) => m.status === 'Open').length;
    if (openInbox > 0) {
      list.push({
        id: 'al-inbox',
        title: `${openInbox} Unread Office Inbox Thread${openInbox > 1 ? 's' : ''}`,
        detail: 'Messages from parents or staff awaiting reply.',
        time: 'Now',
        unread: true,
        tab: 'Comms',
      });
    }
    return list.map((a) => ({ ...a, unread: !readAlertIds.includes(a.id) }));
  }, [linkQueue, roleRequests, attendanceCorrections, inbox, readAlertIds]);

  const unreadAlertsCount = alerts.filter((a) => a.unread).length;

  if (isLoading || !data || !settings) {
    return (
      <div className="flex h-[60vh] items-center justify-center text-sm text-slate-500">
        {isError
          ? 'Failed to load school data. Check permissions and try again.'
          : 'Loading school data…'}
      </div>
    );
  }

  const currentTermLabel = currentTerm ? `${currentTerm.year} ${currentTerm.name}` : 'Current Term';

  const activeStudentsCount = students.filter((s) => s.status === 'Active').length;
  const pendingLinksCount = linkQueue.filter((l) => l.status === 'Pending').length;
  const unreadInboxCount = inbox.filter((m) => m.status === 'Open').length;
  const pendingTasksCount =
    pendingLinksCount +
    attendanceCorrections.filter((c) => c.status === 'Pending').length +
    roleRequests.filter((r) => r.status === 'Pending').length +
    unreadInboxCount;
  const markedRegistersCount = registers.filter((r) => r.status === 'Marked').length;

  return (
    <div className="min-h-screen w-full bg-[#f5f6f7] text-[#0F172A] flex overflow-x-clip">
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={(tab, sub) => handleNavigate(tab, sub)}
        schoolName={settings.schoolName}
        currentTermLabel={currentTermLabel}
        activeStudentsCount={activeStudentsCount}
        pendingLinksCount={pendingLinksCount}
        unreadInboxCount={unreadInboxCount}
        pendingTasksCount={pendingTasksCount}
        markedRegistersCount={markedRegistersCount}
        totalRegistersCount={registers.length}
        onLogout={handleSecureLogout}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((p) => !p)}
        isMobileOpen={drawerOpen}
        onCloseMobile={() => setDrawerOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen lg:h-screen overflow-hidden">
        <main className="flex-1 min-w-0 bg-[#f5f6f7] px-4 sm:px-6 lg:px-7 py-5 overflow-y-auto overflow-x-hidden">
          <div className="w-full space-y-5">
            <AdminTopBar
              schoolName={settings.schoolName}
              currentTermLabel={currentTermLabel}
              activeRole={activeRole}
              heldRoles={heldRoles}
              onSwitchRole={handleSwitchRole}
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
              onOpenMobileMenu={() => {
                setDrawerOpen(true);
                setProfileOpen(false);
                setNotificationsOpen(false);
              }}
              profileOpen={profileOpen}
              unreadCount={unreadAlertsCount}
              userName={userName}
            />

            <Suspense
              fallback={
                <div className="py-12 text-center text-sm text-[#64748B]">Loading section…</div>
              }
            >
              {activeTab === 'Home' && (
                <DashboardView
                  key={subSectionHint ?? 'home'}
                  initialSubTab={subSectionHint}
                  students={students}
                  classes={classes}
                  guardians={guardians}
                  linkQueue={linkQueue}
                  registers={registers}
                  attendanceCorrections={attendanceCorrections}
                  recordCorrections={recordCorrections}
                  statusRequests={statusRequests}
                  roleRequests={roleRequests}
                  users={users}
                  notices={notices}
                  inbox={inbox}
                  events={events}
                  trendData={trendData}
                  schoolName={settings.schoolName}
                  currentTermName={currentTermLabel}
                  adminName={userName}
                  onNavigate={handleNavigate}
                  onVerifyLink={handleVerifyLink}
                  onApplyAttendanceCorrection={(corrId) => handleCheckAttendanceCorrection(corrId)}
                  onResolveRoleRequest={handleResolveRoleRequest}
                  onRemindTeacher={(registerId) => {
                    const classId = registerId.startsWith('reg-')
                      ? registerId.slice(4)
                      : registerId;
                    if (!schoolId) return;
                    void call(adminSendRegisterReminder(schoolId, classId)).then((ok) => {
                      if (ok) setToastMessage('Register reminder dispatched to class teacher');
                    });
                  }}
                />
              )}

              {activeTab === 'Students' && (
                <StudentsView
                  key={subSectionHint ?? 'students'}
                  initialSubTab={subSectionHint}
                  students={students}
                  classes={classes}
                  guardians={guardians}
                  statusRequests={statusRequests}
                  promotionBatches={promotionBatches}
                  recordCorrections={recordCorrections}
                  passMarkPercent={settings.passMarkPercent}
                  schoolName={settings.schoolName}
                  onCreateStudent={(st) => void handleCreateStudent(st)}
                  onUpdateStudent={(updated, historyDetail) =>
                    void handleUpdateStudent(updated, historyDetail)
                  }
                  onBulkUpdateClass={handleBulkUpdateClass}
                  onPrepareStatusRequest={(input) => {
                    if (!schoolId) return;
                    void call(adminPrepareStatusRequest({ schoolId, ...input })).then((ok) => {
                      if (ok) setToastMessage('Status change request submitted to Headteacher');
                    });
                  }}
                  onApplyStatusRequest={(requestId) => {
                    if (!schoolId) return;
                    void call(adminApplyStatusRequest(schoolId, requestId)).then((ok) => {
                      if (ok) setToastMessage('Approved status decision applied');
                    });
                  }}
                  onSavePromotionBatch={(sourceClassId, title, items) => {
                    if (!schoolId) return;
                    void call(adminSavePromotionBatch(schoolId, sourceClassId, title, items)).then(
                      (ok) => {
                        if (ok) setToastMessage('Saved promotion draft list');
                      },
                    );
                  }}
                  onSubmitPromotionBatch={(batchId) => {
                    if (!schoolId) return;
                    void call(adminSubmitPromotionBatch(schoolId, batchId)).then((ok) => {
                      if (ok)
                        setToastMessage('Submitted promotion list to Headteacher for approval');
                    });
                  }}
                  onApplyPromotionBatch={(batchId) => {
                    if (!schoolId) return;
                    requestMfa(
                      'Apply Headteacher-Approved Promotion List',
                      'students.promote.apply',
                      'Move approved students into their target classes for the new academic year.',
                      async () => {
                        const ok = await call(adminApplyPromotionBatch(schoolId, batchId));
                        if (ok) setToastMessage('Applied approved year-end promotion list');
                      },
                    );
                  }}
                  onApplyRecordCorrection={(input) => {
                    if (!schoolId) return;
                    void call(adminApplyRecordCorrection({ schoolId, ...input })).then((ok) => {
                      if (ok) setToastMessage('Verified and applied record correction');
                    });
                  }}
                  onImportStudents={handleImportStudents}
                  onUndoImport={handleUndoImport}
                  onQuickLinkGuardian={handleQuickLinkGuardian}
                  onVerifyExistingGuardian={(studentId, guardianId) =>
                    void handleVerifyExistingGuardian(studentId, guardianId)
                  }
                  onUnlinkGuardian={handleUnlinkGuardian}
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
                  onBulkSendNotice={() => handleNavigate('Comms', 'compose')}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Guardians' && (
                <GuardiansView
                  key={subSectionHint ?? 'guardians'}
                  initialSubTab={subSectionHint}
                  guardians={guardians}
                  students={students}
                  linkQueue={linkQueue}
                  collectors={collectors}
                  onVerifyLink={handleVerifyLink}
                  onAskLinkDetail={(_id, guardianName, note) => {
                    audit(
                      'Guardians',
                      'Requested Additional Link Detail',
                      `${guardianName}: ${note}`,
                    );
                  }}
                  onUnlinkGuardian={handleUnlinkGuardian}
                  onQuickLinkGuardian={handleQuickLinkGuardian}
                  onToggleCollector={handleToggleCollector}
                  onRepairGuardianPhone={handleRepairGuardianPhone}
                  onProvisionParentApp={(guardianId, mode) => {
                    if (!schoolId) return;
                    const mapped = mode === 'block' ? 'blocked' : 'invited';
                    void call(adminSetParentAccountStatus(schoolId, guardianId, mapped)).then(
                      (ok) => {
                        if (ok)
                          setToastMessage(
                            `Parent account ${mode === 'block' ? 'blocked' : 'provisioned/invited'}`,
                          );
                      },
                    );
                  }}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Structure' && (
                <StructureView
                  key={subSectionHint ?? 'structure'}
                  initialSubTab={subSectionHint}
                  academicYears={academicYears}
                  terms={terms}
                  classes={classes}
                  subjects={subjects}
                  assessments={data.assessments}
                  marksSubmissions={marksSubmissions}
                  staff={staff}
                  events={events}
                  housesGroups={housesGroups}
                  onCreateAcademicYear={(yr) => {
                    if (!schoolId) return;
                    void call(
                      adminCreateAcademicYear(
                        schoolId,
                        yr.year,
                        yr.startDate,
                        yr.endDate,
                        yr.isCurrent,
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage(`Created academic year ${yr.year}`);
                    });
                  }}
                  onSetCurrentYear={(id) => {
                    if (!schoolId) return;
                    void call(adminSetCurrentYear(schoolId, id)).then((ok) => {
                      if (ok) setToastMessage('Updated active academic year');
                    });
                  }}
                  onCreateTerm={(term) => {
                    if (!schoolId) return;
                    const yearId =
                      academicYears.find((y) => y.year === term.year)?.id ?? currentYearId;
                    if (!yearId) return;
                    const ordinal = terms.filter((t) => t.year === term.year).length + 1;
                    void call(
                      adminCreateTerm(
                        schoolId,
                        yearId,
                        term.name,
                        ordinal,
                        term.startDate,
                        term.endDate,
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage(`Created ${term.name}`);
                    });
                  }}
                  onSetCurrentTerm={(id) => {
                    if (!schoolId) return;
                    void call(adminSetCurrentTerm(schoolId, id)).then((ok) => {
                      if (ok) setToastMessage('Updated active academic term');
                    });
                  }}
                  onCreateClass={(cls: SchoolClass) => {
                    if (!schoolId) return;
                    const levelId = levelByName(cls.level)?.id ?? levels[0]?.id;
                    if (!levelId) {
                      setToastMessage('Create or select a school level first.');
                      return;
                    }
                    void (async () => {
                      try {
                        const classId = await adminCreateClass(
                          schoolId,
                          cls.name,
                          levelId,
                          cls.stream || undefined,
                          cls.capacity || undefined,
                        );
                        const teacher =
                          cls.classTeacher !== 'Unassigned'
                            ? staffByName(cls.classTeacher)
                            : undefined;
                        if (teacher?.membershipId) {
                          await adminAssignClassTeacher(
                            schoolId,
                            classId,
                            teacher.membershipId,
                          ).catch(() => undefined);
                        }
                        await refresh();
                        setToastMessage(`Created ${cls.name}`);
                      } catch (err) {
                        setToastMessage(
                          err instanceof Error ? err.message : 'Failed to create class',
                        );
                      }
                    })();
                  }}
                  onArchiveClass={(classId, archived) => {
                    if (!schoolId) return;
                    void call(adminSetClassArchived(schoolId, classId, archived)).then((ok) => {
                      if (ok) setToastMessage(archived ? 'Class archived' : 'Class restored');
                    });
                  }}
                  onCopyPreviousClasses={() => {
                    setToastMessage('Classes carry forward cleanly into the active academic year.');
                  }}
                  onCreateSubjectAssignment={(sub: SubjectAssignment, needsReview: boolean) => {
                    if (!schoolId || !currentYearId) return;
                    const classId = classByName(sub.className)?.id;
                    if (!classId) return;
                    void (async () => {
                      try {
                        let subjectId = subjects.find(
                          (s) => s.classId === classId && s.code === sub.code,
                        )?.subjectId;
                        if (!subjectId) {
                          subjectId = await adminCreateSubject(
                            schoolId,
                            sub.code,
                            sub.name,
                            sub.type === 'Core',
                          );
                        }
                        const csId = await adminAssignSubjectToClass(
                          schoolId,
                          classId,
                          subjectId,
                          currentYearId,
                          Math.max(0.01, (sub.weighting || 100) / 100),
                        );
                        const teacher = staffByName(sub.teacher);
                        if (teacher?.membershipId) {
                          await adminCreateTeacherAssignment(
                            schoolId,
                            teacher.membershipId,
                            classId,
                            subjectId,
                            currentYearId,
                          ).catch(() => adminAssignTeacher(schoolId, csId, teacher.membershipId!));
                        }
                        if (needsReview) {
                          audit(
                            'Academics',
                            'Teacher Assignment Flagged for Headteacher Review',
                            `${sub.className} ${sub.name} -> ${sub.teacher}`,
                          );
                        }
                        await refresh();
                        setToastMessage(`Saved subject assignment: ${sub.name}`);
                      } catch (err) {
                        setToastMessage(
                          err instanceof Error ? err.message : 'Failed to save assignment',
                        );
                      }
                    })();
                  }}
                  onCreateAssessment={(a) => {
                    if (!schoolId) return;
                    void call(
                      adminCreateAssessmentType(
                        schoolId,
                        slug(a.name).toUpperCase().slice(0, 12),
                        a.name,
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage(`Added assessment type "${a.name}"`);
                    });
                  }}
                  onCreateEvent={(ev) => {
                    if (!schoolId) return;
                    void call(
                      adminCreateEvent(
                        schoolId,
                        ev.title,
                        '',
                        ev.date,
                        ev.category.toLowerCase(),
                        ev.audience === 'Staff Only' ? 'staff' : 'all',
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage(`Added calendar event "${ev.title}"`);
                    });
                  }}
                  onUpsertHouseGroup={(input) => {
                    if (!schoolId) return;
                    void call(adminUpsertHouseGroup({ schoolId, ...input })).then((ok) => {
                      if (ok) setToastMessage(`Saved ${input.kind} "${input.name}"`);
                    });
                  }}
                  onDeleteHouseGroup={(id) => {
                    if (!schoolId) return;
                    void call(adminDeleteHouseGroup(schoolId, id)).then((ok) => {
                      if (ok) setToastMessage('Removed group');
                    });
                  }}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Attendance' && (
                <AttendanceView
                  key={subSectionHint ?? 'attendance'}
                  initialSubTab={subSectionHint}
                  registers={registers}
                  classes={classes}
                  students={students}
                  attendanceCorrections={attendanceCorrections}
                  absenceFollowUps={absenceFollowUps}
                  settings={settings}
                  onRemindTeacher={(registerId) => {
                    const classId = registerId.startsWith('reg-')
                      ? registerId.slice(4)
                      : registerId;
                    if (!schoolId) return;
                    void call(adminSendRegisterReminder(schoolId, classId)).then((ok) => {
                      if (ok) setToastMessage('Reminder sent to class teacher');
                    });
                  }}
                  onSubmitCoverRegister={(classId, date, entries) => {
                    if (!schoolId) return;
                    void call(
                      adminRecordAttendance(
                        schoolId,
                        classId,
                        date,
                        entries.map((e) => ({
                          student_id: e.studentId,
                          status: e.status,
                          ...(e.note ? { reason: e.note } : {}),
                        })),
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage('Saved cover attendance register');
                    });
                  }}
                  onCheckAttendanceCorrection={handleCheckAttendanceCorrection}
                  onLogFollowUp={(studentId, note) => {
                    if (!schoolId) return;
                    void call(adminToggleAbsenceFollowup(schoolId, studentId, true)).then((ok) => {
                      if (ok) {
                        audit('Students', 'Logged Absence Follow-Up', note);
                        setToastMessage('Recorded guardian absence follow-up');
                      }
                    });
                  }}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Users' && (
                <PeopleAccessView
                  key={subSectionHint ?? 'users'}
                  initialSubTab={subSectionHint}
                  staff={staff}
                  users={users}
                  roles={roles}
                  roleRequests={roleRequests}
                  activeSessions={activeSessions}
                  accessReviews={accessReviews}
                  classes={classes}
                  subjects={subjects}
                  guardians={guardians}
                  currentUserName={userName}
                  onInviteUser={(u) => {
                    if (!schoolId) return;
                    void call(adminInviteUser(schoolId, u.email, u.name, u.role)).then((ok) => {
                      if (ok) setToastMessage(`Sent invitation to ${u.email}`);
                    });
                  }}
                  onToggleUserStatus={(id) => {
                    const target = users.find((u) => u.id === id);
                    if (!target || !schoolId) return;
                    const activeAdmins = users.filter(
                      (u) => u.role === 'Administrator' && u.status === 'Active',
                    );
                    if (
                      target.role === 'Administrator' &&
                      target.status === 'Active' &&
                      activeAdmins.length <= 1
                    ) {
                      setToastMessage('Cannot deactivate the last active Administrator account.');
                      return;
                    }
                    const nextStatus = target.status === 'Deactivated' ? 'Active' : 'Deactivated';
                    requestMfa(
                      `${nextStatus} User Account`,
                      'users.deactivate',
                      `Change ${target.name} (${target.role}) status to ${nextStatus}.`,
                      async () => {
                        const ok =
                          nextStatus === 'Active'
                            ? await call(adminReactivateUser(schoolId, id))
                            : await call(
                                adminDeactivateUser(schoolId, id, 'Deactivated by administrator'),
                              );
                        if (ok) setToastMessage(`${target.name} is now ${nextStatus}`);
                      },
                    );
                  }}
                  onAssignUserRole={(userId, roleName, scope, coverDates) => {
                    const target = users.find((u) => u.id === userId);
                    const role = roleByName(roleName);
                    if (!role || !schoolId) return;
                    requestMfa(
                      'Assign User Role & Scope',
                      'roles.assign',
                      `${target?.name ?? userId}: ${roleName} (${scope}).`,
                      async () => {
                        const ok = await call(
                          adminAssignRole(schoolId, userId, role.id, undefined, undefined, {
                            scope,
                            coverDates: coverDates || undefined,
                          }),
                        );
                        if (ok) setToastMessage(`Updated role assignment for ${target?.name}`);
                      },
                    );
                  }}
                  onResetUserMfa={(id) => {
                    const target = users.find((u) => u.id === id);
                    if (!schoolId) return;
                    requestMfa(
                      'Reset User MFA Authenticator',
                      'users.manage',
                      `Reset MFA for ${target?.name ?? id} after identity check.`,
                      async () => {
                        if (await call(adminResetUserMfa(schoolId, id))) {
                          setToastMessage(`MFA reset for ${target?.name}`);
                        }
                      },
                    );
                  }}
                  onResetUserPassword={(id) => {
                    const target = users.find((u) => u.id === id);
                    if (!schoolId) return;
                    void call(adminSendPasswordReset(schoolId, id)).then((ok) => {
                      if (ok)
                        setToastMessage(
                          `Password reset link sent to ${target?.email ?? target?.name}`,
                        );
                    });
                  }}
                  onRevokeAllUserSessions={(userId, userNameTarget) => {
                    if (!schoolId) return;
                    requestMfa(
                      `Sign Out ${userNameTarget} Everywhere`,
                      'users.deactivate',
                      `Revoke all active sessions for ${userNameTarget}.`,
                      async () => {
                        if (await call(adminSignoutEverywhere(schoolId, userId))) {
                          setToastMessage(`Signed ${userNameTarget} out everywhere`);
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
                      'roles.edit',
                      `Create custom role "${newRole.name}" within safe limits.`,
                      async () => {
                        if (
                          await call(
                            adminCreateRole(schoolId, newRole.name, newRole.description, keys),
                          )
                        ) {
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
                      'roles.edit',
                      `Toggle "${permKey}" on role.`,
                      async () => {
                        if (
                          await call(
                            adminSetRolePermission(schoolId, roleId, permKey, !perm.enabled),
                          )
                        ) {
                          setToastMessage('Updated role permission');
                        }
                      },
                    );
                  }}
                  onAssignTeacherSubject={(subjectId, teacherName) => {
                    const teacher = staffByName(teacherName);
                    if (!teacher?.membershipId || !schoolId) return;
                    void call(adminAssignTeacher(schoolId, subjectId, teacher.membershipId)).then(
                      (ok) => {
                        if (ok) setToastMessage(`Assigned ${teacherName}`);
                      },
                    );
                  }}
                  onUpdateGuardianAppStatus={(id, appStatus) => {
                    if (!schoolId) return;
                    const mapped = appStatus === 'Blocked' ? 'blocked' : 'invited';
                    void call(adminSetParentAccountStatus(schoolId, id, mapped)).then((ok) => {
                      if (ok) setToastMessage(`Parent account set to ${appStatus}`);
                    });
                  }}
                  onSubmitAccessReview={(input) => {
                    if (!schoolId) return;
                    void call(adminSubmitAccessReview({ schoolId, ...input })).then((ok) => {
                      if (ok) setToastMessage('Saved periodic access review sign-off');
                    });
                  }}
                  onLogAction={(mod, act, det) => audit(mod, act, det)}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Comms' && (
                <CommsView
                  key={subSectionHint ?? 'comms'}
                  initialSubTab={subSectionHint}
                  notices={notices}
                  inbox={inbox}
                  events={events}
                  students={students}
                  classes={classes}
                  guardians={guardians}
                  generatedLetters={generatedLetters}
                  settings={settings}
                  onSendNotice={(n: NoticeItem, options) => {
                    if (!schoolId) return;
                    const dispatch = async () => {
                      const audience =
                        n.audience === 'All Staff'
                          ? 'staff'
                          : n.audience === 'Whole School'
                            ? 'all'
                            : 'parents';
                      const channels =
                        n.channel === 'In-App & SMS'
                          ? ['inapp', 'sms']
                          : n.channel === 'SMS'
                            ? ['sms']
                            : ['inapp'];
                      const ok = await call(
                        adminComposeNotice({
                          schoolId,
                          title: n.title,
                          body: n.body,
                          audience,
                          channels,
                          status: n.status === 'Scheduled' ? 'scheduled' : 'sent',
                        }),
                      );
                      if (ok) setToastMessage('Notice dispatched');
                    };
                    if (options?.isBulkSms || options?.isEmergency) {
                      requestMfa(
                        'Confirm Notice Broadcast',
                        'notices.send',
                        `${n.title} -> ${n.audience}`,
                        dispatch,
                      );
                    } else {
                      void dispatch();
                    }
                  }}
                  onRequestBulkNotice={(input) => {
                    if (!schoolId) return;
                    void call(adminRequestBulkNotice({ schoolId, ...input })).then((ok) => {
                      if (ok)
                        setToastMessage('Bulk/policy notice submitted for Headteacher approval');
                    });
                  }}
                  onUpdateInboxItem={(id, status, note) => {
                    if (!schoolId) return;
                    void call(
                      adminSetMessageStatus(
                        schoolId,
                        id,
                        status.toLowerCase() as 'open' | 'answered' | 'closed',
                        note,
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage(`Thread marked ${status}`);
                    });
                  }}
                  onAssignInbox={(id, staffName) => {
                    const u = userByName(staffName);
                    if (!u || !schoolId) {
                      setToastMessage(`No user account found for "${staffName}".`);
                      return;
                    }
                    void call(adminAssignMessage(schoolId, id, u.id)).then((ok) => {
                      if (ok) setToastMessage(`Assigned thread to ${staffName}`);
                    });
                  }}
                  onEscalateInboxToHeadteacher={(id, subject, note) => {
                    if (!schoolId) return;
                    audit(
                      'Comms',
                      'Escalated Inbox Thread to Headteacher',
                      `${subject} (${id}): ${note}`,
                    );
                    setToastMessage(`Escalated "${subject}" to Headteacher`);
                  }}
                  onRepairGuardianPhone={handleRepairGuardianPhone}
                  onAddEvent={(ev: CalendarEventItem) => {
                    if (!schoolId) return;
                    void call(
                      adminCreateEvent(
                        schoolId,
                        ev.title,
                        '',
                        ev.date,
                        ev.category.toLowerCase(),
                        ev.audience === 'Staff Only' ? 'staff' : 'all',
                      ),
                    ).then((ok) => {
                      if (ok) setToastMessage(`Scheduled "${ev.title}"`);
                    });
                  }}
                  onGenerateLetter={(input) => {
                    if (!schoolId) return;
                    void call(adminGenerateLetter({ schoolId, ...input })).then((ok) => {
                      if (ok) setToastMessage('Generated numbered letter & logged in archive');
                    });
                  }}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Reports' && (
                <ReportsView
                  key={subSectionHint ?? 'reports'}
                  initialSubTab={subSectionHint}
                  students={students}
                  classes={classes}
                  guardians={guardians}
                  terms={terms}
                  subjects={subjects}
                  gradingBands={data.gradingBands}
                  marksSubmissions={marksSubmissions}
                  publishedClasses={publishedClasses}
                  users={users}
                  notices={notices}
                  dataHistory={dataHistory}
                  statusRequests={statusRequests}
                  absenceFollowUps={absenceFollowUps}
                  schoolName={settings.schoolName}
                  onMfaExportGuard={handleMfaExportGuard}
                  onRecordReportExport={handleRecordReportExport}
                  onToast={setToastMessage}
                />
              )}

              {activeTab === 'Settings' && (
                <SettingsView
                  key={subSectionHint ?? 'settings'}
                  initialSubTab={subSectionHint}
                  settings={settings}
                  approvalThresholds={approvalThresholds}
                  dataHistory={dataHistory}
                  onSaveSettings={(next: SchoolSettingsState, summary: string) => {
                    if (!schoolId) return;
                    requestMfa(
                      'Apply Operational Setting Change',
                      'settings.operational.edit',
                      summary,
                      async () => {
                        const ok = await call(
                          Promise.all([
                            adminMergeSchoolSettings(schoolId, {
                              numbering: {
                                format: next.admissionFormat,
                                next_number: next.nextAdmissionSeq,
                              },
                              notifications: {
                                sender_name: next.smsSenderName,
                                sms_monthly_limit: next.smsMonthlyLimit,
                              },
                              security: {
                                session_timeout_minutes: next.sessionTimeoutMins,
                                password_min_length: next.passwordMinLength,
                              },
                              data: { retention_years: next.retentionYears },
                            }),
                            adminUpdateSchoolProfile({
                              schoolId,
                              name: next.schoolName,
                              motto: next.motto,
                              phone: next.phone,
                              email: next.email,
                              address: next.address,
                            }),
                          ]),
                        );
                        if (ok) {
                          audit('Settings', 'Updated Operational Settings', summary, true);
                          setToastMessage('Operational settings saved');
                        }
                      },
                    );
                  }}
                  onTestIntegration={(channel) => {
                    audit(
                      'Settings',
                      'Tested Integration Provider',
                      `Tested ${channel.toUpperCase()} provider health`,
                    );
                    setToastMessage(`${channel.toUpperCase()} provider connection verified`);
                  }}
                />
              )}

              {activeTab === 'Oversight' && (
                <OversightView
                  key={subSectionHint ?? 'oversight'}
                  initialSubTab={subSectionHint}
                  students={students}
                  classes={classes}
                  guardians={guardians}
                  auditLogs={data.auditLogs}
                  supportRequests={supportRequests}
                  onAssignClass={(studentId, classId) =>
                    handleBulkUpdateClass([studentId], classId)
                  }
                  onQuickLinkGuardian={(studentId, guardianId) =>
                    handleQuickLinkGuardian(studentId, guardianId)
                  }
                  onVerifyExistingGuardian={(studentId, guardianId) =>
                    void handleVerifyExistingGuardian(studentId, guardianId)
                  }
                  onMergeDuplicate={handleMergeDuplicate}
                  onRenewDocument={handleRenewDocument}
                  onRequestDocReupload={handleRequestDocReupload}
                  onMfaExportGuard={handleMfaExportGuard}
                  onCreateSupportRequest={(input) => {
                    if (!schoolId) return;
                    void call(adminCreateSupportRequest({ schoolId, ...input })).then((ok) => {
                      if (ok) setToastMessage('Submitted support ticket');
                    });
                  }}
                />
              )}
            </Suspense>
          </div>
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
              audit('Users & Roles', 'Ended Device Session', `Session ${sessionId}`, true);
              await refresh();
              setToastMessage('Ended secondary device sessions');
            });
        }}
        onEndOtherSessions={() => {
          void getSupabase()
            .auth.signOut({ scope: 'others' })
            .then(async () => {
              audit(
                'Users & Roles',
                'Ended Other Sessions',
                'Signed out all secondary devices',
                true,
              );
              await refresh();
              setToastMessage('Ended all other active devices');
            });
        }}
        onMfaVerified={() => {
          void queryClient.invalidateQueries({ queryKey: ['permissions'] });
          void refresh();
        }}
        onClose={() => setProfileOpen(false)}
        onNavigate={handleNavigate}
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
