import React from 'react';
import type { ParentChild, ParentFeed, ParentTab } from '../types/parent';
import { formatMoney } from '../lib/offline-cache';

export const HomeTab: React.FC<{
  feed: ParentFeed;
  activeChildren: ParentChild[];
  hideAmounts: boolean;
  onNavigate: (tab: ParentTab, hint?: string) => void;
  onOpenRequestLink: () => void;
}> = ({ feed, activeChildren, hideAmounts, onNavigate, onOpenRequestLink }) => {
  const firstName = feed.profile.fullName.split(' ')[0] || 'Parent';
  const school = feed.schools[0];

  if (feed.children.length === 0) {
    return (
      <div className="space-y-4 py-2">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            {school?.name ?? 'School Verification'}
          </div>
          <h1 className="text-xl font-bold text-slate-950">Welcome, {firstName}</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your phone number ({feed.profile.phone}) is verified, and the school is confirming your
            child link. For safety, child details appear only after office verification.
          </p>
          <button
            type="button"
            onClick={onOpenRequestLink}
            className="w-full py-3 rounded-2xl bg-[#0f172a] text-white text-xs font-semibold cursor-pointer"
          >
            Request to Link a Child
          </button>
        </div>

        {feed.pendingLinks.length > 0 && (
          <div className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-950">
              Pending Link Requests ({feed.pendingLinks.length})
            </h2>
            {feed.pendingLinks.map((pl) => (
              <div
                key={pl.id}
                className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">{pl.studentName}</div>
                  <div className="text-slate-500 capitalize">{pl.relationship}</div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold capitalize">
                  {pl.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const totalDue = activeChildren.reduce(
    (s, c) => s + Math.max(0, c.billedPesewas - c.paidPesewas),
    0,
  );
  const childIds = new Set(activeChildren.map((c) => c.id));
  const latestCard = feed.reportCards.find((rc) => childIds.has(rc.studentId));
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayAtt = feed.attendance.filter((a) => childIds.has(a.studentId) && a.date === todayIso);
  const pendingPayments = feed.payments.filter(
    (p) => childIds.has(p.studentId) && p.status === 'pending',
  );
  const unsignedForms = feed.consentForms.filter((cf) =>
    activeChildren.some((c) => !cf.signedStudents.includes(c.id)),
  );
  const unreadNotices = feed.notices.filter((n) => !n.acknowledged);

  return (
    <div className="space-y-3.5">
      {/* Greeting */}
      <div className="px-1">
        <h1 className="text-lg font-bold text-slate-950">Hello, {firstName}</h1>
        <p className="text-xs text-slate-500">
          {school?.currentTerm ? `${school.currentTerm} · ` : ''}
          {activeChildren.length === 1
            ? activeChildren[0]?.fullName
            : `${activeChildren.length} verified children`}
        </p>
      </div>

      {/* Fee Balance Card */}
      <section className="rounded-3xl bg-[#0f172a] text-white p-5 space-y-3 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
              {activeChildren.length > 1
                ? 'Combined Fee Balance'
                : `${activeChildren[0]?.fullName.split(' ')[0]}'s Balance`}
            </div>
            <div className="text-[28px] font-bold tracking-tight mt-0.5 tabular-nums">
              {formatMoney(totalDue, hideAmounts)}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10.5px] font-semibold text-amber-300">
            {totalDue === 0 ? 'Cleared' : 'Balance Due'}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onNavigate('fees', 'pay')}
            className="flex-1 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
          >
            {totalDue > 0 ? 'Pay Fees Now' : 'View Fees & Receipts'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('fees', 'receipts')}
            className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
          >
            Receipts
          </button>
        </div>
      </section>

      {/* Latest Report Card Banner */}
      {latestCard && (
        <button
          type="button"
          onClick={() => onNavigate('children', 'results')}
          className="w-full text-left rounded-3xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">
              Latest Report Card
            </div>
            <div className="text-sm font-bold text-slate-950 truncate mt-0.5">
              {latestCard.termName} · {latestCard.academicYearName}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {latestCard.isHeldForFees
                ? 'On hold pending fee clearance'
                : hideAmounts
                  ? 'Average hidden'
                  : `Average: ${latestCard.averageScore}%`}
            </div>
          </div>
          <span className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shrink-0">
            View
          </span>
        </button>
      )}

      {/* Quick Thumb Shortcuts */}
      <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-semibold">
        {[
          { label: 'Pay', tab: 'fees' as ParentTab, hint: 'pay' },
          { label: 'Results', tab: 'children' as ParentTab, hint: 'results' },
          { label: 'Attendance', tab: 'children' as ParentTab, hint: 'attendance' },
          { label: 'Message', tab: 'school' as ParentTab, hint: 'messages' },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.tab, item.hint)}
            className="py-3 px-2 rounded-2xl bg-white border border-slate-200 text-slate-900 active:scale-[0.98] cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Time-Sensitive Alerts */}
      {(pendingPayments.length > 0 || unsignedForms.length > 0) && (
        <section className="rounded-3xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-xs">
          <div className="font-bold text-amber-950">Needs Attention</div>
          {pendingPayments.map((pp) => (
            <button
              key={pp.id}
              type="button"
              onClick={() => onNavigate('fees', 'bills')}
              className="w-full p-2.5 rounded-2xl bg-white border border-amber-200 flex justify-between items-center cursor-pointer text-left"
            >
              <span>Pending payment ({pp.providerRef})</span>
              <span className="font-bold text-amber-900">Check →</span>
            </button>
          ))}
          {unsignedForms.map((cf) => (
            <button
              key={cf.id}
              type="button"
              onClick={() => onNavigate('school', 'calendar')}
              className="w-full p-2.5 rounded-2xl bg-white border border-amber-200 flex justify-between items-center cursor-pointer text-left"
            >
              <span>Form to sign: {cf.title}</span>
              <span className="font-bold text-amber-900">Sign →</span>
            </button>
          ))}
        </section>
      )}

      {/* Today's Attendance */}
      {todayAtt.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-950">Today&apos;s Attendance</h2>
            <button
              type="button"
              onClick={() => onNavigate('children', 'attendance')}
              className="text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Calendar →
            </button>
          </div>
          {todayAtt.map((a) => {
            const child = activeChildren.find((c) => c.id === a.studentId);
            return (
              <div
                key={a.id}
                className="p-2.5 rounded-2xl bg-slate-50 flex items-center justify-between text-xs"
              >
                <span className="font-semibold text-slate-900">{child?.fullName ?? 'Student'}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-bold capitalize">
                  {a.status}
                </span>
              </div>
            );
          })}
        </section>
      )}

      {/* Notices & Upcoming Preview */}
      <div className="space-y-3">
        <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-950">
              Latest Notices {unreadNotices.length > 0 ? `(${unreadNotices.length} new)` : ''}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('school', 'notices')}
              className="text-xs font-semibold text-slate-600 cursor-pointer"
            >
              All →
            </button>
          </div>
          {feed.notices.length === 0 ? (
            <p className="text-xs text-slate-500">No school notices posted yet.</p>
          ) : (
            feed.notices.slice(0, 2).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onNavigate('school', 'notices')}
                className="w-full text-left p-3 rounded-2xl bg-slate-50 flex items-start justify-between gap-2 text-xs cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-950 truncate">{n.subject}</div>
                  <div className="text-slate-500 truncate mt-0.5">{n.body}</div>
                </div>
                {!n.acknowledged && (
                  <span className="w-2 h-2 rounded-full bg-rose-600 mt-1.5 shrink-0" />
                )}
              </button>
            ))
          )}
        </section>

        <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-950">Upcoming Dates &amp; Messages</h2>
            <button
              type="button"
              onClick={() => onNavigate('school', 'calendar')}
              className="text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Open →
            </button>
          </div>
          {feed.events.length === 0 && feed.messages.length === 0 ? (
            <p className="text-xs text-slate-500">
              No upcoming school dates or message replies right now.
            </p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {feed.events.slice(0, 2).map((ev) => (
                <div key={ev.id} className="p-2.5 rounded-2xl bg-slate-50 flex justify-between">
                  <span className="font-semibold text-slate-900 truncate">{ev.title}</span>
                  <span className="text-slate-500 font-mono shrink-0">{ev.eventDate}</span>
                </div>
              ))}
              {feed.messages.slice(0, 1).map((m) => (
                <div key={m.id} className="p-2.5 rounded-2xl bg-slate-50 flex justify-between">
                  <span className="font-medium text-slate-800 truncate">Msg: {m.subject}</span>
                  <span className="text-slate-500 capitalize shrink-0">
                    {m.replies.length} reply
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
