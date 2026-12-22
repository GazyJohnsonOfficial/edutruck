import React, { useState, useMemo } from 'react';
import {
  Upload,
  AlertTriangle,
  CalendarCheck,
  FileSpreadsheet,
  GraduationCap,
  Clock,
  BookOpen,
  Award,
  Bell,
  ArrowUpRight,
  Sun,
  X,
} from 'lucide-react';
import type {
  AssessmentDef,
  ChartPoint,
  ClassAssignment,
  CorrectionRequest,
  DailyRegister,
  GradingBand,
  MarksSet,
  SchoolNotice,
  Student,
  StudentAlert,
  StudentMarkEntry,
  SubjectCompleteness,
  TeacherTask,
} from '../types/teacher';
import { calculateClassStats } from '../utils/marksCalculations';
import { getWelcomeGreeting } from '../utils/portalLogic';
import type { NavPageKey } from './SidebarNav';

interface TeacherDashboardProps {
  teacherTitle: string;
  currentTerm: string | null;
  assignments: ClassAssignment[];
  currentAssignment: ClassAssignment | null;
  onSelectAssignment: (assignment: ClassAssignment) => void;
  onNavigate: (page: NavPageKey) => void;
  tasks: TeacherTask[];
  notices: SchoolNotice[];
  alerts: StudentAlert[];
  marksSets: MarksSet[];
  marks: StudentMarkEntry[];
  assessments: AssessmentDef[];
  gradingBands: GradingBand[];
  students: Student[];
  subjectsCompleteness: SubjectCompleteness[];
  dailyRegister: DailyRegister | null;
  corrections: CorrectionRequest[];
  chartSeries: ChartPoint[];
  isClassTeacher: boolean;
  onOpenPdfExport: () => void;
}

const SUBJECT_MONOGRAM_COLORS = [
  'bg-blue-50 text-blue-600',
  'bg-emerald-50 text-emerald-700',
  'bg-amber-50 text-amber-700',
  'bg-rose-50 text-rose-600',
  'bg-indigo-50 text-indigo-600',
];

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  teacherTitle,
  currentTerm,
  assignments,
  currentAssignment,
  onSelectAssignment,
  onNavigate,
  tasks,
  notices,
  alerts,
  marksSets,
  marks,
  assessments,
  gradingBands,
  students,
  subjectsCompleteness,
  dailyRegister,
  corrections,
  chartSeries,
  isClassTeacher,
  onOpenPdfExport,
}) => {
  const [timeScope, setTimeScope] = useState<'today' | 'week' | 'term'>('term');
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(true);

  const welcome = useMemo(
    () => getWelcomeGreeting(new Date().getHours(), teacherTitle, currentTerm),
    [teacherTitle, currentTerm],
  );

  const classStats = useMemo(
    () => calculateClassStats(students, marks, assessments, gradingBands),
    [students, marks, assessments, gradingBands],
  );

  const registerEntries = Object.values(dailyRegister?.entries ?? {});
  const presentOrLate = registerEntries.filter(
    (e) => e.status === 'present' || e.status === 'late' || e.status === 'excused',
  ).length;
  const absentCount = registerEntries.filter((e) => e.status === 'absent').length;
  const attendanceRate =
    students.length > 0 && registerEntries.length > 0
      ? Math.round((presentOrLate / students.length) * 100)
      : null;

  const marksCompletionPct =
    students.length > 0 && assessments.length > 0
      ? Math.round((classStats.enteredCount / students.length) * 100)
      : 0;

  const returnedSets = marksSets.filter((s) => s.status === 'returned');
  const pendingCorrections = corrections.filter((c) => c.status === 'pending');

  const readinessScore = useMemo(() => {
    if (assignments.length === 0) return 0;
    const attPart = attendanceRate ?? 0;
    const retPenalty = returnedSets.length * 10;
    const raw = Math.round(marksCompletionPct * 0.55 + attPart * 0.45 - retPenalty);
    return Math.min(100, Math.max(0, raw));
  }, [assignments.length, marksCompletionPct, attendanceRate, returnedSets.length]);

  const readinessLabel =
    assignments.length === 0
      ? 'Awaiting Setup'
      : readinessScore >= 80
        ? 'Good'
        : readinessScore >= 60
          ? 'Fair'
          : 'Attention';

  const activeBars = useMemo(() => {
    if (timeScope === 'today') return chartSeries.slice(-6);
    if (timeScope === 'week') return chartSeries.slice(-7);
    return chartSeries;
  }, [chartSeries, timeScope]);

  const dashboardAlerts = useMemo(() => {
    const items: {
      id: string;
      title: string;
      meta: string;
      icon: 'returned' | 'alert' | 'deadline' | 'notice';
      target: NavPageKey;
    }[] = [];

    if (returnedSets.length > 0) {
      const first = returnedSets[0]!;
      items.push({
        id: `ret-${first.id}`,
        title: `Returned marks: ${first.className} (${first.subjectName})`,
        meta: first.reviewComment || 'Reviewer feedback attached',
        icon: 'returned',
        target: 'returned_marks',
      });
    }

    if (isClassTeacher && alerts.length > 0) {
      const a = alerts[0]!;
      items.push({
        id: a.id,
        title: `${a.studentName} · ${a.className}`,
        meta: a.detail,
        icon: 'alert',
        target: 'student_alerts',
      });
    }

    if (currentAssignment) {
      items.push({
        id: `deadline-${currentAssignment.id}`,
        title:
          assessments.length === 0
            ? `No assessments configured for ${currentAssignment.subjectName}`
            : classStats.blankCount > 0
              ? `${classStats.blankCount} student(s) missing marks in ${currentAssignment.className}`
              : `${currentAssignment.className} marks ready to submit`,
        meta: currentAssignment.nextMarksDeadline
          ? `Deadline ${currentAssignment.nextMarksDeadline}`
          : currentAssignment.subjectName,
        icon: 'deadline',
        target: 'marks_grid',
      });
    }

    if (notices.length > 0) {
      const n = notices[0]!;
      items.push({
        id: n.id,
        title: n.title,
        meta: n.sentAt ? new Date(n.sentAt).toLocaleDateString() : 'Staff notice',
        icon: 'notice',
        target: 'noticeboard',
      });
    }

    return items.slice(0, 4);
  }, [
    returnedSets,
    isClassTeacher,
    alerts,
    currentAssignment,
    assessments.length,
    classStats.blankCount,
    notices,
  ]);

  const circumference = 2 * Math.PI * 42;
  const strokeOffset = circumference * (1 - readinessScore / 100);

  return (
    <div className="space-y-4">
      {showWelcome && (
        <div className="bg-white rounded-[20px] px-5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-neutral-950 truncate">
                {welcome.greeting}
              </div>
              <div className="text-[12px] text-neutral-500 truncate">
                {welcome.subtitle} · {tasks.length} pending {tasks.length === 1 ? 'task' : 'tasks'}
                {returnedSets.length > 0 ? ` · ${returnedSets.length} returned mark set` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="px-3.5 py-1.5 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium text-neutral-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              View Tasks &amp; Calendar
            </button>
            <button
              type="button"
              onClick={() => setShowWelcome(false)}
              aria-label="Dismiss welcome greeting"
              className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Title & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 pt-0.5">
        <div className="flex items-baseline gap-3 min-w-0">
          <h1 className="text-[26px] sm:text-[32px] font-semibold text-neutral-950 tracking-[-0.025em] leading-none">
            Dashboard
          </h1>
          <span className="hidden md:inline text-[12.5px] text-neutral-500 font-normal truncate">
            {currentAssignment
              ? `${currentAssignment.className} · ${currentAssignment.subjectName}`
              : 'No classes assigned yet'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-[13px] font-medium">
            {(['today', 'week', 'term'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setTimeScope(scope)}
                className={`px-4 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  timeScope === scope
                    ? 'bg-black text-white font-semibold'
                    : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                }`}
              >
                {scope === 'today' ? 'Recent' : scope === 'week' ? '7 Days' : currentTerm || 'Term'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenPdfExport}
            disabled={!currentAssignment}
            className="px-4 py-2 bg-black hover:bg-neutral-800 disabled:opacity-45 text-white rounded-full text-[13px] font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Row — 4 Direct Cards on #f5f6f7 Surface */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left bg-white hover:bg-neutral-50/80 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between min-h-[176px] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[17px] font-semibold text-neutral-950 tracking-[-0.02em] whitespace-nowrap">
              Term Readiness
            </span>
            <span
              className={`px-2.5 py-0.5 text-[11px] font-semibold text-white rounded-full whitespace-nowrap shrink-0 ${
                assignments.length === 0
                  ? 'bg-neutral-600'
                  : readinessScore >= 80
                    ? 'bg-[#22a028]'
                    : readinessScore >= 60
                      ? 'bg-amber-500'
                      : 'bg-rose-600'
              }`}
            >
              {readinessLabel}
            </span>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-[96px] h-[96px] flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  stroke="#efefef"
                  strokeWidth="4"
                  fill="transparent"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  stroke="#22a028"
                  strokeWidth="4"
                  fill="transparent"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="tabular-nums leading-none">
                  <span className="text-[26px] font-semibold text-neutral-950 tracking-tight">
                    {readinessScore}
                  </span>
                  <span className="text-[12px] text-neutral-500 font-medium">/100</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[12.5px] font-medium text-neutral-800">
              {tasks.length} {tasks.length === 1 ? 'task needs' : 'tasks need'} attention
            </div>
            <p className="text-[11.5px] text-neutral-500 leading-snug">
              {assignments.length === 0
                ? 'Awaiting teaching assignments from Administration.'
                : `${returnedSets.length} returned mark set(s) · ${classStats.blankCount} incomplete student(s)`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('performance_subject')}
          className="text-left rounded-[22px] p-5 text-white relative overflow-hidden flex flex-col justify-between min-h-[176px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-transform hover:scale-[1.01] cursor-pointer"
          style={{
            background: 'radial-gradient(circle at 50% 42%, #399e3f 0%, #66b868 52%, #cae6c7 100%)',
          }}
        >
          <div className="flex items-start justify-between relative z-10">
            <span className="text-[14px] font-medium text-white/95">Class Average</span>
            <div className="w-8 h-8 rounded-[10px] bg-white/25 backdrop-blur-xs flex items-center justify-center text-white">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>

          <div className="space-y-1.5 relative z-10">
            <div className="text-[34px] font-semibold tracking-[-0.02em] leading-none tabular-nums">
              {classStats.enteredCount > 0 ? `${classStats.classAverageDisplay}%` : '—'}
            </div>
            <div className="text-[13px] font-medium text-white/95 tabular-nums">
              {classStats.enteredCount > 0
                ? `Pass rate ${classStats.passRate}% · ${classStats.enteredCount} scored`
                : 'No completed scores yet'}
            </div>
            <div className="text-[12px] text-white/80">
              {currentAssignment ? currentAssignment.subjectCode : 'Assigned subject'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isClassTeacher ? 'daily_register' : 'period_register')}
          className="text-left rounded-[22px] p-5 text-white relative overflow-hidden flex flex-col justify-between min-h-[176px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-transform hover:scale-[1.01] cursor-pointer"
          style={{
            background: 'radial-gradient(circle at 50% 42%, #e45ca0 0%, #ee83ba 52%, #f7cfe4 100%)',
          }}
        >
          <div className="flex items-start justify-between relative z-10">
            <span className="text-[14px] font-medium text-white/95">Attendance</span>
            <div className="w-8 h-8 rounded-[10px] bg-white/25 backdrop-blur-xs flex items-center justify-center text-white">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>

          <div className="space-y-1.5 relative z-10">
            <div className="text-[34px] font-semibold tracking-[-0.02em] leading-none tabular-nums">
              {attendanceRate !== null ? `${attendanceRate}%` : '—'}
            </div>
            <div className="text-[13px] font-medium text-white/95 tabular-nums">
              {attendanceRate !== null
                ? `${presentOrLate}/${students.length} present · ${absentCount} absent`
                : students.length === 0
                  ? 'No enrolled students yet'
                  : 'Register not taken for date'}
            </div>
            <div className="text-[12px] text-white/80">
              {isClassTeacher ? 'Daily class register' : 'Subject lesson attendance'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('marks_grid')}
          className="text-left rounded-[22px] p-5 text-white relative overflow-hidden flex flex-col justify-between min-h-[176px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-transform hover:scale-[1.01] cursor-pointer"
          style={{
            background: 'radial-gradient(circle at 50% 42%, #f37b31 0%, #f89f64 52%, #fbe0cb 100%)',
          }}
        >
          <div className="flex items-start justify-between relative z-10">
            <span className="text-[14px] font-medium text-white/95">Marks Entered</span>
            <div className="w-8 h-8 rounded-[10px] bg-white/25 backdrop-blur-xs flex items-center justify-center text-white">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
          </div>

          <div className="space-y-1.5 relative z-10">
            <div className="text-[34px] font-semibold tracking-[-0.02em] leading-none tabular-nums">
              {classStats.enteredCount}/{students.length}
            </div>
            <div className="text-[13px] font-medium text-white/95 tabular-nums">
              {marksCompletionPct}% complete · {pendingCorrections.length} correction
            </div>
            <div className="text-[12px] text-white/80">
              {currentAssignment?.nextMarksDeadline
                ? `Due ${currentAssignment.nextMarksDeadline}`
                : `${assessments.length} assessment(s)`}
            </div>
          </div>
        </button>
      </div>

      {/* Row 2: Live Attendance Trend & Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 min-w-0 bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[16px] font-semibold text-neutral-950 tracking-[-0.01em]">
                Attendance trend (recorded days)
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-neutral-500 mt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#107c10] inline-block" />
                  <span>Present / Late / Excused (%)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ec6fa8] inline-block" />
                  <span>Unrecorded / Absent margin</span>
                </span>
              </div>
            </div>
          </div>

          {activeBars.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 rounded-2xl bg-[#f5f6f7] text-center">
              <p className="text-[13.5px] font-medium text-neutral-700">
                No attendance history recorded yet
              </p>
              <p className="text-[12px] text-neutral-500 mt-1 max-w-md">
                Daily attendance rates across your assigned classes will plot here automatically as
                registers are saved.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="relative pt-1 min-w-[460px]">
                <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between pointer-events-none text-[11px] text-neutral-400 tabular-nums">
                  {['100%', '75%', '50%', '25%', '0%'].map((tick, idx) => (
                    <div key={tick} className="flex items-center gap-3">
                      <span className="w-8 text-right">{tick}</span>
                      <div
                        className={`flex-1 ${
                          idx === 4 ? 'border-b border-neutral-200' : 'border-b border-neutral-100'
                        }`}
                      />
                    </div>
                  ))}
                </div>

                <div className="ml-11 h-[176px] relative flex items-end justify-around px-2">
                  {activeBars.map((bar, idx) => {
                    const attPct = Number(bar.attendanceRate ?? 0);
                    const gapPct = Math.max(0, 100 - attPct);
                    const greenPx = Math.max(10, Math.round((attPct / 100) * 158));
                    const pinkPx = Math.max(4, Math.round((gapPct / 100) * 158));
                    const isHovered = hoveredBarIdx === idx;

                    return (
                      <div
                        key={bar.label}
                        onMouseEnter={() => setHoveredBarIdx(idx)}
                        onMouseLeave={() => setHoveredBarIdx(null)}
                        className="flex flex-col items-center justify-end h-full relative z-10"
                        style={{ width: '16px' }}
                      >
                        {gapPct > 0 && (
                          <>
                            <div
                              className={`w-[12px] rounded-full transition-opacity ${
                                isHovered ? 'bg-[#d94d90]' : 'bg-[#ec6fa8]'
                              }`}
                              style={{ height: `${pinkPx}px` }}
                            />
                            <div className="h-[3px]" />
                          </>
                        )}
                        <div
                          className={`w-[12px] rounded-full transition-opacity ${
                            isHovered ? 'bg-[#0b660b]' : 'bg-[#107c10]'
                          }`}
                          style={{ height: `${greenPx}px` }}
                        />

                        {isHovered && (
                          <div className="absolute -top-14 left-1/2 -translate-x-1/2 bg-neutral-950 text-white text-[11px] py-1.5 px-2.5 rounded-xl whitespace-nowrap shadow-lg pointer-events-none z-30 tabular-nums">
                            <div className="font-semibold">{bar.label}</div>
                            <div className="text-neutral-300">
                              {bar.presentCount}/{bar.totalCount} present ({attPct}%)
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="ml-11 flex items-center justify-around pt-2.5 text-[11px] text-neutral-400 px-2 tabular-nums">
                  {activeBars.map((b) => (
                    <span key={b.label}>{b.axisLabel}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 min-w-0 bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3">
              <h2 className="text-[16px] font-semibold text-neutral-950 tracking-[-0.01em]">
                Recent alerts &amp; tasks
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-[12.5px] font-medium text-neutral-500 hover:text-black cursor-pointer"
              >
                View all
              </button>
            </div>

            {dashboardAlerts.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-neutral-400">
                No pending alerts, returned sets, or deadlines right now.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {dashboardAlerts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.target)}
                    className="w-full py-3 flex items-start gap-3 text-left hover:bg-neutral-50/80 rounded-xl px-1.5 -mx-1.5 transition-colors cursor-pointer group"
                  >
                    <div className="w-9 h-9 rounded-[11px] bg-[#f4f5f6] text-neutral-800 flex items-center justify-center shrink-0 mt-0.5">
                      {item.icon === 'returned' && <Clock className="w-4 h-4" />}
                      {item.icon === 'alert' && <AlertTriangle className="w-4 h-4" />}
                      {item.icon === 'deadline' && <FileSpreadsheet className="w-4 h-4" />}
                      {item.icon === 'notice' && <Bell className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-neutral-900 group-hover:text-black leading-snug line-clamp-1">
                        {item.title}
                      </div>
                      <div className="text-[11.5px] text-neutral-400 mt-0.5 truncate">
                        {item.meta}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 mt-2 border-t border-neutral-100 flex items-center justify-between text-[12px]">
            <span className="text-neutral-500">
              Pending tasks:{' '}
              <strong className="text-neutral-900 tabular-nums">{tasks.length}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="font-semibold text-neutral-900 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Open My Tasks</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Bottom Two Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-neutral-950 tracking-[-0.01em]">
              My assigned classes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('class_list')}
              className="text-[12.5px] font-medium text-neutral-500 hover:text-black cursor-pointer"
            >
              View all
            </button>
          </div>

          {assignments.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-neutral-400">
              No teaching assignments configured yet. Ask your School Administrator to assign
              classes and subjects.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="text-neutral-400 text-[12px] font-medium border-b border-neutral-100">
                    <th className="pb-2.5 font-medium">Class &amp; Subject</th>
                    <th className="pb-2.5 font-medium text-center">Students</th>
                    <th className="pb-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {assignments.map((asg, idx) => (
                    <tr
                      key={asg.id}
                      onClick={() => {
                        onSelectAssignment(asg);
                        onNavigate(
                          asg.marksStatus === 'returned' ? 'returned_marks' : 'marks_grid',
                        );
                      }}
                      className="hover:bg-neutral-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-[11px] bg-[#f4f5f6] text-neutral-800 flex items-center justify-center shrink-0">
                            {idx === 0 ? (
                              <BookOpen className="w-4 h-4" />
                            ) : idx === 1 ? (
                              <Award className="w-4 h-4" />
                            ) : (
                              <GraduationCap className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-neutral-950 truncate">
                              {asg.className} · {asg.subjectName}
                            </div>
                            <div className="text-[11.5px] text-neutral-400 truncate">
                              {asg.subjectCode}
                              {asg.isClassTeacher ? ' · Form Teacher' : ' · Subject Teacher'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-center text-neutral-700 font-medium tabular-nums">
                        {asg.studentCount}
                      </td>
                      <td className="py-3 text-right font-medium capitalize">
                        <span
                          className={
                            asg.marksStatus === 'returned'
                              ? 'text-rose-600'
                              : asg.marksStatus === 'submitted' || asg.marksStatus === 'approved'
                                ? 'text-[#16a34a]'
                                : 'text-neutral-900'
                          }
                        >
                          {asg.marksStatus === 'returned' ? 'Returned · Fix now' : asg.marksStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-neutral-950 tracking-[-0.01em]">
              {isClassTeacher
                ? `${currentAssignment?.className ?? 'Form Class'} subject marks`
                : 'My marks submissions'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(isClassTeacher ? 'class_review' : 'submissions')}
              className="text-[12px] text-neutral-400 hover:text-black font-medium cursor-pointer"
            >
              View workflow →
            </button>
          </div>

          {isClassTeacher ? (
            subjectsCompleteness.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-neutral-400">
                No subjects assigned to this form class yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="text-neutral-400 text-[12px] font-medium border-b border-neutral-100">
                      <th className="pb-2.5 font-medium">Subject</th>
                      <th className="pb-2.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {subjectsCompleteness.slice(0, 5).map((sub, idx) => (
                      <tr
                        key={sub.classSubjectId}
                        onClick={() => onNavigate('class_review')}
                        className="hover:bg-neutral-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-[10px] flex items-center justify-center font-bold text-[11px] shrink-0 ${
                                SUBJECT_MONOGRAM_COLORS[idx % SUBJECT_MONOGRAM_COLORS.length]
                              }`}
                            >
                              {sub.subjectName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-neutral-950 truncate">
                                {sub.subjectName}
                              </div>
                              <div className="text-[11.5px] text-neutral-400 truncate">
                                {sub.teacherName || 'Unassigned'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full capitalize ${
                              sub.status === 'approved'
                                ? 'bg-[#22a028] text-white'
                                : sub.status === 'returned'
                                  ? 'bg-rose-600 text-white'
                                  : sub.status === 'submitted'
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-amber-500 text-white'
                            }`}
                          >
                            {sub.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : marksSets.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-neutral-400">
              No mark sheets created for this term yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="text-neutral-400 text-[12px] font-medium border-b border-neutral-100">
                    <th className="pb-2.5 font-medium">Class &amp; Subject</th>
                    <th className="pb-2.5 font-medium text-center">Entered</th>
                    <th className="pb-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {marksSets.map((set, idx) => (
                    <tr
                      key={set.id}
                      onClick={() =>
                        onNavigate(set.status === 'returned' ? 'returned_marks' : 'submissions')
                      }
                      className="hover:bg-neutral-50/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-[10px] flex items-center justify-center font-bold text-[11px] shrink-0 ${
                              SUBJECT_MONOGRAM_COLORS[idx % SUBJECT_MONOGRAM_COLORS.length]
                            }`}
                          >
                            {set.subjectName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-neutral-950 truncate">
                              {set.className} · {set.subjectName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-center text-neutral-700 tabular-nums">
                        {set.enteredCount}/{set.totalExpected}
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full capitalize ${
                            set.status === 'approved'
                              ? 'bg-[#22a028] text-white'
                              : set.status === 'returned'
                                ? 'bg-rose-600 text-white'
                                : set.status === 'submitted'
                                  ? 'bg-neutral-900 text-white'
                                  : 'bg-amber-500 text-white'
                          }`}
                        >
                          {set.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
