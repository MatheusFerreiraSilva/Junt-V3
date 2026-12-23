import React from 'react';
import { Calendar, CreditCard as CreditCardIcon, Sparkles } from 'lucide-react';
import type {
  CreditCard,
  InvoiceTripartiteSummary,
} from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface InvoiceTripartiteCardProps {
  creditCards: CreditCard[];
  selectedCardId: string | 'all';
  onSelectCard: (cardId: string | 'all') => void;
  tripartiteSummary: InvoiceTripartiteSummary;
  savedForInvoiceCents?: number;
}

export const InvoiceTripartiteCard: React.FC<InvoiceTripartiteCardProps> = ({
  creditCards,
  selectedCardId,
  onSelectCard,
  tripartiteSummary,
  savedForInvoiceCents,
}) => {
  const {
    totalInvoiceCents,
    oldInstallmentsCents,
    newInstallmentsCents,
    spotCreditCents,
    oldPercent,
    newPercent,
    spotPercent,
    totalLimitCents,
    committedLimitCents,
    availableLimitCents,
    closingDay,
    dueDay,
    bestPurchaseDay,
  } = tripartiteSummary;

  const limitUsedPercent =
    totalLimitCents > 0
      ? Math.min(100, Math.round((committedLimitCents / totalLimitCents) * 100))
      : 0;

  return (
    <BentoCard
      heroGlow="cobalt"
      title="Raio-X da Fatura"
      subtitle="Tripartição exata entre herança de parcelas, novas 1/N e gastos à vista"
      rightAction={
        bestPurchaseDay !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--pop-emerald)]/35 bg-[var(--pop-emerald)]/12 px-3 py-1 text-xs font-bold text-[var(--text-emerald)] tabular-nums whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Melhor dia: {bestPurchaseDay}</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
            <CreditCardIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{creditCards.length} cartões ativos</span>
          </div>
        )
      }
      className="space-y-5"
    >
      {/* Seletor de Cartões */}
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filtrar fatura por cartão de crédito"
      >
        <button
          type="button"
          onClick={() => onSelectCard('all')}
          aria-pressed={selectedCardId === 'all'}
          className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
            selectedCardId === 'all'
              ? 'bg-[var(--pop-lime)] text-[#141518]'
              : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Todos os Cartões
        </button>

        {creditCards.map((card) => {
          const isSelected = selectedCardId === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectCard(card.id)}
              aria-pressed={isSelected}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-[var(--pop-lime)] text-[#141518] font-bold'
                  : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: card.color }}
                aria-hidden="true"
              />
              <span>{card.name}</span>
              {card.lastFourDigits && (
                <span className="tabular-nums opacity-75">
                  •••• {card.lastFourDigits}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Número Herói & Ciclo do Cartão Selecionado */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Total da fatura na competência
          </span>
          <p
            data-testid="tripartite-total-invoice"
            className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums"
          >
            {formatBRL(totalInvoiceCents)}
          </p>
        </div>

        {closingDay !== null && dueDay !== null && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
              <span>Fecha dia {closingDay}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Vence dia {dueDay}</span>
          </div>
        )}
      </div>

      {/* Barra Empilhada Tripartite */}
      <div className="space-y-2">
        <div
          className="h-4 w-full rounded-full overflow-hidden bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex"
          role="img"
          aria-label={`Composição da fatura: ${formatPercent(oldPercent, 0)} parcelas antigas, ${formatPercent(newPercent, 0)} novas parcelas, ${formatPercent(spotPercent, 0)} à vista`}
        >
          {totalInvoiceCents === 0 ? (
            <div className="h-full w-full bg-[var(--bg-surface-elevated)]" />
          ) : (
            <>
              {oldInstallmentsCents > 0 && (
                <div
                  className="h-full bg-[var(--pop-cobalt)] transition-all duration-300"
                  style={{ width: `${Math.max(2, oldPercent)}%` }}
                  title={`Parcelas antigas: ${formatBRL(oldInstallmentsCents)}`}
                />
              )}
              {newInstallmentsCents > 0 && (
                <div
                  className="h-full bg-[var(--pop-marigold)] transition-all duration-300"
                  style={{ width: `${Math.max(2, newPercent)}%` }}
                  title={`Novas parcelas (1/N): ${formatBRL(newInstallmentsCents)}`}
                />
              )}
              {spotCreditCents > 0 && (
                <div
                  className="h-full bg-[var(--pop-lime)] transition-all duration-300"
                  style={{ width: `${Math.max(2, spotPercent)}%` }}
                  title={`À vista no crédito: ${formatBRL(spotCreditCents)}`}
                />
              )}
            </>
          )}
        </div>

        {/* 3 Camadas Detalhadas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <div className="bento-subcard p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                <span
                  className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-cobalt)] shrink-0"
                  aria-hidden="true"
                />
                <span>Antigas</span>
              </span>
              <span className="text-xs font-bold text-[var(--pop-cobalt)] tabular-nums whitespace-nowrap">
                {formatPercent(oldPercent, 1)}
              </span>
            </div>
            <p className="text-base sm:text-lg font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
              {formatBRL(oldInstallmentsCents)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Herança de meses anteriores (2/N+)
            </p>
          </div>

          <div className="bento-subcard p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                <span
                  className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-marigold)] shrink-0"
                  aria-hidden="true"
                />
                <span>Novas 1/N</span>
              </span>
              <span className="text-xs font-bold text-[var(--text-marigold)] tabular-nums whitespace-nowrap">
                {formatPercent(newPercent, 1)}
              </span>
            </div>
            <p className="text-base sm:text-lg font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
              {formatBRL(newInstallmentsCents)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Parcelamentos iniciados neste ciclo (1/N)
            </p>
          </div>

          <div className="bento-subcard p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                <span
                  className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-lime)] shrink-0"
                  aria-hidden="true"
                />
                <span>À Vista</span>
              </span>
              <span className="text-xs font-bold text-[var(--text-emerald)] tabular-nums whitespace-nowrap">
                {formatPercent(spotPercent, 1)}
              </span>
            </div>
            <p className="text-base sm:text-lg font-bold text-[var(--text-primary)] tabular-nums">
              {formatBRL(spotCreditCents)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Consumo corrente do mês (1/1)
            </p>
          </div>
        </div>
      </div>

      {/* Medidor de Limite Comprometido (Fatura Atual + Saldo Futuro) */}
      <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[var(--text-secondary)]">
            Limite comprometido (fatura atual + parcelas futuras)
          </span>
          <span className="tabular-nums font-semibold text-[var(--text-primary)]">
            {formatBRL(committedLimitCents)} de {formatBRL(totalLimitCents)} (
            {limitUsedPercent}%)
          </span>
        </div>

        <div
          className="h-2.5 w-full rounded-full overflow-hidden bg-[var(--bg-surface-elevated)]"
          role="progressbar"
          aria-label="Limite comprometido do cartão"
          aria-valuenow={limitUsedPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              limitUsedPercent >= 85
                ? 'bg-[var(--pop-coral)]'
                : limitUsedPercent >= 65
                  ? 'bg-[var(--pop-marigold)]'
                  : 'bg-[var(--pop-emerald)]'
            }`}
            style={{ width: `${limitUsedPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>Limite livre real</span>
          <span className="font-bold text-[var(--text-emerald)] tabular-nums">
            {formatBRL(availableLimitCents)}
          </span>
        </div>

        {savedForInvoiceCents !== undefined && savedForInvoiceCents > 0 && (
          <div
            data-testid="tripartite-saved-for-invoice-line"
            className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]/60"
          >
            <span>Guardado para fatura</span>
            <span className="font-bold text-[var(--text-primary)] tabular-nums">
              {formatBRL(savedForInvoiceCents)}
            </span>
          </div>
        )}
      </div>
    </BentoCard>
  );
};
