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

  const { data: memberships, error } = await supabase
    .from('school_memberships')
    .select('id, school_id, user_id, status')
    .eq('user_id', userData.user.id)
    .eq('status', 'active');
  if (error) throw toAppError(error);
  const rows = memberships ?? [];
  if (!rows.length) return [];

  const schoolIds = [...new Set(rows.map((m) => m.school_id))];
  const membershipIds = rows.map((m) => m.id);
  const [{ data: schools }, { data: membershipRoles }] = await Promise.all([
    supabase.from('schools').select('*').in('id', schoolIds),
    supabase.from('membership_roles').select('membership_id, role_id').in('membership_id', membershipIds),
  ]);
  if (!schools?.length) return [];

  const roleIds = [...new Set((membershipRoles ?? []).map((mr) => mr.role_id))];
  const { data: roles } = roleIds.length
    ? await supabase.from('roles').select('id, key, name').in('id', roleIds)
    : { data: [] };
  const schoolById = new Map(schools.map((s) => [s.id, s]));
  const roleById = new Map((roles ?? []).map((r) => [r.id, r]));
  const rolesByMembership = new Map<string, { id: string; key: string; name: string }[]>();
  for (const mr of membershipRoles ?? []) {
    const role = roleById.get(mr.role_id);
    if (!role) continue;
    const list = rolesByMembership.get(mr.membership_id) ?? [];
    list.push(role);
    rolesByMembership.set(mr.membership_id, list);
  }

  return rows.flatMap((row) => {
    const school = schoolById.get(row.school_id);
    if (!school) return [];
    return [{
      membership: membershipSchema.parse({
        id: row.id,
        school_id: row.school_id,
        user_id: row.user_id,
        status: row.status,
      }),
      school: schoolSchema.parse(school),
      roles: (rolesByMembership.get(row.id) ?? []).map((r) =>
        roleSchema.pick({ id: true, key: true, name: true }).parse(r)
      ),
    }];
  });
}

export interface MyProfile {
  id: string;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  kind: string;
  is_active: boolean;
}

/** The signed-in user's own profile row (RLS: profiles_self_select). */
export async function getMyProfile(): Promise<MyProfile | null> {
  const supabase = getSupabase();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw toAppError(userError);
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone_e164, kind, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (error) throw toAppError(error);
  return (data as MyProfile | null) ?? null;
}

export interface SchoolRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  timezone: string;
  currency: string;
  settings: Record<string, unknown>;
}

/** A single school row (RLS: member-visible schools only). */
export async function getSchool(schoolId: string): Promise<SchoolRow | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('schools')
    .select('id, name, slug, status, timezone, currency, settings')
    .eq('id', schoolId)
    .maybeSingle();
  if (error) throw toAppError(error);
  return (data as SchoolRow | null) ?? null;
}

/** Permission keys for the current user in a school (mirrors public.my_permissions). */
export async function myPermissions(schoolId: string): Promise<PermissionKey[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('my_permissions', { p_school: schoolId });
  if (error) throw toAppError(error);
  return (data ?? []) as PermissionKey[];
}
