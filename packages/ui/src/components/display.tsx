import type { ReactNode } from 'react';
import { formatPesewas } from '@edutrack/domain';
import { scoreText } from '@edutrack/domain';
import { cn } from '../lib/utils';

/** Money is rendered from integer pesewas, never from floats. */
export function MoneyText({ pesewas, className }: { pesewas: number | bigint; className?: string }) {
  return <span className={cn('tabular-nums', className)}>{formatPesewas(pesewas)}</span>;
}

/** Scores arrive as display strings; render without re-parsing. */
export function ScoreText({ score, className }: { score: string; className?: string }) {
  return <span className={cn('tabular-nums', className)}>{scoreText(score)}</span>;
}

const TONES = {
  neutral: 'bg-slate-100 text-slate-700',
  success: 'bg-emerald-100 text-emerald-800',
  warning: 'bg-amber-100 text-amber-800',
  danger: 'bg-red-100 text-red-800',
  info: 'bg-sky-100 text-sky-800',
} as const;

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}
