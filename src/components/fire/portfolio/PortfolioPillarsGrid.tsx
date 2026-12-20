import React from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import {
  FIRE_PILLAR_COLOR_META,
  formatBpsLabel,
} from '../../../domain/firePortfolioDefaults';
import {
  OFFICIAL_ETF_FEE_REF_BPS,
  type OwnerFilteredPillarRow,
} from '../../../domain/firePortfolioViewHelpers';
import { formatBRL } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface PortfolioPillarsGridProps {
  rows: readonly OwnerFilteredPillarRow[];
  hasAnyBalance: boolean;
  isFireEnabled: boolean;
  onEnableFire: () => void;
}

export const PortfolioPillarsGrid: React.FC<PortfolioPillarsGridProps> = ({
  rows,
  hasAnyBalance,
  isFireEnabled,
  onEnableFire,
}) => {
  return (
    <div className="space-y-4">
      {!isFireEnabled && (
        <BentoCard className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
              Pronta para começar em R$ 0,00
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Ative o módulo para registrar aportes e acompanhar sua carteira de 4 ETFs sem alterar o Livre Hoje nem o Escudo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onEnableFire}
              data-testid="fire-enable-from-portfolio-btn"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Ativar Carteira</span>
            </button>
          </div>
        </BentoCard>
      )}

      <div
        data-testid="fire-pillars-grid"
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        {rows.map((row) => {
          const { pillar } = row;
          const color = FIRE_PILLAR_COLOR_META[pillar.colorToken];
          const isB5P211 = pillar.ticker === 'B5P211';
          const isDarf = pillar.taxRegime.collectionMode === 'darf_6015';
          const displayFeeBps =
            OFFICIAL_ETF_FEE_REF_BPS[pillar.ticker] ?? pillar.adminFeeBps;
          const driftPositive = row.driftBps > 0;
          const gainClass =
            row.gainLossCents > 0
              ? 'text-[#047857] dark:text-[#34D399]'
              : row.gainLossCents < 0
                ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                : 'text-[var(--text-secondary)]';

          return (
            <article
              key={pillar.id}
              data-testid={`fire-etf-card-${pillar.ticker.toLowerCase()}`}
              className={`bento-card p-5 space-y-4 border ${color.borderClass}`}
            >
              {/* Topo do pilar */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${color.barClass}`}
                      aria-hidden="true"
                    />
                    <h3 className="text-base font-extrabold tracking-tight text-[var(--text-primary)]">
                      {pillar.ticker}
                    </h3>
                    <span
                      className={`text-xs font-bold tabular-nums ${color.textClass}`}
                    >
                      Alvo {formatBpsLabel(row.targetWeightBps)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {pillar.displayName}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {pillar.roleLabel}
                  </p>
                </div>

                <div className="text-right shrink-0 space-y-0.5">
                  <p className="text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                    {formatBRL(row.balanceCents)}
                  </p>
                  <p className={`text-[11px] font-semibold tabular-nums ${gainClass}`}>
                    {row.costBasisCents > 0
                      ? formatBRL(row.gainLossCents, { showSign: row.gainLossCents !== 0 })
                      : 'Sem custo lançado'}
                  </p>
                </div>
              </div>

              {/* Barra comparativa peso atual vs alvo */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                  <span>
                    Atual: <strong className="text-[var(--text-primary)]">{hasAnyBalance ? formatBpsLabel(row.currentWeightBps) : '0%'}</strong>
                  </span>
                  <span>
                    {hasAnyBalance
                      ? row.driftBps === 0
                        ? 'No alvo'
                        : `${driftPositive ? '+' : ''}${(row.driftBps / 100).toFixed(1).replace('.', ',')} p.p.`
                      : `Meta ${formatBpsLabel(row.targetWeightBps)}`}
                  </span>
                </div>
                <div className="relative h-2 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${color.barClass} transition-all duration-300`}
                    style={{
                      width: `${Math.min(100, Math.max(0, row.currentWeightBps / 100))}%`,
                    }}
                  />
                  {/* Marcador vertical discreto do peso alvo */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[var(--text-primary)]/50"
                    style={{ left: `${Math.min(99, row.targetWeightBps / 100)}%` }}
                    title={`Alvo: ${formatBpsLabel(row.targetWeightBps)}`}
                    aria-hidden="true"
                  />
                </div>
              </div>

              {/* Nota educativa especial para B5P211 (Escudo Amarelo) */}
              {isB5P211 && (
                <p className="text-[11px] text-[#92400E] dark:text-[#FCD34D] bg-[#F59E0B]/10 rounded-xl px-3 py-2 flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Amortecedor · Escudo Amarelo: ajuda a proteger saques em fases de queda sem forçar venda em baixa.
                  </span>
                </p>
              )}

              {/* Rodapé fiscal limpo sem excesso de pílulas */}
              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-secondary)]">
                  <span className={`font-bold ${color.textClass}`}>
                    {isDarf ? 'DARF 6015' : 'Retido na fonte'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Grupo {pillar.taxRegime.irpfGroupCode} · Cód. {pillar.taxRegime.irpfItemCode}
                  </span>
                </div>
                <span className="text-[var(--text-secondary)] tabular-nums">
                  Taxa {(displayFeeBps / 100).toFixed(2).replace('.', ',')}% a.a.
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
