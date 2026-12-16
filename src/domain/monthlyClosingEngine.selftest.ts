import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput, MonthlyClosingRecord } from '../types/finance';
import { safeAdd } from '../utils/currency';
import { commitStampedAllowanceDecision } from './decisionEngine';
import {
  buildMonthlyClosingCommitPlan,
  buildMonthlyClosingRitualPreview,
  evaluateClosingWindowEligibility,
} from './monthlyClosingEngine';

export function runMonthlyClosingEngineSelfTests(): {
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
  // 1. JANELA DE FECHAMENTO (DIAS >= 25, <= 05 E FORA DA JANELA 06..24)
  // ============================================================================
  const coupleSeed = createSeedSnapshot('couple_standard', '2026-12-14');

  const winEndOfMonth = evaluateClosingWindowEligibility(
    coupleSeed,
    '2026-12-28',
  );
  const winStartOfMonth = evaluateClosingWindowEligibility(
    coupleSeed,
    '2027-01-03',
  );
  const winMidMonth = evaluateClosingWindowEligibility(
    coupleSeed,
    '2026-12-14',
  );

  assert(
    winEndOfMonth.isWindowOpen &&
      winEndOfMonth.suggestedClosedMonthKey === '2026-12' &&
      winEndOfMonth.suggestedTargetMonthKey === '2027-01' &&
      winStartOfMonth.isWindowOpen &&
      winStartOfMonth.suggestedClosedMonthKey === '2026-12' &&
      winStartOfMonth.suggestedTargetMonthKey === '2027-01' &&
      !winMidMonth.isWindowOpen &&
      winMidMonth.suggestedClosedMonthKey === '2026-11' &&
      winMidMonth.suggestedTargetMonthKey === '2026-12',
    'FECHAMENTO Janela: 2026-12-28 e 2027-01-03 abrem janela 2026-12->2027-01; dia 14 fica sob demanda',
  );

  // ============================================================================
  // 2. COLD START (CLEAN_SLATE) -> MODO SIMPLIFICADO SEM ERROS
  // ============================================================================
  const cleanSeed = createSeedSnapshot('clean_slate', '2026-12-28');
  const cleanEligibility = evaluateClosingWindowEligibility(
    cleanSeed,
    '2026-12-28',
  );
  const cleanPreview = buildMonthlyClosingRitualPreview({
    state: cleanSeed,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-28',
  });

  assert(
    cleanEligibility.isColdStart &&
      cleanPreview.act0_CheckIn.isColdStart &&
      cleanPreview.act1_Wrapped.realInflowsCents === 0 &&
      cleanPreview.act1_Wrapped.realOutflowsCents === 0 &&
      cleanPreview.act4_CascadeEssentials.weeklyTimeline.length === 4 &&
      cleanPreview.act5_CascadeVariables.insights90d.length >= 1,
    'FECHAMENTO Cold Start: clean_slate ativa modo simplificado sem NaN e mantém 4 semanas + insight inicial',
  );

  // ============================================================================
  // 3. PROIBIÇÃO DE DINHEIRO FANTASMA ('keep_in_cash') vs. ROTEAMENTO PATRIMONIAL
  // ============================================================================
  const previewKeepCash = buildMonthlyClosingRitualPreview({
    state: coupleSeed,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-28',
    overrideCarryoverRouting: 'keep_in_cash',
    overrideInvestmentRatePercent: 15,
  });

  const planKeepCash = buildMonthlyClosingCommitPlan(
    coupleSeed,
    previewKeepCash,
    {
      closedMonthKey: '2026-12',
      targetMonthKey: '2027-01',
      carryoverRouting: 'keep_in_cash',
      payYourselfFirstPercent: 15,
      executeInvestmentTransferNow: false,
      markCoupleSettlementAsPaid: false,
      completedAtISO: '2026-12-28T10:00:00.000Z',
    },
  );

  assert(
    previewKeepCash.act2_CoupleAndCarryover.cashKeptCents ===
      previewKeepCash.act2_CoupleAndCarryover.rawCarryoverCents &&
      previewKeepCash.act2_CoupleAndCarryover.routedToWealthCents === 0 &&
      planKeepCash.transactionsToCreate.length === 0 &&
      planKeepCash.potMovementsToCreate.length === 0,
    'FECHAMENTO Sem Dinheiro Fantasma: keep_in_cash mantém sobra real e gera ZERO lançamentos artificiais de renda',
  );

  const previewRouteWealth = buildMonthlyClosingRitualPreview({
    state: coupleSeed,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-28',
    overrideCarryoverRouting: 'route_to_wealth',
    overrideInvestmentRatePercent: 15,
  });

  const planRouteWealth = buildMonthlyClosingCommitPlan(
    coupleSeed,
    previewRouteWealth,
    {
      closedMonthKey: '2026-12',
      targetMonthKey: '2027-01',
      carryoverRouting: 'route_to_wealth',
      payYourselfFirstPercent: 15,
      executeInvestmentTransferNow: true,
      markCoupleSettlementAsPaid: true,
      completedAtISO: '2026-12-28T10:05:00.000Z',
    },
  );

  const sumPotMovements = planRouteWealth.potMovementsToCreate.reduce(
    (acc, pm) => safeAdd(acc, pm.amountCents),
    0,
  );
  const expectedWealthTotal = safeAdd(
    previewRouteWealth.act2_CoupleAndCarryover.rawCarryoverCents,
    planRouteWealth.record.investedAmountCents,
  );

  assert(
    planRouteWealth.potMovementsToCreate.length >= 1 &&
      sumPotMovements === expectedWealthTotal &&
      planRouteWealth.transactionsToCreate.every(
        (t) => t.type === 'internal_transfer',
      ),
    'FECHAMENTO Roteamento & Pague-se Primeiro: soma exata de PotMovements == sobra + aporte 15% e acerto soma zero',
  );

  // ============================================================================
  // 4. DEDUÇÃO AUTOMÁTICA DE COMPROMISSO CARIMBADO NA MESADA (ATO 5 - LEI #19)
  // ============================================================================
  const { commitment } = commitStampedAllowanceDecision({
    householdId: coupleSeed.household.id,
    title: 'Tênis Corrida',
    amountCents: 120_000,
    installments: 6,
    fundingSource: 'couple_allowance_pool',
    purchaseDate: '2026-12-15',
    closingDay: 10,
  });

  const stateWithCommitment: DomainSnapshotInput = {
    ...coupleSeed,
    allowanceCommitments: commitment
      ? [...(coupleSeed.allowanceCommitments ?? []), commitment]
      : coupleSeed.allowanceCommitments,
  };

  const previewAct5Base = buildMonthlyClosingRitualPreview({
    state: coupleSeed,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-28',
    overrideInvestmentRatePercent: 10,
  });
  const previewAct5Stamped = buildMonthlyClosingRitualPreview({
    state: stateWithCommitment,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-28',
    overrideInvestmentRatePercent: 10,
  });

  const deltaAllowance =
    previewAct5Stamped.act5_CascadeVariables
      .activeAllowanceCommitmentsDeductedCents -
    previewAct5Base.act5_CascadeVariables
      .activeAllowanceCommitmentsDeductedCents;

  assert(
    Boolean(commitment) &&
      deltaAllowance === 20_000 &&
      previewAct5Stamped.act5_CascadeVariables.netFreeVariablePoolCents <=
        previewAct5Base.act5_CascadeVariables.netFreeVariablePoolCents &&
      previewAct5Stamped.act4_CascadeEssentials.weeklyTimeline.length === 4 &&
      previewAct5Stamped.act5_CascadeVariables.insights90d.length <= 3,
    'FECHAMENTO Ato 5 (Lei #19): AllowanceCommitment de R$ 200/mês em 2027-01 é deduzido da mesada variável com precisão',
  );

  // ============================================================================
  // 5. IDEMPOTÊNCIA ESTRITA / MODO RECALIBRAÇÃO (LEI #20)
  // ============================================================================
  const sealedState: DomainSnapshotInput = {
    ...coupleSeed,
    monthlyClosings: [
      ...(coupleSeed.monthlyClosings ?? []),
      planRouteWealth.record,
    ],
  };

  const eligibilityAfterSeal = evaluateClosingWindowEligibility(
    sealedState,
    '2026-12-28',
  );
  const recalibrationPreview = buildMonthlyClosingRitualPreview({
    state: sealedState,
    closedMonthKey: '2026-12',
    targetMonthKey: '2027-01',
    referenceDate: '2026-12-29',
    overrideInvestmentRatePercent: 20,
  });
  const recalibrationPlan = buildMonthlyClosingCommitPlan(
    sealedState,
    recalibrationPreview,
    {
      closedMonthKey: '2026-12',
      targetMonthKey: '2027-01',
      carryoverRouting: 'route_to_wealth',
      payYourselfFirstPercent: 20,
      executeInvestmentTransferNow: true,
      markCoupleSettlementAsPaid: true,
      completedAtISO: '2026-12-29T09:30:00.000Z',
    },
  );

  const sealedRecordsUnique = new Set<string>(
    sealedState.monthlyClosings?.map((c: MonthlyClosingRecord) => c.targetMonthKey) ??
      [],
  );

  assert(
    eligibilityAfterSeal.alreadySealed &&
      recalibrationPreview.act0_CheckIn.isRecalibration &&
      recalibrationPlan.isRecalibration &&
      recalibrationPlan.record.id === planRouteWealth.record.id &&
      recalibrationPlan.record.recalibrationCount === 1 &&
      recalibrationPlan.record.payYourselfFirstPercent === 20 &&
      recalibrationPlan.potMovementsToCreate.length === 0 &&
      recalibrationPlan.transactionsToCreate.length === 0 &&
      sealedRecordsUnique.size === (sealedState.monthlyClosings?.length ?? 0),
    'FECHAMENTO Lei #20: recalibrar 2027-01 incrementa recalibrationCount sem duplicar aportes nem transações',
  );

  return {
    passed: allOk,
    results,
  };
}
