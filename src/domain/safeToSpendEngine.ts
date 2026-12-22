import type {
  BankAccount,
  Cents,
  FixedBill,
  Household,
  InstallmentPurchase,
  ISODate,
  MascotMood,
  MedicalShift,
  MonthKey,
  SafeToSpendMemoryStep,
  SafeToSpendResult,
  Transaction,
  ViewScope,
} from '../types/finance';
import {
  allocateByWeights,
  safeAdd,
  safeDivCents,
  safeSub,
} from '../utils/currency';
import { isFamilyPoolMode } from './familyPoolHelpers';
import { getDaysInMonth, projectAllInstallmentsForMonth } from './occurrenceProjection';
import {
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolvePartnerAWeight,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

export interface CalculateSafeToSpendParams {
  household: Household;
  accounts: BankAccount[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  fixedBills: FixedBill[];
  medicalShifts: MedicalShift[];
  targetMonth: MonthKey;
  referenceDate: ISODate;
  scope: ViewScope;
}

function resolveAccountInitialBalanceForScope(
  account: BankAccount,
  scope: ViewScope,
  household: Household,
): Cents {
  if (account.isVaultAccount) return 0;

  const balance = account.initialBalanceCents;
  if (household.profileMode === 'individual_solo') {
    return balance;
  }

  const { partnerA, partnerB } = resolveHouseholdPartners(household);

  if (account.ownerUid === 'joint') {
    if (scope === 'couple') {
      return balance;
    }
    const weightA = resolvePartnerAWeight(household);
    const sign = balance < 0 ? -1 : 1;
    const [shareA, shareB] = allocateByWeights(Math.abs(balance), [
      weightA,
      Math.max(0, 1 - weightA),
    ]);
    return scope === 'partnerA' ? sign * shareA : sign * shareB;
  }

  if (scope === 'couple') {
    return isFamilyPoolMode(household) ? balance : 0;
  }

  if (scope === 'partnerA' && partnerA && account.ownerUid === partnerA.uid) {
    return balance;
  }

  if (scope === 'partnerB' && partnerB && account.ownerUid === partnerB.uid) {
    return balance;
  }

  return 0;
}

function shiftMatchesScope(
  shift: MedicalShift,
  scope: ViewScope,
  household: Household,
): boolean {
  if (household.profileMode === 'individual_solo' || scope === 'couple') {
    return true;
  }
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  if (scope === 'partnerA') {
    return partnerA ? shift.doctorUid === partnerA.uid : false;
  }
  return partnerB ? shift.doctorUid === partnerB.uid : false;
}

function computeRemainingDaysInMonth(
  targetMonth: MonthKey,
  referenceDate: ISODate,
): number {
  const totalDays = getDaysInMonth(targetMonth);
  const match = /^(\d{4}-\d{2})-(\d{2})$/.exec(referenceDate.trim());
  if (!match) return totalDays;

  const refMonth = match[1];
  const refDay = Number.parseInt(match[2], 10);

  if (refMonth === targetMonth) {
    return Math.max(1, totalDays - refDay + 1);
  }
  if (targetMonth > refMonth) {
    return totalDays;
  }
  return 1;
}

function resolveSafeToSpendMascot(
  rawNetBalanceCents: Cents,
  safeToSpendCents: Cents,
  availableIncomeCents: Cents,
  currentConsumptionCents: Cents,
): MascotMood {
  if (
    rawNetBalanceCents < 0 ||
    (safeToSpendCents === 0 && currentConsumptionCents > 0)
  ) {
    return 'coral_alert';
  }
  if (availableIncomeCents <= 0) {
    return 'cloud_calm';
  }
  const marginRatio = safeToSpendCents / availableIncomeCents;
  if (marginRatio < 0.15) {
    return 'mountain_sweating';
  }
  if (marginRatio >= 0.35) {
    return 'sun_cheerful';
  }
  return 'cloud_calm';
}

/**
 * Motor puro do indicador central do Cockpit ("Livre para Gastar" / Safe-to-Spend).
 * Cumpre estritamente as Leis Invioláveis #1, #2, #6, #9 e #10.
 */
export function calculateSafeToSpend({
  household,
  accounts,
  transactions,
  installments,
  fixedBills,
  medicalShifts,
  targetMonth,
  referenceDate,
  scope,
}: CalculateSafeToSpendParams): SafeToSpendResult {
  // PASSO 1 — Receita Disponível
  let verifiableInitialBalanceCents = 0;
  for (const acc of accounts) {
    verifiableInitialBalanceCents = safeAdd(
      verifiableInitialBalanceCents,
      resolveAccountInitialBalanceForScope(acc, scope, household),
    );
  }

  let confirmedTransactionIncomeCents = 0;
  for (const tx of transactions) {
    if (
      tx.monthKey !== targetMonth ||
      tx.type !== 'income' ||
      !tx.isSettled
    ) {
      continue;
    }
    confirmedTransactionIncomeCents = safeAdd(
      confirmedTransactionIncomeCents,
      resolveTransactionEffectiveAmountForScope(tx, scope, household),
    );
  }

  let reconciledShiftsGrossInflowCents = 0;
  let taxReserveVaultCents = 0;
  let pendingShiftsReceivableCents = 0;

  for (const shift of medicalShifts) {
    if (shift.monthKey !== targetMonth) continue;
    if (!shiftMatchesScope(shift, scope, household)) continue;

    if (shift.status === 'paid_reconciled') {
      // Valor que entra em caixa antes da segregação do Cofre de Impostos:
      // se netReceivedCents já vier líquido de imposto, recompõe o ingresso em caixa para
      // que a subtração explícita de taxReservedCents no Passo 2 não conte o imposto duas vezes.
      const grossMinusGlosa = Math.max(
        0,
        safeSub(shift.grossAmountCents, shift.deductionsOrGlosasCents),
      );
      const shiftCashInflow =
        typeof shift.netReceivedCents === 'number'
          ? safeAdd(shift.netReceivedCents, shift.taxReservedCents)
          : grossMinusGlosa;

      reconciledShiftsGrossInflowCents = safeAdd(
        reconciledShiftsGrossInflowCents,
        shiftCashInflow,
      );
      taxReserveVaultCents = safeAdd(
        taxReserveVaultCents,
        shift.taxReservedCents,
      );
    } else if (shift.status === 'completed_pending') {
      // Lei #6: completed_pending (e scheduled) NUNCA inflam o SafeToSpend presente
      const expectedNet = Math.max(
        0,
        safeSub(
          shift.grossAmountCents,
          safeAdd(shift.taxReservedCents, shift.deductionsOrGlosasCents),
        ),
      );
      pendingShiftsReceivableCents = safeAdd(
        pendingShiftsReceivableCents,
        expectedNet,
      );
    }
  }

  const confirmedIncomeCents = safeAdd(
    confirmedTransactionIncomeCents,
    reconciledShiftsGrossInflowCents,
  );
  const availableIncomeCents = safeAdd(
    verifiableInitialBalanceCents,
    confirmedIncomeCents,
  );

  // PASSO 2 — Compromissos Protegidos
  let pendingFixedBillsCents = 0;
  let billReserveVaultCents = 0;

  for (const bill of fixedBills) {
    const status = bill.statusByMonth[targetMonth];
    if (!status || status === 'paid') continue;

    const billAmountForScope = resolveAmountForScope(
      bill.amountCents,
      bill.scope,
      bill.categoryId,
      scope,
      household,
    );

    if (billAmountForScope <= 0) continue;

    if (status === 'reserved') {
      billReserveVaultCents = safeAdd(
        billReserveVaultCents,
        billAmountForScope,
      );
    }
    pendingFixedBillsCents = safeAdd(
      pendingFixedBillsCents,
      billAmountForScope,
    );
  }

  let programmedCommitmentsCents = 0;
  for (const tx of transactions) {
    if (
      tx.monthKey !== targetMonth ||
      tx.type !== 'expense' ||
      !tx.isProgrammed ||
      tx.isSettled
    ) {
      continue;
    }
    programmedCommitmentsCents = safeAdd(
      programmedCommitmentsCents,
      resolveTransactionEffectiveAmountForScope(tx, scope, household),
    );
  }

  const protectedCommitmentsCents = safeAdd(
    pendingFixedBillsCents,
    taxReserveVaultCents,
    programmedCommitmentsCents,
  );

  // PASSO 3 — Consumo Corrente (Lei #9: transferências internas não entram aqui)
  let cashAndDebitExpensesCents = 0;
  let creditSpotExpensesCents = 0;

  for (const tx of transactions) {
    if (tx.monthKey !== targetMonth || tx.type !== 'expense') {
      continue;
    }
    if (tx.isProgrammed) {
      continue;
    }
    if (tx.installmentPurchaseId) {
      // Lei #5: parcelas vêm exclusivamente da projeção virtual
      continue;
    }

    const amount = resolveTransactionEffectiveAmountForScope(
      tx,
      scope,
      household,
    );
    if (amount <= 0) continue;

    if (tx.paymentMethod === 'credit') {
      creditSpotExpensesCents = safeAdd(creditSpotExpensesCents, amount);
    } else {
      cashAndDebitExpensesCents = safeAdd(cashAndDebitExpensesCents, amount);
    }
  }

  let creditInstallmentsCents = 0;
  const projectedInstallments = projectAllInstallmentsForMonth(
    installments,
    targetMonth,
  );
  for (const occ of projectedInstallments) {
    creditInstallmentsCents = safeAdd(
      creditInstallmentsCents,
      resolveAmountForScope(
        occ.amountCents,
        occ.scope,
        occ.categoryId,
        scope,
        household,
      ),
    );
  }

  const currentInvoiceTotalCents = safeAdd(
    creditSpotExpensesCents,
    creditInstallmentsCents,
  );
  const currentConsumptionCents = safeAdd(
    cashAndDebitExpensesCents,
    currentInvoiceTotalCents,
  );

  // PASSO 4 — Safe-to-Spend & Cota Diária Segura
  const rawNetBalanceCents = safeSub(
    availableIncomeCents,
    safeAdd(protectedCommitmentsCents, currentConsumptionCents),
  );
  const safeToSpendCents = Math.max(0, rawNetBalanceCents);
  const deficitCents =
    rawNetBalanceCents < 0 ? Math.abs(rawNetBalanceCents) : 0;

  const daysRemainingInMonth = computeRemainingDaysInMonth(
    targetMonth,
    referenceDate,
  );
  const dailySafeQuotaCents = safeDivCents(
    safeToSpendCents,
    daysRemainingInMonth,
  );

  const mascotMood = resolveSafeToSpendMascot(
    rawNetBalanceCents,
    safeToSpendCents,
    availableIncomeCents,
    currentConsumptionCents,
  );

  // PASSO 5 — Memória de Cálculo transparente para o Acordeão do Cockpit
  const calculationMemory: SafeToSpendMemoryStep[] = [
    {
      id: 'initial_balance',
      label: 'Saldo inicial verificável em conta',
      amountCents: verifiableInitialBalanceCents,
      operator: '+',
      sign: '+',
      group: 'income',
      hint: 'Contas correntes e digitais excluindo cofres',
    },
    {
      id: 'confirmed_income',
      label: 'Receitas confirmadas no mês',
      amountCents: confirmedIncomeCents,
      operator: '+',
      sign: '+',
      group: 'income',
      hint: 'Salários recebidos e plantões conciliados',
    },
    {
      id: 'pending_fixed_bills',
      label: 'Contas fixas pendentes ou no cofre',
      amountCents: pendingFixedBillsCents,
      operator: '-',
      sign: '-',
      group: 'protected',
      hint: 'Compromissos do mês ainda não quitados',
    },
    {
      id: 'tax_reserve_vault',
      label: 'Cofre de Impostos (plantões)',
      amountCents: taxReserveVaultCents,
      operator: '-',
      sign: '-',
      group: 'protected',
      hint: 'Imposto retido automaticamente na conciliação',
    },
    {
      id: 'programmed_commitments',
      label: 'Compras programadas aguardando pagamento',
      amountCents: programmedCommitmentsCents,
      operator: '-',
      sign: '-',
      group: 'protected',
    },
    {
      id: 'cash_debit_expenses',
      label: 'Gastos no Pix, débito e dinheiro',
      amountCents: cashAndDebitExpensesCents,
      operator: '-',
      sign: '-',
      group: 'consumption',
    },
    {
      id: 'current_invoice_total',
      label: 'Fatura atual do cartão (à vista + parcelas)',
      amountCents: currentInvoiceTotalCents,
      operator: '-',
      sign: '-',
      group: 'consumption',
    },
    {
      id: 'safe_to_spend_result',
      label: 'Livre para Gastar com segurança',
      amountCents: safeToSpendCents,
      operator: '=',
      sign: '=',
      group: 'result',
    },
  ];

  return {
    monthKey: targetMonth,
    scope,
    availableReceiptsCents: availableIncomeCents,
    availableIncomeCents,
    protectedCommitmentsCents,
    currentConsumptionCents,
    currentInvoiceTotalCents,
    safeToSpendCents,
    rawNetBalanceCents,
    deficitCents,
    dailySafeQuotaCents,
    daysRemainingInMonth,
    billReserveVaultCents,
    taxReserveVaultCents,
    pendingShiftsReceivableCents,
    mascotMood,
    calculationMemory,
  };
}
