import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Plus, Printer, Scale, X } from 'lucide-react';
import type { FinanceWorkspaceFeed } from '@edutrack/api-client';
import {
  financeGenerateBills,
  financeRequestAdjustment,
  financeSaveFeeStructure,
  financeUpsertFeeItem,
} from '@edutrack/api-client';

function formatMoney(pesewas: number): string {
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const FeeStructuresView: React.FC<{
  feed: FinanceWorkspaceFeed;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, onRefresh, onToast }) => {
  const [subTab, setSubTab] = useState<'structures' | 'items'>('structures');

  // Fee item form
  const [itemCode, setItemCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('tuition');
  const [itemOptional, setItemOptional] = useState(false);

  // Fee structure builder
  const [strName, setStrName] = useState('');
  const [strYearId, setStrYearId] = useState(
    feed.school.academicYearId ?? feed.academicYears[0]?.id ?? '',
  );
  const [strTermId, setStrTermId] = useState(feed.school.termId ?? feed.terms[0]?.id ?? '');
  const [strLevelId, setStrLevelId] = useState('');
  const [strClassId, setStrClassId] = useState('');
  const [strStudentType, setStrStudentType] = useState<'all' | 'new' | 'continuing'>('all');
  const [strDueOn, setStrDueOn] = useState('');
  const [strAmounts, setStrAmounts] = useState<Record<string, string>>({});

  // Bill generator target classes
  const [genStructureId, setGenStructureId] = useState(feed.feeStructures[0]?.id ?? '');
  const [genClassIds, setGenClassIds] = useState<string[]>([]);

  useEffect(() => {
    if (!strYearId) {
      const y = feed.school.academicYearId ?? feed.academicYears[0]?.id ?? '';
      if (y) setStrYearId(y);
    }
    if (!strTermId) {
      const t = feed.school.termId ?? feed.terms[0]?.id ?? '';
      if (t) setStrTermId(t);
    }
    if (!genStructureId && feed.feeStructures[0]?.id) {
      setGenStructureId(feed.feeStructures[0].id);
    }
  }, [feed, strYearId, strTermId, genStructureId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
            Fees &amp; Charges
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Step 1: Add fee items (like Tuition or Books). Step 2: Combine items into a term fee
            schedule. Step 3: Create class bills.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          {[
            { id: 'structures', label: `Fee Structures (${feed.feeStructures.length})` },
            { id: 'items', label: `Fee Items Catalogue (${feed.feeItems.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-4 py-2 rounded-xl cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-slate-900 text-white font-semibold'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'items' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
              <Plus className="w-4 h-4" /> New Fee Item
            </h2>
            <input
              type="text"
              value={itemCode}
              onChange={(e) => setItemCode(e.target.value)}
              placeholder="Code (e.g. TUI, BKS, PTA, TRN)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <input
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item Name (e.g. Tuition Fee, Books Pack)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <select
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            >
              {['tuition', 'books', 'pta', 'feeding', 'transport', 'uniform', 'exams', 'other'].map(
                (c) => (
                  <option key={c} value={c}>
                    Category: {c.toUpperCase()}
                  </option>
                ),
              )}
            </select>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <span>Optional / Elective Charge</span>
              <input
                type="checkbox"
                checked={itemOptional}
                onChange={(e) => setItemOptional(e.target.checked)}
                className="w-4 h-4 accent-black"
              />
            </label>
            <button
              type="button"
              disabled={!itemCode.trim() || !itemName.trim()}
              onClick={async () => {
                try {
                  await financeUpsertFeeItem({
                    schoolId: feed.school.id,
                    code: itemCode,
                    name: itemName,
                    category: itemCategory,
                    isOptional: itemOptional,
                  });
                  setItemCode('');
                  setItemName('');
                  setItemOptional(false);
                  await onRefresh();
                  onToast('Fee item saved.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to save fee item', 'error');
                }
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Save Fee Item
            </button>
          </section>

          <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
            <h2 className="text-base font-semibold text-neutral-950">
              Fee Items ({feed.feeItems.length})
            </h2>
            {feed.feeItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">No fee items defined yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {feed.feeItems.map((fi) => (
                  <div
                    key={fi.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-neutral-950">
                        {fi.name} <span className="text-neutral-500 font-mono">({fi.code})</span>
                      </div>
                      <div className="text-neutral-500 capitalize mt-0.5">{fi.category}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-white font-semibold">
                      {fi.isOptional ? 'Optional' : 'Compulsory'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'structures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-neutral-950 inline-flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4" /> Create Term Fee Structure
            </h2>
            <input
              type="text"
              value={strName}
              onChange={(e) => setStrName(e.target.value)}
              placeholder="Structure Name (e.g. Primary Term 1 Standard)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={strYearId}
                onChange={(e) => setStrYearId(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              >
                <option value="">Academic Year…</option>
                {feed.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
              <select
                value={strTermId}
                onChange={(e) => setStrTermId(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              >
                <option value="">Term…</option>
                {feed.terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={strLevelId}
                onChange={(e) => {
                  setStrLevelId(e.target.value);
                  setStrClassId('');
                }}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              >
                <option value="">All Levels</option>
                {feed.levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
              <select
                value={strClassId}
                onChange={(e) => setStrClassId(e.target.value)}
                disabled={!strLevelId}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden disabled:opacity-50"
              >
                <option value="">All Classes in Level</option>
                {feed.classes
                  .filter((c) => !strLevelId || c.levelId === strLevelId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={strStudentType}
                onChange={(e) => setStrStudentType(e.target.value as 'all' | 'new' | 'continuing')}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              >
                <option value="all">Variant: All Students</option>
                <option value="new">Variant: New Admissions</option>
                <option value="continuing">Variant: Continuing</option>
              </select>
              <input
                type="date"
                value={strDueOn}
                onChange={(e) => setStrDueOn(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
            </div>

            <div className="space-y-2 pt-1 border-t border-neutral-100">
              <div className="font-semibold text-neutral-800">Fee Items (Amounts in GH₵)</div>
              {feed.feeItems.length === 0 ? (
                <p className="text-neutral-500">Add fee items in the Catalogue tab first.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {feed.feeItems.map((fi) => (
                    <div
                      key={fi.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <span className="truncate font-medium">{fi.name}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={strAmounts[fi.id] ?? ''}
                        onChange={(e) =>
                          setStrAmounts((prev) => ({ ...prev, [fi.id]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-24 px-2.5 py-1 rounded-lg bg-white text-right outline-hidden"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!strName.trim() || !strYearId || !strTermId}
              onClick={async () => {
                const items = Object.entries(strAmounts)
                  .map(([feeItemId, ghs]) => ({
                    feeItemId,
                    amountPesewas: Math.round((Number(ghs) || 0) * 100),
                  }))
                  .filter((i) => i.amountPesewas > 0);
                try {
                  await financeSaveFeeStructure({
                    schoolId: feed.school.id,
                    yearId: strYearId,
                    termId: strTermId,
                    levelId: strLevelId || undefined,
                    classId: strClassId || undefined,
                    name: strName,
                    studentType: strStudentType,
                    dueOn: strDueOn || undefined,
                    status: 'active',
                    items,
                  });
                  setStrName('');
                  setStrAmounts({});
                  await onRefresh();
                  onToast('Fee structure saved.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Unable to save structure', 'error');
                }
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Save Active Fee Structure
            </button>
          </section>

          <section className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
              <h2 className="text-base font-semibold text-neutral-950">
                Bulk Generate Class Bills
              </h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  value={genStructureId}
                  onChange={(e) => setGenStructureId(e.target.value)}
                  className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
                >
                  <option value="">Select Fee Structure…</option>
                  {feed.feeStructures.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.termName} · {formatMoney(s.totalPesewas)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!genStructureId || genClassIds.length === 0}
                  onClick={async () => {
                    try {
                      const cnt = await financeGenerateBills(genStructureId, genClassIds);
                      await onRefresh();
                      onToast(`Generated bill lines (${cnt} rows added).`);
                    } catch (err) {
                      onToast(
                        err instanceof Error ? err.message : 'Bill generation failed',
                        'error',
                      );
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
                >
                  Generate Bills ({genClassIds.length} Class{genClassIds.length === 1 ? '' : 'es'})
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {feed.classes.map((c) => {
                  const selected = genClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setGenClassIds((prev) =>
                          prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                        )
                      }
                      className={`px-3 py-1 rounded-xl text-xs cursor-pointer ${
                        selected
                          ? 'bg-slate-900 text-white font-semibold'
                          : 'bg-[#f1f5f9] border border-slate-200 text-slate-700'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
              <h2 className="text-base font-semibold text-neutral-950">
                Active &amp; Draft Fee Structures ({feed.feeStructures.length})
              </h2>
              {feed.feeStructures.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500">
                  No fee structures created yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {feed.feeStructures.map((s) => (
                    <div
                      key={s.id}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-neutral-950">{s.name}</div>
                          <div className="text-neutral-500">
                            {s.academicYearName} · {s.termName} · {s.levelName} ·{' '}
                            {s.studentType.toUpperCase()}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-neutral-950">
                            {formatMoney(s.totalPesewas)}
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-semibold uppercase">
                            {s.status}
                          </span>
                        </div>
                      </div>
                      {s.items.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.items.map((it) => (
                            <span
                              key={it.id}
                              className="px-2.5 py-0.5 rounded-full bg-white text-[11px]"
                            >
                              {it.feeItemName}: {formatMoney(it.amountPesewas)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export const BillsAndStatementsView: React.FC<{
  feed: FinanceWorkspaceFeed;
  searchQuery: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ feed, searchQuery, onRefresh, onToast }) => {
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [adjKind, setAdjKind] = useState<'discount' | 'waiver' | 'charge'>('discount');
  const [adjAmountGhs, setAdjAmountGhs] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [statementStudentId, setStatementStudentId] = useState<string | null>(null);

  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return feed.bills.filter(
      (b) =>
        !q ||
        b.billNo.toLowerCase().includes(q) ||
        b.studentName.toLowerCase().includes(q) ||
        b.admissionNo.toLowerCase().includes(q),
    );
  }, [feed.bills, searchQuery]);

  const statementStudent = statementStudentId
    ? (feed.students.find((s) => s.id === statementStudentId) ?? null)
    : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] sm:text-[26px] font-semibold text-slate-950 tracking-[-0.02em]">
          Student Bills &amp; Statements
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Check how much each student owes, view or print their official fee statement, or request a
          discount or fee adjustment.
        </p>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 space-y-3">
        {filteredBills.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-500">
            No bills issued yet. Configure a fee structure and click Generate Bills.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-100 text-neutral-500">
                  <th className="py-2 pr-3">Bill #</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3">Class / Term</th>
                  <th className="py-2 px-3">Billed</th>
                  <th className="py-2 px-3">Verified Paid</th>
                  <th className="py-2 px-3">Balance</th>
                  <th className="py-2 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredBills.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-neutral-950">
                      {b.billNo}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-neutral-950">{b.studentName}</div>
                      <div className="text-[11px] text-neutral-500">{b.admissionNo}</div>
                    </td>
                    <td className="py-2.5 px-3 text-neutral-600">
                      {b.className} · {b.termName}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{formatMoney(b.billedPesewas)}</td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-900 font-semibold">
                      {formatMoney(b.paidPesewas)}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums font-bold">
                      {formatMoney(b.balancePesewas)}
                    </td>
                    <td className="py-2.5 pl-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setStatementStudentId(b.studentId)}
                        className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200 hover:bg-neutral-200 font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <FileText className="w-3 h-3" /> Statement
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBillId(b.id)}
                        className="px-3 py-1 rounded-xl bg-slate-900 text-white font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Scale className="w-3 h-3" /> Adjust
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedBillId && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setSelectedBillId(null)}
        >
          <div
            role="dialog"
            aria-label="Request Bill Adjustment"
            className="portal-modal-enter w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-neutral-950">
                Request Discount / Waiver / Charge
              </h3>
              <button
                type="button"
                onClick={() => setSelectedBillId(null)}
                className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-neutral-500">
              Adjustments preserve the original bill and require Director approval before taking
              effect.
            </p>
            <select
              value={adjKind}
              onChange={(e) => setAdjKind(e.target.value as 'discount' | 'waiver' | 'charge')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            >
              <option value="discount">Discount (Scholarship / Sibling)</option>
              <option value="waiver">Fee Waiver</option>
              <option value="charge">Additional Charge (Fine / Levy)</option>
            </select>
            <input
              type="number"
              min={0}
              step="0.01"
              value={adjAmountGhs}
              onChange={(e) => setAdjAmountGhs(e.target.value)}
              placeholder="Amount (GH₵)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <textarea
              rows={3}
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Required reason for audit & Director review..."
              className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <button
              type="button"
              disabled={!adjAmountGhs || adjReason.trim().length < 4}
              onClick={async () => {
                try {
                  await financeRequestAdjustment({
                    schoolId: feed.school.id,
                    billId: selectedBillId,
                    kind: adjKind,
                    amountPesewas: Math.round((Number(adjAmountGhs) || 0) * 100),
                    reason: adjReason,
                  });
                  setSelectedBillId(null);
                  setAdjAmountGhs('');
                  setAdjReason('');
                  await onRefresh();
                  onToast('Adjustment request submitted to Director.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Request failed', 'error');
                }
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold cursor-pointer disabled:opacity-45"
            >
              Submit Adjustment Request
            </button>
          </div>
        </div>
      )}

      {statementStudent && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setStatementStudentId(null)}
        >
          <div
            role="dialog"
            aria-label="Student Fee Statement"
            className="portal-modal-enter w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                  {feed.school.name} · Official Fee Statement
                </p>
                <h3 className="text-lg font-bold text-neutral-950">{statementStudent.fullName}</h3>
                <p className="text-neutral-500">
                  {statementStudent.admissionNo} · {statementStudent.className} · Guardian:{' '}
                  {statementStudent.primaryGuardianName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatementStudentId(null)}
                className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-neutral-500">Total Billed</div>
                <div className="text-sm font-bold text-neutral-950">
                  {formatMoney(statementStudent.billedPesewas)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-neutral-500">Verified Paid</div>
                <div className="text-sm font-bold text-slate-950">
                  {formatMoney(statementStudent.paidPesewas)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-neutral-500">Net Balance</div>
                <div className="text-sm font-bold text-neutral-950">
                  {formatMoney(statementStudent.balancePesewas)}
                </div>
              </div>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {feed.payments
                .filter((p) => p.studentId === statementStudent.id)
                .map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between"
                  >
                    <span>
                      {p.method.toUpperCase()} {p.receiptNo ? `(${p.receiptNo})` : ''} · {p.status}
                    </span>
                    <span className="font-semibold">{formatMoney(p.amountPesewas)}</span>
                  </div>
                ))}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-950 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print Statement
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
