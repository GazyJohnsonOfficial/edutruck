import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';

const TeacherPortal = lazy(() => import('./teacher-portal'));

/**
 * The teacher portal is permission-gated on marks/roster/attendance access.
 * Check teacher permissions first so multi-role staff can switch into `/app/teacher`.
 */
export function TeacherGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">Loading…</div>
    );
  }

  if (
    permissions.has('marks.enter') ||
    permissions.has('students.view.assigned') ||
    permissions.has('attendance.take')
  ) {
    return (
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center text-sm text-slate-500">
            Loading portal…
          </div>
        }
      >
        <TeacherPortal />
      </Suspense>
    );
  }
  if (permissions.has('dashboard.leadership')) {
    return <Navigate to="/app" replace />;
  }
  if (permissions.has('dashboard.leadership.view') || permissions.has('marks.approve')) {
    return <Navigate to="/app/headteacher" replace />;
  }
  if (permissions.has('school.settings.manage')) {
    return <Navigate to="/app/admin" replace />;
  }
  return <RoleHomeRedirect />;
}
