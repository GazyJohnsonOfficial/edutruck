import { createBrowserRouter, Navigate } from 'react-router';
import { RootLayout } from '../app/layouts/root-layout';
import { AuthLayout } from '../app/layouts/auth-layout';
import { AppShell } from '../app/layouts/app-shell';
import { SignInPage } from '../features/auth/pages/sign-in-page';
import { MfaPage } from '../features/auth/pages/mfa-page';
import { ForgotPasswordPage } from '../features/auth/pages/forgot-password-page';
import { AcceptInvitePage } from '../features/auth/pages/accept-invite-page';
import { SchoolSelectPage } from '../features/auth/pages/school-select-page';
import { RoleHomeRedirect } from '../features/home/role-home-redirect';
import DirectorPortal from '../features/director/director-portal';
import { DirectorGate } from '../features/director/director-gate';
import { NotFoundPage } from '../app/pages/not-found-page';

/**
 * Route table with handle metadata (title, permission). Guards improve UX
 * only — RLS and RPC checks in the database are the real enforcement.
 */
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <SignInPage /> },
          { path: '/mfa', element: <MfaPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/accept-invite', element: <AcceptInvitePage /> },
        ],
      },
      {
        path: '/school-select',
        element: <SchoolSelectPage />,
      },
      {
        element: <AppShell />,
        children: [
          { path: '/app', element: <DirectorGate /> },
          { path: '/app/home/:role', element: <RoleHomeRedirect /> },
          { path: '/app/notifications', element: <PlaceholderPage title="Notifications" /> },
          { path: '/app/me', element: <PlaceholderPage title="My profile" /> },
          { path: '/app/admin/users', element: <PlaceholderPage title="Users" /> },
          { path: '/app/admin/roles', element: <PlaceholderPage title="Roles" /> },
          { path: '/app/admin/settings', element: <PlaceholderPage title="School settings" /> },
          { path: '/app/admin/audit', element: <PlaceholderPage title="Audit log" /> },
        ],
      },
      {
        // Dev-only preview of the executive portal while auth/backend is pending.
        path: '/director-preview',
        element: import.meta.env.DEV ? <DirectorPortal /> : <NotFoundPage />,
      },
      { path: '/', element: <Navigate to="/login" replace /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-slate-500">Coming in a later phase.</p>
    </div>
  );
}
