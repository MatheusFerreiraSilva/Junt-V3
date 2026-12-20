import React from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import { DECISION_GROUP_LABELS } from '../../../domain/decisionCatalogData';
import type {
  AllowanceFundingSource,
  CreditCard,
  DecisionCatalogItem,
  ISODate,
} from '../../../types/finance';
import { sanitizeNumber } from '../../../utils/currency';

export interface DecisionCatalogPickerProps {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  filteredCatalog: DecisionCatalogItem[];
  selectedItem?: DecisionCatalogItem;
  onSelectItem: (itemId: string) => void;
  customTitle: string;
  onCustomTitleChange: (value: string) => void;
  rawAmount: string;
  onRawAmountChange: (value: string) => void;
  installments: number;
  onInstallmentsChange: (value: number) => void;
  cashDiscountPercent: number;
  onCashDiscountPercentChange: (value: number) => void;
  fundingSource: AllowanceFundingSource;
  onFundingSourceChange: (value: AllowanceFundingSource) => void;
  selectedCardId: string;
  onSelectedCardIdChange: (value: string) => void;
  creditCards: CreditCard[];
  eventDate: ISODate;
  onEventDateChange: (value: ISODate) => void;
  showCoupleFeatures: boolean;
}

function shortenChipLabel(label: string): string {
  const first = label.split('/')[0]?.trim() ?? label;
  return first.length <= 16 ? first : `${first.slice(0, 14).trim()}…`;
}

export const DecisionCatalogPicker: React.FC<DecisionCatalogPickerProps> = ({
  searchQuery,
  onSearchQueryChange,
  filteredCatalog,
  selectedItem,
  onSelectItem,
  customTitle,
  onCustomTitleChange,
  rawAmount,
  onRawAmountChange,
  installments,
  onInstallmentsChange,
  cashDiscountPercent,
  onCashDiscountPercentChange,
  fundingSource,
  onFundingSourceChange,
  selectedCardId,
  onSelectedCardIdChange,
  creditCards,
  eventDate,
  onEventDateChange,
  showCoupleFeatures,
}) => {
  const forceSingle = Boolean(selectedItem?.forceSinglePayment);

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Buscar item (Celular, Jantar, Notebook, Viagem...)"
            aria-label="Buscar no catálogo de decisão"
            data-testid="decision-catalog-search"
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 max-h-[144px] overflow-y-auto p-0.5">
          {filteredCatalog.map((item) => {
            const active = item.id === selectedItem?.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectItem(item.id)}
                data-testid={`catalog-item-${item.id}`}
                title={item.label}
                className={`min-h-[34px] px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--pop-lime)] border-transparent text-[#141518] font-bold'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {shortenChipLabel(item.label)}
              </button>
            );
          })}
        </div>

        {selectedItem && (
          <p className="text-[11px] text-[var(--text-secondary)]">
            Grupo:{' '}
            <strong className="text-[var(--text-primary)]">
              {DECISION_GROUP_LABELS[selectedItem.group]}
            </strong>{' '}
            · Uso estimado:{' '}
            <strong className="text-[var(--text-primary)] tabular-nums">
              {selectedItem.estimatedLifespanDays} dias
            </strong>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <label className="space-y-1 sm:col-span-2">
          <span className="font-semibold text-[var(--text-secondary)]">
            O que você está pensando em comprar
          </span>
          <input
            type="text"
            value={customTitle}
            onChange={(e) => onCustomTitleChange(e.target.value)}
            data-testid="decision-title-input"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
          />
        </label>

        <label className="space-y-1">
          <span className="font-semibold text-[var(--text-secondary)]">
            Valor (R$)
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={rawAmount}
            onChange={(e) => onRawAmountChange(e.target.value)}
            data-testid="decision-amount-input"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
          />
        </label>

        <label className="space-y-1">
          <span className="font-semibold text-[var(--text-secondary)]">
            Parcelas ({forceSingle ? '1x' : '1x–12x'})
          </span>
          <select
            value={forceSingle ? 1 : installments}
            disabled={forceSingle}
            onChange={(e) =>
              onInstallmentsChange(Math.max(1, Number(e.target.value)))
            }
            data-testid="decision-installments-select"
            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)] disabled:opacity-65"
          >
            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
              <option key={n} value={n}>
                {n}x
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-semibold text-[var(--text-secondary)]">
            Desconto Pix (%)
          </span>
          <input
            type="number"
            min={0}
            max={40}
            value={cashDiscountPercent}
            onChange={(e) =>
              onCashDiscountPercentChange(
                Math.min(40, Math.max(0, sanitizeNumber(e.target.value, 0))),
              )
            }
            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
          />
        </label>
      </div>

      <div
        className={`grid grid-cols-1 gap-3 text-xs ${
          selectedItem?.requiresEventDate ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
        }`}
      >
        <label className="space-y-1">
          <span className="font-semibold text-[var(--text-secondary)]">
            De onde sairia o dinheiro
          </span>
          <select
            value={fundingSource}
            onChange={(e) =>
              onFundingSourceChange(e.target.value as AllowanceFundingSource)
            }
            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
          >
            {showCoupleFeatures && (
              <option value="couple_allowance_pool">
                Mesada do casal
              </option>
            )}
            <option value="partner_a_allowance">
              {showCoupleFeatures ? 'Mesada Parceiro A' : 'Mesada pessoal'}
            </option>
            {showCoupleFeatures && (
              <option value="partner_b_allowance">Mesada Parceiro B</option>
            )}
            <option value="dreams_pot">Pote dos Sonhos</option>
            <option value="general_budget">Orçamento do mês</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-semibold text-[var(--text-secondary)]">
            Cartão pra comparar
          </span>
          <select
            value={selectedCardId}
            onChange={(e) => onSelectedCardIdChange(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
          >
            {creditCards.length === 0 ? (
              <option value="">Sem cartão cadastrado</option>
            ) : (
              creditCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))
            )}
          </select>
        </label>

        {selectedItem?.requiresEventDate && (
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              Data da viagem ou evento
            </span>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => onEventDateChange(e.target.value)}
              data-testid="decision-event-date-input"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-primary)]"
            />
          </label>
        )}
      </div>

      {forceSingle && selectedItem && (
        <div
          data-testid="decision-1x-rule-banner"
          className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 p-3 flex items-center gap-2 text-xs text-[var(--text-primary)]"
        >
          <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-[#F9C846] shrink-0" />
          <span>
            <strong>Dica de paz:</strong> como{' '}
            <strong>{selectedItem.label}</strong> é consumo imediato, o ideal é
            ir em 1x pra não pagar no mês seguinte algo que já acabou.
          </span>
        </div>
      )}
    </div>
  );
};
