import { Card, CardContent, CardHeader, CardTitle, Input } from '@edutrack/ui';
import { getSupabase } from '@edutrack/api-client';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@edutrack/ui';

/**
 * MFA challenge/enrolment. Supabase Auth handles TOTP factors; sensitive
 * permissions additionally require aal2, enforced by app.has_permission().
 */
export function MfaPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function verify() {
    setBusy(true);
    setError(null);
    const supabase = getSupabase();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totp = factors?.totp?.[0];
    if (!totp) {
      setError('No authenticator factor found. Enrol one first.');
      setBusy(false);
      return;
    }
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: totp.id,
    });
    if (challengeError) {
      setError(challengeError.message);
      setBusy(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: totp.id,
      challengeId: challenge.id,
      code,
    });
    setBusy(false);
    if (verifyError) {
      setError('That code did not work. Try again.');
      return;
    }
    navigate('/app');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Two-factor authentication</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-slate-600">
            Enter the 6-digit code from your authenticator app.
          </p>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button onClick={verify} disabled={busy || code.length !== 6}>
            {busy ? 'Verifying…' : 'Verify'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
