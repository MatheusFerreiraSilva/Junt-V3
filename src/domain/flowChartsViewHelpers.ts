/**
 * Helpers puros para primitivas SVG & gráficos interativos de Fluxo (Etapa V2-33).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero dependências externas, zero React, zero DOM.
 * - Zero recálculo contábil: consome estritamente os snapshots de domínio do Juntô.
 * - Zero `NaN`, `Infinity`, `-0`, e zero jargões banidos ou termos específicos de profissão.
 */

import type {
  CategoryBudgetStatus,
  Cents,
  FullAppDomainSnapshot,
  MonthlyCalendarCashflowResult,
} from '../types/finance';
import { formatBRL } from '../utils/currency';

function cleanFinite(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback;
  return value === 0 ? 0 : value;
}

export interface LinearScaleOptions {
  includeZero?: boolean;
  paddingRatio?: number;
}

export interface LinearScaleResult {
  min: number;
  max: number;
  span: number;
  zeroRatio: number;
  toRatio: (value: number) => number;
  toPixel: (value: number, startPx: number, endPx: number) => number;
}

/**
 * Calcula escala linear segura com proteção contra array vazio, valores constantes ou NaN.
 */
export function computeLinearScale(
  values: readonly number[],
  options: LinearScaleOptions = {},
): LinearScaleResult {
  const includeZero = options.includeZero !== false;
  const paddingRatio = Math.min(0.35, Math.max(0, options.paddingRatio ?? 0.08));

  const finiteValues = values
    .map((v) => cleanFinite(v, Number.NaN))
    .filter((v) => Number.isFinite(v));

  let rawMin = finiteValues.length > 0 ? Math.min(...finiteValues) : 0;
  let rawMax = finiteValues.length > 0 ? Math.max(...finiteValues) : 100;

  if (includeZero) {
    rawMin = Math.min(rawMin, 0);
    rawMax = Math.max(rawMax, 0);
  }

  if (rawMax === rawMin) {
    const pad = rawMax === 0 ? 100 : Math.max(10, Math.abs(rawMax) * 0.15);
    rawMin = includeZero && rawMin >= 0 ? 0 : rawMin - pad;
    rawMax = includeZero && rawMax <= 0 ? Math.max(pad, 0) : rawMax + pad;
  }

  const baseSpan = Math.max(1, rawMax - rawMin);
  const padAmount = baseSpan * paddingRatio;
  const min =
    includeZero && rawMin === 0 ? 0 : cleanFinite(rawMin - padAmount);
  const max =
    includeZero && rawMax === 0 ? 0 : cleanFinite(rawMax + padAmount);
  const span = Math.max(1, max - min);

  const toRatio = (value: number): number => {
    const v = cleanFinite(value, min);
    return Math.min(1, Math.max(0, (v - min) / span));
  };

  const toPixel = (value: number, startPx: number, endPx: number): number => {
    const ratio = toRatio(value);
    return cleanFinite(startPx + ratio * (endPx - startPx));
  };

  return {
    min,
    max,
    span,
    zeroRatio: toRatio(0),
    toRatio,
    toPixel,
  };
}

function roundNiceStep(value: number): number {
  const safe = cleanFinite(value, 0);
  if (safe === 0) return 0;
  const abs = Math.abs(safe);
  const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(abs)) - 1));
  const scaled = Math.round(safe / mag) * mag;
  return cleanFinite(scaled);
}

/**
 * Gera no máximo `maxTicks` marcas legíveis para eixo Y/X sem poluir o SVG.
 */
export function buildNiceTicks(
  min: number,
  max: number,
  maxTicks = 3,
): number[] {
  const safeCount = Math.max(2, Math.min(5, Math.trunc(maxTicks)));
  const safeMin = cleanFinite(min, 0);
  const safeMax = cleanFinite(max, safeMin + 100);
  const lo = Math.min(safeMin, safeMax);
  const hi = Math.max(safeMin, safeMax);

  if (lo === hi) {
    return [cleanFinite(lo)];
  }

  if (safeCount === 2) {
    return [roundNiceStep(lo), roundNiceStep(hi)];
  }

  if (lo < 0 && hi > 0 && safeCount === 3) {
    return [roundNiceStep(lo), 0, roundNiceStep(hi)];
  }

  const ticks: number[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const raw = lo + ((hi - lo) * i) / (safeCount - 1);
    const rounded = i === 0 || i === safeCount - 1 ? roundNiceStep(raw) : roundNiceStep(raw);
    if (!ticks.includes(rounded)) {
      ticks.push(rounded);
    }
  }
  return ticks.length >= 2 ? ticks : [cleanFinite(lo), cleanFinite(hi)];
}

/**
 * Formata centavos de forma compacta e livre de `-R$ 0` para eixos de gráficos.
 */
export function formatCompactBrlAxis(cents: Cents): string {
  const safe = Math.round(cleanFinite(cents, 0));
  if (safe === 0) return 'R$ 0';
  const sign = safe < 0 ? '-' : '';
  const absReais = Math.abs(safe) / 100;

  if (absReais >= 1_000_000) {
    const m = (absReais / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',');
    return `${sign}R$ ${m}M`;
  }
  if (absReais >= 1_000) {
    const kVal = absReais / 1_000;
    const formatted =
      kVal >= 100
        ? Math.round(kVal).toString()
        : kVal.toFixed(1).replace('.0', '').replace('.', ',');
    return `${sign}R$ ${formatted}k`;
  }
  return `${sign}R$ ${Math.round(absReais)}`;
}

export interface SvgPoint {
  x: number;
  y: number;
}

/**
 * Constrói curva SVG suave em Cúbica Catmull-Rom simples (zero libs).
 */
export function buildSmoothLinePath(points: readonly SvgPoint[]): string {
  if (points.length === 0) return '';
  const cleanPts = points.map((p) => ({
    x: cleanFinite(p.x),
    y: cleanFinite(p.y),
  }));
  if (cleanPts.length === 1) {
    return `M ${cleanPts[0].x.toFixed(2)} ${cleanPts[0].y.toFixed(2)}`;
  }

  let d = `M ${cleanPts[0].x.toFixed(2)} ${cleanPts[0].y.toFixed(2)}`;
  for (let i = 0; i < cleanPts.length - 1; i += 1) {
    const p0 = cleanPts[Math.max(0, i - 1)];
    const p1 = cleanPts[i];
    const p2 = cleanPts[i + 1];
    const p3 = cleanPts[Math.min(cleanPts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Fecha uma curva suave até a linha de base para preenchimento em área SVG.
 */
export function buildAreaPath(
  points: readonly SvgPoint[],
  baselineY: number,
): string {
  if (points.length < 2) return '';
  const line = buildSmoothLinePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  const safeBase = cleanFinite(baselineY);
  return `${line} L ${cleanFinite(last.x).toFixed(2)} ${safeBase.toFixed(2)} L ${cleanFinite(first.x).toFixed(2)} ${safeBase.toFixed(2)} Z`;
}

export interface TrendChartPointDatum {
  id: string;
  label: string;
  shortLabel: string;
  valueCents: Cents;
  formattedValue: string;
  subtitle?: string;
  badgeText?: string;
  tone: 'emerald' | 'coral' | 'cobalt' | 'marigold';
  isHighlighted?: boolean;
}

export interface CashflowTrendChartSeries {
  isEmpty: boolean;
  points: TrendChartPointDatum[];
  hasCashValley: boolean;
  lowestIndex: number;
  closingIndex: number;
  openingBalanceCents: Cents;
  lowestProjectedBalanceCents: Cents;
  closingProjectedBalanceCents: Cents;
}

/**
 * Adapta `calendarCashflow` já calculado para a curva SVG diária sem recalcular saldo algum.
 */
export function buildCashflowChartSeries(
  calendarCashflow: MonthlyCalendarCashflowResult,
): CashflowTrendChartSeries {
  const days = calendarCashflow.days ?? [];
  if (days.length === 0) {
    return {
      isEmpty: true,
      points: [],
      hasCashValley: false,
      lowestIndex: 0,
      closingIndex: 0,
      openingBalanceCents: calendarCashflow.openingBalanceCents ?? 0,
      lowestProjectedBalanceCents: calendarCashflow.lowestProjectedBalanceCents ?? 0,
      closingProjectedBalanceCents: calendarCashflow.closingProjectedBalanceCents ?? 0,
    };
  }

  let lowestIndex = 0;
  for (let i = 1; i < days.length; i += 1) {
    if (
      days[i].projectedBalanceCents < days[lowestIndex].projectedBalanceCents
    ) {
      lowestIndex = i;
    }
  }
  const closingIndex = days.length - 1;

  const points: TrendChartPointDatum[] = days.map((day, index) => {
    const isLowest = index === lowestIndex;
    const isClosing = index === closingIndex;
    const eventHint =
      day.eventLabels.length > 0
        ? day.eventLabels.slice(0, 2).join(' · ')
        : day.inflowsCents === 0 && day.outflowsCents === 0
          ? 'Sem movimentação prevista'
          : undefined;

    const deltaParts: string[] = [];
    if (day.inflowsCents > 0) deltaParts.push(`+${formatBRL(day.inflowsCents)}`);
    if (day.outflowsCents > 0) deltaParts.push(`-${formatBRL(day.outflowsCents)}`);
    const subtitle =
      deltaParts.length > 0
        ? `${deltaParts.join(' · ')}${eventHint ? ` · ${eventHint}` : ''}`
        : eventHint;

    return {
      id: day.date,
      label: `Dia ${day.dayOfMonth}`,
      shortLabel: String(day.dayOfMonth),
      valueCents: day.projectedBalanceCents,
      formattedValue: formatBRL(day.projectedBalanceCents),
      subtitle,
      badgeText: day.isCashValley
        ? 'Saldo negativo'
        : isLowest
          ? 'Menor saldo'
          : isClosing
            ? 'Fechamento'
            : undefined,
      tone: day.isCashValley ? 'coral' : isClosing ? 'cobalt' : 'emerald',
      isHighlighted: isLowest || isClosing || day.isCashValley,
    };
  });

  return {
    isEmpty: false,
    points,
    hasCashValley: calendarCashflow.hasCashValley,
    lowestIndex,
    closingIndex,
    openingBalanceCents: calendarCashflow.openingBalanceCents,
    lowestProjectedBalanceCents: calendarCashflow.lowestProjectedBalanceCents,
    closingProjectedBalanceCents: calendarCashflow.closingProjectedBalanceCents,
  };
}

export type ComparisonBarTone = 'calm' | 'watch' | 'over';

export interface HorizontalComparisonBarItem {
  id: string;
  label: string;
  actualCents: Cents;
  targetCents: Cents;
  actualFormatted: string;
  targetFormatted: string;
  usagePercent: number;
  statusLabel: string;
  tone: ComparisonBarTone;
  detailText: string;
}

export interface CategoryBudgetBarsData {
  isEmpty: boolean;
  items: HorizontalComparisonBarItem[];
  totalSpentCents: Cents;
  totalEffectiveLimitCents: Cents;
  attentionCount: number;
}

/**
 * Converte status de orçamento por categoria já consolidados em barras horizontais comparativas.
 */
export function buildCategoryBudgetBarsData(
  statuses: readonly CategoryBudgetStatus[],
): CategoryBudgetBarsData {
  if (!statuses || statuses.length === 0) {
    return {
      isEmpty: true,
      items: [],
      totalSpentCents: 0,
      totalEffectiveLimitCents: 0,
      attentionCount: 0,
    };
  }

  let totalSpentCents = 0;
  let totalEffectiveLimitCents = 0;
  let attentionCount = 0;

  const items: HorizontalComparisonBarItem[] = statuses.map((st) => {
    const spent = Math.max(0, Math.round(cleanFinite(st.spentCents)));
    const limit = Math.max(0, Math.round(cleanFinite(st.effectiveLimitCents)));
    const usage = Math.max(0, cleanFinite(st.usagePercent));
    totalSpentCents += spent;
    totalEffectiveLimitCents += limit;

    const tone: ComparisonBarTone =
      st.overrunCents > 0 ? 'over' : usage >= 80 ? 'watch' : 'calm';
    if (tone !== 'calm') attentionCount += 1;

    const statusLabel =
      tone === 'over'
        ? 'Acima do teto'
        : tone === 'watch'
          ? 'Atenção'
          : 'Tranquilo';

    const detailText =
      st.overrunCents > 0
        ? `Excedente de ${formatBRL(st.overrunCents)} sobre o teto efetivo.`
        : `Ainda restam ${formatBRL(Math.max(0, st.remainingCents))} neste mês.`;

    return {
      id: st.categoryId,
      label: st.categoryName,
      actualCents: spent,
      targetCents: limit,
      actualFormatted: formatBRL(spent),
      targetFormatted: formatBRL(limit),
      usagePercent: Math.round(usage * 10) / 10,
      statusLabel,
      tone,
      detailText,
    };
  });

  if (totalSpentCents === 0 && totalEffectiveLimitCents === 0) {
    return {
      isEmpty: true,
      items: [],
      totalSpentCents: 0,
      totalEffectiveLimitCents: 0,
      attentionCount: 0,
    };
  }

  items.sort((a, b) => b.usagePercent - a.usagePercent);

  return {
    isEmpty: false,
    items,
    totalSpentCents,
    totalEffectiveLimitCents,
    attentionCount,
  };
}

export interface ElasticityBalanceSummaryData {
  isEmpty: boolean;
  items: HorizontalComparisonBarItem[];
  effectiveSplitLabel: string;
  structuralSlackCents: Cents;
  carriedOverCents: Cents;
  sweptToWealthCents: Cents;
}

/**
 * Adapta a regra 60/30/10 e as sobras do mês para leitura visual sem recalcular regras.
 */
export function buildElasticityBalanceSummary(
  rolloverSummary: FullAppDomainSnapshot['rolloverSummary'],
): ElasticityBalanceSummaryData {
  const e = rolloverSummary.elasticity;
  const income = Math.max(0, Math.round(cleanFinite(e.plannedNetIncomeCents)));
  const essentialTargetCents = Math.round(
    (income * Math.max(0, cleanFinite(e.essentialCeilingPercent))) / 100,
  );
  const variableActualCents = Math.round(
    (income * Math.max(0, cleanFinite(e.effectiveVariablePercent))) / 100,
  );
  const variableTargetCents = Math.max(
    0,
    Math.round(
      (income *
        Math.max(
          0,
          100 -
            cleanFinite(e.essentialCeilingPercent) -
            cleanFinite(e.investmentFloorPercent),
        )) /
        100,
    ),
  );

  const essentialPctOfTarget =
    essentialTargetCents > 0
      ? Math.round((e.actualEssentialsCents / essentialTargetCents) * 100)
      : 0;
  const variablePctOfTarget =
    variableTargetCents > 0
      ? Math.round((variableActualCents / variableTargetCents) * 100)
      : 0;
  const investPctOfTarget =
    e.plannedInvestmentTargetCents > 0
      ? Math.round(
          (e.executableInvestmentNowCents / e.plannedInvestmentTargetCents) *
            100,
        )
      : 100;

  const isEmpty =
    income <= 0 &&
    e.actualEssentialsCents <= 0 &&
    e.executableInvestmentNowCents <= 0;

  const items: HorizontalComparisonBarItem[] = [
    {
      id: 'essentials',
      label: 'Essenciais da casa',
      actualCents: e.actualEssentialsCents,
      targetCents: essentialTargetCents,
      actualFormatted: formatBRL(e.actualEssentialsCents),
      targetFormatted: formatBRL(essentialTargetCents),
      usagePercent: essentialPctOfTarget,
      statusLabel:
        e.actualEssentialsCents > essentialTargetCents
          ? 'Acima do teto'
          : `${e.effectiveEssentialPercent}% da renda`,
      tone:
        e.actualEssentialsCents > essentialTargetCents
          ? 'over'
          : essentialPctOfTarget >= 90
            ? 'watch'
            : 'calm',
      detailText: `Teto planejado de ${e.essentialCeilingPercent}% (${formatBRL(essentialTargetCents)}).`,
    },
    {
      id: 'variable',
      label: 'Dia a dia (margem)',
      actualCents: variableActualCents,
      targetCents: variableTargetCents,
      actualFormatted: formatBRL(variableActualCents),
      targetFormatted: formatBRL(variableTargetCents),
      usagePercent: variablePctOfTarget,
      statusLabel: `${e.effectiveVariablePercent}% da renda`,
      tone: e.effectiveVariablePercent < 15 ? 'watch' : 'calm',
      detailText: 'Margem flexível após garantir essenciais e piso de investir.',
    },
    {
      id: 'invest',
      label: 'Investir (piso)',
      actualCents: e.executableInvestmentNowCents,
      targetCents: e.plannedInvestmentTargetCents,
      actualFormatted: formatBRL(e.executableInvestmentNowCents),
      targetFormatted: formatBRL(e.plannedInvestmentTargetCents),
      usagePercent: investPctOfTarget,
      statusLabel: e.defensiveCompressionActive
        ? 'Proteção de caixa'
        : `${e.effectiveInvestmentPercent}% da renda`,
      tone: e.defensiveCompressionActive ? 'watch' : 'calm',
      detailText: `Mínimo configurado de ${e.investmentFloorPercent}% (${formatBRL(e.plannedInvestmentTargetCents)}).`,
    },
  ];

  return {
    isEmpty,
    items,
    effectiveSplitLabel: `${e.effectiveEssentialPercent}% / ${e.effectiveVariablePercent}% / ${e.effectiveInvestmentPercent}%`,
    structuralSlackCents: e.structuralSlackCents,
    carriedOverCents: rolloverSummary.totalCarriedOverCents,
    sweptToWealthCents: rolloverSummary.totalSweptToWealthCents,
  };
}
