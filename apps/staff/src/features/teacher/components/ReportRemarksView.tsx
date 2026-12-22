import React, { useState, useEffect } from 'react';
import { FileText, Save } from 'lucide-react';
import type { ReportRemarkEntry, Student } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

export const ReportRemarksView: React.FC<{
  classNameLabel: string;
  students: Student[];
  remarks: Record<string, ReportRemarkEntry>;
  onSaveRemark: (entry: ReportRemarkEntry) => Promise<void>;
  onOpenReportCard: (student: Student) => void;
}> = ({ classNameLabel, students, remarks, onSaveRemark, onOpenReportCard }) => {
  const [selectedId, setSelectedId] = useState(students[0]?.id ?? '');
  const activeStudent = students.find((s) => s.id === selectedId) ?? students[0] ?? null;

  const [conductRating, setConductRating] = useState('Good');
  const [attitudeRating, setAttitudeRating] = useState('Commendable');
  const [interestComment, setInterestComment] = useState('');
  const [attendanceComment, setAttendanceComment] = useState('');
  const [promotionRecommendation, setPromotionRecommendation] = useState('Promoted');
  const [formTeacherRemark, setFormTeacherRemark] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeStudent) return;
    const existing = remarks[activeStudent.id];
    setConductRating(existing?.conductRating || 'Good');
    setAttitudeRating(existing?.attitudeRating || 'Commendable');
    setInterestComment(existing?.interestComment || '');
    setAttendanceComment(existing?.attendanceComment || '');
    setPromotionRecommendation(existing?.promotionRecommendation || 'Promoted');
    setFormTeacherRemark(existing?.formTeacherRemark || '');
  }, [activeStudent, remarks]);

  if (!activeStudent) {
    return (
      <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <EmptyStateCard
          icon={<FileText className="w-5 h-5" />}
          title="No enrolled students"
          description="Terminal class teacher remarks become available once students are enrolled in your form class."
        />
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveRemark({
        studentId: activeStudent.id,
        conductRating,
        attitudeRating,
        interestComment,
        attendanceComment,
        promotionRecommendation,
        formTeacherRemark,
        isComplete: formTeacherRemark.trim().length > 0,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save student remark.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-4 bg-white rounded-[24px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2 max-h-[640px] overflow-y-auto">
        <div className="px-2 py-1 text-[12px] font-semibold text-neutral-500">
          {classNameLabel} Students ({students.length})
        </div>
        {students.map((st) => {
          const isComplete = Boolean(remarks[st.id]?.formTeacherRemark?.trim());
          const active = st.id === activeStudent.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedId(st.id)}
              className={`w-full px-3.5 py-2.5 rounded-2xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                active ? 'bg-black text-white' : 'hover:bg-neutral-50 text-neutral-900'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[13px] font-semibold truncate">
                  {st.firstName} {st.lastName}
                </div>
                <div
                  className={`text-[11px] font-mono ${active ? 'text-neutral-300' : 'text-neutral-400'}`}
                >
                  {st.admissionNo}
                </div>
              </div>
              <span
                className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                  isComplete
                    ? active
                      ? 'bg-emerald-500 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                    : active
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isComplete ? 'Done' : 'Pending'}
              </span>
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-8 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
          <div>
            <h2 className="text-[17px] font-semibold text-neutral-950">
              {activeStudent.firstName} {activeStudent.lastName}
            </h2>
            <p className="text-[12px] text-neutral-500">
              Admission: {activeStudent.admissionNo} · {classNameLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenReportCard(activeStudent)}
            className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Preview Report Card</span>
          </button>
        </div>

        {errorMsg && (
          <InlineAlertBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">Conduct</label>
            <select
              value={conductRating}
              onChange={(e) => setConductRating(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            >
              <option value="Exemplary">Exemplary</option>
              <option value="Good">Good</option>
              <option value="Satisfactory">Satisfactory</option>
              <option value="Needs Improvement">Needs Improvement</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">Attitude</label>
            <select
              value={attitudeRating}
              onChange={(e) => setAttitudeRating(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            >
              <option value="Hardworking">Hardworking</option>
              <option value="Commendable">Commendable</option>
              <option value="Steady">Steady</option>
              <option value="Needs Encouragement">Needs Encouragement</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">Promotion</label>
            <select
              value={promotionRecommendation}
              onChange={(e) => setPromotionRecommendation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            >
              <option value="Promoted">Promoted</option>
              <option value="Promoted on Trial">Promoted on Trial</option>
              <option value="Repeat">Repeat</option>
              <option value="Pending Decision">Pending Decision</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">
              Interest / Co-curricular
            </label>
            <input
              type="text"
              value={interestComment}
              onChange={(e) => setInterestComment(e.target.value)}
              placeholder="e.g. Science Club, Debate, Athletics..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-neutral-700 mb-1">
              Attendance Remark
            </label>
            <input
              type="text"
              value={attendanceComment}
              onChange={(e) => setAttendanceComment(e.target.value)}
              placeholder="e.g. Regular & punctual..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-neutral-700 mb-1">
            Form Teacher Terminal Remark
          </label>
          <textarea
            rows={4}
            value={formTeacherRemark}
            onChange={(e) => setFormTeacherRemark(e.target.value)}
            placeholder="Write the student's terminal report card remark..."
            className="w-full p-3.5 rounded-2xl bg-[#f5f6f7] text-[13px] outline-hidden"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving…' : 'Save Student Remark'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
