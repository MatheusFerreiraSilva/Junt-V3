import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import { simulateWhatIfScenario } from './whatIfSandboxEngine';

export function runWhatIfSandboxEngineSelfTests(): {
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
  // 1. ISOLAMENTO ESTRITO (LEI #16) — SNAPSHOT ORIGINAL 100% INTACTO
  // ============================================================================
  const medicalSeed = createSeedSnapshot('medical_shift', '2026-12-14');
  const originalShiftsLen = medicalSeed.medicalShifts.length;
  const originalBillsLen = medicalSeed.fixedBills.length;
  const originalAccountsJson = JSON.stringify(medicalSeed.accounts);
  const originalMembersJson = JSON.stringify(medicalSeed.household.members);
  const originalPotsJson = JSON.stringify(medicalSeed.pots);

  const baselineMedical = selectFullAppSnapshot(medicalSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
    selectedCreditCardId: 'all',
    forecastHorizonMonths: 12,
  });

  // ============================================================================
  // 2. +2 PLANTÕES EXTRAS LÍQUIDOS -> SAFE TO SPEND & COTA DIÁRIA SOBEM
  // ============================================================================
  const extraShiftsSim = simulateWhatIfScenario({
    state: medicalSeed,
    baselineSnapshot: baselineMedical,
    draft: {
      extraShiftsCount: 2,
      extraShiftNetCents: 180_000, // +R$ 3.600,00 líquidos
      newMonthlyFixedExpenseCents: 0,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
  });

  assert(
    extraShiftsSim.deltas.safeToSpendDeltaCents === 360_000 &&
      extraShiftsSim.deltas.dailyQuotaDeltaCents > 0 &&
      extraShiftsSim.verdictTone === 'positive' &&
      medicalSeed.medicalShifts.length === originalShiftsLen &&
      JSON.stringify(medicalSeed.accounts) === originalAccountsJson,
    'ORÁCULO Sandbox +2 Plantões: SafeToSpend sobe exatamente +R$ 3.600,00 sem mutar medicalSeed (Lei #16)',
  );

  // ============================================================================
  // 3. ANTECIPAÇÃO DE CARNÊ COM DESCONTO -> ALÍVIO NO TETO 12M
  // ============================================================================
  const coupleSeed = createSeedSnapshot('couple_standard', '2026-12-14');
  const activeInstallment = coupleSeed.installments.find((i) => i.isActive);
  const baselineCouple = selectFullAppSnapshot(coupleSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
    selectedCreditCardId: 'all',
    forecastHorizonMonths: 12,
  });

  const prepaySim = simulateWhatIfScenario({
    state: coupleSeed,
    baselineSnapshot: baselineCouple,
    draft: {
      extraShiftsCount: 0,
      extraShiftNetCents: 0,
      prepayInstallmentId: activeInstallment?.id,
      prepayDiscountBps: 1000, // 10% desconto
      newMonthlyFixedExpenseCents: 0,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
  });

  assert(
    Boolean(activeInstallment) &&
      prepaySim.deltas.maxCommitmentPercentDelta <= 0 &&
      prepaySim.simulated.maxInstallmentCommitmentPercent <
        prepaySim.baseline.maxInstallmentCommitmentPercent &&
      coupleSeed.installments.every((i) => i.isActive),
    'ORÁCULO Sandbox Antecipação: quitação com 10% de desconto reduz maxInstallmentCommitmentPercent sem alterar seed',
  );

  // ============================================================================
  // 4. NOVA DESPESA FIXA ELEVADA -> REDUÇÃO DO SAFE TO SPEND & ALERTA CAUTION/DANGER
  // ============================================================================
  const heavyExpenseAmount =
    baselineCouple.cockpit.safeToSpend.safeToSpendCents + 150_000;
  const fixedExpenseSim = simulateWhatIfScenario({
    state: coupleSeed,
    baselineSnapshot: baselineCouple,
    draft: {
      extraShiftsCount: 0,
      extraShiftNetCents: 0,
      newMonthlyFixedExpenseCents: heavyExpenseAmount,
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
  });

  assert(
    fixedExpenseSim.deltas.safeToSpendDeltaCents ===
      -baselineCouple.cockpit.safeToSpend.safeToSpendCents &&
      fixedExpenseSim.simulated.safeToSpendCents === 0 &&
      fixedExpenseSim.verdictTone === 'danger' &&
      medicalSeed.fixedBills.length === originalBillsLen,
    'ORÁCULO Sandbox Nova Despesa Fixa: zera SafeToSpend com déficit detectado e verdictTone === danger',
  );

  // ============================================================================
  // 5. SOBRESCRITA DE PESO DO CASAL & APORTE EXTRA NO ESCUDO P1
  // ============================================================================
  const splitAndShieldSim = simulateWhatIfScenario({
    state: coupleSeed,
    baselineSnapshot: baselineCouple,
    draft: {
      extraShiftsCount: 0,
      extraShiftNetCents: 0,
      newMonthlyFixedExpenseCents: 0,
      customSplitWeightA: 0.75,
      extraMonthlyShieldContributionCents: 200_000, // +R$ 2.000 no Escudo
    },
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
  });

  const persistedSyntheticLeak = (s: DomainSnapshotInput) =>
    s.transactions.some((t) => t.id.startsWith('__whatif_')) ||
    s.medicalShifts.some((m) => m.id.startsWith('__whatif_')) ||
    s.fixedBills.some((b) => b.id.startsWith('__whatif_'));

  assert(
    splitAndShieldSim.deltas.shieldMonthsDelta > 0 &&
      splitAndShieldSim.simulated.settlementAmountCents !==
        splitAndShieldSim.baseline.settlementAmountCents &&
      JSON.stringify(medicalSeed.household.members) === originalMembersJson &&
      JSON.stringify(medicalSeed.pots) === originalPotsJson &&
      !persistedSyntheticLeak(medicalSeed) &&
      !persistedSyntheticLeak(coupleSeed),
    'ORÁCULO Sandbox Split + Escudo: atualiza equalização e Meses Blindados com zero vazamento sintético no estado real',
  );

  return {
    passed: allOk,
    results,
  };
}
