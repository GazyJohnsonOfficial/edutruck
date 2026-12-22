import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { storeWorkspaceFeed } from '@edutrack/api-client';
import { PortalErrorBoundary } from '../../components/PortalErrorBoundary';
import { signOut } from '../../lib/session';
import { useActiveSchool } from '../../lib/active-school';
import { useRealtimePortalSync } from '../../lib/use-realtime-sync';
import { useMemberships } from '../permissions/use-permissions';
import { StoreShell, type StoreNavTab } from './components/StoreShell';
import { StorePosAndOrdersView } from './components/StorePosAndOrdersView';
import { StoreInventoryAndControlView } from './components/StoreInventoryAndControlView';

export default function StorePortal() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const schoolId = useActiveSchool((s) => s.schoolId);
  const membershipsQ = useMemberships();

  const [tab, setTab] = useState<StoreNavTab>('overview');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [busy, setBusy] = useState(false);

  const feedQ = useQuery({
    queryKey: ['store', schoolId],
    queryFn: () => storeWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  useRealtimePortalSync({ schoolId, portalQueryRoots: ['store'] });

  const heldRoles = useMemo(() => {
    const m = (membershipsQ.data ?? []).find((x) => x.membership.school_id === schoolId);
    return (m?.roles ?? []).map((r) => ({ key: r.key, name: r.name }));
  }, [membershipsQ.data, schoolId]);

  const notify = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast((c) => (c?.text === text ? null : c)), 4500);
  };

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['store'] });
  };

  const handleLogout = async () => {
    await signOut().finally(() => navigate('/login', { replace: true }));
  };

  const switchRole = (k: string) => {
    if (k === 'director') navigate('/app');
    else if (k === 'administrator') navigate('/app/admin');
    else if (k === 'headteacher') navigate('/app/headteacher');
    else if (k === 'accountant') navigate('/app/finance');
    else if (k === 'hr') navigate('/app/hr');
    else if (k === 'teacher') navigate('/app/teacher');
  };

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (feedQ.isError || !feedQ.data) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h2 className="text-base font-semibold text-slate-900">Unable to Load Store Portal</h2>
          <p className="text-xs text-slate-500">
            {feedQ.error instanceof Error
              ? feedQ.error.message
              : 'Check store permissions and retry.'}
          </p>
          <div className="flex justify-center gap-2">
            <button
              onClick={() => void feedQ.refetch()}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              Retry
            </button>
            <button
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const data = feedQ.data;
  const hasOpenTill = data.sessions.some((s) => s.status === 'open');

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      notify(successMsg, 'ok');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Operation failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PortalErrorBoundary portalName="School Store Portal">
      <StoreShell
        activeTab={tab}
        onSelectTab={setTab}
        schoolName={data.school.name}
        fullName={data.profile.fullName}
        email={data.profile.email}
        search={search}
        onSearchChange={setSearch}
        hasOpenTill={hasOpenTill}
        badges={{
          orders: data.summary.pendingOrdersCount,
          approvals: data.summary.pendingApprovalsCount,
          lowStock: data.summary.lowStockCount,
        }}
        heldRoles={heldRoles}
        onSwitchRole={switchRole}
        onRefresh={() => void refresh()}
        onLogout={() => void handleLogout()}
      >
        {toast && (
          <div
            role="status"
            className={`mb-5 rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-semibold ${
              toast.tone === 'err'
                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        )}

        {tab === 'overview' || tab === 'pos' || tab === 'sessions' || tab === 'orders' ? (
          <StorePosAndOrdersView
            tab={tab}
            data={data}
            schoolId={schoolId!}
            search={search}
            busy={busy}
            onSelectTab={setTab}
            onRunAction={(fn, msg) => void runAction(fn, msg)}
          />
        ) : (
          <StoreInventoryAndControlView
            tab={tab}
            data={data}
            schoolId={schoolId!}
            search={search}
            busy={busy}
            onRunAction={(fn, msg) => void runAction(fn, msg)}
          />
        )}
      </StoreShell>
    </PortalErrorBoundary>
  );
}
