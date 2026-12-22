import React, { useState } from 'react';
import { AlertTriangle, Calendar, MessageSquare, Plus } from 'lucide-react';
import type { ParentMeetingLog, Student, StudentAlert } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

export const StudentAlertsView: React.FC<{
  classNameLabel: string;
  alerts: StudentAlert[];
  students: Student[];
  onSelectStudent: (st: Student) => void;
  onMessageGuardian: (st: Student) => void;
}> = ({ classNameLabel, alerts, students, onSelectStudent, onMessageGuardian }) => {
  return (
    <div className="bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
      <div>
        <h2 className="text-[17px] font-semibold text-neutral-950">
          Class Student Alerts · {classNameLabel}
        </h2>
        <p className="text-[12.5px] text-neutral-500 mt-0.5">
          Automated early-warning alerts for repeated absence, missing verified guardians, and
          student birthdays.
        </p>
      </div>

      {alerts.length === 0 ? (
        <EmptyStateCard
          icon={<AlertTriangle className="w-5 h-5" />}
          title="No active student alerts"
          description="Repeated absence alerts, unverified guardian warnings, and upcoming birthdays will appear here automatically."
        />
      ) : (
        <div className="divide-y divide-neutral-100">
          {alerts.map((al) => {
            const st = students.find((s) => s.id === al.studentId);
            return (
              <div key={al.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[13.5px] text-neutral-950">
                    {al.studentName} ·{' '}
                    <span className="text-neutral-500 font-normal">{al.className}</span>
                  </div>
                  <div className="text-[12px] text-neutral-600 mt-0.5">{al.detail}</div>
                </div>
                {st && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectStudent(st)}
                      className="px-3.5 py-1.5 rounded-full bg-[#f5f6f7] text-[12px] font-medium cursor-pointer"
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => onMessageGuardian(st)}
                      className="px-3.5 py-1.5 rounded-full bg-black text-white text-[12px] font-medium cursor-pointer"
                    >
                      Message Guardian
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

export const ParentMeetingsView: React.FC<{
  classNameLabel: string;
  meetings: ParentMeetingLog[];
  students: Student[];
  onAddMeeting: (params: {
    studentId: string;
    guardianId: string | null;
    meetingType: 'call' | 'in_person' | 'message';
    meetingDate: string;
    topic: string;
    followUp?: string | null;
  }) => Promise<void>;
}> = ({ classNameLabel, meetings, students, onAddMeeting }) => {
  const [studentId, setStudentId] = useState(students[0]?.id ?? '');
  const activeStudent = students.find((s) => s.id === studentId) ?? students[0] ?? null;
  const [guardianId, setGuardianId] = useState('');
  const [meetingType, setMeetingType] = useState<'call' | 'in_person' | 'message'>('call');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [topic, setTopic] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!activeStudent) {
      setError('Select a student first.');
      return;
    }
    if (!topic.trim()) {
      setError('Enter the discussion topic.');
      return;
    }
    setBusy(true);
    try {
      await onAddMeeting({
        studentId: activeStudent.id,
        guardianId: guardianId || activeStudent.guardians[0]?.id || null,
        meetingType,
        meetingDate,
        topic: topic.trim(),
        followUp: followUp.trim() || null,
      });
      setTopic('');
      setFollowUp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log guardian meeting.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-neutral-700" />
          <h2 className="text-[16px] font-semibold text-neutral-950">Log Parent Meeting / Call</h2>
        </div>

        {error && <InlineAlertBanner tone="error" message={error} />}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <select
            value={studentId}
            onChange={(e) => {
              setStudentId(e.target.value);
              setGuardianId('');
            }}
            disabled={students.length === 0}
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
            value={guardianId}
            onChange={(e) => setGuardianId(e.target.value)}
            disabled={!activeStudent || activeStudent.guardians.length === 0}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          >
            {!activeStudent || activeStudent.guardians.length === 0 ? (
              <option value="">No verified guardian linked</option>
            ) : (
              activeStudent.guardians.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.relation})
                </option>
              ))
            )}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={meetingType}
              onChange={(e) => setMeetingType(e.target.value as 'call' | 'in_person' | 'message')}
              className="px-3 py-2 rounded-xl bg-[#f5f6f7] text-[12.5px] outline-hidden"
            >
              <option value="call">Phone Call</option>
              <option value="in_person">In-Person</option>
              <option value="message">Message</option>
            </select>
            <input
              type="date"
              value={meetingDate}
              onChange={(e) => setMeetingDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#f5f6f7] text-[12.5px] outline-hidden"
            />
          </div>

          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Discussion topic..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          />

          <textarea
            rows={3}
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            placeholder="Agreed follow-up action items..."
            className="w-full p-3 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          />

          <button
            type="submit"
            disabled={students.length === 0 || busy}
            className="w-full py-2.5 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[13px] font-semibold cursor-pointer"
          >
            {busy ? 'Saving…' : 'Record Meeting'}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[16px] font-semibold text-neutral-950">
          {classNameLabel} Parent Meetings Log ({meetings.length})
        </h2>

        {meetings.length === 0 ? (
          <EmptyStateCard
            icon={<Calendar className="w-5 h-5" />}
            title="No parent meetings logged"
            description="Calls, messages, and in-person guardian meetings logged by the form teacher appear here."
          />
        ) : (
          <div className="divide-y divide-neutral-100">
            {meetings.map((m) => (
              <div key={m.id} className="py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[13.5px] text-neutral-950">
                    {m.studentName} {m.guardianName ? `· ${m.guardianName}` : ''}
                  </span>
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#f5f6f7] capitalize">
                    {m.meetingType.replace('_', ' ')} · {m.meetingDate}
                  </span>
                </div>
                <div className="text-[12.5px] font-medium text-neutral-800">{m.topic}</div>
                {m.followUp && (
                  <p className="text-[12px] text-neutral-500 flex items-center gap-1">
                    <MessageSquare className="w-3 h-3 shrink-0" />
                    <span>{m.followUp}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
