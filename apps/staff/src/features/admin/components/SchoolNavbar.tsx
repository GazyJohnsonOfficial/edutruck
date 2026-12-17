/* eslint-disable @typescript-eslint/ban-ts-comment -- verbatim reference port, see below */
// @ts-nocheck - verbatim port of reference admin UI (was compiled without strict mode)
import { Bell, ChevronDown, GraduationCap, HelpCircle, Menu, Search } from 'lucide-react';
import type { SchoolNavTab } from '../data/schoolData';

export type ActiveConsoleRole = 'Administrator' | 'Subject Teacher';

interface SchoolNavbarProps {
  activeTab: SchoolNavTab;
  schoolName: string;
  currentTermLabel: string;
  activeRole: ActiveConsoleRole;
  onSwitchRole: (role: ActiveConsoleRole) => void;
  onSelectTab: (tab: SchoolNavTab) => void;
  onOpenSearch: () => void;
  onOpenHelp: () => void;
  onToggleNotifications: () => void;
  onToggleProfile: () => void;
  onOpenDrawer: () => void;
  profileOpen: boolean;
  unreadCount: number;
  userName?: string | undefined;
}

const NAV_ITEMS: { id: SchoolNavTab; label: string }[] = [
  { id: 'Dashboard', label: 'Overview' },
  { id: 'Students', label: 'Students' },
  { id: 'Academics', label: 'Academics' },
  { id: 'People', label: 'Users & Staff' },
  { id: 'Comms', label: 'Comms & Finance' },
  { id: 'Settings', label: 'Settings' },
];

export function SchoolNavbar({
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenHelp,
  onToggleNotifications,
  onToggleProfile,
  onOpenDrawer,
  profileOpen,
  unreadCount,
  userName,
}: SchoolNavbarProps) {
  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-[#E4E7EC]">
      <div className="w-full px-3 sm:px-4 lg:px-5 h-15 sm:h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Open navigation menu"
            className="lg:hidden w-9 h-9 rounded-lg bg-[#F3F4F8] hover:bg-[#E7E9F0] text-[#334155] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]"
          >
            <Menu className="w-[18px] h-[18px]" strokeWidth={1.9} />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('Dashboard')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg pr-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5] cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4 text-[#A78BFA]" strokeWidth={2.1} />
            </span>
            <span className="text-[17px] font-bold tracking-tight text-[#0F172A]">
              EduTrack
            </span>
          </button>
        </div>

        {/* Zone 2: Clean Typographic Primary Navigation */}
        <nav
          aria-label="Primary School Administration Navigation"
          className="hidden lg:flex items-center gap-6 xl:gap-7 h-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative h-full inline-flex items-center text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5] ${
                  isActive
                    ? 'text-[#0F172A] font-semibold'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#5B3DF5] rounded-t-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Focused Utility Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search students, staff, or classes"
            title="Search (⌘K)"
            className="h-9 px-2.5 sm:px-3 rounded-lg border border-[#E4E7EC] bg-[#F8F9FC] hover:bg-[#F1F3F8] text-[#475569] inline-flex items-center gap-2 text-[12.5px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]"
          >
            <Search className="w-4 h-4 text-[#64748B]" strokeWidth={1.9} />
            <span className="hidden md:inline text-[#64748B]">Search</span>
            <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-[#E4E7EC] font-mono text-[10px] text-[#64748B]">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Role Guide and Help"
            title="Role Boundaries & Governance Guide"
            className="hidden sm:flex w-9 h-9 rounded-lg border border-transparent hover:border-[#E4E7EC] hover:bg-[#F8F9FC] text-[#475569] items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]"
          >
            <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label="Notifications and pending tasks"
            title="Alerts & Tasks"
            className="relative h-9 px-2.5 rounded-lg border border-transparent hover:border-[#E4E7EC] hover:bg-[#F8F9FC] text-[#475569] inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]"
          >
            <Bell className="w-[18px] h-[18px]" strokeWidth={1.8} />
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#FEE2E2] text-[#DC2626] text-[10.5px] font-semibold tabular-nums leading-none">
                {unreadCount}
              </span>
            )}
          </button>

          <div className="h-5 w-px bg-[#E4E7EC] hidden sm:block mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleProfile}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            aria-label="Account profile and sign-in activity"
            className={`h-9 pl-1.5 pr-2.5 rounded-lg inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5] ${
              profileOpen
                ? 'bg-[#0F172A] text-white'
                : 'hover:bg-[#F3F4F8] text-[#0F172A]'
            }`}
          >
            <span className="w-7 h-7 rounded-md bg-[#5B3DF5] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
              {(userName ?? 'A')
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase() || 'A'}
            </span>
            <span className="hidden md:inline text-[13px] font-medium whitespace-nowrap">
              {userName ?? 'Administrator'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                profileOpen ? 'rotate-180 text-white/80' : 'text-[#64748B]'
              }`}
            />
          </button>
        </div>
      </div>
    </header>
  );
}
