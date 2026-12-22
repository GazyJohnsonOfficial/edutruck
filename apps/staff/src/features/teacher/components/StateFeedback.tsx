import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  WifiOff,
  Info,
  CheckCircle2,
  X,
  RotateCcw,
  SearchX,
  ShieldAlert,
  ArrowLeft,
} from 'lucide-react';

export type AlertTone = 'error' | 'warning' | 'offline' | 'info' | 'success';

interface InlineAlertBannerProps {
  tone?: AlertTone;
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

const TONE_STYLES: Record<
  AlertTone,
  {
    wrapper: string;
    iconWrap: string;
    title: string;
    body: string;
    button: string;
  }
> = {
  error: {
    wrapper: 'bg-rose-50 border border-rose-200/90 text-rose-950',
    iconWrap: 'bg-rose-100 text-rose-600',
    title: 'text-rose-950',
    body: 'text-rose-800',
    button: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
  warning: {
    wrapper: 'bg-amber-50 border border-amber-200/90 text-amber-950',
    iconWrap: 'bg-amber-100 text-amber-700',
    title: 'text-amber-950',
    body: 'text-amber-800',
    button: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  offline: {
    wrapper: 'bg-neutral-950 border border-neutral-800 text-white',
    iconWrap: 'bg-amber-500/20 text-amber-300',
    title: 'text-white',
    body: 'text-neutral-300',
    button: 'bg-white hover:bg-neutral-200 text-neutral-950',
  },
  info: {
    wrapper: 'bg-white border border-neutral-200 text-neutral-900',
    iconWrap: 'bg-[#f5f6f7] text-neutral-700',
    title: 'text-neutral-950',
    body: 'text-neutral-600',
    button: 'bg-black hover:bg-neutral-800 text-white',
  },
  success: {
    wrapper: 'bg-emerald-50 border border-emerald-200/90 text-emerald-950',
    iconWrap: 'bg-emerald-100 text-[#22a028]',
    title: 'text-emerald-950',
    body: 'text-emerald-800',
    button: 'bg-[#22a028] hover:bg-emerald-700 text-white',
  },
};

export const InlineAlertBanner: React.FC<InlineAlertBannerProps> = ({
  tone = 'error',
  title,
  message,
  onRetry,
  retryLabel = 'Try Again',
  onDismiss,
  className = '',
}) => {
  const styles = TONE_STYLES[tone];

  const Icon =
    tone === 'offline'
      ? WifiOff
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'success'
          ? CheckCircle2
          : tone === 'info'
            ? Info
            : AlertCircle;

  return (
    <div
      role={tone === 'error' || tone === 'offline' || tone === 'warning' ? 'alert' : 'status'}
      className={`rounded-[20px] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${styles.wrapper} ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div
          className={`w-8 h-8 rounded-[12px] flex items-center justify-center shrink-0 ${styles.iconWrap}`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0 text-[12.5px] leading-snug">
          {title && <div className={`font-semibold ${styles.title}`}>{title}</div>}
          <p className={styles.body}>{message}</p>
        </div>
      </div>

      {(onRetry || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${styles.button}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{retryLabel}</span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss message"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                tone === 'offline'
                  ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                  : 'text-current/60 hover:text-current hover:bg-black/5'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface EmptyStateCardProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyStateCard: React.FC<EmptyStateCardProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}) => (
  <div className="py-10 px-5 text-center flex flex-col items-center justify-center space-y-3">
    <div className="w-11 h-11 rounded-[16px] bg-[#f5f6f7] text-neutral-500 flex items-center justify-center">
      {icon || <SearchX className="w-5 h-5" />}
    </div>
    <div className="max-w-sm space-y-1">
      <h3 className="text-[14.5px] font-semibold text-neutral-950">{title}</h3>
      <p className="text-[12.5px] text-neutral-500 leading-relaxed">{description}</p>
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-1 px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-[12.5px] font-medium transition-colors cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface AccessRestrictedCardProps {
  title: string;
  reason: string;
  onReturnDashboard: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const AccessRestrictedCard: React.FC<AccessRestrictedCardProps> = ({
  title,
  reason,
  onReturnDashboard,
  secondaryActionLabel,
  onSecondaryAction,
}) => (
  <div
    role="alert"
    className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.03)] max-w-xl mx-auto my-4 space-y-5"
  >
    <div className="flex items-start gap-4">
      <div className="w-11 h-11 rounded-[16px] bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
        <ShieldAlert className="w-5 h-5" />
      </div>
      <div className="space-y-1 min-w-0">
        <h2 className="text-[18px] font-semibold text-neutral-950">{title}</h2>
        <p className="text-[13px] text-neutral-600 leading-relaxed">{reason}</p>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={onReturnDashboard}
        className="px-4 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-white text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Return to Dashboard</span>
      </button>

      {secondaryActionLabel && onSecondaryAction && (
        <button
          type="button"
          onClick={onSecondaryAction}
          className="px-4 py-2.5 rounded-full bg-[#f5f6f7] hover:bg-neutral-200/70 text-neutral-900 text-[12.5px] font-medium transition-colors cursor-pointer"
        >
          {secondaryActionLabel}
        </button>
      )}
    </div>
  </div>
);
