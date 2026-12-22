import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BellRing,
  CheckCircle2,
  Download,
  LockOpen,
  RotateCcw,
} from 'lucide-react';
import type { HeadteacherWorkspaceFeed, SheetMarkDetailRow } from '@edutrack/api-client';
import {
  headteacherApproveClassMarks,
  headteacherDecideMarkCorrection,
  headteacherProcessResults,
  headteacherReopenMarkSheet,
  headteacherReviewMarkSheet,
  headteacherSendMarksReminder,
  headteacherSheetMarks,
} from '@edutrack/api-client';
import type { MfaPromptRequest } from '../types/headteacher';

type MarksSubTab = 'monitor' | 'approval' | 'reopen' | 'corrections' | 'results' | 'broadsheets';

export const MarksAndResultsView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  searchQuery: string;
  onRequireMfa: (req: MfaPromptRequest) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, searchQuery, onRequireMfa, onRefresh, onToast }) => {
  const [subTab, setSubTab] = useState<MarksSubTab>('monitor');
  const [stateFilter, setStateFilter] = useState<
    'all' | 'submitted' | 'approved' | 'returned' | 'draft'
  >('all');
  const [selectedSheetId, setSelectedSheetId] = useState<string>(feed.marksSheets[0]?.id ?? '');
  const [comment, setComment] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('All');
  const [sheetRows, setSheetRows] = useState<SheetMarkDetailRow[]>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);

  const q = searchQuery.trim().toLowerCase();
  const filteredSheets = useMemo(
    () =>
      feed.marksSheets.filter(
        (s) =>
          (stateFilter === 'all' || s.status === stateFilter) &&
          (!q || s.className.toLowerCase().includes(q) || s.subjectName.toLowerCase().includes(q)),
      ),
    [feed.marksSheets, stateFilter, q],
  );

  const activeSheet =
    feed.marksSheets.find((s) => s.id === selectedSheetId) ?? filteredSheets[0] ?? null;

  useEffect(() => {
    if (!activeSheet || subTab !== 'approval') return;
    let active = true;
    setLoadingSheet(true);
    void headteacherSheetMarks(feed.school.id, activeSheet.id)
      .then((rows) => {
        if (active) setSheetRows(rows);
      })
      .catch(() => {
        if (active) setSheetRows([]);
      })
      .finally(() => {
        if (active) setLoadingSheet(false);
      });
    return () => {
      active = false;
    };
  }, [feed.school.id, activeSheet?.id, subTab]);

  const subjectComparison = useMemo(() => {
    const bySubj = new Map<string, typeof feed.marksSheets>();
    feed.marksSheets.forEach((s) => {
      bySubj.set(s.subjectName, [...(bySubj.get(s.subjectName) ?? []), s]);
    });
    return Array.from(bySubj.entries());
  }, [feed.marksSheets]);

  const rankedStudents = useMemo(
    () =>
      feed.students
        .filter((s) => selectedClassFilter === 'All' || s.classId === selectedClassFilter)
        .filter((s) => s.termAverage !== null || s.status === 'active')
        .sort((a, b) => (a.classRank ?? 9999) - (b.classRank ?? 9999)),
    [feed.students, selectedClassFilter],
  );

  const exportMonitorCsv = () => {
    const rows = [
      [
        'Class',
        'Subject',
        'Status',
        'Version',
        'Teacher',
        'Entered',
        'Missing',
        'Mean',
        'Min',
        'Max',
      ],
      ...filteredSheets.map((s) => [
        s.className,
        s.subjectName,
        s.status,
        String(s.version),
        s.submittedByName ?? '',
        String(s.enteredCount),
        String(s.missingCount),
        s.meanScore !== null ? String(s.meanScore) : '',
        s.minScore !== null ? String(s.minScore) : '',
        s.maxScore !== null ? String(s.maxScore) : '',
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Headteacher_Marks_Monitor.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Marks monitor CSV downloaded.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
            Marks Oversight &amp; Results
          </h1>
          <p className="text-sm text-neutral-500">
            Monitor completion, moderate &amp; approve mark sets, reopen locked sheets, decide
            corrections &amp; rank results
          </p>
        </div>
        <button
          type="button"
          onClick={exportMonitorCsv}
          className="self-start lg:self-auto px-4 py-2 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200/70 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Matrix CSV
        </button>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
        {[
          { id: 'monitor', label: 'Marks Monitor' },
          { id: 'approval', label: 'Approve & Moderate' },
          { id: 'reopen', label: 'Reopen Set' },
          {
            id: 'corrections',
            label: `Corrections (${feed.markCorrections.filter((c) => c.status === 'pending').length})`,
          },
          { id: 'results', label: 'Results Processing' },
          { id: 'broadsheets', label: 'Broadsheets & Positions' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as MarksSubTab)}
            className={`px-4 py-2 rounded-full transition-colors cursor-pointer ${
              subTab === t.id
                ? 'bg-[#18181B] hover:bg-zinc-800 text-white font-semibold'
                : 'bg-white text-zinc-950 hover:text-black'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'monitor' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'submitted', 'returned', 'approved', 'draft'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStateFilter(st)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize cursor-pointer ${
                    stateFilter === st
                      ? 'bg-[#F4F5F7] text-zinc-800 font-semibold'
                      : 'bg-[#F4F5F7] text-neutral-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <span className="text-xs text-neutral-500">
              {filteredSheets.length} class-subject sheet(s)
            </span>
          </div>

          {filteredSheets.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No mark sheets found for the active term. Subject sheets appear once classes &amp;
              subjects are created.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-500">
                    <th className="py-2.5 pr-3">Class &amp; Subject</th>
                    <th className="py-2.5 px-3">Submitted By</th>
                    <th className="py-2.5 px-3">State</th>
                    <th className="py-2.5 px-3">Entered / Missing</th>
                    <th className="py-2.5 px-3">Mean / Spread</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredSheets.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F4F5F7]/60">
                      <td className="py-3 pr-3 font-semibold text-zinc-950">
                        {s.className} · {s.subjectName}
                      </td>
                      <td className="py-3 px-3 text-neutral-600">{s.submittedByName ?? '—'}</td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F7] text-neutral-800 font-semibold capitalize">
                          {s.status} (v{s.version})
                        </span>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        {s.enteredCount} entered ·{' '}
                        <span className={s.missingCount > 0 ? 'text-amber-600 font-semibold' : ''}>
                          {s.missingCount} missing
                        </span>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        {s.meanScore !== null
                          ? `${s.meanScore} (${s.minScore}–${s.maxScore})`
                          : '—'}
                      </td>
                      <td className="py-3 pl-3 text-right space-x-1.5 whitespace-nowrap">
                        {s.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await headteacherSendMarksReminder(feed.school.id, s.id);
                                onToast(`Reminder sent for ${s.className} · ${s.subjectName}.`);
                              } catch (err) {
                                onToast(
                                  err instanceof Error ? err.message : 'Failed to remind',
                                  'error',
                                );
                              }
                            }}
                            className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <BellRing className="w-3 h-3" />
                            Remind
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSheetId(s.id);
                            setSubTab('approval');
                          }}
                          className="px-3 py-1 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Inspect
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

      {subTab === 'approval' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Evidence Left */}
          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-zinc-950">
                Moderation &amp; Mark Sheet Evidence
              </h2>
              <select
                value={activeSheet?.id ?? ''}
                onChange={(e) => setSelectedSheetId(e.target.value)}
                className="px-3 py-1.5 rounded-full bg-[#F4F5F7] text-xs font-medium outline-hidden"
              >
                {feed.marksSheets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.className} · {s.subjectName} ({s.status})
                  </option>
                ))}
              </select>
            </div>

            {!activeSheet ? (
              <p className="py-8 text-sm text-neutral-500 text-center">No mark sheet selected.</p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                    <div className="text-[11px] text-neutral-500">Entered Marks</div>
                    <div className="text-lg font-bold text-zinc-950">
                      {activeSheet.enteredCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                    <div className="text-[11px] text-neutral-500">Missing Students</div>
                    <div className="text-lg font-bold text-amber-600">
                      {activeSheet.missingCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                    <div className="text-[11px] text-neutral-500">Class Mean</div>
                    <div className="text-lg font-bold text-zinc-950">
                      {activeSheet.meanScore ?? '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                    <div className="text-[11px] text-neutral-500">Score Spread</div>
                    <div className="text-lg font-bold text-zinc-950">
                      {activeSheet.minScore !== null
                        ? `${activeSheet.minScore}–${activeSheet.maxScore}`
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Student Score Breakdown &amp; Outliers
                  </h3>
                  {loadingSheet ? (
                    <p className="text-xs text-neutral-400">Loading student marks…</p>
                  ) : sheetRows.length === 0 ? (
                    <p className="text-xs text-neutral-500">
                      No individual scores entered on this sheet yet.
                    </p>
                  ) : (
                    <div className="max-h-56 overflow-y-auto rounded-2xl border border-neutral-100 divide-y divide-neutral-100">
                      {sheetRows.map((r, i) => (
                        <div
                          key={`${r.studentId}-${r.assessmentName}-${i}`}
                          className="px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-semibold text-zinc-950">{r.studentName}</span>
                            <span className="text-neutral-400 ml-1.5">· {r.assessmentName}</span>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {r.status === 'entered' ? `${r.score ?? 0}/${r.maxScore}` : r.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Cross-Class Subject Moderation Spread
                  </h3>
                  {subjectComparison
                    .filter(([subj]) => subj === activeSheet.subjectName)
                    .map(([subj, list]) => (
                      <div key={subj} className="space-y-1.5">
                        {list.map((row) => (
                          <div
                            key={row.id}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F5F7] text-xs"
                          >
                            <span className="font-medium text-zinc-950">{row.className}</span>
                            <span className="text-neutral-600 tabular-nums">
                              Mean: <strong>{row.meanScore ?? '—'}</strong> · Range:{' '}
                              {row.minScore ?? '—'}–{row.maxScore ?? '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </section>

          {/* Actions Right */}
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
            <h2 className="text-base font-semibold text-zinc-950">Headteacher Decision</h2>
            {!activeSheet ? (
              <p className="text-sm text-neutral-500">Select a submitted sheet to decide.</p>
            ) : (
              <>
                {activeSheet.isOwnEntry && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Separation of duties rule: You entered or submitted marks on this set. Another
                      approver or the Owner must approve it.
                    </span>
                  </div>
                )}

                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Approval note or required return comment..."
                  className="w-full p-3 rounded-2xl bg-[#F4F5F7] border border-neutral-200 text-xs outline-hidden"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={activeSheet.isOwnEntry}
                    onClick={() =>
                      onRequireMfa({
                        title: `Approve Marks: ${activeSheet.className} · ${activeSheet.subjectName}`,
                        permissionKey: 'marks.approve',
                        detail: `Approves version ${activeSheet.version} for official ranking & report cards.`,
                        onVerified: async () => {
                          await headteacherReviewMarkSheet(
                            feed.school.id,
                            activeSheet.id,
                            'approved',
                            comment || undefined,
                          );
                          setComment('');
                          await onRefresh();
                          onToast('Mark sheet approved.');
                        },
                      })
                    }
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#18181B] hover:bg-zinc-800 hover:bg-[#1E293B] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve (MFA)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (comment.trim().length < 3) {
                        onToast('Provide a return comment (min 3 characters).', 'error');
                        return;
                      }
                      onRequireMfa({
                        title: `Return Marks: ${activeSheet.className} · ${activeSheet.subjectName}`,
                        permissionKey: 'marks.approve',
                        detail:
                          'Returns the sheet to the subject teacher with your review comment.',
                        onVerified: async () => {
                          await headteacherReviewMarkSheet(
                            feed.school.id,
                            activeSheet.id,
                            'returned',
                            comment,
                          );
                          setComment('');
                          await onRefresh();
                          onToast('Returned mark sheet to teacher.');
                        },
                      });
                    }}
                    className="flex-1 py-2.5 px-4 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Return with Comment
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onRequireMfa({
                      title: `Approve Whole Class Marks (${activeSheet.className})`,
                      permissionKey: 'marks.approve',
                      detail: `Approves all submitted mark sheets for ${activeSheet.className} where you are not the entrant.`,
                      onVerified: async () => {
                        const res = await headteacherApproveClassMarks(
                          feed.school.id,
                          activeSheet.classId,
                          comment || undefined,
                        );
                        await onRefresh();
                        onToast(
                          `Approved ${res.approvedCount} mark sheet(s) for ${activeSheet.className}.`,
                        );
                      },
                    })
                  }
                  className="w-full py-2 px-4 rounded-full bg-zinc-800 hover:bg-zinc-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Approve Whole Class ({activeSheet.className}) · MFA
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {subTab === 'reopen' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
          <h2 className="text-base font-semibold text-zinc-950">
            Reopen Submitted or Approved Mark Set
          </h2>
          <p className="text-xs text-neutral-500">
            Unlocking keeps previous versions and notifies the assigned teacher. A reason and MFA
            check are mandatory.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={activeSheet?.id ?? ''}
              onChange={(e) => setSelectedSheetId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {feed.marksSheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.className} · {s.subjectName} ({s.status})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Required reason for reopening..."
              className="px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
          </div>
          <button
            type="button"
            disabled={!activeSheet}
            onClick={() => {
              if (!activeSheet || reopenReason.trim().length < 5) {
                onToast('Provide a reopen reason of at least 5 characters.', 'error');
                return;
              }
              onRequireMfa({
                title: `Reopen ${activeSheet.className} · ${activeSheet.subjectName}`,
                permissionKey: 'marks.reopen',
                detail: reopenReason.trim(),
                onVerified: async () => {
                  await headteacherReopenMarkSheet(
                    feed.school.id,
                    activeSheet.id,
                    reopenReason.trim(),
                  );
                  setReopenReason('');
                  await onRefresh();
                  onToast('Mark set reopened as draft.');
                },
              });
            }}
            className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <LockOpen className="w-3.5 h-3.5" />
            Reopen Set (MFA)
          </button>
        </section>
      )}

      {subTab === 'corrections' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">
            Post-Approval Mark Correction Requests
          </h2>
          {feed.markCorrections.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No post-approval mark correction requests.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.markCorrections.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-[#F4F5F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-zinc-950">
                      {c.studentName} · {c.className} · {c.subjectName} ({c.assessmentName})
                    </div>
                    <div className="text-neutral-600">
                      Change: <strong>{c.oldScore ?? c.oldStatus}</strong> →{' '}
                      <strong>{c.newScore ?? c.newStatus}</strong> · Requested by{' '}
                      {c.requestedByName}
                    </div>
                    <div className="text-neutral-500">Reason: {c.reason}</div>
                  </div>
                  {c.status === 'pending' ? (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onRequireMfa({
                            title: `Approve Mark Correction (${c.studentName})`,
                            permissionKey: 'corrections.approve',
                            detail: `Updates mark to ${c.newScore ?? c.newStatus} and flags affected report cards for reissue.`,
                            onVerified: async () => {
                              await headteacherDecideMarkCorrection(
                                feed.school.id,
                                c.id,
                                'approved',
                              );
                              await onRefresh();
                              onToast('Mark correction approved & cards flagged out of date.');
                            },
                          })
                        }
                        className="px-4 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve (MFA)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequireMfa({
                            title: `Reject Mark Correction (${c.studentName})`,
                            permissionKey: 'corrections.approve',
                            detail: 'Rejects requested post-approval change.',
                            onVerified: async () => {
                              await headteacherDecideMarkCorrection(
                                feed.school.id,
                                c.id,
                                'rejected',
                              );
                              await onRefresh();
                              onToast('Mark correction rejected.');
                            },
                          })
                        }
                        className="px-4 py-1.5 rounded-full bg-white text-amber-600 border border-amber-200 text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-white text-xs font-semibold capitalize">
                      {c.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'results' && (
        <section className="bg-white rounded-[24px] p-6 border border-zinc-200/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-950">
                Process Term Results &amp; Competition Ranking
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Computes truncated 2-decimal averages and skips tied positions (1, 2, 2, 4) strictly
                from approved sheets.
              </p>
            </div>
            <button
              type="button"
              disabled={!feed.school.termId}
              onClick={() => {
                if (!feed.school.termId) return;
                onRequireMfa({
                  title: `Process Term Results (${feed.school.currentTerm ?? 'Active Term'})`,
                  permissionKey: 'results.process',
                  detail:
                    'Calculates student term averages and competition rankings across approved sheets.',
                  onVerified: async () => {
                    const res = await headteacherProcessResults(
                      feed.school.id,
                      feed.school.termId!,
                    );
                    await onRefresh();
                    onToast(`Processed & ranked ${res.processedCount} student result(s).`);
                  },
                });
              }}
              className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Award className="w-4 h-4" />
              Run Results Processing (MFA)
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-[#F4F5F7]">
              <div className="text-xs text-neutral-500">Processed Students</div>
              <div className="text-2xl font-bold text-zinc-950">
                {feed.resultsSummary.processedCount}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#F4F5F7]">
              <div className="text-xs text-neutral-500">School Mean Average</div>
              <div className="text-2xl font-bold text-zinc-950">
                {feed.resultsSummary.schoolAverage !== null
                  ? `${feed.resultsSummary.schoolAverage}%`
                  : '—'}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#F4F5F7]">
              <div className="text-xs text-neutral-500">Pass Rate</div>
              <div className="text-2xl font-bold text-zinc-800">
                {feed.resultsSummary.passRate !== null ? `${feed.resultsSummary.passRate}%` : '—'}
              </div>
            </div>
          </div>
        </section>
      )}

      {subTab === 'broadsheets' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Class &amp; School Broadsheet Summary
            </h2>
            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="px-3.5 py-2 rounded-full bg-[#F4F5F7] text-xs font-medium outline-hidden"
            >
              <option value="All">All Classes</option>
              {feed.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {rankedStudents.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No ranked student results available yet. Approve mark sheets and run Results
              Processing first.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-500">
                    <th className="py-2 pr-3">Pos</th>
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Admission No</th>
                    <th className="py-2 px-3">Class</th>
                    <th className="py-2 px-3">Average</th>
                    <th className="py-2 pl-3">Fee Cleared</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {rankedStudents.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-semibold">{s.classRank ?? '—'}</td>
                      <td className="py-2.5 px-3 font-medium text-zinc-950">{s.fullName}</td>
                      <td className="py-2.5 px-3 font-mono text-neutral-500">{s.admissionNo}</td>
                      <td className="py-2.5 px-3">{s.className}</td>
                      <td className="py-2.5 px-3 tabular-nums font-semibold">
                        {s.termAverage !== null ? `${s.termAverage}%` : 'Incomplete'}
                      </td>
                      <td className="py-2.5 pl-3">{s.feeCleared ? 'Cleared' : 'Pending'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
