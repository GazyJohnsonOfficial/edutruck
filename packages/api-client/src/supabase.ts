import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@edutrack/domain/database.types';

let client: SupabaseClient<Database> | null = null;

/**
 * Single Supabase client for browser apps. The anon key is public by design;
 * every table is protected by row-level security.
 */
export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set');
  }
  client = createClient<Database>(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}
