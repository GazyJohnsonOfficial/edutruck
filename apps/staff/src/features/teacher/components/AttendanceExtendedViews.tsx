import React, { useState } from 'react';
import { CalendarCheck, Save, Send } from 'lucide-react';
import type { AttendanceStatus, ClassAssignment, DailyRegister, Student } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';
import { validateAttendanceCorrection } from '../utils/portalLogic';

export const PeriodRegisterView: React.FC<{
  assignment: ClassAssignment | null;
  students: Student[];
  periodAttendanceEnabled: boolean;
  onSavePeriodRegister: (
    date: string,
    periodLabel: string,
    rows: Array<{ student_id: string; status: AttendanceStatus; reason?: string | null }>,
  ) => Promise<void>;
}> = ({ assignment, students, periodAttendanceEnabled, onSavePeriodRegister }) => {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [periodLabel, setPeriodLabel] = useState('Period 1');
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!assignment) {
    return (
      <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <EmptyStateCard
          icon={<CalendarCheck className="w-5 h-5" />}
          title="No assigned lesson selected"
          description="Select a class and subject first to take lesson-level period attendance."
        />
      </div>
    );
  }

  if (!periodAttendanceEnabled) {
    return (
      <div className="bg-white rounded-[24px] p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <EmptyStateCard
          icon={<CalendarCheck className="w-5 h-5" />}
          title="Period attendance is disabled by school settings"
          description="Your school currently uses daily class registers only. Period attendance can be enabled in School Settings."
        />
      </div>
    );
  }

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSavePeriodRegister(
        date,
        periodLabel,
        students.map((s) => ({
          student_id: s.id,
          status: statuses[s.id] ?? 'present',
        })),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save period attendance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-neutral-950">
            Period Register · {assignment.className} · {assignment.subjectName}
          </h2>
          <p className="text-[12px] text-neutral-500 mt-0.5">
            Record lesson-by-lesson attendance for students in your assigned subject class.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
            className="px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium outline-hidden"
          />
          <input
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            placeholder="Period label..."
            className="w-32 px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium outline-hidden"
          />
          <button
            type="button"
            disabled={saving || students.length === 0}
            onClick={() => void handleSave()}
            className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving…' : 'Save Period'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <InlineAlertBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {students.length === 0 ? (
        <EmptyStateCard
          icon={<CalendarCheck className="w-5 h-5" />}
          title="No students enrolled"
          description="No active students found in this assigned class."
        />
      ) : (
        <div className="divide-y divide-neutral-100">
          {students.map((st) => {
            const cur = statuses[st.id] ?? 'present';
            return (
              <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[13px] text-neutral-950">
                    {st.firstName} {st.lastName}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-400">{st.admissionNo}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['present', 'late', 'absent'] as AttendanceStatus[]).map((stat) => (
                    <button
                      key={stat}
                      type="button"
                      onClick={() => setStatuses((p) => ({ ...p, [st.id]: stat }))}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                        cur === stat ? 'bg-black text-white' : 'bg-[#f5f6f7] text-neutral-700'
                      }`}
                    >
                      {stat}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const AttendanceCalendarView: React.FC<{
  classNameLabel: string;
  students: Student[];
  register: DailyRegister | null;
  isClassTeacher: boolean;
  onRequestCorrection: (params: {
    attendanceId: string;
    newStatus: AttendanceStatus;
    reason: string;
  }) => Promise<void>;
}> = ({ classNameLabel, students, register, isClassTeacher, onRequestCorrection }) => {
  const [studentId, setStudentId] = useState(students[0]?.id ?? '');
  const [newStatus, setNewStatus] = useState<AttendanceStatus>('present');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeStudentId =
    studentId && students.some((s) => s.id === studentId) ? studentId : (students[0]?.id ?? '');
  const selectedEntry = register?.entries[activeStudentId];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedEntry?.attendanceId) {
      setError('No saved attendance record exists for this student on the selected register date.');
      return;
    }
    const check = validateAttendanceCorrection({
      date: register?.date ?? '',
      reason,
      todayIso: new Date().toISOString().slice(0, 10),
    });
    if (!check.valid) {
      setError(check.error ?? 'Invalid correction request.');
      return;
    }
    setBusy(true);
    try {
      await onRequestCorrection({
        attendanceId: selectedEntry.attendanceId,
        newStatus,
        reason: reason.trim(),
      });
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit attendance correction.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[17px] font-semibold text-neutral-950">
          7-Day Register Summary · {classNameLabel}
        </h2>
        {!register || register.weeklySummary.length === 0 ? (
          <EmptyStateCard
            icon={<CalendarCheck className="w-5 h-5" />}
            title="No register activity"
            description="Weekly daily attendance summaries appear here as registers are recorded."
          />
        ) : (
          <div className="divide-y divide-neutral-100">
            {register.weeklySummary.map((day) => (
              <div key={day.date} className="py-3 flex items-center justify-between text-[13px]">
                <span className="font-mono font-medium text-neutral-800">{day.date}</span>
                <div className="flex items-center gap-3 text-[12px] tabular-nums">
                  <span className="text-[#22a028] font-semibold">Present: {day.present}</span>
                  <span className="text-amber-600 font-semibold">Late: {day.late}</span>
                  <span className="text-rose-600 font-semibold">Absent: {day.absent}</span>
                  <span className="text-sky-600 font-semibold">Excused: {day.excused}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[16px] font-semibold text-neutral-950">
          Request Attendance Correction
        </h2>
        <p className="text-[12px] text-neutral-500">
          Submit a post-window attendance edit request for Administrator review (
          {register?.date ?? 'Select date in Daily Register'}).
        </p>

        {!isClassTeacher && (
          <InlineAlertBanner
            tone="info"
            message="Only assigned Class Teachers may submit daily register corrections."
          />
        )}

        {error && <InlineAlertBanner tone="error" message={error} />}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <select
            value={activeStudentId}
            onChange={(e) => setStudentId(e.target.value)}
            disabled={!isClassTeacher || students.length === 0}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          >
            {students.length === 0 && <option value="">No students enrolled</option>}
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName} ({s.admissionNo})
              </option>
            ))}
          </select>

          <select
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as AttendanceStatus)}
            disabled={!isClassTeacher}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          >
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
            <option value="excused">Excused</option>
          </select>

          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={!isClassTeacher}
            placeholder="Reason for correction (at least 5 characters)..."
            className="w-full p-3 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          />

          <button
            type="submit"
            disabled={!isClassTeacher || busy}
            className="w-full py-2.5 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{busy ? 'Sending…' : 'Send Correction Request'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
