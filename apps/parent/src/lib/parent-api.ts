import type { ParentFeed } from '../types/parent';

const BASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321').replace(
  /\/$/,
  '',
);
const ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '');
const SESSION_KEY = 'edutrack:parent:session:v1';

export interface StoredParentSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  device_id?: string | null;
  user: { id: string; email?: string; phone?: string };
}

export function getStoredSession(): StoredParentSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredParentSession;
    return parsed?.access_token ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredSession(s: StoredParentSession | null): void {
  try {
    if (!s) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

async function refreshSessionIfNeeded(): Promise<StoredParentSession | null> {
  const cur = getStoredSession();
  if (!cur) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (cur.expires_at && cur.expires_at - 60 > nowSec) return cur;
  if (!cur.refresh_token) return cur;
  try {
    const res = await fetch(`${BASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: ANON_KEY },
      body: JSON.stringify({ refresh_token: cur.refresh_token }),
    });
    if (!res.ok) {
      saveStoredSession(null);
      return null;
    }
    const next = (await res.json()) as StoredParentSession;
    const merged = { ...cur, ...next };
    saveStoredSession(merged);
    return merged;
  } catch {
    return cur;
  }
}

export async function fetchSchoolBrand(): Promise<{
  id: string | null;
  name: string;
  phone: string;
  email: string;
}> {
  try {
    const res = await fetch(`${BASE_URL}/auth/v1/school-brand`, {
      headers: { apikey: ANON_KEY },
    });
    if (!res.ok) throw new Error();
    return (await res.json()) as { id: string | null; name: string; phone: string; email: string };
  } catch {
    return { id: null, name: 'EduTrack School', phone: '', email: '' };
  }
}

export async function requestPhoneOtp(
  phoneE164: string,
): Promise<{ ok: boolean; waitSeconds: number; message?: string }> {
  const res = await fetch(`${BASE_URL}/auth/v1/otp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: ANON_KEY },
    body: JSON.stringify({ phone: phoneE164, deviceKey: navigator.userAgent.slice(0, 80) }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    waitSeconds?: number;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message ?? 'Could not send verification code.');
  }
  return { ok: true, waitSeconds: Number(data.waitSeconds ?? 30) };
}

export async function verifyPhoneOtp(
  phoneE164: string,
  code: string,
): Promise<StoredParentSession> {
  const res = await fetch(`${BASE_URL}/auth/v1/verify-phone`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: ANON_KEY },
    body: JSON.stringify({
      phone: phoneE164,
      code,
      deviceLabel: /Android/i.test(navigator.userAgent)
        ? 'Android Phone'
        : /iPhone|iPad/i.test(navigator.userAgent)
          ? 'iPhone / Safari'
          : 'Chrome Web App',
    }),
  });
  const data = (await res.json().catch(() => ({}))) as StoredParentSession & {
    message?: string;
    code?: string;
  };
  if (!res.ok || !data.access_token) {
    const err = new Error(data.message ?? 'Verification failed.') as Error & { code?: string };
    if (data.code) err.code = data.code;
    throw err;
  }
  saveStoredSession(data);
  return data;
}

export async function signOutParent(): Promise<void> {
  const cur = getStoredSession();
  if (cur?.access_token) {
    await fetch(`${BASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, authorization: `Bearer ${cur.access_token}` },
    }).catch(() => {});
  }
  saveStoredSession(null);
}

export async function parentRpc<T>(
  name: string,
  params: Record<string, unknown> = {},
  anonAllowed = false,
): Promise<T> {
  const sess = anonAllowed ? null : await refreshSessionIfNeeded();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    apikey: ANON_KEY,
  };
  if (sess?.access_token) headers.authorization = `Bearer ${sess.access_token}`;

  const res = await fetch(`${BASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { message: text };
  }
  if (!res.ok) {
    const msg = (parsed as { message?: string; error?: string })?.message ?? 'Request failed.';
    throw new Error(msg);
  }
  return parsed as T;
}

export const getParentFeed = (schoolId?: string) =>
  parentRpc<ParentFeed>('parent_workspace_feed', { p_school: schoolId ?? null });

export function subscribeParentRealtime(onChange: () => void): () => void {
  const sess = getStoredSession();
  if (!sess?.access_token || typeof EventSource === 'undefined') return () => {};
  const es = new EventSource(
    `${BASE_URL}/realtime/v1/events?token=${encodeURIComponent(sess.access_token)}`,
  );
  es.addEventListener('db_change', () => onChange());
  return () => es.close();
}
