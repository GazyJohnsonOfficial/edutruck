import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  CreditCard,
  Download,
  FileSpreadsheet,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { FinanceWorkspaceFeed } from '@edutrack/api-client';
import type { FinanceNavTab } from './FinanceShell';

function formatMoney(pesewas: number): string {
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const FinanceDashboard: React.FC<{
  feed: FinanceWorkspaceFeed;
  onNavigate: (tab: FinanceNavTab) => void;
  onExportCsv: () => void;
}> = ({ feed, onNavigate, onExportCsv }) => {
  const [timeScope, setTimeScope] = useState<'today' | 'week' | 'term'>('term');

  const firstName = feed.profile.fullName.trim().split(/\s+/)[0] || 'Accountant';
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    const sal = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return `${sal}, ${firstName}`;
  }, [firstName]);

  const totals = useMemo(() => {
    const now = Date.now();
    const cutoff =
      timeScope === 'today'
        ? now - 24 * 60 * 60 * 1000
        : timeScope === 'week'
          ? now - 7 * 24 * 60 * 60 * 1000
          : 0;

    const totalBilled = feed.students.reduce((s, st) => s + st.billedPesewas, 0);
    const totalOutstanding = feed.students.reduce((s, st) => s + st.balancePesewas, 0);
    const studentsWithArrears = feed.students.filter((st) => st.balancePesewas > 0).length;

    const scopedVerified = feed.payments.filter(
      (p) =>
        p.status === 'verified' &&
        (!cutoff || new Date(p.verifiedAt ?? p.createdAt).getTime() >= cutoff),
    );
    const verifiedCollected = scopedVerified.reduce((s, p) => s + p.amountPesewas, 0);
    const totalVerifiedTerm = feed.students.reduce((s, st) => s + st.paidPesewas, 0);
    const collectionRate =
      totalBilled > 0 ? Math.min(100, Math.round((totalVerifiedTerm / totalBilled) * 100)) : 0;

    const pendingPayments = feed.payments.filter((p) => p.status === 'pending').length;
    const openSessions = feed.cashierSessions.filter((s) => s.status === 'open').length;
    const pendingApprovals =
      feed.adjustments.filter((a) => a.status === 'pending').length +
      feed.refunds.filter((r) => r.status === 'pending').length;
    const receiptsIssued = feed.payments.filter(
      (p) => p.status === 'verified' && p.receiptNo,
    ).length;

    return {
      totalBilled,
      totalOutstanding,
      studentsWithArrears,
      verifiedCollected,
      collectionRate,
      pendingPayments,
      openSessions,
      pendingApprovals,
      receiptsIssued,
    };
  }, [feed, timeScope]);

  const maxDaily = useMemo(
    () => Math.max(1, ...feed.dailyChart.map((d) => d.collectedPesewas)),
    [feed.dailyChart],
  );
  const recentPayments = feed.payments.slice(0, 6);
  const activeSession = feed.cashierSessions.find((s) => s.isMine && s.status === 'open') ?? null;

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 sm:px-5 py-3.5">
        <div className="min-w-0">
          <p className="text-[11.5px] font-semibold text-amber-700 uppercase tracking-wide">
            {feed.school.name} · {feed.school.currentTerm || 'Active Term'}
          </p>
          <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em] leading-tight">
            {greeting}
          </h1>
          <p className="text-[12.5px] text-slate-500 mt-0.5">
            {totals.pendingPayments} pending verification · {totals.openSessions} open cashier
            till(s) · {feed.feeStructures.length} fee structure(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-100 border border-slate-200 p-0.5 text-[12px] font-medium">
            {(['today', 'week', 'term'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setTimeScope(scope)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  timeScope === scope
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {scope === 'today' ? '24h' : scope === 'week' ? '7 Days' : 'Term'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[12px] font-semibold text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-700" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white text-[12px] font-semibold cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-amber-400" />
            <span>Cashier Desk</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-500">Term Collection Rate</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {totals.collectionRate}%
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-slate-900 transition-all"
                style={{
                  width: `${Math.max(totals.collectionRate, totals.totalBilled > 0 ? 4 : 0)}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {feed.bills.length} bill(s) across {feed.students.length} student(s)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="text-left bg-white hover:border-slate-400 rounded-2xl border border-slate-200 p-4 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-500">Verified Collected</span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {formatMoney(totals.verifiedCollected)}
          </div>
          <p className="text-[11px] text-slate-500">
            of {formatMoney(totals.totalBilled)} billed · {totals.receiptsIssued} receipt(s)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bills')}
          className="text-left bg-white hover:border-rose-300 rounded-2xl border border-slate-200 p-4 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-500">Outstanding Arrears</span>
            <span className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {formatMoney(totals.totalOutstanding)}
          </div>
          <p className="text-[11px] text-slate-500">
            {totals.studentsWithArrears} student(s) carrying balance
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('receipts')}
          className="text-left bg-white hover:border-amber-400 rounded-2xl border border-slate-200 p-4 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-500">
              Verification &amp; Requests
            </span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 flex items-center justify-center">
              <Receipt className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="text-[24px] font-bold text-slate-950 tracking-tight tabular-nums leading-none">
            {totals.pendingPayments}
          </div>
          <p className="text-[11px] text-slate-500">
            pending payment(s) · {totals.pendingApprovals} adjustment/refund(s)
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-7 xl:col-span-8 flex flex-col gap-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-slate-950">
                  Daily Verified Settlement Trend
                </h2>
                <p className="text-xs text-slate-500">
                  Verified fee deposits across recent banking days
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-slate-900 hover:text-amber-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Reports</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {feed.dailyChart.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center">
                <p className="text-xs font-medium text-slate-700">No verified deposits yet</p>
                <p className="text-[11.5px] text-slate-500 mt-1">
                  Once counter cash, MoMo, or bank payments are verified, daily settlement totals
                  plot here.
                </p>
              </div>
            ) : (
              <div className="h-44 flex items-end gap-2.5 pt-3">
                {feed.dailyChart.map((bar) => {
                  const pct = Math.max(8, Math.round((bar.collectedPesewas / maxDaily) * 100));
                  return (
                    <div
                      key={bar.label}
                      className="flex-1 flex flex-col items-center gap-1.5 min-w-0"
                    >
                      <span className="text-[10px] font-semibold text-slate-700 tabular-nums truncate max-w-full">
                        {formatMoney(bar.collectedPesewas)}
                      </span>
                      <div className="w-full max-w-[38px] bg-slate-100 rounded-lg h-28 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-slate-900 rounded-t-lg transition-all"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] text-slate-500 truncate">{bar.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="flex-1 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-slate-950">
                Recent Payment &amp; Receipt Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="text-xs font-semibold text-slate-900 hover:text-amber-700 cursor-pointer"
              >
                View All ({feed.payments.length})
              </button>
            </div>
            {recentPayments.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                Clean ledger — no student payment entries posted yet. Use{' '}
                <strong>Cashier Desk</strong> to record a payment or configure fee items under{' '}
                <strong>Fee Setup</strong>.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="pb-2 pr-3 font-medium">Student</th>
                      <th className="pb-2 px-3 font-medium">Channel</th>
                      <th className="pb-2 px-3 font-medium">Receipt</th>
                      <th className="pb-2 px-3 font-medium">Status</th>
                      <th className="pb-2 pl-3 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 font-medium text-slate-950 whitespace-nowrap">
                          {p.studentName}
                        </td>
                        <td className="py-2 px-3 uppercase text-slate-600 whitespace-nowrap">
                          {p.method.replace('_', ' ')}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {p.receiptNo ?? '—'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-semibold capitalize ${
                              p.status === 'verified'
                                ? 'bg-slate-900 text-white'
                                : p.status === 'failed'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-2 pl-3 text-right font-semibold text-slate-950 tabular-nums whitespace-nowrap">
                          {formatMoney(p.amountPesewas)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="md:col-span-5 xl:col-span-4 flex flex-col gap-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2.5">
            <h2 className="text-[14.5px] font-semibold text-slate-950">Cashier Till Status</h2>
            {activeSession ? (
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                <div className="font-semibold text-amber-950">Active Session Open</div>
                <div className="text-amber-900">
                  Float: <strong>{formatMoney(activeSession.openingFloatPesewas)}</strong> · Started{' '}
                  {new Date(activeSession.openedAt).toLocaleTimeString()}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                No till open right now. Open a cashier session before accepting counter cash.
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white text-xs font-semibold cursor-pointer"
            >
              {activeSession ? 'Manage Open Till' : 'Open Cashier Session'}
            </button>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2.5">
            <h2 className="text-[14.5px] font-semibold text-slate-950">Payment Mix</h2>
            {feed.methodMix.length === 0 ? (
              <p className="text-xs text-slate-500">No verified payments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {feed.methodMix.map((m) => (
                  <div key={m.method} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="uppercase font-medium text-slate-700">
                        {m.method.replace('_', ' ')}
                      </span>
                      <span className="font-semibold text-slate-950 tabular-nums">
                        {formatMoney(m.totalPesewas)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-amber-600" style={{ width: '100%' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex-1 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
            <h2 className="text-[14.5px] font-semibold text-slate-950">Quick Bursar Actions</h2>
            <button
              type="button"
              onClick={() => onNavigate('structures')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>Configure Fee Setup &amp; Bills</span>
              <FileSpreadsheet className="w-4 h-4 text-amber-700" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reconciliation')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>Daily Cash Reconciliation</span>
              <Calculator className="w-4 h-4 text-amber-700" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900 transition-colors cursor-pointer"
            >
              <span>Queue Arrears SMS Reminders</span>
              <ArrowUpRight className="w-4 h-4 text-amber-700" />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
