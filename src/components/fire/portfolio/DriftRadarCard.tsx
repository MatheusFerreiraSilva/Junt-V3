import React from 'react';
import { Compass, Info, Plus, SlidersHorizontal } from 'lucide-react';
import {
  formatSignedBpsPoints,
  type DriftRadarStatus,
  type DriftRadarViewModel,
} from '../../../domain/fireExecutionViewHelpers';
import {
  FIRE_PILLAR_COLOR_META,
  formatBpsLabel,
} from '../../../domain/firePortfolioDefaults';
import { BentoCard } from '../../shared/BentoCard';

export interface DriftRadarCardProps {
  radar: DriftRadarViewModel;
  onOpenEditPillars: () => void;
  onOpenZeroIrContribution: () => void;
}

const STATUS_STYLE: Readonly<
  Record<
    DriftRadarStatus,
    { label: string; className: string }
  >
> = {
  empty: {
    label: 'Aguardando',
    className:
      'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
  },
  balanced: {
    label: 'Equilibrado',
    className:
      'bg-[#10B981]/12 border-[#10B981]/30 text-[#047857] dark:text-[#34D399]',
  },
  watch: {
    label: 'Atenção leve',
    className:
      'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#92400E] dark:text-[#FCD34D]',
  },
  over_band: {
    label: 'Acima da banda',
    className:
      'bg-[#F15B4C]/12 border-[#F15B4C]/35 text-[#B91C1C] dark:text-[#FCA5A5]',
  },
};

export const DriftRadarCard: React.FC<DriftRadarCardProps> = ({
  radar,
  onOpenEditPillars,
  onOpenZeroIrContribution,
}) => {
  const bandPct = (radar.defaultBandBps / 100).toFixed(0);
  const overallBadge = STATUS_STYLE[radar.overallStatus];

  return (
    <BentoCard
      data-testid="fire-drift-radar-card"
      className="p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Compass className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Radar de Desvio (±{bandPct} p.p.)
            </h3>
            <span
              data-testid="fire-radar-overall-status"
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${overallBadge.className}`}
            >
              {overallBadge.label}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {radar.summaryHint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenEditPillars}
            data-testid="fire-edit-pillars-btn"
            className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Editar Pilares (100%)</span>
          </button>
          <button
            type="button"
            onClick={onOpenZeroIrContribution}
            data-testid="fire-radar-zero-ir-btn"
            className="min-h-[40px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Fazer aporte zero-IR</span>
          </button>
        </div>
      </div>

      {/* Faixas horizontais centradas em 0 p.p. para os 4 ETFs */}
      <div className="space-y-3 pt-1">
        {radar.items.map((item) => {
          const color = FIRE_PILLAR_COLOR_META[item.pillar.colorToken];
          const itemBadge = STATUS_STYLE[item.status];
          const absWidthPct = Math.abs(item.trackPercentFromCenter) / 2;
          const isLeft = item.trackPercentFromCenter < 0;
          const leftStartPct = isLeft ? 50 - absWidthPct : 50;
          const bandWidthPct = item.bandVisualHalfPercent;
          const bandLeftPct = 50 - bandWidthPct / 2;

          return (
            <div
              key={item.pillar.id}
              data-testid={`fire-radar-row-${item.pillar.ticker.toLowerCase()}`}
              className="space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color.barClass}`} />
                  <span className="font-bold text-[var(--text-primary)]">
                    {item.pillar.ticker}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Atual {formatBpsLabel(item.currentWeightBps)} / Alvo {formatBpsLabel(item.targetWeightBps)}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span
                    className={`font-bold ${
                      item.status === 'over_band'
                        ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                        : item.status === 'watch'
                          ? 'text-[#92400E] dark:text-[#FCD34D]'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {radar.totalBalanceCents > 0
                      ? formatSignedBpsPoints(item.deviationBps)
                      : '0,0 p.p.'}
                  </span>
                  {item.status !== 'empty' && (
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${itemBadge.className}`}
                    >
                      {itemBadge.label}
                    </span>
                  )}
                </div>
              </div>

              {/* Trilha horizontal centrada em 0 p.p. com zona de banda */}
              <div
                className="relative h-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] overflow-hidden"
                role="img"
                aria-label={`${item.pillar.ticker}: desvio ${formatSignedBpsPoints(item.deviationBps)} dentro da banda de mais ou menos ${(item.bandBps / 100).toFixed(0)} pontos percentuais`}
              >
                {/* Zona segura ±band */}
                <div
                  className="absolute top-0 bottom-0 bg-[#10B981]/10 border-x border-dashed border-[#10B981]/40"
                  style={{
                    left: `${bandLeftPct}%`,
                    width: `${bandWidthPct}%`,
                  }}
                />
                {/* Marcador 0 p.p. */}
                <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[var(--text-secondary)]/55" />
                {/* Barra de desvio do centro */}
                {absWidthPct > 0 && (
                  <div
                    className={`absolute top-0.5 bottom-0.5 rounded-full ${
                      item.status === 'over_band' ? 'bg-[#F15B4C]' : color.barClass
                    }`}
                    style={{
                      left: `${leftStartPct}%`,
                      width: `${Math.max(2, absWidthPct)}%`,
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          Prefira equilibrar a carteira comprando os ETFs atrasados nos aportes novos. Vender só para ajustar pesos gera imposto antecipado (DARF 6015 / IRRF).
        </span>
      </p>
    </BentoCard>
  );
};
