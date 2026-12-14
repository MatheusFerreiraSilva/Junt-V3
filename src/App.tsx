/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Download,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { OmniInputDrawer } from './components/omni/OmniInputDrawer';
import { BentoCard } from './components/shared/BentoCard';
import { JuntoMascot } from './components/shared/JuntoMascot';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { StatPill } from './components/shared/StatPill';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import {
  FinanceProvider,
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from './context/FinanceContext';
import { resolveHouseholdPartners } from './domain/unifiedLedger';
import {
  clearAllLocalStorage,
  exportSnapshotAsJSON,
} from './services/storagePersistence';
import type { FixedBillStatus, ShiftLifecycleStatus } from './types/finance';
import { formatBRL } from './utils/currency';

const BILL_STATUS_LABEL: Record<FixedBillStatus, string> = {
  pending: 'Pendente',
  reserved: 'Reservada',
  paid: 'Paga',
};

const BILL_STATUS_STYLE: Record<FixedBillStatus, string> = {
  pending:
    'bg-[var(--bg-surface)] text-[var(--pop-coral)] border-[var(--pop-coral)]/40',
  reserved:
    'bg-[var(--bg-surface)] text-[var(--pop-marigold)] border-[var(--pop-marigold)]/40',
  paid: 'bg-[var(--pop-emerald)]/15 text-[var(--pop-emerald)] border-[var(--pop-emerald)]/40',
};

const SHIFT_STATUS_LABEL: Record<ShiftLifecycleStatus, string> = {
  scheduled: 'Agendado',
  completed_pending: 'Realizado · A Receber',
  paid_reconciled: 'Conciliado',
};

const JuntoWorkspace: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    activeDestination,
    setActiveDestination,
    targetMonth,
    forecastHorizonMonths,
    setForecastHorizonMonths,
    openOmni,
    isAssistantOpen,
    setAssistantOpen,
  } = useFinanceUI();
  const {
    toggleFixedBillStatus,
    resolveTransactionTriage,
    anticipateInstallment,
    transitionMedicalShiftStatus,
    executeWindfallSplit,
    switchExperienceTier,
    resetScenario,
  } = useFinanceActions();

  const [showMemory, setShowMemory] = useState(false);
  const [copiedCopilot, setCopiedCopilot] = useState(false);

  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );

  const { cockpit, flowHub, credit, medical, wealth, couple, visibilityFlags } =
    snapshot;
  const isSolo = state.household.profileMode === 'individual_solo';

  const greetingHeadline = useMemo(() => {
    if (isSolo) {
      return `Olá, ${partnerA?.name ?? 'Você'}`;
    }
    if (partnerA && partnerB) {
      return `Bom dia, ${partnerA.name} e ${partnerB.name}`;
    }
    return state.household.name;
  }, [isSolo, partnerA, partnerB, state.household.name]);

  const monthMedicalShifts = useMemo(
    () =>
      state.medicalShifts
        .filter((s) => s.monthKey === targetMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.medicalShifts, targetMonth],
  );

  const handleCopyCopilot = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(couple.copilotWhatsAppText);
        setCopiedCopilot(true);
        window.setTimeout(() => setCopiedCopilot(false), 2500);
      }
    } catch {
      setCopiedCopilot(false);
    }
  };

  const handleExportJSON = () => {
    if (typeof window === 'undefined') return;
    const json = exportSnapshotAsJSON(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `junto-backup-${targetMonth}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleClearStorage = () => {
    clearAllLocalStorage();
    resetScenario();
  };

  return (
    <AppShell>
      {/* 1. COCKPIT EXECUTIVO */}
      {activeDestination === 'cockpit' && (
        <div className="space-y-5">
          {visibilityFlags.showCollegeBanner && (
            <div className="rounded-2xl border border-[var(--pop-cobalt)]/35 bg-[var(--pop-cobalt)]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Modo Faculdade ativo: foco em ritmo semanal, despesas de
                república e alerta contra micro-parcelamentos.
              </span>
              <button
                type="button"
                onClick={() => openOmni('expense')}
                className="font-bold text-[var(--pop-cobalt)] hover:underline cursor-pointer"
              >
                + Lançar gasto rápido
              </button>
            </div>
          )}

          {/* Bloco 1: Hero Livre para Gastar */}
          <BentoCard
            title={greetingHeadline}
            subtitle={`Competência ${targetMonth} · Fonte única verificável (domainSelectors)`}
            rightAction={
              <button
                type="button"
                onClick={() => openOmni('expense')}
                className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Lançar Agora</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-7 space-y-3">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Livre para Gastar hoje (SafeToSpend)
                </span>
                <p
                  data-testid="hero-safe-to-spend"
                  className={`font-editorial text-3xl sm:text-4xl font-bold tracking-tight tabular-nums ${
                    cockpit.safeToSpend.safeToSpendCents <= 0
                      ? 'text-[var(--pop-coral)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {formatBRL(cockpit.safeToSpend.safeToSpendCents)}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  <StatPill
                    label="Cota Diária Segura"
                    value={formatBRL(cockpit.safeToSpend.dailySafeQuotaCents)}
                    hint={`${cockpit.safeToSpend.daysRemainingInMonth} dias restantes`}
                    tone="emerald"
                  />
                  <StatPill
                    label="Fatura Atual"
                    value={formatBRL(
                      cockpit.safeToSpend.currentInvoiceTotalCents,
                    )}
                    hint="Cartão no ciclo"
                    tone="marigold"
                  />
                  <StatPill
                    label="Contas Protegidas"
                    value={formatBRL(
                      cockpit.safeToSpend.protectedCommitmentsCents,
                    )}
                    hint="Fixas + Cofres"
                    tone="cobalt"
                  />
                </div>
              </div>

              <div className="md:col-span-5 bento-subcard p-4 space-y-3">
                <JuntoMascot
                  mood={cockpit.safeToSpend.mascotMood}
                  size="md"
                  headline="Termômetro de Liquidez"
                  message={
                    cockpit.safeToSpend.deficitCents > 0
                      ? `Déficit previsto de ${formatBRL(cockpit.safeToSpend.deficitCents)}. Revise contas ou orçamentos.`
                      : cockpit.safeToSpend.pendingShiftsReceivableCents > 0
                        ? `${formatBRL(cockpit.safeToSpend.pendingShiftsReceivableCents)} em plantões a receber fora do saldo livre.`
                        : 'Saldo livre calculado após subtrair contas pendentes e faturas.'
                  }
                />

                <button
                  type="button"
                  onClick={() => setShowMemory((prev) => !prev)}
                  aria-expanded={showMemory}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between cursor-pointer"
                >
                  <span>Memória de Cálculo Verificável</span>
                  {showMemory ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showMemory && (
                  <ul className="space-y-1.5 pt-1 text-xs">
                    {cockpit.safeToSpend.calculationMemory.map((step) => (
                      <li
                        key={step.id}
                        className="flex items-center justify-between gap-2 text-[var(--text-secondary)]"
                      >
                        <span className="truncate">
                          {step.operator} {step.label}
                        </span>
                        <span className="font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                          {formatBRL(step.amountCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </BentoCard>

          {/* Blocos 2 e 3: Contas Fixas + Ritmo de Gastos & Orçamentos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Bloco 2: Cofre de Contas Fixas */}
            <BentoCard
              title="Cofre de Contas Fixas"
              subtitle={`${cockpit.fixedBillsSummary.paidCount}/${cockpit.fixedBillsSummary.totalCount} pagas · Pendente: ${formatBRL(cockpit.fixedBillsSummary.pendingAmountCents)}`}
            >
              {cockpit.fixedBillsSummary.items.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)] py-4">
                  Nenhuma conta fixa cadastrada neste cenário. Use o botão
                  &quot;+&quot; para lançar suas despesas.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {cockpit.fixedBillsSummary.items.map(
                    ({ bill, status, effectiveAmountCents }) => (
                      <li
                        key={bill.id}
                        className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {bill.title}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                            Vencimento dia {bill.dueDay} ·{' '}
                            {formatBRL(effectiveAmountCents)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            toggleFixedBillStatus(bill.id, targetMonth)
                          }
                          aria-label={`Alternar status de ${bill.title} (atual: ${BILL_STATUS_LABEL[status]})`}
                          className={`min-h-[36px] px-3 rounded-full border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${BILL_STATUS_STYLE[status]}`}
                        >
                          {BILL_STATUS_LABEL[status]}
                        </button>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </BentoCard>

            {/* Bloco 3: Ritmo de Gastos & Orçamento por Categoria */}
            <BentoCard
              title="Ritmo de Gastos & Orçamentos"
              subtitle={`Gasto monitorado: ${formatBRL(cockpit.foodPacing.spentCents)} de ${formatBRL(cockpit.foodPacing.effectiveBudgetCents)}`}
            >
              <div className="space-y-4">
                <div className="bento-subcard p-3.5">
                  <JuntoMascot
                    mood={cockpit.foodPacing.mascotMood}
                    size="sm"
                    headline={cockpit.foodPacing.headline}
                    message={cockpit.foodPacing.humanMessage}
                  />
                </div>

                {cockpit.budgetsReport.statuses.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Nenhum teto por categoria configurado ainda.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {cockpit.budgetsReport.statuses.slice(0, 4).map((st) => {
                      const pct = Math.min(100, Math.round(st.usagePercent));
                      const isOver = st.overrunCents > 0;
                      return (
                        <li key={st.categoryId} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--text-primary)] truncate">
                              {st.categoryName}
                            </span>
                            <span className="tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                              <strong
                                className={
                                  isOver
                                    ? 'text-[var(--pop-coral)]'
                                    : 'text-[var(--text-primary)]'
                                }
                              >
                                {formatBRL(st.spentCents)}
                              </strong>{' '}
                              / {formatBRL(st.effectiveLimitCents)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isOver
                                  ? 'bg-[var(--pop-coral)]'
                                  : pct >= 85
                                    ? 'bg-[var(--pop-marigold)]'
                                    : 'bg-[var(--pop-emerald)]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </BentoCard>
          </div>
        </div>
      )}

      {/* 2. FLUXO, CALENDÁRIO & PROJEÇÕES */}
      {activeDestination === 'flow' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatPill
              label="Lançamentos no Ciclo"
              value={String(flowHub.ledgerEntries.length)}
              hint="Reais + Parcelas virtuais"
              tone="cobalt"
            />
            <StatPill
              label="Triagem Pendente"
              value={String(
                flowHub.pendingTriageCount + flowHub.possibleDuplicateCount,
              )}
              hint={`${flowHub.possibleDuplicateCount} duplicidade(s)`}
              tone={
                flowHub.pendingTriageCount + flowHub.possibleDuplicateCount > 0
                  ? 'marigold'
                  : 'emerald'
              }
            />
            <StatPill
              label="Menor Saldo do Mês"
              value={formatBRL(
                flowHub.calendarCashflow.lowestProjectedBalanceCents,
              )}
              hint={
                flowHub.calendarCashflow.hasCashValley
                  ? `Vale em ${flowHub.calendarCashflow.firstValleyDate}`
                  : 'Sem vale de caixa'
              }
              tone={flowHub.calendarCashflow.hasCashValley ? 'coral' : 'emerald'}
            />
            <StatPill
              label="Saldo Final Projetado"
              value={formatBRL(
                flowHub.calendarCashflow.closingProjectedBalanceCents,
              )}
              hint={`Horizonte ${forecastHorizonMonths}m`}
              tone="neutral"
            />
          </div>

          {flowHub.calendarCashflow.hasCashValley && (
            <div className="rounded-2xl border border-[var(--pop-coral)]/40 bg-[var(--pop-coral)]/10 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm">
              <AlertTriangle className="w-5 h-5 text-[var(--pop-coral)] shrink-0" />
              <p className="text-[var(--text-primary)]">
                <strong>Alerta de Caixa Negativo:</strong> projeção de vale em{' '}
                <span className="tabular-nums font-bold">
                  {flowHub.calendarCashflow.firstValleyDate}
                </span>{' '}
                chegando a{' '}
                <span className="tabular-nums font-bold text-[var(--pop-coral)]">
                  {formatBRL(
                    flowHub.calendarCashflow.lowestProjectedBalanceCents,
                  )}
                </span>
                .
              </p>
            </div>
          )}

          <BentoCard
            title="Livro-Razão Unificado"
            subtitle={`Extrato consolidado da competência ${targetMonth}`}
            rightAction={
              <div className="flex items-center gap-1">
                {([3, 6, 12, 24] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setForecastHorizonMonths(h)}
                    aria-pressed={forecastHorizonMonths === h}
                    className={`min-h-[34px] px-2.5 rounded-full text-xs font-bold tabular-nums cursor-pointer ${
                      forecastHorizonMonths === h
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {h}m
                  </button>
                ))}
              </div>
            }
          >
            {flowHub.ledgerEntries.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] py-4">
                Sem movimentações registradas nesta competência.
              </p>
            ) : (
              <ul className="space-y-2">
                {flowHub.ledgerEntries.slice(0, 14).map((entry) => {
                  const needsTriage =
                    entry.sourceKind === 'transaction' &&
                    entry.triageStatus !== 'verified';
                  return (
                    <li
                      key={entry.id}
                      className="bento-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {entry.description}
                          </span>
                          {entry.badgeLabel && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
                              {entry.badgeLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {entry.date} · {entry.paymentMethod.toUpperCase()}
                          {needsTriage ? ' · Aguardando triagem' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                            entry.flowDirection === 'inflow'
                              ? 'text-[var(--pop-emerald)]'
                              : entry.flowDirection === 'neutral_transfer'
                                ? 'text-[var(--text-secondary)]'
                                : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {entry.flowDirection === 'inflow' ? '+' : ''}{' '}
                          {formatBRL(entry.effectiveAmountCents)}
                        </span>

                        {needsTriage && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                resolveTransactionTriage(entry.id, 'verify')
                              }
                              aria-label={`Confirmar lançamento ${entry.description}`}
                              className="min-h-[34px] px-2.5 rounded-full bg-[var(--pop-emerald)]/15 text-[var(--pop-emerald)] text-xs font-bold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                resolveTransactionTriage(
                                  entry.id,
                                  'discard_duplicate',
                                )
                              }
                              aria-label={`Descartar duplicidade ${entry.description}`}
                              className="min-h-[34px] px-2.5 rounded-full bg-[var(--pop-coral)]/15 text-[var(--pop-coral)] text-xs font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </BentoCard>
        </div>
      )}

      {/* 3. CRÉDITO & PARCELAMENTO INTELIGENTE */}
      {activeDestination === 'credit' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div data-testid="credit-invoice-total">
              <StatPill
                label="Fatura do Ciclo"
                value={formatBRL(credit.tripartiteSummary.totalInvoiceCents)}
                hint={`Disponível: ${formatBRL(credit.tripartiteSummary.availableLimitCents)}`}
                tone="marigold"
              />
            </div>
            <StatPill
              label="Teto de Parcelas"
              value={`${credit.capHorizon.currentCommitmentPercent.toFixed(1)}%`}
              deltaLabel={`Meta ${credit.capHorizon.installmentCapPercent}%`}
              hint={`Pico 12m: ${credit.capHorizon.maxCommitmentPercent.toFixed(1)}%`}
              tone={
                credit.capHorizon.currentCommitmentPercent >
                credit.capHorizon.installmentCapPercent
                  ? 'coral'
                  : 'emerald'
              }
            />
            <StatPill
              label="Score do Cartão"
              value={`${credit.creditScore.score}/100`}
              deltaLabel={credit.creditScore.gradeLabel}
              hint={
                credit.creditScore.showFragmentationAlert
                  ? `${credit.creditScore.fragmentedCount} micro-parcelas`
                  : 'Boa saúde no crédito'
              }
              tone={credit.creditScore.score >= 70 ? 'emerald' : 'marigold'}
            />
            <StatPill
              label="Carnês Ativos"
              value={String(credit.activeCarnets.length)}
              hint="Ocorrência única em memória"
              tone="cobalt"
            />
          </div>

          <BentoCard
            title="Raio-X Tripartite da Fatura"
            subtitle="Decomposição exata entre herança de parcelas antigas, novas 1/N e gastos à vista"
            rightAction={
              <button
                type="button"
                onClick={() => openOmni('installment_purchase')}
                className="min-h-[40px] px-4 rounded-full bg-[var(--pop-pink)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Simular / Parcelar</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
              <StatPill
                label="1. Herança de Parcelas"
                value={formatBRL(credit.tripartiteSummary.oldInstallmentsCents)}
                deltaLabel={`${credit.tripartiteSummary.oldPercent.toFixed(0)}%`}
                tone="coral"
              />
              <StatPill
                label="2. Parcelas Novas (1/N)"
                value={formatBRL(credit.tripartiteSummary.newInstallmentsCents)}
                deltaLabel={`${credit.tripartiteSummary.newPercent.toFixed(0)}%`}
                tone="marigold"
              />
              <StatPill
                label="3. Compras À Vista"
                value={formatBRL(credit.tripartiteSummary.spotCreditCents)}
                deltaLabel={`${credit.tripartiteSummary.spotPercent.toFixed(0)}%`}
                tone="cobalt"
              />
            </div>

            {credit.activeCarnets.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Nenhum parcelamento ativo no cartão para esta visão.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {credit.activeCarnets.map((carnet) => (
                  <li
                    key={carnet.purchase.id}
                    className="bento-subcard px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {carnet.purchase.description}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        Parcela{' '}
                        {carnet.currentInstallmentNumber ?? 'Futura'}/
                        {carnet.purchase.installmentCount} · Restam{' '}
                        {carnet.remainingInstallments}x (
                        {formatBRL(carnet.remainingBalanceCents)})
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                        {formatBRL(carnet.nextSliceCents)}/mês
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          anticipateInstallment(carnet.purchase.id, 1, 0)
                        }
                        className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--pop-lime)] cursor-pointer whitespace-nowrap"
                      >
                        Antecipar 1x
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>
        </div>
      )}

      {/* 4. PLANTÕES MÉDICOS & PROTOCOLO X */}
      {activeDestination === 'wealth_medical' && (
        <div className="space-y-5">
          {visibilityFlags.showMedicalModule && (
            <BentoCard
              title="Plantões Médicos & Cofre Tributário"
              subtitle="Competência vs. Caixa: plantões futuros nunca inflam o Saldo Livre antes da conciliação"
              rightAction={
                <button
                  type="button"
                  onClick={() => openOmni('medical_shift')}
                  className="min-h-[40px] px-4 rounded-full bg-[var(--pop-violet)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Stethoscope className="w-4 h-4" />
                  <span>Novo Plantão</span>
                </button>
              }
            >
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <div data-testid="medical-em-transito">
                  <StatPill
                    label="Em Trânsito"
                    value={formatBRL(medical.emTransitoCents)}
                    hint={`${medical.shiftsSummary.pendingReceivableCount} a receber`}
                    tone="marigold"
                  />
                </div>
                <StatPill
                  label="Cofre Tributário"
                  value={formatBRL(medical.taxReserveVaultCents)}
                  hint="Segregado dos recebidos"
                  tone="violet"
                />
                <StatPill
                  label="Líquido Conciliado"
                  value={formatBRL(medical.shiftsSummary.receivedNetCents)}
                  hint={`${medical.shiftsSummary.paidReconciledCount} pagos`}
                  tone="emerald"
                />
                <StatPill
                  label="Break-Even Carreira"
                  value={`${medical.careerBreakEven.completedOrPaidShiftsCount}/${medical.careerBreakEven.minimumShiftsPerMonth}`}
                  hint={`Custos: ${formatBRL(medical.careerBreakEven.totalMonthlyCareerCostCents)}`}
                  tone={
                    medical.careerBreakEven.isBreakEvenReached
                      ? 'emerald'
                      : 'cobalt'
                  }
                />
              </div>

              {monthMedicalShifts.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  Nenhum plantão registrado em {targetMonth}.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {monthMedicalShifts.map((shift) => (
                    <li
                      key={shift.id}
                      className="bento-subcard px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {shift.hospitalName} · {shift.durationHours}h
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {shift.date} · Bruto{' '}
                          {formatBRL(shift.grossAmountCents)} ·{' '}
                          {SHIFT_STATUS_LABEL[shift.status]}
                        </p>
                      </div>

                      {shift.status !== 'paid_reconciled' ? (
                        <button
                          type="button"
                          onClick={() =>
                            transitionMedicalShiftStatus(
                              shift.id,
                              shift.status === 'scheduled'
                                ? 'completed_pending'
                                : 'paid_reconciled',
                            )
                          }
                          className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          {shift.status === 'scheduled'
                            ? 'Marcar Realizado'
                            : 'Conciliar Pagamento'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--pop-emerald)]">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {formatBRL(shift.netReceivedCents ?? 0)} líquido
                          </span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </BentoCard>
          )}

          <BentoCard
            title="Protocolo X · Escudo Patrimonial & 3 Potes"
            subtitle={wealth.shieldStatus.phaseLabel}
            rightAction={
              <button
                type="button"
                onClick={() => executeWindfallSplit(50000, [50, 30, 20])}
                className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Ratear +R$ 500</span>
              </button>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
              <div className="bento-subcard p-4 flex items-center">
                <JuntoMascot
                  mood={wealth.shieldStatus.mascotMood}
                  size="sm"
                  headline={`${wealth.shieldStatus.shieldedMonths.toFixed(1)} meses`}
                  message={`Meta: ${wealth.shieldStatus.targetMonths} meses de custo essencial`}
                />
              </div>
              <div data-testid="wealth-total">
                <StatPill
                  label="Patrimônio Total"
                  value={formatBRL(wealth.shieldStatus.totalWealthCents)}
                  hint={`Rendimento: ${formatBRL(wealth.shieldStatus.totalMarketYieldCents)}`}
                  tone="lime"
                  className="h-full"
                />
              </div>
              <StatPill
                label="Pote 1 · Escudo"
                value={formatBRL(wealth.shieldStatus.shieldBalanceCents)}
                deltaLabel={`${wealth.shieldStatus.coveragePercent.toFixed(0)}%`}
                tone={
                  wealth.shieldStatus.isShieldFloorBreached
                    ? 'coral'
                    : 'emerald'
                }
              />
              <StatPill
                label="Potes 2 & 3 · Sonhos + Liberdade"
                value={formatBRL(
                  wealth.shieldStatus.dreamsBalanceCents +
                    wealth.shieldStatus.freedomBalanceCents,
                )}
                hint="Metas e longo prazo"
                tone="cobalt"
              />
            </div>
          </BentoCard>
        </div>
      )}

      {/* 5. HUB DO CASAL & AJUSTES */}
      {activeDestination === 'couple_hub' && (
        <div className="space-y-5">
          {visibilityFlags.showCoupleFeatures && (
            <BentoCard
              title="Equalização do Casal & Modo Copiloto"
              subtitle={`Competência ${targetMonth} · Rateio automático sem atritos`}
              rightAction={
                <button
                  type="button"
                  onClick={handleCopyCopilot}
                  className="min-h-[40px] px-4 rounded-full bg-[var(--pop-pink)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-4 h-4" />
                  <span>
                    {copiedCopilot
                      ? 'Copiado para WhatsApp!'
                      : 'Copiar Resumo WhatsApp'}
                  </span>
                </button>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <StatPill
                  label="Total Compartilhado"
                  value={formatBRL(couple.equalization.totalSharedExpenseCents)}
                  tone="cobalt"
                />
                <StatPill
                  label={partnerA?.name ?? 'Parceiro A'}
                  value={formatBRL(couple.equalization.partnerAPaidCents)}
                  hint="Pago no mês"
                  tone="lime"
                />
                <StatPill
                  label={partnerB?.name ?? 'Parceiro B'}
                  value={formatBRL(couple.equalization.partnerBPaidCents)}
                  hint="Pago no mês"
                  tone="emerald"
                />
              </div>

              <div className="bento-subcard p-4 text-sm text-[var(--text-primary)] mb-4">
                {couple.equalization.settlementAmountCents === 0 ||
                couple.equalization.debtorRole === 'settled' ? (
                  <p>As contas compartilhadas do mês estão quitadas entre vocês.</p>
                ) : (
                  <p>
                    <strong>Acerto do Mês:</strong>{' '}
                    {couple.equalization.debtorRole === 'partnerA'
                      ? partnerA?.name ?? 'Parceiro A'
                      : partnerB?.name ?? 'Parceiro B'}{' '}
                    transfere{' '}
                    <strong className="tabular-nums text-[var(--pop-lime)]">
                      {formatBRL(couple.equalization.settlementAmountCents)}
                    </strong>{' '}
                    para{' '}
                    {couple.equalization.creditorRole === 'partnerA'
                      ? partnerA?.name ?? 'Parceiro A'
                      : partnerB?.name ?? 'Parceiro B'}
                    .
                  </p>
                )}
              </div>

              {couple.agreements.length > 0 && (
                <ul className="space-y-2">
                  {couple.agreements.map((agr) => (
                    <li
                      key={agr.id}
                      className="bento-subcard px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {agr.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {agr.description}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] whitespace-nowrap">
                        {agr.valueLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </BentoCard>
          )}

          <BentoCard
            title="Configurações & Dados Local-First"
            subtitle="Progressive Disclosure e portabilidade completa em JSON"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Nível de Experiência
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Alterne entre Essencial (enxuto) e Avançado (Simulador VPL e
                  detalhes dos 3 Potes).
                </p>
              </div>

              <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => switchExperienceTier('essential')}
                  aria-pressed={state.household.experienceTier === 'essential'}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                    state.household.experienceTier === 'essential'
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Essencial
                </button>
                <button
                  type="button"
                  onClick={() => switchExperienceTier('advanced')}
                  aria-pressed={state.household.experienceTier === 'advanced'}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                    state.household.experienceTier === 'advanced'
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Avançado
                </button>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportJSON}
                className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exportar Backup JSON</span>
              </button>

              <button
                type="button"
                onClick={handleClearStorage}
                className="min-h-[42px] px-4 rounded-full bg-[var(--pop-coral)]/15 border border-[var(--pop-coral)]/40 text-xs font-bold text-[var(--pop-coral)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpar LocalStorage</span>
              </button>
            </div>
          </BentoCard>
        </div>
      )}

      {/* Drawers & Feedbacks Universais */}
      <OmniInputDrawer />
      <NotificationDrawer />
      <ToastFeedback />

      {/* Resumo Contextual do Assistente (Baseado exclusivamente no snapshot) */}
      {isAssistantOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assistant-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-[var(--pop-pink)]" />
                <h2
                  id="assistant-modal-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                >
                  Assistente Juntô
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                aria-label="Fechar assistente"
                className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bento-subcard p-4 space-y-2 text-xs sm:text-sm text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Leitura ao vivo do seu ciclo ({targetMonth}):
              </p>
              <p>
                • Livre para gastar:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatBRL(cockpit.safeToSpend.safeToSpendCents)}
                </strong>
              </p>
              <p>
                • Fatura atual:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatBRL(credit.tripartiteSummary.totalInvoiceCents)}
                </strong>{' '}
                (Teto {credit.capHorizon.currentCommitmentPercent.toFixed(1)}%)
              </p>
              <p>
                • Escudo Patrimonial:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {wealth.shieldStatus.shieldedMonths.toFixed(1)} meses
                </strong>
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setAssistantOpen(false);
                  setActiveDestination('credit');
                }}
                className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                Ver Crédito
              </button>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="min-h-[42px] px-5 rounded-full bg-[var(--pop-pink)] text-[#141518] font-bold text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <FinanceProvider>
      <JuntoWorkspace />
    </FinanceProvider>
  );
}
