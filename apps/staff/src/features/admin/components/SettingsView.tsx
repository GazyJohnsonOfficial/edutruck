import { useState } from 'react';
import { KeyRound, Lock, Save, Wifi } from 'lucide-react';
import type {
  ApprovalThresholdItem,
  DataActivityRecord,
  SchoolSettingsState,
} from '../data/schoolData';

interface SettingsViewProps {
  initialSubTab?: string | undefined;
  settings: SchoolSettingsState;
  approvalThresholds: ApprovalThresholdItem[];
  dataHistory: DataActivityRecord[];
  onSaveSettings: (next: SchoolSettingsState, summary: string) => void;
  onTestIntegration: (channel: 'sms' | 'email' | 'payments') => void;
}

type SettingsSubTab =
  | 'profile'
  | 'numbering'
  | 'documents'
  | 'notifications'
  | 'parent-app'
  | 'security'
  | 'integrations'
  | 'data'
  | 'policies-readonly';

export function SettingsView({
  initialSubTab,
  settings,
  approvalThresholds,
  dataHistory,
  onSaveSettings,
  onTestIntegration,
}: SettingsViewProps) {
  const resolveTab = (s?: string): SettingsSubTab => {
    if (s === 'integrations') return 'integrations';
    if (s === 'security') return 'security';
    if (s === 'notifications') return 'notifications';
    if (s === 'documents') return 'documents';
    if (s === 'numbering') return 'numbering';
    if (s === 'parent-app') return 'parent-app';
    if (s === 'data') return 'data';
    if (s === 'policies-readonly') return 'policies-readonly';
    return 'profile';
  };

  const [subTab, setSubTab] = useState<SettingsSubTab>(resolveTab(initialSubTab));
  const [draft, setDraft] = useState<SchoolSettingsState>(settings);

  const saveGroup = (summary: string) => {
    onSaveSettings(draft, summary);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-[#64748B]">
            Operational Settings (Admin) · Academic/Attendance Policy (Headteacher) · Thresholds
            (Owner)
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-semibold text-neutral-950 tracking-[-0.025em] leading-tight">
            School Settings
          </h1>
        </div>
        <div className="px-3 py-1.5 rounded-xl bg-[#FEF3C7] text-[#B45309] text-[13px] font-medium inline-flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5" />
          Operational setting changes write old/new values &amp; verify MFA
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'profile', label: 'School Profile' },
            { id: 'numbering', label: 'Numbering' },
            { id: 'documents', label: 'Documents' },
            { id: 'notifications', label: 'Notifications' },
            { id: 'parent-app', label: 'Parent App (Operational)' },
            { id: 'security', label: 'Security' },
            { id: 'integrations', label: 'Integrations' },
            { id: 'data', label: 'Data & Retention' },
            { id: 'policies-readonly', label: 'Policies (View Only)' },
          ] as { id: SettingsSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-black text-white font-semibold'
                : 'bg-white text-neutral-700 hover:text-black shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. School Profile & Branding */}
      {subTab === 'profile' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            School Identity &amp; Branding
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#64748B] mb-1">School Name</label>
              <input
                type="text"
                value={draft.schoolName}
                onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Motto</label>
              <input
                type="text"
                value={draft.motto}
                onChange={(e) => setDraft({ ...draft, motto: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Phone</label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Official Email</label>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#64748B] mb-1">Address</label>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Logo Reference</label>
              <input
                type="text"
                value={draft.logoUploadedName}
                onChange={(e) => setDraft({ ...draft, logoUploadedName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">
                Official Stamp &amp; Signature Image Ref
              </label>
              <input
                type="text"
                value={draft.stampUploadedName}
                onChange={(e) => setDraft({ ...draft, stampUploadedName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveGroup('Updated School Profile & Branding (MFA)')}
              className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Profile (MFA)
            </button>
          </div>
        </section>
      )}

      {/* 2. Student Numbering */}
      {subTab === 'numbering' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Student Admission Numbering
          </h2>
          <p className="text-sm text-[#64748B]">
            Admission numbers are assigned sequentially and never reused.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Admission Number Format</label>
              <input
                type="text"
                value={draft.admissionFormat}
                onChange={(e) => setDraft({ ...draft, admissionFormat: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Next Sequence Number</label>
              <input
                type="number"
                value={draft.nextAdmissionSeq}
                onChange={(e) =>
                  setDraft({ ...draft, nextAdmissionSeq: Number(e.target.value) || 1 })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveGroup('Updated Student Numbering Format (MFA)')}
              className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Numbering Rules (MFA)
            </button>
          </div>
        </section>
      )}

      {/* 3. Documents */}
      {subTab === 'documents' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Documents, Letters &amp; Verification
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Document Language</label>
              <select
                value={draft.language}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    language: e.target.value as SchoolSettingsState['language'],
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              >
                <option value="English (UK)">English (UK)</option>
                <option value="English (US)">English (US)</option>
                <option value="French">French</option>
              </select>
            </div>
            <label className="flex items-center gap-2 p-3 rounded-xl bg-[#F4F5F8] cursor-pointer mt-4 sm:mt-0">
              <input
                type="checkbox"
                checked={draft.showVerificationCodeOnDocs}
                onChange={(e) =>
                  setDraft({ ...draft, showVerificationCodeOnDocs: e.target.checked })
                }
              />
              <span>Include verification QR / code on official documents</span>
            </label>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">
                Receipt &amp; Document Header
              </label>
              <input
                type="text"
                value={draft.receiptTemplateHeader}
                onChange={(e) => setDraft({ ...draft, receiptTemplateHeader: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Letter Footer Text</label>
              <input
                type="text"
                value={draft.letterTemplateFooter}
                onChange={(e) => setDraft({ ...draft, letterTemplateFooter: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveGroup('Updated Document Templates (MFA)')}
              className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Document Settings (MFA)
            </button>
          </div>
        </section>
      )}

      {/* 4. Notifications */}
      {subTab === 'notifications' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            SMS Triggers, Quiet Hours &amp; Sender Settings
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#64748B] mb-1">SMS Sender Name</label>
              <input
                type="text"
                value={draft.smsSenderName}
                onChange={(e) => setDraft({ ...draft, smsSenderName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Quiet Hours Window</label>
              <input
                type="text"
                value={draft.quietHours}
                onChange={(e) => setDraft({ ...draft, quietHours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Monthly SMS Limit</label>
              <input
                type="number"
                value={draft.smsMonthlyLimit}
                onChange={(e) =>
                  setDraft({ ...draft, smsMonthlyLimit: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Bulk SMS Sender Scope</label>
              <select
                value={draft.whoMaySendBulk}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    whoMaySendBulk: e.target.value as SchoolSettingsState['whoMaySendBulk'],
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              >
                <option value="Headteacher & Front Office">Headteacher &amp; Front Office</option>
                <option value="Headteacher Only">Headteacher Only</option>
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.smsTriggerAttendance}
                onChange={(e) => setDraft({ ...draft, smsTriggerAttendance: e.target.checked })}
              />
              Attendance Absence Alerts
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.smsTriggerReportPublished}
                onChange={(e) =>
                  setDraft({ ...draft, smsTriggerReportPublished: e.target.checked })
                }
              />
              Report Published Alert
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveGroup('Updated Notification & SMS Rules (MFA)')}
              className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Notification Rules (MFA)
            </button>
          </div>
        </section>
      )}

      {/* 5. Parent App (Operational Only) */}
      {subTab === 'parent-app' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Parent App Operational Rules
          </h2>
          <p className="text-sm text-[#64748B]">
            Administrator configures link verification rules and office contact details. Result
            visibility is decided by Headteacher policy.
          </p>
          <select
            value={draft.linkRequestRule}
            onChange={(e) =>
              setDraft({
                ...draft,
                linkRequestRule: e.target.value as SchoolSettingsState['linkRequestRule'],
              })
            }
            className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8] text-sm"
          >
            <option value="Strict DOB + Phone Match & Manual Approval">
              Strict DOB + Phone Match &amp; Manual Approval
            </option>
            <option value="Admin Verification Required">Admin Verification Required</option>
          </select>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveGroup('Updated Parent App Link Request Rule (MFA)')}
              className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Parent App Rules (MFA)
            </button>
          </div>
        </section>
      )}

      {/* 6. Security */}
      {subTab === 'security' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Password, Session &amp; Sign-In Alert Settings
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#64748B] mb-1">Min Password Length</label>
              <input
                type="number"
                min={8}
                value={draft.passwordMinLength}
                onChange={(e) =>
                  setDraft({ ...draft, passwordMinLength: Number(e.target.value) || 8 })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">
                Idle Session Timeout (mins)
              </label>
              <input
                type="number"
                min={10}
                value={draft.sessionTimeoutMins}
                onChange={(e) =>
                  setDraft({ ...draft, sessionTimeoutMins: Number(e.target.value) || 30 })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#64748B] mb-1">New Sign-In Alert Email</label>
              <input
                type="email"
                value={draft.signInAlertEmails}
                onChange={(e) => setDraft({ ...draft, signInAlertEmails: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F5F8]"
              />
            </div>
          </div>
          <p className="text-[13px] text-[#B45309]">
            MFA Mandatory Roles ({draft.mfaRequiredRoles.join(', ')}): weakening MFA scope requires
            Owner approval.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveGroup('Updated Security Settings (MFA)')}
              className="px-5 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Security Policy (MFA)
            </button>
          </div>
        </section>
      )}

      {/* 7. Integrations View & Test (Secrets Never Shown) */}
      {subTab === 'integrations' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
              Messaging &amp; Payment Provider Status
            </h2>
            <p className="text-sm text-[#64748B]">
              Administrator views provider health and runs connection tests; API keys and secrets
              are never shown.
            </p>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {(
              draft.integrations ?? [
                {
                  key: 'sms',
                  name: 'SMS Gateway',
                  provider: '',
                  status: 'Not configured',
                  lastTest: '',
                },
                {
                  key: 'email',
                  name: 'Transactional Email Provider',
                  provider: '',
                  status: 'Configured',
                  lastTest: '',
                },
                {
                  key: 'payments',
                  name: 'Payment Reconciliation Webhook',
                  provider: '',
                  status: 'Not configured',
                  lastTest: '',
                },
              ]
            ).map((intg) => (
              <div
                key={intg.key}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[14.5px] font-semibold text-[#0F172A]">{intg.name}</p>
                  <p className="text-[13px] text-[#64748B]">
                    Status: <strong>{intg.status}</strong>{' '}
                    {intg.lastTest ? `· Last test: ${intg.lastTest}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTestIntegration(intg.key as 'sms' | 'email' | 'payments')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
                  Test Provider
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. Data & Retention */}
      {subTab === 'data' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <h2 className="text-[17px] sm:text-lg font-semibold text-[#0F172A]">
            Retention &amp; Import/Export History
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="text-[#64748B]">Export &amp; Audit Retention (Years):</label>
            <input
              type="number"
              min={1}
              max={25}
              value={draft.retentionYears}
              onChange={(e) => setDraft({ ...draft, retentionYears: Number(e.target.value) || 7 })}
              className="w-24 px-3 py-1.5 rounded-xl bg-[#F4F5F8]"
            />
            <button
              type="button"
              onClick={() => saveGroup('Updated Retention Policy (MFA)')}
              className="px-4 py-1.5 rounded-xl bg-[#0F172A] text-white text-sm font-medium cursor-pointer"
            >
              Save Retention
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {dataHistory.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between text-sm">
                <span>
                  <strong>{d.type}</strong> · {d.title} ({d.rowCount} rows)
                </span>
                <span className="text-[#64748B]">
                  {d.actor} · {d.timestamp}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 9. Read-Only Policy Visibility (Headteacher / Owner) */}
      {subTab === 'policies-readonly' && (
        <section className="bg-white rounded-[22px] border border-neutral-200/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4">
          <div className="p-3 rounded-xl bg-[#EEF2FF] text-[#4338CA] text-[13px] inline-flex items-center gap-2 w-full">
            <Lock className="w-4 h-4 shrink-0" />
            Academic policy &amp; attendance policy are decided by the <strong>Headteacher</strong>;
            approval thresholds belong to the <strong>Owner</strong>.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div className="p-4 rounded-xl bg-[#F8FAFC] space-y-1">
              <p className="font-semibold text-[#0F172A]">Academic Policy (Headteacher)</p>
              <p className="text-[#475569]">Pass Mark: {draft.passMarkPercent}%</p>
              <p className="text-[#475569]">Rounding: {draft.roundingRule}</p>
              <p className="text-[#475569]">Positions: {draft.positionRule}</p>
            </div>
            <div className="p-4 rounded-xl bg-[#F8FAFC] space-y-1">
              <p className="font-semibold text-[#0F172A]">Attendance Policy (Headteacher)</p>
              <p className="text-[#475569]">Register Mode: {draft.registerMode}</p>
              <p className="text-[#475569]">Late Cut-off: {draft.lateCutoff}</p>
              <p className="text-[#475569]">Correction Window: {draft.correctionWindowMins} mins</p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[14px] font-semibold text-[#0F172A]">
              Approval Thresholds (Owner Only)
            </p>
            {approvalThresholds.map((th) => (
              <div
                key={th.id}
                className="p-3 rounded-xl border border-[#E4E7EC] flex items-center justify-between text-sm"
              >
                <span className="font-medium text-[#0F172A]">{th.label}</span>
                <span className="font-semibold text-[#475569]">{th.currentValue}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
