import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Lock,
  Plus,
  Repeat,
  Shield,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import type {
  CardCycleInsight,
  FixedBillStatus,
  FixedBillStatusItem,
  ISODate,
} from '../../types/finance';
import type { ProjectedRecurringOccurrence } from '../../domain/recurringEngine';
import { getDaysInMonth } from '../../domain/occurrenceProjection';
import { buildPlannedExpenseMonthSummary } from '../../domain/spendingTruthEngine';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import type { FlowSubTab } from '../flow/FlowHubScreen';

export interface FixedCommitmentsViewProps {
  onNavigateFlow?: (tab?: FlowSubTab) => void;
}

type UrgencyBucket = 'today_or_overdue' | 'next_7_days' | 'rest_of_month' | 'settled';

interface UnifiedCommitmentItem {
  id: string;
  kind: 'fixed_bill' | 'recurrence' | 'card_invoice';
  title: string;
  subtitle: string;
  dueDateISO: ISODate;
  dueDay: number;
  amountCents: number;
  bucket: UrgencyBucket;
  billItem?: FixedBillStatusItem;
  occurrence?: ProjectedRecurringOccurrence;
  cardInsight?: CardCycleInsight;
  anomalyPercent?: number;
}

const BILL_STATUS_LABEL: Record<FixedBillStatus, string> = {
  pending: 'Pendente',
  reserved: 'Reservado',
  paid: 'Pago',
};

function buildClampedDateInMonth(monthKey: string, rawDay: number): ISODate {
  const maxDay = getDaysInMonth(monthKey);
  const clamped = Math.min(maxDay, Math.max(1, Math.trunc(rawDay)));
  return `${monthKey}-${String(clamped).padStart(2, '0')}`;
}

function addDaysISO(isoDate: ISODate, days: number): ISODate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const d = new Date(
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days),
  );
  return d.toISOString().slice(0, 10);
}

function classifyUrgency(
  dueDateISO: ISODate,
  referenceDate: ISODate,
  isSettledOrPaid: boolean,
): UrgencyBucket {
  if (isSettledOrPaid) return 'settled';
  if (dueDateISO <= referenceDate) return 'today_or_overdue';
  const sevenDaysAhead = addDaysISO(referenceDate, 7);
  if (dueDateISO <= sevenDaysAhead) return 'next_7_days';
  return 'rest_of_month';
}

export const FixedCommitmentsView: React.FC<FixedCommitmentsViewProps> = ({
  onNavigateFlow,
}) => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, referenceDate, openSubModule, openOmni } = useFinanceUI();
  const {
    toggleFixedBillStatus,
    materializeRecurringOccurrence,
    updateTransaction,
  } = useFinanceActions();
  const { emitEvent } = useDopamineStage();

  const { cockpit, recurrences, cardCycles, visibilityFlags } = snapshot;
  const { fixedBillsSummary, safeToSpend, programmedExpenses } = cockpit;

  const plannedExpenseSummary = useMemo(
    () =>
      buildPlannedExpenseMonthSummary({
        recurringRules: state.recurringRules ?? [],
        fixedBills: state.fixedBills,
        transactions: state.transactions,
        confirmations: state.plannedExpenseConfirmations,
        targetMonth,
        scope: cockpit.effectiveScope,
        household: state.household,
      }),
    [
      cockpit.effectiveScope,
      state.fixedBills,
      state.household,
      state.plannedExpenseConfirmations,
      state.recurringRules,
      state.transactions,
      targetMonth,
    ],
  );

  const unifiedItems = useMemo<UnifiedCommitmentItem[]>(() => {
    const items: UnifiedCommitmentItem[] = [];

    for (const item of fixedBillsSummary.items) {
      const dueDateISO = buildClampedDateInMonth(targetMonth, item.bill.dueDay);
      items.push({
        id: `bill_${item.bill.id}`,
        kind: 'fixed_bill',
        title: item.bill.title,
        subtitle: `Vence dia ${item.bill.dueDay}`,
        dueDateISO,
        dueDay: item.bill.dueDay,
        amountCents: item.effectiveAmountCents,
        bucket: classifyUrgency(
          dueDateISO,
          referenceDate,
          item.status === 'paid',
        ),
        billItem: item,
      });
    }

    for (const occ of recurrences.pendingOccurrences) {
      const dayMatch = /^\d{4}-\d{2}-(\d{2})$/.exec(occ.expectedDate);
      const dueDay = dayMatch ? Number.parseInt(dayMatch[1], 10) : 1;
      items.push({
        id: `rec_${occ.occurrenceKey}`,
        kind: 'recurrence',
        title: occ.title,
        subtitle:
          occ.kind === 'fixed_income'
            ? `Entrada prevista · ${occ.expectedDate}`
            : occ.kind === 'medical_shift'
              ? `Plantão recorrente · ${occ.expectedDate}`
              : `Recorrência prevista · ${occ.expectedDate}`,
        dueDateISO: occ.expectedDate,
        dueDay,
        amountCents: occ.amountCents,
        bucket: classifyUrgency(occ.expectedDate, referenceDate, false),
        occurrence: occ,
        anomalyPercent: occ.anomaly?.deviationPercent,
      });
    }

    for (const card of cardCycles.cards) {
      const dueDateISO = buildClampedDateInMonth(targetMonth, card.dueDay);
      const cardRow = state.creditCards.find((c) => c.id === card.cardId);
      if (!cardRow && card.committedLimitCents <= 0) continue;
      items.push({
        id: `card_${card.cardId}`,
        kind: 'card_invoice',
        title: `Fatura ${card.cardName}`,
        subtitle: `Vence dia ${card.dueDay} · Fecha dia ${card.closingDay}`,
        dueDateISO,
        dueDay: card.dueDay,
        amountCents: card.committedLimitCents,
        bucket: classifyUrgency(dueDateISO, referenceDate, false),
        cardInsight: card,
      });
    }

    items.sort((a, b) => a.dueDateISO.localeCompare(b.dueDateISO));
    return items;
  }, [
    cardCycles.cards,
    fixedBillsSummary.items,
    recurrences.pendingOccurrences,
    referenceDate,
    state.creditCards,
    targetMonth,
  ]);

  const groups: Array<{
    key: UrgencyBucket;
    title: string;
    emptyHint: string;
    items: UnifiedCommitmentItem[];
  }> = [
    {
      key: 'today_or_overdue',
      title: 'Vencendo Hoje / Em atraso',
      emptyHint: 'Nenhum vencimento imediato ou em atraso.',
      items: unifiedItems.filter((i) => i.bucket === 'today_or_overdue'),
    },
    {
      key: 'next_7_days',
      title: 'Próximos 7 dias',
      emptyHint: 'Agenda limpa para os próximos 7 dias.',
      items: unifiedItems.filter((i) => i.bucket === 'next_7_days'),
    },
    {
      key: 'rest_of_month',
      title: 'Restante do mês',
      emptyHint: 'Nenhum outro compromisso pendente até o fim do mês.',
      items: unifiedItems.filter((i) => i.bucket === 'rest_of_month'),
    },
    {
      key: 'settled',
      title: 'Já Pagas / Liquidadas',
      emptyHint: 'Nenhuma conta marcada como paga ainda.',
      items: unifiedItems.filter((i) => i.bucket === 'settled'),
    },
  ];

  const anomalyCount = recurrences.anomalies.length;

  return (
    <div data-testid="cockpit-fixed-commitments" className="space-y-5">
      {/* Resumo Protegido do Ciclo */}
      <BentoCard
        title="Contas Fixas, Recorrências & Faturas"
        subtitle={`Proteção completa da competência ${targetMonth} com materialização idempotente`}
        rightAction={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onNavigateFlow) {
                  onNavigateFlow('calendar');
                } else {
                  openSubModule('operations', 'ledger');
                }
              }}
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
              <span>Abrir Calendário</span>
            </button>
            <button
              type="button"
              onClick={() => openOmni('expense')}
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Nova Conta</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatPill
            label="Total Fixas Protegidas"
            value={formatBRL(fixedBillsSummary.totalAmountCents)}
            hint={`${fixedBillsSummary.totalCount} contas fixas`}
            tone="cobalt"
          />
          <StatPill
            label="Já Pago"
            value={formatBRL(fixedBillsSummary.paidAmountCents)}
            hint={`${fixedBillsSummary.paidCount} liquidada(s)`}
            tone="emerald"
          />
          <StatPill
            label="Pendentes + Recorrentes"
            value={formatBRL(
              fixedBillsSummary.pendingAmountCents +
                recurrences.pendingFixedExpensesCents,
            )}
            hint={`${fixedBillsSummary.pendingCount} fixa(s) + ${recurrences.pendingOccurrences.length} recorr.`}
            tone="marigold"
          />
          <StatPill
            label="Anomalias (> 20%)"
            value={`${anomalyCount}`}
            hint={
              anomalyCount > 0
                ? 'Contas acima da média 3m'
                : 'Nenhuma variação anômala'
            }
            tone={anomalyCount > 0 ? 'coral' : 'neutral'}
          />
        </div>

        {plannedExpenseSummary.items.length > 0 && (
          <div
            data-testid="commitments-planned-count-line"
            className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
          >
            <span className="font-semibold text-[var(--text-primary)]">
              Gastos programados do mês:{' '}
              {plannedExpenseSummary.confirmedCount} de{' '}
              {Math.max(
                0,
                plannedExpenseSummary.items.length -
                  plannedExpenseSummary.skippedCount,
              )}{' '}
              confirmado(s)
              {plannedExpenseSummary.skippedCount > 0
                ? ` · ${plannedExpenseSummary.skippedCount} pulado(s)`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                if (onNavigateFlow) {
                  onNavigateFlow('recurrences');
                } else {
                  openSubModule('operations', 'ledger');
                }
              }}
              className="font-bold text-[var(--pop-cobalt)] hover:underline cursor-pointer"
            >
              Confirmar valor real no Fluxo
            </button>
          </div>
        )}

        {visibilityFlags.showMedicalModule &&
          safeToSpend.taxReserveVaultCents > 0 && (
            <div className="mt-4 rounded-2xl border border-[var(--pop-violet)]/35 bg-[var(--pop-violet)]/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-[var(--pop-violet)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Cofre Tributário Médico protegido fora do Livre Hoje
                </span>
              </div>
              <span className="text-sm font-bold text-[var(--pop-violet)] tabular-nums">
                {formatBRL(safeToSpend.taxReserveVaultCents)}
              </span>
            </div>
          )}
      </BentoCard>

      {/* Grupos de Urgência */}
      {unifiedItems.length === 0 ? (
        <BentoCard className="py-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum compromisso futuro, recorrência ou fatura nesta competência.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Cadastre contas fixas ou regras recorrentes no Fluxo para blindar
            seu Livre Hoje automaticamente.
          </p>
          <button
            type="button"
            onClick={() => openSubModule('operations', 'ledger')}
            className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Gerenciar Regras no Fluxo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </BentoCard>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            if (group.items.length === 0 && group.key === 'settled') return null;
            return (
              <BentoCard
                key={group.key}
                title={group.title}
                rightAction={
                  <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                    {group.items.length} item(ns)
                  </span>
                }
              >
                {group.items.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    {group.emptyHint}
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {group.items.map((item) => (
                      <li
                        key={item.id}
                        className="bento-subcard px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {item.title}
                            </span>

                            {item.kind === 'fixed_bill' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#4B6BFB]/15 text-[#2D4AE0] dark:text-[#7C95FF] text-[10px] font-bold">
                                Conta Fixa
                              </span>
                            )}
                            {item.kind === 'recurrence' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[var(--text-emerald)] text-[10px] font-bold inline-flex items-center gap-1">
                                <Repeat className="w-3 h-3" />
                                <span>Recorrente</span>
                              </span>
                            )}
                            {item.kind === 'card_invoice' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#F9C846]/20 text-[var(--text-marigold)] text-[10px] font-bold inline-flex items-center gap-1">
                                <CreditCard className="w-3 h-3" />
                                <span>Fatura</span>
                              </span>
                            )}
                            {typeof item.anomalyPercent === 'number' && (
                              <span className="px-2 py-0.5 rounded-full bg-[#F15B4C]/18 text-[var(--text-coral)] text-[10px] font-bold inline-flex items-center gap-1 tabular-nums">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Anomalia +{Math.round(item.anomalyPercent)}%</span>
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                            {item.subtitle} ·{' '}
                            <strong className="text-[var(--text-primary)]">
                              {formatBRL(item.amountCents)}
                            </strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {item.billItem && (
                            <button
                              type="button"
                              onClick={() => {
                                const bill = item.billItem!;
                                const nextIsPaid = bill.status === 'reserved';
                                toggleFixedBillStatus(bill.bill.id, targetMonth);
                                if (nextIsPaid) {
                                  emitEvent('BILL_PAID', {
                                    entityId: `bill_${bill.bill.id}_${targetMonth}`,
                                    amountCents: bill.effectiveAmountCents,
                                    label: bill.bill.title,
                                    referenceDate,
                                  });
                                }
                              }}
                              className={`min-h-[36px] px-3 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                                item.billItem.status === 'paid'
                                  ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[var(--text-emerald)]'
                                  : item.billItem.status === 'reserved'
                                    ? 'bg-[#4B6BFB]/15 border-[#4B6BFB]/40 text-[#2D4AE0] dark:text-[#7C95FF]'
                                    : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-marigold)]'
                              }`}
                            >
                              {item.billItem.status === 'reserved' && (
                                <Lock className="w-3 h-3" />
                              )}
                              {item.billItem.status === 'paid' && (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              <span>
                                {BILL_STATUS_LABEL[item.billItem.status]}
                              </span>
                            </button>
                          )}

                          {item.occurrence && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const occ = item.occurrence!;
                                  materializeRecurringOccurrence(occ);
                                  if (occ.kind !== 'fixed_income') {
                                    emitEvent('BILL_PAID', {
                                      entityId: `rec_${occ.occurrenceKey}`,
                                      amountCents: occ.amountCents,
                                      label: occ.title,
                                      referenceDate,
                                    });
                                  }
                                }}
                                data-testid={`materialize-occ-${item.occurrence.occurrenceKey}`}
                                className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
                              >
                                Lançar agora
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openSubModule('operations', 'ledger')
                                }
                                className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                Revisar regra
                              </button>
                            </>
                          )}

                          {item.cardInsight && (
                            <button
                              type="button"
                              onClick={() =>
                                openSubModule('operations', 'credit')
                              }
                              className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Ver fatura</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </BentoCard>
            );
          })}
        </div>
      )}

      {/* Despesas Programadas no Razão */}
      {programmedExpenses.length > 0 && (
        <BentoCard
          title="Despesas Programadas no Mês"
          subtitle="Lançamentos marcados como programados aguardando efetivação no banco"
        >
          <ul className="space-y-2">
            {programmedExpenses.map((tx) => (
              <li
                key={tx.id}
                className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {tx.description}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {tx.date} · {formatBRL(tx.amountCents)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateTransaction(tx.id, {
                      isProgrammed: false,
                      isSettled: true,
                    })
                  }
                  className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
                >
                  Efetivar
                </button>
              </li>
            ))}
          </ul>
        </BentoCard>
      )}
    </div>
  );
};
