import type {
  BudgetReinforcement,
  CategoryBudget,
  CategoryDefinition,
  Household,
  Transaction,
} from '../types/finance';
import { calculateFoodPacing } from './foodPacingEngine';
import {
  computeCategoryBudgetsStatus,
  suggestBudgetRebalance,
  validateBudgetRebalance,
} from './rebalanceBudgetEngine';

export interface Phase5SelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Phase5 SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

function createFixtureHousehold(): Household {
  return {
    id: 'hh_test_05',
    name: 'Casal Juntô Etapa 05',
    profileMode: 'couple_standard',
    experienceTier: 'advanced',
    inviteCode: 'JUNTO5',
    members: {
      u_a: {
        uid: 'u_a',
        name: 'Marina',
        monogram: 'MA',
        color: '#8B7CF6',
        role: 'owner',
        incomeWeight: 0.5,
      },
      u_b: {
        uid: 'u_b',
        name: 'Lucas',
        monogram: 'LU',
        color: '#10B981',
        role: 'partner',
        incomeWeight: 0.5,
      },
    },
    settings: {
      cycleClosingDay: 10,
      installmentCapPercent: 25,
      splitRuleMode: '50_50',
      taxRegime: 'pf_carne_leao',
      shieldTargetMonths: 6,
      essentialMonthlyCostCents: 500000,
      riskFreeMonthlyRate: 0.0075,
      unilateralSpendAlertCents: 50000,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function createFixtureCategories(): CategoryDefinition[] {
  return [
    {
      id: 'cat_food',
      name: 'Alimentação',
      icon: 'utensils',
      colorToken: 'emerald',
      isFoodOrVariableHighFreq: true,
    },
    {
      id: 'cat_leisure',
      name: 'Lazer',
      icon: 'sparkles',
      colorToken: 'violet',
      isFoodOrVariableHighFreq: false,
    },
    {
      id: 'cat_hygiene',
      name: 'Higiene/Limpeza',
      icon: 'droplet',
      colorToken: 'cobalt',
      isFoodOrVariableHighFreq: false,
    },
  ];
}

function createFixtureBudgets(): CategoryBudget[] {
  return [
    {
      id: 'b_food',
      monthKey: '2026-04',
      categoryId: 'cat_food',
      baseLimitCents: 150000, // R$ 1.500,00
    },
    {
      id: 'b_leisure',
      monthKey: '2026-04',
      categoryId: 'cat_leisure',
      baseLimitCents: 60000, // R$ 600,00
    },
    {
      id: 'b_hygiene',
      monthKey: '2026-04',
      categoryId: 'cat_hygiene',
      baseLimitCents: 30000, // R$ 300,00
    },
  ];
}

/**
 * Executa os 5 cenários obrigatórios de autoverificação da Etapa 05.
 * 100% puro em TypeScript, sem dependências externas de teste ou React.
 */
export function runPhase5SelfTests(): Phase5SelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (cond: boolean, label: string) => {
    if (!assertCondition(cond, label, results)) {
      allPassed = false;
    }
  };

  const household = createFixtureHousehold();
  const categories = createFixtureCategories();
  const budgets = createFixtureBudgets();

  // =========================================================================
  // TESTE 1: Invariante de Soma Zero no Remanejamento (Lazer -> Alimentação)
  // =========================================================================
  const reinforcement: BudgetReinforcement = {
    id: 'reinf_01',
    monthKey: '2026-04',
    fromCategoryId: 'cat_leisure',
    toCategoryId: 'cat_food',
    amountCents: 15000, // R$ 150,00
    reason: 'Semana com jantares extras em casa',
    createdAt: '2026-04-12T10:00:00.000Z',
  };

  const reportRebalanced = computeCategoryBudgetsStatus({
    categories,
    budgets,
    reinforcements: [reinforcement],
    transactions: [],
    installments: [],
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });

  const foodStatus1 = reportRebalanced.statuses.find(
    (s) => s.categoryId === 'cat_food',
  );
  const leisureStatus1 = reportRebalanced.statuses.find(
    (s) => s.categoryId === 'cat_leisure',
  );

  check(
    foodStatus1?.effectiveLimitCents === 165000 &&
      leisureStatus1?.effectiveLimitCents === 45000 &&
      foodStatus1.provenanceTrail.length === 1 &&
      foodStatus1.provenanceTrail[0].direction === 'in' &&
      foodStatus1.provenanceTrail[0].counterpartyCategoryId === 'cat_leisure' &&
      leisureStatus1.provenanceTrail.length === 1 &&
      leisureStatus1.provenanceTrail[0].direction === 'out' &&
      leisureStatus1.provenanceTrail[0].counterpartyCategoryId === 'cat_food' &&
      reportRebalanced.invariantCheck.isBalanced === true &&
      reportRebalanced.invariantCheck.totalEffectiveCents ===
        reportRebalanced.invariantCheck.totalBaseCents,
    'Teste 1: remanejamento de R$ 150,00 preserva soma total, atualiza tetos e registra proveniência nos dois lados',
  );

  // =========================================================================
  // TESTE 2: Bloqueio de Remanejamento Inválido (> folga da categoria doadora)
  // =========================================================================
  const invalidRebalance = validateBudgetRebalance({
    fromCategoryId: 'cat_leisure',
    toCategoryId: 'cat_food',
    amountCents: 50000, // folga atual do Lazer após reforço é 45000
    statuses: reportRebalanced.statuses,
  });

  check(
    invalidRebalance.valid === false &&
      typeof invalidRebalance.reason === 'string' &&
      invalidRebalance.reason.length > 0,
    'Teste 2: tentativa de transferir acima da folga disponível é bloqueada com mensagem explicativa',
  );

  // =========================================================================
  // TESTE 3: Sugestão Automática de Cobertura para Estouro de R$ 80,00
  // =========================================================================
  const overrunFoodTx: Transaction = {
    id: 'tx_food_overrun',
    householdId: household.id,
    type: 'expense',
    description: 'Compras do mês',
    amountCents: 158000, // estoura base R$ 1.500,00 em R$ 80,00 (8000 centavos)
    date: '2026-04-20',
    monthKey: '2026-04',
    categoryId: 'cat_food',
    paymentMethod: 'debit',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-04-20T11:00:00.000Z',
  };

  const reportWithOverrun = computeCategoryBudgetsStatus({
    categories,
    budgets,
    reinforcements: [],
    transactions: [overrunFoodTx],
    installments: [],
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });

  const suggestion = suggestBudgetRebalance({
    deficitCategoryId: 'cat_food',
    statuses: reportWithOverrun.statuses,
  });

  check(
    suggestion !== null &&
      suggestion.deficitAmountCents === 8000 &&
      suggestion.recommendedDonorCategoryId === 'cat_leisure' &&
      suggestion.suggestedAmountCents === 8000 &&
      suggestion.coversFullDeficit === true,
    'Teste 3: suggestBudgetRebalance escolhe Lazer (maior folga) para cobrir exatamente R$ 80,00',
  );

  // =========================================================================
  // TESTE 4: Rateio Misto PurchaseSplit (R$ 200 Alimentação + R$ 100 Higiene)
  // =========================================================================
  const splitMarketTx: Transaction = {
    id: 'tx_split_market_300',
    householdId: household.id,
    type: 'expense',
    description: 'Atacadão Misto',
    amountCents: 30000,
    date: '2026-04-08',
    monthKey: '2026-04',
    categoryId: 'cat_food',
    paymentMethod: 'credit',
    paidByUid: 'u_a',
    scope: 'couple',
    splits: [
      {
        id: 'sp_1',
        categoryId: 'cat_food',
        amountCents: 20000,
        paidForScope: 'couple',
      },
      {
        id: 'sp_2',
        categoryId: 'cat_hygiene',
        amountCents: 10000,
        paidForScope: 'couple',
      },
    ],
    isSettled: false,
    triageStatus: 'verified',
    createdAt: '2026-04-08T15:00:00.000Z',
  };

  const reportSplit = computeCategoryBudgetsStatus({
    categories,
    budgets,
    reinforcements: [],
    transactions: [splitMarketTx],
    installments: [],
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });

  const splitFood = reportSplit.statuses.find((s) => s.categoryId === 'cat_food');
  const splitHygiene = reportSplit.statuses.find(
    (s) => s.categoryId === 'cat_hygiene',
  );

  check(
    splitFood?.spentCents === 20000 && splitHygiene?.spentCents === 10000,
    'Teste 4: PurchaseSplit de R$ 300,00 contabiliza exatamente R$ 200,00 em Alimentação e R$ 100,00 em Higiene/Limpeza',
  );

  // =========================================================================
  // TESTE 5: Food Pacing & Mascote (healthy, attention, critical + exaustão)
  // =========================================================================
  const makeFoodStatuses = (spentCents: number) =>
    computeCategoryBudgetsStatus({
      categories,
      budgets,
      reinforcements: [],
      transactions: [
        {
          id: `tx_pace_${spentCents}`,
          householdId: household.id,
          type: 'expense',
          description: 'Mercado',
          amountCents: spentCents,
          date: '2026-04-10',
          monthKey: '2026-04',
          categoryId: 'cat_food',
          paymentMethod: 'pix',
          paidByUid: 'u_a',
          scope: 'couple',
          isSettled: true,
          triageStatus: 'verified',
          createdAt: '2026-04-10T10:00:00.000Z',
        },
      ],
      installments: [],
      targetMonth: '2026-04',
      scope: 'couple',
      household,
    }).statuses;

  // Abril tem 30 dias; dia 10 => elapsedTimeRatio = 10/30 = 1/3.
  // Orçamento efetivo Alimentação = 150000.
  // 5a) Healthy (abaixo de 85% do esperado => flower_wink; em linha => sun_cheerful)
  const pacingWink = calculateFoodPacing({
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    statuses: makeFoodStatuses(30000), // 20% usado vs 33,3% tempo -> pacing 0.60
  });
  const pacingSun = calculateFoodPacing({
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    statuses: makeFoodStatuses(48000), // 32% usado vs 33,3% tempo -> pacing 0.96 (> 0.85 e <= 1.05)
  });

  // 5b) Attention (1.05 < pacingRatio <= 1.25): 57000 -> 38% / 33,33% = 1.14
  const pacingAttention = calculateFoodPacing({
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    statuses: makeFoodStatuses(57000),
  });

  // 5c) Critical (pacingRatio > 1.25): 75000 -> 50% / 33,33% = 1.50;
  // dailyAverage = 7500; 150000 / 7500 = dia 20 exato!
  const pacingCritical = calculateFoodPacing({
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    statuses: makeFoodStatuses(75000),
  });

  check(
    pacingWink.status === 'healthy' &&
      pacingWink.mascotMood === 'flower_wink' &&
      pacingSun.status === 'healthy' &&
      pacingSun.mascotMood === 'sun_cheerful' &&
      pacingAttention.status === 'attention' &&
      pacingAttention.mascotMood === 'mountain_sweating' &&
      pacingCritical.status === 'critical' &&
      pacingCritical.mascotMood === 'coral_alert' &&
      pacingCritical.projectedExhaustionDay === 20,
    'Teste 5: Food Pacing classifica healthy (flower_wink/sun_cheerful), attention (mountain_sweating) e critical (coral_alert, dia 20)',
  );

  return {
    passed: allPassed,
    results,
  };
}
