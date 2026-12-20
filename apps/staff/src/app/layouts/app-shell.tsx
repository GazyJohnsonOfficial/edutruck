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

  // Resolve active school: ?school= param → sole membership → picker.
  useEffect(() => {
    if (!memberships) return;
    const requested = searchParams.get('school');
    const match = memberships.find((m) => m.membership.school_id === requested);
    if (match) {
      setSchoolId(match.membership.school_id);
      return;
    }
    if (!schoolId && memberships.length === 1) {
      setSchoolId(memberships[0]!.membership.school_id);
    }
  }, [memberships, searchParams, schoolId, setSchoolId]);

  const school = useMemo(
    () => memberships?.find((m) => m.membership.school_id === schoolId),
    [memberships, schoolId],
  );
  const { permissions, loading: permissionsLoading } = usePermissions();
  const { pathname } = useLocation();
  // The executive portal and the administrator portal ship their own
  // full-screen chrome — render them bare.
  const isExecutiveHome = pathname === '/app' && permissions.has('dashboard.leadership');
  const isAdminPortal =
    pathname.startsWith('/app/admin') ||
    (pathname === '/app' && permissions.has('school.settings.manage'));

  if (loading) return <FullPageSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (membershipsLoading || (schoolId && permissionsLoading)) return <FullPageSpinner />;
  if (!schoolId) return <Navigate to="/school-select" replace />;
  if (!school) return <Navigate to="/school-select" replace />;

  if (isExecutiveHome || isAdminPortal) return <Outlet />;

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
