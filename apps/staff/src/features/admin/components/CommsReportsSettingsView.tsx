/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  DollarSign,
  Download,
  Lock,
  Mail,
  MessageSquare,
  Paperclip,
  Printer,
  Send,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  truncateTwoDecimals,
  type AbsenceFollowUpItem,
  type ApprovalThresholdItem,
  type CalendarEventItem,
  type DataActivityRecord,
  type FeeChangeRequest,
  type FeeStructureItem,
  type GuardianRecord,
  type MarkCorrectionRequest,
  type MarksSubmission,
  type MessageInboxItem,
  type NoticeItem,
  type PaymentReceiptViewItem,
  type SchoolClass,
  type SchoolSettingsState,
  type StudentRecord,
  type StudentStatus,
  type UserAccount,
  todayLabel,
  isoInDays,
} from '../data/schoolData';
import { ParentAppVisibilityPanel } from './ParentAppVisibilityPanel';

interface CommsViewProps {
  initialSubTab?: string | undefined;
  notices: NoticeItem[];
  inbox: MessageInboxItem[];
  events: CalendarEventItem[];
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  marksSubmissions: MarksSubmission[];
  corrections?: MarkCorrectionRequest[];
  users: UserAccount[];
  dataHistory: DataActivityRecord[];
  feeStructures: FeeStructureItem[];
  feeRequests: FeeChangeRequest[];
  paymentReceipts: PaymentReceiptViewItem[];
  feesCollectedToday?: number | undefined;
  absenceFollowUps: AbsenceFollowUpItem[];
  settings: SchoolSettingsState;
  onSendNotice: (notice: NoticeItem, options?: { isBulkSms?: boolean; isEmergency?: boolean }) => void;
  onUpdateInboxItem: (
    id: string,
    status: MessageInboxItem['status'],
    internalNote?: string
  ) => void;
  onAssignInbox: (id: string, staffName: string) => void;
  onRepairGuardianPhone: (guardianId: string, phone: string) => void;
  onRecordReportExport: (reportTitle: string, rowCount: number) => void;
  onMfaExportGuard: (title: string, rowCount: number, runDownload: () => void) => void;
  onToggleStudentFeeCleared: (studentId: string) => void;
  onSubmitFeeRequest: (req: FeeChangeRequest) => void;
  onAddEvent: (ev: CalendarEventItem) => void;
  onToast: (msg: string) => void;
}

type CommsSubTab =
  | 'compose'
  | 'inbox'
  | 'delivery'
  | 'templates'
  | 'calendar'
  | 'reports'
  | 'fee-policy';

interface BuiltReport {
  title: string;
  headers: string[];
  rows: string[][];
}

export function CommsReportsView({
  initialSubTab,
  notices,
  inbox,
  events,
  students,
  classes,
  guardians,
  marksSubmissions,
  corrections = [],
  users,
  dataHistory,
  feeStructures,
  feeRequests,
  paymentReceipts,
  feesCollectedToday = 0,
  absenceFollowUps,
  settings,
  onSendNotice,
  onUpdateInboxItem,
  onAssignInbox,
  onRepairGuardianPhone,
  onRecordReportExport,
  onMfaExportGuard,
  onToggleStudentFeeCleared,
  onSubmitFeeRequest,
  onAddEvent,
  onToast,
}: CommsViewProps) {
  const [subTab, setSubTab] = useState<CommsSubTab>(
    initialSubTab === 'fee-policy' ? 'fee-policy' : initialSubTab === 'reports' ? 'reports' : 'compose'
  );

  // Compose state
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('All Parents');
  const [channel, setChannel] = useState<NoticeItem['channel']>('In-App & SMS');
  const [scheduleTime, setScheduleTime] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [body, setBody] = useState(
    'Dear {{guardian_name}}, Term 1 ends on Dec 18. Please check the parent app for updates.'
  );
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
  const [emergencyBody, setEmergencyBody] = useState(
    'URGENT SCHOOL SAFETY NOTICE: Early campus dismissal today at 1:30 PM. Authorized collectors must present ID.'
  );

  // Inbox internal notes drafts
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Delivery phone repair drafts
  const [phoneRepairDrafts, setPhoneRepairDrafts] = useState<Record<string, string>>({});

  // Reports Center filters & print modal
  const [reportClassFilter, setReportClassFilter] = useState('All');
  const [reportStatusFilter, setReportStatusFilter] = useState<'All' | StudentStatus>('All');
  const [printPreviewReport, setPrintPreviewReport] = useState<BuiltReport | null>(null);

  // Events form
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => isoInDays(7));
  const [evCat, setEvCat] = useState<CalendarEventItem['category']>('Academic');

  // Fee policy request
  const [feeReqTitle, setFeeReqTitle] = useState('');
  const [feeReqNote, setFeeReqNote] = useState('');

  const templates = [
    {
      name: 'Report Card Published',
      text: 'Hello {{guardian_name}}, {{student_name}} Term 1 report card is now available in the parent app.',
    },
    {
      name: 'Fee Balance Reminder',
      text: 'Dear {{guardian_name}}, kindly note {{student_name}} has an outstanding fee balance of {{balance}}.',
    },
    {
      name: 'Parent-Teacher Meeting',
      text: 'You are invited to the {{class_name}} review meeting on {{event_date}} at {{time}}.',
    },
  ];

  // §12 All 17 Reports
  const reportItems = [
    'Student Master List',
    'Class Lists & Streams',
    'Guardian Contact Directory',
    'Enrolment Summary',
    'Student Status Changes',
    'Term Attendance Summary',
    'Absence Follow-Up Report',
    'Marks Completion Status',
    'Class Results & Positions',
    'Subject Broadsheets',
    'Class Positions List',
    'Report Card Batch Summary',
    'Mark Corrections Report',
    'Excel Import History',
    'System Users & Roles List',
    'Message Delivery Report',
    'Data Quality Issues List',
  ];

  const estimatedRecipients = useMemo(() => {
    if (audience === 'All Parents') return 312;
    if (audience === 'All Teaching Staff') return 24;
    if (audience === 'Selected Students') return 18;
    const matchClass = classes.find((c) => `${c.name} Parents` === audience);
    return matchClass ? matchClass.enrolled : 35;
  }, [audience, classes]);

  const smsSegments = Math.max(1, Math.ceil(body.length / 160));
  const requiresBulkApproval =
    channel !== 'In-App' && estimatedRecipients >= settings.bulkSmsSecondApprovalThreshold;

  const filteredReportStudents = useMemo(
    () =>
      students.filter((s) => {
        const matchCls = reportClassFilter === 'All' || s.className === reportClassFilter;
        const matchStatus = reportStatusFilter === 'All' || s.status === reportStatusFilter;
        return matchCls && matchStatus;
      }),
    [students, reportClassFilter, reportStatusFilter]
  );

  const previewStudent = students[0] ?? null;
  const previewStudentName = previewStudent
    ? `${previewStudent.firstName} ${previewStudent.lastName}`
    : 'Student Name';
  const previewGuardianName = previewStudent?.guardians[0]?.name ?? 'Guardian Name';
  const previewBalance = previewStudent
    ? formatCurrency(Math.max(0, previewStudent.feeBilled - previewStudent.feePaid))
    : 'GH₵0';

  const buildReportData = (repName: string): BuiltReport => {
    switch (repName) {
      case 'Student Master List':
        return {
          title: repName,
          headers: ['Admission #', 'Student Name', 'Class', 'Stream', 'Gender', 'Status'],
          rows: filteredReportStudents.map((s) => [
            s.admissionNo,
            `${s.firstName} ${s.lastName}`,
            s.className,
            s.stream,
            s.gender,
            s.status,
          ]),
        };
      case 'Class Lists & Streams':
        return {
          title: repName,
          headers: ['Class', 'Level', 'Stream', 'Class Teacher', 'Enrolled', 'Capacity'],
          rows: classes
            .filter((c) => reportClassFilter === 'All' || c.name === reportClassFilter)
            .map((c) => [
              c.name,
              c.level,
              c.stream,
              c.classTeacher,
              String(c.enrolled),
              String(c.capacity),
            ]),
        };
      case 'Guardian Contact Directory':
        return {
          title: repName,
          headers: ['Guardian', 'Phone', 'Email', 'App Status', 'Children', 'Issue'],
          rows: guardians.map((g) => [
            g.name,
            g.phone,
            g.email,
            g.appStatus,
            g.childrenNames.join(' / '),
            g.contactIssue || 'OK',
          ]),
        };
      case 'Term Attendance Summary':
        return {
          title: repName,
          headers: ['Admission #', 'Student', 'Class', 'Rate', 'Present', 'Late', 'Absent'],
          rows: filteredReportStudents.map((s) => [
            s.admissionNo,
            `${s.firstName} ${s.lastName}`,
            s.className,
            `${s.attendanceRate}%`,
            String(s.presentDays),
            String(s.lateDays),
            String(s.absentDays),
          ]),
        };
      case 'Marks Completion Status':
        return {
          title: repName,
          headers: ['Class', 'Subject', 'Teacher', 'Status', 'Scored', 'Average'],
          rows: marksSubmissions
            .filter((m) => reportClassFilter === 'All' || m.className === reportClassFilter)
            .map((m) => [
              m.className,
              m.subject,
              m.teacher,
              m.status,
              `${m.studentsScored}/${m.totalStudents}`,
              `${m.averageScore}%`,
            ]),
        };
      case 'Class Results & Positions':
        return {
          title: repName,
          headers: ['Admission #', 'Student', 'Class', 'Term Average', 'Position'],
          rows: [...filteredReportStudents]
            .sort((a, b) => b.termAverage - a.termAverage)
            .map((s) => [
              s.admissionNo,
              `${s.firstName} ${s.lastName}`,
              s.className,
              `${s.termAverage}%`,
              s.classPosition,
            ]),
        };
      case 'Subject Broadsheets':
        return {
          title: repName,
          headers: ['Class', 'Subject', 'Teacher', 'Last Term Avg', 'Current Avg', 'Outliers'],
          rows: marksSubmissions
            .filter((m) => reportClassFilter === 'All' || m.className === reportClassFilter)
            .map((m) => [
              m.className,
              m.subject,
              m.teacher,
              `${m.lastTermAvg}%`,
              `${m.averageScore}%`,
              m.outliers.join('; ') || 'None',
            ]),
        };
      case 'Enrolment Summary':
        return {
          title: repName,
          headers: ['Class', 'Level', 'Enrolled', 'Capacity', 'Utilization %'],
          rows: classes.map((c) => [
            c.name,
            c.level,
            String(c.enrolled),
            String(c.capacity),
            `${Math.round((c.enrolled / Math.max(1, c.capacity)) * 100)}%`,
          ]),
        };
      case 'Absence Follow-Up Report':
        return {
          title: repName,
          headers: ['Student', 'Class', 'Consecutive Days', 'Pattern', 'Followed Up'],
          rows: absenceFollowUps.map((f) => [
            f.studentName,
            f.className,
            String(f.consecutiveDays),
            f.pattern,
            f.followedUp ? 'Yes' : 'Pending',
          ]),
        };
      case 'Class Positions List':
        return {
          title: repName,
          headers: ['Class', 'Student', 'Term Average (Truncated)', 'Competition Rank'],
          rows: [...filteredReportStudents]
            .filter((s) => s.termAverage > 0)
            .sort((a, b) => b.termAverage - a.termAverage)
            .map((s) => [
              s.className,
              `${s.firstName} ${s.lastName}`,
              `${truncateTwoDecimals(s.termAverage)}%`,
              s.classPosition,
            ]),
        };
      case 'Report Card Batch Summary':
        return {
          title: repName,
          headers: ['Class', 'Enrolled', 'Marks Ready', 'Fee Unpaid Count'],
          rows: classes.map((c) => {
            const pending = marksSubmissions.filter(
              (m) => m.className === c.name && m.status !== 'Approved' && m.status !== 'Published'
            ).length;
            const unpaid = students.filter((s) => s.className === c.name && !s.feeCleared).length;
            return [c.name, String(c.enrolled), pending === 0 ? 'Yes' : `${pending} pending`, String(unpaid)];
          }),
        };
      case 'Mark Corrections Report':
        return {
          title: repName,
          headers: ['Student', 'Class', 'Subject', 'Assessment', 'Before', 'After', 'Reason', 'Status'],
          rows: corrections.map((c) => [
            c.studentName,
            c.className,
            c.subject,
            c.assessment,
            String(c.beforeScore),
            String(c.afterScore),
            c.reason,
            c.status,
          ]),
        };
      case 'Message Delivery Report':
        return {
          title: repName,
          headers: ['Title', 'Audience', 'Channel', 'Status', 'Delivered', 'Read', 'Failed'],
          rows: notices.map((n) => [
            n.title,
            n.audience,
            n.channel,
            n.status,
            String(n.deliveredCount ?? 0),
            String(n.readCount ?? 0),
            String(n.failedCount ?? 0),
          ]),
        };
      case 'Data Quality Issues List': {
        const dqRows: string[][] = [];
        students.forEach((s) => {
          if (!s.classId) dqRows.push([s.admissionNo, `${s.firstName} ${s.lastName}`, 'Missing Class']);
          if (s.guardians.length === 0) dqRows.push([s.admissionNo, `${s.firstName} ${s.lastName}`, 'Missing Guardian']);
          if (s.guardians.some((g) => !g.verified)) dqRows.push([s.admissionNo, `${s.firstName} ${s.lastName}`, 'Unverified Guardian Link']);
          if (!s.photoUrl) dqRows.push([s.admissionNo, `${s.firstName} ${s.lastName}`, 'Missing Photo']);
        });
        return {
          title: repName,
          headers: ['Admission #', 'Student', 'Issue'],
          rows: dqRows,
        };
      }
      case 'Student Status Changes':
        return {
          title: repName,
          headers: ['Admission #', 'Student', 'Status', 'Latest Change Date', 'Action Detail'],
          rows: filteredReportStudents.map((s) => {
            const latest = s.history[0];
            return [
              s.admissionNo,
              `${s.firstName} ${s.lastName}`,
              s.status,
              latest?.date ?? s.admissionDate,
              latest ? `${latest.action}: ${latest.detail}` : 'Initial enrollment',
            ];
          }),
        };
      case 'Excel Import History':
        return {
          title: repName,
          headers: ['Type', 'Activity', 'Actor', 'Timestamp', 'Rows', 'Status'],
          rows: dataHistory.map((d) => [
            d.type,
            d.title,
            d.actor,
            d.timestamp,
            String(d.rowCount),
            d.status,
          ]),
        };
      default:
        return {
          title: repName,
          headers: ['Name', 'Email', 'Role', 'Scope', 'Status', 'MFA'],
          rows: users.map((u) => [
            u.name,
            u.email,
            u.role,
            u.scope,
            u.status,
            u.mfaEnabled ? 'Enabled' : 'Pending',
          ]),
        };
    }
  };

  const downloadCsvReport = (repName: string) => {
    const built = buildReportData(repName);
    const executeDownload = () => {
      const esc = (cell: string) => `"${cell.replace(/"/g, '""')}"`;
      const stampRows = [
        `"School: ${settings.schoolName}","Export: ${repName}","Date: ${todayLabel()}","Watermark: Confidential Administrator Export"`,
        built.headers.map(esc).join(','),
        ...built.rows.map((row) => row.map(esc).join(',')),
      ].join('\n');
      const blob = new Blob([stampRows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${repName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onRecordReportExport(repName, built.rows.length);
      onToast(`Downloaded ${repName} (${built.rows.length} rows, watermarked)`);
    };

    const isSensitiveExport =
      repName === 'Guardian Contact Directory' || built.rows.length >= 25;
    if (isSensitiveExport) {
      onMfaExportGuard(repName, built.rows.length, executeDownload);
    } else {
      executeDownload();
    }
  };

  const bouncedGuardians = guardians.filter((g) => Boolean(g.contactIssue));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E4E7EC] overflow-x-auto">
        {(
          [
            { id: 'compose', label: 'Compose Notice' },
            { id: 'inbox', label: `Message Inbox (${inbox.filter((m) => m.status === 'Open').length})` },
            { id: 'delivery', label: 'Delivery Report' },
            { id: 'templates', label: 'Templates' },
            { id: 'calendar', label: 'Events & Calendar' },
            { id: 'reports', label: 'Reports Center' },
            { id: 'fee-policy', label: 'Fee Policy (Read-Only)' },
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

      {/* 1. COMPOSE & PARENT PREVIEW */}
      {subTab === 'compose' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-7 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#111827]">Compose Notice / Message</h2>
              <button
                type="button"
                onClick={() => setEmergencyModalOpen(true)}
                className="px-3 py-1.5 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#E11D48] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                One-Step Emergency Notice
              </button>
            </div>

            {/* Quiet Hours & SMS Quota Banner (§10) */}
            <div className="p-3 rounded-[14px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <span className="text-[#4B5563]">
                Quiet Hours: <strong className="text-[#111827]">{settings.quietHours}</strong> (Non-urgent SMS queued until morning)
              </span>
              <span className="font-semibold text-[#5B3DF5] tabular-nums">
                Monthly SMS Quota: {settings.smsUsedThisMonth.toLocaleString()} /{' '}
                {settings.smsMonthlyLimit.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Audience
                </label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                >
                  <option value="All Parents">All Parents</option>
                  {classes.map((c) => (
                    <option key={c.id} value={`${c.name} Parents`}>
                      {c.name} Parents
                    </option>
                  ))}
                  <option value="All Teaching Staff">All Teaching Staff</option>
                  <option value="Selected Students">Selected Students</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Channel
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as NoticeItem['channel'])}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px]"
                >
                  <option value="In-App & SMS">In-App &amp; SMS</option>
                  <option value="In-App">In-App Only</option>
                  <option value="SMS">SMS Only</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Schedule (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">Subject</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Notice subject..."
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Message Body ({body.length} chars · {smsSegments} SMS segment)
              </label>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <label className="px-3.5 py-2 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12px] font-medium text-[#374151] inline-flex items-center gap-1.5 cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5 text-[#6C47FF]" />
                  <span>{attachmentName ? attachmentName : 'Attach File (Optional)'}</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setAttachmentName(f.name);
                    }}
                  />
                </label>
                {attachmentName && (
                  <button
                    type="button"
                    onClick={() => setAttachmentName('')}
                    className="text-[11.5px] text-[#E11D48] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!title.trim()) {
                    onToast('Enter a subject for the notice.');
                    return;
                  }
                  onSendNotice(
                    {
                      id: `not-${Date.now()}`,
                      title: title.trim(),
                      audience,
                      channel,
                      status: scheduleTime ? 'Scheduled' : 'Sent',
                      timestamp: scheduleTime ? `Scheduled ${scheduleTime}` : 'Just now',
                      deliveredCount: scheduleTime ? 0 : estimatedRecipients,
                      failedCount: 0,
                      readCount: 0,
                      body,
                      attachmentName: attachmentName || undefined,
                    },
                    { isBulkSms: requiresBulkApproval }
                  );
                  setTitle('');
                  setScheduleTime('');
                  setAttachmentName('');
                }}
                className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {scheduleTime
                  ? 'Schedule Notice'
                  : requiresBulkApproval
                  ? 'Send With MFA'
                  : 'Send Now'}
              </button>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90">
            <h3 className="text-[15px] font-semibold text-[#111827] mb-1">Parent App Preview</h3>
            <p className="text-[12px] text-[#6B7280] mb-4">
              How recipients see this message with merge fields resolved.
            </p>
            <div className="p-4 rounded-[18px] bg-[#F4F5F8] border border-[#E8EAF0] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                <span className="font-semibold text-[#6C47FF]">SCHOLARIS ACADEMY</span>
                <span>{channel}</span>
              </div>
              <p className="text-[14px] font-semibold text-[#111827]">
                {title || 'End-of-Term Notice'}
              </p>
              <p className="text-[12.5px] text-[#374151] leading-relaxed">
                {body
                  .replace('{{guardian_name}}', previewGuardianName)
                  .replace('{{student_name}}', previewStudentName)
                  .replace('{{balance}}', previewBalance)}
              </p>
              {attachmentName && (
                <div className="pt-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[11.5px] font-medium text-[#374151] border border-[#E2E4EC]">
                    <Paperclip className="w-3 h-3 text-[#6C47FF]" />
                    {attachmentName}
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 2. INBOX */}
      {subTab === 'inbox' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#111827]">
            Office Message Inbox (Open / Answered / Closed + Internal Notes)
          </h2>
          {inbox.map((m) => (
            <div
              key={m.id}
              className="p-4 rounded-[16px] border border-[#ECEEF2] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#111827]">{m.subject}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#F4F5F8] text-[11px] text-[#4B5563]">
                      {m.senderRole}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#4B5563] mt-0.5">{m.preview}</p>
                  <p className="text-[11px] text-[#6B7280] mt-1">
                    From {m.sender} · Assigned: <strong>{m.assignedTo}</strong> · {m.time}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={m.assignedTo}
                    onChange={(e) => onAssignInbox(m.id, e.target.value)}
                    className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[11.5px] font-medium text-[#374151]"
                  >
                    <option value="Front Office">Assign: Front Office</option>
                    <option value="Headteacher">Assign: Headteacher</option>
                    <option value="Academic Lead">Assign: Academic Lead</option>
                    <option value="Class Teacher">Assign: Class Teacher</option>
                  </select>
                  <select
                    value={m.status}
                    onChange={(e) =>
                      onUpdateInboxItem(
                        m.id,
                        e.target.value as MessageInboxItem['status'],
                        noteDrafts[m.id] ?? m.internalNote
                      )
                    }
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium cursor-pointer ${
                      m.status === 'Open'
                        ? 'bg-[#0D0C22] text-white'
                        : m.status === 'Answered'
                        ? 'bg-[#EEF2FF] text-[#4F46E5]'
                        : 'bg-[#ECFDF5] text-[#059669]'
                    }`}
                  >
                    <option value="Open">Open</option>
                    <option value="Answered">Answered</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={noteDrafts[m.id] ?? m.internalNote ?? ''}
                  onChange={(e) =>
                    setNoteDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                  }
                  placeholder="Internal staff note (not visible to parents)..."
                  className="flex-1 px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInboxItem(
                      m.id,
                      m.status,
                      (noteDrafts[m.id] ?? m.internalNote ?? '').trim()
                    )
                  }
                  className="px-3.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[11.5px] font-medium text-[#111827] cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* 3. DELIVERY REPORT & FAILED PHONE NUMBERS */}
      {subTab === 'delivery' && (
        <div className="space-y-4">
          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#111827]">
              Notice &amp; SMS Delivery Report
            </h2>
            {notices.map((n) => (
              <div
                key={n.id}
                className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[13.5px] font-semibold text-[#111827]">{n.title}</p>
                  <p className="text-[12px] text-[#6B7280]">
                    {n.audience} · {n.channel} · {n.timestamp}
                    {n.attachmentName ? ` · Attachment: ${n.attachmentName}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[12px] tabular-nums">
                  <span className="text-[#059669] font-medium">
                    Delivered: {n.deliveredCount ?? 0}
                  </span>
                  <span className="text-[#6C47FF] font-medium">Read: {n.readCount ?? 0}</span>
                  <span className="text-[#E11D48] font-medium">Failed: {n.failedCount ?? 0}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(n.title);
                      setAudience(n.audience);
                      setChannel(n.channel);
                      setBody(n.body);
                      setSubTab('compose');
                      onToast('Loaded notice into Compose editor');
                    }}
                    className="px-3 py-1 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#111827] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Reuse Notice
                  </button>
                </div>
              </div>
            ))}
          </section>

          <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E11D48]" />
              <h3 className="text-[15px] font-semibold text-[#111827]">
                Bounced & Failed Guardian Numbers ({bouncedGuardians.length})
              </h3>
            </div>
            {bouncedGuardians.length === 0 ? (
              <p className="text-[12.5px] text-[#059669]">
                All guardian phone numbers are verified and reachable.
              </p>
            ) : (
              bouncedGuardians.map((g) => (
                <div
                  key={g.id}
                  className="p-3.5 rounded-[14px] border border-[#FECDD3] bg-[#FFF1F2]/40 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[#111827]">
                      {g.name} ({g.childrenNames.join(', ')})
                    </p>
                    <p className="text-[11.5px] text-[#E11D48] tabular-nums">
                      {g.phone} · {g.contactIssue}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={phoneRepairDrafts[g.id] ?? ''}
                      onChange={(e) =>
                        setPhoneRepairDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      placeholder="+233 24 ..."
                      className="px-3 py-1.5 rounded-[8px] bg-white border border-[#E2E4EC] text-[12px] w-40 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextPhone = phoneRepairDrafts[g.id]?.trim();
                        if (!nextPhone) return;
                        onRepairGuardianPhone(g.id, nextPhone);
                        setPhoneRepairDrafts((prev) => ({ ...prev, [g.id]: '' }));
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium cursor-pointer"
                    >
                      Repair Number
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* 4. TEMPLATES */}
      {subTab === 'templates' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {templates.map((tpl) => (
            <div key={tpl.name} className="p-4 rounded-[16px] border border-[#ECEEF2] flex flex-col justify-between">
              <div>
                <h3 className="text-[14px] font-semibold text-[#111827] flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-[#6C47FF]" />
                  {tpl.name}
                </h3>
                <p className="text-[12px] text-[#4B5563] mt-2 leading-relaxed">{tpl.text}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTitle(tpl.name);
                  setBody(tpl.text);
                  setSubTab('compose');
                }}
                className="mt-4 px-3.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12px] font-medium text-[#111827] cursor-pointer"
              >
                Use Template
              </button>
            </div>
          ))}
        </section>
      )}

      {/* 5. EVENTS & CALENDAR */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-8 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-2.5">
            <h2 className="text-[16px] font-semibold text-[#111827] mb-2">
              School Events & Holidays
            </h2>
            {events.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-[#6C47FF]" />
                  <div>
                    <p className="text-[13.5px] font-semibold text-[#111827]">{ev.title}</p>
                    <p className="text-[12px] text-[#6B7280] tabular-nums">
                      {ev.date} · {ev.audience}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-[11px] font-medium">
                  {ev.category}
                </span>
              </div>
            ))}
          </section>

          <section className="lg:col-span-4 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-3">
            <h3 className="text-[15px] font-semibold text-[#111827]">Add Calendar Event</h3>
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title..."
              className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
            />
            <input
              type="date"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[12.5px] tabular-nums"
            />
            <select
              value={evCat}
              onChange={(e) => setEvCat(e.target.value as CalendarEventItem['category'])}
              className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
            >
              <option value="Academic">Academic</option>
              <option value="Holiday">Holiday</option>
              <option value="Meeting">Meeting</option>
              <option value="Exam">Exam</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!evTitle.trim()) return;
                onAddEvent({
                  id: `ev-${Date.now()}`,
                  title: evTitle.trim(),
                  date: evDate,
                  category: evCat,
                  audience: 'Parents & Staff',
                });
                setEvTitle('');
              }}
              className="w-full py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
            >
              Publish Event
            </button>
          </section>
        </div>
      )}

      {/* 6. REPORTS CENTER */}
      {subTab === 'reports' && (
        <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[#111827]">School Reports Center</h2>
              <p className="text-[12px] text-[#6B7280]">
                Filtered CSV/Excel downloads and print-ready previews across live school records.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={reportClassFilter}
                onChange={(e) => setReportClassFilter(e.target.value)}
                className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] font-medium"
              >
                <option value="All">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={reportStatusFilter}
                onChange={(e) =>
                  setReportStatusFilter(e.target.value as 'All' | StudentStatus)
                }
                className="px-3 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] font-medium"
              >
                <option value="All">All Student Statuses</option>
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
                <option value="Withdrawn">Withdrawn</option>
                <option value="Graduated">Graduated</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {reportItems.map((rep) => (
              <div
                key={rep}
                className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex items-center justify-between gap-2"
              >
                <span className="text-[13px] font-medium text-[#111827]">{rep}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPrintPreviewReport(buildReportData(rep))}
                    className="p-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[#374151] cursor-pointer"
                    title="Preview & Print"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadCsvReport(rep)}
                    className="px-3 py-1 rounded-full bg-[#0D0C22] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Excel / CSV
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. FEE POLICY & READ-ONLY FINANCE (§11) */}
      {subTab === 'fee-policy' && (() => {
        const totalBilled = students.reduce((acc, s) => acc + s.feeBilled, 0);
        const totalPaid = students.reduce((acc, s) => acc + s.feePaid, 0);
        const totalOutstanding = Math.max(0, totalBilled - totalPaid);
        const collectionRate = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;
        const collectedToday = feesCollectedToday;

        return (
          <div className="space-y-4">
            {/* Read-Only Finance Snapshot KPI Strip */}
            <section className="bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#111827]">
                    Finance Snapshot &amp; Collections Summary (Read-Only)
                  </h2>
                  <p className="text-[12px] text-[#6B7280]">
                    Headteacher view — recording, verifying, or refunding payments is restricted to the Accountant / Bursar.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#F4F5F8] text-[#4B5563] text-[11px] font-medium inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Read-Only Ledger
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
                <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
                  <p className="text-[11px] text-[#6B7280]">Total Billed</p>
                  <p className="text-[20px] font-semibold text-[#111827] mt-0.5">
                    {formatCurrency(totalBilled)}
                  </p>
                </div>
                <div className="p-3.5 rounded-[16px] bg-[#ECFDF5]">
                  <p className="text-[11px] text-[#047857]">Collected Today</p>
                  <p className="text-[20px] font-semibold text-[#059669] mt-0.5">
                    {formatCurrency(collectedToday)}
                  </p>
                </div>
                <div className="p-3.5 rounded-[16px] bg-[#F4F5F8]">
                  <p className="text-[11px] text-[#6B7280]">Total Collected</p>
                  <p className="text-[20px] font-semibold text-[#111827] mt-0.5">
                    {formatCurrency(totalPaid)}
                  </p>
                </div>
                <div className="p-3.5 rounded-[16px] bg-[#FFF1F2]">
                  <p className="text-[11px] text-[#9F1239]">Outstanding Balance</p>
                  <p className="text-[20px] font-semibold text-[#E11D48] mt-0.5">
                    {formatCurrency(totalOutstanding)}
                  </p>
                </div>
                <div className="p-3.5 rounded-[16px] bg-[#F1EFFD]">
                  <p className="text-[11px] text-[#5B3DF5]">Collection Rate</p>
                  <p className="text-[20px] font-semibold text-[#5B3DF5] mt-0.5">
                    {collectionRate}%
                  </p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <section className="lg:col-span-7 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
                <h3 className="text-[15.5px] font-semibold text-[#111827]">
                  Fee Structures, Discount Rules &amp; Arrears by Class
                </h3>
                <div className="space-y-3">
                  {feeStructures.map((fs) => {
                    const levelArrears = students
                      .filter((s) => s.className.startsWith(fs.classLevel))
                      .reduce((sum, s) => sum + Math.max(0, s.feeBilled - s.feePaid), 0);
                    return (
                      <div key={fs.id} className="p-4 rounded-[14px] border border-[#ECEEF2]">
                        <div className="flex items-center justify-between">
                          <span className="text-[14px] font-semibold text-[#111827]">
                            {fs.classLevel}
                          </span>
                          <span className="text-[16px] font-semibold text-[#111827] tabular-nums">
                            {formatCurrency(fs.total)}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#6B7280] mt-1 tabular-nums">
                          Tuition: {formatCurrency(fs.tuition)} · Dev: {formatCurrency(fs.development)} ·
                          Exams: {formatCurrency(fs.examFee)} · Class Arrears:{' '}
                          <strong className="text-[#E11D48]">{formatCurrency(levelArrears)}</strong>
                        </p>
                        <p className="text-[11.5px] text-[#6C47FF] mt-1 font-medium">
                          Discount Policy: {fs.discountRule}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Read-Only Receipts Table */}
                <div className="pt-2">
                  <h4 className="text-[14px] font-semibold text-[#111827] mb-2 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-[#6C47FF]" />
                    {settings.receiptTemplateHeader}
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="bg-[#F4F5F8] text-[#4B5563]">
                          <th className="py-2 px-2.5 rounded-l-[8px]">Receipt #</th>
                          <th className="py-2 px-2.5">Student</th>
                          <th className="py-2 px-2.5">Method</th>
                          <th className="py-2 px-2.5">Amount</th>
                          <th className="py-2 px-2.5 rounded-r-[8px]">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                        {paymentReceipts.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-2.5 font-medium">{p.receiptNo}</td>
                            <td className="py-2 px-2.5">
                              {p.studentName} ({p.className})
                            </td>
                            <td className="py-2 px-2.5 text-[#6B7280]">{p.method}</td>
                            <td className="py-2 px-2.5 font-semibold">
                              {formatCurrency(p.amount)}
                            </td>
                            <td className="py-2 px-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                                  p.status === 'Confirmed'
                                    ? 'bg-[#ECFDF5] text-[#059669]'
                                    : 'bg-[#FEF3C7] text-[#B45309]'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              <section className="lg:col-span-5 bg-white rounded-[22px] p-5 sm:p-6 border border-[#E8EAF0]/90 space-y-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#111827]">
                    Request Fee Change (For Accountant)
                  </h2>
                  <div className="mt-2.5 space-y-2.5">
                    <input
                      type="text"
                      value={feeReqTitle}
                      onChange={(e) => setFeeReqTitle(e.target.value)}
                      placeholder="e.g. Apply 50% Merit Scholarship..."
                      className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                    />
                    <textarea
                      rows={2}
                      value={feeReqNote}
                      onChange={(e) => setFeeReqNote(e.target.value)}
                      placeholder="Justification for bursar action..."
                      className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!feeReqTitle.trim()) return;
                        onSubmitFeeRequest({
                          id: `fcr-${Date.now()}`,
                          title: feeReqTitle.trim(),
                          requestedBy: 'Headteacher',
                          date: todayLabel(),
                          status: 'Sent to Accountant',
                          note: feeReqNote.trim() || 'Submitted via Admin console.',
                        });
                        setFeeReqTitle('');
                        setFeeReqNote('');
                      }}
                      className="w-full py-2 rounded-full bg-[#0D0C22] text-white text-[12.5px] font-medium cursor-pointer"
                    >
                      Send Request to Accountant
                    </button>
                  </div>

                  <div className="pt-3 mt-3 border-t border-[#F3F4F6] space-y-2">
                    {feeRequests.map((r) => (
                      <div key={r.id} className="p-3 rounded-[12px] bg-[#F4F5F8] text-[12px]">
                        <div className="flex justify-between font-medium text-[#111827]">
                          <span>{r.title}</span>
                          <span className="text-[#6C47FF]">{r.status}</span>
                        </div>
                        <p className="text-[#6B7280] mt-0.5">{r.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Fee Clearance Flag Toggle (for Report Card Release) */}
                <div className="pt-3 border-t border-[#F3F4F6] space-y-2">
                  <h3 className="text-[14px] font-semibold text-[#111827]">
                    Student Fee Clearance Flags (Report Card Hold)
                  </h3>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {students.map((st) => {
                      const bal = Math.max(0, st.feeBilled - st.feePaid);
                      return (
                        <div
                          key={st.id}
                          className="px-3 py-2 rounded-[10px] bg-[#F4F5F8] flex items-center justify-between gap-2 text-[12px]"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#111827] truncate">
                              {st.firstName} {st.lastName}
                            </p>
                            <p className="text-[11px] text-[#6B7280] tabular-nums">
                              Bal: {formatCurrency(bal)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleStudentFeeCleared(st.id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                              st.feeCleared
                                ? 'bg-[#ECFDF5] text-[#059669]'
                                : 'bg-[#FEF3C7] text-[#B45309]'
                            }`}
                          >
                            {st.feeCleared ? 'Cleared' : 'Hold'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          </div>
        );
      })()}

      {/* IN-APP REPORT PREVIEW & PRINT MODAL */}
      {printPreviewReport && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0C22]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPrintPreviewReport(null)}
        >
          <div
            className="w-full max-w-4xl bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E8EAF0] shadow-2xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
              <div>
                <h3 className="text-[17px] font-semibold text-[#111827]">
                  {printPreviewReport.title}
                </h3>
                <p className="text-[12px] text-[#6B7280] tabular-nums">
                  {printPreviewReport.rows.length} record(s) · Class: {reportClassFilter} · Status:{' '}
                  {reportStatusFilter}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadCsvReport(printPreviewReport.title)}
                  className="px-3.5 py-1.5 rounded-full bg-[#F4F5F8] text-[12px] font-medium text-[#111827] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                    onToast(`Opened print view for ${printPreviewReport.title}`);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewReport(null)}
                  className="w-8 h-8 rounded-full bg-[#F4F5F8] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="bg-[#F4F5F8] text-[#4B5563]">
                    {printPreviewReport.headers.map((h) => (
                      <th key={h} className="py-2 px-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6] tabular-nums">
                  {printPreviewReport.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 px-3 text-[#111827]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ONE-STEP EMERGENCY NOTICE MODAL (§10) */}
      {emergencyModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0D0C22]/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEmergencyModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#FECDD3] shadow-2xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#E11D48]">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-[16px] font-semibold">
                  Urgent Emergency Broadcast (Bypasses Quiet Hours)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEmergencyModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F5F8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12px] text-[#4B5563]">
              Sends immediate In-App + SMS alert to all active Parents and Teaching Staff, overriding quiet hours ({settings.quietHours}). MFA verification required.
            </p>
            <textarea
              rows={3}
              value={emergencyBody}
              onChange={(e) => setEmergencyBody(e.target.value)}
              className="w-full px-3 py-2 rounded-[12px] bg-[#FFF1F2]/60 border border-[#FECDD3] text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmergencyModalOpen(false)}
                className="px-4 py-2 rounded-full bg-[#F4F5F8] text-[12.5px] font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onSendNotice(
                    {
                      id: `not-emg-${Date.now()}`,
                      title: 'URGENT SCHOOL SAFETY ALERT',
                      audience: 'All Parents & Staff',
                      channel: 'In-App & SMS',
                      status: 'Sent',
                      timestamp: 'Immediate Emergency Override',
                      deliveredCount: 336,
                      failedCount: 0,
                      readCount: 0,
                      body: emergencyBody,
                    },
                    { isBulkSms: true, isEmergency: true }
                  );
                  setEmergencyModalOpen(false);
                }}
                className="px-5 py-2 rounded-full bg-[#E11D48] text-white text-[12.5px] font-semibold cursor-pointer"
              >
                Broadcast Immediately (MFA)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SchoolSettingsView({
  settings,
  students = [],
  dataHistory = [],
  approvalThresholds = [],
  onRequestThresholdChange,
  onSaveSettings,
  onToast,
}: {
  settings: SchoolSettingsState;
  students?: StudentRecord[];
  dataHistory?: DataActivityRecord[];
  approvalThresholds?: ApprovalThresholdItem[];
  onRequestThresholdChange?: (id: string, requestedValue: string, reason: string) => void;
  onSaveSettings: (next: SchoolSettingsState, changeSummary: string) => void;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState<SchoolSettingsState>(settings);
  const [activeGroup, setActiveGroup] = useState<
    | 'parent'
    | 'profile'
    | 'academic'
    | 'documents'
    | 'notifications'
    | 'security'
    | 'integrations'
    | 'data'
  >('parent');
  const [newReason, setNewReason] = useState('');
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [testedIntegrations, setTestedIntegrations] = useState<Record<string, string>>({});
  const [thresholdDrafts, setThresholdDrafts] = useState<Record<string, string>>({});
  const [thresholdReason, setThresholdReason] = useState<Record<string, string>>({});

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = (summary: string) => {
    onSaveSettings(draft, summary);
  };

  const settingsSections = [
    { id: 'parent', label: 'Parent & Guardian App Visibility' },
    { id: 'profile', label: 'School Profile & Branding' },
    { id: 'academic', label: 'Academic & Attendance Rules' },
    { id: 'documents', label: 'Documents & Templates' },
    { id: 'notifications', label: 'Notifications & SMS Triggers' },
    { id: 'security', label: 'Security & Approval Limits' },
    { id: 'integrations', label: 'Integrations Status' },
    { id: 'data', label: 'Data & Retention' },
  ] as const;

  const activeSectionLabel =
    settingsSections.find((s) => s.id === activeGroup)?.label ?? 'School Settings';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Mobile / Tablet Collapsible Settings Drawer Bar */}
      <div className="lg:hidden bg-white rounded-[18px] p-3 border border-[#E8EAF0]/90 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-[#6B7280]">Active Section</p>
          <p className="text-[13.5px] font-semibold text-[#111827] truncate">
            {activeSectionLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSettingsDrawerOpen(true)}
          className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Sections ({settingsSections.length})
        </button>
      </div>

      {/* Collapsible Side Drawer on Mobile / Tablet */}
      {settingsDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          onClick={() => setSettingsDrawerOpen(false)}
        >
          <div className="fixed inset-0 bg-[#0D0C22]/35 backdrop-blur-[2px]" aria-hidden="true" />
          <aside
            aria-label="Configuration Sections Drawer"
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-[85%] max-w-[320px] h-full bg-white border-r border-[#E8EAF0] shadow-2xl p-4 overflow-y-auto flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#F3F4F6]">
              <div>
                <p className="text-[14px] font-semibold text-[#111827]">School Settings</p>
                <p className="text-[11.5px] text-[#6B7280]">Select configuration panel</p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsDrawerOpen(false)}
                aria-label="Close settings sections"
                className="w-9 h-9 rounded-full bg-[#F4F5F8] text-[#4B5563] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {settingsSections.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setActiveGroup(g.id);
                    setSettingsDrawerOpen(false);
                  }}
                  className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-[12px] text-[13px] font-medium transition-colors cursor-pointer ${
                    activeGroup === g.id
                      ? 'bg-[#0D0C22] text-white'
                      : 'text-[#374151] hover:bg-[#F4F5F8]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl p-3.5 border border-[#E4E7EC] space-y-1 h-fit sticky top-20">
        <p className="px-3 py-1.5 text-[11.5px] font-semibold text-[#64748B]">School Settings</p>
        {settingsSections.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setActiveGroup(g.id)}
            className={`w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
              activeGroup === g.id
                ? 'bg-[#0F172A] text-white'
                : 'text-[#475569] hover:bg-[#F3F4F8] hover:text-[#0F172A]'
            }`}
          >
            {g.label}
          </button>
        ))}
      </aside>

      <section className="lg:col-span-9 bg-white rounded-2xl p-5 sm:p-6 border border-[#E4E7EC] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F3F6]">
          <h2 className="text-[16px] font-semibold text-[#0F172A] flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-[#5B3DF5]" />
            Configuration (Old → New Audit Logged)
          </h2>
          <span className="text-[11.5px] text-[#6B7280]">
            Changes affecting locked past results or bills are blocked
          </span>
        </div>

        {/* 1. PARENT APP & LINK VERIFICATION */}
        {activeGroup === 'parent' && (
          <div className="space-y-4">
            <ParentAppVisibilityPanel
              draft={draft}
              students={students}
              onChangeDraft={setDraft}
              onSaveRealTime={(next, summary) => {
                setDraft(next);
                onSaveSettings(next, summary);
              }}
            />

            <div className="p-4 rounded-[16px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold text-[#111827]">
                  Guardian Link Verification Rule
                </p>
                <p className="text-[11.5px] text-[#6B7280]">
                  Controls how parent portal link requests are verified before granting child access.
                </p>
              </div>
              <select
                value={draft.linkRequestRule}
                onChange={(e) => {
                  const nextRule = e.target.value as SchoolSettingsState['linkRequestRule'];
                  const nextState = { ...draft, linkRequestRule: nextRule };
                  setDraft(nextState);
                  onSaveSettings(nextState, `Guardian link rule set to "${nextRule}"`);
                }}
                className="px-3 py-1.5 rounded-[10px] bg-white text-[12px] font-medium"
              >
                <option value="Strict DOB + Phone Match & Manual Approval">
                  Strict DOB + Phone Match & Manual Approval
                </option>
                <option value="Admin Verification Required">Admin Verification Required</option>
              </select>
            </div>
          </div>
        )}

        {/* 2. SCHOOL PROFILE, BRANDING & NUMBERING */}
        {activeGroup === 'profile' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  School Name
                </label>
                <input
                  type="text"
                  value={draft.schoolName}
                  onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  School Motto
                </label>
                <input
                  type="text"
                  value={draft.motto}
                  onChange={(e) => setDraft({ ...draft, motto: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Official Phone
                </label>
                <input
                  type="text"
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Official Email
                </label>
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Campus Address
                </label>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Primary Language
                </label>
                <select
                  value={draft.language}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      language: e.target.value as SchoolSettingsState['language'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  <option value="English (UK)">English (UK)</option>
                  <option value="English (US)">English (US)</option>
                  <option value="French">French</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Admission Number Format
                </label>
                <input
                  type="text"
                  value={draft.admissionFormat}
                  onChange={(e) => setDraft({ ...draft, admissionFormat: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Next Admission Sequence
                </label>
                <input
                  type="number"
                  value={draft.nextAdmissionSeq}
                  onChange={(e) => setDraft({ ...draft, nextAdmissionSeq: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { key: 'logoUploadedName', label: 'School Crest / Logo' },
                  { key: 'stampUploadedName', label: 'Official School Stamp' },
                  { key: 'signatureUploadedName', label: 'Headteacher Signature' },
                ] as const
              ).map((asset) => (
                <div key={asset.key} className="p-3 rounded-[12px] bg-[#F4F5F8] space-y-1.5">
                  <p className="text-[11.5px] font-medium text-[#4B5563]">{asset.label}</p>
                  <p className="text-[12px] font-semibold text-[#111827] truncate">
                    {draft[asset.key]}
                  </p>
                  <label className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#E2E4EC] text-[11.5px] font-medium cursor-pointer">
                    <Upload className="w-3 h-3 text-[#6C47FF]" />
                    <span>Replace File</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setDraft({ ...draft, [asset.key]: file.name });
                        }
                      }}
                    />
                  </label>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleSave(`Updated school profile & branding (${draft.schoolName})`)}
              className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
            >
              Save Profile Settings
            </button>
          </div>
        )}

        {/* 3. ACADEMIC & ATTENDANCE RULES */}
        {activeGroup === 'academic' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Rounding Display Rule
                </label>
                <select
                  value={draft.roundingRule}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      roundingRule: e.target.value as SchoolSettingsState['roundingRule'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  <option value="Truncated to 2 decimals">Truncated to 2 decimals</option>
                  <option value="Nearest Whole">Nearest Whole</option>
                  <option value="1 Decimal Place">1 Decimal Place</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Class Position Tie Rule
                </label>
                <select
                  value={draft.positionRule}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      positionRule: e.target.value as SchoolSettingsState['positionRule'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  <option value="Standard Competition (1,2,2,4)">
                    Standard Competition (1,2,2,4)
                  </option>
                  <option value="Dense Ranking (1,1,2)">Dense Ranking (1,1,2)</option>
                  <option value="Hidden from Parents">Hidden from Parents</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Promotion Pass Mark (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={draft.passMarkPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, passMarkPercent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Attendance Register Mode
                </label>
                <select
                  value={draft.registerMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      registerMode: e.target.value as SchoolSettingsState['registerMode'],
                    })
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
                  value={draft.lateCutoff}
                  onChange={(e) => setDraft({ ...draft, lateCutoff: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Teacher Register Edit Window (Minutes)
                </label>
                <input
                  type="number"
                  value={draft.correctionWindowMins}
                  onChange={(e) =>
                    setDraft({ ...draft, correctionWindowMins: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-[12px] bg-[#F4F5F8] cursor-pointer">
              <span className="text-[13px] font-medium text-[#111827]">
                Hold Report Cards for Unpaid Fee Balances (Owner Policy Decision)
              </span>
              <input
                type="checkbox"
                checked={draft.holdReportCardsForFees}
                onChange={(e) =>
                  setDraft({ ...draft, holdReportCardsForFees: e.target.checked })
                }
              />
            </label>

            <div>
              <span className="block text-[11.5px] font-medium text-[#4B5563] mb-1.5">
                Standard Absence Reasons
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {draft.absenceReasons.map((reason) => (
                  <span
                    key={reason}
                    className="px-3 py-1 rounded-full bg-[#F4F5F8] text-[12px] text-[#111827] inline-flex items-center gap-1.5"
                  >
                    {reason}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          absenceReasons: draft.absenceReasons.filter((x) => x !== reason),
                        })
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
                    value={newReason}
                    onChange={(e) => setNewReason(e.target.value)}
                    placeholder="Add reason..."
                    className="px-3 py-1 rounded-full bg-[#F4F5F8] text-[12px] w-32"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newReason.trim()) return;
                      if (!draft.absenceReasons.includes(newReason.trim())) {
                        setDraft({
                          ...draft,
                          absenceReasons: [...draft.absenceReasons, newReason.trim()],
                        });
                      }
                      setNewReason('');
                    }}
                    className="px-3 py-1 rounded-full bg-[#F1EFFD] text-[#5B3DF5] text-[11.5px] font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                handleSave(
                  `Updated academic/attendance rules (${draft.registerMode}, late ${draft.lateCutoff})`
                )
              }
              className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
            >
              Save Academic Rules
            </button>
          </div>
        )}

        {/* 4. DOCUMENTS & TEMPLATES */}
        {activeGroup === 'documents' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between p-3.5 rounded-[12px] bg-[#F4F5F8] cursor-pointer">
              <span className="text-[13px] font-medium text-[#111827]">
                Show Verification Code on Report Cards & Official Letters
              </span>
              <input
                type="checkbox"
                checked={draft.showVerificationCodeOnDocs}
                onChange={(e) =>
                  setDraft({ ...draft, showVerificationCodeOnDocs: e.target.checked })
                }
              />
            </label>
            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Report Card Footer Text
              </label>
              <input
                type="text"
                value={draft.docFooterText}
                onChange={(e) => setDraft({ ...draft, docFooterText: e.target.value })}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Fee Receipt Template Header
              </label>
              <input
                type="text"
                value={draft.receiptTemplateHeader}
                onChange={(e) => setDraft({ ...draft, receiptTemplateHeader: e.target.value })}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Official Letter Template Footer
              </label>
              <input
                type="text"
                value={draft.letterTemplateFooter}
                onChange={(e) => setDraft({ ...draft, letterTemplateFooter: e.target.value })}
                className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSave('Updated report card, receipt & letter templates')}
              className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
            >
              Save Document Templates
            </button>
          </div>
        )}

        {/* 5. NOTIFICATIONS & SMS TRIGGERS */}
        {activeGroup === 'notifications' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  SMS Sender Name
                </label>
                <input
                  type="text"
                  value={draft.smsSenderName}
                  onChange={(e) => setDraft({ ...draft, smsSenderName: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Quiet Hours Window
                </label>
                <input
                  type="text"
                  value={draft.quietHours}
                  onChange={(e) => setDraft({ ...draft, quietHours: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Who May Send Bulk SMS
                </label>
                <select
                  value={draft.whoMaySendBulk}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      whoMaySendBulk: e.target.value as SchoolSettingsState['whoMaySendBulk'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                >
                  <option value="Headteacher & Front Office">Headteacher & Front Office</option>
                  <option value="Headteacher Only">Headteacher Only</option>
                </select>
              </div>
            </div>

            {(
              [
                {
                  key: 'smsTriggerAttendance',
                  label: 'Auto-send absence & late alert SMS to guardians',
                },
                {
                  key: 'smsTriggerFeeReminder',
                  label: 'Allow scheduled term fee balance reminder SMS',
                },
                {
                  key: 'smsTriggerReportPublished',
                  label: 'Notify parents via SMS + App when class report cards publish',
                },
              ] as const
            ).map((trig) => (
              <label
                key={trig.key}
                className="flex items-center justify-between p-3.5 rounded-[12px] bg-[#F4F5F8] cursor-pointer"
              >
                <span className="text-[13px] font-medium text-[#111827]">{trig.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(draft[trig.key])}
                  onChange={(e) => setDraft({ ...draft, [trig.key]: e.target.checked })}
                />
              </label>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Monthly SMS Limit
                </label>
                <input
                  type="number"
                  value={draft.smsMonthlyLimit}
                  onChange={(e) =>
                    setDraft({ ...draft, smsMonthlyLimit: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Bulk SMS Second-Person Approval Threshold (Recipients)
                </label>
                <input
                  type="number"
                  value={draft.bulkSmsSecondApprovalThreshold}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      bulkSmsSecondApprovalThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleSave(`Updated SMS triggers & quiet hours (${draft.quietHours})`)}
              className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
            >
              Save Notification Rules
            </button>
          </div>
        )}

        {/* 6. SECURITY & APPROVAL THRESHOLDS */}
        {activeGroup === 'security' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[12px] bg-[#FEF3C7] text-[#92400E] text-[12px] flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Owner-Locked Approval Thresholds: Administrator MFA cannot be disabled, and lowering security minimums requires School Owner sign-off.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Session Timeout (Minutes)
                </label>
                <input
                  type="number"
                  min="10"
                  max="120"
                  value={draft.sessionTimeoutMins}
                  onChange={(e) =>
                    setDraft({ ...draft, sessionTimeoutMins: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Min Password Length
                </label>
                <input
                  type="number"
                  min="8"
                  max="24"
                  value={draft.passwordMinLength}
                  onChange={(e) =>
                    setDraft({ ...draft, passwordMinLength: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                  Suspicious Sign-In Alert Email
                </label>
                <input
                  type="email"
                  value={draft.signInAlertEmails}
                  onChange={(e) => setDraft({ ...draft, signInAlertEmails: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] bg-[#F4F5F8] text-[13px]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-[12px] bg-[#F4F5F8] cursor-pointer">
              <span className="text-[13px] font-medium text-[#111827]">
                Require special character & mixed case in staff passwords
              </span>
              <input
                type="checkbox"
                checked={draft.requireSpecialChar}
                onChange={(e) => setDraft({ ...draft, requireSpecialChar: e.target.checked })}
              />
            </label>

            <div>
              <span className="block text-[11.5px] font-medium text-[#4B5563] mb-2">
                MFA Required Roles
              </span>
              <div className="flex flex-wrap gap-2">
                {['Administrator', 'Head of Dept', 'Bursar', 'Teacher'].map((role) => {
                  const active = draft.mfaRequiredRoles.includes(role);
                  const isLocked = role === 'Administrator';
                  return (
                    <label
                      key={role}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 ${
                        active ? 'bg-[#0D0C22] text-white' : 'bg-[#F4F5F8] text-[#4B5563]'
                      } ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={active}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            mfaRequiredRoles: e.target.checked
                              ? [...draft.mfaRequiredRoles, role]
                              : draft.mfaRequiredRoles.filter((r) => r !== role),
                          })
                        }
                      />
                      {role} {isLocked ? '(Locked)' : ''}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Owner-Controlled Approval Thresholds (§13) */}
            {approvalThresholds.length > 0 && (
              <div className="pt-4 border-t border-[#F3F4F6] space-y-2.5">
                <h3 className="text-[14px] font-semibold text-[#111827]">
                  Owner-Controlled Approval Thresholds (Read-Only)
                </h3>
                {approvalThresholds.map((th) => (
                  <div
                    key={th.id}
                    className="p-3.5 rounded-[14px] bg-[#F4F5F8] space-y-2 text-[12px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#111827]">{th.label}</p>
                        <p className="text-[#4B5563] tabular-nums">
                          Current Limit: <strong>{th.currentValue}</strong>
                        </p>
                        {th.pendingRequest && (
                          <p className="text-[#B45309] font-medium mt-0.5">
                            Pending Owner Approval: {th.pendingRequest}
                          </p>
                        )}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-white text-[#4B5563] text-[10.5px] font-medium inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Owner Only
                      </span>
                    </div>
                    {onRequestThresholdChange && (
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                        <input
                          type="text"
                          value={thresholdDrafts[th.id] ?? ''}
                          onChange={(e) =>
                            setThresholdDrafts((prev) => ({ ...prev, [th.id]: e.target.value }))
                          }
                          placeholder="Requested value..."
                          className="sm:col-span-2 px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                        />
                        <input
                          type="text"
                          value={thresholdReason[th.id] ?? ''}
                          onChange={(e) =>
                            setThresholdReason((prev) => ({ ...prev, [th.id]: e.target.value }))
                          }
                          placeholder="Justification for Owner..."
                          className="sm:col-span-2 px-2.5 py-1.5 rounded-[8px] bg-white text-[12px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = (thresholdDrafts[th.id] ?? '').trim();
                            const rsn = (thresholdReason[th.id] ?? '').trim();
                            if (!val || !rsn) {
                              onToast('Enter requested threshold value and justification.');
                              return;
                            }
                            onRequestThresholdChange(th.id, val, rsn);
                            setThresholdDrafts((prev) => ({ ...prev, [th.id]: '' }));
                            setThresholdReason((prev) => ({ ...prev, [th.id]: '' }));
                          }}
                          className="px-3 py-1.5 rounded-full bg-[#0D0C22] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Request Change
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                handleSave(`Updated security policy (Timeout ${draft.sessionTimeoutMins}m)`)
              }
              className="px-5 py-2 rounded-full bg-[#0D0C22] text-white text-[13px] font-medium cursor-pointer"
            >
              Save Security Policy (MFA)
            </button>
          </div>
        )}

        {/* 7. INTEGRATIONS STATUS */}
        {activeGroup === 'integrations' && (
          <div className="space-y-3">
            {[
              { name: "SMS Gateway (Hubtel / Africa's Talking)", status: 'Connected' },
              { name: 'Transactional Email Provider', status: 'Connected' },
              { name: 'Payment Reconciliation Webhook', status: 'Connected (Read-Only)' },
              { name: 'Gate Visitor & Early Release Module', status: 'Connected' },
            ].map((int) => (
              <div
                key={int.name}
                className="p-3.5 rounded-[14px] border border-[#ECEEF2] flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[13px] font-semibold text-[#111827]">{int.name}</p>
                  <p className="text-[11.5px] text-[#059669] inline-flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {int.status} · Credentials masked
                    {testedIntegrations[int.name]
                      ? ` · Verified ${testedIntegrations[int.name]}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTestedIntegrations((prev) => ({ ...prev, [int.name]: 'Just now (200 OK)' }));
                    onToast(`Connection test passed for ${int.name}`);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#F4F5F8] hover:bg-[#EAECEF] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Test Connection
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 8. DATA & RETENTION */}
        {activeGroup === 'data' && (
          <div className="space-y-4">
            <div className="p-4 rounded-[14px] bg-[#F4F5F8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold text-[#111827]">
                  Student & Academic Record Retention Window
                </p>
                <p className="text-[11.5px] text-[#6B7280]">
                  Audit logs and locked term results are retained permanently; operational exports follow statutory window.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="3"
                  max="25"
                  value={draft.retentionYears}
                  onChange={(e) =>
                    setDraft({ ...draft, retentionYears: Number(e.target.value) })
                  }
                  className="w-20 px-3 py-1.5 rounded-[10px] bg-white text-[13px] font-semibold tabular-nums"
                />
                <span className="text-[12px] text-[#4B5563]">years</span>
                <button
                  type="button"
                  onClick={() =>
                    handleSave(`Updated data retention window to ${draft.retentionYears} years`)
                  }
                  className="px-4 py-1.5 rounded-full bg-[#0D0C22] text-white text-[12px] font-medium cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-[14px] font-semibold text-[#111827] mb-2.5">
                Recent Imports & Exports History ({dataHistory.length})
              </h3>
              <div className="divide-y divide-[#F3F4F6] text-[12.5px]">
                {dataHistory.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-medium mr-2 ${
                          item.type === 'Import'
                            ? 'bg-[#EEF2FF] text-[#4F46E5]'
                            : 'bg-[#ECFDF5] text-[#059669]'
                        }`}
                      >
                        {item.type}
                      </span>
                      <span className="font-medium text-[#111827]">{item.title}</span>
                      <span className="text-[11.5px] text-[#6B7280] ml-2">
                        by {item.actor} · {item.timestamp}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-[11.5px] text-[#4B5563]">{item.rowCount} rows</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                          item.status === 'Undone'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#ECFDF5] text-[#059669]'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
