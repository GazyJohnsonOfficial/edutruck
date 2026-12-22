import React from 'react';
import { FileSpreadsheet, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import type { AssessmentDef, ClassAssignment, MarksSet } from '../types/teacher';
import { EmptyStateCard } from './StateFeedback';

export const AssessmentView: React.FC<{
  assignment: ClassAssignment | null;
  assessments: AssessmentDef[];
  marksSet: MarksSet | null;
  onOpenGrid: () => void;
}> = ({ assignment, assessments, marksSet, onOpenGrid }) => {
  return (
    <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-neutral-950">
            Assessment Structure
            {assignment ? ` · ${assignment.className} · ${assignment.subjectName}` : ''}
          </h2>
          <p className="text-[12.5px] text-neutral-500 mt-0.5">
            Read-only configuration defined by your School Administration (sheet status:{' '}
            <strong className="capitalize">{marksSet?.status ?? 'draft'}</strong>).
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenGrid}
          disabled={!assignment}
          className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <span>Open Marks Grid</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {assessments.length === 0 ? (
        <EmptyStateCard
          icon={<FileSpreadsheet className="w-5 h-5" />}
          title="No assessments configured"
          description="Assessments and score weights for this class and subject have not been configured yet."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {assessments.map((a) => (
            <div key={a.id} className="p-5 rounded-2xl border border-neutral-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-[#f5f6f7] text-[11px] font-semibold text-neutral-700">
                  {a.typeName}
                </span>
                <span
                  className={`text-[11px] font-semibold capitalize ${
                    a.status === 'overdue' ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {a.status}
                </span>
              </div>
              <div className="text-[15px] font-semibold text-neutral-950">{a.name}</div>
              <div className="text-[12.5px] text-neutral-600 tabular-nums">
                Max Score: <strong>{a.maxScore}</strong> · Weight: <strong>{a.weightPct}%</strong>
              </div>
              <div className="text-[11.5px] text-neutral-400">
                {a.dueDate ? `Deadline: ${a.dueDate}` : 'No deadline set'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const MySubmissionsView: React.FC<{
  marksSets: MarksSet[];
  assignments: ClassAssignment[];
  onOpenGridForSet: (asg: ClassAssignment) => void;
  onOpenReturned: () => void;
  onOpenCorrections: () => void;
}> = ({ marksSets, assignments, onOpenGridForSet, onOpenReturned, onOpenCorrections }) => {
  return (
    <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-neutral-950">My Marks Submissions</h2>
          <p className="text-[12.5px] text-neutral-500 mt-0.5">
            Track live review state across all assigned classes and subjects.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenReturned}
            className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium cursor-pointer"
          >
            Returned Sets
          </button>
          <button
            type="button"
            onClick={onOpenCorrections}
            className="px-3.5 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium cursor-pointer"
          >
            Correction Requests
          </button>
        </div>
      </div>

      {marksSets.length === 0 ? (
        <EmptyStateCard
          icon={<Clock className="w-5 h-5" />}
          title="No mark sheets created yet"
          description="Open the Marks Grid for an assigned subject to begin entering scores."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="text-neutral-400 text-[12px] border-b border-neutral-100">
                <th className="py-2.5 pr-3">Class &amp; Subject</th>
                <th className="py-2.5 pr-3">Cells Entered</th>
                <th className="py-2.5 pr-3">Class Review</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {marksSets.map((ms) => {
                const asg = assignments.find((a) => a.classSubjectId === ms.classSubjectId);
                return (
                  <tr key={ms.id} className="hover:bg-neutral-50/70">
                    <td className="py-3 pr-3 font-semibold text-neutral-950">
                      {ms.className} · {ms.subjectName}
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-neutral-600">
                      {ms.enteredCount}/{ms.totalExpected}
                    </td>
                    <td className="py-3 pr-3 text-[12px] text-neutral-500">
                      {ms.classReviewedAt ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                          ms.status === 'approved'
                            ? 'bg-[#22a028] text-white'
                            : ms.status === 'returned'
                              ? 'bg-rose-600 text-white'
                              : ms.status === 'submitted'
                                ? 'bg-neutral-900 text-white'
                                : 'bg-amber-500 text-white'
                        }`}
                      >
                        {ms.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      {asg && (
                        <button
                          type="button"
                          onClick={() => onOpenGridForSet(asg)}
                          className="text-[12px] font-semibold text-neutral-900 hover:underline cursor-pointer"
                        >
                          Open Grid →
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
