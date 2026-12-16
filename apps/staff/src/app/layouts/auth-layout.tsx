import { Navigate, Outlet } from 'react-router';
import { useSession } from '../../lib/session';

/** Unauthenticated area: sign-in, MFA, recovery, invite. */
export function AuthLayout() {
  const { session, loading } = useSession();
  if (loading) return <FullPageSpinner />;
  if (session) return <Navigate to="/app" replace />;
  return <Outlet />;
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-slate-500">Loading…</p>
    </div>
  );
}
