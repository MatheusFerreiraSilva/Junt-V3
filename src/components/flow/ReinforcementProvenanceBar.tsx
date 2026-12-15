import React from 'react';
import { ArrowDownRight, ArrowUpRight, GitCompareArrows } from 'lucide-react';
import type { CategoryBudgetStatus } from '../../types/finance';
import { formatBRL } from '../../utils/currency';

export interface ReinforcementProvenanceBarProps {
  status: CategoryBudgetStatus;
}

export const ReinforcementProvenanceBar: React.FC<
  ReinforcementProvenanceBarProps
> = ({ status }) => {
  const referenceTotal = Math.max(
    1,
    status.baseLimitCents + status.receivedReinforcementsCents,
    status.effectiveLimitCents,
  );

  const retainedBaseCents = Math.max(
    0,
    status.baseLimitCents - status.cededReinforcementsCents,
  );
  const retainedBasePct = Math.round(
    (retainedBaseCents / referenceTotal) * 100,
  );
  const receivedPct = Math.round(
    (status.receivedReinforcementsCents / referenceTotal) * 100,
  );
  const cededPct = Math.round(
    (status.cededReinforcementsCents / referenceTotal) * 100,
  );

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
          <GitCompareArrows className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
          <span>Proveniência do Teto (Lei #4)</span>
        </span>
        <span className="tabular-nums font-bold text-[var(--text-primary)]">
          Base {formatBRL(status.baseLimitCents)} → Efetivo{' '}
          {formatBRL(status.effectiveLimitCents)}
        </span>
      </div>

      {/* Barra Horizontal Segmentada */}
      <div
        className="h-3 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden flex items-stretch gap-0.5 p-0.5"
        aria-label={`Composição do orçamento de ${status.categoryName}`}
      >
        {retainedBasePct > 0 && (
          <div
            title={`Base mantida: ${formatBRL(retainedBaseCents)}`}
            className="h-full rounded-full bg-[var(--pop-cobalt)] transition-all"
            style={{ width: `${retainedBasePct}%` }}
          />
        )}
        {receivedPct > 0 && (
          <div
            title={`Reforços recebidos: +${formatBRL(status.receivedReinforcementsCents)}`}
            className="h-full rounded-full bg-[var(--pop-lime)] transition-all"
            style={{ width: `${receivedPct}%` }}
          />
        )}
        {cededPct > 0 && (
          <div
            title={`Valores cedidos: -${formatBRL(status.cededReinforcementsCents)}`}
            className="h-full rounded-full border border-dashed border-[var(--border-strong)] bg-transparent transition-all"
            style={{ width: `${cededPct}%` }}
          />
        )}
      </div>

      {/* Legenda compacta */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
        <span>Base: {formatBRL(status.baseLimitCents)}</span>
        {status.receivedReinforcementsCents > 0 && (
          <span className="font-semibold text-[var(--text-emerald)]">
            +{formatBRL(status.receivedReinforcementsCents)} reforço
          </span>
        )}
        {status.cededReinforcementsCents > 0 && (
          <span className="font-semibold text-[var(--text-secondary)]">
            -{formatBRL(status.cededReinforcementsCents)} cedido
          </span>
        )}
      </div>

      {/* Trilha humana de proveniência */}
      {status.provenanceTrail.length > 0 && (
        <ul className="space-y-1 pt-1.5 border-t border-[var(--border-subtle)]">
          {status.provenanceTrail.map((entry) => {
            const isIncoming = entry.direction === 'in';
            return (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-2 text-xs"
              >
                <span className="inline-flex items-start gap-1.5 min-w-0 text-[var(--text-primary)]">
                  {isIncoming ? (
                    <ArrowDownRight className="w-3.5 h-3.5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0">
                    <span
                      className={`font-bold tabular-nums ${
                        isIncoming
                          ? 'text-[var(--text-emerald)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {isIncoming ? '+' : '-'}{' '}
                      {formatBRL(entry.amountCents)}
                    </span>{' '}
                    <span>
                      {isIncoming
                        ? `vindo de ${entry.counterpartyName}`
                        : `cedido para ${entry.counterpartyName}`}
                    </span>
                    {entry.reason ? (
                      <span className="text-[var(--text-secondary)]">
                        {' '}
                        · {entry.reason}
                      </span>
                    ) : null}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
