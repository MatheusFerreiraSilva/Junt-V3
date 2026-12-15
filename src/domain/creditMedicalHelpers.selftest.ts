import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  calculateInstallmentAnticipation,
  simulatePurchaseDecision,
} from './creditDebitEngine';
import {
  filterMedicalShiftsForScopeAndMonth,
  formatDateShortPtBr,
  formatMonthKeyShort,
  groupMedicalShiftsByLifecycle,
} from './creditMedicalHelpers';
import { selectCreditScreenData, selectMedicalCareerData } from './domainSelectors';

export interface CreditMedicalSelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[CreditMedical SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

export function runCreditMedicalSelfTests(): CreditMedicalSelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (condition: boolean, label: string): void => {
    if (!assertCondition(condition, label, results)) {
      allPassed = false;
    }
  };

  const medSeed = createSeedSnapshot('medical_shift', '2026-12-14');

  // 1. Tripartite & VPL simulation on medical_shift seed
  const creditData = selectCreditScreenData(medSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
    selectedCreditCardId: 'all',
  });
  const simCashWins = simulatePurchaseDecision({
    description: 'Geladeira Nova',
    totalAmountCents: 400000,
    installmentCount: 10,
    creditCardId: 'card_nu_ultra',
    cashDiscountPercent: 12,
    purchaseDate: '2026-12-14',
    targetMonth: '2026-12',
    scope: 'couple',
    household: medSeed.household,
    creditCards: medSeed.creditCards,
    installments: medSeed.installments,
    monthlyNetIncomeBaseCents: creditData.monthlyNetIncomeBaseCents,
  });

  check(
    creditData.tripartiteSummary.oldInstallmentsCents +
      creditData.tripartiteSummary.newInstallmentsCents +
      creditData.tripartiteSummary.spotCreditCents ===
      creditData.tripartiteSummary.totalInvoiceCents &&
      simCashWins.financiallyBetterOption === 'cash' &&
      simCashWins.cashPriceCents === 352000 &&
      simCashWins.realGainCents > 0,
    'Crédito Tripartite conserva soma exata e simulador VPL detecta vantagem do desconto à vista',
  );

  // 2. Antecipação de carnê reduz saldo restante sem mutar o original
  const firstCarnet = creditData.activeCarnets[0];
  const anticipation = calculateInstallmentAnticipation({
    purchase: firstCarnet.purchase,
    installmentsToAnticipate: 2,
    discountAmountCents: 10000,
  });
  check(
    anticipation.anticipatedCount === 2 &&
      anticipation.netToPayTodayCents ===
        anticipation.grossAnticipatedCents - anticipation.discountAmountCents &&
      anticipation.newRemainingInstallments ===
        firstCarnet.purchase.installmentCount - 2,
    'Antecipação de carnê calcula desconto e novo saldo remanescente corretamente',
  );

  // 3. Filtro e agrupamento por ciclo de vida de plantões médicos
  const filteredCouple = filterMedicalShiftsForScopeAndMonth(
    medSeed.medicalShifts,
    '2026-12',
    'couple',
    medSeed.household,
  );
  const filteredPartnerB = filterMedicalShiftsForScopeAndMonth(
    medSeed.medicalShifts,
    '2026-12',
    'partnerB',
    medSeed.household,
  );
  const grouped = groupMedicalShiftsByLifecycle(filteredCouple);
  const medData = selectMedicalCareerData(medSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });

  check(
    grouped.scheduled.length === 2 &&
      grouped.completedPending.length === 2 &&
      grouped.paidReconciled.length === 2 &&
      filteredPartnerB.length === 0 &&
      medData.taxReserveVaultCents === 25200,
    'Agrupamento por estágio do plantão e filtragem por escopo preservam Competência vs. Caixa',
  );

  check(
    formatMonthKeyShort('2026-12') === 'Dez/26' &&
      formatDateShortPtBr('2026-12-14') === '14/12/2026',
    'Helpers de formatação curta de competência e data pt-BR funcionam corretamente',
  );

  return {
    passed: allPassed,
    results,
  };
}
