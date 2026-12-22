import React, { useState, useEffect } from 'react';
import { CalendarCheck, CheckCircle2, Lock, MessageSquare, Save } from 'lucide-react';
import type { AttendanceStatus, DailyRegister, Student } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

interface DailyRegisterViewProps {
  classNameLabel: string;
  students: Student[];
  register: DailyRegister | null;
  selectedDate: string;
  onChangeDate: (date: string) => void;
  onSaveRegister: (
    rows: Array<{ student_id: string; status: AttendanceStatus; reason?: string | null }>,
  ) => Promise<void>;
  onOpenMessageGuardian: (student: Student) => void;
}

export const DailyRegisterView: React.FC<DailyRegisterViewProps> = ({
  classNameLabel,
  students,
  register,
  selectedDate,
  onChangeDate,
  onSaveRegister,
  onOpenMessageGuardian,
}) => {
  const [draftEntries, setDraftEntries] = useState<
    Record<string, { status: AttendanceStatus; reason: string }>
  >({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, { status: AttendanceStatus; reason: string }> = {};
    students.forEach((st) => {
      const existing = register?.entries[st.id];
      next[st.id] = {
        status: existing?.status ?? 'present',
        reason: existing?.reason ?? '',
      };
    });
    setDraftEntries(next);
  }, [students, register]);

  const canEdit = register?.canEditDate ?? false;

  const setStatus = (studentId: string, status: AttendanceStatus) => {
    setDraftEntries((prev) => ({
      ...prev,
      [studentId]: { status, reason: prev[studentId]?.reason ?? '' },
    }));
  };

  const setReason = (studentId: string, reason: string) => {
    setDraftEntries((prev) => ({
      ...prev,
      [studentId]: { status: prev[studentId]?.status ?? 'present', reason },
    }));
  };

  const handleMarkAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; reason: string }> = {};
    students.forEach((st) => {
      next[st.id] = { status: 'present', reason: '' };
    });
    setDraftEntries(next);
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const rows = students.map((st) => ({
        student_id: st.id,
        status: draftEntries[st.id]?.status ?? 'present',
        reason: draftEntries[st.id]?.reason?.trim() || null,
      }));
      await onSaveRegister(rows);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save daily attendance.');
    } finally {
      setSaving(false);
    }
  };

  const counts = Object.values(draftEntries).reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] ?? 0) + 1;
      return acc;
    },
    { present: 0, late: 0, absent: 0, excused: 0 } as Record<AttendanceStatus, number>,
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-semibold text-neutral-950">
            {classNameLabel} Daily Register
          </h2>
          <p className="text-[12px] text-neutral-500 mt-0.5 tabular-nums">
            Present: <strong>{counts.present}</strong> · Late: <strong>{counts.late}</strong> ·
            Absent: <strong>{counts.absent}</strong> · Excused: <strong>{counts.excused}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Register date"
            value={selectedDate}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => onChangeDate(e.target.value)}
            className="px-3.5 py-2 rounded-full bg-[#f5f6f7] text-[12.5px] font-medium outline-hidden"
          />

          {canEdit && students.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="px-4 py-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark All Present</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="px-5 py-2 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving…' : 'Save Register'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <InlineAlertBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {register && !canEdit && (
        <InlineAlertBanner
          tone="warning"
          title="Correction window closed for this date"
          message={`Edits outside the ${register.correctionWindowDays}-day correction window require submitting an Attendance Correction request under Calendar & Weekly Summary.`}
        />
      )}

      <div className="bg-white rounded-[24px] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {students.length === 0 ? (
          <EmptyStateCard
            icon={<CalendarCheck className="w-5 h-5" />}
            title="No active students in this class"
            description="Once students are enrolled into your form class, daily register rows appear here automatically."
          />
        ) : (
          <div className="divide-y divide-neutral-100">
            {students.map((st) => {
              const cur = draftEntries[st.id] ?? {
                status: 'present' as AttendanceStatus,
                reason: '',
              };
              return (
                <div
                  key={st.id}
                  className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[13.5px] text-neutral-950">
                      {st.firstName} {st.lastName}
                    </div>
                    <div className="text-[11.5px] font-mono text-neutral-400">{st.admissionNo}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(['present', 'late', 'absent', 'excused'] as AttendanceStatus[]).map(
                      (stat) => (
                        <button
                          key={stat}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => setStatus(st.id, stat)}
                          className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold capitalize transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            cur.status === stat
                              ? stat === 'present'
                                ? 'bg-[#22a028] text-white'
                                : stat === 'late'
                                  ? 'bg-amber-500 text-white'
                                  : stat === 'absent'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-sky-600 text-white'
                              : 'bg-[#f5f6f7] text-neutral-600 hover:bg-neutral-200/70'
                          }`}
                        >
                          {stat}
                        </button>
                      ),
                    )}

                    <input
                      type="text"
                      disabled={!canEdit}
                      value={cur.reason}
                      onChange={(e) => setReason(st.id, e.target.value)}
                      placeholder="Reason / note..."
                      className="w-44 px-3 py-1.5 rounded-full bg-[#f5f6f7] text-[12px] outline-hidden"
                    />

                    {!canEdit && <Lock className="w-3.5 h-3.5 text-neutral-400" />}

                    <button
                      type="button"
                      onClick={() => onOpenMessageGuardian(st)}
                      title="Message verified guardian"
                      className="p-2 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-700 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
