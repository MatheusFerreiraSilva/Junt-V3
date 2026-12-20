/**
 * Motor Matemático de Saque, Gross-Up, Escudo Amarelo & DARF 6015 — Protocolo 14 (Etapa V2-27).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro e determinístico (sem React, sem Date.now() implícito, sem I/O).
 * - Aritmética estrita em inteiros `Cents` e `Bps` (zero `-0`, `NaN`, `Infinity`).
 * - Lê alíquota e modo de recolhimento EXCLUSIVAMENTE de `pillar.taxRegime`.
 * - Compensação de prejuízo restrita a pilares `darf_6015` (nunca compensa `withheld_irrf`).
 * - Regra DARF 6015 (Lei 9.430/1996, art. 68): imposto < R$ 10,00 (1000 cents) acumula.
 * - IRRF dedo-duro de 0,005% em `darf_6015` exposto apenas como estimativa informativa.
 * - Compatível com as Leis Invioláveis #21–#26.
 */

import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type Cents,
  type FireAssetOwnerScope,
  type FireAssetPillar,
  type FirePortfolioState,
  type FireTaxCollectionMode,
  type FireWithdrawalLine,
  type FireWithdrawalRecord,
} from '../types/fire';
import { allocateByHamilton, roundBigIntDiv } from './contributionAllocationEngine';

export type FireWithdrawalMode =
  | 'normal_waterfilling'
  | 'yellow_shield_crisis';

export type FireWithdrawalUsedMode =
  | 'normal_waterfilling'
  | 'proportional_fallback'
  | 'yellow_shield_crisis'
  | 'yellow_shield_plus_overflow';

export interface SinglePillarSaleTaxResult {
  pillarId: string;
  ticker: string;
  collectionMode: FireTaxCollectionMode;
  grossSaleCents: Cents;
  costBasisReducedCents: Cents;
  gainCents: Cents;
  lossCents: Cents;
  estimatedTaxBeforeOffsetCents: Cents;
  irrfDedoDuroEstimateCents: Cents;
  effectiveTaxFactor: number;
  netProceedsBeforeOffsetCents: Cents;
}

export interface PillarGrossUpResult extends SinglePillarSaleTaxResult {
  netTargetCents: Cents;
  clampedToMax: boolean;
  shortfallNetCents: Cents;
}

export interface Darf6015EvaluationInput {
  rvTaxBeforeOffsetCents: Cents;
  rvGrossSoldCents: Cents;
  rvRealizedLossCents: Cents;
  rvGainCents?: Cents;
  rvRateBps?: number;
  accumulatedLossOffsetCents: Cents;
  accumulatedPendingDarfCents: Cents;
  minDarfCents?: Cents;
  allowLossOffset?: boolean;
}

export interface Darf6015EvaluationResult {
  rvGrossSoldCents: Cents;
  rvRealizedGainCents: Cents;
  rvRealizedLossCents: Cents;
  lossOffsetAppliedCents: Cents;
  taxSavedByLossOffsetCents: Cents;
  taxAfterOffsetCents: Cents;
  previousPendingDarfCents: Cents;
  combinedDarfCents: Cents;
  minDarfCents: Cents;
  shouldIssueDarf: boolean;
  darfPayableNowCents: Cents;
  nextPendingDarfCents: Cents;
  nextAccumulatedLossOffsetCents: Cents;
  irrfDedoDuroEstimateCents: Cents;
}

export interface YellowShieldAutonomySummary {
  pillarIds: string[];
  tickers: string[];
  grossBufferCents: Cents;
  estimatedTaxIfFullySoldCents: Cents;
  netLiquidationCents: Cents;
  monthlyTargetExpenseCents: Cents;
  autonomyMonths: number | null;
}

export interface PlanFireWithdrawalInput {
  state: FirePortfolioState;
  netTargetCents: Cents;
  mode: FireWithdrawalMode;
  allowCrisisOverflowToNormal?: boolean;
  applyLossOffset?: boolean;
  ownerScope?: FireAssetOwnerScope;
}

export interface FirePlannedWithdrawalLine {
  pillarId: string;
  ticker: string;
  displayName: string;
  collectionMode: FireTaxCollectionMode;
  grossAmountCents: Cents;
  costBasisReducedCents: Cents;
  gainCents: Cents;
  lossCents: Cents;
  estimatedTaxBeforeOffsetCents: Cents;
  estimatedTaxCents: Cents;
  netAmountCents: Cents;
  irrfDedoDuroEstimateCents: Cents;
  nextBalanceCents: Cents;
  nextCostBasisCents: Cents;
}

export interface FireWithdrawalPlan {
  requestedMode: FireWithdrawalMode;
  usedMode: FireWithdrawalUsedMode;
  netTargetCents: Cents;
  totalGrossCents: Cents;
  totalTaxBeforeOffsetCents: Cents;
  totalEstimatedTaxCents: Cents;
  totalNetCents: Cents;
  irrfDedoDuroEstimateCents: Cents;
  iterations: number;
  converged: boolean;
  isInsufficientBalance: boolean;
  shortfallNetCents: Cents;
  crisisOverflowNetCents: Cents;
  yellowShieldAutonomy: YellowShieldAutonomySummary;
  darfBreakdown: Darf6015EvaluationResult;
  ownerScope?: FireAssetOwnerScope;
  lines: FirePlannedWithdrawalLine[];
}

export interface ApplyWithdrawalMeta {
  id: string;
  occurredAtIso: string;
  ownerScope?: FireAssetOwnerScope;
  note?: string;
}

export interface ApplyWithdrawalResult {
  state: FirePortfolioState;
  record: FireWithdrawalRecord;
}

const DEFAULT_MIN_DARF_CENTS = 1000;
const MAX_WATERFILLING_ITERATIONS = 30;

function safeNonNegInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const rounded = Math.round(value);
  return rounded <= 0 ? 0 : rounded;
}

function computeIrrfDedoDuroCents(grossCents: Cents, mode: FireTaxCollectionMode): Cents {
  if (mode !== 'darf_6015') return 0;
  const gross = safeNonNegInt(grossCents);
  if (gross === 0) return 0;
  // 0,005% = 5 / 100.000
  return Number((BigInt(gross) * 5n) / 100_000n);
}

/**
 * Calcula redução proporcional de custo médio, ganho/prejuízo e imposto antes de compensação
 * para uma venda bruta em um único pilar, lendo exclusivamente `pillar.taxRegime`.
 */
export function computeSinglePillarSaleTax(
  pillar: FireAssetPillar,
  grossSaleCents: Cents,
): SinglePillarSaleTaxResult {
  const balance = safeNonNegInt(pillar.currentBalanceCents);
  const costBasis = safeNonNegInt(pillar.costBasisCents);
  const gross = Math.min(balance, safeNonNegInt(grossSaleCents));
  const collectionMode = pillar.taxRegime.collectionMode;
  const gainTaxBps = safeNonNegInt(pillar.taxRegime.gainTaxBps);

  if (gross === 0 || balance === 0) {
    return {
      pillarId: pillar.id,
      ticker: pillar.ticker,
      collectionMode,
      grossSaleCents: 0,
      costBasisReducedCents: 0,
      gainCents: 0,
      lossCents: 0,
      estimatedTaxBeforeOffsetCents: 0,
      irrfDedoDuroEstimateCents: 0,
      effectiveTaxFactor: 0,
      netProceedsBeforeOffsetCents: 0,
    };
  }

  const costBasisReducedCents =
    gross === balance
      ? costBasis
      : Math.min(
          costBasis,
          Number(roundBigIntDiv(BigInt(costBasis) * BigInt(gross), BigInt(balance))),
        );

  const gainCents = Math.max(0, gross - costBasisReducedCents);
  const lossCents = Math.max(0, costBasisReducedCents - gross);

  const estimatedTaxBeforeOffsetCents =
    collectionMode === 'exempt' || gainCents === 0 || gainTaxBps === 0
      ? 0
      : Number(
          roundBigIntDiv(BigInt(gainCents) * BigInt(gainTaxBps), BigInt(BPS_TOTAL)),
        );

  const safeTax = Math.min(gross, estimatedTaxBeforeOffsetCents);
  const netProceedsBeforeOffsetCents = gross - safeTax;
  const irrfDedoDuroEstimateCents = computeIrrfDedoDuroCents(gross, collectionMode);
  const effectiveTaxFactor = gross > 0 ? safeTax / gross : 0;

  return {
    pillarId: pillar.id,
    ticker: pillar.ticker,
    collectionMode,
    grossSaleCents: gross,
    costBasisReducedCents,
    gainCents,
    lossCents,
    estimatedTaxBeforeOffsetCents: safeTax,
    irrfDedoDuroEstimateCents,
    effectiveTaxFactor,
    netProceedsBeforeOffsetCents,
  };
}

/**
 * Encontra o menor valor inteiro bruto de venda tal que o valor líquido recebido
 * atinja `netTargetCents` (ou satura no saldo total do pilar).
 */
export function computeGrossUpForNetTarget(
  pillar: FireAssetPillar,
  netTargetCents: Cents,
): PillarGrossUpResult {
  const targetNet = safeNonNegInt(netTargetCents);
  const balance = safeNonNegInt(pillar.currentBalanceCents);

  if (targetNet === 0 || balance === 0) {
    const zero = computeSinglePillarSaleTax(pillar, 0);
    return {
      ...zero,
      netTargetCents: targetNet,
      clampedToMax: targetNet > 0 && balance === 0,
      shortfallNetCents: targetNet,
    };
  }

  const fullSale = computeSinglePillarSaleTax(pillar, balance);
  if (fullSale.netProceedsBeforeOffsetCents <= targetNet) {
    const shortfallNetCents = Math.max(
      0,
      targetNet - fullSale.netProceedsBeforeOffsetCents,
    );
    return {
      ...fullSale,
      netTargetCents: targetNet,
      clampedToMax: shortfallNetCents > 0,
      shortfallNetCents,
    };
  }

  // Chute inicial analítico usando fator efetivo médio do pilar.
  const costBasis = safeNonNegInt(pillar.costBasisCents);
  const gainRatio = balance > costBasis ? (balance - costBasis) / balance : 0;
  const taxRate =
    pillar.taxRegime.collectionMode === 'exempt'
      ? 0
      : safeNonNegInt(pillar.taxRegime.gainTaxBps) / BPS_TOTAL;
  const k = Math.min(0.95, Math.max(0, gainRatio * taxRate));
  const seed = Math.min(
    balance,
    Math.max(targetNet, Math.floor(targetNet / (1 - k))),
  );

  // Busca binária garante exatamente o menor inteiro gross com net >= targetNet.
  let lo = Math.max(0, Math.min(targetNet, seed - 16));
  let hi = Math.min(balance, Math.max(seed + 16, targetNet));
  if (computeSinglePillarSaleTax(pillar, hi).netProceedsBeforeOffsetCents < targetNet) {
    hi = balance;
  }

  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (computeSinglePillarSaleTax(pillar, mid).netProceedsBeforeOffsetCents >= targetNet) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  const exact = computeSinglePillarSaleTax(pillar, lo);
  return {
    ...exact,
    netTargetCents: targetNet,
    clampedToMax: false,
    shortfallNetCents: Math.max(0, targetNet - exact.netProceedsBeforeOffsetCents),
  };
}

/**
 * Avalia a regra DARF 6015 (Lei 9.430/1996, art. 68):
 * - Compensa prejuízo EXCLUSIVAMENTE dentro de RV (`darf_6015`).
 * - Valor total combinado < R$ 10,00 (1000 cents) acumula para o próximo mês.
 */
export function evaluateDarf6015Rule(
  input: Darf6015EvaluationInput,
): Darf6015EvaluationResult {
  const rvGrossSoldCents = safeNonNegInt(input.rvGrossSoldCents);
  const rvTaxBeforeOffsetCents = safeNonNegInt(input.rvTaxBeforeOffsetCents);
  const rvRealizedLossCents = safeNonNegInt(input.rvRealizedLossCents);
  const rvRealizedGainCents = safeNonNegInt(input.rvGainCents ?? 0);
  const rvRateBps = safeNonNegInt(input.rvRateBps ?? 1500) || 1500;
  const previousLossOffset = safeNonNegInt(input.accumulatedLossOffsetCents);
  const previousPendingDarfCents = safeNonNegInt(input.accumulatedPendingDarfCents);
  const minDarfCents = Math.max(1, safeNonNegInt(input.minDarfCents ?? DEFAULT_MIN_DARF_CENTS) || DEFAULT_MIN_DARF_CENTS);
  const allowLossOffset = input.allowLossOffset ?? true;

  let lossPool = previousLossOffset + rvRealizedLossCents;
  let lossOffsetAppliedCents = 0;
  let taxSavedByLossOffsetCents = 0;
  let taxAfterOffsetCents = rvTaxBeforeOffsetCents;

  if (allowLossOffset && lossPool > 0 && rvTaxBeforeOffsetCents > 0) {
    if (rvRealizedGainCents > 0) {
      lossOffsetAppliedCents = Math.min(lossPool, rvRealizedGainCents);
      const taxableGain = Math.max(0, rvRealizedGainCents - lossOffsetAppliedCents);
      const newTax = Number(
        roundBigIntDiv(BigInt(taxableGain) * BigInt(rvRateBps), BigInt(BPS_TOTAL)),
      );
      taxAfterOffsetCents = Math.min(rvTaxBeforeOffsetCents, newTax);
      taxSavedByLossOffsetCents = Math.max(0, rvTaxBeforeOffsetCents - taxAfterOffsetCents);
      lossPool = Math.max(0, lossPool - lossOffsetAppliedCents);
    } else {
      // Fallback quando chamador fornece apenas `rvTaxBeforeOffsetCents` sem `rvGainCents`.
      const maxOffsettableGain = Number(
        roundBigIntDiv(BigInt(rvTaxBeforeOffsetCents) * BigInt(BPS_TOTAL), BigInt(rvRateBps)),
      );
      lossOffsetAppliedCents = Math.min(lossPool, maxOffsettableGain);
      const offsetTax = Math.min(
        rvTaxBeforeOffsetCents,
        Number(
          roundBigIntDiv(BigInt(lossOffsetAppliedCents) * BigInt(rvRateBps), BigInt(BPS_TOTAL)),
        ),
      );
      taxSavedByLossOffsetCents = offsetTax;
      taxAfterOffsetCents = Math.max(0, rvTaxBeforeOffsetCents - offsetTax);
      lossPool = Math.max(0, lossPool - lossOffsetAppliedCents);
    }
  }

  const combinedDarfCents = previousPendingDarfCents + taxAfterOffsetCents;
  const shouldIssueDarf = combinedDarfCents >= minDarfCents;
  const darfPayableNowCents = shouldIssueDarf ? combinedDarfCents : 0;
  const nextPendingDarfCents = shouldIssueDarf ? 0 : combinedDarfCents;

  return {
    rvGrossSoldCents,
    rvRealizedGainCents,
    rvRealizedLossCents,
    lossOffsetAppliedCents,
    taxSavedByLossOffsetCents,
    taxAfterOffsetCents,
    previousPendingDarfCents,
    combinedDarfCents,
    minDarfCents,
    shouldIssueDarf,
    darfPayableNowCents,
    nextPendingDarfCents,
    nextAccumulatedLossOffsetCents: lossPool,
    irrfDedoDuroEstimateCents: computeIrrfDedoDuroCents(rvGrossSoldCents, 'darf_6015'),
  };
}

/**
 * Mede a autonomia real líquida (pós-IR) do Escudo Amarelo (`B5P211` / `fixed_income_short_inflation`).
 */
export function computeYellowShieldAutonomy(
  pillars: readonly FireAssetPillar[],
  monthlyTargetExpenseCents: Cents,
): YellowShieldAutonomySummary {
  const shieldPillars = pillars.filter(
    (p) => p.isActive && p.category === 'fixed_income_short_inflation',
  );
  const monthly = safeNonNegInt(monthlyTargetExpenseCents);

  let grossBufferCents = 0;
  let estimatedTaxIfFullySoldCents = 0;
  let netLiquidationCents = 0;

  for (const pillar of shieldPillars) {
    const full = computeSinglePillarSaleTax(pillar, pillar.currentBalanceCents);
    grossBufferCents += full.grossSaleCents;
    estimatedTaxIfFullySoldCents += full.estimatedTaxBeforeOffsetCents;
    netLiquidationCents += full.netProceedsBeforeOffsetCents;
  }

  const autonomyMonths =
    monthly > 0
      ? Math.floor((netLiquidationCents * 10) / monthly) / 10
      : null;

  return {
    pillarIds: shieldPillars.map((p) => p.id),
    tickers: shieldPillars.map((p) => p.ticker),
    grossBufferCents,
    estimatedTaxIfFullySoldCents,
    netLiquidationCents,
    monthlyTargetExpenseCents: monthly,
    autonomyMonths,
  };
}

/**
 * Calcula metas líquidas por pilar via water-filling sobre excedentes pós-saque,
 * com iteração de ponto fixo (até 30 ciclos, tolerância ≤ 1 cent) e fallback proporcional.
 */
function allocateNormalWaterFilling(
  pillars: readonly FireAssetPillar[],
  netTargetCents: Cents,
): {
  grossByPillarId: Map<string, Cents>;
  usedMode: 'normal_waterfilling' | 'proportional_fallback';
  iterations: number;
  converged: boolean;
} {
  const grossByPillarId = new Map<string, Cents>();
  const available = pillars.filter((p) => safeNonNegInt(p.currentBalanceCents) > 0);
  const totalBalance = available.reduce(
    (acc, p) => acc + safeNonNegInt(p.currentBalanceCents),
    0,
  );

  if (available.length === 0 || netTargetCents === 0) {
    return {
      grossByPillarId,
      usedMode: 'normal_waterfilling',
      iterations: 1,
      converged: true,
    };
  }

  // Checa se mesmo vendendo tudo o líquido é insuficiente.
  const fullSales = available.map((p) => computeSinglePillarSaleTax(p, p.currentBalanceCents));
  const maxTotalNet = fullSales.reduce((acc, s) => acc + s.netProceedsBeforeOffsetCents, 0);
  if (maxTotalNet <= netTargetCents) {
    for (const p of available) {
      grossByPillarId.set(p.id, safeNonNegInt(p.currentBalanceCents));
    }
    return {
      grossByPillarId,
      usedMode: 'normal_waterfilling',
      iterations: 1,
      converged: true,
    };
  }

  // Calcula excedente em relação ao alvo proporcional pós-saque (usando ponto fixo para k_i).
  const totalTargetWeights = available.reduce(
    (acc, p) => acc + safeNonNegInt(p.targetWeightBps),
    0,
  );
  const effectiveWeights = available.map((p) =>
    totalTargetWeights > 0 ? safeNonNegInt(p.targetWeightBps) : 1,
  );

  // Chute inicial do gross total.
  const avgFactor = (() => {
    const weightedTax = fullSales.reduce(
      (acc, s) => acc + s.estimatedTaxBeforeOffsetCents,
      0,
    );
    return totalBalance > 0 ? Math.min(0.95, weightedTax / totalBalance) : 0;
  })();

  let estTotalGross = Math.min(
    totalBalance,
    Math.max(netTargetCents, Math.round(netTargetCents / (1 - avgFactor))),
  );
  let lastNetSum = 0;
  let iterations = 0;
  let converged = false;
  let usedMode: 'normal_waterfilling' | 'proportional_fallback' = 'normal_waterfilling';

  for (let iter = 1; iter <= MAX_WATERFILLING_ITERATIONS; iter += 1) {
    iterations = iter;
    const targetAfterTotal = Math.max(0, totalBalance - estTotalGross);
    const targetAfter = allocateByHamilton(targetAfterTotal, effectiveWeights);
    const surpluses = available.map((p, idx) =>
      Math.max(0, safeNonNegInt(p.currentBalanceCents) - (targetAfter[idx] ?? 0)),
    );
    const sumSurplus = surpluses.reduce((acc, s) => acc + s, 0);

    let netShares: Cents[];
    if (sumSurplus <= 0) {
      usedMode = 'proportional_fallback';
      netShares = allocateByHamilton(
        netTargetCents,
        available.map((p) => safeNonNegInt(p.currentBalanceCents)),
      );
    } else {
      usedMode = 'normal_waterfilling';
      netShares = allocateByHamilton(netTargetCents, surpluses);
    }

    // Aplica gross-up por pilar; qualquer overflow (pilar bateu saldo) é redistribuído.
    const nextGross = new Array<Cents>(available.length).fill(0);
    const locked = new Array<boolean>(available.length).fill(false);
    let remainingNet = netTargetCents;
    const baseWeights = sumSurplus > 0 ? surpluses : available.map((p) => safeNonNegInt(p.currentBalanceCents));

    for (let pass = 0; pass < available.length && remainingNet > 0; pass += 1) {
      const openWeights = baseWeights.map((w, idx) => (locked[idx] ? 0 : w));
      const openWeightSum = openWeights.reduce((acc, w) => acc + w, 0);
      if (openWeightSum <= 0) break;
      const desiredNets = pass === 0 ? netShares : allocateByHamilton(remainingNet, openWeights);
      let newlyLocked = false;
      let nextRemaining = 0;
      for (let idx = 0; idx < available.length; idx += 1) {
        if (locked[idx]) continue;
        const desired = desiredNets[idx] ?? 0;
        if (desired === 0) continue;
        const gu = computeGrossUpForNetTarget(available[idx], desired);
        nextGross[idx] = gu.grossSaleCents;
        if (gu.clampedToMax) {
          locked[idx] = true;
          newlyLocked = true;
          nextRemaining += gu.shortfallNetCents;
        }
      }
      remainingNet = nextRemaining;
      if (!newlyLocked) break;
    }

    const totalGrossNow = nextGross.reduce((acc, g) => acc + g, 0);
    lastNetSum = available.reduce(
      (acc, p, idx) => acc + computeSinglePillarSaleTax(p, nextGross[idx] ?? 0).netProceedsBeforeOffsetCents,
      0,
    );

    grossByPillarId.clear();
    available.forEach((p, idx) => {
      grossByPillarId.set(p.id, nextGross[idx] ?? 0);
    });

    if (
      Math.abs(totalGrossNow - estTotalGross) <= 1 &&
      Math.abs(lastNetSum - netTargetCents) <= 1
    ) {
      converged = true;
      break;
    }

    estTotalGross = Math.min(totalBalance, Math.max(0, totalGrossNow));
    // Em modo fallback proporcional os saldos não dependem de `estTotalGross`.
    if (usedMode === 'proportional_fallback' && Math.abs(lastNetSum - netTargetCents) <= available.length) {
      converged = true;
      break;
    }
  }

  // Ajuste fino de centavo se houver diferença de ±1..2 cents do alvo líquido.
  if (lastNetSum > netTargetCents) {
    let diff = lastNetSum - netTargetCents;
    for (let i = available.length - 1; i >= 0 && diff > 0; i -= 1) {
      const p = available[i];
      let g = grossByPillarId.get(p.id) ?? 0;
      while (g > 0 && diff > 0) {
        const curNet = computeSinglePillarSaleTax(p, g).netProceedsBeforeOffsetCents;
        const prevNet = computeSinglePillarSaleTax(p, g - 1).netProceedsBeforeOffsetCents;
        if (prevNet >= curNet - diff) {
          g -= 1;
          diff -= curNet - prevNet;
          grossByPillarId.set(p.id, g);
        } else {
          break;
        }
      }
    }
  }

  return {
    grossByPillarId,
    usedMode,
    iterations,
    converged,
  };
}

/**
 * Planeja um saque na carteira FIRE em modo normal (water-filling) ou crise (Escudo Amarelo `B5P211`).
 */
export function planFireWithdrawal(
  input: PlanFireWithdrawalInput,
): FireWithdrawalPlan {
  const { state } = input;
  const active = state.pillars.filter((p) => p.isActive);
  const netTargetCents = safeNonNegInt(input.netTargetCents);
  const allowOverflow = input.allowCrisisOverflowToNormal ?? false;
  const applyLossOffset = input.applyLossOffset ?? true;

  const yellowShieldAutonomy = computeYellowShieldAutonomy(
    active,
    state.settings.monthlyTargetSpendCents,
  );

  const grossByPillarId = new Map<string, Cents>();
  let usedMode: FireWithdrawalUsedMode =
    input.mode === 'yellow_shield_crisis'
      ? 'yellow_shield_crisis'
      : 'normal_waterfilling';
  let iterations = 1;
  let converged = true;
  let crisisOverflowNetCents = 0;

  if (netTargetCents > 0 && active.length > 0) {
    if (input.mode === 'yellow_shield_crisis') {
      const shieldPillars = active.filter(
        (p) => p.category === 'fixed_income_short_inflation',
      );
      const otherPillars = active.filter(
        (p) => p.category !== 'fixed_income_short_inflation',
      );

      let remainingNet = netTargetCents;
      const shieldAlloc = allocateNormalWaterFilling(shieldPillars, remainingNet);
      iterations = shieldAlloc.iterations;
      converged = shieldAlloc.converged;

      let netFromShield = 0;
      for (const sp of shieldPillars) {
        const g = shieldAlloc.grossByPillarId.get(sp.id) ?? 0;
        grossByPillarId.set(sp.id, g);
        netFromShield += computeSinglePillarSaleTax(sp, g).netProceedsBeforeOffsetCents;
      }

      remainingNet = Math.max(0, netTargetCents - netFromShield);
      if (remainingNet > 0 && allowOverflow && otherPillars.length > 0) {
        usedMode = 'yellow_shield_plus_overflow';
        crisisOverflowNetCents = remainingNet;
        const overflowAlloc = allocateNormalWaterFilling(otherPillars, remainingNet);
        iterations += overflowAlloc.iterations;
        converged = converged && overflowAlloc.converged;
        for (const op of otherPillars) {
          grossByPillarId.set(op.id, overflowAlloc.grossByPillarId.get(op.id) ?? 0);
        }
      }
    } else {
      const normalAlloc = allocateNormalWaterFilling(active, netTargetCents);
      usedMode = normalAlloc.usedMode;
      iterations = normalAlloc.iterations;
      converged = normalAlloc.converged;
      for (const p of active) {
        grossByPillarId.set(p.id, normalAlloc.grossByPillarId.get(p.id) ?? 0);
      }
    }
  }

  // Computa imposto bruto por pilar (antes da compensação de prejuízo RV).
  const rawSales = active.map((pillar) => ({
    pillar,
    sale: computeSinglePillarSaleTax(pillar, grossByPillarId.get(pillar.id) ?? 0),
  }));

  const rvSales = rawSales.filter((entry) => entry.pillar.taxRegime.collectionMode === 'darf_6015');
  const rvGrossSoldCents = rvSales.reduce((acc, e) => acc + e.sale.grossSaleCents, 0);
  const rvGainCents = rvSales.reduce((acc, e) => acc + e.sale.gainCents, 0);
  const rvRealizedLossCents = rvSales.reduce((acc, e) => acc + e.sale.lossCents, 0);
  const rvTaxBeforeOffsetCents = rvSales.reduce(
    (acc, e) => acc + e.sale.estimatedTaxBeforeOffsetCents,
    0,
  );
  const rvRateBps =
    rvSales.find((e) => e.sale.grossSaleCents > 0)?.pillar.taxRegime.gainTaxBps ?? 1500;
  const rvMinDarf =
    rvSales.find((e) => e.pillar.taxRegime.darfMinimumCents !== undefined)?.pillar.taxRegime
      .darfMinimumCents ?? DEFAULT_MIN_DARF_CENTS;

  const darfBreakdown = evaluateDarf6015Rule({
    rvTaxBeforeOffsetCents,
    rvGrossSoldCents,
    rvRealizedLossCents,
    rvGainCents,
    rvRateBps,
    accumulatedLossOffsetCents: state.accumulatedLossOffsetCents ?? 0,
    accumulatedPendingDarfCents: state.accumulatedPendingDarfCents ?? 0,
    minDarfCents: rvMinDarf,
    allowLossOffset: applyLossOffset,
  });

  // Se houve redução de imposto por compensação de prejuízo RV, aloca exatamente via Hamilton
  // entre as linhas darf_6015 com imposto positivo para que a Lei #24 valha linha a linha e no total.
  const finalTaxByPillarId = new Map<string, Cents>();
  for (const entry of rawSales) {
    finalTaxByPillarId.set(entry.pillar.id, entry.sale.estimatedTaxBeforeOffsetCents);
  }
  if (darfBreakdown.taxSavedByLossOffsetCents > 0 && rvSales.length > 0) {
    const allocatedRvTaxes = allocateByHamilton(
      darfBreakdown.taxAfterOffsetCents,
      rvSales.map((e) => e.sale.estimatedTaxBeforeOffsetCents),
    );
    rvSales.forEach((entry, idx) => {
      finalTaxByPillarId.set(entry.pillar.id, allocatedRvTaxes[idx] ?? 0);
    });
  }

  const lines: FirePlannedWithdrawalLine[] = rawSales.map(({ pillar, sale }) => {
    const finalTax = Math.min(
      sale.grossSaleCents,
      finalTaxByPillarId.get(pillar.id) ?? sale.estimatedTaxBeforeOffsetCents,
    );
    const netAmountCents = sale.grossSaleCents - finalTax;
    const prevBalance = safeNonNegInt(pillar.currentBalanceCents);
    const prevCost = safeNonNegInt(pillar.costBasisCents);

    return {
      pillarId: pillar.id,
      ticker: pillar.ticker,
      displayName: pillar.displayName,
      collectionMode: sale.collectionMode,
      grossAmountCents: sale.grossSaleCents,
      costBasisReducedCents: sale.costBasisReducedCents,
      gainCents: sale.gainCents,
      lossCents: sale.lossCents,
      estimatedTaxBeforeOffsetCents: sale.estimatedTaxBeforeOffsetCents,
      estimatedTaxCents: finalTax,
      netAmountCents,
      irrfDedoDuroEstimateCents: sale.irrfDedoDuroEstimateCents,
      nextBalanceCents: Math.max(0, prevBalance - sale.grossSaleCents),
      nextCostBasisCents: Math.max(0, prevCost - sale.costBasisReducedCents),
    };
  });

  const totalGrossCents = lines.reduce((acc, l) => acc + l.grossAmountCents, 0);
  const totalTaxBeforeOffsetCents = lines.reduce(
    (acc, l) => acc + l.estimatedTaxBeforeOffsetCents,
    0,
  );
  const totalEstimatedTaxCents = lines.reduce((acc, l) => acc + l.estimatedTaxCents, 0);
  const totalNetCents = lines.reduce((acc, l) => acc + l.netAmountCents, 0);
  const shortfallNetCents = Math.max(0, netTargetCents - totalNetCents);
  const isInsufficientBalance = shortfallNetCents > 0;

  return {
    requestedMode: input.mode,
    usedMode,
    netTargetCents,
    totalGrossCents,
    totalTaxBeforeOffsetCents,
    totalEstimatedTaxCents,
    totalNetCents,
    irrfDedoDuroEstimateCents: darfBreakdown.irrfDedoDuroEstimateCents,
    iterations,
    converged,
    isInsufficientBalance,
    shortfallNetCents,
    crisisOverflowNetCents,
    yellowShieldAutonomy,
    darfBreakdown,
    ownerScope: input.ownerScope,
    lines,
  };
}

/**
 * Confirma imutavelmente um saque planejado no `FirePortfolioState`.
 * - Rejeita IDs temporários com prefixo `__fire_whatif_` (Lei #26).
 * - Preserva `gross - tax === net` linha a linha e no total (Lei #24).
 * - Atualiza `currentBalanceCents`, `costBasisCents` (>= 0), `ownerBalances`,
 *   `accumulatedLossOffsetCents` e `accumulatedPendingDarfCents`.
 */
export function applyWithdrawalToPortfolioState(
  state: FirePortfolioState,
  plan: FireWithdrawalPlan,
  meta: ApplyWithdrawalMeta,
): ApplyWithdrawalResult {
  const cleanId = meta.id.trim();
  if (!cleanId) {
    throw new Error('ID do saque obrigatório para registrar execução.');
  }
  if (cleanId.startsWith(FIRE_WHATIF_ID_PREFIX)) {
    throw new Error(
      `Lei #26 violada: prefixo reservado ${FIRE_WHATIF_ID_PREFIX} não pode ser gravado na carteira real.`,
    );
  }

  const occurredAtIso = meta.occurredAtIso.trim() || state.updatedAt;
  const lineByPillarId = new Map<string, FirePlannedWithdrawalLine>();
  for (const line of plan.lines) {
    lineByPillarId.set(line.pillarId, line);
  }

  const ownerScope = meta.ownerScope ?? plan.ownerScope;

  const updatedPillars: FireAssetPillar[] = state.pillars.map((pillar) => {
    const line = lineByPillarId.get(pillar.id);
    if (!line || line.grossAmountCents === 0) return pillar;

    const effectiveScope: FireAssetOwnerScope = ownerScope ?? pillar.ownerScope;
    const nextOwnerBalances: Partial<Record<FireAssetOwnerScope, Cents>> | undefined =
      pillar.ownerBalances !== undefined
        ? { ...pillar.ownerBalances }
        : undefined;

    if (nextOwnerBalances !== undefined) {
      const prevOwner = safeNonNegInt(nextOwnerBalances[effectiveScope] ?? 0);
      nextOwnerBalances[effectiveScope] = Math.max(0, prevOwner - line.grossAmountCents);
    }

    return {
      ...pillar,
      currentBalanceCents: line.nextBalanceCents,
      costBasisCents: line.nextCostBasisCents,
      ownerBalances: nextOwnerBalances ?? pillar.ownerBalances,
      updatedAt: occurredAtIso,
    };
  });

  const recordLines: FireWithdrawalLine[] = plan.lines
    .filter((line) => line.grossAmountCents > 0)
    .map((line) => ({
      pillarId: line.pillarId,
      ticker: line.ticker,
      grossAmountCents: line.grossAmountCents,
      costBasisReducedCents: line.costBasisReducedCents,
      gainCents: line.gainCents,
      lossCents: line.lossCents,
      estimatedTaxCents: line.estimatedTaxCents,
      netAmountCents: line.netAmountCents,
      collectionMode: line.collectionMode,
    }));

  const totalGrossCents = recordLines.reduce((acc, l) => acc + l.grossAmountCents, 0);
  const totalEstimatedTaxCents = recordLines.reduce((acc, l) => acc + l.estimatedTaxCents, 0);
  const totalNetCents = recordLines.reduce((acc, l) => acc + l.netAmountCents, 0);

  const record: FireWithdrawalRecord = {
    id: cleanId,
    date: occurredAtIso.slice(0, 10),
    totalGrossCents,
    totalEstimatedTaxCents,
    totalNetCents,
    darfGeneratedCents: plan.darfBreakdown.taxAfterOffsetCents,
    darfPayableNowCents: plan.darfBreakdown.darfPayableNowCents,
    ownerScope,
    lines: recordLines,
    note: meta.note?.trim() || undefined,
    createdAt: occurredAtIso,
  };

  const nextState: FirePortfolioState = {
    ...state,
    pillars: updatedPillars,
    withdrawals: [...state.withdrawals, record],
    accumulatedLossOffsetCents: plan.darfBreakdown.nextAccumulatedLossOffsetCents,
    accumulatedPendingDarfCents: plan.darfBreakdown.nextPendingDarfCents,
    updatedAt: occurredAtIso,
  };

  return { state: nextState, record };
}
