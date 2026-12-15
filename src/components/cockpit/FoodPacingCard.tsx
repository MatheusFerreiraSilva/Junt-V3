import React from 'react';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import type { FoodPacingResult } from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';

export interface FoodPacingCardProps {
  foodPacing: FoodPacingResult;
  onAdjustBudgets: () => void;
}

export const FoodPacingCard: React.FC<FoodPacingCardProps> = ({
  foodPacing,
  onAdjustBudgets,
}) => {
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round(foodPacing.elapsedTimeRatio * 100)),
  );
  const usedPct = Math.min(
    100,
    Math.max(0, Math.round(foodPacing.budgetUsedRatio * 100)),
  );
  const deltaAboveIdeal = foodPacing.deltaFromIdealCents > 0;

  const consumptionBarTone =
    foodPacing.status === 'critical'
      ? 'bg-[var(--pop-coral)]'
      : foodPacing.status === 'attention'
        ? 'bg-[var(--pop-marigold)]'
        : 'bg-[var(--pop-emerald)]';

  return (
    <BentoCard
      title="Ritmo de Gastos"
      subtitle="Velocidade de consumo variável no mês"
      className="h-full flex flex-col justify-between gap-4"
    >
      <div className="space-y-4">
        {/* Mascote + Diagnóstico Humano */}
        <div className="bento-subcard p-3.5">
          <JuntoMascot
            mood={foodPacing.mascotMood}
            size="md"
            headline={foodPacing.headline}
            message={foodPacing.humanMessage}
          />
        </div>

        {/* Barra Comparativa Dupla: Tempo vs. Consumo */}
        <div className="space-y-3">
          {/* Tempo decorrido */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                Tempo do mês decorrido
              </span>
              <span className="font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                {foodPacing.elapsedDays} de {foodPacing.totalDaysInMonth} dias (
                {formatPercent(foodPacing.elapsedTimeRatio * 100, 0)})
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Tempo do mês decorrido"
              aria-valuenow={elapsedPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-[var(--pop-cobalt)] transition-all"
                style={{ width: `${elapsedPct}%` }}
              />
            </div>
          </div>

          {/* Orçamento variável usado */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                Orçamento variável usado
              </span>
              <span className="font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                {formatBRL(foodPacing.totalSpentCents)} de{' '}
                {formatBRL(foodPacing.totalEffectiveBudgetCents)} (
                {formatPercent(foodPacing.budgetUsedRatio * 100, 0)})
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Orçamento variável usado"
              aria-valuenow={usedPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all ${consumptionBarTone}`}
                style={{ width: `${usedPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Indicadores Pacing */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="bento-subcard px-3.5 py-2.5 space-y-0.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Média diária atual
            </span>
            <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums">
              {formatBRL(foodPacing.dailyAverageSpentCents)}/dia
            </p>
          </div>

          <div className="bento-subcard px-3.5 py-2.5 space-y-0.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Frente ao ritmo ideal
            </span>
            <p
              className={`text-sm sm:text-base font-bold tabular-nums ${
                deltaAboveIdeal
                  ? 'text-[var(--pop-coral)]'
                  : 'text-[var(--text-emerald)]'
              }`}
            >
              {deltaAboveIdeal ? '+' : ''}
              {formatBRL(foodPacing.deltaFromIdealCents)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {deltaAboveIdeal ? 'acima do ideal' : 'abaixo do ideal'}
            </p>
          </div>
        </div>

        {foodPacing.projectedExhaustionDay !== null && (
          <div className="rounded-xl border border-[var(--pop-coral)]/35 bg-[var(--pop-coral)]/10 px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
            Nesse ritmo, o teto acaba por volta do{' '}
            <strong className="tabular-nums text-[var(--pop-coral)]">
              dia {foodPacing.projectedExhaustionDay}
            </strong>
            .
          </div>
        )}
      </div>

      {/* Botão rápido para Orçamentos no Fluxo */}
      <button
        type="button"
        onClick={onAdjustBudgets}
        className="w-full min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--pop-lime)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Ajustar teto ou remanejar</span>
        </span>
        <ArrowRight className="w-4 h-4 text-[var(--text-secondary)]" />
      </button>
    </BentoCard>
  );
};
