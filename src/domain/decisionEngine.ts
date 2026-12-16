import type {
  AllowanceCommitment,
  AllowanceFundingSource,
  Cents,
  DecisionCatalogItem,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  ViewScope,
  WishQuarantineItem,
} from '../types/finance';
import {
  safeAdd,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';
import {
  simulateInstallmentPurchaseV2,
  type PurchaseOracleV2Analysis,
} from './creditDebitEngine';
import {
  computeRecommendedInstallmentBounds,
  findDecisionCatalogItemById,
} from './decisionCatalogData';
import {
  addMonthsToMonthKey,
  resolveFirstInstallmentMonth,
} from './occurrenceProjection';
import {
  computeCategoryRolloverForMonth,
  computeDynamicElasticity603010,
} from './rolloverAndReconciliationEngine';
import { resolvePartnerAWeight } from './unifiedLedger';
import { buildWealthStudioProjections } from './wealthProjectionEngine';

export interface ActiveAllowanceCommitmentsSummary {
  targetMonth: MonthKey;
  activeCommitments: AllowanceCommitment[];
  totalMonthlyCents: Cents;
  byFundingSource: Record<AllowanceFundingSource, Cents>;
}

export interface AllowanceBurnGaugeResult {
  targetMonth: MonthKey;
  fundingSource: AllowanceFundingSource;
  monthlyAllowanceBudgetCents: Cents;
  existingCommittedCents: Cents;
  additionalMonthlyInstallmentCents: Cents;
  totalCommittedCents: Cents;
  remainingFreeAllowanceCents: Cents;
  burnPercent: number;
  zone: 'green' | 'amber' | 'coral';
  activeCommitmentsCount: number;
}

export interface DecisionPathBuyToday {
  key: 'buy_today_credit';
  label: string;
  installments: number;
  monthlySliceCents: Cents;
  totalPayableCents: Cents;
  cashDiscountedCents: Cents;
  vplAnalysis: PurchaseOracleV2Analysis;
}

export interface DecisionPathCaixinhaTurbo {
  key: 'caixinha_turbo';
  label: string;
  targetCashPriceCents: Cents;
  monthlyDepositCents: Cents;
  monthsToAccumulate: number;
  estimatedReadyMonthKey: MonthKey;
  estimatedYieldEarnedCents: Cents;
  discountSavedCents: Cents;
  totalAdvantageVsInstallmentsCents: Cents;
}

export interface DecisionPathHybrid {
  key: 'hybrid_rollover';
  label: string;
  upfrontRolloverCents: Cents;
  financedRemainderCents: Cents;
  hybridInstallments: number;
  hybridMonthlySliceCents: Cents;
  resultingBurnPercent: number;
}

export interface DecisionSimulationInput {
  title: string;
  amountCents: Cents;
  desiredInstallments: number;
  cashDiscountPercent?: number;
  fundingSource: AllowanceFundingSource;
  cardId?: string;
  catalogItemId?: string;
  eventDate?: ISODate;
  monthlySaveCapacityCents?: Cents;
  monthlyAllowanceBudgetCents?: Cents;
  state: DomainSnapshotInput;
  referenceDate: ISODate;
  targetMonth?: MonthKey;
  scope?: ViewScope;
}

export interface DecisionSimulationResult {
  title: string;
  amountCents: Cents;
  desiredInstallments: number;
  fundingSource: AllowanceFundingSource;
  catalogItem?: DecisionCatalogItem;
  estimatedLifespanDays: number;
  costPerDayCents: Cents;
  recommendedBounds: { min: number; max: number; reason: string };
  hasDurationMismatch: boolean;
  durationWarningMessage?: string;
  burnGauge: AllowanceBurnGaugeResult;
  arena: {
    buyToday: DecisionPathBuyToday;
    caixinhaTurbo: DecisionPathCaixinhaTurbo;
    hybrid: DecisionPathHybrid;
  };
  recommendedPath: 'buy_today_credit' | 'caixinha_turbo' | 'hybrid_rollover';
  recommendationHeadline: string;
}

function createEmptyFundingRecord(): Record<AllowanceFundingSource, Cents> {
  return {
    general_budget: 0,
    partner_a_allowance: 0,
    partner_b_allowance: 0,
    couple_allowance_pool: 0,
    dreams_pot: 0,
  };
}

/**
 * Motor 1 do Protocolo DECISÃO (Lei Inviolável #19):
 * Retorna os compromissos carimbados ativos em `targetMonth` com soma exata em centavos.
 */
export function computeActiveAllowanceCommitmentsForMonth(
  commitments: AllowanceCommitment[] | undefined,
  targetMonth: MonthKey,
  fundingSource?: AllowanceFundingSource,
): ActiveAllowanceCommitmentsSummary {
  const byFundingSource = createEmptyFundingRecord();
  const activeCommitments: AllowanceCommitment[] = [];
  let totalMonthlyCents: Cents = 0;

  for (const item of commitments ?? []) {
    if (!item.active) continue;
    if (targetMonth < item.startMonthKey || targetMonth > item.endMonthKey) {
      continue;
    }

    const monthlyCents = Math.max(
      0,
      Math.round(sanitizeNumber(item.monthlyInstallmentCents, 0)),
    );
    byFundingSource[item.fundingSource] = safeAdd(
      byFundingSource[item.fundingSource],
      monthlyCents,
    );

    if (fundingSource && item.fundingSource !== fundingSource) {
      continue;
    }

    activeCommitments.push(item);
    totalMonthlyCents = safeAdd(totalMonthlyCents, monthlyCents);
  }

  return {
    targetMonth,
    activeCommitments,
    totalMonthlyCents,
    byFundingSource,
  };
}

function resolveMonthlyAllowanceBudgetCents(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  fundingSource: AllowanceFundingSource,
  overrideBudgetCents?: Cents,
): Cents {
  if (
    typeof overrideBudgetCents === 'number' &&
    Number.isFinite(overrideBudgetCents) &&
    overrideBudgetCents > 0
  ) {
    return Math.round(overrideBudgetCents);
  }

  if (fundingSource === 'dreams_pot') {
    const pot2 = state.pots.find((p) => p.pillar === 'dreams_p2');
    const goal =
      pot2?.monthlyContributionGoalCents ??
      pot2?.projectionConfig?.monthlyContributionCents ??
      0;
    if (goal > 0) return Math.round(goal);
    return Math.max(0, Math.round(sanitizeNumber(pot2?.balanceCents, 0)));
  }

  const variableCategoryIds = new Set([
    'cat_lazer',
    'cat_pessoal',
    'cat_food',
  ]);
  let configuredVariableBudgetsCents = 0;
  for (const b of state.budgets) {
    if (b.monthKey !== targetMonth) continue;
    if (!variableCategoryIds.has(b.categoryId)) continue;
    configuredVariableBudgetsCents = safeAdd(
      configuredVariableBudgetsCents,
      Math.max(0, Math.round(sanitizeNumber(b.baseLimitCents, 0))),
    );
  }

  const elasticity = computeDynamicElasticity603010(
    state,
    targetMonth,
    'couple',
  );
  const poolBaseCents =
    configuredVariableBudgetsCents > 0
      ? configuredVariableBudgetsCents
      : elasticity.plannedVariableBudgetCents;

  if (
    fundingSource === 'couple_allowance_pool' ||
    fundingSource === 'general_budget'
  ) {
    return poolBaseCents;
  }

  const weightA = resolvePartnerAWeight(state.household);
  const ratio = fundingSource === 'partner_a_allowance' ? weightA : 1 - weightA;
  return safeMulPercent(poolBaseCents, Math.max(0.1, ratio));
}

export interface EvaluateAllowanceBurnGaugeParams {
  state: DomainSnapshotInput;
  targetMonth: MonthKey;
  fundingSource: AllowanceFundingSource;
  additionalMonthlyInstallmentCents?: Cents;
  monthlyAllowanceBudgetCents?: Cents;
}

/**
 * Motor 3 — Termômetro de Comprometimento da Mesada (`Verde <= 30%`, `Âmbar <= 50%`, `Coral > 50%`).
 */
export function evaluateAllowanceBurnGauge({
  state,
  targetMonth,
  fundingSource,
  additionalMonthlyInstallmentCents = 0,
  monthlyAllowanceBudgetCents: overrideBudgetCents,
}: EvaluateAllowanceBurnGaugeParams): AllowanceBurnGaugeResult {
  const budgetCents = resolveMonthlyAllowanceBudgetCents(
    state,
    targetMonth,
    fundingSource,
    overrideBudgetCents,
  );
  const activeSummary = computeActiveAllowanceCommitmentsForMonth(
    state.allowanceCommitments,
    targetMonth,
    fundingSource,
  );

  const existingCommittedCents = activeSummary.totalMonthlyCents;
  const safeAdditional = Math.max(
    0,
    Math.round(sanitizeNumber(additionalMonthlyInstallmentCents, 0)),
  );
  const totalCommittedCents = safeAdd(existingCommittedCents, safeAdditional);
  const remainingFreeAllowanceCents = safeSub(budgetCents, totalCommittedCents);

  const burnPercent =
    budgetCents > 0
      ? Number(((totalCommittedCents / budgetCents) * 100).toFixed(1))
      : totalCommittedCents > 0
        ? 100
        : 0;

  let zone: AllowanceBurnGaugeResult['zone'] = 'green';
  if (burnPercent > 50) {
    zone = 'coral';
  } else if (burnPercent > 30) {
    zone = 'amber';
  }

  return {
    targetMonth,
    fundingSource,
    monthlyAllowanceBudgetCents: budgetCents,
    existingCommittedCents,
    additionalMonthlyInstallmentCents: safeAdditional,
    totalCommittedCents,
    remainingFreeAllowanceCents,
    burnPercent,
    zone,
    activeCommitmentsCount: activeSummary.activeCommitments.length,
  };
}

/**
 * Motor 2 & 3 & 4 consolidados do Protocolo DECISÃO:
 * Arena Comparativa de 3 Caminhos, Custo por Dia, Casamento Vida Útil × Prazo e Termômetro da Mesada.
 */
export function simulateDecisionPurchase({
  title,
  amountCents,
  desiredInstallments,
  cashDiscountPercent = 0,
  fundingSource,
  cardId,
  catalogItemId,
  eventDate,
  monthlySaveCapacityCents,
  monthlyAllowanceBudgetCents,
  state,
  referenceDate,
  targetMonth: explicitMonth,
  scope: explicitScope,
}: DecisionSimulationInput): DecisionSimulationResult {
  const safeAmount = Math.max(0, Math.round(sanitizeNumber(amountCents, 0)));
  const safeInstallments = Math.max(
    1,
    Math.trunc(sanitizeNumber(desiredInstallments, 1)),
  );
  const safeDiscountPercent = Math.max(
    0,
    Math.min(100, sanitizeNumber(cashDiscountPercent, 0)),
  );

  const targetMonth: MonthKey = explicitMonth ?? referenceDate.slice(0, 7);
  const scope: ViewScope =
    explicitScope ??
    (state.household.profileMode === 'individual_solo'
      ? 'partnerA'
      : 'couple');

  // 1. Catálogo, Custo por Dia e Regra Vida Útil × Prazo
  const catalogItem = findDecisionCatalogItemById(catalogItemId);
  const estimatedLifespanDays = catalogItem?.estimatedLifespanDays ?? 365;
  const costPerDayCents = Math.round(
    safeAmount / Math.max(1, estimatedLifespanDays),
  );

  const recommendedBounds = catalogItem
    ? computeRecommendedInstallmentBounds(catalogItem, referenceDate, eventDate)
    : {
        min: 1,
        max: 12,
        reason: 'Item genérico fora do catálogo rápido: limite padrão de até 12x.',
      };

  const hasDurationMismatch = safeInstallments > recommendedBounds.max;
  let durationWarningMessage: string | undefined;
  if (hasDurationMismatch) {
    if (catalogItem?.forceSinglePayment) {
      durationWarningMessage = `${catalogItem.label} é consumo imediato (${estimatedLifespanDays}d): parcelar em ${safeInstallments}x deixa dívida após o consumo. Recomendado: 1x à vista.`;
    } else if (catalogItem?.requiresEventDate && eventDate) {
      durationWarningMessage = `Para quitar ${catalogItem.label} antes do evento (${eventDate.slice(0, 7)}), reduza o parcelamento de ${safeInstallments}x para no máximo ${recommendedBounds.max}x.`;
    } else {
      durationWarningMessage = `Descasamento entre vida útil e prazo: ${safeInstallments}x excede o teto recomendado de ${recommendedBounds.max}x.`;
    }
  }

  // 2. Termômetro de Comprometimento da Mesada
  const slices = splitInstallmentCents(safeAmount, safeInstallments);
  const monthlySliceCents = slices[0] ?? 0;
  const burnGauge = evaluateAllowanceBurnGauge({
    state,
    targetMonth,
    fundingSource,
    additionalMonthlyInstallmentCents: monthlySliceCents,
    monthlyAllowanceBudgetCents,
  });

  // 3. Caminho A — Comprar Hoje no Crédito (VPL 2.0)
  const vplAnalysis = simulateInstallmentPurchaseV2({
    purchaseAmountCents: safeAmount,
    installments: safeInstallments,
    cashDiscountPercent: safeDiscountPercent,
    cardId,
    state,
    referenceDate,
    targetMonth,
    scope,
  });

  const buyToday: DecisionPathBuyToday = {
    key: 'buy_today_credit',
    label: 'Comprar Hoje no Crédito',
    installments: safeInstallments,
    monthlySliceCents,
    totalPayableCents: safeAmount,
    cashDiscountedCents: vplAnalysis.cashDiscountedCents,
    vplAnalysis,
  };

  // 4. Caminho B — Plano Caixinha Turbo (Poupar antes no CDI do Pote 2 e pagar à vista)
  const wealthSummary = buildWealthStudioProjections(state, targetMonth, 24);
  const pot2MonthlyRate = Math.max(
    0.005,
    wealthSummary.potProjections.dreams_p2.effectiveNetMonthlyRate || 0.0075,
  );
  const targetCashPriceCents = vplAnalysis.cashDiscountedCents;
  const discountSavedCents = Math.max(
    0,
    safeSub(safeAmount, targetCashPriceCents),
  );

  const fallbackDeposit = Math.max(
    monthlySliceCents,
    Math.round(Math.max(0, burnGauge.remainingFreeAllowanceCents) * 0.5),
    10_000,
  );
  const monthlyDepositCents = Math.max(
    1,
    Math.round(
      sanitizeNumber(
        monthlySaveCapacityCents && monthlySaveCapacityCents > 0
          ? monthlySaveCapacityCents
          : fallbackDeposit,
        fallbackDeposit,
      ),
    ),
  );

  let accumulatedCents = 0;
  let principalDepositedCents = 0;
  let monthsToAccumulate = 0;
  while (accumulatedCents < targetCashPriceCents && monthsToAccumulate < 120) {
    monthsToAccumulate += 1;
    const interest = Math.round(accumulatedCents * pot2MonthlyRate);
    accumulatedCents = safeAdd(
      accumulatedCents,
      interest,
      monthlyDepositCents,
    );
    principalDepositedCents = safeAdd(
      principalDepositedCents,
      monthlyDepositCents,
    );
  }
  const estimatedYieldEarnedCents = Math.max(
    0,
    safeSub(accumulatedCents, principalDepositedCents),
  );
  const estimatedReadyMonthKey = addMonthsToMonthKey(
    targetMonth,
    monthsToAccumulate,
  );
  const totalAdvantageVsInstallmentsCents = safeAdd(
    discountSavedCents,
    estimatedYieldEarnedCents,
  );

  const caixinhaTurbo: DecisionPathCaixinhaTurbo = {
    key: 'caixinha_turbo',
    label: 'Plano Caixinha Turbo (À Vista)',
    targetCashPriceCents,
    monthlyDepositCents,
    monthsToAccumulate,
    estimatedReadyMonthKey,
    estimatedYieldEarnedCents,
    discountSavedCents,
    totalAdvantageVsInstallmentsCents,
  };

  // 5. Caminho C — Estratégia Híbrida (Rollover como entrada + parcelamento curto <= 6x)
  const rolloverSummary = computeCategoryRolloverForMonth(
    state,
    targetMonth,
    scope,
  );
  const positiveRolloverPoolCents = Math.max(
    0,
    rolloverSummary.totalCarriedOverCents,
  );
  const upfrontRolloverCents =
    positiveRolloverPoolCents > 0
      ? Math.min(safeAmount, positiveRolloverPoolCents)
      : Math.min(safeAmount, Math.round(safeAmount * 0.3));
  const financedRemainderCents = Math.max(
    0,
    safeSub(safeAmount, upfrontRolloverCents),
  );
  const hybridInstallments =
    financedRemainderCents === 0
      ? 1
      : Math.max(1, Math.min(recommendedBounds.max, 6, safeInstallments));
  const hybridMonthlySliceCents =
    financedRemainderCents === 0
      ? 0
      : (splitInstallmentCents(financedRemainderCents, hybridInstallments)[0] ??
        0);

  const hybridBurnGauge = evaluateAllowanceBurnGauge({
    state,
    targetMonth,
    fundingSource,
    additionalMonthlyInstallmentCents: hybridMonthlySliceCents,
    monthlyAllowanceBudgetCents,
  });

  const hybrid: DecisionPathHybrid = {
    key: 'hybrid_rollover',
    label: 'Híbrida (Entrada + Curto Prazo)',
    upfrontRolloverCents,
    financedRemainderCents,
    hybridInstallments,
    hybridMonthlySliceCents,
    resultingBurnPercent: hybridBurnGauge.burnPercent,
  };

  // 6. Recomendação Final
  let recommendedPath: DecisionSimulationResult['recommendedPath'];
  let recommendationHeadline: string;

  if (
    !vplAnalysis.hasSufficientCardLimit ||
    vplAnalysis.exceedsInstallmentCap ||
    burnGauge.zone === 'coral'
  ) {
    recommendedPath = 'caixinha_turbo';
    recommendationHeadline =
      'Recomendamos Caixinha Turbo (ou Quarentena 48h): preserva a mesada e o teto sem estrangular o mês.';
  } else if (vplAnalysis.verdict === 'prefer_cash_discount') {
    recommendedPath = 'caixinha_turbo';
    recommendationHeadline = `Desconto à vista supera o break-even do Escudo (${vplAnalysis.minimumCashDiscountPercentToBeatInstallments.toFixed(2).replace('.', ',')}%): Caixinha Turbo ou PIX vence.`;
  } else if (hasDurationMismatch || burnGauge.zone === 'amber') {
    recommendedPath = 'hybrid_rollover';
    recommendationHeadline =
      'Estratégia Híbrida recomendada: reduz parcelas para respeitar a vida útil e aliviar a mesada.';
  } else {
    recommendedPath = 'buy_today_credit';
    recommendationHeadline =
      'Parcelamento saudável hoje: cabe no limite do cartão, respeita a vida útil e mantém a mesada verde.';
  }

  return {
    title,
    amountCents: safeAmount,
    desiredInstallments: safeInstallments,
    fundingSource,
    catalogItem,
    estimatedLifespanDays,
    costPerDayCents,
    recommendedBounds,
    hasDurationMismatch,
    durationWarningMessage,
    burnGauge,
    arena: {
      buyToday,
      caixinhaTurbo,
      hybrid,
    },
    recommendedPath,
    recommendationHeadline,
  };
}

export interface CommitStampedAllowanceParams {
  householdId: string;
  title: string;
  amountCents: Cents;
  installments: number;
  fundingSource: AllowanceFundingSource;
  purchaseDate: ISODate;
  closingDay?: number;
  linkedInstallmentPurchaseId?: string;
}

/**
 * Motor 4a — Carimbador de Compromisso na Mesada (Lei Inviolável #19).
 * Gera `AllowanceCommitment` apenas quando `installments > 1` e `fundingSource !== 'general_budget'`.
 */
export function commitStampedAllowanceDecision({
  householdId,
  title,
  amountCents,
  installments,
  fundingSource,
  purchaseDate,
  closingDay = 10,
  linkedInstallmentPurchaseId,
}: CommitStampedAllowanceParams): {
  commitment: AllowanceCommitment | null;
} {
  const safeCount = Math.max(1, Math.trunc(sanitizeNumber(installments, 1)));
  if (safeCount <= 1 || fundingSource === 'general_budget') {
    return { commitment: null };
  }

  const safeAmount = Math.max(0, Math.round(sanitizeNumber(amountCents, 0)));
  const slices = splitInstallmentCents(safeAmount, safeCount);
  const monthlyInstallmentCents = slices[0] ?? 0;

  const startMonthKey = resolveFirstInstallmentMonth(purchaseDate, closingDay);
  const endMonthKey = addMonthsToMonthKey(startMonthKey, safeCount - 1);
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20);

  const commitment: AllowanceCommitment = {
    id: `allow_${slug || 'item'}_${startMonthKey.replace('-', '')}_${safeCount}x`,
    householdId,
    title: title.trim() || 'Compra Carimbada',
    fundingSource,
    monthlyInstallmentCents,
    totalInstallments: safeCount,
    remainingInstallments: safeCount,
    startMonthKey,
    endMonthKey,
    linkedInstallmentPurchaseId,
    active: true,
    createdAt: `${purchaseDate}T12:00:00.000Z`,
  };

  return { commitment };
}

export interface CreateWishQuarantineParams {
  householdId: string;
  title: string;
  amountCents: Cents;
  fundingSource: AllowanceFundingSource;
  desiredInstallments: number;
  catalogItemId?: string;
  reasonNote?: string;
  createdAtISO: string;
}

/**
 * Motor 4b — Trava Anti-Impulso de 48h (`WishQuarantineItem` em status `'cooling_off'`).
 */
export function createWishQuarantineItem({
  householdId,
  title,
  amountCents,
  fundingSource,
  desiredInstallments,
  catalogItemId,
  reasonNote,
  createdAtISO,
}: CreateWishQuarantineParams): WishQuarantineItem {
  const parsedTime = Date.parse(createdAtISO);
  const baseMs = Number.isFinite(parsedTime) ? parsedTime : Date.now();
  const createdISO = new Date(baseMs).toISOString();
  const unlockAtISO = new Date(baseMs + 48 * 3600 * 1000).toISOString();

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);

  return {
    id: `wish_${slug || 'item'}_${Math.trunc(baseMs / 1000)}`,
    householdId,
    title: title.trim() || 'Desejo em Quarentena',
    amountCents: Math.max(0, Math.round(sanitizeNumber(amountCents, 0))),
    catalogItemId,
    fundingSource,
    desiredInstallments: Math.max(
      1,
      Math.trunc(sanitizeNumber(desiredInstallments, 1)),
    ),
    createdAt: createdISO,
    unlockAtISO,
    status: 'cooling_off',
    reasonNote,
  };
}
