import type {
  InstallmentPurchase,
  ISODate,
  MonthKey,
  ViewScope,
  VirtualInstallmentOccurrence,
} from '../types/finance';
import { sanitizeNumber, splitInstallmentCents } from '../utils/currency';

/**
 * Interpreta um `MonthKey` (`YYYY-MM`) retornando ano e mês (1..12).
 */
export function parseMonthKey(monthKey: MonthKey): {
  year: number;
  month: number;
} {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) {
    return { year: 2026, month: 1 };
  }
  const year = Number.parseInt(match[1], 10);
  const rawMonth = Number.parseInt(match[2], 10);
  const month = Math.min(12, Math.max(1, rawMonth));
  return { year, month };
}

/**
 * Formata ano e mês (1..12) em `MonthKey` (`YYYY-MM`).
 */
export function formatMonthKey(year: number, month: number): MonthKey {
  const safeYear = Math.trunc(sanitizeNumber(year, 2026));
  const safeMonth = Math.min(12, Math.max(1, Math.trunc(sanitizeNumber(month, 1))));
  return `${String(safeYear).padStart(4, '0')}-${String(safeMonth).padStart(2, '0')}`;
}

/**
 * Soma (ou subtrai) `offset` meses a um `MonthKey`.
 */
export function addMonthsToMonthKey(
  monthKey: MonthKey,
  offset: number,
): MonthKey {
  const { year, month } = parseMonthKey(monthKey);
  const safeOffset = Math.trunc(sanitizeNumber(offset, 0));
  const totalMonths = year * 12 + (month - 1) + safeOffset;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return formatMonthKey(nextYear, nextMonth);
}

/**
 * Calcula a diferença em meses entre `startMonth` e `targetMonth`.
 * Retorna `0` se iguais, positivo se `targetMonth` for posterior, negativo se anterior.
 */
export function diffMonths(
  startMonth: MonthKey,
  targetMonth: MonthKey,
): number {
  const start = parseMonthKey(startMonth);
  const target = parseMonthKey(targetMonth);
  return (target.year - start.year) * 12 + (target.month - start.month);
}

/**
 * Retorna a quantidade real de dias em um `MonthKey` (`28..31`).
 */
export function getDaysInMonth(monthKey: MonthKey): number {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month, 0).getDate();
}

/**
 * Resolve o mês da primeira fatura/parcela considerando o `closingDay` do cartão.
 * Se o dia da compra `DD >= closingDay`, a parcela cai no mês seguinte; caso contrário, no mesmo mês.
 */
export function resolveFirstInstallmentMonth(
  purchaseDate: ISODate,
  closingDay: number,
): MonthKey {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(purchaseDate.trim());
  if (!match) {
    return purchaseDate.slice(0, 7);
  }
  const baseMonth: MonthKey = `${match[1]}-${match[2]}`;
  const purchaseDay = Number.parseInt(match[3], 10);
  const safeClosingDay = Math.min(31, Math.max(1, Math.trunc(sanitizeNumber(closingDay, 1))));

  if (purchaseDay >= safeClosingDay) {
    return addMonthsToMonthKey(baseMonth, 1);
  }
  return baseMonth;
}

/**
 * Projeta dinamicamente a ocorrência virtual de um `InstallmentPurchase` para `targetMonth`.
 * Respeita antecipações (`anticipatedCount`), conservação exata de centavos e tripartição (Lei #3).
 */
export function projectInstallmentForMonth(
  purchase: InstallmentPurchase,
  targetMonth: MonthKey,
): VirtualInstallmentOccurrence | null {
  if (!purchase.isActive) return null;

  const totalCount = Math.trunc(sanitizeNumber(purchase.installmentCount, 0));
  if (totalCount < 1) return null;

  const anticipated = Math.max(
    0,
    Math.trunc(sanitizeNumber(purchase.anticipatedCount, 0)),
  );
  const effectiveMaxInstallment = totalCount - anticipated;
  if (effectiveMaxInstallment < 1) return null;

  const installmentNumber =
    diffMonths(purchase.firstInstallmentMonth, targetMonth) + 1;

  if (installmentNumber < 1 || installmentNumber > effectiveMaxInstallment) {
    return null;
  }

  const installmentParts = splitInstallmentCents(
    purchase.totalAmountCents,
    totalCount,
  );
  const amountCents = installmentParts[installmentNumber - 1] ?? 0;

  return {
    installmentPurchaseId: purchase.id,
    description: purchase.description,
    creditCardId: purchase.creditCardId,
    categoryId: purchase.categoryId,
    monthKey: targetMonth,
    installmentNumber,
    installmentCount: totalCount,
    amountCents,
    layer: installmentNumber === 1 ? 'new_installment' : 'old_installment',
    paidByUid: purchase.paidByUid,
    scope: purchase.scope,
  };
}

export interface ProjectInstallmentsOptions {
  creditCardId?: string;
  scope?: ViewScope;
  memberUid?: string;
}

/**
 * Projeta todas as parcelas virtuais ativas para uma competência `targetMonth`.
 */
export function projectAllInstallmentsForMonth(
  purchases: InstallmentPurchase[],
  targetMonth: MonthKey,
  options: ProjectInstallmentsOptions = {},
): VirtualInstallmentOccurrence[] {
  const { creditCardId, scope, memberUid } = options;
  const occurrences: VirtualInstallmentOccurrence[] = [];

  for (const purchase of purchases) {
    if (creditCardId && creditCardId !== 'all' && purchase.creditCardId !== creditCardId) {
      continue;
    }
    if (scope && purchase.scope !== scope) {
      continue;
    }
    if (memberUid && purchase.paidByUid !== memberUid) {
      continue;
    }

    const projected = projectInstallmentForMonth(purchase, targetMonth);
    if (projected) {
      occurrences.push(projected);
    }
  }

  return occurrences;
}
