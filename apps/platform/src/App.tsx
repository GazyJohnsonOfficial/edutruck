import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  getSupabase,
  platformWorkspaceFeed,
  type PlatformWorkspaceFeed,
} from '@edutrack/api-client';
import { PlatformSchoolsAndBilling } from './components/PlatformSchoolsAndBilling';
import { PlatformGovernanceAndOps } from './components/PlatformGovernanceAndOps';

type PlatformArea =
  | 'dashboard'
  | 'schools'
  | 'billing'
  | 'modules'
  | 'people'
  | 'support'
  | 'compliance'
  | 'operations'
  | 'settings';

const NAV_ITEMS: Array<{
  id: PlatformArea;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Platform Health', icon: LayoutGrid },
  { id: 'schools', label: 'Schools & Lifecycle', icon: Building2 },
  { id: 'billing', label: 'Plans & Billing', icon: CreditCard },
  { id: 'modules', label: 'Notices & Incidents', icon: SlidersHorizontal },
  { id: 'people', label: 'Team, MFA & 4-Eyes', icon: Users },
  { id: 'support', label: 'Support & Break-Glass', icon: LifeBuoy },
  { id: 'compliance', label: 'Audit & Isolation', icon: ShieldCheck },
  { id: 'operations', label: 'Ops & Mobile App', icon: Activity },
  { id: 'settings', label: 'Platform Settings', icon: Settings },
];

export default function App() {
  const supabase = useMemo(() => getSupabase(), []);
  const [authReady, setAuthReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [area, setArea] = useState<PlatformArea>('dashboard');
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mfaGateFactorId, setMfaGateFactorId] = useState<string | null>(null);
  const [mfaGateCode, setMfaGateCode] = useState('');
  const [mfaGateErr, setMfaGateErr] = useState<string | null>(null);
  const [feed, setFeed] = useState<PlatformWorkspaceFeed | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(
      () => setToast((c) => (c?.text === text ? null : c)),
      tone === 'error' ? 6000 : 4000,
    );
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await platformWorkspaceFeed();
      setFeed(data);
      if (!selectedSchoolId && data.schools[0]) {
        setSelectedSchoolId(data.schools[0].id);
      }
    } catch (err) {
      setFeed(null);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'This account does not belong to the isolated Platform Admin realm.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedSchoolId]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUserEmail(data.session?.user?.email ?? null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!userEmail) {
      setFeed(null);
      setLoadError(null);
      setMfaGateFactorId(null);
      return;
    }
    void (async () => {
      const [{ data: aalData }, { data: factors }] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);
      const totp = factors?.totp?.[0];
      if (totp && aalData?.currentLevel !== 'aal2') {
        setMfaGateFactorId(totp.id);
        return;
      }
      setMfaGateFactorId(null);
      void loadFeed();
    })();
  }, [userEmail, loadFeed, supabase]);

  // 30-minute idle timeout per Platform Security Spec (Section 3)
  useEffect(() => {
    if (!userEmail) return;
    let timer = window.setTimeout(() => void supabase.auth.signOut(), 30 * 60 * 1000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void supabase.auth.signOut(), 30 * 60 * 1000);
    };
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, [userEmail, supabase]);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setFeed(null);
    setEmail('');
    setPassword('');
  };

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    setBusy(true);
    try {
      await fn();
      await loadFeed();
      showToast(successMsg, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action refused by platform rules.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 text-sm">
        Checking isolated platform realm...
      </div>
    );
  }

  if (!userEmail) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <div className="w-full bg-amber-500 text-slate-950 py-1.5 px-4 text-center text-[11px] font-bold tracking-wider uppercase">
          PLATFORM ADMINISTRATION REALM · NEVER SHARED WITH SCHOOL LOGINS · SMS CODES DISABLED
        </div>
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl">
            <div className="flex items-center gap-3 mb-6">
              <img
                src="/logo.png"
                alt="EduTrack Platform"
                className="h-11 w-11 rounded-xl bg-white p-1 object-contain"
              />
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white">
                  EduTrack Platform Console
                </h1>
                <p className="text-xs text-slate-400">
                  Multi-School Operations, 4-Eyes & Compliance
                </p>
              </div>
            </div>

            {authError && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                  htmlFor="platform-email"
                >
                  Platform Account Email
                </label>
                <input
                  id="platform-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="platform@edutrack.local"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                  htmlFor="platform-pass"
                >
                  Password
                </label>
                <input
                  id="platform-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter strong password"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-950 cursor-pointer"
              >
                {authBusy ? 'Authenticating...' : 'Enter Platform Console'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (mfaGateFactorId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-slate-900 p-7 space-y-4 shadow-2xl">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Platform MFA Verification Required (AAL2)
          </div>
          <h2 className="text-lg font-bold text-white">Verify Authenticator App</h2>
          <p className="text-xs text-slate-400">
            Platform accounts require authenticator verification on sign-in ({userEmail}).
          </p>
          {mfaGateErr && (
            <div className="rounded-xl bg-rose-950 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
              {mfaGateErr}
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setMfaGateErr(null);
              try {
                const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({
                  factorId: mfaGateFactorId,
                });
                if (chErr) throw chErr;
                const { error: vErr } = await supabase.auth.mfa.verify({
                  factorId: mfaGateFactorId,
                  challengeId: ch.id,
                  code: mfaGateCode.trim(),
                });
                if (vErr) throw vErr;
                setMfaGateFactorId(null);
                setMfaGateCode('');
                void loadFeed();
              } catch (err) {
                setMfaGateErr(err instanceof Error ? err.message : 'Invalid authenticator code.');
              }
            }}
            className="space-y-3"
          >
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={mfaGateCode}
              onChange={(e) => setMfaGateCode(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit authenticator code"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-center tracking-widest text-base font-mono text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Sign Out
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-teal-500 hover:bg-teal-400 px-4 py-2 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                Verify & Enter Console
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const pendingFourEyes = (feed?.fourEyesQueue ?? []).filter((r) => r.status === 'pending').length;
  const openTickets = (feed?.supportTickets ?? []).filter((t) => t.status !== 'resolved').length;
  const activeSchools = (feed?.schools ?? []).filter((s) => s.status === 'active').length;
  const trialSchools = (feed?.schools ?? []).filter(
    (s) => s.status === 'trial' || s.status === 'setup',
  ).length;
  const suspendedSchools = (feed?.schools ?? []).filter(
    (s) => s.status === 'suspended' || s.status === 'read_only',
  ).length;
  const totalStaff = (feed?.schools ?? []).reduce((acc, s) => acc + s.staffCount, 0);
  const totalParents = (feed?.schools ?? []).reduce((acc, s) => acc + s.parentCount, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-xl ${
            toast.tone === 'error'
              ? 'border-rose-500/50 bg-rose-950 text-rose-100'
              : 'border-teal-500/50 bg-slate-900 text-teal-100'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900/70">
        <div className="h-16 px-4 flex items-center gap-2.5 border-b border-slate-800">
          <img
            src="/logo.png"
            alt="EduTrack"
            className="h-8 w-8 rounded-lg bg-white p-0.5 object-contain"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">EduTrack Platform</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
              {feed?.me.roleKey ?? 'platform_realm'}
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = area === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setArea(id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-teal-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {id === 'people' && pendingFourEyes > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold">
                    {pendingFourEyes}
                  </span>
                )}
                {id === 'support' && openTickets > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-sky-400 text-slate-950 text-[10px] font-bold">
                    {openTickets}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-950/50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out Platform
          </button>
        </div>
      </aside>

      {/* Mobile Nav Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 bg-slate-900 border-r border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="font-bold text-sm text-white">Platform Navigation</span>
              <button type="button" onClick={() => setMobileOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setArea(id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold ${
                  area === id ? 'bg-teal-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-slate-800 bg-slate-900/60 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-800 text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {NAV_ITEMS.find((n) => n.id === area)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {feed && feed.schools.length > 0 && (
              <select
                aria-label="Inspect tenant school"
                value={selectedSchoolId || (feed.schools[0]?.id ?? '')}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white max-w-[200px]"
              >
                {feed.schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.shortCode})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void loadFeed()}
              disabled={loading}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <div className="hidden md:block text-right text-xs pl-2 border-l border-slate-800">
              <div className="font-semibold text-white">{feed?.me.fullName ?? userEmail}</div>
              <div className="text-[10px] text-slate-400">{userEmail}</div>
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 py-6 space-y-6">
          {loadError && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/60 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-rose-200">Platform Access Denied</p>
                <p className="text-xs text-rose-300 mt-0.5">{loadError}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 cursor-pointer"
              >
                Switch Platform Account
              </button>
            </div>
          )}

          {feed && area === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setArea('schools')}
                  className="text-left rounded-2xl border border-slate-800 bg-slate-900/70 p-4 hover:border-teal-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-400">Schools Status</div>
                  <div className="text-2xl font-bold text-white mt-1">{activeSchools} Active</div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {trialSchools} trial/setup · {suspendedSchools} paused
                  </div>
                </button>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="text-xs text-slate-400">Platform Accounts (Counts Only)</div>
                  <div className="text-2xl font-bold text-white mt-1">
                    {totalStaff + totalParents}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {totalStaff} staff · {totalParents} guardians
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setArea('operations')}
                  className="text-left rounded-2xl border border-slate-800 bg-slate-900/70 p-4 hover:border-teal-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-400">Delivery & Webhooks</div>
                  <div className="text-2xl font-bold text-emerald-400 mt-1">
                    {feed.queueHealth.outboxSent} Sent
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {feed.queueHealth.outboxFailed} failed · {feed.queueHealth.webhooksPending}{' '}
                    pending
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setArea('people')}
                  className="text-left rounded-2xl border border-slate-800 bg-slate-900/70 p-4 hover:border-teal-500 cursor-pointer"
                >
                  <div className="text-xs text-slate-400">Open Governance</div>
                  <div className="text-2xl font-bold text-amber-300 mt-1">
                    {pendingFourEyes} 4-Eyes
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {openTickets} support tickets · {feed.queueHealth.activeGrants} grants
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400" /> Needs Attention
                  </h2>
                  <div className="space-y-2 text-xs">
                    {pendingFourEyes > 0 && (
                      <button
                        type="button"
                        onClick={() => setArea('people')}
                        className="w-full text-left rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-amber-200 cursor-pointer"
                      >
                        {pendingFourEyes} sensitive action(s) waiting in Four-Eyes queue
                      </button>
                    )}
                    {feed.schools
                      .filter((s) => !s.senderApproved)
                      .map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setArea('operations')}
                          className="w-full text-left rounded-xl bg-slate-950 border border-slate-800 p-3 text-slate-300 cursor-pointer"
                        >
                          {s.name}: SMS Sender ID `{s.senderId}` awaits approval
                        </button>
                      ))}
                    {pendingFourEyes === 0 && feed.schools.every((s) => s.senderApproved) && (
                      <p className="text-slate-400">
                        All tenant services, backups & queues look healthy.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-white">
                    Latest Platform Activity & Releases
                  </h2>
                  <div className="space-y-2 text-xs">
                    {feed.auditLog.slice(0, 6).map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono text-teal-400">{a.action}</span>
                          <span className="text-slate-300"> — {a.summary}</span>
                        </div>
                        <span className="text-slate-500 shrink-0">
                          {new Date(a.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {feed && (area === 'schools' || area === 'billing') && (
            <PlatformSchoolsAndBilling
              area={area}
              feed={feed}
              selectedSchoolId={selectedSchoolId}
              onSelectSchoolId={setSelectedSchoolId}
              busy={busy}
              onRunAction={(fn, msg) => void runAction(fn, msg)}
            />
          )}

          {feed &&
            (area === 'modules' ||
              area === 'people' ||
              area === 'support' ||
              area === 'compliance' ||
              area === 'operations' ||
              area === 'settings') && (
              <PlatformGovernanceAndOps
                area={area}
                feed={feed}
                selectedSchoolId={selectedSchoolId}
                busy={busy}
                onRunAction={(fn, msg) => void runAction(fn, msg)}
              />
            )}
        </main>
      </div>
    </div>
  );
}
