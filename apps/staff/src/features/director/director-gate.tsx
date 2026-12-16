import DirectorPortal from './director-portal';
import { RoleHomeRedirect } from '../home/role-home-redirect';
import { usePermissions } from '../permissions/use-permissions';

/**
 * The executive portal is permission-gated: only members holding
 * dashboard.leadership see it. Everyone else falls through to their
 * role-based home. RLS remains the real enforcement.
 */
export function DirectorGate() {
  const { permissions, loading, schoolId } = usePermissions();

  if (loading || !schoolId) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        Loading…
      </div>
    );
  }

  if (permissions.has('dashboard.leadership')) {
    return <DirectorPortal />;
  }
  return <RoleHomeRedirect />;
}
