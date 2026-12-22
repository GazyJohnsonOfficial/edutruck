import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { teacherReportCardPreview } from '@edutrack/api-client';
import { Printer, X, School, AlertTriangle } from 'lucide-react';
import type { Student, TeacherProfile } from '../types/teacher';
import { useActiveSchool } from '../../../lib/active-school';
import { InlineAlertBanner } from './StateFeedback';
import { formatAppError } from '../utils/portalLogic';

interface ReportCardPreviewModalProps {
  student: Student;
  teacher: TeacherProfile;
  termId: string | null;
  onClose: () => void;
}

export const ReportCardPreviewModal: React.FC<ReportCardPreviewModalProps> = ({
  student,
  teacher,
  termId,
  onClose,
}) => {
  const schoolId = useActiveSchool((s) => s.schoolId);

  const previewQuery = useQuery({
    queryKey: ['teacher', 'report-card-preview', schoolId, student.classId, termId, student.id],
    queryFn: () => teacherReportCardPreview(schoolId!, student.classId, termId, student.id),
    enabled: !!schoolId && !!student.classId && !!student.id,
    staleTime: 15_000,
    retry: false,
  });

  const payload = (previewQuery.data ?? {}) as {
    cards?: Array<{
      studentId: string;
      admissionNo: string;
      fullName: string;
      className: string;
      termName: string | null;
      nextTermBeginsOn: string | null;
      averageDisplay: string | null;
      classRank: number | null;
      rankingReleased: boolean;
      reportStatus: string;
      referenceCode: string | null;
      attendance?: { present: number; late: number; absent: number; excused: number };
      remarks?: {
        classTeacherRemark: string | null;
        conductRating: string | null;
        attitudeRating: string | null;
        interestNote: string | null;
        promotionRecommendation: string | null;
      };
      subjects?: Array<{
        subjectName: string;
        finalScoreDisplay: string | null;
        grade: string | null;
        subjectRank: number | null;
        subjectRemark: string | null;
      }>;
      blockers?: string[] | null;
    }>;
  };

  const card = payload.cards?.[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 md:p-8 shadow-2xl border border-slate-200 my-auto max-h-[92vh] overflow-y-auto space-y-5 teacher-modal-transition">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 print:hidden sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 text-xs font-bold bg-amber-100 text-amber-800 rounded-lg capitalize">
              {card?.reportStatus === 'published' ? 'Published' : 'Draft Preview · Not Published'}
            </span>
            <span className="text-xs text-slate-500">
              Final publication is executed by Headmaster / Administration
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Draft Card</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {card?.blockers && card.blockers.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5 print:hidden">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Publishing blockers:</strong> {card.blockers.join(' · ')}
            </div>
          </div>
        )}

        <div className="border-2 border-slate-900 p-6 rounded-2xl space-y-5 bg-white">
          <div className="text-center space-y-1 border-b-2 border-slate-900 pb-4">
            <div className="flex items-center justify-center gap-2 font-black text-xl text-slate-900 uppercase tracking-wide">
              <School className="w-6 h-6 text-neutral-900" />
              <span>{teacher.schoolName}</span>
            </div>
            {teacher.schoolAddress && (
              <p className="text-xs text-slate-600 font-medium">{teacher.schoolAddress}</p>
            )}
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest pt-1">
              Terminal Academic Report · {card?.termName ?? teacher.currentTerm ?? 'Current Term'}
              {teacher.academicYear ? `, ${teacher.academicYear}` : ''}
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-400 font-medium">Student</span>
              <p className="font-bold text-slate-900 text-sm mt-0.5">
                {card?.fullName ?? `${student.firstName} ${student.lastName}`}
              </p>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Admission No</span>
              <p className="font-mono font-bold text-slate-900 mt-0.5">{student.admissionNo}</p>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Class</span>
              <p className="font-bold text-slate-900 mt-0.5">
                {card?.className ?? student.className}
              </p>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Average / Position</span>
              <p className="font-bold text-slate-900 mt-0.5">
                {card?.averageDisplay ? `${card.averageDisplay}%` : 'Pending'}
                {card?.rankingReleased && card.classRank ? ` · Pos #${card.classRank}` : ''}
              </p>
            </div>
          </div>

          {previewQuery.isLoading ? (
            <p className="text-xs text-slate-500 py-6 text-center">Loading report card data...</p>
          ) : previewQuery.isError ? (
            <InlineAlertBanner
              tone="error"
              message={formatAppError(
                previewQuery.error,
                'Could not load student report card preview.',
              )}
              onRetry={() => void previewQuery.refetch()}
            />
          ) : !card?.subjects || card.subjects.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No subjects or computed marks recorded for this student yet.
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold">
                  <th className="p-2.5 border border-slate-200">Subject</th>
                  <th className="p-2.5 border border-slate-200 text-center">Score</th>
                  <th className="p-2.5 border border-slate-200 text-center">Grade</th>
                  {card.rankingReleased && (
                    <th className="p-2.5 border border-slate-200 text-center">Pos</th>
                  )}
                  <th className="p-2.5 border border-slate-200">Subject Remark</th>
                </tr>
              </thead>
              <tbody>
                {card.subjects.map((sub) => (
                  <tr key={sub.subjectName}>
                    <td className="p-2.5 border border-slate-200 font-semibold">
                      {sub.subjectName}
                    </td>
                    <td className="p-2.5 border border-slate-200 text-center font-mono font-bold">
                      {sub.finalScoreDisplay ? `${sub.finalScoreDisplay}%` : 'Pending'}
                    </td>
                    <td className="p-2.5 border border-slate-200 text-center font-bold">
                      {sub.grade ?? '—'}
                    </td>
                    {card.rankingReleased && (
                      <td className="p-2.5 border border-slate-200 text-center font-mono">
                        {sub.subjectRank ? `#${sub.subjectRank}` : '—'}
                      </td>
                    )}
                    <td className="p-2.5 border border-slate-200 text-slate-600">
                      {sub.subjectRemark ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {card?.attendance && (
            <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div>
                Present: <strong>{card.attendance.present}</strong>
              </div>
              <div>
                Late: <strong>{card.attendance.late}</strong>
              </div>
              <div>
                Absent: <strong>{card.attendance.absent}</strong>
              </div>
              <div>
                Excused: <strong>{card.attendance.excused}</strong>
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
            <div>
              <strong>Conduct:</strong> {card?.remarks?.conductRating ?? '—'} ·{' '}
              <strong>Attitude:</strong> {card?.remarks?.attitudeRating ?? '—'} ·{' '}
              <strong>Promotion:</strong> {card?.remarks?.promotionRecommendation ?? 'Pending'}
            </div>
            <div>
              <strong>Form Teacher Remark ({teacher.name}):</strong>{' '}
              {card?.remarks?.classTeacherRemark || 'Not entered yet'}
            </div>
            {card?.nextTermBeginsOn && (
              <div>
                <strong>Next Term Begins:</strong> {card.nextTermBeginsOn}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
