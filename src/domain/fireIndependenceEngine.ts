/**
 * Motor Matemático Puro — Protocolo 13: Independência Financeira ("Liberdade")
 * Etapa V2-26 do Roadmap V2 do "Juntô".
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero `localStorage`, zero `Date.now()`.
 * - Toda interface monetária pública opera em centavos inteiros seguros (`Cents`).
 * - Toda taxa/peso percentual opera em basis points (`Bps`, `10000 === 100%`).
 * - Capitalização composta geométrica mensal (`(1 + r_a)^(1/12) - 1`), nunca `r_a / 12`.
 * - Convenção: aporte aplicado ao final de cada mês após capitalização do saldo.
 * - Teto rígido de horizonte: `MAX_FIRE_MONTHS = 1200` (100 anos).
 */

import {
  BPS_TOTAL,
  type Bps,
  type Cents,
  type FireHorizonSettings,
} from '../types/fire';

export const MAX_FIRE_MONTHS = 1200 as const;
export const MIN_SAFE_SWR_BPS = 100 as const;
export const MAX_SAFE_SWR_BPS = 1000 as const;
export const ONE_MILLION_CENTS = 100_000_000 as const;
export const MAX_CONTRIBUTION_STEPS = 3 as const;

/** Normaliza para inteiro seguro sem `-0`, `NaN` ou `Infinity`. */
function safeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded === 0 || Object.is(rounded, -0)) return 0;
  if (!Number.isSafeInteger(rounded)) {
    return rounded > 0 ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER;
  }
  return rounded;
}

function safeNonNegInt(value: number): Cents {
  return Math.max(0, safeInt(value));
}

function clampSwrBps(swrBps: Bps): Bps {
  if (!Number.isFinite(swrBps) || swrBps <= 0) return 400;
  return Math.min(MAX_SAFE_SWR_BPS, Math.max(MIN_SAFE_SWR_BPS, safeInt(swrBps)));
}

function clampAnnualRateBps(bps: Bps): Bps {
  if (!Number.isFinite(bps)) return 0;
  return Math.max(-9999, Math.min(50000, safeInt(bps)));
}

// ============================================================================
// 1. Conversão Composta & Equação de Fisher
// ============================================================================

/**
 * Converte taxa anual em basis points para taxa mensal composta equivalente.
 * Ex.: `500 bps` (`5% a.a.`) -> `(1.05)^(1/12) - 1 ≈ 0.0040741238`.
 */
export function annualBpsToMonthlyRate(bps: Bps): number {
  if (!Number.isFinite(bps)) return 0;
  const safeBps = clampAnnualRateBps(bps);
  if (safeBps === 0) return 0;
  const result = Math.pow(1 + safeBps / BPS_TOTAL, 1 / 12) - 1;
  if (!Number.isFinite(result) || result === 0) return 0;
  return result;
}

/**
 * Equação exata de Fisher em basis points:
 * `1 + i_nominal = (1 + r_real) * (1 + inflação)`.
 */
export function computeNominalAnnualRateBps(
  realReturnBps: Bps,
  inflationBps: Bps,
): Bps {
  const safeReal = clampAnnualRateBps(realReturnBps) / BPS_TOTAL;
  const safeInf = clampAnnualRateBps(inflationBps) / BPS_TOTAL;
  return safeInt(((1 + safeReal) * (1 + safeInf) - 1) * BPS_TOTAL);
}

/**
 * Converte um valor em poder de compra de hoje (`realCents`) para valor nominal futuro.
 */
export function convertRealToNominalCents(
  realCents: Cents,
  inflationBps: Bps,
  monthsElapsed: number,
): Cents {
  const safeReal = safeInt(realCents);
  if (safeReal === 0) return 0;
  const safeMonths = Math.max(0, Number.isFinite(monthsElapsed) ? monthsElapsed : 0);
  if (safeMonths === 0) return safeReal;
  const safeInf = clampAnnualRateBps(inflationBps) / BPS_TOTAL;
  return safeInt(safeReal * Math.pow(1 + safeInf, safeMonths / 12));
}

/**
 * Margem real de segurança Δ = retorno real líquido esperado − taxa de retirada (SWR).
 * Ex.: `500 - 400 = +100 bps`, `500 - 350 = +150 bps`.
 */
export function computeRealMarginDeltaBps(
  expectedRealReturnBps: Bps,
  swrBps: Bps,
): Bps {
  return safeInt(clampAnnualRateBps(expectedRealReturnBps) - clampSwrBps(swrBps));
}

// ============================================================================
// 2. Número FIRE & Renda Desbloqueada
// ============================================================================

export function computeFireNumberCents(
  monthlyExpenseCents: Cents,
  swrBps: Bps,
): Cents {
  const safeExpense = safeNonNegInt(monthlyExpenseCents);
  if (safeExpense <= 0) return 0;
  const safeSwr = clampSwrBps(swrBps);
  return safeNonNegInt((safeExpense * 12 * BPS_TOTAL) / safeSwr);
}

export function computeUnlockedMonthlyIncomeCents(
  currentBalanceCents: Cents,
  swrBps: Bps,
): Cents {
  const safeBalance = safeNonNegInt(currentBalanceCents);
  if (safeBalance <= 0) return 0;
  const safeSwr = clampSwrBps(swrBps);
  return safeNonNegInt((safeBalance * safeSwr) / (12 * BPS_TOTAL));
}

export function computeFireProgressBps(
  currentBalanceCents: Cents,
  fireNumberCents: Cents,
): Bps {
  const safeTarget = safeNonNegInt(fireNumberCents);
  if (safeTarget <= 0) return 0;
  const safeBalance = safeNonNegInt(currentBalanceCents);
  return safeNonNegInt((safeBalance * BPS_TOTAL) / safeTarget);
}

export interface FireTierSummary {
  monthlyExpenseCents: Cents;
  fireNumberCents: Cents;
  unlockedMonthlyIncomeCents: Cents;
  progressBps: Bps;
  remainingCents: Cents;
  isReached: boolean;
  isConfigured: boolean;
}

export interface FireTiersSnapshot {
  essential: FireTierSummary;
  target: FireTierSummary;
  comfort: FireTierSummary;
}

function buildTierSummary(
  monthlyExpenseCents: Cents,
  swrBps: Bps,
  currentBalanceCents: Cents,
): FireTierSummary {
  const safeExpense = safeNonNegInt(monthlyExpenseCents);
  const safeBalance = safeNonNegInt(currentBalanceCents);
  const isConfigured = safeExpense > 0;
  const fireNumberCents = isConfigured
    ? computeFireNumberCents(safeExpense, swrBps)
    : 0;
  const unlockedMonthlyIncomeCents = computeUnlockedMonthlyIncomeCents(
    safeBalance,
    swrBps,
  );
  const progressBps = isConfigured
    ? computeFireProgressBps(safeBalance, fireNumberCents)
    : 0;
  const remainingCents = isConfigured
    ? Math.max(0, fireNumberCents - safeBalance)
    : 0;
  return {
    monthlyExpenseCents: safeExpense,
    fireNumberCents,
    unlockedMonthlyIncomeCents,
    progressBps,
    remainingCents,
    isReached: isConfigured && safeBalance >= fireNumberCents,
    isConfigured,
  };
}

/**
 * Resolve os 3 degraus de padrão de vida (`essential`, `target`, `comfort`).
 * Se `essentialMonthlySpendCents` ou `comfortMonthlySpendCents` não estiverem definidos,
 * deriva defaults conservadores transparentes (`75%` e `130%` de `monthlyTargetSpendCents`).
 */
export function computeAllFireTiers(
  settings: FireHorizonSettings,
  currentBalanceCents: Cents,
): FireTiersSnapshot {
  const targetMonthly = safeNonNegInt(settings.monthlyTargetSpendCents);
  const essentialMonthly =
    settings.essentialMonthlySpendCents !== undefined
      ? safeNonNegInt(settings.essentialMonthlySpendCents)
      : targetMonthly > 0
        ? safeNonNegInt(targetMonthly * 0.75)
        : 0;
  const comfortMonthly =
    settings.comfortMonthlySpendCents !== undefined
      ? safeNonNegInt(settings.comfortMonthlySpendCents)
      : targetMonthly > 0
        ? safeNonNegInt(targetMonthly * 1.3)
        : 0;

  return {
    essential: buildTierSummary(essentialMonthly, settings.swrBps, currentBalanceCents),
    target: buildTierSummary(targetMonthly, settings.swrBps, currentBalanceCents),
    comfort: buildTierSummary(comfortMonthly, settings.swrBps, currentBalanceCents),
  };
}

// ============================================================================
// 3. Coast FIRE ("Piloto Automático")
// ============================================================================

export interface CoastFireTargetInput {
  fireNumberCents: Cents;
  yearsToRetirement: number;
  expectedRealReturnBps: Bps;
  currentBalanceCents: Cents;
}

export interface CoastFireTargetResult {
  isConfigured: boolean;
  coastNumberCents: Cents;
  remainingToCoastCents: Cents;
  isCoastReached: boolean;
  progressBps: Bps;
  yearsUntilFireIfStopped: number | null;
}

export function computeCoastFireTarget(
  params: CoastFireTargetInput,
): CoastFireTargetResult {
  const targetCents = safeNonNegInt(params.fireNumberCents);
  const currentCents = safeNonNegInt(params.currentBalanceCents);
  const years = Number.isFinite(params.yearsToRetirement)
    ? Math.max(0, params.yearsToRetirement)
    : 0;
  const rateBps = clampAnnualRateBps(params.expectedRealReturnBps);

  if (targetCents <= 0) {
    return {
      isConfigured: false,
      coastNumberCents: 0,
      remainingToCoastCents: 0,
      isCoastReached: false,
      progressBps: 0,
      yearsUntilFireIfStopped: null,
    };
  }

  let coastNumberCents: Cents;
  if (years <= 0 || rateBps === 0) {
    coastNumberCents = targetCents;
  } else {
    const rAnnual = rateBps / BPS_TOTAL;
    coastNumberCents = safeNonNegInt(targetCents / Math.pow(1 + rAnnual, years));
  }

  const remainingToCoastCents = Math.max(0, coastNumberCents - currentCents);
  const isCoastReached = currentCents >= coastNumberCents;
  const progressBps = computeFireProgressBps(currentCents, coastNumberCents);

  let yearsUntilFireIfStopped: number | null = null;
  if (currentCents >= targetCents) {
    yearsUntilFireIfStopped = 0;
  } else if (rateBps > 0 && currentCents > 0) {
    const sim = simulateTimeToFire({
      initialBalanceCents: currentCents,
      targetFireNumberCents: targetCents,
      baseMonthlyContributionCents: 0,
      expectedRealReturnBps: rateBps,
      expectedInflationBps: 0,
      maxMonths: MAX_FIRE_MONTHS,
    });
    if (sim.monthsToTarget !== null) {
      yearsUntilFireIfStopped = Math.round((sim.monthsToTarget / 12) * 10) / 10;
    }
  }

  return {
    isConfigured: true,
    coastNumberCents,
    remainingToCoastCents,
    isCoastReached,
    progressBps,
    yearsUntilFireIfStopped,
  };
}

// ============================================================================
// 4. Simulação Mensal até Liberdade (até 3 Degraus, Teto 1.200 Meses)
// ============================================================================

export interface FireContributionStep {
  /** Mês inicial da vigência deste degrau (1-based). */
  fromMonth: number;
  monthlyContributionCents: Cents;
}

export interface FireSimulationInput {
  initialBalanceCents: Cents;
  targetFireNumberCents: Cents;
  baseMonthlyContributionCents: Cents;
  contributionSteps?: readonly FireContributionStep[];
  expectedRealReturnBps: Bps;
  expectedInflationBps: Bps;
  maxMonths?: number;
}

export interface FireYearlyPoint {
  month: number;
  yearIndex: number;
  realBalanceCents: Cents;
  nominalBalanceCents: Cents;
  totalContributedCents: Cents;
  realGrowthCents: Cents;
}

export type FireSimulationStatus =
  | 'no_target'
  | 'already_reached'
  | 'reached'
  | 'unreachable_within_horizon';

export interface FireSimulationResult {
  status: FireSimulationStatus;
  monthsToTarget: number | null;
  yearsFloat: number | null;
  finalRealBalanceCents: Cents;
  finalNominalBalanceCents: Cents;
  projectedBalanceAtHorizonCents: Cents;
  totalContributedCents: Cents;
  nominalAnnualRateBps: Bps;
  yearlySeries: FireYearlyPoint[];
}

function normalizeSteps(
  steps: readonly FireContributionStep[] | undefined,
): FireContributionStep[] {
  if (!steps || steps.length === 0) return [];
  return steps
    .slice(0, MAX_CONTRIBUTION_STEPS)
    .filter((s) => Number.isFinite(s.fromMonth) && s.fromMonth >= 1)
    .map((s) => ({
      fromMonth: Math.trunc(s.fromMonth),
      monthlyContributionCents: safeNonNegInt(s.monthlyContributionCents),
    }))
    .sort((a, b) => a.fromMonth - b.fromMonth);
}

function resolveContributionForMonth(
  month: number,
  baseContributionCents: Cents,
  sortedSteps: readonly FireContributionStep[],
): Cents {
  let active = baseContributionCents;
  for (const step of sortedSteps) {
    if (step.fromMonth <= month) {
      active = step.monthlyContributionCents;
    } else {
      break;
    }
  }
  return active;
}

export function simulateTimeToFire(
  input: FireSimulationInput,
): FireSimulationResult {
  const initialCents = safeNonNegInt(input.initialBalanceCents);
  const targetCents = safeNonNegInt(input.targetFireNumberCents);
  const baseContrib = safeNonNegInt(input.baseMonthlyContributionCents);
  const realBps = clampAnnualRateBps(input.expectedRealReturnBps);
  const infBps = clampAnnualRateBps(input.expectedInflationBps);
  const nominalAnnualRateBps = computeNominalAnnualRateBps(realBps, infBps);
  const rawMax =
    input.maxMonths !== undefined && Number.isFinite(input.maxMonths)
      ? Math.trunc(input.maxMonths)
      : MAX_FIRE_MONTHS;
  const limit = Math.max(1, Math.min(MAX_FIRE_MONTHS, rawMax));

  const initialPoint: FireYearlyPoint = {
    month: 0,
    yearIndex: 0,
    realBalanceCents: initialCents,
    nominalBalanceCents: initialCents,
    totalContributedCents: 0,
    realGrowthCents: 0,
  };

  if (targetCents <= 0) {
    return {
      status: 'no_target',
      monthsToTarget: null,
      yearsFloat: null,
      finalRealBalanceCents: initialCents,
      finalNominalBalanceCents: initialCents,
      projectedBalanceAtHorizonCents: initialCents,
      totalContributedCents: 0,
      nominalAnnualRateBps,
      yearlySeries: [initialPoint],
    };
  }

  if (initialCents >= targetCents) {
    return {
      status: 'already_reached',
      monthsToTarget: 0,
      yearsFloat: 0,
      finalRealBalanceCents: initialCents,
      finalNominalBalanceCents: initialCents,
      projectedBalanceAtHorizonCents: initialCents,
      totalContributedCents: 0,
      nominalAnnualRateBps,
      yearlySeries: [initialPoint],
    };
  }

  const monthlyRealRate = annualBpsToMonthlyRate(realBps);
  const sortedSteps = normalizeSteps(input.contributionSteps);
  const yearlySeries: FireYearlyPoint[] = [initialPoint];

  // Acumulador em double para evitar erro cumulativo de arredondamento em 300+ meses
  let balance = initialCents;
  let totalContributed = 0;

  for (let m = 1; m <= limit; m += 1) {
    const activeContrib = resolveContributionForMonth(m, baseContrib, sortedSteps);
    balance = balance * (1 + monthlyRealRate) + activeContrib;
    if (balance < 0 || !Number.isFinite(balance)) {
      balance = 0;
    }
    totalContributed += activeContrib;

    const realBalanceCents = safeNonNegInt(balance);
    const totalContributedCents = safeNonNegInt(totalContributed);
    const reachedNow = realBalanceCents >= targetCents;

    if (m % 12 === 0 || reachedNow || m === limit) {
      const point: FireYearlyPoint = {
        month: m,
        yearIndex: Math.round((m / 12) * 100) / 100,
        realBalanceCents,
        nominalBalanceCents: convertRealToNominalCents(realBalanceCents, infBps, m),
        totalContributedCents,
        realGrowthCents: safeInt(realBalanceCents - initialCents - totalContributedCents),
      };
      const last = yearlySeries[yearlySeries.length - 1];
      if (!last || last.month !== m) {
        yearlySeries.push(point);
      }
    }

    if (reachedNow) {
      const nominalBalanceCents = convertRealToNominalCents(realBalanceCents, infBps, m);
      return {
        status: 'reached',
        monthsToTarget: m,
        yearsFloat: Math.round((m / 12) * 100) / 100,
        finalRealBalanceCents: realBalanceCents,
        finalNominalBalanceCents: nominalBalanceCents,
        projectedBalanceAtHorizonCents: realBalanceCents,
        totalContributedCents,
        nominalAnnualRateBps,
        yearlySeries,
      };
    }
  }

  const endRealCents = safeNonNegInt(balance);
  const endNominalCents = convertRealToNominalCents(endRealCents, infBps, limit);
  return {
    status: 'unreachable_within_horizon',
    monthsToTarget: null,
    yearsFloat: null,
    finalRealBalanceCents: endRealCents,
    finalNominalBalanceCents: endNominalCents,
    projectedBalanceAtHorizonCents: endRealCents,
    totalContributedCents: safeNonNegInt(totalContributed),
    nominalAnnualRateBps,
    yearlySeries,
  };
}

// ============================================================================
// 5. Grande Saque Único (Stress Test Real)
// ============================================================================

export interface LargeOneOffWithdrawalInput {
  balanceCents: Cents;
  withdrawalAmountCents: Cents;
  swrBps: Bps;
  expectedRealReturnBps: Bps;
  monthlyContributionAfterCents?: Cents;
}

export interface LargeOneOffWithdrawalResult {
  postBalanceCents: Cents;
  appliedWithdrawalCents: Cents;
  clampedToZero: boolean;
  balanceDropBps: Bps;
  incomeBeforeCents: Cents;
  incomeAfterCents: Cents;
  monthlyIncomeLostCents: Cents;
  monthsToRecoverBalance: number | null;
  yearsToRecoverText: string;
}

function formatMonthsPtBr(months: number | null): string {
  if (months === null) return 'Além do horizonte';
  if (months === 0) return 'Imediato';
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (years === 0) return `${rem} ${rem === 1 ? 'mês' : 'meses'}`;
  if (rem === 0) return `${years} ${years === 1 ? 'ano' : 'anos'}`;
  return `${years}a ${rem}m`;
}

export function simulateLargeOneOffWithdrawal(
  input: LargeOneOffWithdrawalInput,
): LargeOneOffWithdrawalResult {
  const balance = safeNonNegInt(input.balanceCents);
  const requested = safeNonNegInt(input.withdrawalAmountCents);
  const clampedToZero = requested >= balance && requested > 0;
  const applied = Math.min(requested, balance);
  const postBalanceCents = Math.max(0, balance - applied);
  const balanceDropBps =
    balance > 0 ? safeNonNegInt((applied * BPS_TOTAL) / balance) : 0;

  const incomeBeforeCents = computeUnlockedMonthlyIncomeCents(balance, input.swrBps);
  const incomeAfterCents = computeUnlockedMonthlyIncomeCents(
    postBalanceCents,
    input.swrBps,
  );
  const monthlyIncomeLostCents = Math.max(0, incomeBeforeCents - incomeAfterCents);

  let monthsToRecoverBalance: number | null = 0;
  if (applied > 0) {
    const recovery = simulateTimeToFire({
      initialBalanceCents: postBalanceCents,
      targetFireNumberCents: balance,
      baseMonthlyContributionCents: input.monthlyContributionAfterCents ?? 0,
      expectedRealReturnBps: input.expectedRealReturnBps,
      expectedInflationBps: 0,
      maxMonths: MAX_FIRE_MONTHS,
    });
    monthsToRecoverBalance = recovery.monthsToTarget;
  }

  return {
    postBalanceCents,
    appliedWithdrawalCents: applied,
    clampedToZero,
    balanceDropBps,
    incomeBeforeCents,
    incomeAfterCents,
    monthlyIncomeLostCents,
    monthsToRecoverBalance,
    yearsToRecoverText: formatMonthsPtBr(monthsToRecoverBalance),
  };
}

// ============================================================================
// 6. "Folga Extra" (Renda Mensal Adicional vs. Capital Equivalente)
// ============================================================================

export interface ExtraIncomePlusInput {
  baseSimulationInput: FireSimulationInput;
  monthlyExtraCents: Cents;
  swrBps: Bps;
}

export interface ExtraIncomePlusResult {
  monthlyExtraCents: Cents;
  annualExtraCents: Cents;
  capitalEquivalentForExtraCents: Cents;
  baseMonthsToTarget: number | null;
  withExtraMonthsToTarget: number | null;
  monthsSaved: number | null;
}

export function simulateExtraIncomePlus(
  input: ExtraIncomePlusInput,
): ExtraIncomePlusResult {
  const extra = safeNonNegInt(input.monthlyExtraCents);
  const annualExtraCents = safeNonNegInt(extra * 12);
  const capitalEquivalentForExtraCents = computeFireNumberCents(extra, input.swrBps);

  const baseSim = simulateTimeToFire(input.baseSimulationInput);
  const boostedSteps = input.baseSimulationInput.contributionSteps?.map((step) => ({
    fromMonth: step.fromMonth,
    monthlyContributionCents: safeNonNegInt(step.monthlyContributionCents + extra),
  }));
  const withExtraSim = simulateTimeToFire({
    ...input.baseSimulationInput,
    baseMonthlyContributionCents: safeNonNegInt(
      input.baseSimulationInput.baseMonthlyContributionCents + extra,
    ),
    contributionSteps: boostedSteps,
  });

  const monthsSaved =
    baseSim.monthsToTarget !== null && withExtraSim.monthsToTarget !== null
      ? Math.max(0, baseSim.monthsToTarget - withExtraSim.monthsToTarget)
      : null;

  return {
    monthlyExtraCents: extra,
    annualExtraCents,
    capitalEquivalentForExtraCents,
    baseMonthsToTarget: baseSim.monthsToTarget,
    withExtraMonthsToTarget: withExtraSim.monthsToTarget,
    monthsSaved,
  };
}

// ============================================================================
// 7. Escada dos 5 Marcos Canônicos
// ============================================================================

export type FireMilestoneId =
  | 'one_million'
  | 'coast_fire'
  | 'essential'
  | 'target'
  | 'comfort';

export interface FireMilestoneItem {
  id: FireMilestoneId;
  label: string;
  targetCents: Cents;
  currentCents: Cents;
  progressBps: Bps;
  remainingCents: Cents;
  isReached: boolean;
  isConfigured: boolean;
  etaMonths: number | null;
}

export interface BuildFireMilestoneLadderInput {
  currentBalanceCents: Cents;
  tiers: FireTiersSnapshot;
  coastTarget: CoastFireTargetResult;
  baseMonthlyContributionCents: Cents;
  contributionSteps?: readonly FireContributionStep[];
  expectedRealReturnBps: Bps;
  expectedInflationBps: Bps;
}

export function buildFireMilestoneLadder(
  input: BuildFireMilestoneLadderInput,
): FireMilestoneItem[] {
  const current = safeNonNegInt(input.currentBalanceCents);

  const defs: Array<{
    id: FireMilestoneId;
    label: string;
    targetCents: Cents;
    isConfigured: boolean;
  }> = [
    { id: 'one_million', label: '1º Milhão', targetCents: ONE_MILLION_CENTS, isConfigured: true },
    {
      id: 'coast_fire',
      label: 'Piloto automático',
      targetCents: input.coastTarget.coastNumberCents,
      isConfigured: input.coastTarget.isConfigured,
    },
    {
      id: 'essential',
      label: 'Essencial',
      targetCents: input.tiers.essential.fireNumberCents,
      isConfigured: input.tiers.essential.isConfigured,
    },
    {
      id: 'target',
      label: 'Alvo',
      targetCents: input.tiers.target.fireNumberCents,
      isConfigured: input.tiers.target.isConfigured,
    },
    {
      id: 'comfort',
      label: 'Conforto',
      targetCents: input.tiers.comfort.fireNumberCents,
      isConfigured: input.tiers.comfort.isConfigured,
    },
  ];

  return defs.map((def) => {
    const isReached = def.isConfigured && def.targetCents > 0 && current >= def.targetCents;
    let etaMonths: number | null = null;
    if (def.isConfigured && def.targetCents > 0) {
      if (isReached) {
        etaMonths = 0;
      } else {
        const sim = simulateTimeToFire({
          initialBalanceCents: current,
          targetFireNumberCents: def.targetCents,
          baseMonthlyContributionCents: input.baseMonthlyContributionCents,
          contributionSteps: input.contributionSteps,
          expectedRealReturnBps: input.expectedRealReturnBps,
          expectedInflationBps: input.expectedInflationBps,
        });
        etaMonths = sim.monthsToTarget;
      }
    }

    return {
      id: def.id,
      label: def.label,
      targetCents: def.targetCents,
      currentCents: current,
      progressBps: def.isConfigured
        ? computeFireProgressBps(current, def.targetCents)
        : 0,
      remainingCents: def.isConfigured
        ? Math.max(0, def.targetCents - current)
        : 0,
      isReached,
      isConfigured: def.isConfigured,
      etaMonths,
    };
  });
}

// ============================================================================
// 8. Orquestrador Completo (`buildFireIndependenceSummary`)
// ============================================================================

export interface BuildFireIndependenceSummaryInput {
  settings: FireHorizonSettings;
  currentBalanceCents: Cents;
  baseMonthlyContributionCents: Cents;
  contributionSteps?: readonly FireContributionStep[];
  yearsToRetirement?: number;
}

export interface FireIndependenceSummary {
  tiers: FireTiersSnapshot;
  marginDeltaBps: Bps;
  nominalAnnualRateBps: Bps;
  coastTarget: CoastFireTargetResult;
  simulation: FireSimulationResult;
  milestones: FireMilestoneItem[];
  extraBufferAdjustedTargetCents: Cents;
}

export function buildFireIndependenceSummary(
  input: BuildFireIndependenceSummaryInput,
): FireIndependenceSummary {
  const { settings } = input;
  const currentBalance = safeNonNegInt(input.currentBalanceCents);
  const tiers = computeAllFireTiers(settings, currentBalance);
  const marginDeltaBps = computeRealMarginDeltaBps(
    settings.realReturnBps,
    settings.swrBps,
  );
  const nominalAnnualRateBps = computeNominalAnnualRateBps(
    settings.realReturnBps,
    settings.inflationBps,
  );

  const inferredYears =
    input.yearsToRetirement !== undefined
      ? input.yearsToRetirement
      : settings.targetAgeYears !== undefined &&
          settings.currentAgeYears !== undefined
        ? Math.max(0, settings.targetAgeYears - settings.currentAgeYears)
        : 20;

  const coastTarget = computeCoastFireTarget({
    fireNumberCents: tiers.target.fireNumberCents,
    yearsToRetirement: inferredYears,
    expectedRealReturnBps: settings.realReturnBps,
    currentBalanceCents: currentBalance,
  });

  const extraBufferAdjustedTargetCents =
    tiers.target.fireNumberCents > 0
      ? safeNonNegInt(tiers.target.fireNumberCents + safeNonNegInt(settings.extraBufferCents))
      : 0;

  const simulation = simulateTimeToFire({
    initialBalanceCents: currentBalance,
    targetFireNumberCents: tiers.target.fireNumberCents,
    baseMonthlyContributionCents: input.baseMonthlyContributionCents,
    contributionSteps: input.contributionSteps,
    expectedRealReturnBps: settings.realReturnBps,
    expectedInflationBps: settings.inflationBps,
  });

  const milestones = buildFireMilestoneLadder({
    currentBalanceCents: currentBalance,
    tiers,
    coastTarget,
    baseMonthlyContributionCents: input.baseMonthlyContributionCents,
    contributionSteps: input.contributionSteps,
    expectedRealReturnBps: settings.realReturnBps,
    expectedInflationBps: settings.inflationBps,
  });

  return {
    tiers,
    marginDeltaBps,
    nominalAnnualRateBps,
    coastTarget,
    simulation,
    milestones,
    extraBufferAdjustedTargetCents,
  };
}
