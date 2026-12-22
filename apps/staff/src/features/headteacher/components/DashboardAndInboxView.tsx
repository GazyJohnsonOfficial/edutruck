import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Inbox,
  KeyRound,
  MessageSquareWarning,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Sunrise,
  X,
} from 'lucide-react';
import type { HeadteacherWorkspaceFeed } from '@edutrack/api-client';
import type { HeadteacherNavTab } from '../types/headteacher';

type WidgetId =
  | 'waiting'
  | 'marks'
  | 'reports'
  | 'attendance'
  | 'results'
  | 'alerts'
  | 'escalations'
  | 'calendar';

const WIDGET_META: Array<{ id: WidgetId; label: string; group: string }> = [
  { id: 'waiting', label: 'Waiting for My Decision', group: 'Decisions' },
  { id: 'marks', label: 'Marks Progress', group: 'Academics' },
  { id: 'reports', label: 'Report Cards Status', group: 'Academics' },
  { id: 'attendance', label: 'Attendance Today', group: 'Operations' },
  { id: 'results', label: 'Results Snapshot', group: 'Academics' },
  { id: 'alerts', label: 'Students Needing Attention', group: 'Welfare' },
  { id: 'escalations', label: 'Parent Escalations', group: 'Comms' },
  { id: 'calendar', label: 'Calendar & Term Closing', group: 'Office' },
];

const DEFAULT_WIDGETS: Record<WidgetId, boolean> = {
  waiting: true,
  marks: true,
  reports: true,
  attendance: true,
  results: true,
  alerts: true,
  escalations: true,
  calendar: true,
};

interface InboxItem {
  id: string;
  type:
    | 'Marks Set'
    | 'Correction'
    | 'Promotion'
    | 'Status Decision'
    | 'Attendance'
    | 'Assignment'
    | 'Leave'
    | 'Notice'
    | 'Escalation';
  title: string;
  preparer: string;
  detail: string;
  ageLabel: string;
  ageBucket: '< 24h' | '> 24h';
  targetTab: HeadteacherNavTab;
}

export const LeadershipDashboardView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onNavigate: (
    tab: HeadteacherNavTab,
    sub?: 'profile' | 'security' | 'notifications' | 'leave' | 'policy',
  ) => void;
}> = ({ feed, onNavigate }) => {
  const [now, setNow] = useState(() => new Date());
  const [showGreeting, setShowGreeting] = useState(true);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const storageKey = `edutrack:headteacher:widgets:${feed.school.id}`;
  const [visible, setVisible] = useState<Record<WidgetId, boolean>>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_WIDGETS, ...JSON.parse(saved) } : DEFAULT_WIDGETS;
    } catch {
      return DEFAULT_WIDGETS;
    }
  });

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(visible));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, visible]);

  const hour = now.getHours();
  const greeting =
    hour < 12
      ? { text: 'Good morning', Icon: Sunrise, tone: 'bg-amber-50 text-amber-700 border-amber-200' }
      : hour < 17
        ? { text: 'Good afternoon', Icon: Sun, tone: 'bg-zinc-100 text-zinc-800 border-zinc-200' }
        : { text: 'Good evening', Icon: Moon, tone: 'bg-zinc-100 text-zinc-800 border-zinc-200' };
  const GreetingIcon = greeting.Icon;

  const submittedMarks = feed.marksSheets.filter(
    (s) => s.status === 'submitted' || s.status === 'in_review',
  );
  const approvedMarks = feed.marksSheets.filter((s) => s.status === 'approved');
  const returnedMarks = feed.marksSheets.filter((s) => s.status === 'returned');
  const pendingMarkCorr = feed.markCorrections.filter((c) => c.status === 'pending');
  const pendingAttCorr = feed.attendanceCorrections.filter((c) => c.status === 'pending');
  const pendingStatus = feed.statusRequests.filter((r) => r.status === 'pending_headteacher');
  const pendingPromo = feed.promotionBatches.filter((b) => b.status === 'submitted_to_headteacher');
  const pendingAssign = feed.assignments.filter((a) => a.approvalStatus === 'pending');
  const pendingLeave = feed.leaveRequests.filter((l) => l.status === 'pending');
  const pendingNotices = feed.notices.filter((n) => n.status === 'draft');
  const openEscalations = feed.escalations.filter((e) => e.status !== 'closed');

  const publishedCards = feed.reportCards.filter((c) => c.status === 'published');
  const outOfDateCards = feed.reportCards.filter((c) => c.outOfDate);
  const studentsAtRisk = feed.students.filter((s) => s.absences14d >= 3 || s.openCasesCount > 0);
  const openDiscipline = feed.disciplineCases.filter((d) => d.status === 'open');

  const totalWaiting =
    submittedMarks.length +
    pendingMarkCorr.length +
    pendingAttCorr.length +
    pendingStatus.length +
    pendingPromo.length +
    pendingAssign.length +
    pendingLeave.length +
    pendingNotices.length +
    openEscalations.length;

  const hiddenCount = WIDGET_META.filter((w) => !visible[w.id]).length;
  const marksPct =
    feed.marksSheets.length > 0
      ? Math.round((approvedMarks.length / feed.marksSheets.length) * 100)
      : 0;
  const attPct =
    feed.classes.length > 0
      ? Math.round((feed.attendanceSummary.classesMarkedToday / feed.classes.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {!feed.profile.mfaEnabled && (
        <div className="rounded-[20px] bg-amber-50 border border-amber-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-950">
            <KeyRound className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Two-Factor Authentication Recommended:</strong> Enrol an authenticator app to
              authorise mark approvals, results processing, report publishing, and term lock
              decisions.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('account', 'security')}
            className="px-4 py-1.5 rounded-full bg-[#18181B] text-white font-semibold cursor-pointer"
          >
            Set Up MFA Now
          </button>
        </div>
      )}

      {showGreeting && (
        <section
          aria-label="Headteacher greeting, time and date"
          className="bg-white rounded-[24px] px-5 sm:px-6 py-4 shadow-xs border border-zinc-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${greeting.tone}`}
            >
              <GreetingIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[16px] font-semibold text-zinc-950 truncate">
                  {greeting.text}, {feed.profile.fullName}
                </p>
                <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[11px] font-semibold">
                  Principal &amp; Academic Head · {feed.school.currentTerm || 'Term Setup Pending'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5 truncate">
                {feed.school.name} · {totalWaiting} pending decision{totalWaiting === 1 ? '' : 's'}{' '}
                · {marksPct}% marks approved
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F4F5F7] border border-zinc-200/70 text-xs font-medium text-zinc-800">
              <Calendar className="w-3.5 h-3.5 text-zinc-600" />
              <span>
                {now.toLocaleDateString('en-US', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F5F7] border border-zinc-200/70 text-xs font-semibold text-zinc-950 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-zinc-600" />
              <span>
                {now.toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('account', 'policy')}
              className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
            >
              Academic Policy
            </button>
            <button
              type="button"
              onClick={() => setShowGreeting(false)}
              aria-label="Dismiss welcome greeting"
              className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em] leading-tight">
            Leadership Overview
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            School-wide academic governance, approvals queue, supervision &amp; term readiness
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCustomizeOpen(true)}
          className="self-start sm:self-auto px-4 py-2 rounded-full bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-200/80 shadow-xs text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-zinc-700" />
          <span>Customize Overview</span>
          {hiddenCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-zinc-100 text-zinc-800 text-xs font-semibold">
              {hiddenCount} hidden
            </span>
          )}
        </button>
      </div>

      {/* Tier 1: 4 Equal-Height Priority KPI Cards (Clean white, no gradients, no colored borders) */}
      {(visible.waiting || visible.marks || visible.reports || visible.attendance) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          {visible.waiting && (
            <section
              onClick={() => onNavigate('approvals')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer transition-colors space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14.5px] font-semibold text-zinc-950">
                    Waiting for My Decision
                  </p>
                  <p className="text-[11.5px] text-zinc-500 mt-0.5">Approvals Inbox Queue</p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-zinc-800 flex items-center justify-center shrink-0">
                  <Inbox className="w-4 h-4" />
                </span>
              </div>

              <div>
                <div className="text-[30px] font-bold text-zinc-950 tabular-nums leading-none">
                  {totalWaiting}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-zinc-600 mt-3">
                  <div className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] flex justify-between">
                    <span>Marks</span>
                    <strong className="text-zinc-950">{submittedMarks.length}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] flex justify-between">
                    <span>Corrections</span>
                    <strong className="text-zinc-950">
                      {pendingMarkCorr.length + pendingAttCorr.length}
                    </strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] flex justify-between">
                    <span>Status/Promo</span>
                    <strong className="text-zinc-950">
                      {pendingStatus.length + pendingPromo.length}
                    </strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] flex justify-between">
                    <span>Staff/Notice</span>
                    <strong className="text-zinc-950">
                      {pendingLeave.length + pendingAssign.length + pendingNotices.length}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="text-xs text-zinc-900 font-semibold flex items-center gap-1 pt-1 border-t border-zinc-100">
                <span>Open Approvals Inbox</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </section>
          )}

          {visible.marks && (
            <section
              onClick={() => onNavigate('marks')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer transition-colors space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14.5px] font-semibold text-zinc-950">Marks Progress</p>
                  <p className="text-[11.5px] text-zinc-500 mt-0.5">Subject mark sheet approvals</p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-zinc-800 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <div className="text-[30px] font-bold text-zinc-950 tabular-nums leading-none">
                    {approvedMarks.length}/{feed.marksSheets.length}
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-zinc-800 text-[11px] font-semibold">
                    {marksPct}% Approved
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F4F5F7] overflow-hidden">
                  <div
                    className="h-full bg-[#18181B] rounded-full transition-all"
                    style={{ width: `${marksPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-500 pt-1 border-t border-zinc-100">
                <span>{submittedMarks.length} awaiting review</span>
                <span className="font-semibold text-amber-700">
                  {returnedMarks.length} returned
                </span>
              </div>
            </section>
          )}

          {visible.reports && (
            <section
              onClick={() => onNavigate('report_cards')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer transition-colors space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14.5px] font-semibold text-zinc-950">Report Cards Pipeline</p>
                  <p className="text-[11.5px] text-zinc-500 mt-0.5">
                    Publishing &amp; version status
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-zinc-800 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-[30px] font-bold text-zinc-950 tabular-nums leading-none">
                  {publishedCards.length}/{feed.reportCards.length}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] text-zinc-600 flex justify-between">
                    <span>Out of date</span>
                    <strong className="text-zinc-950">{outOfDateCards.length}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-[#F4F5F7] text-zinc-600 flex justify-between">
                    <span>Fee hold</span>
                    <strong className="text-zinc-950">
                      {feed.school.academicPolicy.feeHoldForReportCards ? 'On' : 'Off'}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="text-xs text-zinc-900 font-semibold flex items-center gap-1 pt-1 border-t border-zinc-100">
                <span>Review &amp; Publish Cards</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </section>
          )}

          {visible.attendance && (
            <section
              onClick={() => onNavigate('attendance')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer transition-colors space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14.5px] font-semibold text-zinc-950">Attendance Today</p>
                  <p className="text-[11.5px] text-zinc-500 mt-0.5">Daily class register check</p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-zinc-800 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <div className="text-[30px] font-bold text-zinc-950 tabular-nums leading-none">
                    {feed.attendanceSummary.classesMarkedToday}/{feed.classes.length}
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-zinc-800 text-[11px] font-semibold">
                    {attPct}% Marked
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F4F5F7] overflow-hidden">
                  <div
                    className="h-full bg-[#18181B] rounded-full transition-all"
                    style={{ width: `${attPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-500 pt-1 border-t border-zinc-100">
                <span>{feed.attendanceSummary.presentToday} present</span>
                <span>
                  {feed.attendanceSummary.lateToday} late · {feed.attendanceSummary.absentToday}{' '}
                  absent
                </span>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Tier 2: Balanced 2-Column Academic Results, Student Watchlist, Escalations & Calendar */}
      {(visible.results || visible.alerts || visible.escalations || visible.calendar) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {visible.results && (
            <section
              onClick={() => onNavigate('performance')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer space-y-4 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-semibold text-zinc-950">Results Snapshot</p>
                  <p className="text-xs text-zinc-500">Current term performance metrics</p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F5F7] text-zinc-800 text-xs font-semibold">
                  <BarChart3 className="w-3.5 h-3.5" />
                  {feed.resultsSummary.schoolAverage !== null ? 'Published Metrics' : 'Provisional'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                  <div className="text-[11px] text-zinc-500 font-medium">School Average</div>
                  <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-0.5">
                    {feed.resultsSummary.schoolAverage !== null
                      ? `${feed.resultsSummary.schoolAverage}%`
                      : 'Pending'}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                  <div className="text-[11px] text-zinc-500 font-medium">Pass Rate</div>
                  <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-0.5">
                    {feed.resultsSummary.passRate !== null
                      ? `${feed.resultsSummary.passRate}%`
                      : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F4F5F7]">
                  <div className="text-[11px] text-zinc-500 font-medium">Students Ranked</div>
                  <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-0.5">
                    {feed.resultsSummary.processedCount}
                  </div>
                </div>
              </div>
            </section>
          )}

          {visible.alerts && (
            <section
              onClick={() => onNavigate('students')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer space-y-4 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-semibold text-zinc-950">
                    Students Needing Attention
                  </p>
                  <p className="text-xs text-zinc-500">Welfare, discipline &amp; status queue</p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-amber-600 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#F4F5F7] text-center">
                  <div className="text-xl font-bold text-zinc-950 tabular-nums">
                    {studentsAtRisk.length}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">At-Risk Alerts</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F5F7] text-center">
                  <div className="text-xl font-bold text-amber-700 tabular-nums">
                    {openDiscipline.length}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">Open Cases</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F5F7] text-center">
                  <div className="text-xl font-bold text-zinc-950 tabular-nums">
                    {pendingStatus.length}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">Status Queue</div>
                </div>
              </div>
            </section>
          )}

          {visible.escalations && (
            <section
              onClick={() => onNavigate('parents')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer space-y-4 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-semibold text-zinc-950">
                    Parent Escalations &amp; Notices
                  </p>
                  <p className="text-xs text-zinc-500">
                    Escalated threads, meetings &amp; bulk notices
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-amber-600 flex items-center justify-center">
                  <MessageSquareWarning className="w-4 h-4" />
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                  <div className="text-xl font-bold text-zinc-950 tabular-nums">
                    {openEscalations.length}
                  </div>
                  <div className="text-[11px] text-zinc-500">Escalations</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                  <div className="text-xl font-bold text-zinc-950 tabular-nums">
                    {feed.meetingRequests.filter((m) => m.status === 'pending').length}
                  </div>
                  <div className="text-[11px] text-zinc-500">Meetings</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                  <div className="text-xl font-bold text-amber-700 tabular-nums">
                    {pendingNotices.length}
                  </div>
                  <div className="text-[11px] text-zinc-500">Draft Notices</div>
                </div>
              </div>
            </section>
          )}

          {visible.calendar && (
            <section
              onClick={() => onNavigate('academic_office')}
              className="h-full flex flex-col justify-between bg-white hover:border-zinc-400 rounded-[24px] p-5 border border-zinc-200/80 shadow-xs cursor-pointer space-y-3 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-semibold text-zinc-950">
                    Calendar &amp; Term Closing
                  </p>
                  <p className="text-xs text-zinc-500">Academic year &amp; lock readiness</p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F4F5F7] text-zinc-800 flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F4F5F7] flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-zinc-950 text-sm">
                    {feed.school.currentTerm || 'No Active Term'}
                  </div>
                  <div className="text-zinc-500 mt-0.5">
                    {feed.school.startsOn && feed.school.endsOn
                      ? `${feed.school.startsOn} to ${feed.school.endsOn}`
                      : 'Approve term dates & grading scheme'}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white text-zinc-800 font-semibold border border-zinc-200">
                  {feed.school.termLocked ? 'Locked' : 'Open Term'}
                </span>
              </div>
              <div className="text-xs text-zinc-900 font-semibold flex items-center gap-1">
                <span>Manage Calendar &amp; Term Lock</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </section>
          )}
        </div>
      )}

      {customizeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setCustomizeOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Customize Leadership Dashboard Widgets"
            className="w-full max-w-md bg-white rounded-[24px] p-6 shadow-2xl border border-zinc-200/80 space-y-4 ht-modal-transition"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-950">Customize Overview</h3>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F5F7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {WIDGET_META.map((w) => (
                <label
                  key={w.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[#F4F5F7] cursor-pointer text-sm"
                >
                  <div>
                    <div className="font-medium text-zinc-950">{w.label}</div>
                    <div className="text-xs text-zinc-500">{w.group}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={visible[w.id]}
                    onChange={() => setVisible((prev) => ({ ...prev, [w.id]: !prev[w.id] }))}
                    className="w-4 h-4 accent-[#18181B]"
                  />
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setVisible(DEFAULT_WIDGETS)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-black cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Default
              </button>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="px-5 py-2 rounded-full bg-[#18181B] text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ApprovalsInboxView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onNavigate: (tab: HeadteacherNavTab) => void;
}> = ({ feed, onNavigate }) => {
  const [typeFilter, setTypeFilter] = useState<'All' | InboxItem['type']>('All');
  const [ageFilter, setAgeFilter] = useState<'All' | '< 24h' | '> 24h'>('All');

  const items = useMemo<InboxItem[]>(() => {
    const out: InboxItem[] = [];
    const ageOf = (iso?: string | null): '< 24h' | '> 24h' => {
      if (!iso) return '< 24h';
      return Date.now() - new Date(iso).getTime() > 86400000 ? '> 24h' : '< 24h';
    };

    feed.marksSheets
      .filter((s) => s.status === 'submitted' || s.status === 'in_review')
      .forEach((s) =>
        out.push({
          id: `ms-${s.id}`,
          type: 'Marks Set',
          title: `${s.className} · ${s.subjectName}`,
          preparer: s.submittedByName || 'Subject Teacher',
          detail: `${s.enteredCount} entered · ${s.missingCount} missing · Avg ${s.meanScore ?? '—'}`,
          ageLabel: s.submittedAt ? new Date(s.submittedAt).toLocaleDateString() : 'Submitted',
          ageBucket: ageOf(s.submittedAt),
          targetTab: 'marks',
        }),
      );

    feed.markCorrections
      .filter((c) => c.status === 'pending')
      .forEach((c) =>
        out.push({
          id: `mc-${c.id}`,
          type: 'Correction',
          title: `${c.studentName} · ${c.subjectName} (${c.assessmentName})`,
          preparer: c.requestedByName,
          detail: `${c.oldScore ?? c.oldStatus} → ${c.newScore ?? c.newStatus} · ${c.reason}`,
          ageLabel: new Date(c.createdAt).toLocaleDateString(),
          ageBucket: ageOf(c.createdAt),
          targetTab: 'marks',
        }),
      );

    feed.promotionBatches
      .filter((b) => b.status === 'submitted_to_headteacher')
      .forEach((b) =>
        out.push({
          id: `pb-${b.id}`,
          type: 'Promotion',
          title: `Promotion list: ${b.title} (${b.sourceClassName})`,
          preparer: 'Administrator',
          detail: `${b.items.length} student placement(s) prepared`,
          ageLabel: new Date(b.createdAt).toLocaleDateString(),
          ageBucket: ageOf(b.createdAt),
          targetTab: 'students',
        }),
      );

    feed.statusRequests
      .filter((r) => r.status === 'pending_headteacher')
      .forEach((r) =>
        out.push({
          id: `sr-${r.id}`,
          type: 'Status Decision',
          title: `${r.requestedStatus.toUpperCase()}: ${r.studentName} (${r.className})`,
          preparer: 'Administrator',
          detail: `Effective ${r.effectiveDate} · ${r.reason}`,
          ageLabel: new Date(r.createdAt).toLocaleDateString(),
          ageBucket: ageOf(r.createdAt),
          targetTab: 'students',
        }),
      );

    feed.attendanceCorrections
      .filter((c) => c.status === 'pending')
      .forEach((c) =>
        out.push({
          id: `ac-${c.id}`,
          type: 'Attendance',
          title: `Attendance correction: ${c.studentName} (${c.date})`,
          preparer: c.requestedByName,
          detail: `${c.oldStatus} → ${c.newStatus} · ${c.reason}`,
          ageLabel: new Date(c.createdAt).toLocaleDateString(),
          ageBucket: ageOf(c.createdAt),
          targetTab: 'attendance',
        }),
      );

    feed.assignments
      .filter((a) => a.approvalStatus === 'pending')
      .forEach((a) =>
        out.push({
          id: `asg-${a.id}`,
          type: 'Assignment',
          title: `Teacher Assignment: ${a.teacherName} → ${a.className} · ${a.subjectName}`,
          preparer: 'Administrator',
          detail: `${a.weeklyPeriods} periods/week`,
          ageLabel: 'Pending',
          ageBucket: '< 24h',
          targetTab: 'staff',
        }),
      );

    feed.leaveRequests
      .filter((l) => l.status === 'pending')
      .forEach((l) =>
        out.push({
          id: `lv-${l.id}`,
          type: 'Leave',
          title: `Staff Leave: ${l.staffName} (${l.startsOn} to ${l.endsOn})`,
          preparer: l.staffName,
          detail: l.reason,
          ageLabel: new Date(l.createdAt).toLocaleDateString(),
          ageBucket: ageOf(l.createdAt),
          targetTab: 'staff',
        }),
      );

    feed.notices
      .filter((n) => n.status === 'draft')
      .forEach((n) =>
        out.push({
          id: `nt-${n.id}`,
          type: 'Notice',
          title: `Bulk / Policy Notice: ${n.title}`,
          preparer: 'Administrator / Teacher',
          detail: `Audience: ${n.audience} · ${n.body.slice(0, 90)}`,
          ageLabel: 'Draft',
          ageBucket: '< 24h',
          targetTab: 'parents',
        }),
      );

    feed.escalations
      .filter((e) => e.status !== 'closed')
      .forEach((e) =>
        out.push({
          id: `es-${e.id}`,
          type: 'Escalation',
          title: `Escalation: ${e.subject}`,
          preparer: e.senderType,
          detail: e.escalationReason || e.body.slice(0, 90),
          ageLabel: e.escalatedAt ? new Date(e.escalatedAt).toLocaleDateString() : 'Open',
          ageBucket: ageOf(e.escalatedAt ?? e.createdAt),
          targetTab: 'parents',
        }),
      );

    return out;
  }, [feed]);

  const filtered = items.filter(
    (i) =>
      (typeFilter === 'All' || i.type === typeFilter) &&
      (ageFilter === 'All' || i.ageBucket === ageFilter),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
            Approvals Inbox
          </h1>
          <p className="text-sm text-zinc-500">
            Every pending leadership decision prepared by Teachers or the School Administrator
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="px-3.5 py-2 rounded-full bg-white border border-zinc-200 text-xs font-medium outline-hidden"
          >
            {[
              'All',
              'Marks Set',
              'Correction',
              'Promotion',
              'Status Decision',
              'Attendance',
              'Assignment',
              'Leave',
              'Notice',
              'Escalation',
            ].map((t) => (
              <option key={t} value={t}>
                Type: {t}
              </option>
            ))}
          </select>
          <select
            value={ageFilter}
            onChange={(e) => setAgeFilter(e.target.value as typeof ageFilter)}
            className="px-3.5 py-2 rounded-full bg-white border border-zinc-200 text-xs font-medium outline-hidden"
          >
            <option value="All">Age: All</option>
            <option value="< 24h">&lt; 24 hours</option>
            <option value="> 24h">&gt; 24 hours</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="bg-white rounded-[24px] p-10 text-center border border-zinc-200/80 space-y-2">
          <CheckCircle2 className="w-9 h-9 text-zinc-700 mx-auto" />
          <h2 className="text-base font-semibold text-zinc-950">All decisions clear</h2>
          <p className="text-sm text-zinc-500">
            No pending items match the current type and age filters.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-[20px] p-4 sm:p-5 border border-zinc-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F7] text-zinc-800 text-[11px] font-semibold">
                    {item.type}
                  </span>
                  <span className="text-xs text-zinc-500">Prepared by {item.preparer}</span>
                  <span className="text-xs text-zinc-400">· {item.ageLabel}</span>
                </div>
                <p className="text-[15px] font-semibold text-zinc-950 truncate">{item.title}</p>
                <p className="text-xs text-zinc-600">{item.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(item.targetTab)}
                className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span>Open &amp; Decide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
