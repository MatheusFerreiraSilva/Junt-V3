import type {
  BankAccount,
  Cents,
  FixedBill,
  ForecastMonthPoint,
  Household,
  InstallmentPurchase,
  MacroCashflowForecastResult,
  MedicalShift,
  MonthKey,
  Transaction,
  ViewScope,
} from '../types/finance';
import {
  allocateByWeights,
  safeAdd,
  safeDivCents,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import { isFamilyPoolMode } from './familyPoolHelpers';
import {
  addMonthsToMonthKey,
  projectAllInstallmentsForMonth,
} from './occurrenceProjection';
import { resolveShiftExpectedNetCents } from './shiftsEngine';
import {
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolvePartnerAWeight,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

export interface BuildMacroCashflowForecastParams {
  household: Household;
  accounts: BankAccount[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  fixedBills: FixedBill[];
  medicalShifts: MedicalShift[];
  targetMonth: MonthKey;
  horizonMonths: 3 | 6 | 12 | 24;
  scope: ViewScope;
}

function resolveOpeningCashForScope(
  accounts: BankAccount[],
  scope: ViewScope,
  household: Household,
): Cents {
  let total: Cents = 0;
  const { partnerA, partnerB } = resolveHouseholdPartners(household);

  for (const acc of accounts) {
    if (acc.isVaultAccount) continue;
    const bal = acc.currentBalanceCents;
    if (household.profileMode === 'individual_solo') {
      total = safeAdd(total, bal);
      continue;
    }

    if (acc.ownerUid === 'joint') {
      if (scope === 'couple') {
        total = safeAdd(total, bal);
      } else {
        const wA = resolvePartnerAWeight(household);
        const sign = bal < 0 ? -1 : 1;
        const [shareA, shareB] = allocateByWeights(Math.abs(bal), [
          wA,
          Math.max(0, 1 - wA),
        ]);
        total = safeAdd(
          total,
          scope === 'partnerA' ? sign * (shareA ?? 0) : sign * (shareB ?? 0),
        );
      }
    } else if (scope === 'couple' && isFamilyPoolMode(household)) {
      total = safeAdd(total, bal);
    } else if (scope === 'partnerA' && partnerA && acc.ownerUid === partnerA.uid) {
      total = safeAdd(total, bal);
    } else if (scope === 'partnerB' && partnerB && acc.ownerUid === partnerB.uid) {
      total = safeAdd(total, bal);
    }
  }

  return total;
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

/**
 * Projeção macro de fluxo de caixa (3, 6, 12 ou 24 meses) incorporando
 * receitas recorrentes, plantões futuros/pendentes, contas fixas, parcelas reais contratadas
 * via `occurrenceProjection` e média de gastos variáveis.
 */
export function buildMacroCashflowForecast({
  household,
  accounts,
  transactions,
  installments,
  fixedBills,
  medicalShifts,
  targetMonth,
  horizonMonths,
  scope,
}: BuildMacroCashflowForecastParams): MacroCashflowForecastResult {
  // 1. Média de receitas recorrentes mensais
  const incomeByMonth = new Map<MonthKey, Cents>();
  const variableExpenseByMonth = new Map<MonthKey, Cents>();

  for (const tx of transactions) {
    if (tx.monthKey > targetMonth) continue;
    if (tx.installmentPurchaseId) continue;

    if (tx.type === 'income' && tx.isSettled) {
      const amt = resolveTransactionEffectiveAmountForScope(
        tx,
        scope,
        household,
      );
      if (amt > 0) {
        incomeByMonth.set(
          tx.monthKey,
          safeAdd(incomeByMonth.get(tx.monthKey) ?? 0, amt),
        );
      }
    } else if (tx.type === 'expense' && !tx.isProgrammed) {
      const amt = resolveTransactionEffectiveAmountForScope(
        tx,
        scope,
        household,
      );
      if (amt > 0) {
        variableExpenseByMonth.set(
          tx.monthKey,
          safeAdd(variableExpenseByMonth.get(tx.monthKey) ?? 0, amt),
        );
      }
    }
  }

  let recurringMonthlyIncomeCents: Cents = 0;
  if (incomeByMonth.size > 0) {
    let sumInc: Cents = 0;
    for (const val of incomeByMonth.values()) {
      sumInc = safeAdd(sumInc, val);
    }
    recurringMonthlyIncomeCents = safeDivCents(sumInc, incomeByMonth.size);
  } else {
    const { partnerA, partnerB } = resolveHouseholdPartners(household);
    if (household.profileMode === 'individual_solo' || scope === 'couple') {
      for (const m of Object.values(household.members)) {
        recurringMonthlyIncomeCents = safeAdd(
          recurringMonthlyIncomeCents,
          Math.max(0, Math.round(sanitizeNumber(m.monthlyIncomeCents, 0))),
        );
      }
    } else if (scope === 'partnerA' && partnerA) {
      recurringMonthlyIncomeCents = Math.max(
        0,
        Math.round(sanitizeNumber(partnerA.monthlyIncomeCents, 0)),
      );
    } else if (scope === 'partnerB' && partnerB) {
      recurringMonthlyIncomeCents = Math.max(
        0,
        Math.round(sanitizeNumber(partnerB.monthlyIncomeCents, 0)),
      );
    }
  }

  let baselineVariableExpensesCents: Cents = 0;
  if (variableExpenseByMonth.size > 0) {
    let sumVar: Cents = 0;
    for (const val of variableExpenseByMonth.values()) {
      sumVar = safeAdd(sumVar, val);
    }
    baselineVariableExpensesCents = safeDivCents(
      sumVar,
      variableExpenseByMonth.size,
    );
  }

  // 2. Soma das contas fixas recorrentes
  let recurringFixedBillsCents: Cents = 0;
  for (const bill of fixedBills) {
    if (!bill.isRecurring) continue;
    const amt = resolveAmountForScope(
      bill.amountCents,
      bill.scope,
      bill.categoryId,
      scope,
      household,
    );
    if (amt > 0) {
      recurringFixedBillsCents = safeAdd(recurringFixedBillsCents, amt);
    }
  }

  // 3. Projeção mês a mês
  const openingCashCents = resolveOpeningCashForScope(
    accounts,
    scope,
    household,
  );
  let runningCashCents = openingCashCents;
  const points: ForecastMonthPoint[] = [];
  let valleyMonthsCount = 0;
  let minProjectedCashCents = openingCashCents;

  for (let offset = 0; offset < horizonMonths; offset += 1) {
    const monthKey = addMonthsToMonthKey(targetMonth, offset);

    // Plantões futuros/pendentes previstos para recebimento em monthKey
    let shiftsExpectedInMonthCents: Cents = 0;
    for (const shift of medicalShifts) {
      if (!shiftMatchesScope(shift, scope, household)) continue;
      if (shift.status === 'paid_reconciled') continue;

      const payoutMonth = shift.expectedPaymentDate.slice(0, 7);
      if (payoutMonth === monthKey) {
        shiftsExpectedInMonthCents = safeAdd(
          shiftsExpectedInMonthCents,
          resolveShiftExpectedNetCents(shift),
        );
      }
    }

    const projectedIncomeCents = safeAdd(
      recurringMonthlyIncomeCents,
      shiftsExpectedInMonthCents,
    );

    // Parcelas reais contratadas projetadas para monthKey via occurrenceProjection
    const occurrences = projectAllInstallmentsForMonth(installments, monthKey);
    let committedInstallmentsCents: Cents = 0;
    for (const occ of occurrences) {
      const amt = resolveAmountForScope(
        occ.amountCents,
        occ.scope,
        occ.categoryId,
        scope,
        household,
      );
      if (amt > 0) {
        committedInstallmentsCents = safeAdd(committedInstallmentsCents, amt);
      }
    }

    const projectedFixedAndInstallmentsCents = safeAdd(
      recurringFixedBillsCents,
      committedInstallmentsCents,
    );
    const projectedVariableExpensesCents = baselineVariableExpensesCents;

    const totalOutflows = safeAdd(
      projectedFixedAndInstallmentsCents,
      projectedVariableExpensesCents,
    );
    const projectedNetSavingsCents = safeSub(
      projectedIncomeCents,
      totalOutflows,
    );
    const cumulativeWealthCents = safeAdd(
      runningCashCents,
      projectedNetSavingsCents,
    );
    const isCashValley = cumulativeWealthCents < 0;

    if (isCashValley) {
      valleyMonthsCount += 1;
    }
    if (offset === 0 || cumulativeWealthCents < minProjectedCashCents) {
      minProjectedCashCents = cumulativeWealthCents;
    }

    points.push({
      monthKey,
      projectedInflowsCents: projectedIncomeCents,
      projectedIncomeCents,
      fixedOutflowsCents: recurringFixedBillsCents,
      committedInstallmentsCents,
      projectedFixedAndInstallmentsCents,
      variableOutflowsCents: projectedVariableExpensesCents,
      projectedVariableExpensesCents,
      netMonthlyDeltaCents: projectedNetSavingsCents,
      projectedNetSavingsCents,
      projectedCashEndCents: cumulativeWealthCents,
      cumulativeWealthCents,
      isCashValley,
    });

    runningCashCents = cumulativeWealthCents;
  }

  return {
    startMonth: targetMonth,
    horizonMonths,
    scope,
    openingCashCents,
    points,
    valleyMonthsCount,
    minProjectedCashCents,
  };
}
