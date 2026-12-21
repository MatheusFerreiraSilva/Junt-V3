import React, { useMemo, useState } from 'react';
import {
  buildAreaPath,
  buildSmoothLinePath,
} from '../../../domain/flowChartsViewHelpers';
import { buildFreedomDualCurveModel } from '../../../domain/wealthAndFireChartsHelpers';
import type { FirePortfolioState } from '../../../types/fire';
import { ChartTooltipPill } from '../../charts/ChartTooltipPill';
import { BentoCard } from '../../shared/BentoCard';

export interface FreedomRealVsNominalChartProps {
  fireState: FirePortfolioState;
}

const VB_WIDTH = 640;
const VB_HEIGHT = 230;
const PAD_LEFT = 66;
const PAD_RIGHT = 20;
const PAD_TOP = 20;
const PAD_BOTTOM = 34;

export const FreedomRealVsNominalChart: React.FC<
  FreedomRealVsNominalChartProps
> = ({ fireState }) => {
  const model = useMemo(() => buildFreedomDualCurveModel(fireState), [fireState]);
  const [selectedIdx, setSelectedIdx] = useState<number>(() =>
    Math.min(10, Math.max(0, model.points.length - 1)),
  );

  const points = model.points;
  const safeIdx =
    points.length === 0 ? 0 : Math.min(points.length - 1, Math.max(0, selectedIdx));

  const geometry = useMemo(() => {
    if (points.length === 0) return null;
    const plotW = VB_WIDTH - PAD_LEFT - PAD_RIGHT;
    const plotBottom = VB_HEIGHT - PAD_BOTTOM;
    const plotTop = PAD_TOP;

    const coords = points.map((pt, idx) => {
      const ratioX = points.length <= 1 ? 0.5 : idx / (points.length - 1);
      const x = PAD_LEFT + ratioX * plotW;
      const yReal = model.yScale.toPixel(pt.realBalanceCents, plotBottom, plotTop);
      const yNominal = model.yScale.toPixel(
        pt.nominalBalanceCents,
        plotBottom,
        plotTop,
      );
      return { x, yReal, yNominal, pt, idx };
    });

    const realPts = coords.map((c) => ({ x: c.x, y: c.yReal }));
    const nomPts = coords.map((c) => ({ x: c.x, y: c.yNominal }));
    const realLine = buildSmoothLinePath(realPts);
    const realArea = buildAreaPath(realPts, plotBottom);
    const nomLine = buildSmoothLinePath(nomPts);

    const targetY =
      model.fireNumberRealCents > 0
        ? model.yScale.toPixel(model.fireNumberRealCents, plotBottom, plotTop)
        : null;

    const xLabelIndexes =
      points.length <= 3
        ? points.map((_, i) => i)
        : [0, Math.floor((points.length - 1) / 2), points.length - 1];

    return {
      coords,
      realLine,
      realArea,
      nomLine,
      targetY,
      xLabelIndexes,
      plotBottom,
      plotTop,
    };
  }, [model.fireNumberRealCents, model.yScale, points]);

  const activePoint = points[safeIdx] ?? null;
  const activeCoord = geometry?.coords[safeIdx] ?? null;
  const hitHalfWidth =
    points.length > 1
      ? Math.max(8, (VB_WIDTH - PAD_LEFT - PAD_RIGHT) / (points.length * 1.4))
      : 28;

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedIdx((prev) => Math.min(points.length - 1, prev + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedIdx((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSelectedIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSelectedIdx(points.length - 1);
    }
  };

  return (
    <BentoCard
      title="Caminho Real vs. Valor Nominal"
      subtitle="Compare o poder de compra de hoje com o valor corrigido pela inflação ao longo dos anos"
      rightAction={
        !model.isEmpty ? (
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#10B981] inline-block rounded" />
              <span>Poder real</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#4B6BFB] inline-block rounded" />
              <span>Nominal (inflação)</span>
            </span>
          </div>
        ) : undefined
      }
      data-testid="fire-freedom-dual-curve-card"
    >
      {model.isEmpty || !geometry ? (
        <div
          data-testid="fire-freedom-dual-curve-empty"
          className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-1"
        >
          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            Configure sua meta ou aporte mensal acima
          </p>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Assim que houver saldo ou aporte planejado, você verá a projeção real e nominal lado a lado.
          </p>
        </div>
      ) : (
        <div data-testid="fire-freedom-dual-curve-chart" className="space-y-3">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/45 p-2.5 sm:p-3">
            <svg
              role="img"
              aria-label="Curva dupla comparando poder de compra real e saldo nominal com inflação até o horizonte de liberdade"
              tabIndex={0}
              onKeyDown={handleKeyDown}
              viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
              className="w-full h-auto block select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] rounded-xl"
            >
              <defs>
                <linearGradient id="freedomRealFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {model.yTicks.map((tick) => {
                const y = model.yScale.toPixel(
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
                      strokeOpacity="0.09"
                    />
                    <text
                      x={PAD_LEFT - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[var(--text-secondary)] text-[11px] font-semibold tabular-nums"
                    >
                      {model.formatYTick(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Linha horizontal na Meta de Liberdade (poder de compra hoje) */}
              {geometry.targetY !== null && (
                <g>
                  <line
                    x1={PAD_LEFT}
                    x2={VB_WIDTH - PAD_RIGHT}
                    y1={geometry.targetY}
                    y2={geometry.targetY}
                    stroke="#D97706"
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                    strokeOpacity="0.85"
                  />
                  <text
                    x={VB_WIDTH - PAD_RIGHT}
                    y={Math.max(PAD_TOP + 10, geometry.targetY - 5)}
                    textAnchor="end"
                    className="fill-[var(--text-marigold)] text-[10px] font-bold tabular-nums"
                  >
                    Meta: {model.formattedFireNumberReal}
                  </text>
                </g>
              )}

              {/* Área Real + Curva Nominal + Curva Real */}
              {geometry.realArea && (
                <path d={geometry.realArea} fill="url(#freedomRealFill)" />
              )}
              <path
                d={geometry.nomLine}
                fill="none"
                stroke="#4B6BFB"
                strokeWidth="2.25"
                strokeDasharray="5 4"
                strokeLinecap="round"
              />
              <path
                d={geometry.realLine}
                fill="none"
                stroke="#10B981"
                strokeWidth="2.75"
                strokeLinecap="round"
              />

              {activeCoord && (
                <>
                  <line
                    x1={activeCoord.x}
                    x2={activeCoord.x}
                    y1={geometry.plotTop}
                    y2={geometry.plotBottom}
                    stroke="currentColor"
                    strokeOpacity="0.2"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.yNominal}
                    r="4.5"
                    fill="#4B6BFB"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.yReal}
                    r="5.5"
                    fill="#10B981"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                </>
              )}

              {geometry.coords.map(({ x, idx, pt }) => (
                <rect
                  key={pt.yearIndex}
                  x={x - hitHalfWidth}
                  y={PAD_TOP}
                  width={hitHalfWidth * 2}
                  height={geometry.plotBottom - PAD_TOP}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => setSelectedIdx(idx)}
                  onTouchStart={() => setSelectedIdx(idx)}
                />
              ))}

              {geometry.xLabelIndexes.map((idx) => {
                const c = geometry.coords[idx];
                if (!c) return null;
                return (
                  <text
                    key={c.pt.yearIndex}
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
              value={activePoint.formattedReal}
              subtitle={`Nominal corrigido: ${activePoint.formattedNominal} · Renda estimada: ${activePoint.formattedUnlockedMonthly}/mês`}
              badgeText={
                activePoint.isTargetReachedPoint
                  ? 'Alcançou a meta'
                  : 'Poder de compra de hoje'
              }
              tone={activePoint.isTargetReachedPoint ? 'emerald' : 'cobalt'}
              anchorPercentX={
                points.length <= 1
                  ? 50
                  : Math.round((safeIdx / (points.length - 1)) * 100)
              }
            />
          )}
        </div>
      )}
    </BentoCard>
  );
};
