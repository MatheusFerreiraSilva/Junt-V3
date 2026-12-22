import React from 'react';
import { ArrowRight, CalendarCheck2, Clock, Plus, RefreshCw } from 'lucide-react';
import {
  FIRE_PILLAR_COLOR_META,
  formatBpsLabel,
} from '../../../domain/firePortfolioDefaults';
import type {
  CheckInZenStatus,
  OwnerFilteredPillarView,
} from '../../../domain/firePortfolioViewHelpers';
import type {
  Cents,
  FireAssetOwnerScope,
  PendingFireContribution,
} from '../../../types/fire';
import { formatBRL } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';
import { BentoCard } from '../../shared/BentoCard';

export interface PortfolioSummaryHeaderProps {
  view: OwnerFilteredPillarView;
  partnerALabel: string;
  partnerBLabel: string;
  isSolo: boolean;
  ownerFilter: FireAssetOwnerScope;
  onChangeOwnerFilter: (scope: FireAssetOwnerScope) => void;
  checkInStatus: CheckInZenStatus;
  onOpenContribution: () => void;
  onOpenUpdateBalances: () => void;
  onOpenFreedom?: () => void;
  inTransitToFireCents?: Cents;
  firstPendingContribution?: PendingFireContribution | null;
  onDistributePending?: (item: PendingFireContribution) => void;
}

export const PortfolioSummaryHeader: React.FC<PortfolioSummaryHeaderProps> = ({
  view,
  partnerALabel,
  partnerBLabel,
  isSolo,
  ownerFilter,
  onChangeOwnerFilter,
  checkInStatus,
  onOpenContribution,
  onOpenUpdateBalances,
  onOpenFreedom,
  inTransitToFireCents = 0,
  firstPendingContribution = null,
  onDistributePending,
}) => {
  const scopes: Array<{ id: FireAssetOwnerScope; label: string }> = isSolo
    ? [
        { id: 'joint', label: 'Carteira' },
        { id: 'partnerA', label: partnerALabel },
      ]
    : [
        { id: 'joint', label: 'Casal' },
        { id: 'partnerA', label: partnerALabel },
        { id: 'partnerB', label: partnerBLabel },
      ];

  const gainPositive = view.totalGainLossCents > 0;
  const gainNegative = view.totalGainLossCents < 0;
  const gainColorClass = gainPositive
    ? 'text-[#047857] dark:text-[#34D399]'
    : gainNegative
      ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
      : 'text-[var(--text-primary)]';

  const resultSubtitle =
    view.totalGainLossBps === null
      ? view.totalBalanceCents > 0
        ? 'Informe o custo médio para ver %'
        : 'Aguardando primeiro aporte'
      : `${view.totalGainLossBps >= 0 ? '+' : ''}${formatBpsLabel(view.totalGainLossBps)} sobre o custo`;

  return (
    <BentoCard className="p-5 sm:p-6 space-y-5">
      {/* Cabeçalho: título editorial + filtro de titularidade */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-[var(--text-secondary)]">
            <span className="uppercase tracking-wider font-bold">
              Carteira de Longo Prazo
            </span>
            <span aria-hidden="true">·</span>
            <span>4 ETFs B3</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span data-testid="fire-zen-counter">{checkInStatus.label}</span>
            </span>
          </div>

          <p
            data-testid="fire-portfolio-total-balance"
            className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            <AnimatedNumberRoll valueCents={view.totalBalanceCents} />
          </p>
        </div>

        {/* Filtro Casal / Membro 1 / Membro 2 */}
        <div
          role="group"
          aria-label="Filtrar carteira por titularidade"
          className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] max-w-full overflow-x-auto"
        >
          {scopes.map((scope) => {
            const active = ownerFilter === scope.id;
            return (
              <button
                key={scope.id}
                type="button"
                aria-pressed={active}
                data-testid={`fire-owner-filter-${scope.id}`}
                onClick={() => onChangeOwnerFilter(scope.id)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {scope.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Trinca limpa Refino V3 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--border-subtle)]">
        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {isSolo ? 'Quanto você colocou' : 'Quanto vocês colocaram'}
          </p>
          <p
            data-testid="fire-portfolio-cost-basis"
            className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]"
          >
            {formatBRL(view.totalCostBasisCents)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Soma do valor colocado informado
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Valor atual
          </p>
          <p className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {formatBRL(view.totalBalanceCents)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Mesmo saldo oficial de Liberdade
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Quanto variou no mercado
          </p>
          <p
            data-testid="fire-portfolio-gain-loss"
            className={`text-lg font-extrabold tabular-nums ${gainColorClass}`}
          >
            {formatBRL(view.totalGainLossCents, { showSign: view.totalGainLossCents !== 0 })}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            {resultSubtitle}
          </p>
        </div>
      </div>

      {/* Barras segmentadas Alvo vs. Atual */}
      <div className="space-y-3 pt-2">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
            <span>Distribuição alvo</span>
            <span className="tabular-nums">
              {view.items.map((row) => formatBpsLabel(row.targetWeightBps)).join(' · ')}
            </span>
          </div>
          <div
            data-testid="fire-allocation-bar"
            role="img"
            aria-label={`Alocação alvo: ${view.items.map((r) => `${r.pillar.ticker} ${formatBpsLabel(r.targetWeightBps)}`).join(', ')}`}
            className="h-3.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-[var(--bg-surface-elevated)]"
          >
            {view.items.map((row) => (
              <div
                key={`target-${row.pillar.id}`}
                style={{ width: `${row.targetWeightBps / 100}%` }}
                className={`${FIRE_PILLAR_COLOR_META[row.pillar.colorToken].barClass} h-full transition-all duration-300`}
                title={`${row.pillar.ticker} alvo: ${formatBpsLabel(row.targetWeightBps)}`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
            <span>Distribuição atual</span>
            <span className="tabular-nums">
              {view.hasAnyBalance
                ? view.items
                    .map((row) => `${row.pillar.ticker} ${formatBpsLabel(row.currentWeightBps)}`)
                    .join(' · ')
                : 'Ainda sem saldo lançado'}
            </span>
          </div>
          <div
            data-testid="fire-current-allocation-bar"
            role="img"
            aria-label={
              view.hasAnyBalance
                ? `Alocação atual: ${view.items.map((r) => `${r.pillar.ticker} ${formatBpsLabel(r.currentWeightBps)}`).join(', ')}`
                : 'Carteira atual sem saldo lançado'
            }
            className="h-3 w-full rounded-full overflow-hidden flex gap-0.5 bg-[var(--bg-surface-elevated)]"
          >
            {view.hasAnyBalance ? (
              view.items.map((row) =>
                row.currentWeightBps > 0 ? (
                  <div
                    key={`current-${row.pillar.id}`}
                    style={{ width: `${row.currentWeightBps / 100}%` }}
                    className={`${FIRE_PILLAR_COLOR_META[row.pillar.colorToken].barClass} h-full transition-all duration-300`}
                    title={`${row.pillar.ticker} atual: ${formatBpsLabel(row.currentWeightBps)}`}
                  />
                ) : null,
              )
            ) : (
              <div className="w-full h-full bg-[var(--border-subtle)]/60" />
            )}
          </div>
        </div>
      </div>

      {/* CTAs principais */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={onOpenContribution}
          data-testid="fire-open-contribution-drawer-btn"
          className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Registrar Aporte</span>
        </button>

        {inTransitToFireCents > 0 && firstPendingContribution && onDistributePending && (
          <button
            type="button"
            onClick={() => onDistributePending(firstPendingContribution)}
            data-testid="fire-pending-contribution-cta"
            className="min-h-[44px] px-4 rounded-full bg-[#10B981]/14 border border-[#10B981]/35 text-xs sm:text-sm font-bold text-[#047857] dark:text-[#34D399] inline-flex items-center gap-2 hover:border-[#10B981] transition-colors cursor-pointer tabular-nums"
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>Aporte a distribuir: {formatBRL(inTransitToFireCents)}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenUpdateBalances}
          data-testid="fire-open-update-balances-btn"
          className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Atualizar Saldos</span>
        </button>

        {onOpenFreedom && (
          <button
            type="button"
            onClick={onOpenFreedom}
            data-testid="fire-goto-freedom-btn"
            className="min-h-[44px] px-4 rounded-full bg-transparent border border-[var(--border-subtle)] text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
          >
            <span>Ver Liberdade</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </BentoCard>
  );
};
