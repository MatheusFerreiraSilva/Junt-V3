/**
 * Suíte #54 — Motor dos 3 Pilares da Verdade Financeira (Etapa V3-08 · Protocolo 19):
 * 1) Gasto real, "Fora da rotina" e Média de 6 meses (janelas fechadas, histórico curto honesto)
 * 2) Gasto programado (Valor previsto vs. Valor confirmado vs. Pulou este mês)
 * 3) Guardado para fatura (cobertura sem dupla contagem com o Livre Hoje)
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { FixedBill, RecurringRule, Transaction } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import { buildFamilyFinancialSnapshot } from './familyFinancialSnapshot';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import { auditSpendingTruthRule } from './runtimeInvariantAudit';
import {
  applyTransactionOutlierFlag,
  buildClosedSixMonthWindow,
  buildInvoiceReserveKey,
  buildInvoiceReserveSummary,
  buildPlannedExpenseKey,
  buildPlannedExpenseMonthSummary,
  buildRealSpendingAndSixMonthAverage,
  isEligibleRealExpenseTransaction,
  skipPlannedExpenseForMonth,
  SPENDING_TRUTH_COPY,
  upsertInvoiceReserve,
  upsertPlannedExpenseConfirmation,
} from './spendingTruthEngine';

function isNonNegZero(n: number | null): boolean {
  return n === null || !Object.is(n, -0);
}

function makeExpenseTx(overrides: Partial<Transaction> & { id: string; monthKey: string; amountCents: number }): Transaction {
  return {
    householdId: 'hh_test',
    type: 'expense',
    description: overrides.description ?? 'Despesa teste',
    date: overrides.date ?? `${overrides.monthKey}-10`,
    categoryId: overrides.categoryId ?? 'cat_food',
    paymentMethod: overrides.paymentMethod ?? 'pix',
    accountId: overrides.accountId ?? 'acc_1',
    paidByUid: overrides.paidByUid ?? 'u_a',
    scope: overrides.scope ?? 'couple',
    isSettled: overrides.isSettled ?? true,
    triageStatus: overrides.triageStatus ?? 'verified',
    createdAt: overrides.createdAt ?? `${overrides.monthKey}-10T12:00:00Z`,
    ...overrides,
  };
}

export function runSpendingTruthEngineSelfTests(): {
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

  // =========================================================================
  // PILAR 1 · GASTO REAL, "FORA DA ROTINA" & MÉDIA DE 6 MESES
  // =========================================================================
  {
    const win = buildClosedSixMonthWindow('2026-12');
    check(
      '1. Janela de 6 meses exclui o mês atual e pega os 6 meses fechados anteriores',
      win.length === 6 &&
        win[0] === '2026-06' &&
        win[5] === '2026-11' &&
        !win.includes('2026-12'),
      `win=${JSON.stringify(win)}`,
    );

    const winYearBoundary = buildClosedSixMonthWindow('2026-02');
    check(
      '2. Janela de 6 meses cruza virada de ano corretamente',
      winYearBoundary[0] === '2025-08' &&
        winYearBoundary[5] === '2026-01' &&
        !winYearBoundary.includes('2026-02'),
      `win=${JSON.stringify(winYearBoundary)}`,
    );
  }

  {
    const seed = createSeedSnapshot('couple_standard');
    const baseTx = makeExpenseTx({
      id: 'tx_routine',
      monthKey: '2026-12',
      amountCents: 100_000,
      description: 'Cirurgia pet',
    });
    const flagged = applyTransactionOutlierFlag(baseTx, true, '  Despesa médica única  ');
    const unflagged = applyTransactionOutlierFlag(flagged, false, 'qualquer');

    check(
      '3. applyTransactionOutlierFlag é imutável e preserva valor, data, conta e liquidação',
      !baseTx.isOutlier &&
        flagged.isOutlier === true &&
        flagged.outlierReason === 'Despesa médica única' &&
        flagged.amountCents === baseTx.amountCents &&
        flagged.date === baseTx.date &&
        flagged.accountId === baseTx.accountId &&
        flagged.isSettled === baseTx.isSettled &&
        unflagged.isOutlier === false &&
        unflagged.outlierReason === undefined,
    );

    const excludedTypes: Transaction['type'][] = [
      'income',
      'internal_transfer',
      'pot_movement',
      'invoice_payment',
      'vault_reserve',
    ];
    const allExcluded = excludedTypes.every(
      (type) => !isEligibleRealExpenseTransaction(makeExpenseTx({ id: `t_${type}`, type, monthKey: '2026-11', amountCents: 50_000 })),
    );
    check(
      '4. Média exclui receitas, transferências, potes, pagamento de fatura e cofre',
      allExcluded &&
        !isEligibleRealExpenseTransaction(makeExpenseTx({ id: 't_zero', monthKey: '2026-11', amountCents: 0 })),
    );

    // 6 meses fechados + outlier na janela + outlier no mês atual + splitPayments + tipos proibidos
    const sixMonthTxs: Transaction[] = [
      makeExpenseTx({ id: 'm6', monthKey: '2026-06', amountCents: 100_000 }),
      makeExpenseTx({ id: 'm5', monthKey: '2026-07', amountCents: 100_000 }),
      makeExpenseTx({ id: 'm4', monthKey: '2026-08', amountCents: 100_000 }),
      makeExpenseTx({ id: 'm3', monthKey: '2026-09', amountCents: 100_000 }),
      makeExpenseTx({ id: 'm2', monthKey: '2026-10', amountCents: 100_000 }),
      makeExpenseTx({ id: 'm1', monthKey: '2026-11', amountCents: 100_000 }),
      // Outlier dentro da janela — deve sair da média de rotina, mas entrar no total com outliers
      makeExpenseTx({
        id: 'm1_outlier',
        monthKey: '2026-11',
        amountCents: 600_000,
        isOutlier: true,
        outlierReason: 'Conserto inesperado do carro',
      }),
      // Não-despesas que jamais podem inflar a média
      makeExpenseTx({ id: 'inc', type: 'income', monthKey: '2026-11', amountCents: 900_000 }),
      makeExpenseTx({ id: 'trf', type: 'internal_transfer', monthKey: '2026-11', amountCents: 400_000 }),
      makeExpenseTx({ id: 'inv', type: 'invoice_payment', monthKey: '2026-11', amountCents: 250_000 }),
      makeExpenseTx({ id: 'pot', type: 'pot_movement', monthKey: '2026-11', amountCents: 300_000 }),
      // Mês atual: rotina com splitPayments (conta 1x = 120_000) + outlier (80_000)
      makeExpenseTx({
        id: 'cur_split',
        monthKey: '2026-12',
        amountCents: 120_000,
        categoryId: 'cat_food',
        splitPayments: [
          { accountId: 'acc_1', amountCents: 70_000 },
          { accountId: 'acc_2', amountCents: 50_000 },
        ],
      }),
      makeExpenseTx({
        id: 'cur_outlier',
        monthKey: '2026-12',
        amountCents: 80_000,
        categoryId: 'cat_food',
        isOutlier: true,
        outlierReason: 'Viagem pontual',
      }),
    ];

    const report = buildRealSpendingAndSixMonthAverage({
      transactions: sixMonthTxs,
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household: seed.household,
      categoryIds: ['cat_food'],
      categoryNamesById: { cat_food: 'Alimentação' },
    });

    check(
      '5. Outlier sai da média de rotina mas permanece integralmente no Gasto real do mês',
      report.monthsUsed === 6 &&
        report.consolidated.confidence === 'high' &&
        !report.consolidated.isPartialHistory &&
        report.consolidated.routineAverageCents === 100_000 &&
        report.consolidated.totalAverageIncludingOutliersCents === 200_000 &&
        report.consolidated.excludedOutliersCount === 1 &&
        report.consolidated.excludedOutliersCents === 600_000 &&
        report.consolidated.currentMonthRealCents === 200_000 &&
        report.consolidated.currentMonthRoutineCents === 120_000 &&
        report.consolidated.currentMonthOutliersCents === 80_000 &&
        report.consolidated.deltaVsAverageCents === 20_000 &&
        report.consolidated.deltaRealVsAverageCents === 100_000 &&
        report.consolidated.deltaVsAveragePctBps === 2_000,
      JSON.stringify(report.consolidated),
    );
  }

  // Histórico curto honesto (0, 1 e 2 meses) + divisão por zero segura
  {
    const seed = createSeedSnapshot('clean_slate');
    const emptyReport = buildRealSpendingAndSixMonthAverage({
      transactions: [],
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household: seed.household,
    });
    const oneMonthReport = buildRealSpendingAndSixMonthAverage({
      transactions: [makeExpenseTx({ id: 'o1', monthKey: '2026-11', amountCents: 180_000 })],
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household: seed.household,
    });
    const twoMonthReport = buildRealSpendingAndSixMonthAverage({
      transactions: [
        makeExpenseTx({ id: 't1', monthKey: '2026-10', amountCents: 100_000 }),
        makeExpenseTx({ id: 't2', monthKey: '2026-11', amountCents: 200_000 }),
      ],
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household: seed.household,
    });

    check(
      '6. Histórico curto (0/1/2 meses) divide pelos meses reais, nunca por 6, sem NaN/-0',
      emptyReport.monthsUsed === 0 &&
        emptyReport.consolidated.confidence === 'none' &&
        emptyReport.consolidated.deltaVsAveragePctBps === null &&
        emptyReport.consolidated.helperNotePtBr.includes('Sem histórico completo ainda') &&
        oneMonthReport.monthsUsed === 1 &&
        oneMonthReport.consolidated.routineAverageCents === 180_000 &&
        oneMonthReport.consolidated.confidence === 'low' &&
        oneMonthReport.consolidated.isPartialHistory &&
        oneMonthReport.consolidated.helperNotePtBr.includes('1 mês') &&
        twoMonthReport.monthsUsed === 2 &&
        twoMonthReport.consolidated.routineAverageCents === 150_000 &&
        twoMonthReport.consolidated.helperNotePtBr.includes('2 meses') &&
        isNonNegZero(emptyReport.consolidated.deltaVsAverageCents) &&
        isNonNegZero(emptyReport.consolidated.routineAverageCents),
    );
  }

  // =========================================================================
  // PILAR 2 · GASTO PROGRAMADO (PREVISTO VS. CONFIRMADO VS. PULOU ESTE MÊS)
  // =========================================================================
  {
    const seed = createSeedSnapshot('couple_standard');
    const ruleEnergia: RecurringRule = {
      id: 'rec_energia',
      householdId: seed.household.id,
      title: 'Energia elétrica',
      kind: 'fixed_expense',
      frequency: 'monthly',
      amountCents: 25_000,
      dayOfMonth: 15,
      categoryId: 'cat_moradia',
      scope: 'couple',
      paidByUid: 'u_a',
      isVariableAmount: true,
      historicalAmountsCents: [24_000, 25_000, 26_000],
      active: true,
    };
    const ruleInternet: RecurringRule = {
      id: 'rec_internet',
      householdId: seed.household.id,
      title: 'Internet fibra',
      kind: 'fixed_expense',
      frequency: 'monthly',
      amountCents: 12_000,
      dayOfMonth: 10,
      categoryId: 'cat_moradia',
      scope: 'couple',
      paidByUid: 'u_a',
      isVariableAmount: false,
      historicalAmountsCents: [12_000, 12_000],
      active: true,
    };
    const billExtra: FixedBill = {
      id: 'bill_agua',
      householdId: seed.household.id,
      title: 'Água',
      amountCents: 9_000,
      dueDay: 20,
      categoryId: 'cat_moradia',
      statusByMonth: {},
      scope: 'couple',
      isRecurring: true,
    };
    // Duplicada pelo título com `ruleInternet` — não pode contar 2x
    const billInternetDup: FixedBill = {
      id: 'bill_internet_dup',
      householdId: seed.household.id,
      title: 'internet fibra ',
      amountCents: 12_000,
      dueDay: 10,
      categoryId: 'cat_moradia',
      statusByMonth: {},
      scope: 'couple',
      isRecurring: true,
    };

    let confirmations = upsertPlannedExpenseConfirmation(undefined, {
      ruleId: 'rec_energia',
      monthKey: '2026-12',
      status: 'confirmed',
      estimatedAmountCents: 25_000,
      confirmedAmountCents: 29_000,
      confirmedAtDateLocal: '2026-12-15',
      note: 'Ar condicionado ligado',
    });
    // Reaplicar a mesma chave deve ser idempotente (1 único registro)
    confirmations = upsertPlannedExpenseConfirmation(confirmations, {
      ruleId: 'rec_energia',
      monthKey: '2026-12',
      status: 'confirmed',
      estimatedAmountCents: 25_000,
      confirmedAmountCents: 28_000,
      confirmedAtDateLocal: '2026-12-15',
    });
    confirmations = skipPlannedExpenseForMonth(confirmations, {
      ruleId: 'bill_agua',
      monthKey: '2026-12',
      estimatedAmountCents: 9_000,
      note: 'Isenção este mês',
    });

    const summary = buildPlannedExpenseMonthSummary({
      recurringRules: [ruleEnergia, ruleInternet],
      fixedBills: [billExtra, billInternetDup],
      transactions: [],
      confirmations,
      targetMonth: '2026-12',
      scope: 'couple',
      household: seed.household,
    });

    const energiaItem = summary.items.find((i) => i.ruleId === 'rec_energia');
    const internetItem = summary.items.find((i) => i.ruleId === 'rec_internet');
    const aguaItem = summary.items.find((i) => i.ruleId === 'bill_agua');

    check(
      '7. Gasto programado consolida previsto/confirmado/pulado sem duplicar contas fixas',
      Object.keys(confirmations).length === 2 &&
        summary.items.length === 3 &&
        summary.confirmedCount === 1 &&
        summary.estimatedCount === 1 &&
        summary.skippedCount === 1 &&
        energiaItem?.key === buildPlannedExpenseKey('rec_energia', '2026-12') &&
        energiaItem?.confirmedAmountCents === 28_000 &&
        energiaItem?.deltaFromEstimatedCents === 3_000 &&
        energiaItem?.deltaFromEstimatedPctBps === 1_200 &&
        internetItem?.status === 'estimated' &&
        internetItem?.effectiveAmountCents === 12_000 &&
        aguaItem?.status === 'skipped' &&
        aguaItem?.effectiveAmountCents === 0 &&
        aguaItem?.statusLabelPtBr === 'Pulou este mês' &&
        summary.totalEstimatedCents === 37_000 &&
        summary.allEstimatedIncludingSkippedCents === 46_000 &&
        summary.totalConfirmedCents === 28_000 &&
        summary.pendingEstimatedCents === 12_000 &&
        summary.totalEffectivePlannedCents === 40_000 &&
        summary.totalDeltaFromEstimatedCents === 3_000,
      JSON.stringify(summary),
    );
  }

  // =========================================================================
  // PILAR 3 · GUARDADO PARA FATURA (ZERO DUPLA CONTAGEM)
  // =========================================================================
  {
    const seed = createSeedSnapshot('couple_standard');
    const card = seed.creditCards[0];
    const vaultAccount = {
      ...seed.accounts[0],
      id: 'acc_vault_test',
      name: 'Cofre Fatura',
      isVaultAccount: true,
    };
    const accountsWithVault = [...seed.accounts, vaultAccount];

    const unconfigured = buildInvoiceReserveSummary({
      creditCards: seed.creditCards,
      accounts: accountsWithVault,
      transactions: seed.transactions,
      installments: seed.installments,
      targetMonth: '2026-12',
      scope: 'couple',
      household: seed.household,
    });

    const partialTarget = Math.min(unconfigured.totalInvoiceCents, 50_000);
    const partialMap = upsertInvoiceReserve(undefined, {
      creditCardId: card.id,
      monthKey: '2026-12',
      mode: 'partial',
      reservedAmountCents: partialTarget,
      linkedAccountId: vaultAccount.id,
      updatedAtDateLocal: '2026-12-20',
    });
    const partialSummary = buildInvoiceReserveSummary({
      creditCards: seed.creditCards,
      accounts: accountsWithVault,
      transactions: seed.transactions,
      installments: seed.installments,
      invoiceReserves: partialMap,
      targetMonth: '2026-12',
      scope: 'couple',
      household: seed.household,
    });

    // Excesso acima da fatura total é limitado em effectiveReservedCents e exposto em excessReservedCents
    const excessMap = upsertInvoiceReserve(undefined, {
      creditCardId: 'all',
      monthKey: '2026-12',
      mode: 'full',
      reservedAmountCents: unconfigured.totalInvoiceCents + 25_000,
      updatedAtDateLocal: '2026-12-20',
    });
    const excessSummary = buildInvoiceReserveSummary({
      creditCards: seed.creditCards,
      accounts: accountsWithVault,
      transactions: seed.transactions,
      installments: seed.installments,
      invoiceReserves: excessMap,
      targetMonth: '2026-12',
      scope: 'couple',
      household: seed.household,
    });

    const offMap = upsertInvoiceReserve(partialMap, {
      creditCardId: card.id,
      monthKey: '2026-12',
      mode: 'off',
      reservedAmountCents: 99_999,
      updatedAtDateLocal: '2026-12-21',
    });

    check(
      '8. Guardado para fatura conserva effective + remaining === total e bloqueia dupla contagem',
      unconfigured.effectiveReservedCents === 0 &&
        unconfigured.safeToSpendExtraDeductionCents === 0 &&
        unconfigured.isDoubleCountingBlocked === true &&
        unconfigured.effectiveReservedCents + unconfigured.remainingToCoverCents ===
          unconfigured.totalInvoiceCents &&
        partialSummary.effectiveReservedCents + partialSummary.remainingToCoverCents ===
          partialSummary.totalInvoiceCents &&
        partialSummary.safeToSpendExtraDeductionCents === 0 &&
        partialSummary.vaultCoverageCreditCents === partialSummary.effectiveReservedCents &&
        excessSummary.effectiveReservedCents === excessSummary.totalInvoiceCents &&
        excessSummary.remainingToCoverCents === 0 &&
        excessSummary.excessReservedCents === 25_000 &&
        excessSummary.isFullyCovered === true &&
        offMap[buildInvoiceReserveKey(card.id, '2026-12')].reservedAmountCents === 0,
      `total=${unconfigured.totalInvoiceCents} partial=${partialSummary.effectiveReservedCents} excess=${excessSummary.excessReservedCents}`,
    );
  }

  // =========================================================================
  // AUDITORIA, INTEGRAÇÃO COM FAMILY FINANCIAL SNAPSHOT & PROTOCOLO REFINO
  // =========================================================================
  {
    const seed = createSeedSnapshot('couple_standard');
    const validAudit = auditSpendingTruthRule(seed, '2026-12');

    const badState = {
      ...seed,
      plannedExpenseConfirmations: {
        wrong_key: {
          key: 'wrong_key',
          ruleId: 'r1',
          monthKey: '2026-12',
          status: 'confirmed' as const,
          estimatedAmountCents: -10,
          confirmedAmountCents: -0,
          confirmedAtDateLocal: '2026-12-21T10:00:00Z',
        },
      },
      invoiceReserves: {
        'bad:key': {
          key: 'bad:key',
          creditCardId: 'card_x',
          monthKey: '2026-12',
          mode: 'partial' as const,
          reservedAmountCents: -500,
          updatedAtDateLocal: '21/12/2026',
        },
      },
    };
    const badAudit = auditSpendingTruthRule(badState, '2026-12');

    check(
      '9. auditSpendingTruthRule aprova estado válido e captura chaves/negativos/-0/datas inválidas',
      validAudit.passed &&
        !badAudit.passed &&
        badAudit.issues.length >= 6,
      `badIssues=${JSON.stringify(badAudit.issues)}`,
    );
  }

  {
    const seed = createSeedSnapshot('couple_standard');
    const fire = createDefaultFirePortfolioState();
    const coreSnapshot = selectFullAppSnapshot(seed, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const familySnapNoReserve = buildFamilyFinancialSnapshot({
      state: seed,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
      referenceMonthKey: '2026-12',
    });

    const configuredState = {
      ...seed,
      invoiceReserves: upsertInvoiceReserve(undefined, {
        creditCardId: 'all',
        monthKey: '2026-12',
        mode: 'partial',
        reservedAmountCents: 30_000,
        updatedAtDateLocal: '2026-12-21',
      }),
    };
    const familySnapWithReserve = buildFamilyFinancialSnapshot({
      state: configuredState,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
      referenceMonthKey: '2026-12',
    });

    const expectedReserve = Math.min(
      familySnapWithReserve.spendingTruth.invoiceReserve.totalInvoiceCents,
      30_000,
    );

    check(
      '10. FamilyFinancialSnapshot expõe spendingTruth e mantém retrocompatibilidade de reservedForInvoiceCents',
      familySnapNoReserve.commitmentsAndSafeToSpend.reservedForInvoiceCents === 0 &&
        familySnapWithReserve.commitmentsAndSafeToSpend.reservedForInvoiceCents ===
          expectedReserve &&
        familySnapWithReserve.spendingTruth.invoiceReserve.isDoubleCountingBlocked === true &&
        familySnapWithReserve.spendingTruth.invoiceReserve.safeToSpendExtraDeductionCents === 0 &&
        familySnapWithReserve.spendingTruth.realSpending6m.windowMonthKeys.length === 6,
    );
  }

  {
    const bannedTerms = [
      'isOutlier',
      'movingAverage',
      'plannedStatus',
      'varianceCents',
      'invoiceReserve',
      'uncoveredInvoiceCents',
      'reserveMode',
      'double-counting',
      'haircut',
      'occurrenceProjection',
    ];
    const seed = createSeedSnapshot('couple_standard');
    const r = buildRealSpendingAndSixMonthAverage({
      transactions: seed.transactions,
      referenceMonthKey: '2026-12',
      scope: 'couple',
      household: seed.household,
    });
    const p = buildPlannedExpenseMonthSummary({
      recurringRules: seed.recurringRules,
      fixedBills: seed.fixedBills,
      transactions: seed.transactions,
      targetMonth: '2026-12',
      scope: 'couple',
      household: seed.household,
    });
    const inv = buildInvoiceReserveSummary({
      creditCards: seed.creditCards,
      accounts: seed.accounts,
      transactions: seed.transactions,
      installments: seed.installments,
      targetMonth: '2026-12',
      scope: 'couple',
      household: seed.household,
    });
    const copyBlob = [
      ...Object.values(SPENDING_TRUTH_COPY),
      r.consolidated.helperNotePtBr,
      p.helperNotePtBr,
      ...p.items.flatMap((i) => [i.statusLabelPtBr, i.deltaLabelPtBr]),
      inv.statusLabelPtBr,
      inv.helperNotePtBr,
      ...inv.cards.map((c) => c.statusLabelPtBr),
    ].join(' | ');

    const hits = bannedTerms.filter((term) =>
      copyBlob.toLowerCase().includes(term.toLowerCase()),
    );

    check(
      '11. Protocolo Refino V3: zero jargão técnico em SPENDING_TRUTH_COPY e mensagens PT-BR',
      hits.length === 0,
      `termos encontrados: ${hits.join(', ')}`,
    );
  }

  return { passed, results };
}
