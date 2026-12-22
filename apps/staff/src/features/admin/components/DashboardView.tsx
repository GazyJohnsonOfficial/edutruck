import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Inbox,
  KeyRound,
  Mail,
  Moon,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Users,
  X,
} from 'lucide-react';
import { AttendanceChart } from './AttendanceChart';
import {
  isValidGhanaPhone,
  type AttendanceCorrectionItem,
  type AttendanceRegisterRow,
  type AttendanceTrendPoint,
  type CalendarEventItem,
  type GuardianRecord,
  type LinkVerificationItem,
  type MessageInboxItem,
  type NoticeItem,
  type RecordCorrectionItem,
  type RoleChangeRequest,
  type SchoolClass,
  type SchoolNavTab,
  type StatusRequestItem,
  type StudentRecord,
  type UserAccount,
} from '../data/schoolData';

interface DashboardViewProps {
  initialSubTab?: string | undefined;
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  linkQueue: LinkVerificationItem[];
  registers: AttendanceRegisterRow[];
  attendanceCorrections: AttendanceCorrectionItem[];
  recordCorrections: RecordCorrectionItem[];
  statusRequests: StatusRequestItem[];
  roleRequests: RoleChangeRequest[];
  users: UserAccount[];
  notices: NoticeItem[];
  inbox: MessageInboxItem[];
  events: CalendarEventItem[];
  trendData: Record<'1W' | '1M' | 'Term', AttendanceTrendPoint[]>;
  schoolName: string;
  currentTermName: string;
  adminName?: string;
  onNavigate: (tab: SchoolNavTab, subSection?: string) => void;
  onVerifyLink: (linkId: string, approve: boolean, reason?: string) => void;
  onApplyAttendanceCorrection: (correctionId: string) => void;
  onResolveRoleRequest: (reqId: string, decision: 'Approve' | 'Send to Owner' | 'Reject') => void;
  onRemindTeacher: (classId: string) => void;
}

type WidgetId =
  | 'enrolment'
  | 'registers'
  | 'waiting'
  | 'dataQuality'
  | 'attendanceChart'
  | 'calendar'
  | 'officeInbox'
  | 'notices'
  | 'accounts';

interface WidgetConfigMeta {
  id: WidgetId;
  label: string;
  description: string;
  group: 'KPI Overview' | 'Analytics & Schedule' | 'Operations';
}

const DASHBOARD_WIDGETS: WidgetConfigMeta[] = [
  {
    id: 'enrolment',
    label: 'Active Enrolment',
    description: 'Counts enrolled, suspended, and withdrawn students across active classes.',
    group: 'KPI Overview',
  },
  {
    id: 'registers',
    label: 'Today’s Registers',
    description: 'Tracks daily attendance completion and notifies class teachers.',
    group: 'KPI Overview',
  },
  {
    id: 'waiting',
    label: 'Waiting for Me',
    description: 'Shows pending verifications, role requests, and office queue items.',
    group: 'KPI Overview',
  },
  {
    id: 'dataQuality',
    label: 'Data Quality',
    description: 'Flags unassigned students, unverified guardians, and teacher gaps.',
    group: 'KPI Overview',
  },
  {
    id: 'attendanceChart',
    label: 'Daily Attendance Analytics',
    description: 'Plots daily class attendance percentages against the 95% target.',
    group: 'Analytics & Schedule',
  },
  {
    id: 'calendar',
    label: 'School Calendar',
    description: 'Displays upcoming holidays, exams, meetings, and term dates.',
    group: 'Analytics & Schedule',
  },
  {
    id: 'officeInbox',
    label: 'Office Inbox',
    description: 'Shows unread parent and staff inquiries waiting for an office reply.',
    group: 'Operations',
  },
  {
    id: 'notices',
    label: 'Notices & Broadcasts',
    description: 'Tracks draft, scheduled, and sent notices across parent and staff channels.',
    group: 'Operations',
  },
  {
    id: 'accounts',
    label: 'Accounts & MFA',
    description: 'Monitors pending staff invites, MFA enrollment gaps, and deactivated users.',
    group: 'Operations',
  },
];

const DEFAULT_VISIBLE_WIDGETS: Record<WidgetId, boolean> = {
  enrolment: true,
  registers: true,
  waiting: true,
  dataQuality: true,
  attendanceChart: true,
  calendar: true,
  officeInbox: true,
  notices: true,
  accounts: true,
};

const STORAGE_KEY_PREFIX = 'edutrack:admin:dashboard-widgets:';

type InboxTypeFilter =
  | 'All'
  | 'Links'
  | 'Imports'
  | 'Record Changes'
  | 'Accounts'
  | 'Roles'
  | 'Attendance'
  | 'Office Inbox'
  | 'Documents';

type AgeFilter = 'All' | 'Today' | '< 24h' | '> 24h';

interface TaskInboxRow {
  id: string;
  type: Exclude<InboxTypeFilter, 'All'>;
  title: string;
  detail: string;
  waitingAge: string;
  ageBucket: Exclude<AgeFilter, 'All'>;
  statusLabel: string;
  tone: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  onOpen: () => void;
}

export function DashboardView({
  initialSubTab,
  students,
  classes,
  guardians,
  linkQueue,
  registers,
  attendanceCorrections,
  recordCorrections,
  statusRequests,
  roleRequests,
  users,
  notices,
  inbox,
  events,
  trendData,
  schoolName,
  currentTermName,
  adminName = 'Administrator',
  onNavigate,
  onVerifyLink,
  onApplyAttendanceCorrection,
  onResolveRoleRequest,
  onRemindTeacher,
}: DashboardViewProps) {
  const [subTab, setSubTab] = useState<'dashboard' | 'inbox'>(
    initialSubTab === 'inbox' ? 'inbox' : 'dashboard',
  );
  const [typeFilter, setTypeFilter] = useState<InboxTypeFilter>('All');
  const [ageFilter, setAgeFilter] = useState<AgeFilter>('All');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(true);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const storageKey = `${STORAGE_KEY_PREFIX}${schoolName || 'default'}`;
  const [visibleWidgets, setVisibleWidgets] = useState<Record<WidgetId, boolean>>(() => {
    if (typeof window === 'undefined') return DEFAULT_VISIBLE_WIDGETS;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (!saved) return DEFAULT_VISIBLE_WIDGETS;
      const parsed = JSON.parse(saved) as Partial<Record<WidgetId, boolean>>;
      return { ...DEFAULT_VISIBLE_WIDGETS, ...parsed };
    } catch {
      return DEFAULT_VISIBLE_WIDGETS;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(visibleWidgets));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, visibleWidgets]);

  const toggleWidget = (id: WidgetId) => {
    setVisibleWidgets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetWidgets = () => {
    setVisibleWidgets(DEFAULT_VISIBLE_WIDGETS);
  };

  // Enrolment counts
  const activeStudents = students.filter((s) => s.status === 'Active');
  const withdrawnCount = students.filter((s) => s.status === 'Withdrawn').length;
  const suspendedCount = students.filter((s) => s.status === 'Suspended').length;
  const studentsWithoutClass = students.filter((s) => !s.classId);
  const studentsWithoutGuardian = students.filter((s) => s.guardians.every((g) => !g.verified));
  const missingOrExpiredDocs = students.filter(
    (s) =>
      s.documents.length === 0 ||
      s.documents.some((d) => d.expiryDate && new Date(d.expiryDate).getTime() <= Date.now()),
  );

  // Registers today
  const markedRegisters = registers.filter((r) => r.status === 'Marked');
  const missingRegisters = registers.filter((r) => r.status === 'Pending');

  // Inbox, Notices & Delivery
  const pendingLinks = linkQueue.filter((l) => l.status === 'Pending');
  const pendingAttCorr = attendanceCorrections.filter((c) => c.status === 'Pending');
  const pendingRoleReqs = roleRequests.filter((r) => r.status === 'Pending');
  const unreadMessages = [...inbox]
    .filter((m) => m.status === 'Open')
    .sort((a, b) => a.time.localeCompare(b.time));
  const draftNotices = notices.filter((n) => n.status === 'Draft');
  const scheduledNotices = notices.filter((n) => n.status === 'Scheduled');
  const sentNotices = notices.filter((n) => n.status === 'Sent');
  const unreachableNumbersCount = guardians.filter(
    (g) => Boolean(g.contactIssue) || !isValidGhanaPhone(g.phone),
  ).length;

  // Accounts health
  const invitedUsers = users.filter((u) => u.status === 'Invited');
  const deactivatedUsers = users.filter((u) => u.status === 'Deactivated');
  const usersWithoutMfa = users.filter((u) => u.status === 'Active' && !u.mfaEnabled);

  // Class teacher gaps
  const classesWithoutTeacher = classes.filter(
    (c) => !c.archived && (!c.classTeacher || c.classTeacher === 'Unassigned'),
  );
  const dataQualityTotal =
    studentsWithoutClass.length +
    studentsWithoutGuardian.length +
    unreachableNumbersCount +
    missingOrExpiredDocs.length +
    classesWithoutTeacher.length;

  const taskRows = useMemo<TaskInboxRow[]>(() => {
    const rows: TaskInboxRow[] = [];

    pendingLinks.forEach((l) => {
      rows.push({
        id: `link-${l.id}`,
        type: 'Links',
        title: `Guardian link to verify: ${l.guardianName} → ${l.requestedStudent}`,
        detail: `${l.relationship} · Supplied DOB ${l.suppliedDob} · Record DOB ${l.actualDob} · Submitted ${l.submittedDate}`,
        waitingAge: 'Pending',
        ageBucket: '< 24h',
        statusLabel: 'Verify',
        tone: 'text-[#B45309] bg-[#FEF3C7]',
        primaryLabel: 'Approve (MFA)',
        onPrimary: () => onVerifyLink(l.id, true),
        secondaryLabel: 'Reject',
        onSecondary: () => onVerifyLink(l.id, false, 'Details require verification'),
        onOpen: () => onNavigate('Guardians', 'verification'),
      });
    });

    if (studentsWithoutClass.length > 0) {
      rows.push({
        id: 'imports-unassigned',
        type: 'Imports',
        title: `Students without class (${studentsWithoutClass.length})`,
        detail: 'Unassigned students from intake or Excel import need class placement.',
        waitingAge: 'Open',
        ageBucket: '< 24h',
        statusLabel: 'Open Import / Data Quality',
        tone: 'text-[#E11D48] bg-[#FFF1F2]',
        primaryLabel: 'Open Quality List',
        onPrimary: () => onNavigate('Oversight', 'data-quality'),
        onOpen: () => onNavigate('Oversight', 'data-quality'),
      });
    }

    statusRequests
      .filter((r) => r.status === 'approved')
      .forEach((sr) => {
        rows.push({
          id: `status-approved-${sr.id}`,
          type: 'Record Changes',
          title: `Approved status decision ready to apply: ${sr.studentName}`,
          detail: `Headteacher approved ${sr.requestedStatus} (Effective ${sr.effectiveDate})`,
          waitingAge: 'Ready',
          ageBucket: 'Today',
          statusLabel: 'Ready to Apply',
          tone: 'text-[#059669] bg-[#ECFDF5]',
          primaryLabel: 'Open Status Queue',
          onPrimary: () => onNavigate('Students', 'status'),
          onOpen: () => onNavigate('Students', 'status'),
        });
      });

    recordCorrections
      .filter((rc) => rc.status === 'pending')
      .forEach((rc) => {
        rows.push({
          id: `reccorr-${rc.id}`,
          type: 'Record Changes',
          title: `Record correction request: ${rc.studentName}`,
          detail: `${rc.fieldName}: ${rc.oldValue ?? '—'} → ${rc.newValue} (${rc.reason})`,
          waitingAge: 'Pending',
          ageBucket: '< 24h',
          statusLabel: 'Review Document',
          tone: 'text-[#0284C7] bg-[#E0F2FE]',
          primaryLabel: 'Open Corrections',
          onPrimary: () => onNavigate('Students', 'corrections'),
          onOpen: () => onNavigate('Students', 'corrections'),
        });
      });

    invitedUsers.forEach((u) => {
      rows.push({
        id: `acc-invite-${u.id}`,
        type: 'Accounts',
        title: `Pending invitation: ${u.name}`,
        detail: `${u.email} · ${u.role} · MFA enrollment awaited on first sign-in`,
        waitingAge: 'Invited',
        ageBucket: '< 24h',
        statusLabel: 'Account Invite',
        tone: 'text-[#5B3DF5] bg-[#EEF2FF]',
        primaryLabel: 'Manage Accounts',
        onPrimary: () => onNavigate('Users', 'users'),
        onOpen: () => onNavigate('Users', 'users'),
      });
    });

    usersWithoutMfa.forEach((u) => {
      rows.push({
        id: `acc-mfa-${u.id}`,
        type: 'Accounts',
        title: `MFA not enrolled: ${u.name}`,
        detail: `${u.role} · ${u.email}`,
        waitingAge: 'Open',
        ageBucket: '> 24h',
        statusLabel: 'MFA Pending',
        tone: 'text-[#B45309] bg-[#FEF3C7]',
        primaryLabel: 'Account Help',
        onPrimary: () => onNavigate('Users', 'users'),
        onOpen: () => onNavigate('Users', 'users'),
      });
    });

    pendingRoleReqs.forEach((rr) => {
      rows.push({
        id: `role-${rr.id}`,
        type: 'Roles',
        title: `Role request: ${rr.userName} → ${rr.requestedRole}`,
        detail: rr.reason,
        waitingAge: rr.age,
        ageBucket: rr.age.includes('d') ? '> 24h' : '< 24h',
        statusLabel: rr.sensitive ? 'Owner Approval Required' : 'Standard',
        tone: rr.sensitive ? 'text-[#B45309] bg-[#FEF3C7]' : 'text-[#5B3DF5] bg-[#EEF2FF]',
        primaryLabel: rr.sensitive ? 'Pass to Owner' : 'Approve',
        onPrimary: () => onResolveRoleRequest(rr.id, rr.sensitive ? 'Send to Owner' : 'Approve'),
        secondaryLabel: 'Reject',
        onSecondary: () => onResolveRoleRequest(rr.id, 'Reject'),
        onOpen: () => onNavigate('Users', 'roles'),
      });
    });

    pendingAttCorr.forEach((ac) => {
      rows.push({
        id: `att-${ac.id}`,
        type: 'Attendance',
        title: `Attendance correction prepare: ${ac.studentName} (${ac.className})`,
        detail: `${ac.date}: ${ac.fromState} → ${ac.toState} · ${ac.reason}`,
        waitingAge: 'Today',
        ageBucket: 'Today',
        statusLabel: 'Check Window',
        tone: 'text-[#0284C7] bg-[#E0F2FE]',
        primaryLabel: 'Check / Forward',
        onPrimary: () => onApplyAttendanceCorrection(ac.id),
        onOpen: () => onNavigate('Attendance', 'corrections'),
      });
    });

    unreadMessages.forEach((msg) => {
      rows.push({
        id: `msg-${msg.id}`,
        type: 'Office Inbox',
        title: `Office message (${msg.senderRole}): ${msg.subject}`,
        detail: `From ${msg.sender} — ${msg.preview}`,
        waitingAge: msg.time,
        ageBucket: msg.time.includes('d') ? '> 24h' : 'Today',
        statusLabel: 'Open',
        tone: 'text-[#0F172A] bg-[#F1F5F9]',
        primaryLabel: 'Reply / Assign',
        onPrimary: () => onNavigate('Comms', 'inbox'),
        onOpen: () => onNavigate('Comms', 'inbox'),
      });
    });

    if (missingOrExpiredDocs.length > 0) {
      rows.push({
        id: 'docs-missing',
        type: 'Documents',
        title: `${missingOrExpiredDocs.length} student(s) with missing or expired documents`,
        detail: 'Birth records, medical forms or transfer letters require upload/renewal.',
        waitingAge: 'Ongoing',
        ageBucket: '> 24h',
        statusLabel: 'Missing / Expired',
        tone: 'text-[#E11D48] bg-[#FFF1F2]',
        primaryLabel: 'Open Filtered Students',
        onPrimary: () => onNavigate('Students', 'list'),
        onOpen: () => onNavigate('Students', 'list'),
      });
    }

    return rows;
  }, [
    pendingLinks,
    studentsWithoutClass.length,
    statusRequests,
    recordCorrections,
    invitedUsers,
    usersWithoutMfa,
    pendingRoleReqs,
    pendingAttCorr,
    unreadMessages,
    missingOrExpiredDocs.length,
    onVerifyLink,
    onNavigate,
    onResolveRoleRequest,
    onApplyAttendanceCorrection,
  ]);

  const filteredTasks = useMemo(
    () =>
      taskRows.filter(
        (t) =>
          (typeFilter === 'All' || t.type === typeFilter) &&
          (ageFilter === 'All' || t.ageBucket === ageFilter),
      ),
    [taskRows, typeFilter, ageFilter],
  );

  const upcomingEvents = events.slice(0, 5);

  const visibleKpis = (['enrolment', 'registers', 'waiting', 'dataQuality'] as WidgetId[]).filter(
    (id) => visibleWidgets[id],
  );
  const showMiddleRow = visibleWidgets.attendanceChart || visibleWidgets.calendar;
  const visibleOps = (['officeInbox', 'notices', 'accounts'] as WidgetId[]).filter(
    (id) => visibleWidgets[id],
  );
  const hiddenCount = Object.values(visibleWidgets).filter((v) => !v).length;
  const allHidden = visibleKpis.length === 0 && !showMiddleRow && visibleOps.length === 0;

  const hour = now.getHours();
  const greetingMeta =
    hour < 12
      ? {
          salutation: 'Good morning',
          subtitle:
            'Ready to oversee today’s registers, student admissions, and parent verifications.',
          Icon: Sunrise,
          iconTone: 'bg-amber-50 text-amber-600 border-amber-200/60',
        }
      : hour < 17
        ? {
            salutation: 'Good afternoon',
            subtitle:
              'Keep student records, attendance corrections, and office communications on track.',
            Icon: Sun,
            iconTone: 'bg-orange-50 text-orange-600 border-orange-200/60',
          }
        : {
            salutation: 'Good evening',
            subtitle:
              'Wrapping up daily office queues and reviewing pending approvals before close.',
            Icon: Moon,
            iconTone: 'bg-indigo-50 text-indigo-600 border-indigo-200/60',
          };
  const GreetingIcon = greetingMeta.Icon;
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="space-y-5">
      {showGreeting && (
        <section
          aria-label="Administrator greeting, time and date"
          className="bg-white rounded-[20px] px-4 sm:px-5 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${greetingMeta.iconTone}`}
            >
              <GreetingIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[15px] font-semibold text-neutral-950 truncate">
                  {greetingMeta.salutation}, {adminName}
                </p>
                <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#5B3DF5] text-[11px] font-semibold">
                  {currentTermName}
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-0.5 truncate">
                {greetingMeta.subtitle} · {taskRows.length} item{taskRows.length === 1 ? '' : 's'}{' '}
                in office queue
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#f5f6f7] border border-neutral-200/70 text-xs font-medium text-neutral-800">
              <Calendar className="w-3.5 h-3.5 text-[#5B3DF5] shrink-0" />
              <span>{formattedDate}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f5f6f7] border border-neutral-200/70 text-xs font-semibold text-neutral-900 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span>{formattedTime}</span>
            </div>
            <button
              type="button"
              onClick={() => setSubTab('inbox')}
              className="px-3.5 py-1.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Open Task Queue
            </button>
            <button
              type="button"
              onClick={() => setShowGreeting(false)}
              aria-label="Dismiss welcome greeting"
              className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Page Title & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
            {subTab === 'inbox' ? 'Task Inbox' : 'Dashboard'}
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            {schoolName} · {currentTermName} · Office &amp; Student Records Operations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('dashboard')}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'dashboard'
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            Overview Widgets
          </button>
          <button
            type="button"
            onClick={() => setSubTab('inbox')}
            className={`px-4 py-2 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'inbox'
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            <Inbox className="w-4 h-4" />
            Task Inbox ({taskRows.length})
          </button>

          {subTab === 'dashboard' && (
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="px-4 py-2 rounded-full bg-white hover:bg-neutral-50 text-neutral-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/70 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#5B3DF5]" />
              Customize Dashboard
              {hiddenCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#5B3DF5] text-xs font-semibold tabular-nums">
                  {hiddenCount} hidden
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {subTab === 'dashboard' && (
        <div className="space-y-5">
          {allHidden ? (
            <section className="bg-white rounded-[22px] p-10 text-center border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <SlidersHorizontal className="w-9 h-9 text-[#5B3DF5] mx-auto" />
              <h2 className="text-lg font-semibold text-neutral-950">
                All dashboard widgets are hidden
              </h2>
              <p className="text-sm text-neutral-500 max-w-md mx-auto">
                Restore individual operational widgets or reset to the default layout using
                Customize Dashboard.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetWidgets}
                  className="px-4 py-2 rounded-full bg-black text-white text-sm font-medium cursor-pointer"
                >
                  Restore Default Widgets
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* Row 1: Customizable KPI Row */}
              {visibleKpis.length > 0 && (
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch ${
                    visibleKpis.length >= 4
                      ? 'xl:grid-cols-4'
                      : visibleKpis.length === 3
                        ? 'xl:grid-cols-3'
                        : visibleKpis.length === 2
                          ? 'xl:grid-cols-2'
                          : 'xl:grid-cols-1'
                  }`}
                >
                  {visibleWidgets.enrolment && (
                    <section
                      onClick={() => onNavigate('Students', 'list')}
                      className="bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-semibold text-neutral-950">
                            Active Enrolment
                          </p>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Current students across active classes and status lists.
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                          <Users className="w-4.5 h-4.5" />
                        </span>
                      </div>
                      <div>
                        <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                          {activeStudents.length}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mt-2 pt-3 border-t border-neutral-100">
                          <span>
                            Classes:{' '}
                            <strong className="text-neutral-900">
                              {classes.filter((c) => !c.archived).length}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>
                            Suspended: <strong className="text-amber-700">{suspendedCount}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Withdrawn: <strong className="text-rose-600">{withdrawnCount}</strong>
                          </span>
                        </div>
                      </div>
                    </section>
                  )}

                  {visibleWidgets.registers && (
                    <section className="bg-white rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 flex flex-col justify-between gap-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-semibold text-neutral-950">
                            Today’s Registers
                          </p>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Tracks daily register completion and sends teacher reminders.
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <ClipboardCheck className="w-4.5 h-4.5" />
                        </span>
                      </div>
                      <div>
                        <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                          {markedRegisters.length}
                          <span className="text-lg font-medium text-neutral-400">
                            /{registers.length}
                          </span>
                        </p>
                        <div className="flex items-center justify-between gap-2 text-xs font-medium mt-2 pt-3 border-t border-neutral-100">
                          {missingRegisters[0] ? (
                            <button
                              type="button"
                              onClick={() => onRemindTeacher(missingRegisters[0]!.id)}
                              className="text-amber-700 hover:underline cursor-pointer truncate"
                            >
                              Remind {missingRegisters[0].className} teacher
                            </button>
                          ) : (
                            <span className="text-emerald-700">
                              {registers.length === 0
                                ? 'Add classes to track registers'
                                : 'All registers submitted'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate('Attendance', 'overview')}
                            className="text-indigo-600 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            Open <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </section>
                  )}

                  {visibleWidgets.waiting && (
                    <section
                      onClick={() => setSubTab('inbox')}
                      className="bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-semibold text-neutral-950">
                            Waiting for Me
                          </p>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Pending verifications, role requests, attendance edits &amp; office
                            tasks.
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                          <Inbox className="w-4.5 h-4.5" />
                        </span>
                      </div>
                      <div>
                        <p className="text-3xl font-bold text-indigo-600 tabular-nums">
                          {taskRows.length}
                        </p>
                        <div className="flex flex-wrap gap-2 text-xs text-neutral-500 mt-2 pt-3 border-t border-neutral-100">
                          <span>
                            Links:{' '}
                            <strong className="text-neutral-900">{pendingLinks.length}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Roles:{' '}
                            <strong className="text-neutral-900">{pendingRoleReqs.length}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Att:{' '}
                            <strong className="text-neutral-900">{pendingAttCorr.length}</strong>
                          </span>
                        </div>
                      </div>
                    </section>
                  )}

                  {visibleWidgets.dataQuality && (
                    <section
                      onClick={() => onNavigate('Oversight', 'data-quality')}
                      className="bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-semibold text-neutral-950">Data Quality</p>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Flags unassigned students, unverified guardians &amp; teacher gaps.
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4.5 h-4.5" />
                        </span>
                      </div>
                      <div>
                        <p className="text-3xl font-bold text-neutral-950 tabular-nums">
                          {dataQualityTotal}
                        </p>
                        <p className="text-xs text-neutral-500 mt-2 pt-3 border-t border-neutral-100 truncate">
                          {studentsWithoutClass.length} no class · {studentsWithoutGuardian.length}{' '}
                          unverified · {classesWithoutTeacher.length} teacher gaps
                        </p>
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* Row 2: Customizable Analytics & Calendar */}
              {showMiddleRow && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  {visibleWidgets.attendanceChart && (
                    <div className={visibleWidgets.calendar ? 'lg:col-span-8' : 'lg:col-span-12'}>
                      <AttendanceChart data={trendData} />
                    </div>
                  )}

                  {visibleWidgets.calendar && (
                    <section
                      onClick={() => onNavigate('Structure', 'calendar')}
                      className={`${
                        visibleWidgets.attendanceChart ? 'lg:col-span-4' : 'lg:col-span-12'
                      } bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 pb-4 border-b border-neutral-100">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <Calendar className="w-4 h-4" />
                              </span>
                              <h2 className="text-[17px] font-semibold text-neutral-950">
                                School Calendar
                              </h2>
                            </div>
                            <p className="text-xs text-neutral-500 mt-1.5">
                              Upcoming holidays, exam weeks, parent meetings, and term dates.
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-indigo-600 shrink-0">
                            Manage
                          </span>
                        </div>

                        {upcomingEvents.length === 0 ? (
                          <div className="py-10 text-center space-y-2">
                            <p className="text-sm font-medium text-neutral-700">
                              No upcoming events scheduled yet.
                            </p>
                            <p className="text-xs text-neutral-500">
                              Create term milestones and school meetings under School Structure →
                              Calendar.
                            </p>
                          </div>
                        ) : (
                          <div className="mt-4 space-y-2.5">
                            {upcomingEvents.map((ev) => (
                              <div
                                key={ev.id}
                                className="p-3 rounded-xl bg-[#f5f6f7] flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-neutral-900 truncate">
                                    {ev.title}
                                  </p>
                                  <p className="text-xs text-neutral-500">
                                    {ev.category} · {ev.audience}
                                  </p>
                                </div>
                                <span className="text-xs font-medium text-neutral-700 shrink-0 tabular-nums">
                                  {ev.date}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-4 mt-4 border-t border-neutral-100 flex items-center justify-between text-xs font-medium text-neutral-500">
                        <span>Active Term: {currentTermName}</span>
                        <span className="text-indigo-600 font-semibold inline-flex items-center gap-1">
                          Open Calendar <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* Row 3: Customizable Office & Access Widgets (Office Inbox, Notices, Accounts & MFA) */}
              {visibleOps.length > 0 && (
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${
                    visibleOps.length === 3
                      ? 'xl:grid-cols-3'
                      : visibleOps.length === 2
                        ? 'xl:grid-cols-2'
                        : 'xl:grid-cols-1'
                  }`}
                >
                  {visibleWidgets.officeInbox && (
                    <section
                      onClick={() => onNavigate('Comms', 'inbox')}
                      className="bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15.5px] font-semibold text-neutral-950 inline-flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                              <Mail className="w-4 h-4" />
                            </span>
                            Office Inbox
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 tabular-nums">
                            {unreadMessages.length} Open
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-1.5">
                          Incoming inquiries from parents and staff awaiting office reply or
                          escalation.
                        </p>
                      </div>
                      <p className="text-sm text-neutral-700 line-clamp-2">
                        {unreadMessages[0]
                          ? `Oldest open (${unreadMessages[0].sender}): ${unreadMessages[0].subject}`
                          : 'All parent and staff messages have been answered.'}
                      </p>
                      <span className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1 pt-2 border-t border-neutral-100">
                        Open Office Inbox <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </section>
                  )}

                  {visibleWidgets.notices && (
                    <section
                      onClick={() => onNavigate('Comms', 'sent')}
                      className="bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15.5px] font-semibold text-neutral-950 inline-flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                              <Send className="w-4 h-4" />
                            </span>
                            Notices &amp; Broadcasts
                          </span>
                          <span className="text-xs font-medium text-neutral-500 tabular-nums">
                            {sentNotices.length} Sent
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-1.5">
                          Summarizes parent and staff notices across drafts, scheduled sends, and
                          delivered messages.
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5 text-center">
                        <div className="p-2.5 rounded-xl bg-amber-50/80">
                          <p className="text-xs text-amber-800">Drafts</p>
                          <p className="text-base font-bold text-amber-900 tabular-nums">
                            {draftNotices.length}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-indigo-50/80">
                          <p className="text-xs text-indigo-800">Scheduled</p>
                          <p className="text-base font-bold text-indigo-900 tabular-nums">
                            {scheduledNotices.length}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-50/80">
                          <p className="text-xs text-emerald-800">Delivered</p>
                          <p className="text-base font-bold text-emerald-900 tabular-nums">
                            {sentNotices.length}
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {visibleWidgets.accounts && (
                    <section
                      onClick={() => onNavigate('Users', 'users')}
                      className="bg-white hover:bg-neutral-50/70 rounded-[22px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] border border-neutral-200/60 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15.5px] font-semibold text-neutral-950 inline-flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                              <KeyRound className="w-4 h-4" />
                            </span>
                            Accounts &amp; MFA
                          </span>
                          <span className="text-xs font-semibold text-neutral-500 tabular-nums">
                            {users.length} Users
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-1.5">
                          Monitors pending staff invitations, accounts without MFA enrolled, and
                          deactivated access.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs font-medium">
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700">
                          Invites: {invitedUsers.length}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800">
                          No MFA: {usersWithoutMfa.length}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-700">
                          Deactivated: {deactivatedUsers.length}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1 pt-2 border-t border-neutral-100">
                        Manage Users &amp; Roles <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {subTab === 'inbox' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-neutral-950">Administrator Task Inbox</h2>
              <p className="text-sm text-neutral-500 mt-0.5">
                Filter pending office actions by category or waiting time and resolve directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as InboxTypeFilter)}
                className="px-3.5 py-2 rounded-xl bg-[#f5f6f7] text-sm text-neutral-900"
              >
                <option value="All">All Types</option>
                <option value="Links">Guardian Links</option>
                <option value="Imports">Imports</option>
                <option value="Record Changes">Record Changes</option>
                <option value="Accounts">Account Requests</option>
                <option value="Roles">Role Requests</option>
                <option value="Attendance">Attendance Corrections</option>
                <option value="Office Inbox">Office Messages</option>
                <option value="Documents">Documents</option>
              </select>
              <select
                value={ageFilter}
                onChange={(e) => setAgeFilter(e.target.value as AgeFilter)}
                className="px-3.5 py-2 rounded-xl bg-[#f5f6f7] text-sm text-neutral-900"
              >
                <option value="All">All Ages</option>
                <option value="Today">Today</option>
                <option value="< 24h">Under 24h</option>
                <option value="> 24h">Over 24h</option>
              </select>
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
              <p className="text-base font-semibold text-neutral-950">
                Inbox clear for selected filter
              </p>
              <p className="text-sm text-neutral-500">
                All office tasks matching this type and age filter have been handled.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${task.tone}`}
                      >
                        {task.type}
                      </span>
                      <span className="text-xs font-medium text-neutral-500">
                        Waiting: {task.waitingAge} · {task.statusLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={task.onOpen}
                      className="text-left text-[15px] font-semibold text-neutral-950 hover:text-indigo-600 cursor-pointer block truncate"
                    >
                      {task.title}
                    </button>
                    <p className="text-sm text-neutral-500">{task.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {task.secondaryLabel && task.onSecondary && (
                      <button
                        type="button"
                        onClick={task.onSecondary}
                        className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-sm font-medium text-neutral-700 cursor-pointer"
                      >
                        {task.secondaryLabel}
                      </button>
                    )}
                    {task.primaryLabel && task.onPrimary && (
                      <button
                        type="button"
                        onClick={task.onPrimary}
                        className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#A78BFA]" />
                        {task.primaryLabel}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Dashboard Customization Modal */}
      {customizeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCustomizeOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Customize Dashboard Widgets"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-[24px] sm:rounded-[24px] border border-neutral-200 shadow-2xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto space-y-5"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-indigo-50 text-[#5B3DF5] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-neutral-950">Customize Dashboard</h2>
                  <p className="text-xs text-neutral-500">
                    Choose which widgets appear on your Administrator Dashboard overview.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                aria-label="Close customization dialog"
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {DASHBOARD_WIDGETS.map((w) => {
                const enabled = visibleWidgets[w.id];
                return (
                  <label
                    key={w.id}
                    className="p-3.5 rounded-2xl border border-neutral-200/80 hover:border-neutral-300 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-neutral-950">{w.label}</p>
                        <span className="px-2 py-0.5 rounded-full bg-[#f5f6f7] text-neutral-600 text-[11px] font-medium">
                          {w.group}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5">{w.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleWidget(w.id)}
                      className="w-4.5 h-4.5 accent-black cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
              <button
                type="button"
                onClick={resetWidgets}
                className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-sm font-medium text-neutral-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Default
              </button>
              <button
                type="button"
                onClick={() => setCustomizeOpen(false)}
                className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
