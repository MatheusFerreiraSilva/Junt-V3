import React, { useMemo, useState } from 'react';
import { CalendarClock, ShieldAlert, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import {
  simulatePayerDelayStress,
  type DelayStressDays,
  type RiskAdjustedReceivablesForecast,
} from '../../domain/payerReliabilityEngine';
import {
  buildDelayStressSummaryModel,
  buildForecastBandsChartModel,
  PAYER_RELIABILITY_REFINO_COPY,
  type MedicalPayersStressBase,
  type PayerReliabilityCardModel,
} from '../../domain/payerReliabilityViewHelpers';
import { SvgHorizontalComparisonBars } from '../charts/SvgHorizontalComparisonBars';
import { BentoCard } from '../shared/BentoCard';

export type ReceivablesForecastAndStressCardProps = {
  forecast: RiskAdjustedReceivablesForecast;
  cards: readonly PayerReliabilityCardModel[];
  stressBase: MedicalPayersStressBase;
};

type StressScopeTarget = 'top_payer' | 'attention_payers';
const STRESS_DAYS_OPTIONS: readonly DelayStressDays[] = [15, 30, 60];

export const ReceivablesForecastAndStressCard: React.FC<
  ReceivablesForecastAndStressCardProps
> = ({ forecast, cards, stressBase }) => {
  const {
    shifts,
    todayLocal,
    targetMonth,
    liquidCashCents,
    currentMonthCommitmentsCents,
    essentialMonthlyCostCents,
    shieldBalanceCents,
    pots,
    settings,
    potMovements,
    isSolo,
  } = stressBase;
  const [extraDelayDays, setExtraDelayDays] = useState<DelayStressDays>(30);
  const [stressTarget, setStressTarget] = useState<StressScopeTarget>('top_payer');

  const chartModel = useMemo(
    () => buildForecastBandsChartModel(forecast),
    [forecast],
  );

  const topPayerCard = useMemo(
    () => cards.find((c) => c.totalOpenCents > 0) ?? cards[0] ?? null,
    [cards],
  );

  const stressResult = useMemo(() => {
    const filteredShifts =
      stressTarget === 'attention_payers'
        ? shifts.filter((s) => {
            const card = cards.find((c) => c.displayName === s.hospitalName);
            return !card || card.hasAttentionOrRisk || card.hasOverdue;
          })
        : shifts;

    return simulatePayerDelayStress({
      shifts: filteredShifts,
      todayLocal,
      extraDelayDays,
      payerKey: stressTarget === 'top_payer' ? topPayerCard?.payerKey : undefined,
      liquidCashCents,
      currentMonthCommitmentsCents,
      essentialMonthlyCostCents,
      shieldBalanceCents,
      pots,
      settings,
      potMovements,
      targetMonth,
    });
  }, [
    cards,
    currentMonthCommitmentsCents,
    essentialMonthlyCostCents,
    extraDelayDays,
    liquidCashCents,
    potMovements,
    pots,
    settings,
    shieldBalanceCents,
    shifts,
    stressTarget,
    targetMonth,
    todayLocal,
    topPayerCard,
  ]);

  const stressSummary = useMemo(
    () => buildDelayStressSummaryModel(stressResult, shieldBalanceCents, isSolo),
    [isSolo, shieldBalanceCents, stressResult],
  );

  const severityBadgeClass =
    stressSummary.tone === 'coral'
      ? 'bg-[#F15B4C]/15 text-[var(--text-coral)]'
      : stressSummary.tone === 'marigold'
        ? 'bg-[#F9C846]/25 text-[#92400E] dark:text-[#FCD34D]'
        : 'bg-[#10B981]/15 text-[#047857] dark:text-[#34D399]';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Esquerda: Previsão ajustada */}
      <BentoCard data-testid="receivables-forecast-card" className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <CalendarClock className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
              <span>{PAYER_RELIABILITY_REFINO_COPY.forecastTitle}</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {PAYER_RELIABILITY_REFINO_COPY.forecastSubtitle}
            </p>
          </div>
          <div className="text-right tabular-nums shrink-0">
            <p className="text-[11px] text-[var(--text-secondary)]">Total em aberto</p>
            <p className="font-editorial text-lg font-bold text-[var(--text-primary)] whitespace-nowrap">
              {chartModel.totalOpenFormatted}
            </p>
          </div>
        </div>

        <SvgHorizontalComparisonBars
          ariaLabel="Previsão ajustada por faixas de prazo"
          items={chartModel.items}
          actualCaption="Previsto"
          targetCaption="Participação"
          emptyTitle="Sem recebíveis em aberto"
          emptyDescription="Todos os plantões cadastrados já foram recebidos ou ainda não há valores em aberto."
          scalePerRow={false}
          testId="receivables-forecast-bars"
        />

        {!chartModel.isEmpty && (
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border-subtle)] text-xs tabular-nums">
            <div className="rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 py-2">
              <p className="text-[11px] text-[var(--text-secondary)]">Janela até 60 dias</p>
              <p className="font-bold text-[var(--text-primary)] mt-0.5">
                {chartModel.withinWindowFormatted}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 py-2">
              <p className="text-[11px] text-[var(--text-secondary)]">Em disputa ou incerto</p>
              <p className="font-bold text-[var(--text-coral)] mt-0.5">
                {chartModel.uncertainFormatted}
              </p>
            </div>
          </div>
        )}
      </BentoCard>

      {/* Direita: Simulador de estresse (+15 / +30 / +60 dias) */}
      <BentoCard data-testid="payer-delay-stress-card" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <SlidersHorizontal className="w-4 h-4 text-[var(--pop-marigold)]" />
              <span>{PAYER_RELIABILITY_REFINO_COPY.stressTitle}</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Simulação em memória para medir o fôlego do caixa — não altera seu saldo.
            </p>
          </div>
          <span
            data-testid="stress-severity-label"
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${severityBadgeClass}`}
          >
            {stressSummary.severityLabel}
          </span>
        </div>

        {/* Controles de dias + alvo */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            {STRESS_DAYS_OPTIONS.map((days) => {
              const active = extraDelayDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  aria-pressed={active}
                  data-testid={`stress-days-${days}`}
                  onClick={() => setExtraDelayDays(days)}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--pop-lime)] text-[#141518] border-transparent'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  +{days} dias
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={stressTarget === 'top_payer'}
              data-testid="stress-target-top"
              onClick={() => setStressTarget('top_payer')}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold truncate cursor-pointer ${
                stressTarget === 'top_payer'
                  ? 'bg-[var(--pop-cobalt)] text-white border-transparent font-bold'
                  : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {topPayerCard ? `Maior pagador (${topPayerCard.displayName})` : 'Maior pagador'}
            </button>
            <button
              type="button"
              aria-pressed={stressTarget === 'attention_payers'}
              data-testid="stress-target-attention"
              onClick={() => setStressTarget('attention_payers')}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold truncate cursor-pointer ${
                stressTarget === 'attention_payers'
                  ? 'bg-[var(--pop-cobalt)] text-white border-transparent font-bold'
                  : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              Pagadores em atenção/risco
            </button>
          </div>
        </div>

        {/* Impacto no escudo */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            {stressSummary.tone === 'emerald' ? (
              <ShieldCheck className="w-5 h-5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-[var(--text-coral)] shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {PAYER_RELIABILITY_REFINO_COPY.shieldImpactLabel}
              </p>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {stressSummary.headlineText}
              </p>
              <p data-testid="stress-shield-impact" className="text-xs text-[var(--text-secondary)] tabular-nums">
                {stressSummary.shieldImpactText}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] tabular-nums">
            <div>
              <p className="text-[var(--text-secondary)]">Valor simulado</p>
              <p className="font-bold text-[var(--text-primary)] mt-0.5">
                {stressSummary.delayedOpenFormatted}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">Lacuna no caixa</p>
              <p className="font-bold text-[var(--text-primary)] mt-0.5">
                {stressSummary.stressedCashGapFormatted}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">Fôlego após atraso</p>
              <p className="font-bold text-[var(--text-primary)] mt-0.5">
                {stressSummary.stressedRunwayLabel}
              </p>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-secondary)]">
          {stressSummary.recommendationText}
        </p>
      </BentoCard>
    </div>
  );
};
