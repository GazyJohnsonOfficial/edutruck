import React, { useMemo, useState } from 'react';
import type { ParentBill, ParentChild, ParentFeed, ParentPayment } from '../types/parent';
import { parentRpc } from '../lib/parent-api';
import { formatMoney } from '../lib/offline-cache';
import { ShareIcon } from '../components/Icons';

export const FeesTab: React.FC<{
  feed: ParentFeed;
  activeChildren: ParentChild[];
  initialSubTab?: 'bills' | 'pay' | 'receipts' | 'statement';
  hideAmounts: boolean;
  onRefresh: () => Promise<void>;
  onMessageAccountant: (subject: string, studentId?: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({
  feed,
  activeChildren,
  initialSubTab = 'bills',
  hideAmounts,
  onRefresh,
  onMessageAccountant,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'bills' | 'pay' | 'receipts' | 'statement'>(initialSubTab);
  const [selectedBill, setSelectedBill] = useState<ParentBill | null>(null);
  const [openReceipt, setOpenReceipt] = useState<ParentPayment | null>(null);

  // Payment flow
  const [payStudentId, setPayStudentId] = useState(
    activeChildren[0]?.id ?? feed.children[0]?.id ?? '',
  );
  const [payAmountGhs, setPayAmountGhs] = useState('');
  const [payMethod, setPayMethod] = useState<'mobile_money' | 'card'>('mobile_money');
  const [payNetwork, setPayNetwork] = useState('MTN MoMo');
  const [payPhone, setPayPhone] = useState(feed.profile.phone || '+233');
  const [idemKey, setIdemKey] = useState(
    () => `pm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const [paying, setPaying] = useState(false);
  const [payResult, setPayResult] = useState<{
    paymentId: string;
    status: string;
    providerRef: string;
    duplicateBlocked?: boolean;
  } | null>(null);

  // Receipt verification lookup
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyRes, setVerifyRes] = useState<{
    valid: boolean;
    receiptNo?: string;
    amountPesewas?: number;
    studentName?: string;
  } | null>(null);

  const childIds = useMemo(() => new Set(activeChildren.map((c) => c.id)), [activeChildren]);
  const scopedBills = feed.bills.filter((b) => childIds.has(b.studentId));
  const scopedPayments = feed.payments.filter((p) => childIds.has(p.studentId));
  const scopedReceipts = scopedPayments.filter((p) => p.status === 'verified' && p.receiptNo);

  const totalBilled = activeChildren.reduce((s, c) => s + c.billedPesewas, 0);
  const totalPaid = activeChildren.reduce((s, c) => s + c.paidPesewas, 0);
  const totalDue = Math.max(0, totalBilled - totalPaid);

  const startPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetChild = activeChildren.find((c) => c.id === payStudentId) ?? activeChildren[0];
    if (!targetChild) return;
    const pesewas = Math.round((Number(payAmountGhs) || 0) * 100);
    if (pesewas <= 0) {
      onToast('Enter a valid amount in Ghana cedis.', 'error');
      return;
    }
    setPaying(true);
    try {
      const res = await parentRpc<{
        paymentId: string;
        status: string;
        providerRef: string;
        duplicateBlocked: boolean;
      }>('parent_initiate_payment', {
        p_school: targetChild.schoolId,
        p_student_id: targetChild.id,
        p_amount_pesewas: pesewas,
        p_method: payMethod,
        p_network: payMethod === 'mobile_money' ? payNetwork : 'Card / Paystack',
        p_payer_phone: payPhone,
        p_idempotency_key: idemKey,
      });
      setPayResult(res);
      await onRefresh();
      onToast(
        res.duplicateBlocked
          ? `Payment already pending (${res.providerRef}).`
          : `Payment started (${res.providerRef}). Pending school/MoMo confirmation.`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to start payment', 'error');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-4 gap-1 bg-slate-200/70 p-1 rounded-2xl text-[11px] font-medium no-print">
        {[
          { id: 'bills', label: 'Bills' },
          { id: 'pay', label: 'Pay Now' },
          { id: 'receipts', label: 'Receipts' },
          { id: 'statement', label: 'Statement' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`py-2 rounded-xl cursor-pointer transition-colors ${
              subTab === t.id ? 'bg-white text-slate-950 font-bold shadow-2xs' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Summary Banner */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 grid grid-cols-3 gap-2 text-center text-xs">
        <div>
          <div className="text-[10.5px] text-slate-500">Billed</div>
          <div className="font-bold text-slate-950">{formatMoney(totalBilled, hideAmounts)}</div>
        </div>
        <div>
          <div className="text-[10.5px] text-slate-500">Verified Paid</div>
          <div className="font-bold text-emerald-700">{formatMoney(totalPaid, hideAmounts)}</div>
        </div>
        <div>
          <div className="text-[10.5px] text-slate-500">Balance Due</div>
          <div className="font-bold text-slate-950">{formatMoney(totalDue, hideAmounts)}</div>
        </div>
      </div>

      {subTab === 'bills' && (
        <div className="space-y-3 text-xs">
          {scopedBills.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-1">
              <div className="font-bold text-slate-950">No Term Bills Issued Yet</div>
              <p className="text-slate-500">
                Bills issued by the school Bursar appear here automatically.
              </p>
            </div>
          ) : (
            scopedBills.map((b) => (
              <section
                key={b.id}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5"
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-950">{b.billNo}</div>
                    <div className="text-slate-500">
                      {b.studentName} · {b.termName}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-950">
                      {formatMoney(Math.max(0, b.rawTotalPesewas - b.discountPesewas), hideAmounts)}
                    </div>
                    {b.discountPesewas > 0 && (
                      <div className="text-[10.5px] text-emerald-700">
                        -{formatMoney(b.discountPesewas, hideAmounts)} discount
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedBill(b)}
                    className="flex-1 py-2 rounded-xl bg-slate-100 font-semibold text-slate-900 cursor-pointer"
                  >
                    Bill Items ({b.lines.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onMessageAccountant(`Question about Bill ${b.billNo}`, b.studentId)
                    }
                    className="flex-1 py-2 rounded-xl bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    Ask Accountant
                  </button>
                </div>
              </section>
            ))
          )}

          {feed.feeSchedules.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
              <h3 className="font-bold text-slate-950">Published Fee Schedules</h3>
              {feed.feeSchedules.map((fs) => (
                <div key={fs.id} className="p-2.5 rounded-xl bg-slate-50 flex justify-between">
                  <span>
                    {fs.name} ({fs.termName})
                  </span>
                  <span className="font-bold">{formatMoney(fs.totalPesewas, hideAmounts)}</span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {subTab === 'pay' && (
        <div className="space-y-3 text-xs">
          {activeChildren.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 text-center text-slate-500">
              A verified child link is required before starting a payment.
            </div>
          ) : (
            <form
              onSubmit={(e) => void startPayment(e)}
              className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3.5"
            >
              <div>
                <h2 className="text-base font-bold text-slate-950">Pay School Fees</h2>
                <p className="text-slate-500">
                  Balances update only after the school / provider confirms verification. Duplicate
                  taps never double-charge.
                </p>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Child</span>
                <select
                  value={payStudentId || activeChildren[0]?.id}
                  onChange={(e) => setPayStudentId(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-2xl bg-slate-50 border border-slate-200 outline-hidden"
                >
                  {activeChildren.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} (Due{' '}
                      {formatMoney(Math.max(0, c.billedPesewas - c.paidPesewas), hideAmounts)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Amount (GH₵)</span>
                <input
                  type="number"
                  step="0.01"
                  min={1}
                  required
                  value={payAmountGhs}
                  onChange={(e) => setPayAmountGhs(e.target.value)}
                  placeholder="e.g. 500.00"
                  className="w-full px-3.5 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-base font-bold outline-hidden"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod('mobile_money')}
                  className={`py-2.5 rounded-xl font-semibold border cursor-pointer ${
                    payMethod === 'mobile_money'
                      ? 'bg-[#0f172a] text-white border-[#0f172a]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  Mobile Money
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('card')}
                  className={`py-2.5 rounded-xl font-semibold border cursor-pointer ${
                    payMethod === 'card'
                      ? 'bg-[#0f172a] text-white border-[#0f172a]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  Visa / Mastercard
                </button>
              </div>

              {payMethod === 'mobile_money' && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={payNetwork}
                    onChange={(e) => setPayNetwork(e.target.value)}
                    className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <option value="MTN MoMo">MTN MoMo</option>
                    <option value="Telecel Cash">Telecel Cash</option>
                    <option value="AT Money">AT Money</option>
                  </select>
                  <input
                    type="tel"
                    value={payPhone}
                    onChange={(e) => setPayPhone(e.target.value)}
                    placeholder="+233240000100"
                    className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={paying || !payAmountGhs}
                className="w-full py-3.5 rounded-2xl bg-[#0f172a] text-white font-bold cursor-pointer disabled:opacity-45"
              >
                {paying ? 'Starting Payment…' : 'Confirm & Initiate Payment'}
              </button>

              {payResult && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                  <div className="flex justify-between font-bold text-amber-950">
                    <span>Ref: {payResult.providerRef}</span>
                    <span className="uppercase">{payResult.status}</span>
                  </div>
                  <p className="text-amber-900">
                    {payResult.status === 'pending'
                      ? 'Approve the Mobile Money prompt on your phone. Once the school verifies settlement, your receipt is issued automatically.'
                      : 'Payment status updated.'}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const targetChild =
                          activeChildren.find((c) => c.id === payStudentId) ?? activeChildren[0];
                        if (!targetChild) return;
                        const st = await parentRpc<{
                          paymentId: string;
                          status: string;
                          providerRef: string;
                        }>('parent_check_payment_status', {
                          p_school: targetChild.schoolId,
                          p_payment_id: payResult.paymentId,
                        });
                        setPayResult(st);
                        await onRefresh();
                        onToast(`Payment status: ${st.status}`);
                      }}
                      className="flex-1 py-2 rounded-xl bg-white border border-amber-300 font-semibold text-amber-950 cursor-pointer"
                    >
                      Check Status
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayResult(null);
                        setIdemKey(`pm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white font-semibold cursor-pointer"
                    >
                      New Payment
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {scopedPayments.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
              <h3 className="font-bold text-slate-950">
                Payment History ({scopedPayments.length})
              </h3>
              {scopedPayments.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-slate-50 flex justify-between items-center gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-950">
                      {formatMoney(p.amountPesewas, hideAmounts)} ·{' '}
                      {p.method.replace('_', ' ').toUpperCase()}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.providerRef || p.receiptNo || 'Reference pending'} ·{' '}
                      {new Date(p.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      p.status === 'verified'
                        ? 'bg-emerald-100 text-emerald-900'
                        : p.status === 'failed'
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {subTab === 'receipts' && (
        <div className="space-y-3 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await parentRpc<{
                  valid: boolean;
                  receiptNo?: string;
                  amountPesewas?: number;
                  studentName?: string;
                }>('parent_verify_receipt_code', { p_receipt_no: verifyCode.trim() });
                setVerifyRes(res);
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Check failed', 'error');
              }
            }}
            className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2"
          >
            <div className="font-bold text-slate-950">Verify a Receipt Code</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="e.g. RC-2026-000001"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
              >
                Check
              </button>
            </div>
            {verifyRes && (
              <div
                className={`p-2.5 rounded-xl ${verifyRes.valid ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}
              >
                {verifyRes.valid
                  ? `Genuine Receipt: ${verifyRes.receiptNo} (${verifyRes.studentName} · ${formatMoney(verifyRes.amountPesewas ?? 0, hideAmounts)})`
                  : 'Receipt code could not be matched to your verified children.'}
              </div>
            )}
          </form>

          {scopedReceipts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-2">
              <div className="font-bold text-slate-950">No Official Receipts Yet</div>
              <p className="text-slate-500">Receipts are issued only once payments are verified.</p>
              <button
                type="button"
                onClick={() =>
                  onMessageAccountant('Missing receipt inquiry', activeChildren[0]?.id)
                }
                className="px-4 py-2 rounded-xl bg-slate-100 font-semibold text-slate-800 cursor-pointer"
              >
                Ask Accountant About a Missing Receipt
              </button>
            </div>
          ) : (
            scopedReceipts.map((r) => (
              <div
                key={r.receiptId}
                className="bg-white rounded-3xl border border-slate-200 p-4 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-mono font-bold text-slate-950">{r.receiptNo}</div>
                  <div className="text-slate-500">
                    {r.studentName} · {formatMoney(r.amountPesewas, hideAmounts)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenReceipt(r)}
                  className="px-3.5 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                >
                  Open
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'statement' && (
        <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-950">Fee Statement</h2>
              <p className="text-slate-500">
                Issued bills, approved discounts, and verified payments
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer no-print"
            >
              Save PDF
            </button>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-2">
            {scopedBills.map((b) => (
              <div key={b.id} className="p-2.5 rounded-xl bg-slate-50 flex justify-between">
                <span>
                  Bill {b.billNo} ({b.studentName})
                </span>
                <span className="font-bold">
                  +{formatMoney(b.rawTotalPesewas - b.discountPesewas, hideAmounts)}
                </span>
              </div>
            ))}
            {scopedPayments
              .filter((p) => p.status === 'verified' || p.status === 'reversed')
              .map((p) => (
                <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 flex justify-between">
                  <span>
                    {p.status === 'reversed' ? 'Reversal' : `Receipt ${p.receiptNo ?? ''}`} (
                    {p.studentName})
                  </span>
                  <span className="font-bold text-emerald-700">
                    {p.status === 'reversed' ? '+' : '-'}
                    {formatMoney(p.amountPesewas, hideAmounts)}
                  </span>
                </div>
              ))}
            <div className="p-3 rounded-xl bg-slate-900 text-white flex justify-between font-bold">
              <span>Net Closing Balance</span>
              <span>{formatMoney(totalDue, hideAmounts)}</span>
            </div>
          </div>
        </section>
      )}

      {selectedBill && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:items-center justify-center p-3"
          onClick={() => setSelectedBill(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-base font-bold text-slate-950">{selectedBill.billNo}</h3>
                <p className="text-slate-500">
                  {selectedBill.studentName} · {selectedBill.termName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-1.5">
              {selectedBill.lines.map((l) => (
                <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 flex justify-between">
                  <span>{l.description}</span>
                  <span className="font-bold">{formatMoney(l.amountPesewas, hideAmounts)}</span>
                </div>
              ))}
              {selectedBill.discounts.map((d, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-emerald-50 text-emerald-900 flex justify-between"
                >
                  <span className="capitalize">{d.kind}</span>
                  <span className="font-bold">-{formatMoney(d.amountPesewas, hideAmounts)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {openReceipt && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:items-center justify-center p-3"
          onClick={() => setOpenReceipt(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start">
              <div>
                <div className="text-[10.5px] font-bold uppercase text-slate-500">
                  Official Receipt
                </div>
                <h3 className="text-lg font-mono font-bold text-slate-950">
                  {openReceipt.receiptNo}
                </h3>
                {openReceipt.isDuplicateReceipt && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                    DUPLICATE
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpenReceipt(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 font-bold cursor-pointer no-print"
              >
                Close
              </button>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 space-y-1.5">
              <div className="flex justify-between">
                <span>Student</span>
                <strong>{openReceipt.studentName}</strong>
              </div>
              <div className="flex justify-between">
                <span>Method</span>
                <strong className="uppercase">{openReceipt.method.replace('_', ' ')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Amount Paid</span>
                <strong>{formatMoney(openReceipt.amountPesewas, hideAmounts)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Verification Ref</span>
                <span className="font-mono">
                  {openReceipt.providerRef || openReceipt.receiptNo}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                if (navigator.share) {
                  await navigator
                    .share({
                      title: `Receipt ${openReceipt.receiptNo}`,
                      text: `Official Receipt ${openReceipt.receiptNo} for ${openReceipt.studentName}: ${formatMoney(openReceipt.amountPesewas)}`,
                    })
                    .catch(() => {});
                } else {
                  window.print();
                }
              }}
              className="w-full py-3 rounded-2xl bg-[#0f172a] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer no-print"
            >
              <ShareIcon className="w-4 h-4" /> Save / Share Receipt
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
