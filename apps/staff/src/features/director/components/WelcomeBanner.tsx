import React from 'react';
import {
  Sunrise,
  Sun,
  Moon,
  ArrowUpRight,
  SlidersHorizontal,
  X,
  CheckCircle2,
  Megaphone,
  ShieldCheck,
} from 'lucide-react';
import type { ApprovalDelegation } from '../types/school';
import { AnimatedNumber } from './AnimatedNumber';

interface WelcomeBannerProps {
  directorName: string;
  currentTerm: string;
  academicYear: string;
  schoolMeanScore: number;
  missingMarksCount: number;
  pendingApprovalsCount: number;
  activeDelegation?: ApprovalDelegation | undefined;
  onDismiss: () => void;
  onSendNotice: () => void;
  onReviewApprovals: () => void;
  onToggleCustomize: () => void;
}

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) {
    return {
      salutation: 'Good morning',
      subnote: 'Morning campus attendance, bursar desks, and academic mark submissions are synced.',
      Icon: Sunrise,
    };
  }
  if (hour < 18) {
    return {
      salutation: 'Good afternoon',
      subnote: 'Whole-school academic pacing, tuition collections, and faculty readiness are live for oversight.',
      Icon: Sun,
    };
  }
  return {
    salutation: 'Good evening',
    subnote: 'End-of-day cashier reconciliations and high-value approval requests are ready for review.',
    Icon: Moon,
  };
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  directorName,
  currentTerm,
  academicYear,
  schoolMeanScore,
  missingMarksCount,
  pendingApprovalsCount,
  activeDelegation,
  onDismiss,
  onSendNotice,
  onReviewApprovals,
  onToggleCustomize,
}) => {
  const { salutation, subnote, Icon } = getTimeGreeting();
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <section
      aria-label="Director oversight summary"
      className="animate-fade-slide-up relative mb-5 rounded-[24px] overflow-hidden bg-gradient-to-r from-white via-white to-[#FFF3EB] border border-black/[0.04] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
    >
      {/* Subtle Architectural Horizon Motif */}
      <svg
        viewBox="0 0 320 140"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none select-none absolute right-0 top-0 h-full w-[280px] sm:w-[340px]"
      >
        <defs>
          <radialGradient id="welcomeHorizonSchool" cx="80%" cy="55%" r="60%">
            <stop offset="0%" stopColor="#FF6A1A" stopOpacity="0.16" />
            <stop offset="65%" stopColor="#FF6A1A" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#FF6A1A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="140" fill="url(#welcomeHorizonSchool)" />
        <circle cx="255" cy="74" r="56" stroke="#FF6A1A" strokeOpacity="0.18" strokeWidth="1" />
        <circle cx="255" cy="74" r="36" stroke="#FF6A1A" strokeOpacity="0.28" strokeWidth="1" />
        <circle cx="255" cy="74" r="18" fill="#FF6A1A" fillOpacity="0.14" />
        <path d="M180 112 H310" stroke="#FF6A1A" strokeOpacity="0.14" strokeWidth="1" />
      </svg>

      {/* Dismiss Button */}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Hide welcome banner"
        title="Hide welcome banner"
        className="absolute top-3.5 right-3.5 z-20 w-7 h-7 rounded-full bg-black/[0.04] hover:bg-black/[0.08] flex items-center justify-center text-[#666666] hover:text-[#171717] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 pr-8">
        {/* Left: Greeting + Academic Term Context */}
        <div className="flex items-start sm:items-center gap-4">
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-[#FFF1E8] border border-[#FF6A1A]/15 items-center justify-center shrink-0">
            <Icon className="w-5 h-5 text-[#FF6A1A] stroke-[1.8]" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#7A7A7A]">
              <span>{formattedDate}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FF6A1A] font-semibold">
                {currentTerm} · {academicYear}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#2F7A5B]">
                <ShieldCheck className="w-3.5 h-3.5" />
                MFA Verified
              </span>
              {activeDelegation && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#C2410C] font-semibold tabular-nums">
                    Away Delegation → {activeDelegation.delegateName} ({activeDelegation.startDate} to {activeDelegation.endDate})
                  </span>
                </>
              )}
            </div>

            <h2 className="mt-0.5 text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#171717]">
              {salutation}, {directorName}
            </h2>

            <p className="mt-0.5 text-[13px] text-[#5E5E5E] leading-relaxed">
              {subnote} Academic Mean:{' '}
              <span className="font-semibold text-[#171717] tabular-nums">
                <AnimatedNumber value={schoolMeanScore} decimals={1} suffix="%" />
              </span>{' '}
              across 6 cohorts,{' '}
              <span className="font-semibold text-[#171717] tabular-nums">
                <AnimatedNumber value={missingMarksCount} />
              </span>{' '}
              classes awaiting marks, and{' '}
              <span className="font-semibold text-[#171717] tabular-nums">
                <AnimatedNumber value={pendingApprovalsCount} />
              </span>{' '}
              items queued for sign-off.
            </p>
          </div>
        </div>

        {/* Right: Director Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pendingApprovalsCount > 0 ? (
            <button
              type="button"
              onClick={onReviewApprovals}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#191919] hover:bg-[#2C2C2C] text-white text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-[#FF6A1A]" />
              <span>Approvals Queue ({pendingApprovalsCount})</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F2F7F4] text-[#2F7A5B] text-[12.5px] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>All Approvals Signed</span>
            </span>
          )}

          <button
            type="button"
            onClick={onSendNotice}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF1E8] hover:bg-[#FFE4D4] text-[#C2410C] text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Send Notice</span>
          </button>

          <button
            type="button"
            onClick={onToggleCustomize}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#F5F5F5] border border-black/[0.08] text-[#222222] text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A1A]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize Grid</span>
          </button>
        </div>
      </div>
    </section>
  );
};
