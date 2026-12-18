import { useEffect, useRef, useState } from 'react';
import type {
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
} from 'react';
import { ArrowLeft, Check, Eye, EyeOff, X } from 'lucide-react';
import { getSupabase } from '@edutrack/api-client';
import { useNavigate } from 'react-router';
import {
  CAMPUS_SLIDES,
  TestimonialCarousel,
} from './testimonial-carousel';
import '../login.css';

type AuthStep = 'account' | 'password' | 'code';
type ValidationField = 'name' | 'email' | 'password' | 'code' | null;
type LegalDoc = 'terms' | 'privacy' | null;

const REMEMBER_DEVICE_KEY = 'edutrack_remember_device';
const REMEMBER_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_SECONDS = 30;

interface RememberedDeviceState {
  rememberDevice: boolean;
  name: string;
  email: string;
}

function loadRememberedDevice(): RememberedDeviceState {
  if (typeof window === 'undefined') {
    return { rememberDevice: false, name: '', email: '' };
  }
  try {
    const raw = window.localStorage.getItem(REMEMBER_DEVICE_KEY);
    if (!raw) return { rememberDevice: false, name: '', email: '' };
    const parsed = JSON.parse(raw) as {
      rememberDevice?: boolean;
      expiresAt?: number;
      name?: string;
      email?: string;
    };
    if (
      parsed.rememberDevice === true &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return {
        rememberDevice: true,
        name: typeof parsed.name === 'string' ? parsed.name : '',
        email: typeof parsed.email === 'string' ? parsed.email : '',
      };
    }
    window.localStorage.removeItem(REMEMBER_DEVICE_KEY);
  } catch {
    // Ignore storage access errors
  }
  return { rememberDevice: false, name: '', email: '' };
}

function maskEmail(rawEmail: string): string {
  const trimmed = rawEmail.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return 'y*****y@example.com';
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);
  if (local.length === 1) return `${local}*****${domain}`;
  if (local.length === 2) return `${local[0]}*****${local[1]}${domain}`;
  return `${local[0]}*****${local[local.length - 1]}${domain}`;
}

export function LoginPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<AuthStep>('account');
  const [slideIndex, setSlideIndex] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);

  const [initialRemembered] = useState<RememberedDeviceState>(() =>
    loadRememberedDevice()
  );
  const [rememberDevice, setRememberDevice] = useState<boolean>(
    initialRemembered.rememberDevice
  );
  const [name, setName] = useState<string>(initialRemembered.name);
  const [email, setEmail] = useState<string>(initialRemembered.email);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpDigits, setOtpDigits] = useState<string[]>([
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaChallengeId, setMfaChallengeId] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [socialBusy, setSocialBusy] = useState<'google' | 'apple' | null>(null);

  const [invalidField, setInvalidField] = useState<ValidationField>(null);
  const [shakingField, setShakingField] = useState<ValidationField>(null);
  const [busy, setBusy] = useState(false);
  const shakeTimerRef = useRef<number | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info';
    message: string;
  } | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDoc>(null);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);

  const [authSuccess, setAuthSuccess] = useState<{
    heading: string;
    detail: string;
    identity: string;
    method: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (rememberDevice) {
        window.localStorage.setItem(
          REMEMBER_DEVICE_KEY,
          JSON.stringify({
            rememberDevice: true,
            expiresAt: Date.now() + REMEMBER_DURATION_MS,
            name,
            email,
          })
        );
      } else {
        window.localStorage.removeItem(REMEMBER_DEVICE_KEY);
      }
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }, [rememberDevice, name, email]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Automated campus showcase slider (pauses on hover/focus, modal open, or reduced-motion)
  useEffect(() => {
    if (isCarouselPaused || legalDoc !== null || showForgotPassword) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % CAMPUS_SLIDES.length);
    }, 5500);

    return () => window.clearInterval(timer);
  }, [isCarouselPaused, legalDoc, showForgotPassword, slideIndex]);

  const triggerFieldError = (
    field: Exclude<ValidationField, null>,
    message: string
  ) => {
    setInvalidField(field);
    setFeedback({ type: 'error', message });

    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    setShakingField(null);
    window.requestAnimationFrame(() => {
      setShakingField(field);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakingField(null);
      }, 380);
    });
  };

  const handlePrevSlide = () => {
    setSlideIndex(
      (prev) => (prev - 1 + CAMPUS_SLIDES.length) % CAMPUS_SLIDES.length
    );
  };

  const handleNextSlide = () => {
    setSlideIndex((prev) => (prev + 1) % CAMPUS_SLIDES.length);
  };

  /** After a successful password sign-in, route to TOTP verify when the
   * account has an authenticator factor enrolled. */
  const continueAfterPassword = async () => {
    try {
      const supabase = getSupabase();
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const totp = factors?.totp?.[0];
      if (totp) {
        const { data: challenge, error: challengeError } =
          await supabase.auth.mfa.challenge({ factorId: totp.id });
        if (!challengeError && challenge) {
          setMfaFactorId(totp.id);
          setMfaChallengeId(challenge.id);
          setStep('code');
          setSlideIndex(2);
          setResendCooldown(RESEND_COOLDOWN_SECONDS);
          window.requestAnimationFrame(() => {
            otpRefs.current[0]?.focus();
          });
          return;
        }
      }
    } catch {
      // MFA lookup failed — fall through to the portal.
    }
    setAuthSuccess({
      heading: 'Portal access verified',
      detail:
        'Welcome to EduTrack — attendance, assessments, fees and parent communication in one secure workspace.',
      identity: email.trim() || name.trim(),
      method: 'Email & Password',
    });
  };

  const handleSocialAuth = async (provider: 'google' | 'apple') => {
    setFeedback(null);
    setInvalidField(null);
    setSocialBusy(provider);
    const providerName = provider === 'google' ? 'Google' : 'Apple';
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as
        | string
        | undefined;
      const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
        | string
        | undefined;
      if (supabaseUrl && supabaseKey) {
        const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseKey },
        });
      const settings = (await settingsRes.json().catch(() => ({}))) as {
        external?: Record<string, boolean>;
      };
      if (settings.external?.[provider] !== true) {
        setFeedback({
          type: 'error',
          message: `${providerName} sign-in is not enabled for this workspace. Use your school email instead.`,
        });
        return;
      }
      }
      const supabase = getSupabase();
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/login` },
      });
      if (error) {
        setFeedback({
          type: 'error',
          message: `${providerName} sign-in is not available for this workspace yet.`,
        });
      }
      // On success the browser is redirected to the provider.
    } catch {
      setFeedback({
        type: 'error',
        message: 'Social sign-in is not configured for this workspace.',
      });
    } finally {
      setSocialBusy(null);
    }
  };

  const handleAccountSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setInvalidField(null);

    const trimmedEmail = email.trim();
    if (
      !trimmedEmail ||
      !trimmedEmail.includes('@') ||
      !trimmedEmail.includes('.')
    ) {
      triggerFieldError(
        'email',
        'Please enter a valid school email address.'
      );
      return;
    }

    setStep('password');
    setSlideIndex(1);
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setInvalidField(null);

    if (!password) {
      triggerFieldError('password', 'Please enter your password.');
      return;
    }

    setBusy(true);
    let supabase: ReturnType<typeof getSupabase>;
    try {
      supabase = getSupabase();
    } catch {
      setBusy(false);
      setFeedback({
        type: 'error',
        message: 'Sign-in is not configured yet — the database is not running.',
      });
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (signInError) {
      triggerFieldError('password', 'Email or password is incorrect. Please try again.');
      return;
    }
    await continueAfterPassword();
  };

  const handleCodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setInvalidField(null);

    if (otpDigits.some((digit) => digit.trim() === '')) {
      triggerFieldError(
        'code',
        'Please enter the complete 6-digit verification code.'
      );
      return;
    }
    if (!mfaFactorId) {
      triggerFieldError('code', 'Verification session expired — sign in again.');
      return;
    }

    setBusy(true);
    try {
      const supabase = getSupabase();
      let challengeId = mfaChallengeId;
      if (!challengeId) {
        const { data: challenge, error: challengeError } =
          await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
        if (challengeError || !challenge) {
          setBusy(false);
          triggerFieldError('code', 'Could not start verification. Try again.');
          return;
        }
        challengeId = challenge.id;
        setMfaChallengeId(challenge.id);
      }
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId,
        code: otpDigits.join(''),
      });
      setBusy(false);
      if (verifyError) {
        triggerFieldError('code', 'That code did not work. Try again.');
        return;
      }
      setAuthSuccess({
        heading: 'Portal access verified',
        detail:
          'Two-factor authentication passed. Welcome to your EduTrack workspace.',
        identity: email.trim(),
        method: 'Email, Password & Authenticator',
      });
    } catch {
      setBusy(false);
      triggerFieldError('code', 'Verification failed. Try again.');
    }
  };

  const issueNewChallenge = async () => {
    if (!mfaFactorId) return;
    try {
      const supabase = getSupabase();
      const { data: challenge } = await supabase.auth.mfa.challenge({
        factorId: mfaFactorId,
      });
      if (challenge) setMfaChallengeId(challenge.id);
    } catch {
      // ignore — verify will re-challenge if needed
    }
  };

  const handleResendCode = () => {
    if (resendCooldown > 0) return;
    setOtpDigits(['', '', '', '', '', '']);
    void issueNewChallenge();
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    setFeedback({
      type: 'info',
      message: 'A fresh challenge was issued — enter the latest code from your authenticator app.',
    });
    window.requestAnimationFrame(() => {
      otpRefs.current[0]?.focus();
    });
  };

  const handleForgotSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = (forgotEmail || email).trim();
    if (!target || !target.includes('@')) return;
    setForgotBusy(true);
    try {
      await getSupabase().auth.resetPasswordForEmail(target, {
        redirectTo: `${window.location.origin}/forgot-password`,
      });
    } catch {
      // Always show the same confirmation to avoid account enumeration.
    }
    setForgotBusy(false);
    setForgotSent(true);
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (invalidField === 'code') {
      setInvalidField(null);
      setFeedback(null);
    }

    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6 - index).split('');
      const next = [...otpDigits];
      chars.forEach((char, offset) => {
        next[index + offset] = char;
      });
      setOtpDigits(next);
      const nextFocus = Math.min(index + chars.length, 5);
      otpRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        otpRefs.current[index - 1]?.focus();
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((char, idx) => {
      next[idx] = char;
    });
    setOtpDigits(next);
    setInvalidField(null);
    setFeedback(null);
    const focusIndex = Math.min(pasted.length, 5);
    otpRefs.current[focusIndex]?.focus();
  };

  const handleResetFlow = () => {
    setAuthSuccess(null);
    setStep('account');
    setSlideIndex(0);
    setPassword('');
    setShowPassword(false);
    setOtpDigits(['', '', '', '', '', '']);
    setMfaFactorId(null);
    setMfaChallengeId(null);
    setResendCooldown(0);
    setSocialBusy(null);
    setFeedback(null);
    setInvalidField(null);
  };

  const renderRememberCheckbox = (inputId: string) => (
    <div className="mt-3">
      <label
        htmlFor={inputId}
        className="inline-flex items-center gap-2.5 cursor-pointer select-none group"
      >
        <span className="relative flex items-center justify-center shrink-0">
          <input
            id={inputId}
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[#0F172A]/40 peer-focus-visible:ring-offset-2 ${
              rememberDevice
                ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-sm'
                : 'bg-white border-[#CBD5E1] text-transparent group-hover:border-[#94A3B8]'
            }`}
          >
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </span>
        </span>
        <span className="text-[13px] text-[#475569] group-hover:text-[#0F172A] font-medium transition-colors">
          Remember this device for 30 days
        </span>
      </label>
    </div>
  );

  const legalFooter = (
    <p className="mt-4 text-center text-[12px] leading-[1.5] text-[#64748B]">
      By continuing, you agree to the{' '}
      <button
        type="button"
        onClick={() => setLegalDoc('terms')}
        className="underline text-[#0F172A] font-medium hover:text-[#1E293B] cursor-pointer"
      >
        Acceptable Use Policy
      </button>{' '}
      and{' '}
      <button
        type="button"
        onClick={() => setLegalDoc('privacy')}
        className="underline text-[#0F172A] font-medium hover:text-[#1E293B] cursor-pointer"
      >
        Data Privacy Notice
      </button>
      .
    </p>
  );

  return (
    <main className="edutrack-login h-dvh w-full overflow-hidden grid grid-cols-1 md:grid-cols-[52%_48%] lg:grid-cols-[56%_44%] bg-white font-sans">
      {/* Left Column: Edge-to-Edge Automated Academic Showcase */}
      <aside className="hidden md:block w-full h-full overflow-hidden bg-[#0B130F]">
        <TestimonialCarousel
          activeIndex={slideIndex}
          onSelect={setSlideIndex}
          onPrev={handlePrevSlide}
          onNext={handleNextSlide}
          onPauseChange={setIsCarouselPaused}
        />
      </aside>

      {/* Right Column: High-End Pure White Academic Authentication Panel */}
      <section className="h-full overflow-y-auto flex flex-col bg-white px-6 sm:px-10 md:px-12 lg:px-10 xl:px-12 py-6 sm:py-8">
        <div className="w-full max-w-[520px] mx-auto flex-1 flex flex-col min-h-0">
          {/* Institutional Header */}
          <header className="flex items-center justify-between gap-3 pb-3 shrink-0 border-b border-[#F1F5F9]">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-[8px] bg-[#0F172A] flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(15,23,42,0.18)]"
                aria-hidden="true"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M4 19V7.5L12 4L20 7.5V19"
                    stroke="#FFFFFF"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M8.5 19V11.5C8.5 9.84 10.07 8.5 12 8.5C13.93 8.5 15.5 9.84 15.5 11.5V19"
                    stroke="#38BDF8"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                  <path
                    d="M3 19H21"
                    stroke="#FFFFFF"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-[15.5px] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
                  EduTrack
                </p>
                <p className="text-[12px] text-[#64748B] font-medium leading-tight mt-0.5 truncate">
                  Staff Portal
                </p>
              </div>
            </div>
          </header>

          {/* Main Form Stack */}
          <div className="w-full pt-10 sm:pt-14 pb-8">
            {authSuccess ? (
              <div
                role="status"
                aria-live="polite"
                className="w-full border border-[#E2E8F0] rounded-[10px] p-6 sm:p-7 bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12)] animate-success-card"
              >
                <div className="relative w-12 h-12 flex items-center justify-center">
                  <span
                    className="absolute inset-0 rounded-full bg-[#10B981]/20 animate-success-halo"
                    aria-hidden="true"
                  />
                  <div className="relative w-12 h-12 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center animate-success-ring">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 32 32"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path
                        d="M7.5 16.5L13.2 22.2L24.5 10.5"
                        stroke="#059669"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="animate-checkmark-draw"
                      />
                    </svg>
                  </div>
                </div>

                <h1 className="mt-4 text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] text-[#0F172A]">
                  {authSuccess.heading}
                </h1>
                <p className="mt-1.5 text-[14px] leading-[1.5] text-[#475569]">
                  {authSuccess.detail}
                </p>

                <div className="mt-4 pt-4 border-t border-[#F1F5F9] space-y-2.5 text-[13px]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#64748B]">Account</span>
                    <span className="font-semibold text-[#0F172A] truncate">
                      {authSuccess.identity}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#64748B]">Authentication</span>
                    <span className="font-semibold text-[#0F172A] truncate">
                      {authSuccess.method}
                    </span>
                  </div>
                  {rememberDevice && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#64748B]">Device trust</span>
                      <span className="font-semibold text-[#059669]">
                        Remembered for 30 days
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/app')}
                  className="w-full h-[46px] mt-6 rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] text-white text-[14px] font-semibold shadow-[0_4px_12px_rgba(15,23,42,0.2)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40 focus-visible:ring-offset-2"
                >
                  Enter Staff Portal
                </button>

                <button
                  type="button"
                  onClick={handleResetFlow}
                  className="w-full mt-3 py-1.5 text-[13px] font-medium text-[#64748B] hover:text-[#0F172A] underline transition-colors cursor-pointer"
                >
                  Sign in with a different account
                </button>
              </div>
            ) : (
              <div>
                {/* Centered brand mark above the sign-in prompt */}
                <div className="flex justify-center mb-7">
                  <div
                    className="w-[68px] h-[68px] rounded-[16px] bg-[#0F172A] flex items-center justify-center shadow-[0_8px_24px_rgba(15,23,42,0.22)]"
                    aria-hidden="true"
                  >
                    <svg
                      width="34"
                      height="34"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M4 19V7.5L12 4L20 7.5V19"
                        stroke="#FFFFFF"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8.5 19V11.5C8.5 9.84 10.07 8.5 12 8.5C13.93 8.5 15.5 9.84 15.5 11.5V19"
                        stroke="#38BDF8"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                      <path
                        d="M3 19H21"
                        stroke="#FFFFFF"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {step === 'account' && (
                  <div>
                    <h1 className="text-[26px] sm:text-[30px] font-bold tracking-[-0.025em] leading-[1.18] text-[#0F172A]">
                      Sign in to portal
                    </h1>
                    <p className="mt-1.5 text-[14px] text-[#64748B]">
                      Access attendance, assessments, fees and parent communication.
                    </p>

                    <form
                      onSubmit={handleAccountSubmit}
                      noValidate
                      className="mt-4 sm:mt-5"
                    >
                      <div
                        className={
                          shakingField === 'name' ? 'animate-field-shake' : ''
                        }
                      >
                        <label
                          htmlFor="name"
                          className="block text-[13px] font-semibold text-[#1E293B] mb-1.5"
                        >
                          Full name
                        </label>
                        <input
                          id="name"
                          type="text"
                          autoComplete="name"
                          value={name}
                          aria-invalid={invalidField === 'name'}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (invalidField === 'name') {
                              setInvalidField(null);
                              setFeedback(null);
                            }
                          }}
                          placeholder="Ama Admin"
                          className={`w-full h-[46px] px-3.5 rounded-[8px] text-[14.5px] text-[#0F172A] placeholder:text-[#94A3B8] border outline-none transition-all duration-150 ${
                            invalidField === 'name'
                              ? 'bg-white border-[#EF4444] shadow-[0_0_0_3px_rgba(239,68,68,0.12)]'
                              : 'bg-[#F8FAFC] focus:bg-white border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#0F172A] focus:shadow-[0_0_0_3px_rgba(15,23,42,0.08)]'
                          }`}
                        />
                      </div>

                      <div
                        className={`mt-3.5 ${
                          shakingField === 'email' ? 'animate-field-shake' : ''
                        }`}
                      >
                        <label
                          htmlFor="email"
                          className="block text-[13px] font-semibold text-[#1E293B] mb-1.5"
                        >
                          School email
                        </label>
                        <input
                          id="email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          aria-invalid={invalidField === 'email'}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (invalidField === 'email') {
                              setInvalidField(null);
                              setFeedback(null);
                            }
                          }}
                          placeholder="you@school.edu.gh"
                          className={`w-full h-[46px] px-3.5 rounded-[8px] text-[14.5px] text-[#0F172A] placeholder:text-[#94A3B8] border outline-none transition-all duration-150 ${
                            invalidField === 'email'
                              ? 'bg-white border-[#EF4444] shadow-[0_0_0_3px_rgba(239,68,68,0.12)]'
                              : 'bg-[#F8FAFC] focus:bg-white border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#0F172A] focus:shadow-[0_0_0_3px_rgba(15,23,42,0.08)]'
                          }`}
                        />
                      </div>

                      {renderRememberCheckbox('remember-email')}

                      {feedback && (
                        <p
                          role="status"
                          className={`mt-3 text-[13px] px-3.5 py-2 rounded-[8px] border font-medium ${
                            feedback.type === 'error'
                              ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]'
                              : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]'
                          }`}
                        >
                          {feedback.message}
                        </p>
                      )}

                      <button
                        type="submit"
                        className="w-full h-[46px] mt-4 rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] active:scale-[0.99] text-white text-[14.5px] font-semibold tracking-[-0.005em] shadow-[0_4px_12px_rgba(15,23,42,0.2)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40 focus-visible:ring-offset-2"
                      >
                        Continue
                      </button>
                    </form>

                    <div className="my-4 flex items-center gap-3">
                      <div className="flex-1 border-t border-[#E2E8F0]" />
                      <span className="text-[12px] font-medium text-[#64748B]">or</span>
                      <div className="flex-1 border-t border-[#E2E8F0]" />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleSocialAuth('google')}
                        disabled={socialBusy !== null}
                        className="w-full h-[44px] px-3 rounded-[8px] bg-white border border-[#CBD5E1] hover:border-[#94A3B8] hover:bg-[#F8FAFC] active:scale-[0.99] disabled:opacity-60 shadow-sm flex items-center justify-center gap-2 text-[13.5px] font-semibold text-[#0F172A] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/30"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          className="shrink-0"
                        >
                          <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                          />
                          <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                          />
                          <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                          />
                          <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                          />
                        </svg>
                        <span className="truncate">
                          {socialBusy === 'google' ? 'Redirecting…' : 'Google'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSocialAuth('apple')}
                        disabled={socialBusy !== null}
                        className="w-full h-[44px] px-3 rounded-[8px] bg-white border border-[#CBD5E1] hover:border-[#94A3B8] hover:bg-[#F8FAFC] active:scale-[0.99] disabled:opacity-60 shadow-sm flex items-center justify-center gap-2 text-[13.5px] font-semibold text-[#0F172A] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/30"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className="text-[#0F172A] -mt-0.5 shrink-0"
                          aria-hidden="true"
                        >
                          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                        </svg>
                        <span className="truncate">
                          {socialBusy === 'apple' ? 'Redirecting…' : 'Apple'}
                        </span>
                      </button>
                    </div>

                    {feedback && (
                      <p
                        role="status"
                        className={`mt-3 text-[13px] px-3.5 py-2 rounded-[8px] border font-medium ${
                          feedback.type === 'error'
                            ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]'
                            : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]'
                        }`}
                      >
                        {feedback.message}
                      </p>
                    )}

                    {legalFooter}
                  </div>
                )}

                {step === 'password' && (
                  <div>
                    <h1 className="text-[26px] sm:text-[30px] font-bold tracking-[-0.025em] leading-[1.18] text-[#0F172A]">
                      Enter portal password
                    </h1>
                    <p className="mt-1.5 text-[14px] leading-[1.4] text-[#64748B]">
                      Enter your password or request a reset verification code.
                    </p>

                    <form
                      onSubmit={(e) => void handlePasswordSubmit(e)}
                      noValidate
                      className="mt-4 sm:mt-5"
                    >
                      <div
                        className={
                          shakingField === 'password'
                            ? 'animate-field-shake'
                            : ''
                        }
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="password"
                            className="block text-[13px] font-semibold text-[#1E293B]"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotEmail(email || '');
                              setForgotSent(false);
                              setShowForgotPassword(true);
                            }}
                            className="text-[12px] text-[#0F172A] font-semibold underline hover:text-[#334155] transition-colors cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            aria-invalid={invalidField === 'password'}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (invalidField === 'password') {
                                setInvalidField(null);
                                setFeedback(null);
                              }
                            }}
                            placeholder="Enter password"
                            className={`w-full h-[46px] pl-3.5 pr-11 rounded-[8px] text-[14.5px] text-[#0F172A] placeholder:text-[#94A3B8] border outline-none transition-all duration-150 ${
                              invalidField === 'password'
                                ? 'bg-white border-[#EF4444] shadow-[0_0_0_3px_rgba(239,68,68,0.12)]'
                                : 'bg-[#F8FAFC] focus:bg-white border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#0F172A] focus:shadow-[0_0_0_3px_rgba(15,23,42,0.1)]'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={
                              showPassword ? 'Hide password' : 'Show password'
                            }
                            aria-pressed={showPassword}
                            aria-controls="password"
                            title={
                              showPassword ? 'Hide password' : 'Show password'
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0] active:scale-95 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      {renderRememberCheckbox('remember-password')}

                      {feedback && (
                        <p
                          role="status"
                          className={`mt-3 text-[13px] px-3.5 py-2 rounded-[8px] border font-medium ${
                            feedback.type === 'error'
                              ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]'
                              : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]'
                          }`}
                        >
                          {feedback.message}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full h-[46px] mt-4 sm:mt-5 rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60 text-white text-[14.5px] font-semibold tracking-[-0.005em] shadow-[0_4px_12px_rgba(15,23,42,0.2)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40 focus-visible:ring-offset-2"
                      >
                        {busy ? 'Signing in…' : 'Continue'}
                      </button>

                      <div className="mt-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setStep('account');
                            setSlideIndex(0);
                            setFeedback(null);
                            setInvalidField(null);
                          }}
                          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Back to school email</span>
                        </button>
                      </div>
                    </form>

                    {legalFooter}
                  </div>
                )}

                {step === 'code' && (
                  <div>
                    <h1 className="text-[26px] sm:text-[30px] font-bold tracking-[-0.025em] leading-[1.18] text-[#0F172A]">
                      Verify your sign-in
                    </h1>
                    <p className="mt-1.5 text-[14px] leading-[1.5] text-[#64748B]">
                      Enter the 6-digit code from your authenticator app for{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {maskEmail(email)}
                      </span>{' '}
                      and do not share this code with anyone.
                    </p>

                    <form
                      onSubmit={(e) => void handleCodeSubmit(e)}
                      noValidate
                      className="mt-5"
                    >
                      <div
                        className={`grid grid-cols-6 gap-2.5 max-w-[380px] ${
                          shakingField === 'code' ? 'animate-field-shake' : ''
                        }`}
                      >
                        {otpDigits.map((digit, index) => (
                          <input
                            key={index}
                            ref={(el) => {
                              otpRefs.current[index] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={1}
                            value={digit}
                            aria-label={`Verification digit ${index + 1}`}
                            aria-invalid={invalidField === 'code'}
                            onChange={(e) =>
                              handleOtpChange(index, e.target.value)
                            }
                            onKeyDown={(e) => handleOtpKeyDown(index, e)}
                            onPaste={handleOtpPaste}
                            className={`w-full h-[54px] sm:h-[60px] rounded-[8px] text-center text-[22px] sm:text-[24px] font-bold tabular-nums text-[#0F172A] border outline-none transition-all duration-150 ${
                              invalidField === 'code'
                                ? 'bg-white border-[#EF4444] shadow-[0_0_0_3px_rgba(239,68,68,0.12)]'
                                : digit
                                  ? 'bg-white border-[#0F172A] shadow-sm'
                                  : 'bg-[#F8FAFC] focus:bg-white border-[#CBD5E1] focus:border-[#0F172A] focus:shadow-[0_0_0_3px_rgba(15,23,42,0.1)]'
                            }`}
                          />
                        ))}
                      </div>

                      {feedback && (
                        <p
                          role="status"
                          className={`mt-3.5 text-[13px] px-3.5 py-2 rounded-[8px] border font-medium ${
                            feedback.type === 'error'
                              ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]'
                              : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]'
                          }`}
                        >
                          {feedback.message}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full h-[46px] mt-6 rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60 text-white text-[14.5px] font-semibold tracking-[-0.005em] shadow-[0_4px_12px_rgba(15,23,42,0.2)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40 focus-visible:ring-offset-2"
                      >
                        {busy ? 'Verifying…' : 'Verify & Sign In'}
                      </button>

                      <div className="mt-4 flex items-center justify-between text-[13px]">
                        <button
                          type="button"
                          onClick={() => {
                            setStep('password');
                            setSlideIndex(1);
                            setFeedback(null);
                            setInvalidField(null);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Back</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleResendCode}
                          disabled={resendCooldown > 0}
                          className={`font-semibold transition-colors tabular-nums ${
                            resendCooldown > 0
                              ? 'text-[#94A3B8] cursor-not-allowed'
                              : 'underline text-[#0F172A] hover:text-[#1E293B] cursor-pointer'
                          }`}
                        >
                          {resendCooldown > 0
                            ? `New challenge in ${resendCooldown}s`
                            : 'New challenge'}
                        </button>
                      </div>
                    </form>

                    {legalFooter}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Minimal Institutional Footer */}
          <footer className="mt-auto pt-2 text-[12px] text-[#64748B] font-medium shrink-0">
            <span>© {new Date().getFullYear()} EduTrack</span>
          </footer>
        </div>
      </section>

      {/* Forgot Password Modal Dialog */}
      {showForgotPassword && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setShowForgotPassword(false)}
        >
          <div
            className="w-full max-w-[420px] rounded-[10px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h2
                id="forgot-modal-title"
                className="text-[18px] font-bold text-[#0F172A]"
              >
                Reset portal password
              </h2>
              <button
                type="button"
                onClick={() => setShowForgotPassword(false)}
                aria-label="Close dialog"
                className="p-1.5 rounded-[6px] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {forgotSent ? (
              <div className="mt-4 space-y-4">
                <p className="text-[14px] leading-[1.5] text-[#475569]">
                  If that address is registered, a secure password reset link has been sent to{' '}
                  <span className="font-semibold text-[#0F172A]">
                    {maskEmail(forgotEmail || email)}
                  </span>
                  . Please check your inbox.
                </p>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="w-full h-[44px] rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] text-white text-[14px] font-semibold transition-colors cursor-pointer shadow-sm"
                >
                  Return to sign in
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleForgotSubmit(e)}
                className="mt-4 space-y-4"
              >
                <p className="text-[14px] leading-[1.5] text-[#475569]">
                  Enter your school email address below and we will send you a secure reset link.
                </p>
                <div>
                  <label
                    htmlFor="forgot-email-input"
                    className="block text-[12px] font-semibold text-[#1E293B] mb-1.5"
                  >
                    School email
                  </label>
                  <input
                    id="forgot-email-input"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@school.edu.gh"
                    className="w-full h-[44px] px-3.5 rounded-[8px] text-[14px] text-[#0F172A] border border-[#CBD5E1] focus:border-[#0F172A] focus:shadow-[0_0_0_3px_rgba(15,23,42,0.08)] outline-none bg-[#F8FAFC] focus:bg-white transition-all"
                  />
                </div>
                <div className="flex items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(false)}
                    className="flex-1 h-[44px] rounded-[8px] bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-[14px] font-semibold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotBusy}
                    className="flex-1 h-[44px] rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-[14px] font-semibold transition-colors cursor-pointer shadow-sm"
                  >
                    {forgotBusy ? 'Sending…' : 'Send reset link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Legal Modal */}
      {legalDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-[440px] rounded-[10px] bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h2
                id="legal-modal-title"
                className="text-[18px] font-bold text-[#0F172A]"
              >
                {legalDoc === 'terms'
                  ? 'Acceptable Use Policy'
                  : 'Data Privacy Notice'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-[6px] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-[14px] leading-[1.6] text-[#475569]">
              {legalDoc === 'terms'
                ? 'All staff agree to safeguard institutional credentials, respect student data privacy, and use EduTrack strictly for authorised school administration purposes.'
                : 'EduTrack safeguards school and student records with role-based access controls, audit logging, and encryption in transit and at rest. Verification codes are used strictly for secure authentication.'}
            </p>
            <button
              type="button"
              onClick={() => setLegalDoc(null)}
              className="w-full h-[44px] mt-5 rounded-[8px] bg-[#0F172A] hover:bg-[#1E293B] text-white text-[14px] font-semibold transition-colors cursor-pointer shadow-sm"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
