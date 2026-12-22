import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  fetchCommsGatewayStatus,
  subscribePortalRealtime,
  type RealtimeDbChange,
  type RealtimeGatewayStatus,
} from '@edutrack/api-client';

export function useRealtimePortalSync(opts: {
  schoolId: string | null;
  portalQueryRoots: ReadonlyArray<string>;
  onLiveChange?: (ev: RealtimeDbChange) => void;
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<RealtimeGatewayStatus>({
    ok: false,
    smsGatewayReady: false,
    emailSmtpReady: false,
  });

  const rootsRef = useRef(opts.portalQueryRoots);
  rootsRef.current = opts.portalQueryRoots;
  const liveCbRef = useRef(opts.onLiveChange);
  liveCbRef.current = opts.onLiveChange;

  useEffect(() => {
    void fetchCommsGatewayStatus().then((st) => {
      setStatus({
        ok: st.ok,
        smsGatewayReady: st.smsGatewayReady,
        emailSmtpReady: st.emailSmtpReady,
      });
    });

    return subscribePortalRealtime({
      onStatus: (st) => setStatus(st),
      onEvent: (ev) => {
        if (opts.schoolId && ev.schoolId && ev.schoolId !== opts.schoolId) {
          return;
        }
        if (ev.table === 'notifications') {
          void qc.invalidateQueries({ queryKey: ['portal-notifications'] });
          void qc.invalidateQueries({ queryKey: ['portal-notifications-count'] });
          void qc.invalidateQueries({ queryKey: ['notifications'] });
        }
        if (
          ev.table === 'school_notices' ||
          ev.table === 'outbox' ||
          ev.table === 'message_inbox' ||
          ev.table === 'message_replies'
        ) {
          void qc.invalidateQueries({ queryKey: ['portal-comms'] });
          void qc.invalidateQueries({ queryKey: ['portal-notifications'] });
          void qc.invalidateQueries({ queryKey: ['portal-notifications-count'] });
        }
        for (const rootKey of rootsRef.current) {
          void qc.invalidateQueries({ queryKey: [rootKey] });
        }
        liveCbRef.current?.(ev);
      },
    });
  }, [opts.schoolId, qc]);

  return status;
}
