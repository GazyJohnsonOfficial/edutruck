import React, { useEffect, useState } from 'react';
import {
  fetchSchoolBrand,
  parentRpc,
  requestPhoneOtp,
  verifyPhoneOtp,
  type StoredParentSession,
} from '../lib/parent-api';
import { markOnboarded } from '../lib/offline-cache';
import { CheckCircleIcon, ShieldIcon } from './Icons';

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function formatGhana9(digits: string): string {
  const clean = digits.replace(/\D/g, '').replace(/^233/, '').replace(/^0/, '');
  return clean.slice(0, 9);
}

export const AuthOnboarding: React.FC<{
  installPrompt: InstallPromptEvent | null;
  onAuthenticated: (sess: StoredParentSession) => void;
}> = ({ installPrompt, onAuthenticated }) => {
  const [step, setStep] = useState<'welcome' | 'phone' | 'otp' | 'unrecognized' | 'tour'>(
    'welcome',
  );
  const [brand, setBrand] = useState({
    id: null as string | null,
    name: 'EduTrack School',
    phone: '',
    email: '',
  });
  const [lang, setLang] = useState('en');
  const [showHelp, setShowHelp] = useState(false);

  const [digits9, setDigits9] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Unrecognized fallback form
  const [inqName, setInqName] = useState('');
  const [inqChild, setInqChild] = useState('');
  const [inqClass, setInqClass] = useState('');
  const [inqSent, setInqSent] = useState(false);

  // Onboarding tour
  const [tourIdx, setTourIdx] = useState(0);
  const [pendingSession, setPendingSession] = useState<StoredParentSession | null>(null);

  useEffect(() => {
    void fetchSchoolBrand().then(setBrand);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const fullE164 = `+233${digits9}`;
  const validPhone = /^[235]\d{8}$/.test(digits9);

  const sendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!validPhone) {
      setError('Enter 9 digits of your Ghana mobile number after +233 (for example 24 000 0100).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await requestPhoneOtp(fullE164);
      setCooldown(res.waitSeconds || 30);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send SMS code.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-digit verification code from your SMS.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const sess = await verifyPhoneOtp(fullE164, cleaned);
      setPendingSession(sess);
      setStep('tour');
    } catch (err) {
      const eObj = err as Error & { code?: string };
      if (eObj.code === 'number_not_recognised') {
        setStep('unrecognized');
        setError('');
      } else {
        setError(eObj.message || 'Verification failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await parentRpc(
        'parent_submit_unrecognized_inquiry',
        {
          p_phone: fullE164,
          p_guardian_name: inqName.trim(),
          p_child_name: inqChild.trim(),
          p_class_name: inqClass.trim() || null,
        },
        true,
      );
      setInqSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send office inquiry.');
    } finally {
      setBusy(false);
    }
  };

  const TOUR_SLIDES = [
    {
      title: 'Money & Results First',
      body: 'Check fee balances, pay cleanly with Mobile Money or card, and open published report cards in one tap.',
    },
    {
      title: 'Daily Peace of Mind',
      body: 'See daily school attendance, add absence notes, read verified notices, and message teachers or the Bursar directly.',
    },
    {
      title: 'Works Even on Weak Data',
      body: 'Last viewed report cards, receipts, and notices stay saved offline so you can read them anytime.',
    },
  ];

  return (
    <div className="min-h-screen w-full max-w-[460px] mx-auto bg-white sm:my-4 sm:min-h-[calc(100vh-2rem)] sm:rounded-[28px] sm:border sm:border-slate-300 sm:shadow-2xl flex flex-col justify-between p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="EduTrack Logo"
            className="w-9 h-9 rounded-xl border border-slate-200 p-1 object-contain"
          />
          <div>
            <div className="text-sm font-bold text-slate-950 leading-tight">{brand.name}</div>
            <div className="text-[11px] text-slate-500">Parent &amp; Guardian Portal</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowHelp(true)}
          className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          Help
        </button>
      </div>

      {step === 'welcome' && (
        <div className="parent-fade-in my-auto space-y-6 py-6">
          <div className="w-14 h-14 rounded-2xl bg-[#0f172a] text-white flex items-center justify-center shadow-sm">
            <ShieldIcon className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-[26px] font-bold text-slate-950 tracking-tight leading-tight">
              Follow your child&apos;s school life from your phone
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              View daily attendance, published report cards, notices, and school fee receipts
              securely — no password needed.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
            <label className="block font-semibold text-slate-700">Language</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm outline-hidden"
            >
              <option value="en">English (Ghana)</option>
              <option value="tw" disabled>
                Twi (Coming with school approval)
              </option>
              <option value="ga" disabled>
                Ga (Coming with school approval)
              </option>
              <option value="ew" disabled>
                Ewe (Coming with school approval)
              </option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setStep('phone')}
            className="w-full py-3.5 rounded-2xl bg-[#0f172a] hover:bg-slate-900 text-white text-sm font-semibold shadow-sm cursor-pointer active:scale-[0.99] transition-transform"
          >
            Continue with Phone Number
          </button>
        </div>
      )}

      {step === 'phone' && (
        <form onSubmit={(e) => void sendOtp(e)} className="parent-fade-in my-auto space-y-5 py-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('welcome');
              }}
              className="text-xs font-semibold text-slate-500 cursor-pointer"
            >
              ← Back
            </button>
            <h1 className="text-2xl font-bold text-slate-950">Enter your phone number</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Use the Ghana mobile number already recorded for you by <strong>{brand.name}</strong>.
              We&apos;ll send a 6-digit SMS code.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Ghana Mobile Number
            </label>
            <div className="flex items-center rounded-2xl border border-slate-300 bg-slate-50 focus-within:bg-white focus-within:border-[#0f172a] overflow-hidden">
              <span className="px-3.5 py-3.5 bg-slate-100 border-r border-slate-200 text-sm font-bold text-slate-900 select-none">
                🇬🇭 +233
              </span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={digits9}
                onChange={(e) => {
                  setError('');
                  setDigits9(formatGhana9(e.target.value));
                }}
                placeholder="24 000 0100"
                className="flex-1 px-3.5 py-3.5 text-base font-medium bg-transparent outline-hidden tracking-wide"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Only numbers registered by the school can sign in. Other country numbers are not
              accepted.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
            >
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={busy || !validPhone}
              className="w-full py-3.5 rounded-2xl bg-[#0f172a] text-white text-sm font-semibold disabled:opacity-45 cursor-pointer"
            >
              {busy ? 'Sending SMS code…' : 'Send Verification Code'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('unrecognized');
              }}
              className="w-full py-2.5 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Changed your phone number or not recognised?
            </button>
          </div>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={(e) => void verifyOtp(e)} className="parent-fade-in my-auto space-y-5 py-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setCode('');
                setError('');
                setStep('phone');
              }}
              className="text-xs font-semibold text-slate-500 cursor-pointer"
            >
              ← Change number ({fullE164})
            </button>
            <h1 className="text-2xl font-bold text-slate-950">Enter 6-digit code</h1>
            <p className="text-xs text-slate-600">
              If your number is on file with {brand.name}, an SMS code has been sent to{' '}
              <strong>{fullE164}</strong>.
            </p>
          </div>

          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => {
              setError('');
              setCode(e.target.value.replace(/\D/g, ''));
            }}
            placeholder="000000"
            className="w-full py-4 px-4 rounded-2xl bg-slate-50 border border-slate-300 text-center font-mono text-2xl font-bold tracking-[0.35em] focus:bg-white focus:border-[#0f172a] outline-hidden"
          />

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full py-3.5 rounded-2xl bg-[#0f172a] text-white text-sm font-semibold disabled:opacity-45 cursor-pointer"
          >
            {busy ? 'Checking code…' : 'Verify & Sign In'}
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              disabled={cooldown > 0 || busy}
              onClick={() => void sendOtp()}
              className="font-semibold text-[#0f172a] disabled:text-slate-400 cursor-pointer"
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend SMS code'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('unrecognized');
              }}
              className="font-semibold text-slate-600 cursor-pointer"
            >
              Need office help?
            </button>
          </div>
        </form>
      )}

      {step === 'unrecognized' && (
        <div className="parent-fade-in my-auto space-y-4 py-4">
          <button
            type="button"
            onClick={() => {
              setError('');
              setCode('');
              setInqSent(false);
              setStep('phone');
            }}
            className="text-xs font-semibold text-slate-500 cursor-pointer"
          >
            ← Try another number
          </button>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-950">Number not recognised</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              We cannot confirm this phone number on {brand.name} records yet. For child safety,
              only numbers added by the school office can sign in.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="font-semibold text-slate-900">Contact the School Office</div>
            <div className="text-slate-600">
              {brand.phone
                ? `Phone: ${brand.phone}`
                : 'Visit the school administration desk with your ID.'}
              {brand.email ? ` · Email: ${brand.email}` : ''}
            </div>
          </div>

          {inqSent ? (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircleIcon className="w-4 h-4 text-emerald-700" /> Inquiry Sent to Office
              </div>
              <p>
                The school administrator will check your child&apos;s record and provision your
                number after verification.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void submitInquiry(e)} className="space-y-2.5 text-xs">
              <div className="font-semibold text-slate-900">Leave details for office review</div>
              <input
                type="text"
                required
                minLength={2}
                value={inqName}
                onChange={(e) => setInqName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <input
                type="text"
                required
                minLength={2}
                value={inqChild}
                onChange={(e) => setInqChild(e.target.value)}
                placeholder="Child's full name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              <input
                type="text"
                value={inqClass}
                onChange={(e) => setInqClass(e.target.value)}
                placeholder="Class (optional, e.g. Primary 4)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 outline-hidden"
              />
              {error && <p className="text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={busy || !validPhone}
                className="w-full py-3 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer disabled:opacity-45"
              >
                {busy ? 'Sending…' : 'Send to School Office'}
              </button>
            </form>
          )}
        </div>
      )}

      {step === 'tour' && pendingSession && (
        <div className="parent-fade-in my-auto space-y-5 py-4">
          <div className="flex items-center gap-1.5">
            {TOUR_SLIDES.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${idx === tourIdx ? 'w-8 bg-[#0f172a]' : 'w-3 bg-slate-200'}`}
              />
            ))}
          </div>

          <div className="p-5 rounded-3xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Welcome to {brand.name}
            </div>
            <h2 className="text-xl font-bold text-slate-950">{TOUR_SLIDES[tourIdx]?.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{TOUR_SLIDES[tourIdx]?.body}</p>
          </div>

          {installPrompt && (
            <button
              type="button"
              onClick={() => void installPrompt.prompt()}
              className="w-full py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-semibold cursor-pointer"
            >
              + Add EduTrack App to Home Screen
            </button>
          )}

          <div className="flex gap-2">
            {tourIdx < TOUR_SLIDES.length - 1 ? (
              <button
                type="button"
                onClick={() => setTourIdx((i) => i + 1)}
                className="flex-1 py-3.5 rounded-2xl bg-[#0f172a] text-white text-sm font-semibold cursor-pointer"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  markOnboarded();
                  onAuthenticated(pendingSession);
                }}
                className="flex-1 py-3.5 rounded-2xl bg-[#0f172a] text-white text-sm font-semibold cursor-pointer"
              >
                Open My Parent App
              </button>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-center text-slate-400">
        EduTrack Parent PWA · Encrypted &amp; Verified Child Access Only
      </p>

      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-950">Parent Sign-In Help</h3>
            <p className="text-slate-600">
              1. Only Ghana (+233) numbers already provisioned by your school administrator can
              receive an SMS sign-in code.
            </p>
            <p className="text-slate-600">
              2. Lost phone or changed number? Contact the school office to verify your identity and
              update your number. Your old phone loses access immediately.
            </p>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="w-full py-2.5 rounded-xl bg-[#0f172a] text-white font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
