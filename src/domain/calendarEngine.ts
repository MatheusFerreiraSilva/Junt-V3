import type {
  BankAccount,
  Cents,
  CreditCard,
  DailyCashflowPoint,
  FixedBill,
  Household,
  InstallmentPurchase,
  ISODate,
  MedicalShift,
  MonthlyCalendarCashflowResult,
  MonthKey,
  Transaction,
  ViewScope,
} from '../types/finance';
import { allocateByWeights, safeAdd, safeSub } from '../utils/currency';
import { buildInvoiceTripartiteSummary } from './creditDebitEngine';
import { isFamilyPoolMode } from './familyPoolHelpers';
import { getDaysInMonth } from './occurrenceProjection';
import { resolveShiftExpectedNetCents } from './shiftsEngine';
import {
  resolveAmountForScope,
  resolveHouseholdPartners,
  resolvePartnerAWeight,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

export interface BuildMonthlyCalendarCashflowParams {
  household: Household;
  accounts: BankAccount[];
  creditCards: CreditCard[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  fixedBills: FixedBill[];
  medicalShifts: MedicalShift[];
  targetMonth: MonthKey;
  scope: ViewScope;
}

function resolveOpeningAccountBalanceForScope(
  accounts: BankAccount[],
  scope: ViewScope,
  household: Household,
): Cents {
  let total: Cents = 0;
  const { partnerA, partnerB } = resolveHouseholdPartners(household);

  for (const acc of accounts) {
    if (acc.isVaultAccount) continue;
    const bal = acc.initialBalanceCents;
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

function extractDayInMonth(date: ISODate, targetMonth: MonthKey): number | null {
  const match = /^(\d{4}-\d{2})-(\d{2})$/.exec(date.trim());
  if (!match || match[1] !== targetMonth) return null;
  return Number.parseInt(match[2], 10);
}

/**
 * Constrói o fluxo diário de caixa dia a dia no mês para detectar Vales de Caixa (`isCashValley`).
 */
export function buildMonthlyCalendarCashflow({
  household,
  accounts,
  creditCards,
  transactions,
  installments,
  fixedBills,
  medicalShifts,
  targetMonth,
  scope,
}: BuildMonthlyCalendarCashflowParams): MonthlyCalendarCashflowResult {
  const daysInMonth = getDaysInMonth(targetMonth);
  const openingBalanceCents = resolveOpeningAccountBalanceForScope(
    accounts,
    scope,
    household,
  );

  const inflowsByDay = new Map<number, Cents>();
  const outflowsByDay = new Map<number, Cents>();
  const labelsByDay = new Map<number, string[]>();

  const addInflow = (day: number, amount: Cents, label: string) => {
    if (amount <= 0) return;
    inflowsByDay.set(day, safeAdd(inflowsByDay.get(day) ?? 0, amount));
    const labels = labelsByDay.get(day) ?? [];
    labels.push(label);
    labelsByDay.set(day, labels);
  };

  const addOutflow = (day: number, amount: Cents, label: string) => {
    if (amount <= 0) return;
    outflowsByDay.set(day, safeAdd(outflowsByDay.get(day) ?? 0, amount));
    const labels = labelsByDay.get(day) ?? [];
    labels.push(label);
    labelsByDay.set(day, labels);
  };

  // 1. Transações em dinheiro/Pix/débito/boleto/transferência no mês
  for (const tx of transactions) {
    if (tx.monthKey !== targetMonth) continue;
    if (tx.installmentPurchaseId) continue;

    const day = extractDayInMonth(tx.date, targetMonth);
    if (day === null) continue;
    const clampedDay = Math.min(daysInMonth, Math.max(1, day));

    if (tx.type === 'income') {
      const amount = resolveTransactionEffectiveAmountForScope(
        tx,
        scope,
        household,
      );
      addInflow(clampedDay, amount, tx.description);
    } else if (tx.type === 'expense' && tx.paymentMethod !== 'credit') {
      const amount = resolveTransactionEffectiveAmountForScope(
        tx,
        scope,
        household,
      );
      addOutflow(clampedDay, amount, tx.description);
    }
  }

  // 2. Plantões médicos liquidados (na data real) e a receber (na data prevista)
  for (const shift of medicalShifts) {
    if (!shiftMatchesScope(shift, scope, household)) continue;
    if (shift.status === 'scheduled') continue;

    const payoutDate =
      shift.status === 'paid_reconciled'
        ? (shift.actualPaymentDate ?? shift.expectedPaymentDate)
        : shift.expectedPaymentDate;
    const day = extractDayInMonth(payoutDate, targetMonth);
    if (day === null) continue;
    const clampedDay = Math.min(daysInMonth, Math.max(1, day));
    const netAmount = resolveShiftExpectedNetCents(shift);
    addInflow(clampedDay, netAmount, `Plantão ${shift.hospitalName}`);
  }

  // 3. Contas fixas ainda não pagas no seu dia de vencimento
  for (const bill of fixedBills) {
    const status = bill.statusByMonth[targetMonth];
    if (status === 'paid') continue;

    const amount = resolveAmountForScope(
      bill.amountCents,
      bill.scope,
      bill.categoryId,
      scope,
      household,
    );
    if (amount <= 0) continue;

    const dueDay = Math.min(daysInMonth, Math.max(1, Math.trunc(bill.dueDay)));
    addOutflow(dueDay, amount, bill.title);
  }

  // 4. Vencimento das faturas de cartão de crédito no dueDay
  for (const card of creditCards) {
    const summary = buildInvoiceTripartiteSummary({
      creditCards,
      transactions,
      installments,
      targetMonth,
      scope,
      household,
      creditCardId: card.id,
    });
    if (summary.totalInvoiceCents <= 0) continue;

    const dueDay = Math.min(daysInMonth, Math.max(1, Math.trunc(card.dueDay)));
    addOutflow(dueDay, summary.totalInvoiceCents, `Fatura ${card.name}`);
  }

  const days: DailyCashflowPoint[] = [];
  let runningBalance = openingBalanceCents;
  let hasCashValley = false;
  let firstValleyDate: ISODate | null = null;
  let lowestProjectedBalanceCents = openingBalanceCents;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date: ISODate = `${targetMonth}-${String(day).padStart(2, '0')}`;
    const dayOpening = runningBalance;
    const inflowsCents = inflowsByDay.get(day) ?? 0;
    const outflowsCents = outflowsByDay.get(day) ?? 0;
    const projectedBalanceCents = safeSub(
      safeAdd(dayOpening, inflowsCents),
      outflowsCents,
    );
    const isCashValley = projectedBalanceCents < 0;

    if (isCashValley && !hasCashValley) {
      hasCashValley = true;
      firstValleyDate = date;
    }
    if (day === 1 || projectedBalanceCents < lowestProjectedBalanceCents) {
      lowestProjectedBalanceCents = projectedBalanceCents;
    }

    days.push({
      date,
      dayOfMonth: day,
      openingBalanceCents: dayOpening,
      inflowsCents,
      outflowsCents,
      projectedBalanceCents,
      projectedEndBalanceCents: projectedBalanceCents,
      isCashValley,
      eventLabels: labelsByDay.get(day) ?? [],
    });

    runningBalance = projectedBalanceCents;
  }

  return {
    monthKey: targetMonth,
    scope,
    openingBalanceCents,
    days,
    hasCashValley,
    firstValleyDate,
    lowestProjectedBalanceCents,
    closingProjectedBalanceCents: runningBalance,
  };
}
