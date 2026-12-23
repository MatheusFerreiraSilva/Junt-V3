/**
 * Suíte #55 — UI Protocolo 19: Gasto Real, Gasto Programado & Guardado para Fatura (Etapa V3-09).
 *
 * Valida:
 * 1. `buildRoutineAverageDisplayModel` (6 meses, 1-2 meses, 3-5 meses, 0 meses, Fora da rotina, Solo/Casal, loading/error, zero NaN/-0);
 * 2. `buildPlannedExpenseRowModels` (previsto, confirmado com linkedTransactionId e sem vínculo, pulado com desfazimento, loading/empty/error);
 * 3. `buildInvoiceReserveDisplayModel` (3 modos, falta saldo em conta, excesso após estorno, identidade exata, sem dupla contagem);
 * 4. Contrato Refino V3 na cópia visível retornada pelos helpers.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { CreditCard, Household, InstallmentPurchase, Transaction } from '../types/finance';
import {
  buildInvoiceReserveSummary,
  buildPlannedExpenseMonthSummary,
  buildRealSpendingAndSixMonthAverage,
  upsertInvoiceReserve,
  upsertPlannedExpenseConfirmation,
} from './spendingTruthEngine';
import {
  buildInvoiceReserveDisplayModel,
  buildPlannedExpenseRowModels,
  buildRoutineAverageDisplayModel,
} from './spendingTruthViewHelpers';

const BANNED_REFINO_COPY = [
  'isoutlier',
  'outlierreason',
  'movingaverage',
  'plannedstatus',
  'variancecents',
  'invoicereserve',
  'uncoveredinvoicecents',
  'effectivereservedcents',
  'shortfallcents',
  'excessreservecents',
  'reservemode',
  'double-counting',
  'haircut',
  'occurrenceprojection',
  'spendingtruth',
  'release_payment',
  'equalização',
  'acerto de contas',
  'você deve',
] as const;

function isCleanNumber(n: number): boolean {
  return Number.isFinite(n) && !Object.is(n, -0);
}

function makeExpense(params: {
  id: string;
  monthKey: string;
  categoryId: string;
  amountCents: number;
  isOutlier?: boolean;
}): Transaction {
  return {
    id: params.id,
    householdId: 'hh_test',
    type: 'expense',
    description: `Despesa ${params.id}`,
    amountCents: params.amountCents,
    date: `${params.monthKey}-10`,
    monthKey: params.monthKey,
    categoryId: params.categoryId,
    paidByUid: 'partner_a',
    scope: 'couple',
    paymentMethod: 'pix',
    accountId: 'acc_a',
    isSettled: true,
    triageStatus: 'verified',
    createdAt: `${params.monthKey}-10T12:00:00Z`,
    ...(params.isOutlier ? { isOutlier: true, outlierReason: 'Viagem pontual' } : {}),
  };
}

export function runSpendingTruthUiContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, cond: boolean, detail?: string) => {
    if (cond) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  const seed = createSeedSnapshot('couple_standard');
  const household: Household = seed.household;
  const categoryNames = { cat_food: 'Alimentação', cat_home: 'Moradia' };

  // =========================================================================
  // 1. PILAR 1 · buildRoutineAverageDisplayModel (0m, 1-2m, 3-5m, 6m, outliers, Solo/Casal)
  // =========================================================================
  const report0m = buildRealSpendingAndSixMonthAverage({
    transactions: [],
    referenceMonthKey: '2026-12',
    scope: 'couple',
    household,
    categoryIds: ['cat_food', 'cat_home'],
    categoryNamesById: categoryNames,
  });
  const model0mEmpty = buildRoutineAverageDisplayModel({ report: report0m, isSolo: true });
  const model0mLoading = buildRoutineAverageDisplayModel({ report: report0m, isLoading: true });
  const model0mError = buildRoutineAverageDisplayModel({ report: report0m, errorMessage: 'Falha leve' });

  const txs2m: Transaction[] = [
    makeExpense({ id: 't1', monthKey: '2026-11', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 't2', monthKey: '2026-10', categoryId: 'cat_food', amountCents: 80_000 }),
    makeExpense({ id: 'tc', monthKey: '2026-12', categoryId: 'cat_food', amountCents: 50_000 }),
  ];
  const model2m = buildRoutineAverageDisplayModel({
    report: buildRealSpendingAndSixMonthAverage({
      transactions: txs2m,
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household,
      categoryIds: ['cat_food', 'cat_home'],
      categoryNamesById: categoryNames,
    }),
  });

  const txs4m: Transaction[] = [
    ...txs2m,
    makeExpense({ id: 't3', monthKey: '2026-09', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 't4', monthKey: '2026-08', categoryId: 'cat_food', amountCents: 120_000 }),
  ];
  const model4m = buildRoutineAverageDisplayModel({
    report: buildRealSpendingAndSixMonthAverage({
      transactions: txs4m,
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household,
      categoryIds: ['cat_food', 'cat_home'],
      categoryNamesById: categoryNames,
    }),
  });

  const txs6mWithOutliers: Transaction[] = [
    makeExpense({ id: 'm6', monthKey: '2026-06', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 'm7', monthKey: '2026-07', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 'm8', monthKey: '2026-08', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 'm9', monthKey: '2026-09', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 'm10', monthKey: '2026-10', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 'm11', monthKey: '2026-11', categoryId: 'cat_food', amountCents: 100_000 }),
    makeExpense({ id: 'm11_out', monthKey: '2026-11', categoryId: 'cat_food', amountCents: 400_000, isOutlier: true }),
    makeExpense({ id: 'm12_r', monthKey: '2026-12', categoryId: 'cat_food', amountCents: 90_000 }),
    makeExpense({ id: 'm12_o', monthKey: '2026-12', categoryId: 'cat_food', amountCents: 300_000, isOutlier: true }),
  ];
  const model6m = buildRoutineAverageDisplayModel({
    report: buildRealSpendingAndSixMonthAverage({
      transactions: txs6mWithOutliers,
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household,
      categoryIds: ['cat_food', 'cat_home'],
      categoryNamesById: categoryNames,
    }),
  });

  check(
    '1. Gasto real vs Média de 6 meses trata 0m, 2m, 4m, 6m, outliers e fallback "—"',
    model0mEmpty.state === 'empty' &&
      model0mEmpty.monthsUsed === 0 &&
      model0mEmpty.historyBadgeText === 'Sem histórico completo ainda' &&
      model0mEmpty.categoryAverageMap['cat_food']?.formattedAverage === '—' &&
      model0mEmpty.historyNoteText.includes('você') &&
      model0mLoading.state === 'loading' &&
      model0mError.state === 'error' &&
      model2m.state === 'ready' &&
      model2m.monthsUsed === 2 &&
      model2m.isPartialHistory &&
      model2m.routineAverageCents === 90_000 &&
      model4m.monthsUsed === 4 &&
      model4m.isPartialHistory &&
      model6m.monthsUsed === 6 &&
      !model6m.isPartialHistory &&
      model6m.routineAverageCents === 100_000 &&
      model6m.currentMonthRealCents === 390_000 &&
      model6m.currentMonthRoutineCents === 90_000 &&
      model6m.currentMonthOutliersCents === 300_000 &&
      Boolean(model6m.outliersInclusionNote) &&
      model6m.comparisonBarItems.length >= 1 &&
      isCleanNumber(model6m.deltaVsAverageCents) &&
      isCleanNumber(model0mEmpty.deltaVsAverageCents),
  );

  // =========================================================================
  // 2. PILAR 2 · buildPlannedExpenseRowModels (previsto, confirmado, pulado)
  // =========================================================================
  const rules = [
    {
      id: 'rule_luz',
      householdId: 'hh_test',
      kind: 'fixed_expense' as const,
      title: 'Energia',
      amountCents: 20_000,
      dayOfMonth: 10,
      frequency: 'monthly' as const,
      categoryId: 'cat_home',
      scope: 'couple' as const,
      paidByUid: 'partner_a',
      isVariableAmount: true,
      historicalAmountsCents: [20_000],
      active: true,
    },
    {
      id: 'rule_net',
      householdId: 'hh_test',
      kind: 'fixed_expense' as const,
      title: 'Internet',
      amountCents: 15_000,
      dayOfMonth: 12,
      frequency: 'monthly' as const,
      categoryId: 'cat_home',
      scope: 'couple' as const,
      paidByUid: 'partner_a',
      isVariableAmount: false,
      historicalAmountsCents: [15_000],
      active: true,
    },
    {
      id: 'rule_academia',
      householdId: 'hh_test',
      kind: 'fixed_expense' as const,
      title: 'Academia',
      amountCents: 12_000,
      dayOfMonth: 15,
      frequency: 'monthly' as const,
      categoryId: 'cat_food',
      scope: 'couple' as const,
      paidByUid: 'partner_a',
      isVariableAmount: false,
      historicalAmountsCents: [12_000],
      active: true,
    },
  ];
  let confirmations = upsertPlannedExpenseConfirmation(undefined, {
    ruleId: 'rule_luz',
    monthKey: '2026-12',
    status: 'confirmed',
    estimatedAmountCents: 20_000,
    confirmedAmountCents: 23_500,
    linkedTransactionId: null,
    confirmedAtDateLocal: '2026-12-10',
  });
  confirmations = upsertPlannedExpenseConfirmation(confirmations, {
    ruleId: 'rule_net',
    monthKey: '2026-12',
    status: 'skipped',
    estimatedAmountCents: 15_000,
  });

  const plannedSummary = buildPlannedExpenseMonthSummary({
    recurringRules: rules,
    fixedBills: [],
    transactions: [
      makeExpense({ id: 'tx_link', monthKey: '2026-12', categoryId: 'cat_food', amountCents: 12_000 }),
    ],
    confirmations,
    targetMonth: '2026-12',
    scope: 'couple',
    household,
  });
  const plannedDisplay = buildPlannedExpenseRowModels({
    summary: plannedSummary,
    categoryNamesById: categoryNames,
    isSolo: false,
  });
  const rowLuz = plannedDisplay.rows.find((r) => r.ruleId === 'rule_luz');
  const rowNet = plannedDisplay.rows.find((r) => r.ruleId === 'rule_net');
  const rowAcad = plannedDisplay.rows.find((r) => r.ruleId === 'rule_academia');

  const emptyPlannedDisplay = buildPlannedExpenseRowModels({
    summary: buildPlannedExpenseMonthSummary({
      recurringRules: [],
      fixedBills: [],
      transactions: [],
      targetMonth: '2026-12',
      scope: 'couple',
      household,
    }),
    isSolo: true,
  });

  check(
    '2. Gasto programado valida previsto, confirmado (diferença +R$ 35,00), sem vínculo e pulo',
    plannedDisplay.state === 'ready' &&
      plannedDisplay.confirmedCount === 1 &&
      plannedDisplay.skippedCount === 1 &&
      plannedDisplay.estimatedCount === 1 &&
      rowLuz?.status === 'confirmed' &&
      rowLuz.confirmedAmountCents === 23_500 &&
      rowLuz.deltaCents === 3_500 &&
      rowLuz.deltaDirection === 'higher' &&
      rowLuz.hasLinkedTransaction === false &&
      rowLuz.confirmedAtLabel === '10/12/2026' &&
      rowNet?.status === 'skipped' &&
      rowNet.effectiveAmountCents === 0 &&
      rowNet.skipButtonLabel === 'Desfazer pulo' &&
      rowAcad?.status === 'estimated' &&
      rowAcad.confirmButtonLabel === 'Confirmar valor real' &&
      emptyPlannedDisplay.state === 'empty' &&
      emptyPlannedDisplay.emptyDescription.includes('suas'),
  );

  // =========================================================================
  // 3. PILAR 3 · buildInvoiceReserveDisplayModel (3 modos, shortfall, excesso, identidade)
  // =========================================================================
  const card: CreditCard = {
    id: 'card_1',
    name: 'Cartão Família',
    ownerUid: 'joint',
    closingDay: 20,
    dueDay: 28,
    limitCents: 500_000,
    color: '#4B6BFB',
  };
  const spotTx: Transaction = {
    id: 'cc_spot',
    householdId: 'hh_test',
    type: 'expense',
    description: 'Supermercado Crédito',
    amountCents: 40_000,
    date: '2026-12-03',
    monthKey: '2026-12',
    categoryId: 'cat_food',
    paidByUid: 'partner_a',
    scope: 'couple',
    paymentMethod: 'credit',
    creditCardId: card.id,
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-12-03T12:00:00Z',
  };
  const inst: InstallmentPurchase = {
    id: 'inst_1',
    householdId: 'hh_test',
    description: 'TV Parcelada',
    categoryId: 'cat_home',
    creditCardId: card.id,
    totalAmountCents: 180_000,
    installmentAmountCents: 60_000,
    installmentCount: 3,
    firstInstallmentMonth: '2026-12',
    purchaseDate: '2026-12-05',
    paidByUid: 'partner_a',
    scope: 'couple',
    anticipatedCount: 0,
    anticipationDiscountCents: 0,
    isActive: true,
  };

  const summaryOff = buildInvoiceReserveSummary({
    creditCards: [card],
    transactions: [spotTx],
    installments: [inst],
    targetMonth: '2026-12',
    scope: 'couple',
    household,
  });
  const modelOff = buildInvoiceReserveDisplayModel({
    summary: summaryOff,
    selectedCardId: card.id,
    spotCreditCents: 40_000,
    availableCashCents: 300_000,
  });

  const summarySpot = buildInvoiceReserveSummary({
    creditCards: [card],
    transactions: [spotTx],
    installments: [inst],
    invoiceReserves: upsertInvoiceReserve(undefined, {
      creditCardId: card.id,
      monthKey: '2026-12',
      mode: 'partial',
      reservedAmountCents: 40_000,
      updatedAtDateLocal: '2026-12-20',
    }),
    targetMonth: '2026-12',
    scope: 'couple',
    household,
  });
  const modelSpotShortfall = buildInvoiceReserveDisplayModel({
    summary: summarySpot,
    selectedCardId: card.id,
    spotCreditCents: 40_000,
    availableCashCents: 25_000,
    isSolo: false,
  });

  const summaryExcess = buildInvoiceReserveSummary({
    creditCards: [card],
    transactions: [spotTx],
    installments: [inst],
    invoiceReserves: upsertInvoiceReserve(undefined, {
      creditCardId: card.id,
      monthKey: '2026-12',
      mode: 'full',
      reservedAmountCents: 130_000, // 30k excesso após estorno de 30k
      updatedAtDateLocal: '2026-12-20',
    }),
    targetMonth: '2026-12',
    scope: 'couple',
    household,
  });
  const modelExcess = buildInvoiceReserveDisplayModel({
    summary: summaryExcess,
    selectedCardId: card.id,
    spotCreditCents: 40_000,
    availableCashCents: 500_000,
  });

  const identityOk = [modelOff, modelSpotShortfall, modelExcess].every(
    (m) =>
      m.effectiveSavedCents + m.remainingToCoverCents === m.totalOpenInvoiceCents &&
      m.configuredSavedCents + m.remainingToCoverCents - m.excessToReleaseCents ===
        m.totalOpenInvoiceCents,
  );

  check(
    '3. Guardado para fatura valida 3 modos, falta saldo, excesso após estorno e identidade exata',
    modelOff.activeOption === 'off' &&
      modelOff.totalOpenInvoiceCents === 100_000 &&
      modelSpotShortfall.activeOption === 'spot_only' &&
      modelSpotShortfall.effectiveSavedCents === 40_000 &&
      modelSpotShortfall.remainingToCoverCents === 60_000 &&
      modelSpotShortfall.hasCashShortfall === true &&
      modelSpotShortfall.cashShortfallCents === 15_000 &&
      Boolean(modelSpotShortfall.shortfallWarningText) &&
      modelExcess.activeOption === 'full_invoice' &&
      modelExcess.hasExcessToRelease === true &&
      modelExcess.excessToReleaseCents === 30_000 &&
      Boolean(modelExcess.excessWarningText?.includes('Excesso para liberar')) &&
      identityOk,
  );

  // =========================================================================
  // 4. CONTRATO REFINO V3 NA CÓPIA VISÍVEL DOS HELPERS
  // =========================================================================
  const allCopyText = [
    model0mEmpty.historyBadgeText,
    model0mEmpty.historyNoteText,
    model6m.historyBadgeText,
    model6m.historyNoteText,
    model6m.deltaBadgeText,
    model6m.outliersInclusionNote ?? '',
    ...model6m.comparisonBarItems.map((i) => `${i.label} ${i.statusLabel} ${i.detailText}`),
    plannedDisplay.progressSummaryText,
    plannedDisplay.helperNote,
    emptyPlannedDisplay.emptyTitle,
    emptyPlannedDisplay.emptyDescription,
    ...plannedDisplay.rows.map(
      (r) => `${r.statusLabel} ${r.deltaHelperText} ${r.confirmButtonLabel} ${r.skipButtonLabel}`,
    ),
    modelSpotShortfall.statusHeadline,
    modelSpotShortfall.antiDoubleCountingNote,
    modelSpotShortfall.shortfallWarningText ?? '',
    modelExcess.excessWarningText ?? '',
    ...modelExcess.options.map((o) => `${o.label} ${o.description}`),
  ]
    .join('\n')
    .toLowerCase();

  const bannedHit = BANNED_REFINO_COPY.find((term) => allCopyText.includes(term));
  check(
    '4. Protocolo Refino V3: zero termos proibidos na cópia visível do Protocolo 19',
    bannedHit === undefined,
    bannedHit ? `Termo proibido detectado: "${bannedHit}"` : undefined,
  );

  return { passed, results };
}
