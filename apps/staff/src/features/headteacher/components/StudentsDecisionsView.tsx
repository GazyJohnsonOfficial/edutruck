import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, FileText, ShieldAlert, X, XCircle } from 'lucide-react';
import type { HeadteacherWorkspaceFeed } from '@edutrack/api-client';
import {
  headteacherAmendPromotionItem,
  headteacherDecidePromotionBatch,
  headteacherDecideStatusRequest,
  headteacherIssueDecisionLetter,
  headteacherUpsertDisciplineCase,
} from '@edutrack/api-client';
import type { MfaPromptRequest } from '../types/headteacher';

type StudentSubTab = 'roster' | 'promotions' | 'status' | 'discipline' | 'letters' | 'alerts';

export const StudentsDecisionsView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  searchQuery: string;
  onRequireMfa: (req: MfaPromptRequest) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, searchQuery, onRequireMfa, onRefresh, onToast }) => {
  const [subTab, setSubTab] = useState<StudentSubTab>('roster');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [inspectStudent, setInspectStudent] = useState<(typeof feed.students)[number] | null>(null);
  const [letterStudentId, setLetterStudentId] = useState(feed.students[0]?.id ?? '');
  const [letterType, setLetterType] = useState<
    'suspension_notice' | 'warning_letter' | 'commendation_letter' | 'closure_notice'
  >('warning_letter');
  const [letterDetails, setLetterDetails] = useState('');

  // Discipline form state
  const [discStudentId, setDiscStudentId] = useState(feed.students[0]?.id ?? '');
  const [discTitle, setDiscTitle] = useState('');
  const [discCategory, setDiscCategory] = useState('Conduct');
  const [discFacts, setDiscFacts] = useState('');
  const [discSanction, setDiscSanction] = useState('');
  const [discFollowUp, setDiscFollowUp] = useState('');
  const [discSafeguarding, setDiscSafeguarding] = useState(false);

  const q = searchQuery.trim().toLowerCase();
  const filteredStudents = useMemo(
    () =>
      feed.students.filter(
        (s) =>
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q),
      ),
    [feed.students, q],
  );

  const alertStudents = useMemo(
    () =>
      feed.students.filter(
        (s) =>
          s.absences14d >= 3 ||
          s.openCasesCount > 0 ||
          (s.termAverage !== null && s.termAverage < 50),
      ),
    [feed.students],
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
          Student Oversight &amp; Decisions
        </h1>
        <p className="text-sm text-neutral-500">
          Read-only student records (maintained by Administrator), promotion list approval, status
          outcomes &amp; serious discipline cases
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
        {[
          { id: 'roster', label: 'Student View (Read-Only)' },
          {
            id: 'promotions',
            label: `Promotions (${feed.promotionBatches.filter((b) => b.status === 'submitted_to_headteacher').length})`,
          },
          {
            id: 'status',
            label: `Status Decisions (${feed.statusRequests.filter((r) => r.status === 'pending_headteacher').length})`,
          },
          { id: 'discipline', label: `Discipline Cases (${feed.disciplineCases.length})` },
          { id: 'letters', label: `Decision Letters (${feed.generatedLetters.length})` },
          { id: 'alerts', label: `Student Alerts (${alertStudents.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as StudentSubTab)}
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

      {subTab === 'roster' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              <Eye className="w-4 h-4 text-neutral-500" />
              Students Directory (Read-Only View)
            </h2>
            <span className="text-xs text-neutral-500">
              Record creation &amp; edits belong to Administrator
            </span>
          </div>
          {filteredStudents.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No enrolled students found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-500">
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 px-3">Class</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Guardians</th>
                    <th className="py-2 px-3">14d Abs / Late</th>
                    <th className="py-2 px-3">Fee Flag</th>
                    <th className="py-2 pl-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F4F5F7]">
                      <td className="py-2.5 pr-3 font-semibold text-zinc-950">
                        {s.fullName}{' '}
                        <span className="font-mono text-neutral-400 font-normal ml-1">
                          {s.admissionNo}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">{s.className}</td>
                      <td className="py-2.5 px-3 capitalize">{s.status}</td>
                      <td className="py-2.5 px-3 text-neutral-600">{s.guardianNames}</td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {s.absences14d} abs / {s.lates14d} late
                      </td>
                      <td className="py-2.5 px-3">{s.feeCleared ? 'Cleared' : 'Uncleared'}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectStudent(s)}
                          className="px-3 py-1 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {subTab === 'promotions' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
          <h2 className="text-base font-semibold text-zinc-950">
            Year-End Promotion Lists Prepared by Administrator
          </h2>
          {feed.promotionBatches.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No promotion lists submitted by Administrator yet.
            </p>
          ) : (
            <div className="space-y-4">
              {feed.promotionBatches.map((b) => (
                <div key={b.id} className="p-4 rounded-2xl bg-[#F4F5F7] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-zinc-950">
                        {b.title} · {b.sourceClassName}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {b.items.length} student(s) · Status:{' '}
                        <strong className="capitalize">{b.status}</strong>
                      </p>
                    </div>
                    {b.status === 'submitted_to_headteacher' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onRequireMfa({
                              title: `Approve Promotion List: ${b.title}`,
                              permissionKey: 'students.promote.approve',
                              detail: `Authorizes Administrator to apply ${b.items.length} student promotion moves.`,
                              onVerified: async () => {
                                await headteacherDecidePromotionBatch(
                                  feed.school.id,
                                  b.id,
                                  'approved',
                                );
                                await onRefresh();
                                onToast('Promotion list approved for Administrator to apply.');
                              },
                            })
                          }
                          className="px-4 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve List (MFA)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequireMfa({
                              title: `Return Promotion List: ${b.title}`,
                              permissionKey: 'students.promote.approve',
                              detail: 'Returns list to Administrator for revision.',
                              onVerified: async () => {
                                await headteacherDecidePromotionBatch(
                                  feed.school.id,
                                  b.id,
                                  'rejected',
                                  'Returned for review',
                                );
                                await onRefresh();
                                onToast('Promotion list returned to Administrator.');
                              },
                            })
                          }
                          className="px-4 py-1.5 rounded-full bg-white border border-neutral-200 text-xs font-semibold cursor-pointer"
                        >
                          Return to Admin
                        </button>
                      </div>
                    )}
                  </div>
                  {b.items.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-zinc-200/80">
                      {b.items.map((it) => (
                        <div
                          key={it.id}
                          className="p-2.5 rounded-xl bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-zinc-950">{it.studentName}</span>
                            <span className="text-slate-500 ml-2">
                              Avg: {it.termAverage ?? '—'}
                            </span>
                            <span className="text-slate-500 ml-2">→ {it.proposedClassName}</span>
                          </div>
                          {b.status === 'submitted_to_headteacher' ? (
                            <select
                              value={it.disposition}
                              onChange={async (e) => {
                                const disp = e.target.value as
                                  'promote' | 'repeat' | 'graduate' | 'leaver';
                                try {
                                  await headteacherAmendPromotionItem({
                                    schoolId: feed.school.id,
                                    itemId: it.id,
                                    disposition: disp,
                                  });
                                  await onRefresh();
                                  onToast(`Updated ${it.studentName} to ${disp}.`);
                                } catch (err) {
                                  onToast(
                                    err instanceof Error ? err.message : 'Amendment requires MFA',
                                    'error',
                                  );
                                }
                              }}
                              className="px-2.5 py-1 rounded-full bg-[#F4F5F7] border border-slate-200 text-xs font-semibold outline-hidden"
                            >
                              <option value="promote">Promote</option>
                              <option value="repeat">Repeat</option>
                              <option value="graduate">Graduate</option>
                              <option value="leaver">Leaver</option>
                            </select>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F7] font-semibold capitalize">
                              {it.disposition}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'status' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
          <h2 className="text-base font-semibold text-zinc-950">
            Suspension, Withdrawal &amp; Reinstatement Decisions
          </h2>
          {feed.statusRequests.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No status requests prepared by Administrator.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.statusRequests.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl bg-[#F4F5F7] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-sm text-zinc-950">
                      {r.studentName} ({r.className}) →{' '}
                      <span className="uppercase">{r.requestedStatus}</span>
                    </div>
                    <div className="text-neutral-600">
                      Effective: {r.effectiveDate} · Reason: {r.reason}
                    </div>
                  </div>
                  {r.status === 'pending_headteacher' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={decisionNotes[r.id] ?? ''}
                        onChange={(e) =>
                          setDecisionNotes((p) => ({ ...p, [r.id]: e.target.value }))
                        }
                        placeholder="Decision note..."
                        className="px-3 py-1.5 rounded-full bg-white border border-neutral-200 text-xs outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const note =
                            (decisionNotes[r.id] ?? '').trim() || `Approved ${r.requestedStatus}`;
                          onRequireMfa({
                            title: `Approve ${r.requestedStatus}: ${r.studentName}`,
                            permissionKey: 'students.status.decide',
                            detail: note,
                            onVerified: async () => {
                              await headteacherDecideStatusRequest(
                                feed.school.id,
                                r.id,
                                'approved',
                                note,
                              );
                              await onRefresh();
                              onToast(`Approved ${r.requestedStatus} decision.`);
                            },
                          });
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve (MFA)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const note =
                            (decisionNotes[r.id] ?? '').trim() || 'Declined by Headteacher';
                          onRequireMfa({
                            title: `Reject ${r.requestedStatus}: ${r.studentName}`,
                            permissionKey: 'students.status.decide',
                            detail: note,
                            onVerified: async () => {
                              await headteacherDecideStatusRequest(
                                feed.school.id,
                                r.id,
                                'rejected',
                                note,
                              );
                              await onRefresh();
                              onToast('Status request declined.');
                            },
                          });
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white text-amber-600 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-white text-xs font-semibold capitalize">
                      {r.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'discipline' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">Open Serious Discipline Case</h2>
            <select
              value={discStudentId}
              onChange={(e) => setDiscStudentId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {feed.students.length === 0 && <option value="">No students enrolled</option>}
              {feed.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.className})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={discTitle}
              onChange={(e) => setDiscTitle(e.target.value)}
              placeholder="Case title / incident summary..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <select
              value={discCategory}
              onChange={(e) => setDiscCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              <option value="Conduct">Conduct</option>
              <option value="Attendance">Persistent Truancy</option>
              <option value="Academic Integrity">Examination / Academic Integrity</option>
              <option value="Welfare Handoff">Safeguarding / Welfare Escalation</option>
            </select>
            <textarea
              rows={3}
              value={discFacts}
              onChange={(e) => setDiscFacts(e.target.value)}
              placeholder="Recorded facts & witness statements..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <input
              type="text"
              value={discSanction}
              onChange={(e) => setDiscSanction(e.target.value)}
              placeholder="Sanction / outcome..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <input
              type="text"
              value={discFollowUp}
              onChange={(e) => setDiscFollowUp(e.target.value)}
              placeholder="Follow-up action..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={discSafeguarding}
                onChange={(e) => setDiscSafeguarding(e.target.checked)}
                className="accent-black"
              />
              <span>
                Hand off to Child Welfare / Safeguarding role (restricts general visibility)
              </span>
            </label>
            <button
              type="button"
              disabled={!discStudentId || !discTitle.trim() || !discFacts.trim()}
              onClick={async () => {
                try {
                  await headteacherUpsertDisciplineCase({
                    schoolId: feed.school.id,
                    studentId: discStudentId,
                    title: discTitle,
                    category: discCategory,
                    facts: discFacts,
                    sanction: discSanction || undefined,
                    followUp: discFollowUp || undefined,
                    safeguarding: discSafeguarding,
                  });
                  setDiscTitle('');
                  setDiscFacts('');
                  setDiscSanction('');
                  setDiscFollowUp('');
                  await onRefresh();
                  onToast('Discipline case logged permanently (audit preserved).');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to save case', 'error');
                }
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Record Discipline Case
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Recorded Cases ({feed.disciplineCases.length})
            </h2>
            {feed.disciplineCases.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No discipline cases logged.
              </p>
            ) : (
              <div className="space-y-2.5">
                {feed.disciplineCases.map((dc) => (
                  <div key={dc.id} className="p-4 rounded-2xl bg-[#F4F5F7] space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-950">
                        {dc.studentName} · {dc.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white font-semibold capitalize">
                        {dc.safeguardingHandoff ? 'Welfare Handoff' : dc.status}
                      </span>
                    </div>
                    <p className="text-neutral-600">{dc.facts}</p>
                    {dc.sanction && (
                      <p className="text-neutral-700 font-medium">Sanction: {dc.sanction}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'letters' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              <FileText className="w-4 h-4 text-zinc-800" />
              Issue Decision Letter (MFA)
            </h2>
            <select
              value={letterStudentId}
              onChange={(e) => setLetterStudentId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            >
              {feed.students.length === 0 && <option value="">No students enrolled</option>}
              {feed.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.className})
                </option>
              ))}
            </select>
            <select
              value={letterType}
              onChange={(e) => setLetterType(e.target.value as typeof letterType)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
            >
              <option value="warning_letter">Formal Warning Letter</option>
              <option value="suspension_notice">Suspension Decision Notice</option>
              <option value="commendation_letter">Headteacher Commendation</option>
              <option value="closure_notice">Term / School Closure Notice</option>
            </select>
            <textarea
              rows={3}
              value={letterDetails}
              onChange={(e) => setLetterDetails(e.target.value)}
              placeholder="Decision summary, dates, and instructions for Administrator release..."
              className="w-full p-3 rounded-xl bg-[#F4F5F7] outline-hidden"
            />
            <button
              type="button"
              disabled={!letterStudentId || !letterDetails.trim()}
              onClick={() =>
                onRequireMfa({
                  title: `Issue Official Decision Letter (${letterType.replace('_', ' ')})`,
                  permissionKey: 'students.status.decide',
                  detail: letterDetails.trim(),
                  onVerified: async () => {
                    const res = await headteacherIssueDecisionLetter({
                      schoolId: feed.school.id,
                      studentId: letterStudentId,
                      letterType,
                      details: letterDetails.trim(),
                    });
                    setLetterDetails('');
                    await onRefresh();
                    onToast(
                      `Issued decision letter ${res.referenceNo} for Administrator printing.`,
                    );
                  },
                })
              }
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Generate Numbered Letter (MFA)
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Issued Decision Letters ({feed.generatedLetters.length})
            </h2>
            {feed.generatedLetters.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No official letters issued yet.
              </p>
            ) : (
              <div className="space-y-2">
                {feed.generatedLetters.map((gl) => (
                  <div key={gl.id} className="p-3.5 rounded-2xl bg-[#F4F5F7] text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-zinc-950">
                      <span>
                        {gl.referenceNo} · {gl.studentName}
                      </span>
                      <span className="capitalize text-zinc-800">
                        {gl.letterType.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-neutral-600">{gl.bodyPreview}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'alerts' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            Students Requiring Attention ({alertStudents.length})
          </h2>
          {alertStudents.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No repeated absences, falling scores, or open discipline alerts at this time.
            </p>
          ) : (
            <div className="space-y-2">
              {alertStudents.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-2xl bg-[#F4F5F7] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-zinc-950">
                      {s.fullName} ({s.className})
                    </div>
                    <div className="text-neutral-500">
                      14d Absences: {s.absences14d} · Open Cases: {s.openCasesCount} · Avg:{' '}
                      {s.termAverage ?? '—'}
                    </div>
                  </div>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {inspectStudent && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setInspectStudent(null)}
        >
          <div
            role="dialog"
            aria-label="Read-Only Student Profile"
            className="w-full max-w-lg bg-white rounded-[24px] p-6 shadow-2xl border border-slate-200 space-y-4 ht-modal-transition"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-950">{inspectStudent.fullName}</h3>
                <p className="text-xs text-slate-500">
                  {inspectStudent.admissionNo} · {inspectStudent.className} · Status:{' '}
                  {inspectStudent.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectStudent(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Term Average / Position</div>
                <div className="font-bold text-zinc-950 mt-0.5">
                  {inspectStudent.termAverage !== null ? `${inspectStudent.termAverage}%` : '—'}{' '}
                  (Pos: {inspectStudent.classRank ?? '—'})
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Fee Clearance Flag</div>
                <div className="font-bold text-zinc-950 mt-0.5">
                  {inspectStudent.feeCleared ? 'Cleared' : 'Uncleared (Read-Only)'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">14-Day Attendance</div>
                <div className="font-bold text-zinc-950 mt-0.5">
                  {inspectStudent.absences14d} absences · {inspectStudent.lates14d} lates
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Verified Guardians</div>
                <div className="font-semibold text-zinc-950 mt-0.5 truncate">
                  {inspectStudent.guardianNames}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Student &amp; guardian record edits belong strictly to the School Administrator.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
