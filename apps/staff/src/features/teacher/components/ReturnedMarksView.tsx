import React, { useState } from 'react';
import { RotateCcw, Send, CheckCircle2 } from 'lucide-react';
import type { ClassAssignment, MarksSet } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

export const ReturnedMarksView: React.FC<{
  returnedSets: MarksSet[];
  assignments: ClassAssignment[];
  onOpenGrid: (asg: ClassAssignment) => void;
  onResubmit: (sheetId: string) => Promise<void> | void;
}> = ({ returnedSets, assignments, onOpenGrid, onResubmit }) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  return (
    <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
      <div>
        <h2 className="text-[17px] font-semibold text-neutral-950">Returned Mark Sheets</h2>
        <p className="text-[12.5px] text-neutral-500 mt-0.5">
          Review comments from your Class Teacher or Headmaster, edit the highlighted marks in the
          grid, and resubmit.
        </p>
      </div>

      {errorMsg && (
        <InlineAlertBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {returnedSets.length === 0 ? (
        <EmptyStateCard
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
          title="No returned mark sheets"
          description="None of your submitted mark sheets require revision right now."
        />
      ) : (
        <div className="space-y-4">
          {returnedSets.map((sheet) => {
            const asg = assignments.find((a) => a.classSubjectId === sheet.classSubjectId);
            return (
              <div
                key={sheet.id}
                className="p-5 rounded-2xl border border-rose-200 bg-rose-50/40 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-semibold text-neutral-950">
                      {sheet.className} · {sheet.subjectName}
                    </div>
                    <div className="text-[12px] text-neutral-500 mt-0.5">
                      {sheet.reviewedAt
                        ? `Returned on ${new Date(sheet.reviewedAt).toLocaleString()}`
                        : 'Returned for revision'}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-semibold">
                    Returned
                  </span>
                </div>

                {sheet.reviewComment && (
                  <InlineAlertBanner
                    tone="warning"
                    title="Reviewer comment"
                    message={sheet.reviewComment}
                  />
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {asg && (
                    <button
                      type="button"
                      onClick={() => onOpenGrid(asg)}
                      className="px-4 py-2 rounded-full bg-white border border-neutral-200 hover:border-black text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Open {sheet.className} Marks Grid</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === sheet.id}
                    onClick={async () => {
                      setBusyId(sheet.id);
                      setErrorMsg(null);
                      try {
                        await onResubmit(sheet.id);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Unable to resubmit mark sheet.',
                        );
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{busyId === sheet.id ? 'Resubmitting…' : 'Resubmit for Review'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
