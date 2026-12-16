import React, { useState, useRef, useEffect } from 'react';
import {
  Wallet,
  ChevronDown,
  Eye,
  EyeOff,
  TrendingUp,
  TrendingDown,
  Users,
  CalendarCheck,
  ReceiptText,
  ShieldCheck,
  Megaphone,
  Download,
  Check,
  X,
  ArrowRight,
  AlertTriangle,
  Search,
  ListFilter,
  Briefcase,
  GraduationCap,
  Lock,
  Info,
  UserCheck,
} from 'lucide-react';
import type {
  AcademicProgramOverview,
  ApprovalDelegation,
  ApprovalRequest,
  AuditCategory,
  AuditLogEntry,
  ChartPeriodOption,
  CurrencyCode,
  MonthlyCollection,
  StaffMemberOverview} from '../types/school';
import { COLLECTIONS_BY_PERIOD } from '../types/school';
import { AnimatedMoney, AnimatedNumber } from './AnimatedNumber';

/* ─── Card 1: Fees Billed vs Collected & Arrears ─── */
interface FeesOverviewCardProps {
  feesBilled: number;
  feesCollected: number;
  arrears: number;
  currency: CurrencyCode;
  hideNumbers: boolean;
  onToggleHide: () => void;
  onOpenApprovals: () => void;
  onOpenNotice: () => void;
  onExportSummary: () => void;
  onDrilldown: () => void;
  seamlessTopLeft?: boolean;
}

export const FeesOverviewCard: React.FC<FeesOverviewCardProps> = ({
  feesBilled,
  feesCollected,
  arrears,
  currency,
  hideNumbers,
  onToggleHide,
  onOpenApprovals,
  onOpenNotice,
  onExportSummary,
  onDrilldown,
  seamlessTopLeft = true,
}) => {
  const collectionPct = Math.min(100, Math.round((feesCollected / Math.max(1, feesBilled)) * 1000) / 10);

  return (
    <section
      role="button"
      tabIndex={0}
      aria-label="Fees Billed vs Collected — click to inspect daily collection trends"
      onClick={onDrilldown}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onDrilldown();
        }
      }}
      className={`metric-card-pulse group bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03] relative flex flex-col justify-between cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] ${
        seamlessTopLeft
          ? 'rounded-b-[24px] rounded-tr-[24px] rounded-tl-none'
          : 'rounded-[24px]'
      }`}
    >
      <div>
        {/* Top Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
              <Wallet className="w-4 h-4 stroke-[1.8]" />
            </div>
            <div>
              <span className="text-[15px] font-medium text-[#222222] block leading-tight">
                Fees Billed vs Collected
              </span>
              <span className="text-[11.5px] text-[#7A7A7A]">
                Read & sign-off only · Cashier desks record receipts
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5E5E5E] whitespace-nowrap">
            <span>Term 1 · Bursar Synced</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#FF6A1A] opacity-0 group-hover:opacity-100 transition-opacity" />
          </span>
        </div>

        {/* Collected Amount + Privacy Toggle */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="text-[30px] sm:text-[42px] font-medium tracking-[-0.03em] text-[#171717] tabular-nums leading-none">
            <AnimatedMoney value={feesCollected} currency={currency} decimals={0} hidden={hideNumbers} />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleHide();
            }}
            aria-label={hideNumbers ? 'Show figures' : 'Hide figures'}
            className="w-8 h-8 rounded-full bg-[#F5F5F5] hover:bg-[#EAEAEA] flex items-center justify-center text-[#5A5A5A] transition-colors cursor-pointer"
          >
            {hideNumbers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {/* Billed vs Arrears Line */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <div className="flex items-center gap-2 text-[#5E5E5E] tabular-nums">
            <span className="font-semibold text-[#3A8D6B]">
              <AnimatedNumber value={collectionPct} decimals={1} suffix="% collected" />
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Billed: <AnimatedMoney value={feesBilled} currency={currency} decimals={0} hidden={hideNumbers} />
            </span>
          </div>
          <div className="text-[#DC2626] font-semibold tabular-nums">
            Arrears: <AnimatedMoney value={arrears} currency={currency} decimals={0} hidden={hideNumbers} />
          </div>
        </div>

        {/* Clean Progress Track */}
        <div className="mt-2.5 h-2 rounded-full bg-[#F1F1F1] overflow-hidden flex">
          <div
            style={{ width: `${collectionPct}%` }}
            className="h-full bg-[#FF6A1A] rounded-full transition-all duration-500 ease-out"
          />
        </div>
      </div>

      {/* Director Action Buttons (Oversight & Communication — no payment entry) */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenApprovals();
          }}
          className="h-11 px-4 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ShieldCheck className="w-4 h-4 text-[#FF6A1A] stroke-[1.8]" />
          <span>Approvals</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenNotice();
          }}
          className="h-11 px-4 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[#222222] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Megaphone className="w-4 h-4 text-[#3A3A3A] stroke-[1.8]" />
          <span>Send Notice</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExportSummary();
          }}
          className="h-11 px-4 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[#222222] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 text-[#3A3A3A] stroke-[1.8]" />
          <span>Export Brief</span>
        </button>
      </div>
    </section>
  );
};

/* ─── Card 2: School Pulse KPIs & Executive Brief (2x2 Grid) ─── */
interface SchoolPulseProps {
  enrolment: number;
  enrolmentDelta: string;
  attendanceRate: number;
  attendanceDelta: string;
  expenses: number;
  budget: number;
  staffCount: number;
  missingMarksCount: number;
  unusualAlertsCount: number;
  /** Live attendance-outlier group count (undefined → render 0). */
  attendanceOutlierCount?: number | undefined;
  /** Top budget lines by allocation, derived from live budget data. */
  budgetSegments?: { label: string; pct: number; color: string }[] | undefined;
  /** Active term label for the risk brief card (e.g. "Term 3"). */
  termLabel?: string | undefined;
  currency: CurrencyCode;
  hideNumbers: boolean;
  onOpenBriefModal: () => void;
  onDrilldown: (focus: 'collections' | 'attendance') => void;
  onJumpAcademic: () => void;
  onJumpAudit: () => void;
}

export const SchoolPulseAndBriefGrid: React.FC<SchoolPulseProps> = ({
  enrolment,
  enrolmentDelta,
  attendanceRate,
  attendanceDelta,
  expenses,
  budget,
  staffCount,
  missingMarksCount,
  unusualAlertsCount,
  attendanceOutlierCount,
  budgetSegments,
  termLabel,
  currency,
  hideNumbers,
  onOpenBriefModal,
  onDrilldown,
  onJumpAcademic,
  onJumpAudit,
}) => {
  const budgetPct = Math.min(100, Math.round((expenses / Math.max(1, budget)) * 100));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {/* KPI 1: Enrolment & Staff */}
      <button
        type="button"
        onClick={() => onDrilldown('attendance')}
        className="metric-card-pulse group bg-white rounded-[22px] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03] flex flex-col justify-between min-h-[146px] text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
              <Users className="w-4 h-4 stroke-[1.8]" />
            </div>
            <span className="text-[14.5px] font-medium text-[#222222]">Enrolment</span>
          </div>
          <span className="text-[12px] text-[#7A7A7A] tabular-nums">
            <AnimatedNumber value={staffCount} suffix=" staff" />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-[28px] font-medium tracking-[-0.02em] text-[#171717] tabular-nums leading-tight">
            <AnimatedNumber value={enrolment} />
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] text-[#666666]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#FF6A1A]">
              <TrendingUp className="w-3.5 h-3.5" />
              {enrolmentDelta}
            </span>
            <span>vs Last Term</span>
          </div>
        </div>
      </button>

      {/* KPI 2: Whole-School Attendance */}
      <button
        type="button"
        onClick={() => onDrilldown('attendance')}
        className="metric-card-pulse group bg-white rounded-[22px] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03] flex flex-col justify-between min-h-[146px] text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
              <CalendarCheck className="w-4 h-4 stroke-[1.8]" />
            </div>
            <span className="text-[14.5px] font-medium text-[#222222]">Attendance Rate</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[12px] text-[#7A7A7A]">
            <span>Today</span>
            <ArrowRight className="w-3 h-3 text-[#FF6A1A] opacity-0 group-hover:opacity-100 transition-opacity" />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-[28px] font-medium tracking-[-0.02em] text-[#171717] tabular-nums leading-tight">
            <AnimatedNumber value={attendanceRate} decimals={1} suffix="%" />
          </div>
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] text-[#666666]">
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                attendanceDelta.startsWith('-') ? 'text-[#D64545]' : 'text-[#3A8D6B]'
              }`}
            >
              {attendanceDelta.startsWith('-') ? (
                <TrendingDown className="w-3.5 h-3.5" />
              ) : (
                <TrendingUp className="w-3.5 h-3.5" />
              )}
              {attendanceDelta}
            </span>
            <span>
              student · {attendanceOutlierCount ?? 0} outliers flagged
            </span>
          </div>
        </div>
      </button>

      {/* KPI 3: Expenses Against Budget */}
      <button
        type="button"
        onClick={() => onDrilldown('collections')}
        className="metric-card-pulse group bg-white rounded-[22px] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03] flex flex-col justify-between min-h-[190px] text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
                <ReceiptText className="w-4 h-4 stroke-[1.8]" />
              </div>
              <span className="text-[14.5px] font-medium text-[#222222]">Expenses vs Budget</span>
            </div>
            <span className="text-[12px] font-semibold text-[#171717] tabular-nums">
              <AnimatedNumber value={budgetPct} suffix="%" />
            </span>
          </div>

          <div className="mt-3">
            <div className="text-[26px] font-medium tracking-[-0.02em] text-[#171717] tabular-nums leading-tight">
              <AnimatedMoney value={expenses} currency={currency} decimals={0} hidden={hideNumbers} />
            </div>
            <div className="mt-1 text-[12px] text-[#6E6E6E] tabular-nums">
              of <AnimatedMoney value={budget} currency={currency} decimals={0} hidden={hideNumbers} /> approved term budget
            </div>
          </div>
        </div>

        {/* Segmented Budget Bar — top allocations from live budget data */}
        {budgetSegments && budgetSegments.length > 0 && (
          <div className="mt-4">
            <div
              className="grid gap-1.5 items-end"
              style={{ gridTemplateColumns: `repeat(${budgetSegments.length}, minmax(0, 1fr))` }}
            >
              {budgetSegments.map((seg) => (
                <div key={seg.label}>
                  <div className="text-[10.5px] text-[#6E6E6E] mb-1 tabular-nums truncate">
                    {seg.label} {seg.pct}%
                  </div>
                  <div
                    className="h-[5px] rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </button>

      {/* KPI 4: Orange Gradient Executive Risk & Academic Brief */}
      <div
        onClick={onOpenBriefModal}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && onOpenBriefModal()}
        className="metric-card-pulse relative rounded-[22px] overflow-hidden min-h-[190px] bg-gradient-to-br from-[#F47B2A] via-[#EC5A0C] to-[#C84305] p-5 text-white flex flex-col justify-between shadow-[0_6px_18px_rgba(236,90,12,0.22)] cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[12px] text-white/80 font-medium">School Risk & Academic Brief</div>
            <h3 className="text-[18px] font-semibold leading-snug mt-0.5">
              {termLabel ?? 'Current Term'} Oversight
            </h3>
          </div>
          <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center group-hover:bg-white/25 transition-colors">
            <Info className="w-3.5 h-3.5" />
          </span>
        </div>

        <div className="space-y-1.5 my-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJumpAcademic();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[12px] font-medium transition-colors cursor-pointer"
          >
            <span>Missing Mark Sheets</span>
            <span className="font-semibold tabular-nums">
              <AnimatedNumber value={missingMarksCount} suffix=" classes" />
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJumpAudit();
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[12px] font-medium transition-colors cursor-pointer"
          >
            <span>Unusual Audit Alerts</span>
            <span className="font-semibold tabular-nums">
              <AnimatedNumber value={unusualAlertsCount} suffix=" flagged" />
            </span>
          </button>
        </div>

        <div className="text-[11.5px] text-white/85 flex items-center justify-between">
          <span>Click for Director Briefing</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  );
};

/* ─── Card 3: Collections & Academic Trends Bar Chart ─── */
interface CollectionsTrendsCardProps {
  currency: CurrencyCode;
  hideNumbers: boolean;
  /** Live monthly series (GH₵ thousands) — replaces the bundled preview data. */
  liveFees?: MonthlyCollection[] | undefined;
  liveAcademic?: MonthlyCollection[] | undefined;
}

export const CollectionsTrendsCard: React.FC<CollectionsTrendsCardProps> = ({
  currency,
  hideNumbers,
  liveFees,
  liveAcademic,
}) => {
  const [period, setPeriod] = useState<ChartPeriodOption>('This Term');
  const [mode, setMode] = useState<'collections' | 'academic'>('collections');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number>(0);
  const periodRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const out = (e: MouseEvent) => {
      if (periodRef.current && !periodRef.current.contains(e.target as Node)) {
        setPeriodOpen(false);
      }
    };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, []);

  const hasLive = mode === 'collections' ? !!liveFees : !!liveAcademic;
  const rawSeries =
    mode === 'collections'
      ? (liveFees ?? COLLECTIONS_BY_PERIOD[period])
      : (liveAcademic ?? COLLECTIONS_BY_PERIOD[period]);
  const series = rawSeries.slice(-8);
  const totalCollected = series.reduce((s, d) => s + d.collected * 1000, 0);
  const latestAvg = series[series.length - 1]?.academicAvg ?? 0;
  const maxVal =
    mode === 'collections'
      ? Math.max(...series.map((s) => s.collected), 100)
      : 100;

  return (
    <section className="bg-white rounded-[24px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03] flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-medium text-[#222222]">
              {mode === 'collections' ? 'Fee Collections Velocity' : 'Academic Term-on-Term Mean'}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 sm:gap-2.5">
              <span className="text-[24px] sm:text-[28px] font-medium tracking-[-0.025em] text-[#171717] tabular-nums">
                {mode === 'collections' ? (
                  <AnimatedMoney value={totalCollected} currency={currency} decimals={0} hidden={hideNumbers} />
                ) : (
                  <AnimatedNumber value={latestAvg} suffix="% school mean" />
                )}
              </span>
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3A8D6B]">
                <TrendingUp className="w-3.5 h-3.5" />
                {mode === 'collections' ? '+6.4% vs prior term' : '+3.8 pts vs Term 0'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full">
              <button
                type="button"
                onClick={() => setMode('collections')}
                className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                  mode === 'collections'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                Fees
              </button>
              <button
                type="button"
                onClick={() => setMode('academic')}
                className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                  mode === 'academic'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                Results
              </button>
            </div>

            {!hasLive && (
            <div ref={periodRef} className="relative">
              <button
                type="button"
                onClick={() => setPeriodOpen(!periodOpen)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F6F6F6] hover:bg-[#EFEFEF] text-[12px] font-medium text-[#222222] cursor-pointer"
              >
                <span>{period}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#666666]" />
              </button>
              {periodOpen && (
                <div className="absolute right-0 mt-1.5 w-36 bg-white rounded-2xl shadow-[0_10px_28px_rgba(0,0,0,0.1)] border border-black/[0.06] p-1.5 z-30">
                  {(['This Term', 'Academic Year', 'Last Year'] as ChartPeriodOption[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setPeriod(opt);
                        setPeriodOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer ${
                        period === opt
                          ? 'bg-[#FFF3EB] text-[#FF6A1A]'
                          : 'text-[#222222] hover:bg-[#F5F5F5]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      </div>

      {/* Bar Chart */}
      <div className="mt-6">
        <div className="grid grid-cols-8 gap-1 sm:gap-3 items-end h-[185px] pt-6 border-b border-black/[0.06] pb-2">
          {series.map((item, idx) => {
            const val = mode === 'collections' ? item.collected : item.academicAvg;
            const heightPct = Math.max(14, Math.round((val / maxVal) * 100));
            const isHighlighted = hoveredIdx === idx;
            return (
              <div
                key={item.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="flex flex-col items-center justify-end h-full group cursor-pointer"
              >
                <div
                  className={`text-[9.5px] sm:text-[11px] font-semibold tabular-nums mb-1.5 transition-opacity whitespace-nowrap ${
                    isHighlighted ? 'text-[#FF6A1A] opacity-100' : 'text-[#888888] opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {mode === 'collections'
                    ? hideNumbers
                      ? '••'
                      : `GH₵${item.collected.toFixed(0)}k`
                    : `${item.academicAvg}%`}
                </div>
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full max-w-[34px] rounded-t-xl transition-all duration-300 ${
                    isHighlighted
                      ? 'bg-gradient-to-t from-[#FF6A1A]/35 to-[#FF6A1A] border-t-2 border-[#C2410C]'
                      : 'bg-[#EFEFEF] hover:bg-[#E2E2E2]'
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-8 gap-1 sm:gap-3 pt-2 text-center">
          {series.map((item, idx) => (
            <span
              key={item.label}
              className={`text-[10px] sm:text-[11.5px] font-medium truncate ${
                hoveredIdx === idx ? 'text-[#171717]' : 'text-[#8A8A8A]'
              }`}
            >
              {item.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ─── Card 4: Dark Card — Pending Director Approvals ─── */
interface PendingApprovalsDarkCardProps {
  approvals: ApprovalRequest[];
  activeDelegation?: ApprovalDelegation | undefined;
  currency: CurrencyCode;
  hideNumbers: boolean;
  onApprove: (req: ApprovalRequest) => void;
  onDecline: (req: ApprovalRequest) => void;
  onViewAllApprovals: () => void;
  onOpenDelegateModal: () => void;
}

export const PendingApprovalsDarkCard: React.FC<PendingApprovalsDarkCardProps> = ({
  approvals,
  activeDelegation,
  currency,
  hideNumbers,
  onApprove,
  onDecline,
  onViewAllApprovals,
  onOpenDelegateModal,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const pending = approvals.filter((a) => a.status === 'Pending');

  return (
    <section className="bg-[#161616] text-white rounded-[24px] p-6 shadow-[0_6px_24px_rgba(0,0,0,0.12)] flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#242424] flex items-center justify-center text-[#FF6A1A]">
              <ShieldCheck className="w-4 h-4 stroke-[1.8]" />
            </div>
            <div>
              <h2 className="text-[16px] font-medium text-white">Pending Approvals</h2>
              <p className="text-[11.5px] text-white/60">
                {pending.length} high-value / policy items · MFA gated
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenDelegateModal}
              className="px-3 py-1.5 rounded-full bg-[#262626] hover:bg-[#333333] text-white/90 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#FF8C4C]" />
              <span>Delegate</span>
            </button>
            <button
              type="button"
              onClick={onViewAllApprovals}
              className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EFEFEF] text-[#171717] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Inbox ({pending.length})
            </button>
          </div>
        </div>

        {activeDelegation && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-[#261D17] border border-[#FF6A1A]/30 text-[11.5px] text-white/90 flex items-center justify-between gap-2">
            <span>
              Away delegation active → <strong className="text-[#FF8C4C]">{activeDelegation.delegateName}</strong> ({activeDelegation.startDate} to {activeDelegation.endDate})
            </span>
            <button
              type="button"
              onClick={onViewAllApprovals}
              className="text-[#FF8C4C] hover:underline shrink-0 cursor-pointer"
            >
              Log
            </button>
          </div>
        )}

        {pending.length === 0 ? (
          <div className="py-10 text-center rounded-2xl bg-[#202020] border border-white/10">
            <p className="text-[13.5px] font-medium text-white">All pending approvals cleared</p>
            <p className="text-[12px] text-white/60 mt-1">
              New refunds, purchases, payroll runs, or overrides will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pending.slice(0, 3).map((item) => {
              const isOpen = expandedId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#212121] border border-white/[0.07] p-3.5 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-[13.5px] font-medium text-white truncate">
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-white/60 flex flex-wrap items-center gap-1.5">
                        <span className="text-[#FF8C4C]">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.requestedBy}</span>
                        {item.amount !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-white font-semibold tabular-nums">
                              <AnimatedMoney value={item.amount} currency={currency} decimals={0} hidden={hideNumbers} />
                            </span>
                          </>
                        )}
                        {item.delegatedTo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#4ADE80]">Delegated: {item.delegatedTo}</span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApprove(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
                      >
                        {item.requiresMfa ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecline(item)}
                        aria-label={`Decline ${item.title}`}
                        className="w-7 h-7 rounded-full bg-[#2E2E2E] hover:bg-[#DC2626] text-white/80 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-2.5 pt-2.5 border-t border-white/10 text-[11.5px] text-white/75 space-y-1">
                      <div>
                        <span className="text-white/50">Before:</span> {item.beforeState}
                      </div>
                      <div>
                        <span className="text-white/50">After:</span> {item.afterState}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11.5px] text-white/55">
        <span>Separation of duties enforced · Approve or delegate</span>
        <button
          type="button"
          onClick={onViewAllApprovals}
          className="text-[#FF8C4C] hover:underline cursor-pointer"
        >
          Manage inbox
        </button>
      </div>
    </section>
  );
};

/* ─── Card 5: Recent Audit & Unusual Activity (with Category Filter Dropdown) ─── */
interface RecentAuditCardProps {
  auditLogs: AuditLogEntry[];
  onViewFullAudit: () => void;
}

const AUDIT_CATEGORIES: AuditCategory[] = [
  'Approvals',
  'Finance',
  'Academic',
  'Staff',
  'Curriculum',
  'Exports',
  'Security',
];

export const RecentAuditCard: React.FC<RecentAuditCardProps> = ({
  auditLogs,
  onViewFullAudit,
}) => {
  const [statusTab, setStatusTab] = useState<'All' | 'Unusual'>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | AuditCategory>('All');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [search, setSearch] = useState('');
  const categoryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const out = (e: MouseEvent) => {
      if (categoryRef.current && !categoryRef.current.contains(e.target as Node)) {
        setCategoryOpen(false);
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCategoryOpen(false);
    };
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', out);
      document.removeEventListener('keydown', esc);
    };
  }, []);

  const unusualCount = auditLogs.filter((l) => l.unusual).length;

  const categoryCounts = auditLogs.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + 1;
    return acc;
  }, {});

  const filtered = auditLogs
    .filter((log) => {
      if (statusTab === 'Unusual' && !log.unusual) return false;
      if (categoryFilter !== 'All' && log.category !== categoryFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        log.what.toLowerCase().includes(q) ||
        log.who.toLowerCase().includes(q) ||
        log.category.toLowerCase().includes(q) ||
        log.before.toLowerCase().includes(q) ||
        log.after.toLowerCase().includes(q)
      );
    })
    .slice(0, 6);

  const hasFilters = statusTab !== 'All' || categoryFilter !== 'All' || search.trim() !== '';

  return (
    <section className="bg-white rounded-[24px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03] flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
              <AlertTriangle className="w-4 h-4 text-[#FF6A1A] stroke-[1.8]" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-medium text-[#171717]">
                Audit Trail & Unusual Activity Alerts
              </h2>
              <p className="text-[12px] text-[#7A7A7A]">
                Who, what, when, and before/after record of sensitive school actions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onViewFullAudit}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#FF6A1A] hover:underline cursor-pointer"
          >
            <span>Full Audit Log</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Filter Tabs, Category Dropdown & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
          <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full">
            <button
              type="button"
              onClick={() => setStatusTab('All')}
              className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                statusTab === 'All'
                  ? 'bg-white text-[#171717] shadow-xs'
                  : 'text-[#666666] hover:text-[#171717]'
              }`}
            >
              All Events
            </button>
            <button
              type="button"
              onClick={() => setStatusTab('Unusual')}
              className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                statusTab === 'Unusual'
                  ? 'bg-white text-[#DC2626] shadow-xs'
                  : 'text-[#666666] hover:text-[#171717]'
              }`}
            >
              Unusual Alerts ({unusualCount})
            </button>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
            {/* Category Filter Dropdown */}
            <div ref={categoryRef} className="relative">
              <button
                type="button"
                aria-label="Filter audit events by category"
                aria-haspopup="listbox"
                aria-expanded={categoryOpen}
                onClick={() => setCategoryOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A] ${
                  categoryFilter !== 'All'
                    ? 'bg-[#FFF3EB] border-[#FF6A1A]/30 text-[#FF6A1A]'
                    : 'bg-[#F6F6F6] border-black/[0.04] text-[#2B2B2B] hover:bg-[#EFEFEF]'
                }`}
              >
                <ListFilter className="w-3.5 h-3.5 shrink-0" />
                <span>{categoryFilter === 'All' ? 'All Categories' : categoryFilter}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    categoryOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {categoryOpen && (
                <div
                  role="listbox"
                  aria-label="Audit categories"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-48 bg-white rounded-2xl shadow-[0_10px_28px_rgba(0,0,0,0.1)] border border-black/[0.06] p-1.5 z-30"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={categoryFilter === 'All'}
                    onClick={() => {
                      setCategoryFilter('All');
                      setCategoryOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12.5px] font-medium cursor-pointer transition-colors ${
                      categoryFilter === 'All'
                        ? 'bg-[#FFF3EB] text-[#FF6A1A]'
                        : 'text-[#2D2D2D] hover:bg-[#F5F5F5]'
                    }`}
                  >
                    <span>All Categories</span>
                    <span className="text-[11px] tabular-nums opacity-75">{auditLogs.length}</span>
                  </button>

                  {AUDIT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="option"
                      aria-selected={categoryFilter === cat}
                      onClick={() => {
                        setCategoryFilter(cat);
                        setCategoryOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12.5px] font-medium cursor-pointer transition-colors ${
                        categoryFilter === cat
                          ? 'bg-[#FFF3EB] text-[#FF6A1A]'
                          : 'text-[#2D2D2D] hover:bg-[#F5F5F5]'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className="text-[11px] tabular-nums opacity-75">
                        {categoryCounts[cat] ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Search Input */}
            <div className="relative min-w-[160px] flex-1 sm:w-48">
              <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search who or what..."
                className="w-full pl-8 pr-7 py-1.5 rounded-full bg-[#F6F6F6] border border-black/[0.04] text-[12.5px] text-[#171717] placeholder:text-[#8A8A8A] focus:outline-none focus:bg-white focus:border-[#FF6A1A]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear audit search"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#888888] hover:text-[#171717] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Audit Rows */}
        <div className="divide-y divide-black/[0.05]">
          {filtered.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-[13px] text-[#7A7A7A]">No matching audit entries.</p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusTab('All');
                    setCategoryFilter('All');
                    setSearch('');
                  }}
                  className="mt-2.5 px-3.5 py-1.5 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[12px] font-medium text-[#171717] cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            filtered.map((log) => (
              <div
                key={log.id}
                className={`py-3 px-2 -mx-2 rounded-xl transition-colors ${
                  log.unusual ? 'bg-[#FEF2F2]/60 hover:bg-[#FEF2F2]' : 'hover:bg-[#FAFAFA]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {log.unusual && (
                        <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#DC2626]">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Unusual Alert
                        </span>
                      )}
                      <span className="text-[13.5px] font-medium text-[#171717]">{log.what}</span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#777777] flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-[#333333]">{log.who}</span>
                      <span>({log.role})</span>
                      <span aria-hidden="true">·</span>
                      <span>{log.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{log.when}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 text-[11.5px] text-[#555555] flex flex-wrap items-center gap-2">
                  <span>
                    <strong className="font-medium text-[#777777]">Before:</strong> {log.before}
                  </span>
                  <span aria-hidden="true">→</span>
                  <span>
                    <strong className="font-medium text-[#171717]">After:</strong> {log.after}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
};

/* ─── Card 6: Operations Snapshot Column (Faculty + Curriculum & Petty Cash) ─── */
interface OperationsSnapshotColumnProps {
  staff: StaffMemberOverview[];
  academicPrograms: AcademicProgramOverview[];
  pettyCashBalance: number;
  currency: CurrencyCode;
  hideNumbers: boolean;
  onOpenOperations: () => void;
  onOpenFinanceSpending: () => void;
}

export const OperationsSnapshotColumn: React.FC<OperationsSnapshotColumnProps> = ({
  staff,
  academicPrograms,
  pettyCashBalance,
  currency,
  hideNumbers,
  onOpenOperations,
  onOpenFinanceSpending,
}) => {
  const monthlyPayroll = staff.reduce((s, m) => s + m.monthlyPayroll, 0);
  const presentStaff = staff.filter((s) => s.attendanceToday === 'Present').length;
  const expiringContracts = staff.filter((s) => s.expiringSoon).length;
  const overdueAppraisals = staff.filter((s) => s.appraisalStatus === 'Overdue').length;

  const avgSyllabusPct =
    Math.round(
      (academicPrograms.reduce((s, p) => s + p.syllabusCoveragePct, 0) /
        Math.max(1, academicPrograms.length)) *
        10
    ) / 10;
  const verifiedCohorts = academicPrograms.filter((p) => p.moderationStatus === 'Verified').length;
  const pendingSignOffs = academicPrograms.filter(
    (p) => p.moderationStatus === 'Pending Sign-Off'
  ).length;
  const followUpDue = academicPrograms.filter((p) => p.moderationStatus === 'Follow-Up Due').length;

  return (
    <div className="flex flex-col gap-4">
      {/* Staff Overview Snapshot */}
      <section className="bg-white rounded-[24px] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03]">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
              <Briefcase className="w-4 h-4 stroke-[1.8]" />
            </div>
            <h2 className="text-[15px] font-medium text-[#171717]">Faculty & Payroll Snapshot</h2>
          </div>
          <button
            type="button"
            onClick={onOpenOperations}
            className="text-[12px] font-medium text-[#FF6A1A] hover:underline cursor-pointer"
          >
            Staff View
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
          <div className="p-3 rounded-2xl bg-[#F8F8F8]">
            <div className="text-[#777777] text-[11.5px]">Faculty Present</div>
            <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-0.5">
              <AnimatedNumber value={presentStaff} suffix={` / ${staff.length}`} />
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#F8F8F8]">
            <div className="text-[#777777] text-[11.5px]">Monthly Payroll</div>
            <div className="text-[18px] font-semibold text-[#171717] tabular-nums mt-0.5">
              <AnimatedMoney value={monthlyPayroll} currency={currency} decimals={0} hidden={hideNumbers} />
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-black/[0.05] flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className="text-[#555555]">
            <strong className="text-[#171717]">{expiringContracts}</strong> contracts expiring soon
          </span>
          <span className="text-[#D97706] font-medium">
            {overdueAppraisals} overdue appraisal
          </span>
        </div>
      </section>

      {/* Curriculum Readiness & Petty Cash Snapshot */}
      <section className="bg-white rounded-[24px] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] border border-black/[0.03]">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
              <GraduationCap className="w-4 h-4 stroke-[1.8]" />
            </div>
            <h2 className="text-[15px] font-medium text-[#171717]">Curriculum & Petty Cash</h2>
          </div>
          <button
            type="button"
            onClick={onOpenFinanceSpending}
            className="text-[12px] font-medium text-[#FF6A1A] hover:underline cursor-pointer"
          >
            Budgets
          </button>
        </div>

        <div className="space-y-2.5 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="text-[#666666]">Syllabus Pacing Avg</span>
            <span className="font-semibold text-[#171717] tabular-nums">
              <AnimatedNumber value={avgSyllabusPct} decimals={1} suffix="%" />
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#666666]">Exam Cohorts Verified</span>
            <span className="font-semibold text-[#171717] tabular-nums">
              <AnimatedNumber value={verifiedCohorts} /> / {academicPrograms.length} divisions
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#666666]">Moderation & Pacing Flags</span>
            <span className="font-semibold text-[#C2410C] tabular-nums">
              <AnimatedNumber value={pendingSignOffs} suffix=" sign-off" /> · {followUpDue} follow-up
            </span>
          </div>
          <div className="pt-2 border-t border-black/[0.05] flex items-center justify-between">
            <span className="text-[#666666]">Petty Cash Balance</span>
            <span className="font-semibold text-[#3A8D6B] tabular-nums">
              <AnimatedMoney value={pettyCashBalance} currency={currency} decimals={2} hidden={hideNumbers} />
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
