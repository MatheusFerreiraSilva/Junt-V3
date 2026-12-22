import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, Trash2 } from 'lucide-react';
import { buildPendingQueueRows } from '../../domain/freedomFireViewHelpers';
import type { BankAccount } from '../../types/finance';
import type { PendingFireContribution } from '../../types/fire';
import { BentoCard } from '../shared/BentoCard';

export interface PendingFireQueueCardProps {
  queue: readonly PendingFireContribution[] | undefined;
  accounts?: readonly BankAccount[];
  onDistributePending: (item: PendingFireContribution) => void;
  onCancelPending: (idempotencyKey: string) => void;
}

export const PendingFireQueueCard: React.FC<PendingFireQueueCardProps> = ({
  queue,
  accounts,
  onDistributePending,
  onCancelPending,
}) => {
  const model = useMemo(
    () => buildPendingQueueRows(queue, accounts),
    [accounts, queue],
  );
  const [confirmCancelKey, setConfirmCancelKey] = useState<string | null>(null);

  if (!model.hasPending) return null;

  return (
    <BentoCard
      data-testid="pending-fire-queue-card"
      className="border-[#10B981]/35 bg-[#10B981]/[0.04] space-y-3"
      title="Em trânsito para a Carteira FIRE"
      subtitle="Valores já separados que aguardam distribuição nos seus investimentos de longo prazo"
      rightAction={
        <span
          data-testid="pending-fire-queue-total"
          className="text-sm sm:text-base font-extrabold tabular-nums text-[#047857] dark:text-[#34D399]"
        >
          {model.formattedTotalInTransit}
        </span>
      }
    >
      <ul className="divide-y divide-[var(--border-subtle)]">
        {model.rows.map((row) => {
          const isConfirmingCancel = confirmCancelKey === row.idempotencyKey;
          return (
            <li
              key={row.idempotencyKey}
              data-testid={`pending-fire-row-${row.id}`}
              className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
                    <Clock className="w-3.5 h-3.5 text-[#047857] dark:text-[#34D399] shrink-0" />
                    <span>{row.originLabel}</span>
                  </span>
                  <span aria-hidden="true" className="text-[var(--text-secondary)]">
                    ·
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                    {row.dateLabel}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {row.note}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                <span className="text-sm sm:text-base font-extrabold tabular-nums text-[var(--text-primary)] mr-1">
                  {row.formattedAmount}
                </span>

                {isConfirmingCancel ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmCancelKey(null)}
                      className="min-h-[44px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCancelPending(row.idempotencyKey);
                        setConfirmCancelKey(null);
                      }}
                      data-testid={`pending-fire-cancel-confirm-${row.id}`}
                      className="min-h-[44px] px-3.5 rounded-full bg-[var(--pop-coral)]/15 border border-[var(--pop-coral)]/45 text-xs font-bold text-[var(--text-coral)] cursor-pointer"
                    >
                      Confirmar
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmCancelKey(row.idempotencyKey)}
                      data-testid={`pending-fire-cancel-${row.id}`}
                      className="min-h-[44px] px-3.5 rounded-full bg-transparent border border-[var(--border-subtle)] hover:border-[var(--pop-coral)]/45 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-coral)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Cancelar pendência</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDistributePending(row.rawItem)}
                      data-testid={`pending-fire-distribute-${row.id}`}
                      className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
                    >
                      <span>Distribuir na Carteira FIRE</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </BentoCard>
  );
};
