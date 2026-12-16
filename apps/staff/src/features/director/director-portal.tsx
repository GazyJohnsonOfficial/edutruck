import React, { useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  createChangeRequest,
  createDelegation,
  decideAdjustment,
  decideExpense,
  decideLeave,
  decideMarkCorrection,
  decideRefund,
  delegateApprovalItem,
  logReportExport,
  markNotificationRead,
  deleteNotification,
  clearReadNotifications,
  rejectPayment,
  releaseReportCards,
  reviewMarkSheet,
  revokeDelegation,
  sendNotice,
  signOffModeration,
  upsertReportSchedule,
  verifyPayment,
  type ApprovalDecision,
} from '@edutrack/api-client';
import { useDirectorData, mapFinanceSeriesToChart } from './data/use-director-data';
import {
  buildLiveReports,
  mergeReportSchedules,
  useOperationalData,
} from './data/use-operational-data';
import { useAccountData } from './data/use-account-data';
import { useActiveSchool } from '../../lib/active-school';
import {
  Calendar,
  ChevronDown,
  Radio,
  Download,
  SlidersHorizontal,
  GripVertical,
  EyeOff,
  Columns2,
  RotateCcw,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import type {
  AcademicProgramOverview,
  ActiveSession,
  AdminChangeRequest,
  ApprovalDelegation,
  ApprovalRequest,
  AuditCategory,
  AuditLogEntry,
  BentoWidgetConfig,
  BentoWidgetId,
  BentoWidgetSpan,
  BudgetLine,
  CashierSession,
  ClassPerformance,
  CurrencyCode,
  DelegationLogEntry,
  DelegationScope,
  DirectorProfile,
  DiscountRefundEntry,
  ExpenseEntry,
  ExportLogRecord,
  GovernanceSubTab,
  LanguageCode,
  LeaveRequestItem,
  NotificationItem,
  ReadyReport,
  SchoolNotice,
  SchoolSettingsSnapshot,
  StaffMemberOverview,
  SubjectPerformance,
  TimeframeOption,
  TopNavTab} from './types/school';
import {
  ATTENDANCE_OUTLIERS,
  AUTHORIZED_DELEGATES,
  DEFAULT_BENTO_LAYOUT,
  INITIAL_ACADEMIC_PROGRAMS,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_LOGS,
  INITIAL_BUDGET_LINES,
  INITIAL_CASHIER_SESSIONS,
  INITIAL_CLASSES,
  INITIAL_DELEGATIONS,
  INITIAL_DELEGATION_LOGS,
  INITIAL_DIRECTOR_PROFILE,
  INITIAL_DISCOUNT_REFUNDS,
  INITIAL_EXPENSES,
  INITIAL_EXPORT_LOGS,
  INITIAL_LEAVE_REQUESTS,
  INITIAL_NOTICES,
  INITIAL_NOTIFICATIONS,
  INITIAL_REPORTS,
  INITIAL_SCHOOL_SETTINGS,
  INITIAL_SESSIONS,
  INITIAL_STAFF,
  INITIAL_SUBJECTS,
  SCHOOL_ROLES,
  TIMEFRAME_METRICS
} from './types/school';
import { TopNav } from './components/TopNav';
import { WelcomeBanner } from './components/WelcomeBanner';
import { CustomizePanel } from './components/CustomizePanel';
import { CommandPalette } from './components/CommandPalette';
import {
  CollectionsTrendsCard,
  FeesOverviewCard,
  OperationsSnapshotColumn,
  PendingApprovalsDarkCard,
  RecentAuditCard,
  SchoolPulseAndBriefGrid,
} from './components/ExecutiveCards';
import {
  AcademicOverviewView,
  FinanceAndSpendingView,
} from './components/AcademicFinanceViews';
import {
  ApprovalsQueueView,
  AuditAndActivityView,
  CommunicationsView,
  OperationsView,
  ReportsAndExportsView,
} from './components/OperationsAndGovernanceViews';
import {
  DirectorAccountPage,
  NotificationsCenterPage,
  RolesAndSettingsReadOnlyView,
} from './components/DirectorAdminPages';
import type {
  ExecutiveDrilldownFocus} from './components/SchoolModals';
import {
  DelegateApprovalModal,
  ExecutiveKpiDrilldownModal,
  MfaApprovalModal,
  NoticeComposerModal,
  RequestAdminChangeModal,
  ScheduleReportModal,
  TermBriefModal,
} from './components/SchoolModals';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ErrorStateBanner } from './components/ErrorStateBanner';
import { signOut } from '../../lib/session';

const STORAGE_KEY = 'steadi_school_director_v3';

interface PersistedState {
  currency: CurrencyCode;
  language: LanguageCode;
  hideNumbers: boolean;
  showWelcome: boolean;
  pettyCashBalance: number;
  bentoLayout: BentoWidgetConfig[];
  approvals: ApprovalRequest[];
  delegations: ApprovalDelegation[];
  delegationLogs: DelegationLogEntry[];
  discountRefunds: DiscountRefundEntry[];
  auditLogs: AuditLogEntry[];
  classes: ClassPerformance[];
  subjects: SubjectPerformance[];
  expenses: ExpenseEntry[];
  budgetLines: BudgetLine[];
  cashierSessions: CashierSession[];
  staff: StaffMemberOverview[];
  leaveRequests: LeaveRequestItem[];
  academicPrograms: AcademicProgramOverview[];
  notices: SchoolNotice[];
  reports: ReadyReport[];
  exportLogs: ExportLogRecord[];
  changeRequests: AdminChangeRequest[];
  notifications: NotificationItem[];
  directorProfile: DirectorProfile;
  sessions: ActiveSession[];
  schoolSettings: SchoolSettingsSnapshot;
}

const DEFAULT_STATE: PersistedState = {
  currency: 'GHS',
  language: 'EN',
  hideNumbers: false,
  showWelcome: true,
  pettyCashBalance: 1850,
  bentoLayout: DEFAULT_BENTO_LAYOUT,
  approvals: INITIAL_APPROVALS,
  delegations: INITIAL_DELEGATIONS,
  delegationLogs: INITIAL_DELEGATION_LOGS,
  discountRefunds: INITIAL_DISCOUNT_REFUNDS,
  auditLogs: INITIAL_AUDIT_LOGS,
  classes: INITIAL_CLASSES,
  subjects: INITIAL_SUBJECTS,
  expenses: INITIAL_EXPENSES,
  budgetLines: INITIAL_BUDGET_LINES,
  cashierSessions: INITIAL_CASHIER_SESSIONS,
  staff: INITIAL_STAFF,
  leaveRequests: INITIAL_LEAVE_REQUESTS,
  academicPrograms: INITIAL_ACADEMIC_PROGRAMS,
  notices: INITIAL_NOTICES,
  reports: INITIAL_REPORTS,
  exportLogs: INITIAL_EXPORT_LOGS,
  changeRequests: [],
  notifications: INITIAL_NOTIFICATIONS,
  directorProfile: INITIAL_DIRECTOR_PROFILE,
  sessions: INITIAL_SESSIONS,
  schoolSettings: INITIAL_SCHOOL_SETTINGS,
};

function loadInitialState(): { data: PersistedState; corrupted: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: DEFAULT_STATE, corrupted: false };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object') {
      return { data: DEFAULT_STATE, corrupted: true };
    }
    return {
      corrupted: false,
      data: {
        ...DEFAULT_STATE,
        ...parsed,
        currency: 'GHS',
        bentoLayout:
          Array.isArray(parsed.bentoLayout) &&
          parsed.bentoLayout.length === DEFAULT_BENTO_LAYOUT.length
            ? parsed.bentoLayout
            : DEFAULT_STATE.bentoLayout,
        approvals: Array.isArray(parsed.approvals) ? parsed.approvals : DEFAULT_STATE.approvals,
        delegations: Array.isArray(parsed.delegations)
          ? parsed.delegations
          : DEFAULT_STATE.delegations,
        delegationLogs: Array.isArray(parsed.delegationLogs)
          ? parsed.delegationLogs
          : DEFAULT_STATE.delegationLogs,
        discountRefunds: Array.isArray(parsed.discountRefunds)
          ? parsed.discountRefunds
          : DEFAULT_STATE.discountRefunds,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : DEFAULT_STATE.auditLogs,
        classes: Array.isArray(parsed.classes) ? parsed.classes : DEFAULT_STATE.classes,
        notices: Array.isArray(parsed.notices) ? parsed.notices : DEFAULT_STATE.notices,
        reports: Array.isArray(parsed.reports) ? parsed.reports : DEFAULT_STATE.reports,
        exportLogs: Array.isArray(parsed.exportLogs)
          ? parsed.exportLogs
          : DEFAULT_STATE.exportLogs,
        changeRequests: Array.isArray(parsed.changeRequests)
          ? parsed.changeRequests
          : DEFAULT_STATE.changeRequests,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : DEFAULT_STATE.notifications,
      },
    };
  } catch {
    return { data: DEFAULT_STATE, corrupted: true };
  }
}

const CrashPreviewWidget: React.FC = () => {
  throw new Error(
    'Simulated widget render failure: Whole-school telemetry stream disconnected (ERR_EDU_503).'
  );
};

const SPAN_CLASS_MAP: Record<BentoWidgetSpan, string> = {
  half: 'lg:col-span-6',
  wide: 'lg:col-span-7',
  narrow: 'lg:col-span-5',
  full: 'lg:col-span-12',
};

const ROW_SPAN_MAP: Record<BentoWidgetId, string> = {
  'fees-overview': 'lg:row-span-2',
  'school-pulse': 'lg:row-span-3',
  'collections-trends': 'lg:row-span-3',
  'pending-approvals': 'lg:row-span-2',
  'recent-audit': 'lg:row-span-3',
  'operations-snapshot': 'lg:row-span-3',
};

const SPAN_CYCLE: BentoWidgetSpan[] = ['half', 'wide', 'narrow', 'full'];

/** Neutral settings shown in live mode while the settings RPC is loading. */
const LIVE_EMPTY_SETTINGS: SchoolSettingsSnapshot = {
  schoolName: '—',
  motto: '—',
  academicYear: '—',
  currentTerm: '—',
  termDates: '—',
  nextHoliday: '—',
  gradingScheme: [],
  feePolicy: {
    gracePeriodDays: 0,
    latePenaltyPct: 0,
    siblingDiscountPct: 0,
    bursarDailyCashLimit: 0,
  },
  branding: { primaryColor: '#191919', accentColor: '#FF6A1A', crestLabel: '—' },
};

export default function App() {
  const [initialLoad] = useState(loadInitialState);
  const [state, setState] = useState<PersistedState>(initialLoad.data);
  const [storageError, setStorageError] = useState<boolean>(initialLoad.corrupted);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [syncError, setSyncError] = useState<boolean>(false);
  const [retryingSync, setRetryingSync] = useState<boolean>(false);
  const [testBoundaryCrash, setTestBoundaryCrash] = useState<boolean>(false);

  const [activeNav, setActiveNav] = useState<TopNavTab>('Executive');
  const [governanceTab, setGovernanceTab] = useState<GovernanceSubTab>('Approvals');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('This Term');
  const [timeframeOpen, setTimeframeOpen] = useState(false);
  const [liveUpdate, setLiveUpdate] = useState(true);
  const [customizeMode, setCustomizeMode] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [draggedWidgetId, setDraggedWidgetId] = useState<BentoWidgetId | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<BentoWidgetId | null>(null);

  /* Modals */
  const [mfaPendingApproval, setMfaPendingApproval] = useState<ApprovalRequest | null>(null);
  const [mfaPendingAction, setMfaPendingAction] = useState<{
    title: string;
    onConfirm: () => void;
  } | null>(null);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [scheduleReportTarget, setScheduleReportTarget] = useState<ReadyReport | null>(null);
  const [adminChangeArea, setAdminChangeArea] = useState<
    'Roles & Access' | 'School Settings' | null
  >(null);
  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [drilldownFocus, setDrilldownFocus] = useState<ExecutiveDrilldownFocus | null>(null);
  const [delegateModalOpen, setDelegateModalOpen] = useState(false);
  const [delegateTargetItem, setDelegateTargetItem] = useState<ApprovalRequest | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    variant: 'default' | 'error';
  } | null>(null);

  /* Live backend data (RLS/RPC-gated). Falls back to bundled preview data
     when there is no active school or the queries fail. */
  const live = useDirectorData();
  const ops = useOperationalData();
  const account = useAccountData();
  const activeSchoolId = useActiveSchool((s) => s.schoolId);
  // Live mode (a school is active) must never surface bundled Steadi preview
  // data — empty results render as empty states instead of fake figures.
  const isLive = !!activeSchoolId;
  const queryClient = useQueryClient();
  const refreshLiveData = () =>
    queryClient.invalidateQueries({ queryKey: ['director'] });

  const timeframeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setStorageError(true);
    }
  }, [state]);

  useEffect(() => {
    const out = (e: MouseEvent) => {
      if (timeframeRef.current && !timeframeRef.current.contains(e.target as Node)) {
        setTimeframeOpen(false);
      }
    };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const showToast = (message: string, variant: 'default' | 'error' = 'default') => {
    setToast({ message, variant });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3400);
  };

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      showToast('Campus network connection restored');
    };
    const onOffline = () => {
      setIsOffline(true);
      showToast('Network connection lost', 'error');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleRetrySync = () => {
    setRetryingSync(true);
    setTimeout(() => {
      setRetryingSync(false);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOffline(true);
        showToast('Still offline — unable to reconnect', 'error');
      } else {
        setIsOffline(false);
        setSyncError(false);
        showToast('School telemetry feed reconnected');
      }
    }, 650);
  };

  const appendAuditEntry = (
    what: string,
    category: AuditCategory,
    before: string,
    after: string
  ): AuditLogEntry => ({
    id: `aud-${Date.now()}`,
    who: directorProfile.fullName,
    role: 'Proprietor / Director',
    what,
    category,
    when: 'Just now',
    before,
    after,
    unusual: false,
  });

  /* ─── Bento Layout Handlers ─── */
  const handleToggleWidgetVisibility = (id: BentoWidgetId) => {
    setState((prev) => ({
      ...prev,
      bentoLayout: prev.bentoLayout.map((item) =>
        item.id === id ? { ...item, visible: !item.visible } : item
      ),
    }));
  };

  const handleCycleWidgetSpan = (id: BentoWidgetId) => {
    setState((prev) => ({
      ...prev,
      bentoLayout: prev.bentoLayout.map((item) => {
        if (item.id !== id) return item;
        const nextIdx = (SPAN_CYCLE.indexOf(item.span) + 1) % SPAN_CYCLE.length;
        return { ...item, span: SPAN_CYCLE[nextIdx]! };
      }),
    }));
  };

  const handleMoveWidget = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= state.bentoLayout.length) return;
    setState((prev) => {
      const next = [...prev.bentoLayout];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(targetIdx, 0, moved);
      return { ...prev, bentoLayout: next };
    });
  };

  const handleReorderWidgets = (fromId: BentoWidgetId, toId: BentoWidgetId) => {
    if (fromId === toId) return;
    setState((prev) => {
      const next = [...prev.bentoLayout];
      const fromIdx = next.findIndex((w) => w.id === fromId);
      const toIdx = next.findIndex((w) => w.id === toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = next.splice(fromIdx, 1);
      if (!moved) return prev;
      next.splice(toIdx, 0, moved);
      return { ...prev, bentoLayout: next };
    });
    showToast('Executive Bento layout updated');
  };

  const handleApplyPreset = (widgets: BentoWidgetConfig[]) => {
    setState((prev) => ({
      ...prev,
      bentoLayout: widgets.map((w) => ({ ...w })),
    }));
    showToast('Layout preset applied');
  };

  const handleResetLayout = () => {
    setState((prev) => ({
      ...prev,
      showWelcome: true,
      bentoLayout: DEFAULT_BENTO_LAYOUT,
    }));
    showToast('Default Director layout restored');
  };

  /* ─── Director Approval, Export & Oversight Handlers ─── */
  const commitApprovalDecision = (req: ApprovalRequest, decision: 'Approved' | 'Declined') => {
    // Live items decide through the permission-checked RPCs; preview items
    // only mutate local state.
    if (req.source) {
      const src = req.source;
      const rpcDecision: ApprovalDecision = decision === 'Approved' ? 'approved' : 'rejected';
      void (async () => {
        try {
          switch (src.kind) {
            case 'adjustment':
              await decideAdjustment(src.id, rpcDecision);
              break;
            case 'refund':
              await decideRefund(src.id, rpcDecision);
              break;
            case 'payment':
              if (rpcDecision === 'approved') await verifyPayment(src.id);
              else await rejectPayment(src.id);
              break;
            case 'mark_correction':
              await decideMarkCorrection(src.id, rpcDecision);
              break;
            case 'mark_sheet':
              await reviewMarkSheet(
                src.id,
                rpcDecision === 'approved' ? 'approved' : 'returned'
              );
              break;
            case 'expense':
              await decideExpense(src.id, rpcDecision);
              break;
          }
          await refreshLiveData();
        } catch (e) {
          showToast(e instanceof Error ? e.message : 'Decision failed', 'error');
        }
      })();
    }
    const audit = appendAuditEntry(
      `${decision} ${req.category}: ${req.title}`,
      'Approvals',
      req.beforeState,
      decision === 'Approved' ? req.afterState : 'Declined by Proprietor'
    );
    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === req.id ? { ...a, status: decision } : a
      ),
      expenses:
        decision === 'Approved' && (req.id === 'apr-101' || req.id === 'apr-102')
          ? prev.expenses.map((exp) =>
              (req.id === 'apr-101' && exp.id === 'exp-1') ||
              (req.id === 'apr-102' && exp.id === 'exp-3')
                ? { ...exp, status: 'Settled' as const }
                : exp
            )
          : prev.expenses,
      discountRefunds:
        decision === 'Approved' && (req.id === 'apr-103' || req.id === 'apr-107')
          ? prev.discountRefunds.map((dr) =>
              (req.id === 'apr-103' && dr.id === 'dr-2') ||
              (req.id === 'apr-107' && dr.id === 'dr-1')
                ? { ...dr, status: 'Approved' as const }
                : dr
            )
          : prev.discountRefunds,
      classes:
        decision === 'Approved' && req.id === 'apr-108'
          ? prev.classes.map((cls) =>
              cls.id === 'cls-11a' ? { ...cls, reportStatus: 'Published' as const } : cls
            )
          : prev.classes,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    showToast(
      `${decision}: ${req.title}`,
      decision === 'Declined' ? 'error' : 'default'
    );
  };

  const handleApproveRequest = (req: ApprovalRequest) => {
    if (req.requiresMfa) {
      setMfaPendingApproval(req);
      return;
    }
    commitApprovalDecision(req, 'Approved');
  };

  const handleDeclineRequest = (req: ApprovalRequest) => {
    commitApprovalDecision(req, 'Declined');
  };

  const handleOpenDelegateAway = () => {
    setDelegateTargetItem(null);
    setDelegateModalOpen(true);
  };

  const handleOpenDelegateItem = (req: ApprovalRequest) => {
    setDelegateTargetItem(req);
    setDelegateModalOpen(true);
  };

  const handleCreateAwayDelegation = (payload: {
    delegateName: string;
    delegateRole: string;
    startDate: string;
    endDate: string;
    scope: DelegationScope;
    reason: string;
  }) => {
    setMfaPendingAction({
      title: `Delegate Away Approvals (${payload.startDate} to ${payload.endDate}) to ${payload.delegateName}`,
      onConfirm: () => {
        const delegate = ops.directory?.find(
          (d) => d.full_name === payload.delegateName || d.full_name.includes(payload.delegateName)
        );
        if (delegate && activeSchoolId) {
          void createDelegation({
            delegateMembershipId: delegate.membership_id,
            startsOn: payload.startDate.slice(0, 10),
            endsOn: payload.endDate.slice(0, 10),
            scope: payload.scope,
            reason: payload.reason,
          })
            .then(refreshLiveData)
            .catch((e) =>
              showToast(e instanceof Error ? e.message : 'Delegation failed', 'error')
            );
        }
        const todayIso = new Date().toISOString().slice(0, 10);
        const status: ApprovalDelegation['status'] =
          payload.startDate <= todayIso ? 'Active' : 'Scheduled';
        const newDelegation: ApprovalDelegation = {
          id: `del-${Date.now()}`,
          delegator: directorProfile.fullName,
          delegateName: payload.delegateName,
          delegateRole: payload.delegateRole,
          startDate: payload.startDate,
          endDate: payload.endDate,
          scope: payload.scope,
          reason: payload.reason,
          status,
          createdAt: 'Just now',
        };
        const logEntry: DelegationLogEntry = {
          id: `dlog-${Date.now()}`,
          action: 'Delegation Created',
          actor: directorProfile.fullName,
          delegateName: `${payload.delegateName} (${payload.delegateRole})`,
          dateRange: `${payload.startDate} → ${payload.endDate}`,
          scopeOrItem: payload.scope,
          reason: payload.reason,
          loggedAt: 'Just now',
        };
        const audit = appendAuditEntry(
          `Scheduled ${status.toLowerCase()} approval delegation to ${payload.delegateName}`,
          'Approvals',
          'Proprietor Direct Review',
          `${payload.scope} (${payload.startDate} to ${payload.endDate})`
        );
        setState((prev) => ({
          ...prev,
          delegations: [newDelegation, ...prev.delegations],
          delegationLogs: [logEntry, ...prev.delegationLogs],
          auditLogs: [audit, ...prev.auditLogs],
        }));
        showToast(`Away delegation ${status.toLowerCase()} for ${payload.delegateName}`);
      },
    });
  };

  const handleDelegateItem = (payload: {
    item: ApprovalRequest;
    delegateName: string;
    delegateRole: string;
    startDate: string;
    endDate: string;
    reason: string;
  }) => {
    setMfaPendingAction({
      title: `Delegate "${payload.item.title}" to ${payload.delegateName}`,
      onConfirm: () => {
        const src = payload.item.source;
        const delegate = ops.directory?.find(
          (d) => d.full_name === payload.delegateName || d.full_name.includes(payload.delegateName)
        );
        if (src && delegate) {
          void delegateApprovalItem({
            delegateMembershipId: delegate.membership_id,
            itemKind: src.kind,
            itemId: src.id,
            itemTitle: payload.item.title,
            startsOn: payload.startDate.slice(0, 10),
            endsOn: payload.endDate.slice(0, 10),
            reason: payload.reason,
          })
            .then(refreshLiveData)
            .catch((e) =>
              showToast(e instanceof Error ? e.message : 'Delegation failed', 'error')
            );
        }
        const dateRange = `${payload.startDate} → ${payload.endDate}`;
        const logEntry: DelegationLogEntry = {
          id: `dlog-${Date.now()}`,
          action: 'Item Delegated',
          actor: directorProfile.fullName,
          delegateName: `${payload.delegateName} (${payload.delegateRole})`,
          dateRange,
          scopeOrItem: payload.item.title,
          reason: payload.reason,
          loggedAt: 'Just now',
        };
        const audit = appendAuditEntry(
          `Delegated approval item "${payload.item.title}" to ${payload.delegateName}`,
          'Approvals',
          'Assigned to Proprietor',
          `Delegated to ${payload.delegateName} (${dateRange})`
        );
        setState((prev) => ({
          ...prev,
          approvals: prev.approvals.map((a) =>
            a.id === payload.item.id
              ? {
                  ...a,
                  delegatedTo: payload.delegateName,
                  delegatedDates: dateRange,
                  delegatedNote: payload.reason,
                }
              : a
          ),
          delegationLogs: [logEntry, ...prev.delegationLogs],
          auditLogs: [audit, ...prev.auditLogs],
        }));
        showToast(`Delegated "${payload.item.title}" to ${payload.delegateName}`);
      },
    });
  };

  const handleReclaimDelegatedItem = (req: ApprovalRequest) => {
    const previousDelegate = req.delegatedTo ?? 'Delegate';
    const logEntry: DelegationLogEntry = {
      id: `dlog-${Date.now()}`,
      action: 'Delegation Reclaimed',
      actor: directorProfile.fullName,
      delegateName: previousDelegate,
      dateRange: req.delegatedDates ?? 'Immediate',
      scopeOrItem: req.title,
      reason: 'Reclaimed by Proprietor for direct review',
      loggedAt: 'Just now',
    };
    const audit = appendAuditEntry(
      `Reclaimed delegated approval item "${req.title}"`,
      'Approvals',
      `Delegated to ${previousDelegate}`,
      'Returned to Proprietor queue'
    );
    const liveDelegation = delegations.find(
      (d) =>
        d.itemTitle === req.title &&
        (d.status === 'Active' || d.status === 'Scheduled') &&
        d.id.startsWith('live-del-')
    );
    if (liveDelegation) {
      void revokeDelegation(liveDelegation.id.replace('live-del-', ''))
        .then(refreshLiveData)
        .catch((e) =>
          showToast(e instanceof Error ? e.message : 'Reclaim failed', 'error')
        );
    }
    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === req.id
          ? { ...a, delegatedTo: undefined, delegatedDates: undefined, delegatedNote: undefined }
          : a
      ),
      delegationLogs: [logEntry, ...prev.delegationLogs],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    showToast(`Reclaimed "${req.title}" to your direct queue`);
  };

  const handleRevokeDelegation = (delegationId: string) => {
    const target = delegations.find((d) => d.id === delegationId);
    if (!target) return;
    setMfaPendingAction({
      title: `Revoke Away Delegation for ${target.delegateName}`,
      onConfirm: () => {
        if (delegationId.startsWith('live-del-')) {
          void revokeDelegation(delegationId.replace('live-del-', ''))
            .then(refreshLiveData)
            .catch((e) =>
              showToast(e instanceof Error ? e.message : 'Revoke failed', 'error')
            );
        }
        const logEntry: DelegationLogEntry = {
          id: `dlog-${Date.now()}`,
          action: 'Delegation Revoked',
          actor: directorProfile.fullName,
          delegateName: `${target.delegateName} (${target.delegateRole})`,
          dateRange: `${target.startDate} → ${target.endDate}`,
          scopeOrItem: target.scope,
          reason: 'Revoked early by Proprietor',
          loggedAt: 'Just now',
        };
        const audit = appendAuditEntry(
          `Revoked away delegation for ${target.delegateName}`,
          'Approvals',
          `Delegation Status: ${target.status}`,
          'Delegation Status: Revoked'
        );
        setState((prev) => ({
          ...prev,
          delegations: prev.delegations.map((d) =>
            d.id === delegationId ? { ...d, status: 'Revoked' } : d
          ),
          delegationLogs: [logEntry, ...prev.delegationLogs],
          auditLogs: [audit, ...prev.auditLogs],
        }));
        showToast(`Revoked away delegation for ${target.delegateName}`);
      },
    });
  };

  const handleApproveResultOverride = (cls: ClassPerformance) => {
    setMfaPendingAction({
      title: `Release Override: ${cls.className} Report Cards`,
      onConfirm: () => {
        if (cls.classId && activeSchoolId) {
          void releaseReportCards(cls.classId)
            .then(refreshLiveData)
            .catch((e) =>
              showToast(e instanceof Error ? e.message : 'Release failed', 'error')
            );
        }
        const audit = appendAuditEntry(
          `Authorized Report Card Release Override for ${cls.className}`,
          'Academic',
          'Report Status: Ready for Release',
          'Report Status: Published to Parent Portal (MFA)'
        );
        setState((prev) => ({
          ...prev,
          classes: prev.classes.map((c) =>
            c.id === cls.id ? { ...c, reportStatus: 'Published' } : c
          ),
          approvals:
            cls.id === 'cls-11a'
              ? prev.approvals.map((a) =>
                  a.id === 'apr-108' ? { ...a, status: 'Approved' } : a
                )
              : prev.approvals,
          auditLogs: [audit, ...prev.auditLogs],
        }));
        showToast(`Published report cards for ${cls.className}`);
      },
    });
  };

  const handleDecideLeave = (leaveId: string, decision: 'Approved' | 'Declined') => {
    if (leaveId.startsWith('live-leave-')) {
      void decideLeave(
        leaveId.replace('live-leave-', ''),
        decision === 'Approved' ? 'approved' : 'rejected'
      )
        .then(refreshLiveData)
        .catch((e) => showToast(e instanceof Error ? e.message : 'Decision failed', 'error'));
    }
    const target = state.leaveRequests.find((l) => l.id === leaveId) ?? leaveRequests.find((l) => l.id === leaveId);
    if (!target) return;
    const audit = appendAuditEntry(
      `${decision} staff leave request for ${target.staffName}`,
      'Staff',
      'Leave Status: Pending',
      `Leave Status: ${decision}`
    );
    setState((prev) => ({
      ...prev,
      leaveRequests: prev.leaveRequests.map((l) =>
        l.id === leaveId ? { ...l, status: decision } : l
      ),
      auditLogs: [audit, ...prev.auditLogs],
    }));
    showToast(`Leave request ${decision.toLowerCase()} for ${target.staffName}`);
  };

  const handleApproveModeration = (program: AcademicProgramOverview) => {
    setMfaPendingAction({
      title: `Verify Exam Moderation Pack: ${program.divisionName}`,
      onConfirm: () => {
        if (program.reviewId) {
          void signOffModeration(program.reviewId)
            .then(refreshLiveData)
            .catch((e) =>
              showToast(e instanceof Error ? e.message : 'Sign-off failed', 'error')
            );
        }
        const audit = appendAuditEntry(
          `Signed off exam moderation for ${program.divisionName}`,
          'Curriculum',
          `Moderation Status: ${program.moderationStatus}`,
          `Moderation Status: Verified (${program.code})`
        );
        setState((prev) => ({
          ...prev,
          academicPrograms: prev.academicPrograms.map((p) =>
            p.id === program.id
              ? { ...p, moderationStatus: 'Verified', flaggedGap: 'Director MFA verified' }
              : p
          ),
          auditLogs: [audit, ...prev.auditLogs],
        }));
        showToast(`Moderation verified for ${program.divisionName}`);
      },
    });
  };

  const executeCsvDownload = (title: string, filename: string, rowsCsv: string, sensitive: boolean) => {
    const blob = new Blob([rowsCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);

    const logEntry: ExportLogRecord = {
      id: `ex-${Date.now()}`,
      reportTitle: title,
      exportedBy: directorProfile.fullName,
      exportedAt: 'Just now',
      format: 'CSV',
      sensitive,
    };
    const audit = appendAuditEntry(
      `Exported controlled report: ${title}`,
      'Exports',
      'Report Archive',
      `CSV downloaded (${sensitive ? 'MFA verified' : 'Standard'})`
    );
    setState((prev) => ({
      ...prev,
      exportLogs: [logEntry, ...prev.exportLogs],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    showToast(`Exported & logged: ${title}`);
  };

  const handleExportOverviewBrief = () => {
    const header = 'Class,Students,MeanScore(%),Attendance(%),ReportStatus,Arrears(GHS)\n';
    const body = liveClasses
      .map(
        (c) =>
          `"${c.className}",${c.students},${c.meanScore},${c.attendanceRate},"${c.reportStatus}",${c.arrearsAmount}`
      )
      .join('\n');
    executeCsvDownload(
      'Executive Whole-School Overview Brief',
      'steadi-school-executive-brief.csv',
      header + body,
      false
    );
  };

  const handleExportReport = (rep: ReadyReport) => {
    const runExport = () => {
      let csvContent = '';
      if (rep.category === 'Results') {
        csvContent =
          'Class,GradeLead,Students,MeanScore(%),PrevTerm(%),Rank,ReportStatus,MissingSubjects\n' +
          liveClasses
            .map(
              (c) =>
                `"${c.className}","${c.gradeLead}",${c.students},${c.meanScore},${c.prevTermScore},${c.rank},"${c.reportStatus}","${c.missingSubjects.join('; ')}"`
            )
            .join('\n');
      } else if (rep.category === 'Fees' || rep.category === 'Aged Arrears') {
        csvContent =
          'Class,Students,AgedArrears(GHS),ReportStatus\n' +
          liveClasses
            .map((c) => `"${c.className}",${c.students},${c.arrearsAmount},"${c.reportStatus}"`)
            .join('\n');
      } else if (rep.category === 'Attendance') {
        csvContent =
          'Class,Students,AttendanceRate(%)\n' +
          liveClasses.map((c) => `"${c.className}",${c.students},${c.attendanceRate}`).join('\n');
      } else if (rep.category === 'Staff') {
        csvContent =
          'Name,Department,Role,AttendanceToday,AppraisalStatus,ContractExpiry,MonthlyPayroll(GHS)\n' +
          staff
            .map(
              (s) =>
                `"${s.name}","${s.department}","${s.role}","${s.attendanceToday}","${s.appraisalStatus}","${s.contractExpiry}",${s.monthlyPayroll}`
            )
            .join('\n');
      } else if (rep.category === 'Curriculum') {
        csvContent =
          'Division,Code,DepartmentHead,Category,SyllabusCoverage(%),ModerationTarget(%),PassBenchmark(%),GrantAllocation(GHS),ModerationStatus,Notes\n' +
          academicPrograms
            .map(
              (p) =>
                `"${p.divisionName}","${p.code}","${p.departmentHead}","${p.category}",${p.syllabusCoveragePct},${p.moderationTargetPct},${p.passBenchmarkPct},${p.grantAllocation},"${p.moderationStatus}","${p.flaggedGap}"`
            )
            .join('\n');
      } else {
        csvContent =
          'Report,Category,LastGenerated,Schedule,Recipient\n' +
          `"${rep.title}","${rep.category}","${rep.lastGenerated}","${rep.scheduleFrequency}","${rep.scheduledRecipient}"`;
      }

      executeCsvDownload(
        rep.title,
        `steadi-${rep.category.toLowerCase().replace(/\s+/g, '-')}-report.csv`,
        csvContent,
        rep.sensitive
      );
      if (activeSchoolId) {
        void logReportExport({
          schoolId: activeSchoolId,
          reportKey: rep.key ?? rep.title.toLowerCase().replace(/\s+/g, '_'),
          format: 'csv',
          sensitive: rep.sensitive,
        }).then(refreshLiveData);
      }
    };

    if (rep.sensitive) {
      setMfaPendingAction({
        title: `Controlled Sensitive Export: ${rep.title}`,
        onConfirm: runExport,
      });
      return;
    }
    runExport();
  };

  const handleSaveReportSchedule = (
    reportId: string,
    frequency: ReadyReport['scheduleFrequency'],
    recipient: string
  ) => {
    const rep = reports.find((r) => r.id === reportId);
    if (rep?.key && activeSchoolId) {
      const cadenceMap = {
        Weekly: 'weekly',
        Monthly: 'monthly',
        'End of Term': 'end_of_term',
        None: 'paused',
      } as const;
      void upsertReportSchedule({
        schoolId: activeSchoolId,
        reportKey: rep.key,
        cadence: cadenceMap[frequency],
        recipients: recipient ? [recipient] : [],
      })
        .then(refreshLiveData)
        .catch((e) =>
          showToast(e instanceof Error ? e.message : 'Failed to save schedule', 'error')
        );
    }
    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? { ...r, scheduleFrequency: frequency, scheduledRecipient: recipient }
          : r
      ),
    }));
    showToast(
      frequency === 'None'
        ? 'Email report schedule paused'
        : `Scheduled ${frequency.toLowerCase()} email delivery to ${recipient}`
    );
  };

  const handleSendNotice = (payload: {
    audience: 'All Parents' | 'All Staff' | 'Parents & Staff';
    subject: string;
    body: string;
  }) => {
    if (activeSchoolId) {
      const audienceMap = {
        'All Parents': 'parents',
        'All Staff': 'staff',
        'Parents & Staff': 'all',
      } as const;
      void sendNotice({
        audience: audienceMap[payload.audience],
        subject: payload.subject,
        body: payload.body,
      })
        .then(refreshLiveData)
        .catch((e) => showToast(e instanceof Error ? e.message : 'Failed to send notice', 'error'));
      return;
    }
    const count =
      payload.audience === 'All Parents'
        ? 1140
        : payload.audience === 'All Staff'
        ? 94
        : 1234;
    const notice: SchoolNotice = {
      id: `not-${Date.now()}`,
      audience: payload.audience,
      subject: payload.subject,
      body: payload.body,
      sentBy: directorProfile.fullName,
      sentAt: 'Just now',
      recipientsCount: count,
    };
    const audit = appendAuditEntry(
      `Broadcast school notice to ${payload.audience}: ${payload.subject}`,
      'Security',
      'Communications Queue',
      `Delivered to ${count} recipients`
    );
    setState((prev) => ({
      ...prev,
      notices: [notice, ...prev.notices],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    showToast(`Notice sent to ${payload.audience}`);
  };

  const handleSubmitAdminChange = (
    area: 'Roles & Access' | 'School Settings',
    summary: string
  ) => {
    if (activeSchoolId) {
      void createChangeRequest({
        schoolId: activeSchoolId,
        area,
        details: summary,
      })
        .then(refreshLiveData)
        .catch((e) =>
          showToast(e instanceof Error ? e.message : 'Failed to submit request', 'error')
        );
    }
    const req: AdminChangeRequest = {
      id: `chg-${Date.now()}`,
      targetArea: area,
      summary,
      submittedAt: 'Just now',
      status: 'Sent to Administrator',
    };
    const audit = appendAuditEntry(
      `Requested ${area} change via System Admin`,
      'Security',
      'Read-Only View',
      summary
    );
    setState((prev) => ({
      ...prev,
      changeRequests: [req, ...prev.changeRequests],
      auditLogs: [audit, ...prev.auditLogs],
    }));
    showToast(`Change request sent to System Administrator`);
  };

  const handleResetDemoData = () => {
    setState(DEFAULT_STATE);
    localStorage.removeItem(STORAGE_KEY);
    showToast('School director workspace restored to defaults');
  };

  const handleLogout = () => {
    const audit = appendAuditEntry(
      'Director signed out and locked oversight session',
      'Security',
      'Active MFA Session',
      'Signed Out · MFA Required'
    );
    setState((prev) => ({
      ...prev,
      auditLogs: [audit, ...prev.auditLogs],
    }));
    setCommandOpen(false);
    setCustomizeMode(false);
    showToast('Signed out · MFA required to resume');
    void signOut();
  };

  /* ─── Derived Metrics ─── */
  const baseMetrics = TIMEFRAME_METRICS[timeframe];
  const liveBudgetTotals =
    ops.budgetLines != null
      ? {
          budget: ops.budgetLines.reduce((s, b) => s + b.allocated, 0),
          expenses: ops.budgetLines.reduce((s, b) => s + b.spent, 0),
        }
      : null;
  // Live KPIs are school-wide totals; per-timeframe fees come from the
  // finance_series (monthly) and daily_collections RPCs when available.
  const metrics = (() => {
    if (!live.kpis) {
      return isLive
        ? {
            enrolment: 0,
            enrolmentDelta: '—',
            attendanceRate: 0,
            attendanceDelta: '—',
            feesBilled: 0,
            feesCollected: 0,
            arrears: 0,
            expenses: 0,
            budget: 0,
            staffCount: 0,
          }
        : baseMetrics;
    }
    const k = live.kpis;
    const monthly = live.monthlyCollections;
    const lastMonth = monthly?.[monthly.length - 1];
    const daily = live.dailyCollections;
    const last7 = daily?.slice(-7) ?? [];
    const weekCollected = last7.reduce((s, d) => s + d.collected, 0);
    const yearCollected = monthly?.reduce((s, m) => s + m.amount, 0);
    const yearBilled = monthly?.reduce((s, m) => s + m.billed, 0);
    // No mock base: every figure comes from live RPCs. Deltas aren't computed
    // by the backend yet, so they render as '—' rather than invented numbers.
    const budgetTotals = liveBudgetTotals ?? { budget: 0, expenses: 0 };
    const shared = {
      enrolment: k.enrolment,
      enrolmentDelta: '—',
      attendanceRate: k.attendanceRate ?? 0,
      attendanceDelta: '—',
      arrears: k.arrears,
      staffCount: k.staffCount,
      expenses: budgetTotals.expenses,
      budget: budgetTotals.budget,
    };
    switch (timeframe) {
      case 'Last Month':
        return {
          ...shared,
          feesBilled: lastMonth?.billed ?? k.feesBilled,
          feesCollected: lastMonth?.amount ?? k.feesCollected,
        };
      case 'This Week':
        return {
          ...shared,
          feesBilled: k.feesBilled,
          feesCollected: last7.length > 0 ? weekCollected : k.feesCollected,
        };
      case 'Academic Year':
        return {
          ...shared,
          feesBilled: yearBilled ?? k.feesBilled,
          feesCollected: yearCollected ?? k.feesCollected,
        };
      default:
        return {
          ...shared,
          feesBilled: k.feesBilled,
          feesCollected: k.feesCollected,
        };
    }
  })();
  const baseApprovals = live.approvals ?? (isLive ? [] : state.approvals);
  const auditLogs = live.auditLogs ?? (isLive ? [] : state.auditLogs);
  const notifications = live.notifications ?? (isLive ? [] : state.notifications);
  const liveFeesChart = live.financeSeries ? mapFinanceSeriesToChart(live.financeSeries) : undefined;
  const liveAcademicChart = live.academicTrends
    ? live.academicTrends.map((t) => ({
        label: t.term,
        collected: 0,
        academicAvg: t.schoolMean,
      }))
    : undefined;
  const liveClasses = live.classPerformance ?? (isLive ? [] : state.classes);
  const staff = ops.staff ?? (isLive ? [] : state.staff);
  const leaveRequests = ops.leaveRequests ?? (isLive ? [] : state.leaveRequests);
  const expenses = ops.expenses ?? (isLive ? [] : state.expenses);
  const budgetLines = ops.budgetLines ?? (isLive ? [] : state.budgetLines);
  const cashierSessions = ops.cashierSessions ?? (isLive ? [] : state.cashierSessions);
  const delegations = ops.delegations ?? (isLive ? [] : state.delegations);
  const notices = ops.notices ?? (isLive ? [] : state.notices);
  const reportTitleByKey = new Map(
    state.reports.filter((r) => r.key).map((r) => [r.key as string, r.title])
  );
  const exportLogs = (ops.exportLogs ?? (isLive ? [] : state.exportLogs)).map((ex) => ({
    ...ex,
    reportTitle: reportTitleByKey.get(ex.reportTitle) ?? ex.reportTitle,
  }));
  const changeRequests = ops.changeRequests ?? (isLive ? [] : state.changeRequests);
  const reports = isLive
    ? buildLiveReports(state.reports, ops.exportLogs, ops.reportSchedules)
    : mergeReportSchedules(state.reports, ops.reportSchedules);
  const academicPrograms = ops.academicPrograms ?? (isLive ? [] : state.academicPrograms);
  const schoolSettings = ops.schoolSettings ?? (isLive ? LIVE_EMPTY_SETTINGS : state.schoolSettings);
  const pettyCashBalance = ops.pettyCashBalance ?? (isLive ? 0 : state.pettyCashBalance);
  const discountRefunds = ops.discountRefunds ?? (isLive ? [] : state.discountRefunds);
  const schoolRoles = ops.schoolRoles ?? (isLive ? [] : SCHOOL_ROLES);
  const directorProfile = account.profile ?? state.directorProfile;
  const sessions = account.sessions ?? state.sessions;
  // Delegate picker: real active staff in live mode, preview list otherwise.
  const delegateOptions = isLive
    ? (ops.directory ?? [])
        .filter((d) => d.status === 'active')
        .map((d) => ({
          name: d.full_name,
          role: d.roles.map((r) => r.replace(/_/g, ' ')).join(', ') || 'Staff',
        }))
    : AUTHORIZED_DELEGATES;
  const delegationLogs: DelegationLogEntry[] = [
    ...(ops.delegations ?? []).map((d) => ({
      id: `dlog-live-${d.id}`,
      action: (d.itemTitle ? 'Item Delegated' : 'Delegation Created') as DelegationLogEntry['action'],
      actor: 'You',
      delegateName: d.delegateName,
      dateRange: `${d.startDate} → ${d.endDate}`,
      scopeOrItem: d.itemTitle ?? d.scope,
      reason: d.reason,
      loggedAt: d.createdAt,
    })),
    // Bundled log entries are preview-only; never mix them into live mode.
    ...(!isLive ? state.delegationLogs : []),
  ];
  // Surface item-level delegations recorded in approval_delegations onto the
  // matching queue items (matched by the title captured at delegation time).
  const approvals = baseApprovals.map((a) => {
    if (a.delegatedTo || a.status !== 'Pending') return a;
    const del = delegations.find(
      (d) =>
        d.itemTitle === a.title &&
        (d.status === 'Active' || d.status === 'Scheduled') &&
        d.itemId != null
    );
    if (!del) return a;
    return {
      ...a,
      delegatedTo: del.delegateName,
      delegatedDates: `${del.startDate} → ${del.endDate}`,
      delegatedNote: del.reason,
    };
  });
  const pendingApprovalsCount = approvals.filter((a) => a.status === 'Pending').length;
  const unusualAlerts = auditLogs.filter((l) => l.unusual);
  const unusualAlertsCount = unusualAlerts.length;
  const missingMarksCount = liveClasses.filter((c) => c.reportStatus === 'Missing Marks').length;
  const schoolMeanScore =
    liveClasses.length > 0
      ? liveClasses.reduce((sum, c) => sum + c.meanScore, 0) / liveClasses.length
      : 0;
  const activeDelegation = delegations.find(
    (d) => d.status === 'Active' || d.status === 'Scheduled'
  );
  // Top-3 budget allocations for the pulse card's segmented bar.
  const budgetSegments = (() => {
    if (budgetLines.length === 0) return undefined;
    const total = budgetLines.reduce((s, b) => s + b.allocated, 0);
    return [...budgetLines]
      .sort((a, b) => b.allocated - a.allocated)
      .slice(0, 3)
      .map((b) => ({
        label: b.category,
        pct: Math.round((b.allocated / Math.max(1, total)) * 100),
        color: b.color,
      }));
  })();
  const attendanceOutlierCount = live.attendanceOutliers
    ? live.attendanceOutliers.length
    : isLive
      ? 0
      : ATTENDANCE_OUTLIERS.length;
  const termLabel =
    live.kpis?.currentTerm ?? (isLive ? undefined : schoolSettings.currentTerm);
  const visibleWidgets = state.bentoLayout.filter((w) => w.visible);
  const firstVisibleId = visibleWidgets[0]?.id;

  const renderWidgetContent = (id: BentoWidgetId) => {
    switch (id) {
      case 'fees-overview':
        return (
          <FeesOverviewCard
            feesBilled={metrics.feesBilled}
            feesCollected={metrics.feesCollected}
            arrears={metrics.arrears}
            currency={state.currency}
            hideNumbers={state.hideNumbers}
            onToggleHide={() => setState((p) => ({ ...p, hideNumbers: !p.hideNumbers }))}
            onOpenApprovals={() => {
              setActiveNav('Governance');
              setGovernanceTab('Approvals');
            }}
            onOpenNotice={() => setNoticeModalOpen(true)}
            onExportSummary={handleExportOverviewBrief}
            onDrilldown={() => setDrilldownFocus('collections')}
            seamlessTopLeft={firstVisibleId === 'fees-overview' && !customizeMode}
          />
        );
      case 'school-pulse':
        return (
          <SchoolPulseAndBriefGrid
            enrolment={metrics.enrolment}
            enrolmentDelta={metrics.enrolmentDelta}
            attendanceRate={metrics.attendanceRate}
            attendanceDelta={metrics.attendanceDelta}
            expenses={metrics.expenses}
            budget={metrics.budget}
            staffCount={metrics.staffCount}
            missingMarksCount={missingMarksCount}
            unusualAlertsCount={unusualAlertsCount}
            attendanceOutlierCount={attendanceOutlierCount}
            budgetSegments={budgetSegments}
            termLabel={termLabel}
            currency={state.currency}
            hideNumbers={state.hideNumbers}
            onOpenBriefModal={() => setBriefModalOpen(true)}
            onDrilldown={(focus) => setDrilldownFocus(focus)}
            onJumpAcademic={() => setActiveNav('Academic')}
            onJumpAudit={() => {
              setActiveNav('Governance');
              setGovernanceTab('Audit');
            }}
          />
        );
      case 'collections-trends':
        return (
          <CollectionsTrendsCard
            currency={state.currency}
            hideNumbers={state.hideNumbers}
            liveFees={liveFeesChart ?? (isLive ? [] : undefined)}
            liveAcademic={liveAcademicChart ?? (isLive ? [] : undefined)}
          />
        );
      case 'pending-approvals':
        return (
          <PendingApprovalsDarkCard
            approvals={approvals}
            activeDelegation={activeDelegation}
            currency={state.currency}
            hideNumbers={state.hideNumbers}
            onApprove={handleApproveRequest}
            onDecline={handleDeclineRequest}
            onViewAllApprovals={() => {
              setActiveNav('Governance');
              setGovernanceTab('Approvals');
            }}
            onOpenDelegateModal={handleOpenDelegateAway}
          />
        );
      case 'recent-audit':
        return (
          <RecentAuditCard
            auditLogs={auditLogs}
            onViewFullAudit={() => {
              setActiveNav('Governance');
              setGovernanceTab('Audit');
            }}
          />
        );
      case 'operations-snapshot':
        return (
          <OperationsSnapshotColumn
            staff={staff}
            academicPrograms={academicPrograms}
            pettyCashBalance={pettyCashBalance}
            currency={state.currency}
            hideNumbers={state.hideNumbers}
            onOpenOperations={() => setActiveNav('Operations')}
            onOpenFinanceSpending={() => setActiveNav('Finance')}
          />
        );
    }
  };

  const isUtilitySection =
    activeNav === 'Account' ||
    activeNav === 'SchoolSettings' ||
    activeNav === 'Notifications';

  const pageHeading =
    activeNav === 'Academic'
      ? {
          title: 'Academic Overview',
          subtitle: 'Class & subject performance, term trends, rankings, and missing mark sheets',
        }
      : activeNav === 'Finance'
      ? {
          title: 'Finance, Spending & Budgets',
          subtitle: 'Collections by day/week/term, arrears by class, cashier shifts, expenses & petty cash',
        }
      : activeNav === 'Operations'
      ? {
          title: 'Faculty & Curriculum Operations',
          subtitle: 'Faculty attendance, payroll, expiring contracts, syllabus pacing & exam moderation',
        }
      : activeNav === 'Governance'
      ? {
          title: 'Governance, Approvals & Audit',
          subtitle: 'High-value approvals, searchable audit history, communications, roles & controlled exports',
        }
      : activeNav === 'Account'
      ? {
          title: 'Director Profile & MFA',
          subtitle: 'Proprietor identity, mandatory multi-factor verification & separation of duties',
        }
      : activeNav === 'SchoolSettings'
      ? {
          title: 'School Settings (Read-Only)',
          subtitle: 'Inspect active calendar, grading scheme, fee policy, branding & workspace recovery',
        }
      : activeNav === 'Notifications'
      ? {
          title: 'School Alerts & Notifications',
          subtitle: 'Pending sign-offs, unusual activity flags, missing marks & moderation alerts',
        }
      : {
          title: 'Executive Overview',
          subtitle: 'Whole-school oversight across academics, fees, faculty, curriculum, approvals & risk',
        };

  return (
    <div className="min-h-screen w-full bg-[#F6F6F6] text-[#171717] flex flex-col">
      <div className="w-full flex-1 px-4 sm:px-6 lg:px-8 xl:px-10 py-5 flex flex-col">
        {/* Top Navigation */}
        <TopNav
          activeNav={activeNav}
          onSelectNav={(nav) => {
            setActiveNav(nav);
          }}
          language={state.language}
          onChangeLanguage={(lang) => setState((p) => ({ ...p, language: lang }))}
          notifications={notifications}
          directorProfile={directorProfile}
          onMarkAllRead={() => {
            setState((p) => ({
              ...p,
              notifications: p.notifications.map((n) => ({ ...n, unread: false })),
            }));
            if (live.notifications) {
              void Promise.all(
                live.notifications
                  .filter((n) => n.unread)
                  .map((n) => markNotificationRead(n.id.replace('live-notif-', '')))
              )
                .then(refreshLiveData)
                .catch(() => showToast('Could not sync read status', 'error'));
            }
          }}
          onResetDemoData={handleResetDemoData}
          onOpenCommandPalette={() => setCommandOpen(true)}
          onLogout={handleLogout}
        />

        {/* Global Recovery & Connection Banners */}
        {isOffline && (
          <ErrorStateBanner
            variant="offline"
            title="You are currently offline"
            message="Live campus telemetry and approval sync are paused until your network connection recovers."
            onRetry={handleRetrySync}
            retrying={retryingSync}
          />
        )}

        {syncError && (
          <ErrorStateBanner
            variant="sync"
            title="School telemetry synchronization error"
            message="Unable to reach real-time bursar & academic stream. Cached records remain displayed."
            onRetry={handleRetrySync}
            retrying={retryingSync}
            onDismiss={() => setSyncError(false)}
          />
        )}

        {storageError && (
          <ErrorStateBanner
            variant="storage"
            title="Workspace storage warning"
            message="Saved browser state could not be parsed cleanly and was safely restored to default school data."
            onDismiss={() => setStorageError(false)}
          />
        )}

        {/* Simulated Error Boundary Preview */}
        {testBoundaryCrash && (
          <div className="mb-5">
            <ErrorBoundary
              compact
              fallbackTitle="Preview: Widget Render Failure"
              onRetry={() => setTestBoundaryCrash(false)}
              onResetWorkspace={() => {
                handleResetDemoData();
                setTestBoundaryCrash(false);
              }}
            >
              <CrashPreviewWidget />
            </ErrorBoundary>
          </div>
        )}



        {/* Welcome Gesture Strip */}
        {state.showWelcome && activeNav === 'Executive' && (
          <WelcomeBanner
            directorName={directorProfile.fullName}
            currentTerm={live.kpis?.currentTerm ?? schoolSettings.currentTerm}
            academicYear={live.kpis?.academicYear ?? schoolSettings.academicYear}
            schoolMeanScore={schoolMeanScore}
            missingMarksCount={missingMarksCount}
            pendingApprovalsCount={pendingApprovalsCount}
            activeDelegation={activeDelegation}
            onDismiss={() => setState((p) => ({ ...p, showWelcome: false }))}
            onSendNotice={() => setNoticeModalOpen(true)}
            onReviewApprovals={() => {
              setActiveNav('Governance');
              setGovernanceTab('Approvals');
            }}
            onToggleCustomize={() => setCustomizeMode((v) => !v)}
          />
        )}

        {/* Page Title & Action Controls */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[#181818] leading-tight">
              {pageHeading.title}
            </h1>
            <p className="text-[13.5px] text-[#7A7A7A] mt-1">{pageHeading.subtitle}</p>
          </div>

          {isUtilitySection ? (
            <div className="flex flex-wrap items-center gap-2 max-w-full">
              <div className="flex items-center gap-1 p-1 bg-[#EAEAEA] rounded-full max-w-full overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'Account', label: 'Director Profile' },
                    { id: 'SchoolSettings', label: 'School Settings (View)' },
                    { id: 'Notifications', label: 'Alerts' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveNav(tab.id)}
                    className={`px-3.5 sm:px-4 py-1.5 rounded-full text-[12.5px] sm:text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeNav === tab.id
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#555555] hover:text-[#171717]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('Executive')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[13px] font-medium cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Executive</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportOverviewBrief}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white hover:bg-[#FAFAFA] border border-black/[0.04] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[13px] font-medium text-[#242424] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#4A4A4A] stroke-[1.8]" />
                <span className="hidden sm:inline">Export Brief</span>
              </button>

              <div ref={timeframeRef} className="relative">
                <button
                  type="button"
                  onClick={() => setTimeframeOpen(!timeframeOpen)}
                  className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#FAFAFA] border border-black/[0.04] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[13px] font-medium text-[#242424] cursor-pointer"
                >
                  <Calendar className="w-4 h-4 text-[#4A4A4A] stroke-[1.8]" />
                  <span>{timeframe}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#666666]" />
                </button>

                {timeframeOpen && (
                  <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-2xl shadow-[0_10px_28px_rgba(0,0,0,0.1)] border border-black/[0.06] p-1.5 z-30">
                    {(
                      ['This Term', 'Last Month', 'This Week', 'Academic Year'] as TimeframeOption[]
                    ).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setTimeframe(opt);
                          setTimeframeOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-[12.5px] font-medium cursor-pointer ${
                          timeframe === opt
                            ? 'bg-[#FFF3EB] text-[#FF6A1A]'
                            : 'text-[#2D2D2D] hover:bg-[#F5F5F5]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Main Workspace */}
        <ErrorBoundary
          fallbackTitle="Workspace section unavailable"
          onResetWorkspace={handleResetDemoData}
        >
          {activeNav === 'Account' ? (
            <DirectorAccountPage
              profile={directorProfile}
              sessions={sessions}
              pendingApprovalsCount={pendingApprovalsCount}
              onRevokeSession={(id) => {
                setState((p) => ({
                  ...p,
                  sessions: p.sessions.filter((s) => s.id !== id),
                }));
                showToast('Remote session revoked');
              }}
              onOpenSettingsView={() => setActiveNav('SchoolSettings')}
              onLogout={handleLogout}
            />
          ) : activeNav === 'SchoolSettings' ? (
            <RolesAndSettingsReadOnlyView
              roles={schoolRoles}
              schoolSettings={schoolSettings}
              changeRequests={changeRequests}
              hideNumbers={state.hideNumbers}
              focusSection="settings"
              onToggleHideNumbers={() =>
                setState((p) => ({ ...p, hideNumbers: !p.hideNumbers }))
              }
              onRequestAdminChange={(area) => setAdminChangeArea(area)}
              onExportSummary={handleExportOverviewBrief}
              onSimulateSyncError={() => {
                setSyncError(true);
                showToast('Connection sync error simulated', 'error');
              }}
              onTriggerTestErrorBoundary={() => setTestBoundaryCrash(true)}
              onResetWorkspace={handleResetDemoData}
            />
          ) : activeNav === 'Notifications' ? (
            <NotificationsCenterPage
              notifications={notifications}
              onMarkAllRead={() => {
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.map((n) => ({ ...n, unread: false })),
                }));
                if (live.notifications) {
                  void Promise.all(
                    live.notifications
                      .filter((n) => n.unread)
                      .map((n) => markNotificationRead(n.id.replace('live-notif-', '')))
                  )
                    .then(refreshLiveData)
                    .catch(() => showToast('Could not sync read status', 'error'));
                }
                showToast('All alerts marked as read');
              }}
              onToggleRead={(id) => {
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.map((n) =>
                    n.id === id ? { ...n, unread: !n.unread } : n
                  ),
                }));
                if (live.notifications && id.startsWith('live-notif-')) {
                  void markNotificationRead(id.replace('live-notif-', ''))
                    .then(refreshLiveData)
                    .catch(() => showToast('Could not update notification', 'error'));
                }
              }}
              onDeleteNotification={(id) => {
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.filter((n) => n.id !== id),
                }));
                if (live.notifications && id.startsWith('live-notif-')) {
                  void deleteNotification(id.replace('live-notif-', ''))
                    .then(refreshLiveData)
                    .catch(() => showToast('Could not delete notification', 'error'));
                }
              }}
              onClearRead={() => {
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.filter((n) => n.unread),
                }));
                if (live.notifications) {
                  void clearReadNotifications()
                    .then(refreshLiveData)
                    .catch(() => showToast('Could not clear notifications', 'error'));
                } else {
                  showToast('Cleared read notifications');
                }
              }}
              onJumpToApprovals={() => {
                setActiveNav('Governance');
                setGovernanceTab('Approvals');
              }}
            />
          ) : activeNav === 'Academic' ? (
            <AcademicOverviewView
              classes={liveClasses}
              subjects={live.subjectPerformance ?? (isLive ? [] : state.subjects)}
              enrolment={metrics.enrolment}
              enrolmentDelta={metrics.enrolmentDelta}
              academicTrends={live.academicTrends ?? (isLive ? [] : undefined)}
              onApproveResultOverride={handleApproveResultOverride}
            />
          ) : activeNav === 'Finance' ? (
            <FinanceAndSpendingView
              currency={state.currency}
              hideNumbers={state.hideNumbers}
              timeframe={timeframe}
              feesBilled={metrics.feesBilled}
              feesCollected={metrics.feesCollected}
              arrears={metrics.arrears}
              classes={liveClasses}
              expenses={expenses}
              budgetLines={budgetLines}
              cashierSessions={cashierSessions}
              approvals={approvals}
              discountRefunds={discountRefunds}
              pettyCashBalance={pettyCashBalance}
              dailyCollections={live.dailyCollections ?? (isLive ? [] : undefined)}
              monthlyCollections={live.monthlyCollections ?? (isLive ? [] : undefined)}
              arrearsByClass={live.arrearsByClass ?? (isLive ? [] : undefined)}
              paymentMethods={live.paymentMethodMix ?? (isLive ? [] : undefined)}
              onApproveItem={handleApproveRequest}
              onDeclineItem={handleDeclineRequest}
            />
          ) : activeNav === 'Operations' ? (
            <OperationsView
              staff={staff}
              leaveRequests={leaveRequests}
              academicPrograms={academicPrograms}
              currency={state.currency}
              hideNumbers={state.hideNumbers}
              onDecideLeave={handleDecideLeave}
              onApproveModeration={handleApproveModeration}
            />
          ) : activeNav === 'Governance' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 p-1 bg-[#EAEAEA] rounded-full max-w-full w-fit overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'Approvals', label: `Approvals Inbox (${pendingApprovalsCount})` },
                    { id: 'Audit', label: `Audit & Unusual (${unusualAlertsCount})` },
                    { id: 'Reports', label: 'Reports & Exports' },
                    { id: 'Communications', label: 'Communications' },
                    { id: 'Roles', label: 'Roles & Access (View)' },
                  ] as { id: GovernanceSubTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGovernanceTab(tab.id)}
                    className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      governanceTab === tab.id
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#555555] hover:text-[#171717]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {governanceTab === 'Approvals' && (
                <ApprovalsQueueView
                  approvals={approvals}
                  delegations={delegations}
                  delegationLogs={delegationLogs}
                  currency={state.currency}
                  hideNumbers={state.hideNumbers}
                  onApprove={handleApproveRequest}
                  onDecline={handleDeclineRequest}
                  onOpenDelegateAway={handleOpenDelegateAway}
                  onDelegateItem={handleOpenDelegateItem}
                  onReclaimDelegatedItem={handleReclaimDelegatedItem}
                  onRevokeDelegation={handleRevokeDelegation}
                />
              )}
              {governanceTab === 'Audit' && (
                <AuditAndActivityView auditLogs={auditLogs} />
              )}
              {governanceTab === 'Reports' && (
                <ReportsAndExportsView
                  reports={reports}
                  exportLogs={exportLogs}
                  onExportReport={handleExportReport}
                  onScheduleReport={(rep) => setScheduleReportTarget(rep)}
                />
              )}
              {governanceTab === 'Communications' && (
                <CommunicationsView
                  notices={notices}
                  onSendNotice={handleSendNotice}
                />
              )}
              {governanceTab === 'Roles' && (
                <RolesAndSettingsReadOnlyView
                  roles={schoolRoles}
                  schoolSettings={schoolSettings}
                  changeRequests={changeRequests}
                  hideNumbers={state.hideNumbers}
                  focusSection="roles"
                  onToggleHideNumbers={() =>
                    setState((p) => ({ ...p, hideNumbers: !p.hideNumbers }))
                  }
                  onRequestAdminChange={(area) => setAdminChangeArea(area)}
                  onExportSummary={handleExportOverviewBrief}
                  onSimulateSyncError={() => {
                    setSyncError(true);
                    showToast('Connection sync error simulated', 'error');
                  }}
                  onTriggerTestErrorBoundary={() => setTestBoundaryCrash(true)}
                  onResetWorkspace={handleResetDemoData}
                />
              )}
            </div>
          ) : (
            /* Executive Bento Dashboard */
            <div className="flex-1 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-end">
                  <div className="folder-tab-active px-4 sm:px-6 pt-2.5 sm:pt-3 pb-3 sm:pb-3.5 text-[13px] sm:text-[14px] font-semibold text-[#171717] whitespace-nowrap">
                    Executive Overview
                  </div>
                </div>

                <div className="mb-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomizeMode((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      customizeMode
                        ? 'bg-[#191919] text-white'
                        : 'bg-white border border-black/[0.05] text-[#2E2E2E] hover:bg-[#F0F0F0]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{customizeMode ? 'Done Customizing' : 'Customize'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLiveUpdate(!liveUpdate);
                      showToast(
                        !liveUpdate ? 'Campus live sync enabled' : 'Campus live sync paused'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full hover:bg-black/[0.04] text-[12.5px] font-medium text-[#2E2E2E] cursor-pointer whitespace-nowrap"
                  >
                    <Radio
                      className={`w-3.5 h-3.5 ${
                        liveUpdate ? 'text-[#FF6A1A]' : 'text-[#9A9A9A]'
                      }`}
                    />
                    <span>{liveUpdate ? 'Live Sync' : 'Paused'}</span>
                  </button>
                </div>
              </div>

              <div>
                  {customizeMode && (
                    <CustomizePanel
                      layout={state.bentoLayout}
                      showWelcome={state.showWelcome}
                      onToggleWelcome={() =>
                        setState((p) => ({ ...p, showWelcome: !p.showWelcome }))
                      }
                      onToggleVisibility={handleToggleWidgetVisibility}
                      onCycleSpan={handleCycleWidgetSpan}
                      onMoveItem={handleMoveWidget}
                      onReorder={handleReorderWidgets}
                      onApplyPreset={handleApplyPreset}
                      onResetLayout={handleResetLayout}
                      onClose={() => setCustomizeMode(false)}
                    />
                  )}

                  {visibleWidgets.length === 0 ? (
                    <div className="bg-white rounded-[24px] p-12 text-center border border-black/[0.04]">
                      <p className="text-[15px] font-medium text-[#171717]">
                        All executive Bento cards are currently hidden.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetLayout}
                        className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#191919] text-white text-[13px] font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Default Layout
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-flow-dense gap-4 items-stretch">
                      {visibleWidgets.map((widget) => {
                        const isDragging = draggedWidgetId === widget.id;
                        const isDragOver =
                          dragOverWidgetId === widget.id && draggedWidgetId !== widget.id;

                        return (
                          <div
                            key={widget.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move';
                              setDraggedWidgetId(widget.id);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOverWidgetId(widget.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverWidgetId === widget.id) {
                                setDragOverWidgetId(null);
                              }
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (draggedWidgetId && draggedWidgetId !== widget.id) {
                                handleReorderWidgets(draggedWidgetId, widget.id);
                              }
                              setDraggedWidgetId(null);
                              setDragOverWidgetId(null);
                            }}
                            onDragEnd={() => {
                              setDraggedWidgetId(null);
                              setDragOverWidgetId(null);
                            }}
                            className={`${SPAN_CLASS_MAP[widget.span]} ${ROW_SPAN_MAP[widget.id]} group/card relative flex flex-col [&>*:last-child]:flex-1 transition-all duration-200 ${
                              customizeMode
                                ? 'rounded-[26px] ring-2 ring-dashed ring-[#FF6A1A]/45 p-1 bg-[#FF6A1A]/[0.02] cursor-grab active:cursor-grabbing'
                                : ''
                            } ${isDragging ? 'opacity-45 scale-[0.985]' : ''} ${
                              isDragOver
                                ? 'ring-2 ring-[#FF6A1A] rounded-[26px] bg-[#FF6A1A]/[0.06]'
                                : ''
                            }`}
                          >
                            {!customizeMode && (
                              <div
                                title="Drag card to reorder"
                                className="opacity-0 group-hover/card:opacity-100 transition-opacity duration-150 absolute top-3 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full bg-[#191919]/85 text-white text-[10.5px] font-medium flex items-center gap-1 cursor-grab active:cursor-grabbing pointer-events-none shadow-sm"
                              >
                                <GripVertical className="w-3 h-3 text-[#FF6A1A]" />
                                <span>Drag</span>
                              </div>
                            )}

                            {customizeMode && (
                              <div className="flex items-center justify-between gap-2 px-3 py-1.5 mb-1.5 rounded-full bg-[#191919] text-white text-[11.5px] shadow-md">
                                <div className="flex items-center gap-1.5 font-medium">
                                  <GripVertical className="w-3.5 h-3.5 text-[#FF6A1A]" />
                                  <span>{widget.label}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleCycleWidgetSpan(widget.id)}
                                    className="px-2 py-0.5 rounded-full bg-white/12 hover:bg-white/22 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Columns2 className="w-3 h-3" />
                                    <span>{widget.span}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleWidgetVisibility(widget.id)}
                                    className="p-1 rounded-full bg-white/12 hover:bg-[#DC2626] cursor-pointer"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            )}

                            <ErrorBoundary
                              compact
                              fallbackTitle={`Unable to load ${widget.label}`}
                              onResetWorkspace={handleResetDemoData}
                            >
                              {renderWidgetContent(widget.id)}
                            </ErrorBoundary>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>
            </div>
          )}
        </ErrorBoundary>
      </div>

      {/* Modals */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        currency={state.currency}
        hideNumbers={state.hideNumbers}
        approvals={approvals}
        auditLogs={auditLogs}
        onNavigate={(nav, govTab) => {
          setActiveNav(nav);
          if (govTab) setGovernanceTab(govTab);
        }}
        onTriggerAction={(act) => {
          if (act === 'notice') setNoticeModalOpen(true);
          else if (act === 'customize') {
            setActiveNav('Executive');
            setCustomizeMode(true);
          } else if (act === 'privacy') {
            setState((p) => ({ ...p, hideNumbers: !p.hideNumbers }));
          } else if (act === 'export') {
            handleExportOverviewBrief();
          } else if (act === 'logout') {
            handleLogout();
          }
        }}
      />

      <MfaApprovalModal
        pendingRequest={mfaPendingApproval}
        pendingTitle={mfaPendingAction?.title}
        currency={state.currency}
        onClose={() => {
          setMfaPendingApproval(null);
          setMfaPendingAction(null);
        }}
        onVerified={() => {
          if (mfaPendingApproval) {
            commitApprovalDecision(mfaPendingApproval, 'Approved');
            setMfaPendingApproval(null);
          } else if (mfaPendingAction) {
            mfaPendingAction.onConfirm();
            setMfaPendingAction(null);
          }
        }}
      />

      <NoticeComposerModal
        open={noticeModalOpen}
        onClose={() => setNoticeModalOpen(false)}
        onSendNotice={handleSendNotice}
      />

      <ScheduleReportModal
        report={scheduleReportTarget}
        onClose={() => setScheduleReportTarget(null)}
        onSaveSchedule={handleSaveReportSchedule}
      />

      <RequestAdminChangeModal
        area={adminChangeArea}
        onClose={() => setAdminChangeArea(null)}
        onSubmitRequest={handleSubmitAdminChange}
      />

      <TermBriefModal
        open={briefModalOpen}
        currency={state.currency}
        schoolName={directorProfile.schoolName}
        termLabel={termLabel}
        feesCollected={metrics.feesCollected}
        arrears={metrics.arrears}
        attendanceRate={metrics.attendanceRate}
        schoolMeanScore={schoolMeanScore}
        missingMarksCount={missingMarksCount}
        unusualAlertsCount={unusualAlertsCount}
        onClose={() => setBriefModalOpen(false)}
      />

      <ExecutiveKpiDrilldownModal
        focus={drilldownFocus}
        onChangeFocus={(focus) => setDrilldownFocus(focus)}
        onClose={() => setDrilldownFocus(null)}
        currency={state.currency}
        hideNumbers={state.hideNumbers}
        timeframe={timeframe}
        feesCollected={metrics.feesCollected}
        feesBilled={metrics.feesBilled}
        arrears={metrics.arrears}
        attendanceRate={metrics.attendanceRate}
        enrolment={metrics.enrolment}
        expenses={metrics.expenses}
        budget={metrics.budget}
        onOpenFinance={() => setActiveNav('Finance')}
        onOpenAcademic={() => setActiveNav('Academic')}
        dailyCollections={live.dailyCollections ?? (isLive ? [] : undefined)}
        attendanceOutliersData={live.attendanceOutliers ?? (isLive ? [] : undefined)}
      />

      <DelegateApprovalModal
        open={delegateModalOpen}
        targetItem={delegateTargetItem}
        delegates={delegateOptions}
        onClose={() => {
          setDelegateModalOpen(false);
          setDelegateTargetItem(null);
        }}
        onConfirmAwayDelegation={handleCreateAwayDelegation}
        onConfirmItemDelegation={handleDelegateItem}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role={toast.variant === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 sm:max-w-sm z-50 px-4 py-2.5 rounded-2xl sm:rounded-full text-white text-[13px] font-medium shadow-lg inline-flex items-center gap-2 ${
            toast.variant === 'error' ? 'bg-[#DC2626]' : 'bg-[#171717]'
          }`}
        >
          {toast.variant === 'error' && <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
