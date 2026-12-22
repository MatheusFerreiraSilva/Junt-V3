/**
 * Helpers puros para gráficos SVG de Patrimônio, 3 Potes, Carteira & Liberdade FIRE (Etapa V2-34).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero bibliotecas externas.
 * - Valores monetários sempre inteiros em `Cents` e pesos em `Bps` (soma 10.000 bps).
 * - Zero `NaN`, `Infinity`, `-0`, zero registros `__fire_whatif_` e zero termos de profissão.
 */

import {
  annualBpsToMonthlyRate,
  computeFireNumberCents,
  computeUnlockedMonthlyIncomeCents,
  convertRealToNominalCents,
} from './fireIndependenceEngine';
import { computeOwnerFilteredPillarView } from './firePortfolioViewHelpers';
import {
  buildNiceTicks,
  computeLinearScale,
  formatCompactBrlAxis,
  type LinearScaleResult,
} from './flowChartsViewHelpers';
import type { Cents, ShieldStatusResult } from '../types/finance';
import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type Bps,
  type FireAnnualSnapshot,
  type FireAssetOwnerScope,
  type FireAssetPillar,
  type FirePortfolioState,
} from '../types/fire';
import { formatBRL } from '../utils/currency';

export const FIRE_PILLAR_CHART_COLORS: Readonly<Record<string, string>> = {
  WRLD11: '#4B6BFB',
  IMAB11: '#10B981',
  B5P211: '#D97706',
  DIVO11: '#F15B4C',
};

const FALLBACK_COLORS = ['#4B6BFB', '#10B981', '#D97706', '#F15B4C'] as const;

function cleanFinite(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback;
  return value === 0 || Object.is(value, -0) ? 0 : value;
}

function cleanNonNegInt(value: number): Cents {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const rounded = Math.round(value);
  return rounded <= 0 || Object.is(rounded, -0) ? 0 : rounded;
}

function cleanInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded === 0 || Object.is(rounded, -0) ? 0 : rounded;
}

function formatBpsPercentLabel(bps: Bps, decimals = 0): string {
  const safe = cleanFinite(bps, 0) / 100;
  return `${safe.toFixed(decimals).replace('.', ',')}%`;
}

function formatSignedDriftPp(driftBps: Bps): string {
  const safe = cleanInt(driftBps);
  if (safe === 0) return '0,0 p.p.';
  const pp = (Math.abs(safe) / 100).toFixed(1).replace('.', ',');
  return `${safe > 0 ? '+' : '-'}${pp} p.p.`;
}

function allocateLargestRemainderBps(
  values: readonly number[],
  totalBps: Bps = BPS_TOTAL,
): Bps[] {
  if (values.length === 0) return [];
  const safeVals = values.map((v) => Math.max(0, cleanFinite(v, 0)));
  const sum = safeVals.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) {
    const base = Math.floor(totalBps / values.length);
    const rem = totalBps - base * values.length;
    return safeVals.map((_, idx) => base + (idx < rem ? 1 : 0));
  }

  const raw = safeVals.map((v, idx) => {
    const exact = (v * totalBps) / sum;
    const floored = Math.floor(exact);
    return { idx, floored, remainder: exact - floored, weight: v };
  });

  const flooredSum = raw.reduce((acc, r) => acc + r.floored, 0);
  let remaining = totalBps - flooredSum;

  const order = [...raw].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    if (b.weight !== a.weight) return b.weight - a.weight;
    return a.idx - b.idx;
  });

  for (let i = 0; i < order.length && remaining > 0; i += 1) {
    order[i].floored += 1;
    remaining -= 1;
  }

  return raw.map((r) => cleanNonNegInt(r.floored));
}

export interface SvgCartesianPoint {
  x: number;
  y: number;
}

/**
 * Converte coordenadas polares (ângulo em graus, 0° à direita, -90° no topo) em cartesianas.
 */
export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
): SvgCartesianPoint {
  const safeR = Math.max(0, cleanFinite(radius, 0));
  const rad = (cleanFinite(angleDeg, 0) * Math.PI) / 180;
  return {
    x: cleanFinite(cx + safeR * Math.cos(rad)),
    y: cleanFinite(cy + safeR * Math.sin(rad)),
  };
}

/**
 * Constrói comando `d` de arco SVG seguro. Arcos >= 359,9° são divididos em dois semicírculos
 * para evitar colapso geométrico no SVG.
 */
export function describeSvgArc(
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number,
): string {
  const r = Math.max(0, cleanFinite(radius, 0));
  if (r <= 0) return '';

  const start = cleanFinite(startAngleDeg, -90);
  const end = cleanFinite(endAngleDeg, start);
  const sweep = end - start;
  if (Math.abs(sweep) < 0.01) return '';

  if (Math.abs(sweep) >= 359.9) {
    const dir = sweep >= 0 ? 1 : -1;
    const mid = start + 180 * dir;
    const p0 = polarToCartesian(cx, cy, r, start);
    const pMid = polarToCartesian(cx, cy, r, mid);
    const pEnd = polarToCartesian(cx, cy, r, start + 359.9 * dir);
    const sweepFlag = dir > 0 ? 1 : 0;
    return [
      `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)}`,
      `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${sweepFlag} ${pMid.x.toFixed(2)} ${pMid.y.toFixed(2)}`,
      `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${sweepFlag} ${pEnd.x.toFixed(2)} ${pEnd.y.toFixed(2)}`,
    ].join(' ');
  }

  const pStart = polarToCartesian(cx, cy, r, start);
  const pEnd = polarToCartesian(cx, cy, r, end);
  const largeArcFlag = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;

  return `M ${pStart.x.toFixed(2)} ${pStart.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArcFlag} ${sweepFlag} ${pEnd.x.toFixed(2)} ${pEnd.y.toFixed(2)}`;
}

export interface ThinDonutInputSlice {
  id: string;
  label: string;
  ticker?: string;
  valueCents: Cents;
  targetBps?: Bps;
  color: string;
  subtitle?: string;
  badgeText?: string;
  tone?: 'emerald' | 'coral' | 'cobalt' | 'marigold' | 'calm' | 'watch' | 'over';
}

export interface ThinDonutSegment {
  id: string;
  label: string;
  ticker?: string;
  valueCents: Cents;
  formattedValue: string;
  shareBps: Bps;
  sharePercentLabel: string;
  targetBps: Bps;
  driftBps: Bps;
  color: string;
  startAngleDeg: number;
  endAngleDeg: number;
  pathData: string;
  isGhost: boolean;
  subtitle: string;
  badgeText?: string;
  tone: 'emerald' | 'coral' | 'cobalt' | 'marigold' | 'calm' | 'watch' | 'over';
}

export interface ThinDonutModel {
  mode: 'actual' | 'target_ghost';
  totalValueCents: Cents;
  centerEyebrow: string;
  centerValue: string;
  centerHint: string;
  segments: ThinDonutSegment[];
  radius: number;
  strokeWidth: number;
  viewBoxSize: number;
}

export interface ThinDonutBuildOptions {
  viewBoxSize?: number;
  radius?: number;
  strokeWidth?: number;
  centerEyebrow?: string;
  centerValue?: string;
  centerHint?: string;
  gapDeg?: number;
}

/**
 * Monta segmentos geométricos de rosca fina com soma exata de `10.000 bps` (maiores restos).
 * Quando todos os valores são zero, entra em modo `target_ghost` exibindo o plano alvo tracejado.
 */
export function buildThinDonutSegments(
  inputSlices: readonly ThinDonutInputSlice[],
  options: ThinDonutBuildOptions = {},
): ThinDonutModel {
  const viewBoxSize = options.viewBoxSize ?? 200;
  const cx = viewBoxSize / 2;
  const cy = viewBoxSize / 2;
  const radius = options.radius ?? 74;
  const strokeWidth = options.strokeWidth ?? 14;
  const gapDeg = Math.max(0, Math.min(4, options.gapDeg ?? 1.8));

  const totalValueCents = inputSlices.reduce(
    (acc, s) => acc + cleanNonNegInt(s.valueCents),
    0,
  );
  const isGhost = totalValueCents <= 0;

  if (inputSlices.length === 0) {
    return {
      mode: 'target_ghost',
      totalValueCents: 0,
      centerEyebrow: options.centerEyebrow ?? 'Total',
      centerValue: options.centerValue ?? formatBRL(0),
      centerHint: options.centerHint ?? 'Sem itens ativos',
      segments: [],
      radius,
      strokeWidth,
      viewBoxSize,
    };
  }

  const rawWeights = isGhost
    ? inputSlices.map((s) => Math.max(0, cleanFinite(s.targetBps ?? 1, 1)))
    : inputSlices.map((s) => cleanNonNegInt(s.valueCents));

  const sharesBps = allocateLargestRemainderBps(rawWeights, BPS_TOTAL);
  const targetsBps = inputSlices.map((s, idx) =>
    s.targetBps !== undefined ? cleanNonNegInt(s.targetBps) : sharesBps[idx] ?? 0,
  );

  const nonZeroCount = sharesBps.filter((b) => b > 0).length;
  const effectiveGap = nonZeroCount > 1 ? gapDeg : 0;

  let cursorDeg = -90;
  const segments: ThinDonutSegment[] = inputSlices.map((slice, idx) => {
    const shareBps = sharesBps[idx] ?? 0;
    const targetBps = targetsBps[idx] ?? 0;
    const valueCents = cleanNonNegInt(slice.valueCents);
    const fullSweep = (shareBps / BPS_TOTAL) * 360;
    const startAngleDeg = cursorDeg + effectiveGap / 2;
    const endAngleDeg =
      shareBps <= 0
        ? cursorDeg
        : Math.max(startAngleDeg + 0.3, cursorDeg + fullSweep - effectiveGap / 2);
    cursorDeg += fullSweep;

    const pathData =
      shareBps > 0
        ? describeSvgArc(cx, cy, radius, startAngleDeg, endAngleDeg)
        : '';

    const driftBps = isGhost ? 0 : cleanInt(shareBps - targetBps);

    return {
      id: slice.id,
      label: slice.label,
      ticker: slice.ticker,
      valueCents,
      formattedValue: formatBRL(valueCents),
      shareBps,
      sharePercentLabel: formatBpsPercentLabel(shareBps, shareBps % 100 === 0 ? 0 : 1),
      targetBps,
      driftBps,
      color: slice.color,
      startAngleDeg,
      endAngleDeg,
      pathData,
      isGhost,
      subtitle:
        slice.subtitle ??
        (isGhost
          ? `Peso planejado: ${formatBpsPercentLabel(targetBps, 0)}`
          : `Fatia atual: ${formatBpsPercentLabel(shareBps, 1)}`),
      badgeText: slice.badgeText,
      tone: slice.tone ?? 'cobalt',
    };
  });

  return {
    mode: isGhost ? 'target_ghost' : 'actual',
    totalValueCents,
    centerEyebrow: options.centerEyebrow ?? (isGhost ? 'Plano alvo' : 'Total'),
    centerValue: options.centerValue ?? formatBRL(totalValueCents),
    centerHint:
      options.centerHint ??
      (isGhost ? 'Aguardando 1º aporte' : `${segments.length} partes`),
    segments,
    radius,
    strokeWidth,
    viewBoxSize,
  };
}

export interface FirePortfolioDonutModel {
  donut: ThinDonutModel;
  ownerFilter: FireAssetOwnerScope;
  toleranceBps: Bps;
  totalBalanceCents: Cents;
  hasAnyBalance: boolean;
  overBandCount: number;
}

/**
 * Monta modelo da rosca fina dos 4 ETFs da carteira, respeitando filtro de titularidade
 * e ignorando registros sintéticos `__fire_whatif_`.
 */
export function buildFirePortfolioDonutModel(
  pillars: readonly FireAssetPillar[],
  ownerFilter: FireAssetOwnerScope,
  toleranceBps: Bps = 500,
): FirePortfolioDonutModel {
  const safeTolerance = Math.max(50, cleanNonNegInt(toleranceBps) || 500);
  const cleanPillars = pillars.filter(
    (p) => p.isActive && !p.id.startsWith(FIRE_WHATIF_ID_PREFIX),
  );

  const filteredView = computeOwnerFilteredPillarView(cleanPillars, ownerFilter);

  const slices: ThinDonutInputSlice[] = filteredView.items.map((row, idx) => {
    const tickerKey = row.pillar.ticker.toUpperCase();
    const color =
      FIRE_PILLAR_CHART_COLORS[tickerKey] ??
      FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
    const absDrift = Math.abs(row.driftBps);
    const overBand = filteredView.hasAnyBalance && absDrift > safeTolerance;

    const badgeText = !filteredView.hasAnyBalance
      ? `Alvo ${formatBpsPercentLabel(row.targetWeightBps, 0)}`
      : overBand
        ? row.driftBps > 0
          ? 'Acima da faixa'
          : 'Abaixo da faixa'
        : 'Dentro da faixa';

    const subtitle = !filteredView.hasAnyBalance
      ? `Peso combinado: ${formatBpsPercentLabel(row.targetWeightBps, 0)} da carteira`
      : `Atual ${formatBpsPercentLabel(row.currentWeightBps, 1)} · Alvo ${formatBpsPercentLabel(row.targetWeightBps, 0)} (${formatSignedDriftPp(row.driftBps)})`;

    return {
      id: row.pillar.id,
      label: row.pillar.displayName,
      ticker: row.pillar.ticker,
      valueCents: row.balanceCents,
      targetBps: row.targetWeightBps,
      color,
      subtitle,
      badgeText,
      tone: !filteredView.hasAnyBalance
        ? 'cobalt'
        : overBand
          ? row.driftBps > 0
            ? 'watch'
            : 'over'
          : 'calm',
    };
  });

  const overBandCount = filteredView.hasAnyBalance
    ? filteredView.items.filter((r) => Math.abs(r.driftBps) > safeTolerance).length
    : 0;

  const ownerHint =
    ownerFilter === 'joint'
      ? 'Carteira consolidada'
      : 'Visão individual selecionada';

  const donut = buildThinDonutSegments(slices, {
    centerEyebrow: filteredView.hasAnyBalance ? 'Saldo atual' : 'Plano alvo',
    centerValue: formatBRL(filteredView.totalBalanceCents),
    centerHint: filteredView.hasAnyBalance
      ? overBandCount > 0
        ? `${overBandCount} fora da faixa`
        : ownerHint
      : 'Aguardando 1º aporte',
  });

  return {
    donut,
    ownerFilter,
    toleranceBps: safeTolerance,
    totalBalanceCents: filteredView.totalBalanceCents,
    hasAnyBalance: filteredView.hasAnyBalance,
    overBandCount,
  };
}

export interface SnapshotTimelinePointView {
  id: string;
  year: number;
  label: string;
  balanceCents: Cents;
  costBasisCents: Cents;
  gainLossCents: Cents;
  formattedBalance: string;
  formattedCostBasis: string;
  formattedGainLoss: string;
}

export interface FireSnapshotsTimelineModel {
  state: 'empty' | 'single_point' | 'ready';
  points: SnapshotTimelinePointView[];
  yScale: LinearScaleResult;
  yTicks: number[];
}

/**
 * Monta linha do tempo anual (Valor Atual vs Você Pôs) com estados `empty | single_point | ready`.
 * Ignora qualquer snapshot sintético `__fire_whatif_`.
 */
export function buildFireSnapshotsTimelineModel(
  annualSnapshots: readonly FireAnnualSnapshot[],
  liveTotals?: { totalBalanceCents: Cents; totalCostBasisCents: Cents },
): FireSnapshotsTimelineModel {
  const realSnapshots = annualSnapshots
    .filter((s) => !s.id.startsWith(FIRE_WHATIF_ID_PREFIX) && Number.isFinite(s.year))
    .sort((a, b) => a.year - b.year);

  const byYear = new Map<number, SnapshotTimelinePointView>();
  for (const snap of realSnapshots) {
    const bal = cleanNonNegInt(snap.totalBalanceCents);
    const cost = cleanNonNegInt(snap.totalCostBasisCents);
    const gain = cleanInt(bal - cost);
    byYear.set(Math.trunc(snap.year), {
      id: snap.id,
      year: Math.trunc(snap.year),
      label: String(Math.trunc(snap.year)),
      balanceCents: bal,
      costBasisCents: cost,
      gainLossCents: gain,
      formattedBalance: formatBRL(bal),
      formattedCostBasis: formatBRL(cost),
      formattedGainLoss: `${gain > 0 ? '+' : ''}${formatBRL(gain)}`,
    });
  }

  if (
    byYear.size === 0 &&
    liveTotals &&
    (cleanNonNegInt(liveTotals.totalBalanceCents) > 0 ||
      cleanNonNegInt(liveTotals.totalCostBasisCents) > 0)
  ) {
    const currentYear = 2026;
    const bal = cleanNonNegInt(liveTotals.totalBalanceCents);
    const cost = cleanNonNegInt(liveTotals.totalCostBasisCents);
    const gain = cleanInt(bal - cost);
    byYear.set(currentYear, {
      id: `live_${currentYear}`,
      year: currentYear,
      label: `${currentYear} (hoje)`,
      balanceCents: bal,
      costBasisCents: cost,
      gainLossCents: gain,
      formattedBalance: formatBRL(bal),
      formattedCostBasis: formatBRL(cost),
      formattedGainLoss: `${gain > 0 ? '+' : ''}${formatBRL(gain)}`,
    });
  }

  const points = [...byYear.values()].sort((a, b) => a.year - b.year);
  const allValues = points.flatMap((p) => [p.balanceCents, p.costBasisCents]);
  const yScale = computeLinearScale(allValues.length > 0 ? allValues : [0, 100000], {
    includeZero: true,
    paddingRatio: 0.12,
  });
  const yTicks = buildNiceTicks(yScale.min, yScale.max, 3);

  const state: FireSnapshotsTimelineModel['state'] =
    points.length === 0 ? 'empty' : points.length === 1 ? 'single_point' : 'ready';

  return { state, points, yScale, yTicks };
}

export interface FreedomDualCurvePoint {
  yearIndex: number;
  label: string;
  realBalanceCents: Cents;
  nominalBalanceCents: Cents;
  unlockedMonthlyRealCents: Cents;
  formattedReal: string;
  formattedNominal: string;
  formattedUnlockedMonthly: string;
  isTargetReachedPoint: boolean;
}

export interface FreedomDualCurveModel {
  isEmpty: boolean;
  horizonYears: number;
  fireNumberRealCents: Cents;
  formattedFireNumberReal: string;
  points: FreedomDualCurvePoint[];
  yScale: LinearScaleResult;
  yTicks: number[];
  formatYTick: (value: number) => string;
}

/**
 * Projeta curva dupla anual Real vs Nominal (Fisher) sobre `fireIndependenceEngine.ts`.
 */
export function buildFreedomDualCurveModel(
  fireState: FirePortfolioState,
): FreedomDualCurveModel {
  const realPillars = fireState.pillars.filter(
    (p) => p.isActive && !p.id.startsWith(FIRE_WHATIF_ID_PREFIX),
  );
  const startingBalanceCents = realPillars.reduce(
    (acc, p) => acc + cleanNonNegInt(p.currentBalanceCents),
    0,
  );
  const monthlyContribCents = cleanNonNegInt(
    fireState.settings.monthlyPlannedContributionCents ?? 0,
  );
  const targetMonthlySpendCents = cleanNonNegInt(
    fireState.settings.monthlyTargetSpendCents,
  );
  const swrBps = cleanNonNegInt(fireState.settings.swrBps) || 400;
  const realReturnBps = cleanInt(fireState.settings.realReturnBps);
  const inflationBps = cleanNonNegInt(fireState.settings.inflationBps);
  const baseYears = cleanNonNegInt(fireState.settings.coastYearsToRetirement ?? 20);
  const horizonYears = Math.min(40, Math.max(20, baseYears + 5));

  const fireNumberRealCents =
    targetMonthlySpendCents > 0
      ? cleanNonNegInt(computeFireNumberCents(targetMonthlySpendCents, swrBps))
      : 0;

  if (startingBalanceCents === 0 && monthlyContribCents === 0 && fireNumberRealCents === 0) {
    const emptyScale = computeLinearScale([0, 100_000], { includeZero: true });
    return {
      isEmpty: true,
      horizonYears,
      fireNumberRealCents: 0,
      formattedFireNumberReal: formatBRL(0),
      points: [],
      yScale: emptyScale,
      yTicks: buildNiceTicks(emptyScale.min, emptyScale.max, 3),
      formatYTick: formatCompactBrlAxis,
    };
  }

  const rMonthly = annualBpsToMonthlyRate(realReturnBps);
  const points: FreedomDualCurvePoint[] = [];
  let realBalanceFloat = startingBalanceCents;

  for (let year = 0; year <= horizonYears; year += 1) {
    if (year > 0) {
      for (let m = 0; m < 12; m += 1) {
        realBalanceFloat = realBalanceFloat * (1 + rMonthly) + monthlyContribCents;
      }
    }
    const realBalanceCents = cleanNonNegInt(realBalanceFloat);
    const nominalBalanceCents = cleanNonNegInt(
      convertRealToNominalCents(realBalanceCents, inflationBps, year * 12),
    );
    const unlockedMonthlyRealCents = cleanNonNegInt(
      computeUnlockedMonthlyIncomeCents(realBalanceCents, swrBps),
    );

    points.push({
      yearIndex: year,
      label: year === 0 ? 'Hoje' : `Ano ${year}`,
      realBalanceCents,
      nominalBalanceCents,
      unlockedMonthlyRealCents,
      formattedReal: formatBRL(realBalanceCents),
      formattedNominal: formatBRL(nominalBalanceCents),
      formattedUnlockedMonthly: formatBRL(unlockedMonthlyRealCents),
      isTargetReachedPoint:
        fireNumberRealCents > 0 && realBalanceCents >= fireNumberRealCents,
    });
  }

  const allValues = [
    ...points.flatMap((p) => [p.realBalanceCents, p.nominalBalanceCents]),
    ...(fireNumberRealCents > 0 ? [fireNumberRealCents] : []),
  ];
  const yScale = computeLinearScale(allValues, {
    includeZero: true,
    paddingRatio: 0.08,
  });
  const yTicks = buildNiceTicks(yScale.min, yScale.max, 3);

  return {
    isEmpty: false,
    horizonYears,
    fireNumberRealCents,
    formattedFireNumberReal: formatBRL(fireNumberRealCents),
    points,
    yScale,
    yTicks,
    formatYTick: formatCompactBrlAxis,
  };
}

/**
 * Monta modelo de rosca fina dos 3 Potes (Escudo, Sonhos e Liberdade) em Patrimônio.
 * Livre de termos médicos e com soma exata de `10.000 bps`.
 */
export function buildThreePotsDonutModel(
  shieldStatus: ShieldStatusResult,
  overrideFirePortfolioTotalCents?: Cents,
): ThinDonutModel {
  const shieldCents = cleanNonNegInt(shieldStatus.shieldBalanceCents);
  const dreamsCents = cleanNonNegInt(shieldStatus.dreamsBalanceCents);
  const freedomCents =
    typeof overrideFirePortfolioTotalCents === 'number' &&
    Number.isFinite(overrideFirePortfolioTotalCents)
      ? cleanNonNegInt(overrideFirePortfolioTotalCents)
      : cleanNonNegInt(shieldStatus.freedomBalanceCents);
  const total = shieldCents + dreamsCents + freedomCents;
  const shieldedMonths = Math.max(0, cleanFinite(shieldStatus.shieldedMonths, 0));
  const targetMonths = cleanNonNegInt(shieldStatus.targetMonths);
  const coveragePercent = Math.max(0, cleanFinite(shieldStatus.coveragePercent, 0));

  const slices: ThinDonutInputSlice[] = [
    {
      id: 'pot_shield',
      label: 'Escudo da Casa',
      valueCents: shieldCents,
      targetBps: 3500,
      color: '#4B6BFB',
      subtitle:
        targetMonths > 0
          ? `Cobre ${shieldedMonths.toFixed(1).replace('.', ',')} de ${targetMonths} meses planejados`
          : 'Reserva imediata da casa',
      badgeText: coveragePercent >= 100 ? 'Meta completa' : 'Em construção',
      tone: coveragePercent >= 100 ? 'emerald' : 'cobalt',
    },
    {
      id: 'pot_dreams',
      label: 'Sonhos & Metas',
      valueCents: dreamsCents,
      targetBps: 2500,
      color: '#D97706',
      subtitle: 'Objetivos com prazo definido para os próximos anos',
      badgeText: 'Médio prazo',
      tone: 'watch',
    },
    {
      id: 'pot_freedom',
      label: 'Liberdade',
      valueCents: freedomCents,
      targetBps: 4000,
      color: '#10B981',
      subtitle: 'Capital de longo prazo que trabalha por você',
      badgeText: 'Longo prazo',
      tone: 'emerald',
    },
  ];

  return buildThinDonutSegments(slices, {
    centerEyebrow: total > 0 ? '3 Potes' : 'Plano inicial',
    centerValue: formatBRL(total),
    centerHint:
      total > 0
        ? `${shieldedMonths.toFixed(1).replace('.', ',')}m no Escudo`
        : 'Aguardando 1º aporte',
  });
}
