import { Card, CardContent, CardHeader, CardTitle, Input } from '@edutrack/ui';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getSupabase } from '@edutrack/api-client';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@edutrack/ui';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});
type FormValues = z.infer<typeof schema>;

export function SignInPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    setBusy(true);
    setError(null);
    let supabase: ReturnType<typeof getSupabase>;
    try {
      supabase = getSupabase();
    } catch {
      setBusy(false);
      setError('Sign-in is not configured yet — the database is not running.');
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });
    setBusy(false);
    if (signInError) {
      setError('Email or password is incorrect. Please try again.');
      return;
    }
    navigate('/app');
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between bg-emerald-950 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-400 text-lg font-bold text-emerald-950">
            ET
          </div>
          <span className="text-xl font-semibold tracking-tight">EduTrack</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-bold leading-tight">
            School management, built for Ghanaian schools.
          </h1>
          <p className="mt-4 text-emerald-100/80">
            Attendance, assessments, report cards, fees and parent communication — one platform,
            securely scoped to your school.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-emerald-100/70">
            <li className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Role-based access for every member of staff
            </li>
            <li className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Real-time parent updates via SMS and the parent app
            </li>
            <li className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Secure fee collection with digital receipts
            </li>
          </ul>
        </div>
        <p className="text-xs text-emerald-100/50">
          © {new Date().getFullYear()} EduTrack · Great Step Academy pilot
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-slate-50 p-4">
        <Card className="w-full max-w-sm border-slate-200 shadow-sm">
          <CardHeader className="space-y-1">
            <div className="mb-2 flex items-center gap-2 lg:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-600 text-sm font-bold text-white">
                ET
              </div>
              <span className="text-lg font-semibold text-slate-900">EduTrack</span>
            </div>
            <CardTitle className="text-xl">Welcome back</CardTitle>
            <p className="text-sm text-slate-500">Sign in to your staff account</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Email address
                </label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@school.edu.gh"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="mt-1 text-sm text-red-600">{errors.email.message}</p>
                )}
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-sm text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="mt-1 text-sm text-red-600">{errors.password.message}</p>
                )}
              </div>
              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? 'Signing in…' : 'Sign in'}
              </Button>
              <p className="text-center text-xs text-slate-500">
                Protected by multi-factor authentication. Parents sign in via the parent app.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
