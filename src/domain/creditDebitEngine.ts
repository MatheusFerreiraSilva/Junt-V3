import type {
  Cents,
  CreditCard,
  CreditHealthScoreResult,
  DomainSnapshotInput,
  Household,
  InstallmentAnticipationResult,
  InstallmentCapHorizonResult,
  InstallmentCapMonthPoint,
  InstallmentPurchase,
  InvoiceTripartiteSummary,
  ISODate,
  MascotMood,
  MonthKey,
  PurchaseSimulationMonthImpact,
  PurchaseSimulationResult,
  Transaction,
  ViewScope,
} from '../types/finance';
import {
  formatBRL,
  safeAdd,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';
import { analyzeCardBillingCycles } from './cardCycleEngine';
import {
  addMonthsToMonthKey,
  diffMonths,
  projectAllInstallmentsForMonth,
  projectInstallmentForMonth,
  resolveFirstInstallmentMonth,
} from './occurrenceProjection';
import {
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';
import { buildWealthStudioProjections } from './wealthProjectionEngine';

export interface BuildInvoiceTripartiteParams {
  creditCards: CreditCard[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
  creditCardId?: string | 'all';
}

/**
 * Raio-X Tripartite da Fatura (Leis Invioláveis #3 e #5).
 * Decompõe a fatura do cartão no mês em:
 * 1) Parcelas Antigas (>= 2/N)
 * 2) Novas Parcelas (1/N)
 * 3) À Vista no Crédito (1/1) alocada ao ciclo correto via `closingDay` do cartão.
 */
export function buildInvoiceTripartiteSummary({
  creditCards,
  transactions,
  installments,
  targetMonth,
  scope,
  household,
  creditCardId = 'all',
}: BuildInvoiceTripartiteParams): InvoiceTripartiteSummary {
  const cardById = new Map<string, CreditCard>();
  for (const card of creditCards) {
    cardById.set(card.id, card);
  }

  const isSingleCardFilter = creditCardId !== 'all';
  const relevantCards = isSingleCardFilter
    ? creditCards.filter((c) => c.id === creditCardId)
    : creditCards;

  // Camadas 1 e 2: Projeção virtual das parcelas ativas no mês alvo
  const virtualOccurrences = projectAllInstallmentsForMonth(
    installments,
    targetMonth,
    {
      creditCardId: isSingleCardFilter ? creditCardId : undefined,
    },
  );

  let oldInstallmentsCents: Cents = 0;
  let newInstallmentsCents: Cents = 0;

  for (const occ of virtualOccurrences) {
    const effective = resolveAmountForScope(
      occ.amountCents,
      occ.scope,
      occ.categoryId,
      scope,
      household,
    );
    if (effective <= 0) continue;

    if (occ.layer === 'old_installment') {
      oldInstallmentsCents = safeAdd(oldInstallmentsCents, effective);
    } else {
      newInstallmentsCents = safeAdd(newInstallmentsCents, effective);
    }
  }

  // Camada 3: Compras à vista no crédito (1/1) alocadas pelo closingDay do cartão
  let spotCreditCents: Cents = 0;
  const fallbackClosingDay = household.settings.cycleClosingDay;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.paymentMethod !== 'credit') continue;
    if (tx.installmentPurchaseId) continue;
    if (tx.isProgrammed) continue;
    if (isSingleCardFilter && tx.creditCardId !== creditCardId) continue;

    const card = tx.creditCardId ? cardById.get(tx.creditCardId) : undefined;
    const closingDay = card?.closingDay ?? fallbackClosingDay;
    const invoiceMonth = resolveFirstInstallmentMonth(tx.date, closingDay);

    if (invoiceMonth !== targetMonth) continue;

    const effective = resolveTransactionEffectiveAmountForScope(
      tx,
      scope,
      household,
    );
    if (effective > 0) {
      spotCreditCents = safeAdd(spotCreditCents, effective);
    }
  }

  const totalInvoiceCents = safeAdd(
    oldInstallmentsCents,
    newInstallmentsCents,
    spotCreditCents,
  );

  const oldPercent =
    totalInvoiceCents > 0 ? (oldInstallmentsCents / totalInvoiceCents) * 100 : 0;
  const newPercent =
    totalInvoiceCents > 0 ? (newInstallmentsCents / totalInvoiceCents) * 100 : 0;
  const spotPercent =
    totalInvoiceCents > 0 ? (spotCreditCents / totalInvoiceCents) * 100 : 0;

  // Limites e metadados de ciclo
  let totalLimitCents: Cents = 0;
  for (const card of relevantCards) {
    totalLimitCents = safeAdd(
      totalLimitCents,
      Math.max(0, Math.round(sanitizeNumber(card.limitCents, 0))),
    );
  }

  // Comprometimento futuro de parcelas estritamente após `targetMonth` (evita dupla contagem da fatura atual)
  let futureInstallmentsBalanceCents: Cents = 0;
  for (const purchase of installments) {
    if (!purchase.isActive) continue;
    if (isSingleCardFilter && purchase.creditCardId !== creditCardId) continue;

    const totalCount = Math.trunc(sanitizeNumber(purchase.installmentCount, 0));
    const anticipated = Math.max(
      0,
      Math.trunc(sanitizeNumber(purchase.anticipatedCount, 0)),
    );
    const effectiveMax = totalCount - anticipated;
    if (effectiveMax < 1) continue;

    const currentIdx = diffMonths(purchase.firstInstallmentMonth, targetMonth) + 1;
    const startFutureIdx = Math.max(1, currentIdx + 1);
    if (startFutureIdx > effectiveMax) continue;

    const parts = splitInstallmentCents(purchase.totalAmountCents, totalCount);
    for (let idx = startFutureIdx; idx <= effectiveMax; idx += 1) {
      const slice = parts[idx - 1] ?? 0;
      const effectiveSlice = resolveAmountForScope(
        slice,
        purchase.scope,
        purchase.categoryId,
        scope,
        household,
      );
      futureInstallmentsBalanceCents = safeAdd(
        futureInstallmentsBalanceCents,
        effectiveSlice,
      );
    }
  }

  const committedLimitCents = safeAdd(
    totalInvoiceCents,
    futureInstallmentsBalanceCents,
  );
  const availableLimitCents = Math.max(
    0,
    safeSub(totalLimitCents, committedLimitCents),
  );

  const singleMetadataCard =
    relevantCards.length === 1 ? relevantCards[0] : undefined;
  const closingDay = singleMetadataCard?.closingDay ?? null;
  const dueDay = singleMetadataCard?.dueDay ?? null;
  const bestPurchaseDay = closingDay;

  return {
    monthKey: targetMonth,
    creditCardId,
    oldInstallmentsCents,
    legacyInstallmentsCents: oldInstallmentsCents,
    newInstallmentsCents,
    spotCreditCents,
    spotExpensesCents: spotCreditCents,
    totalInvoiceCents,
    oldPercent,
    newPercent,
    spotPercent,
    legacyRatioPercent: oldPercent,
    newRatioPercent: newPercent,
    spotRatioPercent: spotPercent,
    totalLimitCents,
    committedLimitCents,
    availableLimitCents,
    closingDay,
    dueDay,
    bestPurchaseDay,
  };
}

export interface CalculateInstallmentCapHorizonParams {
  installments: InstallmentPurchase[];
  targetMonth: MonthKey;
  monthlyNetIncomeBaseCents: Cents;
  installmentCapPercent: number;
  scope: ViewScope;
  household: Household;
}

/**
 * Termômetro de Teto de Parcelas e Horizonte de Queda em 12 meses (`offset = 0..11`).
 */
export function calculateInstallmentCapHorizon({
  installments,
  targetMonth,
  monthlyNetIncomeBaseCents,
  installmentCapPercent,
  scope,
  household,
}: CalculateInstallmentCapHorizonParams): InstallmentCapHorizonResult {
  const safeIncome = Math.max(
    0,
    Math.round(sanitizeNumber(monthlyNetIncomeBaseCents, 0)),
  );
  const safeCapPercent = Math.max(
    1,
    Math.min(100, sanitizeNumber(installmentCapPercent, 25)),
  );
  const capLimitCents = safeMulPercent(safeIncome, safeCapPercent / 100);

  const months: InstallmentCapMonthPoint[] = [];
  let maxCommitmentPercent = 0;

  for (let offset = 0; offset < 12; offset += 1) {
    const monthKey = addMonthsToMonthKey(targetMonth, offset);
    const occurrences = projectAllInstallmentsForMonth(installments, monthKey);

    let committedInstallmentsCents: Cents = 0;
    for (const occ of occurrences) {
      const effective = resolveAmountForScope(
        occ.amountCents,
        occ.scope,
        occ.categoryId,
        scope,
        household,
      );
      committedInstallmentsCents = safeAdd(committedInstallmentsCents, effective);
    }

    const commitmentIndexPercent =
      safeIncome > 0
        ? (committedInstallmentsCents / safeIncome) * 100
        : committedInstallmentsCents > 0
          ? 100
          : 0;

    if (commitmentIndexPercent > maxCommitmentPercent) {
      maxCommitmentPercent = commitmentIndexPercent;
    }

    months.push({
      monthKey,
      committedInstallmentsCents,
      capLimitCents,
      commitmentIndexPercent,
      freeMarginCents: Math.max(
        0,
        safeSub(capLimitCents, committedInstallmentsCents),
      ),
      isOverCap: committedInstallmentsCents > capLimitCents,
    });
  }

  const baseCommitted = months[0]?.committedInstallmentsCents ?? 0;
  let dropOffHorizonMonth: MonthKey | null = null;
  if (baseCommitted > 0) {
    const thresholdCents = safeMulPercent(baseCommitted, 0.8);
    for (let offset = 1; offset < months.length; offset += 1) {
      if (months[offset].committedInstallmentsCents <= thresholdCents) {
        dropOffHorizonMonth = months[offset].monthKey;
        break;
      }
    }
  }

  return {
    targetMonth,
    monthlyNetIncomeBaseCents: safeIncome,
    installmentCapPercent: safeCapPercent,
    capLimitCents,
    currentCommitmentCents: months[0]?.committedInstallmentsCents ?? 0,
    currentCommitmentPercent: months[0]?.commitmentIndexPercent ?? 0,
    maxCommitmentPercent,
    dropOffHorizonMonth,
    months,
  };
}

export interface SimulatePurchaseDecisionParams {
  description: string;
  totalAmountCents: Cents;
  installmentCount: number;
  creditCardId: string;
  cashDiscountPercent: number;
  purchaseDate: ISODate;
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
  creditCards: CreditCard[];
  installments: InstallmentPurchase[];
  monthlyNetIncomeBaseCents: Cents;
}

/**
 * Simulador Inteligente de Compra: VPL vs. Desconto à Vista e Teste de Teto nos próximos 12 meses.
 */
export function simulatePurchaseDecision({
  description,
  totalAmountCents,
  installmentCount,
  creditCardId,
  cashDiscountPercent,
  purchaseDate,
  targetMonth,
  scope,
  household,
  creditCards,
  installments,
  monthlyNetIncomeBaseCents,
}: SimulatePurchaseDecisionParams): PurchaseSimulationResult {
  const safeTotal = Math.max(
    0,
    Math.round(sanitizeNumber(totalAmountCents, 0)),
  );
  const safeCount = Math.max(
    1,
    Math.trunc(sanitizeNumber(installmentCount, 1)),
  );
  const safeDiscountPercent = Math.max(
    0,
    Math.min(100, sanitizeNumber(cashDiscountPercent, 0)),
  );
  const safeIncome = Math.max(
    0,
    Math.round(sanitizeNumber(monthlyNetIncomeBaseCents, 0)),
  );
  const capPercent = Math.max(
    1,
    Math.min(100, sanitizeNumber(household.settings.installmentCapPercent, 25)),
  );

  // 1. Análise de VPL (Valor Presente Líquido)
  const discountCents = safeMulPercent(safeTotal, safeDiscountPercent / 100);
  const cashPriceCents = Math.max(0, safeSub(safeTotal, discountCents));
  const slices = splitInstallmentCents(safeTotal, safeCount);
  const monthlyInstallmentCents = slices[0] ?? 0;

  const riskFreeRate = Math.max(
    0,
    sanitizeNumber(household.settings.riskFreeMonthlyRate, 0.0075),
  );
  const npvFloat = slices.reduce(
    (acc, slice, idx) => acc + slice / Math.pow(1 + riskFreeRate, idx + 1),
    0,
  );
  const npvInstallmentsCents = Math.round(npvFloat);

  let financiallyBetterOption: 'cash' | 'installments' | 'neutral' = 'neutral';
  let realGainCents: Cents = 0;

  if (cashPriceCents < npvInstallmentsCents) {
    financiallyBetterOption = 'cash';
    realGainCents = safeSub(npvInstallmentsCents, cashPriceCents);
  } else if (npvInstallmentsCents < cashPriceCents) {
    financiallyBetterOption = 'installments';
    realGainCents = safeSub(cashPriceCents, npvInstallmentsCents);
  }

  const recommendation: 'cash_with_discount' | 'installment_invest_difference' =
    financiallyBetterOption === 'cash'
      ? 'cash_with_discount'
      : 'installment_invest_difference';

  // 2. Impacto no Teto de Parcelas pelos próximos 12 meses
  const selectedCard = creditCards.find((c) => c.id === creditCardId);
  const closingDay =
    selectedCard?.closingDay ?? household.settings.cycleClosingDay;
  const firstInstallmentMonth = resolveFirstInstallmentMonth(
    purchaseDate,
    closingDay,
  );

  const baselineHorizon = calculateInstallmentCapHorizon({
    installments,
    targetMonth,
    monthlyNetIncomeBaseCents: safeIncome,
    installmentCapPercent: capPercent,
    scope,
    household,
  });

  const impactedMonths: PurchaseSimulationMonthImpact[] = [];
  let maxProjectedCommitmentPercent = 0;
  let firstBlockedMonth: MonthKey | null = null;
  let firstWarningMonth: MonthKey | null = null;

  for (const basePoint of baselineHorizon.months) {
    const idxFromStart = diffMonths(firstInstallmentMonth, basePoint.monthKey);
    const addedInstallmentCents =
      safeCount >= 2 && idxFromStart >= 0 && idxFromStart < safeCount
        ? (slices[idxFromStart] ?? 0)
        : 0;

    const committedAfterCents = safeAdd(
      basePoint.committedInstallmentsCents,
      addedInstallmentCents,
    );

    const projectedICPercent =
      safeIncome > 0
        ? (committedAfterCents / safeIncome) * 100
        : committedAfterCents > 0
          ? 100
          : 0;

    if (projectedICPercent > maxProjectedCommitmentPercent) {
      maxProjectedCommitmentPercent = projectedICPercent;
    }

    if (firstBlockedMonth === null && projectedICPercent > capPercent) {
      firstBlockedMonth = basePoint.monthKey;
    } else if (
      firstWarningMonth === null &&
      projectedICPercent > 0.85 * capPercent
    ) {
      firstWarningMonth = basePoint.monthKey;
    }

    impactedMonths.push({
      monthKey: basePoint.monthKey,
      committedBeforeCents: basePoint.committedInstallmentsCents,
      addedInstallmentCents,
      committedAfterCents,
      commitmentBeforePercent: basePoint.commitmentIndexPercent,
      commitmentAfterPercent: projectedICPercent,
      projectedICPercent,
    });
  }

  let verdict: 'approved' | 'warning' | 'blocked' = 'approved';
  let bottleneckMonth: MonthKey | null = null;
  let mascotMood: MascotMood =
    financiallyBetterOption === 'cash' && safeDiscountPercent > 0
      ? 'flower_wink'
      : 'sun_cheerful';

  if (firstBlockedMonth !== null) {
    verdict = 'blocked';
    bottleneckMonth = firstBlockedMonth;
    mascotMood = 'coral_alert';
  } else if (firstWarningMonth !== null) {
    verdict = 'warning';
    bottleneckMonth = firstWarningMonth;
    mascotMood = 'mountain_sweating';
  }

  const vplAdvice =
    financiallyBetterOption === 'cash'
      ? `À vista com desconto você economiza ${formatBRL(realGainCents)} reais frente ao rendimento do Escudo.`
      : financiallyBetterOption === 'installments'
        ? `Parcelar e manter o dinheiro aplicado no Escudo gera uma vantagem estimada de ${formatBRL(realGainCents)}.`
        : 'As duas opções têm custo financeiro equivalente hoje.';

  let humanHeadline = '';
  let humanExplanation = '';

  if (verdict === 'blocked') {
    humanHeadline = 'Compra ultrapassa o Teto de Parcelas combinado';
    humanExplanation = `Em ${bottleneckMonth}, suas parcelas atingem ${maxProjectedCommitmentPercent.toFixed(1).replace('.', ',')}% da renda líquida (acima do teto de ${capPercent}%). ${vplAdvice}`;
  } else if (verdict === 'warning') {
    humanHeadline = 'Cabe no teto, mas aproxima você do limite';
    humanExplanation = `Em ${bottleneckMonth}, o comprometimento chega a ${maxProjectedCommitmentPercent.toFixed(1).replace('.', ',')}% (perto do teto de ${capPercent}%). ${vplAdvice}`;
  } else {
    humanHeadline =
      financiallyBetterOption === 'cash' && safeDiscountPercent > 0
        ? 'Desconto à vista compensa muito!'
        : 'Compra dentro do Teto de Parcelas';
    humanExplanation = `O comprometimento máximo nos próximos 12 meses fica em ${maxProjectedCommitmentPercent.toFixed(1).replace('.', ',')}% (teto de ${capPercent}%). ${vplAdvice}`;
  }

  return {
    description,
    totalAmountCents: safeTotal,
    cashDiscountPercent: safeDiscountPercent,
    cashPriceCents,
    installmentCount: safeCount,
    monthlyInstallmentCents,
    installmentNpvCents: npvInstallmentsCents,
    npvInstallmentsCents,
    netAdvantageCents: realGainCents,
    realGainCents,
    recommendation,
    financiallyBetterOption,
    verdict,
    bottleneckMonth,
    mascotMood,
    humanHeadline,
    humanExplanation,
    maxProjectedCommitmentPercent,
    capPercent,
    firstInstallmentMonth,
    impactedMonths,
  };
}

export interface EvaluateCreditHealthScoreParams {
  tripartiteSummary: InvoiceTripartiteSummary;
  capHorizon: InstallmentCapHorizonResult;
  installments: InstallmentPurchase[];
  scope: ViewScope;
  household: Household;
}

/**
 * Score de Uso Inteligente (0–100) + Detector Unificado de Fragmentação.
 * O alerta de fragmentação dispara apenas com 3 ou mais parcelamentos ativos < R$ 150,00.
 */
export function evaluateCreditHealthScore({
  tripartiteSummary,
  capHorizon,
  installments,
  scope,
  household,
}: EvaluateCreditHealthScoreParams): CreditHealthScoreResult {
  const fragmentedPurchases: InstallmentPurchase[] = [];
  let fragmentationMonthlyNoiseCents: Cents = 0;

  for (const purchase of installments) {
    if (!purchase.isActive) continue;
    if (purchase.installmentCount < 2) continue;
    if (purchase.installmentCount - purchase.anticipatedCount <= 0) continue;
    if (purchase.totalAmountCents >= 15000) continue; // < R$ 150,00

    const scopeTotal = resolveAmountForScope(
      purchase.totalAmountCents,
      purchase.scope,
      purchase.categoryId,
      scope,
      household,
    );
    if (scopeTotal <= 0) continue;

    fragmentedPurchases.push(purchase);

    const occ = projectInstallmentForMonth(purchase, capHorizon.targetMonth);
    const slice =
      occ?.amountCents ??
      splitInstallmentCents(
        purchase.totalAmountCents,
        purchase.installmentCount,
      )[0] ??
      0;
    const scopeMonthlySlice = resolveAmountForScope(
      slice,
      purchase.scope,
      purchase.categoryId,
      scope,
      household,
    );
    fragmentationMonthlyNoiseCents = safeAdd(
      fragmentationMonthlyNoiseCents,
      scopeMonthlySlice,
    );
  }

  const fragmentedCount = fragmentedPurchases.length;
  const showFragmentationAlert = fragmentedCount >= 3;

  // Pilar 1: Respeito ao Teto de Parcelas (até 40 pts)
  const ic0 = capHorizon.currentCommitmentPercent;
  const cap = Math.max(1, capHorizon.installmentCapPercent);
  let capRespectPts = 40;
  if (ic0 >= cap) {
    capRespectPts = 0;
  } else if (ic0 > 0.6 * cap) {
    capRespectPts = 40 * ((cap - ic0) / (0.4 * cap));
  }

  // Pilar 2: Equilíbrio À Vista vs. Parcelado na Fatura (até 25 pts)
  const totalInvoice = tripartiteSummary.totalInvoiceCents;
  const installmentsTotal = safeAdd(
    tripartiteSummary.oldInstallmentsCents,
    tripartiteSummary.newInstallmentsCents,
  );
  const installmentsShare =
    totalInvoice > 0 ? installmentsTotal / totalInvoice : 0;
  let spotVsInstallmentPts = 25;
  if (totalInvoice > 0 && installmentsShare > 0.65) {
    spotVsInstallmentPts = Math.max(0, 25 * ((1 - installmentsShare) / 0.35));
  }

  // Pilar 3: Disciplina Anti-Fragmentação (até 20 pts)
  let antiFragmentationPts = 20;
  if (fragmentedCount >= 5) {
    antiFragmentationPts = 0;
  } else if (fragmentedCount >= 3) {
    antiFragmentationPts = 5;
  } else if (fragmentedCount >= 1) {
    antiFragmentationPts = 14;
  }

  // Pilar 4: Folga de Limite dos Cartões (até 15 pts)
  const limitUtilization =
    tripartiteSummary.totalLimitCents > 0
      ? tripartiteSummary.committedLimitCents / tripartiteSummary.totalLimitCents
      : 0;
  let limitHeadroomPts = 15;
  if (limitUtilization >= 0.85) {
    limitHeadroomPts = 0;
  } else if (limitUtilization > 0.3) {
    limitHeadroomPts = 15 * ((0.85 - limitUtilization) / 0.55);
  }

  const rawScore =
    capRespectPts +
    spotVsInstallmentPts +
    antiFragmentationPts +
    limitHeadroomPts;
  const score = Math.round(Math.min(100, Math.max(0, rawScore)));

  let gradeLabel = 'Excelente';
  if (score < 45) {
    gradeLabel = 'Zona de Risco';
  } else if (score < 65) {
    gradeLabel = 'Atenção';
  } else if (score < 85) {
    gradeLabel = 'Saudável';
  }

  const tips: string[] = [];
  if (ic0 >= cap) {
    tips.push(
      'Congele novos parcelamentos até o comprometimento voltar para baixo do teto.',
    );
  } else if (ic0 > 0.75 * cap) {
    tips.push(
      'Seu teto de parcelas está próximo do limite; priorize compras à vista neste ciclo.',
    );
  }
  if (showFragmentationAlert) {
    tips.push(
      `Você tem ${fragmentedCount} micro-parcelamentos abaixo de R$ 150,00 travando ${formatBRL(fragmentationMonthlyNoiseCents)}/mês.`,
    );
  }
  if (installmentsShare > 0.65) {
    tips.push(
      'Mais de 65% da fatura vem de parcelas; antecipar carnês com desconto pode aliviar os próximos meses.',
    );
  }
  if (limitUtilization > 0.7) {
    tips.push(
      'Uso elevado do limite total dos cartões; mantenha margem para imprevistos.',
    );
  }
  if (tips.length === 0) {
    tips.push(
      'Excelente equilíbrio entre compras à vista, teto de parcelas e folga de limite.',
    );
  }

  return {
    score,
    gradeLabel,
    showFragmentationAlert,
    fragmentedCount,
    fragmentationMonthlyNoiseCents,
    fragmentedPurchases,
    pillars: {
      capRespectPts: Math.round(capRespectPts),
      spotVsInstallmentPts: Math.round(spotVsInstallmentPts),
      antiFragmentationPts: Math.round(antiFragmentationPts),
      limitHeadroomPts: Math.round(limitHeadroomPts),
    },
    tips,
  };
}

export interface CalculateInstallmentAnticipationParams {
  purchase: InstallmentPurchase;
  installmentsToAnticipate: number;
  discountAmountCents: Cents;
}

/**
 * Simulador de Antecipação de Parcelas: calcula o valor bruto das últimas `count` parcelas
 * restantes, abate o desconto negociado e informa o saldo de parcelas remanescente.
 */
export function calculateInstallmentAnticipation({
  purchase,
  installmentsToAnticipate,
  discountAmountCents,
}: CalculateInstallmentAnticipationParams): InstallmentAnticipationResult {
  const totalCount = Math.max(
    1,
    Math.trunc(sanitizeNumber(purchase.installmentCount, 1)),
  );
  const alreadyAnticipated = Math.max(
    0,
    Math.trunc(sanitizeNumber(purchase.anticipatedCount, 0)),
  );
  const remainingCount = Math.max(0, totalCount - alreadyAnticipated);

  if (remainingCount === 0) {
    return {
      installmentPurchaseId: purchase.id,
      anticipatedCount: 0,
      grossAnticipatedCents: 0,
      discountAmountCents: 0,
      netToPayTodayCents: 0,
      newRemainingInstallments: 0,
    };
  }

  const count = Math.min(
    remainingCount,
    Math.max(1, Math.trunc(sanitizeNumber(installmentsToAnticipate, 1))),
  );
  const slices = splitInstallmentCents(purchase.totalAmountCents, totalCount);

  let grossAnticipatedCents: Cents = 0;
  for (let i = remainingCount - count; i < remainingCount; i += 1) {
    grossAnticipatedCents = safeAdd(grossAnticipatedCents, slices[i] ?? 0);
  }

  const safeDiscount = Math.max(
    0,
    Math.round(sanitizeNumber(discountAmountCents, 0)),
  );
  const boundedDiscount = Math.min(grossAnticipatedCents, safeDiscount);
  const netToPayTodayCents = Math.max(
    0,
    safeSub(grossAnticipatedCents, boundedDiscount),
  );

  return {
    installmentPurchaseId: purchase.id,
    anticipatedCount: count,
    grossAnticipatedCents,
    discountAmountCents: boundedDiscount,
    netToPayTodayCents,
    newRemainingInstallments: remainingCount - count,
  };
}

// ============================================================================
// SIMULADOR VPL 2.0 INTEGRADO AO CICLO DE CARTÃO & RENDIMENTO REAL DO ESCUDO
// ============================================================================

export interface PurchaseOracleV2Analysis {
  purchaseAmountCents: Cents;
  installments: number;
  selectedCardId: string | null;
  selectedCardName: string | null;
  hasSufficientCardLimit: boolean;
  cardLimitShortfallCents: Cents;
  daysOfFloatIfBoughtToday: number;
  shieldMonthlyYieldRate: number;
  presentValueOfInstallmentsCents: Cents;
  cashDiscountedCents: Cents;
  npvSavingsVsCashCents: Cents;
  minimumCashDiscountPercentToBeatInstallments: number;
  projectedInstallmentCapPercent: number;
  exceedsInstallmentCap: boolean;
  verdict:
    | 'card_limit_blocked'
    | 'cap_risk'
    | 'prefer_cash_discount'
    | 'optimal_installments';
  explanation: string;
}

export interface SimulateInstallmentPurchaseV2Params {
  purchaseAmountCents: Cents;
  installments: number;
  cashDiscountPercent?: number;
  cardId?: string;
  state: DomainSnapshotInput;
  referenceDate?: ISODate;
  targetMonth?: MonthKey;
  scope?: ViewScope;
}

function resolveSnapshotMonthlyIncomeBase(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  scope: ViewScope,
): Cents {
  let confirmedTxIncome: Cents = 0;
  for (const tx of state.transactions) {
    if (tx.monthKey !== targetMonth || tx.type !== 'income' || !tx.isSettled) {
      continue;
    }
    confirmedTxIncome = safeAdd(
      confirmedTxIncome,
      resolveTransactionEffectiveAmountForScope(tx, scope, state.household),
    );
  }

  let paidShiftsNet: Cents = 0;
  for (const shift of state.medicalShifts) {
    if (shift.monthKey !== targetMonth || shift.status !== 'paid_reconciled') {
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
      state.household.profileMode === 'individual_solo'
        ? 'partnerA'
        : 'couple';
    paidShiftsNet = safeAdd(
      paidShiftsNet,
      resolveAmountForScope(
        baseNet,
        shiftScope,
        'cat_saude',
        scope,
        state.household,
      ),
    );
  }

  const realized = safeAdd(confirmedTxIncome, paidShiftsNet);
  if (realized > 0) return realized;

  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  if (
    state.household.profileMode === 'individual_solo' ||
    scope === 'couple'
  ) {
    return Object.values(state.household.members).reduce(
      (acc, m) =>
        safeAdd(
          acc,
          Math.max(0, Math.round(sanitizeNumber(m.monthlyIncomeCents, 0))),
        ),
      0,
    );
  }

  if (scope === 'partnerA' && partnerA) {
    return Math.max(0, Math.round(sanitizeNumber(partnerA.monthlyIncomeCents, 0)));
  }
  if (scope === 'partnerB' && partnerB) {
    return Math.max(0, Math.round(sanitizeNumber(partnerB.monthlyIncomeCents, 0)));
  }
  return 0;
}

/**
 * Oráculo VPL 2.0: integra o Radar de Ciclo de Cartão (`analyzeCardBillingCycles`),
 * o rendimento líquido real do Escudo (`buildWealthStudioProjections`) e o Teto de Parcelas 12m.
 */
export function simulateInstallmentPurchaseV2({
  purchaseAmountCents,
  installments,
  cashDiscountPercent = 0,
  cardId,
  state,
  referenceDate,
  targetMonth,
  scope,
}: SimulateInstallmentPurchaseV2Params): PurchaseOracleV2Analysis {
  const safeAmount = Math.max(
    0,
    Math.round(sanitizeNumber(purchaseAmountCents, 0)),
  );
  const safeCount = Math.max(
    1,
    Math.trunc(sanitizeNumber(installments, 1)),
  );
  const safeDiscountPercent = Math.max(
    0,
    Math.min(100, sanitizeNumber(cashDiscountPercent, 0)),
  );

  const effectiveRefDate =
    referenceDate ?? new Date().toISOString().slice(0, 10);
  const effectiveMonth: MonthKey =
    targetMonth ?? effectiveRefDate.slice(0, 7);
  const effectiveScope: ViewScope =
    scope ??
    (state.household.profileMode === 'individual_solo'
      ? 'partnerA'
      : 'couple');

  // 1. Checagem de Limite Real & Fôlego de Ciclo do Cartão (Lei #12)
  const cardRadar = analyzeCardBillingCycles(state, effectiveRefDate);
  const selectedCard = cardId
    ? (cardRadar.cards.find((c) => c.cardId === cardId) ?? null)
    : (cardRadar.bestCardToday ?? cardRadar.cards[0] ?? null);

  const availableLimitCents = selectedCard?.availableLimitCents ?? 0;
  const hasSufficientCardLimit =
    selectedCard !== null
      ? safeAmount <= availableLimitCents
      : safeAmount === 0;
  const cardLimitShortfallCents = hasSufficientCardLimit
    ? 0
    : Math.max(0, safeSub(safeAmount, availableLimitCents));
  const daysOfFloatIfBoughtToday = selectedCard?.daysOfFloatToday ?? 0;

  // 2. Custo de oportunidade real líquido do Bloco 1 (Escudo Patrimonial - LASTRO)
  const wealthSummary = buildWealthStudioProjections(state, effectiveMonth, 12);
  const shieldRate = wealthSummary.potProjections.shield_p1?.effectiveNetMonthlyRate;
  const fallbackRate = Math.max(
    0,
    sanitizeNumber(state.household.settings.riskFreeMonthlyRate, 0.0075),
  );
  const shieldMonthlyYieldRate =
    typeof shieldRate === 'number' && Number.isFinite(shieldRate) && shieldRate > 0
      ? shieldRate
      : fallbackRate;

  // 3. Cálculo exato de VPL em centavos e desconto break-even no PIX
  const slices = splitInstallmentCents(safeAmount, safeCount);
  const npvFloat = slices.reduce(
    (acc, slice, idx) =>
      acc + slice / Math.pow(1 + shieldMonthlyYieldRate, idx + 1),
    0,
  );
  const presentValueOfInstallmentsCents = Math.round(npvFloat);

  const discountCents = safeMulPercent(safeAmount, safeDiscountPercent / 100);
  const cashDiscountedCents = Math.max(0, safeSub(safeAmount, discountCents));

  // Positivo: parcelar economiza dinheiro em VP frente ao pagamento à vista
  // Negativo: pagar à vista com desconto é mais vantajoso que parcelar
  const npvSavingsVsCashCents = safeSub(
    cashDiscountedCents,
    presentValueOfInstallmentsCents,
  );

  const minimumCashDiscountPercentToBeatInstallments =
    safeAmount > 0
      ? Math.max(
          0,
          Number(
            (
              ((safeAmount - presentValueOfInstallmentsCents) * 100) /
              safeAmount
            ).toFixed(2),
          ),
        )
      : 0;

  // 4. Impacto no Teto Global de Parcelas pelos próximos 12 meses
  const monthlyNetIncomeBaseCents = resolveSnapshotMonthlyIncomeBase(
    state,
    effectiveMonth,
    effectiveScope,
  );
  const capPercent = Math.max(
    1,
    Math.min(
      100,
      sanitizeNumber(state.household.settings.installmentCapPercent, 25),
    ),
  );

  const baselineHorizon = calculateInstallmentCapHorizon({
    installments: state.installments,
    targetMonth: effectiveMonth,
    monthlyNetIncomeBaseCents,
    installmentCapPercent: capPercent,
    scope: effectiveScope,
    household: state.household,
  });

  const closingDay =
    selectedCard?.closingDay ?? state.household.settings.cycleClosingDay;
  const firstInstallmentMonth = resolveFirstInstallmentMonth(
    effectiveRefDate,
    closingDay,
  );

  let projectedInstallmentCapPercent = 0;
  for (const point of baselineHorizon.months) {
    const idxFromStart = diffMonths(firstInstallmentMonth, point.monthKey);
    const addedCents =
      safeCount >= 2 && idxFromStart >= 0 && idxFromStart < safeCount
        ? (slices[idxFromStart] ?? 0)
        : 0;
    const afterCents = safeAdd(point.committedInstallmentsCents, addedCents);
    const ratioPercent =
      monthlyNetIncomeBaseCents > 0
        ? (afterCents / monthlyNetIncomeBaseCents) * 100
        : afterCents > 0
          ? 100
          : 0;
    if (ratioPercent > projectedInstallmentCapPercent) {
      projectedInstallmentCapPercent = ratioPercent;
    }
  }
  projectedInstallmentCapPercent = Number(
    projectedInstallmentCapPercent.toFixed(1),
  );
  const exceedsInstallmentCap = projectedInstallmentCapPercent > capPercent;

  // 5. Veredito e explicação determinística
  let verdict: PurchaseOracleV2Analysis['verdict'];
  let explanation: string;

  if (!hasSufficientCardLimit) {
    verdict = 'card_limit_blocked';
    explanation = selectedCard
      ? `Limite insuficiente no cartão ${selectedCard.cardName}: faltam ${formatBRL(cardLimitShortfallCents)} de limite livre para cobrir ${formatBRL(safeAmount)}.`
      : `Nenhum cartão com limite disponível para cobrir ${formatBRL(safeAmount)}.`;
  } else if (exceedsInstallmentCap) {
    verdict = 'cap_risk';
    explanation = `O parcelamento em ${safeCount}x eleva o comprometimento mensal máximo para ${projectedInstallmentCapPercent.toFixed(1).replace('.', ',')}% da renda líquida, ultrapassando o teto combinado de ${capPercent}%.`;
  } else if (npvSavingsVsCashCents < 0) {
    verdict = 'prefer_cash_discount';
    explanation = `O desconto à vista de ${safeDiscountPercent.toFixed(1).replace('.', ',')}% supera o break-even do Escudo (${minimumCashDiscountPercentToBeatInstallments.toFixed(2).replace('.', ',')}%), gerando economia líquida de ${formatBRL(Math.abs(npvSavingsVsCashCents))} em valor presente.`;
  } else {
    verdict = 'optimal_installments';
    explanation = `Parcelar em ${safeCount}x no cartão ${selectedCard?.cardName ?? 'selecionado'} garante ${daysOfFloatIfBoughtToday} dias de fôlego hoje e vantagem líquida estimada de ${formatBRL(npvSavingsVsCashCents)} frente ao pagamento à vista (break-even no PIX: ${minimumCashDiscountPercentToBeatInstallments.toFixed(2).replace('.', ',')}%).`;
  }

  return {
    purchaseAmountCents: safeAmount,
    installments: safeCount,
    selectedCardId: selectedCard?.cardId ?? null,
    selectedCardName: selectedCard?.cardName ?? null,
    hasSufficientCardLimit,
    cardLimitShortfallCents,
    daysOfFloatIfBoughtToday,
    shieldMonthlyYieldRate,
    presentValueOfInstallmentsCents,
    cashDiscountedCents,
    npvSavingsVsCashCents,
    minimumCashDiscountPercentToBeatInstallments,
    projectedInstallmentCapPercent,
    exceedsInstallmentCap,
    verdict,
    explanation,
  };
}

