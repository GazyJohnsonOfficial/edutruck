import { create } from 'zustand';
import { getSupabase } from '@edutrack/api-client';
import type { Session } from '@supabase/supabase-js';

interface SessionState {
  session: Session | null;
  loading: boolean;
  setSession: (session: Session | null) => void;
  setLoading: (loading: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  loading: true,
  setSession: (session) => set({ session, loading: false }),
  setLoading: (loading) => set({ loading }),
}));

/** Subscribe once to auth state; keep the Zustand session slice current. */
export function initAuthListener() {
  const supabase = getSupabase();
  supabase.auth.getSession().then(({ data }) => {
    useSessionStore.getState().setSession(data.session);
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    useSessionStore.getState().setSession(session);
    if (!session) {
      // Clear query cache and IndexedDB on sign-out (shared devices).
      useSessionStore.getState().setSession(null);
    }
  });
}

export function useSession() {
  return useSessionStore();
}

export async function signOut() {
  const supabase = getSupabase();
  await supabase.auth.signOut({ scope: 'global' });
}
