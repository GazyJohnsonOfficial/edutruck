import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  KeyRound,
  LifeBuoy,
  Lock,
  Megaphone,
  Rocket,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { PlatformWorkspaceFeed } from '@edutrack/api-client';
import {
  getSupabase,
  platformBillingAction,
  platformFourEyesDecide,
  platformFourEyesSubmit,
  platformOpsAction,
  platformSupportAction,
} from '@edutrack/api-client';

interface Props {
  area: 'modules' | 'people' | 'support' | 'compliance' | 'operations' | 'settings';
  feed: PlatformWorkspaceFeed;
  selectedSchoolId: string;
  busy: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => void;
}

const ROLE_DESCRIPTIONS: Array<[string, string, string]> = [
  ['platform_owner', 'Platform Owner', 'All governance rights + approving other platform roles'],
  ['platform_admin', 'Platform Administrator', 'Schools, plans, modules, templates, notices'],
  ['support_engineer', 'Support Engineer', 'Support tickets, 4h read-only grants (no billing)'],
  ['billing_officer', 'Billing Officer', 'Plans, SaaS invoices, credits, SMS allowances'],
  ['ops_engineer', 'Operations Engineer', 'Health, queues, releases, backups'],
  ['security_officer', 'Security Officer', 'Audit logs, MFA/session monitoring, incidents'],
  ['auditor', 'Auditor', 'Read-only across platform views & immutable audit log'],
];

export const PlatformGovernanceAndOps: React.FC<Props> = ({
  area,
  feed,
  selectedSchoolId,
  busy,
  onRunAction,
}) => {
  const activeSchool =
    feed.schools.find((s) => s.id === selectedSchoolId) ?? feed.schools[0] ?? null;

  // Mfa enrollment helper
  const [mfaSecret, setMfaSecret] = useState<{ factorId: string; qr: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  // Support grant & ticket state
  const [grantScope, setGrantScope] = useState('settings');
  const [grantReason, setGrantReason] = useState('');
  const [grantUnmask, setGrantUnmask] = useState(false);
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketCat, setTicketCat] = useState<
    'sign_in' | 'import' | 'report_card' | 'fees' | 'sms' | 'app'
  >('app');

  // Ops / Release / Notice / Incident / App pause state
  const [relVer, setRelVer] = useState('v1.2.1');
  const [relNote, setRelNote] = useState('');
  const [pauseMsg, setPauseMsg] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [incTitle, setIncTitle] = useState('');
  const [incBody, setIncBody] = useState('');
  const [isoResult, setIsoResult] = useState<{
    rlsProtectedTables: number;
    unprotectedTables: number;
    passed: boolean;
  } | null>(null);

  const exportAuditCsv = () => {
    const rows = [
      ['ID', 'Time', 'Actor', 'Role', 'School', 'Action', 'Summary', 'Reason', 'Approver'],
      ...feed.auditLog.map((a) => [
        a.id,
        a.createdAt,
        a.actorEmail,
        a.actorRole,
        a.schoolName ?? 'Platform',
        a.action,
        a.summary,
        a.reason,
        a.approverEmail,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edutrack-platform-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (area === 'people') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Platform Team */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-400" /> Platform Team & Isolated Realm
            </h2>
            <p className="text-xs text-slate-400">
              Platform users live in `public.platform_admins`, separated from school staff roles.
            </p>
            <div className="divide-y divide-slate-800">
              {feed.platformUsers.map((u) => (
                <div key={u.userId} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-white">{u.fullName}</div>
                    <div className="text-slate-400">{u.email}</div>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-teal-500/15 border border-teal-500/30 px-2.5 py-0.5 text-[10px] font-bold text-teal-300">
                      {u.roleKey}
                    </span>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      MFA {u.mfaEnforced ? 'Required' : 'Optional'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* TOTP MFA Setup & Verification */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400" /> Platform Second-Factor Security (TOTP MFA)
            </h2>
            <p className="text-xs text-slate-400">
              SMS OTP is blocked for Platform staff to prevent SIM-swap exposure. Enrol or verify an
              authenticator app below.
            </p>
            {!mfaSecret ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onRunAction(async () => {
                    const supabase = getSupabase();
                    const { data: list } = await supabase.auth.mfa.listFactors();
                    if (list?.totp?.[0]) {
                      setMfaSecret({
                        factorId: list.totp[0].id,
                        qr: 'Already enrolled — enter current 6-digit code to elevate AAL2',
                      });
                      return;
                    }
                    const { data, error } = await supabase.auth.mfa.enroll({
                      factorType: 'totp',
                      friendlyName: 'Platform Authenticator',
                    });
                    if (error) throw error;
                    setMfaSecret({ factorId: data.id, qr: data.totp.uri });
                  }, 'Authenticator challenge ready.')
                }
                className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                Enrol / Verify Authenticator App
              </button>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 font-mono text-[10px] break-all text-teal-300">
                  {mfaSecret.qr}
                </div>
                <div className="flex gap-2">
                  <input
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="6-digit authenticator code"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                  <button
                    type="button"
                    disabled={busy || mfaCode.length < 6}
                    onClick={() =>
                      void onRunAction(async () => {
                        const supabase = getSupabase();
                        const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({
                          factorId: mfaSecret.factorId,
                        });
                        if (chErr) throw chErr;
                        const { error: vErr } = await supabase.auth.mfa.verify({
                          factorId: mfaSecret.factorId,
                          challengeId: ch.id,
                          code: mfaCode,
                        });
                        if (vErr) throw vErr;
                        setMfaSecret(null);
                        setMfaCode('');
                      }, 'Session elevated to MFA (AAL2).')
                    }
                    className="rounded-xl bg-teal-500 px-3.5 py-2 font-semibold text-slate-950 cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Four-Eyes Approval Queue */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Four-Eyes Governance Queue</h3>
          <p className="text-xs text-slate-400">
            Sensitive actions (suspend/archive school, emergency break-glass, global app pause)
            require a DIFFERENT administrator (`reviewer@edutrack.local`) to approve.
          </p>
          {feed.fourEyesQueue.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No pending 4-eyes requests.</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {feed.fourEyesQueue.map((r) => {
                const isSelf = r.requestedBy === feed.me.userId;
                return (
                  <div
                    key={r.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white capitalize">
                        {r.actionType.replace('_', ' ')} {r.schoolName ? `· ${r.schoolName}` : ''}
                      </div>
                      <div className="text-slate-400">
                        Reason: {r.reason} · Requested by {r.requestedByEmail}
                      </div>
                    </div>
                    {r.status === 'pending' ? (
                      isSelf ? (
                        <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                          Awaiting 2nd Approver (Self-approval blocked)
                        </span>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  platformFourEyesDecide({
                                    p_req_id: r.id,
                                    p_decision: 'approve',
                                  }).then(() => undefined),
                                '4-Eyes action approved and executed.',
                              )
                            }
                            className="rounded-lg bg-emerald-500 px-3 py-1 font-semibold text-slate-950 cursor-pointer"
                          >
                            Approve & Execute
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  platformFourEyesDecide({
                                    p_req_id: r.id,
                                    p_decision: 'reject',
                                  }).then(() => undefined),
                                '4-Eyes request rejected.',
                              )
                            }
                            className="rounded-lg bg-rose-500/20 text-rose-200 px-3 py-1 font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )
                    ) : (
                      <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] capitalize text-slate-300">
                        {r.status} {r.approvedByEmail ? `by ${r.approvedByEmail}` : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 7 Platform Role Templates */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-bold text-white mb-3">Platform Role Permission Model</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {ROLE_DESCRIPTIONS.map(([key, name, desc]) => (
              <div key={key} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="font-bold text-white">{name}</div>
                <div className="font-mono text-[10px] text-teal-400">{key}</div>
                <div className="text-slate-400 mt-1">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (area === 'support') {
    return (
      <div className="space-y-6">
        {activeSchool && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" /> Scoped Read-Only Support Grant —{' '}
                {activeSchool.name}
              </h2>
              <p className="text-xs text-slate-400">
                Grants expire automatically after 4 hours and write a dual log entry into both
                Platform Audit and {activeSchool.name}’s school audit log.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  value={grantScope}
                  onChange={(e) => setGrantScope(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  <option value="settings">Scope: Settings</option>
                  <option value="students">Scope: Students</option>
                  <option value="academics">Scope: Academics</option>
                  <option value="fees">Scope: Fees</option>
                  <option value="messaging">Scope: Messaging</option>
                </select>
                <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={grantUnmask}
                    onChange={(e) => setGrantUnmask(e.target.checked)}
                    className="accent-teal-400"
                  />
                  Unmask Phones
                </label>
              </div>
              <textarea
                rows={2}
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="Documented support ticket / reason *"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !grantReason.trim()}
                  onClick={() =>
                    void onRunAction(async () => {
                      await platformSupportAction({
                        p_school: activeSchool.id,
                        p_action: 'grant',
                        p_reason: grantReason,
                        p_scope_area: grantScope,
                        p_unmask: grantUnmask,
                      });
                      setGrantReason('');
                    }, '4-hour dual-audited support grant activated.')
                  }
                  className="rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Open 4h Support Grant
                </button>
                <button
                  type="button"
                  disabled={busy || !grantReason.trim()}
                  onClick={() =>
                    void onRunAction(async () => {
                      await platformFourEyesSubmit({
                        p_school: activeSchool.id,
                        p_action_type: 'break_glass',
                        p_reason: grantReason,
                        p_payload: { scope: grantScope },
                      });
                      setGrantReason('');
                    }, 'Emergency Break-Glass submitted to 4-Eyes approver.')
                  }
                  className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Request 1h Break-Glass (4-Eyes)
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <LifeBuoy className="w-4 h-4 text-sky-400" /> Log Support Ticket
              </h2>
              <select
                value={ticketCat}
                onChange={(e) =>
                  setTicketCat(
                    e.target.value as 'sign_in' | 'import' | 'report_card' | 'fees' | 'sms' | 'app',
                  )
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="sign_in">Sign-In / MFA</option>
                <option value="import">Excel Import</option>
                <option value="report_card">Report Cards</option>
                <option value="fees">Fees & Payments</option>
                <option value="sms">SMS Delivery</option>
                <option value="app">Parent App</option>
              </select>
              <input
                value={ticketSubj}
                onChange={(e) => setTicketSubj(e.target.value)}
                placeholder="Ticket subject (no personal student names) *"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={busy || !ticketSubj.trim()}
                onClick={() =>
                  void onRunAction(async () => {
                    await platformSupportAction({
                      p_school: activeSchool.id,
                      p_action: 'create_ticket',
                      p_category: ticketCat,
                      p_subject: ticketSubj,
                      p_reason: 'Logged by support engineer',
                    });
                    setTicketSubj('');
                  }, 'Support ticket created.')
                }
                className="rounded-xl bg-sky-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                Create Ticket
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">Support Grants History</h3>
            {feed.supportGrants.map((g) => (
              <div
                key={g.id}
                className="py-2 border-b border-slate-800 text-xs flex justify-between"
              >
                <div>
                  <div className="font-bold text-white">
                    {g.schoolName} · {g.scopeArea} {g.isBreakGlass ? '(Break-Glass)' : ''}
                  </div>
                  <div className="text-slate-400">{g.reason}</div>
                </div>
                <span className="text-amber-300 font-semibold">{g.status}</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">Open & Recent Tickets</h3>
            {feed.supportTickets.length === 0 ? (
              <p className="text-xs text-slate-500">No support tickets logged.</p>
            ) : (
              feed.supportTickets.map((t) => (
                <div
                  key={t.id}
                  className="py-2 border-b border-slate-800 text-xs flex justify-between items-center"
                >
                  <div>
                    <div className="font-bold text-white">
                      {t.subject} ({t.schoolName})
                    </div>
                    <div className="text-slate-400 uppercase">
                      {t.category} · {t.status}
                    </div>
                  </div>
                  {t.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () =>
                            platformSupportAction({
                              p_school: t.schoolId,
                              p_action: 'resolve_ticket',
                              p_ticket_id: t.id,
                            }).then(() => undefined),
                          'Ticket resolved.',
                        )
                      }
                      className="rounded-lg bg-emerald-500/20 text-emerald-300 px-2.5 py-1 font-semibold cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (area === 'compliance') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-white">
              Tenant Isolation & Row-Level Security Check
            </h2>
            <p className="text-xs text-slate-400">
              Scans PostgreSQL tables to verify deny-by-default isolation across all school schemas.
            </p>
            {isoResult && (
              <p
                className={`text-xs font-bold mt-2 ${isoResult.passed ? 'text-emerald-400' : 'text-rose-400'}`}
              >
                Result: {isoResult.rlsProtectedTables} RLS tables verified ·{' '}
                {isoResult.unprotectedTables} unprotected ({isoResult.passed ? 'PASS' : 'FAIL'})
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void onRunAction(async () => {
                const res = await platformOpsAction({ p_action: 'isolation_check' });
                setIsoResult({
                  rlsProtectedTables: res.rlsProtectedTables ?? 0,
                  unprotectedTables: res.unprotectedTables ?? 0,
                  passed: Boolean(res.passed),
                });
              }, 'Automated tenant isolation check complete.')
            }
            className="rounded-xl bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
          >
            Run Live Isolation Check
          </button>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Immutable Platform Audit Log</h3>
              <p className="text-xs text-slate-400">
                Blocked from UPDATE/DELETE at database trigger level.
              </p>
            </div>
            <button
              type="button"
              onClick={exportAuditCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Audit CSV
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950 text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">School</th>
                <th className="px-4 py-2.5">Summary</th>
                <th className="px-4 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {feed.auditLog.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 text-white font-semibold">{a.actorEmail}</td>
                  <td className="px-4 py-2.5 font-mono text-teal-300">{a.action}</td>
                  <td className="px-4 py-2.5 text-slate-300">{a.schoolName ?? 'Platform'}</td>
                  <td className="px-4 py-2.5 text-slate-400">{a.summary}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (area === 'operations') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Outbox Queued</div>
            <div className="text-2xl font-bold text-white mt-1">
              {feed.queueHealth.outboxPending}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Outbox Delivered</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              {feed.queueHealth.outboxSent}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Failed SMS / Emails</div>
            <div className="text-2xl font-bold text-rose-400 mt-1">
              {feed.queueHealth.outboxFailed}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">Pending Payment Webhooks</div>
            <div className="text-2xl font-bold text-amber-300 mt-1">
              {feed.queueHealth.webhooksPending}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Parent App Version & Emergency Switch */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-teal-400" /> Parent Mobile App Global Controls
            </h2>
            <p className="text-xs text-slate-400">
              Latest: <strong className="text-white">{feed.appControls.latestVersion}</strong> · Min
              Supported: {feed.appControls.minSupportedVersion} · Status:{' '}
              {feed.appControls.globalPaused ? 'PAUSED' : 'ONLINE'}
            </p>
            <input
              value={pauseMsg}
              onChange={(e) => setPauseMsg(e.target.value)}
              placeholder="Parent app maintenance / pause notice..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              disabled={busy || !pauseMsg.trim()}
              onClick={() =>
                void onRunAction(async () => {
                  await platformFourEyesSubmit({
                    p_school: null,
                    p_action_type: 'pause_app',
                    p_reason: pauseMsg,
                    p_payload: { paused: !feed.appControls.globalPaused, message: pauseMsg },
                  });
                  setPauseMsg('');
                }, 'Global App Pause change sent to 4-Eyes approver.')
              }
              className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
            >
              {feed.appControls.globalPaused
                ? 'Request Resume App (4-Eyes)'
                : 'Request Emergency Pause (4-Eyes)'}
            </button>
          </div>

          {/* Log Release & Approve School Sender ID */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Rocket className="w-4 h-4 text-sky-400" /> Deploy Release & SMS Sender Approval
            </h2>
            <div className="flex gap-2">
              <input
                value={relVer}
                onChange={(e) => setRelVer(e.target.value)}
                placeholder="Version e.g. v1.2.1"
                className="w-32 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                value={relNote}
                onChange={(e) => setRelNote(e.target.value)}
                placeholder="Release summary *"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !relNote.trim()}
                onClick={() =>
                  void onRunAction(async () => {
                    await platformOpsAction({
                      p_action: 'log_release',
                      p_title: relVer,
                      p_body: relNote,
                      p_extra: 'all',
                    });
                    setRelNote('');
                  }, `Release ${relVer} recorded.`)
                }
                className="rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                Log Release
              </button>
              {activeSchool && !activeSchool.senderApproved && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onRunAction(
                      () =>
                        platformBillingAction({
                          p_school: activeSchool.id,
                          p_action: 'approve_sender',
                          p_note: `Approved SMS Sender ${activeSchool.senderId}`,
                        }).then(() => undefined),
                      `Approved SMS Sender ID for ${activeSchool.name}.`,
                    )
                  }
                  className="rounded-xl bg-sky-400 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Approve Sender ID ({activeSchool.senderId})
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Modules / Settings view
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-teal-400" /> Platform Notice & Maintenance Window
        </h2>
        <input
          value={noticeTitle}
          onChange={(e) => setNoticeTitle(e.target.value)}
          placeholder="Notice / Maintenance title *"
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        />
        <textarea
          rows={3}
          value={noticeBody}
          onChange={(e) => setNoticeBody(e.target.value)}
          placeholder="Message to school owners & administrators *"
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        />
        <button
          type="button"
          disabled={busy || !noticeTitle.trim() || !noticeBody.trim()}
          onClick={() =>
            void onRunAction(async () => {
              await platformOpsAction({
                p_action: 'publish_notice',
                p_title: noticeTitle,
                p_body: noticeBody,
              });
              setNoticeTitle('');
              setNoticeBody('');
            }, 'Platform notice published.')
          }
          className="rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
        >
          Send Platform Notice
        </button>
        <div className="pt-2 space-y-2">
          {feed.notices.slice(0, 4).map((n) => (
            <div key={n.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs">
              <div className="font-bold text-white">{n.title}</div>
              <div className="text-slate-400 mt-0.5">{n.body}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-rose-400" /> Security & Operations Incidents
        </h2>
        <input
          value={incTitle}
          onChange={(e) => setIncTitle(e.target.value)}
          placeholder="Incident headline (no student/parent PII) *"
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        />
        <textarea
          rows={2}
          value={incBody}
          onChange={(e) => setIncBody(e.target.value)}
          placeholder="Affected services & mitigation notes *"
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        />
        <button
          type="button"
          disabled={busy || !incTitle.trim() || !incBody.trim()}
          onClick={() =>
            void onRunAction(async () => {
              await platformOpsAction({
                p_action: 'open_incident',
                p_title: incTitle,
                p_body: incBody,
                p_extra: 'sev2',
              });
              setIncTitle('');
              setIncBody('');
            }, 'Security/operations incident logged.')
          }
          className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Open Incident Record
        </button>
        <div className="pt-2 space-y-2">
          {feed.incidents.length === 0 ? (
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> No open platform incidents.
            </p>
          ) : (
            feed.incidents.map((i) => (
              <div
                key={i.id}
                className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs"
              >
                <div className="font-bold text-white">
                  {i.title} ({i.severity.toUpperCase()})
                </div>
                <div className="text-slate-400 mt-0.5">{i.summary}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
