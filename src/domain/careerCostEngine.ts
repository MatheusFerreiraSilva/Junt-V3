import type {
  CareerCost,
  CareerCostCategory,
  Cents,
  Household,
  MedicalCareerBreakEvenResult,
  MedicalShift,
  MonthKey,
  ViewScope,
} from '../types/finance';
import { safeAdd, safeDivCents, sanitizeNumber } from '../utils/currency';
import { resolveShiftExpectedNetCents } from './shiftsEngine';
import { resolveHouseholdPartners } from './unifiedLedger';

function matchesDoctorScope(
  doctorUid: string,
  scope: ViewScope,
  household: Household,
): boolean {
  if (household.profileMode === 'individual_solo' || scope === 'couple') {
    return true;
  }
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  if (scope === 'partnerA') {
    return partnerA ? doctorUid === partnerA.uid : false;
  }
  return partnerB ? doctorUid === partnerB.uid : false;
}

export interface CalculateCareerBreakEvenParams {
  careerCosts: CareerCost[];
  shifts: MedicalShift[];
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
}

/**
 * Calcula os custos estruturais mensais da carreira médica (CRM, RQE, seguro,
 * contabilidade PJ, pós-graduação, deslocamento) e quantos plantões pagam o break-even.
 */
export function calculateMedicalCareerBreakEven({
  careerCosts,
  shifts,
  targetMonth,
  scope,
  household,
}: CalculateCareerBreakEvenParams): MedicalCareerBreakEvenResult {
  const breakdownByCategory: Record<CareerCostCategory, Cents> = {
    crm_rqe: 0,
    insurance: 0,
    accounting: 0,
    postgrad: 0,
    equipment_transport: 0,
  };

  let totalMonthlyCareerCostCents: Cents = 0;

  for (const cost of careerCosts) {
    if (!cost.isActive) continue;
    if (!matchesDoctorScope(cost.doctorUid, scope, household)) continue;

    const amount = Math.max(
      0,
      Math.round(sanitizeNumber(cost.monthlyEquivalentCents, 0)),
    );
    totalMonthlyCareerCostCents = safeAdd(totalMonthlyCareerCostCents, amount);
    breakdownByCategory[cost.category] = safeAdd(
      breakdownByCategory[cost.category],
      amount,
    );
  }

  const scopeShifts = shifts.filter((s) =>
    matchesDoctorScope(s.doctorUid, scope, household),
  );
  const monthShifts = scopeShifts.filter((s) => s.monthKey === targetMonth);
  const completedOrPaidInMonth = monthShifts.filter(
    (s) => s.status === 'completed_pending' || s.status === 'paid_reconciled',
  );
  const historicalCompletedOrPaid = scopeShifts.filter(
    (s) => s.status === 'completed_pending' || s.status === 'paid_reconciled',
  );

  const referencePool =
    completedOrPaidInMonth.length > 0
      ? completedOrPaidInMonth
      : monthShifts.length > 0
        ? monthShifts
        : historicalCompletedOrPaid.length > 0
          ? historicalCompletedOrPaid
          : scopeShifts;

  let poolNetSum: Cents = 0;
  for (const shift of referencePool) {
    poolNetSum = safeAdd(poolNetSum, resolveShiftExpectedNetCents(shift));
  }

  const averageNetPerShiftCents =
    referencePool.length > 0
      ? safeDivCents(poolNetSum, referencePool.length)
      : 0;

  const minimumShiftsPerMonth =
    totalMonthlyCareerCostCents === 0
      ? 0
      : averageNetPerShiftCents > 0
        ? Math.ceil(totalMonthlyCareerCostCents / averageNetPerShiftCents)
        : 0;

  const completedOrPaidShiftsCount = completedOrPaidInMonth.length;
  const totalMonthHours = completedOrPaidInMonth.reduce(
    (acc, s) => acc + Math.max(0, sanitizeNumber(s.durationHours, 0)),
    0,
  );
  const overheadHoursBase = totalMonthHours > 0 ? totalMonthHours : 120;
  const careerOverheadPerHourCents = safeDivCents(
    totalMonthlyCareerCostCents,
    overheadHoursBase,
  );

  const isBreakEvenReached =
    minimumShiftsPerMonth === 0
      ? true
      : completedOrPaidShiftsCount >= minimumShiftsPerMonth;

  return {
    monthKey: targetMonth,
    scope,
    totalMonthlyCareerCostCents,
    breakdownByCategory,
    averageNetPerShiftCents,
    minimumShiftsPerMonth,
    completedOrPaidShiftsCount,
    careerOverheadPerHourCents,
    isBreakEvenReached,
  };
}
