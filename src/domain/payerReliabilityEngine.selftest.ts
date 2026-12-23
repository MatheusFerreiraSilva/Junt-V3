import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  exportSnapshotAsJSON,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
} from '../services/storagePersistence';
import type { DomainSnapshotInput, MedicalShift, ShiftLifecycleStatus } from '../types/finance';
import {
  DEFAULT_MIN_HISTORY_COUNT,
  buildCollectionDossierAndMessage,
  buildRiskAdjustedReceivablesForecast,
  computePayerReliabilityProfiles,
  isValidLocalDate,
  normalizePayerKey,
  resolveShiftReceivableState,
  simulatePayerDelayStress,
} from './payerReliabilityEngine';
import { auditPayerReliabilityRule } from './runtimeInvariantAudit';
import { calculateSafeToSpend } from './safeToSpendEngine';
import { addLocalDays, diffLocalDays } from './upcomingAndAlertsEngine';

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function makeShift(overrides: Partial<MedicalShift> & { id: string }): MedicalShift {
  return {
    householdId: 'hh_test',
    hospitalName: 'Santa Casa',
    date: '2026-11-01',
    monthKey: '2026-11',
    shiftType: 'day_12h',
    durationHours: 12,
    grossAmountCents: 120_000,
    expectedPaymentDate: '2026-12-01',
    status: 'completed_pending',
    doctorUid: 'doc_a',
    taxRateSnapshot: 0.1,
    taxReservedCents: 12_000,
    deductionsOrGlosasCents: 0,
    ...overrides,
  };
}

const BANNED_REFINO_TOKENS = [
  'weightedReliabilityScore',
  'onTimeRateBps',
  'lateRateBps',
  'expectedCashDateLocal',
  'medianDelayDays',
  'averageDelayDays',
  'overdueTotalCents',
  'pendingTotalCents',
  'confidenceBand',
  'payerReliability',
  'disputed',
  'last-write-wins',
  'double-counting',
] as const;

export function runPayerReliabilityEngineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const assert = (condition: boolean, label: string, detail?: string) => {
    results.push(
      condition
        ? `PASS: ${label}`
        : `FAIL: ${label}${detail ? ` (${detail})` : ''}`,
    );
  };

  const todayLocal = '2026-12-22';

  // 1. Buckets de recebíveis, pagamentos parciais e tentativa de overpayment
  {
    const sPaidOnTime = makeShift({
      id: 's_ontime',
      status: 'paid_reconciled',
      expectedPaymentDate: '2026-12-10',
      actualPaymentDate: '2026-12-10',
      netReceivedCents: 108_000,
    });
    const sPaidLate = makeShift({
      id: 's_late',
      status: 'paid_reconciled',
      expectedPaymentDate: '2026-12-01',
      actualPaymentDate: '2026-12-11',
      netReceivedCents: 108_000,
    });
    const sOverdue = makeShift({
      id: 's_overdue',
      status: 'completed_pending',
      expectedPaymentDate: '2026-12-10',
    });
    const sPartial = makeShift({
      id: 's_partial',
      status: 'completed_pending',
      expectedPaymentDate: '2026-12-10',
      partialPayments: [
        { id: 'pp1', amountCents: 40_000, receivedDateLocal: '2026-12-12' },
        { id: 'pp2', amountCents: 18_000, receivedDateLocal: '2026-12-18' },
      ],
    });
    const sOverpay = makeShift({
      id: 's_overpay',
      status: 'completed_pending',
      expectedPaymentDate: '2026-12-10',
      partialPayments: [
        { id: 'pp_big', amountCents: 130_000, receivedDateLocal: '2026-12-15' },
      ],
    });
    const sDisputed = makeShift({
      id: 's_disputed',
      status: 'completed_pending',
      expectedPaymentDate: '2026-12-05',
      disputeNote: 'Glosa de código de procedimento',
    });
    const sFuture = makeShift({
      id: 's_future',
      status: 'scheduled',
      expectedPaymentDate: '2027-01-15',
    });
    const sCancelled = makeShift({
      id: 's_cancelled',
      status: 'cancelled' as unknown as ShiftLifecycleStatus,
      expectedPaymentDate: '2026-12-01',
    });

    const rOnTime = resolveShiftReceivableState(sPaidOnTime, todayLocal);
    const rLate = resolveShiftReceivableState(sPaidLate, todayLocal);
    const rOverdue = resolveShiftReceivableState(sOverdue, todayLocal);
    const rPartial = resolveShiftReceivableState(sPartial, todayLocal);
    const rOverpay = resolveShiftReceivableState(sOverpay, todayLocal);
    const rDisputed = resolveShiftReceivableState(sDisputed, todayLocal);
    const rFuture = resolveShiftReceivableState(sFuture, todayLocal);
    const rCancelled = resolveShiftReceivableState(sCancelled, todayLocal);

    assert(rOnTime.bucket === 'paid_on_time' && rOnTime.delayDays === 0, 'Bucket paid_on_time com atraso 0');
    assert(rLate.bucket === 'paid_late' && rLate.delayDays === 10, 'Bucket paid_late com 10 dias');
    assert(rOverdue.bucket === 'overdue' && rOverdue.daysOverdue === 12, 'Bucket overdue com 12 dias');
    assert(
      rPartial.bucket === 'partial' &&
        rPartial.receivedCents === 58_000 &&
        rPartial.remainingCents === 50_000 &&
        rPartial.receivedCents + rPartial.remainingCents === rPartial.netExpectedCents,
      'Bucket partial deduz parciais mantendo conservação exata',
    );
    assert(
      rOverpay.hasOverpaymentAttempt === true &&
        rOverpay.receivedCents === rOverpay.netExpectedCents &&
        rOverpay.remainingCents === 0,
      'Overpayment detectado e travado no líquido previsto',
    );
    assert(rDisputed.bucket === 'disputed' && rDisputed.isDisputed, 'Bucket disputed identificado');
    assert(rFuture.bucket === 'pending_future' && !rFuture.countsTowardPayerDelayStats, 'Bucket pending_future fora das estatísticas');
    assert(rCancelled.bucket === 'cancelled' && rCancelled.remainingCents === 0, 'Bucket cancelled com saldo zero');
  }

  // 2. Anti-viés estatístico (< 3 eventos encerrados/vencidos)
  {
    const shifts0: MedicalShift[] = [
      makeShift({ id: 'h0_1', hospitalName: 'Clínica Nova', status: 'scheduled', expectedPaymentDate: '2027-01-20' }),
      makeShift({ id: 'h0_2', hospitalName: 'Clínica Nova', status: 'cancelled' as unknown as ShiftLifecycleStatus, expectedPaymentDate: '2026-11-20' }),
    ];
    const shifts1: MedicalShift[] = [
      makeShift({ id: 'h1_1', hospitalName: 'Clínica Um', status: 'paid_reconciled', expectedPaymentDate: '2026-12-01', actualPaymentDate: '2026-12-01', netReceivedCents: 108_000 }),
    ];
    const shifts2: MedicalShift[] = [
      makeShift({ id: 'h2_1', hospitalName: 'Clínica Dois', status: 'paid_reconciled', expectedPaymentDate: '2026-12-01', actualPaymentDate: '2026-12-16', netReceivedCents: 108_000 }),
      makeShift({ id: 'h2_2', hospitalName: 'Clínica Dois', status: 'paid_reconciled', expectedPaymentDate: '2026-12-02', actualPaymentDate: '2026-12-20', netReceivedCents: 108_000 }),
      makeShift({ id: 'h2_3', hospitalName: 'Clínica Dois', status: 'scheduled', expectedPaymentDate: '2027-01-10' }),
      makeShift({ id: 'h2_4', hospitalName: 'Clínica Dois', status: 'cancelled' as unknown as ShiftLifecycleStatus, expectedPaymentDate: '2026-12-05' }),
    ];

    for (const [label, list, expectedCount] of [
      ['0 eventos', shifts0, 0],
      ['1 evento', shifts1, 1],
      ['2 eventos (+ futuro e cancelado)', shifts2, 2],
    ] as const) {
      const [profile] = computePayerReliabilityProfiles(list, todayLocal);
      assert(
        profile.settledOrDueCount === expectedCount &&
          profile.tier === 'insufficient_history' &&
          profile.confidenceBand === 'insufficient' &&
          profile.reliabilityScore === null &&
          profile.expectedLagDaysForForecast === 0,
        `Anti-viés respeitado para ${label} (< ${DEFAULT_MIN_HISTORY_COUNT})`,
      );
    }
  }

  // 3. Estatísticas determinísticas, normalização e pagamento adiantado
  {
    assert(
      normalizePayerKey('Santa Casa') === normalizePayerKey('  santa casa  ') &&
        normalizePayerKey('Santa Casa') === normalizePayerKey('Santa Cása'),
      'normalizePayerKey agrupa acentos, caixa e espaços extras',
    );

    const shifts: MedicalShift[] = [
      makeShift({ id: 'n1', hospitalName: 'Santa Casa', status: 'paid_reconciled', expectedPaymentDate: '2026-12-10', actualPaymentDate: '2026-12-05', netReceivedCents: 108_000 }), // adiantado -> atraso 0
      makeShift({ id: 'n2', hospitalName: '  santa casa  ', status: 'paid_reconciled', expectedPaymentDate: '2026-12-10', actualPaymentDate: '2026-12-10', netReceivedCents: 108_000 }), // 0
      makeShift({ id: 'n3', hospitalName: 'Santa Cása', status: 'paid_reconciled', expectedPaymentDate: '2026-12-10', actualPaymentDate: '2026-12-20', netReceivedCents: 108_000 }), // +10
      makeShift({ id: 'n4', hospitalName: 'SANTA CASA', status: 'paid_reconciled', expectedPaymentDate: '2026-12-01', actualPaymentDate: '2026-12-21', netReceivedCents: 108_000 }), // +20
    ];

    const profiles = computePayerReliabilityProfiles(shifts, todayLocal);
    assert(profiles.length === 1, 'Variações do nome do pagador consolidadas em 1 perfil');
    const p = profiles[0];
    assert(
      p.settledOrDueCount === 4 &&
        p.paidOnTimeCount === 2 &&
        p.paidLateCount === 2 &&
        p.onTimeRateBps === 5000 &&
        p.lateRateBps === 5000 &&
        p.onTimeRateBps + p.lateRateBps === 10_000,
      'Taxas bps exatas e pagamento adiantado não gera atraso negativo',
    );
    assert(
      p.averageDelayDays === 8 && p.medianDelayDays === 5 && p.maxDelayDays === 20,
      'Média (round(30/4)=8), mediana (5) e máximo (20) determinísticos',
    );
    assert(p.reliabilityScore !== null && p.reliabilityScore >= 0 && p.reliabilityScore <= 100, 'Score 0..100 calculado com >= 3 eventos');
  }

  // 4. Previsão ajustada por risco (isolada do Livre Hoje)
  {
    const shifts: MedicalShift[] = [
      // 3 pagos com atraso de 10 dias -> expectedLagDaysForForecast = 10
      makeShift({ id: 'fc_h1', hospitalName: 'Hosp A', status: 'paid_reconciled', expectedPaymentDate: '2026-11-10', actualPaymentDate: '2026-11-20', netReceivedCents: 108_000 }),
      makeShift({ id: 'fc_h2', hospitalName: 'Hosp A', status: 'paid_reconciled', expectedPaymentDate: '2026-11-12', actualPaymentDate: '2026-11-22', netReceivedCents: 108_000 }),
      makeShift({ id: 'fc_h3', hospitalName: 'Hosp A', status: 'paid_reconciled', expectedPaymentDate: '2026-11-15', actualPaymentDate: '2026-11-25', netReceivedCents: 108_000 }),
      // Futuro: 2026-12-25 + 10 = 2027-01-04 (13 dias -> 0_15)
      makeShift({ id: 'fc_o1', hospitalName: 'Hosp A', status: 'scheduled', expectedPaymentDate: '2026-12-25' }),
      // Atrasado COM promessa futura: 2027-01-12 (21 dias -> 16_30)
      makeShift({ id: 'fc_o2', hospitalName: 'Hosp A', status: 'completed_pending', expectedPaymentDate: '2026-12-01', promisedPaymentDateLocal: '2027-01-12' }),
      // Atrasado SEM promessa -> uncertain
      makeShift({ id: 'fc_o3', hospitalName: 'Hosp A', status: 'completed_pending', expectedPaymentDate: '2026-12-05' }),
      // Contestado -> uncertain
      makeShift({ id: 'fc_o4', hospitalName: 'Hosp A', status: 'completed_pending', expectedPaymentDate: '2027-01-10', disputeNote: 'Conferindo valor da guia' }),
      // Futuro distante -> over_60 (2027-02-20 + 10 = 2027-03-02, 70 dias)
      makeShift({ id: 'fc_o5', hospitalName: 'Hosp A', status: 'scheduled', expectedPaymentDate: '2027-02-20' }),
    ];
    const profiles = computePayerReliabilityProfiles(shifts, todayLocal);
    const forecast = buildRiskAdjustedReceivablesForecast(shifts, profiles, todayLocal, 60);

    const bucketSum = forecast.buckets.reduce((acc, b) => acc + b.amountCents, 0);
    const byId = Object.fromEntries(forecast.buckets.map((b) => [b.bucketId, b.amountCents]));
    assert(
      forecast.isGuaranteedCash === false && forecast.safeToSpendImpactCents === 0,
      'Previsão ajustada nunca é caixa garantido nem altera SafeToSpend',
    );
    assert(
      bucketSum === forecast.totalOpenReceivablesCents &&
        forecast.totalOpenReceivablesCents === 5 * 108_000,
      'Conservação exata entre soma dos buckets e total em aberto',
    );
    assert(
      byId['0_15'] === 108_000 &&
        byId['16_30'] === 108_000 &&
        byId['over_60'] === 108_000 &&
        byId.uncertain === 2 * 108_000,
      'Buckets 0_15, 16_30, over_60 e uncertain classificados corretamente',
    );
  }

  // 5. Teste de estresse (+15, +30, +60 dias) reutilizando pots/settings sem mutar saldo real
  {
    const seed = createSeedSnapshot('medical_shift');
    const originalPotBalances = seed.pots.map((p) => p.balanceCents);
    const stressShifts: MedicalShift[] = [
      makeShift({ id: 'st1', status: 'completed_pending', expectedPaymentDate: '2026-12-25', grossAmountCents: 300_000, taxReservedCents: 30_000 }),
    ];
    const s15 = simulatePayerDelayStress({
      shifts: stressShifts,
      todayLocal,
      extraDelayDays: 15,
      liquidCashCents: 200_000,
      currentMonthCommitmentsCents: 500_000,
      essentialMonthlyCostCents: 400_000,
      pots: seed.pots,
      settings: seed.household.settings,
      potMovements: seed.potMovements,
    });
    const s30 = simulatePayerDelayStress({
      shifts: stressShifts,
      todayLocal,
      extraDelayDays: 30,
      liquidCashCents: 200_000,
      currentMonthCommitmentsCents: 500_000,
      essentialMonthlyCostCents: 400_000,
      pots: seed.pots,
      settings: seed.household.settings,
      potMovements: seed.potMovements,
    });
    const s60 = simulatePayerDelayStress({
      shifts: stressShifts,
      todayLocal,
      extraDelayDays: 60,
      liquidCashCents: 200_000,
      currentMonthCommitmentsCents: 500_000,
      essentialMonthlyCostCents: 400_000,
      pots: seed.pots,
      settings: seed.household.settings,
      potMovements: seed.potMovements,
    });

    assert(
      s15.needsShieldDrawCents === 300_000 &&
        s30.needsShieldDrawCents === 300_000 &&
        s60.stressedCashGapCents > s30.stressedCashGapCents &&
        s60.stressedRunwayMonths <= s60.baselineRunwayMonths &&
        s60.severityPtBr === 'Risco de caixa',
      'Estresse +15/+30/+60 dias projeta impacto crescente no escudo',
    );
    assert(
      seed.pots.every((p, idx) => p.balanceCents === originalPotBalances[idx]),
      'Simulação de estresse não muta os potes reais',
    );
  }

  // 6. Dossiê e mensagem pronta de cobrança (Refino V3, sem IA/envio automático)
  {
    const overdue = [
      makeShift({
        id: 'col1',
        hospitalName: 'Hospital Central',
        date: '2026-11-10',
        expectedPaymentDate: '2026-12-05',
        invoiceOrGuideRef: 'NF-2026-445',
        partialPayments: [
          { id: 'cp1', amountCents: 30_000, receivedDateLocal: '2026-12-10' },
        ],
      }),
    ];
    const dossier = buildCollectionDossierAndMessage(
      { payerKey: 'hospital central', displayName: 'Hospital Central' },
      overdue,
      todayLocal,
      'Dra. Ana',
    );
    const hasBannedToken = BANNED_REFINO_TOKENS.some((tok) =>
      dossier.messagePtBr.includes(tok),
    );
    assert(
      dossier.totalShiftsCount === 1 &&
        dossier.totalPartialReceivedCents === 30_000 &&
        dossier.totalRemainingDueCents === 78_000 &&
        dossier.messagePtBr.includes('NF-2026-445') &&
        dossier.messagePtBr.includes('pagamento parcial') &&
        dossier.messagePtBr.includes('17 dias em atraso') &&
        dossier.messagePtBr.includes('Dra. Ana') &&
        !hasBannedToken,
      'Dossiê pt-BR inclui NF, parcial, atraso e respeita dicionário Refino V3',
    );
  }

  // 7. Regra V3-08 (auditPayerReliabilityRule) em todos os 4 seeds + violações sintéticas
  {
    const scenarios = [
      'medical_shift',
      'couple_standard',
      'college_mode',
      'clean_slate',
    ] as const;
    for (const key of scenarios) {
      const state = createSeedSnapshot(key);
      const profiles = computePayerReliabilityProfiles(state.medicalShifts, todayLocal);
      const forecast = buildRiskAdjustedReceivablesForecast(
        state.medicalShifts,
        profiles,
        todayLocal,
      );
      const audit = auditPayerReliabilityRule(state, todayLocal, { profiles, forecast });
      assert(audit.passed, `Regra V3-08 aprovada no seed ${key}`, audit.issues.join(' | '));
    }

    const baseState = createSeedSnapshot('medical_shift');
    const badState: DomainSnapshotInput = {
      ...baseState,
      medicalShifts: [
        makeShift({
          id: 'bad_overpay',
          expectedPaymentDate: '2026-12-01',
          partialPayments: [
            { id: 'bad_pp', amountCents: 200_000, receivedDateLocal: '2026-13-40' },
          ],
        }),
        makeShift({
          id: 'bad_date',
          date: '2026-02-30',
          expectedPaymentDate: '2026-12-10',
        }),
      ],
    };
    const badOverpayState: DomainSnapshotInput = {
      ...baseState,
      medicalShifts: [
        makeShift({
          id: 'bad_ov2',
          expectedPaymentDate: '2026-12-01',
          partialPayments: [
            { id: 'bad_pp2', amountCents: 200_000, receivedDateLocal: '2026-12-10' },
          ],
        }),
      ],
    };
    const profilesBad = [
      {
        ...computePayerReliabilityProfiles(
          [makeShift({ id: 'one_shift', status: 'paid_reconciled', expectedPaymentDate: '2026-12-01', actualPaymentDate: '2026-12-01', netReceivedCents: 108_000 })],
          todayLocal,
        )[0],
        tier: 'high' as const,
        reliabilityScore: 95,
        onTimeRateBps: 7000,
        lateRateBps: 4000,
      },
    ];
    const forecastBad = {
      ...buildRiskAdjustedReceivablesForecast([], [], todayLocal),
      safeToSpendImpactCents: 100 as unknown as 0,
      totalOpenReceivablesCents: 500,
    };

    const aBadDate = auditPayerReliabilityRule(badState, todayLocal);
    const aBadOverpay = auditPayerReliabilityRule(badOverpayState, todayLocal);
    const aBadProfile = auditPayerReliabilityRule(baseState, todayLocal, { profiles: profilesBad });
    const aBadForecast = auditPayerReliabilityRule(baseState, todayLocal, { forecast: forecastBad });

    assert(!aBadDate.passed, 'Regra V3-08 captura datas locais inválidas');
    assert(!aBadOverpay.passed, 'Regra V3-08 captura overpayment');
    assert(!aBadProfile.passed, 'Regra V3-08 captura violação anti-viés e soma bps != 10000');
    assert(!aBadForecast.passed, 'Regra V3-08 captura safeToSpendImpactCents != 0 e conservação da previsão');
  }

  // 8. Calendário civil local (zero desvio UTC, ano bissexto e virada de ano)
  {
    assert(addLocalDays('2027-02-28', 1) === '2027-03-01', '2027-02-28 + 1d = 2027-03-01');
    assert(addLocalDays('2028-02-28', 1) === '2028-02-29', 'Ano bissexto: 2028-02-28 + 1d = 2028-02-29');
    assert(diffLocalDays('2026-12-31', '2027-01-01') === 1, 'Virada de ano: 2026-12-31 -> 2027-01-01 = 1d');
    assert(!isValidLocalDate('2026-02-29') && !isValidLocalDate('2026-13-01') && !isValidLocalDate('invalida'), 'Datas inválidas rejeitadas com segurança');
  }

  // 9. Imutabilidade (Object.freeze profundo), migração legada e round-trip JSON
  {
    const frozenSeed = deepFreeze(createSeedSnapshot('medical_shift'));
    const profiles = computePayerReliabilityProfiles(frozenSeed.medicalShifts, todayLocal);
    const forecast = buildRiskAdjustedReceivablesForecast(
      frozenSeed.medicalShifts,
      profiles,
      todayLocal,
    );
    const migrated = migrateSnapshotToV2(frozenSeed);
    assert(
      Array.isArray(profiles) &&
        forecast.totalOpenReceivablesCents >= 0 &&
        migrated.medicalShifts.length === frozenSeed.medicalShifts.length,
      'Engine e migrateSnapshotToV2 preservam imutabilidade sob Object.freeze profundo',
    );

    const legacySnap = createSeedSnapshot('medical_shift');
    const shiftWithV313 = makeShift({
      id: 'rt_v313',
      hospitalName: 'Clínica Vida',
      partialPayments: [
        { id: 'rt_pp1', amountCents: 25_000, receivedDateLocal: '2026-12-12', note: 'Pix parte 1' },
      ],
      invoiceOrGuideRef: 'GUIA-991',
      disputeNote: 'Aguardando confirmação de anexo',
      promisedPaymentDateLocal: '2027-01-08',
    });
    const legacyWithNew: DomainSnapshotInput = {
      ...legacySnap,
      medicalShifts: [...legacySnap.medicalShifts, shiftWithV313],
    };
    const exported = exportSnapshotAsJSON(legacyWithNew);
    const restored = parseImportedSnapshotJSON(exported);
    const roundTripped = restored.medicalShifts.find((s) => s.id === 'rt_v313');
    assert(
      roundTripped !== undefined &&
        roundTripped.partialPayments?.length === 1 &&
        roundTripped.partialPayments[0].amountCents === 25_000 &&
        roundTripped.invoiceOrGuideRef === 'GUIA-991' &&
        roundTripped.disputeNote === 'Aguardando confirmação de anexo' &&
        roundTripped.promisedPaymentDateLocal === '2027-01-08',
      'Round-trip export/import preserva campos opcionais V3-13 sem perda',
    );
  }

  // 10. Regressão SafeToSpend: plantões em aberto/atrasados/parciais/contestados não inflam Livre Hoje
  {
    const base = createSeedSnapshot('medical_shift');
    const extraOpenShifts: MedicalShift[] = [
      makeShift({ id: 'reg_1', status: 'scheduled', monthKey: '2026-12', date: '2026-12-20', expectedPaymentDate: '2027-01-20', grossAmountCents: 500_000, taxReservedCents: 50_000 }),
      makeShift({ id: 'reg_2', status: 'completed_pending', monthKey: '2026-12', date: '2026-12-02', expectedPaymentDate: '2026-12-10', grossAmountCents: 400_000, taxReservedCents: 40_000 }),
      makeShift({
        id: 'reg_3',
        status: 'completed_pending',
        monthKey: '2026-12',
        date: '2026-12-03',
        expectedPaymentDate: '2026-12-12',
        grossAmountCents: 300_000,
        taxReservedCents: 30_000,
        partialPayments: [{ id: 'reg_pp', amountCents: 100_000, receivedDateLocal: '2026-12-15' }],
      }),
      makeShift({
        id: 'reg_4',
        status: 'completed_pending',
        monthKey: '2026-12',
        date: '2026-12-04',
        expectedPaymentDate: '2026-12-11',
        grossAmountCents: 200_000,
        taxReservedCents: 20_000,
        disputeNote: 'Contestação em aberto',
      }),
    ];

    const baselineSafe = calculateSafeToSpend({
      household: base.household,
      accounts: base.accounts,
      transactions: base.transactions,
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: base.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: todayLocal,
      scope: 'couple',
    });
    const withOpenSafe = calculateSafeToSpend({
      household: base.household,
      accounts: base.accounts,
      transactions: base.transactions,
      installments: base.installments,
      fixedBills: base.fixedBills,
      medicalShifts: [...base.medicalShifts, ...extraOpenShifts],
      targetMonth: '2026-12',
      referenceDate: todayLocal,
      scope: 'couple',
    });

    assert(
      withOpenSafe.safeToSpendCents === baselineSafe.safeToSpendCents,
      'Plantões em aberto, atrasados, parciais e contestados têm impacto 0 no Livre Hoje',
      `${withOpenSafe.safeToSpendCents} vs ${baselineSafe.safeToSpendCents}`,
    );
  }

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
