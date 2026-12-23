import React, { useState } from 'react';
import type {
  ComparisonBarTone,
  HorizontalComparisonBarItem,
} from '../../domain/flowChartsViewHelpers';
import { ChartTooltipPill } from './ChartTooltipPill';

export interface SvgHorizontalComparisonBarsProps {
  ariaLabel: string;
  items: readonly HorizontalComparisonBarItem[];
  actualCaption?: string;
  targetCaption?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  testId?: string;
  scalePerRow?: boolean;
}

const FILL_COLOR_BY_TONE: Record<ComparisonBarTone, string> = {
  calm: '#10B981',
  watch: '#F9C846',
  over: '#F15B4C',
};

const TEXT_CLASS_BY_TONE: Record<ComparisonBarTone, string> = {
  calm: 'text-[var(--text-emerald)]',
  watch: 'text-[var(--text-marigold)]',
  over: 'text-[var(--text-coral)]',
};

/**
 * Primitiva SVG horizontal para comparativos (Orçado vs Realizado, 60/30/10, etc.)
 * com rótulos inteiros sem truncamento agressivo em 390px e seleção por toque/teclado.
 */
export const SvgHorizontalComparisonBars: React.FC<
  SvgHorizontalComparisonBarsProps
> = ({
  ariaLabel,
  items,
  actualCaption = 'Realizado',
  targetCaption = 'Meta',
  emptyTitle = 'Nenhum item comparativo disponível',
  emptyDescription = 'Assim que houver categorias ou metas configuradas no ciclo, as barras comparativas aparecem aqui.',
  testId = 'svg-horizontal-comparison-bars',
  scalePerRow = false,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (!items || items.length === 0) {
    return (
      <div
        data-testid={`${testId}-empty`}
        className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-1.5"
      >
        <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
          {emptyTitle}
        </p>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
          {emptyDescription}
        </p>
      </div>
    );
  }

  const safeIndex = Math.min(items.length - 1, Math.max(0, selectedIndex));
  const activeItem = items[safeIndex];
  const maxRef = Math.max(
    1,
    ...items.map((it) => Math.max(it.actualCents, it.targetCents)),
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedIndex((idx) => Math.min(items.length - 1, idx + 1));
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedIndex((idx) => Math.max(0, idx - 1));
    }
  };

  return (
    <div
      data-testid={testId}
      role="region"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className="space-y-3"
    >
      <div className="space-y-2">
        {items.map((item, idx) => {
          const isSelected = idx === safeIndex;
          const rowDenom = scalePerRow
            ? Math.max(1, item.actualCents, item.targetCents)
            : maxRef;
          const actualRatio = Math.min(1, Math.max(0, item.actualCents / rowDenom));
          const targetRatio = Math.min(1, Math.max(0, item.targetCents / rowDenom));
          const fillColor = FILL_COLOR_BY_TONE[item.tone];
          const barWidth = Math.max(0, Math.round(actualRatio * 400));
          const markerX = Math.min(397, Math.max(3, Math.round(targetRatio * 400)));

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              onMouseEnter={() => setSelectedIndex(idx)}
              aria-pressed={isSelected}
              data-testid={`${testId}-row-${item.id}`}
              className={`w-full text-left rounded-2xl border px-3.5 py-2.5 transition-colors cursor-pointer space-y-1.5 ${
                isSelected
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] break-words">
                    {item.label}
                  </span>
                  <span
                    className={`text-[11px] font-bold whitespace-nowrap ${TEXT_CLASS_BY_TONE[item.tone]}`}
                  >
                    {item.statusLabel}
                  </span>
                </div>

                <span className="text-xs font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                  {item.actualFormatted}{' '}
                  <span className="font-normal text-[var(--text-secondary)]">
                    / {item.targetFormatted}
                  </span>
                </span>
              </div>

              <svg
                viewBox="0 0 400 12"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="w-full h-3 block rounded-full overflow-hidden"
              >
                <rect
                  x={0}
                  y={2}
                  width={400}
                  height={8}
                  rx={4}
                  fill="currentColor"
                  fillOpacity={0.1}
                />
                <rect
                  x={0}
                  y={2}
                  width={barWidth}
                  height={8}
                  rx={4}
                  fill={fillColor}
                />
                <line
                  x1={markerX}
                  x2={markerX}
                  y1={0}
                  y2={12}
                  stroke="var(--text-primary)"
                  strokeWidth={2}
                  strokeOpacity={0.65}
                />
              </svg>
            </button>
          );
        })}
      </div>

      {activeItem && (
        <ChartTooltipPill
          title={`${activeItem.label} · ${actualCaption} vs ${targetCaption}`}
          value={`${activeItem.actualFormatted} (${activeItem.usagePercent}%)`}
          subtitle={activeItem.detailText}
          badgeText={activeItem.statusLabel}
          tone={activeItem.tone}
        />
      )}
    </div>
  );
};
