import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router';
import {
  Bell,
  Settings,
  LayoutGrid,
  Check,
  RotateCcw,
  Globe,
  Search,
  User,
  ArrowRight,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import type { DirectorProfile, LanguageCode, NotificationItem, TopNavTab } from '../types/school';

interface TopNavProps {
  activeNav: TopNavTab;
  onSelectNav: (nav: TopNavTab) => void;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  notifications: NotificationItem[];
  directorProfile: DirectorProfile;
  heldPortalRoles?: Array<{ key: string; name: string }>;
  onSwitchPortalRole?: (roleKey: string) => void;
  onMarkAllRead: () => void;
  onResetLayout: () => void;
  onOpenCommandPalette: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: TopNavTab[] = ['Executive', 'Academic', 'Finance', 'Operations', 'Governance'];
const LANGUAGES: { code: LanguageCode; name: string }[] = [
  { code: 'EN', name: 'English' },
  { code: 'ES', name: 'Español' },
  { code: 'FR', name: 'Français' },
  { code: 'DE', name: 'Deutsch' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeNav,
  onSelectNav,
  language,
  onChangeLanguage,
  notifications,
  directorProfile,
  heldPortalRoles = [],
  onSwitchPortalRole,
  onMarkAllRead,
  onResetLayout,
  onOpenCommandPalette,
  onLogout,
}) => {
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState<'notifications' | 'language' | 'profile' | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="w-full flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-5">
      {/* Left: Brand Lockup */}
      <button
        type="button"
        onClick={() => onSelectNav('Executive')}
        className="flex items-center gap-2 sm:gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] rounded-full pr-1 sm:pr-2 cursor-pointer"
      >
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FF6A1A] flex items-center justify-center shadow-[0_4px_12px_rgba(255,106,26,0.28)] transition-transform duration-200 group-hover:scale-[1.03] shrink-0">
          <svg width="18" height="16" viewBox="0 0 18 16" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="14" height="2.6" rx="1.3" fill="white" />
            <rect x="2" y="6.7" width="10.5" height="2.6" rx="1.3" fill="white" />
            <rect x="2" y="11.4" width="6.5" height="2.6" rx="1.3" fill="white" />
          </svg>
        </div>
        <span className="text-[17px] sm:text-[19px] font-semibold tracking-[-0.02em] text-[#171717] whitespace-nowrap shrink-0">
          {directorProfile.schoolName}
        </span>
      </button>

      {/* Center: Primary Pill Navigation */}
      <nav
        aria-label="Primary navigation"
        className="order-3 lg:order-2 w-full lg:w-auto flex items-center justify-start lg:justify-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeNav === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onSelectNav(item)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[13.5px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] ${
                isActive
                  ? 'bg-[#191919] text-white shadow-[0_2px_8px_rgba(0,0,0,0.12)]'
                  : 'bg-[#ECECEC]/90 text-[#4F4F4F] hover:bg-[#E4E4E4] hover:text-[#171717]'
              }`}
            >
              {isActive && <LayoutGrid className="w-3.5 h-3.5 stroke-[2]" />}
              <span>{item}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Utility Controls */}
      <div
        ref={menuRef}
        className="order-2 lg:order-3 relative flex items-center gap-1.5 sm:gap-2 shrink-0"
      >
        {/* Quick Search / Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Quick search and commands"
          className="inline-flex items-center justify-center gap-2 w-9 h-9 sm:w-auto sm:h-10 sm:px-3.5 rounded-full bg-white border border-black/[0.04] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[12.5px] text-[#666666] hover:text-[#171717] hover:bg-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
        >
          <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden md:inline px-1.5 py-0.5 rounded bg-[#F3F3F3] text-[10.5px] font-mono text-[#777777]">
            ⌘K
          </kbd>
        </button>

        {/* Notifications Button */}
        <button
          type="button"
          aria-label="Notifications"
          onClick={() => setOpenMenu(openMenu === 'notifications' ? null : 'notifications')}
          className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] ${
            activeNav === 'Notifications'
              ? 'bg-[#191919] text-white border-[#191919]'
              : 'bg-white border-black/[0.04] text-[#333333] hover:bg-[#FAFAFA]'
          }`}
        >
          <Bell className="w-[17px] h-[17px] stroke-[1.8]" />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-1.5 h-1.5 rounded-full bg-[#FF6A1A]" />
          )}
        </button>

        {/* School Settings View Button */}
        <button
          type="button"
          aria-label="School Settings View"
          title="School Settings (Read-Only)"
          onClick={() => {
            setOpenMenu(null);
            onSelectNav('SchoolSettings');
          }}
          className={`hidden sm:flex w-10 h-10 rounded-full border shadow-[0_1px_2px_rgba(0,0,0,0.03)] items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] ${
            activeNav === 'SchoolSettings'
              ? 'bg-[#191919] text-white border-[#191919]'
              : 'bg-white border-black/[0.04] text-[#333333] hover:bg-[#FAFAFA]'
          }`}
        >
          <Settings className="w-[17px] h-[17px] stroke-[1.8]" />
        </button>

        {/* Language Selector */}
        <button
          type="button"
          aria-label="Select Language"
          onClick={() => setOpenMenu(openMenu === 'language' ? null : 'language')}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-black/[0.04] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-center text-[12px] sm:text-[12.5px] font-semibold text-[#2B2B2B] hover:bg-[#FAFAFA] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
        >
          {language}
        </button>

        {/* Director Profile Avatar (Includes Logout in Dropdown) */}
        <button
          type="button"
          aria-label="Director profile and account menu"
          onClick={() => setOpenMenu(openMenu === 'profile' ? null : 'profile')}
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 shadow-[0_2px_6px_rgba(0,0,0,0.1)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] bg-[#2D3039] ${
            activeNav === 'Account' ? 'border-[#FF6A1A]' : 'border-white'
          }`}
        >
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="dirAvatarBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3B4252" />
                <stop offset="100%" stopColor="#1E222B" />
              </linearGradient>
              <linearGradient id="dirSkinGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F2BFA0" />
                <stop offset="100%" stopColor="#DCA07E" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" fill="url(#dirAvatarBg)" />
            <path d="M12 64 C12 48, 22 44, 32 44 C42 44, 52 48, 52 64 Z" fill="#1F242D" />
            <path d="M26 44 L32 51 L38 44 Z" fill="#ECEFF4" />
            <rect x="27" y="36" width="10" height="10" rx="4" fill="#D59775" />
            <ellipse cx="32" cy="27" rx="11" ry="13" fill="url(#dirSkinGrad)" />
            <path
              d="M20 26 C20 13, 44 13, 44 26 C42 19, 36 17, 31 18 C25 18, 22 21, 20 26 Z"
              fill="#2B1D16"
            />
            <circle cx="28" cy="26" r="1.4" fill="#241C18" />
            <circle cx="36" cy="26" r="1.4" fill="#241C18" />
            <path
              d="M28.5 32 Q32 34.5 35.5 32"
              stroke="#9B5B44"
              strokeWidth="1.5"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </button>

        {/* Dropdown Popovers */}
        {openMenu === 'notifications' && (
          <div className="absolute right-0 top-12 w-[min(20rem,calc(100vw-2rem))] bg-white rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-black/[0.06] p-4 z-50">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold text-[#171717]">School Alerts</h3>
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-[12px] font-medium text-[#FF6A1A] hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            </div>
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {notifications.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl transition-colors ${
                    item.unread ? 'bg-[#FFF6F0]' : 'bg-[#F7F7F7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[#181818]">{item.title}</span>
                    <span className="text-[11px] text-[#888888] shrink-0">{item.time}</span>
                  </div>
                  <p className="text-[12px] text-[#5E5E5E] mt-1 leading-snug">{item.detail}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectNav('Notifications');
                setOpenMenu(null);
              }}
              className="mt-3 w-full py-2 px-3 rounded-xl bg-[#191919] hover:bg-[#2C2C2C] text-white text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Open Notifications Center</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {openMenu === 'language' && (
          <div className="absolute right-12 top-12 w-44 bg-white rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-black/[0.06] p-2 z-50">
            <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#888888] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Language
            </div>
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  onChangeLanguage(lang.code);
                  setOpenMenu(null);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
              >
                <span>{lang.name}</span>
                {language === lang.code && <Check className="w-3.5 h-3.5 text-[#FF6A1A]" />}
              </button>
            ))}
          </div>
        )}

        {openMenu === 'profile' && (
          <div className="absolute right-0 top-12 w-[min(18rem,calc(100vw-2rem))] bg-white rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-black/[0.06] p-3.5 z-50">
            <div className="pb-2.5 border-b border-black/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13.5px] font-semibold text-[#171717]">
                  {directorProfile.fullName}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2F7A5B]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  MFA
                </span>
              </div>
              <p className="text-[12px] text-[#777777]">{directorProfile.roleTitle}</p>
            </div>
            <div className="pt-2 space-y-1">
              <button
                type="button"
                onClick={() => {
                  onSelectNav('Account');
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#FF6A1A]" />
                <span>Director Profile & MFA</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectNav('SchoolSettings');
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#555555]" />
                <span>School Settings (View)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectNav('Notifications');
                  setOpenMenu(null);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[13px] font-medium text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="w-3.5 h-3.5 text-[#555555]" />
                  <span>Notifications Center</span>
                </span>
                {unreadCount > 0 && (
                  <span className="text-[11.5px] font-semibold text-[#FF6A1A]">
                    {unreadCount} new
                  </span>
                )}
              </button>

              <div className="pt-1.5 mt-1.5 border-t border-black/[0.06] space-y-1">
                <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#888888]">
                  Cross-School Modules
                </div>
                {(
                  [
                    ['/app/operations', 'Gate, Admissions & Welfare'],
                    ['/app/spending', 'Spending & Budgets'],
                    ['/app/analytics', 'Analytics & Transcripts'],
                    ['/app/store', 'School Storefront'],
                  ] as const
                ).map(([route, label]) => (
                  <button
                    key={route}
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      navigate(route);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[12.5px] font-medium text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
                  >
                    <span>{label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#FF6A1A]" />
                  </button>
                ))}
              </div>

              <div className="pt-1.5 mt-1.5 border-t border-black/[0.06] space-y-1">
                {heldPortalRoles
                  .filter(
                    (r) =>
                      r.key === 'administrator' || r.key === 'headteacher' || r.key === 'teacher',
                  )
                  .map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onSwitchPortalRole?.(r.key);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[12.5px] font-medium text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
                    >
                      <span>Switch to {r.name}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#FF6A1A]" />
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => {
                    onResetLayout();
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-[12.5px] font-medium text-[#666666] hover:text-[#171717] hover:bg-[#F5F5F5] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset View Layout</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-[12.5px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
