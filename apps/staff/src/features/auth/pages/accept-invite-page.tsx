import { Card, CardContent, CardHeader, CardTitle, Input } from '@edutrack/ui';
import { Button } from '@edutrack/ui';
import { useState } from 'react';
import { getSupabase } from '@edutrack/api-client';

/** Invite acceptance: the invite email links here with a token in the URL. */
export function AcceptInvitePage() {
  const params = new URLSearchParams(window.location.search);
  const tokenHash = params.get('token_hash') ?? '';
  const type = params.get('type') ?? 'invite';
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function accept() {
    setBusy(true);
    setError(null);
    const supabase = getSupabase();
    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as 'invite' | 'recovery' | 'signup',
    });
    if (verifyError) {
      setError('This invite link is invalid or has expired.');
      setBusy(false);
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError('Password must be at least 12 characters.');
      return;
    }
    setDone(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Accept your invitation</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {done ? (
            <>
              <p className="text-sm text-slate-600">Your account is ready.</p>
              <Button onClick={() => (window.location.href = '/login')}>Sign in</Button>
            </>
          ) : (
            <>
              <Input
                type="password"
                placeholder="Choose a password (12+ characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={12}
              />
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button onClick={accept} disabled={busy || password.length < 12}>
                {busy ? 'Setting up…' : 'Set password and continue'}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
