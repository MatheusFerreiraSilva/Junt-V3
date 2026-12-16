import type {
  BankAccount,
  BudgetElasticityMode,
  CategoryRolloverPolicy,
  Cents,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  ReconciliationAdjustment,
  ReconciliationReason,
  Transaction,
  ViewScope,
  WealthPillar,
} from '../types/finance';
import {
  allocateByWeights,
  safeAdd,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import {
  addMonthsToMonthKey,
  projectAllInstallmentsForMonth,
} from './occurrenceProjection';
import { computeCategoryBudgetsStatus } from './rebalanceBudgetEngine';
import { projectRecurringOccurrencesForMonth } from './recurringEngine';
import { evaluateProtocolXStatus } from './shieldEngine';
import {
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolvePartnerAWeight,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

const ESSENTIAL_CATEGORY_IDS = new Set([
  'cat_moradia',
  'cat_saude',
  'cat_faculdade',
]);

export interface DynamicElasticityBreakdown {
  monthKey: MonthKey;
  plannedNetIncomeCents: Cents;
  actualEssentialsCents: Cents;
  actualEssentialPercent: number;
  frontLoadedEssentialsCents: Cents;
  nonFrontLoadedEssentialsCents: Cents;
  essentialCeilingPercent: number;
  variableBasePercent: number;
  investmentFloorPercent: number;
  structuralSlackPercent: number;
  structuralSlackCents: Cents;
  modeUsed: BudgetElasticityMode;
  effectiveEssentialPercent: number;
  effectiveVariablePercent: number;
  effectiveInvestmentPercent: number;
  plannedEssentialBudgetCents: Cents;
  plannedVariableBudgetCents: Cents;
  plannedInvestmentTargetCents: Cents;
  availableCashNowCents: Cents;
  executableInvestmentNowCents: Cents;
  cashShortfallForInvestmentCents: Cents;
  defensiveCompressionActive: boolean;
  explanation: string;
}

export interface CategoryRolloverStatus {
  categoryId: string;
  categoryName: string;
  policy: CategoryRolloverPolicy;
  prevMonthKey: MonthKey;
  prevEffectiveLimitCents: Cents;
  prevSpentCents: Cents;
  prevDeltaCents: Cents;
  carryoverCapPercent: number;
  maxCarryoverCents: Cents;
  carriedOverToCurrentMonthCents: Cents;
  sweptToWealthCents: Cents;
  targetWealthPillar: WealthPillar;
  targetMonthBaseLimitCents: Cents;
  effectiveAdjustedLimitCents: Cents;
}

export interface AccountAccuracyAudit {
  accountId: string;
  accountName: string;
  institution: string;
  currentBalanceCents: Cents;
  adjustmentsCount90d: number;
  totalAbsoluteDrift90dCents: Cents;
  netDrift90dCents: Cents;
  lastReconciledDate: ISODate | null;
  precisionScorePercent: number;
}

export interface RolloverAndReconciliationSummary {
  targetMonth: MonthKey;
  scope: ViewScope;
  elasticity: DynamicElasticityBreakdown;
  categoryRollovers: CategoryRolloverStatus[];
  totalCarriedOverCents: Cents;
  totalSweptToWealthCents: Cents;
  accountAudits: AccountAccuracyAudit[];
  householdPrecisionIndexPercent: number;
  monthlyAbsoluteDriftCents: Cents;
  monthlyDriftRatioPercent: number;
  needsStatementImportAlert: boolean;
  alertMessage?: string;
}

function normalizeMatchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function extractDayOfMonth(isoDate: ISODate): number {
  const match = /^\d{4}-\d{2}-(\d{2})$/.exec(isoDate.trim());
  if (!match) return 15;
  return Number.parseInt(match[1], 10);
}

function subtractDaysISO(isoDate: ISODate, days: number): ISODate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  const utc = new Date(Date.UTC(year, month, day - days));
  const y = String(utc.getUTCFullYear()).padStart(4, '0');
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolvePlannedNetIncomeForElasticity(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  scope: ViewScope,
): Cents {
  let confirmedTxIncomeCents: Cents = 0;
  for (const tx of state.transactions) {
    if (
      tx.monthKey !== targetMonth ||
      tx.type !== 'income' ||
      !tx.isSettled
    ) {
      continue;
    }
    confirmedTxIncomeCents = safeAdd(
      confirmedTxIncomeCents,
      resolveTransactionEffectiveAmountForScope(tx, scope, state.household),
    );
  }

  let reconciledShiftsNetCents: Cents = 0;
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  for (const shift of state.medicalShifts) {
    if (shift.monthKey !== targetMonth || shift.status !== 'paid_reconciled') {
      continue;
    }
    if (
      state.household.profileMode !== 'individual_solo' &&
      scope !== 'couple'
    ) {
      const targetUid = scope === 'partnerA' ? partnerA?.uid : partnerB?.uid;
      if (targetUid && shift.doctorUid !== targetUid) continue;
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
      state.household.profileMode === 'individual_solo'
        ? 'partnerA'
        : 'couple';
    reconciledShiftsNetCents = safeAdd(
      reconciledShiftsNetCents,
      resolveAmountForScope(
        baseNet,
        shiftScope,
        'cat_saude',
        scope,
        state.household,
      ),
    );
  }

  const realizedIncome = safeAdd(
    confirmedTxIncomeCents,
    reconciledShiftsNetCents,
  );
  if (realizedIncome > 0) {
    return realizedIncome;
  }

  // Fallback para regras de receita recorrente não materializadas
  const recurringSummary = projectRecurringOccurrencesForMonth(
    state,
    targetMonth,
    `${targetMonth}-15`,
  );
  let recurringIncome = 0;
  for (const occ of recurringSummary.pendingOccurrences) {
    if (occ.kind !== 'fixed_income') continue;
    recurringIncome = safeAdd(
      recurringIncome,
      resolveAmountForScope(
        occ.amountCents,
        occ.scope,
        occ.categoryId,
        scope,
        state.household,
      ),
    );
  }
  if (recurringIncome > 0) {
    return recurringIncome;
  }

  // Fallback para renda mensal cadastrada nos membros
  if (
    state.household.profileMode === 'individual_solo' ||
    scope === 'couple'
  ) {
    return Object.values(state.household.members).reduce(
      (acc, member) =>
        safeAdd(
          acc,
          Math.max(0, Math.round(sanitizeNumber(member.monthlyIncomeCents, 0))),
        ),
      0,
    );
  }

  if (scope === 'partnerA' && partnerA) {
    return Math.max(
      0,
      Math.round(sanitizeNumber(partnerA.monthlyIncomeCents, 0)),
    );
  }
  if (scope === 'partnerB' && partnerB) {
    return Math.max(
      0,
      Math.round(sanitizeNumber(partnerB.monthlyIncomeCents, 0)),
    );
  }
  return 0;
}

function resolveAvailableCashNowCents(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  scope: ViewScope,
): Cents {
  const nonVaultAccounts = state.accounts.filter((a) => !a.isVaultAccount);
  if (nonVaultAccounts.length === 0) return 0;

  const hasJointAccount = nonVaultAccounts.some((a) => a.ownerUid === 'joint');
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const weightA = resolvePartnerAWeight(state.household);

  let rawCashCents = 0;
  for (const acc of nonVaultAccounts) {
    const balance = Math.round(sanitizeNumber(acc.currentBalanceCents, 0));
    if (state.household.profileMode === 'individual_solo') {
      rawCashCents = safeAdd(rawCashCents, balance);
      continue;
    }

    if (acc.ownerUid === 'joint') {
      if (scope === 'couple') {
        rawCashCents = safeAdd(rawCashCents, balance);
      } else {
        const sign = balance < 0 ? -1 : 1;
        const [shareA, shareB] = allocateByWeights(Math.abs(balance), [
          weightA,
          Math.max(0, 1 - weightA),
        ]);
        rawCashCents = safeAdd(
          rawCashCents,
          scope === 'partnerA' ? sign * shareA : sign * shareB,
        );
      }
      continue;
    }

    if (scope === 'couple') {
      if (!hasJointAccount) {
        rawCashCents = safeAdd(rawCashCents, balance);
      }
      continue;
    }

    if (scope === 'partnerA' && partnerA && acc.ownerUid === partnerA.uid) {
      rawCashCents = safeAdd(rawCashCents, balance);
    } else if (
      scope === 'partnerB' &&
      partnerB &&
      acc.ownerUid === partnerB.uid
    ) {
      rawCashCents = safeAdd(rawCashCents, balance);
    }
  }

  let reservedBillsCents = 0;
  for (const bill of state.fixedBills) {
    const status = bill.statusByMonth[targetMonth];
    if (status !== 'reserved' && status !== 'pending') continue;
    reservedBillsCents = safeAdd(
      reservedBillsCents,
      resolveAmountForScope(
        bill.amountCents,
        bill.scope,
        bill.categoryId,
        scope,
        state.household,
      ),
    );
  }

  let taxVaultCents = 0;
  for (const shift of state.medicalShifts) {
    if (shift.monthKey !== targetMonth || shift.status !== 'paid_reconciled') {
      continue;
    }
    if (
      state.household.profileMode !== 'individual_solo' &&
      scope !== 'couple'
    ) {
      const targetUid = scope === 'partnerA' ? partnerA?.uid : partnerB?.uid;
      if (targetUid && shift.doctorUid !== targetUid) continue;
    }
    const shiftScope: ViewScope =
      state.household.profileMode === 'individual_solo'
        ? 'partnerA'
        : 'couple';
    taxVaultCents = safeAdd(
      taxVaultCents,
      resolveAmountForScope(
        shift.taxReservedCents,
        shiftScope,
        'cat_saude',
        scope,
        state.household,
      ),
    );
  }

  return Math.max(
    0,
    safeSub(rawCashCents, safeAdd(reservedBillsCents, taxVaultCents)),
  );
}

function isEssentialCategory(
  categoryId: string,
  state: DomainSnapshotInput,
): boolean {
  if (ESSENTIAL_CATEGORY_IDS.has(categoryId)) return true;
  const cat = state.categories.find((c) => c.id === categoryId);
  if (!cat) return false;
  if (cat.isFoodOrVariableHighFreq) return false;
  if (cat.isCollegeCategory) return true;
  const norm = normalizeMatchText(cat.name);
  return (
    norm.includes('moradia') ||
    norm.includes('aluguel') ||
    norm.includes('saude') ||
    norm.includes('educa')
  );
}

/**
 * Motor 1 do Protocolo ROLLOVER:
 * Elasticidade Orçamentária Dinâmica 60/30/10 (Tetos vs. Chão),
 * Assimetria Temporal Intra-Mês (dias 01–10) e Trava de Caixa Real (Lei #18).
 */
export function computeDynamicElasticity603010(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  scope: ViewScope = 'couple',
): DynamicElasticityBreakdown {
  const cfg = state.household.settings.elasticityConfig;
  const essentialCeilingPercent = Math.min(
    90,
    Math.max(10, sanitizeNumber(cfg?.essentialCeilingPercent, 60)),
  );
  const variableBasePercent = Math.min(
    80,
    Math.max(5, sanitizeNumber(cfg?.variableBasePercent, 30)),
  );
  const investmentFloorPercent = Math.min(
    50,
    Math.max(1, sanitizeNumber(cfg?.investmentFloorPercent, 10)),
  );
  const configuredMode: BudgetElasticityMode =
    cfg?.structuralSlackMode ?? 'wealth_acceleration';

  const plannedNetIncomeCents = resolvePlannedNetIncomeForElasticity(
    state,
    targetMonth,
    scope,
  );

  // Consolida despesas essenciais reais sem dupla contagem entre FixedBill, RecurringRule e Transaction
  let actualEssentialsCents: Cents = 0;
  let frontLoadedEssentialsCents: Cents = 0;
  const countedBillTitles = new Set<string>();

  for (const bill of state.fixedBills) {
    const status = bill.statusByMonth[targetMonth];
    if (!status && !bill.isRecurring) continue;

    const effective = resolveAmountForScope(
      bill.amountCents,
      bill.scope,
      bill.categoryId,
      scope,
      state.household,
    );
    if (effective <= 0) continue;

    countedBillTitles.add(normalizeMatchText(bill.title));
    actualEssentialsCents = safeAdd(actualEssentialsCents, effective);
    if (bill.dueDay >= 1 && bill.dueDay <= 10) {
      frontLoadedEssentialsCents = safeAdd(
        frontLoadedEssentialsCents,
        effective,
      );
    }
  }

  const recurringSummary = projectRecurringOccurrencesForMonth(
    state,
    targetMonth,
    `${targetMonth}-15`,
  );
  for (const occ of recurringSummary.pendingOccurrences) {
    if (occ.kind !== 'fixed_expense') continue;
    const normTitle = normalizeMatchText(occ.title);
    if (countedBillTitles.has(normTitle)) continue;
    if (!isEssentialCategory(occ.categoryId, state)) continue;

    const effective = resolveAmountForScope(
      occ.amountCents,
      occ.scope,
      occ.categoryId,
      scope,
      state.household,
    );
    if (effective <= 0) continue;

    countedBillTitles.add(normTitle);
    actualEssentialsCents = safeAdd(actualEssentialsCents, effective);
    if (extractDayOfMonth(occ.expectedDate) <= 10) {
      frontLoadedEssentialsCents = safeAdd(
        frontLoadedEssentialsCents,
        effective,
      );
    }
  }

  for (const tx of state.transactions) {
    if (tx.monthKey !== targetMonth || tx.type !== 'expense') continue;
    if (tx.installmentPurchaseId) continue;
    if (tx.isProgrammed && !tx.isSettled) continue;
    if (countedBillTitles.has(normalizeMatchText(tx.description))) continue;

    // Suporta splits mistos ou categoria única essencial
    if (tx.splits && tx.splits.length > 0) {
      for (const split of tx.splits) {
        if (!isEssentialCategory(split.categoryId, state)) continue;
        const part = resolveAmountForScope(
          split.amountCents,
          split.paidForScope,
          split.categoryId,
          scope,
          state.household,
          split.customPartnerAWeight,
        );
        if (part <= 0) continue;
        actualEssentialsCents = safeAdd(actualEssentialsCents, part);
        if (extractDayOfMonth(tx.date) <= 10) {
          frontLoadedEssentialsCents = safeAdd(frontLoadedEssentialsCents, part);
        }
      }
      continue;
    }

    if (!isEssentialCategory(tx.categoryId, state)) continue;
    const effective = resolveTransactionEffectiveAmountForScope(
      tx,
      scope,
      state.household,
    );
    if (effective <= 0) continue;

    actualEssentialsCents = safeAdd(actualEssentialsCents, effective);
    if (extractDayOfMonth(tx.date) <= 10) {
      frontLoadedEssentialsCents = safeAdd(
        frontLoadedEssentialsCents,
        effective,
      );
    }
  }

  const projectedInstallments = projectAllInstallmentsForMonth(
    state.installments,
    targetMonth,
  );
  for (const occ of projectedInstallments) {
    if (!isEssentialCategory(occ.categoryId, state)) continue;
    const effective = resolveAmountForScope(
      occ.amountCents,
      occ.scope,
      occ.categoryId,
      scope,
      state.household,
    );
    if (effective <= 0) continue;
    actualEssentialsCents = safeAdd(actualEssentialsCents, effective);
  }

  const nonFrontLoadedEssentialsCents = Math.max(
    0,
    safeSub(actualEssentialsCents, frontLoadedEssentialsCents),
  );

  const actualEssentialPercent =
    plannedNetIncomeCents > 0
      ? Number(
          ((actualEssentialsCents / plannedNetIncomeCents) * 100).toFixed(2),
        )
      : actualEssentialsCents > 0
        ? 100
        : 0;

  const structuralSlackPercent = Number(
    (essentialCeilingPercent - actualEssentialPercent).toFixed(2),
  );
  const ceilingBudgetCents = safeMulPercent(
    plannedNetIncomeCents,
    essentialCeilingPercent / 100,
  );
  const structuralSlackCents = safeSub(ceilingBudgetCents, actualEssentialsCents);

  let modeUsed: BudgetElasticityMode = configuredMode;
  let effectiveEssentialPercent = actualEssentialPercent;
  let effectiveVariablePercent = variableBasePercent;
  let effectiveInvestmentPercent = investmentFloorPercent;
  let defensiveCompressionActive = false;

  if (actualEssentialPercent > essentialCeilingPercent) {
    // Compressão Defensiva: essenciais passaram do teto (60%), comprime variáveis preservando o chão de 10%
    defensiveCompressionActive = true;
    modeUsed = 'defensive_compression';
    effectiveEssentialPercent = actualEssentialPercent;
    const remainingCapacity = Math.max(0, 100 - effectiveEssentialPercent);
    effectiveInvestmentPercent = Number(
      Math.min(investmentFloorPercent, remainingCapacity).toFixed(2),
    );
    effectiveVariablePercent = Number(
      Math.max(0, remainingCapacity - effectiveInvestmentPercent).toFixed(2),
    );
  } else {
    // Há folga estrutural >= 0
    if (configuredMode === 'defensive_compression') {
      modeUsed = 'balanced_50_50';
    }

    if (modeUsed === 'wealth_acceleration') {
      effectiveInvestmentPercent = Number(
        (investmentFloorPercent + structuralSlackPercent).toFixed(2),
      );
      effectiveVariablePercent = Number(
        Math.max(0, 100 - effectiveEssentialPercent - effectiveInvestmentPercent).toFixed(2),
      );
    } else {
      // balanced_50_50
      const halfSlack = structuralSlackPercent / 2;
      effectiveInvestmentPercent = Number(
        (investmentFloorPercent + halfSlack).toFixed(2),
      );
      effectiveVariablePercent = Number(
        Math.max(0, 100 - effectiveEssentialPercent - effectiveInvestmentPercent).toFixed(2),
      );
    }
  }

  const plannedEssentialBudgetCents = actualEssentialsCents;
  const plannedInvestmentTargetCents =
    plannedNetIncomeCents > 0
      ? safeMulPercent(plannedNetIncomeCents, effectiveInvestmentPercent / 100)
      : 0;
  const remainingAfterEssentialsAndInv = Math.max(
    0,
    safeSub(
      plannedNetIncomeCents,
      safeAdd(plannedEssentialBudgetCents, plannedInvestmentTargetCents),
    ),
  );
  const plannedVariableBudgetCents = remainingAfterEssentialsAndInv;

  // Trava de Caixa Real: distingue meta planejada do aporte imediatamente executável hoje
  const availableCashNowCents = resolveAvailableCashNowCents(
    state,
    targetMonth,
    scope,
  );
  const executableInvestmentNowCents = Math.min(
    plannedInvestmentTargetCents,
    Math.max(0, availableCashNowCents),
  );
  const cashShortfallForInvestmentCents = Math.max(
    0,
    safeSub(plannedInvestmentTargetCents, executableInvestmentNowCents),
  );

  let explanation: string;
  if (defensiveCompressionActive) {
    explanation = `Essenciais em ${actualEssentialPercent.toFixed(1).replace('.', ',')}% ultrapassaram o teto de ${essentialCeilingPercent}%. Compressão defensiva acionada: Variáveis ajustadas para ${effectiveVariablePercent.toFixed(1).replace('.', ',')}% preservando o chão mínimo de ${effectiveInvestmentPercent.toFixed(1).replace('.', ',')}% em investimentos.`;
  } else if (structuralSlackPercent > 0) {
    explanation =
      modeUsed === 'wealth_acceleration'
        ? `Folga estrutural de ${structuralSlackPercent.toFixed(1).replace('.', ',')}% detectada abaixo do teto de ${essentialCeilingPercent}%: 100% redirecionada para elevar Investimentos para ${effectiveInvestmentPercent.toFixed(1).replace('.', ',')}%.`
        : `Folga estrutural de ${structuralSlackPercent.toFixed(1).replace('.', ',')}% dividida 50/50 entre Patrimônio (${effectiveInvestmentPercent.toFixed(1).replace('.', ',')}%) e Variáveis (${effectiveVariablePercent.toFixed(1).replace('.', ',')}%).`;
  } else {
    explanation = `Estrutura exatamente alinhada ao modelo ${essentialCeilingPercent}/${variableBasePercent}/${investmentFloorPercent}.`;
  }

  return {
    monthKey: targetMonth,
    plannedNetIncomeCents,
    actualEssentialsCents,
    actualEssentialPercent,
    frontLoadedEssentialsCents,
    nonFrontLoadedEssentialsCents,
    essentialCeilingPercent,
    variableBasePercent,
    investmentFloorPercent,
    structuralSlackPercent,
    structuralSlackCents,
    modeUsed,
    effectiveEssentialPercent,
    effectiveVariablePercent,
    effectiveInvestmentPercent,
    plannedEssentialBudgetCents,
    plannedVariableBudgetCents,
    plannedInvestmentTargetCents,
    availableCashNowCents,
    executableInvestmentNowCents,
    cashShortfallForInvestmentCents,
    defensiveCompressionActive,
    explanation,
  };
}

/**
 * Motor 2 do Protocolo ROLLOVER:
 * Carregamento entre ciclos (`carry_over` limitado a `maxRolloverCarryoverPercent`, `sweep_to_wealth` e `reset_zero`).
 * Garante Lei Inviolável #18 e nunca contamina gastos com ReconciliationAdjustment (Lei #17).
 */
export function computeCategoryRolloverForMonth(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  scope: ViewScope = 'couple',
): {
  categoryRollovers: CategoryRolloverStatus[];
  totalCarriedOverCents: Cents;
  totalSweptToWealthCents: Cents;
} {
  const prevMonthKey = addMonthsToMonthKey(targetMonth, -1);
  const cfg = state.household.settings.elasticityConfig;
  const carryoverCapPercent = Math.max(
    0,
    sanitizeNumber(cfg?.maxRolloverCarryoverPercent, 100),
  );
  const policies = cfg?.categoryPolicies ?? {};

  const prevReport = computeCategoryBudgetsStatus({
    categories: state.categories,
    budgets: state.budgets,
    reinforcements: state.reinforcements,
    transactions: state.transactions,
    installments: state.installments,
    targetMonth: prevMonthKey,
    scope,
    household: state.household,
  });

  const shieldStatus = evaluateProtocolXStatus({
    pots: state.pots,
    settings: state.household.settings,
    potMovements: state.potMovements,
    targetMonth,
  });
  const targetWealthPillar: WealthPillar =
    shieldStatus.shieldedMonths < 3 ? 'shield_p1' : 'dreams_p2';

  const targetBaseMap = new Map<string, Cents>();
  for (const budget of state.budgets) {
    if (budget.monthKey !== targetMonth) continue;
    const prev = targetBaseMap.get(budget.categoryId) ?? 0;
    targetBaseMap.set(
      budget.categoryId,
      safeAdd(prev, Math.max(0, Math.round(sanitizeNumber(budget.baseLimitCents, 0)))),
    );
  }

  const categoryRollovers: CategoryRolloverStatus[] = [];
  let totalCarriedOverCents: Cents = 0;
  let totalSweptToWealthCents: Cents = 0;

  for (const cat of state.categories) {
    const prevStatus = prevReport.statuses.find(
      (s) => s.categoryId === cat.id,
    );
    const prevEffectiveLimitCents = prevStatus?.effectiveLimitCents ?? 0;
    const prevSpentCents = prevStatus?.spentCents ?? 0;
    const prevDeltaCents = safeSub(prevEffectiveLimitCents, prevSpentCents);

    const policy: CategoryRolloverPolicy =
      policies[cat.id] ?? (cat.isFoodOrVariableHighFreq ? 'carry_over' : 'reset_zero');

    const targetMonthBaseLimitCents =
      targetBaseMap.get(cat.id) ?? prevEffectiveLimitCents;

    const capReferenceCents =
      targetMonthBaseLimitCents > 0
        ? targetMonthBaseLimitCents
        : prevEffectiveLimitCents;
    const maxCarryoverCents = safeMulPercent(
      capReferenceCents,
      carryoverCapPercent / 100,
    );

    let carriedOverToCurrentMonthCents: Cents = 0;
    let sweptToWealthCents: Cents = 0;

    if (prevDeltaCents > 0) {
      if (policy === 'carry_over') {
        carriedOverToCurrentMonthCents = Math.min(
          prevDeltaCents,
          maxCarryoverCents,
        );
        sweptToWealthCents = Math.max(
          0,
          safeSub(prevDeltaCents, carriedOverToCurrentMonthCents),
        );
      } else if (policy === 'sweep_to_wealth') {
        carriedOverToCurrentMonthCents = 0;
        sweptToWealthCents = prevDeltaCents;
      } else {
        carriedOverToCurrentMonthCents = 0;
        sweptToWealthCents = 0;
      }
    } else if (prevDeltaCents < 0) {
      if (policy === 'carry_over') {
        // Amortecimento suave de 50% do estouro sem tornar o orçamento negativo
        const dampedOverrun = Math.round(prevDeltaCents * 0.5);
        carriedOverToCurrentMonthCents = Math.max(
          -targetMonthBaseLimitCents,
          dampedOverrun,
        );
      }
    }

    const effectiveAdjustedLimitCents = Math.max(
      0,
      safeAdd(targetMonthBaseLimitCents, carriedOverToCurrentMonthCents),
    );

    categoryRollovers.push({
      categoryId: cat.id,
      categoryName: cat.name,
      policy,
      prevMonthKey,
      prevEffectiveLimitCents,
      prevSpentCents,
      prevDeltaCents,
      carryoverCapPercent,
      maxCarryoverCents,
      carriedOverToCurrentMonthCents,
      sweptToWealthCents,
      targetWealthPillar,
      targetMonthBaseLimitCents,
      effectiveAdjustedLimitCents,
    });

    totalCarriedOverCents = safeAdd(
      totalCarriedOverCents,
      carriedOverToCurrentMonthCents,
    );
    totalSweptToWealthCents = safeAdd(
      totalSweptToWealthCents,
      sweptToWealthCents,
    );
  }

  return {
    categoryRollovers,
    totalCarriedOverCents,
    totalSweptToWealthCents,
  };
}

export interface BuildReconciliationAdjustmentParams {
  householdId: string;
  account: BankAccount;
  realReportedBalanceCents: Cents;
  reason: ReconciliationReason;
  monthKey: MonthKey;
  date: ISODate;
  note?: string;
}

/**
 * Motor 3a — Reconciliação Bancária Auditada em 1 Toque (Lei Inviolável #17).
 * Retorna `null` se o saldo informado já coincidir com o saldo computado (`deltaCents === 0`).
 * Caso contrário, gera um `ReconciliationAdjustment` imutável e a conta atualizada.
 */
export function buildReconciliationAdjustment({
  householdId,
  account,
  realReportedBalanceCents,
  reason,
  monthKey,
  date,
  note,
}: BuildReconciliationAdjustmentParams): {
  adjustment: ReconciliationAdjustment;
  updatedAccount: BankAccount;
} | null {
  const previousComputedBalanceCents = Math.round(
    sanitizeNumber(account.currentBalanceCents, 0),
  );
  const safeRealBalanceCents = Math.round(
    sanitizeNumber(realReportedBalanceCents, 0),
  );
  const deltaCents = safeSub(
    safeRealBalanceCents,
    previousComputedBalanceCents,
  );

  if (deltaCents === 0) {
    return null;
  }

  const cleanDate = date.trim();
  const safeIdSuffix = `${account.id}_${cleanDate}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_',
  );

  const adjustment: ReconciliationAdjustment = {
    id: `rec_adj_${safeIdSuffix}_${Math.abs(deltaCents)}`,
    householdId,
    accountId: account.id,
    monthKey,
    date: cleanDate,
    previousComputedBalanceCents,
    realReportedBalanceCents: safeRealBalanceCents,
    deltaCents,
    reason,
    note,
    createdAt: `${cleanDate}T12:00:00.000Z`,
  };

  const updatedAccount: BankAccount = {
    ...account,
    currentBalanceCents: safeRealBalanceCents,
  };

  return {
    adjustment,
    updatedAccount,
  };
}

function computeAccountTurnover90d(
  transactions: Transaction[],
  accountId: string,
  cutoffISO: ISODate,
  referenceDate: ISODate,
): Cents {
  let turnover = 0;
  for (const tx of transactions) {
    if (tx.date < cutoffISO || tx.date > referenceDate) continue;
    if (tx.accountId === accountId || tx.targetAccountId === accountId) {
      turnover = safeAdd(turnover, Math.abs(Math.round(tx.amountCents)));
    }
  }
  return turnover;
}

/**
 * Motor 3b — Auditoria do Índice de Precisão Contábil (janela móvel de 90 dias).
 */
export function auditAccountsAccountingPrecision(
  state: DomainSnapshotInput,
  referenceDate: ISODate,
  targetMonth: MonthKey = referenceDate.slice(0, 7),
): {
  accountAudits: AccountAccuracyAudit[];
  householdPrecisionIndexPercent: number;
  monthlyAbsoluteDriftCents: Cents;
} {
  const cutoff90d = subtractDaysISO(referenceDate, 90);
  const adjustments = state.reconciliationAdjustments ?? [];

  let totalDrift90dHousehold: Cents = 0;
  let totalDenominator90dHousehold: Cents = 0;
  let monthlyAbsoluteDriftCents: Cents = 0;

  for (const adj of adjustments) {
    if (adj.monthKey === targetMonth) {
      monthlyAbsoluteDriftCents = safeAdd(
        monthlyAbsoluteDriftCents,
        Math.abs(Math.round(sanitizeNumber(adj.deltaCents, 0))),
      );
    }
  }

  const accountAudits: AccountAccuracyAudit[] = state.accounts.map((acc) => {
    const accAdj90d = adjustments
      .filter(
        (adj) =>
          adj.accountId === acc.id &&
          adj.date >= cutoff90d &&
          adj.date <= referenceDate,
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    let totalAbsoluteDrift90dCents: Cents = 0;
    let netDrift90dCents: Cents = 0;
    for (const adj of accAdj90d) {
      const d = Math.round(sanitizeNumber(adj.deltaCents, 0));
      totalAbsoluteDrift90dCents = safeAdd(
        totalAbsoluteDrift90dCents,
        Math.abs(d),
      );
      netDrift90dCents = safeAdd(netDrift90dCents, d);
    }

    const turnover90d = computeAccountTurnover90d(
      state.transactions,
      acc.id,
      cutoff90d,
      referenceDate,
    );
    const denominator = Math.max(
      1,
      turnover90d,
      Math.abs(Math.round(sanitizeNumber(acc.currentBalanceCents, 0))),
    );

    const precisionScorePercent = Number(
      Math.max(
        0,
        Math.min(
          100,
          (1 - totalAbsoluteDrift90dCents / denominator) * 100,
        ),
      ).toFixed(1),
    );

    totalDrift90dHousehold = safeAdd(
      totalDrift90dHousehold,
      totalAbsoluteDrift90dCents,
    );
    totalDenominator90dHousehold = safeAdd(
      totalDenominator90dHousehold,
      denominator,
    );

    const lastReconciledDate =
      accAdj90d.length > 0 ? accAdj90d[accAdj90d.length - 1].date : null;

    return {
      accountId: acc.id,
      accountName: acc.name,
      institution: acc.institution,
      currentBalanceCents: acc.currentBalanceCents,
      adjustmentsCount90d: accAdj90d.length,
      totalAbsoluteDrift90dCents,
      netDrift90dCents,
      lastReconciledDate,
      precisionScorePercent,
    };
  });

  const householdPrecisionIndexPercent =
    totalDenominator90dHousehold > 0
      ? Number(
          Math.max(
            0,
            Math.min(
              100,
              (1 - totalDrift90dHousehold / totalDenominator90dHousehold) * 100,
            ),
          ).toFixed(1),
        )
      : 100;

  return {
    accountAudits,
    householdPrecisionIndexPercent,
    monthlyAbsoluteDriftCents,
  };
}

/**
 * Consolidador Mestre do Protocolo ROLLOVER:
 * Reúne Elasticidade 60/30/10, Carregamento Entre Ciclos e Auditoria Contábil em 1 Toque.
 */
export function analyzeRolloverAndReconciliation(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  referenceDate: ISODate,
  scope: ViewScope = 'couple',
): RolloverAndReconciliationSummary {
  const elasticity = computeDynamicElasticity603010(state, targetMonth, scope);
  const rollover = computeCategoryRolloverForMonth(state, targetMonth, scope);
  const precision = auditAccountsAccountingPrecision(
    state,
    referenceDate,
    targetMonth,
  );

  const monthlyDriftRatioPercent =
    elasticity.plannedNetIncomeCents > 0
      ? Number(
          (
            (precision.monthlyAbsoluteDriftCents /
              elasticity.plannedNetIncomeCents) *
            100
          ).toFixed(2),
        )
      : 0;

  const needsStatementImportAlert =
    elasticity.plannedNetIncomeCents > 0 && monthlyDriftRatioPercent > 2;

  const alertMessage = needsStatementImportAlert
    ? `Desvio de reconciliação em ${targetMonth} atingiu ${monthlyDriftRatioPercent.toFixed(2).replace('.', ',')}% da renda líquida (acima de 2%). Importe o extrato OFX/CSV para localizar lançamentos não registrados.`
    : undefined;

  return {
    targetMonth,
    scope,
    elasticity,
    categoryRollovers: rollover.categoryRollovers,
    totalCarriedOverCents: rollover.totalCarriedOverCents,
    totalSweptToWealthCents: rollover.totalSweptToWealthCents,
    accountAudits: precision.accountAudits,
    householdPrecisionIndexPercent: precision.householdPrecisionIndexPercent,
    monthlyAbsoluteDriftCents: precision.monthlyAbsoluteDriftCents,
    monthlyDriftRatioPercent,
    needsStatementImportAlert,
    alertMessage,
  };
}
