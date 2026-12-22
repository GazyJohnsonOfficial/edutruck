import React from 'react';
import { useNavigate } from 'react-router';
import {
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBarChart2,
  LayoutGrid,
  LogOut,
  Mail,
  Settings,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { SchoolNavTab } from '../data/schoolData';

interface AdminSidebarProps {
  activeTab: SchoolNavTab;
  onSelectTab: (tab: SchoolNavTab, subSection?: string) => void;
  schoolName: string;
  currentTermLabel: string;
  activeStudentsCount: number;
  pendingLinksCount: number;
  unreadInboxCount: number;
  pendingTasksCount: number;
  markedRegistersCount: number;
  totalRegistersCount: number;
  onLogout: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const SIDEBAR_ITEMS: {
  id: SchoolNavTab;
  label: string;
  icon: typeof LayoutGrid;
  badgeKey?: 'tasks' | 'links' | 'inbox';
}[] = [
  { id: 'Home', label: 'Dashboard', icon: LayoutGrid, badgeKey: 'tasks' },
  { id: 'Students', label: 'Students', icon: Users },
  { id: 'Guardians', label: 'Guardians', icon: UserPlus, badgeKey: 'links' },
  { id: 'Structure', label: 'School Structure', icon: Building2 },
  { id: 'Attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'Users', label: 'Users & Access', icon: UserCheck },
  { id: 'Comms', label: 'Communication', icon: Mail, badgeKey: 'inbox' },
  { id: 'Reports', label: 'Reports & Print', icon: FileBarChart2 },
  { id: 'Settings', label: 'Settings', icon: Settings },
  { id: 'Oversight', label: 'Oversight', icon: ShieldCheck },
];

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  activeTab,
  onSelectTab,
  schoolName,
  currentTermLabel,
  activeStudentsCount,
  pendingLinksCount,
  unreadInboxCount,
  pendingTasksCount,
  markedRegistersCount,
  totalRegistersCount,
  onLogout,
  isCollapsed = false,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const navigate = useNavigate();
  const handleSelect = (tab: SchoolNavTab, subSection?: string) => {
    onSelectTab(tab, subSection);
    if (onCloseMobile) onCloseMobile();
  };

  const getBadge = (key?: 'tasks' | 'links' | 'inbox') => {
    if (key === 'tasks') return pendingTasksCount;
    if (key === 'links') return pendingLinksCount;
    if (key === 'inbox') return unreadInboxCount;
    return 0;
  };

  const renderSidebarContent = (collapsed: boolean) => (
    <aside
      aria-label="Administrator Sidebar"
      className={`${
        collapsed ? 'w-[80px] px-3' : 'w-[248px] px-5'
      } shrink-0 bg-white py-6 flex flex-col justify-between h-full overflow-y-auto no-scrollbar select-none transition-[width,padding] duration-200 ease-out`}
    >
      <div className="space-y-5">
        {/* Brand Header */}
        <div
          className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}
        >
          <button
            type="button"
            onClick={() => handleSelect('Home')}
            title="EduTrack · Administrator Portal"
            aria-label="EduTrack"
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-7 h-7 flex items-center justify-center text-black shrink-0">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
              <span className="font-bold text-[21px] text-neutral-950 tracking-[-0.03em] leading-none whitespace-nowrap">
                EduTrack
              </span>
            )}
          </button>

          {!collapsed && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* School & Active Term Context Card */}
        <div
          title={`${schoolName} · ${currentTermLabel}`}
          className={`w-full bg-[#f4f5f7] flex items-center ${
            collapsed ? 'justify-center rounded-[16px] p-2' : 'gap-2.5 rounded-[18px] px-3 py-2.5'
          }`}
        >
          <div className="w-8 h-8 rounded-[10px] bg-white text-[#5B3DF5] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <Building2 className="w-4 h-4" strokeWidth={2} />
          </div>
          {!collapsed && (
            <div className="text-left min-w-0">
              <div className="text-[13px] font-semibold text-neutral-950 truncate leading-tight">
                {schoolName || 'EduTrack School'}
              </div>
              <div className="text-[11.5px] text-neutral-500 truncate leading-tight mt-0.5">
                {currentTermLabel || 'Current Term'}
              </div>
            </div>
          )}
        </div>

        {/* Primary 10-Section Vertical Navigation */}
        <nav aria-label="Primary School Administration Navigation" className="space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const badge = getBadge(item.badgeKey);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`relative flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
                  collapsed
                    ? 'w-11 h-11 mx-auto justify-center'
                    : 'w-full justify-between px-4 py-2.5'
                } ${
                  isActive
                    ? 'bg-black text-white font-semibold'
                    : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
                }`}
              >
                <span className={`flex items-center ${collapsed ? '' : 'gap-3 truncate'}`}>
                  <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>

                {badge > 0 &&
                  (collapsed ? (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                  ) : (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isActive ? 'text-white/90' : 'text-[#5B3DF5]'
                      }`}
                    >
                      {badge}
                    </span>
                  ))}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Live Office Summary & Sign Out */}
      <div className="pt-5 mt-5 border-t border-neutral-100 space-y-2">
        {!collapsed && (
          <div className="space-y-1.5 pb-1">
            <button
              type="button"
              onClick={() => handleSelect('Attendance', 'overview')}
              className="w-full flex items-center gap-3 py-2 px-1.5 hover:bg-neutral-50 rounded-xl text-left transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-[10px] bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-neutral-900 truncate leading-tight">
                  Daily Registers
                </div>
                <div className="text-[11.5px] font-medium text-emerald-700 truncate mt-0.5 tabular-nums">
                  {markedRegistersCount}/{totalRegistersCount} marked today
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('Students', 'list')}
              className="w-full flex items-center gap-3 py-2 px-1.5 hover:bg-neutral-50 rounded-xl text-left transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-[10px] bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-neutral-900 truncate leading-tight">
                  Active Students
                </div>
                <div className="text-[11.5px] font-medium text-neutral-500 truncate mt-0.5 tabular-nums">
                  {activeStudentsCount} enrolled
                </div>
              </div>
            </button>

            <div className="pt-2 mt-1 border-t border-neutral-100 space-y-1">
              <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                Extended Modules
              </div>
              {(
                [
                  ['/app/operations', 'Gate, Admissions & Welfare'],
                  ['/app/analytics', 'Analytics & Transcripts'],
                  ['/app/spending', 'Spending & Budgets'],
                ] as const
              ).map(([route, label]) => (
                <button
                  key={route}
                  type="button"
                  onClick={() => {
                    if (onCloseMobile) onCloseMobile();
                    navigate(route);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg text-left text-[12px] font-medium text-neutral-700 hover:bg-neutral-100 hover:text-black transition-colors cursor-pointer truncate"
                >
                  {label} →
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          title={collapsed ? 'Sign Out' : undefined}
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
            onLogout();
          }}
          className={`flex items-center rounded-full text-[13px] font-medium text-neutral-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer ${
            collapsed ? 'w-10 h-10 mx-auto justify-center' : 'w-full gap-2.5 px-3.5 py-2'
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
      <div className="hidden lg:block h-screen sticky top-0 shrink-0 bg-white border-r border-neutral-200/70 relative z-30">
        {renderSidebarContent(isCollapsed)}

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="absolute -right-3.5 top-6 z-40 w-7 h-7 rounded-full bg-white hover:bg-neutral-950 text-neutral-700 hover:text-white border border-neutral-200/90 hover:border-neutral-950 shadow-[0_2px_8px_rgba(0,0,0,0.08)] flex items-center justify-center transition-all cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.2} />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2.2} />
            )}
          </button>
        )}
      </div>

      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full bg-white shadow-2xl">
            {renderSidebarContent(false)}
          </div>
        </div>
      )}
    </>
  );
};
