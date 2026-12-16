import type { ActiveMembership } from '@edutrack/api-client';
import { Button } from '@edutrack/ui';
import { signOut } from '../../lib/session';
import { useSession } from '../../lib/session';

export function AppTopbar({ school }: { school: ActiveMembership }) {
  const { session } = useSession();
  const email = session?.user.email ?? '';

  return (
    <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
      <div className="text-sm font-medium text-slate-700">{school.school.name}</div>
      <div className="flex items-center gap-4">
        <span className="text-sm text-slate-600">{email}</span>
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
