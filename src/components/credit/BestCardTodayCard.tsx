import React from 'react';
import { Award, CalendarClock, CreditCard, ShieldCheck } from 'lucide-react';
import type { CardBillingRadarSummary } from '../../domain/cardCycleEngine';
import { formatBRL, formatPercent } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';

export interface BestCardTodayCardProps {
  cardCycles: CardBillingRadarSummary;
  onSelectCard?: (cardId: string) => void;
}

export const BestCardTodayCard: React.FC<BestCardTodayCardProps> = ({
  cardCycles,
  onSelectCard,
}) => {
  const { cards, bestCardToday, maxFloatDaysToday, referenceDate } = cardCycles;

  if (cards.length === 0) {
    return (
      <BentoCard
        title="Radar de Melhor Cartão Hoje"
        subtitle="Nenhum cartão ativo cadastrado para calcular fôlego financeiro."
      >
        <p className="text-xs text-[var(--text-secondary)]">
          Cadastre seus cartões para identificar em 1 olhar qual oferece mais
          dias reais até o vencimento na data de hoje ({referenceDate}).
        </p>
      </BentoCard>
    );
  }

  const bestProgressPct = bestCardToday
    ? Math.min(
        100,
        Math.max(
          8,
          Math.round(
            ((35 - Math.min(35, bestCardToday.daysUntilClosing)) / 35) * 100,
          ),
        ),
      )
    : 0;

  return (
    <BentoCard
      title="Radar de Ciclo & Melhor Cartão Hoje"
      subtitle={`Cálculo determinístico na data ${referenceDate} (Lei Inviolável #12)`}
      rightAction={
        bestCardToday ? (
          <span className="px-3 py-1 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-extrabold inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap">
            <Award className="w-3.5 h-3.5" />
            <span>
              {bestCardToday.cardName} · {maxFloatDaysToday}d de fôlego
            </span>
          </span>
        ) : null
      }
      data-testid="best-card-today-card"
      className="space-y-4"
    >
      {/* Card Destaque do Melhor Cartão Hoje */}
      {bestCardToday && (
        <div className="bento-subcard p-4 space-y-3.5 border-[#10B981]/35 bg-gradient-to-br from-[#10B981]/[0.08] to-transparent">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-[#10B981]/18 text-[var(--text-emerald)] flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-emerald)]">
                  Melhor escolha para comprar hoje
                </p>
                <p className="text-base font-bold text-[var(--text-primary)]">
                  {bestCardToday.cardName}
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] tabular-nums">
              Se comprar hoje, vence em{' '}
              <span className="text-[var(--text-emerald)]">
                {bestCardToday.daysOfFloatToday}{' '}
                {bestCardToday.daysOfFloatToday === 1 ? 'dia' : 'dias'}
              </span>
            </p>
          </div>

          {/* Barra do Ciclo Hoje -> Fechamento -> Vencimento */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
              <span>Hoje ({referenceDate})</span>
              <span>
                Fecha dia {bestCardToday.closingDay} (em{' '}
                {bestCardToday.daysUntilClosing}d)
              </span>
              <span>
                Vence dia {bestCardToday.dueDay} (em{' '}
                {bestCardToday.daysUntilDueDate}d)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--pop-emerald)] transition-all"
                style={{ width: `${bestProgressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <StatPill
              label="Limite Disponível Real"
              value={formatBRL(bestCardToday.availableLimitCents)}
              hint="Após abater parcelas em aberto"
              tone="emerald"
            />
            <StatPill
              label="Comprometido em Aberto"
              value={formatBRL(bestCardToday.committedLimitCents)}
              hint={`Uso de ${formatPercent(bestCardToday.utilizationPercent, 1)}`}
              tone="cobalt"
            />
            <StatPill
              label="Dias Até Fechamento"
              value={`${bestCardToday.daysUntilClosing}d`}
              hint={`Melhor dia de compra: ${bestCardToday.closingDay}`}
              tone="neutral"
            />
          </div>
        </div>
      )}

      {/* Comparativo de Todos os Cartões */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
          <CalendarClock className="w-3.5 h-3.5" />
          <span>Ranking de Fôlego por Cartão</span>
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {cards.map((card) => {
            const utilizationBar = Math.min(
              100,
              Math.max(0, Math.round(card.utilizationPercent)),
            );
            return (
              <div
                key={card.cardId}
                onClick={() => onSelectCard?.(card.cardId)}
                className={`bento-subcard p-3.5 space-y-2 transition-colors ${
                  card.isBestCardToday
                    ? 'border-[#10B981]/45'
                    : 'border-[var(--border-subtle)]'
                } ${onSelectCard ? 'cursor-pointer hover:border-[var(--border-strong)]' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {card.cardName}
                    </span>
                    {card.isBestCardToday && (
                      <span className="px-2 py-0.5 rounded-full bg-[#10B981]/18 text-[var(--text-emerald)] text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Melhor hoje</span>
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-[var(--text-primary)] tabular-nums shrink-0">
                    {card.daysOfFloatToday}d fôlego
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                  <span>
                    Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                  </span>
                  <span>
                    Livre:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatBRL(card.availableLimitCents)}
                    </strong>
                  </span>
                </div>

                <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      utilizationBar >= 85
                        ? 'bg-[var(--pop-coral)]'
                        : utilizationBar >= 60
                          ? 'bg-[var(--pop-marigold)]'
                          : 'bg-[var(--pop-cobalt)]'
                    }`}
                    style={{ width: `${utilizationBar}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </BentoCard>
  );
};
