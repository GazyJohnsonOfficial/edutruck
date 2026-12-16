import React, { useState } from 'react';
import {
  GraduationCap,
  Lock,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Wallet,
  CreditCard,
  Receipt,
  Check,
  X,
  Landmark,
  Search,
  BarChart3,
} from 'lucide-react';
import type {
  ApprovalRequest,
  BudgetLine,
  CashierSession,
  ClassPerformance,
  CurrencyCode,
  DiscountRefundEntry,
  ExpenseEntry,
  SubjectPerformance,
  DailyCollectionTrend,
  TimeframeOption} from '../types/school';
import {
  ACADEMIC_TERM_TRENDS,
  COLLECTIONS_GRANULARITY
} from '../types/school';
import { AnimatedMoney, AnimatedNumber } from './AnimatedNumber';

/* ─── Separation-of-Duties Banner ─── */
const OversightGuardrailBanner: React.FC<{ message: string }> = ({ message }) => (
  <div className="mb-4 rounded-[18px] bg-[#FFF8F3] border border-[#FF6A1A]/20 px-4 py-3 flex items-center justify-between gap-3">
    <div className="flex items-center gap-2.5 text-[12.5px] text-[#7C2D12]">
      <Lock className="w-4 h-4 text-[#FF6A1A] shrink-0" />
      <span>{message}</span>
    </div>
    <span className="hidden sm:inline text-[11.5px] font-semibold text-[#C2410C] shrink-0">
      See Everything · Change Little
    </span>
  </div>
);

/* ─── 1. Academic Overview Page ─── */
interface AcademicOverviewProps {
  classes: ClassPerformance[];
  subjects: SubjectPerformance[];
  enrolment: number;
  enrolmentDelta: string;
  academicTrends?: { term: string; schoolMean: number; passRate: number; attendance: number }[] | undefined;
  onApproveResultOverride: (classItem: ClassPerformance) => void;
}

export const AcademicOverviewView: React.FC<AcademicOverviewProps> = ({
  classes,
  subjects,
  enrolment,
  enrolmentDelta,
  academicTrends,
  onApproveResultOverride,
}) => {
  const trends = academicTrends ?? ACADEMIC_TERM_TRENDS;
  const [statusFilter, setStatusFilter] = useState<'All' | 'Published' | 'Ready for Release' | 'Missing Marks'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const q = searchQuery.trim().toLowerCase();

  const filteredClasses = classes.filter((c) => {
    const matchesStatus = statusFilter === 'All' || c.reportStatus === statusFilter;
    if (!matchesStatus) return false;
    if (!q) return true;
    return (
      c.className.toLowerCase().includes(q) ||
      c.gradeLead.toLowerCase().includes(q) ||
      c.reportStatus.toLowerCase().includes(q) ||
      c.missingSubjects.some((subj) => subj.toLowerCase().includes(q))
    );
  });

  const filteredSubjects = subjects.filter((s) => {
    if (!q) return true;
    return (
      s.subject.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  const missingClasses = classes.filter((c) => c.reportStatus === 'Missing Marks');
  const schoolAvg =
    Math.round((classes.reduce((s, c) => s + c.meanScore, 0) / Math.max(1, classes.length)) * 10) /
    10;
  const prevTermMean = trends[trends.length - 2]?.schoolMean ?? schoolAvg;
  const meanDelta = Math.round((schoolAvg - prevTermMean) * 10) / 10;

  return (
    <div className="space-y-4">
      <OversightGuardrailBanner message="Academic Oversight (Read & Override Only): Subject teachers enter and edit marks. You can inspect rankings, monitor missing mark sheets, and authorize report card release overrides." />

      {/* Top Academic Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
          <div className="text-[12.5px] text-[#777777]">School Mean Score</div>
          <div className="mt-2 text-[30px] font-medium text-[#171717] tabular-nums">
            <AnimatedNumber value={schoolAvg} decimals={1} suffix="%" />
          </div>
          <div
            className={`mt-1 inline-flex items-center gap-1 text-[12px] font-semibold ${
              meanDelta >= 0 ? 'text-[#3A8D6B]' : 'text-[#DC2626]'
            }`}
          >
            {meanDelta >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5" />
            )}
            {meanDelta >= 0 ? `+${meanDelta}` : meanDelta} pts vs prior term
          </div>
        </div>

        <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
          <div className="flex items-center justify-between text-[12.5px] text-[#777777]">
            <span>Whole-School Enrolment</span>
            <span className="font-semibold text-[#3A8D6B] tabular-nums">{enrolmentDelta}</span>
          </div>
          <div className="mt-2 text-[30px] font-medium text-[#171717] tabular-nums">
            <AnimatedNumber value={enrolment} />
          </div>
          <div className="mt-1 text-[12px] text-[#666666] tabular-nums">
            Top cohort: <strong className="text-[#171717]">{classes[0]?.className.split('—')[0]?.trim()}</strong> ({classes[0]?.meanScore}%)
          </div>
        </div>

        <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
          <div className="text-[12.5px] text-[#777777]">Report Cards Published</div>
          <div className="mt-2 text-[30px] font-medium text-[#171717] tabular-nums">
            <AnimatedNumber value={classes.filter((c) => c.reportStatus === 'Published').length} /> / {classes.length}
          </div>
          <div className="mt-1 text-[12px] text-[#666666]">classes released to parents</div>
        </div>

        <div className="bg-[#161616] text-white rounded-[22px] p-5">
          <div className="text-[12.5px] text-white/65">Classes Missing Marks</div>
          <div className="mt-2 text-[30px] font-medium text-[#FF8C4C] tabular-nums">
            <AnimatedNumber value={missingClasses.length} />
          </div>
          <div className="mt-1 text-[12px] text-white/75">
            {missingClasses.reduce((s, c) => s + c.missingSubjects.length, 0)} subject mark sheets overdue
          </div>
        </div>
      </div>

      {/* Quick Search Bar for Classes & Subjects */}
      <div className="bg-white rounded-[20px] px-4 py-3 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
          <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search classes and subjects"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Quick search classes, grade leads, subjects, or departments..."
            className="w-full pl-10 pr-9 py-2 rounded-full bg-[#F6F6F6] border border-black/[0.04] text-[13px] text-[#171717] placeholder:text-[#8A8A8A] focus:outline-none focus:bg-white focus:border-[#FF6A1A]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear academic search"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#888888] hover:text-[#171717] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="text-[12px] text-[#666666] tabular-nums flex items-center gap-2">
          <span>
            <strong className="text-[#171717]">{filteredClasses.length}</strong>{' '}
            {filteredClasses.length === 1 ? 'class' : 'classes'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#171717]">{filteredSubjects.length}</strong>{' '}
            {filteredSubjects.length === 1 ? 'subject' : 'subjects'}
          </span>
        </div>
      </div>

      {/* Main Grid: Class Rankings & Publish Status + Subject Performance & Missing Marks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Class Rankings & Report Card Publish Status */}
        <section className="lg:col-span-8 bg-white rounded-[24px] p-6 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[#2B2B2B]">
                <GraduationCap className="w-4 h-4 stroke-[1.8]" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold text-[#171717]">
                  Class Rankings & Report Card Status
                </h2>
                <p className="text-[12px] text-[#777777]">
                  Term-on-term performance trends and release readiness
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full max-w-full overflow-x-auto no-scrollbar">
              {(['All', 'Published', 'Ready for Release', 'Missing Marks'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab
                      ? 'bg-white text-[#171717] shadow-xs'
                      : 'text-[#666666] hover:text-[#171717]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] text-[12px] font-medium text-[#777777]">
                  <th className="py-2.5 pr-3">Rank</th>
                  <th className="py-2.5 px-3">Class & Lead</th>
                  <th className="py-2.5 px-3 text-right">Term Mean</th>
                  <th className="py-2.5 px-3 text-right">Trend</th>
                  <th className="py-2.5 px-3 text-right">Attendance</th>
                  <th className="py-2.5 pl-3 text-right">Publish Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] text-[13px]">
                {filteredClasses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#777777]">
                      <p className="text-[13px]">No classes match your current search or status filter.</p>
                      {(searchQuery || statusFilter !== 'All') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setStatusFilter('All');
                          }}
                          className="mt-2.5 px-3.5 py-1.5 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-[12px] font-medium text-[#171717] cursor-pointer"
                        >
                          Reset filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredClasses.map((cls) => {
                    const delta = Math.round((cls.meanScore - cls.prevTermScore) * 10) / 10;
                    return (
                      <tr key={cls.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 pr-3 font-semibold tabular-nums text-[#171717]">
                          #{cls.rank}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-[#171717]">{cls.className}</div>
                          <div className="text-[11.5px] text-[#777777]">
                            {cls.gradeLead} · {cls.students} students
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#171717]">
                          {cls.meanScore.toFixed(1)}%
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <span
                            className={`inline-flex items-center gap-1 text-[12px] font-semibold ${
                              delta >= 0 ? 'text-[#3A8D6B]' : 'text-[#DC2626]'
                            }`}
                          >
                            {delta >= 0 ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5" />
                            )}
                            {delta >= 0 ? `+${delta}` : delta}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#555555]">
                          {cls.attendanceRate.toFixed(1)}%
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {cls.reportStatus === 'Published' && (
                            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3A8D6B]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Published
                            </span>
                          )}
                          {cls.reportStatus === 'Ready for Release' && (
                            <button
                              type="button"
                              onClick={() => onApproveResultOverride(cls)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#191919] hover:bg-[#2E2E2E] text-white text-[11.5px] font-medium cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3 text-[#FF6A1A]" />
                              Release (MFA)
                            </button>
                          )}
                          {cls.reportStatus === 'Missing Marks' && (
                            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#DC2626]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Missing Marks
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Column: Subject Performance + Classes Missing Marks */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <section className="bg-white rounded-[24px] p-5 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-[15px] font-semibold text-[#171717]">
                Subject Performance Trends
              </h3>
              {searchQuery && (
                <span className="text-[11.5px] text-[#777777] tabular-nums">
                  {filteredSubjects.length} of {subjects.length}
                </span>
              )}
            </div>
            {filteredSubjects.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[#777777]">
                No subjects match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSubjects.map((subj) => {
                  const delta = Math.round((subj.termAvg - subj.prevAvg) * 10) / 10;
                  return (
                    <div key={subj.subject} className="space-y-1">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium text-[#171717]">
                          {subj.subject}{' '}
                          <span className="text-[11px] font-normal text-[#888888]">
                            · {subj.department}
                          </span>
                        </span>
                        <span className="tabular-nums text-[#555555]">
                          <strong className="text-[#171717]">{subj.termAvg}%</strong> (
                          {delta >= 0 ? `+${delta}` : delta}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F2F2F2] overflow-hidden">
                        <div
                          style={{ width: `${subj.termAvg}%` }}
                          className="h-full rounded-full bg-[#FF6A1A]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white rounded-[24px] p-5 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <h3 className="text-[15px] font-semibold text-[#171717] mb-3">
              Term-on-Term Academic Trends
            </h3>
            <div className="space-y-2.5">
              {trends.map((t) => (
                <div key={t.term} className="p-3 rounded-2xl bg-[#F8F8F8]">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-[#171717]">{t.term}</span>
                    <span className="font-semibold text-[#FF6A1A] tabular-nums">
                      {t.schoolMean}% mean
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11.5px] text-[#666666] tabular-nums">
                    <span>Pass rate: {t.passRate}%</span>
                    <span>Attendance: {t.attendance}%</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-[24px] p-5 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[15px] font-semibold text-[#171717]">
                Marks Still Missing
              </h3>
              <span className="text-[11.5px] text-[#777777]">Read-only</span>
            </div>
            <div className="space-y-2.5">
              {missingClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="p-3 rounded-2xl bg-[#FEF2F2]/70 border border-[#DC2626]/15"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#171717]">
                      {cls.className}
                    </span>
                    <span className="text-[11.5px] text-[#DC2626] font-medium">
                      Lead: {cls.gradeLead}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#7F1D1D] mt-1">
                    Pending: {cls.missingSubjects.join(', ')}
                  </p>
                </div>
              ))}
              <div className="pt-1 flex items-center gap-1.5 text-[11.5px] text-[#777777]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Mark entry &amp; student record edits restricted to teachers &amp; registrar</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

/* ─── 2. Finance Overview & Spending/Budgets View ─── */
interface FinanceAndSpendingViewProps {
  currency: CurrencyCode;
  hideNumbers: boolean;
  timeframe: TimeframeOption;
  feesBilled: number;
  feesCollected: number;
  arrears: number;
  classes: ClassPerformance[];
  expenses: ExpenseEntry[];
  budgetLines: BudgetLine[];
  cashierSessions: CashierSession[];
  approvals: ApprovalRequest[];
  discountRefunds: DiscountRefundEntry[];
  pettyCashBalance: number;
  dailyCollections?: DailyCollectionTrend[] | undefined;
  monthlyCollections?: { label: string; amount: number }[] | undefined;
  arrearsByClass?: { className: string; balance: number }[] | undefined;
  paymentMethods?: { label: string; sharePct: number; total: number }[] | undefined;
  onApproveItem: (req: ApprovalRequest) => void;
  onDeclineItem: (req: ApprovalRequest) => void;
}

export const FinanceAndSpendingView: React.FC<FinanceAndSpendingViewProps> = ({
  currency,
  hideNumbers,
  timeframe,
  feesBilled,
  feesCollected,
  arrears,
  classes,
  expenses,
  budgetLines,
  cashierSessions,
  approvals,
  discountRefunds,
  pettyCashBalance,
  dailyCollections,
  monthlyCollections,
  arrearsByClass,
  paymentMethods,
  onApproveItem,
  onDeclineItem,
}) => {
  const [subSection, setSubSection] = useState<'collections' | 'spending'>('collections');
  const [granularity, setGranularity] = useState<'Day' | 'Week' | 'Term'>('Day');
  const [expenseCategory, setExpenseCategory] = useState<string>('All');
  const [activeDept, setActiveDept] = useState<string>('Science');

  const financeApprovals = approvals.filter(
    (a) =>
      a.status === 'Pending' &&
      (a.category === 'Discount' ||
        a.category === 'Refund' ||
        a.category === 'Reconciliation')
  );

  const highValuePurchases = approvals.filter(
    (a) => a.status === 'Pending' && (a.category === 'Purchase' || a.category === 'Payroll')
  );

  const reconciliationPending = approvals.find(
    (a) => a.category === 'Reconciliation' && a.status === 'Pending'
  );

  const filteredExpenses = expenses.filter(
    (e) => expenseCategory === 'All' || e.category === expenseCategory
  );

  const hasLiveDaily = !!dailyCollections && dailyCollections.length > 0;
  const hasLiveMonthly = !!monthlyCollections && monthlyCollections.length > 0;
  // Provided (even empty) arrays mean live mode — never substitute bundled figures.
  const isLiveCollections = dailyCollections !== undefined || monthlyCollections !== undefined;

  const series: { label: string; amount: number; receipts?: number }[] = (() => {
    if (granularity === 'Day' && hasLiveDaily) {
      return dailyCollections!.slice(-5).map((d) => ({
        label: d.dateLabel,
        amount: d.collected,
        receipts: d.receipts,
      }));
    }
    if (granularity === 'Week' && hasLiveDaily) {
      const weeks = new Map<string, { label: string; amount: number; receipts: number }>();
      for (const d of dailyCollections!) {
        if (!d.date) continue;
        const dt = new Date(`${d.date}T00:00:00`);
        const monday = new Date(dt);
        monday.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
        const key = monday.toISOString().slice(0, 10);
        const cur = weeks.get(key) ?? {
          label: `Wk ${monday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
          amount: 0,
          receipts: 0,
        };
        cur.amount += d.collected;
        cur.receipts += d.receipts;
        weeks.set(key, cur);
      }
      const agg = [...weeks.values()];
      if (agg.length > 0) return agg.slice(-5);
    }
    if (granularity === 'Term' && hasLiveMonthly) {
      return monthlyCollections!.slice(-5).map((m) => ({ label: m.label, amount: m.amount }));
    }
    return isLiveCollections ? [] : COLLECTIONS_GRANULARITY[granularity];
  })();
  const maxSeriesAmt = Math.max(...series.map((s) => s.amount), 1);

  const totalDiscountsApproved = discountRefunds
    .filter((d) => d.type === 'Discount' && d.status === 'Approved')
    .reduce((s, d) => s + d.amount, 0);
  const totalRefundsApproved = discountRefunds
    .filter((d) => d.type === 'Refund' && d.status === 'Approved')
    .reduce((s, d) => s + d.amount, 0);

  const todayEntry = hasLiveDaily ? dailyCollections![dailyCollections!.length - 1] : undefined;
  const todayCollections = todayEntry?.collected ??
    (isLiveCollections
      ? 0
      : (COLLECTIONS_GRANULARITY.Day[COLLECTIONS_GRANULARITY.Day.length - 1]?.amount ?? 0));
  const todayReceipts = todayEntry?.receipts ?? null;
  const last7 = hasLiveDaily ? dailyCollections!.slice(-7) : [];
  const prev7 = hasLiveDaily ? dailyCollections!.slice(-14, -7) : [];
  const weekCollections = hasLiveDaily && last7.length > 0
    ? last7.reduce((s, d) => s + d.collected, 0)
    : isLiveCollections
      ? 0
      : (COLLECTIONS_GRANULARITY.Week[COLLECTIONS_GRANULARITY.Week.length - 1]?.amount ?? 0);
  const weekDeltaPct =
    hasLiveDaily && prev7.length > 0
      ? Math.round(
          ((last7.reduce((s, d) => s + d.collected, 0) -
            prev7.reduce((s, d) => s + d.collected, 0)) /
            Math.max(1, prev7.reduce((s, d) => s + d.collected, 0))) *
            1000
        ) / 10
      : null;

  const deptBreakdown: {
    department: string;
    budget: number;
    actual: number;
    lead: string;
    note: string;
  }[] =
    budgetLines.length > 0
      ? budgetLines.map((b) => ({
          department: b.category,
          budget: b.allocated,
          actual: b.spent,
          lead: '—',
          note: 'Live budget vs. actual',
        }))
      : [];
  const deptTotalBudget = deptBreakdown.reduce((s, d) => s + d.budget, 0);
  const deptTotalActual = deptBreakdown.reduce((s, d) => s + d.actual, 0);
  const deptMaxScale = Math.max(...deptBreakdown.flatMap((d) => [d.budget, d.actual]), 1);
  const deptUtilizationPct = Math.round((deptTotalActual / Math.max(1, deptTotalBudget)) * 1000) / 10;
  const selectedDeptDetail =
    deptBreakdown.find((d) => d.department === activeDept) ?? deptBreakdown[0];

  return (
    <div className="space-y-4">
      <OversightGuardrailBanner message="Finance Oversight (Read & Sign-Off Only): Bursar and cashiers record tuition receipts. You inspect collections by day/week/term, arrears, discounts & refunds, cashier shifts, and approve purchases above GH₵2,500." />

      {/* Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EAEAEA] rounded-full max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubSection('collections')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subSection === 'collections'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#555555] hover:text-[#171717]'
            }`}
          >
            Finance Overview
          </button>
          <button
            type="button"
            onClick={() => setSubSection('spending')}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subSection === 'spending'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#555555] hover:text-[#171717]'
            }`}
          >
            Spending & Budgets ({highValuePurchases.length} pending)
          </button>
        </div>

        <button
          type="button"
          disabled
          title="Disabled to preserve separation of duties — cashiers record payments"
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-[#ECECEC] text-[#888888] text-[12px] sm:text-[12.5px] font-medium cursor-not-allowed max-w-full"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Record Student Payment (Cashier Role Only)</span>
        </button>
      </div>

      {subSection === 'collections' ? (
        <div className="space-y-4">
          {/* Day / Week / Term Collections + Reconciliation Sign-off */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">Today&apos;s Collections</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                <AnimatedMoney value={todayCollections} currency={currency} decimals={0} hidden={hideNumbers} />
              </div>
              <div className="mt-1 text-[12px] text-[#3A8D6B] font-medium">
                {todayReceipts != null ? `${todayReceipts} receipts settled` : 'Settled today'}
              </div>
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">This Week</div>
              <div className="mt-2 text-[28px] font-medium text-[#171717] tabular-nums">
                <AnimatedMoney value={weekCollections} currency={currency} decimals={0} hidden={hideNumbers} />
              </div>
              <div className="mt-1 text-[12px] text-[#666666]">
                {weekDeltaPct != null
                  ? `${weekDeltaPct >= 0 ? '+' : ''}${weekDeltaPct}% vs previous week`
                  : 'Rolling 7-day collections'}
              </div>
            </div>

            <div className="bg-white rounded-[22px] p-5 border border-black/[0.03]">
              <div className="text-[12.5px] text-[#777777]">{timeframe}: Collected / Billed</div>
              <div className="mt-2 text-[24px] font-medium text-[#171717] tabular-nums">
                <AnimatedMoney value={feesCollected} currency={currency} decimals={0} hidden={hideNumbers} />
              </div>
              <div className="mt-1 text-[12px] text-[#DC2626] font-medium tabular-nums">
                <AnimatedMoney value={arrears} currency={currency} decimals={0} hidden={hideNumbers} /> in arrears of{' '}
                <AnimatedMoney value={feesBilled} currency={currency} decimals={0} hidden={hideNumbers} />
              </div>
            </div>

            <div className="bg-[#161616] text-white rounded-[22px] p-5 flex flex-col justify-between">
              <div>
                <div className="text-[12.5px] text-white/65">Reconciliation Status</div>
                <div className="mt-1.5 text-[18px] font-semibold">
                  {reconciliationPending ? 'Pending Director Sign-Off' : 'Daily Rec Signed'}
                </div>
              </div>
              {reconciliationPending ? (
                <button
                  type="button"
                  onClick={() => onApproveItem(reconciliationPending)}
                  className="mt-3 w-full py-2 px-3 rounded-full bg-[#FF6A1A] hover:bg-[#EA5D0B] text-white text-[12.5px] font-semibold cursor-pointer"
                >
                  Sign Off Today&apos;s Rec
                </button>
              ) : (
                <span className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-[#4ADE80]">
                  <CheckCircle2 className="w-4 h-4" />
                  All desks attested
                </span>
              )}
            </div>
          </div>

          {/* Budget vs. Actual Expenditure by Department (Science, Arts, Athletics, Administration) */}
          <section
            aria-label="Budget vs Actual Expenditure by Department"
            className="bg-white rounded-[24px] p-6 border border-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.02)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#FFF3EB] flex items-center justify-center text-[#FF6A1A] shrink-0">
                  <BarChart3 className="w-4 h-4 stroke-[2]" />
                </div>
                <div>
                  <h3 className="text-[16px] font-semibold text-[#171717]">
                    Budget vs. Actual Expenditure by Department
                  </h3>
                  <p className="text-[12px] text-[#777777]">
                    Approved allocation vs. actual spend across Science, Arts, Athletics &amp; Administration ({timeframe})
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[12.5px] w-full xl:w-auto">
                <div className="flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#F8F8F8] border border-black/[0.04] tabular-nums">
                  <div>
                    <span className="text-[11px] text-[#777777] block">Approved Budget</span>
                    <span className="font-semibold text-[#171717]">
                      <AnimatedMoney value={deptTotalBudget} currency={currency} decimals={0} hidden={hideNumbers} />
                    </span>
                  </div>
                  <div className="hidden sm:block h-6 w-px bg-black/[0.08]" aria-hidden="true" />
                  <div>
                    <span className="text-[11px] text-[#777777] block">Actual Spend</span>
                    <span className="font-semibold text-[#FF6A1A]">
                      <AnimatedMoney value={deptTotalActual} currency={currency} decimals={0} hidden={hideNumbers} />
                    </span>
                  </div>
                  <div className="hidden sm:block h-6 w-px bg-black/[0.08]" aria-hidden="true" />
                  <div>
                    <span className="text-[11px] text-[#777777] block">Utilization</span>
                    <span className="font-semibold text-[#3A8D6B]">
                      <AnimatedNumber value={deptUtilizationPct} decimals={1} suffix="%" />
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[12px] text-[#555555]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#1F1F1F]" />
                    Budget
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#FF6A1A]" />
                    Actual
                  </span>
                </div>
              </div>
            </div>

            {/* Grouped Bar Chart */}
            <div className="relative pt-4">
              {/* Subtle Horizontal Gridlines */}
              <div className="pointer-events-none absolute inset-x-0 top-4 bottom-24 flex flex-col justify-between">
                {[100, 75, 50, 25, 0].map((tick) => (
                  <div key={tick} className="w-full border-t border-dashed border-black/[0.06] relative">
                    <span className="hidden sm:inline-block -translate-y-2.5 text-[10.5px] text-[#999999] bg-white pr-1.5 tabular-nums">
                      {hideNumbers
                        ? '••'
                        : `GH₵${Math.round((deptMaxScale * tick) / 100 / 1000)}k`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="relative z-10 sm:pl-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {deptBreakdown.map((dept) => {
                  const budgetHeightPct = Math.max(8, Math.round((dept.budget / deptMaxScale) * 100));
                  const actualHeightPct = Math.max(8, Math.round((dept.actual / deptMaxScale) * 100));
                  const utilPct = Math.round((dept.actual / Math.max(1, dept.budget)) * 1000) / 10;
                  const isOverBudget = dept.actual > dept.budget;
                  const isSelected = activeDept === dept.department;

                  return (
                    <button
                      key={dept.department}
                      type="button"
                      onClick={() => setActiveDept(dept.department)}
                      onMouseEnter={() => setActiveDept(dept.department)}
                      className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-[#FFF9F5] border-[#FF6A1A]/30 shadow-[0_4px_14px_rgba(255,106,26,0.08)]'
                          : 'bg-[#FAFAFA]/80 border-black/[0.04] hover:bg-[#F5F5F5]'
                      }`}
                    >
                      {/* Pair of Vertical Bars */}
                      <div className="h-[170px] flex items-end justify-center gap-3 px-2 pb-2 border-b border-black/[0.06]">
                        {/* Budget Bar */}
                        <div className="flex flex-col items-center justify-end h-full w-10 sm:w-12">
                          <span className="text-[10.5px] font-medium text-[#666666] tabular-nums mb-1 whitespace-nowrap">
                            <AnimatedMoney value={dept.budget} currency={currency} decimals={0} hidden={hideNumbers} />
                          </span>
                          <div
                            style={{ height: `${budgetHeightPct}%` }}
                            className="w-full rounded-t-xl bg-[#1F1F1F] transition-all duration-500 ease-out"
                          />
                        </div>

                        {/* Actual Expenditure Bar */}
                        <div className="flex flex-col items-center justify-end h-full w-10 sm:w-12">
                          <span
                            className={`text-[10.5px] font-semibold tabular-nums mb-1 whitespace-nowrap ${
                              isOverBudget ? 'text-[#DC2626]' : 'text-[#C2410C]'
                            }`}
                          >
                            <AnimatedMoney value={dept.actual} currency={currency} decimals={0} hidden={hideNumbers} />
                          </span>
                          <div
                            style={{ height: `${actualHeightPct}%` }}
                            className={`w-full rounded-t-xl transition-all duration-500 ease-out ${
                              isOverBudget
                                ? 'bg-gradient-to-t from-[#DC2626]/70 to-[#DC2626]'
                                : 'bg-gradient-to-t from-[#FF6A1A]/55 to-[#FF6A1A]'
                            }`}
                          />
                        </div>
                      </div>

                      {/* Department Label & Utilization */}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[#171717]">
                          {dept.department}
                        </span>
                        <span
                          className={`text-[11.5px] font-semibold tabular-nums ${
                            isOverBudget ? 'text-[#DC2626]' : 'text-[#3A8D6B]'
                          }`}
                        >
                          <AnimatedNumber value={utilPct} decimals={1} suffix="%" />
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#777777] truncate">
                        Lead: {dept.lead}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Department Detail Footer */}
            {selectedDeptDetail && (
              <div className="mt-4 pt-3.5 border-t border-black/[0.05] flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
                <div className="text-[#555555]">
                  <strong className="text-[#171717]">{selectedDeptDetail.department} Department:</strong>{' '}
                  {selectedDeptDetail.note}
                </div>
                <div className="tabular-nums font-medium">
                  {selectedDeptDetail.actual > selectedDeptDetail.budget ? (
                    <span className="text-[#DC2626] font-semibold">
                      Over budget by{' '}
                      <AnimatedMoney
                        value={selectedDeptDetail.actual - selectedDeptDetail.budget}
                        currency={currency}
                        decimals={0}
                        hidden={hideNumbers}
                      />
                    </span>
                  ) : (
                    <span className="text-[#3A8D6B] font-semibold">
                      Remaining headroom:{' '}
                      <AnimatedMoney
                        value={selectedDeptDetail.budget - selectedDeptDetail.actual}
                        currency={currency}
                        decimals={0}
                        hidden={hideNumbers}
                      />
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Interactive Collections Breakdown by Day / Week / Term */}
          <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-[15.5px] font-semibold text-[#171717]">
                  Collections Breakdown by Day, Week & Term
                </h3>
                <p className="text-[12px] text-[#777777]">
                  Switch granularity to inspect tuition inflows and receipt counts
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#F4F4F4] rounded-full">
                {(['Day', 'Week', 'Term'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGranularity(g)}
                    className={`px-3.5 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                      granularity === g
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#666666] hover:text-[#171717]'
                    }`}
                  >
                    By {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {series.map((entry) => {
                const widthPct = Math.max(12, Math.round((entry.amount / maxSeriesAmt) * 100));
                return (
                  <div key={entry.label} className="p-3.5 rounded-2xl bg-[#F8F8F8] border border-black/[0.04]">
                    <div className="flex items-center justify-between text-[12px] text-[#666666]">
                      <span className="font-semibold text-[#171717]">{entry.label}</span>
                      <span className="tabular-nums">
                        {entry.receipts != null ? `${entry.receipts} receipts` : '—'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[18px] font-semibold text-[#171717] tabular-nums">
                      <AnimatedMoney value={entry.amount} currency={currency} decimals={0} hidden={hideNumbers} />
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-[#E8E8E8] overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-[#FF6A1A]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Payment Methods Mix + Arrears by Class */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <section className="lg:col-span-5 bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <div className="flex items-center gap-2.5 mb-4">
                <CreditCard className="w-4 h-4 text-[#FF6A1A]" />
                <h3 className="text-[15.5px] font-semibold text-[#171717]">
                  Payment Methods Mix
                </h3>
              </div>
              <div className="space-y-3.5">
                {(paymentMethods ?? [
                  { label: 'Bank Transfer / School Desk', sharePct: 54, total: 0 },
                  { label: 'Parent Portal Card', sharePct: 29, total: 0 },
                  { label: 'MTN / Telecel Mobile Money', sharePct: 12, total: 0 },
                  { label: 'Cash at Bursar Desk', sharePct: 5, total: 0 },
                ]).map((m, idx) => {
                  const colors = ['#191919', '#FF6A1A', '#3A8D6B', '#9CA3AF', '#6366F1', '#F59E0B'];
                  const pct = Math.round(m.sharePct);
                  const amt = m.total > 0 ? m.total : Math.round((feesCollected * pct) / 100);
                  return (
                    <div key={m.label}>
                      <div className="flex justify-between text-[12.5px] mb-1">
                        <span className="font-medium text-[#222222]">{m.label}</span>
                        <span className="tabular-nums text-[#555555]">
                          {pct}% ·{' '}
                          <AnimatedMoney value={amt} currency={currency} decimals={0} hidden={hideNumbers} />
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F2F2F2] overflow-hidden">
                        <div
                          style={{ width: `${pct}%`, backgroundColor: colors[idx % colors.length] }}
                          className="h-full rounded-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-7 bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <Landmark className="w-4 h-4 text-[#FF6A1A]" />
                  <h3 className="text-[15.5px] font-semibold text-[#171717]">
                    Arrears by Class
                  </h3>
                </div>
                <span className="text-[12px] font-semibold text-[#DC2626] tabular-nums">
                  Total: <AnimatedMoney value={arrears} currency={currency} decimals={0} hidden={hideNumbers} />
                </span>
              </div>
              <div className="space-y-3">
                {(arrearsByClass ?? classes.map((c) => ({ className: c.className, balance: c.arrearsAmount }))).map(
                  (row, idx) => {
                    const totalArrears = arrearsByClass
                      ? arrearsByClass.reduce((s, r) => s + r.balance, 0)
                      : arrears;
                    const pct = Math.min(
                      100,
                      Math.round((row.balance / Math.max(1, totalArrears)) * 100)
                    );
                    return (
                      <div key={`${row.className}-${idx}`} className="flex items-center gap-2.5 sm:gap-3">
                        <div className="w-28 sm:w-44 text-[12px] sm:text-[12.5px] font-medium text-[#171717] truncate">
                          {row.className}
                        </div>
                        <div className="flex-1 h-2 rounded-full bg-[#F3F3F3] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#DC2626]/80 transition-all duration-500"
                          />
                        </div>
                        <div className="w-20 sm:w-24 text-right text-[12px] sm:text-[12.5px] font-semibold tabular-nums text-[#171717] shrink-0">
                          <AnimatedMoney value={row.balance} currency={currency} decimals={0} hidden={hideNumbers} />
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </section>
          </div>

          {/* Discounts & Refunds Ledger & Sign-Off + Cashier Session Summaries */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <section className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/[0.03] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15.5px] font-semibold text-[#171717]">
                  Discounts & Refunds
                </h3>
                <div className="text-[12px] text-[#666666] tabular-nums">
                  Approved:{' '}
                  <strong className="text-[#171717]">
                    <AnimatedMoney value={totalDiscountsApproved} currency={currency} decimals={0} hidden={hideNumbers} />
                  </strong>{' '}
                  discounts ·{' '}
                  <strong className="text-[#171717]">
                    <AnimatedMoney value={totalRefundsApproved} currency={currency} decimals={0} hidden={hideNumbers} />
                  </strong>{' '}
                  refunds
                </div>
              </div>

              {financeApprovals.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11.5px] font-semibold text-[#C2410C]">
                    Pending Proprietor Sign-Off
                  </div>
                  {financeApprovals.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FF6A1A]/20 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-[13.5px] font-medium text-[#171717]">{item.title}</div>
                        <div className="text-[11.5px] text-[#777777]">
                          {item.category} · {item.requestedBy} ·{' '}
                          {item.amount !== null ? (
                            <AnimatedMoney value={item.amount} currency={currency} decimals={0} hidden={hideNumbers} />
                          ) : (
                            'Sign-off'
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApproveItem(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#191919] text-white text-[11.5px] font-medium cursor-pointer"
                        >
                          <Check className="w-3 h-3 text-[#FF6A1A]" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeclineItem(item)}
                          aria-label={`Decline ${item.title}`}
                          className="w-7 h-7 rounded-full bg-white border border-black/[0.06] hover:bg-[#FEE2E2] hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="divide-y divide-black/[0.05] text-[12.5px]">
                {discountRefunds.map((dr) => (
                  <div key={dr.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-[#171717]">{dr.studentOrFamily}</div>
                      <div className="text-[11.5px] text-[#777777]">
                        {dr.type} · {dr.reason} · {dr.date}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold tabular-nums text-[#171717]">
                        <AnimatedMoney value={dr.amount} currency={currency} decimals={0} hidden={hideNumbers} />
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          dr.status === 'Approved' ? 'text-[#3A8D6B]' : 'text-[#C2410C]'
                        }`}
                      >
                        {dr.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-6 bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <h3 className="text-[15.5px] font-semibold text-[#171717] mb-3.5">
                Cashier Session Summaries (Read-Only)
              </h3>
              <div className="space-y-3">
                {cashierSessions.map((cs) => (
                  <div
                    key={cs.id}
                    className={`p-3.5 rounded-2xl border ${
                      cs.status === 'Variance Flagged'
                        ? 'bg-[#FEF2F2]/70 border-[#DC2626]/20'
                        : 'bg-[#F8F8F8] border-black/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#171717]">
                          {cs.cashier} · {cs.desk}
                        </div>
                        <div className="text-[11.5px] text-[#777777]">{cs.shiftDate}</div>
                      </div>
                      <span
                        className={`text-[12px] font-semibold ${
                          cs.status === 'Balanced' ? 'text-[#3A8D6B]' : 'text-[#DC2626]'
                        }`}
                      >
                        {cs.status}
                        {cs.variance !== 0 && (
                          <>
                            {' '}(
                            <AnimatedMoney value={cs.variance} currency={currency} decimals={0} hidden={hideNumbers} />
                            )
                          </>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-black/[0.05] flex justify-between text-[12px] text-[#555555] tabular-nums">
                      <span>
                        Cash: <AnimatedMoney value={cs.collectedCash} currency={currency} decimals={0} hidden={hideNumbers} />
                      </span>
                      <span>
                        Digital: <AnimatedMoney value={cs.collectedDigital} currency={currency} decimals={0} hidden={hideNumbers} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* Spending, Budgets & Petty Cash */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Expense List + Purchase Approvals above threshold */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Purchase Approvals Above Threshold (GH₵2,500+) */}
            <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#FF6A1A]" />
                  <div>
                    <h3 className="text-[15.5px] font-semibold text-[#171717]">
                      Purchase & Payroll Approvals Above GH₵2,500 Threshold
                    </h3>
                    <p className="text-[12px] text-[#777777]">
                      Requires Proprietor MFA confirmation before bursar release
                    </p>
                  </div>
                </div>
              </div>

              {highValuePurchases.length === 0 ? (
                <p className="text-[13px] text-[#3A8D6B] font-medium py-2">
                  All above-threshold purchases and payroll batches have been signed off.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {highValuePurchases.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FF6A1A]/20 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#171717]">{item.title}</div>
                        <div className="text-[11.5px] text-[#666666]">
                          {item.category} · {item.requestedBy} · {item.impactSummary}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.amount !== null && (
                          <span className="text-[14px] font-semibold tabular-nums text-[#171717] mr-1">
                            <AnimatedMoney value={item.amount} currency={currency} decimals={0} hidden={hideNumbers} />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onApproveItem(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[11.5px] font-medium cursor-pointer"
                        >
                          <Lock className="w-3 h-3 text-[#FF6A1A]" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeclineItem(item)}
                          aria-label={`Decline ${item.title}`}
                          className="w-7 h-7 rounded-full bg-white border border-black/[0.08] hover:bg-[#FEE2E2] hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Expense List */}
            <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <Receipt className="w-4 h-4 text-[#FF6A1A]" />
                  <div>
                    <h3 className="text-[15.5px] font-semibold text-[#171717]">
                      School Expense Ledger
                    </h3>
                    <p className="text-[12px] text-[#777777]">
                      Read-only expenditure register across campus cost centers
                    </p>
                  </div>
                </div>

                <select
                  aria-label="Filter expenses by category"
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className="px-3 py-1.5 rounded-full bg-[#F5F5F5] border border-black/[0.05] text-[12px] font-medium text-[#171717] focus:outline-none focus:border-[#FF6A1A]"
                >
                  <option value="All">All Categories</option>
                  {Array.from(new Set(expenses.map((e) => e.category))).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-black/[0.05]">
                {filteredExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-[13.5px] font-medium text-[#171717]">{exp.title}</div>
                      <div className="text-[11.5px] text-[#777777]">
                        {exp.vendor} · {exp.category} · {exp.date}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-[12px] font-medium ${
                          exp.status === 'Pending Approval' ? 'text-[#C2410C]' : 'text-[#3A8D6B]'
                        }`}
                      >
                        {exp.status}
                      </span>
                      <span className="text-[13.5px] font-semibold tabular-nums text-[#171717]">
                        <AnimatedMoney value={exp.amount} currency={currency} decimals={0} hidden={hideNumbers} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Budget vs Actual + Petty Cash Card */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <section className="bg-white rounded-[24px] p-6 border border-black/[0.03]">
              <h3 className="text-[15.5px] font-semibold text-[#171717] mb-4">
                Budget vs Actual by Category
              </h3>
              <div className="space-y-3.5">
                {budgetLines.map((b) => {
                  const pct = Math.min(100, Math.round((b.spent / b.allocated) * 100));
                  return (
                    <div key={b.id}>
                      <div className="flex justify-between text-[12.5px] mb-1">
                        <span className="font-medium text-[#171717]">{b.category}</span>
                        <span className="tabular-nums text-[#555555]">
                          <AnimatedMoney value={b.spent} currency={currency} decimals={0} hidden={hideNumbers} /> /{' '}
                          <AnimatedMoney value={b.allocated} currency={currency} decimals={0} hidden={hideNumbers} /> ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F2F2F2] overflow-hidden">
                        <div
                          style={{ width: `${pct}%`, backgroundColor: b.color }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-[#161616] text-white rounded-[24px] p-6">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] text-white/70 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#FF6A1A]" />
                  Campus Petty Cash Balance
                </span>
                <span className="text-[12px] text-white/60 tabular-nums">Limit GH₵2,500</span>
              </div>
              <div className="mt-2.5 text-[30px] font-medium tabular-nums">
                <AnimatedMoney value={pettyCashBalance} currency={currency} decimals={2} hidden={hideNumbers} />
              </div>
              <p className="mt-1 text-[12px] text-white/65">
                Held by Main Bursar Desk · Last physical count verified yesterday
              </p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
