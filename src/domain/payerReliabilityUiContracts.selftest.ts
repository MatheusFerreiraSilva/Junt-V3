/**
 * Suíte #60 — Etapa V3-14:
 * Contratos de UI, Visualização, Estresse de Caixa, Formulários & Refino de Pagadores e Atrasos
 * (`payerReliabilityViewHelpers.ts`).
 *
 * Zero DOM / jsdom — 100% puro e determinístico em centavos inteiros.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { MedicalShift } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  buildCollectionDossierAndMessage,
  buildRiskAdjustedReceivablesForecast,
  computePayerReliabilityProfiles,
  resolveShiftReceivableState,
  simulatePayerDelayStress,
} from './payerReliabilityEngine';
import {
  buildDelayStressSummaryModel,
  buildForecastBandsChartModel,
  buildMedicalPayersBundle,
  buildPayerReliabilityCards,
  filterPayerReliabilityCards,
  formatCollectionDossierMetaSummary,
  formatCentsForInputPtBr,
  isStrictLocalIsoDate,
  mapShiftBucketLabelPtBr,
  parseBrlToCentsInput,
  parseCollectionMetaDraft,
  parsePartialPaymentDraft,
  PAYER_FILTER_OPTIONS,
  PAYER_RELIABILITY_REFINO_COPY,
} from './payerReliabilityViewHelpers';

const BANNED_REFINO_TOKENS = [
  'weightedreliabilityscore',
  'reliabilityscore',
  'ontimeratebps',
  'lateratebps',
  'expectedcashdatelocal',
  'mediandelaydays',
  'averagedelaydays',
  'maxdelaydays',
  'overduetotalcents',
  'pendingfuturetotalcents',
  'disputedtotalcents',
  'confidenceband',
  'payerreliability',
  'insufficient_history',
  'partial_overdue',
  'partial_on_time',
  'completed_pending',
  'pending_future',
  'isguaranteedcash',
  'safetospendimpactcents',
  'last-write-wins',
  'double-counting',
  'spendingtruth',
  'basis points',
  'bps',
  'protocolo x',
  'safetospend',
  'runtime invariant',
  'inadimplente',
  'violação',
  'estourado',
  'erro fatal',
  'punição',
  'd+0',
  'vpl',
] as const;

function isCleanNumber(n: number): boolean {
  return Number.isFinite(n) && !Object.is(n, -0);
}

export function runPayerReliabilityUiContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  const today = '2026-12-14';
  const medSeed = createSeedSnapshot('medical_shift', today);

  // Base sintética determinística cobrindo todos os buckets/tiers
  const customShifts: MedicalShift[] = [
    // Hospital Pontual: 3 pagos no prazo
    ...[1, 2, 3].map((n) => ({
      id: `sh_pontual_${n}`,
      householdId: 'hh_med',
      hospitalName: 'Hospital Santa Clara',
      date: `2026-10-0${n}`,
      monthKey: '2026-10',
      shiftType: 'day_12h' as const,
      durationHours: 12,
      grossAmountCents: 200000,
      expectedPaymentDate: `2026-11-0${n}`,
      actualPaymentDate: `2026-11-0${n}`,
      status: 'paid_reconciled' as const,
      doctorUid: 'u_doc',
      taxRateSnapshot: 0.1,
      taxReservedCents: 20000,
      deductionsOrGlosasCents: 0,
      netReceivedCents: 180000,
    })),
    // Hospital Atrasado: 3 vencidos/atrasados com parcial
    ...[1, 2].map((n) => ({
      id: `sh_atraso_${n}`,
      householdId: 'hh_med',
      hospitalName: 'Pronto Socorro Central',
      date: `2026-11-0${n}`,
      monthKey: '2026-11',
      shiftType: 'night_12h' as const,
      durationHours: 12,
      grossAmountCents: 250000,
      expectedPaymentDate: `2026-12-0${n}`,
      status: 'completed_pending' as const,
      doctorUid: 'u_doc',
      taxRateSnapshot: 0.1,
      taxReservedCents: 25000,
      deductionsOrGlosasCents: 0,
      partialPayments:
        n === 1
          ? [
              {
                id: 'pp_1',
                amountCents: 75000,
                receivedDateLocal: '2026-12-10',
                note: 'Primeira parcela',
              },
            ]
          : undefined,
      invoiceOrGuideRef: n === 1 ? 'NF-1042' : undefined,
    })),
    {
      id: 'sh_atraso_3',
      householdId: 'hh_med',
      hospitalName: 'Pronto Socorro Central',
      date: '2026-10-15',
      monthKey: '2026-10',
      shiftType: 'day_12h',
      durationHours: 12,
      grossAmountCents: 200000,
      expectedPaymentDate: '2026-11-10',
      actualPaymentDate: '2026-11-28',
      status: 'paid_reconciled',
      doctorUid: 'u_doc',
      taxRateSnapshot: 0.1,
      taxReservedCents: 20000,
      deductionsOrGlosasCents: 0,
      netReceivedCents: 180000,
    },
    // Hospital com amostra inicial (1 plantão futuro)
    {
      id: 'sh_novo_1',
      householdId: 'hh_med',
      hospitalName: 'Clínica Horizonte',
      date: '2026-12-12',
      monthKey: '2026-12',
      shiftType: 'outpatient_procedure',
      durationHours: 6,
      grossAmountCents: 120000,
      expectedPaymentDate: '2027-01-10',
      status: 'completed_pending',
      doctorUid: 'u_doc',
      taxRateSnapshot: 0.1,
      taxReservedCents: 12000,
      deductionsOrGlosasCents: 0,
    },
  ];

  // 1. Cards e filtros de pagadores
  const profiles = computePayerReliabilityProfiles(customShifts, today);
  const shiftStates = customShifts.map((s) => resolveShiftReceivableState(s, today));
  const cards = buildPayerReliabilityCards(profiles, shiftStates);

  check('Gera 3 cards ordenados colocando atraso primeiro', cards.length === 3 && cards[0].displayName === 'Pronto Socorro Central');
  check(
    'Card sem histórico suficiente exibe rótulo calmo e null score numérico',
    (() => {
      const novo = cards.find((c) => c.displayName === 'Clínica Horizonte');
      return Boolean(
        novo &&
          !novo.hasSufficientHistory &&
          novo.tierLabel === 'Sem histórico suficiente' &&
          novo.scoreNumber === null &&
          novo.canOpenCollectionDossier === true,
      );
    })(),
  );
  check(
    'Card totalmente quitado não abre botão de cobrança e mostra Alta',
    (() => {
      const pontual = cards.find((c) => c.displayName === 'Hospital Santa Clara');
      return Boolean(
        pontual &&
          pontual.hasSufficientHistory &&
          pontual.tierLabel === 'Alta' &&
          pontual.canOpenCollectionDossier === false &&
          pontual.onTimeRatePercent === 100,
      );
    })(),
  );

  check('Filtro overdue encontra apenas quem tem atraso', filterPayerReliabilityCards(cards, 'overdue').length === 1);
  check('Filtro insufficient encontra amostra inicial', filterPayerReliabilityCards(cards, 'insufficient').length === 1);
  check('Todos os números de cards são finitos sem -0', cards.every((c) => isCleanNumber(c.overdueOpenCents) && isCleanNumber(c.totalOpenCents) && isCleanNumber(c.averageDelayDays)));

  // 2. Modelo de previsão ajustada (Previsão ajustada)
  const forecast = buildRiskAdjustedReceivablesForecast(customShifts, profiles, today, 60);
  const forecastModel = buildForecastBandsChartModel(forecast);
  const emptyForecastModel = buildForecastBandsChartModel(
    buildRiskAdjustedReceivablesForecast([], [], today, 60),
  );

  check('Forecast não entra no livre para gastar (safeToSpendImpactCents === 0)', forecast.safeToSpendImpactCents === 0);
  check('Forecast bands chart gera barras válidas e soma correta', !forecastModel.isEmpty && forecastModel.items.length === 5 && forecastModel.totalOpenCents > 0);
  check('Forecast vazio retorna isEmpty true e R$ 0,00', emptyForecastModel.isEmpty && emptyForecastModel.totalOpenFormatted === 'R$\u00a00,00' || emptyForecastModel.totalOpenFormatted === 'R$ 0,00');

  // 3. Simulador de estresse (+15/+30/+60) com phrasing Solo vs Casal
  const stressLow = simulatePayerDelayStress({
    shifts: customShifts,
    todayLocal: today,
    extraDelayDays: 15,
    liquidCashCents: 2_500_000,
    currentMonthCommitmentsCents: 800_000,
    essentialMonthlyCostCents: 900_000,
    shieldBalanceCents: 6_000_000,
  });
  const stressHigh = simulatePayerDelayStress({
    shifts: customShifts,
    todayLocal: today,
    extraDelayDays: 60,
    liquidCashCents: 200_000,
    currentMonthCommitmentsCents: 800_000,
    essentialMonthlyCostCents: 900_000,
    shieldBalanceCents: 400_000,
  });

  const soloStressModel = buildDelayStressSummaryModel(stressLow, 6_000_000, true);
  const coupleStressModel = buildDelayStressSummaryModel(stressHigh, 400_000, false);

  check('Modo solo usa "seu escudo" em vez de "escudo da casa"', soloStressModel.shieldImpactText.toLowerCase().includes('seu escudo'));
  check('Modo casal estressado usa "escudo da casa" e tone coral', coupleStressModel.shieldImpactText.toLowerCase().includes('escudo da casa') && coupleStressModel.tone === 'coral' && coupleStressModel.unfundedAfterShieldCents > 0);

  // 4. Validador de recebimento parcial & BRL & data local
  check('parseBrlToCentsInput aceita 1.250,50 e 900.00 e rejeita 0/abc', parseBrlToCentsInput('1.250,50') === 125050 && parseBrlToCentsInput('900.00') === 90000 && parseBrlToCentsInput('0') === null && parseBrlToCentsInput('abc') === null);
  check('formatCentsForInputPtBr formata 150000 como 1500,00', formatCentsForInputPtBr(150000) === '1500,00');
  check('isStrictLocalIsoDate valida 2026-12-14 e rejeita 2026-02-30', isStrictLocalIsoDate('2026-12-14') && !isStrictLocalIsoDate('2026-02-30'));

  const validPartial = parsePartialPaymentDraft({
    amountText: '900,00',
    receivedDateLocal: '2026-12-14',
    remainingCents: 150_000,
    targetAccountId: 'acc_1',
    note: 'Parcela 2',
  });
  const overpayPartial = parsePartialPaymentDraft({
    amountText: '1.600,00',
    receivedDateLocal: '2026-12-14',
    remainingCents: 150_000,
  });
  const zeroRemainingPartial = parsePartialPaymentDraft({
    amountText: '100,00',
    receivedDateLocal: '2026-12-14',
    remainingCents: 0,
  });

  check('Draft parcial válido retorna amountCents exato', validPartial.ok === true && validPartial.amountCents === 90_000);
  check('Draft parcial bloqueia valor acima do saldo restante', overpayPartial.ok === false && Boolean(overpayPartial.error));
  check('Draft parcial bloqueia plantão já quitado', zeroRemainingPartial.ok === false && Boolean(zeroRemainingPartial.error));

  // 5. Validador de metadados de cobrança
  const validMeta = parseCollectionMetaDraft({
    invoiceOrGuideRef: '  NF-2026  ',
    disputeNote: '',
    promisedPaymentDateLocal: '2026-12-20',
  });
  const invalidMetaDate = parseCollectionMetaDraft({
    invoiceOrGuideRef: 'NF-1',
    disputeNote: 'Em revisão',
    promisedPaymentDateLocal: '2026-02-30',
  });
  check('Meta válido limpa string vazia para null e preserva guia/data', validMeta.ok === true && validMeta.patch?.invoiceOrGuideRef === 'NF-2026' && validMeta.patch?.disputeNote === null && validMeta.patch?.promisedPaymentDateLocal === '2026-12-20');
  check('Meta rejeita data prometida inexistente', invalidMetaDate.ok === false && Boolean(invalidMetaDate.error));

  // 6. Dossiê e labels de bucket
  const atrasadoProfile = profiles.find((p) => p.displayName === 'Pronto Socorro Central')!;
  const dossier = buildCollectionDossierAndMessage(
    atrasadoProfile,
    customShifts.filter((s) => s.hospitalName === 'Pronto Socorro Central'),
    today,
    'Dra. Marina',
  );
  const dossierSummary = formatCollectionDossierMetaSummary(dossier);
  check('Dossiê gera resumo e mensagem em pt-BR com guia NF-1042', dossier.totalShiftsCount === 2 && dossier.messagePtBr.includes('NF-1042') && dossierSummary.includes('plantões'));
  check('Mapeamento de buckets retorna apenas termos pt-BR amigáveis', mapShiftBucketLabelPtBr('overdue') === 'Em atraso' && mapShiftBucketLabelPtBr('disputed') === 'Em contestação' && mapShiftBucketLabelPtBr('partial') === 'Pagamento parcial');

  // 7. Contrato Protocolo Refino V3 & Isolamento Couple Standard
  const collectedText = [
    ...Object.values(PAYER_RELIABILITY_REFINO_COPY),
    ...PAYER_FILTER_OPTIONS.map((o) => o.label),
    ...cards.flatMap((c) => [c.tierLabel, c.confidenceLabel, c.scoreText, c.onTimeRateLabel, c.averageDelayLabel, c.medianDelayLabel, c.maxDelayLabel, c.statusSummaryText]),
    ...forecastModel.items.flatMap((i) => [i.label, i.statusLabel, i.detailText, i.targetFormatted]),
    soloStressModel.shieldImpactText,
    soloStressModel.headlineText,
    soloStressModel.recommendationText,
    coupleStressModel.shieldImpactText,
    coupleStressModel.headlineText,
    coupleStressModel.recommendationText,
    dossier.titlePtBr,
    dossier.messagePtBr,
    dossierSummary,
    overpayPartial.error ?? '',
    zeroRemainingPartial.error ?? '',
    invalidMetaDate.error ?? '',
  ]
    .join('\n')
    .toLowerCase();

  const hitBannedTokens = BANNED_REFINO_TOKENS.filter((tok) => collectedText.includes(tok));
  check(
    'Zero termos técnicos proibidos do Protocolo Refino nas saídas da UI de pagadores',
    hitBannedTokens.length === 0,
    hitBannedTokens.length > 0 ? `Encontrados: ${hitBannedTokens.join(', ')}` : undefined,
  );

  // Isolamento do cenário padrão (não-médico) + cenário médico real
  const stdSnap = selectFullAppSnapshot(createSeedSnapshot('couple_standard', today), {
    targetMonth: '2026-12',
    referenceDate: today,
    viewScope: 'couple',
  });
  const medSnap = selectFullAppSnapshot(medSeed, {
    targetMonth: '2026-12',
    referenceDate: today,
    viewScope: 'couple',
  });
  const bundle = buildMedicalPayersBundle(medSeed, medSnap, today, '2026-12');
  check(
    'Cenário couple_standard oculta módulo médico e cenário medical_shift gera bundle completo',
    stdSnap.visibilityFlags.showMedicalModule === false &&
      medSnap.visibilityFlags.showMedicalModule === true &&
      bundle.cards.length > 0 &&
      bundle.stressBase.liquidCashCents >= 0 &&
      bundle.forecast.safeToSpendImpactCents === 0,
  );

  return { passed, results };
}
