import React from 'react';
import { ArrowRight, Wallet } from 'lucide-react';
import { buildCockpitAllowanceMiniSummary } from '../../domain/allowanceViewHelpers';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import { BentoCard } from '../shared/BentoCard';

export interface AllowanceMiniCardProps {
  onOpenMesada: () => void;
}

export const AllowanceMiniCard: React.FC<AllowanceMiniCardProps> = ({
  onOpenMesada,
}) => {
  const { allowanceSummary } = useFamilyFinancialSnapshot();
  const mini = buildCockpitAllowanceMiniSummary(allowanceSummary);

  const toneBadgeClass =
    mini.tone === 'over'
      ? 'text-[var(--text-coral)]'
      : mini.tone === 'watch'
        ? 'text-[var(--text-marigold)]'
        : mini.tone === 'calm'
          ? 'text-[var(--text-emerald)]'
          : 'text-[var(--text-secondary)]';

  return (
    <BentoCard
      data-testid="cockpit-allowance-mini-card"
      className="py-3.5 px-4 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span className="w-9 h-9 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
          <Wallet className={`w-4 h-4 ${toneBadgeClass}`} />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              Mesada do mês
            </span>
            <span
              data-testid="cockpit-allowance-mini-value"
              className={`text-sm font-extrabold tabular-nums ${toneBadgeClass}`}
            >
              {mini.headlineValueFormatted}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {mini.helperText}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenMesada}
        data-testid="cockpit-allowance-open-flow-btn"
        className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
      >
        <span>{mini.isEnabled ? 'Ver mesada' : 'Ativar no Fluxo'}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </BentoCard>
  );
};
