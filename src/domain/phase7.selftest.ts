import type {
  BankAccount,
  CareerCost,
  CoupleAgreement,
  FixedBill,
  Household,
  InstallmentPurchase,
  MedicalShift,
  Pot,
  Transaction,
} from '../types/finance';
import { buildMonthlyCalendarCashflow } from './calendarEngine';
import { calculateMedicalCareerBreakEven } from './careerCostEngine';
import { buildMacroCashflowForecast } from './cashflowForecastEngine';
import {
  buildCopilotWhatsAppSummary,
  calculatePartnerEqualization,
} from './partnerEqualizationEngine';
import { calculateSafeToSpend } from './safeToSpendEngine';
import {
  calculateWindfallAllocation,
  evaluateProtocolXStatus,
} from './shieldEngine';
import {
  buildHospitalScoreboard,
  summarizeMedicalShiftsForMonth,
} from './shiftsEngine';
import {
  calculateShiftNetBreakdown,
  resolveEffectiveTaxRate,
} from './taxShiftEngine';

export interface Phase7SelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Phase7 SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

function createFixtureHousehold(): Household {
  return {
    id: 'hh_test_07',
    name: 'Marina & Lucas',
    profileMode: 'medical_shift',
    experienceTier: 'advanced',
    inviteCode: 'JUNTO7',
    members: {
      u_a: {
        uid: 'u_a',
        name: 'Marina',
        monogram: 'MA',
        color: '#8B5CF6',
        role: 'owner',
        incomeWeight: 0.6,
        monthlyIncomeCents: 1200000,
        isMedicalProfessional: true,
      },
      u_b: {
        uid: 'u_b',
        name: 'Lucas',
        monogram: 'LU',
        color: '#10B981',
        role: 'partner',
        incomeWeight: 0.4,
        monthlyIncomeCents: 800000,
      },
    },
    settings: {
      cycleClosingDay: 10,
      installmentCapPercent: 25,
      splitRuleMode: '50_50',
      customCategorySplits: {
        cat_moradia: 0.7,
        cat_mercado: 0.5,
      },
      taxRegime: 'pj_simples_iii',
      shieldTargetMonths: 6,
      essentialMonthlyCostCents: 500000, // R$ 5.000,00/mês -> meta Escudo = R$ 30.000,00 (3000000)
      riskFreeMonthlyRate: 0.0075,
      unilateralSpendAlertCents: 50000,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

/**
 * Executa os 6 cenários obrigatórios de autoverificação da Etapa 07.
 * 100% puro em TypeScript, sem dependências externas de teste ou React.
 */
export function runPhase7SelfTests(): Phase7SelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (cond: boolean, label: string) => {
    if (!assertCondition(cond, label, results)) {
      allPassed = false;
    }
  };

  const household = createFixtureHousehold();

  // =========================================================================
  // TESTE 1: Plantão Médico & Imposto (R$ 2.000,00 / 12h / pj_simples_iii 6%)
  // =========================================================================
  const taxRate = resolveEffectiveTaxRate(household.settings);
  const breakdown = calculateShiftNetBreakdown({
    grossAmountCents: 200000, // R$ 2.000,00
    durationHours: 12,
    taxRate,
  });

  // 200000 * 0.06 = 12000; net = 188000; 188000 / 12 = 15666.666 -> 15667 centavos/hora
  const shiftPending: MedicalShift = {
    id: 'sh_1',
    householdId: household.id,
    hospitalName: 'Hospital Albert Sabin',
    date: '2026-04-05',
    monthKey: '2026-04',
    shiftType: 'day_12h',
    durationHours: 12,
    grossAmountCents: 200000,
    expectedPaymentDate: '2026-05-05',
    status: 'completed_pending',
    doctorUid: 'u_a',
    taxRateSnapshot: taxRate,
    taxReservedCents: breakdown.taxReservedCents,
    deductionsOrGlosasCents: 0,
  };

  const shiftPaid: MedicalShift = {
    id: 'sh_2',
    householdId: household.id,
    hospitalName: 'Hospital Albert Sabin',
    date: '2026-04-02',
    monthKey: '2026-04',
    shiftType: 'night_12h',
    durationHours: 12,
    grossAmountCents: 200000,
    expectedPaymentDate: '2026-04-12',
    actualPaymentDate: '2026-04-12',
    status: 'paid_reconciled',
    doctorUid: 'u_a',
    taxRateSnapshot: taxRate,
    taxReservedCents: 12000,
    deductionsOrGlosasCents: 0,
    netReceivedCents: 188000,
  };

  const shiftsSummary = summarizeMedicalShiftsForMonth({
    shifts: [shiftPending, shiftPaid],
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });

  check(
    taxRate === 0.06 &&
      breakdown.taxReservedCents === 12000 &&
      breakdown.netAmountCents === 188000 &&
      breakdown.netHourlyRateCents === 15667 &&
      shiftsSummary.receivedNetCents === 188000 &&
      shiftsSummary.taxVaultLockedCents === 12000 &&
      shiftsSummary.pendingNetCents === 188000 &&
      shiftsSummary.producedGrossCents === 400000,
    'Teste 1: plantão 200000 (12h, 6%) calcula imposto=12000, líquido=188000, hora=15667 e separa caixa vs pendente',
  );

  // =========================================================================
  // TESTE 2: Hospital Scoreboard & Break-Even Médico
  // =========================================================================
  const scoreboardShifts: MedicalShift[] = [
    {
      id: 'sb_1',
      householdId: household.id,
      hospitalName: 'Hospital Pontual',
      date: '2026-03-01',
      monthKey: '2026-03',
      shiftType: 'day_12h',
      durationHours: 12,
      grossAmountCents: 200000,
      expectedPaymentDate: '2026-03-11', // D+10
      actualPaymentDate: '2026-03-11',
      status: 'paid_reconciled',
      doctorUid: 'u_a',
      taxRateSnapshot: 0.06,
      taxReservedCents: 12000,
      deductionsOrGlosasCents: 0,
      netReceivedCents: 188000,
    },
    {
      id: 'sb_2',
      householdId: household.id,
      hospitalName: 'Hospital Atrasado',
      date: '2026-03-01',
      monthKey: '2026-03',
      shiftType: 'day_12h',
      durationHours: 12,
      grossAmountCents: 200000,
      expectedPaymentDate: '2026-03-16',
      actualPaymentDate: '2026-03-31', // D+30 com atraso!
      status: 'paid_reconciled',
      doctorUid: 'u_a',
      taxRateSnapshot: 0.06,
      taxReservedCents: 12000,
      deductionsOrGlosasCents: 10000, // 5% glosa
      netReceivedCents: 178000,
    },
  ];

  const scoreboard = buildHospitalScoreboard(scoreboardShifts);
  const careerCosts: CareerCost[] = [
    {
      id: 'cc_1',
      householdId: household.id,
      title: 'Contabilidade PJ',
      category: 'accounting',
      monthlyEquivalentCents: 100000, // R$ 1.000,00
      doctorUid: 'u_a',
      isActive: true,
    },
    {
      id: 'cc_2',
      householdId: household.id,
      title: 'CRM + Seguro RCP',
      category: 'crm_rqe',
      monthlyEquivalentCents: 150000, // R$ 1.500,00
      doctorUid: 'u_a',
      isActive: true,
    },
  ];

  // Custo carreira total = 250000; média líquida/plantão = 188000 -> ceil(250000 / 188000) = 2 plantões
  const breakEven = calculateMedicalCareerBreakEven({
    careerCosts,
    shifts: [shiftPending, shiftPaid],
    targetMonth: '2026-04',
    scope: 'partnerA',
    household,
  });

  check(
    scoreboard.length === 2 &&
      scoreboard[0].hospitalName === 'Hospital Pontual' &&
      scoreboard[0].averagePayoutDays === 10 &&
      scoreboard[0].delayRatePercent === 0 &&
      scoreboard[1].hospitalName === 'Hospital Atrasado' &&
      scoreboard[1].averagePayoutDays === 30 &&
      scoreboard[1].delayRatePercent === 100 &&
      scoreboard[1].glosaRatePercent === 5 &&
      breakEven.totalMonthlyCareerCostCents === 250000 &&
      breakEven.minimumShiftsPerMonth === 2 &&
      breakEven.isBreakEvenReached === true,
    'Teste 2: Scoreboard apura D+10 vs D+30, atraso 100%, glosa 5% e Break-Even = ceil(250000/188000) = 2 plantões',
  );

  // =========================================================================
  // TESTE 3: Protocolo X (Fase 1 vs Fase 2, Piso < 3 meses & WindfallRouter)
  // =========================================================================
  const potsLowShield: Pot[] = [
    {
      id: 'p1',
      pillar: 'shield_p1',
      name: 'Escudo',
      balanceCents: 1000000, // 2 meses (< 3 meses!)
      investedPrincipalCents: 950000,
    },
    {
      id: 'p2',
      pillar: 'dreams_p2',
      name: 'Sonhos',
      balanceCents: 200000,
      investedPrincipalCents: 200000,
    },
    {
      id: 'p3',
      pillar: 'freedom_p3',
      name: 'Liberdade',
      balanceCents: 100000,
      investedPrincipalCents: 100000,
    },
  ];

  const shieldPhase1 = evaluateProtocolXStatus({
    pots: potsLowShield,
    settings: household.settings,
    potMovements: [],
    targetMonth: '2026-04',
  });

  const windfall = calculateWindfallAllocation({
    windfallAmountCents: 100001, // ímpar para testar conservação exata
    shieldStatus: shieldPhase1,
  });

  const potsFullShield: Pot[] = [
    {
      id: 'p1',
      pillar: 'shield_p1',
      name: 'Escudo',
      balanceCents: 3000000, // 6 meses (meta atingida!)
      investedPrincipalCents: 2800000,
    },
    {
      id: 'p2',
      pillar: 'dreams_p2',
      name: 'Sonhos',
      balanceCents: 500000,
      investedPrincipalCents: 500000,
    },
    {
      id: 'p3',
      pillar: 'freedom_p3',
      name: 'Liberdade',
      balanceCents: 2000000, // < 24 meses -> Fase 2
      investedPrincipalCents: 1900000,
    },
  ];

  const shieldPhase2 = evaluateProtocolXStatus({
    pots: potsFullShield,
    settings: household.settings,
    potMovements: [],
    targetMonth: '2026-04',
  });

  check(
    shieldPhase1.phase === 1 &&
      shieldPhase1.shieldedMonths === 2 &&
      shieldPhase1.isShieldFloorBreached === true &&
      windfall.prioritizedShield === true &&
      windfall.shieldAllocationCents +
        windfall.dreamsAllocationCents +
        windfall.coupleFreeAllocationCents ===
        100001 &&
      shieldPhase2.phase === 2 &&
      shieldPhase2.isShieldFloorBreached === false &&
      shieldPhase2.totalMarketYieldCents === 300000,
    'Teste 3: Protocolo X transita Fase 1 (<3m breached) -> Fase 2 e WindfallRouter conserva 100001 centavos exatos',
  );

  // =========================================================================
  // TESTE 4: Equalização do Casal (50/50, Proporcional 60/40, Custom) & Copiloto
  // =========================================================================
  const sharedTxs: Transaction[] = [
    {
      id: 'tx_eq_1',
      householdId: household.id,
      type: 'expense',
      description: 'Aluguel Apartamento',
      amountCents: 300000, // Marina (A) pagou tudo
      date: '2026-04-05',
      monthKey: '2026-04',
      categoryId: 'cat_moradia', // custom weight 0.70
      paymentMethod: 'pix',
      paidByUid: 'u_a',
      scope: 'couple',
      isSettled: true,
      triageStatus: 'verified',
      createdAt: '2026-04-05T10:00:00.000Z',
    },
    {
      id: 'tx_eq_2',
      householdId: household.id,
      type: 'expense',
      description: 'Mercado Mensal',
      amountCents: 100000, // Lucas (B) pagou tudo
      date: '2026-04-08',
      monthKey: '2026-04',
      categoryId: 'cat_mercado', // custom weight 0.50
      paymentMethod: 'debit',
      paidByUid: 'u_b',
      scope: 'couple',
      isSettled: true,
      triageStatus: 'verified',
      createdAt: '2026-04-08T15:00:00.000Z',
    },
  ];
  // Total = 400000; A pagou 300000, B pagou 100000.
  // 50/50: cota A = 200000 -> B deve 100000 a A.
  // Proporcional (60/40): cota A = 240000 -> B deve 60000 a A.
  // Custom category (0.7*300000 + 0.5*100000 = 260000): cota A = 260000 -> B deve 40000 a A.

  const eq50 = calculatePartnerEqualization({
    household,
    transactions: sharedTxs,
    installments: [],
    targetMonth: '2026-04',
  });

  const hhProportional: Household = {
    ...household,
    settings: { ...household.settings, splitRuleMode: 'proportional' },
  };
  const eqProp = calculatePartnerEqualization({
    household: hhProportional,
    transactions: sharedTxs,
    installments: [],
    targetMonth: '2026-04',
  });

  const hhCustom: Household = {
    ...household,
    settings: { ...household.settings, splitRuleMode: 'custom_category' },
  };
  const eqCustom = calculatePartnerEqualization({
    household: hhCustom,
    transactions: sharedTxs,
    installments: [],
    targetMonth: '2026-04',
  });

  const accounts: BankAccount[] = [
    {
      id: 'acc_1',
      name: 'Conta Conjunta',
      institution: 'Itaú',
      ownerUid: 'joint',
      initialBalanceCents: 100000, // R$ 1.000,00
      currentBalanceCents: 100000,
    },
  ];

  const safeSample = calculateSafeToSpend({
    household,
    accounts,
    transactions: [],
    installments: [],
    fixedBills: [],
    medicalShifts: [],
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    scope: 'couple',
  });

  const agreements: CoupleAgreement[] = [
    {
      id: 'ag_1',
      householdId: household.id,
      title: 'Teto de Parcelas',
      description: 'Máximo de 25% da renda líquida',
      ruleType: 'installment_cap',
      valueLabel: '25%',
      updatedAt: '2026-04-01T00:00:00.000Z',
      updatedByUid: 'u_a',
      history: [],
    },
  ];

  const copilotText = buildCopilotWhatsAppSummary({
    household,
    targetMonth: '2026-04',
    equalization: eqProp,
    safeToSpend: safeSample,
    shieldStatus: shieldPhase2,
    agreements,
  });

  check(
    eq50.transferAmountCents === 100000 &&
      eq50.debtorRole === 'partnerB' &&
      eqProp.transferAmountCents === 60000 &&
      eqProp.debtorRole === 'partnerB' &&
      eqCustom.transferAmountCents === 40000 &&
      eqCustom.debtorRole === 'partnerB' &&
      copilotText.includes('R$ 600,00') &&
      copilotText.includes('Teto de Parcelas'),
    'Teste 4: Equalização 50/50 (100000), Proporcional 60/40 (60000) e Custom (40000) + Copiloto WhatsApp exatos',
  );

  // =========================================================================
  // TESTE 5: Calendário & Vale de Caixa (conta dia 05 antes de receita dia 15)
  // =========================================================================
  const valleyBill: FixedBill = {
    id: 'bill_valley',
    householdId: household.id,
    title: 'Aluguel',
    amountCents: 300000, // R$ 3.000,00 vence dia 05 (saldo inicial é R$ 1.000,00 -> fica -R$ 2.000,00!)
    dueDay: 5,
    categoryId: 'cat_moradia',
    statusByMonth: { '2026-04': 'pending' },
    scope: 'couple',
    isRecurring: true,
  };

  const salaryLate: Transaction = {
    id: 'tx_salary_15',
    householdId: household.id,
    type: 'income',
    description: 'Salário dia 15',
    amountCents: 500000, // R$ 5.000,00 entra dia 15 -> volta para +R$ 3.000,00
    date: '2026-04-15',
    monthKey: '2026-04',
    categoryId: 'cat_renda',
    paymentMethod: 'transfer',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-04-15T09:00:00.000Z',
  };

  const calendar = buildMonthlyCalendarCashflow({
    household,
    accounts,
    creditCards: [],
    transactions: [salaryLate],
    installments: [],
    fixedBills: [valleyBill],
    medicalShifts: [],
    targetMonth: '2026-04',
    scope: 'couple',
  });

  check(
    calendar.hasCashValley === true &&
      calendar.firstValleyDate === '2026-04-05' &&
      calendar.lowestProjectedBalanceCents === -200000 &&
      calendar.closingProjectedBalanceCents === 300000,
    'Teste 5: Calendário detecta vale de caixa (-200000) no dia 05 antes do salário do dia 15',
  );

  // =========================================================================
  // TESTE 6: Previsão Macro 12 Meses (queda automática quando carnê termina)
  // =========================================================================
  const shortInstallment: InstallmentPurchase = {
    id: 'inst_short_3m',
    householdId: household.id,
    description: 'Geladeira 3x',
    totalAmountCents: 300000, // R$ 1.000,00/mês em 2026-04, 2026-05, 2026-06; zera em 2026-07!
    installmentCount: 3,
    installmentAmountCents: 100000,
    firstInstallmentMonth: '2026-04',
    purchaseDate: '2026-04-02',
    creditCardId: 'card_1',
    categoryId: 'cat_casa',
    paidByUid: 'u_a',
    scope: 'couple',
    anticipatedCount: 0,
    anticipationDiscountCents: 0,
    isActive: true,
  };

  const forecast = buildMacroCashflowForecast({
    household,
    accounts,
    transactions: [salaryLate],
    installments: [shortInstallment],
    fixedBills: [valleyBill],
    medicalShifts: [],
    targetMonth: '2026-04',
    horizonMonths: 12,
    scope: 'couple',
  });

  // Em 2026-06 (idx 2): committedInstallmentsCents = 100000, projectedFixedAndInstallmentsCents = 400000
  // Em 2026-07 (idx 3): committedInstallmentsCents = 0, projectedFixedAndInstallmentsCents = 300000
  check(
    forecast.points.length === 12 &&
      forecast.points[2].monthKey === '2026-06' &&
      forecast.points[2].committedInstallmentsCents === 100000 &&
      forecast.points[3].monthKey === '2026-07' &&
      forecast.points[3].committedInstallmentsCents === 0 &&
      forecast.points[3].projectedFixedAndInstallmentsCents <
        forecast.points[2].projectedFixedAndInstallmentsCents,
    'Teste 6: Previsão macro de 12 meses reduz despesas comprometidas em 2026-07 após término do parcelamento 3x',
  );

  return {
    passed: allPassed,
    results,
  };
}
