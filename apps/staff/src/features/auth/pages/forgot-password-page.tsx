import { Card, CardContent, CardHeader, CardTitle, Input } from '@edutrack/ui';
import { Button } from '@edutrack/ui';
import { useState } from 'react';
import { getSupabase } from '@edutrack/api-client';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    await getSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    setSent(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Reset password</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {sent ? (
            <p className="text-sm text-slate-600">
              If that email is registered, a reset link is on its way.
            </p>
          ) : (
            <>
              <Input
                type="email"
                placeholder="you@school.edu.gh"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button onClick={submit} disabled={busy || !email}>
                {busy ? 'Sending…' : 'Send reset link'}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
