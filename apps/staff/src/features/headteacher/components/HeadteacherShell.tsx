import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  Inbox,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquareWarning,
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
import type { HeadteacherNavTab, MfaPromptRequest } from '../types/headteacher';

interface SidebarProps {
  activeTab: HeadteacherNavTab;
  onSelectTab: (
    tab: HeadteacherNavTab,
    subSection?: 'profile' | 'security' | 'notifications' | 'leave' | 'policy',
  ) => void;
  schoolName: string;
  termLabel: string;
  pendingDecisionsCount: number;
  escalationsCount: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{
  id: HeadteacherNavTab;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
  badgeKey?: 'approvals' | 'escalations';
}> = [
  { id: 'home', label: 'Dashboard', icon: LayoutGrid },
  { id: 'approvals', label: 'Approvals Inbox', icon: Inbox, badgeKey: 'approvals' },
  { id: 'marks', label: 'Marks & Results', icon: FileSpreadsheet },
  { id: 'report_cards', label: 'Report Cards', icon: FileCheck2 },
  { id: 'students', label: 'Student Decisions', icon: Users },
  { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
  { id: 'staff', label: 'Staff Supervision', icon: Award },
  { id: 'performance', label: 'Performance', icon: BarChart3 },
  {
    id: 'parents',
    label: 'Parents & Escalations',
    icon: MessageSquareWarning,
    badgeKey: 'escalations',
  },
  { id: 'academic_office', label: 'Academic Office', icon: Calendar },
  { id: 'oversight', label: 'Sensitive Audit', icon: ShieldCheck },
  { id: 'account', label: 'Profile & Settings', icon: Settings },
];

export const HeadteacherSidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  schoolName,
  termLabel,
  pendingDecisionsCount,
  escalationsCount,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  onLogout,
}) => {
  const renderNavContent = (collapsed: boolean) => (
    <aside
      aria-label="Headteacher Sidebar"
      className={`${
        collapsed ? 'w-[80px] px-3' : 'w-[258px] px-4'
      } shrink-0 bg-[#18181B] text-zinc-300 py-5 flex flex-col justify-between h-full overflow-y-auto select-none transition-[width,padding] duration-200 border-r border-zinc-800`}
    >
      <div className="space-y-4">
        <div
          className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}
        >
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 18V6L9 13L12 8.5L15 13L20 6V18"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="17.5" r="1.75" fill="currentColor" />
              </svg>
            </div>
            {!collapsed && (
              <div className="text-left">
                <span className="block font-bold text-[18px] text-white tracking-[-0.02em] leading-none">
                  EduTrack
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400 mt-1">
                  Headteacher Office
                </span>
              </div>
            )}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {!collapsed && (
          <div className="bg-white/[0.06] border border-white/10 rounded-[18px] px-3.5 py-2.5">
            <div className="text-[12.5px] font-semibold text-white truncate">{schoolName}</div>
            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
              Academic Leadership · {termLabel}
            </div>
          </div>
        )}

        <nav aria-label="Headteacher portal navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.badgeKey === 'approvals'
                ? pendingDecisionsCount
                : item.badgeKey === 'escalations'
                  ? escalationsCount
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
                className={`relative flex items-center rounded-xl text-[13px] transition-colors cursor-pointer ${
                  collapsed
                    ? 'w-11 h-11 mx-auto justify-center'
                    : 'w-full justify-between px-3.5 py-2.5'
                } ${
                  active
                    ? 'bg-white text-zinc-950 font-semibold shadow-xs'
                    : 'text-zinc-300 font-medium hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <span className={`flex items-center ${collapsed ? '' : 'gap-3 min-w-0'}`}>
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-zinc-950' : 'text-zinc-400'}`}
                    strokeWidth={1.85}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                      active ? 'bg-zinc-900 text-white' : 'bg-white/15 text-zinc-100'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-white/10 space-y-1">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`hidden lg:flex items-center rounded-xl text-[13px] text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer ${
            collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-3.5 py-2'
          }`}
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
          {!collapsed && <span>Collapse sidebar</span>}
        </button>

        <button
          type="button"
          onClick={onLogout}
          className={`flex items-center rounded-xl text-[13px] font-medium text-amber-300 hover:bg-white/[0.08] hover:text-amber-200 transition-colors cursor-pointer ${
            collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-3.5 py-2.5'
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
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">
        {renderNavContent(isCollapsed)}
      </div>
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px]" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{renderNavContent(false)}</div>
        </div>
      )}
    </>
  );
};

interface TopBarProps {
  schoolName: string;
  termLabel: string;
  fullName: string;
  email: string;
  aal: string;
  pendingDecisionsCount: number;
  heldPortalRoles: Array<{ key: string; name: string }>;
  onSwitchPortalRole: (roleKey: string) => void;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  onOpenMobileMenu: () => void;
  onSelectTab: (
    tab: HeadteacherNavTab,
    subSection?: 'profile' | 'security' | 'notifications' | 'leave' | 'policy',
  ) => void;
  onOpenHelp: () => void;
  onLogout: () => void;
}

export const HeadteacherTopBar: React.FC<TopBarProps> = ({
  schoolName,
  termLabel,
  fullName,
  email,
  aal,
  pendingDecisionsCount,
  heldPortalRoles,
  onSwitchPortalRole,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onSelectTab,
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
      .toUpperCase() || 'HT';

  return (
    <header className="relative flex flex-wrap items-center justify-between gap-3 select-none">
      <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-[580px]">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden w-10 h-10 rounded-full bg-white border border-zinc-200/80 flex items-center justify-center text-zinc-900 shadow-xs shrink-0 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span className="hidden sm:inline-flex items-center gap-1.5 bg-[#18181B] text-white rounded-full px-3.5 py-2 text-[12px] font-semibold shrink-0 shadow-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-zinc-300" />
          <span>Headteacher Office</span>
        </span>

        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search classes, subjects, students, or staff..."
            aria-label="Global school search"
            className="w-full bg-white rounded-full pl-10 pr-4 py-2.5 text-[13px] text-zinc-950 placeholder:text-zinc-400 shadow-xs border border-zinc-200/80 focus:border-zinc-400 outline-hidden"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden xl:flex items-center gap-1.5 text-[12px] text-zinc-600 pr-1">
          <GraduationCap className="w-3.5 h-3.5 text-zinc-500" />
          <span className="font-semibold text-zinc-900">{schoolName}</span>
          <span>·</span>
          <span>{termLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('approvals')}
          className="hidden sm:inline-flex items-center gap-1.5 bg-white hover:bg-zinc-50 border border-zinc-200/80 rounded-full px-3.5 py-2 text-[12.5px] font-medium text-zinc-900 shadow-xs cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5 text-zinc-700" />
          <span>Approvals</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#18181B] text-white text-[11px] font-semibold tabular-nums">
            {pendingDecisionsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('account', 'policy')}
          aria-label="Academic policy and profile settings"
          className="w-10 h-10 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200/80 flex items-center justify-center text-zinc-700 shadow-xs cursor-pointer"
        >
          <Settings className="w-[17px] h-[17px]" />
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Headteacher role guide and boundaries"
          className="w-10 h-10 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200/80 flex items-center justify-center text-zinc-700 shadow-xs cursor-pointer"
        >
          <HelpCircle className="w-[18px] h-[18px]" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-label="Headteacher profile menu"
            className="w-10 h-10 rounded-full bg-[#18181B] text-white text-xs font-bold flex items-center justify-center ring-2 ring-white shadow-sm cursor-pointer"
          >
            {initials}
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-12 w-72 bg-white rounded-[22px] shadow-xl border border-zinc-200/90 p-3 z-50 space-y-1.5 ht-modal-transition">
              <div className="pb-2.5 border-b border-zinc-100">
                <div className="text-[13.5px] font-semibold text-zinc-950">{fullName}</div>
                <div className="text-[11.5px] text-zinc-500 truncate">{email}</div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-800 text-[10.5px] font-semibold">
                    Headteacher
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[10.5px] font-semibold">
                    Session: {aal.toUpperCase()}
                  </span>
                </div>
              </div>

              {heldPortalRoles.filter((r) => r.key !== 'headteacher').length > 0 && (
                <div className="space-y-1 pb-2 border-b border-zinc-100">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400 px-1">
                    Switch Workspace
                  </div>
                  {heldPortalRoles
                    .filter((r) => r.key !== 'headteacher')
                    .map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onSwitchPortalRole(r.key);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl text-left text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 flex items-center justify-between cursor-pointer"
                      >
                        <span>{r.name} Portal</span>
                        <UserCheck className="w-3.5 h-3.5 text-zinc-500" />
                      </button>
                    ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSelectTab('account', 'profile');
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 flex items-center gap-2 cursor-pointer"
              >
                <User className="w-4 h-4 text-zinc-600" />
                <span>My Profile &amp; Leave</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSelectTab('account', 'security');
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 flex items-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-amber-600" />
                <span>MFA &amp; Password Security</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSelectTab('account', 'policy');
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 flex items-center gap-2 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-zinc-600" />
                <span>Academic &amp; Display Policy</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSelectTab('oversight');
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-zinc-500" />
                <span>Sensitive Actions Audit</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-[12.5px] font-semibold text-amber-800 hover:bg-amber-50 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export const HeadteacherMfaModal: React.FC<{
  prompt: MfaPromptRequest | null;
  onClose: () => void;
  onVerifyCode: (code: string) => Promise<void>;
}> = ({ prompt, onClose, onVerifyCode }) => {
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
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Headteacher Second-Factor Verification"
        className="w-full max-w-md bg-white rounded-[24px] p-6 shadow-2xl border border-zinc-200/80 space-y-4 ht-modal-transition"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#F4F5F7] text-zinc-800 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-zinc-950">
                Second-Factor Check Required
              </h3>
              <p className="text-[11.5px] font-mono text-zinc-500">{prompt.permissionKey}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F4F5F7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F4F5F7] text-[12.5px] space-y-1">
          <p className="font-semibold text-zinc-950">{prompt.title}</p>
          <p className="text-zinc-600">{prompt.detail}</p>
        </div>

        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <input
            type="text"
            maxLength={6}
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="000000"
            className="w-full px-4 py-2.5 rounded-xl bg-[#F4F5F7] border border-zinc-200 text-center font-mono text-lg tracking-[0.25em] outline-hidden"
          />
          {error && <p className="text-xs text-amber-800">{error}</p>}
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full py-2.5 rounded-full bg-[#18181B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{busy ? 'Verifying…' : 'Verify & Authorize Decision'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export const HeadteacherHelpModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Headteacher Role Guide"
        className="w-full max-w-lg bg-white rounded-[24px] p-6 shadow-2xl border border-zinc-200/80 space-y-4 ht-modal-transition"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-semibold text-zinc-950">
            Headteacher Role Boundaries &amp; Leadership Guide
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F4F5F7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-3 text-[13px] text-zinc-700">
          <div className="p-3.5 rounded-2xl bg-[#F4F5F7] border border-zinc-200/70">
            <p className="font-semibold text-zinc-950">What you decide</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                Approve or return submitted marks (never your own entries), reopen sets, and process
                ranked results.
              </li>
              <li>
                Add Headteacher remarks, publish/withdraw report cards, and decide promotions,
                suspensions, withdrawals &amp; discipline.
              </li>
              <li>
                Supervise teacher workload, first-level leave, appraisals &amp; lesson observations;
                approve bulk notices &amp; close terms.
              </li>
            </ul>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/70">
            <p className="font-semibold text-amber-950">Strict separation of duties</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                Never creates/edits student &amp; guardian records, manages user roles, or alters
                operational settings (Administrator).
              </li>
              <li>
                Never records payments, changes fee structures, views payroll/pay, unlocks locked
                terms, or edits thresholds (Finance / HR / Owner).
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
