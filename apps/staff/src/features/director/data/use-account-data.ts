import { useQuery } from '@tanstack/react-query';
import { getMyProfile, getSchool, listMyMemberships } from '@edutrack/api-client';
import { useActiveSchool } from '../../../lib/active-school';
import { useSession } from '../../../lib/session';
import type { ActiveSession, DirectorProfile } from '../types/school';

/** Best-effort browser/OS label for the "active session" row. */
function describeDevice(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'unknown OS';
  return `${browser} · ${os}`;
}

/**
 * Live account data for the Director account page: the signed-in user's
 * profile, active school, role title, and the current auth session.
 * Returns null fields when there is no session / no active school so the
 * portal can fall back to preview data.
 */
export function useAccountData(): {
  profile: DirectorProfile | null;
  sessions: ActiveSession[] | null;
} {
  const schoolId = useActiveSchool((s) => s.schoolId);
  const { session } = useSession();
  const user = session?.user ?? null;

  const profileQ = useQuery({
    queryKey: ['director', 'account', 'profile', user?.id],
    queryFn: getMyProfile,
    enabled: !!user,
  });
  const schoolQ = useQuery({
    queryKey: ['director', 'account', 'school', schoolId],
    queryFn: () => getSchool(schoolId!),
    enabled: !!schoolId,
  });
  const membershipsQ = useQuery({
    queryKey: ['director', 'account', 'memberships'],
    queryFn: listMyMemberships,
    enabled: !!user,
  });

  if (!user) return { profile: null, sessions: null };

  const school = schoolQ.data ?? null;
  const profileRow = profileQ.data ?? null;
  const membership = (membershipsQ.data ?? []).find((m) => m.membership.school_id === schoolId);
  const roleName = membership?.roles[0]?.name ?? null;
  const settings = (school?.settings ?? {}) as Record<string, unknown>;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;

  const fullName =
    profileRow?.full_name ||
    (typeof meta.full_name === 'string' ? meta.full_name : '') ||
    user.email?.split('@')[0] ||
    'Staff member';

  const aal = (() => {
    try {
      const payload = JSON.parse(atob((session?.access_token ?? '').split('.')[1] ?? '')) as {
        aal?: string;
      };
      return payload.aal ?? 'aal1';
    } catch {
      return 'aal1';
    }
  })();

  return {
    profile: {
      fullName,
      roleTitle: roleName ?? 'Director',
      email: user.email ?? '',
      phone: profileRow?.phone_e164 ?? 'Not provided',
      campus:
        (typeof settings.campus === 'string' && settings.campus) ||
        school?.name ||
        '—',
      schoolName: school?.name ?? '—',
      registrationId:
        (typeof settings.registration_id === 'string' && settings.registration_id) ||
        (typeof settings.registrationId === 'string' && settings.registrationId) ||
        '—',
      mfaMethod: aal === 'aal2' ? 'Multi-factor verified session' : 'Password only (aal1)',
      mfaLastVerified: 'Verified at sign-in',
    },
    sessions: [
      {
        id: 'current',
        device: describeDevice(typeof navigator !== 'undefined' ? navigator.userAgent : ''),
        location: 'This device · current network',
        lastSeen: 'Active now',
        current: true,
      },
    ],
  };
}
