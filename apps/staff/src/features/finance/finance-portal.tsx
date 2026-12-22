import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { financeWorkspaceFeed, getSupabase, listNotifications } from '@edutrack/api-client';
import { PortalErrorBoundary } from '../../components/PortalErrorBoundary';
import {
  PortalCommunicationDrawer,
  PortalNotificationsDrawer,
} from '../../components/PortalNotificationsAndCommsDrawer';
import { signOut } from '../../lib/session';
import { useActiveSchool } from '../../lib/active-school';
import { useRealtimePortalSync } from '../../lib/use-realtime-sync';
import { useMemberships } from '../permissions/use-permissions';
import {
  FinanceHelpModal,
  FinanceMfaModal,
  FinanceTopHeader,
  type FinanceMfaPrompt,
  type FinanceNavTab,
} from './components/FinanceShell';
import { FinanceDashboard } from './components/FinanceDashboard';
import { BillsAndStatementsView, FeeStructuresView } from './components/FinanceBillingViews';
import {
  AdjustmentsAndRefundsView,
  FinanceAccountView,
  FinanceReportsAuditView,
  PaymentsAndCashierView,
  ReceiptsRegisterView,
  ReconciliationView,
  RemindersView,
} from './components/FinancePaymentsViews';

async function verifyTotp(code: string): Promise<void> {
  const supabase = getSupabase();
  const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
  if (listErr) throw listErr;
  const totp = factors?.totp?.[0];
  if (!totp)
    throw new Error(
      'No authenticator factor enrolled on this account. Enroll one under Profile & Security.',
    );
  const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totp.id });
  if (chErr) throw chErr;
  const { error: vErr } = await supabase.auth.mfa.verify({
    factorId: totp.id,
    challengeId: ch.id,
    code,
  });
  if (vErr) throw vErr;
  await supabase.auth.refreshSession();
}

export default function FinancePortal() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const schoolId = useActiveSchool((s) => s.schoolId);
  const membershipsQ = useMemberships();

  const [activeTab, setActiveTab] = useState<FinanceNavTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [commsOpen, setCommsOpen] = useState(false);
  const [mfaPrompt, setMfaPrompt] = useState<FinanceMfaPrompt | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const feedQ = useQuery({
    queryKey: ['finance', schoolId],
    queryFn: () => financeWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  const notificationsCountQ = useQuery({
    queryKey: ['portal-notifications-count', schoolId],
    queryFn: async () => (await listNotifications(30)).filter((n) => !n.read_at).length,
    enabled: !!schoolId,
  });

  useRealtimePortalSync({
    schoolId,
    portalQueryRoots: ['finance'],
  });

  const heldPortalRoles = useMemo(() => {
    const m = (membershipsQ.data ?? []).find((item) => item.membership.school_id === schoolId);
    return (m?.roles ?? []).map((r) => ({ key: r.key, name: r.name }));
  }, [membershipsQ.data, schoolId]);

  const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(
      () => setToast((cur) => (cur?.text === text ? null : cur)),
      tone === 'error' ? 6000 : 4000,
    );
  };

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['finance'] });
  };

  const handleLogout = async () => {
    await signOut().finally(() => navigate('/login', { replace: true }));
  };

  const exportCollectionsCsv = () => {
    if (!feedQ.data) return;
    const rows = [
      ['Receipt', 'Student', 'Admission No', 'Method', 'Amount (GHS)', 'Status', 'Date'],
      ...feedQ.data.payments.map((p) => [
        p.receiptNo ?? '—',
        p.studentName,
        p.admissionNo,
        p.method,
        (p.amountPesewas / 100).toFixed(2),
        p.status,
        p.createdAt,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edutrack-finance-collections-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported collections CSV.');
  };

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen w-full bg-[#f1f5f9] p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (feedQ.isError || !feedQ.data) {
    return (
      <div className="min-h-screen bg-[#f1f5f9] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h2 className="text-base font-semibold text-slate-950">Unable to Load Finance Portal</h2>
          <p className="text-xs text-slate-500">
            {feedQ.error instanceof Error
              ? feedQ.error.message
              : 'Verify your Accountant role and network connection.'}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void feedQ.refetch()}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const feed = feedQ.data;
  const termLabel =
    feed.school.currentTerm && feed.school.academicYear
      ? `${feed.school.academicYear} ${feed.school.currentTerm}`
      : feed.school.currentTerm || feed.school.academicYear || 'Current Term';

  const pendingPaymentsCount = feed.payments.filter((p) => p.status === 'pending').length;
  const pendingAdjustmentsCount =
    feed.adjustments.filter((a) => a.status === 'pending').length +
    feed.refunds.filter((r) => r.status === 'pending').length;
  const hasOpenSession = feed.cashierSessions.some((s) => s.isMine && s.status === 'open');

  return (
    <PortalErrorBoundary
      portalName="Finance & Treasury Portal"
      onSignOut={() => void handleLogout()}
    >
      <div className="min-h-screen w-full bg-[#f1f5f9] text-slate-950 flex flex-col overflow-x-clip">
        <FinanceTopHeader
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          schoolName={feed.school.name}
          termLabel={termLabel}
          fullName={feed.profile.fullName}
          email={feed.profile.email}
          avatarUrl={feed.profile.avatarUrl}
          aal={feed.profile.aal}
          pendingPaymentsCount={pendingPaymentsCount}
          pendingAdjustmentsCount={pendingAdjustmentsCount}
          hasOpenSession={hasOpenSession}
          unreadNotificationsCount={notificationsCountQ.data ?? 0}
          heldPortalRoles={heldPortalRoles}
          onSwitchPortalRole={(roleKey) => {
            if (roleKey === 'director') navigate('/app');
            else if (roleKey === 'administrator') navigate('/app/admin');
            else if (roleKey === 'headteacher') navigate('/app/headteacher');
            else if (roleKey === 'teacher') navigate('/app/teacher');
            else if (roleKey === 'hr') navigate('/app/hr');
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          isMobileOpen={isMobileOpen}
          onOpenMobileMenu={() => setIsMobileOpen(true)}
          onCloseMobile={() => setIsMobileOpen(false)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenComms={() => setCommsOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          onLogout={() => void handleLogout()}
        />

        <main className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
          <div key={activeTab} className="portal-tab-enter w-full">
            {activeTab === 'dashboard' && (
              <FinanceDashboard
                feed={feed}
                onNavigate={setActiveTab}
                onExportCsv={exportCollectionsCsv}
              />
            )}
            {activeTab === 'structures' && (
              <FeeStructuresView feed={feed} onRefresh={refresh} onToast={showToast} />
            )}
            {activeTab === 'bills' && (
              <BillsAndStatementsView
                feed={feed}
                searchQuery={searchQuery}
                onRefresh={refresh}
                onToast={showToast}
              />
            )}
            {activeTab === 'payments' && (
              <PaymentsAndCashierView
                feed={feed}
                searchQuery={searchQuery}
                onRequireMfa={setMfaPrompt}
                onRefresh={refresh}
                onToast={showToast}
              />
            )}
            {activeTab === 'receipts' && (
              <ReceiptsRegisterView feed={feed} onRefresh={refresh} onToast={showToast} />
            )}
            {activeTab === 'adjustments' && <AdjustmentsAndRefundsView feed={feed} />}
            {activeTab === 'reconciliation' && <ReconciliationView feed={feed} />}
            {activeTab === 'reminders' && (
              <RemindersView feed={feed} onRefresh={refresh} onToast={showToast} />
            )}
            {activeTab === 'reports' && (
              <FinanceReportsAuditView feed={feed} onExportCsv={exportCollectionsCsv} />
            )}
            {activeTab === 'account' && (
              <FinanceAccountView
                feed={feed}
                heldRoles={heldPortalRoles}
                onRefresh={refresh}
                onToast={showToast}
                onGlobalSignOut={async () => {
                  await getSupabase().auth.signOut({ scope: 'global' });
                  navigate('/login', { replace: true });
                }}
              />
            )}
          </div>
        </main>

        <FinanceMfaModal
          prompt={mfaPrompt}
          onClose={() => setMfaPrompt(null)}
          onOpenSecurityTab={() => setActiveTab('account')}
          onVerifyCode={async (code) => {
            await verifyTotp(code);
            await queryClient.invalidateQueries({ queryKey: ['permissions'] });
            await refresh();
          }}
        />

        <FinanceHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

        <PortalNotificationsDrawer
          open={notificationsOpen}
          schoolId={feed.school.id}
          accentClass="bg-slate-900 hover:bg-slate-950"
          onClose={() => setNotificationsOpen(false)}
          onToast={showToast}
        />

        <PortalCommunicationDrawer
          open={commsOpen}
          schoolId={feed.school.id}
          accentClass="bg-slate-900 hover:bg-slate-950"
          onClose={() => setCommsOpen(false)}
          onToast={showToast}
        />

        {toast && (
          <div
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={`fixed bottom-5 right-5 z-50 max-w-sm w-full bg-white rounded-2xl border shadow-xl p-3.5 flex items-start gap-3 ${
              toast.tone === 'error' ? 'border-rose-300' : 'border-slate-200'
            }`}
          >
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                toast.tone === 'error' ? 'bg-rose-50 text-rose-600' : 'bg-slate-900 text-amber-400'
              }`}
            >
              {toast.tone === 'error' ? (
                <AlertCircle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div
                className={`text-xs font-semibold ${
                  toast.tone === 'error' ? 'text-rose-700' : 'text-slate-950'
                }`}
              >
                {toast.tone === 'error' ? 'Action Failed' : 'Completed'}
              </div>
              <p className="text-xs text-slate-600 mt-0.5 break-words">{toast.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </PortalErrorBoundary>
  );
}
