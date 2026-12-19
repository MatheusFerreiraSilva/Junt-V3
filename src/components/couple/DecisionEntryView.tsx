import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  Clock,
  CreditCard,
  Hourglass,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DECISION_GROUP_LABELS,
  DECISION_QUICK_CATALOG,
  searchDecisionCatalog,
} from '../../domain/decisionCatalogData';
import { simulateDecisionPurchase } from '../../domain/decisionEngine';
import type {
  AllowanceFundingSource,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  SubModuleId,
  SuperTabId,
  ViewScope,
  WishQuarantineItem,
} from '../../types/finance';
import { formatBRL, parseBRLInput, sanitizeNumber } from '../../utils/currency';
import { PurchaseSimulatorModal } from '../credit/PurchaseSimulatorModal';
import { BentoCard } from '../shared/BentoCard';

export interface DecisionEntryViewProps {
  state: DomainSnapshotInput;
  targetMonth: MonthKey;
  referenceDate: ISODate;
  effectiveScope: ViewScope;
  showCoupleFeatures: boolean;
  onCommitDecisionPurchase: (params: {
    title: string;
    amountCents: number;
    installments: number;
    fundingSource: AllowanceFundingSource;
    cardId?: string;
    accountId?: string;
    categoryId?: string;
    purchaseDate?: ISODate;
    scope?: ViewScope;
  }) => void;
  onAddWishToQuarantine: (params: {
    title: string;
    amountCents: number;
    fundingSource: AllowanceFundingSource;
    desiredInstallments: number;
    catalogItemId?: string;
    reasonNote?: string;
    createdAtISO?: string;
  }) => WishQuarantineItem;
  onUpdateWishQuarantineStatus: (
    wishId: string,
    status: WishQuarantineItem['status'],
  ) => void;
  onRemoveWishFromQuarantine: (wishId: string) => void;
  onNavigateSubModule: (superTab: SuperTabId, subModule: SubModuleId) => void;
}

const QUARANTINE_STATUS_BADGE: Record<
  WishQuarantineItem['status'],
  { label: string; className: string }
> = {
  cooling_off: {
    label: 'Em Quarentena 48h',
    className:
      'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#B45309] dark:text-[#F9C846]',
  },
  ready_to_decide: {
    label: 'Liberado p/ Decidir',
    className:
      'bg-[#4B6BFB]/15 border-[#4B6BFB]/35 text-[#2D4AE0] dark:text-[#7C95FF]',
  },
  approved: {
    label: 'Aprovado',
    className:
      'bg-[#10B981]/15 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]',
  },
  discarded: {
    label: 'Descartado com Consciência',
    className:
      'bg-slate-500/15 border-slate-400/35 text-[var(--text-secondary)]',
  },
};

export const DecisionEntryView: React.FC<DecisionEntryViewProps> = ({
  state,
  targetMonth,
  referenceDate,
  effectiveScope,
  showCoupleFeatures,
  onCommitDecisionPurchase,
  onAddWishToQuarantine,
  onUpdateWishQuarantineStatus,
  onRemoveWishFromQuarantine,
  onNavigateSubModule,
}) => {
  const initialCatalogItem =
    DECISION_QUICK_CATALOG.find((i) => i.label.toLowerCase().includes('fone')) ??
    DECISION_QUICK_CATALOG[12] ??
    DECISION_QUICK_CATALOG[0];

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string>(
    initialCatalogItem?.id ?? 'cat_smartphone',
  );
  const [customTitle, setCustomTitle] = useState(
    initialCatalogItem?.label ?? 'Fone / Smartwatch',
  );
  const [rawAmount, setRawAmount] = useState('1.800,00');
  const [installments, setInstallments] = useState<number>(6);
  const [cashDiscountPercent, setCashDiscountPercent] = useState<number>(8);
  const [fundingSource, setFundingSource] = useState<AllowanceFundingSource>(
    showCoupleFeatures ? 'couple_allowance_pool' : 'partner_a_allowance',
  );
  const [selectedCardId, setSelectedCardId] = useState<string>(
    state.creditCards[0]?.id ?? '',
  );

  // Form rápido de desejo direto na Quarentena 48h
  const [quickWishTitle, setQuickWishTitle] = useState('');
  const [quickWishAmountRaw, setQuickWishAmountRaw] = useState('');
  const [quickWishNote, setQuickWishNote] = useState('');

  const [isAdvancedSimOpen, setIsAdvancedSimOpen] = useState(false);

  const filteredCatalog = useMemo(
    () => searchDecisionCatalog(searchQuery),
    [searchQuery],
  );

  const selectedCatalogItem = useMemo(
    () => DECISION_QUICK_CATALOG.find((i) => i.id === selectedItemId),
    [selectedItemId],
  );

  const amountCents = Math.max(0, parseBRLInput(rawAmount));

  const simulation = useMemo(
    () =>
      simulateDecisionPurchase({
        title: customTitle.trim() || selectedCatalogItem?.label || 'Compra',
        amountCents,
        desiredInstallments: installments,
        cashDiscountPercent,
        fundingSource,
        cardId: selectedCardId || undefined,
        catalogItemId: selectedCatalogItem?.id,
        state,
        referenceDate,
        targetMonth,
        scope: effectiveScope,
      }),
    [
      customTitle,
      selectedCatalogItem,
      amountCents,
      installments,
      cashDiscountPercent,
      fundingSource,
      selectedCardId,
      state,
      referenceDate,
      targetMonth,
      effectiveScope,
    ],
  );

  const handleSelectCatalogItem = (itemId: string) => {
    setSelectedItemId(itemId);
    const item = DECISION_QUICK_CATALOG.find((i) => i.id === itemId);
    if (!item) return;
    setCustomTitle(item.label);
    if (item.forceSinglePayment) {
      setInstallments(1);
    } else if (installments > item.recommendedMaxInstallments) {
      setInstallments(item.recommendedMaxInstallments);
    }
  };

  const handleCommitNow = () => {
    if (amountCents <= 0) return;
    onCommitDecisionPurchase({
      title: customTitle.trim() || selectedCatalogItem?.label || 'Nova Compra',
      amountCents,
      installments: selectedCatalogItem?.forceSinglePayment ? 1 : installments,
      fundingSource,
      cardId: selectedCardId || undefined,
      categoryId: selectedCatalogItem?.defaultCategoryId,
      purchaseDate: referenceDate,
      scope: effectiveScope,
    });
  };

  const handleSendToQuarantine = () => {
    if (amountCents <= 0) return;
    onAddWishToQuarantine({
      title:
        customTitle.trim() ||
        selectedCatalogItem?.label ||
        'Desejo em Quarentena',
      amountCents,
      fundingSource,
      desiredInstallments: installments,
      catalogItemId: selectedCatalogItem?.id,
      reasonNote: `Custo por dia avaliado: ${formatBRL(simulation.costPerDayCents)}/dia`,
    });
  };

  const handleAddQuickWish = (e: React.FormEvent) => {
    e.preventDefault();
    const wishCents = parseBRLInput(quickWishAmountRaw);
    if (!quickWishTitle.trim() || wishCents <= 0) return;
    onAddWishToQuarantine({
      title: quickWishTitle.trim(),
      amountCents: wishCents,
      fundingSource,
      desiredInstallments: 1,
      reasonNote: quickWishNote.trim() || undefined,
    });
    setQuickWishTitle('');
    setQuickWishAmountRaw('');
    setQuickWishNote('');
  };

  const quarantineItems = useMemo(
    () =>
      [...(state.wishQuarantine ?? [])].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    [state.wishQuarantine],
  );

  const vplAnalysis = simulation.arena.buyToday.vplAnalysis;

  return (
    <div data-testid="couple-decision-view" className="space-y-5">
      {/* BLOCO 1: CATÁLOGO RÁPIDO (20 ITENS EM 5 GRUPOS) + CUSTO POR DIA + ARENA 3 CAMINHOS */}
      <BentoCard
        title="Decidir Compra · Catálogo Rápido & Vida Útil"
        subtitle="Compare Custo por Dia, prazo máximo saudável e a Arena de 3 Caminhos antes de passar o cartão"
      >
        <div className="space-y-5">
          {/* Busca no Catálogo */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nos 20 itens (ex.: Celular, Jantar, Viagem, Geladeira...)"
                aria-label="Buscar no catálogo de decisão"
                data-testid="decision-catalog-search"
                className="w-full min-h-[40px] pl-10 pr-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-[150px] overflow-y-auto p-1">
              {filteredCatalog.map((item) => {
                const active = item.id === selectedItemId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectCatalogItem(item.id)}
                    data-testid={`catalog-item-${item.id}`}
                    className={`min-h-[34px] px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--pop-lime)] border-transparent text-[#141518] font-bold'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {selectedCatalogItem && (
              <p className="text-[11px] text-[var(--text-secondary)]">
                Grupo:{' '}
                <strong className="text-[var(--text-primary)]">
                  {DECISION_GROUP_LABELS[selectedCatalogItem.group]}
                </strong>{' '}
                · Vida útil estimada:{' '}
                <strong className="text-[var(--text-primary)]">
                  {selectedCatalogItem.estimatedLifespanDays} dias
                </strong>
              </p>
            )}
          </div>

          {/* Parâmetros da Compra */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-[var(--text-secondary)]">
                O que deseja comprar
              </span>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                data-testid="decision-title-input"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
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
                onChange={(e) => setRawAmount(e.target.value)}
                data-testid="decision-amount-input"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                Parcelas ({selectedCatalogItem?.forceSinglePayment ? '1x fixo' : '1x–12x'})
              </span>
              <select
                value={
                  selectedCatalogItem?.forceSinglePayment ? 1 : installments
                }
                disabled={Boolean(selectedCatalogItem?.forceSinglePayment)}
                onChange={(e) =>
                  setInstallments(Math.max(1, Number(e.target.value)))
                }
                data-testid="decision-installments-select"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)] disabled:opacity-65"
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
                Desconto à vista (%)
              </span>
              <input
                type="number"
                min={0}
                max={40}
                value={cashDiscountPercent}
                onChange={(e) =>
                  setCashDiscountPercent(sanitizeNumber(e.target.value, 0))
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                Fonte de pagamento (carimbo na mesada)
              </span>
              <select
                value={fundingSource}
                onChange={(e) =>
                  setFundingSource(e.target.value as AllowanceFundingSource)
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                {showCoupleFeatures && (
                  <option value="couple_allowance_pool">
                    Mesada do Casal (Pool)
                  </option>
                )}
                <option value="partner_a_allowance">
                  {showCoupleFeatures ? 'Mesada Parceiro A' : 'Mesada Pessoal'}
                </option>
                {showCoupleFeatures && (
                  <option value="partner_b_allowance">Mesada Parceiro B</option>
                )}
                <option value="dreams_pot">Pote 2 · Sonhos</option>
                <option value="general_budget">Orçamento Geral do Mês</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                Cartão avaliado
              </span>
              <select
                value={selectedCardId}
                onChange={(e) => setSelectedCardId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                {state.creditCards.length === 0 ? (
                  <option value="">Sem cartão cadastrado</option>
                ) : (
                  state.creditCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          {selectedCatalogItem?.forceSinglePayment && (
            <div
              data-testid="decision-1x-rule-banner"
              className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 p-3 flex items-center gap-2 text-xs text-[var(--text-primary)]"
            >
              <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-[#F9C846] shrink-0" />
              <span>
                <strong>Regra 1x Obrigatório:</strong> itens de consumo
                imediato ({selectedCatalogItem.label}) devem ser pagos em 1x para
                não carregar dívida após o consumo acabar.
              </span>
            </div>
          )}

          {simulation.durationWarningMessage && (
            <div className="rounded-xl border border-[#F15B4C]/40 bg-[#F15B4C]/10 p-3 flex items-center gap-2 text-xs text-[var(--text-primary)]">
              <AlertTriangle className="w-4 h-4 text-[#F15B4C] shrink-0" />
              <span>{simulation.durationWarningMessage}</span>
            </div>
          )}

          {/* Arena Comparativa de 3 Caminhos */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bento-subcard p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Custo por Dia
              </span>
              <p
                data-testid="decision-cost-per-day"
                className="text-xl font-extrabold tabular-nums text-[var(--text-primary)]"
              >
                {formatBRL(simulation.costPerDayCents)}/dia
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Diluído em {simulation.estimatedLifespanDays} dias de uso
              </p>
            </div>

            <div className="bento-subcard p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--pop-cobalt)]">
                Caixinha Turbo (À Vista)
              </span>
              <p className="text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {simulation.arena.caixinhaTurbo.monthsToAccumulate} meses
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Economia total estimada:{' '}
                <strong className="text-[var(--text-emerald)]">
                  {formatBRL(
                    simulation.arena.caixinhaTurbo
                      .totalAdvantageVsInstallmentsCents,
                  )}
                </strong>
              </p>
            </div>

            <div className="bento-subcard p-4 space-y-1 border-[var(--pop-lime)]/40">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-emerald)]">
                Veredicto da Arena
              </span>
              <p className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                {simulation.recommendationHeadline}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSendToQuarantine}
              disabled={amountCents <= 0}
              data-testid="decision-send-quarantine-btn"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-2 hover:brightness-95 disabled:opacity-45 cursor-pointer"
            >
              <Hourglass className="w-4 h-4" />
              <span>Enviar para Quarentena 48h</span>
            </button>

            <button
              type="button"
              onClick={handleCommitNow}
              disabled={amountCents <= 0}
              data-testid="decision-commit-purchase-btn"
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                Registrar compra (
                {selectedCatalogItem?.forceSinglePayment ? 1 : installments}x)
              </span>
            </button>
          </div>
        </div>
      </BentoCard>

      {/* BLOCO 2: QUARENTENA ANTI-IMPULSO 48H */}
      <BentoCard
        title="Quarentena Anti-Impulso 48h"
        subtitle="Estacione desejos por 48 horas antes de decidir se realmente fazem sentido no mês"
        rightAction={
          <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]">
            {quarantineItems.length}{' '}
            {quarantineItems.length === 1 ? 'desejo' : 'desejos'}
          </span>
        }
      >
        <div className="space-y-4">
          <form
            onSubmit={handleAddQuickWish}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
          >
            <input
              type="text"
              required
              value={quickWishTitle}
              onChange={(e) => setQuickWishTitle(e.target.value)}
              placeholder="Adicionar desejo à espera (ex.: Tênis Corrida)"
              data-testid="quarantine-quick-title"
              className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            />
            <input
              type="text"
              required
              inputMode="decimal"
              value={quickWishAmountRaw}
              onChange={(e) => setQuickWishAmountRaw(e.target.value)}
              placeholder="Valor R$ (ex.: 690,00)"
              data-testid="quarantine-quick-amount"
              className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
            <button
              type="submit"
              data-testid="quarantine-quick-submit"
              className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Guardar 48h</span>
            </button>
          </form>

          {quarantineItems.length === 0 ? (
            <div className="bento-subcard p-5 text-center space-y-1.5">
              <Clock className="w-6 h-6 mx-auto text-[var(--text-secondary)]" />
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Sua fila de quarentena 48h está vazia
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Da próxima vez que surgir um desejo por impulso, estacione-o
                aqui por 48h antes de comprar.
              </p>
            </div>
          ) : (
            <ul
              data-testid="quarantine-items-list"
              className="space-y-2.5"
            >
              {quarantineItems.map((wish) => {
                const badge = QUARANTINE_STATUS_BADGE[wish.status];
                const unlockDateLabel = new Date(
                  wish.unlockAtISO,
                ).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <li
                    key={wish.id}
                    data-testid={`quarantine-item-${wish.id}`}
                    className="bento-subcard p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          Desbloqueio: {unlockDateLabel}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {wish.title} ·{' '}
                        <span className="tabular-nums">
                          {formatBRL(wish.amountCents)}
                        </span>{' '}
                        ({wish.desiredInstallments}x)
                      </p>
                      {wish.reasonNote && (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {wish.reasonNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {wish.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateWishQuarantineStatus(wish.id, 'approved')
                          }
                          aria-label={`Aprovar ${wish.title}`}
                          className="min-h-[34px] px-3 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[#047857] dark:text-[#34D399] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Aprovar</span>
                        </button>
                      )}
                      {wish.status !== 'discarded' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateWishQuarantineStatus(wish.id, 'discarded')
                          }
                          aria-label={`Descartar ${wish.title}`}
                          className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Desistir</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveWishFromQuarantine(wish.id)}
                        aria-label={`Remover ${wish.title} da quarentena`}
                        className="min-h-[34px] min-w-[34px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--pop-coral)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </BentoCard>

      {/* BLOCO 3: SIMULADOR AVANÇADO VPL & TETO */}
      <BentoCard
        title="Simulador Avançado VPL & Teto de Cartões"
        subtitle="Compare à vista com desconto vs. parcelamento investindo a diferença com base no Escudo"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[var(--pop-violet)]" />
              <span>
                Break-even PIX calculado para esta compra:{' '}
                <strong className="tabular-nums">
                  {vplAnalysis.minimumCashDiscountPercentToBeatInstallments
                    .toFixed(2)
                    .replace('.', ',')}
                  % de desconto mínimo
                </strong>
              </span>
            </p>
            <p className="text-xs">
              Folga do cartão selecionado:{' '}
              {vplAnalysis.hasSufficientCardLimit
                ? `Limite disponível suficiente (${vplAnalysis.daysOfFloatIfBoughtToday} dias de fôlego até vencer).`
                : `Faltam ${formatBRL(vplAnalysis.cardLimitShortfallCents)} no limite atual do cartão.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAdvancedSimOpen(true)}
              data-testid="open-vpl-simulator-btn"
              className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              <span>Abrir Simulador Completo VPL</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSubModule('operations', 'credit')}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-4 h-4 text-[#F59E0B]" />
              <span>Ver Cartões &amp; Teto</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </BentoCard>

      <PurchaseSimulatorModal
        isOpen={isAdvancedSimOpen}
        onClose={() => setIsAdvancedSimOpen(false)}
      />
    </div>
  );
};
