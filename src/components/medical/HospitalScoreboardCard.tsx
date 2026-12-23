import React from 'react';
import { Building2, Clock } from 'lucide-react';
import type { PayerReliabilityCardModel } from '../../domain/payerReliabilityViewHelpers';
import type { HospitalStats } from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface HospitalScoreboardCardProps {
  hospitalScoreboard: HospitalStats[];
  payerReliabilityCards?: readonly PayerReliabilityCardModel[];
  onOpenPayersTab?: () => void;
}

function getPayoutSemaphore(days: number): {
  badgeClass: string;
  label: string;
} {
  if (days <= 30) {
    return {
      badgeClass:
        'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]',
      label: 'Pontual',
    };
  }
  if (days <= 45) {
    return {
      badgeClass:
        'bg-[var(--pop-marigold)]/15 border-[var(--pop-marigold)]/40 text-[var(--text-marigold)]',
      label: 'Prazo médio',
    };
  }
  return {
    badgeClass:
      'bg-[var(--pop-coral)]/15 border-[var(--pop-coral)]/40 text-[var(--pop-coral)]',
    label: 'Repasse lento',
  };
}

export const HospitalScoreboardCard: React.FC<HospitalScoreboardCardProps> = ({
  hospitalScoreboard,
  payerReliabilityCards,
  onOpenPayersTab,
}) => {
  return (
    <BentoCard
      title="Hospital Scoreboard"
      subtitle="Ranking de pontualidade (D+X), atrasos, glosas e valor líquido por hora"
    >
      {hospitalScoreboard.length === 0 ? (
        <div className="bento-subcard p-5 text-xs sm:text-sm text-[var(--text-secondary)]">
          Registre plantões para comparar o prazo real de pagamento e o valor/hora
          líquido entre hospitais.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {hospitalScoreboard.map((stat, idx) => {
            const semaphore = getPayoutSemaphore(stat.averagePayoutDays);
            const payerCard = payerReliabilityCards?.find(
              (c) => c.displayName.trim().toLowerCase() === stat.hospitalName.trim().toLowerCase(),
            );
            return (
              <li
                key={stat.hospitalName}
                className="bento-subcard p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums inline-flex items-center justify-center text-[var(--text-primary)] shrink-0">
                      #{idx + 1}
                    </span>
                    <Building2 className="w-4 h-4 text-[var(--pop-violet)] shrink-0" />
                    <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {stat.hospitalName}
                    </p>
                    <span className="text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                      ({stat.totalShifts}{' '}
                      {stat.totalShifts === 1 ? 'plantão' : 'plantões'})
                    </span>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full border text-xs font-bold tabular-nums inline-flex items-center gap-1 whitespace-nowrap ${semaphore.badgeClass}`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      D+{stat.averagePayoutDays} · {semaphore.label}
                    </span>
                  </span>
                </div>

                {(payerCard || onOpenPayersTab) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">Confiabilidade: <strong className="text-[var(--text-primary)]">{payerCard?.tierLabel ?? 'Sem histórico suficiente'}</strong></span>
                    {onOpenPayersTab && <button type="button" onClick={onOpenPayersTab} className="min-h-[44px] px-1 font-bold text-[var(--pop-cobalt)] hover:underline cursor-pointer">Ver em Pagadores e atrasos</button>}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2">
                    <p className="text-[var(--text-secondary)]">Atrasos</p>
                    <p
                      className={`font-bold tabular-nums whitespace-nowrap ${
                        stat.delayRatePercent > 20
                          ? 'text-[var(--pop-coral)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatPercent(stat.delayRatePercent, 1)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2">
                    <p className="text-[var(--text-secondary)]">Glosas</p>
                    <p
                      className={`font-bold tabular-nums whitespace-nowrap ${
                        stat.glosaRatePercent > 0
                          ? 'text-[var(--text-marigold)]'
                          : 'text-[var(--text-emerald)]'
                      }`}
                    >
                      {formatPercent(stat.glosaRatePercent, 1)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2">
                    <p className="text-[var(--text-secondary)] whitespace-nowrap">
                      Valor/h líquido
                    </p>
                    <p className="font-bold tabular-nums whitespace-nowrap text-[var(--text-primary)]">
                      {formatBRL(stat.averageNetHourlyCents)}/h
                    </p>
                  </div>

                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2">
                    <p className="text-[var(--text-secondary)] whitespace-nowrap">
                      A receber
                    </p>
                    <p className="font-bold tabular-nums whitespace-nowrap text-[var(--text-marigold)]">
                      {formatBRL(stat.pendingAmountCents)}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </BentoCard>
  );
};
