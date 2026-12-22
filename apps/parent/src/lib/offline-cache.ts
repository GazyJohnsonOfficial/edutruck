import type { ParentFeed } from '../types/parent';
import { parentRpc } from './parent-api';

const FEED_CACHE_KEY = 'edutrack:parent:feed-cache:v1';
const OUTBOX_DRAFTS_KEY = 'edutrack:parent:offline-messages:v1';
const ONBOARDED_KEY = 'edutrack:parent:onboarded:v1';
const PIN_KEY = 'edutrack:parent:pin:v1';
const ACTIVE_CHILD_KEY = 'edutrack:parent:child-id:v1';

export interface CachedFeedSnapshot {
  feed: ParentFeed;
  savedAt: string;
}

export interface OfflineMessageDraft {
  id: string;
  schoolId: string;
  studentId: string | null;
  subject: string;
  body: string;
  createdAt: string;
}

export function loadCachedFeed(): CachedFeedSnapshot | null {
  try {
    const raw = localStorage.getItem(FEED_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedFeedSnapshot;
  } catch {
    return null;
  }
}

export function saveCachedFeed(feed: ParentFeed): string {
  const savedAt = new Date().toISOString();
  try {
    localStorage.setItem(FEED_CACHE_KEY, JSON.stringify({ feed, savedAt }));
  } catch {
    // ignore storage quota errors
  }
  return savedAt;
}

export function clearParentOfflineData(): void {
  try {
    localStorage.removeItem(FEED_CACHE_KEY);
    localStorage.removeItem(OUTBOX_DRAFTS_KEY);
    localStorage.removeItem(ACTIVE_CHILD_KEY);
  } catch {
    // ignore
  }
}

export function estimateCachedBytes(): number {
  try {
    const a = localStorage.getItem(FEED_CACHE_KEY)?.length ?? 0;
    const b = localStorage.getItem(OUTBOX_DRAFTS_KEY)?.length ?? 0;
    return (a + b) * 2;
  } catch {
    return 0;
  }
}

export function getOfflineDrafts(): OfflineMessageDraft[] {
  try {
    const raw = localStorage.getItem(OUTBOX_DRAFTS_KEY);
    return raw ? (JSON.parse(raw) as OfflineMessageDraft[]) : [];
  } catch {
    return [];
  }
}

export function queueOfflineDraft(
  draft: Omit<OfflineMessageDraft, 'id' | 'createdAt'>,
): OfflineMessageDraft[] {
  const cur = getOfflineDrafts();
  const next = [
    ...cur,
    { ...draft, id: `draft-${Date.now()}`, createdAt: new Date().toISOString() },
  ];
  try {
    localStorage.setItem(OUTBOX_DRAFTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function flushOfflineDrafts(): Promise<number> {
  const drafts = getOfflineDrafts();
  if (!drafts.length || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  const remaining: OfflineMessageDraft[] = [];
  let sent = 0;
  for (const d of drafts) {
    try {
      await parentRpc('parent_send_message', {
        p_school: d.schoolId,
        p_student_id: d.studentId,
        p_subject: d.subject,
        p_body: d.body,
      });
      sent += 1;
    } catch {
      remaining.push(d);
    }
  }
  try {
    localStorage.setItem(OUTBOX_DRAFTS_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
  return sent;
}

export function getSelectedChildId(): string {
  try {
    return localStorage.getItem(ACTIVE_CHILD_KEY) ?? 'all';
  } catch {
    return 'all';
  }
}

export function setSelectedChildId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_CHILD_KEY, id);
  } catch {
    // ignore
  }
}

export function hasOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(ONBOARDED_KEY, '1');
  } catch {
    // ignore
  }
}

export function getStoredPin(): string | null {
  try {
    return localStorage.getItem(PIN_KEY);
  } catch {
    return null;
  }
}

export function setStoredPin(pin: string | null): void {
  try {
    if (!pin) localStorage.removeItem(PIN_KEY);
    else localStorage.setItem(PIN_KEY, pin);
  } catch {
    // ignore
  }
}

export function formatMoney(pesewas: number, masked = false): string {
  if (masked) return 'GH₵ ••••';
  return `GH₵ ${(pesewas / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
