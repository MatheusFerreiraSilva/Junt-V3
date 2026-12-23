import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Landmark,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { getLedgerAllowanceUiModel } from '../../domain/allowanceViewHelpers';
import { FAMILY_POOL_COPY } from '../../domain/familyPoolHelpers';
import {
  filterLedgerEntries,
  groupLedgerEntriesByDate,
  type LedgerTypeFilter,
} from '../../domain/flowLedgerHelpers';
import { isEligibleRealExpenseTransaction } from '../../domain/spendingTruthEngine';
import type { ISODate, PaymentMethod } from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  debit: 'Débito',
  credit: 'Crédito',
  cash: 'Dinheiro',
  transfer: 'Transferência',
  boleto: 'Boleto',
};

const TYPE_FILTER_OPTIONS: Array<{ value: LedgerTypeFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'inflow', label: 'Entradas' },
  { value: 'outflow', label: 'Saídas' },
  { value: 'installments', label: 'Parcelas' },
  { value: 'neutral', label: 'Transferências/Potes' },
];

function formatDatePtBr(isoDate: ISODate): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const UnifiedLedgerList: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, openOmni } = useFinanceUI();
  const { resolveTransactionTriage, deleteTransaction, setTransactionOutlier, assignTransactionAllowancePartner } = useFinanceActions();

  const {
    ledgerEntries,
    pendingTriageCount,
    possibleDuplicateCount,
  } = snapshot.flowHub;

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<LedgerTypeFilter>('all');
  const [onlyPendingTriage, setOnlyPendingTriage] = useState(false);
  const [expandedSplitIds, setExpandedSplitIds] = useState<
    Record<string, boolean>
  >({});

  const totalTriageCount = pendingTriageCount + possibleDuplicateCount;

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of state.categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [state.categories]);

  const cardNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const card of state.creditCards) {
      map.set(card.id, card.name);
    }
    return map;
  }, [state.creditCards]);

  const txMap = useMemo(() => {
    const map = new Map<string, (typeof state.transactions)[number]>();
    for (const tx of state.transactions) {
      map.set(tx.id, tx);
    }
    return map;
  }, [state.transactions]);

  const accountNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of state.accounts) {
      map.set(acc.id, acc.name);
    }
    return map;
  }, [state.accounts]);

  const triageItems = useMemo(
    () =>
      ledgerEntries.filter(
        (e) => e.sourceKind === 'transaction' && e.triageStatus !== 'verified',
      ),
    [ledgerEntries],
  );

  const filteredEntries = useMemo(
    () =>
      filterLedgerEntries(ledgerEntries, {
        searchQuery,
        categoryId,
        typeFilter,
        onlyPendingTriage,
      }),
    [categoryId, ledgerEntries, onlyPendingTriage, searchQuery, typeFilter],
  );

  const dailyGroups = useMemo(
    () => groupLedgerEntriesByDate(filteredEntries),
    [filteredEntries],
  );

  const toggleSplitDetails = (entryId: string) => {
    setExpandedSplitIds((prev) => ({
      ...prev,
      [entryId]: !prev[entryId],
    }));
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryId('all');
    setTypeFilter('all');
    setOnlyPendingTriage(false);
  };

  return (
    <div className="space-y-5">
      {/* Banner de Triagem Inteligente */}
      {totalTriageCount > 0 && (
        <BentoCard className="border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[var(--text-marigold)] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Triagem Inteligente:{' '}
                  <span className="tabular-nums">{totalTriageCount}</span>{' '}
                  item(ns) aguardando revisão
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Confirme lançamentos legítimos ou descarte possíveis
                  duplicidades em 1 clique.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOnlyPendingTriage((prev) => !prev)}
              aria-pressed={onlyPendingTriage}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold cursor-pointer whitespace-nowrap ${
                onlyPendingTriage
                  ? 'bg-[var(--pop-lime)] text-[#141518]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              {onlyPendingTriage ? 'Mostrando Triagem' : 'Filtrar Pendentes'}
            </button>
          </div>

          <ul className="space-y-2">
            {triageItems.map((item) => (
              <li
                key={`triage_${item.id}`}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                    {item.description}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {formatDatePtBr(item.date)} ·{' '}
                    {formatBRL(item.effectiveAmountCents)} ·{' '}
                    {item.triageStatus === 'possible_duplicate'
                      ? 'Possível duplicidade'
                      : 'Triagem pendente'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => resolveTransactionTriage(item.id, 'verify')}
                    className="min-h-[34px] px-3 rounded-full bg-[var(--pop-emerald)]/15 text-[var(--text-emerald)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirmar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      resolveTransactionTriage(item.id, 'discard_duplicate')
                    }
                    className="min-h-[34px] px-3 rounded-full bg-[var(--pop-coral)]/15 text-[var(--text-coral)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Descartar duplicidade</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </BentoCard>
      )}

      {/* Barra de Filtros Rápidos */}
      <BentoCard className="space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-6 relative block">
            <span className="sr-only">Buscar lançamento por descrição</span>
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no extrato (ex: mercado, uber, salário)..."
              className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
            />
          </label>

          <label className="md:col-span-3 block">
            <span className="sr-only">Filtrar por categoria</span>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="all">Todas as categorias</option>
              {state.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-3 flex items-center justify-end">
            <button
              type="button"
              onClick={() => openOmni('expense')}
              className="w-full md:w-auto min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Novo Lançamento</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {TYPE_FILTER_OPTIONS.map((opt) => {
              const active = typeFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTypeFilter(opt.value)}
                  aria-pressed={active}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {totalTriageCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyPendingTriage((prev) => !prev)}
              aria-pressed={onlyPendingTriage}
              className={`min-h-[34px] px-3 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                onlyPendingTriage
                  ? 'bg-[var(--pop-marigold)]/20 border-[var(--pop-marigold)] text-[var(--text-marigold)]'
                  : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              Apenas pendentes de revisão ({totalTriageCount})
            </button>
          )}
        </div>
      </BentoCard>

      {/* Lista Agrupada por Dia */}
      {ledgerEntries.length === 0 ? (
        <BentoCard className="py-8 px-6 text-center space-y-4">
          <div className="flex justify-center">
            <JuntoMascot mood="cloud_calm" size="md" />
          </div>
          <div className="space-y-1">
            <p className="font-editorial text-lg font-bold text-[var(--text-primary)]">
              Sem movimentações em {targetMonth}
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Registre sua primeira entrada, compra ou transferência para
              visualizar o extrato completo do mês.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openOmni('expense')}
            className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>+ Lançar primeiro item</span>
          </button>
        </BentoCard>
      ) : dailyGroups.length === 0 ? (
        <BentoCard className="py-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum lançamento corresponde aos filtros atuais.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            Limpar filtros
          </button>
        </BentoCard>
      ) : (
        <div className="space-y-4">
          {dailyGroups.map((group) => (
            <BentoCard key={group.date} className="space-y-3">
              {/* Cabeçalho do Dia com Subtotal Líquido */}
              <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[var(--border-subtle)]">
                <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {formatDatePtBr(group.date)}
                </h3>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    group.netCents > 0
                      ? 'text-[var(--text-emerald)]'
                      : group.netCents < 0
                        ? 'text-[var(--text-coral)]'
                        : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Saldo do dia:{' '}
                  {group.netCents > 0 ? '+' : ''}
                  {formatBRL(group.netCents)}
                </span>
              </div>

              <ul className="space-y-2">
                {group.entries.map((entry) => {
                  const sourceTx =
                    entry.sourceKind === 'transaction'
                      ? txMap.get(entry.id)
                      : undefined;
                  const splits = sourceTx?.splits;
                  const hasSplits = Boolean(splits && splits.length > 0);
                  const splitPayments = sourceTx?.splitPayments;
                  const hasSplitPayments = Boolean(
                    splitPayments && splitPayments.length > 1,
                  );
                  const isSplitExpanded = Boolean(expandedSplitIds[entry.id]);

                  const member = state.household.members[entry.paidByUid];
                  const cardName = entry.creditCardId
                    ? cardNameMap.get(entry.creditCardId)
                    : undefined;
                  const accountName = hasSplitPayments
                    ? `${splitPayments!.length} bancos`
                    : sourceTx?.accountId
                      ? accountNameMap.get(sourceTx.accountId)
                      : undefined;
                  const categoryName =
                    categoryNameMap.get(entry.categoryId) ?? 'Geral';

                  const isInflow = entry.flowDirection === 'inflow';
                  const isOutflow = entry.flowDirection === 'outflow';
                  const isNeutral = entry.flowDirection === 'neutral_transfer';

                  const DirectionIcon = isInflow
                    ? ArrowDownLeft
                    : isNeutral
                      ? ArrowLeftRight
                      : ArrowUpRight;

                  const directionColor = isInflow
                    ? 'text-[var(--text-emerald)] bg-[var(--pop-emerald)]/12'
                    : isNeutral
                      ? 'text-[var(--pop-cobalt)] bg-[var(--pop-cobalt)]/12'
                      : 'text-[var(--text-coral)] bg-[var(--pop-coral)]/12';

                  const amountColor = isInflow
                    ? 'text-[var(--text-emerald)]'
                    : isNeutral
                      ? 'text-[var(--pop-cobalt)]'
                      : 'text-[var(--text-coral)]';

                  const needsTriage =
                    entry.sourceKind === 'transaction' &&
                    entry.triageStatus !== 'verified';
                  const canToggleRoutineException = Boolean(
                    sourceTx && isEligibleRealExpenseTransaction(sourceTx),
                  );
                  const isMarkedOutOfRoutine = Boolean(sourceTx?.isOutlier);

                  const allowUi = getLedgerAllowanceUiModel({
                    config: state.allowanceConfig,
                    household: state.household,
                    tx: sourceTx,
                  });

                  return (
                    <li
                      key={entry.id}
                      className="bento-subcard px-3.5 py-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${directionColor}`}
                            aria-hidden="true"
                          >
                            <DirectionIcon className="w-4 h-4" />
                          </span>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                {entry.description}
                              </p>

                              {entry.sourceKind === 'virtual_installment' &&
                                entry.badgeLabel && (
                                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                                    {entry.badgeLabel}
                                  </span>
                                )}

                              {isNeutral && (
                                <span className="px-2 py-0.5 rounded-md bg-[var(--pop-cobalt)]/12 text-[11px] font-semibold text-[var(--pop-cobalt)] whitespace-nowrap">
                                  Soma Zero • Não afeta gasto
                                </span>
                              )}

                              {canToggleRoutineException && isMarkedOutOfRoutine && (
                                <span
                                  data-testid={`ledger-outlier-badge-${entry.id}`}
                                  className="px-2 py-0.5 rounded-md bg-[var(--pop-marigold)]/18 text-[11px] font-bold text-[var(--text-marigold)] inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>Fora da rotina</span>
                                </span>
                              )}

                              {allowUi?.badgeText && (
                                <span data-testid={`ledger-allowance-badge-${entry.id}`} className="px-2 py-0.5 rounded-md bg-[var(--pop-emerald)]/15 text-[11px] font-bold text-[var(--text-emerald)] whitespace-nowrap">
                                  {allowUi.badgeText}
                                </span>
                              )}

                              {hasSplitPayments && splitPayments && (
                                <button
                                  type="button"
                                  onClick={() => toggleSplitDetails(entry.id)}
                                  aria-expanded={isSplitExpanded}
                                  data-testid={`ledger-bank-split-badge-${entry.id}`}
                                  className="px-2 py-0.5 rounded-md bg-[var(--pop-cobalt)]/14 text-[11px] font-bold text-[#2D4AE0] dark:text-[#93C5FD] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Landmark className="w-3 h-3" />
                                  <span>
                                    {FAMILY_POOL_COPY.splitLegsLabel} ·{' '}
                                    {splitPayments.length} bancos
                                  </span>
                                  {isSplitExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              )}

                              {hasSplits && (
                                <button
                                  type="button"
                                  onClick={() => toggleSplitDetails(entry.id)}
                                  aria-expanded={isSplitExpanded}
                                  className="px-2 py-0.5 rounded-md bg-[var(--pop-violet)]/15 text-[11px] font-bold text-[var(--pop-violet)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Layers className="w-3 h-3" />
                                  <span>Divisão por categoria</span>
                                  {isSplitExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>

                            {/* Metadados limpos separados por · */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                              <span>{categoryName}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {PAYMENT_METHOD_LABEL[entry.paymentMethod]}
                              </span>
                              {(cardName || accountName) && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{cardName ?? accountName}</span>
                                </>
                              )}
                              {member && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                                    <span
                                      className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold text-white shrink-0"
                                      style={{ backgroundColor: member.color }}
                                    >
                                      {member.monogram}
                                    </span>
                                    <span>{member.name}</span>
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Valor e Ações Inline */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-sm sm:text-base font-bold tabular-nums whitespace-nowrap ${amountColor}`}
                          >
                            {isInflow ? '+ ' : isOutflow ? '- ' : ''}
                            {formatBRL(entry.effectiveAmountCents)}
                          </span>

                          {needsTriage && (
                            <button
                              type="button"
                              onClick={() =>
                                resolveTransactionTriage(entry.id, 'verify')
                              }
                              aria-label={`Confirmar lançamento ${entry.description}`}
                              className="min-h-[34px] min-w-[34px] rounded-full bg-[var(--pop-emerald)]/15 text-[var(--text-emerald)] inline-flex items-center justify-center cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canToggleRoutineException && sourceTx && (
                            <button
                              type="button"
                              onClick={() =>
                                setTransactionOutlier(
                                  sourceTx.id,
                                  !isMarkedOutOfRoutine,
                                )
                              }
                              data-testid={`ledger-outlier-toggle-${entry.id}`}
                              className={`min-h-[34px] px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                                isMarkedOutOfRoutine
                                  ? 'bg-[var(--pop-marigold)]/15 border-[var(--pop-marigold)]/40 text-[var(--text-marigold)]'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>
                                {isMarkedOutOfRoutine
                                  ? 'Voltar para a rotina'
                                  : 'Marcar fora da rotina'}
                              </span>
                            </button>
                          )}

                          {allowUi && sourceTx && allowUi.partnerActions.map((act) => (
                            <button
                              key={`${entry.id}-a-${act.partnerId}`} type="button" aria-pressed={act.isSelected}
                              data-testid={`ledger-allowance-toggle-${entry.id}-${act.partnerId}`}
                              onClick={() => assignTransactionAllowancePartner(sourceTx.id, act.isSelected ? null : act.partnerId)}
                              className={`min-h-[34px] px-2.5 rounded-full border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${act.isSelected ? 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}
                            >
                              {act.label}
                            </button>
                          ))}

                          {entry.sourceKind === 'transaction' && (
                            <button
                              type="button"
                              onClick={() => deleteTransaction(entry.id)}
                              aria-label={`Excluir lançamento ${entry.description}`}
                              className="min-h-[34px] min-w-[34px] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-coral)] hover:bg-[var(--pop-coral)]/12 inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expansão de Divisão entre bancos (splitPayments) */}
                      {hasSplitPayments && isSplitExpanded && splitPayments && (
                        <div
                          data-testid={`ledger-bank-split-details-${entry.id}`}
                          className="ml-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
                        >
                          <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            {FAMILY_POOL_COPY.splitLegsLabel} ({splitPayments.length} contas)
                          </p>
                          <ul className="space-y-1">
                            {splitPayments.map((leg, legIdx) => (
                              <li
                                key={`${entry.id}-leg-${leg.accountId}-${legIdx}`}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-[var(--text-primary)] truncate">
                                  {accountNameMap.get(leg.accountId) ??
                                    leg.accountId}
                                </span>
                                <span className="font-bold tabular-nums text-[var(--text-primary)] shrink-0">
                                  {formatBRL(leg.amountCents)}
                                </span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                            Lançamento único da família — dividido só para bater o saldo dos bancos.
                          </p>
                        </div>
                      )}

                      {/* Expansão de PurchaseSplit por categoria */}
                      {hasSplits && isSplitExpanded && splits && (
                        <div className="ml-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5">
                          <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Divisão por categoria ({splits.length})
                          </p>
                          <ul className="space-y-1">
                            {splits.map((slice) => (
                              <li
                                key={slice.id}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-[var(--text-primary)] truncate">
                                  {categoryNameMap.get(slice.categoryId) ??
                                    slice.categoryId}{' '}
                                  <span className="text-[var(--text-secondary)]">
                                    (
                                    {slice.paidForScope === 'couple'
                                      ? 'Família'
                                      : slice.paidForScope === 'partnerA'
                                        ? 'Pessoa A'
                                        : 'Pessoa B'}
                                    )
                                    {slice.note ? ` · ${slice.note}` : ''}
                                  </span>
                                </span>
                                <span className="font-bold tabular-nums text-[var(--text-primary)] shrink-0">
                                  {formatBRL(slice.amountCents)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </BentoCard>
          ))}
        </div>
      )}
    </div>
  );
};
