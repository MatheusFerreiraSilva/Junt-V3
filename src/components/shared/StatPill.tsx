import React from 'react';

export type StatPillTone =
  | 'neutral'
  | 'emerald'
  | 'cobalt'
  | 'marigold'
  | 'coral'
  | 'violet'
  | 'lime';

export interface StatPillProps {
  label: string;
  value: string;
  hint?: string;
  deltaLabel?: string;
  tone?: StatPillTone;
  className?: string;
}

const ACCENT_INDICATOR: Record<StatPillTone, string> = {
  neutral: 'text-[var(--text-primary)]',
  emerald: 'text-[var(--text-emerald)]',
  cobalt: 'text-[var(--pop-cobalt)]',
  marigold: 'text-[var(--text-marigold)]',
  coral: 'text-[var(--text-coral)]',
  violet: 'text-[var(--pop-violet)]',
  lime: 'text-[var(--text-primary)]',
};

const DELTA_TONE: Record<StatPillTone, string> = {
  neutral: 'text-[var(--text-secondary)]',
  emerald: 'text-[var(--text-emerald)]',
  cobalt: 'text-[var(--pop-cobalt)]',
  marigold: 'text-[var(--text-marigold)]',
  coral: 'text-[var(--text-coral)]',
  violet: 'text-[var(--pop-violet)]',
  lime: 'text-[var(--text-primary)]',
};

export const StatPill: React.FC<StatPillProps> = ({
  label,
  value,
  hint,
  deltaLabel,
  tone = 'neutral',
  className = '',
}) => {
  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3.5 flex flex-col justify-between gap-1.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
          {label}
        </span>
        {deltaLabel && (
          <span
            className={`text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${DELTA_TONE[tone]}`}
          >
            {deltaLabel}
          </span>
        )}
      </div>

      <p
        className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums leading-tight ${ACCENT_INDICATOR[tone]}`}
      >
        {value}
      </p>

      {hint && (
        <p className="text-xs text-[var(--text-secondary)] leading-snug">
          {hint}
        </p>
      )}
    </div>
  );
};
