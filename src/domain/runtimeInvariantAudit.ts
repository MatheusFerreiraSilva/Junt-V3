import type {
  AlertUserState,
  AllowanceMode,
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  MonthKey,
  PlannedExpenseConfirmation,
  TransactionType,
} from '../types/finance';
import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type FirePortfolioState,
  type FireTaxCollectionMode,
} from '../types/fire';
import { safeAdd, safeSub } from '../utils/currency';
import { selectCockpitData } from './domainSelectors';
import {
  createDefaultFirePortfolioState,
  sumPillarTargetWeightsBps,
} from './firePortfolioDefaults';
import {
  isFamilyPoolMode,
  normalizeAndValidateSplitPayments,
} from './familyPoolHelpers';
import {
  buildUnifiedNetWorth,
  sumPendingFireContributionsCents,
} from './freedomFireBridge';
import { resolveHouseholdPartners } from './unifiedLedger';
import {
  buildInvoiceReserveKey,
  buildInvoiceReserveSummary,
  buildPlannedExpenseKey,
} from './spendingTruthEngine';
import type { AllowanceMonthlySummary } from './allowanceEngine';
import type { UpcomingAndAlertsReport } from './upcomingAndAlertsEngine';
import {
  DEFAULT_MIN_HISTORY_COUNT,
  isValidLocalDate,
  resolveShiftReceivableState,
  type PayerReliabilityProfile,
  type RiskAdjustedReceivablesForecast,
} from './payerReliabilityEngine';
import {
  MAX_OFFLINE_QUEUE_ITEMS,
  SW_BYPASS_HOSTS,
  compactOfflineQueueEntries,
  resolveEffectiveMotionMode,
  shouldBypassSwRequestPolicy,
  type A11yPreferences,
  type MedicalReadinessSummary,
  type OfflineQueueLikeEntry,
} from './medicalA11yPwaHelpers';
import { auditShieldLiquidityGuard } from './wealthProjectionEngine';

export interface RuntimeLawAuditItem {
  lawNumber: number;
  title: string;
  passed: boolean;
  detail: string;
}

export type InvariantCheckResult = RuntimeLawAuditItem;

export interface RuntimeInvariantAuditReport {
  allPassed: boolean;
  passedCount: number;
  totalLaws: number;
  laws: RuntimeLawAuditItem[];
}

const ZERO_SUM_TX_TYPES: ReadonlySet<TransactionType> = new Set([
  'internal_transfer',
  'invoice_payment',
  'vault_reserve',
  'pot_movement',
]);

function isFiniteInt(value: number | undefined): boolean {
  if (value === undefined) return true;
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value)
  );
}

export interface FreedomFireBridgeAuditResult {
  passed: boolean;
  canonicalPot3Cents: number;
  inTransitToFireCents: number;
  totalNetWorthCents: number;
  hasDuplicateIdempotencyKeys: boolean;
  issues: string[];
}

/**
 * Regra V3-04 (Liberdade = Carteira FIRE):
 * - Patrimônio oficial = pot1 + pot2 + canonicalPot3Cents (sem dupla contagem com Pote 3 antigo).
 * - Fila de aportes pendentes com inteiros >= 0 e `idempotencyKey` únicas.
 * - Registro de migração (se existir) em inteiros finitos e com `gapCents === fireValue - legacyBackup`.
 */
export function auditFreedomFireBridgeRule(
  state: DomainSnapshotInput,
  firePortfolioState?: FirePortfolioState,
): FreedomFireBridgeAuditResult {
  const fire = firePortfolioState ?? createDefaultFirePortfolioState();
  const pot1 = state.pots.find((p) => p.pillar === 'shield_p1')?.balanceCents ?? 0;
  const pot2 = state.pots.find((p) => p.pillar === 'dreams_p2')?.balanceCents ?? 0;
  const pot3Legacy =
    state.pots.find((p) => p.pillar === 'freedom_p3')?.balanceCents ?? 0;
  const queue =
    state.pendingFireContributions ?? fire.pendingFireContributions ?? [];
  const migration = state.pot3FireMigration ?? fire.pot3FireMigration ?? null;

  const issues: string[] = [];
  const seenKeys = new Set<string>();
  let hasDuplicateIdempotencyKeys = false;

  for (const item of queue) {
    const key = item.idempotencyKey?.trim();
    if (!key) {
      issues.push('Aporte pendente sem idempotencyKey.');
    } else if (seenKeys.has(key)) {
      hasDuplicateIdempotencyKeys = true;
      issues.push(`Chave duplicada na fila: ${key}`);
    } else {
      seenKeys.add(key);
    }
    if (!isFiniteInt(item.amountCents) || item.amountCents <= 0 || Object.is(item.amountCents, -0)) {
      issues.push(`Aporte pendente com valor inválido: ${item.id}`);
    }
  }

  if (migration) {
    const legacyOk =
      isFiniteInt(migration.pot3LegacyBackupCents) &&
      migration.pot3LegacyBackupCents >= 0 &&
      !Object.is(migration.pot3LegacyBackupCents, -0);
    const fireOk =
      isFiniteInt(migration.fireValueAtCheckCents) &&
      migration.fireValueAtCheckCents >= 0 &&
      !Object.is(migration.fireValueAtCheckCents, -0);
    const gapOk =
      isFiniteInt(migration.gapCents) &&
      !Object.is(migration.gapCents, -0) &&
      migration.gapCents ===
        migration.fireValueAtCheckCents - migration.pot3LegacyBackupCents;
    if (!legacyOk || !fireOk || !gapOk) {
      issues.push('Registro de migração Liberdade ↔ Carteira FIRE inconsistente.');
    }
  }

  const inTransitToFireCents = sumPendingFireContributionsCents(queue);
  const unified = buildUnifiedNetWorth({
    pot1ShieldCents: pot1,
    pot2DreamsCents: pot2,
    pot3LegacyCents: pot3Legacy,
    firePortfolio: fire,
    pendingFireContributionsCents: inTransitToFireCents,
    profileMode: state.household.profileMode,
  });

  if (
    unified.totalNetWorthCents !==
    unified.pot1ShieldCents + unified.pot2DreamsCents + unified.canonicalPot3Cents
  ) {
    issues.push('Patrimônio oficial violou soma sem dupla contagem.');
  }

  return {
    passed: issues.length === 0,
    canonicalPot3Cents: unified.canonicalPot3Cents,
    inTransitToFireCents: unified.inTransitToFireCents,
    totalNetWorthCents: unified.totalNetWorthCents,
    hasDuplicateIdempotencyKeys,
    issues,
  };
}

export interface SpendingTruthAuditResult {
  passed: boolean;
  plannedConfirmationsCount: number;
  invoiceReservesCount: number;
  issues: string[];
}

/**
 * Regra V3-08 (Protocolo 19 — Gasto Real, Gasto Programado e Guardado para Fatura):
 * - Confirmações de gasto programado com chave `${ruleId}:${monthKey}`, centavos inteiros >= 0 sem `-0` e data local `AAAA-MM-DD`.
 * - Reservas "Guardado para fatura" em centavos inteiros >= 0 sem `-0` e conservação `effective + remaining === totalInvoice`.
 */
export function auditSpendingTruthRule(
  state: DomainSnapshotInput,
  targetMonth: string,
): SpendingTruthAuditResult {
  const issues: string[] = [];
  const confirmations = state.plannedExpenseConfirmations ?? {};
  const reserves = state.invoiceReserves ?? {};
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

  for (const [mapKey, entry] of Object.entries(confirmations)) {
    const expectedKey = buildPlannedExpenseKey(entry.ruleId, entry.monthKey);
    if (mapKey !== expectedKey || entry.key !== expectedKey) {
      issues.push(`Chave inconsistente em gasto programado: ${mapKey}`);
    }
    if (
      !isFiniteInt(entry.estimatedAmountCents) ||
      entry.estimatedAmountCents < 0 ||
      Object.is(entry.estimatedAmountCents, -0)
    ) {
      issues.push(`Valor previsto inválido em ${mapKey}`);
    }
    if (
      entry.confirmedAmountCents !== undefined &&
      (!isFiniteInt(entry.confirmedAmountCents) ||
        entry.confirmedAmountCents < 0 ||
        Object.is(entry.confirmedAmountCents, -0))
    ) {
      issues.push(`Valor confirmado inválido em ${mapKey}`);
    }
    if (
      entry.confirmedAtDateLocal &&
      !dateRegex.test(entry.confirmedAtDateLocal)
    ) {
      issues.push(`Data local inválida em ${mapKey}`);
    }
  }

  for (const [mapKey, entry] of Object.entries(reserves)) {
    const expectedKey = buildInvoiceReserveKey(entry.creditCardId, entry.monthKey);
    if (mapKey !== expectedKey || entry.key !== expectedKey) {
      issues.push(`Chave inconsistente em guardado para fatura: ${mapKey}`);
    }
    if (
      !isFiniteInt(entry.reservedAmountCents) ||
      entry.reservedAmountCents < 0 ||
      Object.is(entry.reservedAmountCents, -0)
    ) {
      issues.push(`Valor guardado inválido em ${mapKey}`);
    }
    if (entry.updatedAtDateLocal && !dateRegex.test(entry.updatedAtDateLocal)) {
      issues.push(`Data local inválida em reserva de fatura: ${mapKey}`);
    }
  }

  const reserveSummary = buildInvoiceReserveSummary({
    creditCards: state.creditCards,
    accounts: state.accounts,
    transactions: state.transactions,
    installments: state.installments,
    invoiceReserves: reserves,
    targetMonth,
    scope: 'couple',
    household: state.household,
  });

  if (
    reserveSummary.effectiveReservedCents +
      reserveSummary.remainingToCoverCents !==
    reserveSummary.totalInvoiceCents
  ) {
    issues.push(
      'Conservação de Guardado para fatura violada (coberto + restante ≠ total).',
    );
  }
  if (reserveSummary.safeToSpendExtraDeductionCents !== 0) {
    issues.push('Dupla contagem detectada em Guardado para fatura.');
  }

  return {
    passed: issues.length === 0,
    plannedConfirmationsCount: Object.keys(confirmations).length,
    invoiceReservesCount: Object.keys(reserves).length,
    issues,
  };
}

export interface UpcomingAndAlertsAuditResult {
  passed: boolean;
  uniqueAlertKeysCount: number;
  uniqueEventKeysCount: number;
  unreadCount: number;
  issues: string[];
}

function isStrictNonNegativeIntNoNegZero(value: number | undefined): boolean {
  if (value === undefined) return true;
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    !Object.is(value, -0) &&
    value >= 0
  );
}

/**
 * Regra V3-06 (Protocolo 20 — Próximos dias, Calendário Local & Sino de Avisos):
 * - Chaves `alert.key` e `event.id` estritamente únicas.
 * - Datas em formato local `AAAA-MM-DD`, zero `NaN` / `Infinity` / `-0`.
 * - Gastos programados `'confirmed'` ou `'skipped'` não emitem alerta pendente (`planned_eve` / `planned_post_day_x`).
 * - Avisos `'dismissed'` ou `'snoozed'` para data futura nunca entram em `unreadAlertsCount`.
 * - Plantões médicos têm impacto estritamente zero no `SafeToSpend`.
 */
export function auditUpcomingAndAlertsRule(
  report: UpcomingAndAlertsReport,
  options?: {
    confirmations?: Record<string, PlannedExpenseConfirmation>;
    alertUserStates?: Record<string, AlertUserState>;
  },
): UpcomingAndAlertsAuditResult {
  const issues: string[] = [];
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

  if (!dateRegex.test(report.todayLocal)) {
    issues.push(`Data local inválida em todayLocal: ${report.todayLocal}`);
  }
  if (!dateRegex.test(report.windowEndDateLocal)) {
    issues.push(`Data local inválida em windowEndDateLocal: ${report.windowEndDateLocal}`);
  }

  if (
    !isStrictNonNegativeIntNoNegZero(report.safeToSpendImpactFromShiftsCents) ||
    report.safeToSpendImpactFromShiftsCents !== 0
  ) {
    issues.push('Plantões médicos não podem impactar o SafeToSpend (exigido: 0).');
  }

  if (!isStrictNonNegativeIntNoNegZero(report.overduePlannedCount)) {
    issues.push('overduePlannedCount inválido (deve ser inteiro >= 0 sem -0).');
  }
  if (!isStrictNonNegativeIntNoNegZero(report.unreadAlertsCount)) {
    issues.push('unreadAlertsCount inválido (deve ser inteiro >= 0 sem -0).');
  }

  const seenAlertKeys = new Set<string>();
  const confirmations = options?.confirmations ?? {};
  const userStates = options?.alertUserStates ?? {};

  for (const alert of report.alerts) {
    if (!alert.key || seenAlertKeys.has(alert.key)) {
      issues.push(`alertKey duplicada ou vazia: ${alert.key}`);
    } else {
      seenAlertKeys.add(alert.key);
    }

    if (!dateRegex.test(alert.dateLocal)) {
      issues.push(`Data local inválida no aviso ${alert.key}: ${alert.dateLocal}`);
    }

    if (!isStrictNonNegativeIntNoNegZero(alert.amountCents)) {
      issues.push(`amountCents inválido no aviso ${alert.key}`);
    }

    if (alert.kind === 'shift_expected_day' && alert.impactsSafeToSpend) {
      issues.push(`Aviso de plantão ${alert.key} marcou impactsSafeToSpend=true.`);
    }

    if (
      (alert.kind === 'planned_eve' || alert.kind === 'planned_post_day_x') &&
      alert.ruleId
    ) {
      const confKey = buildPlannedExpenseKey(alert.ruleId, alert.monthKey);
      const conf = confirmations[confKey];
      if (conf && (conf.status === 'confirmed' || conf.status === 'skipped')) {
        issues.push(
          `Gasto programado ${conf.status} (${confKey}) emitiu alerta pendente ${alert.key}.`,
        );
      }
    }

    const userState = userStates[alert.key];
    if (userState && !alert.isRead && !alert.isSnoozed && !alert.isDismissed) {
      if (userState.status === 'dismissed') {
        issues.push(`Aviso dispensado (${alert.key}) contabilizado como não lido.`);
      } else if (
        userState.status === 'snoozed' &&
        userState.snoozedUntilDateLocal &&
        userState.snoozedUntilDateLocal > report.todayLocal
      ) {
        issues.push(`Aviso adiado no futuro (${alert.key}) contabilizado como não lido.`);
      }
    }
  }

  const expectedUnread = report.alerts.filter(
    (a) => !a.isRead && !a.isSnoozed && !a.isDismissed,
  ).length;
  if (report.unreadAlertsCount !== expectedUnread) {
    issues.push(
      `unreadAlertsCount divergente (${report.unreadAlertsCount} ≠ ${expectedUnread}).`,
    );
  }

  const seenEventKeys = new Set<string>();
  for (const event of report.upcomingItems) {
    if (!event.id || seenEventKeys.has(event.id)) {
      issues.push(`eventKey duplicada ou vazia: ${event.id}`);
    } else {
      seenEventKeys.add(event.id);
    }

    if (!dateRegex.test(event.dateLocal)) {
      issues.push(`Data local inválida no evento ${event.id}: ${event.dateLocal}`);
    }

    if (!isStrictNonNegativeIntNoNegZero(event.amountCents)) {
      issues.push(`amountCents inválido no evento ${event.id}`);
    }

    if (!Number.isInteger(event.daysFromToday) || Object.is(event.daysFromToday, -0)) {
      issues.push(`daysFromToday inválido no evento ${event.id}`);
    }

    if (event.kind === 'medical_shift' && event.impactsSafeToSpend) {
      issues.push(`Evento de plantão ${event.id} marcou impactsSafeToSpend=true.`);
    }
  }

  for (const dateKey of Object.keys(report.calendarMarkersByDate)) {
    if (!dateRegex.test(dateKey)) {
      issues.push(`Chave de data inválida no calendário: ${dateKey}`);
    }
  }

  return {
    passed: issues.length === 0,
    uniqueAlertKeysCount: seenAlertKeys.size,
    uniqueEventKeysCount: seenEventKeys.size,
    unreadCount: report.unreadAlertsCount,
    issues,
  };
}

export interface AllowanceAuditResult {
  passed: boolean;
  mode: AllowanceMode;
  effectivePoolCents: number;
  allocatedTotalCents: number;
  netSafeToSpendDeductionCents: number;
  issues: string[];
}

/**
 * Regra V3-07 (Etapa V3-11 — Mesada Opcional & Conservação):
 * - Quando `mode === 'off'`: bolo efetivo = 0 e dedução = 0.
 * - Conservação exata: `sum(partner.allocatedCents) === effectivePoolCents`.
 * - Carryover nunca negativo e limitado a `rolloverCapPerPartnerCents` em `accumulate_capped`.
 * - Zero dupla contagem com `Guardado para fatura`.
 * - Zero `NaN`, `Infinity`, `-0` ou fração.
 */
export function auditAllowanceRule(
  summary: AllowanceMonthlySummary,
  options?: {
    state?: DomainSnapshotInput;
    targetMonth?: MonthKey;
  },
): AllowanceAuditResult {
  const issues: string[] = [];

  const intsToCheck = [
    summary.desiredPoolCents,
    summary.effectivePoolCents,
    summary.shortfallCents,
    summary.totals.allocatedCents,
    summary.totals.carryoverInCents,
    summary.totals.availableBudgetCents,
    summary.totals.spentCents,
    summary.totals.remainingCents,
    summary.totals.overageCents,
    summary.totals.projectedCarryoverOutCents,
    summary.totals.projectedReturnedToSurplusCents,
    summary.safeToSpendImpact.reservedUnspentAllowanceCents,
    summary.safeToSpendImpact.invoiceEffectiveReservedCents,
    summary.safeToSpendImpact.eligibleCreditAllowanceSpentCents,
    summary.safeToSpendImpact.creditAlreadyReservedOverlapCents,
    summary.safeToSpendImpact.netSafeToSpendDeductionCents,
    summary.safeToSpendImpact.safeToSpendBeforeAllowanceCents,
    summary.safeToSpendImpact.safeToSpendAfterAllowanceCents,
    summary.unallocatedSurplusCents,
  ];

  if (!intsToCheck.every((v) => isStrictNonNegativeIntNoNegZero(v))) {
    issues.push('Resumo da Mesada contém valor negativo, fracionário, NaN ou -0.');
  }

  let allocatedTotalCents = 0;
  for (const p of summary.partners) {
    const pInts = [
      p.allocatedCents,
      p.carryoverInCents,
      p.availableBudgetCents,
      p.spentCents,
      p.spentCashOrDebitCents,
      p.spentCreditSpotCents,
      p.spentCreditInstallmentCents,
      p.remainingCents,
      p.overageCents,
      p.projectedCarryoverOutCents,
      p.projectedReturnedToSurplusCents,
    ];
    if (!pInts.every((v) => isStrictNonNegativeIntNoNegZero(v))) {
      issues.push(`Parceiro ${p.partnerId} contém valor inválido na Mesada.`);
    }
    allocatedTotalCents = safeAdd(allocatedTotalCents, p.allocatedCents);

    if (
      summary.mode === 'optional_enabled' &&
      summary.config.rolloverPolicy === 'accumulate_capped' &&
      p.projectedCarryoverOutCents > summary.config.rolloverCapPerPartnerCents
    ) {
      issues.push(`Carryover de ${p.partnerId} excedeu rolloverCapPerPartnerCents.`);
    }
    if (
      summary.mode === 'optional_enabled' &&
      p.overageCents > 0 &&
      p.projectedCarryoverOutCents !== 0
    ) {
      issues.push(`Estouro de ${p.partnerId} gerou carryover diferente de 0.`);
    }
  }

  if (summary.mode === 'off') {
    if (
      summary.effectivePoolCents !== 0 ||
      allocatedTotalCents !== 0 ||
      summary.safeToSpendImpact.reservedUnspentAllowanceCents !== 0 ||
      summary.safeToSpendImpact.netSafeToSpendDeductionCents !== 0
    ) {
      issues.push('Mesada com mode="off" deve ter impacto estritamente zero.');
    }
  } else {
    if (allocatedTotalCents !== summary.effectivePoolCents) {
      issues.push(
        `Conservação da Mesada violada: soma=${allocatedTotalCents} ≠ efetivo=${summary.effectivePoolCents}.`,
      );
    }
    if (summary.effectivePoolCents > summary.surplus.availableSurplusCents) {
      issues.push('effectivePoolCents excedeu availableSurplusCents.');
    }
  }

  if (!summary.safeToSpendImpact.isDoubleCountingBlocked) {
    issues.push('Trava anti-dupla contagem da Mesada não está ativa.');
  }
  if (
    summary.safeToSpendImpact.netSafeToSpendDeductionCents >
    summary.safeToSpendImpact.reservedUnspentAllowanceCents
  ) {
    issues.push('Dedução líquida da Mesada excedeu a reserva ainda não gasta.');
  }
  if (
    summary.safeToSpendImpact.netSafeToSpendDeductionCents >
    summary.surplus.availableSurplusCents
  ) {
    issues.push('Dedução líquida da Mesada excedeu a sobra disponível.');
  }

  if (options?.state) {
    const carryovers = options.state.allowanceCarryoverByMonth ?? {};
    for (const [mKey, ledger] of Object.entries(carryovers)) {
      if (!isStrictNonNegativeIntNoNegZero(ledger.returnedToSurplusCents)) {
        issues.push(`returnedToSurplusCents inválido em carryover ${mKey}.`);
      }
      for (const [pid, val] of Object.entries(ledger.byPartnerId ?? {})) {
        if (!isStrictNonNegativeIntNoNegZero(val)) {
          issues.push(`Carryover inválido para ${pid} em ${mKey}.`);
        }
      }
    }

    const monthFilter = options.targetMonth ?? summary.monthKey;
    const excludedSum = (options.state.transactions ?? [])
      .filter(
        (tx) =>
          tx.monthKey === monthFilter &&
          Boolean(tx.allowancePartnerId) &&
          tx.type !== 'expense',
      )
      .reduce((acc, tx) => safeAdd(acc, Math.max(0, tx.amountCents)), 0);
    if (excludedSum > 0 && summary.totals.spentCents === excludedSum) {
      issues.push('Tipo de transação não-despesa contabilizado no gasto da Mesada.');
    }
  }

  return {
    passed: issues.length === 0,
    mode: summary.mode,
    effectivePoolCents: summary.effectivePoolCents,
    allocatedTotalCents,
    netSafeToSpendDeductionCents:
      summary.safeToSpendImpact.netSafeToSpendDeductionCents,
    issues,
  };
}

export interface PayerReliabilityAuditResult {
  passed: boolean;
  checkedShiftsCount: number;
  checkedProfilesCount: number;
  issues: string[];
}

/**
 * Regra V3-08 (Etapa V3-13 · Protocolo 22 — Pagadores, Atrasos e Honestidade de Caixa):
 * - Conservação exata por plantão: `receivedCents + remainingCents === netExpectedCents`.
 * - Plantões não pagos (`scheduled`, `completed_pending`, `overdue`, `partial`, `disputed`) nunca inflam o SafeToSpend.
 * - Taxas em bps válidas (`0..10000`), `onTimeRateBps + lateRateBps === 10000` e `reliabilityScore` em `0..100` (ou `null`).
 * - Anti-viés: `settledOrDueCount < 3` implica estritamente `tier === 'insufficient_history'` e `reliabilityScore === null`.
 * - Datas em calendário local `AAAA-MM-DD`, zero `NaN`, `Infinity` ou `-0`.
 */
export function auditPayerReliabilityRule(
  state: DomainSnapshotInput,
  todayLocal: string,
  options?: {
    profiles?: readonly PayerReliabilityProfile[];
    forecast?: RiskAdjustedReceivablesForecast;
    minHistoryCount?: number;
  },
): PayerReliabilityAuditResult {
  const issues: string[] = [];
  const minHistoryCount = options?.minHistoryCount ?? DEFAULT_MIN_HISTORY_COUNT;

  if (!isValidLocalDate(todayLocal)) {
    issues.push(`Data local inválida em todayLocal: ${todayLocal}`);
  }

  for (const shift of state.medicalShifts ?? []) {
    const st = resolveShiftReceivableState(shift, todayLocal);

    if (!isValidLocalDate(shift.date)) {
      issues.push(`Data de plantão inválida em ${shift.id}: ${shift.date}`);
    }
    if (shift.expectedPaymentDate && !isValidLocalDate(shift.expectedPaymentDate)) {
      issues.push(`Data prevista inválida em ${shift.id}: ${shift.expectedPaymentDate}`);
    }
    if (shift.actualPaymentDate && !isValidLocalDate(shift.actualPaymentDate)) {
      issues.push(`Data real de recebimento inválida em ${shift.id}: ${shift.actualPaymentDate}`);
    }
    if (shift.promisedPaymentDateLocal && !isValidLocalDate(shift.promisedPaymentDateLocal)) {
      issues.push(`Data prometida inválida em ${shift.id}: ${shift.promisedPaymentDateLocal}`);
    }

    const shiftInts = [
      st.grossAmountCents,
      st.taxReservedCents,
      st.deductionsOrGlosasCents,
      st.netExpectedCents,
      st.receivedCents,
      st.remainingCents,
      st.daysOverdue,
      st.safeToSpendImpactCents,
    ];
    if (!shiftInts.every((v) => isStrictNonNegativeIntNoNegZero(v))) {
      issues.push(`Plantão ${shift.id} contém inteiro inválido, negativo ou -0.`);
    }

    if (st.receivedCents + st.remainingCents !== st.netExpectedCents) {
      issues.push(
        `Conservação violada no plantão ${shift.id}: ${st.receivedCents} + ${st.remainingCents} ≠ ${st.netExpectedCents}.`,
      );
    }

    if (st.hasOverpaymentAttempt) {
      issues.push(`Recebimento acima do líquido previsto detectado no plantão ${shift.id}.`);
    }

    if (
      (st.bucket === 'pending_future' ||
        st.bucket === 'overdue' ||
        st.bucket === 'partial' ||
        st.bucket === 'disputed') &&
      st.safeToSpendImpactCents !== 0
    ) {
      issues.push(`Plantão em aberto (${shift.id}) impactou o SafeToSpend.`);
    }

    for (const entry of shift.partialPayments ?? []) {
      if (!isStrictNonNegativeIntNoNegZero(entry.amountCents) || entry.amountCents <= 0) {
        issues.push(`Pagamento parcial inválido no plantão ${shift.id}.`);
      }
      if (!isValidLocalDate(entry.receivedDateLocal)) {
        issues.push(`Data local inválida em pagamento parcial do plantão ${shift.id}.`);
      }
    }
  }

  const profiles = options?.profiles ?? [];
  for (const p of profiles) {
    const pInts = [
      p.totalShiftsCount,
      p.settledOrDueCount,
      p.paidOnTimeCount,
      p.paidLateCount,
      p.overdueCount,
      p.partialCount,
      p.disputedCount,
      p.pendingFutureCount,
      p.cancelledCount,
      p.totalExpectedNetCents,
      p.totalReceivedCents,
      p.totalRemainingCents,
      p.overdueOpenCents,
      p.pendingOpenCents,
      p.partialOpenCents,
      p.disputedOpenCents,
      p.averageDelayDays,
      p.medianDelayDays,
      p.maxDelayDays,
      p.expectedLagDaysForForecast,
    ];
    if (!pInts.every((v) => isStrictNonNegativeIntNoNegZero(v))) {
      issues.push(`Perfil de pagador ${p.payerKey} contém valor inválido.`);
    }
    if (p.totalReceivedCents + p.totalRemainingCents !== p.totalExpectedNetCents) {
      issues.push(
        `Conservação violada no perfil ${p.payerKey}: recebido + restante ≠ previsto.`,
      );
    }
    if (p.onTimeRateBps !== null || p.lateRateBps !== null) {
      if (
        p.onTimeRateBps === null ||
        p.lateRateBps === null ||
        !isStrictNonNegativeIntNoNegZero(p.onTimeRateBps) ||
        !isStrictNonNegativeIntNoNegZero(p.lateRateBps) ||
        p.onTimeRateBps > 10_000 ||
        p.lateRateBps > 10_000 ||
        p.onTimeRateBps + p.lateRateBps !== 10_000
      ) {
        issues.push(`Taxas bps inválidas no perfil ${p.payerKey}.`);
      }
    }
    if (p.settledOrDueCount < minHistoryCount) {
      if (p.tier !== 'insufficient_history' || p.reliabilityScore !== null) {
        issues.push(
          `Anti-viés violado em ${p.payerKey}: histórico=${p.settledOrDueCount} < ${minHistoryCount} deve ser insufficient_history com score null.`,
        );
      }
    } else if (
      p.reliabilityScore === null ||
      !isStrictNonNegativeIntNoNegZero(p.reliabilityScore) ||
      p.reliabilityScore > 100
    ) {
      issues.push(`reliabilityScore fora de 0..100 em ${p.payerKey}.`);
    }
  }

  if (options?.forecast) {
    const fc = options.forecast;
    if (fc.isGuaranteedCash !== false || fc.safeToSpendImpactCents !== 0) {
      issues.push('Previsão ajustada não pode ser tratada como caixa garantido nem alterar SafeToSpend.');
    }
    const bucketSum = fc.buckets.reduce((acc, b) => safeAdd(acc, b.amountCents), 0);
    if (bucketSum !== fc.totalOpenReceivablesCents) {
      issues.push(
        `Conservação violada na previsão ajustada: soma das faixas (${bucketSum}) ≠ total em aberto (${fc.totalOpenReceivablesCents}).`,
      );
    }
  }

  return {
    passed: issues.length === 0,
    checkedShiftsCount: (state.medicalShifts ?? []).length,
    checkedProfilesCount: profiles.length,
    issues,
  };
}

/**
 * Auditor em tempo real das 26 Leis Invioláveis do Juntô (.ai-docs/02_MATH_INVARIANTS.md)
 * sobre o estado ativo, seu snapshot derivado e o módulo isolado FIRE & Carteira.
 */
export function auditSnapshotInvariants(
  state: DomainSnapshotInput,
  snapshot: FullAppDomainSnapshot,
  firePortfolioState?: FirePortfolioState,
): RuntimeInvariantAuditReport {
  const { safeToSpend } = snapshot.cockpit;
  const { tripartiteSummary } = snapshot.credit;
  const targetMonth = safeToSpend.monthKey;

  // Lei 1 & Precisão Inteira: Fonte única + todos os campos monetários são inteiros finitos em centavos
  const allAccountsInt = state.accounts.every(
    (a) =>
      isFiniteInt(a.initialBalanceCents) && isFiniteInt(a.currentBalanceCents),
  );
  const allTxInt = state.transactions.every((t) => isFiniteInt(t.amountCents));
  const allInstallmentsInt = state.installments.every(
    (i) =>
      isFiniteInt(i.totalAmountCents) &&
      isFiniteInt(i.installmentAmountCents) &&
      isFiniteInt(i.anticipationDiscountCents),
  );
  const allPotsInt = state.pots.every(
    (p) =>
      isFiniteInt(p.balanceCents) &&
      isFiniteInt(p.investedPrincipalCents) &&
      isFiniteInt(p.targetCents),
  );
  const allShiftsInt = state.medicalShifts.every(
    (s) =>
      isFiniteInt(s.grossAmountCents) &&
      isFiniteInt(s.taxReservedCents) &&
      isFiniteInt(s.deductionsOrGlosasCents) &&
      isFiniteInt(s.netReceivedCents),
  );
  const allTxSplitPaymentsValid = state.transactions.every((t) => {
    if (!t.splitPayments || t.splitPayments.length === 0) return true;
    return normalizeAndValidateSplitPayments(t.amountCents, t.splitPayments)
      .valid;
  });
  const law1Passed =
    isFiniteInt(safeToSpend.safeToSpendCents) &&
    isFiniteInt(safeToSpend.availableIncomeCents) &&
    allAccountsInt &&
    allTxInt &&
    allTxSplitPaymentsValid &&
    allInstallmentsInt &&
    allPotsInt &&
    allShiftsInt;

  // Lei 2: Caixa Verificável (Cofres carimbados deduzidos antes da liquidez livre >= 0)
  const expectedRawNet = safeSub(
    safeToSpend.availableIncomeCents,
    safeAdd(
      safeToSpend.protectedCommitmentsCents,
      safeToSpend.currentConsumptionCents,
    ),
  );
  const law2Passed =
    safeToSpend.billReserveVaultCents >= 0 &&
    safeToSpend.taxReserveVaultCents >= 0 &&
    safeToSpend.safeToSpendCents >= 0 &&
    safeToSpend.rawNetBalanceCents === expectedRawNet &&
    safeToSpend.safeToSpendCents === Math.max(0, expectedRawNet);

  // Lei 3: Tripartição Exata da Fatura
  const tripartiteSum = safeAdd(
    tripartiteSummary.oldInstallmentsCents,
    tripartiteSummary.newInstallmentsCents,
    tripartiteSummary.spotCreditCents,
  );
  const law3Passed = tripartiteSum === tripartiteSummary.totalInvoiceCents;

  // Lei 4: Conservação Orçamentária (Soma efetiva = Soma base + Reserva Livre injetada)
  const { invariantCheck, statuses } = snapshot.cockpit.budgetsReport;
  const expectedEffectiveTotal = safeAdd(
    invariantCheck.totalBaseCents,
    invariantCheck.freeReserveInjectedCents,
  );
  const law4Passed =
    invariantCheck.isBalanced &&
    invariantCheck.totalEffectiveCents === expectedEffectiveTotal &&
    statuses.every((s) => s.effectiveLimitCents >= 0);

  // Lei 5: Ocorrência Única de Parcelamento (zero duplicação física de parcelas)
  const physicalCountByInstallment = new Map<string, number>();
  for (const tx of state.transactions) {
    if (tx.installmentPurchaseId) {
      physicalCountByInstallment.set(
        tx.installmentPurchaseId,
        (physicalCountByInstallment.get(tx.installmentPurchaseId) ?? 0) + 1,
      );
    }
  }
  const hasDuplicatedInstallmentDocs = Array.from(
    physicalCountByInstallment.values(),
  ).some((count) => count > 1);
  const allInstallmentsValidShape = state.installments.every(
    (inst) =>
      inst.installmentCount >= 2 &&
      inst.anticipatedCount >= 0 &&
      inst.anticipatedCount <= inst.installmentCount,
  );
  const law5Passed = !hasDuplicatedInstallmentDocs && allInstallmentsValidShape;

  // Lei 6: Competência vs. Caixa Médico (plantões agendados/pendentes nunca entram no caixa pago)
  const activeMonthShifts = state.medicalShifts.filter(
    (s) => s.monthKey === targetMonth,
  );
  const paidMonthShifts = activeMonthShifts.filter(
    (s) => s.status === 'paid_reconciled',
  );
  const expectedTaxVaultTotal = paidMonthShifts.reduce(
    (acc, s) => safeAdd(acc, s.taxReservedCents),
    0,
  );
  const law6Passed =
    snapshot.medical.taxReserveVaultCents <= expectedTaxVaultTotal &&
    snapshot.medical.emTransitoCents >= 0 &&
    safeToSpend.pendingShiftsReceivableCents >= 0;

  // Lei 7: Integridade do Escudo Patrimonial (nenhum pote negativo e Meses Blindados fiéis)
  const { shieldStatus } = snapshot.wealth;
  const pot1 = state.pots.find((p) => p.pillar === 'shield_p1');
  const expectedShieldedMonths =
    shieldStatus.essentialMonthlyBaseCents > 0
      ? Math.round(
          ((pot1?.balanceCents ?? 0) / shieldStatus.essentialMonthlyBaseCents) *
            10,
        ) / 10
      : 0;
  const law7Passed =
    state.pots.every((p) => p.balanceCents >= 0) &&
    shieldStatus.shieldBalanceCents === Math.max(0, pot1?.balanceCents ?? 0) &&
    shieldStatus.shieldedMonths === expectedShieldedMonths;

  // Lei 8: Integridade dos Combinados & Soma dos Pesos de Rateio
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const { equalization } = snapshot.couple;
  let law8Passed = false;
  if (state.household.profileMode === 'individual_solo' || !partnerB) {
    law8Passed = !equalization.enabled && equalization.settlementAmountCents === 0;
  } else if (partnerA && partnerB) {
    const weightsSum = partnerA.incomeWeight + partnerB.incomeWeight;
    const dueTotal = safeAdd(
      equalization.partnerADueCents,
      equalization.partnerBDueCents,
    );
    const familyPoolZeroDebtOk = !isFamilyPoolMode(state.household)
      ? true
      : equalization.settlementAmountCents === 0 &&
        equalization.transferAmountCents === 0 &&
        equalization.debtorRole === 'settled';
    law8Passed =
      Math.abs(weightsSum - 1) <= 0.001 &&
      dueTotal === equalization.totalSharedCents &&
      familyPoolZeroDebtOk;
  }

  // Lei 9: Soma Zero em Transferências Internas
  const zeroSumTxIds = new Set(
    state.transactions
      .filter((t) => ZERO_SUM_TX_TYPES.has(t.type))
      .map((t) => t.id),
  );
  const ledgerZeroSumConsistent = snapshot.flowHub.ledgerEntries
    .filter((entry) => zeroSumTxIds.has(entry.id))
    .every((entry) => entry.flowDirection === 'neutral_transfer');
  const law9Passed = ledgerZeroSumConsistent;

  // Lei 10: Coerência Temporal & Multi-Escopo
  const calendarValid = snapshot.flowHub.calendarCashflow.days.every((day) =>
    isFiniteInt(day.projectedBalanceCents),
  );
  let multiScopeConsistent = true;
  if (state.household.profileMode !== 'individual_solo' && partnerB) {
    const scopeCheckA = selectCockpitData(state, {
      targetMonth,
      referenceDate: targetMonth + '-14',
      viewScope: 'partnerA',
    });
    const scopeCheckB = selectCockpitData(state, {
      targetMonth,
      referenceDate: targetMonth + '-14',
      viewScope: 'partnerB',
    });
    multiScopeConsistent =
      isFiniteInt(scopeCheckA.safeToSpend.safeToSpendCents) &&
      isFiniteInt(scopeCheckB.safeToSpend.safeToSpendCents);
  }
  const law10Passed = calendarValid && multiScopeConsistent;

  // Lei 11: Idempotência Estrita de Recorrência (`[rec:...]` sem duplicação)
  const seenRecTags = new Set<string>();
  let hasDuplicateRecTag = false;
  const extractRecTag = (notes?: string) => {
    if (!notes) return null;
    const m = /\[rec:([^\]]+)\]/.exec(notes);
    return m ? m[1] : null;
  };
  for (const tx of state.transactions) {
    const tag = extractRecTag(tx.notes);
    if (tag) {
      if (seenRecTags.has(`tx:${tag}`)) hasDuplicateRecTag = true;
      seenRecTags.add(`tx:${tag}`);
    }
  }
  for (const shift of state.medicalShifts) {
    const tag = extractRecTag(shift.notes);
    if (tag) {
      if (seenRecTags.has(`sh:${tag}`)) hasDuplicateRecTag = true;
      seenRecTags.add(`sh:${tag}`);
    }
  }
  const rulesValid = (state.recurringRules ?? []).every(
    (r) =>
      isFiniteInt(r.amountCents) &&
      r.amountCents >= 0 &&
      r.dayOfMonth >= 1 &&
      r.dayOfMonth <= 31,
  );
  const law11Passed = !hasDuplicateRecTag && rulesValid;

  // Lei 12: Precisão de Ciclo de Cartão (`closingDay`, `dueDay`, `limitCents`)
  const law12Passed = state.creditCards.every(
    (c) =>
      Number.isInteger(c.closingDay) &&
      c.closingDay >= 1 &&
      c.closingDay <= 31 &&
      Number.isInteger(c.dueDay) &&
      c.dueDay >= 1 &&
      c.dueDay <= 31 &&
      isFiniteInt(c.limitCents) &&
      c.limitCents >= 0,
  );

  // Lei 13: Conservação de Rendimento Real (`Cents` + `BasisPoints`)
  const law13Passed =
    isFiniteInt(state.household.settings.defaultAnnualInflationBps) &&
    state.pots.every(
      (p) =>
        p.balanceCents >= 0 &&
        p.investedPrincipalCents >= 0 &&
        (!p.projectionConfig ||
          (isFiniteInt(p.projectionConfig.annualNominalRateBps) &&
            isFiniteInt(p.projectionConfig.annualInflationBps) &&
            isFiniteInt(p.projectionConfig.incomeTaxRateBps) &&
            isFiniteInt(p.projectionConfig.monthlyContributionCents))),
    );

  // Lei 14: Barreira de Liquidez do Escudo (`D0_IMMEDIATE` / `D1_SHORT`)
  const shieldAudit = auditShieldLiquidityGuard(
    state.pots,
    state.household.settings.essentialMonthlyCostCents,
  );
  const law14Passed =
    shieldAudit.immediateLiquidCents + shieldAudit.lockedOrDelayedCents ===
      shieldAudit.totalPot1Cents &&
    (shieldAudit.isCompliantWithLaw14
      ? shieldAudit.immediateLiquidCents === shieldAudit.totalPot1Cents
      : shieldAudit.immediateLiquidCents === 0);

  // Lei 15: Consistência Tributária Híbrida PF/PJ
  const shiftsTaxValid = state.medicalShifts.every(
    (s) =>
      isFiniteInt(s.grossAmountCents) &&
      s.grossAmountCents >= 0 &&
      isFiniteInt(s.taxReservedCents) &&
      s.taxReservedCents >= 0 &&
      isFiniteInt(s.deductionsOrGlosasCents) &&
      s.deductionsOrGlosasCents >= 0 &&
      safeAdd(s.taxReservedCents, s.deductionsOrGlosasCents) <=
        s.grossAmountCents &&
      (s.netReceivedCents === undefined ||
        (s.netReceivedCents >= 0 && s.netReceivedCents <= s.grossAmountCents)),
  );
  const profilesValid = (state.medicalTaxProfiles ?? []).every(
    (p) =>
      isFiniteInt(p.pfMonthlyDeductionsCents) &&
      isFiniteInt(p.rolling12MonthsPjRevenueCents) &&
      isFiniteInt(p.customRateBps),
  );
  const law15Passed = shiftsTaxValid && profilesValid;

  // Lei 16: Isolamento Estrito de Sandbox "E Se?" (zero mutação sintética no snapshot principal)
  const hasSyntheticWhatIf =
    state.transactions.some((t) => t.id.startsWith('__whatif_')) ||
    state.installments.some((i) => i.id.startsWith('__whatif_')) ||
    state.fixedBills.some((b) => b.id.startsWith('__whatif_')) ||
    state.medicalShifts.some((s) => s.id.startsWith('__whatif_')) ||
    state.potMovements.some((m) => m.id.startsWith('__whatif_')) ||
    (state.recurringRules ?? []).some((r) => r.id.startsWith('__whatif_'));
  const law16Passed = !hasSyntheticWhatIf;

  // Lei 17: Conservação de Reconciliação Bancária Auditada
  const adjustments = state.reconciliationAdjustments ?? [];
  const law17Passed = adjustments.every(
    (adj) =>
      isFiniteInt(adj.previousComputedBalanceCents) &&
      isFiniteInt(adj.realReportedBalanceCents) &&
      isFiniteInt(adj.deltaCents) &&
      safeAdd(adj.previousComputedBalanceCents, adj.deltaCents) ===
        adj.realReportedBalanceCents &&
      Boolean(adj.reason),
  );

  // Lei 18: Elasticidade Orçamentária 60/30/10 & Teto de Carregamento
  const elasticityCfg = state.household.settings.elasticityConfig;
  const law18Passed =
    !elasticityCfg ||
    (elasticityCfg.investmentFloorPercent >= 10 &&
      elasticityCfg.maxRolloverCarryoverPercent >= 0 &&
      elasticityCfg.essentialCeilingPercent > 0);

  // Lei 19: Conservação de Custeio Carimbado na Mesada
  const allowanceCommitments = state.allowanceCommitments ?? [];
  const law19Passed = allowanceCommitments.every(
    (c) =>
      isFiniteInt(c.monthlyInstallmentCents) &&
      c.monthlyInstallmentCents > 0 &&
      c.totalInstallments >= 1 &&
      c.remainingInstallments >= 0 &&
      c.remainingInstallments <= c.totalInstallments &&
      c.startMonthKey <= c.endMonthKey,
  );

  // Lei 20: Idempotência do Ritual de Fechamento (`targetMonthKey` único por registro)
  const closings = state.monthlyClosings ?? [];
  const uniqueClosingTargets = new Set(closings.map((c) => c.targetMonthKey));
  const law20Passed =
    uniqueClosingTargets.size === closings.length &&
    closings.every(
      (c) =>
        isFiniteInt(c.carryoverCents) &&
        isFiniteInt(c.investedAmountCents) &&
        c.recalibrationCount >= 0,
    );

  const laws: RuntimeLawAuditItem[] = [
    {
      lawNumber: 1,
      title: 'Lei #1 — Fonte Única & Centavos Inteiros',
      passed: law1Passed,
      detail: law1Passed
        ? 'Todas as contas, transações, parcelas, potes e plantões estão em centavos inteiros finitos.'
        : 'Detectado valor não inteiro ou inválido no snapshot.',
    },
    {
      lawNumber: 2,
      title: 'Lei #2 — Caixa Verificável (Cofres Segregados)',
      passed: law2Passed,
      detail: `Livre=${safeToSpend.safeToSpendCents}c | Cofre Contas=${safeToSpend.billReserveVaultCents}c | Cofre Impostos=${safeToSpend.taxReserveVaultCents}c`,
    },
    {
      lawNumber: 3,
      title: 'Lei #3 — Tripartição Exata da Fatura',
      passed: law3Passed,
      detail: `${tripartiteSummary.oldInstallmentsCents} + ${tripartiteSummary.newInstallmentsCents} + ${tripartiteSummary.spotCreditCents} = ${tripartiteSummary.totalInvoiceCents}c`,
    },
    {
      lawNumber: 4,
      title: 'Lei #4 — Conservação Orçamentária',
      passed: law4Passed,
      detail: `Base=${invariantCheck.totalBaseCents}c + Reserva=${invariantCheck.freeReserveInjectedCents}c = Efetivo=${invariantCheck.totalEffectiveCents}c`,
    },
    {
      lawNumber: 5,
      title: 'Lei #5 — Ocorrência Única de Parcelamento',
      passed: law5Passed,
      detail: `${state.installments.length} carnê(s) mestre(s) sem duplicação física na coleção de transações.`,
    },
    {
      lawNumber: 6,
      title: 'Lei #6 — Competência vs. Caixa Médico',
      passed: law6Passed,
      detail: `Cofre Fiscal=${snapshot.medical.taxReserveVaultCents}c | Em Trânsito=${snapshot.medical.emTransitoCents}c`,
    },
    {
      lawNumber: 7,
      title: 'Lei #7 — Escudo Patrimonial (Protocolo X)',
      passed: law7Passed,
      detail: `Pote 1=${shieldStatus.shieldBalanceCents}c (${shieldStatus.shieldedMonths.toFixed(1)} meses blindados).`,
    },
    {
      lawNumber: 8,
      title: 'Lei #8 — Combinados & Pesos de Rateio',
      passed: law8Passed,
      detail: isFamilyPoolMode(state.household)
        ? `Dinheiro da Família · Sem acerto entre vocês | Fluxo=${equalization.totalSharedCents}c`
        : equalization.enabled
          ? `Pesos=${((partnerA?.incomeWeight ?? 0) * 100).toFixed(0)}%/${((partnerB?.incomeWeight ?? 0) * 100).toFixed(0)}% | Compartilhado=${equalization.totalSharedCents}c`
          : 'Modo solo ou membro único: equalização neutra.',
    },
    {
      lawNumber: 9,
      title: 'Lei #9 — Soma Zero em Transferências',
      passed: law9Passed,
      detail: `${zeroSumTxIds.size} transferência(s)/movimentação(ões) classificadas como neutras no razão.`,
    },
    {
      lawNumber: 10,
      title: 'Lei #10 — Coerência Temporal & Multi-Escopo',
      passed: law10Passed,
      detail: `${snapshot.flowHub.calendarCashflow.days.length} dias projetados com integridade de escopo.`,
    },
    {
      lawNumber: 11,
      title: 'Lei #11 — Idempotência Estrita de Recorrência',
      passed: law11Passed,
      detail: `${(state.recurringRules ?? []).length} regra(s) recorrente(s) sem duplicidade [rec:...].`,
    },
    {
      lawNumber: 12,
      title: 'Lei #12 — Precisão de Ciclo de Cartão',
      passed: law12Passed,
      detail: `${state.creditCards.length} cartão(ões) com fechamento, vencimento e limite válidos.`,
    },
    {
      lawNumber: 13,
      title: 'Lei #13 — Conservação de Rendimento Real (bps)',
      passed: law13Passed,
      detail: `IPCA padrão=${state.household.settings.defaultAnnualInflationBps ?? 450} bps; ${state.pots.length} potes em centavos e bps inteiros.`,
    },
    {
      lawNumber: 14,
      title: 'Lei #14 — Barreira de Liquidez do Escudo',
      passed: law14Passed,
      detail: `Tier Pote 1=${shieldAudit.liquidityTier} | Líquido imediato=${shieldAudit.immediateLiquidCents}c.`,
    },
    {
      lawNumber: 15,
      title: 'Lei #15 — Consistência Tributária Híbrida PF/PJ',
      passed: law15Passed,
      detail: `${state.medicalShifts.length} plantão(ões) e ${(state.medicalTaxProfiles ?? []).length} perfil(is) fiscal(is) sem retenção excedente.`,
    },
    {
      lawNumber: 16,
      title: 'Lei #16 — Isolamento Estrito do Sandbox "E Se?"',
      passed: law16Passed,
      detail: law16Passed
        ? 'Zero registros sintéticos (__whatif_) vazados no snapshot principal.'
        : 'Registro sintético de sandbox detectado no snapshot principal.',
    },
    {
      lawNumber: 17,
      title: 'Lei #17 — Reconciliação Bancária Auditada',
      passed: law17Passed,
      detail: `${adjustments.length} ajuste(s) auditado(s) com deltaCents exato.`,
    },
    {
      lawNumber: 18,
      title: 'Lei #18 — Elasticidade 60/30/10 & Teto Rollover',
      passed: law18Passed,
      detail: `Chão Invest=${elasticityCfg?.investmentFloorPercent ?? 10}% | Teto Carryover=${elasticityCfg?.maxRolloverCarryoverPercent ?? 100}%.`,
    },
    {
      lawNumber: 19,
      title: 'Lei #19 — Custeio Carimbado na Mesada',
      passed: law19Passed,
      detail: `${allowanceCommitments.length} compromisso(s) carimbado(s) com parcelas e vigência válidas.`,
    },
    {
      lawNumber: 20,
      title: 'Lei #20 — Idempotência do Ritual de Fechamento',
      passed: law20Passed,
      detail: `${closings.length} selo(s) de fechamento único(s) por mês-alvo.`,
    },
  ];

  // =========================================================================
  // LEIS #21–#26 — MÓDULO FIRE & CARTEIRA (ETAPA V2-25 / PROTOCOLOS 13 & 14)
  // =========================================================================
  const fire = firePortfolioState ?? createDefaultFirePortfolioState();
  const activeFirePillars = fire.pillars.filter((p) => p.isActive);
  const fireWeightSum = sumPillarTargetWeightsBps(fire.pillars);

  const isStrictNonNegInt = (v: number | undefined): boolean => {
    if (v === undefined) return true;
    return (
      typeof v === 'number' &&
      Number.isFinite(v) &&
      Number.isInteger(v) &&
      !Object.is(v, -0) &&
      v >= 0
    );
  };

  // Lei 21: Soma Exata de Pesos FIRE === 10.000 bps (100,00%)
  const law21Passed =
    activeFirePillars.length > 0 &&
    activeFirePillars.every((p) => isStrictNonNegInt(p.targetWeightBps)) &&
    fireWeightSum === BPS_TOTAL;

  // Lei 22: Centavos Inteiros & Não-Negatividade Estrita no Módulo FIRE
  const settingsIntsOk =
    isStrictNonNegInt(fire.settings.monthlyTargetSpendCents) &&
    isStrictNonNegInt(fire.settings.extraBufferCents) &&
    isStrictNonNegInt(fire.settings.swrBps) &&
    isStrictNonNegInt(fire.settings.realReturnBps) &&
    isStrictNonNegInt(fire.settings.inflationBps) &&
    isStrictNonNegInt(fire.settings.rebalanceBandBps);
  const pillarsIntsOk = fire.pillars.every(
    (p) =>
      isStrictNonNegInt(p.currentBalanceCents) &&
      isStrictNonNegInt(p.costBasisCents) &&
      isStrictNonNegInt(p.adminFeeBps) &&
      isStrictNonNegInt(p.targetWeightBps),
  );
  const snapshotsIntsOk = fire.annualSnapshots.every(
    (snap) =>
      isStrictNonNegInt(snap.totalBalanceCents) &&
      isStrictNonNegInt(snap.totalCostBasisCents) &&
      isStrictNonNegInt(snap.inflationBpsUsed) &&
      snap.pillarBalances.every(
        (pb) =>
          isStrictNonNegInt(pb.balanceCents) &&
          isStrictNonNegInt(pb.costBasisCents),
      ),
  );
  const law22Passed = settingsIntsOk && pillarsIntsOk && snapshotsIntsOk;

  // Lei 23: Isolamento FIRE × Caixa Mensal (`SafeToSpend` sem vazamento de pilares)
  const hasFireLeakInSnapshot =
    state.accounts.some(
      (a) =>
        a.id.startsWith('fire_pillar_') ||
        a.id.startsWith(FIRE_WHATIF_ID_PREFIX),
    ) ||
    state.transactions.some(
      (t) =>
        t.id.startsWith('fire_pillar_') ||
        t.id.startsWith(FIRE_WHATIF_ID_PREFIX),
    ) ||
    state.pots.some(
      (p) =>
        p.id.startsWith('fire_pillar_') ||
        p.id.startsWith(FIRE_WHATIF_ID_PREFIX),
    );
  const v304BridgeAudit = auditFreedomFireBridgeRule(state, fire);
  const law23Passed =
    !hasFireLeakInSnapshot &&
    safeToSpend.safeToSpendCents >= 0 &&
    v304BridgeAudit.passed;

  // Lei 24: Conservação de Aportes & Retiradas FIRE
  const contributionsBalanced = fire.contributions.every((c) => {
    if (!isStrictNonNegInt(c.totalAmountCents)) return false;
    const lineSum = c.lines.reduce(
      (acc, l) =>
        isStrictNonNegInt(l.amountCents) ? acc + l.amountCents : Number.NaN,
      0,
    );
    return Number.isFinite(lineSum) && lineSum === c.totalAmountCents;
  });
  const withdrawalsBalanced = fire.withdrawals.every((w) => {
    if (
      !isStrictNonNegInt(w.totalGrossCents) ||
      !isStrictNonNegInt(w.totalEstimatedTaxCents) ||
      !isStrictNonNegInt(w.totalNetCents)
    ) {
      return false;
    }
    if (w.totalGrossCents - w.totalEstimatedTaxCents !== w.totalNetCents) {
      return false;
    }
    let grossSum = 0;
    let taxSum = 0;
    let netSum = 0;
    for (const line of w.lines) {
      if (
        !isStrictNonNegInt(line.grossAmountCents) ||
        !isStrictNonNegInt(line.estimatedTaxCents) ||
        !isStrictNonNegInt(line.netAmountCents) ||
        line.grossAmountCents - line.estimatedTaxCents !== line.netAmountCents
      ) {
        return false;
      }
      grossSum += line.grossAmountCents;
      taxSum += line.estimatedTaxCents;
      netSum += line.netAmountCents;
    }
    return (
      grossSum === w.totalGrossCents &&
      taxSum === w.totalEstimatedTaxCents &&
      netSum === w.totalNetCents
    );
  });
  const law24Passed = contributionsBalanced && withdrawalsBalanced;

  // Lei 25: Validade de Regime Tributário & Revisão Fiscal (`taxNotesLastReviewedYear >= 2026`)
  const validTaxModes: ReadonlySet<FireTaxCollectionMode> = new Set([
    'darf_6015',
    'withheld_irrf',
    'exempt',
  ]);
  const law25Passed = fire.pillars.every(
    (p) =>
      validTaxModes.has(p.taxRegime.collectionMode) &&
      isStrictNonNegInt(p.taxRegime.gainTaxBps) &&
      p.taxRegime.gainTaxBps <= BPS_TOTAL &&
      p.taxRegime.irpfGroupCode.trim().length > 0 &&
      p.taxRegime.irpfItemCode.trim().length > 0 &&
      Number.isInteger(p.taxRegime.taxNotesLastReviewedYear) &&
      p.taxRegime.taxNotesLastReviewedYear >= 2026,
  );

  // Lei 26: Isolamento Estrito do Sandbox `__fire_whatif_`
  const hasFireWhatIfLeak =
    fire.pillars.some(
      (p) =>
        p.id.startsWith(FIRE_WHATIF_ID_PREFIX) ||
        p.taxRegime.id.startsWith(FIRE_WHATIF_ID_PREFIX),
    ) ||
    fire.contributions.some((c) => c.id.startsWith(FIRE_WHATIF_ID_PREFIX)) ||
    fire.withdrawals.some((w) => w.id.startsWith(FIRE_WHATIF_ID_PREFIX)) ||
    fire.annualSnapshots.some((s) => s.id.startsWith(FIRE_WHATIF_ID_PREFIX));
  const law26Passed = !hasFireWhatIfLeak;

  laws.push(
    {
      lawNumber: 21,
      title: 'Lei #21 — Soma Exata de Pesos FIRE (10.000 bps)',
      passed: law21Passed,
      detail: `${activeFirePillars.length} pilar(es) ativo(s) somando ${fireWeightSum} bps (exigido: ${BPS_TOTAL} bps).`,
    },
    {
      lawNumber: 22,
      title: 'Lei #22 — Centavos Inteiros & Não-Negatividade FIRE',
      passed: law22Passed,
      detail: law22Passed
        ? 'Saldos, custos médios, taxas e fotos anuais em inteiros finitos >= 0.'
        : 'Detectado valor negativo, -0 ou não inteiro no estado FIRE.',
    },
    {
      lawNumber: 23,
      title: 'Lei #23 — Isolamento FIRE × Caixa Mensal',
      passed: law23Passed,
      detail: law23Passed
        ? `Carteira FIRE desacoplada do caixa mensal; Regra V3-04 ativa (Pote 3 oficial=${v304BridgeAudit.canonicalPot3Cents}c, em trânsito=${v304BridgeAudit.inTransitToFireCents}c).`
        : !v304BridgeAudit.passed
          ? `Regra V3-04 violada: ${v304BridgeAudit.issues.join(' | ')}`
          : 'Detectado vazamento de pilar FIRE no snapshot operacional mensal.',
    },
    {
      lawNumber: 24,
      title: 'Lei #24 — Conservação de Aportes & Retiradas FIRE',
      passed: law24Passed,
      detail: `${fire.contributions.length} aporte(s) e ${fire.withdrawals.length} retirada(s) com soma e líquido exatos.`,
    },
    {
      lawNumber: 25,
      title: 'Lei #25 — Validade Tributária & Revisão Fiscal FIRE',
      passed: law25Passed,
      detail: `${fire.pillars.length} pilar(es) com regime fiscal válido e revisão >= 2026.`,
    },
    {
      lawNumber: 26,
      title: 'Lei #26 — Isolamento do Sandbox __fire_whatif_',
      passed: law26Passed,
      detail: law26Passed
        ? 'Zero registros sintéticos (__fire_whatif_) persistidos na carteira real.'
        : 'Detectado registro sintético __fire_whatif_ vazado na carteira real.',
    },
  );

  const passedCount = laws.filter((item) => item.passed).length;

  return {
    allPassed: passedCount === laws.length,
    passedCount,
    totalLaws: laws.length,
    laws,
  };
}

export const runRuntimeInvariantAudit = auditSnapshotInvariants;

export interface MedicalA11yPwaAuditResult {
  passed: boolean;
  issues: string[];
}

/**
 * Regra V3-09 (Etapa V3-15): Modo Médico isolado & fora do Livre Hoje,
 * acessibilidade com precedência do sistema operacional, política de bypass do Service Worker
 * e compactação conservativa da fila offline.
 */
export function auditMedicalA11yPwaRule(input: {
  medicalSummary: MedicalReadinessSummary;
  profileMode: DomainSnapshotInput['household']['profileMode'];
  a11yPrefs: A11yPreferences;
  osPrefersReducedMotion: boolean;
  queueEntries: readonly OfflineQueueLikeEntry[];
  maxQueueItems?: number;
}): MedicalA11yPwaAuditResult {
  const issues: string[] = [];
  const { medicalSummary, profileMode, a11yPrefs, osPrefersReducedMotion } = input;
  const maxQueue = input.maxQueueItems ?? MAX_OFFLINE_QUEUE_ITEMS;

  // 1. Isolamento estrito do Modo Médico e impacto zero no Livre Hoje
  if (profileMode !== 'medical_shift' && medicalSummary.enabled) {
    issues.push('Modo Médico não pode estar ativo fora do perfil medical_shift.');
  }
  if (medicalSummary.safeToSpendImpactCents !== 0) {
    issues.push('Valores a receber do Modo Médico nunca podem alterar o Livre Hoje.');
  }
  if (
    !Number.isInteger(medicalSummary.taxReserveRatioBps) ||
    Object.is(medicalSummary.taxReserveRatioBps, -0) ||
    medicalSummary.taxReserveRatioBps < 0 ||
    medicalSummary.taxReserveRatioBps > BPS_TOTAL
  ) {
    issues.push('taxReserveRatioBps fora de [0..10000] inteiro.');
  }
  for (const val of [
    medicalSummary.receivedNetCents,
    medicalSummary.openReceivablesCents,
    medicalSummary.taxReserveVaultCents,
    medicalSummary.breakEvenShiftsNeeded,
  ]) {
    if (!Number.isInteger(val) || !Number.isFinite(val) || Object.is(val, -0) || val < 0) {
      issues.push('Contagem ou centavo inválido no resumo médico.');
      break;
    }
  }

  // 2. Precedência de acessibilidade do sistema
  if (
    osPrefersReducedMotion &&
    resolveEffectiveMotionMode(osPrefersReducedMotion, a11yPrefs.motionOverride) !== 'reduce'
  ) {
    issues.push('Preferência do sistema prefers-reduced-motion deve sempre vencer.');
  }

  // 3. Conservação e limite da fila offline
  const compacted = compactOfflineQueueEntries(input.queueEntries, maxQueue);
  if (compacted.keptCount > maxQueue) {
    issues.push('Fila offline compactada ultrapassou o teto configurado.');
  }
  if (compacted.keptCount + compacted.compactedCount + compacted.droppedCount !== compacted.inputCount) {
    issues.push('Perda de conservação na compactação da fila offline.');
  }
  const seenKeys = new Set<string>();
  for (const item of compacted.entries) {
    const key = item.householdId.trim();
    if (seenKeys.has(key)) {
      issues.push('Fila offline compactada contém householdId duplicado.');
      break;
    }
    seenKeys.add(key);
  }

  // 4. Bypass obrigatório para APIs de nuvem, auth, IA e requisições com Authorization/não-GET
  for (const host of SW_BYPASS_HOSTS) {
    if (
      !shouldBypassSwRequestPolicy({
        method: 'GET',
        hasAuthorization: false,
        urlOrigin: 'https://junto.app',
        selfOrigin: 'https://junto.app',
        hostname: host,
      })
    ) {
      issues.push(`Host sensível sem bypass no Service Worker: ${host}`);
    }
  }
  if (
    !shouldBypassSwRequestPolicy({
      method: 'POST',
      hasAuthorization: false,
      urlOrigin: 'https://junto.app',
      selfOrigin: 'https://junto.app',
      hostname: 'junto.app',
    }) ||
    !shouldBypassSwRequestPolicy({
      method: 'GET',
      hasAuthorization: true,
      urlOrigin: 'https://junto.app',
      selfOrigin: 'https://junto.app',
      hostname: 'junto.app',
    })
  ) {
    issues.push('Requisições POST ou com Authorization devem sempre fazer bypass do cache.');
  }

  return {
    passed: issues.length === 0,
    issues,
  };
}

