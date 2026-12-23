import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { buildPlannedExpenseMonthSummary } from '../../domain/spendingTruthEngine';
import { buildPlannedExpenseRowModels } from '../../domain/spendingTruthViewHelpers';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import type {
  RecurringFrequency,
  RecurringRule,
  RecurringRuleKind,
  ViewScope,
} from '../../types/finance';
import { formatBRL, parseBRLInput, sanitizeNumber } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';
import { PlannedExpenseQuickRow } from './PlannedExpenseQuickRow';

const FREQUENCY_LABEL: Record<RecurringFrequency, string> = {
  monthly: 'Mensal',
  biweekly: 'Quinzenal',
  weekly: 'Semanal',
};

const KIND_LABEL: Record<RecurringRuleKind, string> = {
  fixed_expense: 'Despesa Fixa',
  fixed_income: 'Receita Fixa',
  medical_shift: 'Plantão Recorrente',
};

export const RecurringRulesManagerPanel: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, referenceDate } = useFinanceUI();
  const {
    upsertRecurringRule,
    deleteRecurringRule,
    materializeRecurringOccurrence,
    toggleFixedBillStatus,
    upsertPlannedExpenseStatus,
    skipPlannedExpenseMonth,
  } = useFinanceActions();
  const { emitEvent } = useDopamineStage();

  const { recurrences, visibilityFlags, cockpit } = snapshot;
  const rules = state.recurringRules ?? [];

  const [isFormOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<RecurringRuleKind>('fixed_expense');
  const [amountText, setAmountText] = useState('350,00');
  const [dayOfMonth, setDayOfMonth] = useState('10');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [categoryId, setCategoryId] = useState(
    state.categories[0]?.id ?? 'cat_moradia',
  );
  const [scope, setScope] = useState<ViewScope>(
    visibilityFlags.showCoupleFeatures ? 'couple' : 'partnerA',
  );
  const [isVariableAmount, setIsVariableAmount] = useState(false);

  const memberList = useMemo(
    () => Object.values(state.household.members),
    [state.household.members],
  );
  const defaultPayerUid = memberList[0]?.uid ?? 'partner_a';

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of state.categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [state.categories]);

  const occurrencesByRuleId = useMemo(() => {
    const map = new Map<string, typeof recurrences.occurrences>();
    for (const occ of recurrences.occurrences) {
      const list = map.get(occ.ruleId) ?? [];
      list.push(occ);
      map.set(occ.ruleId, list);
    }
    return map;
  }, [recurrences.occurrences]);

  const plannedExpenseDisplay = useMemo(() => {
    const categoryNamesById: Record<string, string> = {};
    for (const cat of state.categories) {
      categoryNamesById[cat.id] = cat.name;
    }
    const summary = buildPlannedExpenseMonthSummary({
      recurringRules: state.recurringRules ?? [],
      fixedBills: state.fixedBills,
      transactions: state.transactions,
      confirmations: state.plannedExpenseConfirmations,
      targetMonth,
      scope: cockpit.effectiveScope,
      household: state.household,
    });
    return buildPlannedExpenseRowModels({
      summary,
      categoryNamesById,
      isSolo: state.household.profileMode === 'individual_solo',
    });
  }, [
    cockpit.effectiveScope,
    state.categories,
    state.fixedBills,
    state.household,
    state.plannedExpenseConfirmations,
    state.recurringRules,
    state.transactions,
    targetMonth,
  ]);

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cents = Math.max(100, parseBRLInput(amountText));
    if (!cleanTitle || cents <= 0) return;

    const safeDay = Math.min(
      31,
      Math.max(1, Math.trunc(sanitizeNumber(dayOfMonth, 10))),
    );

    upsertRecurringRule({
      kind:
        kind === 'medical_shift' && !visibilityFlags.showMedicalModule
          ? 'fixed_income'
          : kind,
      title: cleanTitle,
      amountCents: cents,
      dayOfMonth: safeDay,
      frequency,
      categoryId: categoryId || state.categories[0]?.id || 'cat_moradia',
      accountId: state.accounts[0]?.id,
      scope: visibilityFlags.showCoupleFeatures ? scope : 'partnerA',
      paidByUid: defaultPayerUid,
      isVariableAmount,
      active: true,
    });

    setTitle('');
    setAmountText('350,00');
    setFormOpen(false);
  };

  const toggleRuleActive = (rule: RecurringRule) => {
    upsertRecurringRule({
      id: rule.id,
      kind: rule.kind,
      title: rule.title,
      amountCents: rule.amountCents,
      dayOfMonth: rule.dayOfMonth,
      frequency: rule.frequency,
      categoryId: rule.categoryId,
      accountId: rule.accountId,
      creditCardId: rule.creditCardId,
      hospitalId: rule.hospitalId,
      hospitalName: rule.hospitalName,
      scope: rule.scope,
      paidByUid: rule.paidByUid,
      splitOverride: rule.splitOverride,
      isVariableAmount: rule.isVariableAmount,
      historicalAmountsCents: rule.historicalAmountsCents,
      active: !rule.active,
      lastGeneratedMonthKey: rule.lastGeneratedMonthKey,
    });
  };

  return (
    <div data-testid="recurring-rules-panel" className="space-y-5">
      {/* Resumo de Recorrências & Anomalias */}
      <BentoCard
        title="Contas Fixas & Motor de Recorrências"
        subtitle={`Regras idempotentes com detecção de anomalias > 20% para ${targetMonth} (Lei #11)`}
        rightAction={
          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            data-testid="toggle-new-recurring-form"
            className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Nova Regra Recorrente</span>
          </button>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatPill
            label="Ocorrências Pendentes"
            value={`${recurrences.pendingOccurrences.length}`}
            hint={`${recurrences.materializedCount} já confirmada(s) no ciclo`}
            tone="cobalt"
          />
          <StatPill
            label="Despesas Previstas"
            value={formatBRL(recurrences.pendingFixedExpensesCents)}
            hint="Aguardando lançamento"
            tone="marigold"
          />
          <StatPill
            label="Entradas Previstas"
            value={formatBRL(recurrences.pendingFixedIncomeCents)}
            hint="Salários e receitas recorrentes"
            tone="emerald"
          />
          <StatPill
            label="Anomalias (> 20%)"
            value={`${recurrences.anomalies.length}`}
            hint={
              recurrences.anomalies.length > 0
                ? 'Acima da média dos últimos 3 ciclos'
                : 'Tudo dentro do esperado'
            }
            tone={recurrences.anomalies.length > 0 ? 'coral' : 'neutral'}
          />
        </div>
      </BentoCard>

      {/* Gasto Programado do Mês (Valor Previsto vs. Valor Real Confirmado) */}
      <BentoCard
        title="Gasto programado do mês"
        subtitle={plannedExpenseDisplay.helperNote}
        rightAction={
          <span
            data-testid="planned-expenses-progress-label"
            className="text-xs font-bold text-[var(--text-secondary)] tabular-nums whitespace-nowrap"
          >
            {plannedExpenseDisplay.progressSummaryText}
          </span>
        }
      >
        {plannedExpenseDisplay.state === 'empty' ? (
          <div
            data-testid="planned-expenses-empty"
            className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-1"
          >
            <p className="text-sm font-bold text-[var(--text-primary)]">
              {plannedExpenseDisplay.emptyTitle}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {plannedExpenseDisplay.emptyDescription}
            </p>
          </div>
        ) : (
          <ul
            data-testid="planned-expenses-list"
            className="space-y-2.5"
          >
            {plannedExpenseDisplay.rows.map((row) => (
              <PlannedExpenseQuickRow
                key={row.key}
                row={row}
                onConfirmRealValue={(item, confirmedCents) =>
                  upsertPlannedExpenseStatus({
                    ruleId: item.ruleId,
                    monthKey: targetMonth,
                    status: 'confirmed',
                    estimatedAmountCents: item.estimatedAmountCents,
                    confirmedAmountCents: confirmedCents,
                    linkedTransactionId: item.linkedTransactionId,
                    confirmedAtDateLocal: referenceDate,
                  })
                }
                onSkipMonth={(item) =>
                  skipPlannedExpenseMonth({
                    ruleId: item.ruleId,
                    monthKey: targetMonth,
                    estimatedAmountCents: item.estimatedAmountCents,
                  })
                }
                onUndoSkip={(item) =>
                  upsertPlannedExpenseStatus({
                    ruleId: item.ruleId,
                    monthKey: targetMonth,
                    status: 'estimated',
                    estimatedAmountCents: item.estimatedAmountCents,
                  })
                }
              />
            ))}
          </ul>
        )}
      </BentoCard>

      {/* Formulário de Nova Regra Recorrente */}
      {isFormOpen && (
        <BentoCard
          title="Cadastrar Regra Recorrente"
          subtitle="A confirmação em 1 clique usa chave idempotente para nunca duplicar no extrato"
        >
          <form
            onSubmit={handleCreateRule}
            data-testid="new-recurring-rule-form"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Descrição da conta ou receita
              </span>
              <input
                type="text"
                required
                placeholder="Ex.: Internet Fibra, Energia, Salário"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="recurring-title-input"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Tipo
              </span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as RecurringRuleKind)}
                data-testid="recurring-kind-select"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="fixed_expense">Despesa Fixa</option>
                <option value="fixed_income">Receita Fixa</option>
                {visibilityFlags.showMedicalModule && (
                  <option value="medical_shift">Plantão Recorrente</option>
                )}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Valor base (R$)
              </span>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                data-testid="recurring-amount-input"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Frequência
              </span>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as RecurringFrequency)
                }
                data-testid="recurring-frequency-select"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="monthly">Mensal</option>
                <option value="biweekly">Quinzenal</option>
                <option value="weekly">Semanal</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Dia âncora (1–31)
              </span>
              <input
                type="number"
                min={1}
                max={31}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
                data-testid="recurring-day-input"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Categoria
              </span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
              >
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            {visibilityFlags.showCoupleFeatures && (
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Escopo
                </span>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as ViewScope)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  <option value="couple">Casal</option>
                  <option value="partnerA">
                    {memberList[0]?.name ?? 'Parceiro A'}
                  </option>
                  <option value="partnerB">
                    {memberList[1]?.name ?? 'Parceiro B'}
                  </option>
                </select>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] sm:pt-5">
              <input
                type="checkbox"
                checked={isVariableAmount}
                onChange={(e) => setIsVariableAmount(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span>Valor variável (monitorar anomalia &gt; 20%)</span>
            </label>

            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                data-testid="submit-new-recurring-rule"
                className="min-h-[40px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Salvar Regra
              </button>
            </div>
          </form>
        </BentoCard>
      )}

      {/* Lista de Regras Recorrentes */}
      <BentoCard
        title="Regras Recorrentes Ativas & Pausadas"
        subtitle="Confirme ou lance ocorrências pendentes com 1 clique"
      >
        {rules.length === 0 ? (
          <div className="bento-subcard p-6 text-center space-y-3">
            <Repeat className="w-6 h-6 text-[var(--text-secondary)] mx-auto" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Nenhuma regra recorrente cadastrada ainda
            </p>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              Crie regras para contas fixas, assinaturas ou receitas recorrentes
              para recebê-las prontas no ciclo e detectar aumentos acima de 20%.
            </p>
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar primeira regra</span>
            </button>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {rules.map((rule) => {
              const ruleOccurrences = occurrencesByRuleId.get(rule.id) ?? [];
              const nextPending = ruleOccurrences.find(
                (o) => o.status !== 'already_materialized',
              );
              const firstAnomaly = ruleOccurrences.find((o) => o.anomaly)
                ?.anomaly;

              return (
                <li
                  key={rule.id}
                  data-testid={`recurring-rule-item-${rule.id}`}
                  className={`bento-subcard p-4 space-y-2.5 ${
                    !rule.active ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-primary)]">
                          {rule.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)]">
                          {KIND_LABEL[rule.kind]}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#4B6BFB]/12 text-[#2D4AE0] dark:text-[#7C95FF] text-[10px] font-bold">
                          {FREQUENCY_LABEL[rule.frequency]} · dia{' '}
                          {rule.dayOfMonth}
                        </span>
                        {!rule.active && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-500/15 text-[var(--text-secondary)] text-[10px] font-bold">
                            Pausada
                          </span>
                        )}
                        {firstAnomaly && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F15B4C]/18 text-[var(--text-coral)] text-[10px] font-bold inline-flex items-center gap-1 tabular-nums">
                            <AlertTriangle className="w-3 h-3" />
                            <span>
                              +{Math.round(firstAnomaly.deviationPercent)}% vs.
                              média
                            </span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {categoryNameMap.get(rule.categoryId) ?? 'Geral'} ·{' '}
                        <strong className="text-[var(--text-primary)]">
                          {formatBRL(rule.amountCents)}
                        </strong>
                        {nextPending
                          ? ` · Próxima em ${nextPending.expectedDate}`
                          : rule.active
                            ? ' · Ciclo já confirmado'
                            : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {nextPending ? (
                        <button
                          type="button"
                          onClick={() => {
                            materializeRecurringOccurrence(nextPending);
                            emitEvent('BILL_PAID', {
                              entityId: nextPending.occurrenceKey,
                              amountCents: rule.amountCents,
                              label: rule.title,
                            });
                          }}
                          data-testid={`confirm-recurring-${rule.id}`}
                          className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Lançar agora</span>
                        </button>
                      ) : rule.active ? (
                        <span className="min-h-[36px] px-3 rounded-full bg-[#10B981]/14 text-[var(--text-emerald)] text-xs font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>No extrato</span>
                        </span>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => toggleRuleActive(rule)}
                        aria-label={
                          rule.active ? `Pausar ${rule.title}` : `Reativar ${rule.title}`
                        }
                        className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {rule.active ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Ativar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteRecurringRule(rule.id)}
                        aria-label={`Excluir regra ${rule.title}`}
                        className="min-h-[36px] min-w-[36px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-coral)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </BentoCard>

      {/* Contas Fixas do Ciclo (status rápido) */}
      {cockpit.fixedBillsSummary.items.length > 0 && (
        <BentoCard
          title="Contas Fixas Cadastradas"
          subtitle="Status rápido na competência atual (Pendente -> Reservado -> Pago)"
        >
          <ul className="space-y-2">
            {cockpit.fixedBillsSummary.items.map(
              ({ bill, status, effectiveAmountCents }) => (
                <li
                  key={bill.id}
                  className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                      {bill.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      Dia {bill.dueDay} · {formatBRL(effectiveAmountCents)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFixedBillStatus(bill.id, targetMonth)}
                    className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    {status === 'paid'
                      ? 'Pago'
                      : status === 'reserved'
                        ? 'Reservado'
                        : 'Pendente'}
                  </button>
                </li>
              ),
            )}
          </ul>
        </BentoCard>
      )}
    </div>
  );
};
