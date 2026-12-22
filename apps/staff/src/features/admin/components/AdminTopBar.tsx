import { Bell, ChevronDown, HelpCircle, Menu, Search, Shield } from 'lucide-react';

interface AdminTopBarProps {
  schoolName: string;
  currentTermLabel: string;
  activeRole: string;
  heldRoles: { key: string; name: string }[];
  onSwitchRole: (roleKey: string) => void;
  onOpenSearch: () => void;
  onOpenHelp: () => void;
  onToggleNotifications: () => void;
  onToggleProfile: () => void;
  onOpenMobileMenu: () => void;
  profileOpen: boolean;
  unreadCount: number;
  userName?: string | undefined;
}

function initialsFromName(name?: string): string {
  const parts = (name ?? 'Administrator').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function AdminTopBar({
  schoolName,
  currentTermLabel,
  activeRole,
  heldRoles,
  onSwitchRole,
  onOpenSearch,
  onOpenHelp,
  onToggleNotifications,
  onToggleProfile,
  onOpenMobileMenu,
  profileOpen,
  unreadCount,
  userName,
}: AdminTopBarProps) {
  const initials = initialsFromName(userName);

  return (
    <header className="relative flex flex-wrap items-center justify-between gap-3 select-none">
      {/* Left: Mobile Drawer Button + Role & Term Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden w-10 h-10 rounded-full bg-white flex items-center justify-center text-neutral-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0 cursor-pointer"
        >
          <Menu className="w-4.5 h-4.5" />
        </button>

        {heldRoles.length > 1 ? (
          <div className="bg-white rounded-full px-3.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] inline-flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#5B3DF5] shrink-0" />
            <select
              aria-label="Switch active role"
              value={
                heldRoles.find((r) => r.name === activeRole)?.key ??
                heldRoles[0]?.key ??
                'administrator'
              }
              onChange={(e) => onSwitchRole(e.target.value)}
              className="text-sm font-medium text-neutral-900 bg-transparent outline-none cursor-pointer"
            >
              {heldRoles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span className="bg-white rounded-full px-4 py-2 text-sm font-medium text-neutral-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] inline-flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#5B3DF5] shrink-0" />
            <span>{activeRole}</span>
          </span>
        )}

        <span className="hidden md:inline-flex items-center bg-white rounded-full px-4 py-2 text-sm text-neutral-600 shadow-[0_1px_2px_rgba(0,0,0,0.04)] truncate">
          {schoolName} ·{' '}
          <strong className="ml-1 font-medium text-neutral-900">{currentTermLabel}</strong>
        </span>
      </div>

      {/* Right: Search, Help, Notifications, Profile */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search students, staff, or classes"
          className="h-10 px-4 rounded-full bg-white hover:bg-neutral-50 text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4 text-neutral-500" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden xl:inline-flex px-1.5 py-0.5 rounded bg-[#f4f5f7] font-mono text-[11px] text-neutral-500">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Role Guide and Help"
          title="Administrator Role Boundaries"
          className="w-10 h-10 rounded-full bg-white hover:bg-neutral-50 text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-center transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4.5 h-4.5" />
        </button>

        <button
          type="button"
          onClick={onToggleNotifications}
          aria-label="Notifications and pending alerts"
          className="relative h-10 px-3 rounded-full bg-white hover:bg-neutral-50 text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Bell className="w-4.5 h-4.5" />
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-600 text-xs font-semibold tabular-nums leading-none">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleProfile}
          aria-expanded={profileOpen}
          aria-haspopup="menu"
          className={`h-10 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer ${
            profileOpen ? 'bg-black text-white' : 'bg-white hover:bg-neutral-50 text-neutral-900'
          }`}
        >
          <span className="w-7 h-7 rounded-full bg-black text-white text-xs font-semibold flex items-center justify-center shrink-0">
            {initials}
          </span>
          <span className="hidden sm:inline text-sm font-medium whitespace-nowrap">
            {userName ?? 'Administrator'}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${
              profileOpen ? 'rotate-180 text-white/80' : 'text-neutral-500'
            }`}
          />
        </button>
      </div>
    </header>
  );
}
