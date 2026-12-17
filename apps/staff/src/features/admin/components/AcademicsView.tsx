/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  Lock,
  PanelLeftOpen,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  computeCompetitionPositions,
  isoInDays,
  todayIso,
  truncateTwoDecimals,
  type AbsenceFollowUpItem,
  type AcademicTerm,
  type AcademicYearItem,
  type AssessmentTypeItem,
  type AttendanceCorrectionItem,
  type AttendanceRegisterRow,
  type FeeChangeRequest,
  type GradingBand,
  type MarkCorrectionRequest,
  type MarksSubmission,
  type RemarkTemplate,
  type SchoolClass,
  type SchoolSettingsState,
  type StaffMember,
  type StudentRecord,
  type SubjectAssignment,
  type TermClosingItem,
} from '../data/schoolData';
import type { ActiveConsoleRole } from './SchoolNavbar';
import { BroadsheetsView } from './BroadsheetsView';
import { TermClosingView } from './TermClosingView';

interface AcademicsViewProps {
  initialSubTab?: string | undefined;
  academicYears: AcademicYearItem[];
  terms: AcademicTerm[];
  classes: SchoolClass[];
  subjects: SubjectAssignment[];
  assessments: AssessmentTypeItem[];
  gradingBands: GradingBand[];
  remarkTemplates: RemarkTemplate[];
  marksSubmissions: MarksSubmission[];
  corrections: MarkCorrectionRequest[];
  registers: AttendanceRegisterRow[];
  attendanceCorrections: AttendanceCorrectionItem[];
  absenceFollowUps: AbsenceFollowUpItem[];
  staff: StaffMember[];
  feeRequests: FeeChangeRequest[];
  termClosing: TermClosingItem[];
  students: StudentRecord[];
  publishedClasses: string[];
  openImportsCount?: number;
  settings: SchoolSettingsState;
  schoolName?: string | undefined;
  currentUserName?: string | undefined;
  activeRole: ActiveConsoleRole;
  onCreateAcademicYear: (year: AcademicYearItem) => void;
  onSetCurrentYear: (id: string) => void;
  onCreateTerm: (term: AcademicTerm) => void;
  onSetCurrentTerm: (id: string) => void;
  onToggleTermLock: (id: string) => void;
  onCreateClass: (cls: SchoolClass) => void;
  onCopyClassesToNextYear: () => void;
  onArchiveClass: (classId: string) => void;
  onAddSubject: (sub: SubjectAssignment) => void;
  onAddAssessment: (item: AssessmentTypeItem) => void;
  onAddGradingBand: (band: GradingBand) => void;
  onUpdateGradingBand: (band: GradingBand) => void;
  onUpdateRemarkTemplate: (tpl: RemarkTemplate) => void;
  onUpdatePassMark: (pct: number) => void;
  onReviewMarks: (id: string) => void;
  onApproveMarks: (id: string) => void;
  onBatchApproveMarks: (ids: string[]) => void;
  onReturnMarks: (id: string, comment: string) => void;
  onReopenMarks: (id: string, reason: string) => void;
  onMarkMissingAbsentExempt: (
    submissionId: string,
    studentName: string,
    state: 'Absent' | 'Exempt'
  ) => void;
  onRemindTeacher: (sub: MarksSubmission) => void;
  onResolveCorrection: (id: string, approve: boolean) => void;
  onPublishClassReports: (className: string, publish: boolean) => void;
  onPublishAllClasses: () => void;
  onResolveAttendanceCorrection: (id: string, approve: boolean) => void;
  onMarkRegisterVerified: (registerId: string) => void;
  onSaveClassRegister: (
    registerId: string,
    counts: { present: number; late: number; absent: number },
    note: string,
    entries?: { studentId: string; status: 'present' | 'late' | 'absent' | 'excused'; reason?: string }[]
  ) => void;
  onToggleAbsenceFollowUp: (id: string) => void;
  onUpdateAttendanceRules: (
    nextRules: Pick<
      SchoolSettingsState,
      'registerMode' | 'lateCutoff' | 'correctionWindowMins' | 'absenceReasons'
    >
  ) => void;
  onUpdateTermClosingItem: (id: string, status: TermClosingItem['status'], waiveReason?: string) => void;
  onLockTermFromChecklist: (termId: string, reason: string) => void;
  onRequestUnlockTerm: (termId: string, reason: string, unlockUntil: string) => void;
  onCopyAssessments: () => void;
  onToast: (msg: string) => void;
}

type AcademicsSubTab =
  | 'years-classes'
  | 'subjects-grading'
  | 'marks-monitor'
  | 'marks-approval'
  | 'corrections'
  | 'report-cards'
  | 'broadsheets'
  | 'attendance'
  | 'term-closing';

export function AcademicsView({
  initialSubTab,
  academicYears,
  terms,
  classes,
  subjects,
  assessments,
  gradingBands,
  remarkTemplates,
  marksSubmissions,
  corrections,
  registers,
  attendanceCorrections,
  absenceFollowUps,
  staff,
  feeRequests,
  termClosing,
  students,
  schoolName,
  currentUserName,
  publishedClasses,
  openImportsCount,
  settings,
  activeRole,
  onCreateAcademicYear,
  onSetCurrentYear,
  onCreateTerm,
  onSetCurrentTerm,
  onToggleTermLock,
  onCreateClass,
  onCopyClassesToNextYear,
  onArchiveClass,
  onAddSubject,
  onAddAssessment,
  onAddGradingBand,
  onUpdateGradingBand,
  onUpdateRemarkTemplate,
  onUpdatePassMark,
  onReviewMarks,
  onApproveMarks,
  onBatchApproveMarks,
  onReturnMarks,
  onReopenMarks,
  onMarkMissingAbsentExempt,
  onRemindTeacher,
  onResolveCorrection,
  onPublishClassReports,
  onPublishAllClasses,
  onResolveAttendanceCorrection,
  onMarkRegisterVerified,
  onSaveClassRegister,
  onToggleAbsenceFollowUp,
  onUpdateAttendanceRules,
  onUpdateTermClosingItem,
  onLockTermFromChecklist,
  onRequestUnlockTerm,
  onCopyAssessments,
  onToast,
}: AcademicsViewProps) {
  const resolveTab = (s?: string): AcademicsSubTab => {
    if (s === 'marks-monitor') return 'marks-monitor';
    if (s === 'marks-approval') return 'marks-approval';
    if (s === 'corrections') return 'corrections';
    if (s === 'report-cards') return 'report-cards';
    if (s === 'broadsheets') return 'broadsheets';
    if (s === 'attendance') return 'attendance';
    if (s === 'term-closing') return 'term-closing';
    return 'years-classes';
  };

  const [subTab, setSubTab] = useState<AcademicsSubTab>(resolveTab(initialSubTab));
  const [submissionsDrawerOpen, setSubmissionsDrawerOpen] = useState(false);

  // Academic year & term state — defaults derived from today's date
  const [newYearLabel, setNewYearLabel] = useState(() => {
    const y = new Date().getFullYear();
    const startYear = new Date().getMonth() >= 8 ? y : y + 1;
    return `${startYear}/${startYear + 1}`;
  });
  const [newYearStart, setNewYearStart] = useState(() => {
    const y = new Date().getFullYear();
    const startYear = new Date().getMonth() >= 8 ? y : y + 1;
    return `${startYear}-09-07`;
  });
  const [newYearEnd, setNewYearEnd] = useState(() => {
    const y = new Date().getFullYear();
    const startYear = new Date().getMonth() >= 8 ? y : y + 1;
    return `${startYear + 1}-07-14`;
  });
  const [newTermYear, setNewTermYear] = useState(() => {
    const now = new Date();
    const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    return `${startYear}/${startYear + 1}`;
  });
  const [newTermName, setNewTermName] = useState('Term 3 (Trinity)');
  const [newTermStart, setNewTermStart] = useState(todayIso);
  const [newTermEnd, setNewTermEnd] = useState(() => isoInDays(90));

  // New class state
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState('Grade 7');
  const [newClassStream, setNewClassStream] = useState('');
  const [newClassTeacher, setNewClassTeacher] = useState('');
  const [newClassCap, setNewClassCap] = useState('35');

  // Subject, Assessment, Grading & Remark templates
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubType, setNewSubType] = useState<'Core' | 'Elective'>('Core');
  const [newSubClass, setNewSubClass] = useState(classes[0]?.name ?? 'Grade 7A');
  const [newSubTeacher, setNewSubTeacher] = useState('');
  const [newSubWeight, setNewSubWeight] = useState('100');

  const [newAssessName, setNewAssessName] = useState('');
  const [newAssessMax, setNewAssessMax] = useState('25');
  const [newAssessWeight, setNewAssessWeight] = useState('25');
  const [newAssessDue] = useState('');

  const [newBandGrade, setNewBandGrade] = useState('');
  const [newBandFrom, setNewBandFrom] = useState('0');
  const [newBandTo, setNewBandTo] = useState('39');
  const [newBandRemark, setNewBandRemark] = useState('');
  const [newBandPoints, setNewBandPoints] = useState('1.0');
  const [editingBandId, setEditingBandId] = useState<string | null>(null);
  const [editBandFrom, setEditBandFrom] = useState('0');
  const [editBandTo, setEditBandTo] = useState('100');
  const [editBandRemark, setEditBandRemark] = useState('');
  const [passMarkDraft, setPassMarkDraft] = useState(String(settings.passMarkPercent));
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplClassDraft, setTplClassDraft] = useState('');
  const [tplHeadDraft, setTplHeadDraft] = useState('');

  // Grading preview
  const [sampleScore, setSampleScore] = useState('82');

  // Marks approval / reopen / batch
  const [selectedSubId, setSelectedSubId] = useState<string>(marksSubmissions[0]?.id ?? '');
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [returnComment, setReturnComment] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [monitorFilter, setMonitorFilter] = useState<
    'All' | 'Late' | 'Submitted' | 'Reviewed' | 'Approved' | 'Published'
  >('All');
  const [missingStudentName, setMissingStudentName] = useState('');
  const [missingStudentState, setMissingStudentState] = useState<'Absent' | 'Exempt'>('Absent');

  // Attendance register rules & cover mode
  const [regMode, setRegMode] = useState<SchoolSettingsState['registerMode']>(settings.registerMode);
  const [lateCutoffDraft, setLateCutoffDraft] = useState(settings.lateCutoff);
  const [corrWindowDraft, setCorrWindowDraft] = useState(String(settings.correctionWindowMins));
  const [reasonsDraft, setReasonsDraft] = useState<string[]>(settings.absenceReasons);
  const [newReasonDraft, setNewReasonDraft] = useState('');
  const [coverRegisterId, setCoverRegisterId] = useState<string | null>(null);
  const [coverMarks, setCoverMarks] = useState<
    Record<string, { state: 'Present' | 'Late' | 'Absent' | 'Excused'; reason: string }>
  >({});
  const [coverNote, setCoverNote] = useState('');

  // Report card preview
  const [previewStudentId, setPreviewStudentId] = useState(students[0]?.id ?? '');
  const [nextTermDate, setNextTermDate] = useState(() => {
    const current = terms.find((t) => t.isCurrent) ?? terms[terms.length - 1];
    const end = current?.endDate ? new Date(current.endDate) : null;
    if (!end || Number.isNaN(end.getTime())) return '';
    end.setDate(end.getDate() + 1);
    return end.toISOString().slice(0, 10);
  });
  const [headRemark, setHeadRemark] = useState(
    () => remarkTemplates.find((t) => t.headteacherTemplate)?.headteacherTemplate ?? ''
  );

  const selectedSubmission =
    marksSubmissions.find((m) => m.id === selectedSubId) ?? marksSubmissions[0];

  const livePositionsMap = useMemo(
    () =>
      computeCompetitionPositions(
        students
          .filter((s) => s.termAverage > 0)
          .map((s) => ({ id: s.id, score: s.termAverage }))
      ),
    [students]
  );

  const coverRegister = registers.find((r) => r.id === coverRegisterId) ?? null;
  const coverClassStudents = useMemo(() => {
    if (!coverRegister) return [];
    // §8 Exclude withdrawn or graduated students from register taking
    return students.filter(
      (s) =>
        s.className === coverRegister.className &&
        s.status !== 'Withdrawn' &&
        s.status !== 'Graduated'
    );
  }, [coverRegister, students]);

  const bandIssues = useMemo(() => {
    const sorted = [...gradingBands].sort((a, b) => a.from - b.from);
    const issues: string[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].to >= sorted[i + 1].from) {
        issues.push(`Overlap between ${sorted[i].grade} and ${sorted[i + 1].grade}`);
      } else if (sorted[i].to + 1 < sorted[i + 1].from) {
        issues.push(`Gap between ${sorted[i].to} and ${sorted[i + 1].from}`);
      }
    }
    return issues;
  }, [gradingBands]);

  const sampleGrade = useMemo(() => {
    const score = Number(sampleScore);
    if (Number.isNaN(score)) return null;
    return gradingBands.find((b) => score >= b.from && score <= b.to) ?? null;
  }, [sampleScore, gradingBands]);

  const previewStudent = students.find((s) => s.id === previewStudentId) ?? students[0];

  const handleExportBroadsheet = () => {
    const rows = [
      'Student,Class,Math,Science,English,Average,Position',
      ...students.map(
        (s) =>
          `"${s.firstName} ${s.lastName}",${s.className},86,82,79,${s.termAverage},"${s.classPosition}"`
      ),
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'term1-class-broadsheet.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('Exported class broadsheet (CSV)');
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation Segmented Rail */}
      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E4E7EC] overflow-x-auto">
        {(
          [
            { id: 'years-classes', label: 'Years & Classes' },
            { id: 'subjects-grading', label: 'Subjects & Grading' },
            { id: 'marks-monitor', label: 'Marks Monitor' },
            { id: 'marks-approval', label: 'Marks Approval' },
            { id: 'corrections', label: 'Corrections & Results' },
            { id: 'report-cards', label: 'Report Cards' },
            { id: 'broadsheets', label: 'Broadsheets' },
            { id: 'attendance', label: 'Attendance' },
            { id: 'term-closing', label: 'Term Closing' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              subTab === t.id
                ? 'bg-[#0F172A] text-white'
                : 'text-[#64748B] hover:bg-[#F3F4F8] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. YEARS & CLASSES */}
      {subTab === 'years-classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111827]">Academic Years</h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5 mb-2.5">
                Configure school years and roll terms forward.
              </p>
              <div className="space-y-2">
                {academicYears.map((ay) => (
                  <div
                    key={ay.id}
                    className="p-3 rounded-[14px] border border-[#ECEEF2] flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-[#111827]">{ay.year}</p>
                      <p className="text-[11px] text-[#6B7280] tabular-nums">
                        {ay.startDate} to {ay.endDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ay.isCurrent ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] text-[11px] font-medium">
                          Current Year
                        </span>
                      ) : ay.locked ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[#4B5563] text-[11px] font-medium">
                          Locked
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSetCurrentYear(ay.id)}
                          className="px-2.5 py-1 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11px] font-medium cursor-pointer"
                        >
                          Make Current
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newYearLabel.trim()) return;
                  onCreateAcademicYear({
                    id: `ay-${Date.now()}`,
                    year: newYearLabel.trim(),
                    startDate: newYearStart,
                    endDate: newYearEnd,
                    isCurrent: false,
                    locked: false,
                  });
                  setNewYearLabel('');
                }}
                className="mt-2.5 p-3 rounded-[14px] bg-[#F4F5F8] grid grid-cols-1 sm:grid-cols-4 gap-2 items-center"
              >
                <input
                  type="text"
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  placeholder="2027/2028"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                />
                <input
                  type="date"
                  value={newYearStart}
                  onChange={(e) => setNewYearStart(e.target.value)}
                  className="px-2 py-1.5 rounded-[8px] bg-white text-[11px] tabular-nums"
                />
                <input
                  type="date"
                  value={newYearEnd}
                  onChange={(e) => setNewYearEnd(e.target.value)}
                  className="px-2 py-1.5 rounded-[8px] bg-white text-[11px] tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                >
                  + Year
                </button>
              </form>
            </div>

            <div className="pt-3 border-t border-[#F3F4F6]">
              <h2 className="text-[16px] font-semibold text-[#111827]">Academic Terms</h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5 mb-3">
                Set the active term or review locked historical terms.
              </p>
              <div className="space-y-3">
              {terms.map((term) => (
                <div
                  key={term.id}
                  className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13.5px] font-semibold text-[#111827]">
                        {term.year} · {term.name}
                      </p>
                      <p className="text-[11.5px] text-[#6B7280] tabular-nums">
                        {term.startDate} to {term.endDate}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        term.isCurrent
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : term.locked
                          ? 'bg-[#F4F5F8] text-[#4B5563]'
                          : 'bg-[#EEF2FF] text-[#4F46E5]'
                      }`}
                    >
                      {term.isCurrent ? 'Current' : term.locked ? 'Locked' : 'Upcoming'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!term.isCurrent && !term.locked && (
                      <button
                        type="button"
                        onClick={() => onSetCurrentTerm(term.id)}
                        className="px-3 py-1 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium cursor-pointer"
                      >
                        Make Current
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleTermLock(term.id)}
                      className="px-3 py-1 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      {term.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {term.locked ? 'Request Unlock (Owner)' : 'Lock Term'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Create Academic Year & Term */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTermYear.trim() || !newTermName.trim()) return;
                onCreateTerm({
                  id: `t-${Date.now()}`,
                  year: newTermYear.trim(),
                  name: newTermName.trim(),
                  startDate: newTermStart,
                  endDate: newTermEnd,
                  isCurrent: false,
                  locked: false,
                });
                setNewTermName('');
              }}
              className="mt-4 p-4 rounded-[16px] bg-[#F4F5F8] space-y-2.5"
            >
              <p className="text-[12.5px] font-semibold text-[#111827]">
                Create Academic Year & Term
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newTermYear}
                  onChange={(e) => setNewTermYear(e.target.value)}
                  placeholder="Year (e.g. 2027)"
                  className="px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
                />
                <input
                  type="text"
                  value={newTermName}
                  onChange={(e) => setNewTermName(e.target.value)}
                  placeholder="Term Name (e.g. Term 1)"
                  className="px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
                />
                <input
                  type="date"
                  value={newTermStart}
                  onChange={(e) => setNewTermStart(e.target.value)}
                  className="px-3 py-1.5 rounded-[10px] bg-white text-[12px] tabular-nums"
                />
                <input
                  type="date"
                  value={newTermEnd}
                  onChange={(e) => setNewTermEnd(e.target.value)}
                  className="px-3 py-1.5 rounded-[10px] bg-white text-[12px] tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="w-full py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Term
              </button>
            </form>
            </div>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">Classes & Streams</h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  Manage capacity, room allocations, and class archiving (classes with records are archived, not deleted).
                </p>
              </div>
              <button
                type="button"
                onClick={onCopyClassesToNextYear}
                className="px-3.5 py-1.5 rounded-full bg-[#F1EFFD] hover:bg-[#E5E0FC] text-[#5B3DF5] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Classes to Next Year
              </button>
            </div>

            <div className="space-y-2.5 mb-5">
              {classes.map((c) => (
                <div
                  key={c.id}
                  className={`p-3.5 rounded-[14px] border flex flex-wrap items-center justify-between gap-3 ${
                    c.archived ? 'border-[#E8EAF0] bg-[#FAFBFD] opacity-75' : 'border-[#ECEEF2]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-[13.5px] font-semibold text-[#111827]">
                        {c.name} · {c.stream}
                      </p>
                      {c.archived && (
                        <span className="px-2 py-0.5 rounded-full bg-[#F4F5F8] text-[#6B7280] text-[10.5px] font-medium">
                          Archived
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-[#6B7280]">
                      Class Teacher: {c.classTeacher} · Room {c.room}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[12.5px] font-medium text-[#111827] tabular-nums">
                      {c.enrolled} / {c.capacity} seats
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        c.enrolled >= c.capacity
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : 'bg-[#ECFDF5] text-[#059669]'
                      }`}
                    >
                      {c.enrolled >= c.capacity ? 'Full' : 'Open'}
                    </span>
                    {!c.archived && (
                      <button
                        type="button"
                        onClick={() => onArchiveClass(c.id)}
                        title="Archive class (preserves enrolled student & mark history)"
                        className="px-2.5 py-1 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#4B5563] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3 h-3" />
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Create Class */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newClassName.trim()) return;
                onCreateClass({
                  id: `c-${Date.now()}`,
                  name: newClassName.trim(),
                  level: newClassLevel,
                  stream: newClassStream.trim() || 'General',
                  capacity: Number(newClassCap) || 35,
                  enrolled: 0,
                  classTeacher: newClassTeacher,
                  room: '',
                  registerMarkedToday: false,
                });
                setNewClassName('');
                setNewClassStream('');
                setNewClassTeacher('');
              }}
              className="p-4 rounded-[16px] bg-[#F4F5F8] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[11px] text-[#4B5563] mb-1">Class Name</label>
                <input
                  type="text"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="Grade 9B"
                  className="w-full px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#4B5563] mb-1">Level</label>
                <input
                  type="text"
                  value={newClassLevel}
                  onChange={(e) => setNewClassLevel(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#4B5563] mb-1">Stream</label>
                <input
                  type="text"
                  value={newClassStream}
                  onChange={(e) => setNewClassStream(e.target.value)}
                  placeholder="STEM"
                  className="w-full px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#4B5563] mb-1">Capacity</label>
                <input
                  type="number"
                  value={newClassCap}
                  onChange={(e) => setNewClassCap(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-[10px] bg-white text-[12.5px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#4B5563] mb-1">Class Teacher</label>
                <select
                  value={newClassTeacher}
                  onChange={(e) => setNewClassTeacher(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-[10px] bg-white text-[12.5px]"
                >
                  <option value="">Unassigned</option>
                  {staff.map((stf) => (
                    <option key={stf.id} value={stf.name}>
                      {stf.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Class
              </button>
            </form>
          </section>
        </div>
      )}

      {/* 2. SUBJECTS, ASSESSMENTS & GRADING */}
      {subTab === 'subjects-grading' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-6 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">Subjects & Teachers</h2>
                <p className="text-[12px] text-[#6B7280]">Core/elective assignments and weightings</p>
              </div>
            </div>
            <div className="divide-y divide-[#F3F4F6] text-[13px]">
              {subjects.map((sub) => (
                <div key={sub.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {sub.name}{' '}
                      <span className="text-[11px] text-[#6B7280] font-normal">({sub.code})</span>
                    </p>
                    <p className="text-[11.5px] text-[#6B7280]">
                      {sub.className} · {sub.teacher}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        sub.type === 'Core'
                          ? 'bg-[#EEF2FF] text-[#4F46E5]'
                          : 'bg-[#F4F5F8] text-[#4B5563]'
                      }`}
                    >
                      {sub.type}
                    </span>
                    <span className="text-[12px] font-medium tabular-nums text-[#374151]">
                      {sub.weighting}%
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Subject & Assign Teacher */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSubCode.trim() || !newSubName.trim()) {
                  onToast('Enter subject code and name.');
                  return;
                }
                onAddSubject({
                  id: `sub-${Date.now()}`,
                  code: newSubCode.trim().toUpperCase(),
                  name: newSubName.trim(),
                  type: newSubType,
                  className: newSubClass,
                  teacher: newSubTeacher.trim() || 'TBD',
                  weighting: Number(newSubWeight) || 100,
                });
                setNewSubCode('');
                setNewSubName('');
              }}
              className="mt-4 p-3.5 rounded-[14px] bg-[#F4F5F8] space-y-2"
            >
              <p className="text-[12px] font-semibold text-[#111827]">Add Subject & Assign Teacher</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newSubCode}
                  onChange={(e) => setNewSubCode(e.target.value)}
                  placeholder="Code (e.g. ICT-7)"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                />
                <input
                  type="text"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  placeholder="Subject name"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                />
                <select
                  value={newSubType}
                  onChange={(e) => setNewSubType(e.target.value as 'Core' | 'Elective')}
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                >
                  <option value="Core">Core</option>
                  <option value="Elective">Elective</option>
                </select>
                <select
                  value={newSubClass}
                  onChange={(e) => setNewSubClass(e.target.value)}
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSubTeacher}
                  onChange={(e) => setNewSubTeacher(e.target.value)}
                  placeholder="Teacher"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                />
                <input
                  type="number"
                  value={newSubWeight}
                  onChange={(e) => setNewSubWeight(e.target.value)}
                  placeholder="Weight %"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px] tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add Subject
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#F3F4F6]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[14px] font-semibold text-[#111827]">Assessment Setup</h3>
                <button
                  type="button"
                  onClick={onCopyAssessments}
                  className="px-3 py-1 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy From Last Term
                </button>
              </div>
              <div className="space-y-2">
                {assessments.map((a) => (
                  <div
                    key={a.id}
                    className="px-3.5 py-2.5 rounded-[12px] bg-[#F4F5F8] flex items-center justify-between text-[12.5px]"
                  >
                    <span className="font-medium text-[#111827]">{a.name}</span>
                    <span className="text-[#4B5563] tabular-nums">
                      Max {a.maxScore} · Weight {a.weight}% · Due {a.dueDate}
                    </span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newAssessName.trim()) return;
                  onAddAssessment({
                    id: `as-${Date.now()}`,
                    name: newAssessName.trim(),
                    maxScore: Number(newAssessMax) || 25,
                    weight: Number(newAssessWeight) || 20,
                    dueDate: newAssessDue,
                  });
                  setNewAssessName('');
                }}
                className="mt-3 p-3 rounded-[12px] bg-[#F4F5F8] grid grid-cols-2 sm:grid-cols-5 gap-2 items-center"
              >
                <input
                  type="text"
                  value={newAssessName}
                  onChange={(e) => setNewAssessName(e.target.value)}
                  placeholder="Assessment name"
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                />
                <input
                  type="number"
                  value={newAssessMax}
                  onChange={(e) => setNewAssessMax(e.target.value)}
                  placeholder="Max"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px] tabular-nums"
                />
                <input
                  type="number"
                  value={newAssessWeight}
                  onChange={(e) => setNewAssessWeight(e.target.value)}
                  placeholder="Weight %"
                  className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px] tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                >
                  + Add
                </button>
              </form>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827]">Grading Scheme</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5 mb-3">
              Automatic overlap/gap validation, inline band editing, and live sample score preview.
            </p>

            {bandIssues.length === 0 ? (
              <div className="mb-3 px-3 py-2 rounded-[10px] bg-[#ECFDF5] text-[#059669] text-[12px] font-medium inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                No band overlaps or score gaps detected (0–100 covered)
              </div>
            ) : (
              <div className="mb-3 px-3 py-2 rounded-[10px] bg-[#FFF1F2] text-[#E11D48] text-[12px]">
                {bandIssues.join('; ')}
              </div>
            )}

            <div className="space-y-2">
              {gradingBands.map((b) => (
                <div
                  key={b.id}
                  className="px-3.5 py-2.5 rounded-[12px] border border-[#ECEEF2] text-[12.5px] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-[8px] bg-[#F1EFFD] text-[#5B3DF5] font-semibold flex items-center justify-center">
                        {b.grade}
                      </span>
                      <div>
                        <p className="font-medium text-[#111827]">{b.remark}</p>
                        <p className="text-[11px] text-[#6B7280] tabular-nums">
                          Score {b.from} – {b.to}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#111827] tabular-nums">
                        {b.points.toFixed(1)} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingBandId === b.id) {
                            setEditingBandId(null);
                          } else {
                            setEditingBandId(b.id);
                            setEditBandFrom(String(b.from));
                            setEditBandTo(String(b.to));
                            setEditBandRemark(b.remark);
                          }
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#F4F5F8] text-[11px] font-medium text-[#374151] cursor-pointer"
                      >
                        {editingBandId === b.id ? 'Cancel' : 'Edit'}
                      </button>
                    </div>
                  </div>
                  {editingBandId === b.id && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <input
                        type="number"
                        value={editBandFrom}
                        onChange={(e) => setEditBandFrom(e.target.value)}
                        className="px-2 py-1 rounded-[8px] bg-[#F4F5F8] text-[12px] tabular-nums"
                        placeholder="From"
                      />
                      <input
                        type="number"
                        value={editBandTo}
                        onChange={(e) => setEditBandTo(e.target.value)}
                        className="px-2 py-1 rounded-[8px] bg-[#F4F5F8] text-[12px] tabular-nums"
                        placeholder="To"
                      />
                      <input
                        type="text"
                        value={editBandRemark}
                        onChange={(e) => setEditBandRemark(e.target.value)}
                        className="px-2 py-1 rounded-[8px] bg-[#F4F5F8] text-[12px]"
                        placeholder="Remark"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateGradingBand({
                            ...b,
                            from: Number(editBandFrom),
                            to: Number(editBandTo),
                            remark: editBandRemark.trim() || b.remark,
                          });
                          setEditingBandId(null);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#0D0C22] text-white text-[11px] font-medium cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newBandGrade.trim() || !newBandRemark.trim()) return;
                onAddGradingBand({
                  id: `gb-${Date.now()}`,
                  grade: newBandGrade.trim().toUpperCase(),
                  from: Number(newBandFrom),
                  to: Number(newBandTo),
                  remark: newBandRemark.trim(),
                  points: Number(newBandPoints) || 1.0,
                });
                setNewBandGrade('');
                setNewBandRemark('');
              }}
              className="mt-3 p-3 rounded-[12px] bg-[#F4F5F8] grid grid-cols-2 sm:grid-cols-6 gap-2 items-center"
            >
              <input
                type="text"
                value={newBandGrade}
                onChange={(e) => setNewBandGrade(e.target.value)}
                placeholder="Grade"
                className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
              />
              <input
                type="number"
                value={newBandFrom}
                onChange={(e) => setNewBandFrom(e.target.value)}
                placeholder="From"
                className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px] tabular-nums"
              />
              <input
                type="number"
                value={newBandTo}
                onChange={(e) => setNewBandTo(e.target.value)}
                placeholder="To"
                className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px] tabular-nums"
              />
              <input
                type="text"
                value={newBandRemark}
                onChange={(e) => setNewBandRemark(e.target.value)}
                placeholder="Remark"
                className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
              />
              <input
                type="number"
                step="0.5"
                value={newBandPoints}
                onChange={(e) => setNewBandPoints(e.target.value)}
                placeholder="Pts"
                className="px-2.5 py-1.5 rounded-[8px] bg-white text-[12px] tabular-nums"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
              >
                + Band
              </button>
            </form>

            <div className="mt-4 p-4 rounded-[14px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563]">
                  Test Sample Score
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={sampleScore}
                  onChange={(e) => setSampleScore(e.target.value)}
                  className="mt-1 w-24 px-3 py-1.5 rounded-[8px] bg-white text-[13px] font-semibold tabular-nums"
                />
              </div>
              <div className="text-right">
                <p className="text-[11.5px] text-[#6B7280]">Preview Result</p>
                <p className="text-[15px] font-semibold text-[#6C47FF]">
                  {sampleGrade
                    ? `${sampleGrade.grade} · ${sampleGrade.remark} (${sampleGrade.points.toFixed(1)} pts)`
                    : 'Out of range'}
                </p>
              </div>
            </div>

            {/* Pass Mark & Truncation Policy (§6) */}
            <div className="mt-4 p-4 rounded-[14px] border border-[#ECEEF2] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-[#111827]">
                    Promotion Pass Mark &amp; Precision Rule
                  </p>
                  <p className="text-[11.5px] text-[#6B7280]">
                    Display precision: <strong>{settings.roundingRule}</strong> (no rounding up)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={passMarkDraft}
                    onChange={(e) => setPassMarkDraft(e.target.value)}
                    className="w-20 px-2.5 py-1.5 rounded-[8px] bg-[#F4F5F8] text-[12.5px] font-semibold tabular-nums"
                  />
                  <span className="text-[12px] text-[#6B7280]">%</span>
                  <button
                    type="button"
                    onClick={() => onUpdatePassMark(Number(passMarkDraft) || 50)}
                    className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                  >
                    Save Pass Mark
                  </button>
                </div>
              </div>
            </div>

            {/* Editable Remark Templates (§6) */}
            <div className="mt-4 pt-4 border-t border-[#F3F4F6] space-y-2.5">
              <h3 className="text-[14px] font-semibold text-[#111827]">
                Report Card Remark Templates
              </h3>
              {remarkTemplates.map((tpl) => (
                <div key={tpl.id} className="p-3 rounded-[12px] bg-[#F4F5F8] space-y-1.5 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#111827]">{tpl.bandLabel}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingTemplateId === tpl.id) {
                          setEditingTemplateId(null);
                        } else {
                          setEditingTemplateId(tpl.id);
                          setTplClassDraft(tpl.classTeacherTemplate);
                          setTplHeadDraft(tpl.headteacherTemplate);
                        }
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-white text-[11px] font-medium text-[#374151] cursor-pointer"
                    >
                      {editingTemplateId === tpl.id ? 'Cancel' : 'Edit Template'}
                    </button>
                  </div>
                  {editingTemplateId === tpl.id ? (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={tplClassDraft}
                        onChange={(e) => setTplClassDraft(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                        placeholder="Class teacher template"
                      />
                      <input
                        type="text"
                        value={tplHeadDraft}
                        onChange={(e) => setTplHeadDraft(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                        placeholder="Headteacher template"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateRemarkTemplate({
                            ...tpl,
                            classTeacherTemplate: tplClassDraft.trim() || tpl.classTeacherTemplate,
                            headteacherTemplate: tplHeadDraft.trim() || tpl.headteacherTemplate,
                          });
                          setEditingTemplateId(null);
                        }}
                        className="px-3 py-1 rounded-full bg-[#0D0C22] text-white text-[11px] font-medium cursor-pointer"
                      >
                        Save Template
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11.5px] text-[#4B5563] space-y-0.5">
                      <p>
                        <strong>Teacher:</strong> {tpl.classTeacherTemplate}
                      </p>
                      <p>
                        <strong>Headteacher:</strong> {tpl.headteacherTemplate}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 3. MARKS MONITOR */}
      {subTab === 'marks-monitor' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111827]">
                Marks Submission Monitor
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                Full workflow state matrix (Draft → Submitted → Reviewed → Approved → Published), missing marks alerts, and teacher reminders.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 bg-[#F4F5F8] p-1 rounded-full">
              {(['All', 'Late', 'Submitted', 'Reviewed', 'Approved', 'Published'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setMonitorFilter(f)}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer ${
                    monitorFilter === f ? 'bg-[#0D0C22] text-white' : 'text-[#4B5563]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {marksSubmissions
              .filter((m) => monitorFilter === 'All' || m.status === monitorFilter)
              .map((sub) => (
                <div
                  key={sub.id}
                  className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-semibold text-[#111827]">
                        {sub.className} · {sub.subject}
                      </p>
                      {(sub.missingCount ?? 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[10.5px] font-semibold tabular-nums">
                          {sub.missingCount} missing marks
                        </span>
                      )}
                      {sub.enteredBy === (currentUserName ?? '') && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-medium">
                          Entered by you (Needs other approver)
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#6B7280] tabular-nums">
                      Entered by: {sub.enteredBy}
                      {sub.reviewedBy ? ` · Reviewed by: ${sub.reviewedBy}` : ''} ·{' '}
                      {sub.studentsScored}/{sub.totalStudents} scored · {sub.submittedAge}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${
                        sub.status === 'Approved' || sub.status === 'Published'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : sub.status === 'Reviewed'
                          ? 'bg-[#EEF2FF] text-[#4F46E5]'
                          : sub.status === 'Late'
                          ? 'bg-[#FFF1F2] text-[#E11D48]'
                          : sub.status === 'Returned'
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : 'bg-[#F1EFFD] text-[#5B3DF5]'
                      }`}
                    >
                      {sub.status}
                    </span>
                    {sub.status === 'Late' && (
                      <button
                        type="button"
                        onClick={() => onRemindTeacher(sub)}
                        className="px-3 py-1.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        Send Reminder
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubId(sub.id);
                        setSubTab('marks-approval');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                    >
                      Inspect
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* 4. MARKS APPROVAL & REOPEN */}
      {subTab === 'marks-approval' && selectedSubmission && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Mobile/Tablet Collapsible Submissions Drawer Trigger */}
          <div className="lg:hidden bg-white rounded-[18px] p-3 border border-[#E8EAF0]/90 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#6B7280]">Selected Mark Sheet</p>
              <p className="text-[13.5px] font-semibold text-[#111827] truncate">
                {selectedSubmission.className} · {selectedSubmission.subject}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubmissionsDrawerOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <PanelLeftOpen className="w-3.5 h-3.5" />
              Submissions ({marksSubmissions.length})
            </button>
          </div>

          {submissionsDrawerOpen && (
            <div
              className="fixed inset-0 z-50 lg:hidden flex"
              onClick={() => setSubmissionsDrawerOpen(false)}
            >
              <div className="fixed inset-0 bg-[#0D0C22]/35 backdrop-blur-[2px]" aria-hidden="true" />
              <aside
                aria-label="Submissions Queue Drawer"
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 w-[86%] max-w-[340px] h-full bg-white border-r border-[#E8EAF0] shadow-2xl p-4 overflow-y-auto space-y-2.5"
              >
                <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
                  <h2 className="text-[15px] font-semibold text-[#111827]">Marks Submissions</h2>
                  <button
                    type="button"
                    onClick={() => setSubmissionsDrawerOpen(false)}
                    className="w-9 h-9 rounded-full bg-[#F4F5F8] text-[#4B5563] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {batchSelectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onBatchApproveMarks(batchSelectedIds);
                      setBatchSelectedIds([]);
                      setSubmissionsDrawerOpen(false);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-full bg-[#059669] text-white text-[12px] font-medium cursor-pointer"
                  >
                    Batch Approve ({batchSelectedIds.length})
                  </button>
                )}
                {marksSubmissions.map((sub) => {
                  const canBatch =
                    (sub.status === 'Submitted' || sub.status === 'Reviewed') &&
                    sub.enteredBy !== (currentUserName ?? '') &&
                    (sub.missingCount ?? 0) === 0;
                  return (
                    <div
                      key={`drawer-${sub.id}`}
                      className={`p-3 rounded-[14px] border flex items-start gap-2.5 transition-colors ${
                        selectedSubmission.id === sub.id
                          ? 'border-[#6C47FF] bg-[#F1EFFD]/50'
                          : 'border-[#ECEEF2] hover:bg-[#FAFBFD]'
                      }`}
                    >
                      {canBatch && (
                        <input
                          type="checkbox"
                          checked={batchSelectedIds.includes(sub.id)}
                          onChange={(e) =>
                            setBatchSelectedIds((prev) =>
                              e.target.checked ? [...prev, sub.id] : prev.filter((x) => x !== sub.id)
                            )
                          }
                          className="mt-1 w-4 h-4 cursor-pointer"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubId(sub.id);
                          setSubmissionsDrawerOpen(false);
                        }}
                        className="flex-1 text-left cursor-pointer"
                      >
                        <div className="flex justify-between items-center gap-2">
                          <span className="text-[13px] font-semibold text-[#111827]">
                            {sub.className} · {sub.subject}
                          </span>
                          <span className="text-[11px] font-medium text-[#5B3DF5]">{sub.status}</span>
                        </div>
                        <p className="text-[11.5px] text-[#6B7280] mt-0.5">{sub.teacher}</p>
                      </button>
                    </div>
                  );
                })}
              </aside>
            </div>
          )}

          {/* Desktop Submissions List */}
          <section className="hidden lg:block lg:col-span-4 bg-white rounded-[22px] p-5 border border-[#E8EAF0]/90 space-y-2.5 h-fit">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-[15px] font-semibold text-[#111827]">Submissions</h2>
              {batchSelectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onBatchApproveMarks(batchSelectedIds);
                    setBatchSelectedIds([]);
                  }}
                  className="px-3 py-1 rounded-full bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-medium cursor-pointer"
                >
                  Batch Approve ({batchSelectedIds.length})
                </button>
              )}
            </div>
            {marksSubmissions.map((sub) => {
              const canBatch =
                (sub.status === 'Submitted' || sub.status === 'Reviewed') &&
                sub.enteredBy !== (currentUserName ?? '') &&
                (sub.missingCount ?? 0) === 0;
              return (
                <div
                  key={sub.id}
                  className={`p-3 rounded-[14px] border flex items-start gap-2.5 transition-colors ${
                    selectedSubmission.id === sub.id
                      ? 'border-[#6C47FF] bg-[#F1EFFD]/50'
                      : 'border-[#ECEEF2] hover:bg-[#FAFBFD]'
                  }`}
                >
                  {canBatch && (
                    <input
                      type="checkbox"
                      checked={batchSelectedIds.includes(sub.id)}
                      onChange={(e) =>
                        setBatchSelectedIds((prev) =>
                          e.target.checked ? [...prev, sub.id] : prev.filter((x) => x !== sub.id)
                        )
                      }
                      className="mt-1 cursor-pointer"
                      title="Select for batch approval"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedSubId(sub.id)}
                    className="flex-1 text-left cursor-pointer"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[13px] font-semibold text-[#111827]">
                        {sub.className} · {sub.subject}
                      </span>
                      <span className="text-[11px] font-medium text-[#5B3DF5]">{sub.status}</span>
                    </div>
                    <p className="text-[11.5px] text-[#6B7280] mt-0.5">
                      {sub.enteredBy}
                      {(sub.missingCount ?? 0) > 0 ? ` · ${sub.missingCount} missing` : ''}
                    </p>
                  </button>
                </div>
              );
            })}
          </section>

          <section className="lg:col-span-8 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            {(() => {
              const isSelfEntered = selectedSubmission.enteredBy === (currentUserName ?? '');
              const hasMissing = (selectedSubmission.missingCount ?? 0) > 0;
              const isTeacherView = activeRole === 'Subject Teacher';
              const canReview = selectedSubmission.status === 'Submitted' && !isTeacherView;
              const canApprove =
                (selectedSubmission.status === 'Submitted' ||
                  selectedSubmission.status === 'Reviewed') &&
                !isSelfEntered &&
                !hasMissing &&
                !isTeacherView;

              return (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F3F4F6]">
                    <div>
                      <h2 className="text-[17px] font-semibold text-[#111827]">
                        {selectedSubmission.className} · {selectedSubmission.subject}
                      </h2>
                      <p className="text-[12.5px] text-[#6B7280] tabular-nums">
                        Avg {truncateTwoDecimals(selectedSubmission.averageScore)}% (Last Term:{' '}
                        {truncateTwoDecimals(selectedSubmission.lastTermAvg)}%) · Status:{' '}
                        <strong>{selectedSubmission.status}</strong> · Entered by{' '}
                        <strong>{selectedSubmission.enteredBy}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canReview && (
                        <button
                          type="button"
                          onClick={() => onReviewMarks(selectedSubmission.id)}
                          className="px-3.5 py-2 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4F46E5] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Mark Reviewed
                        </button>
                      )}
                      {(selectedSubmission.status === 'Submitted' ||
                        selectedSubmission.status === 'Reviewed') && (
                        <button
                          type="button"
                          disabled={!canApprove}
                          onClick={() => onApproveMarks(selectedSubmission.id)}
                          className={`px-4 py-2 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 ${
                            canApprove
                              ? 'bg-[#059669] hover:bg-[#047857] text-white cursor-pointer'
                              : 'bg-[#EAECEF] text-[#9CA3AF] cursor-not-allowed'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          Approve Marks (MFA)
                        </button>
                      )}
                    </div>
                  </div>

                  {isSelfEntered && (
                    <div className="mt-3 p-3 rounded-[12px] bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239] text-[12px] flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>Entrant ≠ Approver Guardrail:</strong> You entered these scores ({selectedSubmission.enteredBy}). Another approver or Head of Department must approve this mark sheet.
                      </span>
                    </div>
                  )}

                  {isTeacherView && (
                    <div className="mt-3 p-3 rounded-[12px] bg-[#FEF3C7] text-[#92400E] text-[12px] flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        Subject Teacher role preview active — switch back to Administrator to perform whole-school approvals.
                      </span>
                    </div>
                  )}

                  {hasMissing && (
                    <div className="mt-3 p-3.5 rounded-[14px] bg-[#FFF1F2] border border-[#FECDD3] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9F1239]">
                        <span className="font-semibold inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          {selectedSubmission.missingCount} Missing Mark(s) Block Approval
                        </span>
                        <span className="text-[11px]">
                          Mark missing candidates as Absent or Exempt before approving.
                        </span>
                      </div>
                      {(selectedSubmission.absentExemptStudents ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedSubmission.absentExemptStudents?.map((ae, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-full bg-white text-[11px] font-medium text-[#374151] border border-[#FECDD3]"
                            >
                              {ae.studentName} · {ae.state}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={missingStudentName}
                          onChange={(e) => setMissingStudentName(e.target.value)}
                          placeholder="Missing student name..."
                          className="px-3 py-1.5 rounded-full bg-white text-[12px] border border-[#FECDD3] flex-1 min-w-[160px]"
                        />
                        <select
                          value={missingStudentState}
                          onChange={(e) =>
                            setMissingStudentState(e.target.value as 'Absent' | 'Exempt')
                          }
                          className="px-3 py-1.5 rounded-full bg-white text-[12px] border border-[#FECDD3]"
                        >
                          <option value="Absent">Mark Absent</option>
                          <option value="Exempt">Mark Exempt</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (!missingStudentName.trim()) {
                              onToast('Enter the missing student name.');
                              return;
                            }
                            onMarkMissingAbsentExempt(
                              selectedSubmission.id,
                              missingStudentName.trim(),
                              missingStudentState
                            );
                            setMissingStudentName('');
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                        >
                          Record &amp; Resolve (-1)
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedSubmission.outliers.length > 0 && (
                    <div className="mt-3 p-3 rounded-[12px] bg-[#FEF3C7] text-[#92400E] text-[12px] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Outlier check: {selectedSubmission.outliers.join(' · ')}</span>
                    </div>
                  )}

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead>
                        <tr className="bg-[#F4F5F8] text-[12px] text-[#4B5563]">
                          <th className="py-2 px-3 rounded-l-[8px]">Student</th>
                          <th className="py-2 px-3">Class Work (20)</th>
                          <th className="py-2 px-3">Test (30)</th>
                          <th className="py-2 px-3">Exam (50)</th>
                          <th className="py-2 px-3 rounded-r-[8px] text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                        {selectedSubmission.scores.map((row) => (
                          <tr key={row.studentName}>
                            <td className="py-2.5 px-3 font-medium text-[#111827]">{row.studentName}</td>
                            <td className="py-2.5 px-3">{row.classWork}</td>
                            <td className="py-2.5 px-3">{row.test}</td>
                            <td className="py-2.5 px-3">{row.exam}</td>
                            <td className="py-2.5 px-3 text-right font-semibold">
                              {truncateTwoDecimals(row.total)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Return or Reopen Workflows */}
                  <div className="mt-5 pt-4 border-t border-[#F3F4F6] grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] space-y-2">
                      <p className="text-[12px] font-semibold text-[#111827]">Return to Teacher</p>
                      <input
                        type="text"
                        value={returnComment}
                        onChange={(e) => setReturnComment(e.target.value)}
                        placeholder="Comment for teacher..."
                        className="w-full px-3 py-1.5 rounded-[8px] bg-white text-[12.5px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!returnComment.trim()) {
                            onToast('Add a return comment first.');
                            return;
                          }
                          onReturnMarks(selectedSubmission.id, returnComment.trim());
                          setReturnComment('');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[12px] font-medium cursor-pointer"
                      >
                        Return With Comment
                      </button>
                    </div>

                    <div className="p-3.5 rounded-[14px] bg-[#F4F5F8] space-y-2">
                      <p className="text-[12px] font-semibold text-[#111827]">
                        Reopen Approved Submission (Original Kept)
                      </p>
                      <input
                        type="text"
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder="Mandatory recorded reason..."
                        className="w-full px-3 py-1.5 rounded-[8px] bg-white text-[12.5px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!reopenReason.trim()) {
                            onToast('A recorded reason is required to reopen marks.');
                            return;
                          }
                          onReopenMarks(selectedSubmission.id, reopenReason.trim());
                          setReopenReason('');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reopen &amp; Log Reason (MFA)
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </section>
        </div>
      )}

      {/* 5. CORRECTIONS & RESULTS PROCESSING */}
      {subTab === 'corrections' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h2 className="text-[16px] font-semibold text-[#111827]">Mark Correction Requests</h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5 mb-4">
              Approved marks cannot be edited directly. Review before/after values here.
            </p>
            <div className="space-y-3">
              {corrections.map((c) => (
                <div key={c.id} className="p-4 rounded-[16px] border border-[#ECEEF2] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] font-semibold text-[#111827]">
                      {c.studentName} · {c.className} ({c.subject})
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                        c.status === 'Pending'
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : c.status === 'Approved'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#374151] tabular-nums">
                    {c.assessment}: <strong>{c.beforeScore}</strong> →{' '}
                    <strong className="text-[#6C47FF]">{c.afterScore}</strong>
                  </p>
                  <p className="text-[12px] text-[#6B7280]">
                    Requested by {c.teacher}: &ldquo;{c.reason}&rdquo;
                  </p>
                  {c.status === 'Pending' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onResolveCorrection(c.id, false)}
                        className="px-3.5 py-1.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[12px] font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveCorrection(c.id, true)}
                        className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                      >
                        Approve Correction
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">Results Processing</h2>
                <p className="text-[12px] text-[#6B7280]">
                  Calculated totals ({settings.roundingRule}) &amp; {settings.positionRule}.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onToast('Recalculated truncated averages (2 decimals) & standard competition (1,2,2,4) ranks')
                }
                className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
              >
                Recalculate
              </button>
            </div>
            <div className="divide-y divide-[#F3F4F6] text-[13px]">
              {students
                .filter((s) => s.termAverage > 0)
                .sort((a, b) => b.termAverage - a.termAverage)
                .map((s) => {
                  const computedPos = livePositionsMap[s.id] ?? s.classPosition;
                  return (
                    <div key={s.id} className="py-3 flex items-center justify-between tabular-nums">
                      <div>
                        <p className="font-semibold text-[#111827]">
                          {s.firstName} {s.lastName}
                        </p>
                        <p className="text-[11.5px] text-[#6B7280]">{s.className}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-[#111827]">
                          {truncateTwoDecimals(s.termAverage)}%
                        </p>
                        <p className="text-[11.5px] text-[#6C47FF]">{computedPos}</p>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}

      {/* 6. REPORT CARDS & BROADSHEETS */}
      {subTab === 'report-cards' && previewStudent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#111827]">Publish &amp; Batch Controls</h2>

            {/* Out-of-date version warning if approved correction exists on a published class */}
            {corrections.some(
              (c) => c.status === 'Approved' && publishedClasses.includes(c.className)
            ) && (
              <div className="p-3 rounded-[14px] bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[12px] space-y-1.5">
                <p className="font-semibold inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Published Report Out-of-Date Warning
                </p>
                <p>
                  An approved mark correction changed scores after class report cards were published. Republish affected classes to push the updated PDF.
                </p>
              </div>
            )}

            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Next-Term Resumption Date
              </label>
              <input
                type="date"
                value={nextTermDate}
                onChange={(e) => setNextTermDate(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
              />
            </div>

            <div>
              <span className="block text-[11.5px] font-medium text-[#4B5563] mb-1.5">
                Publish / Withdraw by Class (With Blockers &amp; Parent Open Count)
              </span>
              <div className="space-y-2">
                {classes.filter((c) => !c.archived).map((c) => {
                  const isPub = publishedClasses.includes(c.name);
                  const classPendingMarks = marksSubmissions.filter(
                    (m) => m.className === c.name && m.status !== 'Approved' && m.status !== 'Published'
                  );
                  const unpaidCount = students.filter(
                    (s) => s.className === c.name && !s.feeCleared
                  ).length;
                  const parentOpenedCount = isPub ? Math.max(0, c.enrolled - 6) : 0;

                  return (
                    <div
                      key={c.id}
                      className="p-3 rounded-[12px] bg-[#F4F5F8] space-y-1.5 text-[12.5px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-[#111827]">{c.name}</span>
                          {isPub && (
                            <span className="ml-2 text-[11px] text-[#059669] tabular-nums">
                              Opened by {parentOpenedCount}/{c.enrolled} parents
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onPublishClassReports(c.name, !isPub)}
                          className={`px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                            isPub ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#0D0C22] text-white'
                          }`}
                        >
                          {isPub ? 'Published (Withdraw)' : 'Publish Class (MFA)'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                        {classPendingMarks.length > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] font-medium">
                            Blocker: {classPendingMarks.length} unapproved mark sheet(s)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669]">
                            Marks Approved
                          </span>
                        )}
                        {settings.holdReportCardsForFees && unpaidCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] font-medium tabular-nums">
                            Fee Hold Active ({unpaidCount} student balance)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                  onToast('Opened print view for Term 1 report cards');
                }}
                className="px-3.5 py-2 rounded-full bg-[#F4F5F8] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Batch Print
              </button>
              <button
                type="button"
                onClick={() => setSubTab('broadsheets')}
                className="px-3.5 py-2 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                Open Interactive Broadsheets
              </button>
              <button
                type="button"
                onClick={handleExportBroadsheet}
                className="px-3.5 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Quick CSV Export
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F3F4F6]">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">Report Card Preview</h2>
                <p className="text-[12px] text-[#6B7280]">
                  {settings.schoolName} · Term 1 · {settings.docFooterText}
                </p>
              </div>
              <select
                value={previewStudent.id}
                onChange={(e) => setPreviewStudentId(e.target.value)}
                className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12.5px]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName} ({s.className})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 p-4 rounded-[16px] border border-[#ECEEF2] space-y-3">
              <div className="flex justify-between text-[13px]">
                <span>
                  <strong>Student:</strong> {previewStudent.firstName} {previewStudent.lastName}
                </span>
                <span className="tabular-nums">
                  <strong>Position:</strong>{' '}
                  {settings.positionRule === 'Hidden from Parents'
                    ? 'Hidden (Parent Rule)'
                    : livePositionsMap[previewStudent.id] ?? previewStudent.classPosition}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12.5px] bg-[#F4F5F8] p-3 rounded-[10px] tabular-nums">
                <div>
                  <span className="text-[#6B7280] block">Term Average</span>
                  <strong>{truncateTwoDecimals(previewStudent.termAverage)}%</strong>
                </div>
                <div>
                  <span className="text-[#6B7280] block">Attendance</span>
                  <strong>{previewStudent.attendanceRate}%</strong>
                </div>
                <div>
                  <span className="text-[#6B7280] block">Next Term</span>
                  <strong>{nextTermDate}</strong>
                </div>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Headteacher Remark
                </label>
                <input
                  type="text"
                  value={headRemark}
                  onChange={(e) => setHeadRemark(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 6B. CLASS & SUBJECT BROADSHEETS */}
      {subTab === 'broadsheets' && (
        <BroadsheetsView
          terms={terms}
          classes={classes}
          subjects={subjects}
          gradingBands={gradingBands}
          marksSubmissions={marksSubmissions}
          students={students}
          schoolName={schoolName}
          onToast={onToast}
        />
      )}

      {/* 7. ATTENDANCE REGISTERS, CORRECTIONS & REGISTER SETTINGS */}
      {subTab === 'attendance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
              <h2 className="text-[16px] font-semibold text-[#111827]">
                Daily Class Registers (Today)
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5 mb-4">
                Mode: {settings.registerMode} · Late cut-off: {settings.lateCutoff} ·{' '}
                {settings.correctionWindowMins}-min correction window.
              </p>
              <div className="divide-y divide-[#F3F4F6] text-[13px]">
                {registers.map((r) => (
                  <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#111827]">{r.className}</p>
                      <p className="text-[11.5px] text-[#6B7280]">
                        {r.teacher} · {r.markedAt}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      {r.status === 'Marked' ? (
                        <span className="text-[12px] text-[#374151]">
                          P: {r.present} · L: {r.late} · A: {r.absent}
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToast(`Sent register reminder to ${r.teacher}`)}
                            className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[11.5px] font-medium cursor-pointer"
                          >
                            Missing · Remind
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkRegisterVerified(r.id)}
                            className="px-3 py-1 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#111827] text-[11.5px] font-medium cursor-pointer"
                          >
                            Verify Offline
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCoverRegisterId(r.id);
                          setCoverMarks({});
                          setCoverNote('');
                        }}
                        className="px-3 py-1 rounded-full bg-[#F1EFFD] hover:bg-[#E5E0FC] text-[#5B3DF5] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3 h-3" />
                        Take / Edit (Cover)
                      </button>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          r.status === 'Marked'
                            ? 'bg-[#ECFDF5] text-[#059669]'
                            : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-5 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
              <h2 className="text-[16px] font-semibold text-[#111827]">
                Post-Window Attendance Corrections
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5 mb-4">
                Approve or reject register edits submitted after the {settings.correctionWindowMins}-min window.
              </p>
              <div className="space-y-3">
                {attendanceCorrections.map((ac) => (
                  <div key={ac.id} className="p-4 rounded-[14px] border border-[#ECEEF2] space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-[13px] text-[#111827]">
                        {ac.studentName} ({ac.className})
                      </span>
                      <span className="text-[11px] font-medium text-[#B45309]">{ac.status}</span>
                    </div>
                    <p className="text-[12px] text-[#374151]">
                      {ac.date}: {ac.fromState} → <strong>{ac.toState}</strong>
                    </p>
                    <p className="text-[11.5px] text-[#6B7280]">{ac.reason}</p>
                    {ac.status === 'Pending' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onResolveAttendanceCorrection(ac.id, false)}
                          className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#E11D48] text-[12px] font-medium cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolveAttendanceCorrection(ac.id, true)}
                          className="px-3 py-1 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                        >
                          Approve
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Class Attendance Calendar, Absence Follow-up Tracker & Staff Attendance Summary (§8) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-5 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[#111827] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#6C47FF]" />
                  Class Attendance Calendar (Last 10 Days)
                </h3>
              </div>
              <div className="space-y-2 text-[12px] tabular-nums">
                {registers.map((r) => (
                  <div
                    key={`cal-${r.id}`}
                    className="p-2.5 rounded-[12px] bg-[#F4F5F8] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-[#111827] w-20">{r.className}</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => {
                        const isMissed = d === 10 && r.status === 'Pending';
                        return (
                          <span
                            key={d}
                            title={`Day ${d}: ${isMissed ? 'Pending' : 'Submitted'}`}
                            className={`w-4 h-4 rounded-[4px] ${
                              isMissed ? 'bg-[#FB7185]' : 'bg-[#10B981]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-4 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
              <h3 className="text-[15px] font-semibold text-[#111827]">
                Absence Follow-Up Tracker ({absenceFollowUps.filter((f) => !f.followedUp).length} Open)
              </h3>
              <div className="space-y-2">
                {absenceFollowUps.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-[12px] border border-[#ECEEF2] flex items-start justify-between gap-2 text-[12px]"
                  >
                    <div>
                      <p className="font-semibold text-[#111827]">
                        {f.studentName} · {f.className}
                      </p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">{f.pattern}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleAbsenceFollowUp(f.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 cursor-pointer ${
                        f.followedUp
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {f.followedUp ? 'Followed Up' : 'Mark Followed-Up'}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-3 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
              <h3 className="text-[15px] font-semibold text-[#111827] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#6C47FF]" />
                Staff Attendance (HR View)
              </h3>
              <div className="space-y-2 text-[12px]">
                {staff.map((stf) => (
                  <div
                    key={stf.id}
                    className="p-2.5 rounded-[12px] bg-[#F4F5F8] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#111827] truncate">{stf.name}</p>
                      <p className="text-[10.5px] text-[#6B7280] truncate">{stf.department}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium shrink-0 ${
                        stf.status === 'On Duty'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}
                    >
                      {stf.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-[#111827]">
                  Attendance Register Policy & Absence Reasons
                </h3>
                <p className="text-[12px] text-[#6B7280]">
                  Configure daily vs. per-period taking, late cut-off time, and permitted absence reasons.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateAttendanceRules({
                    registerMode: regMode,
                    lateCutoff: lateCutoffDraft.trim() || '08:20 AM',
                    correctionWindowMins: Number(corrWindowDraft) || 30,
                    absenceReasons: reasonsDraft,
                  })
                }
                className="px-4 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
              >
                Save Attendance Rules
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Register Mode
                </label>
                <select
                  value={regMode}
                  onChange={(e) =>
                    setRegMode(e.target.value as SchoolSettingsState['registerMode'])
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  <option value="Daily Register">Daily Register</option>
                  <option value="Per-Period Register">Per-Period Register</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Late Cut-Off Time
                </label>
                <input
                  type="text"
                  value={lateCutoffDraft}
                  onChange={(e) => setLateCutoffDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Teacher Edit Window (Minutes)
                </label>
                <input
                  type="number"
                  value={corrWindowDraft}
                  onChange={(e) => setCorrWindowDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
            </div>

            <div>
              <span className="block text-[11.5px] font-medium text-[#4B5563] mb-1.5">
                Standard Absence Reasons
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {reasonsDraft.map((reason) => (
                  <span
                    key={reason}
                    className="px-3 py-1 rounded-full bg-[#F4F5F8] text-[12px] text-[#111827] inline-flex items-center gap-1.5"
                  >
                    {reason}
                    <button
                      type="button"
                      onClick={() =>
                        setReasonsDraft((prev) => prev.filter((item) => item !== reason))
                      }
                      className="text-[#6B7280] hover:text-[#E11D48] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <div className="inline-flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newReasonDraft}
                    onChange={(e) => setNewReasonDraft(e.target.value)}
                    placeholder="Add reason..."
                    className="px-3 py-1 rounded-full bg-[#F4F5F8] text-[12px] w-36"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newReasonDraft.trim()) return;
                      if (!reasonsDraft.includes(newReasonDraft.trim())) {
                        setReasonsDraft((prev) => [...prev, newReasonDraft.trim()]);
                      }
                      setNewReasonDraft('');
                    }}
                    className="px-3 py-1 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11.5px] font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 8. TERM CLOSING CHECKLIST */}
      {subTab === 'term-closing' && (
        <TermClosingView
          terms={terms}
          classes={classes}
          marksSubmissions={marksSubmissions}
          corrections={corrections}
          registers={registers}
          attendanceCorrections={attendanceCorrections}
          feeRequests={feeRequests}
          students={students}
          publishedClasses={publishedClasses}
          openImportsCount={openImportsCount}
          termClosing={termClosing}
          onUpdateTermClosingItem={onUpdateTermClosingItem}
          onLockTerm={onLockTermFromChecklist}
          onRequestUnlockTerm={onRequestUnlockTerm}
          onRemindTeacher={onRemindTeacher}
          onMarkRegisterVerified={onMarkRegisterVerified}
          onPublishAllClasses={onPublishAllClasses}
          onNavigateSubTab={(tab) => setSubTab(tab)}
          onToast={onToast}
        />
      )}

      {/* COVER-MODE CLASS REGISTER MODAL (§8 — Excludes Withdrawn/Graduated) */}
      {coverRegister && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0C22]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCoverRegisterId(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E8EAF0] shadow-2xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6]">
              <div>
                <h3 className="text-[16px] font-semibold text-[#111827]">
                  Take / Edit Register (Cover Mode) · {coverRegister.className}
                </h3>
                <p className="text-[12px] text-[#6B7280]">
                  Withdrawn and graduated learners are automatically excluded from active roll call.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoverRegisterId(null)}
                className="w-8 h-8 rounded-full bg-[#F4F5F8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {coverClassStudents.length === 0 ? (
              <p className="text-[12.5px] text-[#6B7280] py-4">
                No active students currently listed in sample roster for {coverRegister.className}; saving will mark today&apos;s cover register with recorded counts.
              </p>
            ) : (
              <div className="space-y-2.5">
                {coverClassStudents.map((st) => {
                  const entry = coverMarks[st.id] ?? { state: 'Present', reason: '' };
                  return (
                    <div
                      key={st.id}
                      className="p-3 rounded-[14px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-2 text-[12.5px]"
                    >
                      <div>
                        <p className="font-semibold text-[#111827]">
                          {st.firstName} {st.lastName}
                        </p>
                        <p className="text-[11px] text-[#6B7280] tabular-nums">
                          {st.admissionNo} · Status: {st.status}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={entry.state}
                          onChange={(e) =>
                            setCoverMarks((prev) => ({
                              ...prev,
                              [st.id]: {
                                state: e.target.value as 'Present' | 'Late' | 'Absent' | 'Excused',
                                reason: entry.reason,
                              },
                            }))
                          }
                          className="px-2.5 py-1 rounded-full bg-white text-[12px] font-medium"
                        >
                          <option value="Present">Present</option>
                          <option value="Late">Late</option>
                          <option value="Absent">Absent</option>
                          <option value="Excused">Excused</option>
                        </select>
                        {(entry.state === 'Absent' ||
                          entry.state === 'Late' ||
                          entry.state === 'Excused') && (
                          <select
                            value={entry.reason}
                            onChange={(e) =>
                              setCoverMarks((prev) => ({
                                ...prev,
                                [st.id]: { state: entry.state, reason: e.target.value },
                              }))
                            }
                            className="px-2.5 py-1 rounded-full bg-white text-[11.5px]"
                          >
                            <option value="">Select reason...</option>
                            {settings.absenceReasons.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Cover / Edit Note (Logged in Audit Trail)
              </label>
              <input
                type="text"
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
                placeholder="e.g. Covering for absent class teacher..."
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCoverRegisterId(null)}
                className="px-4 py-2 rounded-full bg-[#F4F5F8] text-[12.5px] font-medium text-[#374151] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  let present = 0;
                  let late = 0;
                  let absent = 0;
                  if (coverClassStudents.length > 0) {
                    coverClassStudents.forEach((st) => {
                      const state = (coverMarks[st.id]?.state ?? 'Present');
                      if (state === 'Present') present += 1;
                      else if (state === 'Late') late += 1;
                      else absent += 1;
                    });
                  } else {
                    present = 30;
                  }
                  const coverEntries =
                    coverClassStudents.length > 0
                      ? coverClassStudents.map((st) => {
                          const state = coverMarks[st.id]?.state ?? 'Present';
                          return {
                            studentId: st.id,
                            status:
                              state === 'Late'
                                ? ('late' as const)
                                : state === 'Absent'
                                ? ('absent' as const)
                                : state === 'Excused'
                                ? ('excused' as const)
                                : ('present' as const),
                            reason: coverMarks[st.id]?.reason || undefined,
                          };
                        })
                      : undefined;
                  onSaveClassRegister(
                    coverRegister.id,
                    { present, late, absent },
                    coverNote.trim() || 'Recorded via Headteacher cover mode',
                    coverEntries
                  );
                  setCoverRegisterId(null);
                }}
                className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
              >
                Save Register
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
