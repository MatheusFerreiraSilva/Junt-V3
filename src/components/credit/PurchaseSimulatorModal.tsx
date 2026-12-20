import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { formatMonthKeyShort } from '../../domain/creditMedicalHelpers';
import { simulatePurchaseDecision } from '../../domain/creditDebitEngine';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import type { ViewScope } from '../../types/finance';
import { formatBRL, formatPercent, parseBRLInput, sanitizeNumber } from '../../utils/currency';
import { JuntoMascot } from '../shared/JuntoMascot';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';

export interface PurchaseSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTitle?: string;
  initialAmountCents?: number;
  initialInstallments?: number;
  initialDiscountPercent?: number;
}

export const PurchaseSimulatorModal: React.FC<PurchaseSimulatorModalProps> = ({
  isOpen,
  onClose,
  initialTitle,
  initialAmountCents,
  initialInstallments,
  initialDiscountPercent,
}) => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, referenceDate, selectedCreditCardId } = useFinanceUI();
  const { addInstallmentPurchase, addTransaction } = useFinanceActions();
  const { emitEvent } = useDopamineStage();

  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );

  const defaultCardId =
    selectedCreditCardId !== 'all'
      ? selectedCreditCardId
      : (state.creditCards[0]?.id ?? '');

  const [description, setDescription] = useState(initialTitle ?? 'Geladeira Nova');
  const [rawAmount, setRawAmount] = useState(
    initialAmountCents && initialAmountCents > 0
      ? (initialAmountCents / 100).toFixed(2).replace('.', ',')
      : '4.000,00',
  );
  const [installmentCount, setInstallmentCount] = useState(
    initialInstallments && initialInstallments >= 1 ? initialInstallments : 10,
  );
  const [cashDiscountPercent, setCashDiscountPercent] = useState(
    initialDiscountPercent !== undefined ? initialDiscountPercent : 12,
  );
  const [creditCardId, setCreditCardId] = useState(defaultCardId);
  const [purchaseDate, setPurchaseDate] = useState(referenceDate);
  const [categoryId, setCategoryId] = useState(
    state.categories[0]?.id ?? 'cat_moradia',
  );
  const [scope, setScope] = useState<ViewScope>(
    snapshot.effectiveScope,
  );
  const [showVplBreakdown, setShowVplBreakdown] = useState(
    snapshot.visibilityFlags.isAdvancedTier,
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialTitle !== undefined) setDescription(initialTitle);
    if (initialAmountCents !== undefined && initialAmountCents > 0) {
      setRawAmount((initialAmountCents / 100).toFixed(2).replace('.', ','));
    }
    if (initialInstallments !== undefined && initialInstallments >= 1) {
      setInstallmentCount(initialInstallments);
    }
    if (initialDiscountPercent !== undefined) {
      setCashDiscountPercent(initialDiscountPercent);
    }
  }, [
    isOpen,
    initialAmountCents,
    initialDiscountPercent,
    initialInstallments,
    initialTitle,
  ]);

  const amountCents = useMemo(() => parseBRLInput(rawAmount), [rawAmount]);

  const activeCardId =
    state.creditCards.some((c) => c.id === creditCardId)
      ? creditCardId
      : (state.creditCards[0]?.id ?? '');

  const simulation = useMemo(
    () =>
      simulatePurchaseDecision({
        description: description.trim() || 'Nova compra simulada',
        totalAmountCents: amountCents,
        installmentCount,
        creditCardId: activeCardId,
        cashDiscountPercent,
        purchaseDate,
        targetMonth,
        scope: snapshot.effectiveScope,
        household: state.household,
        creditCards: state.creditCards,
        installments: state.installments,
        monthlyNetIncomeBaseCents: snapshot.credit.monthlyNetIncomeBaseCents,
      }),
    [
      activeCardId,
      amountCents,
      cashDiscountPercent,
      description,
      installmentCount,
      purchaseDate,
      snapshot.credit.monthlyNetIncomeBaseCents,
      snapshot.effectiveScope,
      state.creditCards,
      state.household,
      state.installments,
      targetMonth,
    ],
  );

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

  if (!isOpen) return null;

  const canRegister = amountCents > 0 && Boolean(activeCardId);

  const handleConfirmRegister = () => {
    if (!canRegister) return;
    const cleanDesc = description.trim() || 'Compra no Crédito';

    if (installmentCount <= 1) {
      addTransaction({
        type: 'expense',
        description: cleanDesc,
        amountCents:
          simulation.financiallyBetterOption === 'cash' &&
          cashDiscountPercent > 0
            ? simulation.cashPriceCents
            : amountCents,
        date: purchaseDate,
        categoryId,
        paymentMethod: 'credit',
        creditCardId: activeCardId,
        paidByUid: partnerA?.uid ?? 'u_owner',
        scope: snapshot.visibilityFlags.showCoupleFeatures ? scope : 'partnerA',
        isSettled: false,
        triageStatus: 'verified',
      });
    } else {
      // Lei Inviolável #5: 1 único registro mestre InstallmentPurchase
      addInstallmentPurchase({
        description: cleanDesc,
        totalAmountCents: amountCents,
        installmentCount,
        purchaseDate,
        creditCardId: activeCardId,
        categoryId,
        paidByUid: partnerA?.uid ?? 'u_owner',
        scope: snapshot.visibilityFlags.showCoupleFeatures ? scope : 'partnerA',
      });
    }

    emitEvent('QUICK_LOG_ADDED', {
      amountCents,
      label: cleanDesc,
      referenceDate,
    });
    onClose();
  };

  const verdictBadge =
    simulation.verdict === 'blocked'
      ? {
          label: `Bloqueada pelo Teto${simulation.bottleneckMonth ? ` (${formatMonthKeyShort(simulation.bottleneckMonth)})` : ''}`,
          classes:
            'bg-[var(--pop-coral)]/15 border-[var(--pop-coral)]/45 text-[var(--text-coral)]',
        }
      : simulation.verdict === 'warning'
        ? {
            label: `Atenção no Teto${simulation.bottleneckMonth ? ` (${formatMonthKeyShort(simulation.bottleneckMonth)})` : ''}`,
            classes:
              'bg-[var(--pop-marigold)]/15 border-[var(--pop-marigold)]/45 text-[var(--text-marigold)]',
          }
        : {
            label: 'Aprovada no Teto 12m',
            classes:
              'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/45 text-[var(--text-emerald)]',
          };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-simulator-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--pop-pink)]">
              <Sparkles className="w-4 h-4" />
              <span>Simulador Inteligente</span>
            </div>
            <h2
              id="purchase-simulator-title"
              className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
            >
              À Vista com Desconto vs. Parcelado (VPL)
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar simulador de compra"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Entradas do Simulador */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2 space-y-1">
            <label
              htmlFor="sim-description"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              Descrição da compra
            </label>
            <input
              id="sim-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Geladeira Nova, Pós-graduação..."
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="sim-amount"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              Valor Total (R$)
            </label>
            <input
              id="sim-amount"
              type="text"
              inputMode="decimal"
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold text-[var(--text-primary)] tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="sim-installments"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Parcelas (1x–24x)
              </label>
              <select
                id="sim-installments"
                value={installmentCount}
                onChange={(e) =>
                  setInstallmentCount(
                    Math.max(1, Math.min(24, Number(e.target.value) || 1)),
                  )
                }
                className="w-full h-11 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] tabular-nums"
              >
                {Array.from({ length: 24 }, (_, idx) => idx + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}x {n === 1 ? '(À vista)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="sim-discount"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Desc. à vista (%)
              </label>
              <input
                id="sim-discount"
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={cashDiscountPercent}
                onChange={(e) =>
                  setCashDiscountPercent(
                    Math.max(
                      0,
                      Math.min(60, sanitizeNumber(e.target.value, 0)),
                    ),
                  )
                }
                className="w-full h-11 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold text-[var(--text-primary)] tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="sim-card"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cartão de Crédito
            </label>
            <select
              id="sim-card"
              value={activeCardId}
              onChange={(e) => setCreditCardId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            >
              {state.creditCards.length === 0 ? (
                <option value="">Nenhum cartão cadastrado</option>
              ) : (
                state.creditCards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.name} (Fecha {card.closingDay})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="sim-date"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Data da compra
              </label>
              <input
                id="sim-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="sim-category"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                Categoria
              </label>
              <select
                id="sim-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              >
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {snapshot.visibilityFlags.showCoupleFeatures && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Divisão do parcelamento
            </span>
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
              {(
                [
                  { id: 'couple', label: 'Casal' },
                  { id: 'partnerA', label: partnerA?.name ?? 'Parceiro A' },
                  ...(partnerB
                    ? [{ id: 'partnerB' as const, label: partnerB.name }]
                    : []),
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  aria-pressed={scope === opt.id}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-bold cursor-pointer ${
                    scope === opt.id
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Resultado em Tempo Real */}
        <div className="bento-subcard p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${verdictBadge.classes}`}
            >
              {simulation.verdict === 'approved' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>{verdictBadge.label}</span>
            </span>

            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              1ª fatura: {formatMonthKeyShort(simulation.firstInstallmentMonth)} ·{' '}
              {formatBRL(simulation.monthlyInstallmentCents)}/mês
            </span>
          </div>

          <JuntoMascot
            mood={simulation.mascotMood}
            size="sm"
            headline={simulation.humanHeadline}
            message={simulation.humanExplanation}
          />

          {/* Card Comparativo VPL (visível em Advanced ou expansível em Essential) */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
            {!snapshot.visibilityFlags.isAdvancedTier && (
              <button
                type="button"
                onClick={() => setShowVplBreakdown((v) => !v)}
                aria-expanded={showVplBreakdown}
                className="w-full flex items-center justify-between text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <span>Ver comparativo financeiro VPL (CDI líquido vs. Desconto)</span>
                {showVplBreakdown ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}

            {(snapshot.visibilityFlags.isAdvancedTier || showVplBreakdown) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div
                  className={`rounded-xl border p-3 space-y-0.5 ${
                    simulation.financiallyBetterOption === 'cash'
                      ? 'border-[var(--pop-emerald)]/50 bg-[var(--pop-emerald)]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    À Vista ({formatPercent(cashDiscountPercent, 1)} desc.)
                  </span>
                  <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {formatBRL(simulation.cashPriceCents)}
                  </p>
                  <span className="text-[11px] font-semibold text-[var(--text-emerald)]">
                    {simulation.financiallyBetterOption === 'cash'
                      ? 'Melhor opção matemática'
                      : 'Desembolso imediato'}
                  </span>
                </div>

                <div
                  className={`rounded-xl border p-3 space-y-0.5 ${
                    simulation.financiallyBetterOption === 'installments'
                      ? 'border-[var(--pop-emerald)]/50 bg-[var(--pop-emerald)]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    VPL Parcelado ({installmentCount}x)
                  </span>
                  <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {formatBRL(simulation.npvInstallmentsCents)}
                  </p>
                  <span className="text-[11px] font-semibold text-[var(--pop-cobalt)]">
                    {simulation.financiallyBetterOption === 'installments'
                      ? 'Melhor mantendo no Escudo'
                      : 'Descontado pela taxa livre'}
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-0.5">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Ganho Financeiro Real
                  </span>
                  <p className="text-sm sm:text-base font-bold text-[var(--text-emerald)] tabular-nums">
                    {formatBRL(simulation.realGainCents)}
                  </p>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Pico teto 12m:{' '}
                    {formatPercent(simulation.maxProjectedCommitmentPercent, 1)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Ações do Modal */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            Fechar
          </button>

          <button
            type="button"
            disabled={!canRegister}
            onClick={handleConfirmRegister}
            className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold hover:brightness-95 disabled:opacity-45 cursor-pointer"
          >
            {installmentCount <= 1
              ? 'Confirmar Compra à Vista no Crédito'
              : 'Confirmar e Registrar Parcelamento'}
          </button>
        </div>
      </div>
    </div>
  );
};
