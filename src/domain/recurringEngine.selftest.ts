import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput, RecurringRule } from '../types/finance';
import {
  buildMaterializedEntryFromOccurrence,
  calculateHistoricalAverageCents,
  detectRecurringAnomaly,
  projectRecurringOccurrencesForMonth,
} from './recurringEngine';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Falha na asserção (Etapa V2-05): ${message}`);
  }
}

export function runRecurringEngineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const baseSeed = createSeedSnapshot('medical_shift', '2026-12-14');

  // 1. Projeção mensal, quinzenal, semanal e clamp seguro para Fevereiro (dayOfMonth = 31 -> 28)
  const testRules: RecurringRule[] = [
    {
      id: 'rule_month_31',
      householdId: baseSeed.household.id,
      kind: 'fixed_expense',
      title: 'Condomínio Fechamento 31',
      amountCents: 95000,
      dayOfMonth: 31,
      frequency: 'monthly',
      categoryId: 'cat_moradia',
      accountId: baseSeed.accounts[0].id,
      scope: 'couple',
      paidByUid: 'u_camila',
      isVariableAmount: false,
      historicalAmountsCents: [95000, 95000],
      active: true,
    },
    {
      id: 'rule_biweekly_shift',
      householdId: baseSeed.household.id,
      kind: 'medical_shift',
      title: 'Plantão Quinzenal Santa Casa',
      amountCents: 200000,
      dayOfMonth: 5,
      frequency: 'biweekly',
      categoryId: 'cat_saude',
      accountId: baseSeed.accounts[1].id,
      hospitalName: 'Hospital Santa Casa',
      scope: 'partnerA',
      paidByUid: 'u_camila',
      isVariableAmount: false,
      historicalAmountsCents: [200000],
      active: true,
    },
    {
      id: 'rule_weekly_market',
      householdId: baseSeed.household.id,
      kind: 'fixed_expense',
      title: 'Feira Orgânica Semanal',
      amountCents: 15000,
      dayOfMonth: 2,
      frequency: 'weekly',
      categoryId: 'cat_food',
      accountId: baseSeed.accounts[0].id,
      scope: 'couple',
      paidByUid: 'u_lucas',
      isVariableAmount: false,
      historicalAmountsCents: [15000],
      active: true,
    },
  ];

  const syntheticState: DomainSnapshotInput = {
    ...baseSeed,
    transactions: [],
    medicalShifts: [],
    recurringRules: testRules,
  };

  const febSummary = projectRecurringOccurrencesForMonth(
    syntheticState,
    '2026-02',
    '2026-02-10',
  );
  const febMonthly = febSummary.occurrences.filter((o) => o.ruleId === 'rule_month_31');
  const febBiweekly = febSummary.occurrences.filter((o) => o.ruleId === 'rule_biweekly_shift');
  const febWeekly = febSummary.occurrences.filter((o) => o.ruleId === 'rule_weekly_market');

  assert(
    febMonthly.length === 1 &&
      febMonthly[0].expectedDate === '2026-02-28' &&
      febBiweekly.length === 2 &&
      febBiweekly[0].expectedDate === '2026-02-05' &&
      febBiweekly[1].expectedDate === '2026-02-20' &&
      febWeekly.length === 4 &&
      febWeekly[3].expectedDate === '2026-02-23',
    'Projeções monthly (clamp dia 31 -> 28), biweekly (2x) e weekly (4x) devem gerar datas exatas.',
  );
  results.push('Projeção mensal/quinzenal/semanal e clamp de fevereiro validados');

  // 2. Garantia Estrita da Lei Inviolável #11 (Idempotência após materialização)
  const targetOcc = febMonthly[0];
  const materialized = buildMaterializedEntryFromOccurrence(
    targetOcc,
    testRules[0],
    syntheticState,
  );
  assert(
    Boolean(materialized.transaction) &&
      materialized.transaction!.amountCents === 95000 &&
      materialized.transaction!.recurringRuleId === 'rule_month_31' &&
      Boolean(materialized.transaction!.notes?.includes(`[rec:${targetOcc.occurrenceKey}]`)),
    'Materialização de despesa fixa deve gerar Transaction com tag idempotente.',
  );

  const afterMaterializeState: DomainSnapshotInput = {
    ...syntheticState,
    transactions: [...syntheticState.transactions, materialized.transaction!],
    recurringRules: syntheticState.recurringRules!.map((r) =>
      r.id === materialized.updatedRule.id ? materialized.updatedRule : r,
    ),
  };

  const reprojected = projectRecurringOccurrencesForMonth(
    afterMaterializeState,
    '2026-02',
    '2026-02-10',
  );
  const afterMonthlyOcc = reprojected.occurrences.find(
    (o) => o.occurrenceKey === targetOcc.occurrenceKey,
  );
  assert(
    afterMonthlyOcc?.status === 'already_materialized' &&
      !reprojected.pendingOccurrences.some((o) => o.ruleId === 'rule_month_31') &&
      reprojected.pendingFixedExpensesCents === 60000, // apenas os 4x 15000 semanais
    'Lei #11: após materializar, ocorrência vira already_materialized e zera saldo pendente sem duplicar.',
  );
  results.push('Lei #11 (Idempotência estrita após materialização) validada');

  // 3. Detector Determinístico de Anomalias (> 20% média móvel dos últimos 3 ciclos)
  const avg = calculateHistoricalAverageCents([18000, 20000, 21000, 19000], 0);
  assert(avg === 20000, `Média móvel dos 3 últimos ciclos deve ser 20000, obtido ${avg}.`);

  const variableRule: RecurringRule = {
    ...testRules[0],
    id: 'rule_energy_var',
    title: 'Energia Elétrica',
    isVariableAmount: true,
    historicalAmountsCents: [18000, 20000, 21000, 19000],
  };

  const warnAnomaly = detectRecurringAnomaly(variableRule, 26000); // +30%
  const critAnomaly = detectRecurringAnomaly(variableRule, 32000); // +60%
  const normalCheck = detectRecurringAnomaly(variableRule, 22000); // +10%

  assert(
    warnAnomaly?.severity === 'warning' &&
      warnAnomaly.deviationPercent === 30 &&
      critAnomaly?.severity === 'critical' &&
      critAnomaly.deviationPercent === 60 &&
      normalCheck === undefined,
    'Detector de anomalias deve classificar +30% warning, +60% critical e +10% normal (undefined).',
  );
  results.push('Detector de anomalias (>20% warning / >=50% critical) validado');

  // 4. Materialização de Plantão Médico recorrente com retenção via taxShiftEngine
  const shiftOcc = febBiweekly[0];
  const shiftMat = buildMaterializedEntryFromOccurrence(
    shiftOcc,
    testRules[1],
    syntheticState,
  );
  assert(
    Boolean(shiftMat.medicalShift) &&
      shiftMat.medicalShift!.status === 'scheduled' &&
      shiftMat.medicalShift!.grossAmountCents === 200000 &&
      shiftMat.medicalShift!.taxReservedCents === 12000 && // 6% de 200.000
      shiftMat.medicalShift!.netReceivedCents === 188000 &&
      shiftMat.medicalShift!.recurringRuleId === 'rule_biweekly_shift',
    'Plantão médico recorrente deve materializar scheduled com retenção fiscal exata (Lei #6).',
  );
  results.push('Materialização de medical_shift com retenção taxShiftEngine validada');

  return {
    passed: true,
    results,
  };
}
