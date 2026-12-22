import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Check,
  Mail,
  MessageSquare,
  Phone,
  Radio,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  deleteNotification,
  fetchCommsGatewayStatus,
  listNotifications,
  markNotificationRead,
  portalCommunicationFeed,
  portalMarkAllNotificationsRead,
  portalSendCommunication,
  portalSendDirectMessage,
} from '@edutrack/api-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';

export const PortalNotificationsDrawer: React.FC<{
  open: boolean;
  schoolId: string;
  accentClass: string;
  onClose: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ open, schoolId, accentClass, onClose, onToast }) => {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['portal-notifications', schoolId],
    queryFn: () => listNotifications(40),
    enabled: open && !!schoolId,
  });

  if (!open) return null;

  const items = q.data ?? [];
  const unreadCount = items.filter((n) => !n.read_at).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-label="Notifications Panel"
        className="portal-drawer-enter w-full max-w-md h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-950">Notifications</h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                  <Radio className="w-2.5 h-2.5 text-amber-600 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {unreadCount} unread alert(s) for your account
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await portalMarkAllNotificationsRead(schoolId);
                    await qc.invalidateQueries({ queryKey: ['portal-notifications', schoolId] });
                    await qc.invalidateQueries({
                      queryKey: ['portal-notifications-count', schoolId],
                    });
                    onToast('All notifications marked as read.');
                  } catch (err) {
                    onToast(
                      err instanceof Error ? err.message : 'Unable to mark notifications read',
                      'error',
                    );
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white cursor-pointer ${accentClass}`}
              >
                Mark All Read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {q.isLoading ? (
            <p className="py-10 text-center text-xs text-slate-500">Loading notifications…</p>
          ) : q.isError ? (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700"
            >
              {q.error instanceof Error ? q.error.message : 'Could not load notifications.'}
            </div>
          ) : items.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-medium text-slate-700">You are all caught up</p>
              <p className="text-[11px] text-slate-500">
                Real-time alerts, direct messages, and notices appear here automatically.
              </p>
            </div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-colors ${
                  n.read_at
                    ? 'bg-white border-slate-200'
                    : 'bg-slate-50 border-slate-300 shadow-2xs'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-slate-950">{n.title}</div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!n.read_at && (
                      <button
                        type="button"
                        title="Mark read"
                        onClick={async () => {
                          try {
                            await markNotificationRead(n.id);
                            await qc.invalidateQueries({
                              queryKey: ['portal-notifications', schoolId],
                            });
                            await qc.invalidateQueries({
                              queryKey: ['portal-notifications-count', schoolId],
                            });
                          } catch (err) {
                            onToast(
                              err instanceof Error ? err.message : 'Unable to mark read',
                              'error',
                            );
                          }
                        }}
                        className="p-1 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Delete notification"
                      onClick={async () => {
                        try {
                          await deleteNotification(n.id);
                          await qc.invalidateQueries({
                            queryKey: ['portal-notifications', schoolId],
                          });
                          await qc.invalidateQueries({
                            queryKey: ['portal-notifications-count', schoolId],
                          });
                        } catch (err) {
                          onToast(
                            err instanceof Error ? err.message : 'Unable to delete notification',
                            'error',
                          );
                        }
                      }}
                      className="p-1 rounded hover:bg-rose-50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {n.body && <p className="text-slate-600 leading-relaxed">{n.body}</p>}
                <p className="text-[10.5px] text-slate-400">
                  {new Date(n.created_at).toLocaleString()} · {n.type}
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};

export const PortalCommunicationDrawer: React.FC<{
  open: boolean;
  schoolId: string;
  accentClass: string;
  onClose: () => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({ open, schoolId, accentClass, onClose, onToast }) => {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<'notices' | 'direct' | 'deliveries'>('notices');

  const [channel, setChannel] = useState<'both' | 'in_app' | 'email' | 'sms'>('both');
  const [audience, setAudience] = useState<'staff' | 'parents' | 'all'>('staff');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const [dmRecipient, setDmRecipient] = useState('');
  const [dmSubject, setDmSubject] = useState('');
  const [dmBody, setDmBody] = useState('');
  const [dmEmailCopy, setDmEmailCopy] = useState(true);
  const [sendingDm, setSendingDm] = useState(false);

  const [gwStatus, setGwStatus] = useState({ smsGatewayReady: false, emailSmtpReady: false });

  const feedQ = useQuery({
    queryKey: ['portal-comms', schoolId],
    queryFn: () => portalCommunicationFeed(schoolId),
    enabled: open && !!schoolId,
  });

  useEffect(() => {
    if (!open) return;
    void fetchCommsGatewayStatus().then((st) => {
      setGwStatus({ smsGatewayReady: st.smsGatewayReady, emailSmtpReady: st.emailSmtpReady });
    });
  }, [open]);

  useEffect(() => {
    const first = feedQ.data?.staffRecipients?.[0]?.membershipId;
    if (!dmRecipient && first) {
      setDmRecipient(first);
    }
  }, [feedQ.data?.staffRecipients, dmRecipient]);

  if (!open) return null;

  const submitNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await portalSendCommunication({
        schoolId,
        channel,
        audience,
        subject: subject.trim(),
        body: body.trim(),
      });
      setSubject('');
      setBody('');
      await qc.invalidateQueries({ queryKey: ['portal-comms', schoolId] });
      await qc.invalidateQueries({ queryKey: ['portal-notifications', schoolId] });
      await qc.invalidateQueries({ queryKey: ['portal-notifications-count', schoolId] });
      const parts = [
        `${res.recipientCount} in-app`,
        res.emailQueuedCount ? `${res.emailQueuedCount} email` : null,
        res.smsQueuedCount ? `${res.smsQueuedCount} SMS` : null,
      ].filter(Boolean);
      onToast(
        `Communication dispatched (${parts.join(' · ') || `${res.queuedOutboxCount} queued`}).`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send notice', 'error');
    } finally {
      setSending(false);
    }
  };

  const submitDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmRecipient) return;
    setSendingDm(true);
    try {
      await portalSendDirectMessage({
        schoolId,
        recipientMembershipId: dmRecipient,
        subject: dmSubject.trim() || 'Direct Message',
        body: dmBody.trim(),
        notifyEmail: dmEmailCopy,
      });
      setDmSubject('');
      setDmBody('');
      await qc.invalidateQueries({ queryKey: ['portal-comms', schoolId] });
      await qc.invalidateQueries({ queryKey: ['portal-notifications', schoolId] });
      await qc.invalidateQueries({ queryKey: ['portal-notifications-count', schoolId] });
      onToast('Direct message sent in real time.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send direct message', 'error');
    } finally {
      setSendingDm(false);
    }
  };

  const stats = feedQ.data?.outboxStats;
  const deliveries = feedQ.data?.recentDeliveries ?? [];
  const staffList = feedQ.data?.staffRecipients ?? [];
  const directMessages = feedQ.data?.directMessages ?? [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-label="Communication Center"
        className="portal-drawer-enter w-full max-w-lg h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-950">Communication Center</h2>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                    <Radio className="w-2.5 h-2.5 text-amber-600 animate-pulse" />
                    Live
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Real-time SMS, Email, and direct staff messaging
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close communication center"
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl text-[11.5px] font-medium">
            {[
              { id: 'notices', label: 'Notices (SMS & Email)' },
              { id: 'direct', label: `Direct Chat (${directMessages.length})` },
              { id: 'deliveries', label: `Delivery Log (${deliveries.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'bg-white text-slate-950 font-semibold shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <Mail className="w-3.5 h-3.5 text-slate-700" /> Email SMTP
              </span>
              <span className="font-semibold text-slate-950">
                {gwStatus.emailSmtpReady ? 'Connected' : 'Dev Log Mode'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-950">
                <Phone className="w-3.5 h-3.5 text-amber-700" /> SMS Gateway
              </span>
              <span className="font-semibold text-amber-900">
                {gwStatus.smsGatewayReady ? 'Live API' : 'Pre-API Staging'}
              </span>
            </div>
          </div>

          {!gwStatus.smsGatewayReady && (
            <p className="text-[11px] text-amber-900 bg-amber-50/60 border border-amber-200/80 rounded-xl px-3 py-2">
              SMS carrier API is not connected yet. All SMS sends are still phone-validated, logged,
              and staged alongside instant Email &amp; In-App notifications.
            </p>
          )}

          {stats && (
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Email Sent</div>
                <div className="font-bold text-slate-950">{stats.emailSent ?? stats.sent}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">SMS Processed</div>
                <div className="font-bold text-slate-950">{stats.smsSent ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Failed / Pending</div>
                <div
                  className={`font-bold ${stats.failed > 0 ? 'text-rose-600' : 'text-slate-950'}`}
                >
                  {stats.failed} / {stats.pending}
                </div>
              </div>
            </div>
          )}

          {subTab === 'notices' && (
            <>
              <form
                onSubmit={(e) => void submitNotice(e)}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
              >
                <h3 className="font-semibold text-slate-950 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Broadcast Notice
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as 'staff' | 'parents' | 'all')}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                  >
                    <option value="staff">Audience: All Active Staff</option>
                    <option value="parents">Audience: Verified Parents</option>
                    <option value="all">Audience: Staff &amp; Parents</option>
                  </select>
                  <select
                    value={channel}
                    onChange={(e) =>
                      setChannel(e.target.value as 'both' | 'in_app' | 'email' | 'sms')
                    }
                    className="px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                  >
                    <option value="both">Email + SMS + In-App (Recommended)</option>
                    <option value="email">Email + In-App Only</option>
                    <option value="sms">SMS + In-App Only</option>
                    <option value="in_app">In-App Live Alert Only</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject / Heading (e.g. Monthly Payroll Schedule)"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                />
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write clear instructions or notice details..."
                  className="w-full p-3 rounded-xl bg-white border border-slate-200 outline-hidden"
                />
                <button
                  type="submit"
                  disabled={sending || subject.trim().length < 2 || body.trim().length < 3}
                  className={`w-full py-2.5 rounded-xl text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 ${accentClass}`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Dispatching…' : 'Send Email & SMS Notice'}</span>
                </button>
              </form>

              <div className="space-y-2 text-xs">
                <h3 className="font-semibold text-slate-950">
                  Recent Sent Notices ({feedQ.data?.notices.length ?? 0})
                </h3>
                {feedQ.isError ? (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700"
                  >
                    {feedQ.error instanceof Error
                      ? feedQ.error.message
                      : 'Unable to load notice history.'}
                  </div>
                ) : !feedQ.data || feedQ.data.notices.length === 0 ? (
                  <p className="py-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No notices dispatched yet.
                  </p>
                ) : (
                  feedQ.data.notices.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-950">{n.subject}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-semibold uppercase">
                          {n.audience}
                        </span>
                      </div>
                      <p className="text-slate-600">{n.body}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span className="text-[10.5px] text-slate-400">
                          By {n.senderName} · {n.recipientCount} recipient(s) ·{' '}
                          {new Date(n.sentAt).toLocaleString()}
                        </span>
                        <div className="flex gap-1">
                          {(n.channels ?? ['inapp']).map((ch) => (
                            <span
                              key={ch}
                              className="px-1.5 py-0.25 rounded bg-slate-100 text-slate-600 text-[9.5px] uppercase font-semibold"
                            >
                              {ch}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {subTab === 'direct' && (
            <>
              <form
                onSubmit={(e) => void submitDirect(e)}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
              >
                <h3 className="font-semibold text-slate-950 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" /> Message Colleague Directly
                </h3>
                <select
                  value={dmRecipient}
                  onChange={(e) => setDmRecipient(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                >
                  {staffList.length === 0 ? (
                    <option value="">No active colleagues found</option>
                  ) : (
                    staffList.map((st) => (
                      <option key={st.membershipId} value={st.membershipId}>
                        {st.fullName} ({st.roleNames})
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  value={dmSubject}
                  onChange={(e) => setDmSubject(e.target.value)}
                  placeholder="Topic (e.g. Fee clearance confirmation)"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 outline-hidden"
                />
                <textarea
                  rows={3}
                  required
                  minLength={2}
                  value={dmBody}
                  onChange={(e) => setDmBody(e.target.value)}
                  placeholder="Write direct message..."
                  className="w-full p-3 rounded-xl bg-white border border-slate-200 outline-hidden"
                />
                <label className="flex items-center gap-2 text-[11.5px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dmEmailCopy}
                    onChange={(e) => setDmEmailCopy(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Also send email notification copy to colleague
                </label>
                <button
                  type="submit"
                  disabled={sendingDm || !dmRecipient || dmBody.trim().length < 2}
                  className={`w-full py-2.5 rounded-xl text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 ${accentClass}`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingDm ? 'Sending…' : 'Send Real-Time Message'}</span>
                </button>
              </form>

              <div className="space-y-2 text-xs">
                <h3 className="font-semibold text-slate-950">
                  Direct Threads ({directMessages.length})
                </h3>
                {directMessages.length === 0 ? (
                  <p className="py-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No direct messages yet.
                  </p>
                ) : (
                  directMessages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-white border border-slate-200 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-950">{m.subject}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-semibold">
                          {m.isMine ? `To ${m.recipientName}` : `From ${m.senderName}`}
                        </span>
                      </div>
                      <p className="text-slate-600">{m.body}</p>
                      <p className="text-[10.5px] text-slate-400">
                        {new Date(m.createdAt).toLocaleString()} · {m.status}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {subTab === 'deliveries' && (
            <div className="space-y-2 text-xs">
              <h3 className="font-semibold text-slate-950 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> Recent Outbox Deliveries ({deliveries.length})
              </h3>
              {deliveries.length === 0 ? (
                <p className="py-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No email or SMS outbox dispatches recorded yet.
                </p>
              ) : (
                deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-xl bg-white border border-slate-200 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-950 truncate">
                        <span className="uppercase font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 mr-1.5">
                          {d.channel}
                        </span>
                        {d.toAddress}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          d.status === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : d.status === 'pending'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {d.gatewayState === 'awaiting_sms_api' ? 'SMS Staged' : d.status}
                      </span>
                    </div>
                    {d.lastError && <p className="text-[11px] text-rose-600">{d.lastError}</p>}
                    <p className="text-[10.5px] text-slate-400">
                      {d.templateKey} · {new Date(d.updatedAt || d.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
