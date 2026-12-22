import React, { useState } from 'react';
import { FileEdit, Send, Plus } from 'lucide-react';
import type {
  AssessmentDef,
  CorrectionRequest,
  MarkStatus,
  MarksSet,
  Student,
  StudentMarkEntry,
} from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

export const CorrectionRequestsView: React.FC<{
  corrections: CorrectionRequest[];
  students: Student[];
  assessments: AssessmentDef[];
  marks: StudentMarkEntry[];
  marksSet: MarksSet | null;
  onCreateCorrection: (params: {
    markId: string;
    newScore: number | null;
    newStatus: MarkStatus;
    reason: string;
  }) => Promise<void>;
}> = ({ corrections, students, assessments, marks, marksSet, onCreateCorrection }) => {
  const [studentId, setStudentId] = useState(students[0]?.id ?? '');
  const [assessmentId, setAssessmentId] = useState(assessments[0]?.id ?? '');
  const [newStatus, setNewStatus] = useState<MarkStatus>('entered');
  const [newScore, setNewScore] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeStudentId =
    studentId && students.some((s) => s.id === studentId) ? studentId : (students[0]?.id ?? '');
  const activeAssessmentId =
    assessmentId && assessments.some((a) => a.id === assessmentId)
      ? assessmentId
      : (assessments[0]?.id ?? '');

  const selectedEntry = marks.find((m) => m.studentId === activeStudentId);
  const markId = selectedEntry?.markIds?.[activeAssessmentId] ?? null;
  const selectedAssessment = assessments.find((a) => a.id === activeAssessmentId);
  const isApproved = marksSet?.status === 'approved';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isApproved) {
      setError(
        'Mark sheet must be approved first. Edit draft or returned marks directly in the Marks Grid.',
      );
      return;
    }
    if (!markId) {
      setError('No saved mark record found for this student and assessment.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Please provide a reason (at least 5 characters) for Headteacher approval.');
      return;
    }
    let parsedScore: number | null = null;
    if (newStatus === 'entered') {
      const n = Number(newScore);
      const max = selectedAssessment?.maxScore ?? 100;
      if (newScore.trim() === '' || Number.isNaN(n) || n < 0 || n > max) {
        setError(`Enter a valid corrected score between 0 and ${max}.`);
        return;
      }
      parsedScore = n;
    }

    setSubmitting(true);
    try {
      await onCreateCorrection({
        markId,
        newScore: parsedScore,
        newStatus,
        reason: reason.trim(),
      });
      setNewScore('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit correction request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-neutral-700" />
          <h2 className="text-[16px] font-semibold text-neutral-950">
            Request Post-Approval Correction
          </h2>
        </div>
        <p className="text-[12px] text-neutral-500">
          Original approved marks are never overwritten. Requests create an audited version after
          Headteacher approval.
        </p>

        {!isApproved && (
          <InlineAlertBanner
            tone="info"
            message="The active mark sheet is not approved yet. Make edits directly in the Marks Grid."
          />
        )}

        {error && <InlineAlertBanner tone="error" message={error} />}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">Student</label>
            <select
              value={activeStudentId}
              onChange={(e) => setStudentId(e.target.value)}
              disabled={!isApproved || students.length === 0}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            >
              {students.length === 0 && <option value="">No students enrolled</option>}
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.firstName} {s.lastName} ({s.admissionNo})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">
              Assessment
            </label>
            <select
              value={activeAssessmentId}
              onChange={(e) => setAssessmentId(e.target.value)}
              disabled={!isApproved || assessments.length === 0}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            >
              {assessments.length === 0 && <option value="">No assessments configured</option>}
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (Max {a.maxScore})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium text-neutral-700 mb-1">
                New Status
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as MarkStatus)}
                disabled={!isApproved}
                className="w-full px-3 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
              >
                <option value="entered">Numeric Score</option>
                <option value="absent_approved">Absent (Approved)</option>
                <option value="absent_unapproved">Absent (Unapproved)</option>
                <option value="makeup_pending">Make-up Pending</option>
                <option value="not_assessed">Not Assessed (Exempt)</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-neutral-700 mb-1">
                Corrected Score
              </label>
              <input
                type="number"
                step="0.01"
                value={newScore}
                onChange={(e) => setNewScore(e.target.value)}
                disabled={!isApproved || newStatus !== 'entered'}
                placeholder={newStatus === 'entered' ? 'Score' : 'N/A'}
                className="w-full px-3 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">
              Audit Reason
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={!isApproved}
              placeholder="Explain why the mark should be updated (e.g. script re-totalling)..."
              className="w-full p-3 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            />
          </div>

          <button
            type="submit"
            disabled={!isApproved || submitting}
            className="w-full py-2.5 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Submitting…' : 'Submit Correction Request'}</span>
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[16px] font-semibold text-neutral-950">
          Correction History ({corrections.length})
        </h2>

        {corrections.length === 0 ? (
          <EmptyStateCard
            icon={<FileEdit className="w-5 h-5" />}
            title="No mark correction requests"
            description="Submitted post-approval score correction requests and reviewer decisions appear here."
          />
        ) : (
          <div className="divide-y divide-neutral-100">
            {corrections.map((c) => (
              <div key={c.id} className="py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-neutral-950">
                    {c.studentName} · {c.className} · {c.subjectName}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                      c.status === 'approved'
                        ? 'bg-[#22a028] text-white'
                        : c.status === 'rejected'
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-500 text-white'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="text-[12px] text-neutral-600">
                  {c.assessmentName}: <strong>{c.oldScore ?? c.oldStatus}</strong> →{' '}
                  <strong>{c.newScore ?? c.newStatus}</strong>
                </div>
                <p className="text-[12px] text-neutral-500">{c.reason}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
