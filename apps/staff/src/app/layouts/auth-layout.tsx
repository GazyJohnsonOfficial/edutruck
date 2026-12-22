import { Navigate, Outlet } from 'react-router';
import { useSession } from '../../lib/session';
import { BrandPreloader } from '../../components/BrandPreloader';

/** Unauthenticated area: sign-in, MFA, recovery, invite. */
export function AuthLayout() {
  const { session, loading } = useSession();
  if (loading) return <FullPageSpinner />;
  if (session) return <Navigate to="/app" replace />;
  return <Outlet />;
}

export function FullPageSpinner() {
  return <BrandPreloader label="Signing in to workspace…" />;
}
