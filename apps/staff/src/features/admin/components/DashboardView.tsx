/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  FileCheck2,
  Megaphone,
  Pause,
  Play,
  TrendingUp,
} from 'lucide-react';
import {
  formatCurrency,
  type AttendanceCorrectionItem,
  type AttendanceTrendPoint,
  type AttendanceRegisterRow,
  type CalendarEventItem,
  type FeeChangeRequest,
  type LinkVerificationItem,
  type MarkCorrectionRequest,
  type MarksSubmission,
  type NoticeItem,
  type RoleChangeRequest,
  type SchoolClass,
  type SchoolNavTab,
  type StaffMember,
  type StudentRecord,
} from '../data/schoolData';
import { AttendanceChart } from './AttendanceChart';

interface DashboardViewProps {
  periodScope: 'Today' | 'This Week' | 'Term 1';
  students: StudentRecord[];
  classes: SchoolClass[];
  staff: StaffMember[];
  registers: AttendanceRegisterRow[];
  marksSubmissions: MarksSubmission[];
  linkQueue: LinkVerificationItem[];
  corrections: MarkCorrectionRequest[];
  attendanceCorrections: AttendanceCorrectionItem[];
  roleRequests: RoleChangeRequest[];
  feeRequests: FeeChangeRequest[];
  notices: NoticeItem[];
  events: CalendarEventItem[];
  publishedClassesCount?: number;
  currentUserName?: string | undefined;
  feesCollectedToday?: number | undefined;
  trendData: Record<'1W' | '1M' | 'Term', AttendanceTrendPoint[]>;
  onNavigate: (tab: SchoolNavTab, subSection?: string) => void;
  onRemindTeacher: (submission: MarksSubmission) => void;
  onInlineApproveMarks: (id: string) => void;
  onInlineReturnMarks: (id: string) => void;
  onInlineVerifyLink: (id: string, approve: boolean) => void;
  onInlineResolveCorrection: (id: string, approve: boolean) => void;
  onInlineResolveAttendanceCorrection: (id: string, approve: boolean) => void;
  onInlineResolveRoleRequest: (id: string, action: 'Approve' | 'Reject' | 'Send to Owner') => void;
}

type InboxTaskType =
  | 'All'
  | 'Marks'
  | 'Links'
  | 'Corrections'
  | 'Attendance'
  | 'Roles'
  | 'Imports'
  | 'Fee Policy'
  | 'Closing';

type InboxAgeFilter = 'All' | 'Today' | '< 24h' | '> 24h';

interface InboxTaskRow {
  id: string;
  title: string;
  subtitle: string;
  type: Exclude<InboxTaskType, 'All'>;
  age: string;
  ageBucket: Exclude<InboxAgeFilter, 'All'>;
  statusText: string;
  tone: string;
  primaryLabel?: string;
  primaryAction?: () => void;
  secondaryLabel?: string;
  secondaryAction?: () => void;
  onOpen: () => void;
}

const MODULE_TEXT_TONE: Record<string, string> = {
  Marks: 'text-[#5B3DF5]',
  Links: 'text-[#B45309]',
  Corrections: 'text-[#0284C7]',
  Attendance: 'text-[#DC2626]',
  Roles: 'text-[#7E22CE]',
  Imports: 'text-[#4338CA]',
  'Fee Policy': 'text-[#059669]',
  Closing: 'text-[#475569]',
};

export function DashboardView({
  periodScope,
  students,
  classes,
  staff,
  registers,
  marksSubmissions,
  linkQueue,
  corrections,
  attendanceCorrections,
  roleRequests,
  feeRequests,
  notices,
  events,
  publishedClassesCount = 1,
  currentUserName,
  feesCollectedToday = 0,
  trendData,
  onNavigate,
  onRemindTeacher,
  onInlineApproveMarks,
  onInlineReturnMarks,
  onInlineVerifyLink,
  onInlineResolveCorrection,
  onInlineResolveAttendanceCorrection,
  onInlineResolveRoleRequest,
}: DashboardViewProps) {
  const [hoveredClassRow, setHoveredClassRow] = useState<string | null>(null);
  const [subjectChartMode, setSubjectChartMode] = useState<'scores' | 'completion'>('scores');
  const [rightPanelTab, setRightPanelTab] = useState<'readiness' | 'subjects'>('readiness');
  const [activeNoticeIdx, setActiveNoticeIdx] = useState(0);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [tickerHovered, setTickerHovered] = useState(false);
  const [tickerStyle, setTickerStyle] = useState<'marquee' | 'fade'>('marquee');
  const [inboxTypeFilter, setInboxTypeFilter] = useState<InboxTaskType>('All');
  const [inboxAgeFilter, setInboxAgeFilter] = useState<InboxAgeFilter>('All');

  const safeNoticeIdx = notices.length > 0 ? activeNoticeIdx % notices.length : 0;
  const activeNotice = notices[safeNoticeIdx];

  useEffect(() => {
    if (notices.length <= 1 || tickerPaused || tickerHovered) return;
    const timer = window.setInterval(() => {
      setActiveNoticeIdx((prev) => (prev + 1) % notices.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [notices.length, tickerPaused, tickerHovered]);

  const NOTICE_STATUS_TEXT: Record<NoticeItem['status'], string> = {
    Sent: 'text-[#059669]',
    Scheduled: 'text-[#5B3DF5]',
    Draft: 'text-[#B45309]',
  };

  const presentTotal = registers.reduce((acc, r) => acc + r.present, 0);
  const lateTotal = registers.reduce((acc, r) => acc + r.late, 0);
  const absentTotal = registers.reduce((acc, r) => acc + r.absent, 0);
  const totalMarked = Math.max(1, presentTotal + lateTotal + absentTotal);

  const baseAttendance = ((presentTotal + lateTotal) / totalMarked) * 100;
  const displayAttendance =
    periodScope === 'Today'
      ? baseAttendance.toFixed(1)
      : periodScope === 'This Week'
      ? '95.4'
      : '94.2';

  const missingRegisters = registers.filter((r) => r.status === 'Pending');
  const markedRegistersCount = registers.filter((r) => r.status === 'Marked').length;
  const absentStaffCount = staff.filter((s) => s.status === 'Absent Today').length;

  const pendingMarksList = marksSubmissions.filter(
    (m) => m.status === 'Submitted' || m.status === 'Reviewed'
  );
  const pendingMarksApproval = pendingMarksList.length;
  const lateSubmission = marksSubmissions.find((m) => m.status === 'Late');
  const pendingLinksList = linkQueue.filter((l) => l.status === 'Pending');
  const pendingLinks = pendingLinksList.length;
  const pendingCorrectionsList = corrections.filter((c) => c.status === 'Pending');
  const pendingAttCorrList = attendanceCorrections.filter((c) => c.status === 'Pending');
  const pendingRolesList = roleRequests.filter((r) => r.status === 'Pending');
  const pendingFeeList = feeRequests.filter((f) => f.status !== 'Implemented');

  const totalPendingTasks =
    pendingMarksApproval +
    pendingLinks +
    pendingCorrectionsList.length +
    pendingAttCorrList.length +
    pendingRolesList.length +
    missingRegisters.length;

  const totalScoredStudents = marksSubmissions.reduce((acc, m) => acc + m.studentsScored, 0);
  const totalExpectedStudents = marksSubmissions.reduce((acc, m) => acc + m.totalStudents, 0);
  const marksPct = Math.round((totalScoredStudents / Math.max(1, totalExpectedStudents)) * 100);
  const regPct = Math.round((markedRegistersCount / Math.max(1, registers.length)) * 100);

  const totalBilled = students.reduce((sum, s) => sum + s.feeBilled, 0);
  const totalPaid = students.reduce((sum, s) => sum + s.feePaid, 0);
  const totalOutstanding = Math.max(0, totalBilled - totalPaid);

  const missingClassCount = students.filter((s) => !s.classId).length;
  const missingGuardianCount = students.filter((s) => s.guardians.length === 0).length;
  const unverifiedLinksCount = students.filter((s) => s.guardians.some((g) => !g.verified)).length;

  const subjectAnalytics = marksSubmissions.map((sub) => {
    const completionPct = Math.round((sub.studentsScored / Math.max(1, sub.totalStudents)) * 100);
    const delta = Number((sub.averageScore - sub.lastTermAvg).toFixed(1));
    return {
      id: sub.id,
      label: `${sub.className} · ${sub.subject}`,
      teacher: sub.teacher,
      status: sub.status,
      completionPct,
      averageScore: sub.averageScore,
      lastTermAvg: sub.lastTermAvg,
      delta,
      submission: sub,
    };
  });

  const allInboxRows: InboxTaskRow[] = useMemo(() => {
    const rows: InboxTaskRow[] = [];

    pendingMarksList.forEach((m) => {
      const selfEntered = m.enteredBy === (currentUserName ?? '');
      rows.push({
        id: `task-mark-${m.id}`,
        title: `${m.className} · ${m.subject} Marks`,
        subtitle: `Entered by ${m.enteredBy} (${m.studentsScored}/${m.totalStudents})`,
        type: 'Marks',
        age: m.submittedAge,
        ageBucket: m.submittedAge.includes('1d') || m.submittedAge.includes('d') ? '> 24h' : '< 24h',
        statusText: selfEntered ? 'Self-entered' : m.status,
        tone: selfEntered ? 'text-[#B45309]' : 'text-[#5B3DF5]',
        primaryLabel: selfEntered ? undefined : 'Approve',
        primaryAction: selfEntered ? undefined : () => onInlineApproveMarks(m.id),
        secondaryLabel: 'Return',
        secondaryAction: () => onInlineReturnMarks(m.id),
        onOpen: () => onNavigate('Academics', 'marks-approval'),
      });
    });

    pendingLinksList.forEach((l) => {
      rows.push({
        id: `task-link-${l.id}`,
        title: `Link: ${l.guardianName} → ${l.requestedStudent}`,
        subtitle: `${l.relationship} · Supplied DOB ${l.suppliedDob}`,
        type: 'Links',
        age: '2h ago',
        ageBucket: '< 24h',
        statusText: 'Pending',
        tone: 'text-[#B45309]',
        primaryLabel: 'Verify',
        primaryAction: () => onInlineVerifyLink(l.id, true),
        secondaryLabel: 'Reject',
        secondaryAction: () => onInlineVerifyLink(l.id, false),
        onOpen: () => onNavigate('Students', 'guardians'),
      });
    });

    pendingCorrectionsList.forEach((c) => {
      rows.push({
        id: `task-corr-${c.id}`,
        title: `Mark Correction: ${c.studentName}`,
        subtitle: `${c.className} ${c.subject} (${c.beforeScore} → ${c.afterScore})`,
        type: 'Corrections',
        age: 'Today',
        ageBucket: 'Today',
        statusText: 'Pending',
        tone: 'text-[#0284C7]',
        primaryLabel: 'Approve',
        primaryAction: () => onInlineResolveCorrection(c.id, true),
        secondaryLabel: 'Reject',
        secondaryAction: () => onInlineResolveCorrection(c.id, false),
        onOpen: () => onNavigate('Academics', 'corrections'),
      });
    });

    pendingAttCorrList.forEach((ac) => {
      rows.push({
        id: `task-attcorr-${ac.id}`,
        title: `Attendance Edit: ${ac.studentName}`,
        subtitle: `${ac.className} · ${ac.date} (${ac.fromState} → ${ac.toState})`,
        type: 'Attendance',
        age: 'Today',
        ageBucket: 'Today',
        statusText: 'Post-window',
        tone: 'text-[#DC2626]',
        primaryLabel: 'Approve',
        primaryAction: () => onInlineResolveAttendanceCorrection(ac.id, true),
        secondaryLabel: 'Reject',
        secondaryAction: () => onInlineResolveAttendanceCorrection(ac.id, false),
        onOpen: () => onNavigate('Academics', 'attendance'),
      });
    });

    if (missingRegisters.length > 0) {
      rows.push({
        id: 'task-reg-missing',
        title: `Daily Registers Missing (${missingRegisters.length})`,
        subtitle: missingRegisters.map((r) => r.className).join(', '),
        type: 'Attendance',
        age: 'Today',
        ageBucket: 'Today',
        statusText: 'Overdue',
        tone: 'text-[#DC2626]',
        onOpen: () => onNavigate('Academics', 'attendance'),
      });
    }

    pendingRolesList.forEach((rr) => {
      rows.push({
        id: `task-role-${rr.id}`,
        title: `Role Request: ${rr.userName}`,
        subtitle: `Requested: ${rr.requestedRole} — ${rr.reason}`,
        type: 'Roles',
        age: rr.age,
        ageBucket: rr.age.includes('d') ? '> 24h' : '< 24h',
        statusText: rr.sensitive ? 'Sensitive' : 'Standard',
        tone: rr.sensitive ? 'text-[#B45309]' : 'text-[#7E22CE]',
        primaryLabel: rr.sensitive ? 'Send to Owner' : 'Approve',
        primaryAction: () =>
          onInlineResolveRoleRequest(rr.id, rr.sensitive ? 'Send to Owner' : 'Approve'),
        secondaryLabel: 'Reject',
        secondaryAction: () => onInlineResolveRoleRequest(rr.id, 'Reject'),
        onOpen: () => onNavigate('People', 'roles'),
      });
    });

    if (missingClassCount > 0) {
      rows.push({
        id: 'task-import-unassigned',
        title: 'Import Batch Warnings & Unassigned Students',
        subtitle: `${missingClassCount} student without class · Review data quality`,
        type: 'Imports',
        age: '1d ago',
        ageBucket: '> 24h',
        statusText: 'Needs fix',
        tone: 'text-[#4338CA]',
        onOpen: () => onNavigate('Students', 'data-quality'),
      });
    }

    pendingFeeList.forEach((f) => {
      rows.push({
        id: `task-fee-${f.id}`,
        title: `Fee Policy Request: ${f.title}`,
        subtitle: f.note,
        type: 'Fee Policy',
        age: '1d ago',
        ageBucket: '> 24h',
        statusText: f.status,
        tone: 'text-[#059669]',
        onOpen: () => onNavigate('Comms', 'fee-policy'),
      });
    });

    rows.push({
      id: 'task-closing-gate',
      title: 'Term 1 Closing Verification Checklist',
      subtitle: `${pendingMarksApproval} marks & ${missingRegisters.length} registers blocking lock`,
      type: 'Closing',
      age: 'Today',
      ageBucket: 'Today',
      statusText: 'In review',
      tone: 'text-[#475569]',
      onOpen: () => onNavigate('Academics', 'term-closing'),
    });

    return rows;
  }, [
    pendingMarksList,
    pendingLinksList,
    pendingCorrectionsList,
    pendingAttCorrList,
    missingRegisters,
    pendingRolesList,
    missingClassCount,
    pendingFeeList,
    pendingMarksApproval,
    onInlineApproveMarks,
    onInlineReturnMarks,
    onInlineVerifyLink,
    onInlineResolveCorrection,
    onInlineResolveAttendanceCorrection,
    onInlineResolveRoleRequest,
    onNavigate,
  ]);

  const filteredInboxRows = useMemo(
    () =>
      allInboxRows.filter((r) => {
        const matchType = inboxTypeFilter === 'All' || r.type === inboxTypeFilter;
        const matchAge = inboxAgeFilter === 'All' || r.ageBucket === inboxAgeFilter;
        return matchType && matchAge;
      }),
    [allInboxRows, inboxTypeFilter, inboxAgeFilter]
  );

  const levelEnrolment = useMemo(() => {
    const map = new Map<string, { level: string; enrolled: number; capacity: number }>();
    classes.forEach((c) => {
      const existing = map.get(c.level) ?? { level: c.level, enrolled: 0, capacity: 0 };
      existing.enrolled += c.enrolled;
      existing.capacity += c.capacity;
      map.set(c.level, existing);
    });
    return Array.from(map.values());
  }, [classes]);

  const newIntakesCount = students.filter((s) => s.newIntake).length;
  const withdrawnCount = students.filter((s) => s.status === 'Withdrawn').length;
  const approvedSubjectsCount = marksSubmissions.filter((m) => m.status === 'Approved').length;

  const draftNotices = notices.filter((n) => n.status === 'Draft');
  const scheduledNotices = notices.filter((n) => n.status === 'Scheduled');
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <div className="space-y-5">
      {/* 1. Quiet Live Announcements Strip */}
      <section
        aria-label="School Announcements Ticker"
        onMouseEnter={() => setTickerHovered(true)}
        onMouseLeave={() => setTickerHovered(false)}
        className="bg-white rounded-xl px-4 py-2.5 border border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3"
      >
        <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
          <div className="inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#5B3DF5]" strokeWidth={2} />
            <span className="text-[12.5px] font-semibold text-[#0F172A] whitespace-nowrap">
              Notices
            </span>
          </div>
          <span className="sm:hidden text-[11px] font-medium text-[#64748B] tabular-nums">
            {notices.length} active
          </span>
        </div>

        <div className="h-4 w-px bg-[#E4E7EC] hidden sm:block shrink-0" aria-hidden="true" />

        {notices.length === 0 ? (
          <button
            type="button"
            onClick={() => onNavigate('Comms', 'compose')}
            className="flex-1 text-left text-[12.5px] text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            No school announcements yet — click to compose a notice.
          </button>
        ) : tickerStyle === 'marquee' ? (
          <div className="notice-marquee-container flex-1 min-w-0 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_20px,black_calc(100%-20px),transparent)]">
            <div
              className="notice-marquee-track items-center gap-8"
              data-paused={tickerPaused ? 'true' : 'false'}
            >
              {[0, 1].map((dupIndex) => (
                <div
                  key={dupIndex}
                  aria-hidden={dupIndex === 1}
                  className="flex items-center gap-8 shrink-0 pr-8"
                >
                  {notices.map((notice) => (
                    <button
                      key={`${dupIndex}-${notice.id}`}
                      type="button"
                      tabIndex={dupIndex === 1 ? -1 : 0}
                      onClick={() =>
                        onNavigate('Comms', notice.status === 'Draft' ? 'compose' : 'delivery')
                      }
                      className="inline-flex items-center gap-2 text-left group cursor-pointer whitespace-nowrap"
                    >
                      <span
                        className={`text-[11.5px] font-semibold ${NOTICE_STATUS_TEXT[notice.status]}`}
                      >
                        {notice.status}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-[12.5px] font-medium text-[#0F172A] group-hover:text-[#5B3DF5] transition-colors">
                        {notice.title}
                      </span>
                      <span className="text-[12px] text-[#64748B]">
                        · {notice.audience} · {notice.timestamp}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0 overflow-hidden">
            {activeNotice && (
              <button
                key={activeNotice.id}
                type="button"
                onClick={() =>
                  onNavigate('Comms', activeNotice.status === 'Draft' ? 'compose' : 'delivery')
                }
                className="animate-notice-enter w-full flex items-center gap-2 text-left group cursor-pointer min-w-0"
              >
                <span
                  className={`text-[11.5px] font-semibold shrink-0 ${
                    NOTICE_STATUS_TEXT[activeNotice.status]
                  }`}
                >
                  {activeNotice.status}
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1] shrink-0">·</span>
                <span className="text-[12.5px] font-medium text-[#0F172A] group-hover:text-[#5B3DF5] transition-colors truncate">
                  {activeNotice.title}
                </span>
                <span className="hidden md:inline text-[12px] text-[#64748B] whitespace-nowrap shrink-0">
                  · {activeNotice.audience} · {activeNotice.timestamp}
                </span>
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
          {tickerStyle === 'fade' && notices.length > 1 && (
            <div className="inline-flex items-center gap-0.5 mr-1">
              <button
                type="button"
                aria-label="Previous notice"
                onClick={() =>
                  setActiveNoticeIdx((prev) => (prev - 1 + notices.length) % notices.length)
                }
                className="w-7 h-7 rounded-lg hover:bg-[#F3F4F8] text-[#64748B] hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11.5px] font-medium text-[#64748B] tabular-nums px-1">
                {safeNoticeIdx + 1}/{notices.length}
              </span>
              <button
                type="button"
                aria-label="Next notice"
                onClick={() => setActiveNoticeIdx((prev) => (prev + 1) % notices.length)}
                className="w-7 h-7 rounded-lg hover:bg-[#F3F4F8] text-[#64748B] hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              setTickerStyle((prev) => (prev === 'marquee' ? 'fade' : 'marquee'))
            }
            className="h-7 px-2.5 rounded-lg bg-[#F3F4F8] hover:bg-[#E7E9F0] text-[#475569] text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer"
            title="Switch between smooth marquee and fade-in spotlight"
          >
            {tickerStyle === 'marquee' ? 'Fade View' : 'Marquee'}
          </button>

          <button
            type="button"
            aria-label={tickerPaused ? 'Resume notices ticker' : 'Pause notices ticker'}
            onClick={() => setTickerPaused((prev) => !prev)}
            className="w-7 h-7 rounded-lg bg-[#F3F4F8] hover:bg-[#E7E9F0] text-[#475569] hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer"
            title={tickerPaused ? 'Resume animation' : 'Pause animation'}
          >
            {tickerPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('Comms', 'compose')}
            className="h-7 px-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            Compose
          </button>
        </div>
      </section>

      {/* 2. Single-Elevation 4-Column Executive KPI Strip */}
      <section
        aria-label="Daily School Operations Summary"
        className="bg-white rounded-2xl border border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#ECEEF2] overflow-hidden"
      >
        {/* KPI 1: Attendance Rate */}
        <button
          type="button"
          onClick={() => onNavigate('Academics', 'attendance')}
          className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Attendance Rate ({periodScope})
            </span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#5B3DF5] transition-colors" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-[30px] sm:text-[34px] font-semibold text-[#0F172A] tracking-tight tabular-nums leading-none">
              {displayAttendance}%
            </span>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#059669]">
              <TrendingUp className="w-3.5 h-3.5" />
              +2.4%
            </span>
          </div>
          <p className="mt-2.5 text-[12px] text-[#64748B] tabular-nums">
            {presentTotal} present · {lateTotal} late · {absentTotal} absent
          </p>
        </button>

        {/* KPI 2: Action Queue */}
        <button
          type="button"
          onClick={() => onNavigate('Academics', 'marks-approval')}
          className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#64748B]">Tasks Waiting</span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#5B3DF5] transition-colors" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-[30px] sm:text-[34px] font-semibold text-[#0F172A] tracking-tight tabular-nums leading-none">
              {totalPendingTasks}
            </span>
            <span className="text-[12px] font-medium text-[#DC2626] tabular-nums">
              {missingRegisters.length} registers pending
            </span>
          </div>
          <p className="mt-2.5 text-[12px] text-[#64748B] tabular-nums">
            {pendingMarksApproval} marks · {pendingLinks} links ·{' '}
            {pendingCorrectionsList.length + pendingAttCorrList.length} edits
          </p>
        </button>

        {/* KPI 3: Fees Collected (Read-Only) */}
        <button
          type="button"
          onClick={() => onNavigate('Comms', 'fee-policy')}
          className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#64748B]">
              Fees Collected Today
            </span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#5B3DF5] transition-colors" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-[30px] sm:text-[34px] font-semibold text-[#0F172A] tracking-tight tabular-nums leading-none">
              {formatCurrency(feesCollectedToday)}
            </span>
            <span className="text-[12px] font-medium text-[#059669]">Read-only</span>
          </div>
          <p className="mt-2.5 text-[12px] text-[#64748B] tabular-nums">
            {formatCurrency(totalOutstanding)} total term balance outstanding
          </p>
        </button>

        {/* KPI 4: Staff & Gate */}
        <button
          type="button"
          onClick={() => onNavigate('People', 'staff')}
          className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer group flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#64748B]">Staff &amp; Gate Log</span>
            <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#5B3DF5] transition-colors" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-[30px] sm:text-[34px] font-semibold text-[#0F172A] tracking-tight tabular-nums leading-none">
              {staff.length - absentStaffCount}/{staff.length}
            </span>
            <span className="text-[12px] font-medium text-[#B45309] tabular-nums">
              {absentStaffCount} absent today
            </span>
          </div>
          <p className="mt-2.5 text-[12px] text-[#64748B] tabular-nums">
            4 visitors signed in · 1 early student release
          </p>
        </button>
      </section>

      {/* 3. Main Analytical Split (7 / 5 Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7">
          <AttendanceChart data={trendData} />
        </div>

        {/* Term Readiness & Subject Performance Panel */}
        <section className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC] flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F1F3F6]">
              <div>
                <h2 className="text-[16px] font-semibold text-[#0F172A] tracking-tight">
                  Academic Progress
                </h2>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  Readiness gauges &amp; subject submission benchmarks
                </p>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F3F4F8] border border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('readiness')}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'readiness'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Readiness
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('subjects')}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    rightPanelTab === 'subjects'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Subjects ({subjectAnalytics.length})
                </button>
              </div>
            </div>

            {rightPanelTab === 'readiness' ? (
              <div className="divide-y divide-[#F1F3F6] mt-2">
                {/* Gauge 1 */}
                <button
                  type="button"
                  onClick={() => onNavigate('Academics', 'marks-approval')}
                  className="w-full py-4 text-left hover:bg-[#FAFBFD] rounded-lg px-1.5 transition-colors cursor-pointer flex items-center gap-4"
                >
                  <div className="relative w-14 h-14 shrink-0">
                    <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle cx="28" cy="28" r={ringRadius} fill="none" stroke="#F1F3F6" strokeWidth="5" />
                      <circle
                        cx="28"
                        cy="28"
                        r={ringRadius}
                        fill="none"
                        stroke="#5B3DF5"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringCircumference * (1 - marksPct / 100)}
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[11.5px] font-semibold text-[#0F172A] tabular-nums">
                      {marksPct}%
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-[#0F172A]">
                        Term 1 Marks Scored
                      </span>
                      <span className="text-[11.5px] font-medium text-[#B45309] whitespace-nowrap">
                        {marksPct === 100 ? 'Complete' : 'In progress'}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#475569] tabular-nums">
                      <strong className="text-[#0F172A] font-semibold">{totalScoredStudents}</strong> /{' '}
                      {totalExpectedStudents} student scores recorded
                    </p>
                  </div>
                </button>

                {/* Gauge 2 */}
                <button
                  type="button"
                  onClick={() => onNavigate('Academics', 'attendance')}
                  className="w-full py-4 text-left hover:bg-[#FAFBFD] rounded-lg px-1.5 transition-colors cursor-pointer flex items-center gap-4"
                >
                  <div className="relative w-14 h-14 shrink-0">
                    <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle cx="28" cy="28" r={ringRadius} fill="none" stroke="#F1F3F6" strokeWidth="5" />
                      <circle
                        cx="28"
                        cy="28"
                        r={ringRadius}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringCircumference * (1 - regPct / 100)}
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[11.5px] font-semibold text-[#0F172A] tabular-nums">
                      {regPct}%
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-[#0F172A]">
                        Daily Class Registers
                      </span>
                      <span
                        className={`text-[11.5px] font-medium whitespace-nowrap ${
                          missingRegisters.length === 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                        }`}
                      >
                        {missingRegisters.length === 0
                          ? 'All marked'
                          : `${missingRegisters.length} pending`}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#475569] tabular-nums">
                      <strong className="text-[#0F172A] font-semibold">{markedRegistersCount}</strong> /{' '}
                      {registers.length} classes submitted today
                    </p>
                  </div>
                </button>

                {/* Quick Highlight Row */}
                <div className="pt-4 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('Academics', 'term-closing')}
                    className="text-[12.5px] font-medium text-[#5B3DF5] hover:text-[#4328D6] inline-flex items-center gap-1 cursor-pointer"
                  >
                    Open Term Closing Checklist
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  {lateSubmission && (
                    <button
                      type="button"
                      onClick={() => onRemindTeacher(lateSubmission)}
                      className="text-[12px] font-medium text-[#DC2626] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      Remind {lateSubmission.teacher}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F3F4F8] border border-[#E4E7EC]">
                    <button
                      type="button"
                      onClick={() => setSubjectChartMode('scores')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        subjectChartMode === 'scores'
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      Score Avg
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubjectChartMode('completion')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        subjectChartMode === 'completion'
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      Completion
                    </button>
                  </div>
                  {lateSubmission && (
                    <button
                      type="button"
                      onClick={() => onRemindTeacher(lateSubmission)}
                      className="text-[11.5px] font-medium text-[#DC2626] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      Remind late
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[#F1F3F6]">
                  {subjectAnalytics.map((row) => {
                    const isHovered = hoveredClassRow === row.id;
                    const barPct =
                      subjectChartMode === 'scores' ? row.averageScore : row.completionPct;
                    const barColor =
                      row.status === 'Late'
                        ? '#DC2626'
                        : row.status === 'Approved'
                        ? '#10B981'
                        : '#5B3DF5';
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() =>
                          onNavigate(
                            'Academics',
                            subjectChartMode === 'scores' ? 'broadsheets' : 'marks-monitor'
                          )
                        }
                        onMouseEnter={() => setHoveredClassRow(row.id)}
                        onMouseLeave={() => setHoveredClassRow(null)}
                        className="w-full py-2.5 px-1 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="font-medium text-[#0F172A] truncate">{row.label}</span>
                          {subjectChartMode === 'scores' ? (
                            <span className="inline-flex items-center gap-1.5 shrink-0 tabular-nums">
                              <span className="font-semibold text-[#0F172A]">{row.averageScore}%</span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  row.delta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                                }`}
                              >
                                {row.delta >= 0 ? `+${row.delta}` : row.delta}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11.5px] font-semibold text-[#0F172A] tabular-nums shrink-0">
                              {isHovered
                                ? row.status === 'Late'
                                  ? 'Late · Remind'
                                  : row.teacher.split(' ').pop()
                                : `${row.completionPct}%`}
                            </span>
                          )}
                        </div>

                        <div className="relative h-1.5 w-full rounded-full bg-[#F1F3F6] overflow-hidden">
                          {subjectChartMode === 'scores' && (
                            <div
                              className="absolute inset-y-0 left-0 rounded-full bg-[#CBD5E1]"
                              style={{ width: `${row.lastTermAvg}%` }}
                              title={`Last term: ${row.lastTermAvg}%`}
                            />
                          )}
                          <div
                            className="relative h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${barPct}%`,
                              backgroundColor: barColor,
                              opacity: hoveredClassRow && !isHovered ? 0.78 : 1,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 4. Actionable Task Inbox + Enrolment & Pipeline Split (7 / 5 Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Task Inbox (7 cols) */}
        <section className="lg:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC] flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F1F3F6]">
              <div>
                <h2 className="text-[16px] font-semibold text-[#0F172A] tracking-tight">
                  Task Inbox{' '}
                  <span className="text-[#64748B] font-normal tabular-nums">
                    ({filteredInboxRows.length})
                  </span>
                </h2>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  Inline approvals, guardian link checks &amp; exceptions queue
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter inbox by type"
                  value={inboxTypeFilter}
                  onChange={(e) => setInboxTypeFilter(e.target.value as InboxTaskType)}
                  className="h-8 px-2.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FC] text-[12px] font-medium text-[#0F172A] cursor-pointer"
                >
                  {(
                    [
                      'All',
                      'Marks',
                      'Links',
                      'Corrections',
                      'Attendance',
                      'Roles',
                      'Imports',
                      'Fee Policy',
                      'Closing',
                    ] as const
                  ).map((t) => (
                    <option key={t} value={t}>
                      {t === 'All' ? 'All Types' : t}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter inbox by age"
                  value={inboxAgeFilter}
                  onChange={(e) => setInboxAgeFilter(e.target.value as InboxAgeFilter)}
                  className="h-8 px-2.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FC] text-[12px] font-medium text-[#0F172A] cursor-pointer"
                >
                  <option value="All">All Ages</option>
                  <option value="Today">Today</option>
                  <option value="< 24h">&lt; 24h</option>
                  <option value="> 24h">&gt; 24h</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-[#F1F3F6] max-h-[380px] overflow-y-auto pr-1 mt-1">
              {filteredInboxRows.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-[#64748B]">
                  No pending tasks match the selected filters.
                </p>
              ) : (
                filteredInboxRows.map((row) => (
                  <div
                    key={row.id}
                    className="py-3 px-1.5 hover:bg-[#FAFBFD] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={row.onOpen}
                      className="text-left min-w-0 flex-1 cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#64748B]">
                        <span className={`font-semibold ${MODULE_TEXT_TONE[row.type] ?? 'text-[#475569]'}`}>
                          {row.type}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${row.tone}`}>{row.statusText}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{row.age}</span>
                      </div>
                      <p className="text-[13.5px] font-semibold text-[#0F172A] group-hover:text-[#5B3DF5] truncate mt-0.5">
                        {row.title}
                      </p>
                      <p className="text-[12px] text-[#64748B] truncate">{row.subtitle}</p>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {row.secondaryLabel && row.secondaryAction && (
                        <button
                          type="button"
                          onClick={row.secondaryAction}
                          className="h-7 px-2.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-[11.5px] font-medium cursor-pointer transition-colors"
                        >
                          {row.secondaryLabel}
                        </button>
                      )}
                      {row.primaryLabel && row.primaryAction && (
                        <button
                          type="button"
                          onClick={row.primaryAction}
                          className="h-7 px-2.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11.5px] font-medium cursor-pointer transition-colors"
                        >
                          {row.primaryLabel}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={row.onOpen}
                        className="h-7 px-2.5 rounded-lg border border-[#E4E7EC] bg-white hover:bg-[#F8F9FC] text-[#334155] text-[11.5px] font-medium cursor-pointer transition-colors"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Right Stack (5 cols): Enrolment + Report Cards Pipeline */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Enrolment by Level */}
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F3F6] mb-3.5">
              <div>
                <h2 className="text-[15.5px] font-semibold text-[#0F172A]">Enrolment by Level</h2>
                <p className="text-[12px] text-[#64748B] tabular-nums">
                  {students.length} records · +{newIntakesCount} new intake · {withdrawnCount} withdrawn
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('Students', 'list')}
                className="text-[12.5px] font-medium text-[#5B3DF5] hover:text-[#4328D6] cursor-pointer"
              >
                Directory
              </button>
            </div>
            <div className="space-y-3">
              {levelEnrolment.map((lvl) => {
                const pct = Math.min(100, Math.round((lvl.enrolled / Math.max(1, lvl.capacity)) * 100));
                return (
                  <div key={lvl.level} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12.5px] tabular-nums">
                      <span className="font-medium text-[#0F172A]">{lvl.level}</span>
                      <span className="text-[#64748B]">
                        <strong className="text-[#0F172A]">{lvl.enrolled}</strong> / {lvl.capacity} seats ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F1F3F6] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#5B3DF5]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Report Cards Pipeline */}
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC] flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F3F6]">
              <div>
                <h2 className="text-[15.5px] font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#059669]" />
                  Report Cards Pipeline
                </h2>
                <p className="text-[12px] text-[#64748B]">
                  Drafted, approved &amp; published class status
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('Academics', 'report-cards')}
                className="text-[12.5px] font-medium text-[#5B3DF5] hover:text-[#4328D6] cursor-pointer"
              >
                Manage
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[#ECEEF2] my-3 text-center tabular-nums">
              <div className="px-2 py-2">
                <p className="text-[11.5px] text-[#64748B]">Drafted</p>
                <p className="mt-1 text-[22px] font-semibold text-[#0F172A]">{classes.length}</p>
              </div>
              <div className="px-2 py-2">
                <p className="text-[11.5px] text-[#5B3DF5] font-medium">Approved</p>
                <p className="mt-1 text-[22px] font-semibold text-[#5B3DF5]">
                  {approvedSubjectsCount}/{marksSubmissions.length}
                </p>
              </div>
              <div className="px-2 py-2">
                <p className="text-[11.5px] text-[#059669] font-medium">Published</p>
                <p className="mt-1 text-[22px] font-semibold text-[#059669]">
                  {publishedClassesCount}/{classes.length}
                </p>
              </div>
            </div>

            <p className="text-[12px] text-[#64748B]">
              Publishing requires approved subject marks and respects fee-hold rules in School Settings.
            </p>
          </section>
        </div>
      </div>

      {/* 5. Calendar & Operational Health Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Upcoming Calendar (5 cols) */}
        <section className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F3F6] mb-3">
            <div>
              <h2 className="text-[15.5px] font-semibold text-[#0F172A] flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#5B3DF5]" />
                Upcoming Calendar
              </h2>
              <p className="text-[12px] text-[#64748B] tabular-nums">
                Term 1 closes Dec 18, 2026
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('Comms', 'calendar')}
              className="text-[12.5px] font-medium text-[#5B3DF5] hover:text-[#4328D6] cursor-pointer"
            >
              Calendar
            </button>
          </div>
          <div className="divide-y divide-[#F1F3F6]">
            {events.slice(0, 3).map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#0F172A] truncate">{ev.title}</p>
                  <p className="text-[11.5px] text-[#64748B] tabular-nums">{ev.date}</p>
                </div>
                <span className="text-[11.5px] font-medium text-[#64748B] shrink-0">
                  {ev.category}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* System Health & Queues (7 cols, Hairline-divided) */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#E4E7EC] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#ECEEF2] overflow-hidden">
          <button
            type="button"
            onClick={() => onNavigate('Students', 'data-quality')}
            className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                  Data Quality
                </span>
                <span className="text-[12px] font-semibold text-[#B45309] tabular-nums">
                  {missingClassCount + missingGuardianCount + unverifiedLinksCount} issues
                </span>
              </div>
              <p className="mt-2.5 text-[12.5px] text-[#64748B] tabular-nums leading-relaxed">
                {missingClassCount} unassigned class · {missingGuardianCount} missing guardian ·{' '}
                {unverifiedLinksCount} unverified link
              </p>
            </div>
            <span className="mt-3 text-[12px] font-medium text-[#5B3DF5]">Fix records →</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('Comms', 'compose')}
            className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#0F172A]">Notices Queue</span>
                <span className="text-[12px] font-semibold text-[#5B3DF5] tabular-nums">
                  {draftNotices.length + scheduledNotices.length} queued
                </span>
              </div>
              <p className="mt-2.5 text-[12.5px] text-[#64748B] line-clamp-2 leading-relaxed">
                {draftNotices.length > 0
                  ? `Draft: ${draftNotices[0].title}`
                  : scheduledNotices.length > 0
                  ? `Scheduled: ${scheduledNotices[0].title}`
                  : 'All composed notices have been published'}
              </p>
            </div>
            <span className="mt-3 text-[12px] font-medium text-[#5B3DF5]">Open composer →</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('Settings')}
            className="p-5 sm:p-6 text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-[#059669]" />
                  System Status
                </span>
                <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#059669]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  04:00 AM
                </span>
              </div>
              <p className="mt-2.5 text-[12.5px] text-[#64748B] tabular-nums leading-relaxed">
                3 bounced SMS numbers (repair needed) · 0 failed print jobs
              </p>
            </div>
            <span className="mt-3 text-[12px] font-medium text-[#5B3DF5]">Inspect integrations →</span>
          </button>
        </section>
      </div>
    </div>
  );
}
