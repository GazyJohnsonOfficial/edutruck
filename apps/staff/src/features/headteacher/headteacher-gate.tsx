import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';

const HeadteacherPortal = lazy(() => import('./headteacher-portal'));

/**
 * The Headteacher Leadership Portal is permission-gated on
 * `dashboard.leadership.view` (separate from Director's `dashboard.leadership`
 * and Administrator's `school.settings.manage`).
 */
export function HeadteacherGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">Loading…</div>
    );
  }

  if (permissions.has('dashboard.leadership.view') || permissions.has('marks.approve')) {
    return (
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center text-sm text-slate-500">
            Loading portal…
          </div>
        }
      >
        <HeadteacherPortal />
      </Suspense>
    );
  }
  if (permissions.has('dashboard.leadership')) {
    return <Navigate to="/app" replace />;
  }
  if (permissions.has('school.settings.manage')) {
    return <Navigate to="/app/admin" replace />;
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
