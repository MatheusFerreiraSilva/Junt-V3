import React from 'react';
import { Check, Info } from 'lucide-react';
import type { FreedomMilestoneView } from '../../../domain/fireFreedomViewHelpers';
import { formatBRL } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface FreedomMilestonesLadderProps {
  milestones: readonly FreedomMilestoneView[];
}

export const FreedomMilestonesLadder: React.FC<FreedomMilestonesLadderProps> = ({
  milestones,
}) => {
  return (
    <BentoCard
      title="Escada dos 5 Marcos"
      subtitle="Um passo de cada vez, sem pressa"
      className="p-5 sm:p-6 space-y-4"
    >
      <ol
        data-testid="fire-milestones-ladder"
        className="divide-y divide-[var(--border-subtle)]"
      >
        {milestones.map((item, idx) => {
          const pct = Math.min(100, Math.max(0, item.progressBps / 100));
          const displayPct = item.isConfigured
            ? pct > 0 && pct < 10
              ? `${pct.toFixed(1).replace('.', ',')}%`
              : `${Math.round(pct)}%`
            : '—';

          return (
            <li
              key={item.id}
              data-testid={`fire-milestone-${item.id}`}
              className="py-3.5 first:pt-1 last:pb-1 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-xs font-extrabold tabular-nums mt-0.5 ${
                      item.isReached
                        ? 'bg-[#10B981] text-white'
                        : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    {item.isReached ? <Check className="w-4 h-4" /> : idx + 1}
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {item.label}
                      </h3>
                      <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                        · {item.etaLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums space-y-0.5">
                  <p className="text-sm font-extrabold text-[var(--text-primary)]">
                    {item.isConfigured ? formatBRL(item.targetCents) : 'Definir meta'}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {item.isReached
                      ? 'Concluído'
                      : item.isConfigured
                        ? `Faltam ${formatBRL(item.remainingCents)} (${displayPct})`
                        : 'Configure no editor de metas'}
                  </p>
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    item.isReached ? 'bg-[#10B981]' : 'bg-[#4B6BFB]'
                  }`}
                  style={{ width: `${item.isConfigured ? pct : 0}%` }}
                />
              </div>
            </li>
          );
        })}
      </ol>

      <p className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          Para simular degraus de aporte, folga extra e saques futuros, abra a aba E se? FIRE acima ou explore a curva real vs. nominal logo abaixo.
        </span>
      </p>
    </BentoCard>
  );
};
