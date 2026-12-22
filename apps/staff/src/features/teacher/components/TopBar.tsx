import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  HelpCircle,
  X,
  Menu,
  UserCheck,
  GraduationCap,
  User,
  Shield,
  LogOut,
} from 'lucide-react';
import type { TeacherProfile, Student } from '../types/teacher';

interface TopBarProps {
  teacher: TeacherProfile;
  students: Student[];
  onSelectStudent: (student: Student) => void;
  hasClassTeacherRole: boolean;
  isClassTeacherRoleActive: boolean;
  onToggleRoleMode: () => void;
  heldPortalRoles?: Array<{ key: string; name: string }>;
  onSwitchPortalRole?: (roleKey: string) => void;
  onOpenNotifications: () => void;
  onOpenHelp: () => void;
  onOpenProfile: () => void;
  onOpenSecurity: () => void;
  onLogout: () => void;
  onOpenMobileMenu?: () => void;
  unreadCount: number;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export const TopBar: React.FC<TopBarProps> = ({
  teacher,
  students,
  onSelectStudent,
  hasClassTeacherRole,
  isClassTeacherRoleActive,
  onToggleRoleMode,
  heldPortalRoles = [],
  onSwitchPortalRole,
  onOpenNotifications,
  onOpenHelp,
  onOpenProfile,
  onOpenSecurity,
  onLogout,
  onOpenMobileMenu,
  unreadCount,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredStudents = searchQuery.trim()
    ? students.filter((s) => {
        const q = searchQuery.toLowerCase();
        return (
          s.firstName.toLowerCase().includes(q) ||
          s.lastName.toLowerCase().includes(q) ||
          `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q)
        );
      })
    : [];

  const termLabel =
    teacher.currentTerm && teacher.academicYear
      ? `${teacher.currentTerm}, ${teacher.academicYear}`
      : teacher.academicYear || teacher.currentTerm || 'No active term';

  const initials = initialsFromName(teacher.name);

  return (
    <header className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 select-none">
      {/* Mobile row */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <div className="flex items-center gap-2 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          {hasClassTeacherRole ? (
            <button
              type="button"
              onClick={onToggleRoleMode}
              className="bg-white hover:bg-neutral-50 rounded-full px-3 py-2 text-[12px] font-medium text-neutral-900 flex items-center gap-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer whitespace-nowrap truncate"
            >
              <UserCheck className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
              <span className="truncate">
                {isClassTeacherRoleActive ? 'Form Teacher' : 'Subject'}
              </span>
            </button>
          ) : (
            <span className="bg-white rounded-full px-3 py-2 text-[12px] font-medium text-neutral-700 flex items-center gap-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] whitespace-nowrap truncate">
              <UserCheck className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
              <span>Subject Teacher</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications and Messages"
            className="w-10 h-10 rounded-full bg-white hover:bg-neutral-50 flex items-center justify-center text-neutral-800 relative shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer shrink-0"
          >
            <Bell className="w-[18px] h-[18px]" strokeWidth={1.8} />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsProfileMenuOpen((prev) => !prev);
            }}
            aria-expanded={isProfileMenuOpen}
            aria-label={`Open teacher menu: ${teacher.name}`}
            className="w-10 h-10 rounded-full bg-neutral-950 text-white text-xs font-bold flex items-center justify-center ring-2 ring-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] cursor-pointer shrink-0"
          >
            {initials}
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div
        className="flex items-center gap-3 flex-1 min-w-0 sm:max-w-[520px] xl:max-w-[600px]"
        ref={searchRef}
      >
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="hidden sm:flex lg:hidden w-10 h-10 rounded-full bg-white items-center justify-center text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <div className="relative flex-1 min-w-0">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-neutral-400 absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onFocus={() => setIsSearchOpen(true)}
              placeholder="Search my students by name or ID..."
              aria-label="Search my students by name or admission number"
              className="w-full bg-white hover:bg-white/90 focus:bg-white border border-transparent focus:border-neutral-200 rounded-full pl-11 pr-9 py-2.5 text-[13px] text-neutral-900 placeholder:text-neutral-400 font-normal shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all outline-hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear student search"
                className="absolute right-3.5 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isSearchOpen && searchQuery.trim() && (
            <div className="absolute left-0 mt-2 w-full bg-white rounded-2xl shadow-xl border border-neutral-200/80 py-2 z-50 max-h-72 overflow-y-auto">
              <div className="px-4 py-1.5 border-b border-neutral-100 text-[11px] font-medium text-neutral-400 flex items-center justify-between">
                <span>My assigned students ({filteredStudents.length})</span>
                <span>Scoped view</span>
              </div>
              {filteredStudents.length === 0 ? (
                <div className="px-4 py-3 text-xs text-neutral-500">
                  No students in your assigned classes match "{searchQuery}".
                </div>
              ) : (
                filteredStudents.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      onSelectStudent(st);
                      setIsSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-neutral-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-neutral-900">
                        {st.firstName} {st.lastName}
                      </span>
                      <span className="text-[11px] text-neutral-400 ml-2 font-mono">
                        {st.admissionNo}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-neutral-500 shrink-0">
                      {st.className}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Desktop Right Controls */}
      <div className="hidden sm:flex items-center gap-2.5 shrink-0">
        <div className="hidden xl:flex items-center gap-1.5 text-[12px] text-neutral-500 pr-2">
          <GraduationCap className="w-3.5 h-3.5 text-neutral-400" />
          <span className="font-medium text-neutral-700 whitespace-nowrap">
            {teacher.schoolName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{termLabel}</span>
        </div>

        {hasClassTeacherRole ? (
          <button
            type="button"
            onClick={onToggleRoleMode}
            title="Switch between Form Teacher + Subject Teacher and Subject Teacher only view"
            className="bg-white hover:bg-neutral-50 rounded-full px-4 py-2.5 text-[13px] font-medium text-neutral-900 flex items-center gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserCheck className="w-3.5 h-3.5 text-neutral-700" />
            <span>{isClassTeacherRoleActive ? 'Form Teacher' : 'Subject Teacher'}</span>
          </button>
        ) : (
          <span className="bg-white rounded-full px-4 py-2.5 text-[13px] font-medium text-neutral-700 flex items-center gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] whitespace-nowrap shrink-0">
            <UserCheck className="w-3.5 h-3.5 text-neutral-600" />
            <span>Subject Teacher</span>
          </span>
        )}

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Teacher Help and Guides"
          className="flex w-10 h-10 rounded-full bg-white hover:bg-neutral-50 items-center justify-center text-neutral-700 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer shrink-0"
        >
          <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications and Messages"
          className="w-10 h-10 rounded-full bg-white hover:bg-neutral-50 flex items-center justify-center text-neutral-800 relative shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer shrink-0"
        >
          <Bell className="w-[18px] h-[18px]" strokeWidth={1.8} />
          {unreadCount > 0 && (
            <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsProfileMenuOpen((prev) => !prev);
          }}
          aria-expanded={isProfileMenuOpen}
          aria-label={`Teacher profile menu: ${teacher.name}`}
          className="w-10 h-10 rounded-full bg-neutral-950 text-white text-xs font-bold flex items-center justify-center ring-2 ring-white hover:ring-neutral-300 shadow-[0_1px_3px_rgba(0,0,0,0.08)] transition-all cursor-pointer shrink-0"
        >
          {initials}
        </button>
      </div>

      {isProfileMenuOpen && (
        <div
          ref={profileRef}
          className="absolute right-0 top-12 sm:top-12 w-64 max-w-[calc(100vw-2rem)] bg-white rounded-[22px] shadow-xl border border-neutral-200/80 py-2 z-50 teacher-dropdown-transition"
        >
          <div className="px-4 py-2.5 border-b border-neutral-100">
            <div className="text-[13.5px] font-semibold text-neutral-950 truncate">
              {teacher.title}
            </div>
            <div className="text-[11.5px] text-neutral-500 truncate mt-0.5">{teacher.email}</div>
            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-[#f5f6f7] text-[10.5px] font-medium text-neutral-700">
              {isClassTeacherRoleActive ? 'Form Teacher + Subject' : 'Subject Teacher'}
            </span>
          </div>

          <div className="py-1 text-[13px]">
            <button
              type="button"
              onClick={() => {
                setIsProfileMenuOpen(false);
                onOpenProfile();
              }}
              className="w-full px-4 py-2 text-left text-neutral-700 hover:bg-neutral-50 hover:text-black flex items-center gap-2.5 cursor-pointer"
            >
              <User className="w-4 h-4 text-neutral-400" />
              <span>My Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsProfileMenuOpen(false);
                onOpenSecurity();
              }}
              className="w-full px-4 py-2 text-left text-neutral-700 hover:bg-neutral-50 hover:text-black flex items-center gap-2.5 cursor-pointer"
            >
              <Shield className="w-4 h-4 text-neutral-400" />
              <span>Security & MFA</span>
            </button>
          </div>

          {heldPortalRoles.filter((r) => r.key !== 'teacher').length > 0 && onSwitchPortalRole && (
            <div className="py-1.5 px-2 border-t border-neutral-100 space-y-1">
              <div className="px-2 text-[10.5px] font-semibold uppercase tracking-wider text-neutral-400">
                Switch Workspace
              </div>
              {heldPortalRoles
                .filter(
                  (r) =>
                    r.key === 'director' || r.key === 'headteacher' || r.key === 'administrator',
                )
                .map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      onSwitchPortalRole(r.key);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl text-left text-[12.5px] font-medium text-neutral-800 hover:bg-neutral-100 flex items-center justify-between cursor-pointer"
                  >
                    <span>{r.name} Portal</span>
                    <UserCheck className="w-3.5 h-3.5 text-neutral-500" />
                  </button>
                ))}
            </div>
          )}

          <div className="pt-1 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => {
                setIsProfileMenuOpen(false);
                onLogout();
              }}
              className="w-full px-4 py-2 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
