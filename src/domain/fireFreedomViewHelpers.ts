/**
 * Helpers puros de apresentação & validação para a UI Simples P13 — Liberdade FIRE (Etapa V2-29).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero localStorage.
 * - Delega todo cálculo matemático ao `fireIndependenceEngine.ts`.
 * - Zero `NaN`, `Infinity`, `-0`, e zero termos específicos de profissão.
 * - Todos os moods retornados pertencem estritamente à união oficial de `JuntoMascot`.
 */

import {
  buildFireIndependenceSummary,
  convertRealToNominalCents,
  type FireIndependenceSummary,
  type FireMilestoneItem,
  type FireSimulationStatus,
} from './fireIndependenceEngine';
import {
  BPS_TOTAL,
  type Bps,
  type Cents,
  type FireHorizonSettings,
  type FirePortfolioState,
} from '../types/fire';
import { formatBRL } from '../utils/currency';

export type FireFreedomMascotMood =
  | 'cloud_calm'
  | 'mint_spark'
  | 'lime_cheer'
  | 'amber_focus'
  | 'violet_zen';

export function formatSwrLabel(swrBps: Bps): string {
  if (swrBps === 400) return '4,0% (25×)';
  if (swrBps === 350) return '3,5% (28,6×)';
  const safeSwr = Number.isFinite(swrBps) && swrBps > 0 ? Math.trunc(swrBps) : 400;
  const pct = (safeSwr / 100).toFixed(1).replace('.', ',');
  const mult = (BPS_TOTAL / safeSwr).toFixed(1).replace('.', ',').replace(',0', '');
  return `${pct}% (${mult}×)`;
}

export function formatEtaHuman(
  monthsToTarget: number | null,
  status: FireSimulationStatus,
): string {
  if (status === 'already_reached') return 'Já alcançado';
  if (status === 'no_target') return 'Defina sua meta mensal';
  if (status === 'unreachable_within_horizon' || monthsToTarget === null) {
    return 'Além de 100 anos no ritmo atual';
  }
  const safeMonths = Math.max(0, Math.round(monthsToTarget));
  if (safeMonths === 0) return 'Já alcançado';
  const years = Math.floor(safeMonths / 12);
  const remMonths = safeMonths % 12;

  if (years === 0) {
    return remMonths === 1 ? '1 mês' : `${remMonths} meses`;
  }
  const yearLabel = years === 1 ? '1 ano' : `${years} anos`;
  if (remMonths === 0) return yearLabel;
  const monthLabel = remMonths === 1 ? '1 mês' : `${remMonths} meses`;
  return `${yearLabel} e ${monthLabel}`;
}

export interface FreedomMilestoneView extends FireMilestoneItem {
  subtitle: string;
  etaLabel: string;
}

export interface FreedomScreenViewModel {
  modeView: 'real' | 'nominal';
  swrBps: Bps;
  swrLabel: string;
  currentBalanceCents: Cents;
  unlockedMonthlyIncomeCents: Cents;
  targetMonthlySpendCents: Cents;
  targetFireNumberCents: Cents;
  displayTargetFireNumberCents: Cents;
  displayTargetMonthlySpendCents: Cents;
  displayProjectedBalanceCents: Cents;
  progressBps: Bps;
  progressPercentLabel: string;
  hasTargetConfigured: boolean;
  marginDeltaBps: Bps;
  marginDeltaLabel: string;
  nominalAnnualRateBps: Bps;
  expectedRateLabel: string;
  etaLabel: string;
  yearsToRetirement: number;
  baseMonthlyContributionCents: Cents;
  mascotMood: FireFreedomMascotMood;
  mascotCaption: string;
  nextMilestone: FreedomMilestoneView | null;
  milestones: FreedomMilestoneView[];
  summary: FireIndependenceSummary;
}

function formatProgressPercent(progressBps: Bps): string {
  const safe = Number.isFinite(progressBps) && progressBps > 0 ? Math.min(progressBps, 999900) : 0;
  const pct = safe / 100;
  if (pct === 0) return '0%';
  if (pct < 10) return `${pct.toFixed(1).replace('.', ',')}%`;
  return `${Math.round(pct)}%`;
}

function formatSignedBpsPercent(bps: Bps): string {
  const safe = Number.isFinite(bps) ? Math.round(bps) : 0;
  const absPct = (Math.abs(safe) / 100).toFixed(1).replace('.', ',');
  if (safe > 0) return `+${absPct}% a.a.`;
  if (safe < 0) return `-${absPct}% a.a.`;
  return '0,0% a.a.';
}

const MILESTONE_SUBTITLES: Readonly<Record<FireMilestoneItem['id'], string>> = {
  one_million: 'Efeito bola de neve começa a trabalhar com mais força.',
  coast_fire: 'A partir daqui, o tempo sozinho pode levar até o alvo.',
  essential: 'Contas básicas da casa cobertas com tranquilidade.',
  target: 'O padrão de vida mensal que vocês desenharam hoje.',
  comfort: 'Folga extra para viagens, planos e imprevistos leves.',
};

function resolveMilestoneEtaLabel(
  item: FireMilestoneItem,
  hasTargetConfigured: boolean,
): string {
  if (!item.isConfigured) {
    return hasTargetConfigured ? 'Sem meta definida' : 'Defina sua meta mensal';
  }
  if (item.isReached) return 'Já alcançado';
  if (item.etaMonths === null) return 'Além de 100 anos no ritmo atual';
  return formatEtaHuman(item.etaMonths, 'reached');
}

/**
 * Monta o view-model completo da tela Liberdade FIRE (P13) a partir do estado real.
 */
export function buildFreedomScreenViewModel(
  fireState: FirePortfolioState,
  _nowIso?: string,
): FreedomScreenViewModel {
  const { settings, pillars } = fireState;
  const modeView: 'real' | 'nominal' =
    settings.modeView === 'nominal' ? 'nominal' : 'real';
  const swrBps = Number.isFinite(settings.swrBps) && settings.swrBps > 0 ? settings.swrBps : 400;
  const yearsToRetirement =
    settings.coastYearsToRetirement !== undefined &&
    Number.isInteger(settings.coastYearsToRetirement) &&
    settings.coastYearsToRetirement >= 1 &&
    settings.coastYearsToRetirement <= 60
      ? settings.coastYearsToRetirement
      : 20;

  const currentBalanceCents = pillars.reduce(
    (acc, p) => (p.isActive ? acc + Math.max(0, Math.round(p.currentBalanceCents)) : acc),
    0,
  );
  const baseMonthlyContributionCents = Math.max(
    0,
    Math.round(settings.monthlyPlannedContributionCents ?? 0),
  );

  const summary = buildFireIndependenceSummary({
    settings,
    currentBalanceCents,
    baseMonthlyContributionCents,
    yearsToRetirement,
  });

  const targetTier = summary.tiers.target;
  const hasTargetConfigured = targetTier.isConfigured && targetTier.fireNumberCents > 0;
  const etaMonths = summary.simulation.monthsToTarget ?? 0;

  const displayTargetFireNumberCents =
    modeView === 'nominal' && hasTargetConfigured && etaMonths > 0
      ? convertRealToNominalCents(targetTier.fireNumberCents, settings.inflationBps, etaMonths)
      : targetTier.fireNumberCents;

  const displayTargetMonthlySpendCents =
    modeView === 'nominal' && hasTargetConfigured && etaMonths > 0
      ? convertRealToNominalCents(targetTier.monthlyExpenseCents, settings.inflationBps, etaMonths)
      : targetTier.monthlyExpenseCents;

  const displayProjectedBalanceCents =
    modeView === 'nominal'
      ? summary.simulation.finalNominalBalanceCents
      : summary.simulation.finalRealBalanceCents;

  const etaLabel = formatEtaHuman(summary.simulation.monthsToTarget, summary.simulation.status);

  const milestones: FreedomMilestoneView[] = summary.milestones.map((item) => ({
    ...item,
    subtitle: MILESTONE_SUBTITLES[item.id],
    etaLabel: resolveMilestoneEtaLabel(item, hasTargetConfigured),
  }));

  const nextMilestone =
    milestones.find((m) => m.isConfigured && !m.isReached) ?? null;

  let mascotMood: FireFreedomMascotMood = 'cloud_calm';
  let mascotCaption = 'Passo leve e constante: cada aporte compra mais tempo livre.';

  if (!hasTargetConfigured) {
    mascotMood = 'amber_focus';
    mascotCaption = 'Defina quanto vocês gostariam de gastar por mês para acender o mapa.';
  } else if (targetTier.isReached) {
    mascotMood = 'lime_cheer';
    mascotCaption = 'Meta principal alcançada — a renda estimada já cobre o plano de vocês.';
  } else if (summary.coastTarget.isCoastReached || currentBalanceCents >= 100_000_000) {
    mascotMood = 'mint_spark';
    mascotCaption = 'Ritmo excelente: os juros compostos já estão empurrando o plano com vocês.';
  } else if (currentBalanceCents === 0) {
    mascotMood = 'violet_zen';
    mascotCaption = 'Tudo pronto para começar no seu ritmo, sem pressa e sem pressão.';
  }

  return {
    modeView,
    swrBps,
    swrLabel: formatSwrLabel(swrBps),
    currentBalanceCents,
    unlockedMonthlyIncomeCents: targetTier.unlockedMonthlyIncomeCents,
    targetMonthlySpendCents: targetTier.monthlyExpenseCents,
    targetFireNumberCents: targetTier.fireNumberCents,
    displayTargetFireNumberCents,
    displayTargetMonthlySpendCents,
    displayProjectedBalanceCents,
    progressBps: targetTier.progressBps,
    progressPercentLabel: formatProgressPercent(targetTier.progressBps),
    hasTargetConfigured,
    marginDeltaBps: summary.marginDeltaBps,
    marginDeltaLabel: formatSignedBpsPercent(summary.marginDeltaBps),
    nominalAnnualRateBps: summary.nominalAnnualRateBps,
    expectedRateLabel:
      modeView === 'nominal'
        ? `${(summary.nominalAnnualRateBps / 100).toFixed(1).replace('.', ',')}% a.a. nominal`
        : `${(settings.realReturnBps / 100).toFixed(1).replace('.', ',')}% a.a. real`,
    etaLabel,
    yearsToRetirement,
    baseMonthlyContributionCents,
    mascotMood,
    mascotCaption,
    nextMilestone,
    milestones,
    summary,
  };
}

// ============================================================================
// Validação do Editor Rápido de Metas & Horizonte
// ============================================================================

export interface HorizonGoalsFormInput {
  essentialMonthlySpendCents?: Cents;
  monthlyTargetSpendCents: Cents;
  comfortMonthlySpendCents?: Cents;
  monthlyPlannedContributionCents: Cents;
  realReturnBps: Bps;
  inflationBps: Bps;
  coastYearsToRetirement: number;
}

export type HorizonGoalsValidationResult =
  | { ok: true; patch: Partial<FireHorizonSettings> }
  | { ok: false; error: string };

function isValidNonNegInt(value: number | undefined): boolean {
  if (value === undefined) return true;
  return Number.isFinite(value) && Number.isInteger(value) && value >= 0 && !Object.is(value, -0);
}

export function validateHorizonGoalsInput(
  input: HorizonGoalsFormInput,
): HorizonGoalsValidationResult {
  if (
    !isValidNonNegInt(input.monthlyTargetSpendCents) ||
    !isValidNonNegInt(input.essentialMonthlySpendCents) ||
    !isValidNonNegInt(input.comfortMonthlySpendCents) ||
    !isValidNonNegInt(input.monthlyPlannedContributionCents)
  ) {
    return { ok: false, error: 'Use apenas valores positivos inteiros em reais.' };
  }

  if (
    !Number.isFinite(input.realReturnBps) ||
    !Number.isInteger(input.realReturnBps) ||
    input.realReturnBps < 0 ||
    input.realReturnBps > 2000
  ) {
    return { ok: false, error: 'Retorno real estimado deve ficar entre 0% e 20% a.a.' };
  }

  if (
    !Number.isFinite(input.inflationBps) ||
    !Number.isInteger(input.inflationBps) ||
    input.inflationBps < 0 ||
    input.inflationBps > 2000
  ) {
    return { ok: false, error: 'Inflação estimada deve ficar entre 0% e 20% a.a.' };
  }

  if (
    !Number.isFinite(input.coastYearsToRetirement) ||
    !Number.isInteger(input.coastYearsToRetirement) ||
    input.coastYearsToRetirement < 1 ||
    input.coastYearsToRetirement > 60
  ) {
    return { ok: false, error: 'O horizonte do piloto automático deve ficar entre 1 e 60 anos.' };
  }

  const ess = input.essentialMonthlySpendCents ?? 0;
  const tgt = input.monthlyTargetSpendCents;
  const com = input.comfortMonthlySpendCents ?? 0;

  if (ess > 0 && tgt > 0 && ess > tgt) {
    return {
      ok: false,
      error: 'O gasto Essencial não pode ser maior que o Alvo mensal.',
    };
  }
  if (tgt > 0 && com > 0 && tgt > com) {
    return {
      ok: false,
      error: 'O gasto Conforto precisa ser igual ou maior que o Alvo mensal.',
    };
  }
  if (ess > 0 && com > 0 && ess > com) {
    return {
      ok: false,
      error: 'O gasto Essencial não pode ser maior que o Conforto.',
    };
  }

  const patch: Partial<FireHorizonSettings> = {
    monthlyTargetSpendCents: tgt,
    monthlyPlannedContributionCents: input.monthlyPlannedContributionCents,
    realReturnBps: input.realReturnBps,
    inflationBps: input.inflationBps,
    coastYearsToRetirement: input.coastYearsToRetirement,
  };
  if (input.essentialMonthlySpendCents !== undefined) {
    patch.essentialMonthlySpendCents = ess > 0 ? ess : undefined;
  }
  if (input.comfortMonthlySpendCents !== undefined) {
    patch.comfortMonthlySpendCents = com > 0 ? com : undefined;
  }

  return { ok: true, patch };
}

/**
 * Texto curto e silencioso para a pílula opcional do Cockpit (`<= 36` caracteres).
 */
export function buildCockpitFreedomPillText(
  viewModel: FreedomScreenViewModel,
): string {
  if (!viewModel.hasTargetConfigured) {
    return 'Liberdade · Definir meta';
  }
  const compactIncome = formatBRL(viewModel.unlockedMonthlyIncomeCents)
    .replace(/\u00a0/g, ' ')
    .replace(',00', '');
  const full = `Liberdade · ${viewModel.progressPercentLabel} · ${compactIncome}/mês`;
  if (full.length <= 36) return full;
  return `Liberdade · ${viewModel.progressPercentLabel}`;
}
