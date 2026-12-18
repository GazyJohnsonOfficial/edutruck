import { getSupabase } from './supabase';

export interface SchoolLoginBranding {
  name: string;
  initials: string;
  logoUrl: string | null;
}

/** Pre-auth school branding for the login screen (public RPC). */
export async function fetchSchoolLoginBranding(): Promise<SchoolLoginBranding | null> {
  const { data, error } = await getSupabase().rpc('school_login_branding');
  if (error || !data || typeof data !== 'object') return null;
  const row = data as { name?: unknown; initials?: unknown; logo_url?: unknown };
  if (typeof row.name !== 'string' || !row.name) return null;
  return {
    name: row.name,
    initials: typeof row.initials === 'string' && row.initials ? row.initials : row.name.slice(0, 2).toUpperCase(),
    logoUrl: typeof row.logo_url === 'string' && row.logo_url ? row.logo_url : null,
  };
}
