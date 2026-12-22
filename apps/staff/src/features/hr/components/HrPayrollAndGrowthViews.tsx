import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import type { HrWorkspaceFeed } from '@edutrack/api-client';
import {
  getSupabase,
  hrAddPayrollAdjustment,
  hrApprovePayrollRun,
  hrGeneratePayrollDraft,
  hrReleasePayslips,
  hrSaveAppraisal,
  hrSaveTrainingRecord,
  hrSubmitDetailChange,
  hrSubmitOwnLeave,
  hrUpdatePayrollSettings,
  selfUpdateAccountProfile,
} from '@edutrack/api-client';
import type { HrMfaPrompt } from './HrShell';
import { ProfileBannerEditor } from '../../../components/ProfileBannerEditor';

function formatMoney(pesewas: number): string {
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const PayrollRunsView: React.FC<{
  feed: HrWorkspaceFeed;
  onRequireMfa: (req: HrMfaPrompt) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRequireMfa, onRefresh, onToast }) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [notes, setNotes] = useState('');

  // Statutory rates state
  const [ssnitEmp, setSsnitEmp] = useState(String(feed.payrollSettings.ssnitEmployeePct));
  const [ssnitEr, setSsnitEr] = useState(String(feed.payrollSettings.ssnitEmployerPct));
  const [paye, setPaye] = useState(String(feed.payrollSettings.payeStandardPct));
  const [tier3, setTier3] = useState(String(feed.payrollSettings.tier3Pct));
  const [attDed, setAttDed] = useState(feed.payrollSettings.attendanceDeductionEnabled);

  // Adjustment entry state for locked runs
  const [adjRunId, setAdjRunId] = useState(feed.payrollRuns[0]?.id ?? '');
  const [adjMemId, setAdjMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const [adjGhs, setAdjGhs] = useState('');
  const [adjNote, setAdjNote] = useState('');

  useEffect(() => {
    setSsnitEmp(String(feed.payrollSettings.ssnitEmployeePct));
    setSsnitEr(String(feed.payrollSettings.ssnitEmployerPct));
    setPaye(String(feed.payrollSettings.payeStandardPct));
    setTier3(String(feed.payrollSettings.tier3Pct));
    setAttDed(feed.payrollSettings.attendanceDeductionEnabled);
  }, [feed.payrollSettings]);

  useEffect(() => {
    if (!adjRunId) {
      const approved = feed.payrollRuns.find((r) => r.status === 'approved' || r.status === 'paid');
      if (approved) setAdjRunId(approved.id);
    }
  }, [feed.payrollRuns, adjRunId]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Monthly Payroll &amp; Tax Rates
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Calculate staff pay for the month, review SSNIT &amp; PAYE deductions, approve the run,
          and release payslips to staff.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#1e3a5f]" /> Prepare Monthly Payroll Draft
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
              />
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Month {m}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Run notes (e.g. December Salaries + Term Bonus)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
            />
            <button
              type="button"
              onClick={() =>
                onRequireMfa({
                  title: `Generate Payroll Draft (${year}-${String(month).padStart(2, '0')})`,
                  permissionKey: 'payroll.run',
                  detail:
                    'Computes gross pay, statutory SSNIT/PAYE deductions, and net pay for active staff.',
                  onVerified: async () => {
                    await hrGeneratePayrollDraft({
                      schoolId: feed.school.id,
                      year,
                      month,
                      notes: notes || undefined,
                    });
                    setNotes('');
                    await onRefresh();
                    onToast('Monthly payroll draft generated.');
                  },
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
            >
              Generate Draft Payroll (MFA)
            </button>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-neutral-950">
              Statutory Deduction Rates (%)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-neutral-500">SSNIT Employee (%)</span>
                <input
                  type="number"
                  step="0.1"
                  value={ssnitEmp}
                  onChange={(e) => setSsnitEmp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </label>
              <label className="space-y-1">
                <span className="text-neutral-500">SSNIT Employer (%)</span>
                <input
                  type="number"
                  step="0.1"
                  value={ssnitEr}
                  onChange={(e) => setSsnitEr(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </label>
              <label className="space-y-1">
                <span className="text-neutral-500">PAYE Standard (%)</span>
                <input
                  type="number"
                  step="0.1"
                  value={paye}
                  onChange={(e) => setPaye(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </label>
              <label className="space-y-1">
                <span className="text-neutral-500">Tier 3 Provident (%)</span>
                <input
                  type="number"
                  step="0.1"
                  value={tier3}
                  onChange={(e) => setTier3(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
                />
              </label>
            </div>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#f5f6f7] cursor-pointer">
              <span>Link Staff Attendance Absence Deductions</span>
              <input
                type="checkbox"
                checked={attDed}
                onChange={(e) => setAttDed(e.target.checked)}
                className="w-4 h-4 accent-black"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                onRequireMfa({
                  title: 'Update Statutory Payroll Settings',
                  permissionKey: 'payroll.run',
                  detail: 'Updates SSNIT, PAYE, and Tier 3 deduction formulas for future drafts.',
                  onVerified: async () => {
                    await hrUpdatePayrollSettings({
                      schoolId: feed.school.id,
                      ssnitEmployeePct: Number(ssnitEmp) || 5.5,
                      ssnitEmployerPct: Number(ssnitEr) || 13.0,
                      payeStandardPct: Number(paye) || 10.0,
                      tier3Pct: Number(tier3) || 0,
                      attendanceDeductionEnabled: attDed,
                    });
                    await onRefresh();
                    onToast('Updated statutory payroll rates.');
                  },
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
            >
              Save Statutory Rates (MFA)
            </button>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-xs">
            <h2 className="text-base font-semibold text-neutral-950">
              Post Approved-Run Adjustment Entry
            </h2>
            <select
              value={adjRunId}
              onChange={(e) => setAdjRunId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
            >
              <option value="">Select Approved Run…</option>
              {feed.payrollRuns
                .filter((r) => r.status === 'approved' || r.status === 'paid')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.periodYear}-{String(r.periodMonth).padStart(2, '0')}
                  </option>
                ))}
            </select>
            <select
              value={adjMemId}
              onChange={(e) => setAdjMemId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
            >
              {feed.staff.map((s) => (
                <option key={s.membershipId} value={s.membershipId}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              value={adjGhs}
              onChange={(e) => setAdjGhs(e.target.value)}
              placeholder="Adjustment Amount (+/- GH₵)"
              className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
            />
            <input
              type="text"
              value={adjNote}
              onChange={(e) => setAdjNote(e.target.value)}
              placeholder="Audit reason for adjustment..."
              className="w-full px-3 py-2 rounded-xl bg-[#f5f6f7] outline-hidden"
            />
            <button
              type="button"
              disabled={!adjRunId || !adjMemId || !adjGhs || !adjNote.trim()}
              onClick={() =>
                onRequireMfa({
                  title: 'Post Payroll Adjustment Entry',
                  permissionKey: 'payroll.run',
                  detail:
                    'Appends a separate adjustment line to an approved immutable payroll run.',
                  onVerified: async () => {
                    await hrAddPayrollAdjustment({
                      schoolId: feed.school.id,
                      runId: adjRunId,
                      membershipId: adjMemId,
                      amountPesewas: Math.round((Number(adjGhs) || 0) * 100),
                      note: adjNote,
                    });
                    setAdjGhs('');
                    setAdjNote('');
                    await onRefresh();
                    onToast('Payroll adjustment posted.');
                  },
                })
              }
              className="w-full py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Append Adjustment Line (MFA)
            </button>
          </section>
        </div>

        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-semibold text-neutral-950">
            Payroll Runs ({feed.payrollRuns.length})
          </h2>
          {feed.payrollRuns.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No payroll runs prepared yet.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.payrollRuns.map((run) => (
                <div key={run.id} className="p-4 rounded-2xl bg-[#f5f6f7] space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-neutral-950">
                        {run.periodYear}-{String(run.periodMonth).padStart(2, '0')} ·{' '}
                        {run.headcount} Staff
                      </div>
                      <div className="text-neutral-500">
                        {run.notes || 'Monthly salary run'} · Payslips Released:{' '}
                        {run.payslipsReleasedCount}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-neutral-950">
                        {feed.profile.compensationUnlocked
                          ? formatMoney(run.totalPesewas)
                          : 'MFA Required'}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-semibold uppercase">
                        {run.status}
                      </span>
                    </div>
                  </div>

                  {feed.profile.compensationUnlocked && run.lines.length > 0 && (
                    <div className="space-y-1 max-h-48 overflow-y-auto pt-1">
                      {run.lines.map((ln) => (
                        <div
                          key={ln.id}
                          className="p-2 rounded-xl bg-white flex justify-between text-[11px]"
                        >
                          <span>
                            <strong>{ln.staffName}</strong>{' '}
                            {ln.isAdjustment ? `(Adj: ${ln.adjustmentNote})` : ''}
                          </span>
                          <span className="tabular-nums">
                            Gross {formatMoney(ln.grossPesewas)} → Net{' '}
                            <strong>{formatMoney(ln.netPesewas)}</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {run.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequireMfa({
                            title: `Approve Payroll ${run.periodYear}-${String(run.periodMonth).padStart(2, '0')}`,
                            permissionKey: 'payroll.run',
                            detail: run.includesCaller
                              ? 'Note: HR cannot self-approve a run containing their own pay.'
                              : 'Freezes payroll lines and enables payslip release.',
                            onVerified: async () => {
                              await hrApprovePayrollRun(feed.school.id, run.id);
                              await onRefresh();
                              onToast('Payroll run approved & frozen.');
                            },
                          })
                        }
                        className="px-4 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
                      >
                        Approve Run (MFA)
                      </button>
                    )}

                    {(run.status === 'approved' || run.status === 'paid') && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequireMfa({
                            title: 'Release Staff Payslips',
                            permissionKey: 'payroll.run',
                            detail:
                              'Makes official payslips visible to staff self-service portals.',
                            onVerified: async () => {
                              const cnt = await hrReleasePayslips(feed.school.id, run.id);
                              await onRefresh();
                              onToast(`Released ${cnt} payslip(s).`);
                            },
                          })
                        }
                        className="px-4 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
                      >
                        Release Payslips ({run.payslipsReleasedCount} Released)
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export const PayslipsArchiveView: React.FC<{ feed: HrWorkspaceFeed }> = ({ feed }) => (
  <div className="space-y-4">
    <div>
      <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
        Staff Payslips
      </h1>
      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
        View and print monthly payslips after payroll runs have been approved and released.
      </p>
    </div>
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
      {feed.payslips.length === 0 ? (
        <p className="py-10 text-center text-sm text-neutral-500">No payslips released yet.</p>
      ) : (
        feed.payslips.map((ps) => (
          <div
            key={ps.id}
            className="p-3.5 rounded-2xl bg-[#f5f6f7] flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <Award className="w-4 h-4 text-neutral-700" />
              <div>
                <div className="font-semibold text-neutral-950">
                  {ps.payslipNo} · {ps.staffName}
                </div>
                <div className="text-neutral-500">
                  Period {ps.periodYear}-{String(ps.periodMonth).padStart(2, '0')} · Released{' '}
                  {new Date(ps.releasedAt).toLocaleDateString()}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-neutral-950">
                Net: {ps.netPesewas > 0 ? formatMoney(ps.netPesewas) : 'MFA Required'}
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1 rounded-full bg-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3 h-3" /> Print
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  </div>
);

export const AppraisalsView: React.FC<{
  feed: HrWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [memId, setMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const [cycle, setCycle] = useState(`${new Date().getFullYear()} Annual Review`);
  const [status, setStatus] = useState<'pending' | 'in_review' | 'completed' | 'overdue'>(
    'completed',
  );
  const [rating, setRating] = useState('4');
  const [notes, setNotes] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Staff Appraisals &amp; Reviews
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Keep track of yearly staff performance reviews, ratings, and manager notes.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950">Record Appraisal</h2>
          <select
            value={memId}
            onChange={(e) => setMemId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          >
            {feed.staff.map((s) => (
              <option key={s.membershipId} value={s.membershipId}>
                {s.fullName}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={cycle}
            onChange={(e) => setCycle(e.target.value)}
            placeholder="Appraisal Cycle"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
            >
              <option value="pending">Pending</option>
              <option value="in_review">In Review</option>
              <option value="completed">Completed</option>
              <option value="overdue">Overdue</option>
            </select>
            <input
              type="number"
              min={1}
              max={5}
              step="0.5"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              placeholder="Rating / 5"
              className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
            />
          </div>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Objectives, manager review & feedback..."
            className="w-full p-3.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <button
            type="button"
            disabled={!memId || !cycle.trim()}
            onClick={async () => {
              try {
                await hrSaveAppraisal({
                  schoolId: feed.school.id,
                  membershipId: memId,
                  cycle,
                  status,
                  rating: Number(rating) || undefined,
                  notes: notes || undefined,
                });
                setNotes('');
                await onRefresh();
                onToast('Staff appraisal saved.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to save appraisal', 'error');
              }
            }}
            className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
          >
            Save Appraisal
          </button>
        </section>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-base font-semibold text-neutral-950">
            Appraisal Records ({feed.appraisals.length})
          </h2>
          {feed.appraisals.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">No appraisal records yet.</p>
          ) : (
            feed.appraisals.map((ap) => (
              <div key={ap.id} className="p-3.5 rounded-2xl bg-[#f5f6f7] text-xs space-y-1">
                <div className="flex justify-between font-semibold text-neutral-950">
                  <span>
                    {ap.staffName} · {ap.cycle}
                  </span>
                  <span className="capitalize">
                    {ap.status} {ap.rating !== null ? `(${ap.rating}/5)` : ''}
                  </span>
                </div>
                {ap.notes && <p className="text-neutral-600">{ap.notes}</p>}
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};

export const TrainingView: React.FC<{
  feed: HrWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [memId, setMemId] = useState(feed.staff[0]?.membershipId ?? '');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [hours, setHours] = useState('4');
  const [certRef, setCertRef] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Staff Training
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Log workshops, professional courses, hours completed, and training certificates.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#1e3a5f]" /> Log Training Record
          </h2>
          <select
            value={memId}
            onChange={(e) => setMemId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          >
            {feed.staff.map((s) => (
              <option key={s.membershipId} value={s.membershipId}>
                {s.fullName}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Course / Workshop Title"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <input
            type="text"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="Training Provider / Institution"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="CPD Hours"
              className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
            />
            <input
              type="text"
              value={certRef}
              onChange={(e) => setCertRef(e.target.value)}
              placeholder="Certificate #"
              className="px-3 py-2.5 rounded-xl bg-[#f5f6f7] outline-hidden"
            />
          </div>
          <button
            type="button"
            disabled={!memId || !title.trim()}
            onClick={async () => {
              try {
                await hrSaveTrainingRecord({
                  schoolId: feed.school.id,
                  membershipId: memId,
                  title,
                  provider,
                  hours: Number(hours) || 0,
                  certificateRef: certRef,
                  status: 'completed',
                });
                setTitle('');
                setProvider('');
                setCertRef('');
                await onRefresh();
                onToast('Training record logged.');
              } catch (err) {
                onToast(
                  err instanceof Error ? err.message : 'Unable to log training record',
                  'error',
                );
              }
            }}
            className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
          >
            Save Training Record
          </button>
        </section>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-base font-semibold text-neutral-950">
            Training Log ({feed.trainingRecords.length})
          </h2>
          {feed.trainingRecords.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No training records logged yet.
            </p>
          ) : (
            feed.trainingRecords.map((tr) => (
              <div
                key={tr.id}
                className="p-3.5 rounded-2xl bg-[#f5f6f7] flex justify-between text-xs"
              >
                <div>
                  <div className="font-semibold text-neutral-950">
                    {tr.title} · {tr.staffName}
                  </div>
                  <div className="text-neutral-500">
                    {tr.provider || 'Internal'} · {tr.hours} hrs{' '}
                    {tr.certificateRef ? `· Ref ${tr.certificateRef}` : ''}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold capitalize h-fit">
                  {tr.status}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};

export const HrAuditView: React.FC<{ feed: HrWorkspaceFeed; onExportCsv: () => void }> = ({
  feed,
  onExportCsv,
}) => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Activity Log &amp; Exports
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Download your staff directory as CSV and review every recorded HR change.
        </p>
      </div>
      <button
        type="button"
        onClick={onExportCsv}
        className="px-4 py-2 bg-[#1e3a5f] hover:bg-[#162d4a] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Upload className="w-3.5 h-3.5" /> Export Staff Directory CSV
      </button>
    </div>
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
      {feed.auditLogs.length === 0 ? (
        <p className="py-10 text-center text-sm text-neutral-500">No HR audit events yet.</p>
      ) : (
        feed.auditLogs.map((a) => (
          <div key={a.id} className="p-3 rounded-2xl bg-[#f5f6f7] flex justify-between text-xs">
            <span>
              <strong>{a.action}</strong> on {a.tableName} · {a.actorName}
            </span>
            <span className="text-neutral-400">{new Date(a.at).toLocaleString()}</span>
          </div>
        ))
      )}
    </section>
  </div>
);

export const HrAccountView: React.FC<{
  feed: HrWorkspaceFeed;
  heldRoles?: Array<{ key: string; name: string }>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onGlobalSignOut?: () => Promise<void>;
}> = ({ feed, heldRoles = [], onRefresh, onToast, onGlobalSignOut }) => {
  const [fullName, setFullName] = useState(feed.profile.fullName);
  const [phone, setPhone] = useState(feed.profile.phone);
  const [savingProfile, setSavingProfile] = useState(false);

  const [factors, setFactors] = useState<
    Array<{ id: string; friendlyName: string; status: string }>
  >([]);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrSvg: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [leaveTypeId, setLeaveTypeId] = useState(feed.leaveTypes[0]?.id ?? '');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveHandover, setLeaveHandover] = useState('');

  const [changeField, setChangeField] = useState('emergency_contact');
  const [changeValue, setChangeValue] = useState('');
  const [changeReason, setChangeReason] = useState('');

  useEffect(() => {
    setFullName(feed.profile.fullName);
    setPhone(feed.profile.phone);
    if (!leaveTypeId && feed.leaveTypes[0]?.id) {
      setLeaveTypeId(feed.leaveTypes[0].id);
    }
  }, [feed.profile.fullName, feed.profile.phone, feed.leaveTypes, leaveTypeId]);

  useEffect(() => {
    void getSupabase()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!data) return;
        setFactors(
          (data.totp ?? []).map((f) => ({
            id: f.id,
            friendlyName: f.friendly_name ?? 'Authenticator App',
            status: f.status,
          })),
        );
      })
      .catch(() => {});
  }, []);

  const myStaffRecord =
    feed.staff.find((s) => s.membershipId === feed.profile.membershipId) ?? null;
  const myEntitlements = feed.leaveEntitlements.filter(
    (e) => e.membershipId === feed.profile.membershipId,
  );
  const myLeaveRequests = feed.leaveRequests.filter(
    (l) => l.membershipId === feed.profile.membershipId,
  );
  const myPayslips = feed.payslips.filter((p) => p.membershipId === feed.profile.membershipId);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await selfUpdateAccountProfile({
        schoolId: feed.school.id,
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
      });
      await onRefresh();
      onToast('Account profile updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const supabase = getSupabase();
      const factorId = enrollData?.factorId ?? factors[0]?.id;
      if (!factorId) throw new Error('Enroll MFA first.');
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !ch) throw chErr ?? new Error('Challenge failed');
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code: totpCode.trim(),
      });
      if (vErr) throw vErr;
      await supabase.auth.refreshSession();
      const { data: refreshedFactors } = await supabase.auth.mfa.listFactors();
      if (refreshedFactors) {
        setFactors(
          (refreshedFactors.totp ?? []).map((f) => ({
            id: f.id,
            friendlyName: f.friendly_name ?? 'Authenticator App',
            status: f.status,
          })),
        );
      }
      setEnrollData(null);
      setTotpCode('');
      await onRefresh();
      onToast('MFA verified & session elevated to AAL2.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'MFA verification failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
            My Account
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your profile photo, cover banner, contact details, security, leave requests, and
            payslips.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-lg bg-slate-100 text-[#1e3a5f] text-xs font-semibold">
            Session: {feed.profile.aal.toUpperCase()}
          </span>
          {onGlobalSignOut && (
            <button
              type="button"
              onClick={() => void onGlobalSignOut()}
              className="px-3.5 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
            >
              Sign Out All Devices
            </button>
          )}
        </div>
      </div>

      <ProfileBannerEditor
        schoolId={feed.school.id}
        fullName={feed.profile.fullName}
        email={feed.profile.email}
        schoolName={feed.school.name}
        roleLabel={heldRoles.length > 0 ? heldRoles.map((r) => r.name).join(', ') : 'HR Manager'}
        avatarUrl={feed.profile.avatarUrl}
        bannerUrl={feed.profile.bannerUrl}
        accentButtonClass="bg-[#1e3a5f] hover:bg-[#162d4a]"
        onRefresh={onRefresh}
        onToast={onToast}
      />

      {/* Row 1: Account Details & Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-5 text-xs">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">
                Account &amp; Role Information
              </h2>
              <p className="text-slate-500 mt-0.5">
                Your employment role and personal details recorded at {feed.school.name}.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Assigned Roles</div>
                <div className="font-semibold text-slate-950 mt-0.5 truncate">
                  {heldRoles.length > 0 ? heldRoles.map((r) => r.name).join(', ') : 'HR Manager'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Employee No. &amp; Department</div>
                <div className="font-semibold text-slate-950 mt-0.5 truncate">
                  {myStaffRecord?.employeeNo || '—'} · {myStaffRecord?.department || 'General'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Job Title &amp; Contract</div>
                <div className="font-semibold text-slate-950 mt-0.5 capitalize truncate">
                  {myStaffRecord?.jobTitle || 'Staff'} ({myStaffRecord?.contractType ?? 'permanent'}
                  )
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Two-Factor Security (MFA)</div>
                <div className="font-semibold text-slate-950 mt-0.5">
                  {feed.profile.mfaEnabled ? 'Enabled' : 'Not set up'}
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="pt-4 border-t border-slate-100 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-950">
              Update Name &amp; Contact Phone
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-600 font-medium">Full Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-[#1e3a5f]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 font-medium">Contact Phone (E.164 / Ghana)</span>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+233240000000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-[#1e3a5f]"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingProfile || fullName.trim().length < 2}
              className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              {savingProfile ? 'Saving…' : 'Save Account Details'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-5 text-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-950 inline-flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1e3a5f]" /> Two-Factor Authentication (MFA)
              </h2>
              <span className="px-2.5 py-0.5 rounded bg-slate-100 text-[#1e3a5f] font-semibold">
                {feed.profile.aal.toUpperCase()}
              </span>
            </div>
            <p className="text-slate-500">
              Protect payroll approvals, salary records, and personal exports with an authenticator
              app.
            </p>
            {factors.length === 0 && !enrollData && (
              <button
                type="button"
                onClick={async () => {
                  const { data, error } = await getSupabase().auth.mfa.enroll({
                    factorType: 'totp',
                    friendlyName: 'HR Authenticator',
                  });
                  if (error || !data) onToast(error?.message ?? 'Failed to enroll MFA', 'error');
                  else
                    setEnrollData({
                      factorId: data.id,
                      qrSvg: data.totp.qr_code,
                      secret: data.totp.secret,
                    });
                }}
                className="px-4 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
              >
                Enroll TOTP Authenticator
              </button>
            )}
            {enrollData && (
              <form
                onSubmit={(e) => void handleVerifyMfa(e)}
                className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  {enrollData.qrSvg && (
                    <img
                      src={enrollData.qrSvg}
                      alt="Authenticator QR code"
                      className="w-24 h-24 rounded-xl bg-white p-1 border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-slate-950">Scan QR or Copy Secret</div>
                    <div className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 break-all">
                      {enrollData.secret}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer"
                  >
                    Activate MFA
                  </button>
                </div>
              </form>
            )}
            {factors.length > 0 && !enrollData && feed.profile.aal !== 'aal2' && (
              <form
                onSubmit={(e) => void handleVerifyMfa(e)}
                className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="font-semibold text-slate-900">
                  Verify Authenticator Session (AAL2)
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit TOTP"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verify Code
                  </button>
                </div>
              </form>
            )}
            {factors.map((f) => (
              <div
                key={f.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center"
              >
                <span className="font-medium text-slate-900">
                  {f.friendlyName} ({f.status})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await getSupabase().auth.mfa.unenroll({ factorId: f.id });
                    setFactors((prev) => prev.filter((x) => x.id !== f.id));
                    onToast('Removed MFA factor.');
                  }}
                  className="text-rose-600 inline-flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-semibold text-slate-950 inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#1e3a5f]" /> Change Password
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (12+ chars)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-[#1e3a5f]"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-[#1e3a5f]"
              />
            </div>
            {confirmPassword && newPassword !== confirmPassword && (
              <p className="text-rose-600">Passwords do not match.</p>
            )}
            <button
              type="button"
              disabled={newPassword.length < 12 || newPassword !== confirmPassword}
              onClick={async () => {
                const { error } = await getSupabase().auth.updateUser({ password: newPassword });
                if (error) onToast(error.message, 'error');
                else {
                  setNewPassword('');
                  setConfirmPassword('');
                  onToast('Password updated.');
                }
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Update Password
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Personal Leave & Record Changes / Payslips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 text-xs">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">
                My Leave Balances &amp; Request Leave
              </h2>
              <p className="text-slate-500 mt-0.5">
                Check remaining days and submit time-off requests for approval.
              </p>
            </div>
            {myEntitlements.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {myEntitlements.map((e) => (
                  <div key={e.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">{e.leaveTypeName}</div>
                    <div className="text-sm font-bold text-slate-950">
                      {e.remainingDays} days left
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={leaveTypeId}
                onChange={(e) => setLeaveTypeId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              >
                <option value="">Leave Type…</option>
                {feed.leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <input
                type="date"
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Reason for leave request..."
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <input
                type="text"
                value={leaveHandover}
                onChange={(e) => setLeaveHandover(e.target.value)}
                placeholder="Cover / handover note (optional)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
            </div>
            {myLeaveRequests.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                {myLeaveRequests.slice(0, 3).map((lr) => (
                  <div key={lr.id} className="p-2.5 rounded-xl bg-slate-50 flex justify-between">
                    <span>
                      {lr.leaveTypeName} ({lr.startsOn} → {lr.endsOn})
                    </span>
                    <span className="capitalize font-semibold text-[#1e3a5f]">{lr.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={!leaveStart || !leaveEnd || leaveReason.trim().length < 3}
            onClick={async () => {
              try {
                await hrSubmitOwnLeave({
                  schoolId: feed.school.id,
                  leaveTypeId: leaveTypeId || undefined,
                  startsOn: leaveStart,
                  endsOn: leaveEnd,
                  reason: leaveReason,
                  handoverNote: leaveHandover || undefined,
                });
                setLeaveStart('');
                setLeaveEnd('');
                setLeaveReason('');
                setLeaveHandover('');
                await onRefresh();
                onToast('Leave request submitted.');
              } catch (err) {
                onToast(
                  err instanceof Error ? err.message : 'Unable to submit leave request',
                  'error',
                );
              }
            }}
            className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            Submit Leave Request
          </button>
        </section>

        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 text-xs">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">
                Employment Record Update &amp; Payslips
              </h2>
              <p className="text-slate-500 mt-0.5">
                Request updates to bank details, emergency contacts, or qualifications and view your
                payslips.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={changeField}
                onChange={(e) => setChangeField(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              >
                <option value="emergency_contact">Emergency Contact</option>
                <option value="bank_account">Bank Account Details</option>
                <option value="qualifications">Qualifications</option>
                <option value="ssnit_tin">SSNIT / GRA TIN</option>
                <option value="other">Other Employment Record</option>
              </select>
              <input
                type="text"
                value={changeValue}
                onChange={(e) => setChangeValue(e.target.value)}
                placeholder="Requested new value..."
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <input
                type="text"
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="Reason (optional)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
            </div>
            <button
              type="button"
              disabled={!changeValue.trim()}
              onClick={async () => {
                try {
                  await hrSubmitDetailChange({
                    schoolId: feed.school.id,
                    fieldName: changeField,
                    requestedValue: changeValue,
                    reason: changeReason || undefined,
                  });
                  setChangeValue('');
                  setChangeReason('');
                  await onRefresh();
                  onToast('Employment detail change request submitted.');
                } catch (err) {
                  onToast(
                    err instanceof Error ? err.message : 'Unable to submit change request',
                    'error',
                  );
                }
              }}
              className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Submit Detail Request
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-950">
              My Released Payslips ({myPayslips.length})
            </h3>
            {myPayslips.length === 0 ? (
              <p className="text-slate-500">No payslips released to your account yet.</p>
            ) : (
              myPayslips.map((ps) => (
                <div
                  key={ps.id}
                  className="p-3 rounded-xl bg-slate-50 flex justify-between items-center"
                >
                  <span>
                    <strong>{ps.payslipNo}</strong> · {ps.periodYear}-
                    {String(ps.periodMonth).padStart(2, '0')}
                  </span>
                  <span className="font-bold text-slate-950">{formatMoney(ps.netPesewas)}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
