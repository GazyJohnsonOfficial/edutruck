import type { ReactNode } from 'react';
import type { PermissionKey } from '@edutrack/domain';

/** Renders children only if the permission set includes the key. */
export function Can({
  permissions,
  permission,
  children,
  fallback = null,
}: {
  permissions: ReadonlySet<PermissionKey> | readonly string[];
  permission: PermissionKey;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const has =
    typeof (permissions as ReadonlySet<PermissionKey>).has === 'function'
      ? (permissions as ReadonlySet<PermissionKey>).has(permission)
      : (permissions as readonly string[]).includes(permission);
  return <>{has ? children : fallback}</>;
}
