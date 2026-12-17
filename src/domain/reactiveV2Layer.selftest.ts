import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  computeActiveAllowanceCommitmentsForMonth,
  commitStampedAllowanceDecision,
} from './decisionEngine';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  mapLegacyDestinationToModule,
  mapModuleToLegacyDestination,
} from './microenvironmentConfig';
import {
  buildMonthlyClosingCommitPlan,
  buildMonthlyClosingRitualPreview,
} from './monthlyClosingEngine';
import {
  buildMaterializedEntryFromOccurrence,
  projectRecurringOccurrencesForMonth,
} from './recurringEngine';
import { buildReconciliationAdjustment } from './rolloverAndReconciliationEngine';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';

function hasInvalidNumbers(value: unknown): boolean {
  if (typeof value === 'number') {
    return !Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasInvalidNumbers(item));
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((v) =>
      hasInvalidNumbers(v),
    );
  }
  return false;
}

/**
 * Suíte #22 — Certificação da Onda V2-3 (`domainSelectors.ts` V2.2 + Contratos de Ação Atômica do `FinanceContext.tsx`).
 */
export function runReactiveV2LayerSelfTests(): {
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
  // 1. FACHADA CONSOLIDADA V2.2 (`selectFullAppSnapshot`) EM MÚLTIPLOS PERFIS
  // ============================================================================
  const medSeed = createSeedSnapshot('medical_shift', '2026-12-14');
  const coupleSeed = createSeedSnapshot('couple_standard', '2026-12-14');

  const medSnap = selectFullAppSnapshot(medSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
    selectedCreditCardId: 'all',
    forecastHorizonMonths: 12,
  });

  const coupleSnap = selectFullAppSnapshot(coupleSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
    selectedCreditCardId: 'all',
    forecastHorizonMonths: 12,
  });

  assert(
    !hasInvalidNumbers(medSnap) && !hasInvalidNumbers(coupleSnap),
    'selectFullAppSnapshot V2.2 não contém NaN/Infinity em medical_shift nem em couple_standard',
  );
  assert(
    Boolean(medSnap.recurrences) &&
      Boolean(medSnap.cardCycles) &&
      Boolean(medSnap.wealthProjections) &&
      Boolean(medSnap.rolloverSummary) &&
      Boolean(medSnap.allowanceCommitmentsSummary) &&
      Boolean(medSnap.closingEligibility) &&
      Boolean(medSnap.microenvironments.cockpit) &&
      Boolean(medSnap.microenvironments.operations) &&
      Boolean(medSnap.microenvironments.wealth) &&
      Boolean(medSnap.microenvironments.strategy),
    'selectFullAppSnapshot expõe todos os 7 domínios V2.2 + 4 Super-Abas com KPIs vivos',
  );
  assert(
    medSnap.allowanceCommitmentsSummary.totalCommittedCents ===
      medSnap.allowanceCommitmentsSummary.totalMonthlyCents &&
      medSnap.allowanceCommitmentsSummary.activeItems.length ===
        medSnap.allowanceCommitmentsSummary.activeCommitments.length,
    'allowanceCommitmentsSummary mantém compatibilidade exata entre totalCommittedCents e totalMonthlyCents',
  );
  assert(
    coupleSnap.microenvironments.operations.subModules.find(
      (s) => s.id === 'shifts',
    )?.hidden === true &&
      medSnap.microenvironments.operations.subModules.find(
        (s) => s.id === 'shifts',
      )?.hidden === false,
    'Visibilidade de Plantões adapta-se automaticamente entre medical_shift e couple_standard',
  );

  // ============================================================================
  // 2. NAVEGAÇÃO BIDIRECIONAL EIXO (V1 <-> V2)
  // ============================================================================
  const fromLegacyMed = mapLegacyDestinationToModule(
    'wealth_medical',
    'medical_shift',
  );
  const backToLegacyMed = mapModuleToLegacyDestination(
    fromLegacyMed.superTab,
    fromLegacyMed.subModule,
  );
  const backFromCredit = mapModuleToLegacyDestination('operations', 'credit');
  const backFromWealth = mapModuleToLegacyDestination('wealth', 'pots');
  const backFromBudgets = mapModuleToLegacyDestination(
    'operations',
    'budgets_rollover',
  );
  assert(
    fromLegacyMed.superTab === 'operations' &&
      fromLegacyMed.subModule === 'shifts' &&
      backToLegacyMed === 'wealth_medical' &&
      backFromCredit === 'credit' &&
      backFromWealth === 'wealth_medical' &&
      backFromBudgets === 'flow',
    'Mapeamento bidirecional V1 <-> SuperTab/SubModule preserva compatibilidade de rotas',
  );

  // ============================================================================
  // 3. MATERIALIZAÇÃO IDEMPOTENTE DE RECORRÊNCIA (CADÊNCIA · LEI #11)
  // ============================================================================
  const pendingOcc = coupleSnap.recurrences.pendingOccurrences[0];
  const matchingRule = coupleSeed.recurringRules?.find(
    (r) => r.id === pendingOcc?.ruleId,
  );
  assert(
    Boolean(pendingOcc) && Boolean(matchingRule),
    'Seed couple_standard possui ocorrência recorrente pendente elegível para materialização',
  );

  if (pendingOcc && matchingRule) {
    const materialized = buildMaterializedEntryFromOccurrence(
      pendingOcc,
      matchingRule,
      coupleSeed,
    );
    const updatedState = {
      ...coupleSeed,
      recurringRules: (coupleSeed.recurringRules ?? []).map((r) =>
        r.id === matchingRule.id ? materialized.updatedRule : r,
      ),
      transactions: materialized.transaction
        ? [materialized.transaction, ...coupleSeed.transactions]
        : coupleSeed.transactions,
      medicalShifts: materialized.medicalShift
        ? [materialized.medicalShift, ...coupleSeed.medicalShifts]
        : coupleSeed.medicalShifts,
    };

    const secondPass = projectRecurringOccurrencesForMonth(
      updatedState,
      '2026-12',
      '2026-12-14',
    );
    const stillPendingSameKey = secondPass.pendingOccurrences.some(
      (o) => o.occurrenceKey === pendingOcc.occurrenceKey,
    );
    const hasTagNote = updatedState.transactions.some((t) =>
      t.notes?.includes(`[rec:${pendingOcc.occurrenceKey}]`),
    ) ||
      updatedState.medicalShifts.some((s) =>
        s.notes?.includes(`[rec:${pendingOcc.occurrenceKey}]`),
      );
    assert(
      !stillPendingSameKey && hasTagNote,
      'Lei #11: Materialização grava tag idempotente [rec:occurrenceKey] e impede duplicação no mesmo ciclo',
    );
  }

  // ============================================================================
  // 4. CALIBRAÇÃO DE SALDO REAL AUDITADA EM 1 TOQUE (ROLLOVER · LEI #17)
  // ============================================================================
  const primaryAcc = coupleSeed.accounts.find((a) => !a.isVaultAccount)!;
  const zeroAdj = buildReconciliationAdjustment({
    householdId: coupleSeed.household.id,
    account: primaryAcc,
    realReportedBalanceCents: primaryAcc.currentBalanceCents,
    reason: 'manual_calibration',
    monthKey: '2026-12',
    date: '2026-12-14',
  });
  const realTargetCents = primaryAcc.currentBalanceCents - 18_500;
  const realAdj = buildReconciliationAdjustment({
    householdId: coupleSeed.household.id,
    account: primaryAcc,
    realReportedBalanceCents: realTargetCents,
    reason: 'untracked_small_expenses',
    monthKey: '2026-12',
    date: '2026-12-14',
    note: 'Ajuste pós-conferência',
  });
  assert(
    zeroAdj === null &&
      realAdj !== null &&
      realAdj.adjustment.deltaCents === -18_500 &&
      realAdj.updatedAccount.currentBalanceCents === realTargetCents,
    'Lei #17: Calibração bancária ignora delta zero e registra ajuste auditável quando há diferença',
  );

  // ============================================================================
  // 5. CUSTEIO CARIMBADO NA MESADA (DECISÃO · LEI #19)
  // ============================================================================
  const nonStamped = commitStampedAllowanceDecision({
    householdId: coupleSeed.household.id,
    title: 'Mercado Semanal',
    amountCents: 40_000,
    installments: 1,
    fundingSource: 'partner_a_allowance',
    purchaseDate: '2026-12-14',
  });
  const stamped = commitStampedAllowanceDecision({
    householdId: coupleSeed.household.id,
    title: 'Fone Studio',
    amountCents: 120_000,
    installments: 4,
    fundingSource: 'partner_a_allowance',
    purchaseDate: '2026-12-05',
    closingDay: 10,
    linkedInstallmentPurchaseId: 'inst_dec_test',
  });
  const afterCommitSummary = computeActiveAllowanceCommitmentsForMonth(
    [
      ...(coupleSeed.allowanceCommitments ?? []),
      ...(stamped.commitment ? [stamped.commitment] : []),
    ],
    '2026-12',
    'partner_a_allowance',
  );
  assert(
    nonStamped.commitment === null &&
      stamped.commitment !== null &&
      stamped.commitment.monthlyInstallmentCents === 30_000 &&
      afterCommitSummary.totalMonthlyCents >= 30_000,
    'Lei #19: Custeio carimbado gera compromisso apenas para parcelas > 1x fora do orçamento geral',
  );

  // ============================================================================
  // 6. SELO IDEMPOTENTE & ZERO DINHEIRO FANTASMA (FECHAMENTO · LEI #20)
  // ============================================================================
  const preview = buildMonthlyClosingRitualPreview({
    state: coupleSeed,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-28',
    overrideCarryoverRouting: 'keep_in_cash',
    overrideInvestmentRatePercent: 15,
  });
  const choices = {
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    carryoverRouting: 'keep_in_cash' as const,
    payYourselfFirstPercent: 15,
    executeInvestmentTransferNow: false,
    markCoupleSettlementAsPaid: false,
    completedAtISO: '2026-12-28T10:00:00.000Z',
  };
  const firstSeal = buildMonthlyClosingCommitPlan(coupleSeed, preview, choices);
  const sealedState = {
    ...coupleSeed,
    monthlyClosings: [firstSeal.record, ...(coupleSeed.monthlyClosings ?? [])],
  };
  const recalibSeal = buildMonthlyClosingCommitPlan(sealedState, preview, {
    ...choices,
    executeInvestmentTransferNow: true,
    payYourselfFirstPercent: 20,
  });
  const finalAudit = auditSnapshotInvariants(
    sealedState,
    selectFullAppSnapshot(sealedState, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
      viewScope: 'couple',
      selectedCreditCardId: 'all',
      forecastHorizonMonths: 12,
    }),
  );

  assert(
    !firstSeal.isRecalibration &&
      firstSeal.transactionsToCreate.length === 0 &&
      recalibSeal.isRecalibration &&
      recalibSeal.record.recalibrationCount === 1 &&
      recalibSeal.potMovementsToCreate.length === 0 &&
      recalibSeal.transactionsToCreate.length === 0 &&
      finalAudit.allPassed,
    'Lei #20: Fechamento keep_in_cash não gera renda sintética, recalibração é idempotente e 20/20 Leis passam',
  );

  return {
    passed: allOk,
    results,
  };
}
