import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';
import { BrandPreloader } from '../../components/BrandPreloader';

const HrPortal = lazy(() => import('./hr-portal'));

export function HrGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return <BrandPreloader label="Loading HR Workspace…" />;
  }

  if (
    permissions.has('dashboard.hr') ||
    permissions.has('staff.view') ||
    permissions.has('payroll.view')
  ) {
    if (permissions.has('dashboard.leadership') && !permissions.has('staff.manage')) {
      return <Navigate to="/app" replace />;
    }
    return (
      <Suspense fallback={<BrandPreloader label="Loading HR & Payroll Portal…" />}>
        <HrPortal />
      </Suspense>
    );
  }

  if (permissions.has('dashboard.finance') || permissions.has('payments.record')) {
    return <Navigate to="/app/finance" replace />;
  }
  if (permissions.has('dashboard.leadership.view') || permissions.has('marks.approve')) {
    return <Navigate to="/app/headteacher" replace />;
  }
  if (permissions.has('school.settings.manage')) {
    return <Navigate to="/app/admin" replace />;
  }
  if (permissions.has('marks.enter')) {
    return <Navigate to="/app/teacher" replace />;
  }

  return <RoleHomeRedirect />;
}
