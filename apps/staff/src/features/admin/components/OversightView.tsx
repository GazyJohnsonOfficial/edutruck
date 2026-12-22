import { useMemo, useState } from 'react';
import { Download, HelpCircle, Send } from 'lucide-react';
import { DataQualityView } from './DataQualityView';
import type {
  AuditLogEntry,
  GuardianRecord,
  SchoolClass,
  StudentRecord,
  SupportRequestItem,
} from '../data/schoolData';

interface OversightViewProps {
  initialSubTab?: string | undefined;
  students: StudentRecord[];
  classes: SchoolClass[];
  guardians: GuardianRecord[];
  auditLogs: AuditLogEntry[];
  supportRequests: SupportRequestItem[];
  onAssignClass: (studentId: string, classId: string) => void;
  onQuickLinkGuardian: (studentId: string, guardianId: string) => void;
  onVerifyExistingGuardian: (studentId: string, guardianId: string) => void;
  onMergeDuplicate: (keepId: string, removeId: string) => void;
  onRenewDocument: (studentId: string, docId: string) => void;
  onRequestDocReupload: (studentName: string, docTitle: string) => void;
  onMfaExportGuard: (title: string, rowCount: number, runDownload: () => void) => void;
  onCreateSupportRequest: (input: { pagePath: string; subject: string; details: string }) => void;
}

type OversightSubTab = 'data-quality' | 'audit' | 'support';

export function OversightView({
  initialSubTab,
  students,
  classes,
  guardians,
  auditLogs,
  supportRequests,
  onAssignClass,
  onQuickLinkGuardian,
  onVerifyExistingGuardian,
  onMergeDuplicate,
  onRenewDocument,
  onRequestDocReupload,
  onMfaExportGuard,
  onCreateSupportRequest,
}: OversightViewProps) {
  const resolveTab = (s?: string): OversightSubTab => {
    if (s === 'audit') return 'audit';
    if (s === 'support') return 'support';
    return 'data-quality';
  };

  const [subTab, setSubTab] = useState<OversightSubTab>(resolveTab(initialSubTab));

  // Audit filter state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModule, setAuditModule] = useState('All');
  const [auditUser, setAuditUser] = useState('All');

  // Support form state
  const [supSubject, setSupSubject] = useState('');
  const [supPage, setSupPage] = useState('/app/admin');
  const [supDetails, setSupDetails] = useState('');

  const uniqueUsers = useMemo(() => Array.from(new Set(auditLogs.map((a) => a.user))), [auditLogs]);
  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter(
      (a) =>
        (auditModule === 'All' || a.module === auditModule) &&
        (auditUser === 'All' || a.user === auditUser) &&
        (!q || a.action.toLowerCase().includes(q) || a.detail.toLowerCase().includes(q)),
    );
  }, [auditLogs, auditModule, auditUser, auditSearch]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] font-medium text-[#64748B]">
          Data Quality Checks, Own-Scope Audit History &amp; Platform Support Requests
        </p>
        <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
          Oversight &amp; Data Quality
        </h1>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'data-quality', label: 'Data Quality Checks' },
            { id: 'audit', label: `Audit Log (${auditLogs.length})` },
            { id: 'support', label: `Support Requests (${supportRequests.length})` },
          ] as { id: OversightSubTab; label: string }[]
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

      {subTab === 'data-quality' && (
        <DataQualityView
          students={students}
          classes={classes}
          guardians={guardians}
          onAssignClass={onAssignClass}
          onQuickLinkGuardian={onQuickLinkGuardian}
          onVerifyExistingGuardian={onVerifyExistingGuardian}
          onMergeDuplicate={onMergeDuplicate}
          onRenewDocument={onRenewDocument}
          onRequestDocReupload={onRequestDocReupload}
        />
      )}

      {subTab === 'audit' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
                Scoped Audit Log
              </h2>
              <p className="text-[13px] text-[#64748B]">
                Activity on records and users managed by the School Administrator.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onMfaExportGuard('Audit Log CSV Export', filteredAudit.length, () => {
                  const csv = [
                    'Timestamp,User,Module,Action,Detail,Device',
                    ...filteredAudit.map(
                      (l) =>
                        `"${l.timestamp}","${l.user}","${l.module}","${l.action}","${l.detail}","${l.device ?? ''}"`,
                    ),
                  ].join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'edutrack-admin-audit.csv';
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                });
              }}
              className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Audit CSV (Logged)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#F4F5F8]">
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search action or record..."
              className="px-3 py-1.5 rounded-lg bg-white text-sm"
            />
            <select
              value={auditModule}
              onChange={(e) => setAuditModule(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white text-sm"
            >
              <option value="All">All Modules</option>
              <option value="Students">Students</option>
              <option value="Guardians">Guardians</option>
              <option value="Users & Roles">Users &amp; Roles</option>
              <option value="Settings">Settings</option>
              <option value="Comms">Comms</option>
            </select>
            <select
              value={auditUser}
              onChange={(e) => setAuditUser(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white text-sm"
            >
              <option value="All">All Actors</option>
              {uniqueUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {filteredAudit.map((l) => (
              <div
                key={l.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="px-2 py-0.5 rounded bg-[#F4F5F8] text-xs font-medium mr-2">
                    {l.module}
                  </span>
                  <span className="font-semibold text-[#0F172A]">{l.action}</span>
                  <p className="text-[#475569] mt-0.5">{l.detail}</p>
                </div>
                <div className="text-right text-xs text-[#64748B] tabular-nums">
                  <p className="font-medium text-[#0F172A]">{l.user}</p>
                  <p>
                    {l.timestamp}
                    {l.device ? ` · ${l.device}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {subTab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A] inline-flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#5B3DF5]" />
              Submit Platform Support Request
            </h2>
            <input
              type="text"
              value={supSubject}
              onChange={(e) => setSupSubject(e.target.value)}
              placeholder="Issue summary..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <input
              type="text"
              value={supPage}
              onChange={(e) => setSupPage(e.target.value)}
              placeholder="Page URL or area (e.g. /app/admin?tab=students)"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <textarea
              rows={4}
              value={supDetails}
              onChange={(e) => setSupDetails(e.target.value)}
              placeholder="Describe the problem or request..."
              className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (!supSubject.trim() || !supDetails.trim()) return;
                onCreateSupportRequest({
                  pagePath: supPage.trim() || '/app/admin',
                  subject: supSubject.trim(),
                  details: supDetails.trim(),
                });
                setSupSubject('');
                setSupDetails('');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send Support Request
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-3">
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Support Ticket History ({supportRequests.length})
            </h2>
            {supportRequests.length === 0 ? (
              <p className="text-sm text-[#64748B] py-8 text-center">
                No support requests logged yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {supportRequests.map((sr) => (
                  <div
                    key={sr.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-[14.5px] font-semibold text-[#0F172A]">{sr.subject}</p>
                      <p className="text-[13px] text-[#64748B]">
                        {sr.pagePath} · {sr.details}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#4F46E5] text-xs font-semibold">
                      {sr.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
