import React from 'react';
import {
  AlertCircle,
  WifiOff,
  RefreshCw,
  X,
  ShieldAlert,
} from 'lucide-react';

interface ErrorBannerProps {
  variant: 'offline' | 'sync' | 'storage';
  title: string;
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  retrying?: boolean;
}

export const ErrorStateBanner: React.FC<ErrorBannerProps> = ({
  variant,
  title,
  message,
  onRetry,
  onDismiss,
  retrying = false,
}) => {
  const Icon = variant === 'offline' ? WifiOff : variant === 'storage' ? ShieldAlert : AlertCircle;

  return (
    <div
      role="alert"
      className="animate-fade-slide-up mb-4 rounded-[20px] bg-[#FEF2F2] border border-[#DC2626]/20 px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_2px_10px_rgba(220,38,38,0.06)]"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        <div className="w-9 h-9 rounded-full bg-white border border-[#DC2626]/20 flex items-center justify-center text-[#DC2626] shrink-0">
          <Icon className="w-4 h-4 stroke-[2]" />
        </div>
        <div className="min-w-0">
          <div className="text-[13.5px] font-semibold text-[#991B1B]">{title}</div>
          <p className="text-[12.5px] text-[#B91C1C]/90 mt-0.5 leading-snug">{message}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 ml-auto">
        {onRetry && (
          <button
            type="button"
            disabled={retrying}
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-[12px] font-medium transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Retrying...' : 'Retry Sync'}</span>
          </button>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss alert"
            className="w-7 h-7 rounded-full bg-white/80 hover:bg-white border border-[#DC2626]/15 flex items-center justify-center text-[#991B1B] cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

interface InlineFieldErrorProps {
  id?: string;
  message?: string | null | undefined;
}

export const InlineFieldError: React.FC<InlineFieldErrorProps> = ({ id, message }) => {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#DC2626]"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
};
