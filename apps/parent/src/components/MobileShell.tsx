import React, { useState } from 'react';
import type { ParentChild, ParentTab } from '../types/parent';
import {
  BellIcon,
  HomeIcon,
  LockIcon,
  RefreshIcon,
  UsersIcon,
  WalletIcon,
  UserIcon,
} from './Icons';

export const MobileShell: React.FC<{
  schoolName: string;
  activeTab: ParentTab;
  onSelectTab: (tab: ParentTab) => void;
  childrenList: ParentChild[];
  selectedChildId: string;
  onSelectChild: (id: string) => void;
  unreadCount: number;
  isOffline: boolean;
  lowDataMode: boolean;
  cachedAt: string | null;
  hideAmounts: boolean;
  onToggleHideAmounts: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  urgentBanner?: { id: string; subject: string } | null;
  onOpenUrgent?: () => void;
  platformBanner?: string | null;
  locked: boolean;
  pinReady: boolean;
  onUnlockWithPin: (pin: string) => boolean;
  onForceSignOut: () => void;
  content: React.ReactNode;
}> = ({
  schoolName,
  activeTab,
  onSelectTab,
  childrenList,
  selectedChildId,
  onSelectChild,
  unreadCount,
  isOffline,
  lowDataMode,
  cachedAt,
  hideAmounts,
  onToggleHideAmounts,
  onRefresh,
  refreshing,
  urgentBanner,
  onOpenUrgent,
  platformBanner,
  locked,
  pinReady,
  onUnlockWithPin,
  onForceSignOut,
  content,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const showSwitcher = activeTab !== 'account' && childrenList.length > 0;

  return (
    <div className="min-h-screen w-full max-w-[460px] mx-auto bg-[#f8fafc] sm:my-3 sm:min-h-[calc(100vh-1.5rem)] sm:rounded-[28px] sm:border sm:border-slate-300 sm:shadow-2xl flex flex-col relative overflow-x-clip">
      {/* Top Safe Mobile Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-3.5 py-2.5 no-print">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/logo.png"
              alt="EduTrack Logo"
              className="w-8 h-8 rounded-xl border border-slate-200 p-0.5 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-slate-950 truncate leading-tight">
                {schoolName}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isOffline ? 'bg-amber-500' : 'bg-emerald-500'}`}
                />
                <span className="truncate">
                  {isOffline
                    ? 'Offline copy'
                    : cachedAt
                      ? `Updated ${new Date(cachedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Synced'}
                </span>
                {lowDataMode && (
                  <span className="px-1.5 py-0.25 rounded bg-slate-100 text-slate-700 font-semibold">
                    Low Data
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleHideAmounts}
              title={hideAmounts ? 'Show balances' : 'Privacy mask balances'}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              className={`px-2 py-1.5 rounded-xl border text-[10.5px] font-semibold cursor-pointer flex items-center gap-1 ${
                hideAmounts
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <LockIcon className="w-3.5 h-3.5" />
              <span>{hideAmounts ? 'Hidden' : 'Hide'}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh school records"
              className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Child Switcher (remembered per guardian) */}
        {showSwitcher && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-2.5 pb-0.5 no-scrollbar">
            {childrenList.length > 1 && (
              <button
                type="button"
                onClick={() => onSelectChild('all')}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedChildId === 'all'
                    ? 'bg-[#0f172a] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                All Children ({childrenList.length})
              </button>
            )}
            {childrenList.map((ch) => {
              const active =
                selectedChildId === ch.id ||
                (childrenList.length === 1 && selectedChildId === 'all');
              const initials = ch.fullName
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase();
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChild(ch.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    active ? 'bg-[#0f172a] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[9.5px] font-bold flex items-center justify-center ${
                      active ? 'bg-amber-400 text-slate-950' : 'bg-white text-slate-800'
                    }`}
                  >
                    {initials}
                  </span>
                  <span>{ch.fullName.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Platform Maintenance / Suspension Banner */}
      {platformBanner && (
        <div className="mx-3.5 mt-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 no-print">
          {platformBanner}
        </div>
      )}

      {/* Urgent Notice Banner */}
      {urgentBanner && (
        <button
          type="button"
          onClick={onOpenUrgent}
          className="mx-3.5 mt-3 p-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-left flex items-center justify-between gap-2 text-xs cursor-pointer no-print"
        >
          <span className="font-semibold text-amber-950 truncate">
            Notice: {urgentBanner.subject}
          </span>
          <span className="text-[11px] font-bold text-amber-800 shrink-0">Read →</span>
        </button>
      )}

      {/* Main Scrollable Viewport */}
      <main className="flex-1 px-3.5 pt-3 pb-24">
        <div key={activeTab} className="parent-fade-in">
          {content}
        </div>
      </main>

      {/* 5-Tab Sticky Mobile Bottom Navigation */}
      <nav
        aria-label="Parent bottom navigation"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] z-30 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-1.5 pt-1.5 pb-safe grid grid-cols-5 no-print"
      >
        {(
          [
            { id: 'home', label: 'Home', Icon: HomeIcon },
            { id: 'children', label: 'Children', Icon: UsersIcon },
            { id: 'fees', label: 'Fees', Icon: WalletIcon },
            { id: 'school', label: 'School', Icon: BellIcon, badge: unreadCount },
            { id: 'account', label: 'Account', Icon: UserIcon },
          ] as Array<{
            id: ParentTab;
            label: string;
            Icon: React.FC<{ className?: string }>;
            badge?: number;
          }>
        ).map(({ id, label, Icon, badge }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl text-[10.5px] transition-colors cursor-pointer ${
                active ? 'text-[#0f172a] font-bold bg-slate-100/80' : 'text-slate-500 font-medium'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{label}</span>
              {badge !== undefined && badge > 0 && (
                <span className="absolute top-1 right-3.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Privacy & PIN App Lock Overlay */}
      {locked && (
        <div className="fixed inset-0 z-50 bg-[#0f172a]/95 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full max-w-xs bg-white rounded-3xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center mx-auto">
              <LockIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-950">App Locked for Privacy</h2>
              <p className="text-xs text-slate-500 mt-1">
                Balances and child details are hidden while inactive.
              </p>
            </div>
            {pinReady ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!onUnlockWithPin(pinInput)) {
                    setPinError('Incorrect 4-digit PIN.');
                    setPinInput('');
                  } else {
                    setPinError('');
                    setPinInput('');
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full py-3 rounded-2xl bg-slate-50 border border-slate-300 text-center text-xl tracking-[0.5em] font-mono outline-hidden"
                />
                {pinError && <p className="text-xs text-rose-600">{pinError}</p>}
                <button
                  type="submit"
                  className="w-full py-3 rounded-2xl bg-[#0f172a] text-white text-sm font-semibold cursor-pointer"
                >
                  Unlock App
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => onUnlockWithPin('')}
                className="w-full py-3 rounded-2xl bg-[#0f172a] text-white text-sm font-semibold cursor-pointer"
              >
                Resume Session
              </button>
            )}
            <button
              type="button"
              onClick={onForceSignOut}
              className="text-xs font-semibold text-rose-600 cursor-pointer"
            >
              Sign Out Instead
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
