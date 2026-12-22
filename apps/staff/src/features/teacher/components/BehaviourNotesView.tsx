import React, { useState } from 'react';
import { MessageSquare, Plus, ShieldCheck } from 'lucide-react';
import type { BehaviourNote, Student } from '../types/teacher';
import { EmptyStateCard, InlineAlertBanner } from './StateFeedback';

export const BehaviourNotesView: React.FC<{
  classNameLabel: string;
  students: Student[];
  notes: BehaviourNote[];
  onAddNote: (params: {
    studentId: string;
    note: string;
    category: 'positive' | 'concern' | 'general';
    visibility: 'staff' | 'admin';
    incidentDate: string;
  }) => Promise<void>;
}> = ({ classNameLabel, students, notes, onAddNote }) => {
  const [studentId, setStudentId] = useState(students[0]?.id ?? '');
  const [category, setCategory] = useState<'positive' | 'concern' | 'general'>('positive');
  const [visibility, setVisibility] = useState<'staff' | 'admin'>('staff');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [noteText, setNoteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeStudentId =
    studentId && students.some((s) => s.id === studentId) ? studentId : (students[0]?.id ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!activeStudentId) {
      setError('Select a student first.');
      return;
    }
    if (noteText.trim().length < 3) {
      setError('Note text must be at least 3 characters.');
      return;
    }
    setBusy(true);
    try {
      await onAddNote({
        studentId: activeStudentId,
        note: noteText.trim(),
        category,
        visibility,
        incidentDate,
      });
      setNoteText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save behaviour note.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-neutral-700" />
          <h2 className="text-[16px] font-semibold text-neutral-950">Record Behaviour Note</h2>
        </div>
        <p className="text-[12px] text-neutral-500 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Append-only ledger: notes cannot be deleted or edited once logged.</span>
        </p>

        {error && <InlineAlertBanner tone="error" message={error} />}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <select
            value={activeStudentId}
            onChange={(e) => setStudentId(e.target.value)}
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

          <div className="grid grid-cols-3 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'positive' | 'concern' | 'general')}
              className="px-3 py-2 rounded-xl bg-[#f5f6f7] text-[12px] outline-hidden"
            >
              <option value="positive">Positive</option>
              <option value="concern">Concern</option>
              <option value="general">General</option>
            </select>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'staff' | 'admin')}
              className="px-3 py-2 rounded-xl bg-[#f5f6f7] text-[12px] outline-hidden"
            >
              <option value="staff">Staff &amp; Admin</option>
              <option value="admin">Admin Only</option>
            </select>
            <input
              type="date"
              value={incidentDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setIncidentDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-[#f5f6f7] text-[12px] outline-hidden"
            />
          </div>

          <textarea
            rows={4}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            disabled={students.length === 0}
            placeholder="Record factual observation or commendation..."
            className="w-full p-3 rounded-xl bg-[#f5f6f7] text-[13px] outline-hidden"
          />

          <button
            type="submit"
            disabled={students.length === 0 || busy}
            className="w-full py-2.5 rounded-full bg-black hover:bg-neutral-800 disabled:opacity-45 text-white text-[13px] font-semibold cursor-pointer"
          >
            {busy ? 'Recording…' : 'Append Behaviour Note'}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <h2 className="text-[16px] font-semibold text-neutral-950">
          {classNameLabel} Behaviour Log ({notes.length})
        </h2>

        {notes.length === 0 ? (
          <EmptyStateCard
            icon={<MessageSquare className="w-5 h-5" />}
            title="No behaviour notes recorded yet"
            description="Positive commendations and conduct observations for this class will appear here."
          />
        ) : (
          <div className="divide-y divide-neutral-100">
            {notes.map((n) => (
              <div key={n.id} className="py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[13.5px] text-neutral-950">
                    {n.studentName}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                      n.category === 'positive'
                        ? 'bg-emerald-100 text-emerald-800'
                        : n.category === 'concern'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-neutral-100 text-neutral-700'
                    }`}
                  >
                    {n.category}
                  </span>
                </div>
                <p className="text-[12.5px] text-neutral-700">{n.note}</p>
                <div className="text-[11px] text-neutral-400">
                  {n.incidentDate} · {n.recordedByName ?? 'Staff'} ({n.visibility})
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
