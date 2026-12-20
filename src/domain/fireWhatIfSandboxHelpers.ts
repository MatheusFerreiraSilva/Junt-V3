/**
 * Helpers puros do Sandbox "E se? FIRE" (`__fire_whatif_`) — Etapa V2-31.
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero mutação de carteira real, zero alteração em `FinanceContext`.
 * - Prefixo obrigatório `FIRE_WHATIF_ID_PREFIX` (`__fire_whatif_`) em todos os cenários (Lei #26).
 * - Persistência isolada exclusiva na chave `junto_fire_whatif_v1` (máximo 5 cenários).
 * - 100% agnóstico a perfil: zero jargões específicos de profissão.
 * - Inteiros estritos em `Cents` e `Bps` (zero `-0`, `NaN`, `Infinity`).
 */

import {
  MAX_FIRE_MONTHS,
  annualBpsToMonthlyRate,
  buildFireMilestoneLadder,
  computeAllFireTiers,
  computeCoastFireTarget,
  computeFireNumberCents,
  computeNominalAnnualRateBps,
  computeRealMarginDeltaBps,
  computeUnlockedMonthlyIncomeCents,
  convertRealToNominalCents,
  type CoastFireTargetResult,
  type FireMilestoneId,
  type FireMilestoneItem,
  type FireSimulationStatus,
} from './fireIndependenceEngine';
import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type Bps,
  type Cents,
  type FireHorizonSettings,
  type FirePortfolioState,
} from '../types/fire';

export const FIRE_WHATIF_STORAGE_KEY = 'junto_fire_whatif_v1' as const;
export const MAX_SAVED_FIRE_WHATIF_SCENARIOS = 5 as const;
export const MAX_WHATIF_CAREER_STEPS = 4 as const;
export const MAX_WHATIF_LUMP_SUMS = 3 as const;

export type FireWhatIfHorizonYears = 10 | 15 | 20 | 25 | 30;

export interface FireWhatIfCareerStep {
  id: string;
  label: string;
  /** Ano a partir do qual o novo aporte mensal passa a valer (1 a 30). */
  fromYear: number;
  monthlyContributionCents: Cents;
}

export interface FireWhatIfLumpSum {
  id: string;
  label: string;
  /** Ano em que ocorre a retirada pontual (1 a 30). */
  atYear: number;
  amountCents: Cents;
}

export interface FireWhatIfScenario {
  id: string;
  name: string;
  initialBalanceCents: Cents;
  baseMonthlyContributionCents: Cents;
  monthlyTargetSpendCents: Cents;
  /** Folga extra mensal de padrão de vida desejada além do alvo (P13). */
  extraMonthlyBufferCents: Cents;
  swrBps: 400 | 350;
  realReturnBps: Bps;
  inflationBps: Bps;
  modeView: 'real' | 'nominal';
  coastYearsToRetirement: number;
  horizonYears: FireWhatIfHorizonYears;
  careerSteps: FireWhatIfCareerStep[];
  lumpSums: FireWhatIfLumpSum[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface FireWhatIfCheckpoint {
  year: number;
  month: number;
  realBalanceCents: Cents;
  nominalBalanceCents: Cents;
  totalContributedCents: Cents;
  unlockedMonthlyIncomeRealCents: Cents;
  lumpSumAppliedAtYearCents: Cents;
}

export interface FireWhatIfSimulationResult {
  status: FireSimulationStatus;
  monthsToTarget: number | null;
  yearsFloat: number | null;
  effectiveMonthlyTargetCents: Cents;
  targetFireNumberCents: Cents;
  displayTargetFireNumberCents: Cents;
  extraBufferCapitalEquivalentCents: Cents;
  horizonRealBalanceCents: Cents;
  horizonNominalBalanceCents: Cents;
  displayHorizonBalanceCents: Cents;
  unlockedMonthlyIncomeAtHorizonRealCents: Cents;
  totalContributedAtHorizonCents: Cents;
  lumpSumRequestedTotalCents: Cents;
  lumpSumAppliedTotalCents: Cents;
  lumpSumCapped: boolean;
  marginDeltaBps: Bps;
  nominalAnnualRateBps: Bps;
  coastTarget: CoastFireTargetResult;
  checkpoints: FireWhatIfCheckpoint[];
  milestones: FireMilestoneItem[];
}

export interface FireWhatIfMilestoneComparisonRow {
  id: FireMilestoneId;
  label: string;
  targetCents: Cents;
  baseEtaMonths: number | null;
  scenarioEtaMonths: number | null;
  etaDeltaMonths: number | null;
  baseProgressBps: Bps;
  scenarioProgressBps: Bps;
}

export interface FireWhatIfComparisonResult {
  base: FireWhatIfSimulationResult;
  scenario: FireWhatIfSimulationResult;
  targetFireDeltaCents: Cents;
  etaDeltaMonths: number | null;
  horizonBalanceDeltaCents: Cents;
  unlockedIncomeDeltaCents: Cents;
  verdictTitle: string;
  verdictSubtitle: string;
  milestoneRows: FireWhatIfMilestoneComparisonRow[];
}

export const CAREER_STEP_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  fromYear: number;
  multiplierPct: number;
}> = [
  { id: 'boost_35', label: 'Aumento de renda (+35%)', fromYear: 3, multiplierPct: 135 },
  { id: 'double_5', label: 'Dobro de aporte (ano 5)', fromYear: 5, multiplierPct: 200 },
  { id: 'ease_10', label: 'Fase tranquila (-30%)', fromYear: 10, multiplierPct: 70 },
];

const DANGEROUS_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

function safeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded === 0 || Object.is(rounded, -0) ? 0 : rounded;
}

function safeNonNegInt(value: number): Cents {
  return Math.max(0, safeInt(value));
}

function clampHorizonYears(years: number): FireWhatIfHorizonYears {
  const valid: FireWhatIfHorizonYears[] = [10, 15, 20, 25, 30];
  return valid.includes(years as FireWhatIfHorizonYears)
    ? (years as FireWhatIfHorizonYears)
    : 20;
}

export function ensureWhatIfScenarioId(rawId?: string): string {
  const cleaned = typeof rawId === 'string' ? rawId.trim() : '';
  if (cleaned.startsWith(FIRE_WHATIF_ID_PREFIX) && cleaned.length > FIRE_WHATIF_ID_PREFIX.length) {
    return cleaned;
  }
  const suffix = cleaned.replace(/[^a-zA-Z0-9_-]/g, '') || `${Date.now().toString(36)}`;
  return `${FIRE_WHATIF_ID_PREFIX}${suffix}`;
}

export function createDefaultWhatIfScenario(
  baseFireState: FirePortfolioState,
  nowIso: string = '2026-12-20T12:00:00.000Z',
): FireWhatIfScenario {
  const initialBalanceCents = baseFireState.pillars.reduce(
    (acc, p) => (p.isActive ? acc + safeNonNegInt(p.currentBalanceCents) : acc),
    0,
  );
  const s = baseFireState.settings;
  return {
    id: ensureWhatIfScenarioId('draft_live'),
    name: 'Cenário de Longo Prazo',
    initialBalanceCents,
    baseMonthlyContributionCents: safeNonNegInt(s.monthlyPlannedContributionCents ?? 0),
    monthlyTargetSpendCents: safeNonNegInt(s.monthlyTargetSpendCents),
    extraMonthlyBufferCents: 0,
    swrBps: s.swrBps === 350 ? 350 : 400,
    realReturnBps: Math.max(0, Math.min(2000, safeNonNegInt(s.realReturnBps))),
    inflationBps: Math.max(0, Math.min(2000, safeNonNegInt(s.inflationBps))),
    modeView: s.modeView === 'nominal' ? 'nominal' : 'real',
    coastYearsToRetirement: Math.max(
      1,
      Math.min(60, safeInt(s.coastYearsToRetirement ?? 20)),
    ),
    horizonYears: 20,
    careerSteps: [],
    lumpSums: [],
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

// ============================================================================
// Simulação Mensal Isolada (Degraus + Grande Saque Único + Folga Extra)
// ============================================================================

export function simulateFireWhatIfScenario(
  scenario: FireWhatIfScenario,
): FireWhatIfSimulationResult {
  const initialBalanceCents = safeNonNegInt(scenario.initialBalanceCents);
  const baseContrib = safeNonNegInt(scenario.baseMonthlyContributionCents);
  const baseTargetSpend = safeNonNegInt(scenario.monthlyTargetSpendCents);
  const extraBuffer = safeNonNegInt(scenario.extraMonthlyBufferCents);
  const effectiveMonthlyTargetCents = safeNonNegInt(baseTargetSpend + extraBuffer);
  const swrBps: 400 | 350 = scenario.swrBps === 350 ? 350 : 400;
  const realReturnBps = Math.max(0, Math.min(2000, safeNonNegInt(scenario.realReturnBps)));
  const inflationBps = Math.max(0, Math.min(2000, safeNonNegInt(scenario.inflationBps)));
  const horizonYears = clampHorizonYears(scenario.horizonYears);
  const horizonMonths = horizonYears * 12;

  const targetFireNumberCents = computeFireNumberCents(
    effectiveMonthlyTargetCents,
    swrBps,
  );
  const extraBufferCapitalEquivalentCents = computeFireNumberCents(
    extraBuffer,
    swrBps,
  );
  const marginDeltaBps = computeRealMarginDeltaBps(realReturnBps, swrBps);
  const nominalAnnualRateBps = computeNominalAnnualRateBps(
    realReturnBps,
    inflationBps,
  );

  const normalizedSteps = scenario.careerSteps
    .slice(0, MAX_WHATIF_CAREER_STEPS)
    .filter((st) => Number.isFinite(st.fromYear) && st.fromYear >= 1)
    .map((st) => ({
      fromMonth: Math.max(1, Math.trunc(st.fromYear) * 12 + 1),
      monthlyContributionCents: safeNonNegInt(st.monthlyContributionCents),
    }))
    .sort((a, b) => a.fromMonth - b.fromMonth);

  const normalizedLumpSums = scenario.lumpSums
    .slice(0, MAX_WHATIF_LUMP_SUMS)
    .filter(
      (ls) =>
        Number.isFinite(ls.atYear) &&
        ls.atYear >= 1 &&
        safeNonNegInt(ls.amountCents) > 0,
    )
    .map((ls) => ({
      month: Math.trunc(ls.atYear) * 12,
      year: Math.trunc(ls.atYear),
      amountCents: safeNonNegInt(ls.amountCents),
    }));

  const lumpSumsByMonth = new Map<number, Cents>();
  let lumpSumRequestedTotalCents = 0;
  for (const ls of normalizedLumpSums) {
    lumpSumsByMonth.set(
      ls.month,
      safeNonNegInt((lumpSumsByMonth.get(ls.month) ?? 0) + ls.amountCents),
    );
    if (ls.month <= horizonMonths) {
      lumpSumRequestedTotalCents += ls.amountCents;
    }
  }

  const checkpointYearsSet = new Set<number>([0, 5, 10, 15, 20, horizonYears]);
  const checkpointYears = [...checkpointYearsSet]
    .filter((y) => y <= horizonYears)
    .sort((a, b) => a - b);

  const monthlyRate = annualBpsToMonthlyRate(realReturnBps);
  let balance = initialBalanceCents;
  let totalContributed = 0;
  let lumpSumAppliedTotalCents = 0;
  let lumpSumCapped = false;
  let firstReachedMonth: number | null =
    targetFireNumberCents > 0 && initialBalanceCents >= targetFireNumberCents
      ? 0
      : null;

  const checkpoints: FireWhatIfCheckpoint[] = [
    {
      year: 0,
      month: 0,
      realBalanceCents: initialBalanceCents,
      nominalBalanceCents: initialBalanceCents,
      totalContributedCents: 0,
      unlockedMonthlyIncomeRealCents: computeUnlockedMonthlyIncomeCents(
        initialBalanceCents,
        swrBps,
      ),
      lumpSumAppliedAtYearCents: 0,
    },
  ];

  let horizonRealBalanceCents = initialBalanceCents;
  let horizonNominalBalanceCents = initialBalanceCents;
  let totalContributedAtHorizonCents = 0;

  const maxMonthsNeeded = Math.max(horizonMonths, MAX_FIRE_MONTHS);

  for (let m = 1; m <= maxMonthsNeeded; m += 1) {
    let activeContrib = baseContrib;
    for (const step of normalizedSteps) {
      if (step.fromMonth <= m) {
        activeContrib = step.monthlyContributionCents;
      } else {
        break;
      }
    }

    balance = balance * (1 + monthlyRate) + activeContrib;
    totalContributed += activeContrib;

    const scheduledLumpSum = lumpSumsByMonth.get(m) ?? 0;
    let appliedLumpHere = 0;
    if (scheduledLumpSum > 0) {
      const currentInt = safeNonNegInt(balance);
      if (scheduledLumpSum >= currentInt) {
        appliedLumpHere = currentInt;
        balance = 0;
        if (scheduledLumpSum > currentInt) lumpSumCapped = true;
      } else {
        appliedLumpHere = scheduledLumpSum;
        balance = Math.max(0, balance - scheduledLumpSum);
      }
      if (m <= horizonMonths) {
        lumpSumAppliedTotalCents = safeNonNegInt(
          lumpSumAppliedTotalCents + appliedLumpHere,
        );
      }
    }

    const currentBalanceCents = safeNonNegInt(balance);
    if (
      firstReachedMonth === null &&
      targetFireNumberCents > 0 &&
      currentBalanceCents >= targetFireNumberCents
    ) {
      firstReachedMonth = m;
    }

    if (m % 12 === 0) {
      const yr = m / 12;
      if (checkpointYears.includes(yr)) {
        checkpoints.push({
          year: yr,
          month: m,
          realBalanceCents: currentBalanceCents,
          nominalBalanceCents: convertRealToNominalCents(
            currentBalanceCents,
            inflationBps,
            m,
          ),
          totalContributedCents: safeNonNegInt(totalContributed),
          unlockedMonthlyIncomeRealCents: computeUnlockedMonthlyIncomeCents(
            currentBalanceCents,
            swrBps,
          ),
          lumpSumAppliedAtYearCents: appliedLumpHere,
        });
      }
    }

    if (m === horizonMonths) {
      horizonRealBalanceCents = currentBalanceCents;
      horizonNominalBalanceCents = convertRealToNominalCents(
        currentBalanceCents,
        inflationBps,
        m,
      );
      totalContributedAtHorizonCents = safeNonNegInt(totalContributed);
    }

    if (m >= horizonMonths && firstReachedMonth !== null) {
      break;
    }
  }

  let status: FireSimulationStatus = 'unreachable_within_horizon';
  if (targetFireNumberCents <= 0) {
    status = 'no_target';
  } else if (firstReachedMonth === 0) {
    status = 'already_reached';
  } else if (firstReachedMonth !== null) {
    status = 'reached';
  }

  const effectiveSettings: FireHorizonSettings = {
    monthlyTargetSpendCents: effectiveMonthlyTargetCents,
    extraBufferCents: 0,
    swrBps,
    realReturnBps,
    inflationBps,
    rebalanceBandBps: 500,
    coastYearsToRetirement: scenario.coastYearsToRetirement,
  };

  const tiers = computeAllFireTiers(effectiveSettings, initialBalanceCents);
  const coastTarget = computeCoastFireTarget({
    fireNumberCents: targetFireNumberCents,
    yearsToRetirement: scenario.coastYearsToRetirement,
    expectedRealReturnBps: realReturnBps,
    currentBalanceCents: initialBalanceCents,
  });

  // Passa os degraus em meses para calcular a escada dos 5 marcos com base nos parâmetros simulados
  const stepsForLadder = normalizedSteps.slice(0, 3);
  const milestones = buildFireMilestoneLadder({
    currentBalanceCents: initialBalanceCents,
    tiers,
    coastTarget,
    baseMonthlyContributionCents: baseContrib,
    contributionSteps: stepsForLadder,
    expectedRealReturnBps: realReturnBps,
    expectedInflationBps: inflationBps,
  });

  const displayMonths = firstReachedMonth ?? horizonMonths;
  const displayTargetFireNumberCents =
    scenario.modeView === 'nominal' && targetFireNumberCents > 0
      ? convertRealToNominalCents(targetFireNumberCents, inflationBps, displayMonths)
      : targetFireNumberCents;

  const displayHorizonBalanceCents =
    scenario.modeView === 'nominal'
      ? horizonNominalBalanceCents
      : horizonRealBalanceCents;

  return {
    status,
    monthsToTarget: firstReachedMonth,
    yearsFloat:
      firstReachedMonth !== null
        ? Math.round((firstReachedMonth / 12) * 100) / 100
        : null,
    effectiveMonthlyTargetCents,
    targetFireNumberCents,
    displayTargetFireNumberCents,
    extraBufferCapitalEquivalentCents,
    horizonRealBalanceCents,
    horizonNominalBalanceCents,
    displayHorizonBalanceCents,
    unlockedMonthlyIncomeAtHorizonRealCents: computeUnlockedMonthlyIncomeCents(
      horizonRealBalanceCents,
      swrBps,
    ),
    totalContributedAtHorizonCents,
    lumpSumRequestedTotalCents: safeNonNegInt(lumpSumRequestedTotalCents),
    lumpSumAppliedTotalCents: safeNonNegInt(lumpSumAppliedTotalCents),
    lumpSumCapped,
    marginDeltaBps,
    nominalAnnualRateBps,
    coastTarget,
    checkpoints,
    milestones,
  };
}

export function compareBaseVsWhatIf(
  baseFireState: FirePortfolioState,
  draftScenario: FireWhatIfScenario,
): FireWhatIfComparisonResult {
  const baseAsScenario: FireWhatIfScenario = {
    ...createDefaultWhatIfScenario(baseFireState, draftScenario.createdAtIso),
    id: ensureWhatIfScenarioId('baseline_ref'),
    name: 'Plano Atual',
    modeView: draftScenario.modeView,
    horizonYears: clampHorizonYears(draftScenario.horizonYears),
  };

  const base = simulateFireWhatIfScenario(baseAsScenario);
  const scenario = simulateFireWhatIfScenario(draftScenario);

  const etaDeltaMonths =
    base.monthsToTarget !== null && scenario.monthsToTarget !== null
      ? safeInt(scenario.monthsToTarget - base.monthsToTarget)
      : null;

  const horizonBalanceDeltaCents = safeInt(
    scenario.displayHorizonBalanceCents - base.displayHorizonBalanceCents,
  );
  const targetFireDeltaCents = safeInt(
    scenario.targetFireNumberCents - base.targetFireNumberCents,
  );
  const unlockedIncomeDeltaCents = safeInt(
    scenario.unlockedMonthlyIncomeAtHorizonRealCents -
      base.unlockedMonthlyIncomeAtHorizonRealCents,
  );

  let verdictTitle = 'Espelho do plano atual';
  let verdictSubtitle =
    'Ajuste aportes, degraus ou saques futuros para ver o efeito ao longo das décadas.';

  if (scenario.lumpSumCapped) {
    verdictTitle = 'Saque maior que o saldo projetado';
    verdictSubtitle =
      'O saldo simulado ficou em R$ 0,00 após o saque único — ajuste o ano ou o valor para manter fôlego.';
  } else if (etaDeltaMonths !== null && etaDeltaMonths < 0) {
    const absM = Math.abs(etaDeltaMonths);
    const y = Math.floor(absM / 12);
    const m = absM % 12;
    const span = y > 0 ? `${y}a${m > 0 ? ` e ${m}m` : ''}` : `${m}m`;
    verdictTitle = `Você ganha ${span} de liberdade`;
    verdictSubtitle =
      'Os ajustes aceleram a chegada ao alvo mesmo sem mexer na sua carteira real.';
  } else if (etaDeltaMonths !== null && etaDeltaMonths > 0) {
    const y = Math.floor(etaDeltaMonths / 12);
    const m = etaDeltaMonths % 12;
    const span = y > 0 ? `${y}a${m > 0 ? ` e ${m}m` : ''}` : `${m}m`;
    verdictTitle = `Adia a chegada em ${span}`;
    verdictSubtitle =
      'Com folga extra maior ou saque único planejado, o prazo estende com transparência.';
  } else if (horizonBalanceDeltaCents !== 0) {
    verdictTitle =
      horizonBalanceDeltaCents > 0
        ? 'Mais fôlego no horizonte escolhido'
        : 'Horizonte com menor capital acumulado';
    verdictSubtitle =
      'O saldo projetado muda conforme aportes, retirada segura e folga mensal.';
  }

  const milestoneRows: FireWhatIfMilestoneComparisonRow[] =
    scenario.milestones.map((item, idx) => {
      const baseItem = base.milestones[idx];
      const baseEta = baseItem?.etaMonths ?? null;
      const scenEta = item.etaMonths;
      return {
        id: item.id,
        label: item.label,
        targetCents: item.targetCents,
        baseEtaMonths: baseEta,
        scenarioEtaMonths: scenEta,
        etaDeltaMonths:
          baseEta !== null && scenEta !== null ? safeInt(scenEta - baseEta) : null,
        baseProgressBps: baseItem?.progressBps ?? 0,
        scenarioProgressBps: item.progressBps,
      };
    });

  return {
    base,
    scenario,
    targetFireDeltaCents,
    etaDeltaMonths,
    horizonBalanceDeltaCents,
    unlockedIncomeDeltaCents,
    verdictTitle,
    verdictSubtitle,
    milestoneRows,
  };
}

// ============================================================================
// Persistência Isolada (`junto_fire_whatif_v1`, máx 5 cenários, anti-__proto__)
// ============================================================================

function hasDangerousKeys(raw: string, parsed: unknown): boolean {
  if (/"(__proto__|constructor|prototype)"\s*:/.test(raw)) return true;
  const stack: unknown[] = [parsed];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (Array.isArray(cur)) {
      for (const x of cur) stack.push(x);
    } else if (typeof cur === 'object' && cur !== null) {
      for (const k of Object.getOwnPropertyNames(cur)) {
        if (DANGEROUS_KEYS.has(k)) return true;
        stack.push((cur as Record<string, unknown>)[k]);
      }
    }
  }
  return false;
}

export function sanitizeWhatIfScenario(
  raw: unknown,
): FireWhatIfScenario | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 48)
      : 'Cenário salvo';
  const careerRaw = Array.isArray(obj.careerSteps) ? obj.careerSteps : [];
  const lumpRaw = Array.isArray(obj.lumpSums) ? obj.lumpSums : [];

  const careerSteps: FireWhatIfCareerStep[] = careerRaw
    .slice(0, MAX_WHATIF_CAREER_STEPS)
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => ({
      id: ensureWhatIfScenarioId(`step_${idx}_${typeof item.id === 'string' ? item.id : idx}`),
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 40)
          : `Degrau ${idx + 1}`,
      fromYear: Math.max(
        1,
        Math.min(30, Math.trunc(Number(item.fromYear) || 1)),
      ),
      monthlyContributionCents: safeNonNegInt(
        Number(item.monthlyContributionCents) || 0,
      ),
    }));

  const lumpSums: FireWhatIfLumpSum[] = lumpRaw
    .slice(0, MAX_WHATIF_LUMP_SUMS)
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item, idx) => ({
      id: ensureWhatIfScenarioId(`lump_${idx}_${typeof item.id === 'string' ? item.id : idx}`),
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 40)
          : `Saque ${idx + 1}`,
      atYear: Math.max(1, Math.min(30, Math.trunc(Number(item.atYear) || 5))),
      amountCents: safeNonNegInt(Number(item.amountCents) || 0),
    }));

  const rawSwr = Number(obj.swrBps);
  const swrBps: 400 | 350 = rawSwr === 350 ? 350 : 400;

  return {
    id: ensureWhatIfScenarioId(typeof obj.id === 'string' ? obj.id : undefined),
    name,
    initialBalanceCents: safeNonNegInt(Number(obj.initialBalanceCents) || 0),
    baseMonthlyContributionCents: safeNonNegInt(
      Number(obj.baseMonthlyContributionCents) || 0,
    ),
    monthlyTargetSpendCents: safeNonNegInt(
      Number(obj.monthlyTargetSpendCents) || 0,
    ),
    extraMonthlyBufferCents: safeNonNegInt(
      Number(obj.extraMonthlyBufferCents) || 0,
    ),
    swrBps,
    realReturnBps: Math.max(
      0,
      Math.min(2000, safeNonNegInt(Number(obj.realReturnBps) || 500)),
    ),
    inflationBps: Math.max(
      0,
      Math.min(2000, safeNonNegInt(Number(obj.inflationBps) || 450)),
    ),
    modeView: obj.modeView === 'nominal' ? 'nominal' : 'real',
    coastYearsToRetirement: Math.max(
      1,
      Math.min(60, Math.trunc(Number(obj.coastYearsToRetirement) || 20)),
    ),
    horizonYears: clampHorizonYears(Number(obj.horizonYears) || 20),
    careerSteps,
    lumpSums,
    createdAtIso:
      typeof obj.createdAtIso === 'string'
        ? obj.createdAtIso
        : '2026-12-20T12:00:00.000Z',
    updatedAtIso:
      typeof obj.updatedAtIso === 'string'
        ? obj.updatedAtIso
        : '2026-12-20T12:00:00.000Z',
  };
}

export function loadFireWhatIfScenarios(
  storage?: Pick<Storage, 'getItem'> | null,
): FireWhatIfScenario[] {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return [];
  try {
    const raw = store.getItem(FIRE_WHATIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || hasDangerousKeys(raw, parsed)) return [];
    const list: FireWhatIfScenario[] = [];
    for (const item of parsed) {
      const clean = sanitizeWhatIfScenario(item);
      if (clean) list.push(clean);
      if (list.length >= MAX_SAVED_FIRE_WHATIF_SCENARIOS) break;
    }
    return list;
  } catch {
    return [];
  }
}

export function saveFireWhatIfScenarios(
  scenarios: readonly FireWhatIfScenario[],
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return false;
  try {
    const cleaned: FireWhatIfScenario[] = [];
    for (const item of scenarios) {
      const valid = sanitizeWhatIfScenario(item);
      if (valid) cleaned.push(valid);
      if (cleaned.length >= MAX_SAVED_FIRE_WHATIF_SCENARIOS) break;
    }
    store.setItem(FIRE_WHATIF_STORAGE_KEY, JSON.stringify(cleaned));
    return true;
  } catch {
    return false;
  }
}

export function upsertFireWhatIfScenario(
  existing: readonly FireWhatIfScenario[],
  draft: FireWhatIfScenario,
): FireWhatIfScenario[] {
  const sanitized = sanitizeWhatIfScenario(draft);
  if (!sanitized) return [...existing].slice(0, MAX_SAVED_FIRE_WHATIF_SCENARIOS);
  const filtered = existing.filter((s) => s.id !== sanitized.id);
  return [sanitized, ...filtered].slice(0, MAX_SAVED_FIRE_WHATIF_SCENARIOS);
}

export function removeFireWhatIfScenario(
  existing: readonly FireWhatIfScenario[],
  scenarioId: string,
): FireWhatIfScenario[] {
  return existing.filter((s) => s.id !== scenarioId);
}
