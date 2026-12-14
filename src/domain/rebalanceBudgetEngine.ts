import type {
  BudgetInvariantCheck,
  BudgetProvenanceEntry,
  BudgetReinforcement,
  CategoryBudget,
  CategoryBudgetsReport,
  CategoryBudgetStatus,
  CategoryDefinition,
  Cents,
  Household,
  InstallmentPurchase,
  MonthKey,
  RebalanceDonorOption,
  RebalanceSuggestion,
  Transaction,
  ViewScope,
} from '../types/finance';
import { safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { projectAllInstallmentsForMonth } from './occurrenceProjection';
import {
  resolveAmountForScope,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

export interface CalculateCategorySpentParams {
  categoryId: string;
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
  transactions: Transaction[];
  installments: InstallmentPurchase[];
}

/**
 * Calcula o gasto realizado em uma categoria no mês e escopo selecionados (Lei #4 e Lei #5).
 * Reutiliza `resolveTransactionEffectiveAmountForScope` (para PurchaseSplit e rateio) e
 * `projectAllInstallmentsForMonth` (para parcelas virtuais), ignorando transferências internas
 * e despesas programadas ainda não efetivadas.
 */
export function calculateCategorySpentCents({
  categoryId,
  targetMonth,
  scope,
  household,
  transactions,
  installments,
}: CalculateCategorySpentParams): Cents {
  let totalSpentCents = 0;

  for (const tx of transactions) {
    if (tx.monthKey !== targetMonth) continue;
    if (tx.type !== 'expense') continue;
    if (tx.installmentPurchaseId) continue;
    if (tx.isProgrammed && !tx.isSettled) continue;

    const amount = resolveTransactionEffectiveAmountForScope(
      tx,
      scope,
      household,
      categoryId,
    );
    if (amount > 0) {
      totalSpentCents = safeAdd(totalSpentCents, amount);
    }
  }

  const projectedInstallments = projectAllInstallmentsForMonth(
    installments,
    targetMonth,
  );
  for (const occ of projectedInstallments) {
    if (occ.categoryId !== categoryId) continue;

    const amount = resolveAmountForScope(
      occ.amountCents,
      occ.scope,
      occ.categoryId,
      scope,
      household,
    );
    if (amount > 0) {
      totalSpentCents = safeAdd(totalSpentCents, amount);
    }
  }

  return totalSpentCents;
}

export interface ComputeCategoryBudgetsParams {
  categories: CategoryDefinition[];
  budgets: CategoryBudget[];
  reinforcements: BudgetReinforcement[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
}

/**
 * Consolida os orçamentos efetivos, gastos realizados, trilha de proveniência de reforços
 * e validação da invariante global de conservação orçamentária (Lei #4).
 */
export function computeCategoryBudgetsStatus({
  categories,
  budgets,
  reinforcements,
  transactions,
  installments,
  targetMonth,
  scope,
  household,
}: ComputeCategoryBudgetsParams): CategoryBudgetsReport {
  const categoryById = new Map<string, CategoryDefinition>();
  for (const cat of categories) {
    categoryById.set(cat.id, cat);
  }

  const baseLimitByCategory = new Map<string, Cents>();
  for (const budget of budgets) {
    if (budget.monthKey !== targetMonth) continue;
    const prev = baseLimitByCategory.get(budget.categoryId) ?? 0;
    const next = Math.max(0, Math.round(sanitizeNumber(budget.baseLimitCents, 0)));
    baseLimitByCategory.set(budget.categoryId, safeAdd(prev, next));
  }

  const receivedByCategory = new Map<string, Cents>();
  const cededByCategory = new Map<string, Cents>();
  const provenanceByCategory = new Map<string, BudgetProvenanceEntry[]>();

  let freeReserveInjectedCents = 0;

  const monthReinforcements = reinforcements
    .filter((r) => r.monthKey === targetMonth)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (const r of monthReinforcements) {
    const amountCents = Math.round(sanitizeNumber(r.amountCents, 0));
    if (amountCents <= 0) continue;
    if (r.fromCategoryId === r.toCategoryId) continue;
    if (!categoryById.has(r.toCategoryId)) continue;
    if (r.fromCategoryId !== 'free_reserve' && !categoryById.has(r.fromCategoryId)) {
      continue;
    }

    const fromName =
      r.fromCategoryId === 'free_reserve'
        ? 'Reserva Livre'
        : (categoryById.get(r.fromCategoryId)?.name ?? r.fromCategoryId);
    const toName = categoryById.get(r.toCategoryId)?.name ?? r.toCategoryId;

    // Entrada na categoria destino
    receivedByCategory.set(
      r.toCategoryId,
      safeAdd(receivedByCategory.get(r.toCategoryId) ?? 0, amountCents),
    );
    const toTrail = provenanceByCategory.get(r.toCategoryId) ?? [];
    toTrail.push({
      id: r.id,
      direction: 'in',
      counterpartyCategoryId: r.fromCategoryId,
      counterpartyName: fromName,
      amountCents,
      reason: r.reason,
      createdAt: r.createdAt,
    });
    provenanceByCategory.set(r.toCategoryId, toTrail);

    if (r.fromCategoryId === 'free_reserve') {
      freeReserveInjectedCents = safeAdd(freeReserveInjectedCents, amountCents);
    } else {
      // Saída da categoria doadora
      cededByCategory.set(
        r.fromCategoryId,
        safeAdd(cededByCategory.get(r.fromCategoryId) ?? 0, amountCents),
      );
      const fromTrail = provenanceByCategory.get(r.fromCategoryId) ?? [];
      fromTrail.push({
        id: r.id,
        direction: 'out',
        counterpartyCategoryId: r.toCategoryId,
        counterpartyName: toName,
        amountCents,
        reason: r.reason,
        createdAt: r.createdAt,
      });
      provenanceByCategory.set(r.fromCategoryId, fromTrail);
    }
  }

  const statuses: CategoryBudgetStatus[] = [];
  let totalBaseCents = 0;
  let totalEffectiveCents = 0;
  let totalSpentCents = 0;
  let totalRemainingCents = 0;

  for (const cat of categories) {
    const baseLimitCents = baseLimitByCategory.get(cat.id) ?? 0;
    const receivedReinforcementsCents = receivedByCategory.get(cat.id) ?? 0;
    const cededReinforcementsCents = cededByCategory.get(cat.id) ?? 0;

    const effectiveLimitCents = safeSub(
      safeAdd(baseLimitCents, receivedReinforcementsCents),
      cededReinforcementsCents,
    );

    const spentCents = calculateCategorySpentCents({
      categoryId: cat.id,
      targetMonth,
      scope,
      household,
      transactions,
      installments,
    });

    const remainingCents = safeSub(effectiveLimitCents, spentCents);
    const overrunCents = Math.max(0, safeSub(spentCents, effectiveLimitCents));
    const usagePercent =
      effectiveLimitCents > 0
        ? (spentCents / effectiveLimitCents) * 100
        : spentCents > 0
          ? 100
          : 0;

    statuses.push({
      categoryId: cat.id,
      categoryName: cat.name,
      icon: cat.icon,
      colorToken: cat.colorToken,
      isFoodOrVariableHighFreq: Boolean(cat.isFoodOrVariableHighFreq),
      monthKey: targetMonth,
      scope,
      baseLimitCents,
      receivedReinforcementsCents,
      cededReinforcementsCents,
      effectiveLimitCents,
      spentCents,
      remainingCents,
      overrunCents,
      usagePercent,
      provenanceTrail: provenanceByCategory.get(cat.id) ?? [],
    });

    totalBaseCents = safeAdd(totalBaseCents, baseLimitCents);
    totalEffectiveCents = safeAdd(totalEffectiveCents, effectiveLimitCents);
    totalSpentCents = safeAdd(totalSpentCents, spentCents);
    totalRemainingCents = safeAdd(totalRemainingCents, remainingCents);
  }

  const invariantCheck: BudgetInvariantCheck = {
    totalBaseCents,
    totalEffectiveCents,
    freeReserveInjectedCents,
    isBalanced:
      totalEffectiveCents === safeAdd(totalBaseCents, freeReserveInjectedCents),
  };

  return {
    monthKey: targetMonth,
    scope,
    statuses,
    invariantCheck,
    totalSpentCents,
    totalRemainingCents,
  };
}

export interface ValidateBudgetRebalanceParams {
  fromCategoryId: string | 'free_reserve';
  toCategoryId: string;
  amountCents: Cents;
  statuses: CategoryBudgetStatus[];
  availableFreeReserveCents?: Cents;
}

/**
 * Valida se um remanejamento entre categorias (ou a partir da reserva livre)
 * respeita os limites de folga disponível e integridade da Lei #4.
 */
export function validateBudgetRebalance({
  fromCategoryId,
  toCategoryId,
  amountCents,
  statuses,
  availableFreeReserveCents,
}: ValidateBudgetRebalanceParams): { valid: boolean; reason?: string } {
  const safeAmount = Math.round(sanitizeNumber(amountCents, 0));

  if (safeAmount <= 0) {
    return {
      valid: false,
      reason: 'O valor do remanejamento deve ser maior que zero.',
    };
  }

  if (fromCategoryId === toCategoryId) {
    return {
      valid: false,
      reason: 'Escolha uma categoria de origem diferente da categoria de destino.',
    };
  }

  const targetStatus = statuses.find((s) => s.categoryId === toCategoryId);
  if (!targetStatus) {
    return {
      valid: false,
      reason: 'Categoria de destino não encontrada no orçamento do mês.',
    };
  }

  if (fromCategoryId === 'free_reserve') {
    if (
      typeof availableFreeReserveCents === 'number' &&
      safeAmount > Math.max(0, Math.round(sanitizeNumber(availableFreeReserveCents, 0)))
    ) {
      return {
        valid: false,
        reason: 'O valor informado excede a reserva livre disponível neste mês.',
      };
    }
    return { valid: true };
  }

  const donorStatus = statuses.find((s) => s.categoryId === fromCategoryId);
  if (!donorStatus) {
    return {
      valid: false,
      reason: 'Categoria de origem não encontrada no orçamento do mês.',
    };
  }

  const availableSlack = Math.max(0, donorStatus.remainingCents);
  if (availableSlack <= 0 || safeAmount > availableSlack) {
    return {
      valid: false,
      reason: `A categoria ${donorStatus.categoryName} não possui folga suficiente para ceder esse valor.`,
    };
  }

  return { valid: true };
}

export interface SuggestBudgetRebalanceParams {
  deficitCategoryId: string;
  statuses: CategoryBudgetStatus[];
}

/**
 * Sugere automaticamente a melhor categoria doadora com folga positiva
 * para cobrir o estouro de `deficitCategoryId` em 1 clique.
 */
export function suggestBudgetRebalance({
  deficitCategoryId,
  statuses,
}: SuggestBudgetRebalanceParams): RebalanceSuggestion | null {
  const deficitStatus = statuses.find((s) => s.categoryId === deficitCategoryId);
  if (!deficitStatus || deficitStatus.overrunCents <= 0) {
    return null;
  }

  const sortedDonors = statuses
    .filter((s) => s.categoryId !== deficitCategoryId && s.remainingCents > 0)
    .sort((a, b) => {
      if (b.remainingCents !== a.remainingCents) {
        return b.remainingCents - a.remainingCents;
      }
      return a.categoryId.localeCompare(b.categoryId);
    });

  if (sortedDonors.length === 0) {
    return null;
  }

  const primaryDonor = sortedDonors[0];
  const suggestedAmountCents = Math.min(
    deficitStatus.overrunCents,
    primaryDonor.remainingCents,
  );

  const alternativeDonors: RebalanceDonorOption[] = sortedDonors.map((d) => ({
    categoryId: d.categoryId,
    categoryName: d.categoryName,
    availableSlackCents: d.remainingCents,
    suggestedTransferCents: Math.min(deficitStatus.overrunCents, d.remainingCents),
  }));

  return {
    deficitCategoryId: deficitStatus.categoryId,
    deficitCategoryName: deficitStatus.categoryName,
    deficitAmountCents: deficitStatus.overrunCents,
    recommendedDonorCategoryId: primaryDonor.categoryId,
    donorCategoryName: primaryDonor.categoryName,
    suggestedAmountCents,
    coversFullDeficit: primaryDonor.remainingCents >= deficitStatus.overrunCents,
    alternativeDonors,
  };
}
