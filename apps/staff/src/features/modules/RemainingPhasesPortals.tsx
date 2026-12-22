import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  HeartPulse,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  analyticsStudentTranscript,
  analyticsWorkspaceFeed,
  operationsCreateWelfareCase,
  operationsDecideAdmission,
  operationsDecideCollector,
  operationsLogHealthVisit,
  operationsReleaseStudent,
  operationsWorkspaceFeed,
  spendingCreatePo,
  spendingCreateSupplier,
  spendingDecidePo,
  spendingUpsertBudget,
  spendingWorkspaceFeed,
} from '@edutrack/api-client';
import { useActiveSchool } from '../../lib/active-school';
import { useRealtimePortalSync } from '../../lib/use-realtime-sync';
import { ModuleShell } from './ModuleShell';

function ghs(p: number) {
  return `GH₵ ${(p / 100).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ---------------------------------------------------------------------------
// Phase 10: Gate Release, Collector Passes, Admissions & Welfare/Health
// ---------------------------------------------------------------------------
export function GateWelfareAdmissionsPortal() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<'gate' | 'admissions' | 'welfare'>('gate');
  const [toast, setToast] = useState('');

  // Release form
  const [relStudentId, setRelStudentId] = useState('');
  const [relName, setRelName] = useState('');
  const [relRole, setRelRole] = useState('Mother');
  const [idVerified, setIdVerified] = useState(true);
  const [isOverride, setIsOverride] = useState(false);
  const [relNote, setRelNote] = useState('');

  // Admissions class assign
  const [admitClassId, setAdmitClassId] = useState('');

  // Welfare & Health forms
  const [welStudentId, setWelStudentId] = useState('');
  const [welCat, setWelCat] = useState('welfare');
  const [welSev, setWelSev] = useState('moderate');
  const [welSummary, setWelSummary] = useState('');
  const [hvComplaint, setHvComplaint] = useState('');
  const [hvTreatment, setHvTreatment] = useState('');

  const feedQ = useQuery({
    queryKey: ['operations', schoolId],
    queryFn: () => operationsWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  useRealtimePortalSync({ schoolId, portalQueryRoots: ['operations'] });

  const refresh = async (msg: string) => {
    setToast(msg);
    await qc.invalidateQueries({ queryKey: ['operations'] });
  };

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    );
  }
  if (feedQ.isError || !feedQ.data) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md text-center space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Operations Module Unavailable</h2>
          <p className="text-xs text-slate-500">
            {feedQ.error instanceof Error ? feedQ.error.message : 'Unable to load Operations data.'}
          </p>
        </div>
      </div>
    );
  }

  const d = feedQ.data;
  const studentOptId = relStudentId || d.students[0]?.id || '';
  const welStuId = welStudentId || d.students[0]?.id || '';
  const classOptId = admitClassId || d.classes[0]?.id || '';

  return (
    <ModuleShell
      title="Gate Release, Admissions & Welfare"
      subtitle="EduTrack School Operations"
      active="operations"
      onRefresh={() => void qc.invalidateQueries({ queryKey: ['operations'] })}
    >
      <div className="space-y-6">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setSubTab('gate')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold ${subTab === 'gate' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'}`}
          >
            <ShieldCheck className="w-4 h-4" /> Gate Release & Passes (
            {d.collectors.filter((c) => c.status === 'pending').length} pending)
          </button>
          <button
            onClick={() => setSubTab('admissions')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold ${subTab === 'admissions' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'}`}
          >
            <UserCheck className="w-4 h-4" /> Admissions Pipeline ({d.admissions.length})
          </button>
          <button
            onClick={() => setSubTab('welfare')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold ${subTab === 'welfare' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200'}`}
          >
            <HeartPulse className="w-4 h-4" /> Welfare & Sick Bay
          </button>
        </div>

        {toast && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {toast}
          </div>
        )}

        {subTab === 'gate' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Release Form */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-bold text-slate-900">Verify & Release Student at Gate</h2>
              <select
                value={studentOptId}
                onChange={(e) => setRelStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                {d.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={relName}
                  onChange={(e) => setRelName(e.target.value)}
                  placeholder="Collector full name"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  value={relRole}
                  onChange={(e) => setRelRole(e.target.value)}
                  placeholder="Relationship"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={idVerified}
                  onChange={(e) => setIdVerified(e.target.checked)}
                />
                Staff physically checked photo & Ghana Card ID
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-rose-700">
                <input
                  type="checkbox"
                  checked={isOverride}
                  onChange={(e) => setIsOverride(e.target.checked)}
                />
                Emergency override (requires written reason below)
              </label>
              <input
                value={relNote}
                onChange={(e) => setRelNote(e.target.value)}
                placeholder="Gate desk verification / override reason"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                onClick={async () => {
                  try {
                    await operationsReleaseStudent({
                      p_school: schoolId!,
                      p_student_id: studentOptId,
                      p_collector_name: relName || 'Verified Guardian',
                      p_relationship: relRole,
                      p_id_verified: idVerified,
                      p_is_override: isOverride,
                      p_gate_note: relNote,
                    });
                    setRelName('');
                    setRelNote('');
                    await refresh('Student release logged & synced to Parent Gate Pickup History.');
                  } catch (e) {
                    setToast(e instanceof Error ? e.message : 'Release blocked.');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Record Student Release
              </button>
            </div>

            {/* Parent Collector Approvals + History */}
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-bold text-slate-900">Authorised Collectors Queue</h2>
                {d.collectors.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {c.name} ({c.relationship})
                      </p>
                      <p className="text-xs text-slate-500">
                        Child: {c.studentName} · {c.phone}{' '}
                        {c.photoNote ? `· ID: ${c.photoNote}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-semibold capitalize">
                        {c.status}
                      </span>
                      {c.status === 'pending' && (
                        <>
                          <button
                            onClick={async () => {
                              await operationsDecideCollector({
                                p_school: schoolId!,
                                p_collector_id: c.id,
                                p_status: 'approved',
                              });
                              await refresh(`Approved ${c.name} for gate pickup.`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await operationsDecideCollector({
                                p_school: schoolId!,
                                p_collector_id: c.id,
                                p_status: 'rejected',
                              });
                              await refresh(`Declined ${c.name}.`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm">Recent Gate Pickup Log</h3>
                {d.pickupLogs.slice(0, 6).map((p) => (
                  <div key={p.id} className="text-xs border-b border-slate-100 pb-2">
                    <strong>{p.studentName}</strong> collected by <strong>{p.collectorName}</strong>{' '}
                    ({p.relationship}) · {p.verifiedBy}
                    {p.gateNote && <p className="text-slate-500">{p.gateNote}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {subTab === 'admissions' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900">
                Admissions Applications & One-Click Enrolment
              </h2>
              <select
                value={classOptId}
                onChange={(e) => setAdmitClassId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
              >
                {d.classes.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    Placement Class: {cl.name}
                  </option>
                ))}
              </select>
            </div>
            {d.admissions.length === 0 ? (
              <p className="text-sm text-slate-500">
                No applications submitted yet (parents can apply via School → Children).
              </p>
            ) : (
              d.admissions.map((ad) => (
                <div
                  key={ad.id}
                  className="rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {ad.childName} · Target: {ad.targetClass}
                    </p>
                    <p className="text-xs text-slate-500">
                      DOB: {ad.dateOfBirth} · {ad.gender} · Cert Ref: {ad.birthCertRef || '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-xs font-semibold capitalize">
                      {ad.status}
                    </span>
                    {ad.status !== 'admitted' && (
                      <button
                        onClick={async () => {
                          await operationsDecideAdmission({
                            p_school: schoolId!,
                            p_app_id: ad.id,
                            p_status: 'admitted',
                            p_class_id: classOptId || null,
                          });
                          await refresh(
                            `${ad.childName} admitted & enrolled directly without retyping!`,
                          );
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Admit & Enrol
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {subTab === 'welfare' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-bold text-slate-900">Confidential Welfare & Safeguarding Log</h2>
              <select
                value={welStuId}
                onChange={(e) => setWelStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              >
                {d.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={welCat}
                  onChange={(e) => setWelCat(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  <option value="welfare">Welfare Support</option>
                  <option value="safeguarding">Safeguarding</option>
                  <option value="counselling">Counselling</option>
                  <option value="financial_support">Fee Relief Support</option>
                </select>
                <select
                  value={welSev}
                  onChange={(e) => setWelSev(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="moderate">Moderate</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <textarea
                value={welSummary}
                onChange={(e) => setWelSummary(e.target.value)}
                rows={2}
                placeholder="Case observation & action plan (access-logged)…"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                onClick={async () => {
                  if (!welSummary.trim()) return;
                  await operationsCreateWelfareCase({
                    p_school: schoolId!,
                    p_student_id: welStuId,
                    p_category: welCat,
                    p_severity: welSev,
                    p_summary: welSummary,
                  });
                  setWelSummary('');
                  await refresh('Confidential welfare case saved & audited.');
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Save Welfare Record
              </button>
              <div className="pt-3 space-y-2">
                {d.welfareCases.map((w) => (
                  <div key={w.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <strong>{w.studentName}</strong> ·{' '}
                    <span className="uppercase font-semibold">{w.category}</span> ({w.severity})
                    <p className="text-slate-600 mt-1">{w.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="font-bold text-slate-900">Sick Bay & Health Visits</h2>
              <input
                value={hvComplaint}
                onChange={(e) => setHvComplaint(e.target.value)}
                placeholder="Complaint / symptoms"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={hvTreatment}
                onChange={(e) => setHvTreatment(e.target.value)}
                placeholder="Treatment / action taken"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                onClick={async () => {
                  if (!hvComplaint.trim()) return;
                  await operationsLogHealthVisit({
                    p_school: schoolId!,
                    p_student_id: welStuId,
                    p_complaint: hvComplaint,
                    p_treatment: hvTreatment || 'Observed in sick bay',
                    p_notify: true,
                  });
                  setHvComplaint('');
                  setHvTreatment('');
                  await refresh('Health visit recorded.');
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Log Sick Bay Visit
              </button>
              <div className="pt-3 space-y-2">
                {d.healthVisits.map((h) => (
                  <div key={h.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <strong>{h.studentName}</strong> — {h.complaint}
                    <p className="text-slate-600 mt-0.5">{h.treatmentNote}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </ModuleShell>
  );
}

// ---------------------------------------------------------------------------
// Phase 7: Spending Controls, Suppliers, Purchase Orders & Budgets
// ---------------------------------------------------------------------------
export function SpendingPortal() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const qc = useQueryClient();
  const [toast, setToast] = useState('');
  const [supName, setSupName] = useState('');
  const [supCat, setSupCat] = useState('Stationery');
  const [poSupId, setPoSupId] = useState('');
  const [poDept, setPoDept] = useState('Academics & Library');
  const [poDesc, setPoDesc] = useState('');
  const [poAmt, setPoAmt] = useState('');
  const [bDept, setBDept] = useState('ICT & Science Lab');
  const [bAmt, setBAmt] = useState('20000');

  const feedQ = useQuery({
    queryKey: ['spending', schoolId],
    queryFn: () => spendingWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    );
  }
  if (feedQ.isError || !feedQ.data) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md text-center space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Spending Module Unavailable</h2>
          <p className="text-xs text-slate-500">
            {feedQ.error instanceof Error ? feedQ.error.message : 'Unable to load Spending data.'}
          </p>
        </div>
      </div>
    );
  }
  const d = feedQ.data;
  const selSup = poSupId || d.suppliers[0]?.id || '';

  const done = async (msg: string) => {
    setToast(msg);
    await qc.invalidateQueries({ queryKey: ['spending'] });
  };

  return (
    <ModuleShell
      title="Spending Controls, Suppliers & Budgets"
      subtitle="EduTrack Treasury & Procurement"
      active="spending"
      onRefresh={() => void qc.invalidateQueries({ queryKey: ['spending'] })}
    >
      <div className="space-y-6">
        {toast && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            {toast}
          </div>
        )}

        {/* Department Budgets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {d.budgets.map((b) => {
            const pct =
              b.allocatedPesewas <= 0
                ? 0
                : Math.min(100, Math.round((b.committedPesewas / b.allocatedPesewas) * 100));
            return (
              <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <p className="text-xs font-semibold text-slate-500">{b.termLabel}</p>
                <h3 className="font-bold text-slate-900 mt-0.5">{b.department}</h3>
                <p className="text-lg font-bold text-blue-600 mt-2">
                  {ghs(b.committedPesewas)} / {ghs(b.allocatedPesewas)}
                </p>
                <div className="h-2 bg-slate-100 rounded-full mt-2 overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4" /> Raise Purchase Order
            </h2>
            <select
              value={selSup}
              onChange={(e) => setPoSupId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            >
              {d.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category})
                </option>
              ))}
            </select>
            <input
              value={poDept}
              onChange={(e) => setPoDept(e.target.value)}
              placeholder="Department"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              value={poDesc}
              onChange={(e) => setPoDesc(e.target.value)}
              placeholder="Purchase description"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              value={poAmt}
              onChange={(e) => setPoAmt(e.target.value)}
              placeholder="Amount (GHS)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              onClick={async () => {
                if (!selSup || !poDesc.trim()) return;
                await spendingCreatePo({
                  p_school: schoolId!,
                  p_supplier_id: selSup,
                  p_department: poDept,
                  p_description: poDesc,
                  p_total_pesewas: Math.round((Number(poAmt) || 1) * 100),
                });
                setPoDesc('');
                setPoAmt('');
                await done('Purchase Order created for approval.');
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              Submit Purchase Order
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-bold text-slate-900">Add Supplier & Budget Line</h2>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Supplier name"
                className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={supCat}
                onChange={(e) => setSupCat(e.target.value)}
                placeholder="Category"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              onClick={async () => {
                if (!supName.trim()) return;
                await spendingCreateSupplier({
                  p_school: schoolId!,
                  p_name: supName,
                  p_category: supCat,
                });
                setSupName('');
                await done('Supplier added.');
              }}
              className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
            >
              Add Supplier
            </button>
            <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
              <input
                value={bDept}
                onChange={(e) => setBDept(e.target.value)}
                placeholder="Department"
                className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                value={bAmt}
                onChange={(e) => setBAmt(e.target.value)}
                placeholder="Budget GHS"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              onClick={async () => {
                await spendingUpsertBudget({
                  p_school: schoolId!,
                  p_department: bDept,
                  p_term_label: 'Term 1 2026',
                  p_allocated_pesewas: Math.round((Number(bAmt) || 0) * 100),
                });
                await done('Department budget updated.');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              Update Budget
            </button>
          </div>
        </div>

        {/* Purchase Orders List */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-slate-900">Purchase Orders & Approval Queue</h2>
          {d.purchaseOrders.map((po) => (
            <div
              key={po.id}
              className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="font-bold text-sm text-slate-900">
                  {po.poNo} · {po.supplierName}
                </p>
                <p className="text-xs text-slate-500">
                  {po.department} · {po.description}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm">{ghs(po.totalPesewas)}</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-semibold capitalize">
                  {po.status}
                </span>
                {po.status === 'pending' && (
                  <>
                    <button
                      onClick={() =>
                        void spendingDecidePo({
                          p_school: schoolId!,
                          p_po_id: po.id,
                          p_status: 'approved',
                        }).then(() => done(`Approved ${po.poNo}`))
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() =>
                        void spendingDecidePo({
                          p_school: schoolId!,
                          p_po_id: po.id,
                          p_status: 'rejected',
                        }).then(() => done(`Rejected ${po.poNo}`))
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ModuleShell>
  );
}

// ---------------------------------------------------------------------------
// Phase 11: Analytics & Cumulative Student Transcripts
// ---------------------------------------------------------------------------
export function AnalyticsTranscriptsPortal() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const qc = useQueryClient();
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const feedQ = useQuery({
    queryKey: ['analytics', schoolId],
    queryFn: () => analyticsWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  const targetStudent = selectedStudentId || feedQ.data?.students[0]?.id || '';
  const transQ = useQuery({
    queryKey: ['transcript', schoolId, targetStudent],
    queryFn: () => analyticsStudentTranscript(schoolId!, targetStudent),
    enabled: !!schoolId && !!targetStudent,
  });

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    );
  }
  if (feedQ.isError || !feedQ.data) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md text-center space-y-2">
          <h2 className="text-sm font-bold text-slate-900">Analytics Module Unavailable</h2>
          <p className="text-xs text-slate-500">
            {feedQ.error instanceof Error ? feedQ.error.message : 'Unable to load Analytics.'}
          </p>
        </div>
      </div>
    );
  }
  const d = feedQ.data;

  return (
    <ModuleShell
      title="Cross-Portal Analytics & Transcripts"
      subtitle="EduTrack Executive Intelligence"
      active="analytics"
      onRefresh={() => void qc.invalidateQueries({ queryKey: ['analytics'] })}
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Fee Billed vs Collected</p>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {ghs(d.financialSummary.collectedPesewas)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              of {ghs(d.financialSummary.billedPesewas)} billed
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Budget Committed (POs)</p>
            <p className="text-xl font-bold text-blue-600 mt-1">
              {ghs(d.financialSummary.poCommittedPesewas)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              of {ghs(d.financialSummary.budgetAllocatedPesewas)} budgeted
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">School Store POS Revenue</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">
              {ghs(d.financialSummary.storeRevenuePesewas)}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Tracked Active Classes</p>
            <p className="text-xl font-bold text-slate-900 mt-1">{d.classPerformance.length}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Class Performance */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4" /> Class Academic Performance
            </h2>
            {d.classPerformance.map((cp) => (
              <div key={cp.className} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>
                    {cp.className} ({cp.studentCount} graded)
                  </span>
                  <span>{cp.avgScore}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full"
                    style={{ width: `${Math.min(100, Number(cp.avgScore) || 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* 14-day Attendance Trend */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4" /> Attendance Trend (Last 14 Days)
            </h2>
            {d.attendanceTrend.length === 0 ? (
              <p className="text-xs text-slate-500">No registers marked in the last 14 days.</p>
            ) : (
              d.attendanceTrend.map((row) => (
                <div
                  key={row.date}
                  className="flex justify-between text-xs border-b border-slate-100 pb-1.5"
                >
                  <span className="font-medium">{row.date}</span>
                  <span className="font-bold text-emerald-700">
                    {row.ratePct}% ({row.present}/{row.total})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Cumulative Multi-Term Student Transcript */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">Official Cumulative Student Transcript</h2>
            <div className="flex items-center gap-2">
              <select
                value={targetStudent}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
              >
                {d.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.admissionNo})
                  </option>
                ))}
              </select>
              <button
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Print Transcript
              </button>
            </div>
          </div>
          {transQ.data && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600">
                Student: <strong>{transQ.data.student.fullName}</strong> · Admission No:{' '}
                {transQ.data.student.admissionNo} · Status: {transQ.data.student.status}
              </p>
              {transQ.data.terms.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No published term results on record for this student yet.
                </p>
              ) : (
                transQ.data.terms.map((tm, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex justify-between font-bold text-sm mb-2">
                      <span>
                        {tm.termName} ({tm.academicYear})
                      </span>
                      <span className="text-blue-600">
                        Average: {tm.averageScore}% {tm.classRank ? `· Rank #${tm.classRank}` : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      {tm.subjects.map((sub, j) => (
                        <div
                          key={j}
                          className="bg-slate-50 rounded-lg px-2.5 py-1.5 flex justify-between"
                        >
                          <span>{sub.subjectName}</span>
                          <strong>
                            {sub.score} ({sub.grade})
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </ModuleShell>
  );
}
