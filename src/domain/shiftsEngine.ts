import type {
  Cents,
  HospitalStats,
  Household,
  ISODate,
  MedicalShift,
  MonthlyShiftsSummary,
  MonthKey,
  ViewScope,
} from '../types/finance';
import {
  safeAdd,
  safeDivCents,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import { resolveHouseholdPartners } from './unifiedLedger';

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

export function resolveShiftExpectedNetCents(shift: MedicalShift): Cents {
  if (
    shift.status === 'paid_reconciled' &&
    typeof shift.netReceivedCents === 'number' &&
    Number.isFinite(shift.netReceivedCents)
  ) {
    return Math.max(0, Math.round(shift.netReceivedCents));
  }
  return Math.max(
    0,
    safeSub(
      safeSub(shift.grossAmountCents, shift.taxReservedCents),
      shift.deductionsOrGlosasCents,
    ),
  );
}

function diffCalendarDays(startDate: ISODate, endDate: ISODate): number {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate.trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endDate.trim());
  if (!m1 || !m2) return 0;

  const t1 = Date.UTC(
    Number.parseInt(m1[1], 10),
    Number.parseInt(m1[2], 10) - 1,
    Number.parseInt(m1[3], 10),
  );
  const t2 = Date.UTC(
    Number.parseInt(m2[1], 10),
    Number.parseInt(m2[2], 10) - 1,
    Number.parseInt(m2[3], 10),
  );
  return Math.round((t2 - t1) / 86_400_000);
}

export interface SummarizeMedicalShiftsParams {
  shifts: MedicalShift[];
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
}

/**
 * Resume os plantões do mês respeitando estritamente a separação Competência vs. Caixa (Lei #6).
 */
export function summarizeMedicalShiftsForMonth({
  shifts,
  targetMonth,
  scope,
  household,
}: SummarizeMedicalShiftsParams): MonthlyShiftsSummary {
  let totalShiftsCount = 0;
  let producedGrossCents: Cents = 0;
  let producedNetExpectedCents: Cents = 0;

  let paidReconciledCount = 0;
  let receivedNetCents: Cents = 0;
  let taxVaultLockedCents: Cents = 0;

  let pendingReceivableCount = 0;
  let pendingNetCents: Cents = 0;

  let scheduledCount = 0;
  let scheduledGrossCents: Cents = 0;
  let scheduledNetExpectedCents: Cents = 0;

  let totalHoursWorked = 0;

  for (const shift of shifts) {
    if (shift.monthKey !== targetMonth) continue;
    if (!shiftMatchesScope(shift, scope, household)) continue;

    const netCents = resolveShiftExpectedNetCents(shift);
    const hours = Math.max(0, sanitizeNumber(shift.durationHours, 0));

    totalShiftsCount += 1;
    producedGrossCents = safeAdd(producedGrossCents, shift.grossAmountCents);
    producedNetExpectedCents = safeAdd(producedNetExpectedCents, netCents);
    totalHoursWorked += hours;

    if (shift.status === 'paid_reconciled') {
      paidReconciledCount += 1;
      receivedNetCents = safeAdd(receivedNetCents, netCents);
      taxVaultLockedCents = safeAdd(taxVaultLockedCents, shift.taxReservedCents);
    } else if (shift.status === 'completed_pending') {
      pendingReceivableCount += 1;
      pendingNetCents = safeAdd(pendingNetCents, netCents);
    } else {
      scheduledCount += 1;
      scheduledGrossCents = safeAdd(
        scheduledGrossCents,
        shift.grossAmountCents,
      );
      scheduledNetExpectedCents = safeAdd(scheduledNetExpectedCents, netCents);
    }
  }

  const averageNetHourlyCents =
    totalHoursWorked > 0
      ? safeDivCents(producedNetExpectedCents, totalHoursWorked)
      : 0;

  return {
    monthKey: targetMonth,
    scope,
    totalShiftsCount,
    producedGrossCents,
    producedNetExpectedCents,
    paidReconciledCount,
    receivedNetCents,
    taxVaultLockedCents,
    pendingReceivableCount,
    pendingNetCents,
    scheduledCount,
    scheduledGrossCents,
    scheduledNetExpectedCents,
    totalHoursWorked,
    averageNetHourlyCents,
  };
}

/**
 * Ranking de pontualidade, prazo médio de repasse (D+X), glosas e valor/hora por hospital.
 */
export function buildHospitalScoreboard(
  shifts: MedicalShift[],
  referenceDate?: ISODate,
): HospitalStats[] {
  const groups = new Map<
    string,
    { displayName: string; shifts: MedicalShift[] }
  >();

  for (const shift of shifts) {
    const normalized = shift.hospitalName.trim().replace(/\s+/g, ' ');
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    const existing = groups.get(key);
    if (existing) {
      existing.shifts.push(shift);
    } else {
      groups.set(key, { displayName: normalized, shifts: [shift] });
    }
  }

  const scoreboard: HospitalStats[] = [];

  for (const group of groups.values()) {
    const totalShifts = group.shifts.length;
    let sumGrossCents: Cents = 0;
    let sumGlosaCents: Cents = 0;
    let sumNetCents: Cents = 0;
    let sumHours = 0;
    let pendingAmountCents: Cents = 0;

    let paidCount = 0;
    let paidDaysSum = 0;
    let expectedDaysSum = 0;
    let delayedCount = 0;
    let delayEvaluatedCount = 0;

    for (const shift of group.shifts) {
      const net = resolveShiftExpectedNetCents(shift);
      sumGrossCents = safeAdd(sumGrossCents, shift.grossAmountCents);
      sumGlosaCents = safeAdd(sumGlosaCents, shift.deductionsOrGlosasCents);
      sumNetCents = safeAdd(sumNetCents, net);
      sumHours += Math.max(0, sanitizeNumber(shift.durationHours, 0));

      expectedDaysSum += Math.max(
        0,
        diffCalendarDays(shift.date, shift.expectedPaymentDate),
      );

      if (shift.status === 'paid_reconciled') {
        const paidDate = shift.actualPaymentDate ?? shift.expectedPaymentDate;
        paidCount += 1;
        paidDaysSum += Math.max(0, diffCalendarDays(shift.date, paidDate));
        delayEvaluatedCount += 1;
        if (paidDate > shift.expectedPaymentDate) {
          delayedCount += 1;
        }
      } else if (shift.status === 'completed_pending') {
        pendingAmountCents = safeAdd(pendingAmountCents, net);
        if (referenceDate && shift.expectedPaymentDate < referenceDate) {
          delayEvaluatedCount += 1;
          delayedCount += 1;
        }
      }
    }

    const averagePayoutDays =
      paidCount > 0
        ? Math.round(paidDaysSum / paidCount)
        : Math.round(expectedDaysSum / Math.max(1, totalShifts));

    const delayRatePercent =
      delayEvaluatedCount > 0
        ? Math.round((delayedCount / delayEvaluatedCount) * 1000) / 10
        : 0;

    const glosaRatePercent =
      sumGrossCents > 0
        ? Math.round((sumGlosaCents / sumGrossCents) * 1000) / 10
        : 0;

    const averageNetHourlyCents =
      sumHours > 0 ? safeDivCents(sumNetCents, sumHours) : 0;

    scoreboard.push({
      hospitalName: group.displayName,
      totalShifts,
      averagePayoutDays,
      delayRatePercent,
      glosaRatePercent,
      averageNetHourlyCents,
      pendingAmountCents,
    });
  }

  scoreboard.sort((a, b) => {
    if (a.delayRatePercent !== b.delayRatePercent) {
      return a.delayRatePercent - b.delayRatePercent;
    }
    if (a.glosaRatePercent !== b.glosaRatePercent) {
      return a.glosaRatePercent - b.glosaRatePercent;
    }
    if (b.averageNetHourlyCents !== a.averageNetHourlyCents) {
      return b.averageNetHourlyCents - a.averageNetHourlyCents;
    }
    return b.totalShifts - a.totalShifts;
  });

  return scoreboard;
}
