import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from '@edutrack/ui';
import { getSupabase } from '@edutrack/api-client';

type Stage = 'form' | 'done' | 'error';

/**
 * Password reset landing page. The emailed link is
 * /reset-password?token=<raw> — the dev stack's /auth/v1/recover/confirm
 * exchanges it for a session, then we set the new password.
 */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage>(token ? 'form' : 'error');
  const [message, setMessage] = useState(
    token ? '' : 'This reset link is missing its token. Request a new one.'
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setMessage('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setMessage('Passwords do not match.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const base = import.meta.env.VITE_SUPABASE_URL as string;
      const res = await fetch(`${base}/auth/v1/recover/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const session = (await res.json()) as {
        access_token?: string;
        refresh_token?: string;
        msg?: string;
      };
      if (!res.ok || !session.access_token || !session.refresh_token) {
        setStage('error');
        setMessage(session.msg ?? 'This reset link is invalid or has expired.');
        return;
      }
      const supabase = getSupabase();
      const { error: setErr } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (setErr) throw setErr;
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) throw updErr;
      setStage('done');
    } catch (err) {
      setStage('error');
      setMessage(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Choose a new password</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {stage === 'done' ? (
            <>
              <p className="text-sm text-slate-600">
                Your password has been updated. You can now sign in.
              </p>
              <Button onClick={() => navigate('/login')}>Back to sign in</Button>
            </>
          ) : stage === 'error' ? (
            <>
              <p className="text-sm text-red-600">{message}</p>
              <Button variant="secondary" onClick={() => navigate('/login')}>
                Back to sign in
              </Button>
            </>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <Input
                type="password"
                placeholder="New password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Input
                type="password"
                placeholder="Confirm new password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              {message && <p className="text-sm text-red-600">{message}</p>}
              <Button type="submit" disabled={busy || !password || !confirm}>
                {busy ? 'Updating…' : 'Update password'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
