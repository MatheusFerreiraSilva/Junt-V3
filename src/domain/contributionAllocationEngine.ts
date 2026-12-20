/**
 * Motor Matemático de Aporte, Rebalanceamento & Radar de Desvio — Protocolo 14 (Etapa V2-27).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro e determinístico (sem React, sem Date.now() implícito, sem I/O).
 * - Aritmética estrita em inteiros `Cents` e `Bps` (zero `-0`, `NaN`, `Infinity`).
 * - Hamilton (Maiores Restos) com BigInt para evitar qualquer perda de precisão.
 * - Aporte Zero-IR: nunca gera ordem de venda (`requiresSell: false`).
 * - Compatível com as Leis Invioláveis #21–#26.
 */

import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type Bps,
  type Cents,
  type FireAssetOwnerScope,
  type FireAssetPillar,
  type FireContributionLine,
  type FireContributionRecord,
  type FirePortfolioState,
} from '../types/fire';
import { formatBRL } from '../utils/currency';

export type FireContributionMode =
  | 'standard_hamilton'
  | 'zero_ir_deficit'
  | 'zero_ir_min_orders';

export type FireDriftStatus = 'balanced' | 'overweight' | 'underweight';

export interface FirePillarDriftItem {
  pillarId: string;
  ticker: string;
  displayName: string;
  currentBalanceCents: Cents;
  targetWeightBps: Bps;
  currentWeightBps: Bps;
  driftBps: Bps;
  absDriftBps: Bps;
  status: FireDriftStatus;
  needsAttention: boolean;
}

export interface FirePortfolioDriftRadar {
  toleranceBps: Bps;
  totalBalanceCents: Cents;
  maxAbsDriftBps: Bps;
  hasAlert: boolean;
  items: FirePillarDriftItem[];
}

export interface PlanFireContributionInput {
  pillars: readonly FireAssetPillar[];
  totalAmountCents: Cents;
  mode: FireContributionMode;
  maxOrders?: number;
  toleranceBps?: Bps;
  unitPricesByPillarId?: Readonly<Record<string, Cents | undefined>>;
  ownerScope?: FireAssetOwnerScope;
}

export interface FirePlannedContributionLine {
  pillarId: string;
  ticker: string;
  displayName: string;
  targetWeightBps: Bps;
  deficitBeforeCents: Cents;
  plannedAmountCents: Cents;
  executedAmountCents: Cents;
  unitPriceCents?: Cents;
  shares?: number;
  residualCents: Cents;
  projectedBalanceCents: Cents;
}

export interface FireContributionPlan {
  mode: FireContributionMode;
  requiresSell: false;
  totalInputCents: Cents;
  totalPlannedCents: Cents;
  totalExecutedCents: Cents;
  totalResidualCents: Cents;
  orderCount: number;
  ownerScope?: FireAssetOwnerScope;
  lines: FirePlannedContributionLine[];
  driftBefore: FirePortfolioDriftRadar;
  driftAfter: FirePortfolioDriftRadar;
  invariantOk: boolean;
}

export interface ApplyContributionMeta {
  id: string;
  occurredAtIso: string;
  ownerScope?: FireAssetOwnerScope;
  note?: string;
}

export interface ApplyContributionResult {
  state: FirePortfolioState;
  record: FireContributionRecord;
}

function safeNonNegInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const rounded = Math.round(value);
  return rounded <= 0 ? 0 : rounded;
}

function safeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? 0 : rounded;
}

function roundBigIntDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) return 0n;
  if (numerator >= 0n) {
    return (numerator + denominator / 2n) / denominator;
  }
  return -((-numerator + denominator / 2n) / denominator);
}

/**
 * Método de Hamilton (Maiores Restos) exato em BigInt.
 * Empate determinístico: maior resto fracionário → maior peso → menor índice.
 */
export function allocateByHamilton(
  totalCents: Cents,
  weights: readonly number[],
): Cents[] {
  const count = weights.length;
  if (count === 0) return [];
  const total = safeNonNegInt(totalCents);
  if (total === 0) return Array<Cents>(count).fill(0);

  const sanitizedWeights = weights.map((w) => safeNonNegInt(w));
  const sumW = sanitizedWeights.reduce<bigint>((acc, w) => acc + BigInt(w), 0n);
  if (sumW <= 0n) return Array<Cents>(count).fill(0);

  const totalBig = BigInt(total);
  const items = sanitizedWeights.map((w, index) => {
    const numerator = totalBig * BigInt(w);
    const floor = numerator / sumW;
    const remainder = numerator % sumW;
    return {
      index,
      weight: w,
      floor,
      remainder,
    };
  });

  const floorSum = items.reduce<bigint>((acc, item) => acc + item.floor, 0n);
  let remaining = Number(totalBig - floorSum);

  const ranked = [...items].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    if (b.weight !== a.weight) {
      return b.weight - a.weight;
    }
    return a.index - b.index;
  });

  const allocation = items.map((item) => Number(item.floor));
  for (let i = 0; i < ranked.length && remaining > 0; i += 1) {
    if (ranked[i].weight <= 0) continue;
    allocation[ranked[i].index] += 1;
    remaining -= 1;
  }

  return allocation.map((v) => safeNonNegInt(v));
}

/**
 * Radar de desvio da carteira em relação aos pesos-alvo (`±5 p.p.` = `500 bps` padrão).
 * Alerta dispara quando `absDriftBps >= toleranceBps` e há saldo total positivo.
 */
export function computePortfolioDriftRadar(
  pillars: readonly FireAssetPillar[],
  toleranceBps: Bps = 500,
): FirePortfolioDriftRadar {
  const safeTolerance = Math.max(1, safeNonNegInt(toleranceBps) || 500);
  const active = pillars.filter((p) => p.isActive);
  const totalBalanceCents = active.reduce(
    (acc, p) => acc + safeNonNegInt(p.currentBalanceCents),
    0,
  );

  // Aloca os currentWeightBps com Hamilton quando há saldo para somar exatamente 10.000 bps.
  const currentWeights =
    totalBalanceCents > 0
      ? allocateByHamilton(
          BPS_TOTAL,
          active.map((p) => safeNonNegInt(p.currentBalanceCents)),
        )
      : active.map(() => 0);

  let maxAbsDriftBps = 0;
  let hasAlert = false;

  const items: FirePillarDriftItem[] = active.map((pillar, idx) => {
    const currentBalanceCents = safeNonNegInt(pillar.currentBalanceCents);
    const targetWeightBps = safeNonNegInt(pillar.targetWeightBps);
    const currentWeightBps = currentWeights[idx] ?? 0;
    const driftBps =
      totalBalanceCents > 0 ? safeInt(currentWeightBps - targetWeightBps) : 0;
    const absDriftBps = Math.abs(driftBps);
    const status: FireDriftStatus =
      absDriftBps === 0
        ? 'balanced'
        : driftBps > 0
          ? 'overweight'
          : 'underweight';
    const needsAttention = totalBalanceCents > 0 && absDriftBps >= safeTolerance;

    if (absDriftBps > maxAbsDriftBps) maxAbsDriftBps = absDriftBps;
    if (needsAttention) hasAlert = true;

    return {
      pillarId: pillar.id,
      ticker: pillar.ticker,
      displayName: pillar.displayName,
      currentBalanceCents,
      targetWeightBps,
      currentWeightBps,
      driftBps,
      absDriftBps,
      status,
      needsAttention,
    };
  });

  return {
    toleranceBps: safeTolerance,
    totalBalanceCents,
    maxAbsDriftBps,
    hasAlert,
    items,
  };
}

function computePostContributionDeficits(
  active: readonly FireAssetPillar[],
  totalInputCents: Cents,
): Cents[] {
  const currentTotal = active.reduce(
    (acc, p) => acc + safeNonNegInt(p.currentBalanceCents),
    0,
  );
  const targetTotal = currentTotal + safeNonNegInt(totalInputCents);
  const targetBalances = allocateByHamilton(
    targetTotal,
    active.map((p) => safeNonNegInt(p.targetWeightBps)),
  );
  return active.map((pillar, idx) =>
    Math.max(0, (targetBalances[idx] ?? 0) - safeNonNegInt(pillar.currentBalanceCents)),
  );
}

/**
 * Planeja um aporte em 3 modos sem jamais recomendar vendas:
 * - `standard_hamilton`: divide proporcionalmente pelos pesos-alvo via Hamilton.
 * - `zero_ir_deficit`: concentra nos pilares atrasados (proporcional ao déficit pós-aporte).
 * - `zero_ir_min_orders`: concentra nos `maxOrders` maiores déficits (padrão: até 2 ordens).
 */
export function planFireContribution(
  input: PlanFireContributionInput,
): FireContributionPlan {
  const active = input.pillars.filter((p) => p.isActive);
  const totalInputCents = safeNonNegInt(input.totalAmountCents);
  const toleranceBps = Math.max(1, safeNonNegInt(input.toleranceBps ?? 500) || 500);
  const driftBefore = computePortfolioDriftRadar(active, toleranceBps);

  if (active.length === 0 || totalInputCents === 0) {
    return {
      mode: input.mode,
      requiresSell: false,
      totalInputCents,
      totalPlannedCents: 0,
      totalExecutedCents: 0,
      totalResidualCents: totalInputCents,
      orderCount: 0,
      ownerScope: input.ownerScope,
      lines: active.map((pillar) => ({
        pillarId: pillar.id,
        ticker: pillar.ticker,
        displayName: pillar.displayName,
        targetWeightBps: safeNonNegInt(pillar.targetWeightBps),
        deficitBeforeCents: 0,
        plannedAmountCents: 0,
        executedAmountCents: 0,
        unitPriceCents: pillar.lastUnitPriceCents,
        shares: pillar.lastUnitPriceCents ? 0 : undefined,
        residualCents: 0,
        projectedBalanceCents: safeNonNegInt(pillar.currentBalanceCents),
      })),
      driftBefore,
      driftAfter: driftBefore,
      invariantOk: true,
    };
  }

  const deficits = computePostContributionDeficits(active, totalInputCents);
  const sumDeficits = deficits.reduce((acc, d) => acc + d, 0);
  const targetWeights = active.map((p) => safeNonNegInt(p.targetWeightBps));

  let plannedAmounts: Cents[];
  if (input.mode === 'standard_hamilton' || sumDeficits === 0) {
    plannedAmounts = allocateByHamilton(totalInputCents, targetWeights);
  } else if (input.mode === 'zero_ir_deficit') {
    plannedAmounts = allocateByHamilton(totalInputCents, deficits);
  } else {
    const requestedMax =
      input.maxOrders !== undefined && Number.isFinite(input.maxOrders)
        ? Math.max(1, Math.trunc(input.maxOrders))
        : 2;
    const positiveIndices = deficits
      .map((deficit, index) => ({
        index,
        deficit,
        weight: targetWeights[index] ?? 0,
      }))
      .filter((item) => item.deficit > 0)
      .sort((a, b) => {
        if (b.deficit !== a.deficit) return b.deficit - a.deficit;
        if (b.weight !== a.weight) return b.weight - a.weight;
        return a.index - b.index;
      })
      .slice(0, requestedMax);

    const maskedWeights = active.map(() => 0);
    for (const item of positiveIndices) {
      maskedWeights[item.index] = item.deficit;
    }
    const sumMasked = maskedWeights.reduce((acc, w) => acc + w, 0);
    plannedAmounts =
      sumMasked > 0
        ? allocateByHamilton(totalInputCents, maskedWeights)
        : allocateByHamilton(totalInputCents, targetWeights);
  }

  const lines: FirePlannedContributionLine[] = active.map((pillar, idx) => {
    const plannedAmountCents = plannedAmounts[idx] ?? 0;
    const rawUnitPrice =
      input.unitPricesByPillarId?.[pillar.id] ?? pillar.lastUnitPriceCents;
    const unitPriceCents =
      rawUnitPrice !== undefined && safeNonNegInt(rawUnitPrice) > 0
        ? safeNonNegInt(rawUnitPrice)
        : undefined;

    let executedAmountCents = plannedAmountCents;
    let shares: number | undefined;
    let residualCents = 0;

    if (unitPriceCents !== undefined) {
      shares = Math.floor(plannedAmountCents / unitPriceCents);
      executedAmountCents = shares * unitPriceCents;
      residualCents = plannedAmountCents - executedAmountCents;
    }

    return {
      pillarId: pillar.id,
      ticker: pillar.ticker,
      displayName: pillar.displayName,
      targetWeightBps: safeNonNegInt(pillar.targetWeightBps),
      deficitBeforeCents: deficits[idx] ?? 0,
      plannedAmountCents,
      executedAmountCents,
      unitPriceCents,
      shares,
      residualCents,
      projectedBalanceCents:
        safeNonNegInt(pillar.currentBalanceCents) + executedAmountCents,
    };
  });

  const totalPlannedCents = lines.reduce((acc, l) => acc + l.plannedAmountCents, 0);
  const totalExecutedCents = lines.reduce((acc, l) => acc + l.executedAmountCents, 0);
  const totalResidualCents = lines.reduce((acc, l) => acc + l.residualCents, 0);
  const orderCount = lines.filter((l) => l.executedAmountCents > 0).length;

  const projectedPillars: FireAssetPillar[] = active.map((pillar, idx) => ({
    ...pillar,
    currentBalanceCents: lines[idx]?.projectedBalanceCents ?? pillar.currentBalanceCents,
  }));
  const driftAfter = computePortfolioDriftRadar(projectedPillars, toleranceBps);

  const invariantOk =
    totalPlannedCents === totalInputCents &&
    totalExecutedCents + totalResidualCents === totalInputCents;

  return {
    mode: input.mode,
    requiresSell: false,
    totalInputCents,
    totalPlannedCents,
    totalExecutedCents,
    totalResidualCents,
    orderCount,
    ownerScope: input.ownerScope,
    lines,
    driftBefore,
    driftAfter,
    invariantOk,
  };
}

/**
 * Confirma imutavelmente um aporte planejado no `FirePortfolioState`.
 * - Rejeita IDs temporários com prefixo `__fire_whatif_` (Lei #26).
 * - Grava `totalAmountCents === sum(lines.amountCents)` (executado) para cumprir a Lei #24.
 * - Preserva `residualTotalCents` e atualiza `currentBalanceCents`, `costBasisCents` e `ownerBalances`.
 */
export function applyContributionToPortfolioState(
  state: FirePortfolioState,
  plan: FireContributionPlan,
  meta: ApplyContributionMeta,
): ApplyContributionResult {
  const cleanId = meta.id.trim();
  if (!cleanId) {
    throw new Error('ID do aporte obrigatório para registrar execução.');
  }
  if (cleanId.startsWith(FIRE_WHATIF_ID_PREFIX)) {
    throw new Error(
      `Lei #26 violada: prefixo reservado ${FIRE_WHATIF_ID_PREFIX} não pode ser gravado na carteira real.`,
    );
  }

  const occurredAtIso = meta.occurredAtIso.trim() || state.updatedAt;
  const lineByPillarId = new Map<string, FirePlannedContributionLine>();
  for (const line of plan.lines) {
    lineByPillarId.set(line.pillarId, line);
  }

  const ownerScope = meta.ownerScope ?? plan.ownerScope;

  const updatedPillars: FireAssetPillar[] = state.pillars.map((pillar) => {
    const line = lineByPillarId.get(pillar.id);
    if (!line) return pillar;

    const effectiveScope: FireAssetOwnerScope = ownerScope ?? pillar.ownerScope;
    const prevBalance = safeNonNegInt(pillar.currentBalanceCents);
    const prevCostBasis = safeNonNegInt(pillar.costBasisCents);
    const addCents = safeNonNegInt(line.executedAmountCents);

    const nextOwnerBalances: Partial<Record<FireAssetOwnerScope, Cents>> = {
      ...(pillar.ownerBalances ?? {}),
    };
    if (addCents > 0 || pillar.ownerBalances !== undefined) {
      const prevOwner = safeNonNegInt(nextOwnerBalances[effectiveScope] ?? 0);
      nextOwnerBalances[effectiveScope] = prevOwner + addCents;
    }

    return {
      ...pillar,
      currentBalanceCents: prevBalance + addCents,
      costBasisCents: prevCostBasis + addCents,
      ownerBalances:
        Object.keys(nextOwnerBalances).length > 0 ? nextOwnerBalances : pillar.ownerBalances,
      lastUnitPriceCents: line.unitPriceCents ?? pillar.lastUnitPriceCents,
      updatedAt: occurredAtIso,
    };
  });

  const recordLines: FireContributionLine[] = plan.lines
    .filter((line) => line.executedAmountCents > 0 || line.plannedAmountCents > 0)
    .map((line) => ({
      pillarId: line.pillarId,
      ticker: line.ticker,
      amountCents: safeNonNegInt(line.executedAmountCents),
      plannedAmountCents: safeNonNegInt(line.plannedAmountCents),
      shares: line.shares,
      unitPriceCents: line.unitPriceCents,
      residualCents: safeNonNegInt(line.residualCents),
    }));

  const totalAmountCents = recordLines.reduce((acc, l) => acc + l.amountCents, 0);
  const residualTotalCents = recordLines.reduce(
    (acc, l) => acc + safeNonNegInt(l.residualCents ?? 0),
    0,
  );

  const record: FireContributionRecord = {
    id: cleanId,
    date: occurredAtIso.slice(0, 10),
    totalAmountCents,
    residualTotalCents,
    ownerScope,
    lines: recordLines,
    note: meta.note?.trim() || undefined,
    createdAt: occurredAtIso,
  };

  const nextState: FirePortfolioState = {
    ...state,
    pillars: updatedPillars,
    contributions: [...state.contributions, record],
    updatedAt: occurredAtIso,
  };

  return { state: nextState, record };
}

/**
 * Gera resumo limpo em texto pt-BR pronto para copiar na corretora.
 */
export function formatContributionOrdersText(plan: FireContributionPlan): string {
  const modeLabel =
    plan.mode === 'standard_hamilton'
      ? 'Proporcional ao alvo'
      : plan.mode === 'zero_ir_deficit'
        ? 'Aporte Zero-IR (proporcional ao déficit)'
        : 'Aporte Zero-IR (menos ordens)';

  const lines: string[] = [
    `Plano de Aporte Juntô — ${modeLabel}`,
    `Total informado: ${formatBRL(plan.totalInputCents)}`,
    `Executado: ${formatBRL(plan.totalExecutedCents)} · Troco: ${formatBRL(plan.totalResidualCents)}`,
    '',
  ];

  const activeOrders = plan.lines.filter(
    (l) => l.executedAmountCents > 0 || (l.shares !== undefined && l.plannedAmountCents > 0),
  );

  if (activeOrders.length === 0) {
    lines.push('Nenhuma ordem necessária para este valor.');
    return lines.join('\n');
  }

  for (const order of activeOrders) {
    if (order.shares !== undefined && order.unitPriceCents !== undefined) {
      lines.push(
        `• ${order.ticker}: ${order.shares} cota(s) × ${formatBRL(order.unitPriceCents)} = ${formatBRL(order.executedAmountCents)} (troco ${formatBRL(order.residualCents)})`,
      );
    } else {
      lines.push(`• ${order.ticker}: ${formatBRL(order.executedAmountCents)}`);
    }
  }

  return lines.join('\n');
}

export { roundBigIntDiv };
