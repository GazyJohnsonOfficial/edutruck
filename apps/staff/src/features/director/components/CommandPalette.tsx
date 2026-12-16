import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  ShieldCheck,
  Megaphone,
  SlidersHorizontal,
  Eye,
  Download,
  LayoutGrid,
  ArrowRight,
  X,
  LogOut,
} from 'lucide-react';
import type {
  ApprovalRequest,
  AuditLogEntry,
  CurrencyCode,
  GovernanceSubTab,
  TopNavTab} from '../types/school';
import {
  formatMoney,
} from '../types/school';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  hideNumbers: boolean;
  approvals: ApprovalRequest[];
  auditLogs: AuditLogEntry[];
  onNavigate: (nav: TopNavTab, governanceTab?: GovernanceSubTab) => void;
  onTriggerAction: (action: 'notice' | 'customize' | 'privacy' | 'export' | 'logout') => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  currency,
  hideNumbers,
  approvals,
  auditLogs,
  onNavigate,
  onTriggerAction,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const quickCommands = [
    {
      id: 'approvals',
      label: 'Review Pending Approvals Queue',
      hint: 'MFA Required',
      icon: ShieldCheck,
      run: () => onNavigate('Governance', 'Approvals'),
    },
    {
      id: 'notice',
      label: 'Send Notice to All Parents or Staff',
      hint: 'Communications',
      icon: Megaphone,
      run: () => onTriggerAction('notice'),
    },
    {
      id: 'customize',
      label: 'Customize Bento Grid Layout',
      hint: 'Dashboard',
      icon: SlidersHorizontal,
      run: () => onTriggerAction('customize'),
    },
    {
      id: 'privacy',
      label: hideNumbers ? 'Show Financial Figures' : 'Mask Financial Figures',
      hint: 'Privacy',
      icon: Eye,
      run: () => onTriggerAction('privacy'),
    },
    {
      id: 'export',
      label: 'Export Executive Summary CSV (Logged)',
      hint: 'Data Export',
      icon: Download,
      run: () => onTriggerAction('export'),
    },
    {
      id: 'logout',
      label: 'Log Out & Lock Director Session',
      hint: 'Security',
      icon: LogOut,
      run: () => onTriggerAction('logout'),
    },
  ].filter((c) => !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));

  const navTargets: { label: string; nav: TopNavTab; govTab?: GovernanceSubTab }[] = (
    [
      { label: 'Executive Dashboard', nav: 'Executive' },
      { label: 'Approvals Queue & Delegation', nav: 'Governance', govTab: 'Approvals' },
      { label: 'Academic Overview', nav: 'Academic' },
      { label: 'Finance & Spending Overview', nav: 'Finance' },
      { label: 'Faculty & Curriculum Readiness', nav: 'Operations' },
      { label: 'Reports & Data Exports', nav: 'Governance', govTab: 'Reports' },
      { label: 'Audit & Unusual Activity', nav: 'Governance', govTab: 'Audit' },
      { label: 'Communications & Notices', nav: 'Governance', govTab: 'Communications' },
      { label: 'Roles & Access Matrix (View)', nav: 'Governance', govTab: 'Roles' },
      { label: 'School Settings (View)', nav: 'SchoolSettings' },
      { label: 'Director Account & MFA', nav: 'Account' },
      { label: 'Notifications Center', nav: 'Notifications' },
    ] as { label: string; nav: TopNavTab; govTab?: GovernanceSubTab }[]
  ).filter((n) => !q || n.label.toLowerCase().includes(q));

  const matchingApprovals = q
    ? approvals
        .filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q) ||
            a.requestedBy.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : [];

  const matchingAudit = q
    ? auditLogs
        .filter(
          (l) =>
            l.what.toLowerCase().includes(q) ||
            l.who.toLowerCase().includes(q) ||
            l.category.toLowerCase().includes(q)
        )
        .slice(0, 3)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Director quick command palette"
        className="w-full max-w-xl bg-white rounded-[24px] shadow-[0_24px_60px_rgba(0,0,0,0.2)] border border-black/[0.08] overflow-hidden animate-fade-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-black/[0.06]">
          <Search className="w-4 h-4 text-[#FF6A1A] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dashboards, approvals, curriculum, reports, or audit logs..."
            className="flex-1 text-[14px] text-[#171717] placeholder:text-[#8C8C8C] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-7 h-7 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] flex items-center justify-center text-[#555555] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="max-h-[390px] overflow-y-auto p-3 space-y-4">
          {quickCommands.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#8A8A8A]">
                Director Actions
              </div>
              <div className="space-y-1">
                {quickCommands.map((cmd) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => {
                        cmd.run();
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[#FFF5EE] text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-full bg-[#F5F5F5] group-hover:bg-white flex items-center justify-center text-[#222222] group-hover:text-[#FF6A1A]">
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-[13.5px] font-medium text-[#171717]">
                          {cmd.label}
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#888888]">{cmd.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {navTargets.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#8A8A8A]">
                Oversight Pages
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {navTargets.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      onNavigate(item.nav, item.govTab);
                      onClose();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F5F5F5] text-left transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium text-[#222222] truncate">
                      <LayoutGrid className="w-3.5 h-3.5 text-[#777777] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#999999] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingApprovals.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#8A8A8A]">
                Approvals Queue
              </div>
              <div className="space-y-1">
                {matchingApprovals.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate('Governance', 'Approvals');
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F5F5F5] text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[#171717]">{item.title}</div>
                      <div className="text-[11.5px] text-[#777777]">
                        {item.category} · {item.requestedBy} · {item.status}
                      </div>
                    </div>
                    {item.amount !== null && (
                      <span className="text-[13px] font-semibold tabular-nums text-[#171717]">
                        {formatMoney(item.amount, currency, { decimals: 0, hidden: hideNumbers })}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchingAudit.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#8A8A8A]">
                Audit Events
              </div>
              <div className="space-y-1">
                {matchingAudit.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      onNavigate('Governance', 'Audit');
                      onClose();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F5F5F5] text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[#171717]">{entry.what}</div>
                      <div className="text-[11.5px] text-[#777777]">
                        {entry.who} · {entry.when}
                      </div>
                    </div>
                    <span className="text-[11.5px] text-[#888888]">{entry.category}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {quickCommands.length === 0 &&
            navTargets.length === 0 &&
            matchingApprovals.length === 0 &&
            matchingAudit.length === 0 && (
              <div className="py-8 text-center text-[13px] text-[#777777]">
                No oversight views or records found for &ldquo;{query}&rdquo;.
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
