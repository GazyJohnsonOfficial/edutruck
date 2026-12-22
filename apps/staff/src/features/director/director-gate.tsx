import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';

const DirectorPortal = lazy(() => import('./director-portal'));

/**
 * The executive portal is permission-gated: only members holding
 * dashboard.leadership see it. Administrators (school.settings.manage)
 * are sent to the full-screen admin portal; everyone else falls through
 * to their role-based home. RLS remains the real enforcement.
 */
export function DirectorGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">Loading…</div>
    );
  }

  if (permissions.has('dashboard.leadership')) {
    return (
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center text-sm text-slate-500">
            Loading portal…
          </div>
        }
      >
        <DirectorPortal />
      </Suspense>
    );
  }
  if (permissions.has('dashboard.leadership.view') || permissions.has('marks.approve')) {
    return <Navigate to="/app/headteacher" replace />;
  }
  if (permissions.has('school.settings.manage')) {
    return <Navigate to="/app/admin" replace />;
  }
  if (
    permissions.has('dashboard.finance') ||
    permissions.has('payments.record') ||
    permissions.has('fees.configure')
  ) {
    return <Navigate to="/app/finance" replace />;
  }
  if (permissions.has('dashboard.hr') || permissions.has('staff.manage')) {
    return <Navigate to="/app/hr" replace />;
  }
  if (
    permissions.has('marks.enter') ||
    permissions.has('students.view.assigned') ||
    permissions.has('attendance.take')
  ) {
    return <Navigate to="/app/teacher" replace />;
  }
  return <RoleHomeRedirect />;
}
