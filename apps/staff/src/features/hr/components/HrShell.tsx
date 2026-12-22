import React, { useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

export type HrNavTab =
  | 'dashboard'
  | 'directory'
  | 'documents'
  | 'leave'
  | 'attendance'
  | 'payroll'
  | 'payslips'
  | 'appraisals'
  | 'training'
  | 'audit'
  | 'account';

export interface HrMfaPrompt {
  title: string;
  detail: string;
  permissionKey: string;
  onVerified: () => Promise<void>;
}

const TAB_SUMMARY: Record<HrNavTab, { title: string; summary: string }> = {
  dashboard: {
    title: 'Overview',
    summary: 'Quick snapshot of active staff, leave requests, attendance, and payroll.',
  },
  directory: {
    title: 'Staff Directory',
    summary: 'View and edit staff contact info, departments, contracts, and salaries.',
  },
  documents: {
    title: 'Documents',
    summary: 'Store contracts, ID cards, certificates, and track expiring files.',
  },
  leave: {
    title: 'Leave & Holidays',
    summary: 'Approve or decline time-off requests, set leave days, and mark holidays.',
  },
  attendance: {
    title: 'Staff Attendance',
    summary: 'Log daily check-in times, late arrivals, and cover arrangements.',
  },
  payroll: {
    title: 'Payroll',
    summary: 'Calculate monthly staff pay, set SSNIT/PAYE tax rates, and approve runs.',
  },
  payslips: {
    title: 'Payslips',
    summary: 'View and print released monthly pay statements for staff.',
  },
  appraisals: {
    title: 'Appraisals',
    summary: 'Record performance review cycles, ratings, and manager feedback.',
  },
  training: {
    title: 'Staff Training',
    summary: 'Track workshops, courses, hours completed, and training certificates.',
  },
  audit: {
    title: 'Activity Log & Exports',
    summary: 'Export staff lists and inspect a record of every HR change.',
  },
  account: {
    title: 'My Account',
    summary: 'Manage your profile photo, cover banner, password, MFA, and personal leave requests.',
  },
};

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{
    id: HrNavTab;
    label: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    badgeKey?: 'leave' | 'draftPayroll' | 'changes';
  }>;
}> = [
  {
    heading: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutGrid }],
  },
  {
    heading: 'Staff & Files',
    items: [
      { id: 'directory', label: 'Staff Directory', icon: Users, badgeKey: 'changes' },
      { id: 'documents', label: 'Documents', icon: FileText },
    ],
  },
  {
    heading: 'Time & Leave',
    items: [
      { id: 'leave', label: 'Leave & Holidays', icon: Calendar, badgeKey: 'leave' },
      { id: 'attendance', label: 'Staff Attendance', icon: ClipboardCheck },
    ],
  },
  {
    heading: 'Pay & Slips',
    items: [
      { id: 'payroll', label: 'Payroll', icon: FileSpreadsheet, badgeKey: 'draftPayroll' },
      { id: 'payslips', label: 'Payslips', icon: Award },
    ],
  },
  {
    heading: 'Growth & Account',
    items: [
      { id: 'appraisals', label: 'Appraisals', icon: BookOpen },
      { id: 'training', label: 'Staff Training', icon: ShieldCheck },
      { id: 'audit', label: 'Activity Log', icon: ShieldCheck },
      { id: 'account', label: 'My Account', icon: Settings },
    ],
  },
];

export const HrSidebar: React.FC<{
  activeTab: HrNavTab;
  onSelectTab: (tab: HrNavTab) => void;
  schoolName: string;
  pendingLeaveCount: number;
  draftPayrollCount: number;
  pendingChangesCount: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}> = ({
  activeTab,
  onSelectTab,
  schoolName,
  pendingLeaveCount,
  draftPayrollCount,
  pendingChangesCount,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  onLogout,
}) => {
  const renderNav = (collapsed: boolean) => (
    <aside
      aria-label="HR Sidebar"
      className={`${
        collapsed ? 'w-[74px] px-2.5' : 'w-[238px] px-3.5'
      } shrink-0 bg-white text-slate-900 py-4 flex flex-col justify-between h-full overflow-y-auto select-none transition-[width,padding] duration-200 ease-out border-r border-slate-200`}
    >
      <div className="space-y-4">
        <div
          className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}
        >
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0">
              <img src="/logo.png" alt="EduTrack Logo" className="w-full h-full object-contain" />
            </span>
            {!collapsed && (
              <div className="text-left leading-tight">
                <div className="font-bold text-[14px] text-slate-950 tracking-tight whitespace-nowrap">
                  EduTrack <span className="text-[#1e3a5f] font-semibold">HR</span>
                </div>
                <div className="text-[10.5px] text-slate-500 truncate max-w-[140px]">
                  {schoolName}
                </div>
              </div>
            )}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav aria-label="HR portal navigation" className="space-y-3.5 pt-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  {group.heading}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badge =
                    item.badgeKey === 'leave'
                      ? pendingLeaveCount
                      : item.badgeKey === 'draftPayroll'
                        ? draftPayrollCount
                        : item.badgeKey === 'changes'
                          ? pendingChangesCount
                          : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed ? item.label : undefined}
                      onClick={() => {
                        onSelectTab(item.id);
                        onCloseMobile();
                      }}
                      className={`relative flex items-center rounded-xl text-[12.5px] transition-colors cursor-pointer ${
                        collapsed
                          ? 'w-10 h-10 mx-auto justify-center'
                          : 'w-full justify-between px-2.5 py-2'
                      } ${
                        active
                          ? 'bg-[#1e3a5f] text-white font-semibold shadow-xs'
                          : 'text-slate-600 font-medium hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      <span className={`flex items-center ${collapsed ? '' : 'gap-2.5 min-w-0'}`}>
                        <Icon
                          className={`w-[15.5px] h-[15.5px] shrink-0 ${
                            active ? 'text-white' : 'text-slate-400'
                          }`}
                          strokeWidth={1.85}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && badge > 0 && (
                        <span
                          className={`px-1.5 py-0.25 rounded-full text-[10px] font-bold tabular-nums ${
                            active ? 'bg-white text-[#1e3a5f]' : 'bg-[#1e3a5f] text-white'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-1">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`hidden lg:flex items-center rounded-xl text-[12px] text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer ${
            collapsed ? 'w-10 h-10 mx-auto justify-center' : 'w-full gap-2.5 px-2.5 py-2'
          }`}
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
          {!collapsed && <span>Collapse menu</span>}
        </button>
        <button
          type="button"
          onClick={onLogout}
          className={`flex items-center rounded-xl text-[12px] font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer ${
            collapsed ? 'w-10 h-10 mx-auto justify-center' : 'w-full gap-2.5 px-2.5 py-2'
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">{renderNav(isCollapsed)}</div>
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40" onClick={onCloseMobile} />
          <div className="relative z-10 h-full max-w-[85vw]">{renderNav(false)}</div>
        </div>
      )}
    </>
  );
};

export const HrTopBar: React.FC<{
  activeTab: HrNavTab;
  schoolName: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  aal: string;
  unreadNotificationsCount: number;
  heldPortalRoles: Array<{ key: string; name: string }>;
  onSwitchPortalRole: (roleKey: string) => void;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  onOpenMobileMenu: () => void;
  onSelectTab: (tab: HrNavTab) => void;
  onOpenNotifications: () => void;
  onOpenComms: () => void;
  onOpenHelp: () => void;
  onLogout: () => void;
}> = ({
  activeTab,
  schoolName,
  fullName,
  email,
  avatarUrl,
  aal,
  unreadNotificationsCount,
  heldPortalRoles,
  onSwitchPortalRole,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onSelectTab,
  onOpenNotifications,
  onOpenComms,
  onOpenHelp,
  onLogout,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'HR';

  const tabMeta = TAB_SUMMARY[activeTab];

  return (
    <header className="sticky top-0 z-20 w-full bg-white/95 backdrop-blur-xs border-b border-slate-200 px-3 sm:px-5 lg:px-6 h-14 flex items-center justify-between gap-3 select-none">
      <div className="flex items-center gap-3 min-w-0 flex-1 max-w-2xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden w-9 h-9 rounded-xl bg-[#1e3a5f] text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="hidden xl:flex items-center gap-2 shrink-0 pr-2 border-r border-slate-200">
          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#1e3a5f] text-[10.5px] font-semibold uppercase tracking-wider">
            HR Office
          </span>
          <span className="text-[12.5px] font-semibold text-slate-900 truncate max-w-[160px]">
            {tabMeta.title}
          </span>
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search staff, leave, documents, or pay..."
            aria-label="Search HR records"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8.5 pr-3 py-1.5 text-[12px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#1e3a5f] outline-hidden transition-colors"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenComms}
          title="Send Staff Notice & Communication"
          className="inline-flex items-center gap-1.5 bg-[#1e3a5f] hover:bg-[#162d4a] text-white rounded-xl px-3 py-1.5 text-[11.5px] font-medium cursor-pointer shrink-0 transition-colors"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Notices</span>
        </button>

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Open notifications panel"
          className="relative w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
        >
          <Bell className="w-4 h-4" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums">
              {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="HR governance and payroll rules"
          className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <div className="relative shrink-0 pl-1 border-l border-slate-200">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-label="HR profile menu"
            className="flex items-center gap-2 rounded-xl hover:bg-slate-50 px-1.5 py-1 transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-[#1e3a5f] text-white text-[11.5px] font-bold flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                <img src={avatarUrl} alt={fullName} className="w-full h-full object-cover" />
              ) : (
                initials
              )}
            </span>
            <span className="hidden md:block text-left leading-tight max-w-[130px]">
              <span className="block text-[12px] font-semibold text-slate-900 truncate">
                {fullName}
              </span>
              <span className="block text-[10px] text-slate-500 truncate">{schoolName}</span>
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-11 w-64 bg-white rounded-xl shadow-xl border border-slate-200 p-3 z-50 space-y-1.5">
              <div className="pb-2 border-b border-slate-100">
                <div className="text-[13px] font-semibold text-slate-950">{fullName}</div>
                <div className="text-[11px] text-slate-500 truncate">{email}</div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-semibold">
                    HR Manager
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1e3a5f]/10 text-[#1e3a5f] text-[10px] font-semibold">
                    {aal.toUpperCase()}
                  </span>
                </div>
              </div>

              {heldPortalRoles.filter((r) => r.key !== 'hr').length > 0 && (
                <div className="space-y-1 pb-2 border-b border-slate-100">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                    Switch Workspace
                  </div>
                  {heldPortalRoles
                    .filter((r) => r.key !== 'hr')
                    .map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onSwitchPortalRole(r.key);
                        }}
                        className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-slate-800 hover:bg-slate-100 flex items-center justify-between cursor-pointer"
                      >
                        <span>{r.name} Portal</span>
                        <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSelectTab('account');
                }}
                className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-slate-500" />
                <span>My Account</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export const HrMfaModal: React.FC<{
  prompt: HrMfaPrompt | null;
  onClose: () => void;
  onOpenSecurityTab?: () => void;
  onVerifyCode: (code: string) => Promise<void>;
}> = ({ prompt, onClose, onOpenSecurityTab, onVerifyCode }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!prompt) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter a valid 6-digit authenticator code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onVerifyCode(cleaned);
      await prompt.onVerified();
      setCode('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MFA verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="HR Second-Factor Verification"
        className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-slate-100 text-[#1e3a5f] border border-slate-200 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-slate-950">Security Check Required</h3>
              <p className="text-[11.5px] font-mono text-slate-500">{prompt.permissionKey}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[12.5px] space-y-1">
          <p className="font-semibold text-slate-950">{prompt.title}</p>
          <p className="text-slate-600">{prompt.detail}</p>
        </div>

        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <input
            type="text"
            maxLength={6}
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="000000"
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center font-mono text-lg tracking-[0.25em] outline-hidden focus:border-[#1e3a5f]"
          />
          {error && (
            <div className="space-y-1.5">
              <p className="text-xs text-rose-600">{error}</p>
              {onOpenSecurityTab && error.toLowerCase().includes('factor') && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSecurityTab();
                  }}
                  className="text-xs font-semibold text-[#1e3a5f] underline cursor-pointer"
                >
                  Open My Account to set up your authenticator app
                </button>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full py-2.5 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{busy ? 'Checking…' : 'Confirm & Continue'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export const HrHelpModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="HR and Payroll Guide"
        className="w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-semibold text-slate-950 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1e3a5f]" /> How HR &amp; Payroll Works
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-3 text-[13px] text-slate-700">
          <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200">
            <p className="font-semibold text-slate-950">Payroll &amp; Document Safety</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                Salary updates and payroll runs require an authenticator code for extra safety.
              </li>
              <li>
                Once a monthly payroll is approved, salary lines cannot be edited — add a bonus or
                deduction instead.
              </li>
              <li>Staff can see their payslips after you click Release Payslips.</li>
            </ul>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="font-semibold text-slate-950">Fairness Checks</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                You cannot approve a payroll run containing your own pay or approve your own leave
                request.
              </li>
              <li>
                Overlapping approved leave dates or insufficient leave balances are automatically
                blocked.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
