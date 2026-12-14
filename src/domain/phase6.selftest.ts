import type {
  CreditCard,
  Household,
  InstallmentPurchase,
  Transaction,
} from '../types/finance';
import {
  buildInvoiceTripartiteSummary,
  calculateInstallmentAnticipation,
  calculateInstallmentCapHorizon,
  evaluateCreditHealthScore,
  simulatePurchaseDecision,
} from './creditDebitEngine';

export interface Phase6SelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Phase6 SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

function createFixtureHousehold(): Household {
  return {
    id: 'hh_test_06',
    name: 'Casal Juntô Etapa 06',
    profileMode: 'couple_standard',
    experienceTier: 'advanced',
    inviteCode: 'JUNTO6',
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
      essentialMonthlyCostCents: 600000,
      riskFreeMonthlyRate: 0.0075,
      unilateralSpendAlertCents: 50000,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function createFixtureCards(): CreditCard[] {
  return [
    {
      id: 'card_main',
      name: 'Nubank Casal',
      lastFourDigits: '4821',
      ownerUid: 'joint',
      limitCents: 1500000, // R$ 15.000,00
      closingDay: 10,
      dueDay: 17,
      color: '#8B5CF6',
    },
  ];
}

/**
 * Executa os 5 cenários obrigatórios de autoverificação da Etapa 06.
 * 100% puro em TypeScript, sem dependências externas de teste ou React.
 */
export function runPhase6SelfTests(): Phase6SelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (cond: boolean, label: string) => {
    if (!assertCondition(cond, label, results)) {
      allPassed = false;
    }
  };

  const household = createFixtureHousehold();
  const creditCards = createFixtureCards();

  // =========================================================================
  // TESTE 1: Invariante Tripartite da Fatura (Antigas + Novas + À Vista)
  // =========================================================================
  const installmentsT1: InstallmentPurchase[] = [
    {
      id: 'inst_old',
      householdId: household.id,
      description: 'Notebook Trabalho',
      totalAmountCents: 600000, // R$ 6.000,00 em 10x -> R$ 600,00/mês
      installmentCount: 10,
      installmentAmountCents: 60000,
      firstInstallmentMonth: '2026-02', // em 2026-04 é parcela 3/10 (old_installment)
      purchaseDate: '2026-01-25',
      creditCardId: 'card_main',
      categoryId: 'cat_tech',
      paidByUid: 'u_a',
      scope: 'couple',
      anticipatedCount: 0,
      anticipationDiscountCents: 0,
      isActive: true,
    },
    {
      id: 'inst_new',
      householdId: household.id,
      description: 'Passagem Aérea',
      totalAmountCents: 100000, // R$ 1.000,00 em 3x -> [33334, 33333, 33333]
      installmentCount: 3,
      installmentAmountCents: 33333,
      firstInstallmentMonth: '2026-04', // em 2026-04 é parcela 1/3 (new_installment)
      purchaseDate: '2026-04-04',
      creditCardId: 'card_main',
      categoryId: 'cat_viagem',
      paidByUid: 'u_b',
      scope: 'couple',
      anticipatedCount: 0,
      anticipationDiscountCents: 0,
      isActive: true,
    },
  ];

  const transactionsT1: Transaction[] = [
    {
      id: 'tx_spot_in_cycle',
      householdId: household.id,
      type: 'expense',
      description: 'Farmácia (antes do fechamento dia 10)',
      amountCents: 15000,
      date: '2026-04-08', // < closingDay 10 -> cai em 2026-04
      monthKey: '2026-04',
      categoryId: 'cat_saude',
      paymentMethod: 'credit',
      creditCardId: 'card_main',
      paidByUid: 'u_a',
      scope: 'couple',
      isSettled: false,
      triageStatus: 'verified',
      createdAt: '2026-04-08T12:00:00.000Z',
    },
    {
      id: 'tx_spot_next_cycle',
      householdId: household.id,
      type: 'expense',
      description: 'Jantar (após fechamento dia 10)',
      amountCents: 22000,
      date: '2026-04-12', // >= closingDay 10 -> cai em 2026-05, NÃO em 2026-04
      monthKey: '2026-04',
      categoryId: 'cat_food',
      paymentMethod: 'credit',
      creditCardId: 'card_main',
      paidByUid: 'u_b',
      scope: 'couple',
      isSettled: false,
      triageStatus: 'verified',
      createdAt: '2026-04-12T21:00:00.000Z',
    },
  ];

  const tripartite = buildInvoiceTripartiteSummary({
    creditCards,
    transactions: transactionsT1,
    installments: installmentsT1,
    targetMonth: '2026-04',
    scope: 'couple',
    household,
    creditCardId: 'card_main',
  });

  check(
    tripartite.oldInstallmentsCents === 60000 &&
      tripartite.newInstallmentsCents === 33334 &&
      tripartite.spotCreditCents === 15000 &&
      tripartite.totalInvoiceCents === 108334 &&
      tripartite.oldInstallmentsCents +
        tripartite.newInstallmentsCents +
        tripartite.spotCreditCents ===
        tripartite.totalInvoiceCents &&
      tripartite.closingDay === 10 &&
      tripartite.bestPurchaseDay === 10,
    'Teste 1: fatura tripartite soma old (60000) + new (33334) + spot (15000) = 108334 respeitando closingDay=10',
  );

  // =========================================================================
  // TESTE 2: Comparador VPL À Vista vs. Parcelado (R$ 2.000 em 10x vs 10% off)
  // =========================================================================
  const simNpv = simulatePurchaseDecision({
    description: 'Geladeira Nova',
    totalAmountCents: 200000, // R$ 2.000,00
    installmentCount: 10,
    creditCardId: 'card_main',
    cashDiscountPercent: 10, // R$ 1.800,00
    purchaseDate: '2026-04-05',
    targetMonth: '2026-04',
    scope: 'couple',
    household, // riskFreeMonthlyRate = 0.0075
    creditCards,
    installments: [],
    monthlyNetIncomeBaseCents: 1000000, // R$ 10.000,00
  });

  // VPL(20000/mês por 10m a 0,75% a.m.) = 191992 centavos (R$ 1.919,92)
  // Ganho real = 191992 - 180000 = 11992 centavos (R$ 119,92)
  check(
    simNpv.cashPriceCents === 180000 &&
      simNpv.npvInstallmentsCents === 191992 &&
      simNpv.financiallyBetterOption === 'cash' &&
      simNpv.realGainCents === 11992 &&
      simNpv.verdict === 'approved',
    'Teste 2: VPL de 10x R$ 200,00 a 0,75%/mês é R$ 1.919,92 (191992) > R$ 1.800,00 à vista -> cash com ganho real de 11992',
  );

  // =========================================================================
  // TESTE 3: Bloqueio Preventivo de Teto Futuro (mês 0 OK, mês t+3 estoura 25%)
  // =========================================================================
  // Renda líquida = R$ 4.000,00 (400000 centavos) -> Teto 25% = R$ 1.000,00 (100000 centavos).
  // Compra atual em 10x já existente comprometendo R$ 400,00 (10%) + futura assinatura/parcela pré-agendada que entra em 2026-07 comprometendo R$ 500,00 (12.5%).
  // Ao simular nova compra de R$ 1.200,00 em 6x (R$ 200,00/mês = 5%), em 2026-04..2026-06 fica em 15% (OK!), mas em 2026-07 (t+3) sobe para 27,5% (> 25% -> blocked!).
  const installmentsT3: InstallmentPurchase[] = [
    {
      id: 'inst_base_t3',
      householdId: household.id,
      description: 'Móvel Sala',
      totalAmountCents: 400000,
      installmentCount: 10,
      installmentAmountCents: 40000, // 10%
      firstInstallmentMonth: '2026-04',
      purchaseDate: '2026-04-02',
      creditCardId: 'card_main',
      categoryId: 'cat_casa',
      paidByUid: 'u_a',
      scope: 'couple',
      anticipatedCount: 0,
      anticipationDiscountCents: 0,
      isActive: true,
    },
    {
      id: 'inst_future_peak_t3',
      householdId: household.id,
      description: 'Curso Pós-Graduação (início em Julho)',
      totalAmountCents: 300000,
      installmentCount: 6,
      installmentAmountCents: 50000, // +12,5% a partir de 2026-07
      firstInstallmentMonth: '2026-07',
      purchaseDate: '2026-06-20',
      creditCardId: 'card_main',
      categoryId: 'cat_edu',
      paidByUid: 'u_a',
      scope: 'couple',
      anticipatedCount: 0,
      anticipationDiscountCents: 0,
      isActive: true,
    },
  ];

  const simBlockedFuture = simulatePurchaseDecision({
    description: 'Cafeteira Espresso',
    totalAmountCents: 120000, // 6x R$ 200,00 (5%)
    installmentCount: 6,
    creditCardId: 'card_main',
    cashDiscountPercent: 0,
    purchaseDate: '2026-04-03',
    targetMonth: '2026-04',
    scope: 'couple',
    household,
    creditCards,
    installments: installmentsT3,
    monthlyNetIncomeBaseCents: 400000, // Teto 25% = 100000
  });

  check(
    simBlockedFuture.impactedMonths[0].projectedICPercent === 15 &&
      simBlockedFuture.verdict === 'blocked' &&
      simBlockedFuture.bottleneckMonth === '2026-07' &&
      simBlockedFuture.mascotMood === 'coral_alert',
    'Teste 3: mês atual fica em 15% (<= 25%), mas gargalo em t+3 (2026-07 = 27,5%) dispara verdict=blocked e mascotMood=coral_alert',
  );

  // =========================================================================
  // TESTE 4: Score Unificado & Limiar de Fragmentação (2 vs 3 micro-parcelas)
  // =========================================================================
  const makeMicroPurchase = (idx: number): InstallmentPurchase => ({
    id: `micro_${idx}`,
    householdId: household.id,
    description: `Micro compra ${idx}`,
    totalAmountCents: 9000, // R$ 90,00 (< R$ 150,00)
    installmentCount: 3, // R$ 30,00/mês
    installmentAmountCents: 3000,
    firstInstallmentMonth: '2026-04',
    purchaseDate: '2026-04-02',
    creditCardId: 'card_main',
    categoryId: 'cat_compras',
    paidByUid: 'u_a',
    scope: 'couple',
    anticipatedCount: 0,
    anticipationDiscountCents: 0,
    isActive: true,
  });

  const twoMicros = [makeMicroPurchase(1), makeMicroPurchase(2)];
  const threeMicros = [...twoMicros, makeMicroPurchase(3)];

  const summary2 = buildInvoiceTripartiteSummary({
    creditCards,
    transactions: [],
    installments: twoMicros,
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });
  const horizon2 = calculateInstallmentCapHorizon({
    installments: twoMicros,
    targetMonth: '2026-04',
    monthlyNetIncomeBaseCents: 1000000,
    installmentCapPercent: 25,
    scope: 'couple',
    household,
  });
  const score2 = evaluateCreditHealthScore({
    tripartiteSummary: summary2,
    capHorizon: horizon2,
    installments: twoMicros,
    scope: 'couple',
    household,
  });

  const summary3 = buildInvoiceTripartiteSummary({
    creditCards,
    transactions: [],
    installments: threeMicros,
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });
  const horizon3 = calculateInstallmentCapHorizon({
    installments: threeMicros,
    targetMonth: '2026-04',
    monthlyNetIncomeBaseCents: 1000000,
    installmentCapPercent: 25,
    scope: 'couple',
    household,
  });
  const score3 = evaluateCreditHealthScore({
    tripartiteSummary: summary3,
    capHorizon: horizon3,
    installments: threeMicros,
    scope: 'couple',
    household,
  });

  check(
    score2.fragmentedCount === 2 &&
      score2.showFragmentationAlert === false &&
      score3.fragmentedCount === 3 &&
      score3.showFragmentationAlert === true &&
      score3.fragmentationMonthlyNoiseCents === 9000 &&
      score3.score < score2.score,
    'Teste 4: 2 micro-parcelas mantém showFragmentationAlert=false; a 3ª ativa o alerta e reduz o score',
  );

  // =========================================================================
  // TESTE 5: Antecipação de 3 parcelas de um carnê 10x
  // =========================================================================
  const carnet10x: InstallmentPurchase = {
    id: 'inst_carnet_10x',
    householdId: household.id,
    description: 'Sofá Retrátil',
    totalAmountCents: 300000, // 10x de R$ 300,00 (30000)
    installmentCount: 10,
    installmentAmountCents: 30000,
    firstInstallmentMonth: '2026-04',
    purchaseDate: '2026-04-02',
    creditCardId: 'card_main',
    categoryId: 'cat_casa',
    paidByUid: 'u_a',
    scope: 'couple',
    anticipatedCount: 0,
    anticipationDiscountCents: 0,
    isActive: true,
  };

  const anticipation = calculateInstallmentAnticipation({
    purchase: carnet10x,
    installmentsToAnticipate: 3,
    discountAmountCents: 6500, // R$ 65,00 de desconto
  });

  const updatedPurchase: InstallmentPurchase = {
    ...carnet10x,
    anticipatedCount: anticipation.anticipatedCount,
    anticipationDiscountCents: anticipation.discountAmountCents,
  };

  const horizonAfterAnticipation = calculateInstallmentCapHorizon({
    installments: [updatedPurchase],
    targetMonth: '2026-04',
    monthlyNetIncomeBaseCents: 1000000,
    installmentCapPercent: 25,
    scope: 'couple',
    household,
  });

  // Parcelas 1..7 ativas (2026-04 .. 2026-10), parcelas 8..10 (2026-11..2027-01) zeradas!
  const month7Committed = horizonAfterAnticipation.months[6].committedInstallmentsCents; // 2026-10
  const month8Committed = horizonAfterAnticipation.months[7].committedInstallmentsCents; // 2026-11

  check(
    anticipation.anticipatedCount === 3 &&
      anticipation.grossAnticipatedCents === 90000 &&
      anticipation.netToPayTodayCents === 83500 &&
      anticipation.newRemainingInstallments === 7 &&
      month7Committed === 30000 &&
      month8Committed === 0,
    'Teste 5: antecipar 3 parcelas de 10x calcula bruto 90000, líquido 83500 e zera parcelas 8..10 no horizonte futuro',
  );

  return {
    passed: allPassed,
    results,
  };
}
