import React, { useState } from 'react';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import type { SubjectCompleteness } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

export const ClassReviewView: React.FC<{
  classNameLabel: string;
  currentUserId: string | null;
  subjects: SubjectCompleteness[];
  onReviewSheet: (
    sheetId: string,
    decision: 'reviewed' | 'returned',
    comment: string,
  ) => Promise<void>;
}> = ({ classNameLabel, currentUserId, subjects, onReviewSheet }) => {
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAction = async (sheetId: string, decision: 'reviewed' | 'returned') => {
    setError(null);
    const comment = (comments[sheetId] ?? '').trim();
    if (decision === 'returned' && comment.length < 3) {
      setError('Please enter a note explaining what needs revision before returning marks.');
      return;
    }
    setBusyId(sheetId);
    try {
      await onReviewSheet(sheetId, decision, comment);
      setComments((p) => ({ ...p, [sheetId]: '' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review decision.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
      <div>
        <h2 className="text-[17px] font-semibold text-neutral-950">
          {classNameLabel} · Pre-Approval Subject Marks Review
        </h2>
        <p className="text-[12.5px] text-neutral-500 mt-0.5 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>
            Separation of duties: you can review or return submitted sheets from other teachers in
            your class, but never sheets you submitted yourself.
          </span>
        </p>
      </div>

      {error && <InlineAlertBanner tone="error" message={error} />}

      {subjects.length === 0 ? (
        <EmptyStateCard
          icon={<CheckCircle2 className="w-5 h-5" />}
          title="No subjects to review"
          description="Submitted mark sheets from subject teachers in this form class will appear here for pre-approval checks."
        />
      ) : (
        <div className="space-y-3.5">
          {subjects.map((sub) => {
            const isOwnSubmission = sub.submittedBy && sub.submittedBy === currentUserId;
            const canDecide =
              Boolean(sub.sheetId) && sub.status === 'submitted' && !isOwnSubmission;

            return (
              <div
                key={sub.classSubjectId}
                className="p-4 rounded-2xl border border-neutral-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[14.5px] text-neutral-950">
                      {sub.subjectName} ({sub.subjectCode})
                    </div>
                    <div className="text-[12px] text-neutral-500">
                      Instructor: {sub.teacherName || 'Unassigned'}
                      {isOwnSubmission ? ' · Your own submission (blocked from self-review)' : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                      sub.status === 'approved'
                        ? 'bg-[#22a028] text-white'
                        : sub.status === 'returned'
                          ? 'bg-rose-600 text-white'
                          : sub.status === 'submitted'
                            ? 'bg-neutral-900 text-white'
                            : 'bg-amber-500 text-white'
                    }`}
                  >
                    {sub.classReviewedAt && sub.status === 'submitted'
                      ? 'Class Reviewed'
                      : sub.status.replace('_', ' ')}
                  </span>
                </div>

                {canDecide && sub.sheetId && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={comments[sub.sheetId] ?? ''}
                      onChange={(e) =>
                        setComments((p) => ({ ...p, [sub.sheetId!]: e.target.value }))
                      }
                      placeholder="Review comment (required if returning marks)..."
                      className="flex-1 px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] outline-hidden"
                    />
                    <button
                      type="button"
                      disabled={busyId === sub.sheetId}
                      onClick={() => void handleAction(sub.sheetId!, 'returned')}
                      className="px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Return</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sub.sheetId}
                      onClick={() => void handleAction(sub.sheetId!, 'reviewed')}
                      className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verify &amp; Forward</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
