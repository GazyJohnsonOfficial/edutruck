import { useMemo, useState } from 'react';
import { Copy, Send, ShieldAlert } from 'lucide-react';
import {
  isValidGhanaPhone,
  todayLabel,
  type CalendarEventItem,
  type GeneratedLetterItem,
  type GuardianRecord,
  type MessageInboxItem,
  type NoticeItem,
  type SchoolClass,
  type SchoolSettingsState,
  type StudentRecord,
} from '../data/schoolData';

interface CommsViewProps {
  initialSubTab?: string | undefined;
  notices: NoticeItem[];
  inbox: MessageInboxItem[];
  events: CalendarEventItem[];
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  generatedLetters: GeneratedLetterItem[];
  settings: SchoolSettingsState;
  onSendNotice: (
    notice: NoticeItem,
    options?: { isBulkSms?: boolean; isEmergency?: boolean },
  ) => void;
  onRequestBulkNotice: (input: {
    title: string;
    body: string;
    audience: string;
    channels: string[];
    scheduledAt?: string | null;
  }) => void;
  onUpdateInboxItem: (
    id: string,
    status: MessageInboxItem['status'],
    internalNote?: string,
  ) => void;
  onAssignInbox: (id: string, staffName: string) => void;
  onEscalateInboxToHeadteacher: (id: string, subject: string, note: string) => void;
  onRepairGuardianPhone: (guardianId: string, phone: string, reason?: string) => void;
  onAddEvent: (ev: CalendarEventItem) => void;
  onGenerateLetter: (input: {
    studentId: string;
    letterType: 'enrolment_confirmation' | 'introduction_letter' | 'attendance_letter';
    recipient?: string;
  }) => void;
  onToast: (msg: string) => void;
}

type CommsSubTab =
  'compose' | 'inbox' | 'sent' | 'delivery' | 'templates' | 'events' | 'letters' | 'quiet-hours';

const TEMPLATES = [
  {
    id: 'tpl-1',
    name: 'Report Cards Ready',
    category: 'Academic',
    body: 'Dear {{guardian_name}}, {{term_name}} report card for {{student_name}} is now published in the Parent App.',
  },
  {
    id: 'tpl-2',
    name: 'Term Resumption Notice',
    category: 'Calendar',
    body: 'Dear {{guardian_name}}, {{school_name}} resumes for next term on {{resumption_date}}. Gates open at 7:00 AM.',
  },
  {
    id: 'tpl-3',
    name: 'Fee Reminder Text',
    category: 'Office',
    body: 'Dear {{guardian_name}}, kindly note {{school_name}} term fee reminders are available with the Bursar office.',
  },
  {
    id: 'tpl-4',
    name: 'PTA / Parent Meeting Invitation',
    category: 'Meeting',
    body: 'Dear {{guardian_name}}, you are invited to our parent-teacher meeting on {{meeting_date}} at 9:00 AM.',
  },
];

export function CommsView({
  initialSubTab,
  notices,
  inbox,
  events,
  students,
  classes,
  guardians,
  generatedLetters,
  settings,
  onSendNotice,
  onRequestBulkNotice,
  onUpdateInboxItem,
  onAssignInbox,
  onEscalateInboxToHeadteacher,
  onRepairGuardianPhone,
  onAddEvent,
  onGenerateLetter,
  onToast,
}: CommsViewProps) {
  const resolveTab = (s?: string): CommsSubTab => {
    if (s === 'inbox') return 'inbox';
    if (s === 'sent') return 'sent';
    if (s === 'delivery') return 'delivery';
    if (s === 'templates') return 'templates';
    if (s === 'events' || s === 'calendar') return 'events';
    if (s === 'letters') return 'letters';
    if (s === 'quiet-hours') return 'quiet-hours';
    return 'compose';
  };

  const [subTab, setSubTab] = useState<CommsSubTab>(resolveTab(initialSubTab));

  // Compose state
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('All Parents');
  const [channel, setChannel] = useState<NoticeItem['channel']>('In-App & SMS');
  const [scheduleAt, setScheduleAt] = useState('');
  const [policyFlag, setPolicyFlag] = useState(false);
  const [urgentFlag, setUrgentFlag] = useState(false);
  const [body, setBody] = useState('');

  // Inbox state
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [assignMap, setAssignMap] = useState<Record<string, string>>({});
  const [repairMap, setRepairMap] = useState<Record<string, string>>({});

  // Events state
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evCat, setEvCat] = useState<CalendarEventItem['category']>('Meeting');
  const [evAud, setEvAud] = useState<CalendarEventItem['audience']>('Parents & Staff');

  // Letters state
  const [ltrStudentId, setLtrStudentId] = useState(students[0]?.id ?? '');
  const [ltrType, setLtrType] = useState<
    'enrolment_confirmation' | 'introduction_letter' | 'attendance_letter'
  >('enrolment_confirmation');
  const [ltrRecipient, setLtrRecipient] = useState('');

  const recipientEstimate = useMemo(() => {
    if (audience === 'All Parents') return Math.max(guardians.length, students.length);
    if (audience === 'Staff') return 12;
    const matchedClass = classes.find((c) => c.name === audience);
    if (matchedClass) return matchedClass.enrolled;
    return students.length;
  }, [audience, classes, guardians.length, students.length]);

  const smsNeeded = channel !== 'In-App';
  const smsCostEstimate = smsNeeded ? (recipientEstimate * 0.05).toFixed(2) : '0.00';
  const needsHeadteacherApproval =
    policyFlag || (smsNeeded && recipientEstimate > settings.bulkSmsSecondApprovalThreshold);

  const previewBody = body
    .replaceAll('{{guardian_name}}', guardians[0]?.name ?? 'Parent')
    .replaceAll(
      '{{student_name}}',
      students[0] ? `${students[0].firstName} ${students[0].lastName}` : 'Student',
    )
    .replaceAll('{{school_name}}', settings.schoolName || 'EduTrack School')
    .replaceAll('{{term_name}}', 'Current Term');

  const unreachableGuardians = guardians.filter(
    (g) => Boolean(g.contactIssue) || !isValidGhanaPhone(g.phone),
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] font-medium text-[#64748B]">
          Notices, Office Inbox, Delivery Hygiene, Templates, Events, Numbered Letters &amp; Quiet
          Hours
        </p>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
          School Communication
        </h1>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'compose', label: 'Compose Notice' },
            {
              id: 'inbox',
              label: `Office Inbox (${inbox.filter((m) => m.status === 'Open').length})`,
            },
            { id: 'sent', label: `Sent & Drafts (${notices.length})` },
            { id: 'delivery', label: `Delivery Report (${unreachableGuardians.length})` },
            { id: 'templates', label: 'Templates' },
            { id: 'events', label: `Events (${events.length})` },
            { id: 'letters', label: `Letters & Certs (${generatedLetters.length})` },
            { id: 'quiet-hours', label: 'Opt-Outs & Quiet Hours' },
          ] as { id: CommsSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Compose */}
      {subTab === 'compose' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Compose School Notice
            </h2>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Notice subject..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="All Parents">All Parents</option>
                <option value="Whole School">Whole School</option>
                <option value="Staff">All Staff</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as NoticeItem['channel'])}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="In-App & SMS">In-App &amp; SMS</option>
                <option value="In-App">In-App Only</option>
                <option value="SMS">SMS Only</option>
              </select>
              <input
                type="datetime-local"
                value={scheduleAt}
                onChange={(e) => setScheduleAt(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-[13px]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {['{{guardian_name}}', '{{student_name}}', '{{school_name}}', '{{term_name}}'].map(
                (tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setBody((b) => `${b}${b ? ' ' : ''}${tag}`)}
                    className="px-2.5 py-1 rounded-md bg-[#F4F5F8] text-[#475569] hover:text-[#0F172A] cursor-pointer"
                  >
                    + {tag}
                  </button>
                ),
              )}
            </div>

            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your notice here..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F8] text-sm"
            />

            <div className="flex flex-wrap gap-4 text-[13px] text-[#475569]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyFlag}
                  onChange={(e) => setPolicyFlag(e.target.checked)}
                />
                Policy / Discipline Notice (Requires Headteacher approval)
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={urgentFlag}
                  onChange={(e) => setUrgentFlag(e.target.checked)}
                />
                Urgent (Bypass quiet hours — by Headteacher instruction)
              </label>
            </div>

            <div className="p-3 rounded-xl bg-[#FAFBFD] border border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span>
                Est. Recipients: <strong>{recipientEstimate}</strong> · Est. SMS Cost:{' '}
                <strong>GH₵{smsCostEstimate}</strong>
              </span>
              {needsHeadteacherApproval ? (
                <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] font-semibold">
                  Headteacher Approval Required (&gt; {settings.bulkSmsSecondApprovalThreshold} SMS
                  or Policy)
                </span>
              ) : (
                <span className="text-[#059669] font-medium">Ready for direct send</span>
              )}
            </div>

            <div className="flex justify-end gap-2">
              {needsHeadteacherApproval ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!title.trim() || !body.trim()) {
                      onToast('Enter subject and message body.');
                      return;
                    }
                    onRequestBulkNotice({
                      title: title.trim(),
                      body: body.trim(),
                      audience,
                      channels:
                        channel === 'In-App'
                          ? ['in_app']
                          : channel === 'SMS'
                            ? ['sms']
                            : ['in_app', 'sms'],
                      scheduledAt: scheduleAt || null,
                    });
                    setTitle('');
                    setBody('');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#D97706] text-white text-sm font-medium cursor-pointer"
                >
                  Submit to Headteacher for Approval
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!title.trim() || !body.trim()) {
                      onToast('Enter subject and message body.');
                      return;
                    }
                    onSendNotice(
                      {
                        id: '',
                        title: title.trim(),
                        audience,
                        channel,
                        status: scheduleAt ? 'Scheduled' : 'Sent',
                        timestamp: scheduleAt || todayLabel(),
                        body: body.trim(),
                      },
                      { isBulkSms: smsNeeded && recipientEstimate > 50, isEmergency: urgentFlag },
                    );
                    setTitle('');
                    setBody('');
                  }}
                  className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {scheduleAt ? 'Schedule Notice' : 'Send Notice Now'}
                </button>
              )}
            </div>
          </section>

          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h3 className="text-[14.5px] font-semibold text-[#0F172A]">
              Parent App &amp; SMS Preview
            </h3>
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
              <p className="text-xs uppercase tracking-wide text-[#64748B]">
                From: {settings.smsSenderName || settings.schoolName}
              </p>
              <p className="text-[14px] font-semibold text-[#0F172A]">{title || 'Notice Title'}</p>
              <p className="text-sm text-[#334155] whitespace-pre-wrap">
                {previewBody || 'Notice message preview appears here with merge fields resolved...'}
              </p>
            </div>
            <p className="text-xs text-[#64748B]">
              Quiet hours ({settings.quietHours}): Non-urgent scheduled SMS messages hold until
              morning window opens.
            </p>
          </section>
        </div>
      )}

      {/* 2. Office Inbox */}
      {subTab === 'inbox' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Office Inbox ({inbox.length})
          </h2>
          {inbox.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">Office inbox is empty.</p>
          ) : (
            <div className="space-y-3">
              {inbox.map((msg) => (
                <div key={msg.id} className="p-4 rounded-xl border border-[#E4E7EC] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        {msg.subject}{' '}
                        <span className="text-[#64748B] font-normal">
                          · {msg.sender} ({msg.senderRole})
                        </span>
                      </p>
                      <p className="text-sm text-[#475569] mt-0.5">{msg.preview}</p>
                      <p className="text-xs text-[#64748B] mt-1">
                        Assigned: {msg.assignedTo} · {msg.time}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F8] text-xs font-semibold">
                      {msg.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={noteMap[msg.id] ?? ''}
                      onChange={(e) => setNoteMap((m) => ({ ...m, [msg.id]: e.target.value }))}
                      placeholder="Reply / internal note..."
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px]"
                    />
                    <input
                      type="text"
                      value={assignMap[msg.id] ?? ''}
                      onChange={(e) => setAssignMap((m) => ({ ...m, [msg.id]: e.target.value }))}
                      placeholder="Assign staff member..."
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px]"
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        assignMap[msg.id]?.trim() &&
                        onAssignInbox(msg.id, assignMap[msg.id]!.trim())
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px] font-medium cursor-pointer"
                    >
                      Assign
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateInboxItem(msg.id, 'Answered', noteMap[msg.id])}
                      className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-[#059669] text-[13px] font-medium cursor-pointer"
                    >
                      Mark Answered
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateInboxItem(msg.id, 'Closed', noteMap[msg.id])}
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[#334155] text-[13px] font-medium cursor-pointer"
                    >
                      Close Thread
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onEscalateInboxToHeadteacher(
                          msg.id,
                          msg.subject,
                          noteMap[msg.id] || 'Escalated for Headteacher decision',
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Escalate to Headteacher
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Sent & Drafts */}
      {subTab === 'sent' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Sent, Scheduled &amp; Draft Notices
          </h2>
          {notices.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">
              No notices sent or drafted yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {notices.map((n) => (
                <div key={n.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0F172A]">{n.title}</p>
                    <p className="text-[13px] text-[#64748B]">
                      {n.audience} · {n.channel} · {n.timestamp} · Status: {n.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(`Re: ${n.title}`);
                      setBody(n.body);
                      setSubTab('compose');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Reuse Notice
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Delivery Report */}
      {subTab === 'delivery' && (
        <div className="space-y-4">
          <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Notice Delivery Report
            </h2>
            <div className="divide-y divide-[#F1F5F9]">
              {notices.map((n) => (
                <div key={n.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-[#0F172A]">{n.title}</span>
                  <span className="text-[#64748B] tabular-nums">
                    Delivered: {n.deliveredCount ?? 0} · Failed: {n.failedCount ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Failed SMS &amp; Unreachable Guardian Numbers ({unreachableGuardians.length})
            </h3>
            {unreachableGuardians.map((g) => (
              <div
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-[#F1F5F9]"
              >
                <span className="text-sm font-medium text-[#0F172A]">
                  {g.name} ({g.phone})
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={repairMap[g.id] ?? ''}
                    onChange={(e) => setRepairMap((m) => ({ ...m, [g.id]: e.target.value }))}
                    placeholder="Repaired Ghana number..."
                    className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      repairMap[g.id] &&
                      onRepairGuardianPhone(g.id, repairMap[g.id]!, 'Delivery failure repair')
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] cursor-pointer"
                  >
                    Repair &amp; Retry
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* 5. Templates */}
      {subTab === 'templates' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          {TEMPLATES.map((tpl) => (
            <div key={tpl.id} className="p-4 rounded-xl border border-[#E4E7EC] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-semibold text-[#0F172A]">{tpl.name}</p>
                <span className="px-2 py-0.5 rounded bg-[#F4F5F8] text-xs text-[#475569]">
                  {tpl.category}
                </span>
              </div>
              <p className="text-sm text-[#475569]">{tpl.body}</p>
              <button
                type="button"
                onClick={() => {
                  setTitle(tpl.name);
                  setBody(tpl.body);
                  setSubTab('compose');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] cursor-pointer"
              >
                Use Template
              </button>
            </div>
          ))}
        </section>
      )}

      {/* 6. Events */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Schedule School Event
            </h2>
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <input
              type="date"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={evCat}
                onChange={(e) => setEvCat(e.target.value as CalendarEventItem['category'])}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="Meeting">Meeting</option>
                <option value="Holiday">Holiday</option>
                <option value="Academic">Academic</option>
                <option value="Exam">Exam</option>
              </select>
              <select
                value={evAud}
                onChange={(e) => setEvAud(e.target.value as CalendarEventItem['audience'])}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                <option value="Parents & Staff">Parents &amp; Staff</option>
                <option value="All School">All School</option>
                <option value="Staff Only">Staff Only</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!evTitle.trim() || !evDate) return;
                onAddEvent({
                  id: '',
                  title: evTitle.trim(),
                  date: evDate,
                  category: evCat,
                  audience: evAud,
                });
                setEvTitle('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Create Event
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-2">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Events &amp; Reminders
            </h2>
            {events.map((ev) => (
              <div
                key={ev.id}
                className="py-2.5 border-b border-[#F1F5F9] flex items-center justify-between text-sm"
              >
                <span>
                  <strong>{ev.title}</strong> · {ev.category} ({ev.audience})
                </span>
                <span className="text-[#64748B] tabular-nums">{ev.date}</span>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* 7. Letters & Certificates */}
      {subTab === 'letters' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Generate Official Numbered Letter
            </h2>
            <select
              value={ltrStudentId}
              onChange={(e) => setLtrStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.firstName} {s.lastName} ({s.admissionNo})
                </option>
              ))}
            </select>
            <select
              value={ltrType}
              onChange={(e) =>
                setLtrType(
                  e.target.value as
                    'enrolment_confirmation' | 'introduction_letter' | 'attendance_letter',
                )
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            >
              <option value="enrolment_confirmation">Enrolment Confirmation</option>
              <option value="introduction_letter">Introduction Letter</option>
              <option value="attendance_letter">Attendance Confirmation Letter</option>
            </select>
            <input
              type="text"
              value={ltrRecipient}
              onChange={(e) => setLtrRecipient(e.target.value)}
              placeholder="Addressed to / Institution (optional)..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (!ltrStudentId) {
                  onToast('Select a student first.');
                  return;
                }
                onGenerateLetter({
                  studentId: ltrStudentId,
                  letterType: ltrType,
                  ...(ltrRecipient.trim() ? { recipient: ltrRecipient.trim() } : {}),
                });
                setLtrRecipient('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Generate &amp; Log Numbered Letter
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Issued Letters &amp; Certificates ({generatedLetters.length})
            </h2>
            {generatedLetters.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No official letters generated yet.
              </p>
            ) : (
              <div className="space-y-3">
                {generatedLetters.map((gl) => (
                  <div key={gl.id} className="p-3.5 rounded-xl border border-[#E4E7EC] space-y-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-mono font-semibold text-[#5B3DF5]">
                        {gl.referenceNo}
                      </span>
                      <span className="text-[#64748B]">
                        {new Date(gl.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {gl.studentName} · {gl.letterType.replaceAll('_', ' ')}
                    </p>
                    <p className="text-sm text-[#475569]">{gl.bodyPreview}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 8. Opt-Outs & Quiet Hours */}
      {subTab === 'quiet-hours' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            SMS Quiet Hours &amp; Opt-Out Policy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-4 rounded-xl bg-[#F8FAFC]">
              <p className="text-[#64748B]">Active Quiet Hours Window</p>
              <p className="font-semibold text-[#0F172A] mt-1">{settings.quietHours}</p>
              <p className="text-[13px] text-[#64748B] mt-1">
                Routine broadcasts hold during quiet hours; urgent notices require Headteacher
                instruction.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC]">
              <p className="text-[#64748B]">Monthly SMS Quota</p>
              <p className="font-semibold text-[#0F172A] mt-1 tabular-nums">
                {settings.smsUsedThisMonth} / {settings.smsMonthlyLimit} sent
              </p>
              <p className="text-[13px] text-[#64748B] mt-1">
                Sender ID: {settings.smsSenderName || 'School'}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
