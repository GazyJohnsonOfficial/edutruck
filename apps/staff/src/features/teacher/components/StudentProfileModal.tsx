import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { teacherStudentDetail } from '@edutrack/api-client';
import { Phone, ShieldCheck, CheckCircle2, X, FileText } from 'lucide-react';
import type { Student } from '../types/teacher';
import { useActiveSchool } from '../../../lib/active-school';
import { InlineAlertBanner } from './StateFeedback';
import { formatAppError } from '../utils/portalLogic';

interface StudentProfileModalProps {
  student: Student;
  currentTerm: string | null;
  isClassTeacher: boolean;
  onClose: () => void;
  onOpenReportCard: (student: Student) => void;
  onOpenMessageGuardian: (student: Student) => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  student,
  currentTerm,
  isClassTeacher,
  onClose,
  onOpenReportCard,
  onOpenMessageGuardian,
}) => {
  const schoolId = useActiveSchool((s) => s.schoolId);

  const detailQuery = useQuery({
    queryKey: ['teacher', 'student-detail', schoolId, student.id],
    queryFn: () => teacherStudentDetail(schoolId!, student.id),
    enabled: !!schoolId && !!student.id,
    staleTime: 20_000,
    retry: false,
  });

  const detail = (detailQuery.data ?? {}) as {
    student?: { feeClearedFlag?: boolean | null; className?: string | null };
    subjectResults?: Array<{
      termName: string;
      subjectName: string;
      finalScoreDisplay: string | null;
      grade: string | null;
    }>;
    attendance?: Array<{ date: string; status: string; reason: string | null }>;
    behaviourNotes?: Array<{
      id: string;
      category: string;
      incidentDate: string;
      note: string;
    }>;
    guardians?: Array<{
      id: string;
      fullName: string;
      relationship: string;
      isPrimary: boolean;
      phone: string | null;
    }>;
  };

  const subjectResults = detail.subjectResults ?? [];
  const attendance = detail.attendance ?? [];
  const behaviourNotes = detail.behaviourNotes ?? [];
  const guardians = detail.guardians ?? [];
  const feeCleared = detail.student?.feeClearedFlag ?? student.clearedFlag;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 my-auto max-h-[92vh] overflow-y-auto space-y-5 teacher-modal-transition">
        <div className="flex items-start justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-neutral-950 text-white font-bold text-lg flex items-center justify-center shrink-0">
              {student.firstName[0]}
              {student.lastName[0]}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-900">
                  {student.firstName} {student.lastName}
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-100 text-slate-600 rounded">
                  {student.admissionNo}
                </span>
                {feeCleared === true && (
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-full inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Fee Cleared</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {detail.student?.className ?? student.className}
                {student.gender ? ` · ${student.gender}` : ''}
                {student.birthday ? ` · DOB: ${student.birthday}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-[11px] text-slate-500 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Privacy Scope: Fee balances, receipts, medical documents, and admin-only welfare records
            are restricted. Only assigned academic data and verified contacts are visible here.
          </span>
        </div>

        {/* Subject Marks */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Academic Record{currentTerm ? ` · ${currentTerm}` : ''}
            </h3>
            {isClassTeacher && (
              <button
                type="button"
                onClick={() => onOpenReportCard(student)}
                className="text-xs font-bold text-neutral-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Report Card Preview</span>
              </button>
            )}
          </div>

          {detailQuery.isLoading ? (
            <p className="text-xs text-slate-500 py-3">Loading student academic record...</p>
          ) : detailQuery.isError ? (
            <InlineAlertBanner
              tone="error"
              message={formatAppError(
                detailQuery.error,
                'Could not load student academic details.',
              )}
              onRetry={() => void detailQuery.refetch()}
            />
          ) : subjectResults.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 bg-slate-50 rounded-xl px-3">
              No finalized term results computed for this student yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
              {subjectResults.map((sr, i) => (
                <div
                  key={`${sr.subjectName}-${i}`}
                  className="px-3.5 py-2.5 flex items-center justify-between text-xs bg-white"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{sr.subjectName}</span>
                    <span className="text-slate-400 ml-2">{sr.termName}</span>
                  </div>
                  <div className="font-mono font-bold text-slate-800">
                    {sr.finalScoreDisplay ?? 'Pending'} {sr.grade ? `(${sr.grade})` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Verified Guardians */}
        {guardians.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Verified Guardians
              </h3>
              <button
                type="button"
                onClick={() => onOpenMessageGuardian(student)}
                className="text-xs font-semibold text-neutral-900 hover:underline cursor-pointer"
              >
                Message Guardian →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {guardians.map((g) => (
                <div
                  key={g.id}
                  className="p-3 rounded-xl border border-slate-200 text-xs space-y-1"
                >
                  <div className="font-semibold text-slate-900">
                    {g.fullName}{' '}
                    <span className="text-[10px] font-normal text-slate-500">
                      ({g.relationship})
                    </span>
                  </div>
                  {g.phone && (
                    <div className="text-slate-600 flex items-center gap-1.5 font-mono">
                      <Phone className="w-3 h-3" />
                      <span>{g.phone}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Attendance & Behaviour (Class Teacher scope) */}
        {isClassTeacher && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Recent Daily Attendance ({attendance.length})
              </h3>
              {attendance.length === 0 ? (
                <p className="text-xs text-slate-400">No daily attendance recorded yet.</p>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {attendance.slice(0, 8).map((a) => (
                    <div
                      key={a.date}
                      className="text-xs flex items-center justify-between py-1 border-b border-slate-100"
                    >
                      <span className="font-mono text-slate-600">{a.date}</span>
                      <span className="capitalize font-semibold text-slate-900">{a.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Behaviour Notes ({behaviourNotes.length})
              </h3>
              {behaviourNotes.length === 0 ? (
                <p className="text-xs text-slate-400">No staff behaviour notes recorded.</p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {behaviourNotes.map((bn) => (
                    <div key={bn.id} className="p-2 rounded-lg bg-slate-50 text-xs">
                      <div className="font-semibold text-slate-800 capitalize">
                        {bn.category} · {bn.incidentDate}
                      </div>
                      <p className="text-slate-600 mt-0.5">{bn.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
