import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Download, Edit3, Plus, RotateCcw, Truck } from 'lucide-react';
import type { StoreWorkspaceFeed } from '@edutrack/api-client';
import {
  storeCreateStocktake,
  storeDecideAdjustment,
  storeDecideStocktake,
  storeIssueDepartmentAction,
  storeReceiveStock,
  storeRecordReturn,
  storeRequestAdjustment,
  storeTransferStock,
  storeUpsertProduct,
} from '@edutrack/api-client';

const ghs = (p: number) =>
  `GH₵ ${(p / 100).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Props {
  tab:
    | 'products'
    | 'locations'
    | 'receiving'
    | 'ledger'
    | 'returns'
    | 'adjustments'
    | 'stocktakes'
    | 'issues'
    | 'reports';
  data: StoreWorkspaceFeed;
  schoolId: string;
  search: string;
  busy: boolean;
  onRunAction: (fn: () => Promise<void>, successMsg: string) => void;
}

export const StoreInventoryAndControlView: React.FC<Props> = ({
  tab,
  data,
  schoolId,
  search,
  busy,
  onRunAction,
}) => {
  // Product modal / editor state
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodSku, setProdSku] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCat, setProdCat] = useState('Uniforms');
  const [prodUnit, setProdUnit] = useState('piece');
  const [prodVariant, setProdVariant] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCost, setProdCost] = useState('');
  const [prodReorder, setProdReorder] = useState('5');
  const [prodOpening, setProdOpening] = useState('10');
  const [prodVisibility, setProdVisibility] = useState<'all' | 'hidden_from_parents' | 'retired'>(
    'all',
  );

  // Stock Receiving (GRN)
  const [recvProdId, setRecvProdId] = useState('');
  const [recvQty, setRecvQty] = useState('10');
  const [recvCost, setRecvCost] = useState('');
  const [recvNote, setRecvNote] = useState('');

  // Location Transfer
  const [trProdId, setTrProdId] = useState('');
  const [trFromLoc, setTrFromLoc] = useState('');
  const [trToLoc, setTrToLoc] = useState('');
  const [trQty, setTrQty] = useState('5');
  const [trReason, setTrReason] = useState('Restock shop counter');

  // Returns
  const [retSaleId, setRetSaleId] = useState('');
  const [retProdId, setRetProdId] = useState('');
  const [retQty, setRetQty] = useState('1');
  const [retReason, setRetReason] = useState('Wrong uniform size');
  const [retCond, setRetCond] = useState<'resaleable' | 'damaged'>('resaleable');
  const [retRefund, setRetRefund] = useState<'cash' | 'store_account' | 'momo'>('cash');

  // Adjustments
  const [adjProdId, setAdjProdId] = useState('');
  const [adjDelta, setAdjDelta] = useState('-1');
  const [adjType, setAdjType] = useState<
    'damage' | 'loss' | 'expiry' | 'correction' | 'found' | 'sample'
  >('damage');
  const [adjNote, setAdjNote] = useState('');

  // Stocktake
  const [stTitle, setStTitle] = useState('Spot Count Check');
  const [stType, setStType] = useState<'spot' | 'cycle' | 'full'>('spot');
  const [stCounts, setStCounts] = useState<Record<string, string>>({});

  // Dept Issues
  const [issDept, setIssDept] = useState('Academics');
  const [issReq, setIssReq] = useState('');
  const [issProdId, setIssProdId] = useState('');
  const [issQty, setIssQty] = useState('2');
  const [issReason, setIssReason] = useState('Term classroom supplies');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q),
    );
  }, [data.products, search]);

  const loadForEdit = (p: StoreWorkspaceFeed['products'][number]) => {
    setEditingProdId(p.id);
    setProdSku(p.sku);
    setProdBarcode(p.barcode);
    setProdName(p.name);
    setProdCat(p.category);
    setProdUnit(p.unit || 'piece');
    setProdVariant(p.variantLabel || '');
    setProdPrice((p.pricePesewas / 100).toFixed(2));
    setProdCost((p.avgCostPesewas / 100).toFixed(2));
    setProdReorder(String(p.reorderLevel));
    setProdVisibility(
      p.visibility === 'hidden_from_parents' || p.visibility === 'retired' ? p.visibility : 'all',
    );
  };

  const resetProdForm = () => {
    setEditingProdId(null);
    setProdSku('');
    setProdBarcode('');
    setProdName('');
    setProdCat('Uniforms');
    setProdUnit('piece');
    setProdVariant('');
    setProdPrice('');
    setProdCost('');
    setProdReorder('5');
    setProdOpening('10');
    setProdVisibility('all');
  };

  const exportCsv = () => {
    const rows = [
      [
        'SKU',
        'Name',
        'Category',
        'Unit',
        'Retail Price (GHS)',
        'Cost (GHS)',
        'Stock Qty',
        'Margin %',
        'Visibility',
      ],
      ...data.products.map((p) => {
        const margin =
          p.pricePesewas > 0 && p.avgCostPesewas > 0
            ? (((p.pricePesewas - p.avgCostPesewas) / p.pricePesewas) * 100).toFixed(1)
            : '0.0';
        return [
          p.sku,
          p.name,
          p.category,
          p.unit,
          (p.pricePesewas / 100).toFixed(2),
          (p.avgCostPesewas / 100).toFixed(2),
          p.stockQty,
          margin,
          p.visibility,
        ];
      }),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edutrack-store-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (tab === 'products') {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-teal-700" />
                {editingProdId ? 'Edit Product & Pricing' : 'Add Product to Store & Parent App'}
              </h2>
              <p className="text-xs text-slate-500">
                Items with <strong>Visibility: Parents & Shop</strong> and stock above 0 appear
                automatically in the Parent Mobile App Store.
              </p>
            </div>
            {editingProdId && (
              <button
                type="button"
                onClick={resetProdForm}
                className="text-xs font-semibold text-slate-600 underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Product Name *"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={prodSku}
              onChange={(e) => setProdSku(e.target.value)}
              placeholder="SKU (auto if blank)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={prodBarcode}
              onChange={(e) => setProdBarcode(e.target.value)}
              placeholder="Barcode (optional)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={prodCat}
              onChange={(e) => setProdCat(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              {['Uniforms', 'Books', 'Stationery', 'Snacks', 'Sports', 'Other'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={prodUnit}
              onChange={(e) => setProdUnit(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              {['piece', 'pair', 'pack', 'set', 'dozen'].map((u) => (
                <option key={u} value={u}>
                  Unit: {u}
                </option>
              ))}
            </select>
            <input
              value={prodVariant}
              onChange={(e) => setProdVariant(e.target.value)}
              placeholder="Variant / Size (e.g. Medium)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={prodPrice}
              onChange={(e) => setProdPrice(e.target.value)}
              placeholder="Selling Price (GH₵) *"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={prodCost}
              onChange={(e) => setProdCost(e.target.value)}
              placeholder="Unit Cost (GH₵)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={prodReorder}
              onChange={(e) => setProdReorder(e.target.value)}
              placeholder="Reorder Level"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            {!editingProdId && (
              <input
                value={prodOpening}
                onChange={(e) => setProdOpening(e.target.value)}
                placeholder="Opening Stock Qty"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            )}
            <select
              value={prodVisibility}
              onChange={(e) =>
                setProdVisibility(e.target.value as 'all' | 'hidden_from_parents' | 'retired')
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              <option value="all">Visible: Parents & Shop</option>
              <option value="hidden_from_parents">Counter Only (Hide from Parents)</option>
              <option value="retired">Retired (Zero stock required)</option>
            </select>
          </div>

          <button
            type="button"
            disabled={busy || !prodName.trim()}
            onClick={() =>
              void onRunAction(
                async () => {
                  await storeUpsertProduct({
                    p_school: schoolId,
                    p_id: editingProdId,
                    p_sku: prodSku || `SKU-${Date.now().toString().slice(-4)}`,
                    p_name: prodName,
                    p_category: prodCat,
                    p_price_pesewas: Math.round((Number(prodPrice) || 0) * 100),
                    p_reorder_level: Number(prodReorder) || 5,
                    p_active: prodVisibility !== 'retired',
                    p_unit: prodUnit,
                    p_barcode: prodBarcode || null,
                    p_variant_label: prodVariant || null,
                    p_cost_pesewas: Math.round((Number(prodCost) || 0) * 100),
                    p_visibility: prodVisibility,
                    p_opening_qty: editingProdId ? 0 : Math.max(0, Number(prodOpening) || 0),
                  });
                  resetProdForm();
                },
                editingProdId
                  ? 'Product updated.'
                  : 'Product created with opening stock ledger entry.',
              )
            }
            className="px-4 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            {editingProdId ? 'Update Product' : 'Save New Product'}
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Sell Price</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">On Hand</th>
                <th className="px-4 py-3">Parent Visibility</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-slate-500">{p.sku}</td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{p.name}</div>
                    {p.variantLabel && (
                      <div className="text-[11px] text-slate-500">
                        {p.variantLabel} · {p.unit}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">{p.category}</td>
                  <td className="px-4 py-3 font-bold text-slate-900">{ghs(p.pricePesewas)}</td>
                  <td className="px-4 py-3 text-slate-500">{ghs(p.avgCostPesewas)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${p.stockQty <= p.reorderLevel ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}
                    >
                      {p.stockQty} {p.unit}
                    </span>
                  </td>
                  <td className="px-4 py-3 capitalize">{p.visibility.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => loadForEdit(p)}
                      className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === 'locations') {
    const pId = trProdId || data.products[0]?.id || '';
    const fLoc = trFromLoc || data.locations[0]?.id || '';
    const tLoc = trToLoc || data.locations[1]?.id || '';
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-teal-700" /> Two-Sided Location Transfer
          </h2>
          <p className="text-xs text-slate-500">
            Every stock move between Storeroom, Shop Counter 1, Held Parent Orders, and Damaged
            writes paired Out/In ledger lines with one reference.
          </p>
          <select
            value={pId}
            onChange={(e) => setTrProdId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          >
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.stockQty} {p.unit})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={fLoc}
              onChange={(e) => setTrFromLoc(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              {data.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  From: {l.name}
                </option>
              ))}
            </select>
            <select
              value={tLoc}
              onChange={(e) => setTrToLoc(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              {data.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  To: {l.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="1"
              value={trQty}
              onChange={(e) => setTrQty(e.target.value)}
              placeholder="Qty"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={trReason}
              onChange={(e) => setTrReason(e.target.value)}
              placeholder="Reason"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={busy || !pId || !fLoc || !tLoc}
            onClick={() =>
              void onRunAction(
                () =>
                  storeTransferStock({
                    p_school: schoolId,
                    p_product_id: pId,
                    p_from_location: fLoc,
                    p_to_location: tLoc,
                    p_qty: Math.max(1, Number(trQty) || 1),
                    p_reason: trReason,
                  }).then(() => undefined),
                'Two-sided stock transfer recorded.',
              )
            }
            className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            Record Transfer
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Store Locations</h3>
          <div className="space-y-2">
            {data.locations.map((l) => (
              <div
                key={l.id}
                className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">{l.name}</div>
                  <div className="text-slate-500 capitalize">
                    {l.locationType.replace('_', ' ')}
                  </div>
                </div>
                {l.isDefaultPos && (
                  <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 font-semibold">
                    Default POS
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'receiving') {
    const pId = recvProdId || data.products[0]?.id || '';
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-teal-700" /> Record Delivery (GRN)
          </h2>
          <select
            value={pId}
            onChange={(e) => setRecvProdId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          >
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (On hand: {p.stockQty})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="1"
              value={recvQty}
              onChange={(e) => setRecvQty(e.target.value)}
              placeholder="Qty received"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={recvCost}
              onChange={(e) => setRecvCost(e.target.value)}
              placeholder="Unit cost (GH₵)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <input
            value={recvNote}
            onChange={(e) => setRecvNote(e.target.value)}
            placeholder="Supplier / Delivery note ref"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <button
            type="button"
            disabled={busy || !pId}
            onClick={() =>
              void onRunAction(async () => {
                await storeReceiveStock({
                  p_product: pId,
                  p_qty: Math.max(1, Number(recvQty) || 1),
                  p_unit_cost_pesewas: Math.round((Number(recvCost) || 0) * 100),
                  p_note: recvNote || 'Delivery GRN',
                });
                setRecvNote('');
              }, 'Delivery received into store ledger.')
            }
            className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            Save Goods Received Note
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Approved Store Suppliers</h3>
          <p className="text-xs text-slate-500">
            Supplier contacts only — payment & bank details remain locked to Accountant / Spending.
          </p>
          <div className="divide-y divide-slate-100">
            {data.suppliers.map((s) => (
              <div key={s.id} className="py-2.5 text-xs flex justify-between">
                <div>
                  <div className="font-bold text-slate-900">{s.name}</div>
                  <div className="text-slate-500">
                    {s.category} · {s.phone || s.email || 'No contact'}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full h-fit bg-emerald-50 text-emerald-700 font-semibold">
                  Active
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'ledger') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Immutable Stock Movement Ledger</h2>
          <p className="text-xs text-slate-500">
            Every unit in or out is append-only and never overwritten directly.
          </p>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">Product</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">Qty Delta</th>
              <th className="px-4 py-2.5">Reason / Ref</th>
              <th className="px-4 py-2.5">By</th>
              <th className="px-4 py-2.5">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.movements.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-2.5 font-semibold text-slate-900">{m.productName}</td>
                <td className="px-4 py-2.5 capitalize">{m.movementType.replace('_', ' ')}</td>
                <td
                  className={`px-4 py-2.5 font-bold ${m.qtyDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}
                >
                  {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                </td>
                <td className="px-4 py-2.5 text-slate-600">{m.reason || m.referenceId || '—'}</td>
                <td className="px-4 py-2.5 text-slate-500">{m.actorName}</td>
                <td className="px-4 py-2.5 text-slate-500">
                  {new Date(m.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (tab === 'returns') {
    const selectedSale =
      data.sales.find((s) => s.id === (retSaleId || data.sales[0]?.id)) ?? data.sales[0];
    const prodId = retProdId || selectedSale?.items[0]?.productId || data.products[0]?.id || '';
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-teal-700" /> Process Customer Return
          </h2>
          <p className="text-xs text-slate-500">
            Returns must point to an original POS receipt and never exceed quantity sold.
          </p>
          <select
            value={selectedSale?.id ?? ''}
            onChange={(e) => setRetSaleId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          >
            {data.sales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.receiptNo} · {ghs(s.totalPesewas)}
              </option>
            ))}
          </select>
          <select
            value={prodId}
            onChange={(e) => setRetProdId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          >
            {(selectedSale?.items.length
              ? selectedSale.items
              : data.products.map((p) => ({ productId: p.id, productName: p.name }))
            ).map((i) => (
              <option key={i.productId} value={i.productId}>
                {i.productName}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min="1"
              value={retQty}
              onChange={(e) => setRetQty(e.target.value)}
              placeholder="Qty"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={retCond}
              onChange={(e) => setRetCond(e.target.value as 'resaleable' | 'damaged')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              <option value="resaleable">Resaleable</option>
              <option value="damaged">Damaged</option>
            </select>
            <select
              value={retRefund}
              onChange={(e) => setRetRefund(e.target.value as 'cash' | 'store_account' | 'momo')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              <option value="cash">Cash</option>
              <option value="store_account">Store Account</option>
              <option value="momo">MoMo Refund</option>
            </select>
          </div>
          <input
            value={retReason}
            onChange={(e) => setRetReason(e.target.value)}
            placeholder="Return reason"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <button
            type="button"
            disabled={busy || !selectedSale || !prodId}
            onClick={() =>
              void onRunAction(
                () =>
                  storeRecordReturn({
                    p_school: schoolId,
                    p_sale_id: selectedSale!.id,
                    p_product_id: prodId,
                    p_qty: Math.max(1, Number(retQty) || 1),
                    p_reason: retReason,
                    p_condition: retCond,
                    p_refund_method: retRefund,
                  }).then(() => undefined),
                'Return recorded and stock ledger updated.',
              )
            }
            className="px-4 py-2 rounded-xl bg-[#0f172a] text-white text-xs font-semibold cursor-pointer"
          >
            Record Return & Refund
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <h3 className="text-base font-bold text-slate-900">Return History</h3>
          {data.returns.length === 0 ? (
            <p className="text-xs text-slate-500">No customer returns logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.returns.map((r) => (
                <div key={r.id} className="py-2.5 text-xs flex justify-between">
                  <div>
                    <div className="font-bold text-slate-900">
                      {r.qty}× {r.productName} ({r.condition})
                    </div>
                    <div className="text-slate-500">
                      {r.reason} · Refund: {r.refundMethod}
                    </div>
                  </div>
                  <span className="font-bold">{ghs(r.refundPesewas)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'adjustments') {
    const pId = adjProdId || data.products[0]?.id || '';
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h2 className="text-base font-bold text-slate-900">Request Stock Adjustment</h2>
          <p className="text-xs text-slate-500">
            Small adjustments apply immediately; larger write-offs wait for Accountant or Director
            approval (never self-approved).
          </p>
          <select
            value={pId}
            onChange={(e) => setAdjProdId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          >
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.stockQty} on hand)
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={adjType}
              onChange={(e) =>
                setAdjType(
                  e.target.value as
                    'damage' | 'loss' | 'expiry' | 'correction' | 'found' | 'sample',
                )
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              <option value="damage">Damage</option>
              <option value="loss">Loss / Shrinkage</option>
              <option value="expiry">Expiry</option>
              <option value="correction">Counting Correction</option>
              <option value="found">Found Stock (+)</option>
              <option value="sample">Sample / Gift</option>
            </select>
            <input
              type="number"
              value={adjDelta}
              onChange={(e) => setAdjDelta(e.target.value)}
              placeholder="Qty delta (e.g. -2 or +1)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <input
            value={adjNote}
            onChange={(e) => setAdjNote(e.target.value)}
            placeholder="Required reason / evidence note *"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <button
            type="button"
            disabled={busy || !pId || !adjNote.trim()}
            onClick={() =>
              void onRunAction(async () => {
                await storeRequestAdjustment({
                  p_school: schoolId,
                  p_product_id: pId,
                  p_qty_delta: Number(adjDelta) || -1,
                  p_reason_type: adjType,
                  p_note: adjNote,
                });
                setAdjNote('');
              }, 'Stock adjustment submitted.')
            }
            className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            Submit Adjustment
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Adjustment Log & Approvals</h3>
          <div className="divide-y divide-slate-100">
            {data.adjustments.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {a.productName} ({a.qtyDelta > 0 ? `+${a.qtyDelta}` : a.qtyDelta})
                  </div>
                  <div className="text-slate-500 capitalize">
                    {a.reasonType} · {a.note} · By {a.requesterName}
                  </div>
                </div>
                {a.status === 'pending' && a.requestedBy !== data.profile.userId ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () =>
                            storeDecideAdjustment({
                              p_school: schoolId,
                              p_adj_id: a.id,
                              p_decision: 'approve',
                            }).then(() => undefined),
                          'Adjustment approved.',
                        )
                      }
                      className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () =>
                            storeDecideAdjustment({
                              p_school: schoolId,
                              p_adj_id: a.id,
                              p_decision: 'reject',
                            }).then(() => undefined),
                          'Adjustment rejected.',
                        )
                      }
                      className="px-2 py-1 rounded bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-semibold capitalize">
                    {a.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'stocktakes') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Physical Stocktake Count Sheet</h2>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={stTitle}
              onChange={(e) => setStTitle(e.target.value)}
              placeholder="Count title"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={stType}
              onChange={(e) => setStType(e.target.value as 'spot' | 'cycle' | 'full')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              <option value="spot">Spot Check</option>
              <option value="cycle">Cycle Count</option>
              <option value="full">Full Stocktake</option>
            </select>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {data.products.slice(0, 12).map((p) => (
              <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{p.name}</div>
                  <div className="text-slate-500">
                    System expects: {p.stockQty} {p.unit}
                  </div>
                </div>
                <input
                  type="number"
                  min="0"
                  value={stCounts[p.id] ?? String(p.stockQty)}
                  onChange={(e) => setStCounts((c) => ({ ...c, [p.id]: e.target.value }))}
                  className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 text-right font-bold"
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || data.products.length === 0}
            onClick={() =>
              void onRunAction(
                () =>
                  storeCreateStocktake({
                    p_school: schoolId,
                    p_title: stTitle,
                    p_count_type: stType,
                    p_lines: data.products
                      .slice(0, 12)
                      .map((p) => ({
                        product_id: p.id,
                        counted_qty: Math.max(0, Number(stCounts[p.id] ?? p.stockQty) || 0),
                      })),
                  }).then(() => undefined),
                'Stocktake count submitted for second-person review.',
              )
            }
            className="px-4 py-2 rounded-xl bg-[#0f172a] text-white text-xs font-semibold cursor-pointer"
          >
            Submit Stocktake
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Stocktake Submissions</h3>
          {data.stocktakes.length === 0 ? (
            <p className="text-xs text-slate-500">No stocktakes submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {data.stocktakes.map((st) => (
                <div
                  key={st.id}
                  className="p-3 rounded-xl border border-slate-200 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {st.title} ({st.countType})
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 font-semibold capitalize">
                      {st.status}
                    </span>
                  </div>
                  <div className="text-slate-500">
                    Counted by {st.counterName} · Variances:{' '}
                    {st.lines.filter((l) => l.varianceQty !== 0).length}
                  </div>
                  {st.status === 'submitted' && st.countedBy !== data.profile.userId && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          void onRunAction(
                            () =>
                              storeDecideStocktake({
                                p_school: schoolId,
                                p_stocktake_id: st.id,
                                p_decision: 'approve',
                              }).then(() => undefined),
                            'Stocktake variances applied.',
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Approve Variance
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onRunAction(
                            () =>
                              storeDecideStocktake({
                                p_school: schoolId,
                                p_stocktake_id: st.id,
                                p_decision: 'reject',
                              }).then(() => undefined),
                            'Returned for recount.',
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (tab === 'issues') {
    const pId = issProdId || data.products[0]?.id || '';
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h2 className="text-base font-bold text-slate-900">Department Supply Issue</h2>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={issDept}
              onChange={(e) => setIssDept(e.target.value)}
              placeholder="Department"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={issReq}
              onChange={(e) => setIssReq(e.target.value)}
              placeholder="Collected / Requested by *"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={pId}
              onChange={(e) => setIssProdId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            >
              {data.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stockQty})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={issQty}
              onChange={(e) => setIssQty(e.target.value)}
              placeholder="Qty"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <input
            value={issReason}
            onChange={(e) => setIssReason(e.target.value)}
            placeholder="Purpose"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <button
            type="button"
            disabled={busy || !pId || !issReq.trim()}
            onClick={() =>
              void onRunAction(async () => {
                await storeIssueDepartmentAction({
                  p_school: schoolId,
                  p_action: 'request',
                  p_department: issDept,
                  p_requester_name: issReq,
                  p_product_id: pId,
                  p_qty: Math.max(1, Number(issQty) || 1),
                  p_reason: issReason,
                });
                setIssReq('');
              }, 'Department requisition logged.')
            }
            className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            Log Requisition
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Department Requisitions</h3>
          <div className="divide-y divide-slate-100">
            {data.departmentIssues.map((di) => (
              <div key={di.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {di.qty}× {di.productName} → {di.department}
                  </div>
                  <div className="text-slate-500">
                    By {di.requesterName} · {di.reason}
                  </div>
                </div>
                {di.status === 'requested' ? (
                  <button
                    type="button"
                    onClick={() =>
                      void onRunAction(
                        () =>
                          storeIssueDepartmentAction({
                            p_school: schoolId,
                            p_action: 'issue',
                            p_issue_id: di.id,
                          }).then(() => undefined),
                        'Supplies issued from storeroom.',
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    Issue Stock
                  </button>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 font-semibold capitalize">
                    {di.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Reports Tab
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Store Valuation, Margin & Shrinkage Report
          </h2>
          <p className="text-xs text-slate-500">
            Totals in Ghana cedis (GH₵) built from integer pesewas. Exports are CSV-ready.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export Store CSV
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
          <p className="text-xs text-slate-500">Inventory Retail Value</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {ghs(data.summary.stockValueSellingPesewas)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
          <p className="text-xs text-slate-500">Inventory Cost Basis</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {ghs(data.summary.stockValueCostPesewas)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
          <p className="text-xs text-slate-500">Estimated Gross Margin</p>
          <p className="text-xl font-bold text-teal-800 mt-1">
            {ghs(
              Math.max(
                0,
                data.summary.stockValueSellingPesewas - data.summary.stockValueCostPesewas,
              ),
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
