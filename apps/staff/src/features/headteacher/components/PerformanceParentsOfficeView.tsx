import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  Lock,
  LockOpen,
  Megaphone,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { HeadteacherWorkspaceFeed } from '@edutrack/api-client';
import {
  headteacherCreateAssessmentRule,
  headteacherDecideMeetingRequest,
  headteacherDecideNotice,
  headteacherHandleEscalation,
  headteacherLockTerm,
  headteacherRequestUnlock,
  headteacherSaveGradingBand,
  headteacherSaveRemarkTemplate,
  headteacherSendNotice,
  headteacherSetCurrentTerm,
} from '@edutrack/api-client';
import type { MfaPromptRequest } from '../types/headteacher';

export const PerformanceAnalyticsView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onToast }) => {
  const subjectStats = useMemo(() => {
    const map = new Map<
      string,
      { sheets: number; approved: number; sumMean: number; countMean: number }
    >();
    feed.marksSheets.forEach((s) => {
      const prev = map.get(s.subjectName) ?? { sheets: 0, approved: 0, sumMean: 0, countMean: 0 };
      prev.sheets += 1;
      if (s.status === 'approved') prev.approved += 1;
      if (s.meanScore !== null) {
        prev.sumMean += s.meanScore;
        prev.countMean += 1;
      }
      map.set(s.subjectName, prev);
    });
    return Array.from(map.entries());
  }, [feed.marksSheets]);

  const exportCsv = () => {
    const rows = [
      ['Class', 'Enrolled Students'],
      ...feed.classes.map((c) => [c.name, String(c.enrolledCount)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Headteacher_Performance_Summary.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Performance summary CSV downloaded.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
            School Performance &amp; Analytics
          </h1>
          <p className="text-sm text-neutral-500">
            School-wide averages, subject comparisons, provisional vs approved status &amp;
            read-only Finance snapshot
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="px-4 py-2 rounded-full bg-white border border-neutral-200/70 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export Report CSV
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80 space-y-1">
          <div className="text-xs text-neutral-500 inline-flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-zinc-800" /> School Term Mean
          </div>
          <div className="text-2xl font-bold text-zinc-950">
            {feed.resultsSummary.schoolAverage !== null
              ? `${feed.resultsSummary.schoolAverage}%`
              : 'Provisional'}
          </div>
          <div className="text-xs text-neutral-500">
            Pass rate: {feed.resultsSummary.passRate ?? '—'}%
          </div>
        </div>

        <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80 space-y-1">
          <div className="text-xs text-neutral-500 inline-flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-zinc-800" /> Fees Collected (Read-Only)
          </div>
          <div className="text-2xl font-bold text-zinc-950 tabular-nums">
            GH₵ {(feed.financeSnapshot.collectedPesewas / 100).toLocaleString()}
          </div>
          <div className="text-xs text-neutral-500">
            of GH₵ {(feed.financeSnapshot.billedPesewas / 100).toLocaleString()} billed
          </div>
        </div>

        <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80 space-y-1">
          <div className="text-xs text-neutral-500">Cleared Students</div>
          <div className="text-2xl font-bold text-zinc-950 tabular-nums">
            {feed.financeSnapshot.clearedCount} / {feed.financeSnapshot.activeStudentsCount}
          </div>
          <div className="text-xs text-neutral-500">Read-only Bursar ledger status</div>
        </div>
      </div>

      <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
        <h2 className="text-base font-semibold text-zinc-950">
          Subject Performance Across Classes
        </h2>
        {subjectStats.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">
            No subject assessment data recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {subjectStats.map(([name, st]) => (
              <div
                key={name}
                className="p-3.5 rounded-2xl bg-[#F4F5F7] flex items-center justify-between text-xs"
              >
                <span className="font-semibold text-zinc-950">{name}</span>
                <span className="text-neutral-600 tabular-nums">
                  Approved: {st.approved}/{st.sheets} · Mean:{' '}
                  <strong>
                    {st.countMean > 0 ? `${(st.sumMean / st.countMean).toFixed(2)}%` : '—'}
                  </strong>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const ParentsEscalationsView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onRequireMfa: (req: MfaPromptRequest) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRequireMfa, onRefresh, onToast }) => {
  const [subTab, setSubTab] = useState<'escalations' | 'meetings' | 'notices' | 'compose'>(
    'escalations',
  );
  const [escNotes, setEscNotes] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'parents' | 'staff' | 'all'>('parents');
  const [isEmergency, setIsEmergency] = useState(false);
  const [emergencyReason, setEmergencyReason] = useState('');

  const draftNotices = feed.notices.filter((n) => n.status === 'draft');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
          Parents, Escalations &amp; Notices
        </h1>
        <p className="text-sm text-neutral-500">
          Handle parent escalations, meeting requests, approve bulk notices &amp; dispatch emergency
          broadcasts (MFA)
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
        {[
          {
            id: 'escalations',
            label: `Escalations (${feed.escalations.filter((e) => e.status !== 'closed').length})`,
          },
          {
            id: 'meetings',
            label: `Meeting Requests (${feed.meetingRequests.filter((m) => m.status === 'pending').length})`,
          },
          { id: 'notices', label: `Approve Notices (${draftNotices.length})` },
          { id: 'compose', label: 'Compose / Emergency Notice' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-4 py-2 rounded-full cursor-pointer ${
              subTab === t.id
                ? 'bg-[#18181B] hover:bg-zinc-800 text-white font-semibold'
                : 'bg-white text-zinc-950 hover:text-black'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'escalations' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          {feed.escalations.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No escalated parent or staff messages.
            </p>
          ) : (
            feed.escalations.map((e) => (
              <div key={e.id} className="p-4 rounded-2xl bg-[#F4F5F7] space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-sm text-zinc-950">{e.subject}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold capitalize">
                    {e.status}
                  </span>
                </div>
                <p className="text-neutral-600">{e.body}</p>
                {e.status !== 'closed' && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={escNotes[e.id] ?? ''}
                      onChange={(ev) => setEscNotes((p) => ({ ...p, [e.id]: ev.target.value }))}
                      placeholder="Headteacher resolution or office follow-up instruction..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-full bg-white border border-neutral-200 outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await headteacherHandleEscalation(
                          feed.school.id,
                          e.id,
                          'close',
                          escNotes[e.id] || 'Resolved by Headteacher',
                        );
                        await onRefresh();
                        onToast('Escalation resolved and logged.');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                    >
                      Close Escalation
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await headteacherHandleEscalation(
                          feed.school.id,
                          e.id,
                          'assign_admin',
                          escNotes[e.id] || 'Returned to office',
                        );
                        await onRefresh();
                        onToast('Assigned back to Administrator office.');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-neutral-200 font-semibold cursor-pointer"
                    >
                      Return to Office
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {subTab === 'meetings' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          {feed.meetingRequests.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No parent meeting requests pending.
            </p>
          ) : (
            feed.meetingRequests.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-2xl bg-[#F4F5F7] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-950">
                    {m.requestedByName} · {m.topic}
                  </div>
                  <div className="text-neutral-500">
                    Preferred: {m.preferredDate ?? 'Flexible'} · Status: {m.status}
                  </div>
                </div>
                {m.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await headteacherDecideMeetingRequest(
                          feed.school.id,
                          m.id,
                          'scheduled',
                          'Confirmed next school morning',
                        );
                        await onRefresh();
                        onToast('Scheduled parent meeting.');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                    >
                      Schedule
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await headteacherDecideMeetingRequest(feed.school.id, m.id, 'declined');
                        await onRefresh();
                        onToast('Declined meeting request.');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-neutral-200 text-amber-600 font-semibold cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {subTab === 'notices' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">
            Bulk &amp; Policy Notice Approvals
          </h2>
          {draftNotices.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No notices awaiting Headteacher approval.
            </p>
          ) : (
            draftNotices.map((n) => (
              <div
                key={n.id}
                className="p-4 rounded-2xl bg-[#F4F5F7] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 max-w-xl">
                  <div className="font-semibold text-sm text-zinc-950">
                    {n.title} ({n.audience})
                  </div>
                  <p className="text-neutral-600">{n.body}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await headteacherDecideNotice(feed.school.id, n.id, 'approved');
                      await onRefresh();
                      onToast('Notice approved and dispatched.');
                    }}
                    className="px-4 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                  >
                    Approve &amp; Send
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await headteacherDecideNotice(feed.school.id, n.id, 'rejected');
                      await onRefresh();
                      onToast('Notice rejected.');
                    }}
                    className="px-4 py-1.5 rounded-full bg-white text-amber-600 border border-amber-200 font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {subTab === 'compose' && (
        <section className="bg-white rounded-[24px] p-6 border border-zinc-200/80 space-y-4 max-w-2xl">
          <h2 className="text-base font-semibold text-zinc-950">
            Compose Headteacher Notice or Emergency Alert
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as typeof audience)}
              className="px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            >
              <option value="parents">Verified Parents / Guardians</option>
              <option value="staff">All Staff</option>
              <option value="all">Whole School</option>
            </select>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Notice title..."
              className="px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            />
          </div>
          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write message to verified guardians or staff..."
            className="w-full p-3.5 rounded-2xl bg-[#F4F5F7] text-xs outline-hidden"
          />
          <label className="flex items-center gap-2 text-xs text-amber-700 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
              className="accent-amber-600"
            />
            <span>Emergency broadcast (bypasses quiet hours, requires MFA &amp; reason)</span>
          </label>
          {isEmergency && (
            <input
              type="text"
              value={emergencyReason}
              onChange={(e) => setEmergencyReason(e.target.value)}
              placeholder="Recorded emergency justification..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs outline-hidden"
            />
          )}
          <button
            type="button"
            disabled={!title.trim() || !body.trim()}
            onClick={() => {
              const send = async () => {
                await headteacherSendNotice({
                  schoolId: feed.school.id,
                  title,
                  body,
                  audience: isEmergency ? 'all' : audience,
                  isEmergency,
                  reason: emergencyReason || undefined,
                });
                setTitle('');
                setBody('');
                setEmergencyReason('');
                setIsEmergency(false);
                await onRefresh();
                onToast(
                  isEmergency ? 'Emergency notice broadcast & logged.' : 'Notice dispatched.',
                );
              };
              if (isEmergency) {
                if (emergencyReason.trim().length < 5) {
                  onToast('Enter emergency reason (min 5 characters).', 'error');
                  return;
                }
                onRequireMfa({
                  title: `Emergency School Broadcast: ${title}`,
                  permissionKey: 'notices.emergency',
                  detail: emergencyReason,
                  onVerified: send,
                });
              } else {
                void send();
              }
            }}
            className={`px-5 py-2.5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 ${
              isEmergency
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-[#18181B] hover:bg-zinc-800 hover:bg-[#1E293B]'
            }`}
          >
            {isEmergency ? <Megaphone className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
            <span>{isEmergency ? 'Broadcast Emergency Alert (MFA)' : 'Send Notice'}</span>
          </button>
        </section>
      )}
    </div>
  );
};

export const AcademicOfficeView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onRequireMfa: (req: MfaPromptRequest) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onOpenPolicy?: () => void;
}> = ({ feed, onRequireMfa, onRefresh, onToast, onOpenPolicy }) => {
  const [subTab, setSubTab] = useState<
    'calendar' | 'grading' | 'assessments' | 'templates' | 'closing'
  >('calendar');
  const [grade, setGrade] = useState('A');
  const [fromScore, setFromScore] = useState(80);
  const [toScore, setToScore] = useState(100);
  const [remark, setRemark] = useState('Distinction');
  const [lockReason, setLockReason] = useState('');
  const [unlockReason, setUnlockReason] = useState('');

  // Assessment rule state
  const [ruleCsId, setRuleCsId] = useState(feed.classSubjects[0]?.id ?? '');
  const [ruleTypeCode, setRuleTypeCode] = useState('EXAM');
  const [ruleTypeName, setRuleTypeName] = useState('Terminal Examination');
  const [ruleName, setRuleName] = useState('');
  const [ruleMax, setRuleMax] = useState(100);
  const [ruleWeight, setRuleWeight] = useState(50);
  const [ruleDue, setRuleDue] = useState('');

  // Remark template state
  const [tplScope, setTplScope] = useState<'headteacher' | 'class' | 'subject'>('headteacher');
  const [tplGrade, setTplGrade] = useState('A');
  const [tplMin, setTplMin] = useState(80);
  const [tplMax, setTplMax] = useState(100);
  const [tplText, setTplText] = useState('');

  const allApproved = feed.marksSheets.every((s) => s.status === 'approved');
  const noOpenCorr = feed.markCorrections.every((c) => c.status !== 'pending');
  const resultsDone = feed.resultsSummary.processedCount > 0;
  const allPublished =
    feed.reportCards.length === 0 || feed.reportCards.every((r) => r.status === 'published');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
          Academic Office, Grading &amp; Term Closing
        </h1>
        <p className="text-sm text-neutral-500">
          Approve calendar terms, decide grading bands (locked once marks exist), and lock or
          request Owner unlock
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
          {[
            { id: 'calendar', label: 'Calendar & Terms' },
            { id: 'grading', label: 'Grading Scheme' },
            { id: 'assessments', label: `Assessment Rules (${feed.assessments.length})` },
            { id: 'templates', label: `Remark Templates (${feed.remarkTemplates.length})` },
            { id: 'closing', label: 'Term Closing & Lock' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-4 py-2 rounded-full cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#18181B] hover:bg-zinc-800 text-white font-semibold'
                  : 'bg-white text-zinc-950 hover:text-black'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {onOpenPolicy && (
          <button
            type="button"
            onClick={onOpenPolicy}
            className="px-4 py-2 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Display &amp; Promotion Policy →
          </button>
        )}
      </div>

      {subTab === 'calendar' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
            <Calendar className="w-4 h-4 text-zinc-800" /> Academic Terms Entered by Administrator
          </h2>
          {feed.terms.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No academic terms created yet by Administrator.
            </p>
          ) : (
            <div className="space-y-2">
              {feed.terms.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-2xl bg-[#F4F5F7] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-zinc-950">
                      {t.yearName} · {t.name}
                    </div>
                    <div className="text-neutral-500">
                      {t.startsOn} → {t.endsOn} · Status:{' '}
                      <strong className="capitalize">{t.status}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={t.status === 'locked'}
                    onClick={async () => {
                      await headteacherSetCurrentTerm(feed.school.id, t.id);
                      await onRefresh();
                      onToast(`Approved calendar term: ${t.name}`);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 hover:bg-[#1E293B] disabled:opacity-40 text-white font-semibold cursor-pointer"
                  >
                    Approve Open Term
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'grading' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">Add Grading Band (MFA)</h2>
            <p className="text-xs text-neutral-500">
              Automatically blocked once marks exist in the open term unless unlocked by Owner.
            </p>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="Grade"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="number"
                value={fromScore}
                onChange={(e) => setFromScore(Number(e.target.value))}
                placeholder="From"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="number"
                value={toScore}
                onChange={(e) => setToScore(Number(e.target.value))}
                placeholder="To"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </div>
            <input
              type="text"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="Remark descriptor..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <button
              type="button"
              onClick={() =>
                onRequireMfa({
                  title: `Add Grading Band (${grade}: ${fromScore}-${toScore})`,
                  permissionKey: 'grading.edit',
                  detail: `Applies ${grade} (${remark}) to active school grading scheme.`,
                  onVerified: async () => {
                    await headteacherSaveGradingBand({
                      schoolId: feed.school.id,
                      schemeName: feed.gradingSchemes[0]?.name ?? 'Default School Scheme',
                      fromScore,
                      toScore,
                      grade,
                      remark,
                    });
                    await onRefresh();
                    onToast('Grading band saved.');
                  },
                })
              }
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
            >
              Save Grading Band (MFA)
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">Configured Grading Bands</h2>
            {feed.gradingSchemes.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No grading scheme configured yet.
              </p>
            ) : (
              feed.gradingSchemes.map((gs) => (
                <div key={gs.id} className="space-y-2">
                  <div className="text-xs font-semibold text-neutral-700">{gs.name}</div>
                  {gs.bands.map((b) => (
                    <div
                      key={b.id}
                      className="p-3 rounded-xl bg-[#F4F5F7] flex justify-between text-xs"
                    >
                      <span className="font-semibold">
                        {b.grade} ({b.scoreRange})
                      </span>
                      <span className="text-neutral-600">{b.remark}</span>
                    </div>
                  ))}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {subTab === 'assessments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-zinc-950">Add Assessment Rule</h2>
            <select
              value={ruleCsId}
              onChange={(e) => setRuleCsId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            >
              {feed.classSubjects.length === 0 && (
                <option value="">No class subjects created</option>
              )}
              {feed.classSubjects.map((cs) => (
                <option key={cs.id} value={cs.id}>
                  {cs.className} · {cs.subjectName}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={ruleTypeCode}
                onChange={(e) => setRuleTypeCode(e.target.value)}
                placeholder="Type Code (CA1)"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="text"
                value={ruleTypeName}
                onChange={(e) => setRuleTypeName(e.target.value)}
                placeholder="Type Name"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </div>
            <input
              type="text"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="Assessment title (e.g. End of Term Exam)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={ruleMax}
                onChange={(e) => setRuleMax(Number(e.target.value))}
                placeholder="Max"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="number"
                value={ruleWeight}
                onChange={(e) => setRuleWeight(Number(e.target.value))}
                placeholder="Weight %"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="date"
                value={ruleDue}
                onChange={(e) => setRuleDue(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </div>
            <button
              type="button"
              disabled={!feed.school.termId || !ruleCsId || !ruleName.trim()}
              onClick={async () => {
                if (!feed.school.termId) return;
                try {
                  await headteacherCreateAssessmentRule({
                    schoolId: feed.school.id,
                    termId: feed.school.termId,
                    classSubjectId: ruleCsId,
                    typeCode: ruleTypeCode,
                    typeName: ruleTypeName,
                    name: ruleName.trim(),
                    maxScore: ruleMax,
                    weight: ruleWeight,
                    dueDate: ruleDue || undefined,
                  });
                  setRuleName('');
                  await onRefresh();
                  onToast('Assessment rule saved.');
                } catch (err) {
                  onToast(
                    err instanceof Error ? err.message : 'Unable to save assessment rule',
                    'error',
                  );
                }
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Create Assessment Rule
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Configured Term Assessments ({feed.assessments.length})
            </h2>
            {feed.assessments.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No assessments configured for the active term yet.
              </p>
            ) : (
              <div className="space-y-2">
                {feed.assessments.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-2xl bg-[#F4F5F7] flex justify-between text-xs"
                  >
                    <span>
                      <strong>
                        {a.className} · {a.subjectName}
                      </strong>{' '}
                      — {a.name} ({a.typeCode})
                    </span>
                    <span className="tabular-nums text-neutral-600">
                      Max {a.maxScore} · Weight {a.weight}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-zinc-950">Add Remark Template</h2>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tplScope}
                onChange={(e) => setTplScope(e.target.value as typeof tplScope)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              >
                <option value="headteacher">Headteacher Remark</option>
                <option value="class">Class Teacher Remark</option>
                <option value="subject">Subject Remark</option>
              </select>
              <input
                type="text"
                value={tplGrade}
                onChange={(e) => setTplGrade(e.target.value)}
                placeholder="Grade Band (A)"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={tplMin}
                onChange={(e) => setTplMin(Number(e.target.value))}
                placeholder="Min %"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
              <input
                type="number"
                value={tplMax}
                onChange={(e) => setTplMax(Number(e.target.value))}
                placeholder="Max %"
                className="px-3 py-2 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </div>
            <textarea
              rows={3}
              value={tplText}
              onChange={(e) => setTplText(e.target.value)}
              placeholder="Template comment text..."
              className="w-full p-3 rounded-xl bg-[#F4F5F7] outline-hidden"
            />
            <button
              type="button"
              disabled={!tplText.trim()}
              onClick={async () => {
                await headteacherSaveRemarkTemplate({
                  schoolId: feed.school.id,
                  scope: tplScope,
                  gradeLabel: tplGrade,
                  minScore: tplMin,
                  maxScore: tplMax,
                  text: tplText.trim(),
                });
                setTplText('');
                await onRefresh();
                onToast('Remark template saved.');
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Save Remark Template
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-2">
            <h2 className="text-base font-semibold text-zinc-950">
              Saved Remark Templates ({feed.remarkTemplates.length})
            </h2>
            {feed.remarkTemplates.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No remark templates created yet.
              </p>
            ) : (
              feed.remarkTemplates.map((rt) => (
                <div key={rt.id} className="p-3 rounded-2xl bg-[#F4F5F7] text-xs space-y-1">
                  <div className="font-semibold text-zinc-950">
                    {rt.scope} · Grade {rt.gradeLabel} ({rt.minScore}–{rt.maxScore}%)
                  </div>
                  <div className="text-neutral-600">{rt.templateText}</div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {subTab === 'closing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Term Closing Verification Checklist
            </h2>
            {[
              { label: 'All class & subject mark sheets approved', ok: allApproved },
              { label: 'All post-approval mark corrections decided', ok: noOpenCorr },
              { label: 'Term averages & positions processed', ok: resultsDone },
              { label: 'Report cards published to parents', ok: allPublished },
            ].map((chk) => (
              <div
                key={chk.label}
                className="p-3.5 rounded-2xl bg-[#F4F5F7] flex items-center justify-between text-xs"
              >
                <span className="font-medium text-zinc-950">{chk.label}</span>
                {chk.ok ? (
                  <span className="text-zinc-800 font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Verified
                  </span>
                ) : (
                  <span className="text-amber-700 font-semibold inline-flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" /> Pending
                  </span>
                )}
              </div>
            ))}
          </section>

          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
            <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              {feed.school.termLocked ? (
                <Lock className="w-4 h-4 text-amber-600" />
              ) : (
                <LockOpen className="w-4 h-4 text-zinc-800" />
              )}
              {feed.school.termLocked
                ? 'Term Locked — Request Owner Unlock'
                : 'Freeze & Lock Term (MFA)'}
            </h2>
            {!feed.school.termLocked ? (
              <>
                <textarea
                  rows={3}
                  value={lockReason}
                  onChange={(e) => setLockReason(e.target.value)}
                  placeholder="Closing sign-off & waiver reason (if closing before checks complete)..."
                  className="w-full p-3 rounded-2xl bg-[#F4F5F7] text-xs outline-hidden"
                />
                <button
                  type="button"
                  disabled={!feed.school.termId}
                  onClick={() => {
                    if (!feed.school.termId || lockReason.trim().length < 5) {
                      onToast('Provide sign-off reason (min 5 characters).', 'error');
                      return;
                    }
                    onRequireMfa({
                      title: `Lock Term: ${feed.school.currentTerm ?? 'Current Term'}`,
                      permissionKey: 'terms.close',
                      detail:
                        'Freezes marks, attendance, and grading for this term. Unlocking later requires Owner approval.',
                      onVerified: async () => {
                        await headteacherLockTerm(
                          feed.school.id,
                          feed.school.termId!,
                          lockReason.trim(),
                        );
                        setLockReason('');
                        await onRefresh();
                        onToast('Term locked permanently. Unlock requires Owner.');
                      },
                    });
                  }}
                  className="w-full py-2.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                >
                  Lock Term (MFA Required)
                </button>
              </>
            ) : (
              <>
                <textarea
                  rows={3}
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder="Reason to request Owner unlock..."
                  className="w-full p-3 rounded-2xl bg-[#F4F5F7] text-xs outline-hidden"
                />
                <button
                  type="button"
                  disabled={!feed.school.termId || unlockReason.trim().length < 5}
                  onClick={async () => {
                    if (!feed.school.termId) return;
                    await headteacherRequestUnlock(
                      feed.school.id,
                      feed.school.termId,
                      unlockReason.trim(),
                    );
                    setUnlockReason('');
                    await onRefresh();
                    onToast('Sent term unlock request to Proprietor / Owner.');
                  }}
                  className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                >
                  Request Owner Unlock
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export const SensitiveAuditOversightView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
}> = ({ feed }) => (
  <div className="space-y-5">
    <div>
      <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
        Sensitive Actions Audit &amp; Access Summary
      </h1>
      <p className="text-sm text-neutral-500">
        Immutable record of mark approvals, report publishing, status decisions &amp; role
        separation summary
      </p>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <section className="lg:col-span-8 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
        <h2 className="text-base font-semibold text-zinc-950">
          Sensitive Audit Trail ({feed.auditLogs.length})
        </h2>
        {feed.auditLogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">No audit events recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-[520px] overflow-y-auto">
            {feed.auditLogs.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-2xl bg-[#F4F5F7] text-xs flex justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-zinc-950">
                    {a.action} · <span className="font-mono text-neutral-500">{a.tableName}</span>
                  </div>
                  <div className="text-neutral-600">
                    By {a.actorName} {a.reason ? `· ${a.reason}` : ''}
                  </div>
                </div>
                <span className="text-neutral-400 shrink-0">{new Date(a.at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="lg:col-span-4 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
        <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-zinc-800" />
          School Access Summary
        </h2>
        <div className="space-y-2">
          {feed.rolesSummary.map((r) => (
            <div
              key={r.roleKey}
              className="p-3 rounded-xl bg-[#F4F5F7] flex items-center justify-between text-xs"
            >
              <span className="font-semibold text-zinc-950">{r.roleName}</span>
              <span className="text-neutral-600 tabular-nums">
                {r.memberCount} user(s) · {r.permissionsCount} keys
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  </div>
);
