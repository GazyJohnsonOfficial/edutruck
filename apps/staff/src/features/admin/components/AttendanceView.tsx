import { useState } from 'react';
import { Bell, CheckCircle2, Clock, Lock, PhoneCall } from 'lucide-react';
import {
  todayIso,
  type AbsenceFollowUpItem,
  type AttendanceCorrectionItem,
  type AttendanceRegisterRow,
  type SchoolClass,
  type SchoolSettingsState,
  type StudentRecord,
} from '../data/schoolData';

interface AttendanceViewProps {
  initialSubTab?: string | undefined;
  registers: AttendanceRegisterRow[];
  classes: SchoolClass[];
  students: StudentRecord[];
  attendanceCorrections: AttendanceCorrectionItem[];
  absenceFollowUps: AbsenceFollowUpItem[];
  settings: SchoolSettingsState;
  onRemindTeacher: (classId: string) => void;
  onSubmitCoverRegister: (
    classId: string,
    date: string,
    entries: {
      studentId: string;
      status: 'present' | 'late' | 'absent' | 'excused';
      note?: string;
    }[],
  ) => void;
  onCheckAttendanceCorrection: (correctionId: string, comment?: string) => void;
  onLogFollowUp: (studentId: string, note: string) => void;
  onToast: (msg: string) => void;
}

type AttendanceSubTab = 'overview' | 'cover' | 'corrections' | 'follow-up' | 'calendar' | 'policy';

export function AttendanceView({
  initialSubTab,
  registers,
  classes,
  students,
  attendanceCorrections,
  absenceFollowUps,
  settings,
  onRemindTeacher,
  onSubmitCoverRegister,
  onCheckAttendanceCorrection,
  onLogFollowUp,
}: AttendanceViewProps) {
  const resolveTab = (s?: string): AttendanceSubTab => {
    if (s === 'cover') return 'cover';
    if (s === 'corrections') return 'corrections';
    if (s === 'follow-up') return 'follow-up';
    if (s === 'calendar') return 'calendar';
    if (s === 'policy') return 'policy';
    return 'overview';
  };

  const [subTab, setSubTab] = useState<AttendanceSubTab>(resolveTab(initialSubTab));
  const [coverClassId, setCoverClassId] = useState(classes[0]?.id ?? '');
  const [coverDate, setCoverDate] = useState(todayIso());
  const [coverStates, setCoverStates] = useState<
    Record<string, 'present' | 'late' | 'absent' | 'excused'>
  >({});
  const [coverNotes, setCoverNotes] = useState<Record<string, string>>({});
  const [followUpNotes, setFollowUpNotes] = useState<Record<string, string>>({});
  const [corrNotes, setCorrNotes] = useState<Record<string, string>>({});

  const classStudents = students.filter((s) => s.classId === coverClassId && s.status === 'Active');
  const pendingCorrections = attendanceCorrections.filter((c) => c.status === 'Pending');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#64748B]">
            Daily Registers Overview, Office Cover Registers, In-Window Corrections &amp; Absence
            Follow-Up
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
            Attendance Administration
          </h1>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#EEF2FF] text-[#4338CA] text-[13px] font-medium inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          In-window edits apply directly · Out-of-window edits forward to Headteacher
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'overview', label: `Registers Overview (${registers.length})` },
            { id: 'cover', label: 'Take / Edit Cover Register' },
            { id: 'corrections', label: `Corrections (${pendingCorrections.length})` },
            { id: 'follow-up', label: `Absence Follow-Up (${absenceFollowUps.length})` },
            { id: 'calendar', label: 'Attendance Summary' },
            { id: 'policy', label: 'Settings (View Policy)' },
          ] as { id: AttendanceSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Registers Overview */}
      {subTab === 'overview' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Today’s Class Registers
            </h2>
            <span className="text-[13px] text-[#64748B]">
              {registers.filter((r) => r.status === 'Marked').length}/{registers.length} marked
            </span>
          </div>
          {registers.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">
              No active class registers found yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {registers.map((reg) => (
                <div
                  key={reg.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0F172A]">
                      {reg.className}{' '}
                      <span className="font-normal text-[#64748B]">· Teacher: {reg.teacher}</span>
                    </p>
                    <p className="text-[13px] text-[#64748B] tabular-nums">
                      Present: {reg.present} · Late: {reg.late} · Absent: {reg.absent} · Marked:{' '}
                      {reg.markedAt || 'Not taken'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        reg.status === 'Marked'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}
                    >
                      {reg.status}
                    </span>
                    {reg.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => onRemindTeacher(reg.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        Remind Teacher
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const matched = classes.find((c) => c.name === reg.className);
                        if (matched) setCoverClassId(matched.id);
                        setSubTab('cover');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[#334155] text-[13px] font-medium cursor-pointer"
                    >
                      Open Cover Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. Take or Edit Cover Register */}
      {subTab === 'cover' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Take or Edit Class Register (Cover)
              </h2>
              <p className="text-[13px] text-[#64748B]">
                Office cover mode for absent teachers or register maintenance.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={coverClassId}
                onChange={(e) => setCoverClassId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={coverDate}
                onChange={(e) => setCoverDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
            </div>
          </div>

          {classStudents.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">
              No active students enrolled in selected class.
            </p>
          ) : (
            <>
              <div className="divide-y divide-[#F1F5F9]">
                {classStudents.map((st) => {
                  const currentState = coverStates[st.id] ?? 'present';
                  return (
                    <div
                      key={st.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {st.firstName} {st.lastName}
                        </p>
                        <p className="text-xs text-[#64748B]">{st.admissionNo}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['present', 'late', 'absent', 'excused'] as const).map((statusKey) => (
                          <button
                            key={statusKey}
                            type="button"
                            onClick={() => setCoverStates((s) => ({ ...s, [st.id]: statusKey }))}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                              currentState === statusKey
                                ? 'bg-[#0F172A] text-white'
                                : 'bg-[#F4F5F8] text-[#475569]'
                            }`}
                          >
                            {statusKey}
                          </button>
                        ))}
                        {(currentState === 'absent' ||
                          currentState === 'excused' ||
                          currentState === 'late') && (
                          <input
                            type="text"
                            value={coverNotes[st.id] ?? ''}
                            onChange={(e) =>
                              setCoverNotes((n) => ({ ...n, [st.id]: e.target.value }))
                            }
                            placeholder="Reason..."
                            className="px-2.5 py-1 rounded-lg bg-[#F4F5F8] text-xs w-36"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onSubmitCoverRegister(
                      coverClassId,
                      coverDate,
                      classStudents.map((st) => ({
                        studentId: st.id,
                        status: coverStates[st.id] ?? 'present',
                        ...(coverNotes[st.id] ? { note: coverNotes[st.id]! } : {}),
                      })),
                    );
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
                >
                  Save Cover Register
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* 3. Corrections (In-Window vs Forward to Headteacher) */}
      {subTab === 'corrections' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Attendance Corrections Queue
            </h2>
            <p className="text-sm text-[#64748B]">
              Checks the active correction window ({Math.round(settings.correctionWindowMins / 60)}{' '}
              hours). Inside window applies directly; older edits forward to Headteacher.
            </p>
          </div>
          {pendingCorrections.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <CheckCircle2 className="w-8 h-8 text-[#059669] mx-auto" />
              <p className="text-[14.5px] font-semibold text-[#0F172A]">
                No pending attendance corrections
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingCorrections.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0F172A]">
                      {c.studentName} ({c.className}) · {c.date}
                    </p>
                    <p className="text-[13px] text-[#64748B]">
                      {c.fromState} → {c.toState} · Requested by {c.requestedBy}: {c.reason}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={corrNotes[c.id] ?? ''}
                      onChange={(e) => setCorrNotes((m) => ({ ...m, [c.id]: e.target.value }))}
                      placeholder="Verification / hand-off note..."
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => onCheckAttendanceCorrection(c.id, corrNotes[c.id])}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium cursor-pointer"
                    >
                      Check Window &amp; Process
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Absence Follow-Up List */}
      {subTab === 'follow-up' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Consecutive Absence Follow-Up List
            </h2>
            <p className="text-sm text-[#64748B]">
              Students flagged for office guardian call and follow-up logging.
            </p>
          </div>
          {absenceFollowUps.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">
              No consecutive absence patterns flagged currently.
            </p>
          ) : (
            <div className="space-y-3">
              {absenceFollowUps.map((f) => (
                <div
                  key={f.id}
                  className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0F172A]">
                      {f.studentName} ({f.className}) — {f.consecutiveDays} day(s)
                    </p>
                    <p className="text-[13px] text-[#64748B]">
                      Pattern: {f.pattern}{' '}
                      {f.lastContacted ? `· Last contacted: ${f.lastContacted}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={followUpNotes[f.id] ?? ''}
                      onChange={(e) => setFollowUpNotes((m) => ({ ...m, [f.id]: e.target.value }))}
                      placeholder="Guardian call outcome..."
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E7EC] text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const note =
                          (followUpNotes[f.id] ?? '').trim() ||
                          'Called guardian for welfare check.';
                        onLogFollowUp(f.studentId, note);
                        setFollowUpNotes((m) => ({ ...m, [f.id]: '' }));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Log Contact
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. Attendance Calendar Summary */}
      {subTab === 'calendar' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Class Attendance Totals
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {registers.map((r) => {
              const total = Math.max(1, r.present + r.late + r.absent);
              const pct = Math.round(((r.present + r.late) / total) * 100);
              return (
                <div key={r.id} className="p-4 rounded-xl border border-[#E4E7EC]">
                  <p className="text-[14.5px] font-semibold text-[#0F172A]">{r.className}</p>
                  <p className="text-2xl sm:text-[26px] font-bold text-[#0F172A] mt-1 tabular-nums">
                    {pct}%
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">
                    Present {r.present} · Late {r.late} · Absent {r.absent}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Read-Only Attendance Settings Policy */}
      {subTab === 'policy' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-3">
          <div className="p-3 rounded-xl bg-[#FEF3C7] text-[#92400E] text-[13px] inline-flex items-center gap-2 w-full">
            <Lock className="w-4 h-4 shrink-0" />
            Changes to the correction window or attendance policy rules require Headteacher
            approval.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <p className="text-[#64748B]">Register Mode</p>
              <p className="font-semibold text-[#0F172A] mt-0.5">{settings.registerMode}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <p className="text-[#64748B]">Late Cut-Off Time</p>
              <p className="font-semibold text-[#0F172A] mt-0.5">{settings.lateCutoff}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <p className="text-[#64748B]">Correction Window (Headteacher Controlled)</p>
              <p className="font-semibold text-[#0F172A] mt-0.5">
                {settings.correctionWindowMins} mins
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC]">
              <p className="text-[#64748B]">Configured Absence Reasons</p>
              <p className="font-semibold text-[#0F172A] mt-0.5">
                {settings.absenceReasons.join(', ')}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
