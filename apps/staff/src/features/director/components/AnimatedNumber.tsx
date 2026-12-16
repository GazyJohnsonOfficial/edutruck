import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CurrencyCode} from '../types/school';
import { formatMoney } from '../types/school';

interface RollingCharacterProps {
  char: string;
  slotKey: string;
  staggerMs: number;
  duration: number;
  reducedMotion: boolean;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

const RollingDigitSlot: React.FC<RollingCharacterProps> = ({
  char,
  staggerMs,
  duration,
  reducedMotion,
}) => {
  const targetDigit = Number(char);
  const [activeDigit, setActiveDigit] = useState<number>(() =>
    reducedMotion ? targetDigit : 0
  );
  const mountedRef = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      setActiveDigit(targetDigit);
      return;
    }

    if (!mountedRef.current) {
      mountedRef.current = true;
      const raf = requestAnimationFrame(() => {
        setActiveDigit(targetDigit);
      });
      return () => cancelAnimationFrame(raf);
    }

    setActiveDigit(targetDigit);
  }, [targetDigit, reducedMotion]);

  if (reducedMotion) {
    return <span className="inline-block tabular-nums">{char}</span>;
  }

  return (
    <span
      className="relative inline-block h-[1.2em] w-[0.62em] overflow-hidden text-center tabular-nums select-none"
      aria-hidden="true"
    >
      <span
        style={{
          transform: `translate3d(0, -${activeDigit * 10}%, 0)`,
          transition: `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1) ${staggerMs}ms`,
        }}
        className="flex flex-col will-change-transform"
      >
        {DIGITS.map((d) => (
          <span
            key={d}
            className="h-[1.2em] leading-[1.2em] flex items-center justify-center shrink-0"
          >
            {d}
          </span>
        ))}
      </span>
    </span>
  );
};

interface RollingTextProps {
  formatted: string;
  duration?: number;
  className?: string | undefined;
}

const RollingFormattedValue: React.FC<RollingTextProps> = ({
  formatted,
  duration = 620,
  className,
}) => {
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Anchor slots relative to the decimal point (or string end) so place values stay aligned
  const dotIdx = formatted.indexOf('.');
  const anchorIdx = dotIdx === -1 ? formatted.length : dotIdx;

  const chars = formatted.split('');

  return (
    <span
      aria-label={formatted}
      className={`inline-flex items-center align-baseline tabular-nums ${className ?? ''}`}
    >
      <span className="sr-only">{formatted}</span>
      {chars.map((char, idx) => {
        const isDigit = char >= '0' && char <= '9';
        const relPos = idx - anchorIdx;
        const slotKey = relPos < 0 ? `int-${anchorIdx - idx}` : `dec-${idx - anchorIdx}`;

        if (!isDigit) {
          return (
            <span
              key={`sep-${slotKey}-${char}`}
              aria-hidden="true"
              className="inline-flex h-[1.2em] leading-[1.2em] items-center"
            >
              {char}
            </span>
          );
        }

        const distanceFromRight = Math.max(0, chars.length - 1 - idx);
        const staggerMs = Math.min(distanceFromRight * 22, 130);

        return (
          <RollingDigitSlot
            key={slotKey}
            slotKey={slotKey}
            char={char}
            staggerMs={staggerMs}
            duration={duration}
            reducedMotion={reducedMotion}
          />
        );
      })}
    </span>
  );
};

interface AnimatedNumberProps {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  hidden?: boolean;
  hiddenText?: string;
  format?: (val: number) => string;
  className?: string | undefined;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  duration = 620,
  decimals = 0,
  prefix = '',
  suffix = '',
  hidden = false,
  hiddenText = '•••',
  format,
  className,
}) => {
  if (hidden) {
    return <span className={className}>{hiddenText}</span>;
  }

  const formatted = format
    ? format(value)
    : `${prefix}${value.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}${suffix}`;

  return <RollingFormattedValue formatted={formatted} duration={duration} className={className} />;
};

interface AnimatedMoneyProps {
  value: number;
  currency: CurrencyCode;
  decimals?: number;
  hidden?: boolean;
  duration?: number;
  className?: string | undefined;
}

export const AnimatedMoney: React.FC<AnimatedMoneyProps> = ({
  value,
  currency,
  decimals = 0,
  hidden = false,
  duration = 620,
  className,
}) => {
  return (
    <AnimatedNumber
      value={value}
      duration={duration}
      hidden={hidden}
      hiddenText={formatMoney(0, currency, { decimals, hidden: true })}
      format={(val) =>
        formatMoney(decimals === 0 ? Math.round(val) : val, currency, {
          decimals,
          hidden: false,
        })
      }
      className={className}
    />
  );
};
