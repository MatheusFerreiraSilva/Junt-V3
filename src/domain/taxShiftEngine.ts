import type {
  Cents,
  HouseholdSettings,
  ShiftTaxBreakdown,
  TaxRegimeType,
} from '../types/finance';
import {
  safeDivCents,
  safeMulPercent,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';

export const DEFAULT_TAX_RATES_BY_REGIME: Record<TaxRegimeType, number> = {
  pf_carne_leao: 0.275,
  pj_simples_iii: 0.06,
  pj_simples_v: 0.155,
  pj_lucro_presumido: 0.1133,
  custom: 0.1,
};

/**
 * Resolve a alíquota efetiva de imposto (entre 0 e 1) segundo o regime tributário
 * configurado no household ou uma taxa explícita de sobrescrita.
 */
export function resolveEffectiveTaxRate(
  settings: HouseholdSettings,
  overrideRate?: number,
): number {
  if (typeof overrideRate === 'number' && Number.isFinite(overrideRate)) {
    return Math.min(1, Math.max(0, sanitizeNumber(overrideRate, 0)));
  }

  if (settings.taxRegime === 'custom') {
    return Math.min(
      1,
      Math.max(0, sanitizeNumber(settings.customTaxRate, 0.1)),
    );
  }

  return DEFAULT_TAX_RATES_BY_REGIME[settings.taxRegime] ?? 0.1;
}

export interface CalculateShiftNetBreakdownParams {
  grossAmountCents: Cents;
  durationHours: number;
  taxRate: number;
  deductionsOrGlosasCents?: Cents;
}

/**
 * Calcula a retenção tributária, glosas/deduções, líquido esperado e valor-hora líquido
 * de um plantão ou procedimento médico em centavos inteiros.
 */
export function calculateShiftNetBreakdown({
  grossAmountCents,
  durationHours,
  taxRate,
  deductionsOrGlosasCents = 0,
}: CalculateShiftNetBreakdownParams): ShiftTaxBreakdown {
  const safeGross = Math.max(
    0,
    Math.round(sanitizeNumber(grossAmountCents, 0)),
  );
  const safeGlosas = Math.max(
    0,
    Math.round(sanitizeNumber(deductionsOrGlosasCents, 0)),
  );
  const safeRate = Math.min(1, Math.max(0, sanitizeNumber(taxRate, 0)));
  const safeHours = Math.max(1, sanitizeNumber(durationHours, 1));

  const taxReservedCents = safeMulPercent(safeGross, safeRate);
  const netAmountCents = Math.max(
    0,
    safeSub(safeSub(safeGross, taxReservedCents), safeGlosas),
  );
  const netHourlyRateCents = safeDivCents(netAmountCents, safeHours);

  return {
    grossAmountCents: safeGross,
    taxReservedCents,
    deductionsOrGlosasCents: safeGlosas,
    netAmountCents,
    netHourlyRateCents,
  };
}
