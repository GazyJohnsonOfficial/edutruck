import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutGrid,
  Users,
  FileSpreadsheet,
  CalendarCheck,
  Award,
  BarChart3,
  Mail,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  X,
  BookOpen,
  HelpCircle,
  LogOut,
} from 'lucide-react';
import type { ClassAssignment } from '../types/teacher';

export type NavPageKey =
  | 'dashboard'
  | 'tasks'
  | 'class_list'
  | 'student_view'
  | 'marks_grid'
  | 'assessment_view'
  | 'submissions'
  | 'returned_marks'
  | 'corrections'
  | 'daily_register'
  | 'period_register'
  | 'attendance_history'
  | 'class_overview'
  | 'class_review'
  | 'report_remarks'
  | 'report_cards'
  | 'behaviour_notes'
  | 'parent_meetings'
  | 'student_alerts'
  | 'messages_inbox'
  | 'class_announcements'
  | 'noticeboard'
  | 'performance_subject'
  | 'reports_export'
  | 'resources'
  | 'account_profile'
  | 'account_security'
  | 'account_notifications'
  | 'account_leave'
  | 'help_guides';

interface SidebarNavProps {
  currentPage: NavPageKey;
  onNavigate: (page: NavPageKey) => void;
  isClassTeacher: boolean;
  resourcesEnabled?: boolean;
  returnedMarksCount: number;
  pendingTasksCount: number;
  unreadMessagesCount: number;
  alertsCount: number;
  assignments: ClassAssignment[];
  currentAssignment: ClassAssignment | null;
  onSelectAssignment: (asg: ClassAssignment) => void;
  dailyAttendanceRate: number | null;
  remarksReadyCount: number;
  totalStudentsCount: number;
  onLogout: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const getClassMonogram = (className?: string | null) => {
  if (!className) return '--';
  const parts = className.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]!.slice(0, 2)}`.toUpperCase();
  }
  return className.slice(0, 2).toUpperCase();
};

const QUICK_BADGE_STYLES = [
  'bg-[#635BFF] text-white',
  'bg-[#F59E0B] text-white',
  'bg-[#EA580C] text-white',
  'bg-[#0284C7] text-white',
  'bg-[#16A34A] text-white',
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  currentPage,
  onNavigate,
  isClassTeacher,
  resourcesEnabled = false,
  returnedMarksCount,
  unreadMessagesCount,
  alertsCount,
  assignments,
  currentAssignment,
  onSelectAssignment,
  dailyAttendanceRate,
  remarksReadyCount,
  totalStudentsCount,
  onLogout,
  isCollapsed = false,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const switcherContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isSwitcherOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        switcherContainerRef.current &&
        !switcherContainerRef.current.contains(e.target as Node)
      ) {
        setIsSwitcherOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSwitcherOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSwitcherOpen]);

  const isNavActive = (keys: NavPageKey[]) => keys.includes(currentPage);

  const handleNavClick = (page: NavPageKey) => {
    setIsSwitcherOpen(false);
    onNavigate(page);
    if (onCloseMobile) onCloseMobile();
  };

  const renderSidebarContent = (collapsed: boolean) => (
    <aside
      className={`${
        collapsed ? 'w-[80px] px-3' : 'w-[244px] px-5'
      } shrink-0 bg-white py-6 flex flex-col justify-between h-full overflow-y-auto overflow-x-visible select-none transition-[width,padding] duration-200 ease-out`}
    >
      <div className="space-y-5">
        <div
          className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1'}`}
        >
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            title="EduTrack · Dashboard"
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

        {/* Scoped Class & Subject Context Switcher */}
        <div className="relative" ref={switcherContainerRef}>
          <button
            type="button"
            onClick={() => assignments.length > 0 && setIsSwitcherOpen((p) => !p)}
            aria-expanded={isSwitcherOpen}
            aria-label="Switch assigned class and subject"
            title={
              currentAssignment
                ? `${currentAssignment.className} · ${currentAssignment.subjectName}`
                : 'No classes assigned yet'
            }
            className={`w-full bg-[#f4f5f7] hover:bg-[#eceef1] transition-colors cursor-pointer flex items-center ${
              collapsed
                ? 'justify-center rounded-[16px] p-2'
                : 'justify-between rounded-[18px] px-3 py-2.5'
            }`}
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-[10px] bg-white text-neutral-950 font-extrabold text-xs flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
                {getClassMonogram(currentAssignment?.className)}
              </div>
              {!collapsed && (
                <div className="text-left truncate">
                  <div className="text-[13px] font-semibold text-neutral-950 truncate leading-tight">
                    {currentAssignment ? currentAssignment.className : 'No Class Yet'}
                  </div>
                  <div className="text-[11px] text-neutral-500 truncate leading-tight mt-0.5">
                    {currentAssignment ? currentAssignment.subjectName : 'Awaiting assignment'}
                  </div>
                </div>
              )}
            </div>
            {!collapsed && assignments.length > 0 && (
              <ChevronDown
                className={`w-4 h-4 text-neutral-500 shrink-0 ml-1 transition-transform ${
                  isSwitcherOpen ? 'rotate-180' : ''
                }`}
              />
            )}
          </button>

          {isSwitcherOpen && assignments.length > 0 && (
            <div
              className={`${
                collapsed
                  ? 'fixed left-[92px] top-[72px] w-60 z-50'
                  : 'absolute left-0 mt-2 w-full z-50'
              } bg-white rounded-2xl shadow-xl border border-neutral-200/80 py-1.5 teacher-dropdown-transition`}
            >
              <div className="px-3 py-1.5 border-b border-neutral-100 text-[11px] font-medium text-neutral-400">
                Assigned classes & subjects
              </div>
              {assignments.map((asg) => {
                const active = asg.id === currentAssignment?.id;
                return (
                  <button
                    key={asg.id}
                    type="button"
                    onClick={() => {
                      onSelectAssignment(asg);
                      setIsSwitcherOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between hover:bg-neutral-50 text-xs cursor-pointer ${
                      active ? 'bg-neutral-50 font-semibold' : ''
                    }`}
                  >
                    <div className="truncate pr-2">
                      <span className="block text-neutral-900 truncate">
                        {asg.className}
                        {asg.isClassTeacher ? ' · Form' : ''}
                      </span>
                      <span className="block text-[11px] text-neutral-500 truncate">
                        {asg.subjectName} ({asg.studentCount})
                      </span>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-black shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <nav aria-label="Teacher portal navigation" className="space-y-1">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            title={collapsed ? 'Dashboard' : undefined}
            className={`flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-4 py-2.5'
            } ${
              isNavActive(['dashboard', 'tasks'])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <LayoutGrid className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span className="truncate">Dashboard</span>}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('class_list')}
            title={collapsed ? 'My Classes' : undefined}
            className={`flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-4 py-2.5'
            } ${
              isNavActive(['class_list', 'student_view'])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <Users className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span className="truncate">My Classes</span>}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('marks_grid')}
            title={collapsed ? 'Marks' : undefined}
            className={`relative flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full justify-between px-4 py-2.5'
            } ${
              isNavActive([
                'marks_grid',
                'assessment_view',
                'submissions',
                'returned_marks',
                'corrections',
              ])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <span className={`flex items-center ${collapsed ? '' : 'gap-3 truncate'}`}>
              <FileSpreadsheet className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
              {!collapsed && <span className="truncate">Marks</span>}
            </span>
            {returnedMarksCount > 0 &&
              (collapsed ? (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
              ) : (
                <span className="text-[11px] font-semibold tabular-nums text-rose-500">
                  {returnedMarksCount}
                </span>
              ))}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick(isClassTeacher ? 'daily_register' : 'period_register')}
            title={collapsed ? 'Attendance' : undefined}
            className={`flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-4 py-2.5'
            } ${
              isNavActive(['daily_register', 'period_register', 'attendance_history'])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <CalendarCheck className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span className="truncate">Attendance</span>}
          </button>

          {isClassTeacher && (
            <button
              type="button"
              onClick={() => handleNavClick('class_overview')}
              title={collapsed ? 'My Class' : undefined}
              className={`relative flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
                collapsed
                  ? 'w-11 h-11 mx-auto justify-center'
                  : 'w-full justify-between px-4 py-2.5'
              } ${
                isNavActive([
                  'class_overview',
                  'class_review',
                  'report_remarks',
                  'report_cards',
                  'behaviour_notes',
                  'parent_meetings',
                  'student_alerts',
                ])
                  ? 'bg-black text-white font-semibold'
                  : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
              }`}
            >
              <span className={`flex items-center ${collapsed ? '' : 'gap-3 truncate'}`}>
                <Award className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
                {!collapsed && <span className="truncate">My Class</span>}
              </span>
              {alertsCount > 0 &&
                (collapsed ? (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
                ) : (
                  <span className="text-[11px] font-semibold tabular-nums text-amber-500">
                    {alertsCount}
                  </span>
                ))}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavClick('messages_inbox')}
            title={collapsed ? 'Messages' : undefined}
            className={`relative flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full justify-between px-4 py-2.5'
            } ${
              isNavActive(['messages_inbox', 'class_announcements', 'noticeboard'])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <span className={`flex items-center ${collapsed ? '' : 'gap-3 truncate'}`}>
              <Mail className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
              {!collapsed && <span className="truncate">Messages</span>}
            </span>
            {unreadMessagesCount > 0 &&
              (collapsed ? (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-neutral-900 ring-2 ring-white" />
              ) : (
                <span className="text-[11px] font-semibold tabular-nums text-neutral-500">
                  {unreadMessagesCount}
                </span>
              ))}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('performance_subject')}
            title={collapsed ? 'Performance' : undefined}
            className={`flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-4 py-2'
            } ${
              isNavActive(['performance_subject', 'reports_export'])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <BarChart3 className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span className="truncate">Performance</span>}
          </button>

          {resourcesEnabled && (
            <button
              type="button"
              onClick={() => handleNavClick('resources')}
              title={collapsed ? 'Resources' : undefined}
              className={`flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
                collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-4 py-2'
              } ${
                isNavActive(['resources'])
                  ? 'bg-black text-white font-semibold'
                  : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
              }`}
            >
              <BookOpen className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
              {!collapsed && <span className="truncate">Resources</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavClick('account_profile')}
            title={collapsed ? 'Me & Help' : undefined}
            className={`flex items-center rounded-full text-[13.5px] transition-colors cursor-pointer ${
              collapsed ? 'w-11 h-11 mx-auto justify-center' : 'w-full gap-3 px-4 py-2'
            } ${
              isNavActive([
                'account_profile',
                'account_security',
                'account_notifications',
                'account_leave',
                'help_guides',
              ])
                ? 'bg-black text-white font-semibold'
                : 'text-neutral-700 font-medium hover:text-black hover:bg-neutral-100'
            }`}
          >
            <HelpCircle className="w-[17px] h-[17px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span className="truncate">Me & Help</span>}
          </button>
        </nav>
      </div>

      {/* Bottom Section */}
      <div className="pt-5 mt-5 border-t border-neutral-100 space-y-2.5">
        {!collapsed && (
          <div className="flex items-center justify-between px-1">
            <span className="text-[12.5px] font-medium text-neutral-500">Assigned classes</span>
            <button
              type="button"
              onClick={() => handleNavClick('class_list')}
              aria-label="View assigned classes"
              className="p-1 rounded-md text-neutral-500 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div
          className={collapsed ? 'flex flex-col items-center gap-2' : 'divide-y divide-neutral-100'}
        >
          {assignments.length === 0 && !collapsed && (
            <div className="py-2 px-1 text-[11.5px] text-neutral-400">
              No teaching assignments yet
            </div>
          )}

          {assignments.map((asg, index) => {
            const badgeColor = QUICK_BADGE_STYLES[index % QUICK_BADGE_STYLES.length];
            const statusText =
              asg.marksStatus === 'returned'
                ? 'Returned · Action'
                : asg.marksStatus === 'approved'
                  ? 'Approved'
                  : asg.marksStatus === 'submitted'
                    ? 'Submitted'
                    : 'Draft';
            const statusColor =
              asg.marksStatus === 'returned'
                ? 'text-rose-600'
                : asg.marksStatus === 'approved' || asg.marksStatus === 'submitted'
                  ? 'text-[#16a34a]'
                  : 'text-amber-600';

            return (
              <button
                key={asg.id}
                type="button"
                title={`${asg.className} · ${asg.subjectCode} (${statusText})`}
                onClick={() => {
                  onSelectAssignment(asg);
                  handleNavClick(asg.marksStatus === 'returned' ? 'returned_marks' : 'marks_grid');
                }}
                className={`${
                  collapsed
                    ? 'p-1 hover:bg-neutral-100 rounded-xl'
                    : 'w-full flex items-center gap-3 py-2 px-1 hover:bg-neutral-50 rounded-xl text-left'
                } transition-colors cursor-pointer`}
              >
                <div
                  className={`w-7 h-7 rounded-[9px] flex items-center justify-center font-bold text-[10px] shrink-0 ${badgeColor}`}
                >
                  {getClassMonogram(asg.className)}
                </div>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-neutral-900 truncate leading-tight">
                      {asg.className} · {asg.subjectCode}
                    </div>
                    <div className={`text-[11px] font-medium truncate mt-0.5 ${statusColor}`}>
                      {statusText}
                    </div>
                  </div>
                )}
              </button>
            );
          })}

          {isClassTeacher && (
            <>
              <button
                type="button"
                onClick={() => handleNavClick('daily_register')}
                className={`${
                  collapsed
                    ? 'p-1 hover:bg-neutral-100 rounded-xl'
                    : 'w-full flex items-center gap-3 py-2 px-1 hover:bg-neutral-50 rounded-xl text-left'
                } transition-colors cursor-pointer`}
              >
                <div className="w-7 h-7 rounded-[9px] bg-[#0284C7] text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                  DR
                </div>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-neutral-900 truncate leading-tight">
                      Daily Register
                    </div>
                    <div className="text-[11px] font-medium text-[#16a34a] truncate mt-0.5 tabular-nums">
                      {dailyAttendanceRate === null
                        ? 'Not taken today'
                        : `Taken · ${dailyAttendanceRate}%`}
                    </div>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('report_remarks')}
                className={`${
                  collapsed
                    ? 'p-1 hover:bg-neutral-100 rounded-xl'
                    : 'w-full flex items-center gap-3 py-2 px-1 hover:bg-neutral-50 rounded-xl text-left'
                } transition-colors cursor-pointer`}
              >
                <div className="w-7 h-7 rounded-[9px] bg-[#16A34A] text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                  RR
                </div>
                {!collapsed && (
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-neutral-900 truncate leading-tight">
                      Report Remarks
                    </div>
                    <div className="text-[11px] font-medium text-[#16a34a] truncate mt-0.5 tabular-nums">
                      {remarksReadyCount}/{totalStudentsCount} Completed
                    </div>
                  </div>
                )}
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          title={collapsed ? 'Sign Out' : undefined}
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
            onLogout();
          }}
          className={`mt-2 flex items-center rounded-full text-[12.5px] font-medium text-neutral-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer ${
            collapsed ? 'w-10 h-10 mx-auto justify-center' : 'w-full gap-2.5 px-3 py-2'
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
            onClick={() => {
              setIsSwitcherOpen(false);
              onToggleCollapse();
            }}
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
