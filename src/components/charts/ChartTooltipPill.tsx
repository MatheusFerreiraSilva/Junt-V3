import React from 'react';

export interface ChartTooltipPillProps {
  title: string;
  value: string;
  subtitle?: string;
  badgeText?: string;
  tone?: 'emerald' | 'coral' | 'cobalt' | 'marigold' | 'calm' | 'watch' | 'over';
  /** Posição horizontal em porcentagem (0..100) dentro do contêiner pai */
  anchorPercentX?: number;
}

const BADGE_CLASS_BY_TONE: Record<
  NonNullable<ChartTooltipPillProps['tone']>,
  string
> = {
  emerald: 'bg-[#10B981]/15 border-[#10B981]/40 text-[var(--text-emerald)]',
  calm: 'bg-[#10B981]/15 border-[#10B981]/40 text-[var(--text-emerald)]',
  cobalt: 'bg-[#4B6BFB]/15 border-[#4B6BFB]/40 text-[var(--pop-cobalt)]',
  marigold: 'bg-[#F9C846]/18 border-[#F9C846]/45 text-[var(--text-marigold)]',
  watch: 'bg-[#F9C846]/18 border-[#F9C846]/45 text-[var(--text-marigold)]',
  coral: 'bg-[#F15B4C]/16 border-[#F15B4C]/45 text-[var(--text-coral)]',
  over: 'bg-[#F15B4C]/16 border-[#F15B4C]/45 text-[var(--text-coral)]',
};

/**
 * Tooltip editorial compacto reutilizável (hover, toque e teclado) com clamp seguro para 390px.
 */
export const ChartTooltipPill: React.FC<ChartTooltipPillProps> = ({
  title,
  value,
  subtitle,
  badgeText,
  tone = 'cobalt',
  anchorPercentX,
}) => {
  const alignmentClass =
    anchorPercentX === undefined
      ? ''
      : anchorPercentX < 25
        ? 'sm:justify-start'
        : anchorPercentX > 75
          ? 'sm:justify-end'
          : 'sm:justify-center';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="chart-tooltip-pill"
      className={`flex justify-stretch ${alignmentClass} w-full`}
    >
      <div className="w-full sm:w-auto sm:max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              {title}
            </span>
            {badgeText && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${BADGE_CLASS_BY_TONE[tone]}`}
              >
                {badgeText}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug break-words">
              {subtitle}
            </p>
          )}
        </div>

        <span className="text-xs sm:text-sm font-extrabold tabular-nums text-[var(--text-primary)] shrink-0">
          {value}
        </span>
      </div>
    </div>
  );
};
