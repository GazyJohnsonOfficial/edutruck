import React, { useState } from 'react';
import { CheckCircle2, Clock, Save, XCircle } from 'lucide-react';
import type { HeadteacherWorkspaceFeed } from '@edutrack/api-client';
import {
  headteacherDecideAssignment,
  headteacherDecideAttendanceCorrection,
  headteacherDecideLeave,
  headteacherRecordStaffAttendance,
  headteacherResolveAbsenceFollowup,
  headteacherSaveAppraisal,
  headteacherSaveObservation,
  headteacherSaveStaffConcern,
  headteacherUpdateAttendancePolicy,
} from '@edutrack/api-client';

export const AttendanceOversightView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [subTab, setSubTab] = useState<'overview' | 'corrections' | 'policy'>('overview');
  const [registerType, setRegisterType] = useState<'daily' | 'period'>(
    feed.school.attendancePolicy.registerType === 'period' ? 'period' : 'daily',
  );
  const [lateCutoff, setLateCutoff] = useState(feed.school.attendancePolicy.lateCutoff);
  const [windowDays, setWindowDays] = useState(feed.school.attendancePolicy.correctionWindowDays);
  const [absenceDays, setAbsenceDays] = useState(feed.school.attendancePolicy.absenceThresholdDays);

  const lateStudents = feed.students.filter((s) => s.lates14d > 0);
  const repeatAbsence = feed.students.filter(
    (s) => s.absences14d >= feed.school.attendancePolicy.absenceThresholdDays,
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
          Attendance &amp; Punctuality Oversight
        </h1>
        <p className="text-sm text-neutral-500">
          School attendance summary, repeated lateness/absence patterns, past-window correction
          approvals &amp; policy rules
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
        {[
          { id: 'overview', label: 'Overview & Punctuality' },
          {
            id: 'corrections',
            label: `Corrections Queue (${feed.attendanceCorrections.filter((c) => c.status === 'pending').length})`,
          },
          { id: 'policy', label: 'Attendance Policy' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-4 py-2 rounded-full cursor-pointer ${
              subTab === t.id
                ? 'bg-[#18181B] hover:bg-zinc-800 text-white font-semibold'
                : 'bg-white text-zinc-950 hover:text-black'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80">
              <div className="text-xs text-neutral-500">Present Today</div>
              <div className="text-2xl font-bold text-zinc-800">
                {feed.attendanceSummary.presentToday}
              </div>
            </div>
            <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80">
              <div className="text-xs text-neutral-500">Late Today</div>
              <div className="text-2xl font-bold text-amber-600">
                {feed.attendanceSummary.lateToday}
              </div>
            </div>
            <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80">
              <div className="text-xs text-neutral-500">Absent Today</div>
              <div className="text-2xl font-bold text-amber-600">
                {feed.attendanceSummary.absentToday}
              </div>
            </div>
            <div className="bg-white rounded-[22px] p-5 border border-zinc-200/80">
              <div className="text-xs text-neutral-500">Repeated Absence (14d)</div>
              <div className="text-2xl font-bold text-zinc-950">{repeatAbsence.length}</div>
            </div>
          </div>

          <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950 inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Punctuality &amp; Consecutive Absence Follow-Up (
              {lateStudents.length + repeatAbsence.length})
            </h2>
            {lateStudents.length === 0 && repeatAbsence.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No repeated lateness or absence flags recorded.
              </p>
            ) : (
              <div className="space-y-2">
                {[...new Set([...repeatAbsence, ...lateStudents])].map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-2xl bg-[#F4F5F7] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-zinc-950">
                        {s.fullName} ({s.className})
                      </span>
                      <div className="text-neutral-600 mt-0.5">
                        14d Absences: <strong>{s.absences14d}</strong> · Lates:{' '}
                        <strong>{s.lates14d}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await headteacherResolveAbsenceFollowup(
                            feed.school.id,
                            s.id,
                            !s.followedUp,
                          );
                          await onRefresh();
                          onToast(
                            !s.followedUp
                              ? 'Marked absence follow-up completed.'
                              : 'Reopened follow-up status.',
                          );
                        } catch (err) {
                          onToast(
                            err instanceof Error ? err.message : 'Follow-up update failed',
                            'error',
                          );
                        }
                      }}
                      className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                        s.followedUp
                          ? 'bg-[#F4F5F7] text-zinc-800 border border-zinc-200'
                          : 'bg-[#18181B] hover:bg-zinc-800 text-white'
                      }`}
                    >
                      {s.followedUp ? 'Followed Up' : 'Approve Follow-Up'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'corrections' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">
            Attendance Corrections Past Window
          </h2>
          {feed.attendanceCorrections.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No attendance correction requests awaiting approval.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.attendanceCorrections.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-[#F4F5F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-zinc-950">
                      {c.studentName} ({c.className}) · {c.date}
                    </div>
                    <div className="text-neutral-600">
                      {c.oldStatus} → <strong>{c.newStatus}</strong> · {c.reason}
                    </div>
                  </div>
                  {c.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await headteacherDecideAttendanceCorrection(
                            feed.school.id,
                            c.id,
                            'approved',
                          );
                          await onRefresh();
                          onToast('Approved attendance correction.');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await headteacherDecideAttendanceCorrection(
                            feed.school.id,
                            c.id,
                            'rejected',
                          );
                          await onRefresh();
                          onToast('Rejected attendance correction.');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white text-amber-600 border border-amber-200 text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-white text-xs font-semibold capitalize">
                      {c.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'policy' && (
        <section className="bg-white rounded-[24px] p-6 border border-zinc-200/80 space-y-4 max-w-2xl">
          <h2 className="text-base font-semibold text-zinc-950">School Attendance Policy Rules</h2>
          <p className="text-xs text-neutral-500">
            Policy changes apply forward from today and never rewrite historical registers.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-neutral-700">Register Mode</span>
              <select
                value={registerType}
                onChange={(e) => setRegisterType(e.target.value as 'daily' | 'period')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
              >
                <option value="daily">Daily Class Register</option>
                <option value="period">Period-by-Period Register</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-neutral-700">Late Arrival Cut-Off</span>
              <input
                type="time"
                value={lateCutoff}
                onChange={(e) => setLateCutoff(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-neutral-700">Admin Correction Window (Days)</span>
              <input
                type="number"
                min={0}
                max={30}
                value={windowDays}
                onChange={(e) => setWindowDays(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-neutral-700">
                Follow-up Alert Threshold (Absent Days)
              </span>
              <input
                type="number"
                min={1}
                max={14}
                value={absenceDays}
                onChange={(e) => setAbsenceDays(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] outline-hidden"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await headteacherUpdateAttendancePolicy(
                  feed.school.id,
                  registerType,
                  lateCutoff,
                  windowDays,
                  absenceDays,
                );
                await onRefresh();
                onToast('Attendance policy updated.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Policy update failed', 'error');
              }
            }}
            className="px-5 py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Attendance Policy
          </button>
        </section>
      )}
    </div>
  );
};

export const StaffSupervisionView: React.FC<{
  feed: HeadteacherWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [subTab, setSubTab] = useState<
    'workload' | 'assignments' | 'staff_att' | 'leave' | 'observations' | 'appraisal'
  >('workload');
  const [coverPlans, setCoverPlans] = useState<Record<string, string>>({});

  // Observation & Staff Attendance form states
  const [obsMemberId, setObsMemberId] = useState(feed.staff[0]?.membershipId ?? '');
  const [obsDate, setObsDate] = useState(new Date().toISOString().slice(0, 10));
  const [obsRating, setObsRating] = useState(4);
  const [obsStrengths, setObsStrengths] = useState('');
  const [obsGrowth, setObsGrowth] = useState('');

  const [appMemberId, setAppMemberId] = useState(feed.staff[0]?.membershipId ?? '');
  const [appCycle, setAppCycle] = useState(feed.school.currentTerm ?? 'Term 1');
  const [appRating, setAppRating] = useState(4);
  const [appNotes, setAppNotes] = useState('');

  const [concernMemberId, setConcernMemberId] = useState(feed.staff[0]?.membershipId ?? '');
  const [concernKind, setConcernKind] = useState<'concern' | 'commendation'>('commendation');
  const [concernNote, setConcernNote] = useState('');

  const [saMemberId, setSaMemberId] = useState(feed.staff[0]?.membershipId ?? '');
  const [saStatus, setSaStatus] = useState<'present' | 'late' | 'absent' | 'on_leave'>('present');
  const [saArrival, setSaArrival] = useState('07:45');
  const [saCover, setSaCover] = useState('');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-zinc-950 tracking-[-0.025em]">
          Teaching Staff Supervision
        </h1>
        <p className="text-sm text-neutral-500">
          Supervise teacher workload, assignment approvals, daily punctuality, leave cover,
          observations &amp; teaching appraisals (no salary or contract access)
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium">
        {[
          { id: 'workload', label: `Workload (${feed.staff.length})` },
          {
            id: 'assignments',
            label: `Assignments (${feed.assignments.filter((a) => a.approvalStatus === 'pending').length})`,
          },
          { id: 'staff_att', label: 'Staff Attendance' },
          {
            id: 'leave',
            label: `Leave (${feed.leaveRequests.filter((l) => l.status === 'pending').length})`,
          },
          { id: 'observations', label: 'Lesson Observations' },
          { id: 'appraisal', label: 'Appraisals' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-4 py-2 rounded-full cursor-pointer ${
              subTab === t.id
                ? 'bg-[#18181B] hover:bg-zinc-800 text-white font-semibold'
                : 'bg-white text-zinc-950 hover:text-black'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'workload' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">
            Teacher Workload &amp; Allocation Summary
          </h2>
          {feed.staff.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No active teaching staff assigned yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-100 text-neutral-500">
                    <th className="py-2 pr-3">Teacher</th>
                    <th className="py-2 px-3">Department</th>
                    <th className="py-2 px-3">Classes</th>
                    <th className="py-2 px-3">Subjects</th>
                    <th className="py-2 px-3">Weekly Periods</th>
                    <th className="py-2 px-3">Student Load</th>
                    <th className="py-2 pl-3">Returned Sheets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {feed.staff.map((st) => (
                    <tr key={st.membershipId}>
                      <td className="py-2.5 pr-3 font-semibold text-zinc-950">{st.fullName}</td>
                      <td className="py-2.5 px-3 text-neutral-600">{st.department}</td>
                      <td className="py-2.5 px-3 tabular-nums">{st.classesCount}</td>
                      <td className="py-2.5 px-3 tabular-nums">{st.subjectsCount}</td>
                      <td className="py-2.5 px-3 tabular-nums font-semibold">
                        {st.weeklyPeriods}
                        {st.weeklyPeriods >= 28 && (
                          <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                            Heavy Load
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">{st.studentsLoad}</td>
                      <td className="py-2.5 pl-3 tabular-nums">
                        {st.returnedSheetsCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold text-[11px]">
                            {st.returnedSheetsCount} returned
                          </span>
                        ) : (
                          <span className="text-neutral-500">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(() => {
            const gaps = feed.classSubjects.filter((cs) => !cs.hasTeacher);
            return (
              <div className="pt-3 border-t border-neutral-100 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-800">
                  <span>Unassigned Subject Gaps</span>
                  <span className={gaps.length > 0 ? 'text-amber-700' : 'text-zinc-800'}>
                    {gaps.length} gap(s)
                  </span>
                </div>
                {gaps.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Every scheduled class subject has an assigned teacher.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {gaps.map((g) => (
                      <span
                        key={g.id}
                        className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium"
                      >
                        {g.className} · {g.subjectName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {subTab === 'assignments' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">Teacher Assignment Approvals</h2>
          {feed.assignments.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No teaching assignments registered yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {feed.assignments.map((a) => (
                <div
                  key={a.id}
                  className="p-3.5 rounded-2xl bg-[#F4F5F7] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-zinc-950">
                      {a.teacherName} → {a.className} · {a.subjectName}
                    </div>
                    <div className="text-neutral-500">
                      {a.isClassTeacher ? 'Class Teacher · ' : ''}
                      {a.weeklyPeriods} periods/wk
                    </div>
                  </div>
                  {a.approvalStatus === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await headteacherDecideAssignment(feed.school.id, a.id, 'approved');
                          await onRefresh();
                          onToast('Assignment approved.');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await headteacherDecideAssignment(feed.school.id, a.id, 'rejected');
                          await onRefresh();
                          onToast('Assignment rejected.');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white text-amber-600 border border-amber-200 font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-white font-semibold capitalize">
                      {a.approvalStatus}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'staff_att' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Record Staff Attendance / Cover
            </h2>
            <select
              value={saMemberId}
              onChange={(e) => setSaMemberId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {feed.staff.map((s) => (
                <option key={s.membershipId} value={s.membershipId}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <select
              value={saStatus}
              onChange={(e) => setSaStatus(e.target.value as typeof saStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              <option value="present">Present</option>
              <option value="late">Late Arrival</option>
              <option value="absent">Absent</option>
              <option value="on_leave">On Approved Leave</option>
            </select>
            <input
              type="time"
              value={saArrival}
              onChange={(e) => setSaArrival(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <input
              type="text"
              value={saCover}
              onChange={(e) => setSaCover(e.target.value)}
              placeholder="Substitution / cover arrangement note..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <button
              type="button"
              disabled={!saMemberId}
              onClick={async () => {
                await headteacherRecordStaffAttendance({
                  schoolId: feed.school.id,
                  membershipId: saMemberId,
                  date: new Date().toISOString().slice(0, 10),
                  status: saStatus,
                  arrivalTime: saArrival,
                  coverNote: saCover || undefined,
                });
                setSaCover('');
                await onRefresh();
                onToast('Recorded teacher attendance.');
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Save Staff Register
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Recent Teacher Attendance (14 Days)
            </h2>
            {feed.staffAttendance.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No staff attendance entries recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {feed.staffAttendance.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-2xl bg-[#F4F5F7] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-zinc-950">{r.teacherName}</span> ·{' '}
                      {r.date}
                      {r.coverNote && <div className="text-neutral-500">Cover: {r.coverNote}</div>}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold capitalize">
                      {r.status} {r.arrivalTime ? `(${r.arrivalTime})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'leave' && (
        <section className="bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">
            First-Level Leave Approval (Teaching Staff)
          </h2>
          {feed.leaveRequests.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              No leave requests submitted.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.leaveRequests.map((lr) => (
                <div
                  key={lr.id}
                  className="p-4 rounded-2xl bg-[#F4F5F7] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-sm text-zinc-950">
                      {lr.staffName} · {lr.startsOn} to {lr.endsOn}
                    </div>
                    <div className="text-neutral-600">{lr.reason}</div>
                  </div>
                  {lr.status === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={coverPlans[lr.id] ?? ''}
                        onChange={(e) => setCoverPlans((p) => ({ ...p, [lr.id]: e.target.value }))}
                        placeholder="Cover / class substitution plan..."
                        className="px-3 py-1.5 rounded-full bg-white border border-neutral-200 text-xs outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await headteacherDecideLeave(
                            feed.school.id,
                            lr.id,
                            'approved',
                            coverPlans[lr.id],
                          );
                          await onRefresh();
                          onToast('Leave approved (first level) with cover plan.');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await headteacherDecideLeave(
                            feed.school.id,
                            lr.id,
                            'rejected',
                            undefined,
                            'Declined by Headteacher',
                          );
                          await onRefresh();
                          onToast('Leave request declined.');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white text-amber-600 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-white text-xs font-semibold capitalize">
                      {lr.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'observations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Schedule / Record Lesson Observation
            </h2>
            <select
              value={obsMemberId}
              onChange={(e) => setObsMemberId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {feed.staff.map((s) => (
                <option key={s.membershipId} value={s.membershipId}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={obsDate}
              onChange={(e) => setObsDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <select
              value={obsRating}
              onChange={(e) => setObsRating(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  Observation Rating: {n} / 5
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={obsStrengths}
              onChange={(e) => setObsStrengths(e.target.value)}
              placeholder="Observed classroom strengths..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <textarea
              rows={2}
              value={obsGrowth}
              onChange={(e) => setObsGrowth(e.target.value)}
              placeholder="Development feedback / training need..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <button
              type="button"
              disabled={!obsMemberId}
              onClick={async () => {
                await headteacherSaveObservation({
                  schoolId: feed.school.id,
                  membershipId: obsMemberId,
                  scheduledOn: obsDate,
                  observedOn: obsDate,
                  rating: obsRating,
                  strengths: obsStrengths || undefined,
                  growthAreas: obsGrowth || undefined,
                });
                setObsStrengths('');
                setObsGrowth('');
                await onRefresh();
                onToast('Saved lesson observation & access log entry.');
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Save Lesson Observation
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">
              Observation Log ({feed.observations.length})
            </h2>
            {feed.observations.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                No observations recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {feed.observations.map((o) => (
                  <div key={o.id} className="p-3.5 rounded-2xl bg-[#F4F5F7] text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-zinc-950">
                      <span>
                        {o.teacherName} · {o.scheduledOn}
                      </span>
                      <span>Rating: {o.rating ?? '—'}/5</span>
                    </div>
                    {o.strengths && <p className="text-neutral-600">Strengths: {o.strengths}</p>}
                    {o.growthAreas && <p className="text-neutral-600">Growth: {o.growthAreas}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'appraisal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-5 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-3">
            <h2 className="text-base font-semibold text-zinc-950">Teaching Appraisal Sign-Off</h2>
            <p className="text-xs text-neutral-500">
              Evaluates teaching effectiveness only. Compensation &amp; pay decisions belong
              strictly to HR &amp; Owner.
            </p>
            <select
              value={appMemberId}
              onChange={(e) => setAppMemberId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {feed.staff.map((s) => (
                <option key={s.membershipId} value={s.membershipId}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={appCycle}
              onChange={(e) => setAppCycle(e.target.value)}
              placeholder="Appraisal cycle..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <select
              value={appRating}
              onChange={(e) => setAppRating(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  Appraisal Score: {n} / 5
                </option>
              ))}
            </select>
            <textarea
              rows={3}
              value={appNotes}
              onChange={(e) => setAppNotes(e.target.value)}
              placeholder="Appraisal summary & training goals..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
            />
            <button
              type="button"
              disabled={!appMemberId || !appNotes.trim()}
              onClick={async () => {
                await headteacherSaveAppraisal({
                  schoolId: feed.school.id,
                  membershipId: appMemberId,
                  cycle: appCycle,
                  rating: appRating,
                  notes: appNotes.trim(),
                });
                setAppNotes('');
                await onRefresh();
                onToast('Saved teaching appraisal.');
              }}
              className="w-full py-2.5 rounded-full bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Complete Appraisal Sign-Off
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[24px] p-5 border border-zinc-200/80 space-y-5">
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-zinc-950">
                Appraisal Records ({feed.appraisals.length})
              </h2>
              {feed.appraisals.length === 0 ? (
                <p className="py-6 text-center text-sm text-neutral-500">
                  No teaching appraisals signed off yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {feed.appraisals.map((a) => (
                    <div key={a.id} className="p-3.5 rounded-2xl bg-[#F4F5F7] text-xs space-y-1">
                      <div className="flex justify-between font-semibold text-zinc-950">
                        <span>
                          {a.teacherName} · {a.cycle}
                        </span>
                        <span>Rating: {a.rating ?? '—'}/5</span>
                      </div>
                      <p className="text-neutral-600">{a.notes}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-neutral-100 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-950">
                Staff Concerns &amp; Commendations ({feed.staffConcerns.length})
              </h3>
              <p className="text-[11px] text-neutral-500">
                Visible to Headteacher &amp; HR only. Access-logged upon recording.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={concernMemberId}
                  onChange={(e) => setConcernMemberId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
                >
                  {feed.staff.map((s) => (
                    <option key={s.membershipId} value={s.membershipId}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={concernKind}
                  onChange={(e) => setConcernKind(e.target.value as 'concern' | 'commendation')}
                  className="px-3 py-2 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
                >
                  <option value="commendation">Commendation</option>
                  <option value="concern">Supervisory Concern</option>
                </select>
                <button
                  type="button"
                  disabled={!concernMemberId || !concernNote.trim()}
                  onClick={async () => {
                    try {
                      await headteacherSaveStaffConcern({
                        schoolId: feed.school.id,
                        membershipId: concernMemberId,
                        kind: concernKind,
                        note: concernNote.trim(),
                      });
                      setConcernNote('');
                      await onRefresh();
                      onToast(`Recorded staff ${concernKind}.`);
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Save failed', 'error');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#18181B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                >
                  Record Entry
                </button>
              </div>
              <input
                type="text"
                value={concernNote}
                onChange={(e) => setConcernNote(e.target.value)}
                placeholder="Concern or commendation note..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5F7] text-xs outline-hidden"
              />
              {feed.staffConcerns.length > 0 && (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {feed.staffConcerns.map((c) => (
                    <div key={c.id} className="p-3 rounded-2xl bg-[#F4F5F7] text-xs space-y-0.5">
                      <div className="flex justify-between font-semibold text-zinc-950">
                        <span>{c.teacherName}</span>
                        <span
                          className={`capitalize px-2 py-0.5 rounded-full text-[10px] ${
                            c.kind === 'concern'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-[#F4F5F7] text-zinc-800'
                          }`}
                        >
                          {c.kind}
                        </span>
                      </div>
                      <p className="text-neutral-600">{c.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
