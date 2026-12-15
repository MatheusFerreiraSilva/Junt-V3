import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Sparkles, X } from 'lucide-react';
import {
  suggestBudgetRebalance,
  validateBudgetRebalance,
} from '../../domain/rebalanceBudgetEngine';
import type { CategoryBudgetStatus, Cents } from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';

export interface QuickRebalanceModalProps {
  isOpen: boolean;
  targetCategory: CategoryBudgetStatus | null;
  statuses: CategoryBudgetStatus[];
  availableFreeReserveCents: Cents;
  onClose: () => void;
  onApplyRebalance: (params: {
    fromCategoryId: string | 'free_reserve';
    toCategoryId: string;
    amountCents: Cents;
    reason?: string;
  }) => { valid: boolean; reason?: string };
}

export const QuickRebalanceModal: React.FC<QuickRebalanceModalProps> = ({
  isOpen,
  targetCategory,
  statuses,
  availableFreeReserveCents,
  onClose,
  onApplyRebalance,
}) => {
  const suggestion = useMemo(() => {
    if (!targetCategory) return null;
    return suggestBudgetRebalance({
      deficitCategoryId: targetCategory.categoryId,
      statuses,
    });
  }, [statuses, targetCategory]);

  const donorCandidates = useMemo(() => {
    if (!targetCategory) return [];
    return statuses.filter(
      (s) =>
        s.categoryId !== targetCategory.categoryId && s.remainingCents > 0,
    );
  }, [statuses, targetCategory]);

  const [fromCategoryId, setFromCategoryId] = useState<string | 'free_reserve'>(
    'free_reserve',
  );
  const [amountInput, setAmountInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !targetCategory) return;

    if (suggestion) {
      setFromCategoryId(suggestion.recommendedDonorCategoryId);
      setAmountInput(
        formatBRL(suggestion.suggestedAmountCents, { showSymbol: false }),
      );
    } else if (donorCandidates.length > 0) {
      const topDonor = donorCandidates[0];
      setFromCategoryId(topDonor.categoryId);
      const defaultCents =
        targetCategory.overrunCents > 0
          ? Math.min(targetCategory.overrunCents, topDonor.remainingCents)
          : Math.min(10000, topDonor.remainingCents);
      setAmountInput(formatBRL(defaultCents, { showSymbol: false }));
    } else {
      setFromCategoryId('free_reserve');
      const fallbackCents =
        targetCategory.overrunCents > 0
          ? Math.min(targetCategory.overrunCents, availableFreeReserveCents)
          : Math.min(10000, availableFreeReserveCents);
      setAmountInput(
        fallbackCents > 0
          ? formatBRL(fallbackCents, { showSymbol: false })
          : '',
      );
    }
    setReasonInput('');
    setSubmitError(null);
  }, [
    availableFreeReserveCents,
    donorCandidates,
    isOpen,
    suggestion,
    targetCategory,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () => window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [isOpen, onClose]);

  if (!isOpen || !targetCategory) return null;

  const parsedAmountCents = parseBRLInput(amountInput);
  const validation = validateBudgetRebalance({
    fromCategoryId,
    toCategoryId: targetCategory.categoryId,
    amountCents: parsedAmountCents,
    statuses,
    availableFreeReserveCents,
  });

  const handleApplySuggestion = () => {
    if (!suggestion) return;
    const result = onApplyRebalance({
      fromCategoryId: suggestion.recommendedDonorCategoryId,
      toCategoryId: targetCategory.categoryId,
      amountCents: suggestion.suggestedAmountCents,
      reason: `Cobertura automática da folga de ${suggestion.donorCategoryName}`,
    });
    if (result.valid) {
      onClose();
    } else {
      setSubmitError(result.reason ?? 'Não foi possível aplicar a sugestão.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setSubmitError(validation.reason ?? 'Verifique os valores informados.');
      return;
    }

    const result = onApplyRebalance({
      fromCategoryId,
      toCategoryId: targetCategory.categoryId,
      amountCents: parsedAmountCents,
      reason: reasonInput.trim() || undefined,
    });
    if (result.valid) {
      onClose();
    } else {
      setSubmitError(result.reason ?? 'Não foi possível remanejar.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-rebalance-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <form
        onSubmit={handleManualSubmit}
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl"
      >
        {/* Header fixo */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[var(--pop-lime)] text-[#141518] flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="quick-rebalance-title"
                className="font-editorial text-base sm:text-lg font-bold text-[var(--text-primary)] truncate"
              >
                Remanejar para {targetCategory.categoryName}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                Teto efetivo atual:{' '}
                {formatBRL(targetCategory.effectiveLimitCents)} · Gasto:{' '}
                {formatBRL(targetCategory.spentCents)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar remanejamento"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Sugestão Inteligente em 1 Clique */}
          {suggestion && (
            <div className="rounded-2xl border border-[var(--pop-lime)]/45 bg-[var(--pop-lime)]/10 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-sm">
                  <p className="font-bold text-[var(--text-primary)]">
                    Sugestão Inteligente em 1 Clique
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    Transferir{' '}
                    <strong className="text-[var(--text-primary)] tabular-nums">
                      {formatBRL(suggestion.suggestedAmountCents)}
                    </strong>{' '}
                    da folga de{' '}
                    <strong className="text-[var(--text-primary)]">
                      {suggestion.donorCategoryName}
                    </strong>{' '}
                    para{' '}
                    <strong className="text-[var(--text-primary)]">
                      {suggestion.deficitCategoryName}
                    </strong>
                    ?
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplySuggestion}
                className="w-full min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold hover:brightness-95 transition-all cursor-pointer"
              >
                Aplicar Sugestão Agora
              </button>
            </div>
          )}

          {/* Modo Manual */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Ou configure manualmente a origem do reforço:
            </p>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Categoria ou reserva de origem
              </span>
              <select
                value={fromCategoryId}
                onChange={(e) => setFromCategoryId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)] tabular-nums"
              >
                {donorCandidates.map((donor) => (
                  <option key={donor.categoryId} value={donor.categoryId}>
                    {donor.categoryName} (Folga:{' '}
                    {formatBRL(donor.remainingCents)})
                  </option>
                ))}
                <option value="free_reserve">
                  Reserva Livre do Mês (Disponível:{' '}
                  {formatBRL(availableFreeReserveCents)})
                </option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Valor a transferir (R$)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setSubmitError(null);
                }}
                placeholder="Ex: 150,00"
                className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3.5 text-sm font-bold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Motivo opcional (fica salvo na proveniência)
              </span>
              <input
                type="text"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="Ex: Compras da semana / Ajuste do mês"
                className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </label>

            {(!validation.valid || submitError) && (
              <p
                role="alert"
                className="rounded-xl border border-[var(--pop-coral)]/40 bg-[var(--pop-coral)]/10 px-3 py-2 text-xs font-medium text-[var(--text-coral)]"
              >
                {submitError ?? validation.reason}
              </p>
            )}
          </div>
        </div>

        {/* Footer fixo */}
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!validation.valid}
            className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed hover:brightness-95 transition-all cursor-pointer"
          >
            Confirmar Remanejamento
          </button>
        </div>
      </form>
    </div>
  );
};
