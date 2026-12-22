import { getSupabase } from './supabase';

export interface RealtimeDbChange {
  table: string;
  op: string;
  schoolId: string | null;
  userId: string | null;
  id?: string;
  at: string;
}

export interface RealtimeGatewayStatus {
  ok: boolean;
  smsGatewayReady: boolean;
  emailSmtpReady: boolean;
}

export async function fetchCommsGatewayStatus(): Promise<
  RealtimeGatewayStatus & { connectedClients: number }
> {
  const baseUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
  if (!baseUrl) {
    return { ok: false, smsGatewayReady: false, emailSmtpReady: false, connectedClients: 0 };
  }
  try {
    const res = await fetch(`${baseUrl}/realtime/v1/status`);
    if (!res.ok) throw new Error('status unavailable');
    const data = (await res.json()) as {
      smsGatewayReady?: boolean;
      emailSmtpReady?: boolean;
      connectedClients?: number;
    };
    return {
      ok: true,
      smsGatewayReady: Boolean(data.smsGatewayReady),
      emailSmtpReady: Boolean(data.emailSmtpReady),
      connectedClients: Number(data.connectedClients ?? 0),
    };
  } catch {
    return { ok: false, smsGatewayReady: false, emailSmtpReady: false, connectedClients: 0 };
  }
}

export function subscribePortalRealtime(opts: {
  onEvent: (ev: RealtimeDbChange) => void;
  onStatus?: (st: RealtimeGatewayStatus) => void;
}): () => void {
  const baseUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
  if (!baseUrl || typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let source: EventSource | null = null;
  let currentToken: string | null = null;

  const connect = (token: string | null) => {
    if (closed) return;
    if (source && token === currentToken) return;
    if (source) {
      source.close();
      source = null;
    }
    currentToken = token;
    if (!token) return;

    const es = new EventSource(`${baseUrl}/realtime/v1/events?token=${encodeURIComponent(token)}`);
    source = es;

    es.addEventListener('connected', (msg) => {
      try {
        const parsed = JSON.parse((msg as MessageEvent<string>).data) as RealtimeGatewayStatus;
        opts.onStatus?.(parsed);
      } catch {
        // ignore parse errors on keepalive payloads
      }
    });

    es.addEventListener('db_change', (msg) => {
      try {
        const parsed = JSON.parse((msg as MessageEvent<string>).data) as RealtimeDbChange;
        opts.onEvent(parsed);
      } catch {
        // ignore malformed change frame
      }
    });
  };

  void getSupabase()
    .auth.getSession()
    .then(({ data }) => {
      connect(data.session?.access_token ?? null);
    });

  const { data: authSub } = getSupabase().auth.onAuthStateChange((_event, session) => {
    connect(session?.access_token ?? null);
  });

  return () => {
    closed = true;
    authSub.subscription.unsubscribe();
    if (source) {
      source.close();
      source = null;
    }
  };
}
