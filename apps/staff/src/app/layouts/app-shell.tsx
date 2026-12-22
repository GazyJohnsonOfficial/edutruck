import { useEffect, useMemo } from 'react';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';
import { useSession } from '../../lib/session';
import { useActiveSchool } from '../../lib/active-school';
import { useMemberships, usePermissions } from '../../features/permissions/use-permissions';
import { AppSidebar } from './app-sidebar';
import { AppTopbar } from './app-topbar';
import { FullPageSpinner } from './auth-layout';

/**
 * Signed-in shell: session → active school → sidebar generated from the
 * route table filtered by my_permissions. RLS remains the real enforcement.
 */
export function AppShell() {
  const { session, loading } = useSession();
  const { data: memberships, isLoading: membershipsLoading } = useMemberships();
  const schoolId = useActiveSchool((s) => s.schoolId);
  const setSchoolId = useActiveSchool((s) => s.setSchoolId);
  const [searchParams] = useSearchParams();

  // Resolve active school synchronously from ?school= param or sole membership
  // so single-school staff never bounce through /school-select on first render.
  const requested = searchParams.get('school');
  const resolvedSchoolId = useMemo(() => {
    if (!memberships) return schoolId;
    if (requested && memberships.some((m) => m.membership.school_id === requested)) {
      return requested;
    }
    if (schoolId && memberships.some((m) => m.membership.school_id === schoolId)) {
      return schoolId;
    }
    if (memberships.length === 1) {
      return memberships[0]!.membership.school_id;
    }
    return null;
  }, [memberships, requested, schoolId]);

  useEffect(() => {
    if (resolvedSchoolId && resolvedSchoolId !== schoolId) {
      setSchoolId(resolvedSchoolId);
    }
  }, [resolvedSchoolId, schoolId, setSchoolId]);

  const activeSchoolId = resolvedSchoolId;
  const school = useMemo(
    () => memberships?.find((m) => m.membership.school_id === activeSchoolId),
    [memberships, activeSchoolId],
  );
  const { permissions, loading: permissionsLoading } = usePermissions();
  const { pathname } = useLocation();
  // The executive, administrator, and teacher portals ship their own
  // full-screen chrome — render them bare.
  const isExecutiveHome = pathname === '/app' && permissions.has('dashboard.leadership');
  const isHeadteacherPortal =
    pathname.startsWith('/app/headteacher') ||
    (pathname === '/app' &&
      !permissions.has('dashboard.leadership') &&
      (permissions.has('dashboard.leadership.view') || permissions.has('marks.approve')));
  const isAdminPortal =
    pathname.startsWith('/app/admin') ||
    (pathname === '/app' && permissions.has('school.settings.manage'));
  const isTeacherPortal =
    pathname.startsWith('/app/teacher') ||
    (pathname === '/app' &&
      !permissions.has('dashboard.leadership') &&
      !permissions.has('dashboard.leadership.view') &&
      !permissions.has('school.settings.manage') &&
      (permissions.has('marks.enter') ||
        permissions.has('students.view.assigned') ||
        permissions.has('attendance.take')));
  const isFinancePortal =
    pathname.startsWith('/app/finance') ||
    (pathname === '/app' && permissions.has('dashboard.finance'));
  const isHrPortal =
    pathname.startsWith('/app/hr') || (pathname === '/app' && permissions.has('dashboard.hr'));

  if (loading) return <FullPageSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (
    membershipsLoading ||
    (activeSchoolId && (permissionsLoading || activeSchoolId !== schoolId))
  ) {
    return <FullPageSpinner />;
  }
  if (!activeSchoolId) return <Navigate to="/school-select" replace />;
  if (!school) return <Navigate to="/school-select" replace />;

  if (
    isExecutiveHome ||
    isHeadteacherPortal ||
    isAdminPortal ||
    isTeacherPortal ||
    isFinancePortal ||
    isHrPortal
  ) {
    return <Outlet />;
  }

  return (
    <div className="flex min-h-screen">
      <AppSidebar school={school} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar school={school} />
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
