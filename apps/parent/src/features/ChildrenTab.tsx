import React, { useMemo, useState } from 'react';
import type { ParentChild, ParentFeed, ParentReportCard } from '../types/parent';
import { parentRpc } from '../lib/parent-api';
import { formatMoney } from '../lib/offline-cache';
import { ShareIcon } from '../components/Icons';

export const ChildrenTab: React.FC<{
  feed: ParentFeed;
  activeChildren: ParentChild[];
  initialSubTab?: 'overview' | 'attendance' | 'results';
  hideAmounts: boolean;
  onRefresh: () => Promise<void>;
  onMessageSchool: (subject: string, studentId?: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({
  feed,
  activeChildren,
  initialSubTab = 'overview',
  hideAmounts,
  onRefresh,
  onMessageSchool,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'overview' | 'attendance' | 'results'>(initialSubTab);

  // Request Link modal
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkStudent, setLinkStudent] = useState('');
  const [linkClass, setLinkClass] = useState('');
  const [linkRel, setLinkRel] = useState('mother');
  const [linkNote, setLinkNote] = useState('');

  // Attendance explanation
  const [selectedAttDay, setSelectedAttDay] = useState<string | null>(null);
  const [absReason, setAbsReason] = useState('Medical / Sickness');
  const [absNote, setAbsNote] = useState('');

  // Report card detail modal
  const [openCard, setOpenCard] = useState<ParentReportCard | null>(null);

  const primaryChild = activeChildren[0] ?? feed.children[0] ?? null;
  const childIds = useMemo(() => new Set(activeChildren.map((c) => c.id)), [activeChildren]);

  const scopedAtt = feed.attendance.filter((a) => childIds.has(a.studentId));
  const scopedCards = feed.reportCards.filter((rc) => childIds.has(rc.studentId));

  const attSummary = useMemo(() => {
    const present = scopedAtt.filter((a) => a.status === 'present').length;
    const late = scopedAtt.filter((a) => a.status === 'late').length;
    const absent = scopedAtt.filter((a) => a.status === 'absent').length;
    const total = scopedAtt.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { present, late, absent, total, rate };
  }, [scopedAtt]);

  const tappedAtt = selectedAttDay
    ? (scopedAtt.find((a) => a.id === selectedAttDay) ?? null)
    : null;
  const defaultSchoolId = primaryChild?.schoolId ?? feed.schools[0]?.id ?? '';

  const shareCard = async (rc: ParentReportCard) => {
    const child = feed.children.find((c) => c.id === rc.studentId);
    const text = `${child?.fullName ?? 'Student'} — ${rc.termName} (${rc.academicYearName}) Report Card\nAverage: ${rc.averageScore}%\nRef: ${rc.referenceCode}`;
    if (navigator.share) {
      await navigator.share({ title: `${rc.termName} Report Card`, text }).catch(() => {});
    } else {
      window.print();
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-2xl text-xs font-medium no-print">
        {[
          { id: 'overview', label: 'My Children' },
          { id: 'attendance', label: 'Attendance' },
          { id: 'results', label: 'Report Cards' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`py-2 rounded-xl cursor-pointer transition-colors ${
              subTab === t.id ? 'bg-white text-slate-950 font-bold shadow-2xs' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <div className="space-y-3">
          {activeChildren.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 text-center space-y-2 text-xs">
              <p className="font-semibold text-slate-900">No verified children linked yet.</p>
              <p className="text-slate-500">
                Ask the school office to verify your link or submit a request below.
              </p>
            </div>
          ) : (
            activeChildren.map((c) => (
              <section
                key={c.id}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#0f172a] text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {c.photoUrl ? (
                        <img
                          src={c.photoUrl}
                          alt={c.fullName}
                          className="w-full h-full object-cover rounded-2xl"
                        />
                      ) : (
                        c.fullName
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join('')
                          .toUpperCase()
                      )}
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-950">{c.fullName}</h2>
                      <div className="text-slate-500">
                        {c.className} · {c.admissionNo || 'No ID'}
                        {c.house ? ` · ${c.house}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 font-semibold capitalize">
                    {c.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-2xl bg-slate-50">
                    <div className="text-[10.5px] text-slate-500">Class Teacher</div>
                    <div className="font-semibold text-slate-950 mt-0.5">{c.classTeacherName}</div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-slate-50">
                    <div className="text-[10.5px] text-slate-500">Fee Balance</div>
                    <div className="font-bold text-slate-950 mt-0.5">
                      {formatMoney(Math.max(0, c.billedPesewas - c.paidPesewas), hideAmounts)}
                    </div>
                  </div>
                </div>

                {c.coGuardians.length > 0 && (
                  <div className="p-2.5 rounded-2xl bg-slate-50 text-[11px] text-slate-600">
                    <strong>Verified Guardians:</strong>{' '}
                    {c.coGuardians.map((g) => `${g.name} (${g.relationship})`).join(', ')}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onMessageSchool(`Message about ${c.fullName}`, c.id)}
                    className="py-2.5 rounded-xl bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    Message Teacher / Office
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onMessageSchool(`Wrong detail correction for ${c.fullName}`, c.id)
                    }
                    className="py-2.5 rounded-xl bg-slate-100 text-slate-800 font-semibold cursor-pointer"
                  >
                    Report Wrong Detail
                  </button>
                </div>
              </section>
            ))
          )}

          <button
            type="button"
            onClick={() => setLinkOpen(true)}
            className="w-full py-3 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-bold cursor-pointer"
          >
            + Request to Link Another Child
          </button>

          {feed.pendingLinks.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2 text-xs">
              <h3 className="font-bold text-slate-950">Pending Link Queue</h3>
              {feed.pendingLinks.map((pl) => (
                <div key={pl.id} className="p-2.5 rounded-xl bg-slate-50 flex justify-between">
                  <span className="font-medium text-slate-900">{pl.studentName}</span>
                  <span className="capitalize font-semibold text-amber-800">{pl.status}</span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {subTab === 'attendance' && (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {[
              { label: 'Rate', val: `${attSummary.rate}%`, cls: 'bg-[#0f172a] text-white' },
              {
                label: 'Present',
                val: attSummary.present,
                cls: 'bg-white border border-slate-200 text-emerald-700',
              },
              {
                label: 'Late',
                val: attSummary.late,
                cls: 'bg-white border border-slate-200 text-amber-700',
              },
              {
                label: 'Absent',
                val: attSummary.absent,
                cls: 'bg-white border border-slate-200 text-rose-700',
              },
            ].map((k) => (
              <div key={k.label} className={`p-3 rounded-2xl ${k.cls}`}>
                <div className="text-[10px] opacity-80">{k.label}</div>
                <div className="text-base font-bold">{k.val}</div>
              </div>
            ))}
          </div>

          <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-950">Attendance Calendar (Tap a Day)</h2>
            {scopedAtt.length === 0 ? (
              <p className="py-6 text-center text-slate-500">
                No attendance registers recorded yet.
              </p>
            ) : (
              <div className="grid grid-cols-7 gap-1.5">
                {scopedAtt.slice(0, 35).map((a) => {
                  const color =
                    a.status === 'present'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                      : a.status === 'late'
                        ? 'bg-amber-100 text-amber-900 border-amber-200'
                        : a.status === 'absent'
                          ? 'bg-rose-100 text-rose-900 border-rose-200'
                          : 'bg-sky-100 text-sky-900 border-sky-200';
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAttDay(a.id)}
                      className={`p-2 rounded-xl border text-center cursor-pointer ${color} ${
                        selectedAttDay === a.id ? 'ring-2 ring-slate-900' : ''
                      }`}
                    >
                      <div className="text-[10px] font-bold">{a.date.slice(8, 10)}</div>
                      <div className="text-[9px] uppercase">{a.status.slice(0, 1)}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {tappedAtt && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between font-semibold text-slate-950">
                  <span>{tappedAtt.date}</span>
                  <span className="capitalize">{tappedAtt.status}</span>
                </div>
                <p className="text-slate-600">
                  Recorded by {tappedAtt.recordedBy} · {tappedAtt.reason || 'No reason noted'}
                </p>
                {(tappedAtt.status === 'absent' || tappedAtt.status === 'late') && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await parentRpc('parent_submit_absence_explanation', {
                          p_school: tappedAtt.schoolId,
                          p_student_id: tappedAtt.studentId,
                          p_date: tappedAtt.date,
                          p_reason: absReason,
                          p_note: absNote.trim() || null,
                        });
                        setAbsNote('');
                        await onRefresh();
                        onToast('Explanation sent to class teacher.');
                      } catch (err) {
                        onToast(
                          err instanceof Error ? err.message : 'Unable to submit note',
                          'error',
                        );
                      }
                    }}
                    className="space-y-2 pt-2 border-t border-slate-200"
                  >
                    <div className="font-semibold text-slate-900">Explain Absence / Lateness</div>
                    <select
                      value={absReason}
                      onChange={(e) => setAbsReason(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                    >
                      <option value="Medical / Sickness">Medical / Sickness</option>
                      <option value="Family Event / Travel">Family Event / Travel</option>
                      <option value="Transport Delay">Transport Delay</option>
                      <option value="Other">Other Reason</option>
                    </select>
                    <input
                      type="text"
                      value={absNote}
                      onChange={(e) => setAbsNote(e.target.value)}
                      placeholder="Short note for class teacher..."
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                    >
                      Send Explanation
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'results' && (
        <div className="space-y-3">
          {scopedCards.length > 1 && !hideAmounts && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2 text-xs">
              <div className="font-bold text-slate-950">Term Average Trend</div>
              <div className="flex items-end gap-3 h-24 pt-2">
                {scopedCards
                  .slice(0, 5)
                  .reverse()
                  .map((rc) => {
                    const num = Math.max(0, Math.min(100, Number(rc.averageScore) || 0));
                    return (
                      <div key={rc.id} className="flex-1 flex flex-col items-center gap-1">
                        <span className="text-[10px] font-bold text-slate-700">
                          {rc.isHeldForFees ? 'Hold' : `${rc.averageScore}%`}
                        </span>
                        <div className="w-full bg-slate-100 rounded-t-lg h-14 flex items-end overflow-hidden">
                          <div
                            className="w-full bg-[#0f172a] rounded-t-lg"
                            style={{ height: `${rc.isHeldForFees ? 10 : Math.max(8, num)}%` }}
                          />
                        </div>
                        <span className="text-[9.5px] text-slate-500 truncate max-w-full">
                          {rc.termName}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </section>
          )}

          {scopedCards.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center text-xs space-y-1">
              <div className="font-bold text-slate-950">No Published Report Cards Yet</div>
              <p className="text-slate-500">
                Draft and unapproved marks are never shown here. You will get an alert once results
                are published.
              </p>
            </div>
          ) : (
            scopedCards.map((rc) => {
              const child = feed.children.find((c) => c.id === rc.studentId);
              return (
                <section
                  key={rc.id}
                  className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-950">
                        {rc.termName} · {rc.academicYearName}
                      </div>
                      <div className="text-slate-500">{child?.fullName}</div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        rc.status === 'superseded'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {rc.status === 'superseded' ? 'Superseded' : `Published v${rc.version}`}
                    </span>
                  </div>

                  {rc.status === 'superseded' && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950">
                      This card has been superseded by a newer corrected version. Check the newest
                      published card first.
                    </div>
                  )}

                  {rc.isHeldForFees ? (
                    <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
                      <div className="font-bold">Report Card Held Pending Fee Clearance</div>
                      <p>
                        Clear remaining school fees or contact the Bursar office to release your
                        published report card.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2.5 rounded-2xl bg-slate-50">
                          <div className="text-[10.5px] text-slate-500">Term Average</div>
                          <div className="text-base font-bold text-slate-950">
                            {hideAmounts ? '•••' : `${rc.averageScore}%`}
                          </div>
                        </div>
                        {rc.classRank !== null && (
                          <div className="p-2.5 rounded-2xl bg-slate-50">
                            <div className="text-[10.5px] text-slate-500">Class Position</div>
                            <div className="text-base font-bold text-slate-950">
                              #{rc.classRank}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenCard(rc)}
                          className="flex-1 py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                        >
                          Open Report Card
                        </button>
                        <button
                          type="button"
                          onClick={() => void shareCard(rc)}
                          className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShareIcon className="w-3.5 h-3.5" /> Share / PDF
                        </button>
                      </div>
                    </>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {linkOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:items-center justify-center p-3"
          onClick={() => setLinkOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await parentRpc('parent_request_child_link', {
                  p_school: defaultSchoolId,
                  p_student_name: linkStudent,
                  p_class_name: linkClass,
                  p_relationship: linkRel,
                  p_note: linkNote || null,
                });
                setLinkOpen(false);
                setLinkStudent('');
                setLinkClass('');
                setLinkNote('');
                await onRefresh();
                onToast('Child link request sent to school office.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Request failed', 'error');
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-950">Request to Link a Child</h3>
            <p className="text-slate-500">
              The administrator verifies every child link before student data becomes visible.
            </p>
            <input
              type="text"
              required
              minLength={2}
              value={linkStudent}
              onChange={(e) => setLinkStudent(e.target.value)}
              placeholder="Child's full name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <input
              type="text"
              value={linkClass}
              onChange={(e) => setLinkClass(e.target.value)}
              placeholder="Class (e.g. Primary 3A)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <select
              value={linkRel}
              onChange={(e) => setLinkRel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
            >
              <option value="mother">Mother</option>
              <option value="father">Father</option>
              <option value="guardian">Guardian</option>
              <option value="other">Other</option>
            </select>
            <input
              type="text"
              value={linkNote}
              onChange={(e) => setLinkNote(e.target.value)}
              placeholder="Admission number or note (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setLinkOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {openCard && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-2 sm:p-4"
          onClick={() => setOpenCard(null)}
        >
          <div
            className="w-full max-w-md max-h-[88vh] overflow-y-auto bg-white rounded-3xl p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start">
              <div>
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  {openCard.academicYearName} · {openCard.termName}
                </div>
                <h3 className="text-lg font-bold text-slate-950">
                  {feed.children.find((c) => c.id === openCard.studentId)?.fullName}
                </h3>
                <div className="text-[11px] font-mono text-slate-500">
                  Ref: {openCard.referenceCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenCard(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {openCard.subjects.map((sub) => (
                <div
                  key={sub.subjectName}
                  className="p-3 bg-white flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-950">{sub.subjectName}</div>
                    {sub.remark && <div className="text-[11px] text-slate-500">{sub.remark}</div>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-slate-950 tabular-nums">
                      {hideAmounts ? '•••' : sub.score}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold">
                      {sub.grade}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {openCard.classTeacherRemark && (
              <div className="p-3 rounded-2xl bg-slate-50">
                <strong>Class Teacher Remark:</strong> {openCard.classTeacherRemark}
              </div>
            )}
            {openCard.headteacherRemark && (
              <div className="p-3 rounded-2xl bg-slate-50">
                <strong>Headteacher Remark:</strong> {openCard.headteacherRemark}
              </div>
            )}
            {openCard.nextTermDate && (
              <div className="text-slate-600">
                <strong>Next Term Begins:</strong> {openCard.nextTermDate}
              </div>
            )}

            <button
              type="button"
              onClick={() => void shareCard(openCard)}
              className="w-full py-3 rounded-2xl bg-[#0f172a] text-white font-semibold cursor-pointer no-print"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
