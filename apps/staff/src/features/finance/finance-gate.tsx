import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';
import { BrandPreloader } from '../../components/BrandPreloader';

const FinancePortal = lazy(() => import('./finance-portal'));

export function FinanceGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return <BrandPreloader label="Loading Finance Workspace…" />;
  }

  if (
    permissions.has('dashboard.finance') ||
    permissions.has('payments.record') ||
    permissions.has('fees.configure')
  ) {
    if (permissions.has('dashboard.leadership') && !permissions.has('payments.record')) {
      return <Navigate to="/app" replace />;
    }
    return (
      <Suspense fallback={<BrandPreloader label="Loading Finance Portal…" />}>
        <FinancePortal />
      </Suspense>
    );
  }

  if (permissions.has('dashboard.hr')) {
    return <Navigate to="/app/hr" replace />;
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
