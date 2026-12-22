import React, { useMemo, useState } from 'react';
import { AlertCircle, Eye, FileCheck2, Lock, Printer, RotateCcw, Save, X } from 'lucide-react';
import type { HeadteacherWorkspaceFeed } from '@edutrack/api-client';
import {
  headteacherPublishReportCards,
  headteacherSaveReportRemark,
  headteacherWithdrawReportCard,
} from '@edutrack/api-client';
import type { MfaPromptRequest } from '../types/headteacher';

export const ReportCardsView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onRequireMfa: (req: MfaPromptRequest) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRequireMfa, onRefresh, onToast }) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('All');
  const [remarksDraft, setRemarksDraft] = useState<Record<string, string>>({});
  const [withdrawReason, setWithdrawReason] = useState<Record<string, string>>({});
  const [feeHoldOverride, setFeeHoldOverride] = useState<Record<string, string>>({});
  const [previewCard, setPreviewCard] = useState<(typeof feed.reportCards)[number] | null>(null);

  const filteredCards = useMemo(
    () =>
      feed.reportCards.filter((c) => selectedClassId === 'All' || c.classId === selectedClassId),
    [feed.reportCards, selectedClassId],
  );

  const unapprovedSheets = feed.marksSheets.filter((s) => s.status !== 'approved');
  const blockers = useMemo(() => {
    const out: Array<{ student: string; className: string; reason: string }> = [];
    filteredCards.forEach((c) => {
      if (!c.headteacherRemark && !(remarksDraft[c.studentId] ?? '').trim()) {
        out.push({
          student: c.studentName,
          className: c.className,
          reason: 'Headteacher remark missing',
        });
      }
      if (feed.school.academicPolicy.feeHoldForReportCards && !c.feeCleared) {
        out.push({
          student: c.studentName,
          className: c.className,
          reason: 'Held by school fee clearance policy',
        });
      }
    });
    return out;
  }, [filteredCards, remarksDraft, feed.school.academicPolicy.feeHoldForReportCards]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
            Report Cards Review &amp; Publishing
          </h1>
          <p className="text-sm text-neutral-500">
            Add Headteacher remarks, resolve blockers, publish batches (MFA), withdraw faulty cards,
            or authorise Administrator print batches
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3.5 py-2 rounded-full bg-white border border-neutral-200 text-xs font-medium outline-hidden"
          >
            <option value="All">All Classes</option>
            {feed.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={
              !feed.school.termId || unapprovedSheets.length > 0 || filteredCards.length === 0
            }
            onClick={() => {
              if (!feed.school.termId) return;
              onRequireMfa({
                title: `Publish Report Cards (${selectedClassId === 'All' ? 'Whole School' : 'Selected Class'})`,
                permissionKey: 'reportcards.publish',
                detail: `Publishes ${filteredCards.length} report card(s) to verified parent portals.`,
                onVerified: async () => {
                  const res = await headteacherPublishReportCards(
                    feed.school.id,
                    feed.school.termId!,
                    selectedClassId === 'All' ? undefined : selectedClassId,
                  );
                  await onRefresh();
                  onToast(`Published ${res.publishedCount} report card(s).`);
                },
              });
            }}
            className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 hover:bg-[#1E293B] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Publish Cards (MFA)
          </button>
        </div>
      </div>

      {/* Blockers Summary */}
      {(unapprovedSheets.length > 0 || blockers.length > 0) && (
        <section className="bg-amber-50/80 border border-amber-200 rounded-[22px] p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 text-sm font-semibold">
            <AlertCircle className="w-4 h-4" />
            <span>
              Publishing Blockers ({unapprovedSheets.length} unapproved sheet(s), {blockers.length}{' '}
              student check(s))
            </span>
          </div>
          {unapprovedSheets.length > 0 && (
            <p className="text-xs text-amber-800">
              Pending mark sheets:{' '}
              {unapprovedSheets
                .slice(0, 4)
                .map((s) => `${s.className} ${s.subjectName}`)
                .join(', ')}
              {unapprovedSheets.length > 4 ? ` +${unapprovedSheets.length - 4} more` : ''}
            </p>
          )}
        </section>
      )}

      {/* Cards & Remarks Table */}
      <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-950">
            Student Report Cards ({filteredCards.length})
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
            <span>
              Parent App Provisioned:{' '}
              <strong className="text-zinc-950">
                {filteredCards.filter((c) => c.guardianProvisioned).length}/{filteredCards.length}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Printer className="w-3.5 h-3.5" />
              Admin print batches unlock automatically on Published
            </span>
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-500">
            No enrolled students found in the active term yet.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredCards.map((c) => {
              const currentRemark = remarksDraft[c.studentId] ?? c.headteacherRemark;
              return (
                <div key={c.studentId} className="p-4 rounded-2xl bg-[#F4F5F7] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-sm text-zinc-950">{c.studentName}</span>
                      <span className="ml-2 text-xs font-mono text-neutral-500">
                        {c.admissionNo}
                      </span>
                      <span className="ml-2 text-xs text-neutral-600">· {c.className}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-white font-medium">
                        Avg: {c.termAverage !== null ? `${c.termAverage}%` : '—'} · Pos:{' '}
                        {c.classRank ?? '—'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold capitalize ${
                          c.status === 'published'
                            ? 'bg-[#F4F5F7] text-zinc-800'
                            : c.status === 'withdrawn'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-white text-zinc-950'
                        }`}
                      >
                        {c.status ?? 'Not Generated'}
                        {c.version ? ` v${c.version}` : ''}
                      </span>
                      {c.outOfDate && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                          Reissue Needed
                        </span>
                      )}
                      {!c.feeCleared && feed.school.academicPolicy.feeHoldForReportCards && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Fee Hold
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-neutral-600">
                    Class Teacher Remark: <em>{c.classTeacherRemark || 'Not entered yet'}</em>
                  </p>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={currentRemark}
                      onChange={(e) =>
                        setRemarksDraft((p) => ({ ...p, [c.studentId]: e.target.value }))
                      }
                      placeholder="Headteacher's remark for this student..."
                      className="lg:col-span-5 px-3.5 py-2 rounded-xl bg-white border border-neutral-200 text-xs outline-hidden"
                    />
                    {feed.remarkTemplates.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            setRemarksDraft((p) => ({ ...p, [c.studentId]: e.target.value }));
                          }
                        }}
                        className="lg:col-span-2 px-2.5 py-2 rounded-xl bg-white border border-neutral-200 text-xs outline-hidden"
                      >
                        <option value="">Insert template...</option>
                        {feed.remarkTemplates.map((rt) => (
                          <option key={rt.id} value={rt.templateText}>
                            {rt.gradeLabel}: {rt.templateText.slice(0, 28)}
                          </option>
                        ))}
                      </select>
                    )}
                    {!c.feeCleared && (
                      <input
                        type="text"
                        value={feeHoldOverride[c.studentId] ?? ''}
                        onChange={(e) =>
                          setFeeHoldOverride((p) => ({ ...p, [c.studentId]: e.target.value }))
                        }
                        placeholder="Optional fee-hold release reason..."
                        className="lg:col-span-2 px-3.5 py-2 rounded-xl bg-white border border-neutral-200 text-xs outline-hidden"
                      />
                    )}
                    <div className="lg:col-span-3 flex flex-wrap items-center gap-1.5 justify-end">
                      <button
                        type="button"
                        onClick={() => setPreviewCard(c)}
                        className="px-3 py-2 rounded-full bg-white border border-neutral-200 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={!feed.school.termId}
                        onClick={async () => {
                          if (!feed.school.termId) return;
                          try {
                            await headteacherSaveReportRemark(
                              feed.school.id,
                              c.studentId,
                              feed.school.termId,
                              currentRemark,
                              feeHoldOverride[c.studentId],
                            );
                            await onRefresh();
                            onToast(`Saved Headteacher remark for ${c.studentName}.`);
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : 'Save failed', 'error');
                          }
                        }}
                        className="px-3.5 py-2 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Remark
                      </button>

                      {c.id && c.status === 'published' && (
                        <>
                          <input
                            type="text"
                            value={withdrawReason[c.studentId] ?? ''}
                            onChange={(e) =>
                              setWithdrawReason((p) => ({ ...p, [c.studentId]: e.target.value }))
                            }
                            placeholder="Withdrawal reason..."
                            className="px-3 py-1.5 rounded-full bg-white border border-amber-200 text-xs outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const reason = (withdrawReason[c.studentId] ?? '').trim();
                              if (reason.length < 5) {
                                onToast('Enter a withdrawal reason (min 5 characters).', 'error');
                                return;
                              }
                              onRequireMfa({
                                title: `Withdraw Published Report Card: ${c.studentName}`,
                                permissionKey: 'reportcards.withdraw',
                                detail: `Marks version v${c.version ?? 1} withdrawn (${reason}) and preserves history.`,
                                onVerified: async () => {
                                  await headteacherWithdrawReportCard(
                                    feed.school.id,
                                    c.id!,
                                    reason,
                                  );
                                  await onRefresh();
                                  onToast(`Withdrew report card for ${c.studentName}.`);
                                },
                              });
                            }}
                            className="px-3 py-2 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Withdraw
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {previewCard && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPreviewCard(null)}
        >
          <div
            role="dialog"
            aria-label="Report Card Preview"
            className="w-full max-w-lg bg-white rounded-[24px] p-6 shadow-2xl border border-slate-200 space-y-4 ht-modal-transition"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-800">
                  {feed.school.name}
                </p>
                <h3 className="text-lg font-bold text-zinc-950">{previewCard.studentName}</h3>
                <p className="text-xs text-slate-500">
                  {previewCard.className} · {previewCard.admissionNo} · Ref:{' '}
                  {previewCard.referenceCode ?? 'Draft'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Term Average</div>
                <div className="text-lg font-bold text-zinc-950">
                  {previewCard.termAverage !== null
                    ? `${previewCard.termAverage}%`
                    : 'Pending Results'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#F4F5F7]">
                <div className="text-slate-500">Class Position</div>
                <div className="text-lg font-bold text-zinc-950">
                  {feed.school.academicPolicy.showPositionToParents
                    ? (previewCard.classRank ?? '—')
                    : 'Hidden by Policy'}
                </div>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F4F5F7] text-xs space-y-1.5">
              <div>
                <strong>Class Teacher Remark:</strong> {previewCard.classTeacherRemark || '—'}
              </div>
              <div>
                <strong>Headteacher Remark:</strong>{' '}
                {remarksDraft[previewCard.studentId] ?? (previewCard.headteacherRemark || '—')}
              </div>
              {feed.school.academicPolicy.reportCardCoverNote && (
                <div>
                  <strong>Cover Note:</strong> {feed.school.academicPolicy.reportCardCoverNote}
                </div>
              )}
              {feed.school.nextTermBeginsOn && (
                <div>
                  <strong>Next Term Begins:</strong> {feed.school.nextTermBeginsOn}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
