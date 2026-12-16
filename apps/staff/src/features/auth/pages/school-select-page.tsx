import { useQuery } from '@tanstack/react-query';
import { listMyMemberships } from '@edutrack/api-client';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@edutrack/ui';
import { useNavigate } from 'react-router';
import { FullPageSpinner } from '../../../app/layouts/auth-layout';
import { signOut } from '../../../lib/session';

export function SchoolSelectPage() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['memberships', 'mine'],
    queryFn: listMyMemberships,
  });

  if (isLoading) return <FullPageSpinner />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Choose a school</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {(data ?? []).length === 0 && (
            <p className="text-sm text-slate-500">
              Your account is not linked to any school yet. Contact your administrator.
            </p>
          )}
          {(data ?? []).map(({ membership, school, roles }) => (
            <button
              key={membership.id}
              className="rounded-md border border-slate-200 p-4 text-left hover:bg-slate-50"
              onClick={() => navigate(`/app?school=${membership.school_id}`)}
            >
              <p className="font-medium">{school.name}</p>
              <p className="text-sm text-slate-500">{roles.map((r) => r.name).join(', ')}</p>
            </button>
          ))}
          <Button variant="ghost" onClick={() => void signOut()}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
