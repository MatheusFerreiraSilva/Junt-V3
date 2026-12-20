/**
 * Helpers puros de apresentação & mutação segura para a UI Simples P14 — Carteira FIRE (Etapa V2-28).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM, zero localStorage.
 * - Inteiros estritos em `Cents` e `Bps` (zero `-0`, `NaN`, `Infinity`).
 * - Sem termos de profissão específica.
 * - Convenção de titularidade real do código: `'joint' | 'partnerA' | 'partnerB'`.
 *   - `'joint'` ("Casal"): visão consolidada (saldo/custo total do pilar).
 *   - `'partnerA'` / `'partnerB'`: saldo atribuído via `pillar.ownerBalances?.[scope]`
 *     (fallback `pillar.ownerScope === scope ? pillar.currentBalanceCents : 0`).
 */

import {
  planFireContribution,
  type FireContributionPlan,
} from './contributionAllocationEngine';
import {
  BPS_TOTAL,
  FIRE_WHATIF_ID_PREFIX,
  type Bps,
  type Cents,
  type FireAnnualSnapshot,
  type FireAssetOwnerScope,
  type FireAssetPillar,
  type FireHorizonSettings,
  type FirePortfolioState,
} from '../types/fire';

function safeNonNegInt(value: number): Cents {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const rounded = Math.round(value);
  return rounded <= 0 || Object.is(rounded, -0) ? 0 : rounded;
}

function safeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded === 0 || Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Soma meses inteiros a uma data ISO de forma determinística (UTC).
 */
export function addMonthsIso(baseIso: string, months: number): string {
  const parsed = new Date(baseIso);
  const date = Number.isNaN(parsed.getTime()) ? new Date('2026-12-20T12:00:00.000Z') : parsed;
  const wholeMonths = Math.max(0, Math.trunc(Number.isFinite(months) ? months : 0));
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  const targetMonthIndex = month + wholeMonths;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(Date.UTC(targetYear, targetMonth, clampedDay, 12, 0, 0, 0)).toISOString();
}

/**
 * Taxas de administração oficiais de referência (mercado BR, 2026) em bps.
 * Mantém compatibilidade com `firePortfolioDefaults.ts` sem alterar a Suíte #32.
 */
export const OFFICIAL_ETF_FEE_REF_BPS: Readonly<Record<string, Bps>> = {
  WRLD11: 36,
  IMAB11: 25,
  B5P211: 20,
  DIVO11: 50,
};

export interface OwnerFilteredPillarRow {
  pillar: FireAssetPillar;
  balanceCents: Cents;
  costBasisCents: Cents;
  gainLossCents: Cents;
  gainLossBps: Bps | null;
  currentWeightBps: Bps;
  driftBps: Bps;
  targetWeightBps: Bps;
}

export interface OwnerFilteredPillarView {
  ownerFilter: FireAssetOwnerScope;
  totalBalanceCents: Cents;
  totalCostBasisCents: Cents;
  totalGainLossCents: Cents;
  totalGainLossBps: Bps | null;
  hasAnyBalance: boolean;
  items: OwnerFilteredPillarRow[];
}

function resolvePillarScopedBalanceCents(
  pillar: FireAssetPillar,
  ownerFilter: FireAssetOwnerScope,
): Cents {
  if (ownerFilter === 'joint') {
    return safeNonNegInt(pillar.currentBalanceCents);
  }
  if (pillar.ownerBalances) {
    return safeNonNegInt(pillar.ownerBalances[ownerFilter] ?? 0);
  }
  return pillar.ownerScope === ownerFilter
    ? safeNonNegInt(pillar.currentBalanceCents)
    : 0;
}

function resolvePillarScopedCostBasisCents(
  pillar: FireAssetPillar,
  scopedBalanceCents: Cents,
  ownerFilter: FireAssetOwnerScope,
): Cents {
  if (ownerFilter === 'joint') {
    return safeNonNegInt(pillar.costBasisCents);
  }
  const totalBal = safeNonNegInt(pillar.currentBalanceCents);
  const totalCost = safeNonNegInt(pillar.costBasisCents);
  if (scopedBalanceCents <= 0 || totalCost <= 0) return 0;
  if (totalBal <= 0) {
    return pillar.ownerScope === ownerFilter ? totalCost : 0;
  }
  if (scopedBalanceCents >= totalBal) return totalCost;
  return safeNonNegInt((totalCost * scopedBalanceCents) / totalBal);
}

/**
 * Calcula a visão filtrada por titularidade sem NaN, Infinity ou -0.
 */
export function computeOwnerFilteredPillarView(
  pillars: readonly FireAssetPillar[],
  ownerFilter: FireAssetOwnerScope,
): OwnerFilteredPillarView {
  const active = pillars.filter((p) => p.isActive);
  const scoped = active.map((pillar) => {
    const balanceCents = resolvePillarScopedBalanceCents(pillar, ownerFilter);
    const costBasisCents = resolvePillarScopedCostBasisCents(
      pillar,
      balanceCents,
      ownerFilter,
    );
    return { pillar, balanceCents, costBasisCents };
  });

  const totalBalanceCents = scoped.reduce((acc, row) => acc + row.balanceCents, 0);
  const totalCostBasisCents = scoped.reduce((acc, row) => acc + row.costBasisCents, 0);
  const totalGainLossCents = safeInt(totalBalanceCents - totalCostBasisCents);
  const totalGainLossBps =
    totalCostBasisCents > 0
      ? safeInt(((totalBalanceCents - totalCostBasisCents) * BPS_TOTAL) / totalCostBasisCents)
      : null;

  const items: OwnerFilteredPillarRow[] = scoped.map(
    ({ pillar, balanceCents, costBasisCents }) => {
      const gainLossCents = safeInt(balanceCents - costBasisCents);
      const gainLossBps =
        costBasisCents > 0
          ? safeInt(((balanceCents - costBasisCents) * BPS_TOTAL) / costBasisCents)
          : null;
      const currentWeightBps =
        totalBalanceCents > 0
          ? safeInt((balanceCents * BPS_TOTAL) / totalBalanceCents)
          : 0;
      const driftBps =
        totalBalanceCents > 0
          ? safeInt(currentWeightBps - pillar.targetWeightBps)
          : 0;

      return {
        pillar,
        balanceCents,
        costBasisCents,
        gainLossCents,
        gainLossBps,
        currentWeightBps,
        driftBps,
        targetWeightBps: pillar.targetWeightBps,
      };
    },
  );

  return {
    ownerFilter,
    totalBalanceCents,
    totalCostBasisCents,
    totalGainLossCents,
    totalGainLossBps,
    hasAnyBalance: totalBalanceCents > 0,
    items,
  };
}

// ============================================================================
// Contador Zen de Check-in
// ============================================================================

export type CheckInZenState = 'unscheduled' | 'calm' | 'due_soon' | 'due_now';

export interface CheckInZenStatus {
  state: CheckInZenState;
  cadenceMonths: number;
  monthsRemaining: number | null;
  daysRemaining: number | null;
  label: string;
  helperText: string;
  nextCheckInAtIso: string | null;
  lastCheckInAtIso: string | null;
}

export function computeCheckInZenStatus(
  settings: FireHorizonSettings,
  nowIso: string,
): CheckInZenStatus {
  const cadenceMonths =
    settings.checkInCadenceMonths !== undefined &&
    Number.isInteger(settings.checkInCadenceMonths) &&
    settings.checkInCadenceMonths >= 1 &&
    settings.checkInCadenceMonths <= 24
      ? settings.checkInCadenceMonths
      : 12;

  const lastCheckInAtIso = settings.lastCheckInAtIso ?? null;
  const nextCheckInAtIso = settings.nextCheckInAtIso ?? null;

  if (!nextCheckInAtIso) {
    return {
      state: 'unscheduled',
      cadenceMonths,
      monthsRemaining: null,
      daysRemaining: null,
      label: 'Check-in tranquilo quando quiser',
      helperText: `Ritmo sugerido: revisar a carteira 1× a cada ${cadenceMonths === 1 ? 'mês' : `${cadenceMonths} meses`}.`,
      nextCheckInAtIso: null,
      lastCheckInAtIso,
    };
  }

  const nowMs = Date.parse(nowIso);
  const targetMs = Date.parse(nextCheckInAtIso);
  if (Number.isNaN(nowMs) || Number.isNaN(targetMs)) {
    return {
      state: 'unscheduled',
      cadenceMonths,
      monthsRemaining: null,
      daysRemaining: null,
      label: 'Check-in tranquilo quando quiser',
      helperText: 'Sem pressa: atualize os saldos apenas no seu próximo check-in.',
      nextCheckInAtIso: null,
      lastCheckInAtIso,
    };
  }

  const diffMs = targetMs - nowMs;
  const daysRemaining = Math.ceil(diffMs / 86_400_000);
  const monthsRemaining =
    daysRemaining <= 0 ? 0 : Math.max(1, Math.round(daysRemaining / 30.44));

  if (daysRemaining <= 0) {
    return {
      state: 'due_now',
      cadenceMonths,
      monthsRemaining: 0,
      daysRemaining: 0,
      label: 'Vale um check-in rápido',
      helperText: 'Sem urgência — quando tiver 2 minutos, atualize os saldos da corretora.',
      nextCheckInAtIso,
      lastCheckInAtIso,
    };
  }

  if (daysRemaining <= 30) {
    return {
      state: 'due_soon',
      cadenceMonths,
      monthsRemaining: 1,
      daysRemaining,
      label:
        daysRemaining === 1
          ? 'Próximo check-in amanhã'
          : `Próximo check-in em ${daysRemaining} dias`,
      helperText: 'Tudo em paz por enquanto. A carteira de longo prazo gosta de calma.',
      nextCheckInAtIso,
      lastCheckInAtIso,
    };
  }

  return {
    state: 'calm',
    cadenceMonths,
    monthsRemaining,
    daysRemaining,
    label:
      monthsRemaining === 1
        ? 'Próximo check-in em 1 mês'
        : `Próximo check-in em ${monthsRemaining} meses`,
    helperText: 'Sem necessidade de acompanhar cotações todos os dias.',
    nextCheckInAtIso,
    lastCheckInAtIso,
  };
}

// ============================================================================
// Preview de Aporte Simples (Hamilton 45/25/15/15 + Cotas Opcionais)
// ============================================================================

export interface BuildSimpleContributionPreviewInput {
  totalAmountCents: Cents;
  unitPricesByPillarId?: Readonly<Record<string, Cents | undefined>>;
  ownerScope?: FireAssetOwnerScope;
}

export function buildSimpleContributionPreview(
  state: FirePortfolioState,
  input: BuildSimpleContributionPreviewInput,
): FireContributionPlan {
  return planFireContribution({
    pillars: state.pillars,
    totalAmountCents: safeNonNegInt(input.totalAmountCents),
    mode: 'standard_hamilton',
    toleranceBps: state.settings.rebalanceBandBps,
    unitPricesByPillarId: input.unitPricesByPillarId,
    ownerScope: input.ownerScope ?? 'joint',
  });
}

// ============================================================================
// Atualização Manual de Saldos + Snapshot Anual Idempotente
// ============================================================================

export interface ManualPillarBalancePatch {
  pillarId: string;
  currentBalanceCents: Cents;
  costBasisCents?: Cents;
  lastUnitPriceCents?: Cents;
}

export interface ManualBalanceUpdateInput {
  updates: readonly ManualPillarBalancePatch[];
  occurredAtIso: string;
  recordAnnualSnapshot?: boolean;
  snapshotYear?: number;
  markCheckInDone?: boolean;
}

export function upsertAnnualSnapshot(
  existingSnapshots: readonly FireAnnualSnapshot[],
  pillars: readonly FireAssetPillar[],
  inflationBpsUsed: Bps,
  year: number,
  recordedAtIso: string,
): FireAnnualSnapshot[] {
  if (!Number.isInteger(year) || year < 1990 || year > 2200) {
    throw new Error('Ano inválido para foto anual da carteira.');
  }

  const active = pillars.filter((p) => p.isActive);
  const totalBalanceCents = active.reduce(
    (acc, p) => acc + safeNonNegInt(p.currentBalanceCents),
    0,
  );
  const totalCostBasisCents = active.reduce(
    (acc, p) => acc + safeNonNegInt(p.costBasisCents),
    0,
  );

  const snapshotId = `fire_snapshot_${year}`;
  if (snapshotId.startsWith(FIRE_WHATIF_ID_PREFIX)) {
    throw new Error('ID reservado não permitido para snapshot anual.');
  }

  const nextSnapshot: FireAnnualSnapshot = {
    id: snapshotId,
    year,
    recordedAt: recordedAtIso,
    totalBalanceCents,
    totalCostBasisCents,
    inflationBpsUsed: safeNonNegInt(inflationBpsUsed),
    pillarBalances: active.map((p) => ({
      pillarId: p.id,
      ticker: p.ticker,
      balanceCents: safeNonNegInt(p.currentBalanceCents),
      costBasisCents: safeNonNegInt(p.costBasisCents),
    })),
  };

  const withoutSameYear = existingSnapshots.filter((s) => s.year !== year);
  return [...withoutSameYear, nextSnapshot].sort((a, b) => b.year - a.year);
}

/**
 * Aplica atualização manual em lote de saldos/custo médio/preço de cota.
 * - Mantém compatibilidade com `ownerBalances`: se o pilar já possui atribuições por membro,
 *   ajusta `ownerBalances.joint` (ou a diferença no total) para não apagar o histórico dos membros.
 * - Opcionalmente grava snapshot anual idempotente por ano (`fire_snapshot_YYYY`).
 * - Opcionalmente marca o check-in Zen como concluído e projeta `nextCheckInAtIso`.
 */
export function applyManualBalanceUpdate(
  state: FirePortfolioState,
  input: ManualBalanceUpdateInput,
): FirePortfolioState {
  const occurredAtIso = input.occurredAtIso.trim() || state.updatedAt;
  const patchById = new Map<string, ManualPillarBalancePatch>();
  for (const patch of input.updates) {
    if (patch.pillarId.startsWith(FIRE_WHATIF_ID_PREFIX)) {
      throw new Error(
        `Lei #26 violada: prefixo reservado ${FIRE_WHATIF_ID_PREFIX} não pode alterar a carteira real.`,
      );
    }
    patchById.set(patch.pillarId, patch);
  }

  const nextPillars: FireAssetPillar[] = state.pillars.map((pillar) => {
    const patch = patchById.get(pillar.id);
    if (!patch) return pillar;

    const nextBalance = safeNonNegInt(patch.currentBalanceCents);
    const nextCostBasis =
      patch.costBasisCents !== undefined
        ? safeNonNegInt(patch.costBasisCents)
        : safeNonNegInt(pillar.costBasisCents);
    const nextUnitPrice =
      patch.lastUnitPriceCents !== undefined
        ? patch.lastUnitPriceCents > 0
          ? safeNonNegInt(patch.lastUnitPriceCents)
          : undefined
        : pillar.lastUnitPriceCents;

    let nextOwnerBalances = pillar.ownerBalances;
    if (pillar.ownerBalances) {
      const partnerASum = safeNonNegInt(pillar.ownerBalances.partnerA ?? 0);
      const partnerBSum = safeNonNegInt(pillar.ownerBalances.partnerB ?? 0);
      const partnerSum = partnerASum + partnerBSum;
      if (nextBalance >= partnerSum) {
        nextOwnerBalances = {
          ...pillar.ownerBalances,
          joint: nextBalance - partnerSum,
        };
      } else {
        // Se o novo saldo total ficou menor que a soma atribuída aos membros, reajusta em escala proporcional.
        const nextA = partnerSum > 0 ? safeNonNegInt((partnerASum * nextBalance) / partnerSum) : 0;
        const nextB = Math.max(0, nextBalance - nextA);
        nextOwnerBalances = {
          joint: 0,
          ...(partnerASum > 0 ? { partnerA: nextA } : {}),
          ...(partnerBSum > 0 ? { partnerB: nextB } : {}),
        };
      }
    }

    const updated: FireAssetPillar = {
      ...pillar,
      currentBalanceCents: nextBalance,
      costBasisCents: nextCostBasis,
      ownerBalances: nextOwnerBalances,
      updatedAt: occurredAtIso,
    };
    if (nextUnitPrice !== undefined) {
      updated.lastUnitPriceCents = nextUnitPrice;
    } else {
      delete updated.lastUnitPriceCents;
    }
    return updated;
  });

  const nextSettings: FireHorizonSettings = { ...state.settings };
  if (input.markCheckInDone) {
    const cadence =
      nextSettings.checkInCadenceMonths !== undefined &&
      nextSettings.checkInCadenceMonths >= 1 &&
      nextSettings.checkInCadenceMonths <= 24
        ? nextSettings.checkInCadenceMonths
        : 12;
    nextSettings.lastCheckInAtIso = occurredAtIso;
    nextSettings.nextCheckInAtIso = addMonthsIso(occurredAtIso, cadence);
  }

  let nextSnapshots = state.annualSnapshots;
  if (input.recordAnnualSnapshot) {
    const inferredYear =
      input.snapshotYear ??
      (Number.isInteger(Number(occurredAtIso.slice(0, 4)))
        ? Number(occurredAtIso.slice(0, 4))
        : 2026);
    nextSnapshots = upsertAnnualSnapshot(
      state.annualSnapshots,
      nextPillars,
      state.settings.inflationBps,
      inferredYear,
      occurredAtIso,
    );
  }

  return {
    ...state,
    settings: nextSettings,
    pillars: nextPillars,
    annualSnapshots: nextSnapshots,
    updatedAt: occurredAtIso,
  };
}
