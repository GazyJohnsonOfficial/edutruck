import { useParams } from 'react-router';
import { ROLE_KEYS } from '@edutrack/domain';

/**
 * Role home pages are placeholders until each phase adds its widgets.
 * The role in the URL must be one the user's roles allow — RLS enforces
 * the real access; this redirect only picks a landing page.
 */
export function RoleHomeRedirect() {
  const { role } = useParams<{ role?: string }>();
  if (role && (ROLE_KEYS as readonly string[]).includes(role)) {
    return <RolePlaceholder role={role} />;
  }
  return <RolePlaceholder role="home" />;
}

function RolePlaceholder({ role }: { role: string }) {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold capitalize">{role.replace('-', ' ')}</h1>
      <p className="mt-2 text-slate-500">Dashboard widgets arrive with each module phase.</p>
    </div>
  );
}
