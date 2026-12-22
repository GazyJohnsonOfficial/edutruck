import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  PauseCircle,
  PlayCircle,
  Plus,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { StoreWorkspaceFeed } from '@edutrack/api-client';
import {
  storeOpenCloseSession,
  storeSellPos,
  storeUpdateParentOrderStatus,
} from '@edutrack/api-client';
import type { StoreNavTab } from './StoreShell';

const ghs = (p: number) =>
  `GH₵ ${(p / 100).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Props {
  tab: 'overview' | 'pos' | 'sessions' | 'orders';
  data: StoreWorkspaceFeed;
  schoolId: string;
  search: string;
  busy: boolean;
  onSelectTab: (tab: StoreNavTab) => void;
  onRunAction: (fn: () => Promise<void>, successMsg: string) => void;
}

export const StorePosAndOrdersView: React.FC<Props> = ({
  tab,
  data,
  schoolId,
  search,
  busy,
  onSelectTab,
  onRunAction,
}) => {
  const openSession = useMemo(
    () => data.sessions.find((s) => s.status === 'open') ?? null,
    [data.sessions],
  );

  // POS State + Held Baskets
  const [cart, setCart] = useState<Record<string, number>>({});
  const [heldBasket, setHeldBasket] = useState<Record<string, number> | null>(null);
  const [payMethod, setPayMethod] = useState<'cash' | 'momo' | 'card' | 'store_account'>('cash');
  const [studentId, setStudentId] = useState('');
  const [discountGhs, setDiscountGhs] = useState('0');
  const [lastReceipt, setLastReceipt] = useState<{
    receiptNo: string;
    totalPesewas: number;
  } | null>(null);

  // Till Session State
  const [sessionAmt, setSessionAmt] = useState('100.00');
  const [sessionExplain, setSessionExplain] = useState('');

  const activeProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products
      .filter((p) => p.active && p.visibility !== 'retired')
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q),
      );
  }, [data.products, search]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, q]) => q > 0)
        .map(([id, qty]) => ({ prod: data.products.find((p) => p.id === id), qty }))
        .filter((x): x is { prod: StoreWorkspaceFeed['products'][number]; qty: number } =>
          Boolean(x.prod),
        ),
    [cart, data.products],
  );

  const subtotal = cartLines.reduce((s, l) => s + l.prod.pricePesewas * l.qty, 0);
  const discountPesewas = Math.max(0, Math.round((Number(discountGhs) || 0) * 100));
  const netTotal = Math.max(0, subtotal - discountPesewas);

  const outOfStockActive = data.products.filter(
    (p) => p.active && p.visibility !== 'retired' && p.stockQty === 0,
  );
  const lowStockActive = data.products.filter(
    (p) => p.active && p.visibility !== 'retired' && p.stockQty > 0 && p.stockQty <= p.reorderLevel,
  );

  if (tab === 'overview') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Storekeeper Overview</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Counter sales, parent pickup fulfilment, and stock ledger health for{' '}
              {data.school.name}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('pos')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" /> Start POS Sale
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('products')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Product / Receive Stock
            </button>
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onSelectTab('pos')}
            className="text-left rounded-2xl bg-[#0f172a] text-white p-5 hover:opacity-95 transition cursor-pointer"
          >
            <p className="text-xs text-slate-300">Today Counter Sales</p>
            <p className="text-2xl font-bold mt-1">{ghs(data.summary.todaySalesPesewas)}</p>
            <p className="text-[11px] text-teal-300 mt-2">
              This month: {ghs(data.summary.monthSalesPesewas)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('products')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-5 hover:border-teal-300 transition cursor-pointer"
          >
            <p className="text-xs text-slate-500">Stock Valuation (Retail)</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {ghs(data.summary.stockValueSellingPesewas)}
            </p>
            <p className="text-[11px] text-slate-500 mt-2">
              Cost value: {ghs(data.summary.stockValueCostPesewas)} · {data.summary.productsCount}{' '}
              items
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('orders')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-5 hover:border-teal-300 transition cursor-pointer"
          >
            <p className="text-xs text-slate-500">Parent Pickup Queue</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {data.summary.pendingOrdersCount}
            </p>
            <p className="text-[11px] text-teal-700 font-semibold mt-2 flex items-center gap-1">
              Open fulfilment <ArrowRight className="w-3 h-3" />
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('sessions')}
            className="text-left rounded-2xl bg-white border border-slate-200 p-5 hover:border-teal-300 transition cursor-pointer"
          >
            <p className="text-xs text-slate-500">Store Till Session</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {openSession ? 'Open' : 'Closed'}
            </p>
            <p className="text-[11px] text-slate-500 mt-2">
              {openSession
                ? `Opening float ${ghs(openSession.openingFloatPesewas)}`
                : 'Open float before counter sales'}
            </p>
          </button>
        </div>

        {/* Attention & Recent Orders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> Needs Attention
              </h2>
              <button
                type="button"
                onClick={() => onSelectTab('products')}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                Manage stock
              </button>
            </div>
            {outOfStockActive.length === 0 &&
            lowStockActive.length === 0 &&
            data.summary.pendingApprovalsCount === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                All active products and approvals look healthy.
              </p>
            ) : (
              <div className="space-y-2">
                {outOfStockActive.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-rose-50 border border-rose-200/80 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-rose-900">
                      {p.name} ({p.sku})
                    </span>
                    <span className="font-bold text-rose-700">Out of stock (0)</span>
                  </div>
                ))}
                {lowStockActive.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200/80 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-amber-900">
                      {p.name} ({p.sku})
                    </span>
                    <span className="font-bold text-amber-700">
                      {p.stockQty} left (reorder ≤ {p.reorderLevel})
                    </span>
                  </div>
                ))}
                {data.summary.pendingApprovalsCount > 0 && (
                  <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      Adjustments / stocktakes awaiting Accountant review
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectTab('adjustments')}
                      className="font-bold text-teal-700 hover:underline cursor-pointer"
                    >
                      {data.summary.pendingApprovalsCount} pending
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-teal-700" /> Latest Parent App Orders
              </h2>
              <button
                type="button"
                onClick={() => onSelectTab('orders')}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                All orders
              </button>
            </div>
            {data.parentOrders.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No parent store orders placed yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.parentOrders.slice(0, 5).map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {o.orderNo} · {o.studentName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {o.guardianName} ·{' '}
                        {o.items.map((i) => `${i.qty}× ${i.productName}`).join(', ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-slate-900">{ghs(o.totalPesewas)}</div>
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 capitalize">
                        {o.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'pos') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Product Grid */}
          <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Point of Sale Counter</h2>
                <p className="text-xs text-slate-500">
                  Tap items to add to basket. Stock deducts from Shop Counter ledger immediately on
                  completion.
                </p>
              </div>
              {heldBasket && Object.keys(heldBasket).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart(heldBasket);
                    setHeldBasket(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 text-amber-900 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5" /> Resume Held Basket
                </button>
              )}
            </div>

            {activeProducts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No products match your search. Add items under Products & Prices.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={p.stockQty <= 0}
                    onClick={() =>
                      setCart((c) => ({ ...c, [p.id]: Math.min(p.stockQty, (c[p.id] ?? 0) + 1) }))
                    }
                    className="text-left p-3.5 rounded-2xl border border-slate-200 hover:border-teal-600 hover:bg-teal-50/30 disabled:opacity-45 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono text-slate-500">{p.sku}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.stockQty <= p.reorderLevel
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {p.stockQty} {p.unit}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900 text-sm mt-1.5 truncate">{p.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.category}
                      {p.variantLabel ? ` · ${p.variantLabel}` : ''}
                    </p>
                    <p className="text-sm font-bold text-teal-800 mt-2">{ghs(p.pricePesewas)}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Basket & Checkout */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-teal-700" /> Current Sale Basket
              </h3>
              {cartLines.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHeldBasket(cart);
                    setCart({});
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" /> Hold
                </button>
              )}
            </div>

            {lastReceipt && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center justify-between">
                <div>
                  <div className="font-bold flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5" /> {lastReceipt.receiptNo}
                  </div>
                  <div>Receipt issued · {ghs(lastReceipt.totalPesewas)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setLastReceipt(null)}
                  className="text-[11px] font-semibold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {cartLines.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Tap products on the left to build a counter basket.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {cartLines.map(({ prod, qty }) => (
                    <div
                      key={prod.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{prod.name}</div>
                        <div className="text-slate-500">
                          {qty} × {ghs(prod.pricePesewas)} = {ghs(qty * prod.pricePesewas)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((c) => ({ ...c, [prod.id]: Math.max(0, qty - 1) }))
                          }
                          className="w-6 h-6 rounded bg-slate-100 font-bold cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-5 text-center font-bold">{qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((c) => ({ ...c, [prod.id]: Math.min(prod.stockQty, qty + 1) }))
                          }
                          className="w-6 h-6 rounded bg-slate-100 font-bold cursor-pointer"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => setCart((c) => ({ ...c, [prod.id]: 0 }))}
                          className="p-1 text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={payMethod}
                        onChange={(e) =>
                          setPayMethod(e.target.value as 'cash' | 'momo' | 'card' | 'store_account')
                        }
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                      >
                        <option value="cash">Cash</option>
                        <option value="momo">Mobile Money</option>
                        <option value="card">Card</option>
                        <option value="store_account">Student Store Account</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Discount (GH₵)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.50"
                        value={discountGhs}
                        onChange={(e) => setDiscountGhs(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>

                  {payMethod === 'store_account' && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Charge Student Account
                      </label>
                      <select
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                      >
                        <option value="">Select student...</option>
                        {data.students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.admissionNo || 'No ID'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 text-sm font-bold text-slate-900">
                    <span>Net Total</span>
                    <span>{ghs(netTotal)}</span>
                  </div>

                  <button
                    type="button"
                    disabled={busy || (payMethod === 'store_account' && !studentId)}
                    onClick={() =>
                      void onRunAction(async () => {
                        const res = await storeSellPos({
                          p_school: schoolId,
                          p_items: cartLines.map((l) => ({ product_id: l.prod.id, qty: l.qty })),
                          p_payment_method: payMethod,
                          p_student_id: payMethod === 'store_account' ? studentId : null,
                          p_discount_pesewas: discountPesewas,
                          p_session_id: openSession?.id ?? null,
                        });
                        setLastReceipt(res);
                        setCart({});
                        setDiscountGhs('0');
                      }, 'POS sale completed & sequential receipt issued.')
                    }
                    className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    Complete Sale & Issue Receipt
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Recent Sales History */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
            Recent POS Receipts
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5">Receipt No</th>
                <th className="px-4 py-2.5">Items</th>
                <th className="px-4 py-2.5">Method</th>
                <th className="px-4 py-2.5">Total</th>
                <th className="px-4 py-2.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.sales.slice(0, 15).map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                    {s.receiptNo}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {s.items.length > 0
                      ? s.items.map((i) => `${i.qty}× ${i.productName}`).join(', ')
                      : `${s.itemCount} items`}
                  </td>
                  <td className="px-4 py-2.5 capitalize">{s.paymentMethod.replace('_', ' ')}</td>
                  <td className="px-4 py-2.5 font-bold">{ghs(s.totalPesewas)}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {new Date(s.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === 'sessions') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Wallet className="w-4 h-4 text-teal-700" />
            <span>{openSession ? 'Close Store Till Session' : 'Open Store Till Session'}</span>
          </div>
          <p className="text-xs text-slate-500">
            Store till cash is tracked separately from school fee cashier sessions. Variances are
            always logged for Accountant confirmation.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {openSession ? 'Counted Cash in Till (GH₵)' : 'Opening Cash Float (GH₵)'}
            </label>
            <input
              value={sessionAmt}
              onChange={(e) => setSessionAmt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          {openSession && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Handover Note / Variance Reason
              </label>
              <input
                value={sessionExplain}
                onChange={(e) => setSessionExplain(e.target.value)}
                placeholder="Required if short or over..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void onRunAction(
                async () => {
                  await storeOpenCloseSession({
                    p_school: schoolId,
                    p_action: openSession ? 'close' : 'open',
                    p_amount_pesewas: Math.round((Number(sessionAmt) || 0) * 100),
                    p_explanation: sessionExplain || null,
                  });
                  setSessionExplain('');
                },
                openSession ? 'Store till closed & handed over.' : 'Store till session opened.',
              )
            }
            className="w-full py-2.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            {openSession ? 'Close Till & Record Handover' : 'Open Store Till'}
          </button>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
            Till Session History
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Opening Float</th>
                <th className="px-4 py-2.5">Expected</th>
                <th className="px-4 py-2.5">Counted</th>
                <th className="px-4 py-2.5">Variance</th>
                <th className="px-4 py-2.5">Opened</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.sessions.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 capitalize font-semibold">{s.status}</td>
                  <td className="px-4 py-2.5">{ghs(s.openingFloatPesewas)}</td>
                  <td className="px-4 py-2.5">
                    {s.expectedCashPesewas != null ? ghs(s.expectedCashPesewas) : '—'}
                  </td>
                  <td className="px-4 py-2.5">
                    {s.countedCashPesewas != null ? ghs(s.countedCashPesewas) : '—'}
                  </td>
                  <td className="px-4 py-2.5 font-bold">
                    {s.variancePesewas != null ? ghs(s.variancePesewas) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {new Date(s.openedAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Orders Tab
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Parent Mobile App Pickup Orders</h2>
        <p className="text-xs text-slate-500">
          Orders placed in the EduTrack Parent App appear live here. Move items through Preparing →
          Ready → Collected when picked up.
        </p>
      </div>
      {data.parentOrders.length === 0 ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          No parent pickup orders have arrived yet.
        </p>
      ) : (
        <div className="space-y-3">
          {data.parentOrders.map((o) => (
            <div
              key={o.id}
              className="p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900">{o.orderNo}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 capitalize">
                    {o.status}
                  </span>
                  <span className="text-xs text-slate-500">{o.paymentMode.replace('_', ' ')}</span>
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  Student: <strong>{o.studentName}</strong> · Guardian: {o.guardianName}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {o.items.map((i) => `${i.qty}× ${i.productName}`).join(', ')}
                  {o.note ? ` · Note: ${o.note}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900 mr-2 text-sm">{ghs(o.totalPesewas)}</span>
                {(['preparing', 'ready', 'collected', 'cancelled'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busy || o.status === st}
                    onClick={() =>
                      void onRunAction(
                        () =>
                          storeUpdateParentOrderStatus({
                            p_school: schoolId,
                            p_order_id: o.id,
                            p_status: st,
                          }).then(() => undefined),
                        `Order ${o.orderNo} marked ${st}.`,
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                      o.status === st
                        ? 'bg-[#0f172a] text-white border-[#0f172a]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
