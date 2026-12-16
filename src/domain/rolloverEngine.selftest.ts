import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput } from '../types/finance';
import { computeCategoryBudgetsStatus } from './rebalanceBudgetEngine';
import {
  analyzeRolloverAndReconciliation,
  auditAccountsAccountingPrecision,
  buildReconciliationAdjustment,
  computeCategoryRolloverForMonth,
  computeDynamicElasticity603010,
} from './rolloverAndReconciliationEngine';

export function runRolloverEngineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let allOk = true;

  const assert = (condition: boolean, label: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      allOk = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // ============================================================================
  // 1. ELASTICIDADE 60/30/10 — FOLGA ESTRUTURAL (40% Essenciais + R$ 10k Renda)
  // ============================================================================
  const baseSeed = createSeedSnapshot('couple_standard', '2026-12-14');
  const month = '2026-12';

  const slackState: DomainSnapshotInput = {
    ...baseSeed,
    household: {
      ...baseSeed.household,
      settings: {
        ...baseSeed.household.settings,
        elasticityConfig: {
          essentialCeilingPercent: 60,
          variableBasePercent: 30,
          investmentFloorPercent: 10,
          structuralSlackMode: 'wealth_acceleration',
          maxRolloverCarryoverPercent: 100,
          categoryPolicies: {
            cat_food: 'carry_over',
          },
        },
      },
    },
    accounts: [
      {
        id: 'acc_elastic',
        name: 'Conta Principal',
        institution: 'Itaú',
        ownerUid: 'joint',
        initialBalanceCents: 500_000,
        currentBalanceCents: 500_000,
      },
    ],
    transactions: [
      {
        id: 'tx_inc_10k',
        householdId: baseSeed.household.id,
        type: 'income',
        description: 'Salário Líquido Mensal',
        amountCents: 1_000_000, // R$ 10.000,00
        date: '2026-12-05',
        monthKey: month,
        categoryId: 'cat_moradia',
        paymentMethod: 'transfer',
        accountId: 'acc_elastic',
        paidByUid: 'u_marina',
        scope: 'couple',
        isSettled: true,
        triageStatus: 'verified',
        createdAt: '2026-12-05T10:00:00.000Z',
      },
    ],
    installments: [],
    fixedBills: [
      {
        id: 'bill_ess_front',
        householdId: baseSeed.household.id,
        title: 'Aluguel + Condomínio',
        amountCents: 400_000, // R$ 4.000,00 = 40% da renda (dia 5 -> front-loaded)
        dueDay: 5,
        categoryId: 'cat_moradia',
        accountId: 'acc_elastic',
        statusByMonth: { [month]: 'paid' },
        scope: 'couple',
        isRecurring: true,
      },
    ],
    recurringRules: [],
  };

  const wealthAccel = computeDynamicElasticity603010(slackState, month, 'couple');
  assert(
    wealthAccel.plannedNetIncomeCents === 1_000_000 &&
      wealthAccel.actualEssentialsCents === 400_000 &&
      wealthAccel.actualEssentialPercent === 40 &&
      wealthAccel.frontLoadedEssentialsCents === 400_000 &&
      wealthAccel.structuralSlackPercent === 20 &&
      wealthAccel.modeUsed === 'wealth_acceleration' &&
      wealthAccel.effectiveInvestmentPercent === 30 &&
      wealthAccel.effectiveVariablePercent === 30 &&
      wealthAccel.plannedInvestmentTargetCents === 300_000 &&
      wealthAccel.executableInvestmentNowCents === 300_000 &&
      !wealthAccel.defensiveCompressionActive,
    'ROLLOVER Motor 1a: Renda 10k + 40% essenciais em wealth_acceleration eleva meta de investimentos para 30% (R$ 3.000) e isola front-loaded dia 5',
  );

  // 1b. Modo balanced_50_50 reparte os 20% de folga: +10% investimentos (20%) e +10% variáveis (40%)
  const balancedState: DomainSnapshotInput = {
    ...slackState,
    household: {
      ...slackState.household,
      settings: {
        ...slackState.household.settings,
        elasticityConfig: {
          ...slackState.household.settings.elasticityConfig!,
          structuralSlackMode: 'balanced_50_50',
        },
      },
    },
  };
  const balanced = computeDynamicElasticity603010(balancedState, month, 'couple');
  assert(
    balanced.modeUsed === 'balanced_50_50' &&
      balanced.effectiveInvestmentPercent === 20 &&
      balanced.effectiveVariablePercent === 40 &&
      balanced.plannedInvestmentTargetCents === 200_000 &&
      balanced.plannedVariableBudgetCents === 400_000,
    'ROLLOVER Motor 1b: balanced_50_50 divide os 20% de folga estrutural meio a meio (20% Inv / 40% Var)',
  );

  // 1c. Compressão Defensiva (68% essenciais -> comprime variáveis para 22% mantendo chão 10%) + Trava de Caixa Real
  const compressedState: DomainSnapshotInput = {
    ...slackState,
    accounts: [
      {
        id: 'acc_low_cash',
        name: 'Conta Baixo Caixa',
        institution: 'Itaú',
        ownerUid: 'joint',
        initialBalanceCents: 60_000,
        currentBalanceCents: 60_000, // apenas R$ 600 disponíveis hoje vs meta R$ 1.000
      },
    ],
    fixedBills: [
      {
        id: 'bill_ess_high',
        householdId: baseSeed.household.id,
        title: 'Moradia & Escola',
        amountCents: 680_000, // 68%
        dueDay: 5,
        categoryId: 'cat_moradia',
        accountId: 'acc_low_cash',
        statusByMonth: { [month]: 'paid' },
        scope: 'couple',
        isRecurring: true,
      },
    ],
  };
  const compressed = computeDynamicElasticity603010(
    compressedState,
    month,
    'couple',
  );
  assert(
    compressed.defensiveCompressionActive &&
      compressed.modeUsed === 'defensive_compression' &&
      compressed.effectiveEssentialPercent === 68 &&
      compressed.effectiveInvestmentPercent === 10 &&
      compressed.effectiveVariablePercent === 22 &&
      compressed.plannedInvestmentTargetCents === 100_000 &&
      compressed.availableCashNowCents === 60_000 &&
      compressed.executableInvestmentNowCents === 60_000 &&
      compressed.cashShortfallForInvestmentCents === 40_000,
    'ROLLOVER Motor 1c: 68% essenciais aciona compressão defensiva (Variáveis 22%, Chão Inv 10% preservado) e trava aporte executável ao caixa real',
  );

  // ============================================================================
  // 2. CARREGAMENTO ENTRE CICLOS & TETO 100% (LEI INVIOLÁVEL #18)
  // ============================================================================
  const rolloverState: DomainSnapshotInput = {
    ...slackState,
    household: {
      ...slackState.household,
      settings: {
        ...slackState.household.settings,
        elasticityConfig: {
          essentialCeilingPercent: 60,
          variableBasePercent: 30,
          investmentFloorPercent: 10,
          structuralSlackMode: 'wealth_acceleration',
          maxRolloverCarryoverPercent: 100,
          categoryPolicies: {
            cat_food: 'carry_over',
            cat_lazer: 'sweep_to_wealth',
            cat_moradia: 'reset_zero',
          },
        },
      },
    },
    budgets: [
      // Mês anterior: cat_food base 500 + reforço 300 = 800, gasto 50 => sobra 750
      {
        id: 'b_prev_food',
        monthKey: '2026-11',
        categoryId: 'cat_food',
        baseLimitCents: 50_000,
      },
      {
        id: 'b_curr_food',
        monthKey: '2026-12',
        categoryId: 'cat_food',
        baseLimitCents: 50_000,
      },
      {
        id: 'b_prev_lazer',
        monthKey: '2026-11',
        categoryId: 'cat_lazer',
        baseLimitCents: 40_000,
      },
      {
        id: 'b_curr_lazer',
        monthKey: '2026-12',
        categoryId: 'cat_lazer',
        baseLimitCents: 40_000,
      },
    ],
    reinforcements: [
      {
        id: 'reinf_prev_food',
        monthKey: '2026-11',
        fromCategoryId: 'free_reserve',
        toCategoryId: 'cat_food',
        amountCents: 30_000,
        reason: 'Folga extra novembro',
        createdAt: '2026-11-10T10:00:00.000Z',
      },
    ],
    transactions: [
      ...slackState.transactions,
      {
        id: 'tx_prev_food',
        householdId: baseSeed.household.id,
        type: 'expense',
        description: 'Café & Padaria Nov',
        amountCents: 5_000, // sobra = 80_000 - 5_000 = 75_000
        date: '2026-11-15',
        monthKey: '2026-11',
        categoryId: 'cat_food',
        paymentMethod: 'pix',
        accountId: 'acc_elastic',
        paidByUid: 'u_marina',
        scope: 'couple',
        isSettled: true,
        triageStatus: 'verified',
        createdAt: '2026-11-15T10:00:00.000Z',
      },
    ],
  };

  const rolloverRes = computeCategoryRolloverForMonth(
    rolloverState,
    '2026-12',
    'couple',
  );
  const foodRollover = rolloverRes.categoryRollovers.find(
    (c) => c.categoryId === 'cat_food',
  );
  const lazerRollover = rolloverRes.categoryRollovers.find(
    (c) => c.categoryId === 'cat_lazer',
  );

  assert(
    Boolean(foodRollover) &&
      foodRollover!.prevDeltaCents === 75_000 &&
      foodRollover!.maxCarryoverCents === 50_000 &&
      foodRollover!.carriedOverToCurrentMonthCents === 50_000 &&
      foodRollover!.sweptToWealthCents === 25_000 &&
      foodRollover!.effectiveAdjustedLimitCents === 100_000 &&
      Boolean(lazerRollover) &&
      lazerRollover!.carriedOverToCurrentMonthCents === 0 &&
      lazerRollover!.sweptToWealthCents === 40_000 &&
      rolloverRes.totalSweptToWealthCents === 65_000,
    'Lei #18: Orçamento R$ 500 com sobra de R$ 750 carrega teto máximo de R$ 500 (100%) e varre R$ 250 excedentes + sweep_to_wealth para Patrimônio',
  );

  // ============================================================================
  // 3. RECONCILIAÇÃO BANCÁRIA AUDITADA EM 1 TOQUE (LEI INVIOLÁVEL #17)
  // ============================================================================
  const accountBefore = {
    id: 'acc_recon_1',
    name: 'Conta Corrente Dia a Dia',
    institution: 'Nubank',
    ownerUid: 'joint' as const,
    initialBalanceCents: 15_000,
    currentBalanceCents: 15_000,
  };

  const noopRecon = buildReconciliationAdjustment({
    householdId: baseSeed.household.id,
    account: accountBefore,
    realReportedBalanceCents: 15_000,
    reason: 'manual_calibration',
    monthKey: month,
    date: '2026-12-16',
  });
  assert(
    noopRecon === null,
    'Lei #17: Reconciliação com delta zero não cria ajuste desnecessário (null)',
  );

  const reconResult = buildReconciliationAdjustment({
    householdId: baseSeed.household.id,
    account: accountBefore,
    realReportedBalanceCents: 14_200,
    reason: 'untracked_small_expenses',
    monthKey: month,
    date: '2026-12-16',
    note: 'Moedas e gorjeta não lançadas',
  });

  assert(
    reconResult !== null &&
      reconResult.adjustment.previousComputedBalanceCents === 15_000 &&
      reconResult.adjustment.realReportedBalanceCents === 14_200 &&
      reconResult.adjustment.deltaCents === -800 &&
      reconResult.updatedAccount.currentBalanceCents === 14_200,
    'Lei #17: Reconciliação 15000 -> 14200 gera ajuste imutável deltaCents = -800 e atualiza conta',
  );

  const stateWithRecon: DomainSnapshotInput = {
    ...slackState,
    accounts: [reconResult!.updatedAccount],
    reconciliationAdjustments: [reconResult!.adjustment],
  };

  const budgetsReportAfterRecon = computeCategoryBudgetsStatus({
    categories: stateWithRecon.categories,
    budgets: [
      {
        id: 'b_food_dec',
        monthKey: month,
        categoryId: 'cat_food',
        baseLimitCents: 100_000,
      },
    ],
    reinforcements: [],
    transactions: stateWithRecon.transactions,
    installments: stateWithRecon.installments,
    targetMonth: month,
    scope: 'couple',
    household: stateWithRecon.household,
  });
  const foodStatusAfterRecon = budgetsReportAfterRecon.statuses.find(
    (s) => s.categoryId === 'cat_food',
  );
  const precisionAfterRecon = auditAccountsAccountingPrecision(
    stateWithRecon,
    '2026-12-16',
    month,
  );

  assert(
    foodStatusAfterRecon?.spentCents === 0 &&
      precisionAfterRecon.monthlyAbsoluteDriftCents === 800 &&
      precisionAfterRecon.householdPrecisionIndexPercent > 90 &&
      precisionAfterRecon.householdPrecisionIndexPercent <= 100,
    'Lei #17: Ajuste de reconciliação (-800) não contamina gastos de categorias e alimenta Índice de Precisão Contábil',
  );

  // 3b. Desvio > 2% da renda líquida dispara alerta de importação OFX/CSV
  const highDriftAdj = buildReconciliationAdjustment({
    householdId: baseSeed.household.id,
    account: { ...accountBefore, currentBalanceCents: 200_000 },
    realReportedBalanceCents: 170_000, // -30.000 = 3% de R$ 10.000
    reason: 'untracked_small_expenses',
    monthKey: month,
    date: '2026-12-16',
  });
  const highDriftSummary = analyzeRolloverAndReconciliation(
    {
      ...slackState,
      reconciliationAdjustments: [highDriftAdj!.adjustment],
    },
    month,
    '2026-12-16',
    'couple',
  );
  assert(
    highDriftSummary.monthlyDriftRatioPercent === 3 &&
      highDriftSummary.needsStatementImportAlert &&
      Boolean(highDriftSummary.alertMessage),
    'ROLLOVER Motor 3: Desvio mensal > 2% da renda líquida aciona alerta preventivo de importação OFX/CSV',
  );

  return {
    passed: allOk,
    results,
  };
}
