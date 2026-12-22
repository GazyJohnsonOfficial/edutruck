import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  Bell,
  MessageSquare,
  ShieldCheck,
  Search,
  Plus,
  X,
  Users,
  Megaphone,
  CheckCheck,
} from 'lucide-react';
import {
  teacherReplyMessage,
  teacherSendClassNotice,
  teacherSendMessage,
} from '@edutrack/api-client';
import type {
  ClassAssignment,
  MessageTemplate,
  SchoolNotice,
  StaffMessage,
  StaffRecipient,
  Student,
} from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';
import { formatAppError } from '../utils/portalLogic';

interface MessagesViewProps {
  schoolId: string;
  currentUserId: string;
  assignments: ClassAssignment[];
  selectedClassId: string | null;
  inbox: StaffMessage[];
  staffRecipients: StaffRecipient[];
  templates: MessageTemplate[];
  notices: SchoolNotice[];
  students: Student[];
  isClassTeacher: boolean;
  initialSection?: 'inbox' | 'announcements' | 'noticeboard';
  initialComposeStudent?: Student | null;
  onClearInitialComposeStudent?: () => void;
  onMutated: () => Promise<unknown> | void;
  onNotify: (msg: string) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  schoolId,
  currentUserId,
  assignments,
  selectedClassId,
  inbox,
  staffRecipients,
  templates,
  notices,
  students,
  isClassTeacher,
  initialSection = 'inbox',
  initialComposeStudent = null,
  onClearInitialComposeStudent,
  onMutated,
  onNotify,
}) => {
  const [section, setSection] = useState<'inbox' | 'announcements' | 'noticeboard'>(initialSection);
  const [activeTab, setActiveTab] = useState<'all' | 'parent' | 'staff'>('all');
  const [selectedId, setSelectedId] = useState<string>(inbox[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeTarget, setComposeTarget] = useState<'staff' | 'parent'>('staff');
  const [composeRecipientId, setComposeRecipientId] = useState<string>('');
  const [composeStudentId, setComposeStudentId] = useState<string>('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [annClassId, setAnnClassId] = useState<string>(
    selectedClassId ?? assignments.find((a) => a.isClassTeacher)?.classId ?? '',
  );
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annChannels, setAnnChannels] = useState<Record<'email' | 'sms', boolean>>({
    email: false,
    sms: false,
  });
  const [annScheduledAt, setAnnScheduledAt] = useState('');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!initialComposeStudent) return;
    const primaryGuardian =
      initialComposeStudent.guardians.find((g) => g.isVerified && g.isPrimary) ??
      initialComposeStudent.guardians.find((g) => g.isVerified) ??
      null;
    setSection('inbox');
    setComposeTarget('parent');
    setComposeStudentId(initialComposeStudent.id);
    setComposeRecipientId(primaryGuardian?.id ?? '');
    setComposeSubject(
      `Regarding ${initialComposeStudent.firstName} ${initialComposeStudent.lastName}`,
    );
    setActionError(null);
    setIsComposeOpen(true);
    onClearInitialComposeStudent?.();
  }, [initialComposeStudent, onClearInitialComposeStudent]);

  const schoolNotices = useMemo(
    () => notices.filter((n) => n.audience === 'staff' || n.audience === 'all'),
    [notices],
  );
  const classAnnouncements = useMemo(
    () => notices.filter((n) => n.audience === 'parents'),
    [notices],
  );

  const classTeacherAssignments = useMemo(
    () =>
      Array.from(
        new Map(assignments.filter((a) => a.isClassTeacher).map((a) => [a.classId, a])).values(),
      ),
    [assignments],
  );

  const verifiedGuardianTargets = useMemo(() => {
    const out: Array<{
      guardianId: string;
      guardianName: string;
      relation: string;
      studentId: string;
      studentName: string;
      classId: string;
    }> = [];
    students.forEach((st) => {
      st.guardians
        .filter((g) => g.isVerified)
        .forEach((g) => {
          out.push({
            guardianId: g.id,
            guardianName: g.name,
            relation: g.relation,
            studentId: st.id,
            studentName: `${st.firstName} ${st.lastName}`,
            classId: st.classId,
          });
        });
    });
    return out;
  }, [students]);

  const filteredMessages = useMemo(() => {
    return inbox.filter((m) => {
      if (activeTab === 'parent' && m.senderType !== 'parent') return false;
      if (activeTab === 'staff' && m.senderType !== 'staff') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.subject.toLowerCase().includes(q) ||
          m.body.toLowerCase().includes(q) ||
          m.replies.some((r) => r.body.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [inbox, activeTab, searchQuery]);

  const selectedThread =
    filteredMessages.find((m) => m.id === selectedId) ?? filteredMessages[0] ?? null;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !replyText.trim() || submitting) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await teacherReplyMessage(schoolId, selectedThread.id, replyText.trim());
      setReplyText('');
      await onMutated();
      onNotify('Reply recorded in school messaging log.');
    } catch (err) {
      setActionError(formatAppError(err, 'Could not send reply.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleComposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeSubject.trim() || !composeBody.trim() || submitting) return;

    const targetId =
      composeTarget === 'staff'
        ? composeRecipientId || staffRecipients[0]?.membershipId || ''
        : composeRecipientId || verifiedGuardianTargets[0]?.guardianId || '';

    if (!targetId) {
      setActionError(
        composeTarget === 'staff'
          ? 'No active school staff recipients are available.'
          : 'No verified guardians are linked to your assigned students.',
      );
      return;
    }

    const guardianMatch = verifiedGuardianTargets.find((g) => g.guardianId === targetId);
    setSubmitting(true);
    setActionError(null);
    try {
      await teacherSendMessage({
        schoolId,
        recipientType: composeTarget,
        recipientId: targetId,
        subject: composeSubject.trim(),
        body: composeBody.trim(),
        studentId:
          composeTarget === 'parent' ? composeStudentId || guardianMatch?.studentId || null : null,
        classId: composeTarget === 'parent' ? (guardianMatch?.classId ?? selectedClassId) : null,
      });
      setIsComposeOpen(false);
      setComposeSubject('');
      setComposeBody('');
      await onMutated();
      onNotify('Message sent and logged.');
    } catch (err) {
      setActionError(formatAppError(err, 'Could not send message.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClass = annClassId || classTeacherAssignments[0]?.classId || '';
    if (!targetClass || !annTitle.trim() || !annBody.trim() || submitting) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const channels = ['in_app'];
      if (annChannels.email) channels.push('email');
      if (annChannels.sms) channels.push('sms');
      await teacherSendClassNotice({
        schoolId,
        classId: targetClass,
        title: annTitle.trim(),
        body: annBody.trim(),
        channels,
        scheduledAt: annScheduledAt ? new Date(annScheduledAt).toISOString() : null,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnScheduledAt('');
      await onMutated();
      onNotify(annScheduledAt ? 'Class announcement scheduled.' : 'Class announcement sent.');
    } catch (err) {
      setActionError(formatAppError(err, 'Could not publish class announcement.'));
    } finally {
      setSubmitting(false);
    }
  };

  const getSenderLabel = (msg: StaffMessage) => {
    if (msg.senderId === currentUserId) return 'You';
    const staffMatch = staffRecipients.find((r) => r.userId === msg.senderId);
    if (staffMatch) return staffMatch.fullName;
    return msg.senderType === 'parent' ? 'Verified Guardian' : 'School Staff';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-neutral-950 tracking-[-0.02em] leading-tight">
            Messages & Notices
          </h1>
          <p className="text-[13px] text-neutral-500 mt-0.5">
            Logged school messaging with colleagues, administration, and verified guardians of your
            students.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-[12.5px] font-medium">
            <button
              type="button"
              onClick={() => setSection('inbox')}
              className={`px-4 py-2 rounded-full transition-colors cursor-pointer ${
                section === 'inbox'
                  ? 'bg-black text-white font-semibold'
                  : 'bg-white text-neutral-700 hover:text-black'
              }`}
            >
              Inbox ({inbox.length})
            </button>
            {isClassTeacher && (
              <button
                type="button"
                onClick={() => setSection('announcements')}
                className={`px-4 py-2 rounded-full transition-colors cursor-pointer ${
                  section === 'announcements'
                    ? 'bg-black text-white font-semibold'
                    : 'bg-white text-neutral-700 hover:text-black'
                }`}
              >
                Class Announcements
              </button>
            )}
            <button
              type="button"
              onClick={() => setSection('noticeboard')}
              className={`px-4 py-2 rounded-full transition-colors cursor-pointer ${
                section === 'noticeboard'
                  ? 'bg-black text-white font-semibold'
                  : 'bg-white text-neutral-700 hover:text-black'
              }`}
            >
              Noticeboard ({schoolNotices.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setIsComposeOpen(true);
            }}
            className="px-4 py-2 bg-black hover:bg-neutral-800 text-white text-[13px] font-medium rounded-full flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Compose</span>
          </button>
        </div>
      </div>

      {actionError && (
        <InlineAlertBanner
          tone="error"
          message={actionError}
          onDismiss={() => setActionError(null)}
        />
      )}

      {section === 'inbox' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 min-h-[520px]">
          <div className="md:col-span-4 bg-white rounded-[24px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
            <div className="flex items-center gap-1 bg-[#f5f6f7] p-1 rounded-full text-[12px] font-medium">
              {(['all', 'parent', 'staff'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 py-1.5 rounded-full text-center capitalize cursor-pointer transition-colors ${
                    activeTab === tab
                      ? 'bg-black text-white font-semibold'
                      : 'text-neutral-600 hover:text-black'
                  }`}
                >
                  {tab === 'parent' ? 'Parents' : tab}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search threads..."
                className="w-full pl-8 pr-3 py-2 bg-[#f5f6f7] rounded-full text-[12.5px] outline-hidden"
              />
            </div>

            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredMessages.length === 0 ? (
                <div className="py-12 text-center px-3 text-[12.5px] text-neutral-400">
                  No logged message threads yet.
                </div>
              ) : (
                filteredMessages.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full text-left p-3.5 rounded-[18px] transition-colors cursor-pointer ${
                      selectedThread?.id === m.id
                        ? 'bg-black text-white'
                        : 'bg-[#f5f6f7] hover:bg-neutral-200/60 text-neutral-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[13px] truncate">
                        {getSenderLabel(m)}
                      </span>
                      <span
                        className={`text-[10.5px] shrink-0 ${
                          selectedThread?.id === m.id ? 'text-neutral-300' : 'text-neutral-400'
                        }`}
                      >
                        {new Date(m.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div
                      className={`text-[12px] font-medium truncate mt-0.5 ${
                        selectedThread?.id === m.id ? 'text-neutral-200' : 'text-neutral-700'
                      }`}
                    >
                      {m.subject}
                    </div>
                    <div
                      className={`text-[11px] truncate mt-1 ${
                        selectedThread?.id === m.id ? 'text-neutral-400' : 'text-neutral-500'
                      }`}
                    >
                      {m.body}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="md:col-span-8 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between">
            {selectedThread ? (
              <>
                <div className="space-y-4">
                  <div className="border-b border-neutral-100 pb-4 flex items-start justify-between gap-3">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#f5f6f7] text-[11px] font-medium text-neutral-600 capitalize">
                        {selectedThread.senderType} · {selectedThread.status}
                      </span>
                      <h2 className="text-[18px] font-semibold text-neutral-950 mt-2">
                        {selectedThread.subject}
                      </h2>
                      <p className="text-[12px] text-neutral-500 mt-0.5">
                        {getSenderLabel(selectedThread)} ·{' '}
                        {new Date(selectedThread.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <ShieldCheck className="w-5 h-5 text-[#22a028] shrink-0" />
                  </div>

                  <div className="p-4 rounded-[18px] bg-[#f5f6f7] text-[13.5px] text-neutral-800 leading-relaxed whitespace-pre-wrap">
                    {selectedThread.body}
                  </div>

                  {selectedThread.replies.length > 0 && (
                    <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                      {selectedThread.replies.map((r) => (
                        <div
                          key={r.id}
                          className={`p-3.5 rounded-[16px] text-[13px] ${
                            r.senderId === currentUserId
                              ? 'bg-neutral-950 text-white ml-6'
                              : 'bg-[#f5f6f7] text-neutral-900 mr-6'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] opacity-75 mb-1">
                            <span className="font-semibold">
                              {r.senderId === currentUserId ? 'You' : (r.senderName ?? 'Staff')}
                            </span>
                            <span>{new Date(r.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="whitespace-pre-wrap">{r.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSendReply} className="pt-4 border-t border-neutral-100 mt-5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a logged reply..."
                      className="flex-1 px-4 py-2.5 rounded-full bg-[#f5f6f7] text-[13px] outline-hidden"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !replyText.trim()}
                      className="px-4 py-2.5 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-40 text-white text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Reply</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="my-auto">
                <EmptyStateCard
                  icon={<MessageSquare className="w-5 h-5" />}
                  title="No message selected"
                  description="Your logged conversations with school colleagues and verified guardians will appear here."
                />
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'announcements' && isClassTeacher && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleScheduleAnnouncement}
            className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4 text-[13px] h-fit"
          >
            <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
              <Megaphone className="w-4 h-4 text-neutral-900" />
              <h2 className="text-[16px] font-semibold text-neutral-950">
                Broadcast to Verified Class Guardians
              </h2>
            </div>

            {classTeacherAssignments.length > 0 && (
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Form Class</label>
                <select
                  value={annClassId || classTeacherAssignments[0]?.classId || ''}
                  onChange={(e) => setAnnClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                >
                  {classTeacherAssignments.map((a) => (
                    <option key={a.classId} value={a.classId}>
                      {a.className} ({a.studentCount} students)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-medium text-neutral-700 mb-1">Notice Title *</label>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Term Excursion Consent Reminder"
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-medium text-neutral-700 mb-1.5">Delivery Channels</label>
              <div className="flex flex-wrap gap-2">
                <span className="px-3 py-1.5 rounded-full bg-black text-white text-[12px] font-medium">
                  In-App Portal (Always)
                </span>
                <label className="px-3 py-1.5 rounded-full bg-[#f5f6f7] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annChannels.email}
                    onChange={(e) => setAnnChannels((p) => ({ ...p, email: e.target.checked }))}
                    className="accent-black"
                  />
                  <span>Email Outbox</span>
                </label>
                <label className="px-3 py-1.5 rounded-full bg-[#f5f6f7] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annChannels.sms}
                    onChange={(e) => setAnnChannels((p) => ({ ...p, sms: e.target.checked }))}
                    className="accent-black"
                  />
                  <span>SMS Broadcast</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block font-medium text-neutral-700 mb-1">
                Schedule For Later (Optional)
              </label>
              <input
                type="datetime-local"
                value={annScheduledAt}
                onChange={(e) => setAnnScheduledAt(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
              />
            </div>

            <div>
              <label className="block font-medium text-neutral-700 mb-1">Message Body *</label>
              <textarea
                rows={4}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write clear details for verified guardians..."
                className="w-full p-3 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || classTeacherAssignments.length === 0}
              className="w-full py-2.5 bg-black hover:bg-neutral-800 disabled:opacity-40 text-white rounded-full font-medium cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Publish Class Announcement'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {classAnnouncements.length === 0 ? (
              <EmptyStateCard
                icon={<Megaphone className="w-5 h-5" />}
                title="No class notices sent yet"
                description="Published announcements for your form class will appear here."
              />
            ) : (
              classAnnouncements.map((n) => (
                <div
                  key={n.id}
                  className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-neutral-950">{n.title}</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f5f6f7] text-[11px] font-medium text-neutral-600 capitalize">
                      {n.audience}
                    </span>
                  </div>
                  <p className="text-[13px] text-neutral-600 leading-relaxed">{n.body}</p>
                  {n.sentAt && (
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#22a028]">
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Dispatched {new Date(n.sentAt).toLocaleString()}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === 'noticeboard' && (
        <div className="space-y-3">
          {schoolNotices.length === 0 ? (
            <EmptyStateCard
              icon={<Bell className="w-5 h-5" />}
              title="Noticeboard is clear"
              description="School-wide notices from leadership and administration will appear here once published."
            />
          ) : (
            schoolNotices.map((n) => (
              <div
                key={n.id}
                className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[16px] font-semibold text-neutral-950">{n.title}</h2>
                  <span className="px-3 py-1 rounded-full bg-[#f5f6f7] text-[11px] font-medium text-neutral-700 capitalize">
                    {n.audience}
                  </span>
                </div>
                <p className="text-[13.5px] text-neutral-600 leading-relaxed">{n.body}</p>
                {n.sentAt && (
                  <p className="text-[11.5px] text-neutral-400">
                    Posted {new Date(n.sentAt).toLocaleString()}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {isComposeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsComposeOpen(false);
          }}
        >
          <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl space-y-4 teacher-modal-transition">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-neutral-950">New School Message</h2>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="p-2 rounded-full hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-neutral-600" />
              </button>
            </div>

            {actionError && (
              <InlineAlertBanner
                tone="error"
                message={actionError}
                onDismiss={() => setActionError(null)}
              />
            )}

            <form onSubmit={handleComposeSubmit} className="space-y-3.5 text-[13px]">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setComposeTarget('staff');
                    setComposeRecipientId('');
                  }}
                  className={`flex-1 py-2 rounded-full font-medium cursor-pointer ${
                    composeTarget === 'staff'
                      ? 'bg-black text-white'
                      : 'bg-[#f5f6f7] text-neutral-700'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 inline mr-1.5" />
                  Colleague / Office
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setComposeTarget('parent');
                    setComposeRecipientId('');
                  }}
                  className={`flex-1 py-2 rounded-full font-medium cursor-pointer ${
                    composeTarget === 'parent'
                      ? 'bg-black text-white'
                      : 'bg-[#f5f6f7] text-neutral-700'
                  }`}
                >
                  Verified Guardian
                </button>
              </div>

              {composeTarget === 'staff' ? (
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Recipient</label>
                  <select
                    value={composeRecipientId || staffRecipients[0]?.membershipId || ''}
                    onChange={(e) => setComposeRecipientId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                  >
                    {staffRecipients.length === 0 ? (
                      <option value="">No active colleagues in this school yet</option>
                    ) : (
                      staffRecipients.map((r) => (
                        <option key={r.membershipId} value={r.membershipId}>
                          {r.fullName} {r.roles.length > 0 ? `(${r.roles.join(', ')})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">
                    Verified Guardian
                  </label>
                  <select
                    value={composeRecipientId || verifiedGuardianTargets[0]?.guardianId || ''}
                    onChange={(e) => {
                      const gid = e.target.value;
                      setComposeRecipientId(gid);
                      const match = verifiedGuardianTargets.find((g) => g.guardianId === gid);
                      setComposeStudentId(match?.studentId ?? '');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                  >
                    {verifiedGuardianTargets.length === 0 ? (
                      <option value="">No verified guardians available</option>
                    ) : (
                      verifiedGuardianTargets.map((g) => (
                        <option key={`${g.guardianId}-${g.studentId}`} value={g.guardianId}>
                          {g.guardianName} ({g.relation} of {g.studentName})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              {templates.length > 0 && (
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">
                    Message Template (Optional)
                  </label>
                  <select
                    onChange={(e) => {
                      const t = templates.find((item) => item.id === e.target.value);
                      if (t) {
                        setComposeSubject(t.subject);
                        setComposeBody(t.body);
                      }
                    }}
                    defaultValue=""
                    className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                  >
                    <option value="">Choose a school template...</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.category})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Subject line"
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Message *</label>
                <textarea
                  rows={4}
                  required
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full p-3 rounded-[14px] bg-[#f5f6f7] border border-neutral-200 outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsComposeOpen(false)}
                  className="px-4 py-2 rounded-full bg-[#f5f6f7] text-neutral-700 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-40 text-white font-medium cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
