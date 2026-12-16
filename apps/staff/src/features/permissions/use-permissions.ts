import { useQuery } from '@tanstack/react-query';
import { myPermissions, listMyMemberships } from '@edutrack/api-client';
import type { PermissionKey } from '@edutrack/domain';
import { useActiveSchool } from '../../lib/active-school';

export function usePermissions() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const permissions = useQuery({
    queryKey: ['permissions', schoolId],
    queryFn: () => myPermissions(schoolId!),
    enabled: !!schoolId,
  });
  const set = new Set<PermissionKey>(permissions.data ?? []);
  return { permissions: set, loading: permissions.isLoading, schoolId };
}

export function useMemberships() {
  return useQuery({ queryKey: ['memberships', 'mine'], queryFn: listMyMemberships });
}
