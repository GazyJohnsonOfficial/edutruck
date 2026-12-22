import { createBrowserRouter, Navigate } from 'react-router';
import { RootLayout } from '../app/layouts/root-layout';
import { AuthLayout } from '../app/layouts/auth-layout';
import { AppShell } from '../app/layouts/app-shell';
import { LoginPage } from '../features/auth/login/login-page';
import { MfaPage } from '../features/auth/pages/mfa-page';
import { ForgotPasswordPage } from '../features/auth/pages/forgot-password-page';
import { ResetPasswordPage } from '../features/auth/pages/reset-password-page';
import { AcceptInvitePage } from '../features/auth/pages/accept-invite-page';
import { SchoolSelectPage } from '../features/auth/pages/school-select-page';
import { RoleHomeRedirect } from '../features/home/role-home-redirect';
import { DirectorGate } from '../features/director/director-gate';
import { AdminGate } from '../features/admin/admin-gate';
import { HeadteacherGate } from '../features/headteacher/headteacher-gate';
import { TeacherGate } from '../features/teacher/teacher-gate';
import { FinanceGate } from '../features/finance/finance-gate';
import { HrGate } from '../features/hr/hr-gate';
import { StoreGate } from '../features/store/store-gate';
import {
  AnalyticsTranscriptsPortal,
  GateWelfareAdmissionsPortal,
  SpendingPortal,
} from '../features/modules/RemainingPhasesPortals';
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
          { path: '/login', element: <LoginPage /> },
          { path: '/mfa', element: <MfaPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/accept-invite', element: <AcceptInvitePage /> },
        ],
      },
      {
        path: '/school-select',
        element: <SchoolSelectPage />,
      },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      {
        element: <AppShell />,
        children: [
          { path: '/app', element: <DirectorGate /> },
          { path: '/app/admin', element: <AdminGate /> },
          { path: '/app/headteacher', element: <HeadteacherGate /> },
          { path: '/app/headteacher/*', element: <HeadteacherGate /> },
          { path: '/app/teacher', element: <TeacherGate /> },
          { path: '/app/teacher/*', element: <TeacherGate /> },
          { path: '/app/finance', element: <FinanceGate /> },
          { path: '/app/finance/*', element: <FinanceGate /> },
          { path: '/app/hr', element: <HrGate /> },
          { path: '/app/hr/*', element: <HrGate /> },
          { path: '/app/store', element: <StoreGate /> },
          { path: '/app/store/*', element: <StoreGate /> },
          { path: '/app/operations', element: <GateWelfareAdmissionsPortal /> },
          { path: '/app/spending', element: <SpendingPortal /> },
          { path: '/app/analytics', element: <AnalyticsTranscriptsPortal /> },
          { path: '/app/home', element: <RoleHomeRedirect /> },
          { path: '/app/home/:role', element: <RoleHomeRedirect /> },
          { path: '/app/notifications', element: <PlaceholderPage title="Notifications" /> },
          { path: '/app/me', element: <PlaceholderPage title="My profile" /> },
          { path: '/app/admin/users', element: <AdminGate /> },
          { path: '/app/admin/roles', element: <AdminGate /> },
          { path: '/app/admin/settings', element: <AdminGate /> },
          { path: '/app/admin/audit', element: <AdminGate /> },
        ],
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
