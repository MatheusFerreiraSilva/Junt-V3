import React, { useMemo, useState } from 'react';
import { buildSmoothLinePath } from '../../../domain/flowChartsViewHelpers';
import { buildFireSnapshotsTimelineModel } from '../../../domain/wealthAndFireChartsHelpers';
import type { Cents, FireAnnualSnapshot } from '../../../types/fire';
import { ChartTooltipPill } from '../../charts/ChartTooltipPill';
import { BentoCard } from '../../shared/BentoCard';

export interface PortfolioSnapshotsTimelineChartProps {
  annualSnapshots: readonly FireAnnualSnapshot[];
  currentBalanceCents: Cents;
  currentCostBasisCents: Cents;
}

const VB_WIDTH = 640;
const VB_HEIGHT = 210;
const PAD_LEFT = 64;
const PAD_RIGHT = 24;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

export const PortfolioSnapshotsTimelineChart: React.FC<
  PortfolioSnapshotsTimelineChartProps
> = ({ annualSnapshots, currentBalanceCents, currentCostBasisCents }) => {
  const model = useMemo(
    () =>
      buildFireSnapshotsTimelineModel(annualSnapshots, {
        totalBalanceCents: currentBalanceCents,
        totalCostBasisCents: currentCostBasisCents,
      }),
    [annualSnapshots, currentBalanceCents, currentCostBasisCents],
  );

  const [selectedIdx, setSelectedIdx] = useState<number>(
    Math.max(0, model.points.length - 1),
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
      const ratioX = points.length === 1 ? 0.5 : idx / (points.length - 1);
      const x = PAD_LEFT + ratioX * plotW;
      const yBal = model.yScale.toPixel(pt.balanceCents, plotBottom, plotTop);
      const yCost = model.yScale.toPixel(pt.costBasisCents, plotBottom, plotTop);
      return { x, yBal, yCost, pt, idx };
    });

    const balPath =
      coords.length >= 2
        ? buildSmoothLinePath(coords.map((c) => ({ x: c.x, y: c.yBal })))
        : '';
    const costPath =
      coords.length >= 2
        ? buildSmoothLinePath(coords.map((c) => ({ x: c.x, y: c.yCost })))
        : '';

    return { coords, balPath, costPath, plotBottom, plotTop };
  }, [model.yScale, points]);

  const activePoint = points[safeIdx] ?? null;

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedIdx((prev) => Math.min(points.length - 1, prev + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedIdx((prev) => Math.max(0, prev - 1));
    }
  };

  return (
    <BentoCard
      title="Linha do Tempo Anual"
      subtitle="Compare o quanto você colocou de bolso com o saldo acumulado ao longo dos anos"
      rightAction={
        points.length > 0 ? (
          <div className="flex items-center gap-3 text-[11px] font-semibold text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#10B981] inline-block rounded" />
              <span>Valor atual</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-[#4B6BFB] inline-block" />
              <span>Você pôs</span>
            </span>
          </div>
        ) : undefined
      }
      data-testid="fire-snapshots-timeline-card"
    >
      {model.state === 'empty' || !geometry ? (
        <div
          data-testid="fire-snapshots-timeline-empty"
          className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-1"
        >
          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            Ainda sem fotos anuais registradas
          </p>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Ao atualizar seus saldos ou registrar o primeiro aporte, a evolução ano a ano aparece aqui.
          </p>
        </div>
      ) : (
        <div data-testid="fire-snapshots-timeline-chart" className="space-y-3">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/45 p-2.5 sm:p-3">
            <svg
              role="img"
              aria-label="Linha do tempo anual comparando valor colocado e saldo atual da carteira"
              tabIndex={0}
              onKeyDown={handleKeyDown}
              viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
              className="w-full h-auto block select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)] rounded-xl"
            >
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
                      strokeOpacity="0.1"
                    />
                    <text
                      x={PAD_LEFT - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[var(--text-secondary)] text-[11px] font-semibold tabular-nums"
                    >
                      {tick === 0
                        ? 'R$ 0'
                        : tick >= 100_000_000
                          ? `R$ ${(tick / 100_000_000).toFixed(1).replace('.0', '').replace('.', ',')}M`
                          : tick >= 100_000
                            ? `R$ ${Math.round(tick / 100_000)}k`
                            : `R$ ${Math.round(tick / 100)}`}
                    </text>
                  </g>
                );
              })}

              {geometry.costPath && (
                <path
                  d={geometry.costPath}
                  fill="none"
                  stroke="#4B6BFB"
                  strokeWidth="2.25"
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
              )}

              {geometry.balPath && (
                <path
                  d={geometry.balPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                />
              )}

              {geometry.coords.map(({ x, yBal, yCost, pt, idx }) => {
                const isSelected = idx === safeIdx;
                return (
                  <g key={pt.id}>
                    <circle
                      cx={x}
                      cy={yCost}
                      r={isSelected ? 5 : 3.5}
                      fill="#4B6BFB"
                      stroke="var(--bg-surface)"
                      strokeWidth="1.75"
                    />
                    <circle
                      cx={x}
                      cy={yBal}
                      r={isSelected ? 6 : 4}
                      fill="#10B981"
                      stroke="var(--bg-surface)"
                      strokeWidth="2"
                    />
                    <text
                      x={x}
                      y={VB_HEIGHT - 10}
                      textAnchor="middle"
                      className="fill-[var(--text-secondary)] text-[11px] font-semibold tabular-nums"
                    >
                      {pt.label}
                    </text>
                    <rect
                      x={x - 28}
                      y={PAD_TOP}
                      width="56"
                      height={geometry.plotBottom - PAD_TOP}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => setSelectedIdx(idx)}
                      onTouchStart={() => setSelectedIdx(idx)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {activePoint && (
            <ChartTooltipPill
              title={activePoint.label}
              value={activePoint.formattedBalance}
              subtitle={`Você pôs: ${activePoint.formattedCostBasis} · Resultado: ${activePoint.formattedGainLoss}`}
              badgeText={
                model.state === 'single_point'
                  ? '1º marco registrado'
                  : activePoint.gainLossCents >= 0
                    ? 'Acima do aportado'
                    : 'Abaixo do aportado'
              }
              tone={activePoint.gainLossCents >= 0 ? 'emerald' : 'watch'}
            />
          )}
        </div>
      )}
    </BentoCard>
  );
};
