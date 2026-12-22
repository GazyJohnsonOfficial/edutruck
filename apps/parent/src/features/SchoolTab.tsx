import React, { useState } from 'react';
import type { ParentChild, ParentFeed } from '../types/parent';
import { parentRpc } from '../lib/parent-api';
import {
  getOfflineDrafts,
  queueOfflineDraft,
  type OfflineMessageDraft,
} from '../lib/offline-cache';

export const SchoolTab: React.FC<{
  feed: ParentFeed;
  activeChildren: ParentChild[];
  initialSubTab?: 'notices' | 'messages' | 'calendar' | 'requests';
  prefillMessage?: { subject: string; studentId?: string } | null;
  onClearPrefill?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({
  feed,
  activeChildren,
  initialSubTab = 'notices',
  prefillMessage = null,
  onClearPrefill,
  onRefresh,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'notices' | 'messages' | 'calendar' | 'requests'>(
    initialSubTab,
  );
  const [noticeSearch, setNoticeSearch] = useState('');

  // Message state
  const [msgSubject, setMsgSubject] = useState(prefillMessage?.subject ?? '');
  const [msgBody, setMsgBody] = useState('');
  const [msgStudentId, setMsgStudentId] = useState(
    prefillMessage?.studentId ?? activeChildren[0]?.id ?? '',
  );
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineMessageDraft[]>(() =>
    getOfflineDrafts(),
  );

  // Meeting state
  const [meetRole, setMeetRole] = useState<'class_teacher' | 'headteacher' | 'accountant'>(
    'class_teacher',
  );
  const [meetDate, setMeetDate] = useState('');
  const [meetTime, setMeetTime] = useState('09:00');
  const [meetReason, setMeetReason] = useState('');

  // Consent state
  const [consentCode, setConsentCode] = useState('');

  // Letter & Collector state
  const [letterType, setLetterType] = useState<
    'enrolment_confirmation' | 'introduction_letter' | 'attendance_letter'
  >('enrolment_confirmation');
  const [letterNote, setLetterNote] = useState('');
  const [colName, setColName] = useState('');
  const [colRel, setColRel] = useState('Aunt / Uncle');
  const [colPhone, setColPhone] = useState('+233');
  const [colFrom, setColFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [colTo, setColTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [orderBusy, setOrderBusy] = useState(false);

  const defaultChild = activeChildren[0] ?? feed.children[0] ?? null;
  const schoolId = defaultChild?.schoolId ?? feed.schools[0]?.id ?? '';
  const storeEnabled = feed.schools[0]?.enableStore !== false;
  const storeProducts = (feed.storeProducts ?? []).filter(
    (p) => !schoolId || p.schoolId === schoolId,
  );
  const storeOrders = feed.storeOrders ?? [];
  const basketLines = Object.entries(basket)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ prod: storeProducts.find((p) => p.id === id), qty }))
    .filter((x): x is { prod: NonNullable<typeof x.prod>; qty: number } => Boolean(x.prod));
  const basketTotal = basketLines.reduce((s, x) => s + x.prod.pricePesewas * x.qty, 0);

  const filteredNotices = feed.notices.filter(
    (n) =>
      !noticeSearch.trim() ||
      n.subject.toLowerCase().includes(noticeSearch.trim().toLowerCase()) ||
      n.body.toLowerCase().includes(noticeSearch.trim().toLowerCase()),
  );

  const exportCalendarIcs = (ev: ParentFeed['events'][number]) => {
    const dt = ev.eventDate.replace(/-/g, '');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `DTSTART;VALUE=DATE:${dt}`,
      `SUMMARY:${ev.title}`,
      `DESCRIPTION:${ev.description || ev.title}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ev.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-4 gap-1 bg-slate-200/70 p-1 rounded-2xl text-[11px] font-medium">
        {[
          { id: 'notices', label: 'Notices' },
          { id: 'messages', label: 'Messages' },
          { id: 'calendar', label: 'Calendar' },
          { id: 'requests', label: 'Requests' },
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

      {subTab === 'notices' && (
        <div className="space-y-3 text-xs">
          <input
            type="text"
            value={noticeSearch}
            onChange={(e) => setNoticeSearch(e.target.value)}
            placeholder="Search school or class notices..."
            className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 outline-hidden"
          />
          {filteredNotices.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center text-slate-500">
              No school notices found.
            </div>
          ) : (
            filteredNotices.map((n) => (
              <section
                key={n.id}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-950">{n.subject}</div>
                    <div className="text-[11px] text-slate-500">
                      From {n.senderName} · {new Date(n.sentAt).toLocaleDateString()}
                    </div>
                  </div>
                  {!n.acknowledged && (
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600 mt-1 shrink-0" />
                  )}
                </div>
                <p className="text-slate-700 leading-relaxed">{n.body}</p>
                {!n.acknowledged ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await parentRpc('parent_acknowledge_notice', {
                        p_school: n.schoolId,
                        p_notice_id: n.id,
                      });
                      await onRefresh();
                      onToast('Notice acknowledged.');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                  >
                    Mark as Read / Acknowledge
                  </button>
                ) : (
                  <span className="inline-block text-[10.5px] font-semibold text-emerald-700">
                    Acknowledged
                  </span>
                )}
              </section>
            ))
          )}
        </div>
      )}

      {subTab === 'messages' && (
        <div className="space-y-3 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!schoolId) return;
              if (typeof navigator !== 'undefined' && !navigator.onLine) {
                const next = queueOfflineDraft({
                  schoolId,
                  studentId: msgStudentId || defaultChild?.id || null,
                  subject: msgSubject.trim() || 'Parent Message',
                  body: msgBody.trim(),
                });
                setOfflineDrafts(next);
                setMsgSubject('');
                setMsgBody('');
                onClearPrefill?.();
                onToast('Saved offline — will send automatically when back online.');
                return;
              }
              try {
                await parentRpc('parent_send_message', {
                  p_school: schoolId,
                  p_student_id: msgStudentId || defaultChild?.id || null,
                  p_subject: msgSubject.trim() || 'Parent Message',
                  p_body: msgBody.trim(),
                });
                setMsgSubject('');
                setMsgBody('');
                onClearPrefill?.();
                await onRefresh();
                onToast('Message sent to school office / teacher.');
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to send message', 'error');
              }
            }}
            className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5"
          >
            <h2 className="text-sm font-bold text-slate-950">Message School / Class Teacher</h2>
            <p className="text-[11px] text-slate-500">
              Office hours: Mon–Fri 7:30 AM – 4:00 PM · Quiet hours{' '}
              {feed.preferences.quietHoursStart}–{feed.preferences.quietHoursEnd}.
            </p>
            {feed.children.length > 0 && (
              <select
                value={msgStudentId || defaultChild?.id || ''}
                onChange={(e) => setMsgStudentId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                {feed.children.map((c) => (
                  <option key={c.id} value={c.id}>
                    Regarding: {c.fullName} ({c.className})
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="Subject (e.g. Question for Class Teacher or Bursar)"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <textarea
              rows={3}
              required
              minLength={2}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Write your message..."
              className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-[#0f172a] text-white font-semibold cursor-pointer"
            >
              Send Message
            </button>
          </form>

          {offlineDrafts.length > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950">
              {offlineDrafts.length} offline draft message(s) waiting for network connection.
            </div>
          )}

          {feed.messages.map((m) => (
            <section
              key={m.id}
              className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2"
            >
              <div className="flex justify-between font-bold text-slate-950">
                <span>{m.subject}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] uppercase">
                  {m.status}
                </span>
              </div>
              <p className="text-slate-700">{m.body}</p>
              {m.replies.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-0.5"
                >
                  <div className="font-semibold text-slate-900">{r.senderName}</div>
                  <p className="text-slate-700">{r.body}</p>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {subTab === 'calendar' && (
        <div className="space-y-3 text-xs">
          <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-950">School Calendar &amp; Events</h2>
            {feed.events.length === 0 ? (
              <p className="text-slate-500">No upcoming events posted yet.</p>
            ) : (
              feed.events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-950">{ev.title}</div>
                    <div className="text-slate-500">
                      {ev.eventDate} · {ev.eventType}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportCalendarIcs(ev)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-semibold cursor-pointer"
                  >
                    + Phone Cal
                  </button>
                </div>
              ))
            )}
          </section>

          {feed.consentForms.length > 0 && defaultChild && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-slate-950">Forms &amp; Consents</h2>
              {feed.consentForms.map((cf) => {
                const signed = cf.signedStudents.includes(defaultChild.id);
                return (
                  <div
                    key={cf.id}
                    className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="font-bold text-slate-950">{cf.title}</div>
                    <p className="text-slate-600">{cf.description}</p>
                    {signed ? (
                      <span className="text-emerald-700 font-bold">
                        Signed for {defaultChild.fullName}
                      </span>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={consentCode}
                          onChange={(e) => setConsentCode(e.target.value)}
                          placeholder="Confirm initials / code"
                          className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await parentRpc('parent_sign_consent_form', {
                              p_school: defaultChild.schoolId,
                              p_form_id: cf.id,
                              p_student_id: defaultChild.id,
                              p_confirm_code: consentCode || 'OK',
                            });
                            setConsentCode('');
                            await onRefresh();
                            onToast('Form signed.');
                          }}
                          className="px-4 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                        >
                          Sign
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {defaultChild && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await parentRpc('parent_request_meeting', {
                    p_school: defaultChild.schoolId,
                    p_student_id: defaultChild.id,
                    p_with_role: meetRole,
                    p_preferred_date: meetDate,
                    p_preferred_time: meetTime,
                    p_reason: meetReason,
                  });
                  setMeetReason('');
                  await onRefresh();
                  onToast('Meeting request sent.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'Request failed', 'error');
                }
              }}
              className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5"
            >
              <h2 className="text-sm font-bold text-slate-950">
                Request Teacher / Headteacher Meeting
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={meetRole}
                  onChange={(e) => setMeetRole(e.target.value as typeof meetRole)}
                  className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <option value="class_teacher">Class Teacher</option>
                  <option value="headteacher">Headteacher</option>
                  <option value="accountant">Accountant</option>
                </select>
                <input
                  type="date"
                  required
                  value={meetDate}
                  onChange={(e) => setMeetDate(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
                <input
                  type="time"
                  value={meetTime}
                  onChange={(e) => setMeetTime(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>
              <input
                type="text"
                required
                minLength={3}
                value={meetReason}
                onChange={(e) => setMeetReason(e.target.value)}
                placeholder="Reason for meeting..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
              >
                Send Meeting Request
              </button>
            </form>
          )}
        </div>
      )}

      {subTab === 'requests' && (
        <div className="space-y-3 text-xs">
          {!defaultChild ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 text-center text-slate-500">
              Requests become available after your child link is verified.
            </div>
          ) : (
            <>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await parentRpc('parent_request_letter', {
                      p_school: defaultChild.schoolId,
                      p_student_id: defaultChild.id,
                      p_letter_type: letterType,
                      p_note: letterNote || null,
                    });
                    setLetterNote('');
                    await onRefresh();
                    onToast('Official letter request sent to school office.');
                  } catch (err) {
                    onToast(
                      err instanceof Error ? err.message : 'Unable to submit request',
                      'error',
                    );
                  }
                }}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5"
              >
                <h2 className="text-sm font-bold text-slate-950">Request an Official Letter</h2>
                <select
                  value={letterType}
                  onChange={(e) => setLetterType(e.target.value as typeof letterType)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <option value="enrolment_confirmation">Confirmation of Enrolment</option>
                  <option value="introduction_letter">Introduction Letter</option>
                  <option value="attendance_letter">Attendance Certificate</option>
                </select>
                <input
                  type="text"
                  value={letterNote}
                  onChange={(e) => setLetterNote(e.target.value)}
                  placeholder="Recipient / purpose (optional)"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                >
                  Request Letter
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await parentRpc('parent_request_collector', {
                      p_school: defaultChild.schoolId,
                      p_student_id: defaultChild.id,
                      p_name: colName,
                      p_relationship: colRel,
                      p_phone: colPhone,
                      p_valid_from: colFrom,
                      p_valid_to: colTo,
                    });
                    setColName('');
                    await onRefresh();
                    onToast('Pickup collector request submitted for school approval.');
                  } catch (err) {
                    onToast(
                      err instanceof Error ? err.message : 'Unable to request collector',
                      'error',
                    );
                  }
                }}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5"
              >
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold text-slate-950">Authorise Pickup Collector</h2>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold">
                    Gate Safety
                  </span>
                </div>
                <p className="text-slate-500">
                  Approved collectors appear at school gate verification.
                </p>
                <input
                  type="text"
                  required
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="Collector full name"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={colRel}
                    onChange={(e) => setColRel(e.target.value)}
                    placeholder="Relationship"
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                  <input
                    type="tel"
                    required
                    value={colPhone}
                    onChange={(e) => setColPhone(e.target.value)}
                    placeholder="+233..."
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={colFrom}
                    onChange={(e) => setColFrom(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                  <input
                    type="date"
                    value={colTo}
                    onChange={(e) => setColTo(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                >
                  Submit Collector Request
                </button>
              </form>

              {storeEnabled && (
                <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-slate-950">School Store</h3>
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                      {storeProducts.length} items
                    </span>
                  </div>
                  {storeProducts.length === 0 ? (
                    <p className="text-slate-500">No active store items in stock right now.</p>
                  ) : (
                    <div className="space-y-2">
                      {storeProducts.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-slate-900">{p.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {p.category} · {p.stockQty} left · GH₵{' '}
                              {(p.pricePesewas / 100).toFixed(2)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setBasket((b) => ({
                                  ...b,
                                  [p.id]: Math.max(0, (b[p.id] ?? 0) - 1),
                                }))
                              }
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-bold"
                            >
                              −
                            </button>
                            <span className="w-5 text-center font-bold">{basket[p.id] ?? 0}</span>
                            <button
                              type="button"
                              disabled={p.stockQty <= (basket[p.id] ?? 0)}
                              onClick={() =>
                                setBasket((b) => ({ ...b, [p.id]: (b[p.id] ?? 0) + 1 }))
                              }
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-bold disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}

                      {basketLines.length > 0 && defaultChild && (
                        <button
                          type="button"
                          disabled={orderBusy}
                          onClick={async () => {
                            setOrderBusy(true);
                            try {
                              await parentRpc('parent_place_store_order', {
                                p_school: schoolId,
                                p_student_id: defaultChild.id,
                                p_items: basketLines.map((l) => ({
                                  product_id: l.prod.id,
                                  qty: l.qty,
                                })),
                                p_payment_mode: 'pay_on_pickup',
                              });
                              setBasket({});
                              onToast('Store pickup order placed!');
                              await onRefresh();
                            } catch (err) {
                              onToast(
                                err instanceof Error ? err.message : 'Unable to place order',
                                'error',
                              );
                            } finally {
                              setOrderBusy(false);
                            }
                          }}
                          className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
                        >
                          {orderBusy
                            ? 'Placing order...'
                            : `Place Pickup Order · GH₵ ${(basketTotal / 100).toFixed(2)}`}
                        </button>
                      )}
                    </div>
                  )}

                  {storeOrders.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        My Store Orders
                      </div>
                      {storeOrders.map((o) => (
                        <div
                          key={o.id}
                          className="p-2.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {o.orderNo} · {o.studentName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {o.items.map((i) => `${i.qty}× ${i.productName}`).join(', ')} · GH₵{' '}
                              {(o.totalPesewas / 100).toFixed(2)}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold capitalize">
                            {o.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
