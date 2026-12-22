import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { getSupabase, hrWorkspaceFeed, listNotifications } from '@edutrack/api-client';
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
  HrHelpModal,
  HrMfaModal,
  HrSidebar,
  HrTopBar,
  type HrMfaPrompt,
  type HrNavTab,
} from './components/HrShell';
import { HrDashboard } from './components/HrDashboard';
import {
  LeaveAndHolidaysView,
  StaffAttendanceView,
  StaffDirectoryView,
  StaffDocumentsView,
} from './components/HrPeopleViews';
import {
  AppraisalsView,
  HrAccountView,
  HrAuditView,
  PayrollRunsView,
  PayslipsArchiveView,
  TrainingView,
} from './components/HrPayrollAndGrowthViews';

async function verifyTotp(code: string): Promise<void> {
  const supabase = getSupabase();
  const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
  if (listErr) throw listErr;
  const totp = factors?.totp?.[0];
  if (!totp)
    throw new Error(
      'No authenticator factor enrolled on this account. Enroll one under Self-Service & MFA.',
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

export default function HrPortal() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const schoolId = useActiveSchool((s) => s.schoolId);
  const membershipsQ = useMemberships();

  const [activeTab, setActiveTab] = useState<HrNavTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [commsOpen, setCommsOpen] = useState(false);
  const [mfaPrompt, setMfaPrompt] = useState<HrMfaPrompt | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const feedQ = useQuery({
    queryKey: ['hr', schoolId],
    queryFn: () => hrWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  const notificationsCountQ = useQuery({
    queryKey: ['portal-notifications-count', schoolId],
    queryFn: async () => (await listNotifications(30)).filter((n) => !n.read_at).length,
    enabled: !!schoolId,
  });

  useRealtimePortalSync({
    schoolId,
    portalQueryRoots: ['hr'],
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
    await queryClient.invalidateQueries({ queryKey: ['hr'] });
  };

  const handleLogout = async () => {
    await signOut().finally(() => navigate('/login', { replace: true }));
  };

  const exportStaffCsv = () => {
    if (!feedQ.data) return;
    const rows = [
      [
        'Employee No',
        'Full Name',
        'Email',
        'Roles',
        'Department',
        'Job Title',
        'Contract Type',
        'Status',
      ],
      ...feedQ.data.staff.map((s) => [
        s.employeeNo || '—',
        s.fullName,
        s.email,
        s.roleNames,
        s.department || '—',
        s.jobTitle || '—',
        s.contractType,
        s.status,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edutrack-hr-staff-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported staff directory CSV.');
  };

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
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
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h2 className="text-base font-semibold text-slate-950">Unable to Load HR Portal</h2>
          <p className="text-xs text-slate-500">
            {feedQ.error instanceof Error
              ? feedQ.error.message
              : 'Verify your HR role and network connection.'}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void feedQ.refetch()}
              className="px-4 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#162d4a] text-white text-xs font-semibold cursor-pointer"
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
  const pendingLeaveCount = feed.leaveRequests.filter((l) => l.status === 'pending').length;
  const draftPayrollCount = feed.payrollRuns.filter((r) => r.status === 'draft').length;
  const pendingChangesCount = feed.detailChangeRequests.filter(
    (d) => d.status === 'pending',
  ).length;

  return (
    <PortalErrorBoundary portalName="HR & Payroll Portal" onSignOut={() => void handleLogout()}>
      <div className="min-h-screen w-full bg-[#f8fafc] text-slate-950 flex overflow-x-clip">
        <HrSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          schoolName={feed.school.name}
          pendingLeaveCount={pendingLeaveCount}
          draftPayrollCount={draftPayrollCount}
          pendingChangesCount={pendingChangesCount}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((p) => !p)}
          isMobileOpen={isMobileOpen}
          onCloseMobile={() => setIsMobileOpen(false)}
          onLogout={() => void handleLogout()}
        />

        <div className="flex-1 min-w-0 flex flex-col min-h-screen lg:h-screen overflow-hidden">
          <HrTopBar
            activeTab={activeTab}
            schoolName={feed.school.name}
            fullName={feed.profile.fullName}
            email={feed.profile.email}
            avatarUrl={feed.profile.avatarUrl}
            aal={feed.profile.aal}
            unreadNotificationsCount={notificationsCountQ.data ?? 0}
            heldPortalRoles={heldPortalRoles}
            onSwitchPortalRole={(roleKey) => {
              if (roleKey === 'director') navigate('/app');
              else if (roleKey === 'administrator') navigate('/app/admin');
              else if (roleKey === 'headteacher') navigate('/app/headteacher');
              else if (roleKey === 'teacher') navigate('/app/teacher');
              else if (roleKey === 'accountant') navigate('/app/finance');
            }}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenMobileMenu={() => setIsMobileOpen(true)}
            onSelectTab={setActiveTab}
            onOpenNotifications={() => setNotificationsOpen(true)}
            onOpenComms={() => setCommsOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            onLogout={() => void handleLogout()}
          />

          <main className="flex-1 min-w-0 bg-[#f8fafc] px-3 sm:px-5 lg:px-6 py-4 overflow-y-auto overflow-x-hidden">
            <div key={activeTab} className="portal-tab-enter w-full space-y-4">
              {activeTab === 'dashboard' && (
                <HrDashboard feed={feed} onNavigate={setActiveTab} onExportCsv={exportStaffCsv} />
              )}
              {activeTab === 'directory' && (
                <StaffDirectoryView
                  feed={feed}
                  searchQuery={searchQuery}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}
              {activeTab === 'documents' && (
                <StaffDocumentsView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}
              {activeTab === 'leave' && (
                <LeaveAndHolidaysView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}
              {activeTab === 'attendance' && (
                <StaffAttendanceView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}
              {activeTab === 'payroll' && (
                <PayrollRunsView
                  feed={feed}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}
              {activeTab === 'payslips' && <PayslipsArchiveView feed={feed} />}
              {activeTab === 'appraisals' && (
                <AppraisalsView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}
              {activeTab === 'training' && (
                <TrainingView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}
              {activeTab === 'audit' && <HrAuditView feed={feed} onExportCsv={exportStaffCsv} />}
              {activeTab === 'account' && (
                <HrAccountView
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
        </div>

        <HrMfaModal
          prompt={mfaPrompt}
          onClose={() => setMfaPrompt(null)}
          onOpenSecurityTab={() => setActiveTab('account')}
          onVerifyCode={async (code) => {
            await verifyTotp(code);
            await queryClient.invalidateQueries({ queryKey: ['permissions'] });
            await refresh();
          }}
        />

        <HrHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

        <PortalNotificationsDrawer
          open={notificationsOpen}
          schoolId={feed.school.id}
          accentClass="bg-[#1e3a5f] hover:bg-[#162d4a]"
          onClose={() => setNotificationsOpen(false)}
          onToast={showToast}
        />

        <PortalCommunicationDrawer
          open={commsOpen}
          schoolId={feed.school.id}
          accentClass="bg-[#1e3a5f] hover:bg-[#162d4a]"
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
                toast.tone === 'error'
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-[#1e3a5f]/10 text-[#1e3a5f]'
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
