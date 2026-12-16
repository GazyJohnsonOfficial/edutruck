import type { z } from 'zod';
import type { PermissionKey } from '@edutrack/domain';
import { membershipSchema, roleSchema, schoolSchema } from '@edutrack/domain';
import { getSupabase } from './supabase';
import { toAppError } from './errors';

export interface ActiveMembership {
  membership: z.infer<typeof membershipSchema>;
  school: z.infer<typeof schoolSchema>;
  roles: { id: string; key: string; name: string }[];
}

/** All active memberships for the signed-in user, with school and role info. */
export async function listMyMemberships(): Promise<ActiveMembership[]> {
  const supabase = getSupabase();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw toAppError(userError);

  const { data, error } = await supabase
    .from('school_memberships')
    .select('id, school_id, user_id, status, schools(id, name, slug, status, timezone, currency, settings), membership_roles(roles(id, key, name))')
    .eq('user_id', userData.user.id)
    .eq('status', 'active');
  if (error) throw toAppError(error);

  return (data ?? []).map((row) => {
    const school = Array.isArray(row.schools) ? row.schools[0] : row.schools;
    const roles = (row.membership_roles ?? [])
      .map((mr) => mr.roles)
      .flat()
      .filter((r): r is { id: string; key: string; name: string } => r != null);
    return {
      membership: membershipSchema.parse({
        id: row.id,
        school_id: row.school_id,
        user_id: row.user_id,
        status: row.status,
      }),
      school: schoolSchema.parse(school),
      roles: roles.map((r) => roleSchema.pick({ id: true, key: true, name: true }).parse(r)),
    };
  });
}

/** Permission keys for the current user in a school (mirrors public.my_permissions). */
export async function myPermissions(schoolId: string): Promise<PermissionKey[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('my_permissions', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as PermissionKey[];
}
