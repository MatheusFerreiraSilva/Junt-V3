import type {
  AllowanceFundingSource,
  CarryoverRoutingMode,
  Cents,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  MonthlyClosingRecord,
  PartnerEqualizationResult,
  PotMovement,
  Transaction,
  TransactionType,
  ViewScope,
  WealthPillar,
} from '../types/finance';
import {
  allocateByWeights,
  formatBRL,
  safeAdd,
  safeDivCents,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import { analyzeCardBillingCycles } from './cardCycleEngine';
import { buildInvoiceTripartiteSummary } from './creditDebitEngine';
import { computeActiveAllowanceCommitmentsForMonth } from './decisionEngine';
import {
  addMonthsToMonthKey,
  getDaysInMonth,
  projectAllInstallmentsForMonth,
} from './occurrenceProjection';
import { calculatePartnerEqualization } from './partnerEqualizationEngine';
import { projectRecurringOccurrencesForMonth } from './recurringEngine';
import {
  auditAccountsAccountingPrecision,
  computeDynamicElasticity603010,
} from './rolloverAndReconciliationEngine';
import { calculateSafeToSpend } from './safeToSpendEngine';
import { evaluateProtocolXStatus } from './shieldEngine';
import {
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';
import {
  auditShieldLiquidityGuard,
  projectSinglePotWealth,
} from './wealthProjectionEngine';

export interface ClosingEligibilityStatus {
  isWindowOpen: boolean;
  referenceDate: ISODate;
  suggestedClosedMonthKey: MonthKey;
  suggestedTargetMonthKey: MonthKey;
  alreadySealed: boolean;
  recalibrationCount: number;
  isColdStart: boolean;
  windowLabel: string;
  existingRecord?: MonthlyClosingRecord;
}

export interface ClosingPayTodayItem {
  id: string;
  kind: 'fixed_bill' | 'recurring_expense' | 'card_invoice';
  title: string;
  dueDay: number;
  dueDateISO: ISODate;
  amountCents: Cents;
  status: 'overdue' | 'due_today' | 'due_soon';
}

export interface ClosingWeeklyBucket {
  weekIndex: 1 | 2 | 3 | 4;
  label: string;
  startDay: number;
  endDay: number;
  inflowsCents: Cents;
  outflowsCents: Cents;
  netDeltaCents: Cents;
  projectedClosingBalanceCents: Cents;
  hasCashCrunchWarning: boolean;
  items: Array<{
    title: string;
    dueDay: number;
    amountCents: Cents;
    kind: 'inflow' | 'outflow';
  }>;
}

export interface ClosingInsightItem {
  id: string;
  tone: 'positive' | 'warning' | 'info';
  title: string;
  description: string;
  metricLabel: string;
}

export interface MonthlyClosingRitualPreview {
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  referenceDate: ISODate;
  effectiveScope: ViewScope;
  act0_CheckIn: {
    isCoupleMode: boolean;
    isColdStart: boolean;
    isRecalibration: boolean;
    recalibrationCount: number;
    pendingTriageCount: number;
    possibleDuplicateCount: number;
    pendingMedicalShiftsCount: number;
    checklistAlerts: string[];
  };
  act1_Wrapped: {
    realInflowsCents: Cents;
    realOutflowsCents: Cents;
    netSavedCents: Cents;
    savingsRatePercent: number;
    daysWithinDailyQuota: number;
    totalDaysInClosedMonth: number;
    shieldedMonths: number;
    accountingPrecisionIndexPercent: number;
    topAnomalies: Array<{
      ruleId: string;
      title: string;
      expectedAverageCents: Cents;
      currentAmountCents: Cents;
      deviationPercent: number;
    }>;
  };
  act2_CoupleAndCarryover: {
    equalization: PartnerEqualizationResult;
    rawCarryoverCents: Cents;
    selectedRouting: CarryoverRoutingMode;
    cashKeptCents: Cents;
    routedToWealthCents: Cents;
    routingOptions: Array<{
      mode: CarryoverRoutingMode;
      label: string;
      description: string;
      cashKeptCents: Cents;
      routedToWealthCents: Cents;
    }>;
  };
  act3_CascadeInvest: {
    projectedNetIncomeCents: Cents;
    minFloorPercent: number;
    recommendedPercent: number;
    selectedPercent: number;
    investedAmountCents: Cents;
    carryoverAddedToWealthCents: Cents;
    totalWealthBoostCents: Cents;
    nextDreamTitle: string | null;
    estimatedDreamMonthsBefore: number | null;
    estimatedDreamMonthsAfter: number | null;
    monthsSavedOnNextDream: number;
    potAllocationPreview: Array<{
      pillar: WealthPillar;
      potId: string;
      amountCents: Cents;
    }>;
  };
  act4_CascadeEssentials: {
    essentialCommitmentsTotalCents: Cents;
    fixedBillsTotalCents: Cents;
    recurringPendingTotalCents: Cents;
    cardInvoicesTotalCents: Cents;
    payTodayItems: ClosingPayTodayItem[];
    weeklyTimeline: ClosingWeeklyBucket[];
    bestCardTodayName: string | null;
    bestCardFloatDays: number;
  };
  act5_CascadeVariables: {
    grossVariablePoolCents: Cents;
    activeAllowanceCommitmentsDeductedCents: Cents;
    activeCommitmentsCount: number;
    byFundingSource: Record<AllowanceFundingSource, Cents>;
    netFreeVariablePoolCents: Cents;
    allowanceShortfallCents: Cents;
    insights90d: ClosingInsightItem[];
  };
  act6_SealSummary: {
    closedMonthKey: MonthKey;
    targetMonthKey: MonthKey;
    isColdStart: boolean;
    isRecalibration: boolean;
    carryoverCents: Cents;
    carryoverRouting: CarryoverRoutingMode;
    payYourselfFirstPercent: number;
    investedAmountCents: Cents;
    essentialCommitmentsTotalCents: Cents;
    variableAllowancePoolCents: Cents;
    activeAllowanceCommitmentsDeductedCents: Cents;
  };
}

export interface BuildMonthlyClosingPreviewParams {
  state: DomainSnapshotInput;
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  referenceDate: ISODate;
  overrideInvestmentRatePercent?: number;
  overrideCarryoverRouting?: CarryoverRoutingMode;
}

export interface MonthlyClosingCommitChoices {
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  carryoverRouting: CarryoverRoutingMode;
  payYourselfFirstPercent: number;
  executeInvestmentTransferNow: boolean;
  markCoupleSettlementAsPaid?: boolean;
  completedAtISO: string;
}

export interface MonthlyClosingCommitResult {
  record: MonthlyClosingRecord;
  isRecalibration: boolean;
  potMovementsToCreate: PotMovement[];
  transactionsToCreate: Transaction[];
}

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseDateDay(isoDate: ISODate): { monthKey: MonthKey; day: number } {
  const match = /^(\d{4}-\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return { monthKey: isoDate.slice(0, 7) || '2026-12', day: 15 };
  }
  return {
    monthKey: match[1],
    day: Math.min(31, Math.max(1, Number.parseInt(match[2], 10))),
  };
}

function subtractDaysISO(isoDate: ISODate, days: number): ISODate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  const utc = new Date(Date.UTC(year, month, day - days));
  return `${String(utc.getUTCFullYear()).padStart(4, '0')}-${String(utc.getUTCMonth() + 1).padStart(2, '0')}-${String(utc.getUTCDate()).padStart(2, '0')}`;
}

function detectColdStart(
  state: DomainSnapshotInput,
  closedMonthKey: MonthKey,
): boolean {
  const hasAnyTxInClosed = state.transactions.some(
    (t) => t.monthKey === closedMonthKey,
  );
  const hasAnyShiftInClosed = state.medicalShifts.some(
    (s) => s.monthKey === closedMonthKey,
  );
  return (
    !hasAnyTxInClosed &&
    !hasAnyShiftInClosed &&
    state.transactions.length === 0 &&
    state.medicalShifts.length === 0 &&
    state.fixedBills.length === 0 &&
    state.installments.length === 0
  );
}

function computeCarryoverSplit(
  rawCarryoverCents: Cents,
  routing: CarryoverRoutingMode,
): { cashKeptCents: Cents; routedToWealthCents: Cents } {
  const safeCarry = Math.max(0, Math.round(sanitizeNumber(rawCarryoverCents, 0)));
  if (routing === 'route_to_wealth') {
    return { cashKeptCents: 0, routedToWealthCents: safeCarry };
  }
  if (routing === 'split_50_50') {
    const routed = Math.round(safeCarry * 0.5);
    return {
      cashKeptCents: safeSub(safeCarry, routed),
      routedToWealthCents: routed,
    };
  }
  return { cashKeptCents: safeCarry, routedToWealthCents: 0 };
}

function buildWaterfallPotAllocations(
  state: DomainSnapshotInput,
  totalAmountCents: Cents,
  shieldedMonths: number,
): Array<{ pillar: WealthPillar; potId: string; amountCents: Cents }> {
  const safeTotal = Math.max(0, Math.round(sanitizeNumber(totalAmountCents, 0)));
  if (safeTotal === 0) return [];

  const pot1Id =
    state.pots.find((p) => p.pillar === 'shield_p1')?.id ?? 'pot_shield';
  const pot2Id =
    state.pots.find((p) => p.pillar === 'dreams_p2')?.id ?? 'pot_dreams';
  const pot3Id =
    state.pots.find((p) => p.pillar === 'freedom_p3')?.id ?? 'pot_freedom';

  const weights: [number, number, number] =
    shieldedMonths < 3 ? [70, 20, 10] : [30, 45, 25];
  const [s1, s2, s3] = allocateByWeights(safeTotal, weights);

  const items: Array<{ pillar: WealthPillar; potId: string; amountCents: Cents }> = [];
  if ((s1 ?? 0) > 0) {
    items.push({ pillar: 'shield_p1', potId: pot1Id, amountCents: s1 ?? 0 });
  }
  if ((s2 ?? 0) > 0) {
    items.push({ pillar: 'dreams_p2', potId: pot2Id, amountCents: s2 ?? 0 });
  }
  if ((s3 ?? 0) > 0) {
    items.push({ pillar: 'freedom_p3', potId: pot3Id, amountCents: s3 ?? 0 });
  }
  return items;
}

/**
 * Avalia automaticamente a janela do Ritual do Café (dias 25–05) e o estado de fechamento.
 */
export function evaluateClosingWindowEligibility(
  state: DomainSnapshotInput,
  referenceDate: ISODate,
): ClosingEligibilityStatus {
  const { monthKey, day } = parseDateDay(referenceDate);

  let isWindowOpen = false;
  let suggestedClosedMonthKey: MonthKey;
  let suggestedTargetMonthKey: MonthKey;
  let windowLabel: string;

  if (day >= 25) {
    isWindowOpen = true;
    suggestedClosedMonthKey = monthKey;
    suggestedTargetMonthKey = addMonthsToMonthKey(monthKey, 1);
    windowLabel = 'Janela de Fechamento Aberta (virada de ciclo)';
  } else if (day <= 5) {
    isWindowOpen = true;
    suggestedClosedMonthKey = addMonthsToMonthKey(monthKey, -1);
    suggestedTargetMonthKey = monthKey;
    windowLabel = 'Janela de Abertura do Mês Aberta';
  } else {
    isWindowOpen = false;
    suggestedClosedMonthKey = addMonthsToMonthKey(monthKey, -1);
    suggestedTargetMonthKey = monthKey;
    windowLabel = 'Fora da janela automática (disponível sob demanda)';
  }

  const existingRecord = (state.monthlyClosings ?? []).find(
    (c) => c.targetMonthKey === suggestedTargetMonthKey,
  );
  const isColdStart = detectColdStart(state, suggestedClosedMonthKey);

  return {
    isWindowOpen,
    referenceDate,
    suggestedClosedMonthKey,
    suggestedTargetMonthKey,
    alreadySealed: Boolean(existingRecord),
    recalibrationCount: existingRecord?.recalibrationCount ?? 0,
    isColdStart,
    windowLabel,
    existingRecord,
  };
}

/**
 * Orquestra os 7 Atos completos do Ritual do Café (`Ato 0` a `Ato 6`) sem mutar o estado principal.
 */
export function buildMonthlyClosingRitualPreview({
  state,
  closedMonthKey,
  targetMonthKey,
  referenceDate,
  overrideInvestmentRatePercent,
  overrideCarryoverRouting,
}: BuildMonthlyClosingPreviewParams): MonthlyClosingRitualPreview {
  const { partnerB } = resolveHouseholdPartners(state.household);
  const isCoupleMode =
    state.household.profileMode !== 'individual_solo' && Boolean(partnerB);
  const effectiveScope: ViewScope = isCoupleMode ? 'couple' : 'partnerA';

  const existingRecord = (state.monthlyClosings ?? []).find(
    (c) => c.targetMonthKey === targetMonthKey,
  );
  const isRecalibration = Boolean(existingRecord);
  const isColdStart = detectColdStart(state, closedMonthKey);

  // ==========================================================================
  // ATO 0 — Check-in & Varredura de Pendências
  // ==========================================================================
  const pendingTriageCount = state.transactions.filter(
    (t) => t.triageStatus === 'pending_triage',
  ).length;
  const possibleDuplicateCount = state.transactions.filter(
    (t) => t.triageStatus === 'possible_duplicate',
  ).length;
  const pendingMedicalShiftsCount = state.medicalShifts.filter(
    (s) => s.status === 'completed_pending' && s.monthKey <= closedMonthKey,
  ).length;

  const checklistAlerts: string[] = [];
  if (isColdStart) {
    checklistAlerts.push(
      'Primeiro ciclo detectado (Cold Start): ritual simplificado focado na abertura do mês.',
    );
  }
  if (pendingTriageCount > 0) {
    checklistAlerts.push(
      `${pendingTriageCount} lançamento(s) aguardando triagem de categoria ou escopo.`,
    );
  }
  if (possibleDuplicateCount > 0) {
    checklistAlerts.push(
      `${possibleDuplicateCount} possível(is) duplicidade(s) aguardando revisão no razão.`,
    );
  }
  if (pendingMedicalShiftsCount > 0) {
    checklistAlerts.push(
      `${pendingMedicalShiftsCount} plantão(ões) pendente(s) de conciliação de repasse.`,
    );
  }
  if (isRecalibration && existingRecord) {
    checklistAlerts.push(
      `Modo Recalibração ativo (selo existente para ${targetMonthKey}): ajustes não duplicam aportes nem transações (Lei #20).`,
    );
  }

  // ==========================================================================
  // ATO 1 — Retrospectiva Wrapped do Mês Encerrado
  // ==========================================================================
  let realInflowsCents: Cents = 0;
  let realOutflowsCents: Cents = 0;
  const dailyOutflows = new Map<number, Cents>();

  for (const tx of state.transactions) {
    if (tx.monthKey !== closedMonthKey) continue;
    // Lei #9: Soma Zero exclui transferências internas, pagamentos de fatura, reservas e aportes
    if (
      tx.type === 'internal_transfer' ||
      tx.type === 'invoice_payment' ||
      tx.type === 'vault_reserve' ||
      tx.type === 'pot_movement'
    ) {
      continue;
    }

    const effective = resolveTransactionEffectiveAmountForScope(
      tx,
      effectiveScope,
      state.household,
    );
    if (effective <= 0) continue;

    if (tx.type === 'income' && tx.isSettled) {
      realInflowsCents = safeAdd(realInflowsCents, effective);
    } else if (
      tx.type === 'expense' &&
      !tx.installmentPurchaseId &&
      !(tx.isProgrammed && !tx.isSettled)
    ) {
      realOutflowsCents = safeAdd(realOutflowsCents, effective);
      const txDay = parseDateDay(tx.date).day;
      dailyOutflows.set(
        txDay,
        safeAdd(dailyOutflows.get(txDay) ?? 0, effective),
      );
    }
  }

  for (const shift of state.medicalShifts) {
    if (shift.monthKey !== closedMonthKey || shift.status !== 'paid_reconciled') {
      continue;
    }
    const baseNet =
      shift.netReceivedCents ??
      Math.max(
        0,
        safeSub(
          safeSub(shift.grossAmountCents, shift.taxReservedCents),
          shift.deductionsOrGlosasCents,
        ),
      );
    const shiftScope: ViewScope =
      state.household.profileMode === 'individual_solo' ? 'partnerA' : 'couple';
    realInflowsCents = safeAdd(
      realInflowsCents,
      resolveAmountForScope(
        baseNet,
        shiftScope,
        'cat_saude',
        effectiveScope,
        state.household,
      ),
    );
  }

  const closedVirtualInstallments = projectAllInstallmentsForMonth(
    state.installments,
    closedMonthKey,
  );
  for (const occ of closedVirtualInstallments) {
    const slice = resolveAmountForScope(
      occ.amountCents,
      occ.scope,
      occ.categoryId,
      effectiveScope,
      state.household,
    );
    if (slice > 0) {
      realOutflowsCents = safeAdd(realOutflowsCents, slice);
    }
  }

  const netSavedCents = safeSub(realInflowsCents, realOutflowsCents);
  const savingsRatePercent =
    realInflowsCents > 0
      ? Number(((netSavedCents / realInflowsCents) * 100).toFixed(1))
      : 0;

  const totalDaysInClosedMonth = getDaysInMonth(closedMonthKey);
  const closedSafe = calculateSafeToSpend({
    household: state.household,
    accounts: state.accounts,
    transactions: state.transactions,
    installments: state.installments,
    fixedBills: state.fixedBills,
    medicalShifts: state.medicalShifts,
    targetMonth: closedMonthKey,
    referenceDate,
    scope: effectiveScope,
  });

  const closedElasticity = computeDynamicElasticity603010(
    state,
    closedMonthKey,
    effectiveScope,
  );
  const dailyAllowanceBenchmarkCents = Math.max(
    closedSafe.dailySafeQuotaCents,
    safeDivCents(
      closedElasticity.plannedVariableBudgetCents,
      totalDaysInClosedMonth,
    ),
  );
  let daysWithinDailyQuota = 0;
  if (!isColdStart) {
    for (let d = 1; d <= totalDaysInClosedMonth; d += 1) {
      const daySpend = dailyOutflows.get(d) ?? 0;
      if (daySpend <= dailyAllowanceBenchmarkCents || daySpend === 0) {
        daysWithinDailyQuota += 1;
      }
    }
  }

  const shieldStatusClosed = evaluateProtocolXStatus({
    pots: state.pots,
    settings: state.household.settings,
    potMovements: state.potMovements,
    targetMonth: closedMonthKey,
  });
  const shieldAudit = auditShieldLiquidityGuard(
    state.pots,
    state.household.settings.essentialMonthlyCostCents,
  );
  const shieldedMonths = shieldAudit.isCompliantWithLaw14
    ? shieldStatusClosed.shieldedMonths
    : 0;

  const closedPrecision = auditAccountsAccountingPrecision(
    state,
    referenceDate,
    closedMonthKey,
  );
  const closedRecurring = projectRecurringOccurrencesForMonth(
    state,
    closedMonthKey,
    referenceDate,
  );
  const topAnomalies = [...closedRecurring.anomalies]
    .sort((a, b) => b.deviationPercent - a.deviationPercent)
    .slice(0, 2)
    .map((a) => ({
      ruleId: a.ruleId,
      title: a.title,
      expectedAverageCents: a.expectedAverageCents,
      currentAmountCents: a.currentAmountCents,
      deviationPercent: a.deviationPercent,
    }));

  // ==========================================================================
  // ATO 2 — Acerto do Casal & Destino da Sobra (Zero Dinheiro Fantasma)
  // ==========================================================================
  const equalization = calculatePartnerEqualization({
    household: state.household,
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: closedMonthKey,
  });

  const rawCarryoverCents = Math.max(0, closedSafe.safeToSpendCents);
  const selectedRouting: CarryoverRoutingMode =
    overrideCarryoverRouting ??
    existingRecord?.carryoverRouting ??
    'keep_in_cash';

  const routingModes: Array<{
    mode: CarryoverRoutingMode;
    label: string;
    description: string;
  }> = [
    {
      mode: 'keep_in_cash',
      label: 'Manter no Caixa Livre',
      description:
        'Preserva 100% da sobra real na conta corrente sem criar lançamentos sintéticos de renda.',
    },
    {
      mode: 'route_to_wealth',
      label: 'Enviar ao Protocolo X (LASTRO)',
      description:
        shieldedMonths < 3
          ? 'Prioriza o Pote 1 (Escudo) até blindar 3 meses de sobrevivência.'
          : 'Distribui em cascata entre Escudo, Sonhos e Liberdade.',
    },
    {
      mode: 'split_50_50',
      label: 'Dividir 50/50 (Caixa + Patrimônio)',
      description:
        'Mantém metade como folga de caixa imediata e investe a outra metade nos Potes.',
    },
  ];

  const routingOptions = routingModes.map((opt) => {
    const split = computeCarryoverSplit(rawCarryoverCents, opt.mode);
    return {
      ...opt,
      ...split,
    };
  });

  const selectedCarryoverSplit = computeCarryoverSplit(
    rawCarryoverCents,
    selectedRouting,
  );

  // ==========================================================================
  // ATO 3 — Cascata Etapa 1: Pague-se Primeiro (10%+) & Sonhos
  // ==========================================================================
  const targetElasticity = computeDynamicElasticity603010(
    state,
    targetMonthKey,
    effectiveScope,
  );
  const projectedNetIncomeCents = targetElasticity.plannedNetIncomeCents;
  const minFloorPercent = Math.max(
    10,
    Math.round(
      sanitizeNumber(
        state.household.settings.elasticityConfig?.investmentFloorPercent,
        10,
      ),
    ),
  );
  const recommendedPercent = Math.min(
    30,
    Math.max(
      minFloorPercent,
      Math.round(targetElasticity.effectiveInvestmentPercent),
    ),
  );
  const selectedPercent = Math.min(
    30,
    Math.max(
      5,
      Math.round(
        sanitizeNumber(
          overrideInvestmentRatePercent ??
            existingRecord?.payYourselfFirstPercent ??
            recommendedPercent,
          recommendedPercent,
        ),
      ),
    ),
  );

  const investedAmountCents = safeMulPercent(
    projectedNetIncomeCents,
    selectedPercent / 100,
  );
  const totalWealthBoostCents = safeAdd(
    investedAmountCents,
    selectedCarryoverSplit.routedToWealthCents,
  );

  const pot2 = state.pots.find((p) => p.pillar === 'dreams_p2');
  const firstPendingDream = (pot2?.dreams ?? []).find(
    (d) => d.targetAmountCents > d.allocatedAmountCents,
  );

  let nextDreamTitle: string | null = null;
  let estimatedDreamMonthsBefore: number | null = null;
  let estimatedDreamMonthsAfter: number | null = null;
  let monthsSavedOnNextDream = 0;

  if (pot2 && firstPendingDream) {
    nextDreamTitle = firstPendingDream.title;
    const basePot2Contrib = Math.max(
      0,
      Math.round(
        sanitizeNumber(
          pot2.projectionConfig?.monthlyContributionCents ??
            pot2.monthlyContributionGoalCents ??
            0,
          0,
        ),
      ),
    );
    const defaultInfBps =
      state.household.settings.defaultAnnualInflationBps ?? 450;
    const syntheticDreamPot = {
      ...pot2,
      id: firstPendingDream.id,
      name: firstPendingDream.title,
      balanceCents: Math.max(0, firstPendingDream.allocatedAmountCents),
      investedPrincipalCents: Math.max(0, firstPendingDream.allocatedAmountCents),
    };
    const baselineDreamContrib =
      basePot2Contrib > 0
        ? basePot2Contrib
        : Math.max(10_000, safeMulPercent(projectedNetIncomeCents, 0.05));

    const dreamAllocShare =
      shieldedMonths < 3
        ? safeMulPercent(totalWealthBoostCents, 0.2)
        : safeMulPercent(totalWealthBoostCents, 0.45);
    const boostContrib = Math.max(
      baselineDreamContrib,
      safeAdd(baselineDreamContrib, dreamAllocShare),
    );

    const beforeProj = projectSinglePotWealth({
      pot: syntheticDreamPot,
      targetAmountCents: firstPendingDream.targetAmountCents,
      startMonthKey: targetMonthKey,
      defaultInflationBps: defaultInfBps,
      horizonMonths: 120,
      overrideMonthlyContributionCents: baselineDreamContrib,
    });
    const afterProj = projectSinglePotWealth({
      pot: syntheticDreamPot,
      targetAmountCents: firstPendingDream.targetAmountCents,
      startMonthKey: targetMonthKey,
      defaultInflationBps: defaultInfBps,
      horizonMonths: 120,
      overrideMonthlyContributionCents: boostContrib,
    });

    estimatedDreamMonthsBefore = beforeProj.estimatedMonthsToTarget;
    estimatedDreamMonthsAfter = afterProj.estimatedMonthsToTarget;
    if (
      estimatedDreamMonthsBefore !== null &&
      estimatedDreamMonthsAfter !== null
    ) {
      monthsSavedOnNextDream = Math.max(
        0,
        estimatedDreamMonthsBefore - estimatedDreamMonthsAfter,
      );
    }
  }

  const potAllocationPreview = buildWaterfallPotAllocations(
    state,
    totalWealthBoostCents,
    shieldedMonths,
  );

  // ==========================================================================
  // ATO 4 — Cascata Etapa 2: Essenciais, Faturas & Mapa Semanal S1..S4
  // ==========================================================================
  const targetDaysCount = getDaysInMonth(targetMonthKey);
  const { monthKey: refMonthKey, day: refDay } = parseDateDay(referenceDate);

  interface TimelineEvent {
    id: string;
    kind: 'fixed_bill' | 'recurring_expense' | 'card_invoice' | 'recurring_income';
    title: string;
    dueDay: number;
    amountCents: Cents;
    direction: 'inflow' | 'outflow';
    isPaidOrSettled: boolean;
  }

  const essentialEvents: TimelineEvent[] = [];
  const countedExpenseTitles = new Set<string>();
  let fixedBillsTotalCents: Cents = 0;
  let recurringPendingTotalCents: Cents = 0;
  let cardInvoicesTotalCents: Cents = 0;

  for (const bill of state.fixedBills) {
    const status = bill.statusByMonth[targetMonthKey];
    if (!status && !bill.isRecurring) continue;
    const effective = resolveAmountForScope(
      bill.amountCents,
      bill.scope,
      bill.categoryId,
      effectiveScope,
      state.household,
    );
    if (effective <= 0) continue;

    countedExpenseTitles.add(normalizeText(bill.title));
    fixedBillsTotalCents = safeAdd(fixedBillsTotalCents, effective);
    essentialEvents.push({
      id: bill.id,
      kind: 'fixed_bill',
      title: bill.title,
      dueDay: Math.min(targetDaysCount, Math.max(1, Math.trunc(bill.dueDay))),
      amountCents: effective,
      direction: 'outflow',
      isPaidOrSettled: status === 'paid',
    });
  }

  const targetRecurring = projectRecurringOccurrencesForMonth(
    state,
    targetMonthKey,
    `${targetMonthKey}-01`,
  );
  for (const occ of targetRecurring.pendingOccurrences) {
    const norm = normalizeText(occ.title);
    const dueDay = Math.min(
      targetDaysCount,
      Math.max(1, parseDateDay(occ.expectedDate).day),
    );
    const effective = resolveAmountForScope(
      occ.amountCents,
      occ.scope,
      occ.categoryId,
      effectiveScope,
      state.household,
    );
    if (effective <= 0) continue;

    if (occ.kind === 'fixed_income') {
      essentialEvents.push({
        id: occ.occurrenceKey,
        kind: 'recurring_income',
        title: occ.title,
        dueDay,
        amountCents: effective,
        direction: 'inflow',
        isPaidOrSettled: false,
      });
    } else if (occ.kind === 'fixed_expense' && !countedExpenseTitles.has(norm)) {
      countedExpenseTitles.add(norm);
      recurringPendingTotalCents = safeAdd(recurringPendingTotalCents, effective);
      essentialEvents.push({
        id: occ.occurrenceKey,
        kind: 'recurring_expense',
        title: occ.title,
        dueDay,
        amountCents: effective,
        direction: 'outflow',
        isPaidOrSettled: false,
      });
    }
  }

  for (const card of state.creditCards) {
    const invoice = buildInvoiceTripartiteSummary({
      creditCards: state.creditCards,
      transactions: state.transactions,
      installments: state.installments,
      targetMonth: targetMonthKey,
      scope: effectiveScope,
      household: state.household,
      creditCardId: card.id,
    });
    if (invoice.totalInvoiceCents <= 0) continue;
    cardInvoicesTotalCents = safeAdd(
      cardInvoicesTotalCents,
      invoice.totalInvoiceCents,
    );
    essentialEvents.push({
      id: `inv_${card.id}_${targetMonthKey}`,
      kind: 'card_invoice',
      title: `Fatura ${card.name}`,
      dueDay: Math.min(targetDaysCount, Math.max(1, Math.trunc(card.dueDay))),
      amountCents: invoice.totalInvoiceCents,
      direction: 'outflow',
      isPaidOrSettled: false,
    });
  }

  const essentialCommitmentsTotalCents = safeAdd(
    fixedBillsTotalCents,
    recurringPendingTotalCents,
    cardInvoicesTotalCents,
  );

  // Bloco "Para pagar hoje na mesa do café"
  const effectiveWindowDay = refMonthKey === targetMonthKey ? refDay : 1;
  const payTodayItems: ClosingPayTodayItem[] = essentialEvents
    .filter((ev) => {
      if (ev.direction !== 'outflow' || ev.isPaidOrSettled) return false;
      return ev.dueDay <= effectiveWindowDay + 3;
    })
    .map((ev) => {
      let status: ClosingPayTodayItem['status'] = 'due_soon';
      if (ev.dueDay < effectiveWindowDay) {
        status = 'overdue';
      } else if (ev.dueDay === effectiveWindowDay) {
        status = 'due_today';
      }
      return {
        id: ev.id,
        kind:
          ev.kind === 'fixed_bill' ||
          ev.kind === 'recurring_expense' ||
          ev.kind === 'card_invoice'
            ? ev.kind
            : 'fixed_bill',
        title: ev.title,
        dueDay: ev.dueDay,
        dueDateISO: `${targetMonthKey}-${String(ev.dueDay).padStart(2, '0')}`,
        amountCents: ev.amountCents,
        status,
      };
    })
    .sort((a, b) => a.dueDay - b.dueDay);

  // Mapa Semanal S1..S4
  const weekRanges: Array<{
    weekIndex: 1 | 2 | 3 | 4;
    label: string;
    startDay: number;
    endDay: number;
  }> = [
    { weekIndex: 1, label: 'Semana 1 (01–07)', startDay: 1, endDay: 7 },
    { weekIndex: 2, label: 'Semana 2 (08–14)', startDay: 8, endDay: 14 },
    { weekIndex: 3, label: 'Semana 3 (15–21)', startDay: 15, endDay: 21 },
    {
      weekIndex: 4,
      label: `Semana 4 (22–${targetDaysCount})`,
      startDay: 22,
      endDay: targetDaysCount,
    },
  ];

  // Fallback de renda projetada na Semana 1 caso não haja regra recorrente de renda explícita
  const hasExplicitInflowEvent = essentialEvents.some(
    (e) => e.direction === 'inflow',
  );
  if (!hasExplicitInflowEvent && projectedNetIncomeCents > 0) {
    essentialEvents.push({
      id: 'projected_base_income',
      kind: 'recurring_income',
      title: 'Renda Líquida Prevista do Ciclo',
      dueDay: 5,
      amountCents: projectedNetIncomeCents,
      direction: 'inflow',
      isPaidOrSettled: false,
    });
  }

  let runningBalanceCents = selectedCarryoverSplit.cashKeptCents;
  const weeklyTimeline: ClosingWeeklyBucket[] = weekRanges.map((range) => {
    const weekEvents = essentialEvents.filter(
      (ev) => ev.dueDay >= range.startDay && ev.dueDay <= range.endDay,
    );
    let inflowsCents: Cents = 0;
    let outflowsCents: Cents = 0;
    const bucketItems: ClosingWeeklyBucket['items'] = [];

    if (range.weekIndex === 1 && investedAmountCents > 0) {
      outflowsCents = safeAdd(outflowsCents, investedAmountCents);
      bucketItems.push({
        title: `Pague-se Primeiro (${selectedPercent}%)`,
        dueDay: 1,
        amountCents: investedAmountCents,
        kind: 'outflow',
      });
    }

    for (const ev of weekEvents) {
      if (ev.direction === 'inflow') {
        inflowsCents = safeAdd(inflowsCents, ev.amountCents);
        bucketItems.push({
          title: ev.title,
          dueDay: ev.dueDay,
          amountCents: ev.amountCents,
          kind: 'inflow',
        });
      } else {
        outflowsCents = safeAdd(outflowsCents, ev.amountCents);
        bucketItems.push({
          title: ev.title,
          dueDay: ev.dueDay,
          amountCents: ev.amountCents,
          kind: 'outflow',
        });
      }
    }

    bucketItems.sort((a, b) => a.dueDay - b.dueDay);
    const netDeltaCents = safeSub(inflowsCents, outflowsCents);
    runningBalanceCents = safeAdd(runningBalanceCents, netDeltaCents);

    return {
      weekIndex: range.weekIndex,
      label: range.label,
      startDay: range.startDay,
      endDay: range.endDay,
      inflowsCents,
      outflowsCents,
      netDeltaCents,
      projectedClosingBalanceCents: runningBalanceCents,
      hasCashCrunchWarning: runningBalanceCents < 0,
      items: bucketItems,
    };
  });

  const cardRadar = analyzeCardBillingCycles(state, referenceDate);

  // ==========================================================================
  // ATO 5 — Cascata Etapa 3: Variáveis, Mesada (Lei #19) & 3 Insights 90d
  // ==========================================================================
  const grossVariablePoolCents = Math.max(
    0,
    safeSub(
      projectedNetIncomeCents,
      safeAdd(investedAmountCents, essentialCommitmentsTotalCents),
    ),
  );
  const allowanceSummary = computeActiveAllowanceCommitmentsForMonth(
    state.allowanceCommitments,
    targetMonthKey,
  );
  const activeAllowanceCommitmentsDeductedCents =
    allowanceSummary.totalMonthlyCents;
  const rawVariableAfterAllowance = safeSub(
    grossVariablePoolCents,
    activeAllowanceCommitmentsDeductedCents,
  );
  const netFreeVariablePoolCents = Math.max(0, rawVariableAfterAllowance);
  const allowanceShortfallCents =
    rawVariableAfterAllowance < 0 ? Math.abs(rawVariableAfterAllowance) : 0;

  // 3 Insights Acionáveis sobre os últimos 90 dias
  const cutoff90d = subtractDaysISO(referenceDate, 90);
  const spendByCategory90d = new Map<string, Cents>();
  let totalExpenses90dCents: Cents = 0;
  for (const tx of state.transactions) {
    if (tx.date < cutoff90d || tx.date > referenceDate) continue;
    if (tx.type !== 'expense') continue;
    if (tx.installmentPurchaseId) continue;
    const eff = resolveTransactionEffectiveAmountForScope(
      tx,
      effectiveScope,
      state.household,
    );
    if (eff <= 0) continue;
    totalExpenses90dCents = safeAdd(totalExpenses90dCents, eff);
    spendByCategory90d.set(
      tx.categoryId,
      safeAdd(spendByCategory90d.get(tx.categoryId) ?? 0, eff),
    );
  }

  const insights90d: ClosingInsightItem[] = [];

  if (spendByCategory90d.size > 0 && totalExpenses90dCents > 0) {
    const sortedCats = Array.from(spendByCategory90d.entries()).sort(
      (a, b) => b[1] - a[1],
    );
    const [topCatId, topCatTotal] = sortedCats[0];
    const catName =
      state.categories.find((c) => c.id === topCatId)?.name ?? topCatId;
    const sharePercent = Math.round((topCatTotal * 100) / totalExpenses90dCents);
    insights90d.push({
      id: 'insight_90d_top_category',
      tone: sharePercent >= 45 ? 'warning' : 'info',
      title: `Foco de Gastos 90d: ${catName}`,
      description: `Representou ${sharePercent}% das saídas recentes (${formatBRL(topCatTotal)} em 90 dias). Ajuste o teto do próximo ciclo se desejar acelerar o Escudo.`,
      metricLabel: `${sharePercent}% dos gastos`,
    });
  } else {
    insights90d.push({
      id: 'insight_90d_cold_start',
      tone: 'info',
      title: 'Marco Zero de Rastreamento 90d',
      description:
        'Com a abertura deste ciclo, cada lançamento no Pix ou cartão alimentará automaticamente a curva de ritmo e os insights dos próximos 90 dias.',
      metricLabel: 'Ciclo #1',
    });
  }

  if (activeAllowanceCommitmentsDeductedCents > 0) {
    insights90d.push({
      id: 'insight_90d_allowance_commitments',
      tone: allowanceShortfallCents > 0 ? 'warning' : 'info',
      title: 'Parcelas Carimbadas na Mesada (Lei #19)',
      description: `${allowanceSummary.activeCommitments.length} compromisso(s) ativo(s) consomem ${formatBRL(activeAllowanceCommitmentsDeductedCents)}/mês da margem variável antes dos gastos livres.`,
      metricLabel: formatBRL(activeAllowanceCommitmentsDeductedCents),
    });
  } else if (closedPrecision.householdPrecisionIndexPercent < 98) {
    insights90d.push({
      id: 'insight_90d_precision_drift',
      tone: 'warning',
      title: 'Oportunidade de Conferência Bancária',
      description: `Precisão contábil de 90 dias em ${closedPrecision.householdPrecisionIndexPercent.toFixed(1).replace('.', ',')}%. Uma importação OFX/CSV rápida fecha eventuais vazamentos não lançados.`,
      metricLabel: `${closedPrecision.householdPrecisionIndexPercent.toFixed(1).replace('.', ',')}%`,
    });
  } else {
    insights90d.push({
      id: 'insight_90d_shield_pace',
      tone: shieldedMonths < 3 ? 'warning' : 'positive',
      title:
        shieldedMonths < 3
          ? 'Prioridade de Blindagem D+0'
          : 'Escudo Patrimonial Sólido',
      description:
        shieldedMonths < 3
          ? `Escudo em ${shieldedMonths.toFixed(1).replace('.', ',')} meses. Manter ${selectedPercent}% no Pague-se Primeiro acelera a meta de 3+ meses.`
          : `Você sustenta ${shieldedMonths.toFixed(1).replace('.', ',')} meses em liquidez imediata, liberando espaço seguro para Sonhos e Liberdade.`,
      metricLabel: `${shieldedMonths.toFixed(1).replace('.', ',')}m`,
    });
  }

  if (cardRadar.bestCardToday) {
    insights90d.push({
      id: 'insight_90d_card_float',
      tone: cardRadar.globalUtilizationPercent >= 70 ? 'warning' : 'positive',
      title: `Melhor Cartão para Abrir o Mês: ${cardRadar.bestCardToday.cardName}`,
      description: `Garante ${cardRadar.bestCardToday.daysOfFloatToday} dias de fôlego financeiro hoje com ${formatBRL(cardRadar.bestCardToday.availableLimitCents)} de limite livre.`,
      metricLabel: `${cardRadar.bestCardToday.daysOfFloatToday}d fôlego`,
    });
  } else {
    insights90d.push({
      id: 'insight_90d_elasticity',
      tone: targetElasticity.defensiveCompressionActive ? 'warning' : 'positive',
      title: targetElasticity.defensiveCompressionActive
        ? 'Compressão Defensiva Ativa'
        : 'Elasticidade 60/30/10 Equilibrada',
      description: targetElasticity.explanation,
      metricLabel: `${selectedPercent}% Pague-se`,
    });
  }

  const finalInsights90d = insights90d.slice(0, 3);

  // ==========================================================================
  // ATO 6 — Resumo do Selo Idempotente
  // ==========================================================================
  const act6_SealSummary = {
    closedMonthKey,
    targetMonthKey,
    isColdStart,
    isRecalibration,
    carryoverCents: rawCarryoverCents,
    carryoverRouting: selectedRouting,
    payYourselfFirstPercent: selectedPercent,
    investedAmountCents,
    essentialCommitmentsTotalCents,
    variableAllowancePoolCents: netFreeVariablePoolCents,
    activeAllowanceCommitmentsDeductedCents,
  };

  return {
    closedMonthKey,
    targetMonthKey,
    referenceDate,
    effectiveScope,
    act0_CheckIn: {
      isCoupleMode,
      isColdStart,
      isRecalibration,
      recalibrationCount: existingRecord?.recalibrationCount ?? 0,
      pendingTriageCount,
      possibleDuplicateCount,
      pendingMedicalShiftsCount,
      checklistAlerts,
    },
    act1_Wrapped: {
      realInflowsCents,
      realOutflowsCents,
      netSavedCents,
      savingsRatePercent,
      daysWithinDailyQuota,
      totalDaysInClosedMonth,
      shieldedMonths,
      accountingPrecisionIndexPercent:
        closedPrecision.householdPrecisionIndexPercent,
      topAnomalies,
    },
    act2_CoupleAndCarryover: {
      equalization,
      rawCarryoverCents,
      selectedRouting,
      cashKeptCents: selectedCarryoverSplit.cashKeptCents,
      routedToWealthCents: selectedCarryoverSplit.routedToWealthCents,
      routingOptions,
    },
    act3_CascadeInvest: {
      projectedNetIncomeCents,
      minFloorPercent,
      recommendedPercent,
      selectedPercent,
      investedAmountCents,
      carryoverAddedToWealthCents: selectedCarryoverSplit.routedToWealthCents,
      totalWealthBoostCents,
      nextDreamTitle,
      estimatedDreamMonthsBefore,
      estimatedDreamMonthsAfter,
      monthsSavedOnNextDream,
      potAllocationPreview,
    },
    act4_CascadeEssentials: {
      essentialCommitmentsTotalCents,
      fixedBillsTotalCents,
      recurringPendingTotalCents,
      cardInvoicesTotalCents,
      payTodayItems,
      weeklyTimeline,
      bestCardTodayName: cardRadar.bestCardToday?.cardName ?? null,
      bestCardFloatDays: cardRadar.bestCardToday?.daysOfFloatToday ?? 0,
    },
    act5_CascadeVariables: {
      grossVariablePoolCents,
      activeAllowanceCommitmentsDeductedCents,
      activeCommitmentsCount: allowanceSummary.activeCommitments.length,
      byFundingSource: allowanceSummary.byFundingSource,
      netFreeVariablePoolCents,
      allowanceShortfallCents,
      insights90d: finalInsights90d,
    },
    act6_SealSummary,
  };
}

/**
 * Gera o plano determinístico e idempotente de gravação do Ritual do Café (Lei #20).
 * - Se já existir um selo para `targetMonthKey`, entra em Modo de Recalibração:
 *   atualiza o registro sem duplicar `potMovementsToCreate` nem `transactionsToCreate`.
 * - Se `carryoverRouting === 'keep_in_cash'`, jamais gera transação artificial de renda.
 */
export function buildMonthlyClosingCommitPlan(
  state: DomainSnapshotInput,
  preview: MonthlyClosingRitualPreview,
  choices: MonthlyClosingCommitChoices,
): MonthlyClosingCommitResult {
  const existingRecord = (state.monthlyClosings ?? []).find(
    (c) => c.targetMonthKey === choices.targetMonthKey,
  );
  const isRecalibration = Boolean(existingRecord);

  const boundedRate = Math.min(
    30,
    Math.max(
      5,
      Math.round(
        sanitizeNumber(
          choices.payYourselfFirstPercent,
          preview.act3_CascadeInvest.selectedPercent,
        ),
      ),
    ),
  );
  const investedAmountCents = safeMulPercent(
    preview.act3_CascadeInvest.projectedNetIncomeCents,
    boundedRate / 100,
  );

  const rawAfterDeduct = safeSub(
    preview.act3_CascadeInvest.projectedNetIncomeCents,
    safeAdd(
      investedAmountCents,
      preview.act4_CascadeEssentials.essentialCommitmentsTotalCents,
      preview.act5_CascadeVariables.activeAllowanceCommitmentsDeductedCents,
    ),
  );
  const variableAllowancePoolCents = Math.max(0, rawAfterDeduct);

  const record: MonthlyClosingRecord = {
    id:
      existingRecord?.id ??
      `closing_${choices.targetMonthKey.replace(/[^0-9]/g, '_')}`,
    householdId: state.household.id,
    closedMonthKey: choices.closedMonthKey,
    targetMonthKey: choices.targetMonthKey,
    isColdStart: preview.act0_CheckIn.isColdStart,
    carryoverCents: preview.act2_CoupleAndCarryover.rawCarryoverCents,
    carryoverRouting: choices.carryoverRouting,
    payYourselfFirstPercent: boundedRate,
    investedAmountCents,
    essentialCommitmentsTotalCents:
      preview.act4_CascadeEssentials.essentialCommitmentsTotalCents,
    variableAllowancePoolCents,
    activeAllowanceCommitmentsDeductedCents:
      preview.act5_CascadeVariables.activeAllowanceCommitmentsDeductedCents,
    recalibrationCount: existingRecord
      ? existingRecord.recalibrationCount + 1
      : 0,
    completedAt: choices.completedAtISO,
  };

  if (isRecalibration) {
    return {
      record,
      isRecalibration: true,
      potMovementsToCreate: [],
      transactionsToCreate: [],
    };
  }

  const carryoverSplit = computeCarryoverSplit(
    preview.act2_CoupleAndCarryover.rawCarryoverCents,
    choices.carryoverRouting,
  );
  const immediateInvestCents = choices.executeInvestmentTransferNow
    ? investedAmountCents
    : 0;
  const totalWealthTransferCents = safeAdd(
    carryoverSplit.routedToWealthCents,
    immediateInvestCents,
  );

  const dateISO = choices.completedAtISO.slice(0, 10) || preview.referenceDate;
  const primaryAccountId =
    state.accounts.find((a) => !a.isVaultAccount)?.id ?? state.accounts[0]?.id;

  const potAllocations = buildWaterfallPotAllocations(
    state,
    totalWealthTransferCents,
    preview.act1_Wrapped.shieldedMonths,
  );

  const potMovementsToCreate: PotMovement[] = potAllocations.map((alloc) => ({
    id: `pm_closing_${choices.targetMonthKey.replace('-', '')}_${alloc.pillar}`,
    potId: alloc.potId,
    type: 'contribution',
    amountCents: alloc.amountCents,
    date: dateISO,
    monthKey: choices.targetMonthKey,
    justification: `Ritual do Café (${choices.closedMonthKey} -> ${choices.targetMonthKey})`,
    linkedAccountId: primaryAccountId,
  }));

  const transactionsToCreate: Transaction[] = [];
  const { equalization } = preview.act2_CoupleAndCarryover;
  if (
    choices.markCoupleSettlementAsPaid &&
    equalization.enabled &&
    equalization.settlementAmountCents > 0 &&
    equalization.debtorUid
  ) {
    const settlementType: TransactionType = 'internal_transfer';
    transactionsToCreate.push({
      id: `tx_closing_settle_${choices.closedMonthKey.replace('-', '')}`,
      householdId: state.household.id,
      type: settlementType,
      description: `Acerto do casal — fechamento ${choices.closedMonthKey}`,
      amountCents: equalization.settlementAmountCents,
      date: dateISO,
      monthKey: choices.closedMonthKey,
      categoryId: 'cat_moradia',
      paymentMethod: 'pix',
      accountId: primaryAccountId,
      paidByUid: equalization.debtorUid,
      scope: 'couple',
      isSettled: true,
      triageStatus: 'verified',
      importedFrom: 'manual',
      notes: `Acerto bilateral gerado no Ritual do Café (${choices.closedMonthKey})`,
      createdAt: choices.completedAtISO,
    });
  }

  return {
    record,
    isRecalibration: false,
    potMovementsToCreate,
    transactionsToCreate,
  };
}
