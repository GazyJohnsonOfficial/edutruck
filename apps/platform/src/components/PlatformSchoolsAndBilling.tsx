import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { PlatformWorkspaceFeed } from '@edutrack/api-client';
import {
  platformBillingAction,
  platformCreateSchool,
  platformFourEyesSubmit,
  platformUpdateSchoolLifecycle,
} from '@edutrack/api-client';

const ghs = (p: number) =>
  `GH₵ ${(p / 100).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type SchoolItem = PlatformWorkspaceFeed['schools'][number];

const ONBOARDING_LABELS: Array<[string, string, string]> = [
  ['ownerInvited', 'Owner invited & setup initiated', 'Platform'],
  ['profileConfirmed', 'School profile & branding confirmed', 'Owner'],
  ['structureReady', 'Academic calendar & classes ready', 'Admin'],
  ['staffCreated', 'Staff accounts & roles assigned', 'Admin'],
  ['studentsImported', 'Students & guardians imported', 'Admin'],
  ['guardiansVerified', 'Guardian links verified', 'Admin'],
  ['smsTested', 'SMS sender approved & tested', 'Platform & School'],
  ['paymentTested', 'Payment webhook tested', 'Platform & School'],
  ['parentAppTested', 'Parent App tested on phones', 'School'],
  ['goLiveApproved', 'Final Platform Go-Live approved', 'Platform'],
];

interface Props {
  area: 'schools' | 'billing';
  feed: PlatformWorkspaceFeed;
  selectedSchoolId: string;
  onSelectSchoolId: (id: string) => void;
  busy: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => void;
}

export const PlatformSchoolsAndBilling: React.FC<Props> = ({
  area,
  feed,
  selectedSchoolId,
  onSelectSchoolId,
  busy,
  onRunAction,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [profileTab, setProfileTab] = useState<
    'overview' | 'checklist' | 'lifecycle' | 'modules' | 'billing' | 'parent'
  >('overview');

  // Create School Wizard Modal
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wName, setWName] = useState('');
  const [wCode, setWCode] = useState('');
  const [wType, setWType] = useState('combined');
  const [wRegion, setWRegion] = useState('Greater Accra');
  const [wDistrict, setWDistrict] = useState('Accra Metro');
  const [wAdminName, setWAdminName] = useState('');
  const [wAdminEmail, setWAdminEmail] = useState('');
  const [wPlan, setWPlan] = useState<'starter' | 'standard' | 'enterprise'>('standard');
  const [wReason, setWReason] = useState('Verified onboarding agreement');

  // 4-Eyes Lifecycle request form
  const [suspendReason, setSuspendReason] = useState('');

  // Billing forms
  const [invAmt, setInvAmt] = useState('1500.00');
  const [invPeriod, setInvPeriod] = useState('Term 2 2026 Subscription');
  const [invNote, setInvNote] = useState('');
  const [smsTopup, setSmsTopup] = useState('2500');

  const schools = feed.schools.filter((s) => {
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.shortCode.toLowerCase().includes(q) ||
      s.region.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const activeSchool: SchoolItem | null =
    feed.schools.find((s) => s.id === selectedSchoolId) ?? feed.schools[0] ?? null;

  if (area === 'billing') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { key: 'starter', price: 'GH₵ 750/mo', students: '300 students', sms: '1,500 SMS/mo' },
            {
              key: 'standard',
              price: 'GH₵ 1,500/mo',
              students: '1,000 students',
              sms: '5,000 SMS/mo',
            },
            {
              key: 'enterprise',
              price: 'GH₵ 3,500/mo',
              students: 'Unlimited',
              sms: '20,000 SMS/mo',
            },
          ].map((pl) => (
            <div key={pl.key} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-400">
                {pl.key} Plan
              </div>
              <div className="text-xl font-bold text-white mt-1">{pl.price}</div>
              <div className="text-xs text-slate-400 mt-1">
                {pl.students} · {pl.sms}
              </div>
            </div>
          ))}
        </div>

        {activeSchool && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-teal-400" />
                School Billing & Credits — {activeSchool.name}
              </h2>
              <p className="text-xs text-slate-400">
                Append-only EduTrack SaaS ledger (separate from parent school fee collections).
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={invAmt}
                  onChange={(e) => setInvAmt(e.target.value)}
                  placeholder="Amount (GH₵)"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <input
                  value={invPeriod}
                  onChange={(e) => setInvPeriod(e.target.value)}
                  placeholder="Period / Description"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                value={invNote}
                onChange={(e) => setInvNote(e.target.value)}
                placeholder="Ledger note / Payment reference"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onRunAction(
                      () =>
                        platformBillingAction({
                          p_school: activeSchool.id,
                          p_action: 'issue_invoice',
                          p_amount_pesewas: Math.round((Number(invAmt) || 0) * 100),
                          p_period_label: invPeriod,
                          p_note: invNote || 'Issued subscription invoice',
                        }).then(() => undefined),
                      `Issued SaaS invoice for ${activeSchool.name}.`,
                    )
                  }
                  className="rounded-xl bg-teal-500 px-3 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Issue Invoice
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onRunAction(
                      () =>
                        platformBillingAction({
                          p_school: activeSchool.id,
                          p_action: 'record_payment',
                          p_amount_pesewas: Math.round((Number(invAmt) || 0) * 100),
                          p_period_label: invPeriod,
                          p_note: invNote || 'Recorded school SaaS settlement',
                        }).then(() => undefined),
                      `Recorded payment from ${activeSchool.name}.`,
                    )
                  }
                  className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Record School Payment
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onRunAction(
                      () =>
                        platformBillingAction({
                          p_school: activeSchool.id,
                          p_action: 'issue_credit',
                          p_amount_pesewas: Math.round((Number(invAmt) || 0) * 100),
                          p_period_label: invPeriod,
                          p_note: invNote || 'Billing credit adjustment',
                        }).then(() => undefined),
                      'Billing credit posted.',
                    )
                  }
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Post Credit
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <h2 className="text-sm font-bold text-white">SMS Credits & Sender Allowance</h2>
              <p className="text-xs text-slate-400">
                Remaining credits:{' '}
                <strong className="text-white">
                  {activeSchool.smsCreditsRemaining.toLocaleString()}
                </strong>{' '}
                / {activeSchool.smsQuota.toLocaleString()} monthly quota · Sender ID:{' '}
                <span className="font-mono text-teal-300">{activeSchool.senderId}</span> (
                {activeSchool.senderApproved ? 'Approved' : 'Pending Approval'})
              </p>
              <div className="flex gap-2">
                <input
                  value={smsTopup}
                  onChange={(e) => setSmsTopup(e.target.value)}
                  placeholder="SMS credits to add"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onRunAction(
                      () =>
                        platformBillingAction({
                          p_school: activeSchool.id,
                          p_action: 'add_sms_credits',
                          p_sms_credits: Math.max(100, Number(smsTopup) || 1000),
                          p_note: `Topped up ${smsTopup} SMS credits`,
                        }).then(() => undefined),
                      'SMS credits added.',
                    )
                  }
                  className="rounded-xl bg-sky-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Add SMS Credits
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-800 text-sm font-bold text-white">
            Platform SaaS Invoices & Credits Ledger
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950 text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-2.5">Ref</th>
                <th className="px-4 py-2.5">School</th>
                <th className="px-4 py-2.5">Period</th>
                <th className="px-4 py-2.5">Kind</th>
                <th className="px-4 py-2.5">Amount</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {feed.invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No platform billing entries yet.
                  </td>
                </tr>
              ) : (
                feed.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-300">{inv.invoiceNo}</td>
                    <td className="px-4 py-2.5 font-semibold text-white">{inv.schoolName}</td>
                    <td className="px-4 py-2.5 text-slate-300">{inv.periodLabel}</td>
                    <td className="px-4 py-2.5 capitalize">{inv.kind}</td>
                    <td className="px-4 py-2.5 font-bold text-white">{ghs(inv.amountPesewas)}</td>
                    <td className="px-4 py-2.5 capitalize text-teal-300">{inv.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Schools Area
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, region..."
              className="rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          >
            <option value="all">All States</option>
            {['setup', 'trial', 'active', 'read_only', 'suspended', 'archived'].map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Create School Wizard
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* School List */}
        <div className="space-y-2.5">
          {schools.map((s) => {
            const active = activeSchool?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSchoolId(s.id)}
                className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer ${
                  active
                    ? 'border-teal-500 bg-slate-900'
                    : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-teal-400" />
                    <span>{s.name}</span>
                  </div>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-slate-800 text-teal-300">
                    {s.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Code: <span className="font-mono text-slate-300">{s.shortCode}</span> · {s.region}{' '}
                  · {s.planKey}
                </div>
                <div className="text-[11px] text-slate-500 mt-1.5">
                  {s.studentCount} students · {s.staffCount} staff · {s.parentCount} guardians
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected School Profile Tabs */}
        {activeSchool && (
          <div className="xl:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">{activeSchool.name}</h2>
                <p className="text-xs text-slate-400">
                  Short Code: <span className="font-mono">{activeSchool.shortCode}</span> · Type:{' '}
                  {activeSchool.schoolType} · Plan:{' '}
                  <span className="capitalize">{activeSchool.planKey}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['overview', 'Overview'],
                    ['checklist', 'Onboarding Checklist'],
                    ['lifecycle', 'Lifecycle & 4-Eyes'],
                    ['modules', 'Modules'],
                    ['parent', 'Parent App'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProfileTab(k)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      profileTab === k
                        ? 'bg-teal-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {profileTab === 'overview' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <span className="text-slate-400">Status</span>
                  <div className="text-sm font-bold text-white uppercase mt-1">
                    {activeSchool.status}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <span className="text-slate-400">Active Students</span>
                  <div className="text-sm font-bold text-white mt-1">
                    {activeSchool.studentCount}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <span className="text-slate-400">Staff Accounts</span>
                  <div className="text-sm font-bold text-white mt-1">{activeSchool.staffCount}</div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <span className="text-slate-400">Verified Guardians</span>
                  <div className="text-sm font-bold text-white mt-1">
                    {activeSchool.parentCount}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-4 rounded-xl bg-slate-950 border border-slate-800 p-3 text-slate-300">
                  Contact: {activeSchool.email || 'Not set'} · {activeSchool.phone || 'Not set'} ·{' '}
                  {activeSchool.district}, {activeSchool.region}
                </div>
              </div>
            )}

            {profileTab === 'checklist' && (
              <div className="space-y-2">
                <p className="text-xs text-slate-400">
                  Track each school’s go-live readiness step without accessing private student
                  records:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ONBOARDING_LABELS.map(([key, label, owner]) => {
                    const done = Boolean(activeSchool.onboardingSteps?.[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void onRunAction(
                            () =>
                              platformUpdateSchoolLifecycle({
                                p_school: activeSchool.id,
                                p_status: activeSchool.status as 'trial' | 'active',
                                p_plan_key: activeSchool.planKey as
                                  'starter' | 'standard' | 'enterprise',
                                p_parent_flags: activeSchool.parentAppFlags,
                                p_modules: activeSchool.modules,
                                p_onboarding_steps: {
                                  ...activeSchool.onboardingSteps,
                                  [key]: !done,
                                },
                                p_reason: `Toggled onboarding step ${key}`,
                              }).then(() => undefined),
                            `Updated onboarding step: ${label}`,
                          )
                        }
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left text-xs cursor-pointer ${
                          done
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-slate-800 bg-slate-950 text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{label}</div>
                          <div className="text-[10px] opacity-70">Owner: {owner}</div>
                        </div>
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${done ? 'text-emerald-400' : 'text-slate-600'}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {profileTab === 'lifecycle' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(['setup', 'trial', 'active', 'read_only'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={busy || activeSchool.status === st}
                      onClick={() =>
                        void onRunAction(
                          () =>
                            platformUpdateSchoolLifecycle({
                              p_school: activeSchool.id,
                              p_status: st,
                              p_plan_key: activeSchool.planKey as
                                'starter' | 'standard' | 'enterprise',
                              p_parent_flags: activeSchool.parentAppFlags,
                              p_modules: activeSchool.modules,
                              p_reason: `Platform transition to ${st}`,
                            }).then(() => undefined),
                          `${activeSchool.name} moved to ${st}.`,
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold uppercase cursor-pointer ${
                        activeSchool.status === st
                          ? 'bg-teal-500 text-slate-950'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      Set {st.replace('_', '-')}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 space-y-3">
                  <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" /> Four-Eyes Sensitive State Change (Suspend /
                    Archive)
                  </div>
                  <p className="text-[11px] text-rose-300">
                    Per platform governance, suspending or archiving a school cannot execute
                    unilaterally — it enters the 4-Eyes queue for a second platform administrator
                    (`reviewer@edutrack.local`) to approve.
                  </p>
                  <input
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Required reason for suspension/archival..."
                    className="w-full rounded-xl border border-rose-500/40 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy || !suspendReason.trim()}
                      onClick={() =>
                        void onRunAction(async () => {
                          await platformFourEyesSubmit({
                            p_school: activeSchool.id,
                            p_action_type: 'suspend_school',
                            p_reason: suspendReason,
                          });
                          setSuspendReason('');
                        }, 'Suspension submitted to 4-Eyes queue for second approver.')
                      }
                      className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 cursor-pointer"
                    >
                      Submit Suspend (4-Eyes)
                    </button>
                    <button
                      type="button"
                      disabled={busy || !suspendReason.trim()}
                      onClick={() =>
                        void onRunAction(async () => {
                          await platformFourEyesSubmit({
                            p_school: activeSchool.id,
                            p_action_type: 'archive_school',
                            p_reason: suspendReason,
                          });
                          setSuspendReason('');
                        }, 'Archive request submitted to 4-Eyes queue.')
                      }
                      className="rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Submit Archive (4-Eyes)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {profileTab === 'modules' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Enable or disable modules for {activeSchool.name}. Switching a module off hides it
                  from both Staff Portal and Parent App while retaining historical data.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['academics', 'Academics & Marks'],
                      ['finance', 'Fees & Treasury'],
                      ['store', 'School Store'],
                      ['admissions', 'Admissions Funnel'],
                      ['hr', 'HR & Payroll'],
                      ['welfare', 'Welfare & Gate'],
                    ] as const
                  ).map(([key, label]) => {
                    const enabled = Boolean(activeSchool.modules?.[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void onRunAction(
                            () =>
                              platformUpdateSchoolLifecycle({
                                p_school: activeSchool.id,
                                p_status: activeSchool.status as 'trial' | 'active',
                                p_plan_key: activeSchool.planKey as
                                  'starter' | 'standard' | 'enterprise',
                                p_parent_flags: activeSchool.parentAppFlags,
                                p_modules: { ...activeSchool.modules, [key]: !enabled },
                                p_reason: `Toggled module ${key} -> ${!enabled}`,
                              }).then(() => undefined),
                            `${label} ${!enabled ? 'enabled' : 'disabled'} for ${activeSchool.name}.`,
                          )
                        }
                        className={`p-3 rounded-xl border text-left text-xs cursor-pointer ${
                          enabled
                            ? 'border-teal-500/40 bg-teal-500/10 text-teal-100'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="font-bold">{label}</div>
                        <div className="text-[10px] mt-1">
                          {enabled ? 'ON · Live' : 'OFF · Hidden'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {profileTab === 'parent' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-400">
                  Changes here update `schools.settings.parentApp`, immediately read by
                  `parent_workspace_feed` in the Flutter Android/iOS Mobile App & Web PWA.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['enableAttendance', 'Attendance'],
                      ['enableResults', 'Results & Cards'],
                      ['enableFees', 'Fees & Receipts'],
                      ['enableNotices', 'Notices'],
                      ['enableMessages', 'Messages'],
                      ['enableCalendar', 'Calendar'],
                      ['enableStore', 'School Store'],
                      ['enableGate', 'Gate Collectors'],
                      ['paused', 'Emergency Pause'],
                    ] as const
                  ).map(([key, label]) => {
                    const checked = Boolean(activeSchool.parentAppFlags?.[key]);
                    const isPause = key === 'paused';
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void onRunAction(
                            () =>
                              platformUpdateSchoolLifecycle({
                                p_school: activeSchool.id,
                                p_status: activeSchool.status as 'trial' | 'active',
                                p_plan_key: activeSchool.planKey as
                                  'starter' | 'standard' | 'enterprise',
                                p_parent_flags: { ...activeSchool.parentAppFlags, [key]: !checked },
                                p_modules: activeSchool.modules,
                                p_reason: `Parent app flag ${key} -> ${!checked}`,
                              }).then(() => undefined),
                            `Updated ${label} for ${activeSchool.name}.`,
                          )
                        }
                        className={`rounded-xl border p-2.5 text-left text-xs cursor-pointer ${
                          isPause
                            ? checked
                              ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                              : 'border-slate-800 bg-slate-950 text-slate-300'
                            : checked
                              ? 'border-teal-500/40 bg-teal-500/10 text-teal-100'
                              : 'border-slate-800 bg-slate-950 text-slate-500'
                        }`}
                      >
                        <div className="font-semibold flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3 h-3" /> {label}
                        </div>
                        <div className="text-[10px] mt-1">{checked ? 'Enabled' : 'Disabled'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create School Wizard Modal */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Onboard New Isolated School</h3>
                <p className="text-xs text-slate-400">
                  Provisions isolated `school_id`, roles, 3-term Ghana calendar, SMS quota & owner
                  invitation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                value={wName}
                onChange={(e) => setWName(e.target.value)}
                placeholder="School Name *"
                className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <input
                value={wCode}
                onChange={(e) => setWCode(e.target.value.toUpperCase())}
                placeholder="Short Code (e.g. RIDGE01)"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white font-mono"
              />
              <select
                value={wType}
                onChange={(e) => setWType(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="combined">Combined Basic & JHS</option>
                <option value="basic">Basic / Primary</option>
                <option value="jhs">Junior High (JHS)</option>
                <option value="shs">Senior High (SHS)</option>
              </select>
              <input
                value={wRegion}
                onChange={(e) => setWRegion(e.target.value)}
                placeholder="Region"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <input
                value={wDistrict}
                onChange={(e) => setWDistrict(e.target.value)}
                placeholder="District"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <input
                value={wAdminName}
                onChange={(e) => setWAdminName(e.target.value)}
                placeholder="First Owner / Admin Name *"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <input
                type="email"
                value={wAdminEmail}
                onChange={(e) => setWAdminEmail(e.target.value)}
                placeholder="Owner Email *"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
              <select
                value={wPlan}
                onChange={(e) => setWPlan(e.target.value as 'starter' | 'standard' | 'enterprise')}
                className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="starter">Starter — GH₵ 750/mo (1,500 SMS)</option>
                <option value="standard">Standard — GH₵ 1,500/mo (5,000 SMS)</option>
                <option value="enterprise">Enterprise — GH₵ 3,500/mo (20,000 SMS)</option>
              </select>
              <input
                value={wReason}
                onChange={(e) => setWReason(e.target.value)}
                placeholder="Reason / Onboarding reference"
                className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !wName.trim() || !wAdminName.trim() || !wAdminEmail.trim()}
                onClick={() =>
                  void onRunAction(async () => {
                    const r = await platformCreateSchool({
                      p_name: wName,
                      p_admin_name: wAdminName,
                      p_admin_email: wAdminEmail,
                      p_plan_key: wPlan,
                      ...(wCode.trim() ? { p_short_code: wCode.trim() } : {}),
                      p_school_type: wType,
                      p_region: wRegion,
                      p_district: wDistrict,
                      p_reason: wReason,
                    });
                    setWizardOpen(false);
                    setWName('');
                    setWCode('');
                    setWAdminName('');
                    setWAdminEmail('');
                    onSelectSchoolId(r.schoolId);
                  }, `Onboarded isolated tenant & queued owner invite.`)
                }
                className="rounded-xl bg-teal-500 hover:bg-teal-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                Create Isolated School
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
