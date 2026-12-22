import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  teacherAddBehaviourNote,
  teacherAddParentMeeting,
  teacherClassReviewSheet,
  teacherRecordAttendance,
  teacherRecordPeriodAttendance,
  teacherRequestAttendanceCorrection,
  teacherRequestMarkCorrection,
  teacherSaveClassRemark,
  teacherSaveMarks,
  teacherSaveSubjectRemark,
  teacherSubmitMarkSheet,
  type AttendanceStatus,
  type MarkStatus,
  type TeacherMarkCellInput,
} from '@edutrack/api-client';
import { signOut, useSession } from '../../lib/session';
import { useActiveSchool } from '../../lib/active-school';
import { useMemberships } from '../permissions/use-permissions';
import type {
  AssessmentDef,
  BehaviourNote,
  ClassAssignment,
  CorrectionRequest,
  DailyRegister,
  GradingBand,
  MarkCode,
  MarksSet,
  MessageTemplate,
  ParentMeetingLog,
  ReportRemarkEntry,
  SchoolEventItem,
  SchoolNotice,
  StaffMessage,
  StaffRecipient,
  Student,
  StudentAlert,
  StudentMarkEntry,
  SubjectCompleteness,
  TeacherProfile,
  TeacherTask,
} from './types/teacher';
import {
  useInvalidateTeacher,
  useTeacherAttendance,
  useTeacherBehaviourAndMeetings,
  useTeacherClassOverview,
  useTeacherComms,
  useTeacherMarksGrid,
  useTeacherPerformance,
  useTeacherResources,
  useTeacherRoster,
  useTeacherSelfService,
  useTeacherWorkspace,
} from './data/use-teacher-data';
import {
  pushMarksSnapshot,
  redoMarksSnapshot,
  undoMarksSnapshot,
  formatAppError,
  type MarksHistoryState,
} from './utils/portalLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useRealtimePortalSync } from '../../lib/use-realtime-sync';
import { AccessRestrictedCard, InlineAlertBanner } from './components/StateFeedback';
import { SidebarNav, type NavPageKey } from './components/SidebarNav';
import { TopBar } from './components/TopBar';
import { TeacherDashboard } from './components/TeacherDashboard';
import { MyTasksView } from './components/MyTasksView';
import { ClassListView } from './components/ClassListView';
import { MarksEntryGrid } from './components/MarksEntryGrid';
import { AssessmentView, MySubmissionsView } from './components/MarksMetaViews';
import { ReturnedMarksView } from './components/ReturnedMarksView';
import { CorrectionRequestsView } from './components/CorrectionRequestsView';
import { DailyRegisterView } from './components/DailyRegisterView';
import { AttendanceCalendarView, PeriodRegisterView } from './components/AttendanceExtendedViews';
import { ClassOverviewView } from './components/ClassOverviewView';
import { ClassReviewView } from './components/ClassReviewView';
import { ReportRemarksView } from './components/ReportRemarksView';
import { BehaviourNotesView } from './components/BehaviourNotesView';
import { ParentMeetingsView, StudentAlertsView } from './components/ClassAlertsAndMeetingsView';
import { MessagesView } from './components/MessagesView';
import { PerformanceView } from './components/PerformanceView';
import { ResourcesView } from './components/ResourcesView';
import { AccountView } from './components/AccountView';
import { StudentProfileModal } from './components/StudentProfileModal';
import { ReportCardPreviewModal } from './components/ReportCardPreviewModal';
import { PdfExportModal } from './components/PdfExportModal';

const DRAFT_STORAGE_PREFIX = 'edutrack:teacher:marks-draft:';

function mapMarkToCode(score: number | null, status: MarkStatus): MarkCode {
  if (status === 'absent_approved' || status === 'absent_unapproved') return 'AB';
  if (status === 'not_assessed') return 'EX';
  if (status === 'entered' && score !== null && !Number.isNaN(score)) return score;
  return undefined;
}

function codeToCellInput(
  assessmentId: string,
  studentId: string,
  value: MarkCode,
): TeacherMarkCellInput {
  if (value === undefined) {
    return { assessment_id: assessmentId, student_id: studentId, score: null, clear: true };
  }
  if (value === 'AB') {
    return {
      assessment_id: assessmentId,
      student_id: studentId,
      score: null,
      status: 'absent_unapproved',
    };
  }
  if (value === 'EX') {
    return {
      assessment_id: assessmentId,
      student_id: studentId,
      score: null,
      status: 'not_assessed',
    };
  }
  return {
    assessment_id: assessmentId,
    student_id: studentId,
    score: value,
    status: 'entered',
  };
}

export default function TeacherPortal() {
  const navigate = useNavigate();
  const { session } = useSession();
  const schoolId = useActiveSchool((s) => s.schoolId);
  const currentUserId = session?.user?.id ?? null;

  const membershipsQ = useMemberships();
  const heldPortalRoles = useMemo(() => {
    const m = (membershipsQ.data ?? []).find((item) => item.membership.school_id === schoolId);
    return (m?.roles ?? []).map((r) => ({ key: r.key, name: r.name }));
  }, [membershipsQ.data, schoolId]);

  const invalidateTeacher = useInvalidateTeacher();
  const workspaceQuery = useTeacherWorkspace();
  const workspace = workspaceQuery.data ?? null;

  useRealtimePortalSync({
    schoolId,
    portalQueryRoots: ['teacher'],
  });

  const [currentPage, setCurrentPage] = useState<NavPageKey>('dashboard');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [roleScopeOverride, setRoleScopeOverride] = useState<boolean | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [reportCardStudent, setReportCardStudent] = useState<Student | null>(null);
  const [composeStudent, setComposeStudent] = useState<Student | null>(null);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);

  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [savingMarks, setSavingMarks] = useState(false);
  const [submittingMarks, setSubmittingMarks] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);

  const [marksHistory, setMarksHistory] = useState<MarksHistoryState>({
    past: [],
    present: [],
    future: [],
  });
  const [dirtyCells, setDirtyCells] = useState<Record<string, boolean>>({});
  const [subjectRemarksDraft, setSubjectRemarksDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const notify = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const raiseError = (err: unknown, fallback: string) => {
    const msg = formatAppError(err, fallback);
    setGlobalError(msg);
    notify(msg, 'error');
    return msg;
  };

  // Map workspace data safely
  const assignments: ClassAssignment[] = useMemo(() => {
    if (!workspace) return [];
    const byId = new Map(workspace.sheets.map((s) => [s.classSubjectId, s]));
    return workspace.assignments.map((a) => {
      const sheet = a.classSubjectId ? byId.get(a.classSubjectId) : undefined;
      const nextDue = workspace.assessmentsDue.find(
        (d) => d.classSubjectId === a.classSubjectId && d.dueDate,
      );
      return {
        id: a.id,
        classId: a.classId,
        className: a.className,
        levelName: a.levelName,
        stream: a.stream,
        classSubjectId: a.classSubjectId ?? '',
        subjectId: a.subjectId,
        subjectCode: a.subjectCode,
        subjectName: a.subjectName,
        isClassTeacher: a.isClassTeacher,
        studentCount: a.studentCount,
        periodRegisterRequired: workspace.school.attendanceSettings.periodAttendanceEnabled,
        nextMarksDeadline: nextDue?.dueDate ?? null,
        marksStatus:
          sheet?.status ?? (a.sheetStatus as ClassAssignment['marksStatus']) ?? 'not_started',
      };
    });
  }, [workspace]);

  const currentAssignment: ClassAssignment | null = useMemo(() => {
    if (assignments.length === 0) return null;
    if (selectedAssignmentId) {
      const match = assignments.find(
        (a) => a.id === selectedAssignmentId || a.classSubjectId === selectedAssignmentId,
      );
      if (match) return match;
    }
    return assignments[0] ?? null;
  }, [assignments, selectedAssignmentId]);

  const selectedClassId =
    currentAssignment?.classId ?? workspace?.classesSummary[0]?.classId ?? null;
  const selectedClassSubjectId = currentAssignment?.classSubjectId || null;
  const termId = workspace?.school.termId ?? null;

  const hasClassTeacherRole = useMemo(() => {
    if (!workspace) return false;
    return (
      workspace.assignments.some((a) => a.isClassTeacher) ||
      workspace.classesSummary.some((c) => c.isClassTeacher)
    );
  }, [workspace]);

  const isClassTeacherRoleActive =
    hasClassTeacherRole && (roleScopeOverride === null ? true : roleScopeOverride);

  const isCurrentClassFormTeacher =
    isClassTeacherRoleActive &&
    !!workspace?.classesSummary.find((c) => c.classId === selectedClassId && c.isClassTeacher);

  const resourcesModuleEnabled = workspace?.school.permissionsFlags.resourcesModuleEnabled ?? false;

  // Contextual Queries (lazy by active assignment / role scope)
  const rosterQuery = useTeacherRoster(selectedClassId);
  const marksGridQuery = useTeacherMarksGrid(selectedClassSubjectId, termId);
  const attendanceQuery = useTeacherAttendance(selectedClassId, attendanceDate, termId);
  const classOverviewQuery = useTeacherClassOverview(
    selectedClassId,
    termId,
    isClassTeacherRoleActive,
  );
  const performanceQuery = useTeacherPerformance(selectedClassSubjectId, termId);
  const behaviourQuery = useTeacherBehaviourAndMeetings(selectedClassId, isClassTeacherRoleActive);
  const commsQuery = useTeacherComms();
  const selfServiceQuery = useTeacherSelfService();
  const resourcesQuery = useTeacherResources(selectedClassSubjectId, resourcesModuleEnabled);

  const teacherProfile: TeacherProfile = useMemo(() => {
    const p = workspace?.profile;
    const s = workspace?.school;
    const fullName = p?.fullName || session?.user?.email?.split('@')[0] || 'Teacher';
    return {
      id: p?.userId ?? currentUserId ?? '',
      staffId: p?.employeeNo ?? '',
      name: fullName,
      title: p?.jobTitle ? `${fullName} · ${p.jobTitle}` : fullName,
      email: p?.email ?? session?.user?.email ?? '',
      phone: '',
      photoUrl: null,
      department: p?.department ?? 'Academic Staff',
      mfaEnabled: p?.mfaEnabled ?? false,
      schoolName: s?.name ?? 'School Workspace',
      schoolAddress: s?.address ?? null,
      currentTerm: s?.currentTerm ?? '',
      academicYear: s?.academicYear ?? '',
    };
  }, [workspace, session, currentUserId]);

  const students: Student[] = useMemo(() => {
    const raw = rosterQuery.data?.students ?? [];
    const clsName = currentAssignment?.className ?? workspace?.classesSummary[0]?.className ?? '';
    return raw.map((st) => ({
      id: st.id,
      admissionNo: st.admissionNo,
      firstName: st.firstName,
      middleName: st.middleName,
      lastName: st.lastName,
      preferredName: st.preferredName,
      gender: st.gender,
      photoUrl: st.photoPath,
      classId: selectedClassId ?? '',
      className: clsName,
      birthday: st.dob,
      status: st.status,
      guardians: (st.guardians ?? []).map((g) => ({
        id: g.id,
        name: g.fullName,
        relation: g.relationship,
        phone: g.phone,
        isPrimary: g.isPrimary,
        isVerified: true,
      })),
    }));
  }, [rosterQuery.data, currentAssignment, workspace, selectedClassId]);

  const assessments: AssessmentDef[] = useMemo(() => {
    const grid = marksGridQuery.data;
    if (!grid) return [];
    const todayIso = new Date().toISOString().slice(0, 10);
    return grid.assessments.map((a) => ({
      id: a.id,
      code: a.typeCode,
      name: a.name,
      typeName: a.typeName,
      maxScore: a.maxScore,
      weightPct: a.weight,
      dueDate: a.dueDate,
      status: grid.termLocked ? 'locked' : a.dueDate && a.dueDate < todayIso ? 'overdue' : 'open',
    }));
  }, [marksGridQuery.data]);

  const gradingBands: GradingBand[] = marksGridQuery.data?.gradingBands ?? [];

  const activeMarksSet: MarksSet | null = useMemo(() => {
    const sheet = marksGridQuery.data?.sheet;
    if (!sheet || !currentAssignment) return null;
    const summarySheet = workspace?.sheets.find((s) => s.id === sheet.id);
    return {
      id: sheet.id,
      classId: currentAssignment.classId,
      className: currentAssignment.className,
      classSubjectId: currentAssignment.classSubjectId,
      subjectName: currentAssignment.subjectName,
      termId: marksGridQuery.data?.termId ?? termId ?? '',
      status: sheet.status,
      submittedBy: sheet.submittedBy,
      submittedAt: sheet.submittedAt,
      classReviewedAt: sheet.classReviewedAt,
      classReviewComment: sheet.classReviewComment,
      reviewedAt: sheet.reviewedAt,
      reviewComment: sheet.reviewComment,
      updatedAt: sheet.updatedAt,
      enteredCount: summarySheet?.enteredCount ?? marksGridQuery.data?.marks.length ?? 0,
      totalExpected: summarySheet?.totalExpected ?? students.length * assessments.length,
    };
  }, [
    marksGridQuery.data,
    currentAssignment,
    workspace,
    termId,
    students.length,
    assessments.length,
  ]);

  // Synchronize server marks grid -> local editable snapshot (+ restore offline draft if present)
  useEffect(() => {
    const grid = marksGridQuery.data;
    if (!grid) {
      setMarksHistory({ past: [], present: [], future: [] });
      setDirtyCells({});
      return;
    }

    const remarksByStudent = new Map(
      (grid.subjectRemarks ?? []).map((r) => [r.studentId, r.remark]),
    );
    const marksByStudent = new Map<string, typeof grid.marks>();
    grid.marks.forEach((m) => {
      const list = marksByStudent.get(m.studentId) ?? [];
      list.push(m);
      marksByStudent.set(m.studentId, list);
    });

    const baseEntries: StudentMarkEntry[] = grid.students.map((st) => {
      const scores: Record<string, MarkCode> = {};
      const markIds: Record<string, string> = {};
      const statuses: Record<string, MarkStatus> = {};
      const reasons: Record<string, string | null> = {};

      (marksByStudent.get(st.id) ?? []).forEach((m) => {
        scores[m.assessmentId] = mapMarkToCode(m.score, m.status);
        markIds[m.assessmentId] = m.id;
        statuses[m.assessmentId] = m.status;
        reasons[m.assessmentId] = m.reason;
      });

      const prevNum =
        st.prevTermScoreDisplay !== null && st.prevTermScoreDisplay !== ''
          ? Number(st.prevTermScoreDisplay)
          : null;

      return {
        studentId: st.id,
        scores,
        markIds,
        statuses,
        reasons,
        lastTermTotal: prevNum !== null && !Number.isNaN(prevNum) ? prevNum : null,
        subjectRemark: subjectRemarksDraft[st.id] ?? remarksByStudent.get(st.id) ?? '',
      };
    });

    if (typeof window !== 'undefined' && selectedClassSubjectId) {
      const rawDraft = window.localStorage.getItem(
        `${DRAFT_STORAGE_PREFIX}${selectedClassSubjectId}`,
      );
      if (rawDraft && grid.canEdit) {
        try {
          const parsed = JSON.parse(rawDraft) as Record<string, MarkCode>;
          const merged = baseEntries.map((entry) => {
            const nextScores = { ...entry.scores };
            let modified = false;
            Object.entries(parsed).forEach(([cellKey, val]) => {
              const [sid, aid] = cellKey.split('::');
              if (sid === entry.studentId && aid) {
                nextScores[aid] = val;
                modified = true;
              }
            });
            return modified ? { ...entry, scores: nextScores } : entry;
          });
          setMarksHistory({ past: [], present: merged, future: [] });
          const nextDirty: Record<string, boolean> = {};
          Object.keys(parsed).forEach((k) => {
            nextDirty[k] = true;
          });
          setDirtyCells(nextDirty);
          return;
        } catch {
          // Ignore corrupt local draft
        }
      }
    }

    setMarksHistory({ past: [], present: baseEntries, future: [] });
    setDirtyCells({});
  }, [marksGridQuery.data, selectedClassSubjectId]);

  const marksEntries = marksHistory.present;

  const handleUpdateMark = (studentId: string, assessmentId: string, value: MarkCode) => {
    const next = marksEntries.map((entry) =>
      entry.studentId === studentId
        ? { ...entry, scores: { ...entry.scores, [assessmentId]: value } }
        : entry,
    );
    setMarksHistory((prev) => pushMarksSnapshot(prev, next));
    const cellKey = `${studentId}::${assessmentId}`;
    setDirtyCells((prev) => {
      const updated = { ...prev, [cellKey]: true };
      if (typeof window !== 'undefined' && selectedClassSubjectId) {
        const draftMap: Record<string, MarkCode> = {};
        next.forEach((e) => {
          Object.entries(e.scores).forEach(([aid, val]) => {
            const k = `${e.studentId}::${aid}`;
            if (updated[k]) draftMap[k] = val;
          });
        });
        window.localStorage.setItem(
          `${DRAFT_STORAGE_PREFIX}${selectedClassSubjectId}`,
          JSON.stringify(draftMap),
        );
      }
      return updated;
    });
  };

  const handleBulkUpdateAssessment = (
    assessmentId: string,
    rows: Array<{ studentId: string; value: MarkCode }>,
  ) => {
    const byStudent = new Map(rows.map((r) => [r.studentId, r.value]));
    const next = marksEntries.map((entry) =>
      byStudent.has(entry.studentId)
        ? { ...entry, scores: { ...entry.scores, [assessmentId]: byStudent.get(entry.studentId) } }
        : entry,
    );
    setMarksHistory((prev) => pushMarksSnapshot(prev, next));
    setDirtyCells((prev) => {
      const updated = { ...prev };
      rows.forEach((r) => {
        updated[`${r.studentId}::${assessmentId}`] = true;
      });
      return updated;
    });
  };

  const handleSaveMarksDraft = async () => {
    if (!activeMarksSet) return;
    setGlobalError(null);
    const cells: TeacherMarkCellInput[] = [];
    marksEntries.forEach((entry) => {
      assessments.forEach((a) => {
        if (dirtyCells[`${entry.studentId}::${a.id}`]) {
          cells.push(codeToCellInput(a.id, entry.studentId, entry.scores[a.id]));
        }
      });
    });

    if (cells.length === 0) {
      notify('All mark changes are already saved.');
      return;
    }

    setSavingMarks(true);
    try {
      const res = await teacherSaveMarks(activeMarksSet.id, cells, activeMarksSet.updatedAt);
      if (typeof window !== 'undefined' && selectedClassSubjectId) {
        window.localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${selectedClassSubjectId}`);
      }
      setDirtyCells({});
      setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      await invalidateTeacher();
      notify(`Saved ${res.savedCount} mark cell(s) to server.`);
    } catch (err) {
      raiseError(err, 'Could not save marks draft.');
      throw err;
    } finally {
      setSavingMarks(false);
    }
  };

  const handleSubmitMarksSet = async () => {
    if (!activeMarksSet) return;
    setGlobalError(null);
    setSubmittingMarks(true);
    try {
      // Save any pending dirty cells first
      const dirtyList: TeacherMarkCellInput[] = [];
      marksEntries.forEach((entry) => {
        assessments.forEach((a) => {
          if (dirtyCells[`${entry.studentId}::${a.id}`]) {
            dirtyList.push(codeToCellInput(a.id, entry.studentId, entry.scores[a.id]));
          }
        });
      });
      if (dirtyList.length > 0) {
        await teacherSaveMarks(activeMarksSet.id, dirtyList, activeMarksSet.updatedAt);
        if (typeof window !== 'undefined' && selectedClassSubjectId) {
          window.localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${selectedClassSubjectId}`);
        }
        setDirtyCells({});
      }
      await teacherSubmitMarkSheet(activeMarksSet.id);
      await invalidateTeacher();
      notify('Mark sheet submitted for approval.');
    } catch (err) {
      raiseError(err, 'Could not submit mark sheet.');
      throw err;
    } finally {
      setSubmittingMarks(false);
    }
  };

  const handleSaveSubjectRemark = async (studentId: string, remark: string) => {
    if (!schoolId || !selectedClassSubjectId || !termId) return;
    setGlobalError(null);
    try {
      await teacherSaveSubjectRemark({
        schoolId,
        classSubjectId: selectedClassSubjectId,
        termId,
        studentId,
        remark,
      });
      await invalidateTeacher();
      notify('Subject remark saved.');
    } catch (err) {
      raiseError(err, 'Could not save subject remark.');
    }
  };

  // Map Attendance Feed
  const dailyRegister: DailyRegister | null = useMemo(() => {
    const raw = attendanceQuery.data as
      | {
          classId?: string;
          date?: string;
          canEditDate?: boolean;
          correctionWindowDays?: number;
          rows?: Array<{
            studentId: string;
            attendanceId: string | null;
            status: AttendanceStatus | null;
            reason: string | null;
          }>;
          weeklySummary?: DailyRegister['weeklySummary'];
        }
      | undefined;
    if (!raw || !raw.classId) return null;
    const entryMap: DailyRegister['entries'] = {};
    (raw.rows ?? []).forEach((e) => {
      if (!e.status && !e.attendanceId) return;
      entryMap[e.studentId] = {
        studentId: e.studentId,
        attendanceId: e.attendanceId,
        status: e.status ?? 'present',
        reason: e.reason,
      };
    });
    return {
      classId: raw.classId,
      date: raw.date ?? attendanceDate,
      canEditDate: raw.canEditDate ?? false,
      correctionWindowDays: raw.correctionWindowDays ?? 2,
      entries: entryMap,
      weeklySummary: raw.weeklySummary ?? [],
    };
  }, [attendanceQuery.data, attendanceDate]);

  // Map Class Overview / Review / Remarks
  const classOverviewData = (classOverviewQuery.data ?? {}) as {
    subjects?: SubjectCompleteness[];
    students?: Array<{
      studentId: string;
      fullName: string;
      admissionNo: string;
      termAverageDisplay: string | null;
      subjectsCounted: number;
      classRank: number | null;
      classTeacherRemark: string;
      conductRating: string;
      attitudeRating: string;
      interestNote: string;
      attendanceComment: string;
      promotionRecommendation: string;
      remarkComplete: boolean;
    }>;
  };

  const remarksByStudent: Record<string, ReportRemarkEntry> = useMemo(() => {
    const out: Record<string, ReportRemarkEntry> = {};
    (classOverviewData.students ?? []).forEach((st) => {
      out[st.studentId] = {
        studentId: st.studentId,
        fullName: st.fullName,
        admissionNo: st.admissionNo,
        termAverageDisplay: st.termAverageDisplay,
        subjectsCounted: st.subjectsCounted,
        classRank: st.classRank,
        conductRating: st.conductRating ?? 'Good',
        attitudeRating: st.attitudeRating ?? 'Commendable',
        interestComment: st.interestNote ?? '',
        attendanceComment: st.attendanceComment ?? '',
        formTeacherRemark: st.classTeacherRemark ?? '',
        promotionRecommendation: st.promotionRecommendation ?? 'Promoted',
        isComplete: Boolean(st.classTeacherRemark && st.classTeacherRemark.trim().length > 0),
      };
    });
    return out;
  }, [classOverviewData.students]);

  const remarksReadyCount = useMemo(
    () => Object.values(remarksByStudent).filter((r) => r.isComplete).length,
    [remarksByStudent],
  );

  // Behaviour & Meetings
  const behaviourData = (behaviourQuery.data ?? {}) as {
    notes?: BehaviourNote[];
    meetings?: ParentMeetingLog[];
  };

  // Comms
  const commsData = (commsQuery.data ?? {}) as {
    inbox?: StaffMessage[];
    staffRecipients?: StaffRecipient[];
    templates?: MessageTemplate[];
  };

  // Map Tasks dynamically from real DB workspace data
  const tasks: TeacherTask[] = useMemo(() => {
    if (!workspace) return [];
    const list: TeacherTask[] = [];
    workspace.sheets
      .filter((s) => s.status === 'returned')
      .forEach((s) => {
        list.push({
          id: `returned-${s.id}`,
          title: `Revise returned marks: ${s.className} · ${s.subjectName}`,
          subtitle: s.reviewComment || 'Returned by reviewer for correction.',
          deadline: 'Action required',
          overdue: true,
          targetPage: 'returned_marks',
          classSubjectId: s.classSubjectId,
        });
      });

    workspace.assessmentsDue
      .filter((d) => d.sheetStatus !== 'approved')
      .forEach((d) => {
        list.push({
          id: `due-${d.id}`,
          title: `${d.className} · ${d.subjectName}: ${d.name}`,
          subtitle: `Complete & submit mark sheet (currently ${d.sheetStatus}).`,
          deadline: d.dueDate
            ? d.overdue
              ? `Overdue (${d.dueDate})`
              : `Due ${d.dueDate}`
            : 'No due date set',
          overdue: d.overdue,
          targetPage: 'marks_grid',
          classSubjectId: d.classSubjectId,
        });
      });

    workspace.classesSummary
      .filter((c) => c.isClassTeacher && !c.registerMarkedToday && c.studentCount > 0)
      .forEach((c) => {
        list.push({
          id: `reg-${c.classId}`,
          title: `Take daily attendance for ${c.className}`,
          subtitle: `${c.studentCount} active students pending register mark today.`,
          deadline: 'Today',
          overdue: false,
          targetPage: 'daily_register',
        });
      });

    return list;
  }, [workspace]);

  const marksSets: MarksSet[] = useMemo(() => {
    if (!workspace) return [];
    return workspace.sheets.map((s) => ({
      id: s.id,
      classId: s.classId,
      className: s.className,
      classSubjectId: s.classSubjectId,
      subjectName: s.subjectName,
      termId: s.termId,
      status: s.status,
      submittedBy: s.submittedBy,
      submittedAt: s.submittedAt,
      classReviewedAt: s.classReviewedAt,
      classReviewComment: s.classReviewComment,
      reviewedAt: s.reviewedAt,
      reviewComment: s.reviewComment,
      updatedAt: s.updatedAt,
      enteredCount: s.enteredCount,
      totalExpected: s.totalExpected,
    }));
  }, [workspace]);

  const returnedSets = useMemo(() => marksSets.filter((s) => s.status === 'returned'), [marksSets]);

  const alerts: StudentAlert[] = useMemo(
    () =>
      (workspace?.alerts ?? []).map((a, idx) => ({
        id: `${a.type}-${a.studentId}-${idx}`,
        studentId: a.studentId,
        studentName: a.studentName,
        className: a.className,
        type: a.type,
        detail: a.detail,
      })),
    [workspace],
  );

  const corrections: CorrectionRequest[] = useMemo(
    () =>
      (workspace?.corrections.marks ?? []).map((c) => ({
        id: c.id,
        markId: c.markId,
        studentName: c.studentName,
        className: c.className,
        subjectName: c.subjectName,
        assessmentName: c.assessmentName,
        oldScore: c.oldScore,
        oldStatus: c.oldStatus,
        newScore: c.newScore,
        newStatus: c.newStatus,
        reason: c.reason,
        evidencePath: c.evidencePath,
        status: c.status,
        createdAt: c.createdAt,
        decidedAt: c.decidedAt,
      })),
    [workspace],
  );

  const notices: SchoolNotice[] = workspace?.notices ?? [];
  const events: SchoolEventItem[] = workspace?.events ?? [];

  const dailyAttendanceRate: number | null = useMemo(() => {
    const cls = workspace?.classesSummary.find((c) => c.classId === selectedClassId);
    if (!cls || cls.studentCount === 0 || !cls.registerMarkedToday) return null;
    return Math.round(((cls.presentToday + cls.lateToday) / cls.studentCount) * 100);
  }, [workspace, selectedClassId]);

  const handleLogout = async () => {
    await signOut().finally(() => {
      navigate('/login', { replace: true });
    });
  };

  if (workspaceQuery.isLoading) {
    return (
      <div className="teacher-portal min-h-screen bg-[#f5f6f7] p-6">
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-36 rounded-[22px] bg-white animate-pulse shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (workspaceQuery.isError || !workspace || !schoolId) {
    return (
      <div className="teacher-portal min-h-screen bg-[#f5f6f7] flex items-center justify-center p-6">
        <AccessRestrictedCard
          title="Unable to load Teacher Portal"
          reason={formatAppError(
            workspaceQuery.error,
            'Verify your school membership and network connection.',
          )}
          onReturnDashboard={() => void workspaceQuery.refetch()}
          secondaryActionLabel="Sign Out"
          onSecondaryAction={() => void handleLogout()}
        />
      </div>
    );
  }

  const classNameLabel = currentAssignment?.className ?? 'No Class Assigned';

  const isMarksSection = [
    'marks_grid',
    'assessment_view',
    'submissions',
    'returned_marks',
    'corrections',
  ].includes(currentPage);

  const isAttendanceSection = ['daily_register', 'period_register', 'attendance_history'].includes(
    currentPage,
  );

  const isMyClassSection = [
    'class_overview',
    'class_review',
    'report_remarks',
    'report_cards',
    'behaviour_notes',
    'parent_meetings',
    'student_alerts',
  ].includes(currentPage);

  return (
    <ErrorBoundary>
      <div className="teacher-portal min-h-screen w-full overflow-x-hidden bg-white text-neutral-950 flex">
        <SidebarNav
          currentPage={currentPage}
          onNavigate={setCurrentPage}
          isClassTeacher={isCurrentClassFormTeacher}
          resourcesEnabled={resourcesModuleEnabled}
          returnedMarksCount={returnedSets.length}
          pendingTasksCount={tasks.length}
          unreadMessagesCount={workspace.unreadMessagesCount}
          alertsCount={alerts.length}
          assignments={assignments}
          currentAssignment={currentAssignment}
          onSelectAssignment={(asg) => {
            setSelectedAssignmentId(asg.id);
            setDirtyCells({});
          }}
          dailyAttendanceRate={dailyAttendanceRate}
          remarksReadyCount={remarksReadyCount}
          totalStudentsCount={students.length}
          onLogout={handleLogout}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((p) => !p)}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col min-h-screen lg:h-screen overflow-hidden">
          <main className="flex-1 min-w-0 bg-[#f5f6f7] px-4 sm:px-5 lg:px-6 py-4 overflow-y-auto overflow-x-hidden">
            <div className="w-full space-y-4">
              <TopBar
                teacher={teacherProfile}
                students={students}
                onSelectStudent={(st) => setSelectedStudent(st)}
                hasClassTeacherRole={hasClassTeacherRole}
                isClassTeacherRoleActive={isClassTeacherRoleActive}
                onToggleRoleMode={() =>
                  setRoleScopeOverride((prev) => !(prev === null ? true : prev))
                }
                heldPortalRoles={heldPortalRoles}
                onSwitchPortalRole={(roleKey) => {
                  if (roleKey === 'director') navigate('/app');
                  else if (roleKey === 'headteacher') navigate('/app/headteacher');
                  else if (roleKey === 'administrator') navigate('/app/admin');
                }}
                onOpenNotifications={() => setCurrentPage('noticeboard')}
                onOpenHelp={() => setCurrentPage('help_guides')}
                onOpenProfile={() => setCurrentPage('account_profile')}
                onOpenSecurity={() => setCurrentPage('account_security')}
                onLogout={handleLogout}
                onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
                unreadCount={workspace.unreadNotificationsCount}
              />

              {!isOnline && (
                <InlineAlertBanner
                  tone="offline"
                  title="You are currently offline"
                  message="Draft mark edits made now are stored safely on this device and can be saved once reconnected."
                />
              )}

              {globalError && (
                <InlineAlertBanner
                  tone="error"
                  message={globalError}
                  onDismiss={() => setGlobalError(null)}
                />
              )}

              {toast && (
                <div
                  role={toast.tone === 'error' ? 'alert' : 'status'}
                  className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-full shadow-xl text-[13px] font-medium flex items-center gap-2.5 teacher-dropdown-transition ${
                    toast.tone === 'error' ? 'bg-rose-600 text-white' : 'bg-neutral-950 text-white'
                  }`}
                >
                  <span>{toast.text}</span>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    aria-label="Dismiss notification"
                    className="opacity-75 hover:opacity-100 cursor-pointer text-xs leading-none"
                  >
                    ✕
                  </button>
                </div>
              )}

              {(rosterQuery.isError ||
                marksGridQuery.isError ||
                attendanceQuery.isError ||
                commsQuery.isError ||
                performanceQuery.isError ||
                resourcesQuery.isError ||
                selfServiceQuery.isError) && (
                <InlineAlertBanner
                  tone="warning"
                  title="Some portal data could not refresh"
                  message={formatAppError(
                    rosterQuery.error ??
                      marksGridQuery.error ??
                      attendanceQuery.error ??
                      commsQuery.error ??
                      performanceQuery.error ??
                      resourcesQuery.error ??
                      selfServiceQuery.error,
                    'Check your school permissions and connection.',
                  )}
                  onRetry={() => void invalidateTeacher()}
                />
              )}

              {isMarksSection && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h1 className="text-[24px] sm:text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-none">
                    Marks &amp; Assessments
                  </h1>
                  <div className="flex items-center gap-1.5 flex-wrap text-[12.5px] font-medium">
                    {[
                      { key: 'marks_grid', label: 'Marks Grid' },
                      { key: 'assessment_view', label: 'Assessment View' },
                      { key: 'submissions', label: 'My Submissions' },
                      {
                        key: 'returned_marks',
                        label:
                          returnedSets.length > 0
                            ? `Returned (${returnedSets.length})`
                            : 'Returned Marks',
                      },
                      { key: 'corrections', label: 'Corrections' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setCurrentPage(tab.key as NavPageKey)}
                        className={`px-4 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                          currentPage === tab.key
                            ? 'bg-black text-white font-semibold'
                            : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isAttendanceSection && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h1 className="text-[24px] sm:text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-none">
                    Attendance
                  </h1>
                  <div className="flex items-center gap-1.5 flex-wrap text-[12.5px] font-medium">
                    {isCurrentClassFormTeacher && (
                      <button
                        type="button"
                        onClick={() => setCurrentPage('daily_register')}
                        className={`px-4 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                          currentPage === 'daily_register'
                            ? 'bg-black text-white font-semibold'
                            : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        Daily Register
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCurrentPage('period_register')}
                      className={`px-4 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                        currentPage === 'period_register'
                          ? 'bg-black text-white font-semibold'
                          : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                      }`}
                    >
                      Period Register
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage('attendance_history')}
                      className={`px-4 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                        currentPage === 'attendance_history'
                          ? 'bg-black text-white font-semibold'
                          : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                      }`}
                    >
                      Calendar &amp; Corrections
                    </button>
                  </div>
                </div>
              )}

              {isMyClassSection && isCurrentClassFormTeacher && (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-[24px] sm:text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-none">
                      My Class · {classNameLabel}
                    </h1>
                    <p className="text-[12.5px] text-neutral-500 mt-1">
                      Form Teacher duties across subjects, terminal remarks, report cards, behaviour
                      notes, and parent engagement.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap text-[12px] font-medium">
                    {[
                      { key: 'class_overview', label: 'Marks Overview' },
                      { key: 'class_review', label: 'Class Review' },
                      { key: 'report_remarks', label: 'Remarks' },
                      { key: 'report_cards', label: 'Report Cards' },
                      { key: 'behaviour_notes', label: 'Behaviour' },
                      { key: 'parent_meetings', label: 'Meetings Log' },
                      { key: 'student_alerts', label: `Alerts (${alerts.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setCurrentPage(tab.key as NavPageKey)}
                        className={`px-3.5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                          currentPage === tab.key
                            ? 'bg-black text-white font-semibold'
                            : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div key={currentPage} className="teacher-page-transition min-w-0">
                {currentPage === 'dashboard' && (
                  <TeacherDashboard
                    teacherTitle={teacherProfile.name}
                    currentTerm={workspace.school.currentTerm}
                    assignments={assignments}
                    currentAssignment={currentAssignment}
                    onSelectAssignment={(asg) => setSelectedAssignmentId(asg.id)}
                    onNavigate={setCurrentPage}
                    tasks={tasks}
                    notices={notices}
                    alerts={alerts}
                    marksSets={marksSets}
                    marks={marksEntries}
                    assessments={assessments}
                    gradingBands={gradingBands}
                    students={students}
                    subjectsCompleteness={classOverviewData.subjects ?? []}
                    dailyRegister={dailyRegister}
                    corrections={corrections}
                    chartSeries={workspace.chartSeries}
                    isClassTeacher={isCurrentClassFormTeacher}
                    onOpenPdfExport={() => setIsPdfModalOpen(true)}
                  />
                )}

                {currentPage === 'tasks' && (
                  <MyTasksView
                    tasks={tasks}
                    notices={notices}
                    events={events}
                    onSelectClassSubject={(csId) => {
                      const found = assignments.find((a) => a.classSubjectId === csId);
                      if (found) setSelectedAssignmentId(found.id);
                    }}
                    onNavigate={setCurrentPage}
                  />
                )}

                {(currentPage === 'class_list' || currentPage === 'student_view') && (
                  <ClassListView
                    assignments={assignments}
                    currentAssignment={currentAssignment}
                    teacher={teacherProfile}
                    onSelectAssignment={(asg) => setSelectedAssignmentId(asg.id)}
                    students={students}
                    onSelectStudent={(st) => setSelectedStudent(st)}
                    onNavigateToMarks={() => setCurrentPage('marks_grid')}
                    isClassTeacher={isCurrentClassFormTeacher}
                    onNotify={notify}
                  />
                )}

                {currentPage === 'marks_grid' && (
                  <MarksEntryGrid
                    assignment={currentAssignment}
                    students={students}
                    assessments={assessments}
                    gradingBands={gradingBands}
                    marks={marksEntries}
                    marksSet={activeMarksSet}
                    canEdit={marksGridQuery.data?.canEdit ?? false}
                    saving={savingMarks}
                    submitting={submittingMarks}
                    lastSavedTime={lastSavedTime}
                    onUpdateMark={handleUpdateMark}
                    onBulkUpdateAssessment={handleBulkUpdateAssessment}
                    onSaveDraft={handleSaveMarksDraft}
                    onUpdateSubjectRemark={(sid, remark) => {
                      setSubjectRemarksDraft((p) => ({ ...p, [sid]: remark }));
                      setMarksHistory((prev) => ({
                        ...prev,
                        present: prev.present.map((e) =>
                          e.studentId === sid ? { ...e, subjectRemark: remark } : e,
                        ),
                      }));
                    }}
                    onSaveSubjectRemark={handleSaveSubjectRemark}
                    onSubmitSet={handleSubmitMarksSet}
                    onSelectStudent={(st) => setSelectedStudent(st)}
                    canUndo={marksHistory.past.length > 0}
                    canRedo={marksHistory.future.length > 0}
                    onUndo={() => setMarksHistory((prev) => undoMarksSnapshot(prev))}
                    onRedo={() => setMarksHistory((prev) => redoMarksSnapshot(prev))}
                  />
                )}

                {currentPage === 'assessment_view' && (
                  <AssessmentView
                    assignment={currentAssignment}
                    assessments={assessments}
                    marksSet={activeMarksSet}
                    onOpenGrid={() => setCurrentPage('marks_grid')}
                  />
                )}

                {currentPage === 'submissions' && (
                  <MySubmissionsView
                    marksSets={marksSets}
                    assignments={assignments}
                    onOpenGridForSet={(asg) => {
                      setSelectedAssignmentId(asg.id);
                      setCurrentPage('marks_grid');
                    }}
                    onOpenReturned={() => setCurrentPage('returned_marks')}
                    onOpenCorrections={() => setCurrentPage('corrections')}
                  />
                )}

                {currentPage === 'returned_marks' && (
                  <ReturnedMarksView
                    returnedSets={returnedSets}
                    assignments={assignments}
                    onOpenGrid={(asg) => {
                      setSelectedAssignmentId(asg.id);
                      setCurrentPage('marks_grid');
                    }}
                    onResubmit={async (sheetId) => {
                      try {
                        await teacherSubmitMarkSheet(sheetId);
                        await invalidateTeacher();
                        notify('Mark sheet resubmitted for review.');
                      } catch (err) {
                        raiseError(err, 'Could not resubmit mark sheet.');
                        throw err;
                      }
                    }}
                  />
                )}

                {currentPage === 'corrections' && (
                  <CorrectionRequestsView
                    corrections={corrections}
                    students={students}
                    assessments={assessments}
                    marks={marksEntries}
                    marksSet={activeMarksSet}
                    onCreateCorrection={async (params) => {
                      await teacherRequestMarkCorrection(params);
                      await invalidateTeacher();
                      notify('Mark correction request sent for approval.');
                    }}
                  />
                )}

                {currentPage === 'daily_register' && (
                  <DailyRegisterView
                    classNameLabel={classNameLabel}
                    students={students}
                    register={dailyRegister}
                    selectedDate={attendanceDate}
                    onChangeDate={setAttendanceDate}
                    onSaveRegister={async (rows) => {
                      if (!selectedClassId) return;
                      try {
                        await teacherRecordAttendance(
                          schoolId,
                          selectedClassId,
                          attendanceDate,
                          rows,
                        );
                        await invalidateTeacher();
                        notify(`Attendance register saved for ${attendanceDate}.`);
                      } catch (err) {
                        raiseError(err, 'Could not save attendance register.');
                        throw err;
                      }
                    }}
                    onOpenMessageGuardian={(st) => {
                      setComposeStudent(st);
                      setCurrentPage('messages_inbox');
                    }}
                  />
                )}

                {currentPage === 'period_register' && (
                  <PeriodRegisterView
                    assignment={currentAssignment}
                    students={students}
                    periodAttendanceEnabled={
                      workspace.school.attendanceSettings.periodAttendanceEnabled
                    }
                    onSavePeriodRegister={async (date, periodLabel, rows) => {
                      if (!selectedClassSubjectId) return;
                      try {
                        await teacherRecordPeriodAttendance(
                          schoolId,
                          selectedClassSubjectId,
                          date,
                          periodLabel,
                          rows,
                        );
                        await invalidateTeacher();
                        notify(`Period register saved (${periodLabel}).`);
                      } catch (err) {
                        raiseError(err, 'Could not save period attendance.');
                        throw err;
                      }
                    }}
                  />
                )}

                {currentPage === 'attendance_history' && (
                  <AttendanceCalendarView
                    classNameLabel={classNameLabel}
                    students={students}
                    register={dailyRegister}
                    isClassTeacher={isCurrentClassFormTeacher}
                    onRequestCorrection={async ({ attendanceId, newStatus, reason }) => {
                      await teacherRequestAttendanceCorrection(
                        schoolId,
                        attendanceId,
                        newStatus,
                        reason,
                      );
                      await invalidateTeacher();
                      notify('Attendance correction request submitted.');
                    }}
                  />
                )}

                {currentPage === 'class_overview' && (
                  <ClassOverviewView
                    classNameLabel={classNameLabel}
                    subjects={classOverviewData.subjects ?? []}
                    students={Object.values(remarksByStudent)}
                  />
                )}

                {currentPage === 'class_review' && (
                  <ClassReviewView
                    classNameLabel={classNameLabel}
                    currentUserId={currentUserId}
                    subjects={classOverviewData.subjects ?? []}
                    onReviewSheet={async (sheetId, decision, comment) => {
                      await teacherClassReviewSheet(sheetId, decision, comment);
                      await invalidateTeacher();
                      notify(
                        decision === 'reviewed'
                          ? 'Subject marks marked as class-reviewed.'
                          : 'Subject marks returned to subject teacher.',
                      );
                    }}
                  />
                )}

                {(currentPage === 'report_remarks' || currentPage === 'report_cards') && (
                  <ReportRemarksView
                    classNameLabel={classNameLabel}
                    students={students}
                    remarks={remarksByStudent}
                    onSaveRemark={async (entry) => {
                      if (!termId) return;
                      try {
                        await teacherSaveClassRemark({
                          schoolId,
                          termId,
                          studentId: entry.studentId,
                          remark: entry.formTeacherRemark,
                          conductRating: entry.conductRating,
                          attitudeRating: entry.attitudeRating,
                          interestNote: entry.interestComment,
                          attendanceComment: entry.attendanceComment,
                          promotionRecommendation: entry.promotionRecommendation,
                        });
                        await invalidateTeacher();
                        notify('Report remark saved.');
                      } catch (err) {
                        raiseError(err, 'Could not save report remark.');
                        throw err;
                      }
                    }}
                    onOpenReportCard={(st) => setReportCardStudent(st)}
                  />
                )}

                {currentPage === 'behaviour_notes' && (
                  <BehaviourNotesView
                    classNameLabel={classNameLabel}
                    students={students}
                    notes={behaviourData.notes ?? []}
                    onAddNote={async (params) => {
                      await teacherAddBehaviourNote({
                        schoolId,
                        studentId: params.studentId,
                        note: params.note,
                        category: params.category,
                        visibility: params.visibility,
                        incidentDate: params.incidentDate,
                      });
                      await invalidateTeacher();
                      notify('Behaviour note recorded.');
                    }}
                  />
                )}

                {currentPage === 'parent_meetings' && (
                  <ParentMeetingsView
                    classNameLabel={classNameLabel}
                    meetings={behaviourData.meetings ?? []}
                    students={students}
                    onAddMeeting={async (params) => {
                      if (!selectedClassId) return;
                      await teacherAddParentMeeting({
                        schoolId,
                        classId: selectedClassId,
                        studentId: params.studentId,
                        guardianId: params.guardianId,
                        meetingType: params.meetingType,
                        meetingDate: params.meetingDate,
                        topic: params.topic,
                        followUp: params.followUp ?? null,
                      });
                      await invalidateTeacher();
                      notify('Guardian meeting logged.');
                    }}
                  />
                )}

                {currentPage === 'student_alerts' && (
                  <StudentAlertsView
                    classNameLabel={classNameLabel}
                    alerts={alerts}
                    students={students}
                    onSelectStudent={(st) => setSelectedStudent(st)}
                    onMessageGuardian={(st) => {
                      setComposeStudent(st);
                      setCurrentPage('messages_inbox');
                    }}
                  />
                )}

                {(currentPage === 'messages_inbox' ||
                  currentPage === 'class_announcements' ||
                  currentPage === 'noticeboard') && (
                  <MessagesView
                    schoolId={schoolId}
                    currentUserId={currentUserId ?? ''}
                    assignments={assignments}
                    selectedClassId={selectedClassId}
                    inbox={commsData.inbox ?? []}
                    staffRecipients={commsData.staffRecipients ?? []}
                    templates={commsData.templates ?? []}
                    notices={notices}
                    students={students}
                    isClassTeacher={isCurrentClassFormTeacher}
                    initialSection={
                      currentPage === 'class_announcements'
                        ? 'announcements'
                        : currentPage === 'noticeboard'
                          ? 'noticeboard'
                          : 'inbox'
                    }
                    initialComposeStudent={composeStudent}
                    onClearInitialComposeStudent={() => setComposeStudent(null)}
                    onMutated={() => invalidateTeacher()}
                    onNotify={notify}
                  />
                )}

                {(currentPage === 'performance_subject' || currentPage === 'reports_export') && (
                  <PerformanceView
                    assignment={currentAssignment}
                    teacher={teacherProfile}
                    students={students}
                    marks={marksEntries}
                    assessments={assessments}
                    gradingBands={gradingBands}
                    register={dailyRegister}
                    performanceData={(performanceQuery.data ?? null) as never}
                    isClassTeacher={isCurrentClassFormTeacher}
                    onNotify={notify}
                  />
                )}

                {currentPage === 'resources' && resourcesModuleEnabled && (
                  <ResourcesView
                    schoolId={schoolId}
                    assignment={currentAssignment}
                    assessments={assessments}
                    resources={resourcesQuery.data?.resources ?? []}
                    onMutated={() => invalidateTeacher()}
                    onNotify={notify}
                  />
                )}

                {(currentPage === 'account_profile' ||
                  currentPage === 'account_security' ||
                  currentPage === 'account_notifications' ||
                  currentPage === 'account_leave' ||
                  currentPage === 'help_guides') && (
                  <AccountView
                    schoolId={schoolId}
                    teacher={teacherProfile}
                    selfService={(selfServiceQuery.data ?? null) as never}
                    isClassTeacherRoleActive={isClassTeacherRoleActive}
                    hasClassTeacherRole={hasClassTeacherRole}
                    onToggleRoleMode={() =>
                      setRoleScopeOverride((prev) => !(prev === null ? true : prev))
                    }
                    onMutated={() => invalidateTeacher()}
                    onLogout={handleLogout}
                    onNotify={notify}
                  />
                )}
              </div>
            </div>
          </main>
        </div>

        {selectedStudent && (
          <StudentProfileModal
            student={selectedStudent}
            currentTerm={workspace.school.currentTerm}
            isClassTeacher={isCurrentClassFormTeacher}
            onClose={() => setSelectedStudent(null)}
            onOpenReportCard={(st) => {
              setSelectedStudent(null);
              setReportCardStudent(st);
            }}
            onOpenMessageGuardian={(st) => {
              setSelectedStudent(null);
              setComposeStudent(st);
              setCurrentPage('messages_inbox');
            }}
          />
        )}

        {reportCardStudent && (
          <ReportCardPreviewModal
            student={reportCardStudent}
            teacher={teacherProfile}
            termId={termId}
            onClose={() => setReportCardStudent(null)}
          />
        )}

        <PdfExportModal
          isOpen={isPdfModalOpen}
          onClose={() => setIsPdfModalOpen(false)}
          assignment={currentAssignment}
          teacher={teacherProfile}
          students={students}
          marks={marksEntries}
          assessments={assessments}
          gradingBands={gradingBands}
          dailyRegister={dailyRegister}
          onNotify={notify}
        />
      </div>
    </ErrorBoundary>
  );
}
