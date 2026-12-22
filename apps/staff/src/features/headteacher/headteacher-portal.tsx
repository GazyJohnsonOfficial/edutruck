import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { getSupabase, headteacherWorkspaceFeed } from '@edutrack/api-client';
import { signOut } from '../../lib/session';
import { useActiveSchool } from '../../lib/active-school';
import { useRealtimePortalSync } from '../../lib/use-realtime-sync';
import { useMemberships } from '../permissions/use-permissions';
import type { HeadteacherNavTab, MfaPromptRequest } from './types/headteacher';
import {
  HeadteacherHelpModal,
  HeadteacherMfaModal,
  HeadteacherSidebar,
  HeadteacherTopBar,
} from './components/HeadteacherShell';
import { ApprovalsInboxView, LeadershipDashboardView } from './components/DashboardAndInboxView';
import { MarksAndResultsView } from './components/MarksAndResultsView';
import { ReportCardsView } from './components/ReportCardsView';
import { StudentsDecisionsView } from './components/StudentsDecisionsView';
import { AttendanceOversightView, StaffSupervisionView } from './components/AttendanceAndStaffView';
import {
  AcademicOfficeView,
  ParentsEscalationsView,
  PerformanceAnalyticsView,
  SensitiveAuditOversightView,
} from './components/PerformanceParentsOfficeView';
import { AccountAndSettingsView } from './components/AccountAndSettingsView';
import './headteacher.css';

async function verifyTotp(code: string): Promise<void> {
  const supabase = getSupabase();
  const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
  if (listErr) throw listErr;
  const totp = factors?.totp?.[0];
  if (!totp) throw new Error('No authenticator factor enrolled on this account.');
  const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totp.id });
  if (chErr) throw chErr;
  const { error: vErr } = await supabase.auth.mfa.verify({
    factorId: totp.id,
    challengeId: ch.id,
    code,
  });
  if (vErr) throw vErr;
}

export default function HeadteacherPortal() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const schoolId = useActiveSchool((s) => s.schoolId);
  const membershipsQ = useMemberships();

  const [activeTab, setActiveTab] = useState<HeadteacherNavTab>('home');
  const [accountSubTab, setAccountSubTab] = useState<
    'profile' | 'security' | 'notifications' | 'leave' | 'policy'
  >('profile');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mfaPrompt, setMfaPrompt] = useState<MfaPromptRequest | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const feedQ = useQuery({
    queryKey: ['headteacher', schoolId],
    queryFn: () => headteacherWorkspaceFeed(schoolId!),
    enabled: !!schoolId,
  });

  useRealtimePortalSync({
    schoolId,
    portalQueryRoots: ['headteacher'],
  });

  const heldPortalRoles = useMemo(() => {
    const m = (membershipsQ.data ?? []).find((item) => item.membership.school_id === schoolId);
    return (m?.roles ?? []).map((r) => ({ key: r.key, name: r.name }));
  }, [membershipsQ.data, schoolId]);

  const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4000);
  };

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['headteacher'] });
  };

  const handleLogout = async () => {
    await signOut().finally(() => navigate('/login', { replace: true }));
  };

  if (feedQ.isLoading) {
    return (
      <div className="min-h-screen bg-[#F4F5F7] p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-36 rounded-[22px] bg-white border border-zinc-200/80 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (feedQ.isError || !feedQ.data) {
    return (
      <div className="min-h-screen bg-[#F4F5F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-[24px] p-6 border border-zinc-200/80 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
          <h2 className="text-base font-semibold text-zinc-950">
            Unable to Load Headteacher Portal
          </h2>
          <p className="text-xs text-zinc-500">
            {feedQ.error instanceof Error
              ? feedQ.error.message
              : 'Verify your Headteacher role and network connection.'}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void feedQ.refetch()}
              className="px-4 py-2 rounded-full bg-[#18181B] text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-full bg-[#F4F5F7] text-zinc-900 text-xs font-semibold cursor-pointer"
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

  const pendingDecisionsCount =
    feed.marksSheets.filter((s) => s.status === 'submitted' || s.status === 'in_review').length +
    feed.markCorrections.filter((c) => c.status === 'pending').length +
    feed.attendanceCorrections.filter((c) => c.status === 'pending').length +
    feed.statusRequests.filter((r) => r.status === 'pending_headteacher').length +
    feed.promotionBatches.filter((b) => b.status === 'submitted_to_headteacher').length +
    feed.assignments.filter((a) => a.approvalStatus === 'pending').length +
    feed.leaveRequests.filter((l) => l.status === 'pending').length +
    feed.notices.filter((n) => n.status === 'draft').length +
    feed.escalations.filter((e) => e.status !== 'closed').length;

  const escalationsCount = feed.escalations.filter((e) => e.status !== 'closed').length;

  const navigateToTab = (
    tab: HeadteacherNavTab,
    sub?: 'profile' | 'security' | 'notifications' | 'leave' | 'policy',
  ) => {
    setActiveTab(tab);
    if (sub) setAccountSubTab(sub);
  };

  return (
    <div className="headteacher-portal min-h-screen w-full bg-[#F4F5F7] text-zinc-950 flex overflow-x-clip">
      <HeadteacherSidebar
        activeTab={activeTab}
        onSelectTab={(t) => navigateToTab(t)}
        schoolName={feed.school.name}
        termLabel={termLabel}
        pendingDecisionsCount={pendingDecisionsCount}
        escalationsCount={escalationsCount}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((p) => !p)}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
        onLogout={() => void handleLogout()}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen lg:h-screen overflow-hidden">
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-7 py-5 overflow-y-auto overflow-x-hidden">
          <div className="w-full space-y-5">
            <HeadteacherTopBar
              schoolName={feed.school.name}
              termLabel={termLabel}
              fullName={feed.profile.fullName}
              email={feed.profile.email}
              aal={feed.profile.aal}
              pendingDecisionsCount={pendingDecisionsCount}
              heldPortalRoles={heldPortalRoles}
              onSwitchPortalRole={(roleKey) => {
                if (roleKey === 'director') navigate('/app');
                else if (roleKey === 'administrator') navigate('/app/admin');
                else if (roleKey === 'teacher') navigate('/app/teacher');
              }}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onOpenMobileMenu={() => setIsMobileOpen(true)}
              onSelectTab={navigateToTab}
              onOpenHelp={() => setHelpOpen(true)}
              onLogout={() => void handleLogout()}
            />

            <div key={activeTab} className="ht-page-transition space-y-5">
              {activeTab === 'home' && (
                <LeadershipDashboardView feed={feed} onNavigate={navigateToTab} />
              )}

              {activeTab === 'approvals' && (
                <ApprovalsInboxView feed={feed} onNavigate={navigateToTab} />
              )}

              {activeTab === 'marks' && (
                <MarksAndResultsView
                  feed={feed}
                  searchQuery={searchQuery}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}

              {activeTab === 'report_cards' && (
                <ReportCardsView
                  feed={feed}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}

              {activeTab === 'students' && (
                <StudentsDecisionsView
                  feed={feed}
                  searchQuery={searchQuery}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}

              {activeTab === 'attendance' && (
                <AttendanceOversightView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}

              {activeTab === 'staff' && (
                <StaffSupervisionView feed={feed} onRefresh={refresh} onToast={showToast} />
              )}

              {activeTab === 'performance' && (
                <PerformanceAnalyticsView feed={feed} onToast={showToast} />
              )}

              {activeTab === 'parents' && (
                <ParentsEscalationsView
                  feed={feed}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                />
              )}

              {activeTab === 'academic_office' && (
                <AcademicOfficeView
                  feed={feed}
                  onRequireMfa={setMfaPrompt}
                  onRefresh={refresh}
                  onToast={showToast}
                  onOpenPolicy={() => navigateToTab('account', 'policy')}
                />
              )}

              {activeTab === 'oversight' && <SensitiveAuditOversightView feed={feed} />}

              {activeTab === 'account' && (
                <AccountAndSettingsView
                  feed={feed}
                  initialSubTab={accountSubTab}
                  onRefresh={refresh}
                  onLogout={() => void handleLogout()}
                  onToast={showToast}
                />
              )}
            </div>
          </div>
        </main>
      </div>

      <HeadteacherMfaModal
        prompt={mfaPrompt}
        onClose={() => setMfaPrompt(null)}
        onVerifyCode={async (code) => {
          await verifyTotp(code);
          await queryClient.invalidateQueries({ queryKey: ['permissions'] });
          await refresh();
        }}
      />

      <HeadteacherHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-full text-xs font-semibold shadow-lg flex items-center gap-2 ${
            toast.tone === 'error' ? 'bg-amber-700 text-white' : 'bg-[#18181B] text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
