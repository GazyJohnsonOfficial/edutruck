import { NavLink } from 'react-router';
import type { ActiveMembership } from '@edutrack/api-client';
import { usePermissions } from '../../features/permissions/use-permissions';
import { cn } from '@edutrack/ui';
import type { PermissionKey } from '@edutrack/domain';

interface NavItem {
  to: string;
  label: string;
  permission?: PermissionKey;
  end?: boolean;
}

/**
 * Navigation generated from permission-filtered items. The route table in
 * app/router.tsx is the source of truth; this mirrors its entries.
 */
const NAV_ITEMS: NavItem[] = [
  { to: '/app', label: 'Home', end: true },
  { to: '/app/admin/users', label: 'Users', permission: 'users.manage' },
  { to: '/app/admin/roles', label: 'Roles', permission: 'roles.manage' },
  { to: '/app/admin/settings', label: 'Settings', permission: 'school.settings.manage' },
  { to: '/app/admin/audit', label: 'Audit log', permission: 'audit.view' },
];

export function AppSidebar({ school }: { school: ActiveMembership }) {
  const { permissions } = usePermissions();

  const visible = NAV_ITEMS.filter(
    (item) => !item.permission || permissions.has(item.permission),
  );

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-4 py-4">
        <p className="text-sm font-semibold text-slate-900">{school.school.name}</p>
        <p className="text-xs text-slate-500">
          {school.roles.map((r) => r.name).join(' · ')}
        </p>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {visible.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end === true}
            className={({ isActive }) =>
              cn(
                'block rounded-md px-3 py-2 text-sm font-medium',
                isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
