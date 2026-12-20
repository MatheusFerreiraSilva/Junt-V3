import React, { useId, useMemo, useState } from 'react';
import {
  buildAreaPath,
  buildNiceTicks,
  buildSmoothLinePath,
  computeLinearScale,
  formatCompactBrlAxis,
  type TrendChartPointDatum,
} from '../../domain/flowChartsViewHelpers';
import { ChartTooltipPill } from './ChartTooltipPill';

export interface SvgAreaTrendChartProps {
  ariaLabel: string;
  points: readonly TrendChartPointDatum[];
  accentColor?: string;
  valleyColor?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  initialActiveIndex?: number;
  onSelectPoint?: (point: TrendChartPointDatum, index: number) => void;
  testId?: string;
}

const VB_WIDTH = 640;
const VB_HEIGHT = 220;
const PAD_LEFT = 62;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

export const SvgAreaTrendChart: React.FC<SvgAreaTrendChartProps> = ({
  ariaLabel,
  points,
  accentColor = '#10B981',
  valleyColor = '#F15B4C',
  emptyTitle = 'Sem movimentação prevista no gráfico',
  emptyDescription = 'Quando houver saldos ou lançamentos no período, a curva diária aparece aqui com clareza.',
  initialActiveIndex,
  onSelectPoint,
  testId = 'svg-area-trend-chart',
}) => {
  const gradId = useId().replace(/:/g, '');
  const [selectedIndex, setSelectedIndex] = useState<number>(() => {
    if (
      typeof initialActiveIndex === 'number' &&
      initialActiveIndex >= 0 &&
      initialActiveIndex < points.length
    ) {
      return initialActiveIndex;
    }
    return Math.max(0, points.length - 1);
  });

  const safeIndex =
    points.length === 0 ? 0 : Math.min(points.length - 1, Math.max(0, selectedIndex));

  const geometry = useMemo(() => {
    if (points.length === 0) return null;

    const values = points.map((p) => p.valueCents);
    const scale = computeLinearScale(values, {
      includeZero: true,
      paddingRatio: 0.1,
    });
    const yTicks = buildNiceTicks(scale.min, scale.max, 3);

    const plotW = VB_WIDTH - PAD_LEFT - PAD_RIGHT;
    const plotBottom = VB_HEIGHT - PAD_BOTTOM;
    const plotTop = PAD_TOP;

    const coords = points.map((pt, idx) => {
      const ratioX = points.length === 1 ? 0.5 : idx / (points.length - 1);
      const x = PAD_LEFT + ratioX * plotW;
      const y = scale.toPixel(pt.valueCents, plotBottom, plotTop);
      return { x, y, pt, idx };
    });

    const zeroY = scale.toPixel(0, plotBottom, plotTop);
    const hasNegative = values.some((v) => v < 0);
    const linePath = buildSmoothLinePath(coords);
    const areaPath = buildAreaPath(coords, Math.min(plotBottom, Math.max(plotTop, zeroY)));

    const xLabelIndexes =
      points.length <= 3
        ? points.map((_, i) => i)
        : [0, Math.floor((points.length - 1) / 2), points.length - 1];

    return {
      scale,
      yTicks,
      coords,
      zeroY,
      hasNegative,
      linePath,
      areaPath,
      xLabelIndexes,
      plotBottom,
      plotTop,
    };
  }, [points]);

  if (!geometry || points.length === 0) {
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

  const activePoint = points[safeIndex];
  const activeCoord = geometry.coords[safeIndex];
  const anchorPercentX =
    points.length <= 1 ? 50 : Math.round((safeIndex / (points.length - 1)) * 100);
  const strokeColor = geometry.hasNegative ? valleyColor : accentColor;

  const selectIndex = (idx: number) => {
    const next = Math.min(points.length - 1, Math.max(0, idx));
    setSelectedIndex(next);
    if (onSelectPoint && points[next]) {
      onSelectPoint(points[next], next);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectIndex(safeIndex + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectIndex(safeIndex - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectIndex(points.length - 1);
    }
  };

  const hitHalfWidth =
    points.length > 1
      ? Math.max(10, (VB_WIDTH - PAD_LEFT - PAD_RIGHT) / (points.length * 1.4))
      : 32;

  return (
    <div data-testid={testId} className="space-y-3">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/45 p-2.5 sm:p-3">
        <svg
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
          className="w-full h-auto block select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] rounded-xl"
        >
          <defs>
            <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Grades e Ticks do Eixo Y (máx. 3) */}
          {geometry.yTicks.map((tick) => {
            const y = geometry.scale.toPixel(
              tick,
              geometry.plotBottom,
              geometry.plotTop,
            );
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  x2={VB_WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={tick === 0 ? 0.25 : 0.08}
                  strokeDasharray={tick === 0 ? '4 4' : undefined}
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[var(--text-secondary)] text-[11px] font-semibold tabular-nums"
                >
                  {formatCompactBrlAxis(tick)}
                </text>
              </g>
            );
          })}

          {/* Linha de referência R$ 0 destacada se houver vale negativo */}
          {geometry.hasNegative && (
            <line
              x1={PAD_LEFT}
              x2={VB_WIDTH - PAD_RIGHT}
              y1={geometry.zeroY}
              y2={geometry.zeroY}
              stroke={valleyColor}
              strokeWidth="1.5"
              strokeDasharray="5 4"
              strokeOpacity="0.7"
            />
          )}

          {/* Área + Curva Contínua */}
          {geometry.areaPath && (
            <path d={geometry.areaPath} fill={`url(#area-${gradId})`} />
          )}
          <path
            d={geometry.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Guia vertical do ponto selecionado */}
          {activeCoord && (
            <line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={geometry.plotTop}
              y2={geometry.plotBottom}
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeDasharray="3 3"
            />
          )}

          {/* Marcadores de destaque + Áreas tocáveis */}
          {geometry.coords.map(({ x, y, pt, idx }) => {
            const isSelected = idx === safeIndex;
            const dotColor =
              pt.tone === 'coral'
                ? valleyColor
                : pt.tone === 'cobalt'
                  ? '#4B6BFB'
                  : accentColor;
            return (
              <g key={pt.id}>
                {(isSelected || pt.isHighlighted) && (
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 6 : 3.75}
                    fill={dotColor}
                    stroke="var(--bg-surface)"
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                )}
                <rect
                  x={x - hitHalfWidth}
                  y={PAD_TOP}
                  width={hitHalfWidth * 2}
                  height={geometry.plotBottom - PAD_TOP}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => selectIndex(idx)}
                  onClick={() => selectIndex(idx)}
                  onTouchStart={() => selectIndex(idx)}
                />
              </g>
            );
          })}

          {/* Rótulos do Eixo X */}
          {geometry.xLabelIndexes.map((idx) => {
            const c = geometry.coords[idx];
            if (!c) return null;
            return (
              <text
                key={c.pt.id}
                x={c.x}
                y={VB_HEIGHT - 10}
                textAnchor={
                  idx === 0
                    ? 'start'
                    : idx === points.length - 1
                      ? 'end'
                      : 'middle'
                }
                className="fill-[var(--text-secondary)] text-[11px] font-semibold tabular-nums"
              >
                {c.pt.label}
              </text>
            );
          })}
        </svg>
      </div>

      {activePoint && (
        <ChartTooltipPill
          title={activePoint.label}
          value={activePoint.formattedValue}
          subtitle={activePoint.subtitle}
          badgeText={activePoint.badgeText}
          tone={activePoint.tone}
          anchorPercentX={anchorPercentX}
        />
      )}
    </div>
  );
};
