import React from 'react';
import { ArrowRight, Compass, Plus } from 'lucide-react';
import type { Pot3DisplayModel } from '../../domain/freedomFireViewHelpers';
import type { ShieldTankMetrics } from '../../domain/wealthCoupleHelpers';
import type { Pot, PotMovementType, ShieldStatusResult } from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface Pot3MirrorCardProps {
  pot3: Pot;
  pot3Display: Pot3DisplayModel;
  tank: ShieldTankMetrics;
  shieldStatus: ShieldStatusResult;
  onOpenPotModal: (potId: string, type: PotMovementType) => void;
  onGoToFirePortfolio?: () => void;
}

export const Pot3MirrorCard: React.FC<Pot3MirrorCardProps> = ({
  pot3,
  pot3Display,
  tank,
  shieldStatus,
  onOpenPotModal,
  onGoToFirePortfolio,
}) => {
  const deltaColor =
    pot3Display.marketDeltaTone === 'positive'
      ? 'text-[#047857] dark:text-[#34D399]'
      : pot3Display.marketDeltaTone === 'negative'
        ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
        : 'text-[var(--text-primary)]';

  return (
    <BentoCard
      data-testid="pot-pyramid-level-3"
      className="flex flex-col justify-between space-y-4"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[var(--text-emerald)] whitespace-nowrap">
                <Compass className="w-3.5 h-3.5" />
                <span>03 · {pot3Display.labels.sectionTitle}</span>
              </span>
              <span aria-hidden="true" className="text-[var(--text-secondary)]">
                ·
              </span>
              <span className="font-semibold text-[var(--text-secondary)]">
                {pot3Display.labels.sourceLabel}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
              {pot3.name}
            </h3>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap shrink-0">
            {tank.freedomMonthsCovered.toFixed(1).replace('.', ',')} meses
          </span>
        </div>

        <p
          data-testid="pot3-canonical-balance"
          className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]"
        >
          {formatBRL(pot3Display.canonicalValueCents)}
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bento-subcard p-2.5 space-y-0.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              {pot3Display.labels.principalLabel}
            </span>
            <strong
              data-testid="pot3-principal-value"
              className="text-xs sm:text-sm font-bold tabular-nums text-[var(--text-primary)]"
            >
              {formatBRL(pot3Display.principalInvestedCents)}
            </strong>
          </div>

          <div className="bento-subcard p-2.5 space-y-0.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              {pot3Display.labels.marketDeltaLabel}
            </span>
            <strong
              data-testid="pot3-market-delta-value"
              className={`text-xs sm:text-sm font-bold tabular-nums ${deltaColor}`}
            >
              {formatBRL(pot3Display.marketDeltaCents, {
                showSign: pot3Display.marketDeltaCents !== 0,
              })}{' '}
              <span className="text-[11px] font-semibold">
                ({pot3Display.marketDeltaPctLabel})
              </span>
            </strong>
          </div>
        </div>

        {pot3Display.hasPendingInTransit && (
          <p
            data-testid="pot3-in-transit-note"
            className="text-xs font-semibold tabular-nums text-[#047857] dark:text-[#34D399]"
          >
            {pot3Display.labels.inTransitLabel}:{' '}
            {formatBRL(pot3Display.inTransitCents)}
          </p>
        )}

        <p className="text-xs text-[var(--text-secondary)] tabular-nums leading-relaxed">
          {shieldStatus.essentialMonthlyBaseCents > 0 ? (
            <>
              Equivale a{' '}
              <strong className="text-[var(--text-primary)]">
                {tank.freedomMonthsCovered.toFixed(1).replace('.', ',')} meses
              </strong>{' '}
              do custo essencial mensal.{' '}
              <span>{pot3Display.labels.statusText}.</span>
            </>
          ) : (
            `${pot3Display.labels.statusText}. Defina o custo essencial no Escudo para medir seus meses de autonomia.`
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
        {onGoToFirePortfolio && (
          <button
            type="button"
            onClick={onGoToFirePortfolio}
            data-testid="pot3-goto-fire-btn"
            className="flex-1 min-h-[44px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <span>Ir para Carteira FIRE</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenPotModal(pot3.id, 'contribution')}
          data-testid="pot3-register-contrib-btn"
          className="min-h-[44px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-emerald)] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Registrar aporte</span>
        </button>
      </div>
    </BentoCard>
  );
};
