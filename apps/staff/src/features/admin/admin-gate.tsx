import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';

const AdminPortal = lazy(() => import('./admin-portal'));

/**
 * The administrator/headteacher portal is permission-gated on
 * school.settings.manage (held by the Administrator role). RLS and RPC
 * checks remain the real enforcement.
 */
export function AdminGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">Loading…</div>
    );
  }

  if (permissions.has('school.settings.manage')) {
    return (
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center text-sm text-slate-500">
            Loading portal…
          </div>
        }
      >
        <AdminPortal />
      </Suspense>
    );
  }
  if (permissions.has('dashboard.leadership')) {
    return <Navigate to="/app" replace />;
  }
  if (permissions.has('dashboard.leadership.view') || permissions.has('marks.approve')) {
    return <Navigate to="/app/headteacher" replace />;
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
