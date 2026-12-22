import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';
import { BrandPreloader } from '../../components/BrandPreloader';

const StorePortal = lazy(() => import('./store-portal'));

export function StoreGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return <BrandPreloader label="Loading Store Workspace…" />;
  }

  if (
    permissions.has('store.sell') ||
    permissions.has('store.products.manage') ||
    permissions.has('store.reports') ||
    permissions.has('dashboard.leadership')
  ) {
    return (
      <Suspense fallback={<BrandPreloader label="Loading School Store Portal…" />}>
        <StorePortal />
      </Suspense>
    );
  }

  if (permissions.has('dashboard.finance')) return <Navigate to="/app/finance" replace />;
  if (permissions.has('school.settings.manage')) return <Navigate to="/app/admin" replace />;
  if (permissions.has('dashboard.hr')) return <Navigate to="/app/hr" replace />;
  if (permissions.has('marks.enter')) return <Navigate to="/app/teacher" replace />;

  return <RoleHomeRedirect />;
}
