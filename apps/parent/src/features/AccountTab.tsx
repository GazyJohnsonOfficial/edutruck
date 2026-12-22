import React, { useState } from 'react';
import type { ParentFeed, ParentPreferences } from '../types/parent';
import { parentRpc } from '../lib/parent-api';
import {
  clearParentOfflineData,
  estimateCachedBytes,
  getStoredPin,
  setStoredPin,
} from '../lib/offline-cache';
import type { InstallPromptEvent } from '../components/AuthOnboarding';

export const AccountTab: React.FC<{
  feed: ParentFeed;
  installPrompt: InstallPromptEvent | null;
  hideAmounts: boolean;
  onToggleHideAmounts: () => void;
  onRefresh: () => Promise<void>;
  onSignOutThisDevice: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}> = ({
  feed,
  installPrompt,
  hideAmounts,
  onToggleHideAmounts,
  onRefresh,
  onSignOutThisDevice,
  onToast,
}) => {
  const [prefs, setPrefs] = useState<ParentPreferences>(feed.preferences);
  const [newPin, setNewPin] = useState('');
  const [hasPin, setHasPin] = useState(() => Boolean(getStoredPin()));
  const [problemNote, setProblemNote] = useState('');
  const [cachedBytes, setCachedBytes] = useState(() => estimateCachedBytes());
  const school = feed.schools[0];

  const savePrefs = async (next: ParentPreferences) => {
    setPrefs(next);
    try {
      await parentRpc('parent_update_preferences', { p_preferences: next });
      await onRefresh();
      onToast('Preferences saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save settings', 'error');
    }
  };

  return (
    <div className="space-y-3.5 text-xs">
      {/* Guardian Profile */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-base font-bold text-slate-950">{feed.profile.fullName}</h1>
            <div className="text-slate-500">Registered Phone: {feed.profile.phone} (Read-only)</div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-semibold text-[10.5px]">
            Verified SMS
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          For account security, phone number changes are handled directly by the school office after
          an identity check.
        </p>
      </section>

      {/* PWA Install Prompt */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-950">
          Install Phone App (Android &amp; iPhone)
        </h2>
        {installPrompt ? (
          <button
            type="button"
            onClick={() => void installPrompt.prompt()}
            className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
          >
            Add EduTrack to Home Screen
          </button>
        ) : (
          <p className="text-slate-600 leading-relaxed">
            <strong>Android Chrome:</strong> Tap menu (⋮) → <em>Install app</em>.{' '}
            <strong>iPhone Safari:</strong> Tap Share → <em>Add to Home Screen</em>.
          </p>
        )}
      </section>

      {/* App Lock & Privacy */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-slate-950">App Lock &amp; Privacy</h2>
        <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 cursor-pointer">
          <span>Hide fee figures &amp; averages right now</span>
          <input
            type="checkbox"
            checked={hideAmounts}
            onChange={onToggleHideAmounts}
            className="w-4 h-4 accent-slate-900"
          />
        </label>
        <div className="flex gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
            placeholder={hasPin ? 'Change 4-digit PIN' : 'Set 4-digit PIN lock'}
            className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
          />
          <button
            type="button"
            disabled={newPin.length !== 4}
            onClick={() => {
              setStoredPin(newPin);
              setHasPin(true);
              setNewPin('');
              void savePrefs({ ...prefs, appLockEnabled: true });
            }}
            className="px-4 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            Save PIN
          </button>
        </div>
        {hasPin && (
          <button
            type="button"
            onClick={() => {
              setStoredPin(null);
              setHasPin(false);
              void savePrefs({ ...prefs, appLockEnabled: false });
            }}
            className="text-rose-600 font-semibold cursor-pointer"
          >
            Remove App Lock PIN
          </button>
        )}
      </section>

      {/* Notifications & Quiet Hours */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-950">Notifications &amp; Quiet Hours</h2>
        {(
          [
            ['absence', 'Child marked absent'],
            ['late', 'Child arrived late'],
            ['results', 'Report card published'],
            ['fees_due', 'Fees due & overdue reminders'],
            ['payment_success', 'Payment verification & receipt'],
            ['notices', 'New school & class notices'],
            ['messages', 'Replies from teachers & office'],
          ] as const
        ).map(([k, label]) => (
          <label
            key={k}
            className="flex items-center justify-between p-2 rounded-xl bg-slate-50 cursor-pointer"
          >
            <span>{label}</span>
            <input
              type="checkbox"
              checked={prefs.notifyPrefs[k]}
              onChange={(e) =>
                void savePrefs({
                  ...prefs,
                  notifyPrefs: { ...prefs.notifyPrefs, [k]: e.target.checked },
                })
              }
              className="w-4 h-4 accent-slate-900"
            />
          </label>
        ))}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="space-y-1">
            <span className="text-slate-500">Quiet Start</span>
            <input
              type="time"
              value={prefs.quietHoursStart}
              onChange={(e) => void savePrefs({ ...prefs, quietHoursStart: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Quiet End</span>
            <input
              type="time"
              value={prefs.quietHoursEnd}
              onChange={(e) => void savePrefs({ ...prefs, quietHoursEnd: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </label>
        </div>
      </section>

      {/* Low Data & Offline Storage */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-950">Data Use &amp; Offline Storage</h2>
        <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 cursor-pointer">
          <span>Low-Data Mode (lighter images &amp; lists)</span>
          <input
            type="checkbox"
            checked={prefs.lowDataMode}
            onChange={(e) => void savePrefs({ ...prefs, lowDataMode: e.target.checked })}
            className="w-4 h-4 accent-slate-900"
          />
        </label>
        <div className="flex items-center justify-between text-slate-600 pt-1">
          <span>Saved offline cache: {(cachedBytes / 1024).toFixed(1)} KB</span>
          <button
            type="button"
            onClick={() => {
              clearParentOfflineData();
              setCachedBytes(0);
              onToast('Offline saved data cleared.');
            }}
            className="text-rose-600 font-semibold cursor-pointer"
          >
            Clear Saved Data
          </button>
        </div>
      </section>

      {/* Active Devices & Sign Out */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-950">
          Signed-In Phones &amp; Devices ({feed.devices.length})
        </h2>
        {feed.devices.map((d) => (
          <div
            key={d.id}
            className="p-2.5 rounded-xl bg-slate-50 flex justify-between items-center"
          >
            <div>
              <div className="font-semibold text-slate-900">{d.deviceLabel}</div>
              <div className="text-[10.5px] text-slate-500">
                Active {new Date(d.lastActiveAt).toLocaleDateString()}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await parentRpc('parent_signout_device', { p_device_id: d.id });
                await onRefresh();
                onToast('Device removed.');
              }}
              className="text-rose-600 font-semibold cursor-pointer"
            >
              Remove
            </button>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => void onSignOutThisDevice()}
            className="py-2.5 rounded-xl bg-rose-50 text-rose-700 font-semibold cursor-pointer"
          >
            Sign Out
          </button>
          <button
            type="button"
            onClick={async () => {
              await parentRpc('parent_signout_device', { p_device_id: null });
              await onSignOutThisDevice();
            }}
            className="py-2.5 rounded-xl bg-rose-600 text-white font-semibold cursor-pointer"
          >
            Sign Out All Devices
          </button>
        </div>
      </section>

      {/* Contact School, Help & Report Problem */}
      <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
        <h2 className="text-sm font-bold text-slate-950">School Support &amp; Help</h2>
        {school && (
          <div className="p-2.5 rounded-xl bg-slate-50 text-slate-600">
            <strong>{school.name}</strong>
            {school.phone ? ` · ${school.phone}` : ''}
            {school.email ? ` · ${school.email}` : ''}
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={problemNote}
            onChange={(e) => setProblemNote(e.target.value)}
            placeholder="Describe a problem or feedback..."
            className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
          <button
            type="button"
            disabled={problemNote.trim().length < 4 || !school?.id}
            onClick={async () => {
              if (!school?.id) return;
              await parentRpc('parent_send_message', {
                p_school: school.id,
                p_student_id: feed.children[0]?.id ?? null,
                p_subject: 'Parent App Support Report',
                p_body: problemNote.trim(),
              });
              setProblemNote('');
              onToast('Problem report sent to school support.');
            }}
            className="px-4 py-2 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            Report
          </button>
        </div>
        <p className="text-[10.5px] text-slate-400 pt-1">
          EduTrack Parent PWA v1.0 · Your data is strictly scoped to verified guardian-child links.
        </p>
      </section>
    </div>
  );
};
