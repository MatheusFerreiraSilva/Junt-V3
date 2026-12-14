import type {
  BankAccount,
  Cents,
  FixedBill,
  Household,
  InstallmentPurchase,
  MedicalShift,
  Transaction,
} from '../types/finance';
import {
  projectAllInstallmentsForMonth,
  projectInstallmentForMonth,
  resolveFirstInstallmentMonth,
} from './occurrenceProjection';
import { calculateSafeToSpend } from './safeToSpendEngine';
import {
  buildUnifiedLedger,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

export interface Phase4SelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Phase4 SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

function createFixtureHousehold(): Household {
  return {
    id: 'hh_test_01',
    name: 'Casal Juntô Teste',
    profileMode: 'medical_shift',
    experienceTier: 'advanced',
    inviteCode: 'JUNTO1',
    members: {
      u_a: {
        uid: 'u_a',
        name: 'Marina',
        monogram: 'MA',
        color: '#8B7CF6',
        role: 'owner',
        incomeWeight: 0.5,
        monthlyIncomeCents: 1000000,
        isMedicalProfessional: true,
      },
      u_b: {
        uid: 'u_b',
        name: 'Lucas',
        monogram: 'LU',
        color: '#22C55E',
        role: 'partner',
        incomeWeight: 0.5,
        monthlyIncomeCents: 1000000,
      },
    },
    settings: {
      cycleClosingDay: 10,
      installmentCapPercent: 25,
      splitRuleMode: '50_50',
      taxRegime: 'pj_simples_iii',
      shieldTargetMonths: 6,
      essentialMonthlyCostCents: 600000,
      riskFreeMonthlyRate: 0.0075,
      unilateralSpendAlertCents: 50000,
      theme: 'obsidian_dark',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function createFixtureAccounts(): BankAccount[] {
  return [
    {
      id: 'acc_joint',
      name: 'Conta Conjunta Principal',
      institution: 'Nubank',
      ownerUid: 'joint',
      initialBalanceCents: 500000, // R$ 5.000,00
      currentBalanceCents: 500000,
    },
    {
      id: 'acc_reserve_checking',
      name: 'Conta Movimento Secundária',
      institution: 'Itaú',
      ownerUid: 'joint',
      initialBalanceCents: 100000, // R$ 1.000,00
      currentBalanceCents: 100000,
    },
  ];
}

/**
 * Executa os 5 cenários obrigatórios de autoverificação da Etapa 04.
 * 100% puro em TypeScript, sem dependências externas de teste ou React.
 */
export function runPhase4SelfTests(): Phase4SelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (cond: boolean, label: string) => {
    if (!assertCondition(cond, label, results)) {
      allPassed = false;
    }
  };

  const household = createFixtureHousehold();
  const accounts = createFixtureAccounts();

  // =========================================================================
  // CENÁRIO 1: Parcelamento 3x de R$ 100,00 (10000 centavos) + anti-duplicação
  // =========================================================================
  const firstMonthBeforeClose = resolveFirstInstallmentMonth('2026-04-05', 10);
  const firstMonthAtClose = resolveFirstInstallmentMonth('2026-04-10', 10);
  check(
    firstMonthBeforeClose === '2026-04' && firstMonthAtClose === '2026-05',
    'Cenário 1a: corte de fatura move compra no dia >= closingDay para o próximo mês',
  );

  const installment3x: InstallmentPurchase = {
    id: 'inst_3x_100',
    householdId: household.id,
    description: 'Fone Bluetooth',
    totalAmountCents: 10000,
    installmentCount: 3,
    installmentAmountCents: 3333,
    firstInstallmentMonth: '2026-04',
    purchaseDate: '2026-04-05',
    creditCardId: 'card_1',
    categoryId: 'cat_eletronicos',
    paidByUid: 'u_a',
    scope: 'couple',
    anticipatedCount: 0,
    anticipationDiscountCents: 0,
    isActive: true,
  };

  const occ1 = projectInstallmentForMonth(installment3x, '2026-04');
  const occ2 = projectInstallmentForMonth(installment3x, '2026-05');
  const occ3 = projectInstallmentForMonth(installment3x, '2026-06');
  const occ4 = projectInstallmentForMonth(installment3x, '2026-07');

  const amounts = [occ1?.amountCents, occ2?.amountCents, occ3?.amountCents];
  check(
    amounts[0] === 3334 &&
      amounts[1] === 3333 &&
      amounts[2] === 3333 &&
      occ4 === null &&
      (amounts[0] ?? 0) + (amounts[1] ?? 0) + (amounts[2] ?? 0) === 10000,
    'Cenário 1b: 10000 centavos em 3x projeta [3334, 3333, 3333] com soma exata de 10000',
  );

  check(
    occ1?.layer === 'new_installment' &&
      occ2?.layer === 'old_installment' &&
      occ3?.layer === 'old_installment',
    'Cenário 1c: parcela 1/3 é new_installment e parcelas 2/3 e 3/3 são old_installment',
  );

  const duplicatedLegacyTx: Transaction = {
    id: 'tx_legacy_dup',
    householdId: household.id,
    type: 'expense',
    description: 'Fone Bluetooth 1/3 (legado)',
    amountCents: 3334,
    date: '2026-04-05',
    monthKey: '2026-04',
    categoryId: 'cat_eletronicos',
    paymentMethod: 'credit',
    creditCardId: 'card_1',
    paidByUid: 'u_a',
    scope: 'couple',
    installmentPurchaseId: 'inst_3x_100',
    installmentNumber: 1,
    isSettled: false,
    triageStatus: 'verified',
    createdAt: '2026-04-05T10:00:00.000Z',
  };

  const ledgerApril = buildUnifiedLedger({
    transactions: [duplicatedLegacyTx],
    installments: [installment3x],
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });

  const projectedInApril = projectAllInstallmentsForMonth([installment3x], '2026-04');
  check(
    ledgerApril.length === 1 &&
      projectedInApril.length === 1 &&
      ledgerApril[0].sourceKind === 'virtual_installment' &&
      ledgerApril[0].effectiveAmountCents === 3334,
    'Cenário 1d: buildUnifiedLedger emite parcela 1/3 uma única vez sem duplicar transação legada',
  );

  // =========================================================================
  // CENÁRIO 2: Transferência interna soma zero no SafeToSpend e neutral_transfer no razão
  // =========================================================================
  const baseSalaryTx: Transaction = {
    id: 'tx_income_base',
    householdId: household.id,
    type: 'income',
    description: 'Salário Mensal',
    amountCents: 400000, // R$ 4.000,00
    date: '2026-04-02',
    monthKey: '2026-04',
    categoryId: 'cat_renda',
    paymentMethod: 'transfer',
    accountId: 'acc_joint',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-04-02T09:00:00.000Z',
  };

  const internalTransferTx: Transaction = {
    id: 'tx_internal_xfer',
    householdId: household.id,
    type: 'internal_transfer',
    description: 'Movimentação entre contas do casal',
    amountCents: 150000, // R$ 1.500,00
    date: '2026-04-06',
    monthKey: '2026-04',
    categoryId: 'cat_transfer',
    paymentMethod: 'pix',
    accountId: 'acc_joint',
    targetAccountId: 'acc_reserve_checking',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-04-06T12:00:00.000Z',
  };

  const safeBeforeTransfer = calculateSafeToSpend({
    household,
    accounts,
    transactions: [baseSalaryTx],
    installments: [],
    fixedBills: [],
    medicalShifts: [],
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    scope: 'couple',
  });

  const safeAfterTransfer = calculateSafeToSpend({
    household,
    accounts,
    transactions: [baseSalaryTx, internalTransferTx],
    installments: [],
    fixedBills: [],
    medicalShifts: [],
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    scope: 'couple',
  });

  const ledgerTransfer = buildUnifiedLedger({
    transactions: [baseSalaryTx, internalTransferTx],
    installments: [],
    targetMonth: '2026-04',
    scope: 'couple',
    household,
  });

  const transferEntry = ledgerTransfer.find((e) => e.id === 'tx_internal_xfer');
  check(
    transferEntry?.flowDirection === 'neutral_transfer' &&
      safeBeforeTransfer.safeToSpendCents === safeAfterTransfer.safeToSpendCents &&
      safeBeforeTransfer.availableIncomeCents === safeAfterTransfer.availableIncomeCents &&
      safeBeforeTransfer.currentConsumptionCents === safeAfterTransfer.currentConsumptionCents,
    'Cenário 2: internal_transfer é neutral_transfer no razão e varia 0 centavos no SafeToSpend',
  );

  // =========================================================================
  // CENÁRIO 3: Plantão Médico completed_pending vs paid_reconciled
  // =========================================================================
  const pendingShift: MedicalShift = {
    id: 'shift_01',
    householdId: household.id,
    hospitalName: 'Hospital Santa Casa',
    date: '2026-04-08',
    monthKey: '2026-04',
    shiftType: 'night_12h',
    durationHours: 12,
    grossAmountCents: 200000, // R$ 2.000,00
    expectedPaymentDate: '2026-05-08',
    status: 'completed_pending',
    doctorUid: 'u_a',
    taxRateSnapshot: 0.06,
    taxReservedCents: 12000, // R$ 120,00
    deductionsOrGlosasCents: 10000, // R$ 100,00 glosa
  };

  const safeWithPendingShift = calculateSafeToSpend({
    household,
    accounts,
    transactions: [baseSalaryTx],
    installments: [],
    fixedBills: [],
    medicalShifts: [pendingShift],
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    scope: 'couple',
  });

  const expectedPendingNet: Cents = 200000 - 10000 - 12000; // 178000
  check(
    safeWithPendingShift.safeToSpendCents === safeBeforeTransfer.safeToSpendCents &&
      safeWithPendingShift.pendingShiftsReceivableCents === expectedPendingNet &&
      safeWithPendingShift.taxReserveVaultCents === 0,
    'Cenário 3a: plantão completed_pending entra em pendingShiftsReceivableCents e não infla SafeToSpend',
  );

  const reconciledShift: MedicalShift = {
    ...pendingShift,
    status: 'paid_reconciled',
    actualPaymentDate: '2026-04-10',
    netReceivedCents: expectedPendingNet,
  };

  const safeWithPaidShift = calculateSafeToSpend({
    household,
    accounts,
    transactions: [baseSalaryTx],
    installments: [],
    fixedBills: [],
    medicalShifts: [reconciledShift],
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    scope: 'couple',
  });

  check(
    safeWithPaidShift.pendingShiftsReceivableCents === 0 &&
      safeWithPaidShift.taxReserveVaultCents === 12000 &&
      safeWithPaidShift.safeToSpendCents - safeWithPendingShift.safeToSpendCents ===
        expectedPendingNet,
    'Cenário 3b: plantão paid_reconciled segrega TaxReserveVault (12000) e soma exatamente o líquido (178000) ao SafeToSpend',
  );

  // =========================================================================
  // CENÁRIO 4: FixedBill reserved vs paid com despesa correspondente (sem dupla contagem)
  // =========================================================================
  const rentBillReserved: FixedBill = {
    id: 'bill_rent',
    householdId: household.id,
    title: 'Aluguel Apartamento',
    amountCents: 250000, // R$ 2.500,00
    dueDay: 15,
    categoryId: 'cat_moradia',
    accountId: 'acc_joint',
    statusByMonth: { '2026-04': 'reserved' },
    scope: 'couple',
    isRecurring: true,
  };

  const safeWithBillReserved = calculateSafeToSpend({
    household,
    accounts,
    transactions: [baseSalaryTx],
    installments: [],
    fixedBills: [rentBillReserved],
    medicalShifts: [],
    targetMonth: '2026-04',
    referenceDate: '2026-04-10',
    scope: 'couple',
  });

  const rentBillPaid: FixedBill = {
    ...rentBillReserved,
    statusByMonth: { '2026-04': 'paid' },
  };

  const rentPaidTx: Transaction = {
    id: 'tx_rent_paid',
    householdId: household.id,
    type: 'expense',
    description: 'Pagamento Aluguel Abril',
    amountCents: 250000,
    date: '2026-04-15',
    monthKey: '2026-04',
    categoryId: 'cat_moradia',
    paymentMethod: 'pix',
    accountId: 'acc_joint',
    paidByUid: 'u_a',
    scope: 'couple',
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-04-15T10:00:00.000Z',
  };

  const safeWithBillPaid = calculateSafeToSpend({
    household,
    accounts,
    transactions: [baseSalaryTx, rentPaidTx],
    installments: [],
    fixedBills: [rentBillPaid],
    medicalShifts: [],
    targetMonth: '2026-04',
    referenceDate: '2026-04-15',
    scope: 'couple',
  });

  check(
    safeWithBillReserved.billReserveVaultCents === 250000 &&
      safeWithBillReserved.protectedCommitmentsCents === 250000 &&
      safeWithBillPaid.billReserveVaultCents === 0 &&
      safeWithBillPaid.protectedCommitmentsCents === 0 &&
      safeWithBillPaid.currentConsumptionCents === 250000 &&
      safeWithBillReserved.safeToSpendCents === safeWithBillPaid.safeToSpendCents,
    'Cenário 4: FixedBill reserved -> paid + transação mantém SafeToSpend idêntico (zero dupla contagem)',
  );

  // =========================================================================
  // CENÁRIO 5: PurchaseSplit misto (couple + partnerA) em compra de supermercado
  // =========================================================================
  const mixedMarketTx: Transaction = {
    id: 'tx_mixed_market',
    householdId: household.id,
    type: 'expense',
    description: 'Supermercado Pão de Açúcar',
    amountCents: 15001, // R$ 150,01 (inclui ímpar para validar conservação exata de centavos)
    date: '2026-04-09',
    monthKey: '2026-04',
    categoryId: 'cat_mercado',
    paymentMethod: 'credit',
    creditCardId: 'card_1',
    paidByUid: 'u_a',
    scope: 'couple',
    splits: [
      {
        id: 'sp_couple',
        categoryId: 'cat_mercado',
        amountCents: 10001, // couple -> A: 5001, B: 5000 (50/50)
        paidForScope: 'couple',
        note: 'Despensa da casa',
      },
      {
        id: 'sp_partner_a',
        categoryId: 'cat_cuidados',
        amountCents: 5000, // exclusivo partnerA
        paidForScope: 'partnerA',
        note: 'Item pessoal Marina',
      },
    ],
    isSettled: false,
    triageStatus: 'verified',
    createdAt: '2026-04-09T18:30:00.000Z',
  };

  const coupleEff = resolveTransactionEffectiveAmountForScope(
    mixedMarketTx,
    'couple',
    household,
  );
  const partnerAEff = resolveTransactionEffectiveAmountForScope(
    mixedMarketTx,
    'partnerA',
    household,
  );
  const partnerBEff = resolveTransactionEffectiveAmountForScope(
    mixedMarketTx,
    'partnerB',
    household,
  );

  check(
    coupleEff === 10001 &&
      partnerAEff === 10001 &&
      partnerBEff === 5000 &&
      partnerAEff + partnerBEff === mixedMarketTx.amountCents,
    'Cenário 5a: PurchaseSplit misto resolve exatamente couple=10001, partnerA=10001, partnerB=5000 com soma exata 15001',
  );

  const ledgerMixedA = buildUnifiedLedger({
    transactions: [mixedMarketTx],
    installments: [],
    targetMonth: '2026-04',
    scope: 'partnerA',
    household,
  });
  const ledgerMixedB = buildUnifiedLedger({
    transactions: [mixedMarketTx],
    installments: [],
    targetMonth: '2026-04',
    scope: 'partnerB',
    household,
  });

  check(
    ledgerMixedA[0]?.effectiveAmountCents === 10001 &&
      ledgerMixedB[0]?.effectiveAmountCents === 5000 &&
      ledgerMixedA[0]?.badgeLabel === 'Rateio Misto',
    'Cenário 5b: buildUnifiedLedger reflete splits mistos por ViewScope com badge Rateio Misto',
  );

  return {
    passed: allPassed,
    results,
  };
}
