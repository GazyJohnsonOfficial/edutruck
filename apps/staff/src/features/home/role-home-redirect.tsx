import { Navigate, useParams } from 'react-router';
import { ROLE_KEYS } from '@edutrack/domain';
import { usePermissions } from '../permissions/use-permissions';

/**
 * Role home pages route built roles to their dedicated portals and show
 * placeholders only for roles whose portal arrives in a later phase.
 */
export function RoleHomeRedirect() {
  const { role } = useParams<{ role?: string }>();
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">Loading…</div>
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
  if (
    role === 'accountant' ||
    permissions.has('dashboard.finance') ||
    permissions.has('payments.record') ||
    permissions.has('fees.configure')
  ) {
    return <Navigate to="/app/finance" replace />;
  }
  if (role === 'hr' || permissions.has('dashboard.hr') || permissions.has('staff.manage')) {
    return <Navigate to="/app/hr" replace />;
  }
  if (
    role === 'store_staff' ||
    permissions.has('store.sell') ||
    permissions.has('store.products.manage') ||
    permissions.has('store.reports')
  ) {
    return <Navigate to="/app/store" replace />;
  }
  if (
    role === 'teacher' ||
    permissions.has('marks.enter') ||
    permissions.has('students.view.assigned') ||
    permissions.has('attendance.take')
  ) {
    return <Navigate to="/app/teacher" replace />;
  }
  if (role && (ROLE_KEYS as readonly string[]).includes(role)) {
    return <RolePlaceholder role={role} />;
  }
  return <RolePlaceholder role="home" />;
}

function RolePlaceholder({ role }: { role: string }) {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold capitalize">{role.replace('-', ' ')}</h1>
      <p className="mt-2 text-slate-500">Dashboard widgets arrive with each module phase.</p>
    </div>
  );
}
