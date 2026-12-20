/**
 * Helpers puros de execução avançada, Radar ±5 p.p., Edição de Pilares (100%)
 * e Simulação de Saques — Protocolo 14 Avançada (Etapa V2-30).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero `localStorage`, zero mutação em carteira real.
 * - Inteiros estritos em `Cents` e `Bps` (zero `-0`, `NaN`, `Infinity`).
 * - Delega todo cálculo de alocação/resgate a `contributionAllocationEngine.ts`
 *   e `fireWithdrawalEngine.ts`.
 * - Zero termos específicos de profissão.
 */

import {
  computePortfolioDriftRadar,
  planFireContribution,
  type FireContributionMode,
  type FireContributionPlan,
} from './contributionAllocationEngine';
import {
  DEFAULT_FIRE_PILLARS_TEMPLATE,
  formatBpsLabel,
} from './firePortfolioDefaults';
import {
  addMonthsIso,
  computeOwnerFilteredPillarView,
} from './firePortfolioViewHelpers';
import {
  computeYellowShieldAutonomy,
  planFireWithdrawal,
  type FireWithdrawalMode,
  type FireWithdrawalPlan,
  type YellowShieldAutonomySummary,
} from './fireWithdrawalEngine';
import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type Bps,
  type Cents,
  type FireAssetOwnerScope,
  type FireAssetPillar,
  type FireHorizonSettings,
  type FirePortfolioState,
  type FireTaxCollectionMode,
} from '../types/fire';
import { formatBRL } from '../utils/currency';

export const MIN_DRIFT_BAND_BPS = 100 as const;
export const MAX_DRIFT_BAND_BPS = 2000 as const;

function safeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded === 0 || Object.is(rounded, -0) ? 0 : rounded;
}

function safeNonNegInt(value: number): Cents {
  return Math.max(0, safeInt(value));
}

export function clampDriftBandBps(bandBps: number | undefined): Bps {
  if (bandBps === undefined || !Number.isFinite(bandBps)) return 500;
  const rounded = Math.round(bandBps);
  return Math.max(MIN_DRIFT_BAND_BPS, Math.min(MAX_DRIFT_BAND_BPS, rounded));
}

export function formatSignedBpsPoints(bps: Bps): string {
  const safe = safeInt(bps);
  if (safe === 0) return '0,0 p.p.';
  const pct = (Math.abs(safe) / 100).toFixed(1).replace('.', ',');
  return `${safe > 0 ? '+' : '-'}${pct} p.p.`;
}

// ============================================================================
// 1. Radar de Desvio ±band p.p. (0 p.p. centralizado)
// ============================================================================

export type DriftRadarStatus = 'empty' | 'balanced' | 'watch' | 'over_band';

export interface DriftRadarItem {
  pillar: FireAssetPillar;
  balanceCents: Cents;
  targetWeightBps: Bps;
  currentWeightBps: Bps;
  deviationBps: Bps;
  absDeviationBps: Bps;
  bandBps: Bps;
  direction: 'under' | 'over' | 'on_target';
  status: DriftRadarStatus;
  /** Posição normalizada na faixa centrada em 0 p.p.: [-100, +100]. */
  trackPercentFromCenter: number;
  /** Metade da largura visual da banda permitida na escala [-100, +100]. */
  bandVisualHalfPercent: number;
}

export interface DriftRadarViewModel {
  ownerFilter: FireAssetOwnerScope;
  totalBalanceCents: Cents;
  defaultBandBps: Bps;
  overallStatus: DriftRadarStatus;
  maxAbsDeviationBps: Bps;
  needsRebalanceCount: number;
  watchCount: number;
  summaryLabel: string;
  summaryHint: string;
  items: DriftRadarItem[];
}

export function buildDriftRadarView(
  pillars: readonly FireAssetPillar[],
  ownerFilter: FireAssetOwnerScope,
  defaultDriftBandBps: Bps = 500,
): DriftRadarViewModel {
  const defaultBandBps = clampDriftBandBps(defaultDriftBandBps);
  const ownerView = computeOwnerFilteredPillarView(pillars, ownerFilter);

  if (ownerView.totalBalanceCents <= 0) {
    const emptyItems: DriftRadarItem[] = ownerView.items.map((row) => {
      const bandBps = clampDriftBandBps(row.pillar.driftBandBps ?? defaultBandBps);
      return {
        pillar: row.pillar,
        balanceCents: 0,
        targetWeightBps: row.targetWeightBps,
        currentWeightBps: 0,
        deviationBps: 0,
        absDeviationBps: 0,
        bandBps,
        direction: 'on_target',
        status: 'empty',
        trackPercentFromCenter: 0,
        bandVisualHalfPercent: Math.round((bandBps / Math.max(bandBps * 1.5, 500)) * 100),
      };
    });

    return {
      ownerFilter,
      totalBalanceCents: 0,
      defaultBandBps,
      overallStatus: 'empty',
      maxAbsDeviationBps: 0,
      needsRebalanceCount: 0,
      watchCount: 0,
      summaryLabel: 'Aguardando saldos',
      summaryHint:
        'Assim que a carteira tiver saldo, o radar acompanha a distância de cada ETF sem pressa.',
      items: emptyItems,
    };
  }

  // Referência do motor oficial de radar para consistência matemática
  const scopedPillars: FireAssetPillar[] = ownerView.items.map((row) => ({
    ...row.pillar,
    currentBalanceCents: row.balanceCents,
    costBasisCents: row.costBasisCents,
  }));
  const engineRadar = computePortfolioDriftRadar(scopedPillars, defaultBandBps);
  const maxVisualScaleBps = Math.max(
    defaultBandBps * 1.5,
    engineRadar.maxAbsDriftBps,
    500,
  );

  const items: DriftRadarItem[] = ownerView.items.map((row) => {
    const engineItem = engineRadar.items.find((e) => e.pillarId === row.pillar.id);
    const deviationBps = engineItem ? engineItem.driftBps : row.driftBps;
    const absDeviationBps = Math.abs(deviationBps);
    const bandBps = clampDriftBandBps(row.pillar.driftBandBps ?? defaultBandBps);
    const watchThreshold = Math.round(bandBps * 0.6);

    let status: DriftRadarStatus = 'balanced';
    if (absDeviationBps > bandBps) {
      status = 'over_band';
    } else if (absDeviationBps >= watchThreshold) {
      status = 'watch';
    }

    const direction: DriftRadarItem['direction'] =
      deviationBps < 0 ? 'under' : deviationBps > 0 ? 'over' : 'on_target';

    const clampedRatio = Math.max(
      -1,
      Math.min(1, deviationBps / maxVisualScaleBps),
    );
    const bandHalf = Math.max(
      12,
      Math.min(88, Math.round((bandBps / maxVisualScaleBps) * 100)),
    );

    return {
      pillar: row.pillar,
      balanceCents: row.balanceCents,
      targetWeightBps: row.targetWeightBps,
      currentWeightBps: engineItem ? engineItem.currentWeightBps : row.currentWeightBps,
      deviationBps,
      absDeviationBps,
      bandBps,
      direction,
      status,
      trackPercentFromCenter: Math.round(clampedRatio * 100),
      bandVisualHalfPercent: bandHalf,
    };
  });

  const needsRebalanceCount = items.filter((i) => i.status === 'over_band').length;
  const watchCount = items.filter((i) => i.status === 'watch').length;
  const maxAbsDeviationBps = items.reduce(
    (max, i) => Math.max(max, i.absDeviationBps),
    0,
  );

  let overallStatus: DriftRadarStatus = 'balanced';
  let summaryLabel = 'Equilibrado';
  let summaryHint = `Todos os pilares dentro da faixa tranquila de ±${(defaultBandBps / 100).toFixed(0)} p.p.`;

  if (needsRebalanceCount > 0) {
    overallStatus = 'over_band';
    summaryLabel = 'Acima da banda';
    summaryHint =
      'Use o próximo aporte no modo Zero-IR para puxar quem ficou para trás sem precisar vender nem gerar DARF.';
  } else if (watchCount > 0) {
    overallStatus = 'watch';
    summaryLabel = 'Atenção leve';
    summaryHint =
      'Desvio leve se aproximando da borda. Direcionar aportes novos já resolve sem pagar IR.';
  }

  return {
    ownerFilter,
    totalBalanceCents: ownerView.totalBalanceCents,
    defaultBandBps,
    overallStatus,
    maxAbsDeviationBps,
    needsRebalanceCount,
    watchCount,
    summaryLabel,
    summaryHint,
    items,
  };
}

// ============================================================================
// 2. Edição de Pilares (100% exato = 10.000 bps) & Cadência Zen
// ============================================================================

export function getRemainingBpsTo100(
  draftTargetsById: Readonly<Record<string, number>>,
): Bps {
  let total = 0;
  for (const val of Object.values(draftTargetsById)) {
    total += Number.isFinite(val) ? Math.trunc(val) : 0;
  }
  return safeInt(BPS_TOTAL - total);
}

export function getPresetTargetsById(
  pillars: readonly FireAssetPillar[],
): Record<string, Bps> {
  const byTicker = new Map<string, Bps>();
  for (const def of DEFAULT_FIRE_PILLARS_TEMPLATE) {
    byTicker.set(def.ticker, def.targetWeightBps);
  }
  const map: Record<string, Bps> = {};
  for (const pillar of pillars) {
    if (!pillar.isActive) continue;
    map[pillar.id] = byTicker.get(pillar.ticker) ?? pillar.targetWeightBps;
  }
  return map;
}

export type ValidatePillarConfigResult =
  | {
      ok: true;
      nextPillars: FireAssetPillar[];
      settingsPatch: Partial<FireHorizonSettings>;
    }
  | { ok: false; error: string };

export function validateAndBuildPillarConfigPatch(
  pillars: readonly FireAssetPillar[],
  draftTargetsById: Readonly<Record<string, number>>,
  draftDriftBandBps: Bps,
  draftCheckInCadenceMonths: number,
  currentSettings?: FireHorizonSettings,
): ValidatePillarConfigResult {
  const active = pillars.filter((p) => p.isActive);
  if (active.length === 0) {
    return { ok: false, error: 'A carteira precisa de pelo menos um pilar ativo.' };
  }

  for (const p of active) {
    if (p.id.startsWith(FIRE_WHATIF_ID_PREFIX)) {
      return { ok: false, error: 'Identificador reservado não pode alterar a carteira real.' };
    }
    const raw = draftTargetsById[p.id];
    if (
      typeof raw !== 'number' ||
      !Number.isFinite(raw) ||
      !Number.isInteger(raw) ||
      Object.is(raw, -0) ||
      raw < 0 ||
      raw > BPS_TOTAL
    ) {
      return {
        ok: false,
        error: `Peso inválido em ${p.ticker}. Use valores entre 0% e 100%.`,
      };
    }
  }

  const remaining = getRemainingBpsTo100(
    Object.fromEntries(active.map((p) => [p.id, draftTargetsById[p.id] ?? 0])),
  );
  if (remaining !== 0) {
    const absPct = (Math.abs(remaining) / 100).toFixed(1).replace('.', ',');
    return {
      ok: false,
      error:
        remaining > 0
          ? `A soma dos pilares deve fechar 100,0%. Faltam ${absPct} p.p.`
          : `A soma dos pilares deve fechar 100,0%. Sobram ${absPct} p.p.`,
    };
  }

  if (
    !Number.isFinite(draftDriftBandBps) ||
    !Number.isInteger(draftDriftBandBps) ||
    draftDriftBandBps < MIN_DRIFT_BAND_BPS ||
    draftDriftBandBps > MAX_DRIFT_BAND_BPS
  ) {
    return {
      ok: false,
      error: 'A banda do radar deve ficar entre ±1 p.p. e ±20 p.p.',
    };
  }

  if (
    !Number.isFinite(draftCheckInCadenceMonths) ||
    !Number.isInteger(draftCheckInCadenceMonths) ||
    draftCheckInCadenceMonths < 1 ||
    draftCheckInCadenceMonths > 24
  ) {
    return {
      ok: false,
      error: 'A cadência do check-in deve ficar entre 1 e 24 meses.',
    };
  }

  const nextPillars: FireAssetPillar[] = pillars.map((p) => {
    if (!p.isActive) return p;
    return {
      ...p,
      targetWeightBps: draftTargetsById[p.id],
      driftBandBps: draftDriftBandBps,
    };
  });

  const settingsPatch: Partial<FireHorizonSettings> = {
    rebalanceBandBps: draftDriftBandBps,
    checkInCadenceMonths: draftCheckInCadenceMonths,
  };

  if (currentSettings?.lastCheckInAtIso) {
    settingsPatch.nextCheckInAtIso = addMonthsIso(
      currentSettings.lastCheckInAtIso,
      draftCheckInCadenceMonths,
    );
  }

  return {
    ok: true,
    nextPillars,
    settingsPatch,
  };
}

// ============================================================================
// 3. Aporte Avançado (Hamilton / Zero-IR / Menos Ordens) + Copiar 4 Ordens
// ============================================================================

export const CONTRIBUTION_MODE_META: Readonly<
  Record<
    FireContributionMode,
    { label: string; shortLabel: string; hint: string }
  >
> = {
  standard_hamilton: {
    label: 'Alvo fixo (Hamilton)',
    shortLabel: 'Alvo fixo',
    hint: 'Divide exatamente conforme os pesos configurados.',
  },
  zero_ir_deficit: {
    label: 'Aporte zero-IR',
    shortLabel: 'Zero-IR',
    hint: 'Compra mais quem está atrás do alvo, reduzindo desvios sem vender nada.',
  },
  zero_ir_min_orders: {
    label: 'Menos ordens',
    shortLabel: 'Menos ordens',
    hint: 'Concentra nos 2 ETFs mais atrasados para agilizar no home broker.',
  },
};

export function createOwnerScopedPillars(
  pillars: readonly FireAssetPillar[],
  ownerScope: FireAssetOwnerScope,
): FireAssetPillar[] {
  if (ownerScope === 'joint') return [...pillars];
  const ownerView = computeOwnerFilteredPillarView(pillars, ownerScope);
  const byId = new Map(ownerView.items.map((row) => [row.pillar.id, row]));
  return pillars.map((p) => {
    const match = byId.get(p.id);
    if (!match) return p;
    return {
      ...p,
      currentBalanceCents: match.balanceCents,
      costBasisCents: match.costBasisCents,
      ownerScope,
    };
  });
}

export interface BuildAdvancedContributionPreviewInput {
  totalAmountCents: Cents;
  mode: FireContributionMode;
  ownerScope?: FireAssetOwnerScope;
  unitPricesByPillarId?: Readonly<Record<string, Cents | undefined>>;
  maxOrders?: number;
}

export function buildAdvancedContributionPreview(
  state: FirePortfolioState,
  input: BuildAdvancedContributionPreviewInput,
): FireContributionPlan {
  const scope = input.ownerScope ?? 'joint';
  const scopedPillars = createOwnerScopedPillars(state.pillars, scope);
  return planFireContribution({
    pillars: scopedPillars,
    totalAmountCents: safeNonNegInt(input.totalAmountCents),
    mode: input.mode,
    toleranceBps: state.settings.rebalanceBandBps,
    unitPricesByPillarId: input.unitPricesByPillarId,
    maxOrders: input.maxOrders ?? 2,
    ownerScope: scope,
  });
}

export function formatContributionOrdersClipboardText(
  plan: FireContributionPlan,
  meta: {
    modeLabel: string;
    ownerLabel: string;
    dateIso: string;
  },
): string {
  const header = [
    `Juntô — Plano de Aporte (${meta.dateIso})`,
    `Estratégia: ${meta.modeLabel} · Titular: ${meta.ownerLabel}`,
    `Valor informado: ${formatBRL(plan.totalInputCents)}`,
    '',
    'Ordens de compra:',
  ];

  const orderLines = plan.lines.map((line) => {
    if (line.executedAmountCents <= 0) {
      return `- ${line.ticker}: R$ 0,00 (sem ordem hoje)`;
    }
    if (line.shares !== undefined && line.unitPriceCents !== undefined) {
      return `- ${line.ticker}: ${formatBRL(line.executedAmountCents)} (${line.shares} cota${line.shares === 1 ? '' : 's'} a ${formatBRL(line.unitPriceCents)}${line.residualCents > 0 ? ` · troco ${formatBRL(line.residualCents)}` : ''})`;
    }
    return `- ${line.ticker}: ${formatBRL(line.executedAmountCents)} (alvo ${formatBpsLabel(line.targetWeightBps)})`;
  });

  const footer = [
    '',
    `Total a executar: ${formatBRL(plan.totalExecutedCents)}`,
    ...(plan.totalResidualCents > 0
      ? [`Troco estimado na corretora: ${formatBRL(plan.totalResidualCents)}`]
      : []),
    'Simulação educativa sem venda de ativos. Não constitui recomendação (CVM).',
  ];

  return [...header, ...orderLines, ...footer].join('\n');
}

// ============================================================================
// 4. Simulador de Saques (Mercado Normal vs Escudo Amarelo B5P211)
// ============================================================================

export type WithdrawalMarketRegime = 'normal' | 'shield_yellow_b5p211';

export interface WithdrawalSimulatorRowView {
  pillarId: string;
  ticker: string;
  displayName: string;
  colorToken: FireAssetPillar['colorToken'];
  beforeBalanceCents: Cents;
  beforeWeightBps: Bps;
  sellGrossCents: Cents;
  estimatedTaxCents: Cents;
  sellNetCents: Cents;
  costBasisReducedCents: Cents;
  afterBalanceCents: Cents;
  afterWeightBps: Bps;
  collectionMode: FireTaxCollectionMode;
  taxShortBadge: string;
  irpfLabel: string;
}

export interface WithdrawalSimulatorViewModel {
  marketRegime: WithdrawalMarketRegime;
  engineMode: FireWithdrawalMode;
  ownerScope: FireAssetOwnerScope;
  requestedNetCents: Cents;
  scopedTotalBalanceCents: Cents;
  isEmptyPortfolio: boolean;
  isDedoDuroWaived: boolean;
  darfStatusLabel: string;
  darfStatusHint: string;
  yellowShieldAutonomy: YellowShieldAutonomySummary;
  rows: WithdrawalSimulatorRowView[];
  plan: FireWithdrawalPlan;
}

export function buildWithdrawalSimulatorView(
  state: FirePortfolioState,
  input: {
    amountCents: Cents;
    marketRegime: WithdrawalMarketRegime;
    ownerScope: FireAssetOwnerScope;
    applyLossOffset?: boolean;
    allowCrisisOverflowToNormal?: boolean;
  },
): WithdrawalSimulatorViewModel {
  const scopedPillars = createOwnerScopedPillars(state.pillars, input.ownerScope);
  const scopedState: FirePortfolioState = {
    ...state,
    pillars: scopedPillars,
  };
  const scopedTotalBalanceCents = scopedPillars.reduce(
    (acc, p) => (p.isActive ? acc + safeNonNegInt(p.currentBalanceCents) : acc),
    0,
  );
  const engineMode: FireWithdrawalMode =
    input.marketRegime === 'shield_yellow_b5p211'
      ? 'yellow_shield_crisis'
      : 'normal_waterfilling';

  const plan = planFireWithdrawal({
    state: scopedState,
    netTargetCents: safeNonNegInt(input.amountCents),
    mode: engineMode,
    allowCrisisOverflowToNormal: input.allowCrisisOverflowToNormal ?? true,
    applyLossOffset: input.applyLossOffset ?? true,
    ownerScope: input.ownerScope,
  });

  const yellowShieldAutonomy = computeYellowShieldAutonomy(
    scopedPillars,
    state.settings.monthlyTargetSpendCents,
  );

  const lineByPillarId = new Map(plan.lines.map((l) => [l.pillarId, l]));
  const totalAfterCents = scopedPillars.reduce((acc, p) => {
    if (!p.isActive) return acc;
    const line = lineByPillarId.get(p.id);
    return acc + (line ? line.nextBalanceCents : safeNonNegInt(p.currentBalanceCents));
  }, 0);

  const rows: WithdrawalSimulatorRowView[] = scopedPillars
    .filter((p) => p.isActive)
    .map((pillar) => {
      const beforeBalanceCents = safeNonNegInt(pillar.currentBalanceCents);
      const beforeWeightBps =
        scopedTotalBalanceCents > 0
          ? safeInt((beforeBalanceCents * BPS_TOTAL) / scopedTotalBalanceCents)
          : 0;
      const line = lineByPillarId.get(pillar.id);
      const afterBalanceCents = line ? line.nextBalanceCents : beforeBalanceCents;
      const afterWeightBps =
        totalAfterCents > 0
          ? safeInt((afterBalanceCents * BPS_TOTAL) / totalAfterCents)
          : 0;

      return {
        pillarId: pillar.id,
        ticker: pillar.ticker,
        displayName: pillar.displayName,
        colorToken: pillar.colorToken,
        beforeBalanceCents,
        beforeWeightBps,
        sellGrossCents: line?.grossAmountCents ?? 0,
        estimatedTaxCents: line?.estimatedTaxCents ?? 0,
        sellNetCents: line?.netAmountCents ?? 0,
        costBasisReducedCents: line?.costBasisReducedCents ?? 0,
        afterBalanceCents,
        afterWeightBps,
        collectionMode: pillar.taxRegime.collectionMode,
        taxShortBadge: pillar.taxRegime.shortBadge,
        irpfLabel: `Grupo ${pillar.taxRegime.irpfGroupCode} · Cód. ${pillar.taxRegime.irpfItemCode}`,
      };
    });

  const isDedoDuroWaived = plan.darfBreakdown.irrfDedoDuroEstimateCents < 100;

  let darfStatusLabel = 'Sem DARF 6015 a emitir';
  let darfStatusHint =
    'Nenhuma venda com lucro tributável em renda variável nesta simulação.';

  const totalWithheldTaxCents = plan.lines.reduce(
    (acc, l) => (l.collectionMode === 'withheld_irrf' ? acc + l.estimatedTaxCents : acc),
    0,
  );

  if (plan.darfBreakdown.shouldIssueDarf) {
    darfStatusLabel = `Emitir DARF 6015: ${formatBRL(plan.darfBreakdown.darfPayableNowCents)}`;
    darfStatusHint =
      'Vencimento até o último dia útil do mês seguinte à venda (código 6015).';
  } else if (plan.darfBreakdown.nextPendingDarfCents > 0) {
    darfStatusLabel = `DARF acumulado (< R$ 10): ${formatBRL(plan.darfBreakdown.nextPendingDarfCents)}`;
    darfStatusHint =
      'Pela regra da Receita (mínimo R$ 10,00), o valor fica guardado para somar ao próximo resgate de RV.';
  } else if (totalWithheldTaxCents > 0) {
    darfStatusLabel = 'IR retido direto na corretora';
    darfStatusHint =
      'ETFs de renda fixa (IMAB11/B5P211) recolhem 15% na fonte no resgate, sem precisar gerar DARF.';
  }

  return {
    marketRegime: input.marketRegime,
    engineMode,
    ownerScope: input.ownerScope,
    requestedNetCents: safeNonNegInt(input.amountCents),
    scopedTotalBalanceCents,
    isEmptyPortfolio: scopedTotalBalanceCents <= 0,
    isDedoDuroWaived,
    darfStatusLabel,
    darfStatusHint,
    yellowShieldAutonomy,
    rows,
    plan,
  };
}
