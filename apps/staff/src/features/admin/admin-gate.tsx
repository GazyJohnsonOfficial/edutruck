import { AdminPortal } from './admin-portal';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';

/**
 * The administrator/headteacher portal is permission-gated on
 * school.settings.manage (held by the Administrator role). RLS and RPC
 * checks remain the real enforcement.
 */
export function AdminGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        Loading…
      </div>
    );
  }

  if (permissions.has('school.settings.manage')) {
    return <AdminPortal />;
  }
  return <RoleHomeRedirect />;
}
