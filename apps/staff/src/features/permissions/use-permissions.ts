import { useQuery } from '@tanstack/react-query';
import { myPermissions, listMyMemberships } from '@edutrack/api-client';
import type { PermissionKey } from '@edutrack/domain';
import { useActiveSchool } from '../../lib/active-school';
import { useSession } from '../../lib/session';

export function usePermissions() {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user?.id ?? null;
  const permissions = useQuery({
    queryKey: ['permissions', userId, schoolId],
    queryFn: () => myPermissions(schoolId!),
    enabled: !!userId && !!schoolId,
  });
  const set = new Set<PermissionKey>(permissions.data ?? []);
  return {
    permissions: set,
    loading: sessionLoading || (!!userId && !!schoolId && permissions.isPending),
    schoolId,
  };
}

export function useMemberships() {
  const { session } = useSession();
  const userId = session?.user?.id ?? null;
  return useQuery({
    queryKey: ['memberships', userId],
    queryFn: listMyMemberships,
    enabled: !!userId,
  });
}
