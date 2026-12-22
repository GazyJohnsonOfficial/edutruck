import React, { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import type { ParentFeed, ParentTab } from './types/parent';
import {
  getParentFeed,
  getStoredSession,
  signOutParent,
  subscribeParentRealtime,
  type StoredParentSession,
} from './lib/parent-api';
import {
  flushOfflineDrafts,
  getSelectedChildId,
  getStoredPin,
  loadCachedFeed,
  saveCachedFeed,
  setSelectedChildId,
} from './lib/offline-cache';
import { AuthOnboarding, type InstallPromptEvent } from './components/AuthOnboarding';
import { MobileShell } from './components/MobileShell';
import { HomeTab } from './features/HomeTab';
import { ChildrenTab } from './features/ChildrenTab';
import { FeesTab } from './features/FeesTab';
import { SchoolTab } from './features/SchoolTab';
import { AccountTab } from './features/AccountTab';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

function ParentApp() {
  const [session, setSession] = useState<StoredParentSession | null>(() => getStoredSession());
  const [feed, setFeed] = useState<ParentFeed | null>(() => loadCachedFeed()?.feed ?? null);
  const [cachedAt, setCachedAt] = useState<string | null>(() => loadCachedFeed()?.savedAt ?? null);
  const [loading, setLoading] = useState<boolean>(
    () => Boolean(getStoredSession()) && !loadCachedFeed(),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const [activeTab, setActiveTab] = useState<ParentTab>('home');
  const [childSubHint, setChildSubHint] = useState<'overview' | 'attendance' | 'results'>(
    'overview',
  );
  const [feeSubHint, setFeeSubHint] = useState<'bills' | 'pay' | 'receipts' | 'statement'>('bills');
  const [schoolSubHint, setSchoolSubHint] = useState<
    'notices' | 'messages' | 'calendar' | 'requests'
  >('notices');
  const [prefillMsg, setPrefillMsg] = useState<{ subject: string; studentId?: string } | null>(
    null,
  );

  const [selectedChildId, setChildId] = useState<string>(() => getSelectedChildId());
  const [hideAmounts, setHideAmounts] = useState(false);
  const [locked, setLocked] = useState(() => Boolean(getStoredSession() && getStoredPin()));
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const lastActivityRef = useRef(Date.now());

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4000);
  }, []);

  const refreshFeed = useCallback(async () => {
    if (!getStoredSession()) return;
    setRefreshing(true);
    try {
      await flushOfflineDrafts();
      const fresh = await getParentFeed();
      setFeed(fresh);
      const saved = saveCachedFeed(fresh);
      setCachedAt(saved);
    } catch (err) {
      if (!feed) {
        showToast(err instanceof Error ? err.message : 'Unable to load school records', 'error');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [feed, showToast]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPromptEvent);
    };
    const onOnline = () => {
      setIsOffline(false);
      void refreshFeed();
    };
    const onOffline = () => setIsOffline(true);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshFeed]);

  useEffect(() => {
    if (!session) return;
    void refreshFeed();
    return subscribeParentRealtime(() => {
      void refreshFeed();
    });
  }, [session, refreshFeed]);

  // Privacy mask + inactivity auto-lock
  useEffect(() => {
    if (!session || !feed?.preferences.appLockEnabled) return;
    const mins = Math.max(1, feed.preferences.inactivityMinutes || 5);
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('touchstart', bump);
    window.addEventListener('click', bump);
    window.addEventListener('keydown', bump);
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current > mins * 60 * 1000) {
        setLocked(true);
      }
    }, 15000);
    return () => {
      window.removeEventListener('touchstart', bump);
      window.removeEventListener('click', bump);
      window.removeEventListener('keydown', bump);
      window.clearInterval(timer);
    };
  }, [session, feed?.preferences.appLockEnabled, feed?.preferences.inactivityMinutes]);

  const activeChildren = useMemo(() => {
    if (!feed) return [];
    if (selectedChildId === 'all' || !feed.children.some((c) => c.id === selectedChildId)) {
      return feed.children;
    }
    return feed.children.filter((c) => c.id === selectedChildId);
  }, [feed, selectedChildId]);

  const handleNavigate = (tab: ParentTab, hint?: string) => {
    if (
      tab === 'children' &&
      (hint === 'overview' || hint === 'attendance' || hint === 'results')
    ) {
      setChildSubHint(hint);
    }
    if (
      tab === 'fees' &&
      (hint === 'bills' || hint === 'pay' || hint === 'receipts' || hint === 'statement')
    ) {
      setFeeSubHint(hint);
    }
    if (
      tab === 'school' &&
      (hint === 'notices' || hint === 'messages' || hint === 'calendar' || hint === 'requests')
    ) {
      setSchoolSubHint(hint);
    }
    setActiveTab(tab);
  };

  if (!session) {
    return (
      <AuthOnboarding
        installPrompt={installPrompt}
        onAuthenticated={(s) => {
          setSession(s);
          setLocked(false);
          setLoading(true);
        }}
      />
    );
  }

  if (loading && !feed) {
    return (
      <div className="min-h-screen w-full max-w-[460px] mx-auto bg-white sm:my-3 sm:rounded-[28px] p-6 flex flex-col items-center justify-center gap-3 text-center">
        <img src="/logo.png" alt="EduTrack" className="w-14 h-14 animate-pulse" />
        <p className="text-sm font-semibold text-slate-800">Loading your family portal…</p>
      </div>
    );
  }

  if (!feed) {
    return (
      <div className="min-h-screen w-full max-w-[460px] mx-auto bg-white sm:my-3 sm:rounded-[28px] p-6 flex flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-bold text-slate-900">Unable to connect to school server</p>
        <button
          type="button"
          onClick={() => void refreshFeed()}
          className="px-5 py-2.5 rounded-xl bg-[#0f172a] text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const unreadNotices = feed.notices.filter((n) => !n.acknowledged);
  const unreadNotifs = feed.notifications.filter((n) => !n.readAt);
  const urgentBanner = unreadNotices[0]
    ? { id: unreadNotices[0].id, subject: unreadNotices[0].subject }
    : null;
  const activeSchool = feed.schools[0];
  const platformBanner = feed.platformControls?.globalPaused
    ? feed.platformControls.pauseMessage ||
      'EduTrack Parent App is paused for scheduled maintenance.'
    : activeSchool &&
        (activeSchool.paused ||
          activeSchool.schoolStatus === 'suspended' ||
          activeSchool.schoolStatus === 'read_only')
      ? activeSchool.pauseBanner ||
        `${activeSchool.name} is currently in ${activeSchool.schoolStatus?.replace('_', '-') ?? 'paused'} mode.`
      : null;

  return (
    <>
      <MobileShell
        schoolName={activeSchool?.name ?? 'EduTrack Parents'}
        activeTab={activeTab}
        onSelectTab={(t) => handleNavigate(t)}
        childrenList={feed.children}
        selectedChildId={selectedChildId}
        onSelectChild={(id) => {
          setChildId(id);
          setSelectedChildId(id);
        }}
        unreadCount={unreadNotices.length + unreadNotifs.length}
        isOffline={isOffline}
        lowDataMode={feed.preferences.lowDataMode}
        cachedAt={cachedAt}
        hideAmounts={hideAmounts}
        onToggleHideAmounts={() => setHideAmounts((v) => !v)}
        onRefresh={() => void refreshFeed()}
        refreshing={refreshing}
        urgentBanner={urgentBanner}
        onOpenUrgent={() => handleNavigate('school', 'notices')}
        platformBanner={platformBanner}
        locked={locked}
        pinReady={Boolean(getStoredPin())}
        onUnlockWithPin={(entered) => {
          const pin = getStoredPin();
          if (!pin || entered === pin) {
            setLocked(false);
            lastActivityRef.current = Date.now();
            return true;
          }
          return false;
        }}
        onForceSignOut={() => {
          void signOutParent().then(() => {
            setSession(null);
            setFeed(null);
          });
        }}
        content={
          <>
            {activeTab === 'home' && (
              <HomeTab
                feed={feed}
                activeChildren={activeChildren}
                hideAmounts={hideAmounts}
                onNavigate={handleNavigate}
                onOpenRequestLink={() => handleNavigate('children', 'overview')}
              />
            )}
            {activeTab === 'children' && (
              <ChildrenTab
                key={childSubHint}
                feed={feed}
                activeChildren={activeChildren}
                initialSubTab={childSubHint}
                hideAmounts={hideAmounts}
                onRefresh={refreshFeed}
                onMessageSchool={(subject, studentId) => {
                  setPrefillMsg(studentId ? { subject, studentId } : { subject });
                  handleNavigate('school', 'messages');
                }}
                onToast={showToast}
              />
            )}
            {activeTab === 'fees' && (
              <FeesTab
                key={feeSubHint}
                feed={feed}
                activeChildren={activeChildren}
                initialSubTab={feeSubHint}
                hideAmounts={hideAmounts}
                onRefresh={refreshFeed}
                onMessageAccountant={(subject, studentId) => {
                  setPrefillMsg(studentId ? { subject, studentId } : { subject });
                  handleNavigate('school', 'messages');
                }}
                onToast={showToast}
              />
            )}
            {activeTab === 'school' && (
              <SchoolTab
                key={schoolSubHint}
                feed={feed}
                activeChildren={activeChildren}
                initialSubTab={schoolSubHint}
                prefillMessage={prefillMsg}
                onClearPrefill={() => setPrefillMsg(null)}
                onRefresh={refreshFeed}
                onToast={showToast}
              />
            )}
            {activeTab === 'account' && (
              <AccountTab
                feed={feed}
                installPrompt={installPrompt}
                hideAmounts={hideAmounts}
                onToggleHideAmounts={() => setHideAmounts((v) => !v)}
                onRefresh={refreshFeed}
                onSignOutThisDevice={async () => {
                  await signOutParent();
                  setSession(null);
                  setFeed(null);
                }}
                onToast={showToast}
              />
            )}
          </>
        }
      />

      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[400px] w-[calc(100%-2rem)] px-4 py-3 rounded-2xl text-xs font-semibold shadow-xl text-white ${
            toast.tone === 'error' ? 'bg-rose-600' : 'bg-[#0f172a]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ParentApp />
  </StrictMode>,
);
