import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  MessageSquare,
  Printer,
  Receipt,
  RefreshCw,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { FinanceWorkspaceFeed } from '@edutrack/api-client';
import {
  financeCloseCashierSession,
  financeMarkPaymentFailed,
  financeOpenCashierSession,
  financeRecordPayment,
  financeReprintReceipt,
  financeRequestRefund,
  financeSendArrearsReminders,
  financeVerifyPayment,
  getSupabase,
  selfUpdateAccountProfile,
} from '@edutrack/api-client';
import type { FinanceMfaPrompt } from './FinanceShell';
import { ProfileBannerEditor } from '../../../components/ProfileBannerEditor';

function formatMoney(pesewas: number): string {
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const PaymentsAndCashierView: React.FC<{
  feed: FinanceWorkspaceFeed;
  searchQuery: string;
  onRequireMfa: (req: FinanceMfaPrompt) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, searchQuery, onRequireMfa, onRefresh, onToast }) => {
  const openSession = feed.cashierSessions.find((s) => s.isMine && s.status === 'open') ?? null;

  const [openingFloatGhs, setOpeningFloatGhs] = useState('0');
  const [studentId, setStudentId] = useState(feed.students[0]?.id ?? '');
  const [method, setMethod] = useState<'cash' | 'mobile_money' | 'bank' | 'card' | 'online'>(
    'cash',
  );

  useEffect(() => {
    if (!studentId && feed.students[0]?.id) {
      setStudentId(feed.students[0].id);
    }
  }, [feed.students, studentId]);
  const [amountGhs, setAmountGhs] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');

  const [countedCashGhs, setCountedCashGhs] = useState('');
  const [closeReason, setCloseReason] = useState('');
  const [refundTarget, setRefundTarget] = useState<{
    id: string;
    studentName: string;
    maxPesewas: number;
  } | null>(null);
  const [refundAmountGhs, setRefundAmountGhs] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return feed.payments.filter(
      (p) =>
        !q ||
        p.studentName.toLowerCase().includes(q) ||
        p.admissionNo.toLowerCase().includes(q) ||
        p.payerName.toLowerCase().includes(q) ||
        (p.receiptNo ?? '').toLowerCase().includes(q),
    );
  }, [feed.payments, searchQuery]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Cashier Desk &amp; Payments
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Open your cash drawer first, record incoming cash, MoMo, or bank payments, and verify
          pending payments to issue receipts.
        </p>
      </div>

      {/* Cashier Session Strip */}
      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
        {openSession ? (
          <>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                  Cashier Till Open
                </span>
                <span className="font-semibold text-neutral-950">{openSession.cashierName}</span>
              </div>
              <p className="text-neutral-500 mt-1">
                Opened {new Date(openSession.openedAt).toLocaleString()} · Opening Float:{' '}
                <strong>{formatMoney(openSession.openingFloatPesewas)}</strong>
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto">
              <input
                type="number"
                min={0}
                step="0.01"
                value={countedCashGhs}
                onChange={(e) => setCountedCashGhs(e.target.value)}
                placeholder="Counted cash (GH₵)"
                className="w-full sm:w-36 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <input
                type="text"
                value={closeReason}
                onChange={(e) => setCloseReason(e.target.value)}
                placeholder="Variance note (if any)..."
                className="w-full sm:w-48 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <button
                type="button"
                disabled={!countedCashGhs}
                onClick={async () => {
                  try {
                    const res = await financeCloseCashierSession({
                      schoolId: feed.school.id,
                      sessionId: openSession.id,
                      countedCashPesewas: Math.round((Number(countedCashGhs) || 0) * 100),
                      explanation: closeReason || undefined,
                    });
                    setCountedCashGhs('');
                    setCloseReason('');
                    await onRefresh();
                    onToast(`Closed session. Variance: ${formatMoney(res.variancePesewas)}`);
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Unable to close till', 'error');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                Close &amp; Reconcile Till
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="font-semibold text-sm text-neutral-950">No Open Cashier Session</div>
              <p className="text-neutral-500">
                Open a daily till before recording counter cash collections.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <input
                type="number"
                min={0}
                step="0.01"
                value={openingFloatGhs}
                onChange={(e) => setOpeningFloatGhs(e.target.value)}
                placeholder="Opening float (GH₵)"
                className="w-full sm:w-40 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await financeOpenCashierSession(
                      feed.school.id,
                      Math.round((Number(openingFloatGhs) || 0) * 100),
                    );
                    await onRefresh();
                    onToast('Opened cashier session.');
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Failed to open session', 'error');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer"
              >
                Open Cashier Session
              </button>
            </div>
          </>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <CreditCard className="w-4 h-4" /> Record Payment
          </h2>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          >
            <option value="">Select Student…</option>
            {feed.students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.admissionNo}) — Bal {formatMoney(s.balancePesewas)}
              </option>
            ))}
          </select>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as typeof method)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          >
            <option value="cash">Cash Counter</option>
            <option value="mobile_money">Mobile Money (MoMo)</option>
            <option value="bank">Bank Deposit / Transfer</option>
            <option value="card">Card POS</option>
            <option value="online">Online Checkout</option>
          </select>
          <input
            type="number"
            min={0}
            step="0.01"
            value={amountGhs}
            onChange={(e) => setAmountGhs(e.target.value)}
            placeholder="Amount Paid (GH₵)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          />
          <input
            type="text"
            value={payerName}
            onChange={(e) => setPayerName(e.target.value)}
            placeholder="Payer Full Name"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          />
          <input
            type="text"
            value={payerPhone}
            onChange={(e) => setPayerPhone(e.target.value)}
            placeholder="Payer Phone (024…)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          />
          <button
            type="button"
            disabled={!studentId || !amountGhs || Number(amountGhs) <= 0}
            onClick={async () => {
              try {
                await financeRecordPayment({
                  schoolId: feed.school.id,
                  studentId,
                  amountPesewas: Math.round((Number(amountGhs) || 0) * 100),
                  method,
                  payerName: payerName || undefined,
                  payerPhone: payerPhone || undefined,
                  idempotencyKey: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                  cashierSessionId: method === 'cash' ? openSession?.id : undefined,
                });
                setAmountGhs('');
                setPayerName('');
                setPayerPhone('');
                await onRefresh();
                onToast('Payment recorded as Pending Verification.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to record payment', 'error');
              }
            }}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            Record Payment (Pending Verification)
          </button>
        </section>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
          <h2 className="text-base font-semibold text-neutral-950">
            Payments Ledger ({filteredPayments.length})
          </h2>
          {filteredPayments.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">No payments recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {filteredPayments.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-neutral-950">{p.studentName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-semibold uppercase">
                        {p.method.replace('_', ' ')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold capitalize ${
                          p.status === 'verified'
                            ? 'bg-slate-900 text-white'
                            : p.status === 'failed' || p.status === 'reversed'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="text-neutral-500 mt-0.5">
                      {p.admissionNo} · {p.payerName || 'No payer name'} ·{' '}
                      {new Date(p.createdAt).toLocaleString()}
                      {p.receiptNo ? ` · Receipt: ${p.receiptNo}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-neutral-950 tabular-nums">
                      {formatMoney(p.amountPesewas)}
                    </span>
                    {p.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onRequireMfa({
                              title: `Verify Payment (${formatMoney(p.amountPesewas)})`,
                              permissionKey: 'payments.verify',
                              detail: `Verifying allocates money oldest-first to ${p.studentName}'s open bills and generates an official receipt.`,
                              onVerified: async () => {
                                await financeVerifyPayment(p.id);
                                await onRefresh();
                                onToast('Payment verified & receipt generated.');
                              },
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Verify (MFA)
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await financeMarkPaymentFailed(
                                feed.school.id,
                                p.id,
                                'Marked failed by cashier',
                              );
                              await onRefresh();
                              onToast('Payment marked failed.');
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'Unable to mark failed',
                                'error',
                              );
                            }
                          }}
                          className="px-3 py-1.5 rounded-full bg-white text-rose-600 font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3 h-3" /> Fail
                        </button>
                      </>
                    )}
                    {p.status === 'verified' && (
                      <button
                        type="button"
                        onClick={() =>
                          setRefundTarget({
                            id: p.id,
                            studentName: p.studentName,
                            maxPesewas: p.amountPesewas,
                          })
                        }
                        className="px-3 py-1.5 rounded-full bg-white text-neutral-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Refund
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {refundTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setRefundTarget(null)}
        >
          <div
            role="dialog"
            aria-label="Request Payment Refund"
            className="portal-modal-enter w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-neutral-950">
                Request Refund · {refundTarget.studentName}
              </h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-neutral-500">
              Refunds are reversing ledger entries approved by the Director (max{' '}
              {formatMoney(refundTarget.maxPesewas)}).
            </p>
            <input
              type="number"
              min={0}
              step="0.01"
              value={refundAmountGhs}
              onChange={(e) => setRefundAmountGhs(e.target.value)}
              placeholder="Refund Amount (GH₵)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <textarea
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Refund reason..."
              className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <button
              type="button"
              disabled={!refundAmountGhs || !refundReason.trim()}
              onClick={async () => {
                try {
                  await financeRequestRefund({
                    schoolId: feed.school.id,
                    paymentId: refundTarget.id,
                    amountPesewas: Math.round((Number(refundAmountGhs) || 0) * 100),
                    reason: refundReason,
                  });
                  setRefundTarget(null);
                  setRefundAmountGhs('');
                  setRefundReason('');
                  await onRefresh();
                  onToast('Refund request sent to Director.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Refund request failed', 'error');
                }
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Submit Refund Request
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const ReceiptsRegisterView: React.FC<{
  feed: FinanceWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const receipts = feed.payments.filter((p) => p.status === 'verified' && p.receiptId);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Official Receipts
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Every verified payment receives a numbered receipt automatically. Reprinting a receipt
          marks it clearly as a Duplicate.
        </p>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
        {receipts.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-500">
            No verified receipts issued yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {receipts.map((r) => (
              <div
                key={r.receiptId}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-neutral-700" />
                    <span className="font-mono font-bold text-neutral-950">{r.receiptNo}</span>
                    {r.isDuplicateReceipt && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                        DUPLICATE (#{r.reprintCount})
                      </span>
                    )}
                  </div>
                  <div className="text-neutral-500 mt-0.5">
                    {r.studentName} ({r.admissionNo}) · {formatMoney(r.amountPesewas)} ·{' '}
                    {r.method.toUpperCase()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await financeReprintReceipt(feed.school.id, r.receiptId!);
                      await onRefresh();
                      onToast(`Receipt ${res.receiptNo} marked Duplicate (#${res.reprintCount}).`);
                      window.print();
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Reprint failed', 'error');
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3 h-3" /> Reprint Receipt
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const AdjustmentsAndRefundsView: React.FC<{ feed: FinanceWorkspaceFeed }> = ({ feed }) => (
  <div className="space-y-4">
    <div>
      <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
        Discounts, Waivers &amp; Refunds
      </h1>
      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
        Track discounts and refund requests sent to the School Director before they change any
        student balance.
      </p>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
        <h2 className="text-base font-semibold text-neutral-950">
          Bill Adjustments ({feed.adjustments.length})
        </h2>
        {feed.adjustments.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">No adjustments requested.</p>
        ) : (
          <div className="space-y-2">
            {feed.adjustments.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-neutral-950">
                    {a.studentName} · {a.billNo} ({a.kind.toUpperCase()})
                  </div>
                  <div className="text-neutral-500">{a.reason}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">{formatMoney(a.amountPesewas)}</div>
                  <span className="capitalize text-neutral-600">{a.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
        <h2 className="text-base font-semibold text-neutral-950">
          Payment Refunds ({feed.refunds.length})
        </h2>
        {feed.refunds.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">No refunds requested.</p>
        ) : (
          <div className="space-y-2">
            {feed.refunds.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-neutral-950">{r.studentName}</div>
                  <div className="text-neutral-500">{r.reason}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">{formatMoney(r.amountPesewas)}</div>
                  <span className="capitalize text-neutral-600">{r.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  </div>
);

export const ReconciliationView: React.FC<{ feed: FinanceWorkspaceFeed }> = ({ feed }) => (
  <div className="space-y-4">
    <div>
      <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
        Daily Cash Check
      </h1>
      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
        Compare the physical cash counted at closing against what your verified receipts show was
        collected.
      </p>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
        <h2 className="text-base font-semibold text-neutral-950">
          Daily Reconciliations ({feed.reconciliations.length})
        </h2>
        {feed.reconciliations.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">
            No closed reconciliations recorded yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {feed.reconciliations.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1"
              >
                <div className="flex justify-between font-semibold text-neutral-950">
                  <span>Date: {r.businessDate}</span>
                  <span className="capitalize">{r.status.replace('_', ' ')}</span>
                </div>
                <div className="text-neutral-600">
                  Expected: {formatMoney(r.expectedPesewas)} · Counted:{' '}
                  {formatMoney(r.countedPesewas)} · Variance:{' '}
                  <strong>{formatMoney(r.variancePesewas)}</strong>
                </div>
                {r.explanation && <div className="text-neutral-500">Note: {r.explanation}</div>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
        <h2 className="text-base font-semibold text-neutral-950">
          Cashier Sessions History ({feed.cashierSessions.length})
        </h2>
        {feed.cashierSessions.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">
            No cashier sessions logged yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {feed.cashierSessions.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex justify-between"
              >
                <div>
                  <div className="font-semibold text-neutral-950">{s.cashierName}</div>
                  <div className="text-neutral-500">
                    Float {formatMoney(s.openingFloatPesewas)} ·{' '}
                    {new Date(s.openedAt).toLocaleString()}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold capitalize h-fit">
                  {s.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  </div>
);

export const RemindersView: React.FC<{
  feed: FinanceWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [minBalanceGhs, setMinBalanceGhs] = useState('1');
  const [classId, setClassId] = useState('');
  const [message, setMessage] = useState('');

  const matchingCount = feed.students.filter(
    (s) =>
      s.balancePesewas >= Math.round((Number(minBalanceGhs) || 1) * 100) &&
      (!classId || s.classId === classId),
  ).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Payment Reminders (SMS)
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Send automatic fee-balance text reminders to parents whose children still have unpaid
          fees.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3 text-xs">
          <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4" /> Send Arrears Broadcast
          </h2>
          <input
            type="number"
            min={1}
            value={minBalanceGhs}
            onChange={(e) => setMinBalanceGhs(e.target.value)}
            placeholder="Minimum balance (GH₵)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          />
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          >
            <option value="">All Classes</option>
            {feed.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Optional custom template (leave blank for automated student-balance SMS)..."
            className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
          />
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between">
            <span>Matching students with arrears:</span>
            <strong>
              {matchingCount} (est. GH₵ {(matchingCount * 0.15).toFixed(2)})
            </strong>
          </div>
          <button
            type="button"
            disabled={matchingCount === 0}
            onClick={async () => {
              try {
                const res = await financeSendArrearsReminders({
                  schoolId: feed.school.id,
                  minBalancePesewas: Math.round((Number(minBalanceGhs) || 1) * 100),
                  classId: classId || undefined,
                  message: message || undefined,
                });
                setMessage('');
                await onRefresh();
                onToast(
                  `Queued ${res.sentCount} SMS reminders (${formatMoney(res.costEstimatePesewas)}).`,
                );
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to send reminders', 'error');
              }
            }}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            Queue Arrears Reminders
          </button>
        </section>

        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
          <h2 className="text-base font-semibold text-neutral-950">
            Reminder Dispatch History ({feed.reminderRuns.length})
          </h2>
          {feed.reminderRuns.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">No reminder runs sent yet.</p>
          ) : (
            <div className="space-y-2">
              {feed.reminderRuns.map((rr) => (
                <div
                  key={rr.id}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-neutral-950">{rr.kind.toUpperCase()}</div>
                    <div className="text-neutral-500">
                      {new Date(rr.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">{rr.sentCount} queued</div>
                    <div className="text-neutral-500">{formatMoney(rr.costEstimatePesewas)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export const FinanceReportsAuditView: React.FC<{
  feed: FinanceWorkspaceFeed;
  onExportCsv: () => void;
}> = ({ feed, onExportCsv }) => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Reports &amp; Activity Log
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Download fee collection spreadsheets and inspect a complete record of every money action
          at this school.
        </p>
      </div>
      <button
        type="button"
        onClick={onExportCsv}
        className="px-4 py-2 bg-slate-900 hover:bg-slate-950 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Upload className="w-3.5 h-3.5" /> Export Collections CSV
      </button>
    </div>

    <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
      <h2 className="text-base font-semibold text-neutral-950">
        Finance Audit Trail ({feed.auditLogs.length})
      </h2>
      {feed.auditLogs.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-500">
          No finance audit events recorded yet.
        </p>
      ) : (
        <div className="space-y-2">
          {feed.auditLogs.map((a) => (
            <div
              key={a.id}
              className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex justify-between text-xs"
            >
              <div>
                <span className="font-semibold text-neutral-950">{a.action}</span>{' '}
                <span className="text-neutral-500">
                  on {a.tableName} · {a.actorName}
                </span>
              </div>
              <span className="text-neutral-400">{new Date(a.at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  </div>
);

export const FinanceAccountView: React.FC<{
  feed: FinanceWorkspaceFeed;
  heldRoles?: Array<{ key: string; name: string }>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  onGlobalSignOut?: () => Promise<void>;
}> = ({ feed, heldRoles = [], onRefresh, onToast, onGlobalSignOut }) => {
  const [fullName, setFullName] = useState(feed.profile.fullName);
  const [phone, setPhone] = useState(feed.profile.phone);
  const [savingProfile, setSavingProfile] = useState(false);

  const [factors, setFactors] = useState<
    Array<{ id: string; friendlyName: string; status: string }>
  >([]);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrSvg: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    setFullName(feed.profile.fullName);
    setPhone(feed.profile.phone);
  }, [feed.profile.fullName, feed.profile.phone]);

  useEffect(() => {
    void getSupabase()
      .auth.mfa.listFactors()
      .then(({ data }) => {
        if (!data) return;
        setFactors(
          (data.totp ?? []).map((f) => ({
            id: f.id,
            friendlyName: f.friendly_name ?? 'Authenticator App',
            status: f.status,
          })),
        );
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await selfUpdateAccountProfile({
        schoolId: feed.school.id,
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
      });
      await onRefresh();
      onToast('Account profile updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const supabase = getSupabase();
      const factorId = enrollData?.factorId ?? factors[0]?.id;
      if (!factorId) throw new Error('Enroll MFA first.');
      const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !ch) throw chErr ?? new Error('Challenge failed');
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.id,
        code: totpCode.trim(),
      });
      if (vErr) throw vErr;
      await supabase.auth.refreshSession();
      const { data: refreshedFactors } = await supabase.auth.mfa.listFactors();
      if (refreshedFactors) {
        setFactors(
          (refreshedFactors.totp ?? []).map((f) => ({
            id: f.id,
            friendlyName: f.friendly_name ?? 'Authenticator App',
            status: f.status,
          })),
        );
      }
      setEnrollData(null);
      setTotpCode('');
      await onRefresh();
      onToast('MFA verified & session elevated to AAL2.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'MFA verification failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
            My Account
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Update your profile picture, cover banner, contact details, password, and two-factor
            authentication.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold">
            Session: {feed.profile.aal.toUpperCase()}
          </span>
          {onGlobalSignOut && (
            <button
              type="button"
              onClick={() => void onGlobalSignOut()}
              className="px-3.5 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
            >
              Sign Out All Devices
            </button>
          )}
        </div>
      </div>

      <ProfileBannerEditor
        schoolId={feed.school.id}
        fullName={feed.profile.fullName}
        email={feed.profile.email}
        schoolName={feed.school.name}
        roleLabel={
          heldRoles.length > 0 ? heldRoles.map((r) => r.name).join(', ') : 'Accountant / Bursar'
        }
        avatarUrl={feed.profile.avatarUrl}
        bannerUrl={feed.profile.bannerUrl}
        accentButtonClass="bg-slate-900 hover:bg-slate-950"
        onRefresh={onRefresh}
        onToast={onToast}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-5 text-xs">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">
                Account &amp; Role Information
              </h2>
              <p className="text-slate-500 mt-0.5">
                Summary of your permissions and profile status at {feed.school.name}.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Assigned Roles</div>
                <div className="font-semibold text-slate-950 mt-0.5 truncate">
                  {heldRoles.length > 0
                    ? heldRoles.map((r) => r.name).join(', ')
                    : 'Accountant / Cashier'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">MFA Enrollment</div>
                <div className="font-semibold text-slate-950 mt-0.5">
                  {feed.profile.mfaEnabled ? 'Enabled' : 'Not set up yet'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 sm:col-span-2">
                <div className="text-[11px] text-slate-500">Membership ID</div>
                <div className="font-mono text-[11px] text-slate-700 mt-0.5 truncate">
                  {feed.profile.membershipId ?? '—'}
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="pt-4 border-t border-slate-100 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-950">Edit Account Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-600 font-medium">Full Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 font-medium">Contact Phone (E.164 / Ghana)</span>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+233240000000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-slate-900"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingProfile || fullName.trim().length < 2}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              {savingProfile ? 'Saving…' : 'Save Account Details'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-5 text-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-950 inline-flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-700" /> Two-Factor Authentication (MFA)
              </h2>
              <span className="px-2.5 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">
                {feed.profile.aal.toUpperCase()}
              </span>
            </div>
            <p className="text-slate-500">
              Second-factor verification protects payment approvals, refunds, and sensitive treasury
              exports.
            </p>
            {factors.length === 0 && !enrollData && (
              <button
                type="button"
                onClick={async () => {
                  const { data, error } = await getSupabase().auth.mfa.enroll({
                    factorType: 'totp',
                    friendlyName: 'Finance Authenticator',
                  });
                  if (error || !data) onToast(error?.message ?? 'Failed to enroll MFA', 'error');
                  else
                    setEnrollData({
                      factorId: data.id,
                      qrSvg: data.totp.qr_code,
                      secret: data.totp.secret,
                    });
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer"
              >
                Enroll TOTP Authenticator
              </button>
            )}
            {enrollData && (
              <form
                onSubmit={(e) => void handleVerifyMfa(e)}
                className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  {enrollData.qrSvg && (
                    <img
                      src={enrollData.qrSvg}
                      alt="Authenticator QR code"
                      className="w-24 h-24 rounded-xl bg-white p-1 border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-slate-950">Scan QR or Copy Secret</div>
                    <div className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 break-all">
                      {enrollData.secret}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer"
                  >
                    Activate MFA
                  </button>
                </div>
              </form>
            )}
            {factors.length > 0 && !enrollData && feed.profile.aal !== 'aal2' && (
              <form
                onSubmit={(e) => void handleVerifyMfa(e)}
                className="space-y-2 p-3 rounded-xl bg-amber-50 border border-amber-200"
              >
                <div className="font-semibold text-amber-950">
                  Verify Authenticator Session (AAL2)
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit TOTP"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-amber-200 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer"
                  >
                    Verify Code
                  </button>
                </div>
              </form>
            )}
            {factors.map((f) => (
              <div
                key={f.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center"
              >
                <span className="font-medium text-slate-900">
                  {f.friendlyName} ({f.status})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await getSupabase().auth.mfa.unenroll({ factorId: f.id });
                    setFactors((prev) => prev.filter((x) => x.id !== f.id));
                    onToast('Removed MFA factor.');
                  }}
                  className="text-rose-600 inline-flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-semibold text-slate-950 inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-700" /> Password Security
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (12+ chars)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-slate-900"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden focus:bg-white focus:border-slate-900"
              />
            </div>
            {confirmPassword && newPassword !== confirmPassword && (
              <p className="text-rose-600">Passwords do not match.</p>
            )}
            <button
              type="button"
              disabled={newPassword.length < 12 || newPassword !== confirmPassword}
              onClick={async () => {
                const { error } = await getSupabase().auth.updateUser({ password: newPassword });
                if (error) onToast(error.message, 'error');
                else {
                  setNewPassword('');
                  setConfirmPassword('');
                  onToast('Password updated.');
                }
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Update Password
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
