import type { StudentMarkEntry } from '../types/teacher';

export function getWelcomeGreeting(
  hour: number,
  teacherTitle: string,
  currentTerm?: string | null,
): {
  greeting: string;
  subtitle: string;
} {
  const termSuffix = currentTerm ? ` for ${currentTerm}` : '';
  if (hour < 12) {
    return {
      greeting: `Good morning, ${teacherTitle}`,
      subtitle: `Ready for today's classes and attendance${termSuffix}.`,
    };
  }
  if (hour < 17) {
    return {
      greeting: `Good afternoon, ${teacherTitle}`,
      subtitle: `Keep up the momentum on marks entry and class reviews${termSuffix}.`,
    };
  }
  return {
    greeting: `Good evening, ${teacherTitle}`,
    subtitle: `Wrapping up drafts and reviewing student progress${termSuffix}.`,
  };
}

export interface MarksHistoryState {
  past: StudentMarkEntry[][];
  present: StudentMarkEntry[];
  future: StudentMarkEntry[][];
}

export function pushMarksSnapshot(
  history: MarksHistoryState,
  nextPresent: StudentMarkEntry[],
  maxSteps = 30,
): MarksHistoryState {
  const past = [...history.past, history.present].slice(-maxSteps);
  return { past, present: nextPresent, future: [] };
}

export function undoMarksSnapshot(history: MarksHistoryState): MarksHistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  const past = history.past.slice(0, -1);
  return {
    past,
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoMarksSnapshot(history: MarksHistoryState): MarksHistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  const future = history.future.slice(1);
  return {
    past: [...history.past, history.present],
    present: next,
    future,
  };
}

export function formatAppError(
  err: unknown,
  fallback = 'An unexpected error occurred. Please try again.',
): string {
  if (err instanceof Error && err.message.trim()) {
    const raw = err.message.trim();
    if (/failed to fetch|networkerror|load failed/i.test(raw)) {
      return 'Unable to reach the school server. Check your connection and try again.';
    }
    return raw;
  }
  if (typeof err === 'string' && err.trim()) {
    return err.trim();
  }
  return fallback;
}

export function validateAttendanceCorrection(input: {
  date: string;
  reason: string;
  todayIso?: string;
}): { valid: boolean; error?: string } {
  if (!input.date.trim()) {
    return { valid: false, error: 'Please select a register record to request a correction for.' };
  }
  if (input.todayIso && input.date > input.todayIso) {
    return { valid: false, error: 'Attendance correction date cannot be in the future.' };
  }
  if (input.reason.trim().length < 5) {
    return {
      valid: false,
      error: 'Please provide a brief reason (at least 5 characters) for administrator review.',
    };
  }
  return { valid: true };
}
