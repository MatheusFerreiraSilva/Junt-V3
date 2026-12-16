import type {
  BasisPoints,
  Cents,
  HouseholdSettings,
  MedicalContractRegime,
  MedicalTaxProfile,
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

export const SIMPLES_NACIONAL_RBT12_CEILING_CENTS: Cents = 480_000_000; // R$ 4.800.000,00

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

// ============================================================================
// ORÁCULO FISCAL HÍBRIDO PF/PJ (ETAPA V2-09 — LEI INVIOLÁVEL #15)
// ============================================================================

export interface HybridShiftTaxCalculation {
  regimeUsed: MedicalContractRegime;
  effectiveTaxRateBps: BasisPoints;
  taxReservedCents: Cents;
  deductibleBaseReductionCents: Cents;
  netShiftCents: Cents;
  annualLimitUtilizationPercent: number;
  warnings: string[];
}

export interface CalculateHybridMedicalShiftTaxParams {
  grossAmountCents: Cents;
  hospitalId?: string;
  hospitalName?: string;
  profiles?: MedicalTaxProfile[];
  fallbackTaxRatePercent: number;
  deductionsOrGlosasCents?: Cents;
}

interface IrpfBracket {
  maxBaseCents: Cents;
  rateBps: BasisPoints;
  deductionCents: Cents;
}

const IRPF_MONTHLY_BRACKETS: readonly IrpfBracket[] = [
  { maxBaseCents: 225_920, rateBps: 0, deductionCents: 0 },
  { maxBaseCents: 282_665, rateBps: 750, deductionCents: 16_944 },
  { maxBaseCents: 375_105, rateBps: 1500, deductionCents: 38_144 },
  { maxBaseCents: 466_468, rateBps: 2250, deductionCents: 66_277 },
  { maxBaseCents: Number.MAX_SAFE_INTEGER, rateBps: 2750, deductionCents: 89_600 },
];

interface SimplesBracket {
  maxRbt12Cents: Cents;
  nominalBps: BasisPoints;
  parcelDeductionCents: Cents;
}

const SIMPLES_ANEXO_III_BRACKETS: readonly SimplesBracket[] = [
  { maxRbt12Cents: 18_000_000, nominalBps: 600, parcelDeductionCents: 0 },
  { maxRbt12Cents: 36_000_000, nominalBps: 1120, parcelDeductionCents: 936_000 },
  { maxRbt12Cents: 72_000_000, nominalBps: 1350, parcelDeductionCents: 1_764_000 },
  { maxRbt12Cents: 180_000_000, nominalBps: 1600, parcelDeductionCents: 3_564_000 },
  { maxRbt12Cents: 360_000_000, nominalBps: 2100, parcelDeductionCents: 12_564_000 },
  { maxRbt12Cents: SIMPLES_NACIONAL_RBT12_CEILING_CENTS, nominalBps: 3300, parcelDeductionCents: 64_800_000 },
];

const SIMPLES_ANEXO_V_BRACKETS: readonly SimplesBracket[] = [
  { maxRbt12Cents: 18_000_000, nominalBps: 1550, parcelDeductionCents: 0 },
  { maxRbt12Cents: 36_000_000, nominalBps: 1800, parcelDeductionCents: 450_000 },
  { maxRbt12Cents: 72_000_000, nominalBps: 1950, parcelDeductionCents: 990_000 },
  { maxRbt12Cents: 180_000_000, nominalBps: 2050, parcelDeductionCents: 1_710_000 },
  { maxRbt12Cents: 360_000_000, nominalBps: 2300, parcelDeductionCents: 6_210_000 },
  { maxRbt12Cents: SIMPLES_NACIONAL_RBT12_CEILING_CENTS, nominalBps: 3050, parcelDeductionCents: 54_000_000 },
];

function mapTaxRegimeToContractRegime(
  regime: TaxRegimeType,
): MedicalContractRegime {
  switch (regime) {
    case 'pf_carne_leao':
      return 'pf_carne_leao';
    case 'pj_simples_iii':
      return 'pj_simples_anexo3';
    case 'pj_simples_v':
      return 'pj_simples_anexo5';
    case 'pj_lucro_presumido':
      return 'pj_lucro_presumido';
    default:
      return 'pj_simples_anexo3';
  }
}

function computeSimplesEffectiveBps(
  rbt12Cents: Cents,
  brackets: readonly SimplesBracket[],
): BasisPoints {
  const safeRbt = Math.max(0, Math.round(sanitizeNumber(rbt12Cents, 0)));
  if (safeRbt <= 0) {
    return brackets[0].nominalBps;
  }

  const matched =
    brackets.find((b) => safeRbt <= b.maxRbt12Cents) ??
    brackets[brackets.length - 1];

  const effectiveFloat =
    ((safeRbt * matched.nominalBps) / 10000 - matched.parcelDeductionCents) /
    safeRbt;

  return Math.min(3500, Math.max(0, Math.round(effectiveFloat * 10000)));
}

function computeIrpfCarneLeaoCents(taxableBaseCents: Cents): Cents {
  const safeBase = Math.max(0, Math.round(sanitizeNumber(taxableBaseCents, 0)));
  if (safeBase <= 0) return 0;

  const bracket =
    IRPF_MONTHLY_BRACKETS.find((b) => safeBase <= b.maxBaseCents) ??
    IRPF_MONTHLY_BRACKETS[IRPF_MONTHLY_BRACKETS.length - 1];

  const grossTaxCents = Math.round((safeBase * bracket.rateBps) / 10000);
  return Math.max(0, grossTaxCents - bracket.deductionCents);
}

function resolveMatchingTaxProfile(
  profiles: MedicalTaxProfile[] | undefined,
  hospitalId?: string,
  hospitalName?: string,
): {
  profile: MedicalTaxProfile | null;
  regimeOverride: TaxRegimeType | null;
} {
  if (!profiles || profiles.length === 0) {
    return { profile: null, regimeOverride: null };
  }

  const normalizedHospitalId = hospitalId?.trim().toLowerCase();
  const normalizedHospitalName = hospitalName?.trim().toLowerCase();

  // 1. Perfil dedicado explicitamente ao hospital/vínculo
  for (const p of profiles) {
    if (
      normalizedHospitalId &&
      p.id.trim().toLowerCase() === normalizedHospitalId
    ) {
      return { profile: p, regimeOverride: null };
    }
    if (
      p.hospitalName &&
      ((normalizedHospitalName &&
        p.hospitalName.trim().toLowerCase() === normalizedHospitalName) ||
        (normalizedHospitalId &&
          p.hospitalName.trim().toLowerCase() === normalizedHospitalId))
    ) {
      return { profile: p, regimeOverride: null };
    }
  }

  // 2. Perfil com override explícito no mapa hospitalRegimeOverrides
  for (const p of profiles) {
    const overrides = p.hospitalRegimeOverrides;
    if (!overrides) continue;

    if (hospitalId && overrides[hospitalId]) {
      return { profile: p, regimeOverride: overrides[hospitalId] };
    }
    if (hospitalName && overrides[hospitalName]) {
      return { profile: p, regimeOverride: overrides[hospitalName] };
    }

    for (const [key, val] of Object.entries(overrides)) {
      const kNorm = key.trim().toLowerCase();
      if (
        (normalizedHospitalId && kNorm === normalizedHospitalId) ||
        (normalizedHospitalName && kNorm === normalizedHospitalName)
      ) {
        return { profile: p, regimeOverride: val };
      }
    }
  }

  return { profile: profiles[0] ?? null, regimeOverride: null };
}

/**
 * Oráculo Tributário Híbrido PF/PJ para plantões médicos (Lei Inviolável #15).
 * Opera exclusivamente em centavos inteiros (`Cents`) e basis points (`BasisPoints`).
 */
export function calculateHybridMedicalShiftTax({
  grossAmountCents,
  hospitalId,
  hospitalName,
  profiles,
  fallbackTaxRatePercent,
  deductionsOrGlosasCents = 0,
}: CalculateHybridMedicalShiftTaxParams): HybridShiftTaxCalculation {
  const safeGross = Math.max(
    0,
    Math.round(sanitizeNumber(grossAmountCents, 0)),
  );
  const safeGlosas = Math.max(
    0,
    Math.round(sanitizeNumber(deductionsOrGlosasCents, 0)),
  );
  const warnings: string[] = [];

  const { profile, regimeOverride } = resolveMatchingTaxProfile(
    profiles,
    hospitalId,
    hospitalName,
  );

  // Fallback puro quando não há perfil tributário híbrido cadastrado
  if (!profile) {
    const clampedRatePercent = Math.min(
      100,
      Math.max(0, sanitizeNumber(fallbackTaxRatePercent, 6)),
    );
    const effectiveTaxRateBps = Math.round(clampedRatePercent * 100);
    const taxReservedCents = Math.round(
      (safeGross * effectiveTaxRateBps) / 10000,
    );
    const netShiftCents = Math.max(
      0,
      safeSub(safeSub(safeGross, taxReservedCents), safeGlosas),
    );

    const inferredRegime: MedicalContractRegime =
      effectiveTaxRateBps >= 2000
        ? 'pf_carne_leao'
        : effectiveTaxRateBps >= 1450
          ? 'pj_simples_anexo5'
          : effectiveTaxRateBps >= 1000
            ? 'pj_lucro_presumido'
            : 'pj_simples_anexo3';

    return {
      regimeUsed: inferredRegime,
      effectiveTaxRateBps,
      taxReservedCents,
      deductibleBaseReductionCents: 0,
      netShiftCents,
      annualLimitUtilizationPercent: 0,
      warnings,
    };
  }

  let regimeUsed: MedicalContractRegime = regimeOverride
    ? mapTaxRegimeToContractRegime(regimeOverride)
    : (profile.contractRegime ??
      mapTaxRegimeToContractRegime(profile.primaryRegime));

  const rbt12Cents = Math.max(
    0,
    Math.round(sanitizeNumber(profile.rolling12MonthsPjRevenueCents, 0)),
  );
  const annualLimitUtilizationPercent =
    regimeUsed === 'pf_carne_leao'
      ? 0
      : Number(
          ((rbt12Cents / SIMPLES_NACIONAL_RBT12_CEILING_CENTS) * 100).toFixed(
            1,
          ),
        );

  const hasCustomOverrideBps =
    typeof profile.customRateBps === 'number' &&
    Number.isFinite(profile.customRateBps) &&
    (profile.primaryRegime === 'custom' || regimeOverride === 'custom');

  if (regimeUsed === 'pf_carne_leao') {
    const monthlyDeductions = Math.max(
      0,
      Math.round(sanitizeNumber(profile.pfMonthlyDeductionsCents, 0)),
    );
    const deductibleBaseReductionCents = Math.min(safeGross, monthlyDeductions);
    const taxableBaseCents = safeSub(safeGross, deductibleBaseReductionCents);

    let taxReservedCents = hasCustomOverrideBps
      ? Math.round(
          (taxableBaseCents *
            Math.min(2750, Math.max(0, Math.round(profile.customRateBps!)))) /
            10000,
        )
      : computeIrpfCarneLeaoCents(taxableBaseCents);

    taxReservedCents = Math.min(safeGross, Math.max(0, taxReservedCents));

    const effectiveTaxRateBps =
      safeGross > 0
        ? Math.min(2750, Math.round((taxReservedCents * 10000) / safeGross))
        : 0;

    if (effectiveTaxRateBps >= 2000) {
      warnings.push(
        'Alíquota efetiva do Carnê-Leão PF acima de 20%: avalie redirecionar esta escala para PJ (Anexo III) ou lançar deduções no Livro-Caixa.',
      );
    }

    const netShiftCents = Math.max(
      0,
      safeSub(safeSub(safeGross, taxReservedCents), safeGlosas),
    );

    return {
      regimeUsed,
      effectiveTaxRateBps,
      taxReservedCents,
      deductibleBaseReductionCents,
      netShiftCents,
      annualLimitUtilizationPercent: 0,
      warnings,
    };
  }

  // Regimes PJ (Simples Nacional Anexos III/V e Lucro Presumido)
  const factorR = Math.max(
    0,
    Math.min(100, sanitizeNumber(profile.pjFactorRRatioPercent, 28)),
  );

  if (regimeUsed === 'pj_simples_anexo3' && factorR < 28) {
    regimeUsed = 'pj_simples_anexo5';
    warnings.push(
      `Fator R em ${factorR}% (abaixo de 28%): plantão reenquadrado no Anexo V com alíquota superior.`,
    );
  } else if (
    regimeUsed === 'pj_simples_anexo5' &&
    factorR >= 24 &&
    factorR < 28
  ) {
    warnings.push(
      `Fator R em ${factorR}%: ajuste de pró-labore até 28% libera tributação menor pelo Anexo III.`,
    );
  }

  if (
    (regimeUsed === 'pj_simples_anexo3' || regimeUsed === 'pj_simples_anexo5') &&
    annualLimitUtilizationPercent >= 80
  ) {
    warnings.push(
      `Faturamento PJ acumulado 12m (RBT12) atingiu ${annualLimitUtilizationPercent.toFixed(1)}% do teto anual do Simples Nacional (R$ 4,8M).`,
    );
  }

  let effectiveTaxRateBps: BasisPoints;
  if (hasCustomOverrideBps) {
    effectiveTaxRateBps = Math.min(
      5000,
      Math.max(0, Math.round(profile.customRateBps!)),
    );
  } else if (regimeUsed === 'pj_simples_anexo3') {
    effectiveTaxRateBps = computeSimplesEffectiveBps(
      rbt12Cents,
      SIMPLES_ANEXO_III_BRACKETS,
    );
  } else if (regimeUsed === 'pj_simples_anexo5') {
    effectiveTaxRateBps = computeSimplesEffectiveBps(
      rbt12Cents,
      SIMPLES_ANEXO_V_BRACKETS,
    );
  } else {
    // Lucro Presumido médico padrão (11,33% = 1133 bps) ou customRateBps
    effectiveTaxRateBps =
      typeof profile.customRateBps === 'number' &&
      Number.isFinite(profile.customRateBps)
        ? Math.min(5000, Math.max(0, Math.round(profile.customRateBps)))
        : 1133;
  }

  const taxReservedCents = Math.min(
    safeGross,
    Math.max(0, Math.round((safeGross * effectiveTaxRateBps) / 10000)),
  );
  const netShiftCents = Math.max(
    0,
    safeSub(safeSub(safeGross, taxReservedCents), safeGlosas),
  );

  return {
    regimeUsed,
    effectiveTaxRateBps,
    taxReservedCents,
    deductibleBaseReductionCents: 0,
    netShiftCents,
    annualLimitUtilizationPercent,
    warnings,
  };
}

