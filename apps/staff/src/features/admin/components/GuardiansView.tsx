import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  KeyRound,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  isValidGhanaPhone,
  type CollectorAuthorization,
  type GuardianRecord,
  type LinkVerificationItem,
  type StudentRecord,
} from '../data/schoolData';

interface GuardiansViewProps {
  initialSubTab?: string | undefined;
  guardians: GuardianRecord[];
  students: StudentRecord[];
  linkQueue: LinkVerificationItem[];
  collectors: CollectorAuthorization[];
  onVerifyLink: (id: string, approve: boolean, reason?: string) => void;
  onAskLinkDetail?: (id: string, guardianName: string, note: string) => void;
  onUnlinkGuardian: (studentId: string, guardianId: string, reason: string) => void;
  onQuickLinkGuardian: (studentId: string, guardianId: string, relationship: string) => void;
  onToggleCollector: (id: string) => void;
  onRepairGuardianPhone: (guardianId: string, newPhone: string, reason?: string) => void;
  onProvisionParentApp: (guardianId: string, mode: 'provision' | 'resend' | 'block') => void;
  onToast: (msg: string) => void;
}

type GuardianSubTab = 'list' | 'verification' | 'collectors' | 'repair' | 'accounts';

export function GuardiansView({
  initialSubTab,
  guardians,
  students,
  linkQueue,
  collectors,
  onVerifyLink,
  onAskLinkDetail,
  onUnlinkGuardian,
  onQuickLinkGuardian,
  onToggleCollector,
  onRepairGuardianPhone,
  onProvisionParentApp,
  onToast,
}: GuardiansViewProps) {
  const resolveTab = (s?: string): GuardianSubTab => {
    if (s === 'verification') return 'verification';
    if (s === 'collectors') return 'collectors';
    if (s === 'repair') return 'repair';
    if (s === 'accounts') return 'accounts';
    return 'list';
  };

  const [subTab, setSubTab] = useState<GuardianSubTab>(resolveTab(initialSubTab));
  const [search, setSearch] = useState('');
  const [selectedGuardianId, setSelectedGuardianId] = useState<string | null>(null);
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [askDetailMap, setAskDetailMap] = useState<Record<string, string>>({});
  const [repairMap, setRepairMap] = useState<Record<string, string>>({});
  const [repairReasonMap, setRepairReasonMap] = useState<Record<string, string>>({});
  const [intlExceptionMap, setIntlExceptionMap] = useState<Record<string, boolean>>({});
  const [quickStudentId, setQuickStudentId] = useState(students[0]?.id ?? '');
  const [quickRelationship, setQuickRelationship] = useState('Mother');

  const pendingQueue = linkQueue.filter((l) => l.status === 'Pending');
  const filteredGuardians = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guardians.filter(
      (g) =>
        !q ||
        g.name.toLowerCase().includes(q) ||
        g.phone.toLowerCase().includes(q) ||
        g.email.toLowerCase().includes(q) ||
        g.childrenNames.some((c) => c.toLowerCase().includes(q)),
    );
  }, [guardians, search]);

  const activeGuardian =
    guardians.find((g) => g.id === selectedGuardianId) ?? filteredGuardians[0] ?? null;
  const linkedChildrenOfActive = useMemo(() => {
    if (!activeGuardian) return [];
    return students.flatMap((st) =>
      st.guardians
        .filter((lg) => lg.guardianId === activeGuardian.id)
        .map((lg) => ({
          studentId: st.id,
          name: `${st.firstName} ${st.lastName}`,
          relationship: lg.relationship,
          verified: lg.verified,
        })),
    );
  }, [activeGuardian, students]);

  const repairCandidates = guardians.filter(
    (g) => Boolean(g.contactIssue) || !isValidGhanaPhone(g.phone),
  );
  const studentsWithoutVerifiedGuardian = students.filter((s) =>
    s.guardians.every((g) => !g.verified),
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#64748B]">
            Parent App Provisioning, Verified Links, Collectors &amp; Phone Hygiene
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
            Guardians &amp; Link Verification
          </h1>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#FEF3C7] text-[#B45309] text-[13px] font-semibold">
          Rule: Parents never see a child until verified (MFA check)
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'list', label: `Guardian List (${guardians.length})` },
            { id: 'verification', label: `Link Verification (${pendingQueue.length})` },
            { id: 'collectors', label: `Collector Authorisations (${collectors.length})` },
            { id: 'repair', label: `Contact Repair (${repairCandidates.length})` },
            { id: 'accounts', label: 'Parent Accounts Control' },
          ] as { id: GuardianSubTab; label: string }[]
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

      {/* 1. Guardian List & Profile */}
      {subTab === 'list' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search guardian by name, phone, email, or child..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
              />
            </div>

            {filteredGuardians.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">No guardians recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {filteredGuardians.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGuardianId(g.id)}
                    className={`w-full py-3 px-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      activeGuardian?.id === g.id ? 'bg-[#F1EFFD]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div>
                      <p className="text-[14.5px] font-semibold text-[#0F172A]">{g.name}</p>
                      <p className="text-[13px] text-[#64748B]">
                        {g.phone} · {g.childrenNames.length} linked child(ren)
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {g.contactIssue && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#E11D48] text-xs font-semibold">
                          {g.contactIssue}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          g.appStatus === 'Active'
                            ? 'bg-[#ECFDF5] text-[#059669]'
                            : g.appStatus === 'Blocked'
                              ? 'bg-[#FFF1F2] text-[#E11D48]'
                              : 'bg-[#F3F4F8] text-[#475569]'
                        }`}
                      >
                        {g.appStatus}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-4">
            {!activeGuardian ? (
              <p className="text-sm text-[#64748B] py-10 text-center">
                Select a guardian to inspect linked children, verification state, and parent app
                access.
              </p>
            ) : (
              <>
                <div className="border-b border-[#F1F5F9] pb-3">
                  <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                    {activeGuardian.name}
                  </h2>
                  <p className="text-sm text-[#64748B]">
                    {activeGuardian.phone} {activeGuardian.email ? `· ${activeGuardian.email}` : ''}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">
                    App State: <strong>{activeGuardian.appStatus}</strong>
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[#0F172A]">Linked Children</p>
                  {linkedChildrenOfActive.length === 0 ? (
                    <p className="text-[13px] text-[#64748B]">No children linked yet.</p>
                  ) : (
                    linkedChildrenOfActive.map((ch) => (
                      <div
                        key={ch.studentId}
                        className="p-2.5 rounded-xl bg-[#F8FAFC] flex items-center justify-between gap-2 text-[13px]"
                      >
                        <div>
                          <p className="font-medium text-[#0F172A]">
                            {ch.name} ({ch.relationship})
                          </p>
                          <p className={ch.verified ? 'text-[#059669]' : 'text-[#B45309]'}>
                            {ch.verified
                              ? 'Verified — Visible in Parent App'
                              : 'Pending Verification'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUnlinkGuardian(
                              ch.studentId,
                              activeGuardian.id,
                              'Unlinked by administrator after contact review',
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#FFF1F2] text-[#E11D48] font-medium cursor-pointer"
                        >
                          Unlink (MFA)
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Quick Link Another Child */}
                {students.length > 0 && (
                  <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
                    <p className="text-[13px] font-semibold text-[#0F172A]">
                      Link Additional Child
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={quickStudentId}
                        onChange={(e) => setQuickStudentId(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px]"
                      >
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.firstName} {s.lastName} ({s.className})
                          </option>
                        ))}
                      </select>
                      <select
                        value={quickRelationship}
                        onChange={(e) => setQuickRelationship(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F4F5F8] text-[13px]"
                      >
                        <option value="Mother">Mother</option>
                        <option value="Father">Father</option>
                        <option value="Guardian">Guardian</option>
                        <option value="Aunt / Uncle">Aunt / Uncle</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!quickStudentId) return;
                        onQuickLinkGuardian(quickStudentId, activeGuardian.id, quickRelationship);
                      }}
                      className="w-full py-2 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Child Link to Queue
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* 2. Link Verification Queue */}
      {subTab === 'verification' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Link Verification Queue
              </h2>
              <p className="text-sm text-[#64748B]">
                Compare supplied guardian details beside student record. Approval requires MFA and
                unlocks Parent App access.
              </p>
            </div>
          </div>

          {pendingQueue.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-[#059669] mx-auto" />
              <p className="text-[14px] font-semibold text-[#0F172A]">No pending guardian links</p>
              <p className="text-[13px] text-[#64748B]">
                All parent link requests have been processed.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingQueue.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-xl border border-[#E4E7EC] bg-[#FAFBFD] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        {req.guardianName} ({req.relationship}) → {req.requestedStudent} (
                        {req.admissionNo})
                      </p>
                      <p className="text-[13px] text-[#64748B] mt-0.5">
                        Phone: {req.guardianPhone} · Supplied DOB: {req.suppliedDob} · Record DOB:{' '}
                        {req.actualDob} · Submitted: {req.submittedDate}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
                      Pending Check
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={rejectReasonMap[req.id] ?? ''}
                      onChange={(e) =>
                        setRejectReasonMap((m) => ({ ...m, [req.id]: e.target.value }))
                      }
                      placeholder="Rejection reason (if rejecting)..."
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E7EC] text-[13px]"
                    />
                    <input
                      type="text"
                      value={askDetailMap[req.id] ?? ''}
                      onChange={(e) => setAskDetailMap((m) => ({ ...m, [req.id]: e.target.value }))}
                      placeholder="Note to request more detail..."
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E7EC] text-[13px]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const note =
                          askDetailMap[req.id]?.trim() ||
                          'Please bring student birth certificate or ID.';
                        onAskLinkDetail?.(req.id, req.guardianName, note);
                        onToast(
                          `Requested additional verification detail from ${req.guardianName}`,
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[#334155] text-[13px] font-medium cursor-pointer"
                    >
                      Ask for Detail
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onVerifyLink(
                          req.id,
                          false,
                          rejectReasonMap[req.id]?.trim() ||
                            'Supplied details did not match student record',
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#FFF1F2] text-[#E11D48] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onVerifyLink(req.id, true)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                      Approve (MFA)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Collector Authorisations */}
      {subTab === 'collectors' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Authorised Gate Collectors
            </h2>
            <p className="text-sm text-[#64748B]">
              Controls who may collect each child at the gate, with relationship, phone, and
              validity dates.
            </p>
          </div>
          {collectors.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">
              No authorised collectors recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {collectors.map((c) => (
                <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0F172A]">
                      {c.collectorName} ({c.relationship})
                    </p>
                    <p className="text-[13px] text-[#64748B]">
                      Student: {c.studentName} · Phone: {c.phone} · Valid: {c.validFrom} →{' '}
                      {c.validTo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleCollector(c.id)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                      c.active ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}
                  >
                    {c.active ? 'Active — Tap to Suspend' : 'Inactive — Tap to Enable'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Contact Repair */}
      {subTab === 'repair' && (
        <div className="space-y-4">
          <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Contact Repair Queue ({repairCandidates.length})
              </h2>
              <p className="text-sm text-[#64748B]">
                Repair unreachable or invalid phone numbers. Phone edits trigger a fresh MFA check
                and reason log.
              </p>
            </div>
            {repairCandidates.length === 0 ? (
              <p className="text-sm text-[#059669] py-6">
                All guardian phone numbers are valid and reachable.
              </p>
            ) : (
              <div className="space-y-3">
                {repairCandidates.map((g) => (
                  <div
                    key={g.id}
                    className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E4E7EC] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[14.5px] font-semibold text-[#0F172A]">
                        {g.name} <span className="text-[#E11D48] text-[13px]">({g.phone})</span>
                      </p>
                      <label className="text-xs text-[#475569] inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(intlExceptionMap[g.id])}
                          onChange={(e) =>
                            setIntlExceptionMap((m) => ({ ...m, [g.id]: e.target.checked }))
                          }
                        />
                        International number exception
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={repairMap[g.id] ?? ''}
                        onChange={(e) => setRepairMap((m) => ({ ...m, [g.id]: e.target.value }))}
                        placeholder="New Ghana phone (+233 / 024...)"
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E7EC] text-sm"
                      />
                      <input
                        type="text"
                        value={repairReasonMap[g.id] ?? ''}
                        onChange={(e) =>
                          setRepairReasonMap((m) => ({ ...m, [g.id]: e.target.value }))
                        }
                        placeholder="Identity verification note / reason..."
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E7EC] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = (repairMap[g.id] ?? '').trim();
                          const reason =
                            (repairReasonMap[g.id] ?? '').trim() || 'Verified contact repair';
                          if (!next) {
                            onToast('Enter replacement phone number.');
                            return;
                          }
                          if (!intlExceptionMap[g.id] && !isValidGhanaPhone(next)) {
                            onToast(
                              'Invalid Ghana phone number. Tick international exception if foreign.',
                            );
                            return;
                          }
                          onRepairGuardianPhone(g.id, next, reason);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#A78BFA]" />
                        Save Phone (MFA)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {studentsWithoutVerifiedGuardian.length > 0 && (
            <section className="bg-white rounded-2xl border border-[#FECDD3] p-5 space-y-2">
              <p className="text-[14px] font-semibold text-[#9F1239] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Students Missing a Verified Guardian ({studentsWithoutVerifiedGuardian.length})
              </p>
              <div className="flex flex-wrap gap-2 text-[13px]">
                {studentsWithoutVerifiedGuardian.map((s) => (
                  <span key={s.id} className="px-2.5 py-1 rounded-lg bg-[#FFF1F2] text-[#9F1239]">
                    {s.firstName} {s.lastName} ({s.admissionNo})
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 5. Parent Account Control */}
      {subTab === 'accounts' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Parent App Account Control
            </h2>
            <p className="text-sm text-[#64748B]">
              Guardian phone numbers must be provisioned before signing in to the Parent App. Block
              or resend invites anytime.
            </p>
          </div>
          {guardians.length === 0 ? (
            <p className="text-sm text-[#64748B] py-8 text-center">
              No guardian accounts to manage.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {guardians.map((g) => (
                <div key={g.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0F172A]">{g.name}</p>
                    <p className="text-[13px] text-[#64748B]">
                      <Phone className="w-3 h-3 inline mr-1" />
                      {g.phone} · State: <strong>{g.appStatus}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onProvisionParentApp(g.id, 'provision')}
                      className="px-3 py-1.5 rounded-lg bg-[#EEF2FF] text-[#4F46E5] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Provision
                    </button>
                    <button
                      type="button"
                      onClick={() => onProvisionParentApp(g.id, 'resend')}
                      className="px-3 py-1.5 rounded-lg bg-[#F4F5F8] text-[#334155] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Resend Invite
                    </button>
                    <button
                      type="button"
                      onClick={() => onProvisionParentApp(g.id, 'block')}
                      className="px-3 py-1.5 rounded-lg bg-[#FFF1F2] text-[#E11D48] text-[13px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Block Number
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
