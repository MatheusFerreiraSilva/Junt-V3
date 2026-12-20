import React from 'react';
import {
  CheckCircle2,
  Compass,
  PieChart,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { FreedomScreenViewModel } from '../../../domain/fireFreedomViewHelpers';
import {
  FIRE_PILLAR_COLOR_META,
  formatBpsLabel,
} from '../../../domain/firePortfolioDefaults';
import type { FireAssetPillar } from '../../../types/fire';
import { formatBRL } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';
import { BentoCard } from '../../shared/BentoCard';
import { JuntoMascot } from '../../shared/JuntoMascot';

export interface FreedomHeroCardProps {
  isFireEnabled: boolean;
  viewModel: FreedomScreenViewModel;
  pillars: readonly FireAssetPillar[];
  showCockpitPill: boolean;
  onEnableFire: () => void;
  onChangeSwr: (swrBps: 400 | 350) => void;
  onChangeModeView: (mode: 'real' | 'nominal') => void;
  onToggleCockpitPill: (show: boolean) => void;
  onOpenGoals: () => void;
  onOpenContribution: () => void;
  onOpenPortfolio: () => void;
}

export const FreedomHeroCard: React.FC<FreedomHeroCardProps> = ({
  isFireEnabled,
  viewModel,
  pillars,
  showCockpitPill,
  onEnableFire,
  onChangeSwr,
  onChangeModeView,
  onToggleCockpitPill,
  onOpenGoals,
  onOpenContribution,
  onOpenPortfolio,
}) => {
  if (!isFireEnabled) {
    return (
      <BentoCard
        data-testid="fire-freedom-onboarding"
        className="p-6 sm:p-8 text-center space-y-5"
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0EA5E9]/14 border border-[#0EA5E9]/30 flex items-center justify-center text-[#0369A1] dark:text-[#38BDF8]">
          <Compass className="w-7 h-7" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Liberdade de longo prazo
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Separado do caixa do mês: começa em{' '}
            <strong className="text-[var(--text-primary)] tabular-nums">
              R$ 0,00
            </strong>{' '}
            sem alterar seu Livre Hoje nem o Escudo.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onEnableFire}
            data-testid="fire-enable-btn"
            className="min-h-[44px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Ativar Liberdade</span>
          </button>
          <button
            type="button"
            onClick={onOpenPortfolio}
            data-testid="fire-goto-portfolio-btn"
            className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
          >
            <PieChart className="w-4 h-4" />
            <span>Ver Carteira</span>
          </button>
        </div>
        <p className="flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>Salvo só neste aparelho. Nenhum saldo é inventado.</span>
        </p>
      </BentoCard>
    );
  }

  const activePillars = pillars.filter((p) => p.isActive);
  const clampedProgressPct = Math.min(
    100,
    Math.max(0, viewModel.progressBps / 100),
  );
  const coastReached = viewModel.summary.coastTarget.isCoastReached;
  const coastLabel = viewModel.summary.coastTarget.isConfigured
    ? coastReached
      ? 'Alcançado'
      : formatBRL(viewModel.summary.coastTarget.coastNumberCents)
    : 'Defina sua meta';

  return (
    <BentoCard
      data-testid="fire-freedom-hero"
      className="p-5 sm:p-6 space-y-5"
    >
      {/* Topo: switches calmos 4,0% | 3,5% e Real | Nominal */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Renda já desbloqueada
          </p>
          <p
            data-testid="fire-unlocked-income"
            className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            <AnimatedNumberRoll valueCents={viewModel.unlockedMonthlyIncomeCents} />
            <span className="text-base sm:text-lg font-sans font-semibold text-[var(--text-secondary)]">
              {' '}
              /mês
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Taxa de retirada segura"
            className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
          >
            {([400, 350] as const).map((rate) => {
              const active = viewModel.swrBps === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  aria-pressed={active}
                  data-testid={`fire-swr-${rate}`}
                  onClick={() => onChangeSwr(rate)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                      : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  {(rate / 100).toFixed(1).replace('.', ',')}%
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Moeda de exibição"
            className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
          >
            {(['real', 'nominal'] as const).map((mode) => {
              const active = viewModel.modeView === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  data-testid={`fire-mode-${mode}`}
                  onClick={() => onChangeModeView(mode)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                      : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                  }`}
                >
                  {mode === 'real' ? 'Real' : 'Nominal'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Linha editorial de síntese: Saldo · Meta FIRE · % · SWR */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
        <span>
          Saldo:{' '}
          <strong
            data-testid="fire-freedom-balance"
            className="text-[var(--text-primary)] tabular-nums"
          >
            {formatBRL(viewModel.currentBalanceCents)}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Meta ({viewModel.modeView === 'real' ? 'hoje' : 'nominal'}):{' '}
          <strong
            data-testid="fire-target-number"
            className="text-[var(--text-primary)] tabular-nums"
          >
            {viewModel.hasTargetConfigured
              ? formatBRL(viewModel.displayTargetFireNumberCents)
              : 'não definida'}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span
          data-testid="fire-progress-pct"
          className="font-bold text-[var(--text-primary)] tabular-nums"
        >
          {viewModel.progressPercentLabel}
        </span>
        <span aria-hidden="true">·</span>
        <span data-testid="fire-swr-label" className="tabular-nums">
          {viewModel.swrLabel}
        </span>
      </div>

      {/* Barra de progresso segmentada nas 4 cores da carteira */}
      <div className="space-y-1.5">
        <div
          className="h-4 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden"
          role="progressbar"
          aria-valuenow={Math.round(clampedProgressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progresso rumo à meta de liberdade: ${viewModel.progressPercentLabel}`}
        >
          {clampedProgressPct > 0 ? (
            <div
              className="h-full flex gap-0.5 rounded-full overflow-hidden transition-all duration-500"
              style={{ width: `${Math.max(2, clampedProgressPct)}%` }}
            >
              {activePillars.map((pillar) => (
                <div
                  key={pillar.id}
                  style={{ width: `${pillar.targetWeightBps / 100}%` }}
                  className={`${FIRE_PILLAR_COLOR_META[pillar.colorToken].barClass} h-full`}
                />
              ))}
            </div>
          ) : (
            <div className="h-full w-full bg-[var(--border-subtle)]/45" />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span>
            {viewModel.hasTargetConfigured
              ? `Gasto mensal alvo: ${formatBRL(viewModel.displayTargetMonthlySpendCents)}`
              : 'Defina seu gasto mensal para calcular a meta completa.'}
          </span>
          <span className="tabular-nums">{viewModel.expectedRateLabel}</span>
        </div>
      </div>

      {/* 3 métricas calmas: Tempo estimado · Margem real Δ · Piloto automático */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--border-subtle)]">
        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Tempo estimado
          </p>
          <p
            data-testid="fire-eta-label"
            className="text-base font-extrabold text-[var(--text-primary)] tabular-nums"
          >
            {viewModel.etaLabel}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            Aporte planejado: {formatBRL(viewModel.baseMonthlyContributionCents)}/mês
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Margem real Δ
          </p>
          <p
            data-testid="fire-margin-delta"
            className="text-base font-extrabold text-[var(--text-primary)] tabular-nums"
          >
            {viewModel.marginDeltaLabel}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Retorno real acima da retirada
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Piloto automático
          </p>
          <p className="text-base font-extrabold text-[var(--text-primary)] tabular-nums">
            {coastLabel}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            Horizonte de {viewModel.yearsToRetirement} anos
          </p>
        </div>
      </div>

      {/* Mascote calmo + atalhos de 1 toque */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
        <div className="flex items-center gap-3 max-w-md min-w-0">
          <JuntoMascot mood={viewModel.mascotMood} size="sm" animate={false} />
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {viewModel.mascotCaption}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenGoals}
            data-testid="fire-open-goals-btn"
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Ajustar metas</span>
          </button>
          <button
            type="button"
            onClick={onOpenContribution}
            data-testid="fire-freedom-contrib-btn"
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Registrar Aporte</span>
          </button>
          <button
            type="button"
            onClick={onOpenPortfolio}
            data-testid="fire-open-portfolio-btn"
            className="min-h-[42px] px-4 rounded-full bg-transparent border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>Ver Carteira</span>
          </button>
        </div>
      </div>

      {/* Preferência discreta para pílula opcional no Cockpit */}
      <label className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)] cursor-pointer min-h-[36px]">
        <span>Mostrar resumo discreto no Cockpit</span>
        <input
          type="checkbox"
          checked={showCockpitPill}
          onChange={(e) => onToggleCockpitPill(e.target.checked)}
          data-testid="fire-toggle-cockpit-pill"
          className="w-4 h-4 accent-[#10B981] cursor-pointer"
        />
      </label>
    </BentoCard>
  );
};
