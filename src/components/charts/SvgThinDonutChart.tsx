import React, { useMemo, useState } from 'react';
import type { ThinDonutModel } from '../../domain/wealthAndFireChartsHelpers';
import { ChartTooltipPill } from './ChartTooltipPill';

export interface SvgThinDonutChartProps {
  ariaLabel: string;
  model: ThinDonutModel;
  testId?: string;
  showTargetDriftBars?: boolean;
}

/**
 * Primitiva SVG pura de rosca fina (zero libs externas), com hover, toque e teclado WCAG AA.
 * Suporta modo `target_ghost` tracejado sereno quando o saldo total é R$ 0,00.
 */
export const SvgThinDonutChart: React.FC<SvgThinDonutChartProps> = ({
  ariaLabel,
  model,
  testId = 'svg-thin-donut-chart',
  showTargetDriftBars = false,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  const segments = model.segments;
  const safeIdx =
    segments.length === 0
      ? 0
      : Math.min(segments.length - 1, Math.max(0, selectedIdx));
  const activeSegment = segments[safeIdx] ?? null;

  const isGhost = model.mode === 'target_ghost';
  const center = model.viewBoxSize / 2;

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (segments.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % segments.length);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((prev) => (prev - 1 + segments.length) % segments.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % segments.length);
    }
  };

  const tooltipSubtitle = useMemo(() => {
    if (!activeSegment) return '';
    return activeSegment.subtitle;
  }, [activeSegment]);

  return (
    <div
      data-testid={testId}
      className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-5 items-center"
    >
      {/* Rosca SVG Fina */}
      <div className="relative mx-auto w-[196px] h-[196px] sm:w-[216px] sm:h-[216px] shrink-0">
        <svg
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          viewBox={`0 0 ${model.viewBoxSize} ${model.viewBoxSize}`}
          className="w-full h-full block select-none rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
        >
          {/* Trilha de fundo serena */}
          <circle
            cx={center}
            cy={center}
            r={model.radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.09"
            strokeWidth={model.strokeWidth}
          />

          {segments.map((seg, idx) => {
            if (!seg.pathData) return null;
            const isSelected = idx === safeIdx;
            return (
              <path
                key={seg.id}
                d={seg.pathData}
                fill="none"
                stroke={seg.color}
                strokeWidth={isSelected ? model.strokeWidth + 4 : model.strokeWidth}
                strokeLinecap={isGhost ? 'butt' : 'round'}
                strokeDasharray={isGhost ? '6 4' : undefined}
                strokeOpacity={isGhost ? (isSelected ? 0.85 : 0.45) : isSelected ? 1 : 0.68}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => setSelectedIdx(idx)}
                onTouchStart={() => setSelectedIdx(idx)}
              />
            );
          })}
        </svg>

        {/* Texto central */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {model.centerEyebrow}
          </span>
          <span className="font-editorial text-lg font-bold text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
            {model.centerValue}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-secondary)] mt-0.5 leading-tight">
            {model.centerHint}
          </span>
        </div>
      </div>

      {/* Legenda WCAG AA + Tooltip */}
      <div className="min-w-0 space-y-3">
        {segments.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 text-xs text-[var(--text-secondary)]">
            Ainda não há itens ativos para distribuir neste gráfico. Quando você
            registrar o primeiro valor, a divisão aparece aqui automaticamente.
          </div>
        ) : (
          <div className="space-y-2">
            {segments.map((seg, idx) => {
              const isSelected = idx === safeIdx;
              const actualPct = Math.min(100, Math.max(0, seg.shareBps / 100));
              const targetPct = Math.min(100, Math.max(0, seg.targetBps / 100));

              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  className={`w-full text-left rounded-2xl border px-3 py-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)]'
                      : 'bg-transparent border-[var(--border-subtle)] hover:bg-[var(--bg-surface-elevated)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                        {seg.ticker ? `${seg.ticker} · ${seg.label}` : seg.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-xs font-extrabold text-[var(--text-primary)]">
                        {isGhost ? `Alvo ${seg.sharePercentLabel}` : seg.sharePercentLabel}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {seg.formattedValue}
                      </span>
                    </div>
                  </div>

                  {showTargetDriftBars && (
                    <div className="mt-2 relative h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-visible">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${isGhost ? targetPct : actualPct}%`,
                          backgroundColor: seg.color,
                          opacity: isGhost ? 0.45 : 0.9,
                        }}
                      />
                      {!isGhost && (
                        <span
                          title={`Alvo: ${targetPct.toFixed(0)}%`}
                          className="absolute -top-0.5 bottom-[-2px] w-0.5 bg-[var(--text-primary)]/70 rounded-full"
                          style={{ left: `${targetPct}%` }}
                        />
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {activeSegment && (
          <ChartTooltipPill
            title={
              activeSegment.ticker
                ? `${activeSegment.ticker} · ${activeSegment.label}`
                : activeSegment.label
            }
            value={activeSegment.formattedValue}
            subtitle={tooltipSubtitle}
            badgeText={activeSegment.badgeText}
            tone={activeSegment.tone}
          />
        )}
      </div>
    </div>
  );
};
