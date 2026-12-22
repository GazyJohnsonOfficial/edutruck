import React from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import type { ReportRemarkEntry, SubjectCompleteness } from '../types/teacher';
import { EmptyStateCard } from './StateFeedback';

export const ClassOverviewView: React.FC<{
  classNameLabel: string;
  subjects: SubjectCompleteness[];
  students: ReportRemarkEntry[];
}> = ({ classNameLabel, subjects, students }) => {
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <div>
          <h2 className="text-[17px] font-semibold text-neutral-950">
            {classNameLabel} · Subject Marks Completeness
          </h2>
          <p className="text-[12.5px] text-neutral-500 mt-0.5">
            Track submission and approval progress across all subjects taught in your form class.
          </p>
        </div>

        {subjects.length === 0 ? (
          <EmptyStateCard
            icon={<Award className="w-5 h-5" />}
            title="No subjects assigned to this class"
            description="Subjects assigned to this class by Administration will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {subjects.map((sub) => (
              <div
                key={sub.classSubjectId}
                className="p-4 rounded-2xl border border-neutral-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-[14px] text-neutral-950 truncate">
                    {sub.subjectName}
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
                    {sub.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-[12px] text-neutral-500">
                  Instructor: {sub.teacherName || 'Unassigned'}
                </div>
                {sub.classReviewedAt && (
                  <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Class reviewed</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[16px] font-semibold text-neutral-950">
          Student Terminal Averages &amp; Standing ({students.length})
        </h2>

        {students.length === 0 ? (
          <EmptyStateCard
            icon={<Award className="w-5 h-5" />}
            title="No students enrolled"
            description="Student term averages and class rankings appear here once marks are computed."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="text-neutral-400 text-[12px] border-b border-neutral-100">
                  <th className="py-2.5 pr-3">Adm #</th>
                  <th className="py-2.5 pr-3">Student</th>
                  <th className="py-2.5 pr-3 text-center">Subjects Counted</th>
                  <th className="py-2.5 pr-3 text-right">Term Avg (2 dp)</th>
                  <th className="py-2.5 text-center">Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {students.map((st) => (
                  <tr key={st.studentId} className="hover:bg-neutral-50/70">
                    <td className="py-2.5 pr-3 font-mono text-[12px] text-neutral-500">
                      {st.admissionNo ?? '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-neutral-950">
                      {st.fullName ?? st.studentId}
                    </td>
                    <td className="py-2.5 pr-3 text-center tabular-nums">
                      {st.subjectsCounted ?? 0}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                      {st.termAverageDisplay ? `${st.termAverageDisplay}%` : 'Pending'}
                    </td>
                    <td className="py-2.5 text-center tabular-nums font-semibold">
                      {st.classRank ? `#${st.classRank}` : 'Withheld'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
