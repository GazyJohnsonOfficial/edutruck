import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Bell,
  Calculator,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Receipt,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  User,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';

export type FinanceNavTab =
  | 'dashboard'
  | 'structures'
  | 'bills'
  | 'payments'
  | 'receipts'
  | 'reconciliation'
  | 'adjustments'
  | 'reminders'
  | 'reports'
  | 'account';

export interface FinanceMfaPrompt {
  title: string;
  detail: string;
  permissionKey: string;
  onVerified: () => Promise<void>;
}

const NAV_GROUPS: Array<{
  id: string;
  items: Array<{
    id: FinanceNavTab;
    label: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    badgeKey?: 'pendingPayments' | 'adjustments' | 'openSession';
  }>;
}> = [
  {
    id: 'overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutGrid }],
  },
  {
    id: 'billing',
    items: [
      { id: 'structures', label: 'Fees & Charges', icon: FileSpreadsheet },
      { id: 'bills', label: 'Bills', icon: FileText },
    ],
  },
  {
    id: 'treasury',
    items: [
      { id: 'payments', label: 'Cashier Desk', icon: CreditCard, badgeKey: 'pendingPayments' },
      { id: 'receipts', label: 'Receipts', icon: Receipt },
      { id: 'adjustments', label: 'Discounts & Refunds', icon: Scale, badgeKey: 'adjustments' },
      { id: 'reconciliation', label: 'Cash Check', icon: Calculator, badgeKey: 'openSession' },
    ],
  },
  {
    id: 'oversight',
    items: [
      { id: 'reminders', label: 'Reminders', icon: MessageSquare },
      { id: 'reports', label: 'Reports & Audit', icon: Wallet },
    ],
  },
];

const MOBILE_NAV_ITEMS: Array<{
  id: FinanceNavTab;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
  badgeKey?: 'pendingPayments' | 'adjustments' | 'openSession';
}> = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  { id: 'account', label: 'My Account', icon: Settings },
];

export const FinanceTopHeader: React.FC<{
  activeTab: FinanceNavTab;
  onSelectTab: (tab: FinanceNavTab) => void;
  schoolName: string;
  termLabel: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  aal: string;
  pendingPaymentsCount: number;
  pendingAdjustmentsCount: number;
  hasOpenSession: boolean;
  unreadNotificationsCount: number;
  heldPortalRoles: Array<{ key: string; name: string }>;
  onSwitchPortalRole: (roleKey: string) => void;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  isMobileOpen: boolean;
  onOpenMobileMenu: () => void;
  onCloseMobile: () => void;
  onOpenNotifications: () => void;
  onOpenComms: () => void;
  onOpenHelp: () => void;
  onLogout: () => void;
}> = ({
  activeTab,
  onSelectTab,
  schoolName,
  termLabel,
  fullName,
  email,
  avatarUrl,
  aal,
  pendingPaymentsCount,
  pendingAdjustmentsCount,
  hasOpenSession,
  unreadNotificationsCount,
  heldPortalRoles,
  onSwitchPortalRole,
  searchQuery,
  onSearchChange,
  isMobileOpen,
  onOpenMobileMenu,
  onCloseMobile,
  onOpenNotifications,
  onOpenComms,
  onOpenHelp,
  onLogout,
}) => {
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'AC';

  return (
    <>
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-xs border-b border-slate-200 shadow-xs select-none">
        <div className="w-full px-3 sm:px-5 lg:px-6 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-800 shrink-0 cursor-pointer transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer shrink-0 group"
            >
              <span className="w-9 h-9 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 shadow-2xs group-hover:border-slate-300 transition-colors">
                <img src="/logo.png" alt="EduTrack Logo" className="w-full h-full object-contain" />
              </span>
              <div className="text-left leading-tight">
                <div className="text-[14.5px] font-bold tracking-tight text-slate-950 whitespace-nowrap">
                  EduTrack <span className="text-amber-600 font-semibold">Treasury</span>
                </div>
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="truncate max-w-[160px]">{schoolName}</span>
                  <span className="text-slate-300">·</span>
                  <span className="truncate max-w-[110px] font-medium text-slate-600">
                    {termLabel}
                  </span>
                </div>
              </div>
            </button>
          </div>

          <div className="hidden md:flex flex-1 justify-center max-w-md px-2">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search students, bills, receipts, or payers..."
                aria-label="Search finance records"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-hidden transition-all"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                hasOpenSession
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${hasOpenSession ? 'bg-amber-500 animate-pulse' : 'bg-slate-400'}`}
              />
              {hasOpenSession ? 'Till Open' : 'Till Closed'}
            </span>

            <button
              type="button"
              onClick={() => onSelectTab('payments')}
              className="hidden sm:inline-flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11.5px] font-medium text-slate-800 cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              <span>Verify</span>
              <span className="px-1.5 py-0.25 rounded-md bg-slate-900 text-white text-[10px] font-semibold tabular-nums">
                {pendingPaymentsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenComms}
              title="Send Finance Notice & Communication"
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-950 text-white rounded-xl px-3 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors shadow-2xs"
            >
              <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Notices</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Open notifications panel"
              className="relative w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenHelp}
              aria-label="Finance role guide and rules"
              className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <div className="relative pl-1.5 border-l border-slate-200">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-label="Accountant profile menu"
                className="flex items-center gap-2 rounded-xl hover:bg-slate-100/80 px-1.5 py-1 transition-colors cursor-pointer"
              >
                <span className="w-8 h-8 rounded-xl bg-slate-900 text-white text-[11.5px] font-bold flex items-center justify-center overflow-hidden shrink-0">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={fullName} className="w-full h-full object-cover" />
                  ) : (
                    initials
                  )}
                </span>
                <span className="hidden lg:block text-left leading-tight max-w-[120px]">
                  <span className="block text-[12px] font-semibold text-slate-900 truncate">
                    {fullName}
                  </span>
                  <span className="block text-[10px] text-slate-500 truncate">Accountant</span>
                </span>
                <ChevronDown className="hidden lg:block w-3.5 h-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="portal-modal-enter absolute right-0 top-11 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50 space-y-1.5">
                  <div className="pb-2 border-b border-slate-100">
                    <div className="text-[13px] font-semibold text-slate-950">{fullName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{email}</div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-semibold">
                        Accountant / Bursar
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                        {aal.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {heldPortalRoles.filter((r) => r.key !== 'accountant').length > 0 && (
                    <div className="space-y-1 pb-2 border-b border-slate-100">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                        Switch Workspace
                      </div>
                      {heldPortalRoles
                        .filter((r) => r.key !== 'accountant')
                        .map((r) => (
                          <button
                            key={r.key}
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              onSwitchPortalRole(r.key);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-slate-800 hover:bg-slate-100 flex items-center justify-between cursor-pointer transition-colors"
                          >
                            <span>{r.name} Portal</span>
                            <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                        ))}
                    </div>
                  )}

                  <div className="space-y-1 pb-2 border-b border-slate-100">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                      Extended Finance Modules
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/app/spending');
                      }}
                      className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-slate-800 hover:bg-slate-100 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span>Spending & Budgets</span>
                      <Wallet className="w-3.5 h-3.5 text-amber-600" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/app/analytics');
                      }}
                      className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-slate-800 hover:bg-slate-100 flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span>Analytics & Transcripts</span>
                      <Calculator className="w-3.5 h-3.5 text-amber-600" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSelectTab('account');
                    }}
                    className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer transition-colors"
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
                    className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Obsidian & Amber Executive Pill Navigation Bar */}
        <div className="hidden lg:block w-full bg-gradient-to-r from-[#0f172a] via-[#142038] to-[#0f172a] text-slate-300 border-t border-slate-800/80">
          <nav
            aria-label="Finance portal navigation"
            className="w-full px-3 sm:px-5 lg:px-6 py-2 flex items-center justify-between gap-2"
          >
            <div className="flex items-center flex-wrap gap-1">
              {NAV_GROUPS.map((group, gIdx) => (
                <React.Fragment key={group.id}>
                  {gIdx > 0 && (
                    <span className="hidden xl:inline-block w-px h-4 bg-white/15 mx-1" />
                  )}
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const badge =
                      item.badgeKey === 'pendingPayments'
                        ? pendingPaymentsCount
                        : item.badgeKey === 'adjustments'
                          ? pendingAdjustmentsCount
                          : 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTab(item.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                            : 'text-slate-300 font-medium hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 transition-colors ${active ? 'text-slate-950' : 'text-slate-400'}`}
                          strokeWidth={2}
                        />
                        <span>{item.label}</span>
                        {badge > 0 && (
                          <span
                            className={`px-1.5 py-0.25 rounded-full text-[10px] font-bold tabular-nums ${
                              active ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTab('account')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  activeTab === 'account'
                    ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                    : 'bg-white/8 text-slate-200 font-medium hover:bg-white/15 hover:text-white'
                }`}
              >
                <Settings
                  className={`w-3.5 h-3.5 ${activeTab === 'account' ? 'text-slate-950' : 'text-amber-400'}`}
                />
                <span>My Account</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Sign Out</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Compact Mobile Search Bar */}
        <div className="md:hidden px-3 pb-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search students, bills, receipts..."
              aria-label="Search finance records mobile"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-[12px] text-slate-900 outline-hidden focus:bg-white focus:border-slate-900 transition-colors"
            />
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Navigation Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] bg-slate-900 text-slate-100 border-r border-slate-800 flex flex-col justify-between p-4 overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-white p-0.5 flex items-center justify-center">
                    <img
                      src="/logo.png"
                      alt="EduTrack Logo"
                      className="w-full h-full object-contain"
                    />
                  </span>
                  <span className="font-bold text-sm text-white">EduTrack Treasury</span>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/80">
                <div className="text-xs font-semibold text-white truncate">{schoolName}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{termLabel}</div>
              </div>

              <nav aria-label="Finance portal navigation" className="space-y-1">
                {MOBILE_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badge =
                    item.badgeKey === 'pendingPayments'
                      ? pendingPaymentsCount
                      : item.badgeKey === 'adjustments'
                        ? pendingAdjustmentsCount
                        : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 font-medium hover:bg-white/8'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${active ? 'text-slate-950' : 'text-slate-400'}`}
                        />
                        <span>{item.label}</span>
                      </span>
                      {badge > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-white text-slate-950 text-[10.5px] font-semibold">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onLogout();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold text-rose-300 hover:bg-rose-500/15 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const FinanceMfaModal: React.FC<{
  prompt: FinanceMfaPrompt | null;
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
        aria-label="Finance Second-Factor Verification"
        className="portal-modal-enter w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-slate-950">
                MFA Verification Required
              </h3>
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
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center font-mono text-lg tracking-[0.25em] outline-hidden focus:border-slate-900"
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
                  className="text-xs font-semibold text-amber-800 underline cursor-pointer"
                >
                  Open My Account to enroll an authenticator
                </button>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{busy ? 'Verifying…' : 'Verify & Proceed'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export const FinanceHelpModal: React.FC<{ open: boolean; onClose: () => void }> = ({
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
        aria-label="Bursar and Finance Controls Guide"
        className="portal-modal-enter w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-semibold text-slate-950 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-700" /> Phase 4 Finance &amp; Ledger Controls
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
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="font-semibold text-slate-950">Ledger Rules</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                Only verified payments update student balances and generate sequential receipts
                (RC-YYYY-NNNNNN).
              </li>
              <li>
                Bills are adjusted only by linked adjustments (discount, waiver, charge), never
                overwritten.
              </li>
              <li>
                Open &amp; close daily cashier sessions with counted cash reconciliation and
                variance explanations.
              </li>
            </ul>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/70">
            <p className="font-semibold text-rose-950">Separation of Duties</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>
                Pending discounts, waivers, and refunds requested here require Director approval.
              </li>
              <li>
                Verifying payments and sensitive actions require TOTP second-factor verification
                (AAL2).
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
