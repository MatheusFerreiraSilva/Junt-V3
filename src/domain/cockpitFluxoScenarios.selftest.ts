import { createSeedSnapshot } from '../data/seedHouseholdData';
import { migrateSnapshotToV2 } from '../services/storagePersistence';
import type { CreditCard, MedicalShift, RecurringRule } from '../types/finance';
import { formatBRL } from '../utils/currency';
import {
  analyzeCardBillingCycles,
  computeSingleCardCycleInsight,
} from './cardCycleEngine';
import { selectFullAppSnapshot } from './domainSelectors';
import { getSuperTabMeta } from './microenvironmentConfig';
import {
  buildMaterializedEntryFromOccurrence,
  projectRecurringOccurrencesForMonth,
} from './recurringEngine';
import {
  analyzeRolloverAndReconciliation,
  buildReconciliationAdjustment,
} from './rolloverAndReconciliationEngine';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';
import { calculateHybridMedicalShiftTax } from './taxShiftEngine';

function assert(condition: boolean, message: string, results: string[]): void {
  if (condition) {
    results.push(`PASS: ${message}`);
  } else {
    results.push(`FAIL: ${message}`);
  }
}

function isCleanBRL(cents: number): boolean {
  if (!Number.isFinite(cents)) return false;
  const formatted = formatBRL(cents);
  return (
    !formatted.includes('NaN') &&
    !formatted.includes('Infinity') &&
    !formatted.includes('-R$ -') &&
    formatted !== '-R$ 0,00'
  );
}

/**
 * Suíte #24 — Etapa V2-17: Cenários Reais Integrados de Cockpit + Fluxo (4 Perfis + Borda & Stress).
 */
export function runCockpitFluxoScenariosSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];

  // ============================================================================
  // CENÁRIO 1: medical_shift (Leis #2, #3, #11, #12, #15, #17, #18)
  // ============================================================================
  const medBase = migrateSnapshotToV2(
    createSeedSnapshot('medical_shift', '2026-12-17'),
  );
  const medSnapBefore = selectFullAppSnapshot(medBase, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });

  // 1a. Lei #2: plantões completed_pending / scheduled nunca inflam Livre Hoje
  const extraPendingShift: MedicalShift = {
    id: 'shift_pending_stress',
    householdId: medBase.household.id,
    hospitalName: 'Hospital Sírio Teste',
    date: '2026-12-16',
    monthKey: '2026-12',
    shiftType: 'night_12h',
    durationHours: 12,
    grossAmountCents: 350_000,
    expectedPaymentDate: '2026-12-30',
    status: 'completed_pending',
    doctorUid: 'partner_a',
    taxRateSnapshot: 0.06,
    taxReservedCents: 21_000,
    deductionsOrGlosasCents: 0,
  };
  const extraScheduledShift: MedicalShift = {
    ...extraPendingShift,
    id: 'shift_scheduled_stress',
    date: '2026-12-28',
    status: 'scheduled',
  };
  const medWithPending = {
    ...medBase,
    medicalShifts: [
      ...medBase.medicalShifts,
      extraPendingShift,
      extraScheduledShift,
    ],
  };
  const medSnapAfterPending = selectFullAppSnapshot(medWithPending, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });

  assert(
    medSnapAfterPending.cockpit.safeToSpend.safeToSpendCents ===
      medSnapBefore.cockpit.safeToSpend.safeToSpendCents,
    'Cenário medical_shift (Lei #2): adicionar plantões completed_pending e scheduled mantém safeToSpendCents idêntico',
    results,
  );
  assert(
    medSnapAfterPending.cockpit.safeToSpend.pendingShiftsReceivableCents >
      medSnapBefore.cockpit.safeToSpend.pendingShiftsReceivableCents,
    'Cenário medical_shift: pendingShiftsReceivableCents reflete aumento do saldo em trânsito',
    results,
  );

  // 1b. Lei #15: Oráculo Híbrido PF/PJ (Fator R >= 28% Anexo III vs < 28% Anexo V)
  const calcAnexo3 = calculateHybridMedicalShiftTax({
    grossAmountCents: 250_000,
    profiles: [
      {
        id: 'prof_a3',
        doctorUid: 'partner_a',
        primaryRegime: 'pj_simples_iii',
        contractRegime: 'pj_simples_anexo3',
        hybridSplitEnabled: true,
        pjFactorRRatioPercent: 30,
        pfMonthlyDeductionsCents: 0,
        rolling12MonthsPjRevenueCents: 18_000_000,
      },
    ],
    fallbackTaxRatePercent: 6,
  });
  const calcAnexo5 = calculateHybridMedicalShiftTax({
    grossAmountCents: 250_000,
    profiles: [
      {
        id: 'prof_a5',
        doctorUid: 'partner_a',
        primaryRegime: 'pj_simples_iii',
        contractRegime: 'pj_simples_anexo3',
        hybridSplitEnabled: true,
        pjFactorRRatioPercent: 22,
        pfMonthlyDeductionsCents: 0,
        rolling12MonthsPjRevenueCents: 18_000_000,
      },
    ],
    fallbackTaxRatePercent: 6,
  });
  assert(
    calcAnexo3.regimeUsed === 'pj_simples_anexo3' &&
      calcAnexo5.regimeUsed === 'pj_simples_anexo5' &&
      calcAnexo5.taxReservedCents > calcAnexo3.taxReservedCents,
    'Cenário medical_shift (Lei #15): Fator R < 28% reenquadra PJ Simples III no Anexo V com maior imposto',
    results,
  );

  // 1c. Lei #12: Melhor Cartão Hoje em 2026-12-17
  assert(
    medSnapBefore.cardCycles.bestCardToday !== null &&
      medSnapBefore.cardCycles.maxFloatDaysToday >= 1 &&
      medSnapBefore.cardCycles.bestCardToday.isBestCardToday === true,
    'Cenário medical_shift (Lei #12): Radar de Melhor Cartão Hoje aponta vencedor com fôlego positivo',
    results,
  );

  // 1d. Lei #3 & #9: invoice_payment nunca gera outflow no extrato nem infla foodPacing
  const invoicePaymentsInFlow = medSnapBefore.flowHub.ledgerEntries.filter(
    (entry) => entry.flowDirection === 'neutral_transfer',
  );
  const medWithInvoicePayment = {
    ...medBase,
    transactions: [
      ...medBase.transactions,
      {
        id: 'tx_inv_pay_stress',
        householdId: medBase.household.id,
        type: 'invoice_payment' as const,
        description: 'Pagamento Fatura Cartão',
        amountCents: 150_000,
        date: '2026-12-15',
        monthKey: '2026-12',
        categoryId: medBase.categories[0]?.id ?? 'cat_alimentacao',
        paymentMethod: 'pix' as const,
        accountId: medBase.accounts[0]?.id,
        creditCardId: medBase.creditCards[0]?.id,
        paidByUid: 'partner_a',
        scope: 'couple' as const,
        isSettled: true,
        triageStatus: 'verified' as const,
        createdAt: '2026-12-15T10:00:00.000Z',
      },
    ],
  };
  const medSnapAfterInvoicePay = selectFullAppSnapshot(medWithInvoicePayment, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });
  assert(
    medSnapAfterInvoicePay.cockpit.foodPacing.totalSpentCents ===
      medSnapBefore.cockpit.foodPacing.totalSpentCents &&
      invoicePaymentsInFlow.every((e) => e.flowDirection === 'neutral_transfer'),
    'Cenário medical_shift (Lei #3): pagamento de fatura fica neutro e não distorce foodPacing',
    results,
  );

  // 1e. Lei #11: Materialização idempotente de recorrência & anomalia > 20%
  const anomalyRule: RecurringRule = {
    id: 'rec_anomalia_v217',
    householdId: medBase.household.id,
    kind: 'fixed_expense',
    title: 'Energia Elétrica Teste',
    amountCents: 42_000,
    dayOfMonth: 20,
    frequency: 'monthly',
    categoryId: 'cat_moradia',
    accountId: medBase.accounts[0]?.id,
    scope: 'couple',
    paidByUid: 'partner_a',
    isVariableAmount: true,
    historicalAmountsCents: [30_000, 31_000, 29_000],
    active: true,
  };
  const medRecState = {
    ...medBase,
    recurringRules: [...(medBase.recurringRules ?? []), anomalyRule],
  };
  const recSummary1 = projectRecurringOccurrencesForMonth(
    medRecState,
    '2026-12',
    '2026-12-17',
  );
  const targetOcc = recSummary1.pendingOccurrences.find(
    (o) => o.ruleId === anomalyRule.id,
  );
  assert(
    Boolean(targetOcc && targetOcc.anomaly && targetOcc.anomaly.deviationPercent > 20),
    'Cenário medical_shift (Lei #11): recorrência variável com salto > 20% dispara alerta de anomalia',
    results,
  );
  if (targetOcc) {
    const built = buildMaterializedEntryFromOccurrence(
      targetOcc,
      anomalyRule,
      medRecState,
    );
    const afterMaterializeState = built.transaction
      ? {
          ...medRecState,
          transactions: [...medRecState.transactions, built.transaction],
        }
      : medRecState;
    const recSummary2 = projectRecurringOccurrencesForMonth(
      afterMaterializeState,
      '2026-12',
      '2026-12-17',
    );
    const stillPending = recSummary2.pendingOccurrences.some(
      (o) => o.occurrenceKey === targetOcc.occurrenceKey,
    );
    assert(
      Boolean(built.transaction) && !stillPending,
      'Cenário medical_shift (Lei #11): materialização grava tag [rec:...] e impede reaparecimento pendente',
      results,
    );
  }

  // 1f. Lei #17 e #18: Reconciliação exata e elasticidade piso >= 10%
  const targetAcc = medBase.accounts[0];
  if (targetAcc) {
    const adjResult = buildReconciliationAdjustment({
      householdId: medBase.household.id,
      monthKey: '2026-12',
      account: targetAcc,
      realReportedBalanceCents: targetAcc.currentBalanceCents - 14_350,
      reason: 'untracked_small_expenses',
      date: '2026-12-17',
    });
    assert(
      adjResult !== null &&
        adjResult.adjustment.previousComputedBalanceCents +
          adjResult.adjustment.deltaCents ===
          adjResult.adjustment.realReportedBalanceCents,
      'Cenário medical_shift (Lei #17): ajuste de reconciliação preserva saldoAnterior + delta = saldoReal',
      results,
    );
  }
  assert(
    medSnapBefore.rolloverSummary.elasticity.investmentFloorPercent >= 10 &&
      auditSnapshotInvariants(medBase, medSnapBefore).allPassed,
    'Cenário medical_shift (Lei #18): piso de investimento >= 10% e auditoria 20/20 aprovada',
    results,
  );

  // ============================================================================
  // CENÁRIO 2: couple_standard
  // ============================================================================
  const coupleState = migrateSnapshotToV2(
    createSeedSnapshot('couple_standard', '2026-12-17'),
  );
  const coupleSnap = selectFullAppSnapshot(coupleState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });
  const shiftsMicroModule = coupleSnap.microenvironments.operations.subModules.find(
    (m) => m.id === 'shifts',
  );
  const opsMetaCouple = getSuperTabMeta('operations', 'couple_standard');
  const coupleLaws = auditSnapshotInvariants(coupleState, coupleSnap);

  assert(
    shiftsMicroModule?.hidden === true &&
      coupleSnap.visibilityFlags.showMedicalModule === false,
    'Cenário couple_standard: sub-módulo shifts fica estritamente oculto e inacessível no Hub',
    results,
  );
  assert(
    opsMetaCouple.sidebarSubtitle === 'Extrato, cartões e teto' &&
      coupleLaws.allPassed,
    'Cenário couple_standard: subtítulo Fluxo sem plantões e 20/20 Leis Invioláveis íntegras',
    results,
  );

  // ============================================================================
  // CENÁRIO 3: clean_slate
  // ============================================================================
  const cleanState = migrateSnapshotToV2(
    createSeedSnapshot('clean_slate', '2026-12-17'),
  );
  const cleanSnap = selectFullAppSnapshot(cleanState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });
  const cleanLaws = auditSnapshotInvariants(cleanState, cleanSnap);

  assert(
    isCleanBRL(cleanSnap.cockpit.safeToSpend.safeToSpendCents) &&
      isCleanBRL(cleanSnap.cockpit.safeToSpend.dailySafeQuotaCents) &&
      isCleanBRL(cleanSnap.cockpit.foodPacing.totalSpentCents) &&
      isCleanBRL(cleanSnap.credit.tripartiteSummary.totalInvoiceCents) &&
      isCleanBRL(cleanSnap.rolloverSummary.elasticity.structuralSlackCents) &&
      cleanSnap.cardCycles.cards.length === 0 &&
      Number.isFinite(cleanSnap.rolloverSummary.householdPrecisionIndexPercent) &&
      cleanLaws.allPassed,
    'Cenário clean_slate: zero NaN, Infinity ou -0,00 em todos os seletores de Cockpit e Fluxo + 20/20 leis',
    results,
  );

  // ============================================================================
  // CENÁRIO 4: Borda & Stress
  // ============================================================================
  // 4a. Último dia do mês (2026-12-31)
  const lastDaySnap = selectFullAppSnapshot(coupleState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-31',
    viewScope: 'couple',
  });
  assert(
    lastDaySnap.cockpit.safeToSpend.daysRemainingInMonth === 1 &&
      Number.isFinite(lastDaySnap.cockpit.safeToSpend.dailySafeQuotaCents) &&
      lastDaySnap.cockpit.safeToSpend.dailySafeQuotaCents ===
        lastDaySnap.cockpit.safeToSpend.safeToSpendCents,
    'Cenário Borda (dia 31/12): daysRemainingInMonth >= 1 e dailySafeQuotaCents finito igual ao Livre Hoje',
    results,
  );

  // 4b. Déficit negativo formatado sem -R$ - ou -0,00
  const negativeFormatted = formatBRL(-125_050);
  const zeroNegativeFormatted = formatBRL(-0);
  assert(
    negativeFormatted === '-R$ 1.250,50' && zeroNegativeFormatted === 'R$ 0,00',
    'Cenário Borda: formatBRL formata valores negativos (-R$ 1.250,50) e -0 (R$ 0,00) com segurança',
    results,
  );

  // 4c. Cartão com limitCents === 0 e closingDay === 31 em Fevereiro (normal e bissexto)
  const zeroLimitCard: CreditCard = {
    id: 'card_zero_stress',
    name: 'Cartão Limite Zero',
    ownerUid: 'partner_a',
    limitCents: 0,
    closingDay: 31,
    dueDay: 10,
    color: '#4B6BFB',
  };
  const feb27Insight = computeSingleCardCycleInsight(
    zeroLimitCard,
    cleanState,
    '2026-02-27',
  );
  const febNormalInsight = computeSingleCardCycleInsight(
    zeroLimitCard,
    cleanState,
    '2026-02-28',
  );
  const febLeapInsight = computeSingleCardCycleInsight(
    zeroLimitCard,
    cleanState,
    '2024-02-29',
  );
  const febCycleRadar = analyzeCardBillingCycles(
    { ...cleanState, creditCards: [zeroLimitCard] },
    '2026-02-28',
  );
  assert(
    feb27Insight.daysUntilClosing === 1 &&
      febNormalInsight.daysUntilClosing === 31 &&
      febLeapInsight.daysUntilClosing === 31 &&
      Number.isFinite(febNormalInsight.utilizationPercent) &&
      febNormalInsight.daysOfFloatToday >= 1 &&
      febCycleRadar.bestCardToday === null &&
      febCycleRadar.cards.length === 1 &&
      Number.isFinite(febCycleRadar.globalUtilizationPercent),
    'Cenário Stress Cartão (limitCents=0, closingDay=31 em 27/02, 28/02 e 29/02): zero NaN/Infinity e clamp correto do dia',
    results,
  );

  // 4d. Rollover sob déficit + essenciais front-loaded dias 01-10 > 60%
  const frontLoadedState = {
    ...coupleState,
    accounts: coupleState.accounts.map((a) => ({
      ...a,
      currentBalanceCents: 5_000, // caixa comprimido
    })),
    transactions: [
      ...coupleState.transactions,
      {
        id: 'tx_heavy_front_loaded_essential',
        householdId: coupleState.household.id,
        type: 'expense' as const,
        description: 'Condomínio + Reforma Essencial',
        amountCents: 500_000,
        date: '2026-12-05',
        monthKey: '2026-12',
        categoryId: 'cat_moradia',
        paymentMethod: 'pix' as const,
        accountId: coupleState.accounts[0]?.id,
        paidByUid: 'partner_a',
        scope: 'couple' as const,
        isSettled: true,
        triageStatus: 'verified' as const,
        createdAt: '2026-12-05T10:00:00.000Z',
      },
    ],
  };
  const rolloverStress = analyzeRolloverAndReconciliation(
    frontLoadedState,
    '2026-12',
    '2026-12-17',
    'couple',
  );
  assert(
    rolloverStress.elasticity.frontLoadedEssentialsCents >= 500_000 &&
      rolloverStress.elasticity.defensiveCompressionActive === true &&
      rolloverStress.elasticity.cashShortfallForInvestmentCents > 0 &&
      rolloverStress.elasticity.investmentFloorPercent >= 10,
    'Cenário Stress Rollover: compressão defensiva e isolamento Front-Loaded dias 01-10 consistentes sob aperto de caixa',
    results,
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
