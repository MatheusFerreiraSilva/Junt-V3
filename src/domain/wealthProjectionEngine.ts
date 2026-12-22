import type {
  BasisPoints,
  Cents,
  DomainSnapshotInput,
  LiquidityTier,
  MonthKey,
  Pot,
  PotProjectionResult,
  WealthMonthlyProjectionPoint,
  WealthPillar,
} from '../types/finance';
import {
  safeAdd,
  safeDivCents,
  safeSub,
  sanitizeNumber,
} from '../utils/currency';
import { addMonthsToMonthKey } from './occurrenceProjection';

export interface ShieldLiquidityAudit {
  totalPot1Cents: Cents;
  immediateLiquidCents: Cents;
  lockedOrDelayedCents: Cents;
  liquidityTier: LiquidityTier;
  isCompliantWithLaw14: boolean;
  effectiveLiquidShieldMonths: number;
  warningMessage?: string;
}

export interface WealthPotProjectionDetail extends PotProjectionResult {
  series: WealthMonthlyProjectionPoint[];
  estimatedTargetMonthKey: MonthKey | null;
  projected12mNominalCents: Cents;
  projected12mRealCents: Cents;
  projected60mNominalCents: Cents;
  projected60mRealCents: Cents;
}

export interface DreamGoalTimelineProjection {
  goalId: string;
  title: string;
  targetAmountCents: Cents;
  allocatedAmountCents: Cents;
  estimatedMonthsToTarget: number | null;
  estimatedTargetMonthKey: MonthKey | null;
}

export interface WealthStudioProjectionSummary {
  horizonMonths: number;
  inflationBps: BasisPoints;
  shieldAudit: ShieldLiquidityAudit;
  potProjections: Record<WealthPillar, WealthPotProjectionDetail>;
  dreamGoalProjections: DreamGoalTimelineProjection[];
  totalProjected12mNominalCents: Cents;
  totalProjected12mRealCents: Cents;
  totalProjected60mNominalCents: Cents;
  totalProjected60mRealCents: Cents;
}

/**
 * Converte taxas anuais inteiras em basis points (`100 bps = 1,00%`) para taxas mensais compostas exatas,
 * já considerando retenção de Imposto de Renda sobre o rendimento e deflação real pelo IPCA (Equação de Fisher).
 */
export function computeMonthlyRatesFromBps(
  annualNominalRateBps: BasisPoints,
  annualInflationBps: BasisPoints,
  incomeTaxRateBps: BasisPoints,
): {
  monthlyNominalRate: number;
  monthlyNetNominalRate: number;
  monthlyRealNetRate: number;
  effectiveMonthlyRealRateBps: BasisPoints;
} {
  const safeNomBps = Math.max(
    -9900,
    Math.round(sanitizeNumber(annualNominalRateBps, 0)),
  );
  const safeInfBps = Math.max(
    -9900,
    Math.round(sanitizeNumber(annualInflationBps, 0)),
  );
  const safeTaxBps = Math.min(
    10000,
    Math.max(0, Math.round(sanitizeNumber(incomeTaxRateBps, 0))),
  );

  const rNomAnnual = safeNomBps / 10000;
  const rInfAnnual = safeInfBps / 10000;
  const taxRatio = safeTaxBps / 10000;

  const monthlyNominalRate = Math.pow(1 + rNomAnnual, 1 / 12) - 1;
  const monthlyNetNominalRate = monthlyNominalRate * (1 - taxRatio);
  const monthlyInflationRate = Math.pow(1 + rInfAnnual, 1 / 12) - 1;
  const monthlyRealNetRate =
    (1 + monthlyNetNominalRate) / (1 + monthlyInflationRate) - 1;
  const effectiveMonthlyRealRateBps = Math.round(monthlyRealNetRate * 10000);

  return {
    monthlyNominalRate,
    monthlyNetNominalRate,
    monthlyRealNetRate,
    effectiveMonthlyRealRateBps,
  };
}

/**
 * Auditoria estrita da Barreira de Liquidez do Bloco 1 (Escudo Patrimonial) — Lei Inviolável #14.
 * Apenas ativos com liquidez `D0_IMMEDIATE` ou `D1_SHORT` contam como cobertura de emergência imediata.
 */
export function auditShieldLiquidityGuard(
  pots: Pot[],
  essentialMonthlyCostCents: Cents,
): ShieldLiquidityAudit {
  const pot1 = pots.find((p) => p.pillar === 'shield_p1');
  const totalPot1Cents = Math.max(
    0,
    Math.round(sanitizeNumber(pot1?.balanceCents, 0)),
  );

  const liquidityTier: LiquidityTier =
    pot1?.liquidityTier ??
    pot1?.projectionConfig?.liquidityTier ??
    'D0_IMMEDIATE';

  const isCompliantWithLaw14 =
    liquidityTier === 'D0_IMMEDIATE' || liquidityTier === 'D1_SHORT';

  const immediateLiquidCents = isCompliantWithLaw14 ? totalPot1Cents : 0;
  const lockedOrDelayedCents = isCompliantWithLaw14 ? 0 : totalPot1Cents;

  const safeEssentialCost = Math.max(
    0,
    Math.round(sanitizeNumber(essentialMonthlyCostCents, 0)),
  );
  const effectiveLiquidShieldMonths =
    safeEssentialCost > 0
      ? Number((immediateLiquidCents / safeEssentialCost).toFixed(2))
      : 0;

  const warningMessage = isCompliantWithLaw14
    ? undefined
    : 'Barreira de Liquidez (Lei #14): O Bloco 1 (Escudo Patrimonial) exige liquidez imediata D+0 ou D+1. Ativos com resgate D+30 ou carência não compõem meses blindados de emergência.';

  return {
    totalPot1Cents,
    immediateLiquidCents,
    lockedOrDelayedCents,
    liquidityTier,
    isCompliantWithLaw14,
    effectiveLiquidShieldMonths,
    warningMessage,
  };
}

export interface ProjectSinglePotWealthParams {
  pot: Pot;
  targetAmountCents: Cents | null;
  startMonthKey: MonthKey;
  defaultInflationBps: BasisPoints;
  horizonMonths?: number;
  overrideMonthlyContributionCents?: Cents;
  overrideNominalRateBps?: BasisPoints;
}

/**
 * Simula capitalização composta mensal em centavos inteiros (`Cents`) e basis points (`bps`),
 * separando capital principal, saldo nominal líquido de IR e poder de compra real deflacionado pelo IPCA (Lei #13).
 */
export function projectSinglePotWealth(
  params: ProjectSinglePotWealthParams,
): WealthPotProjectionDetail {
  const {
    pot,
    targetAmountCents,
    startMonthKey,
    defaultInflationBps,
    horizonMonths: rawHorizon = 60,
    overrideMonthlyContributionCents,
    overrideNominalRateBps,
  } = params;

  const horizonMonths = Math.max(
    1,
    Math.trunc(sanitizeNumber(rawHorizon, 60)),
  );

  const liquidityTier: LiquidityTier =
    pot.liquidityTier ??
    pot.projectionConfig?.liquidityTier ??
    (pot.pillar === 'shield_p1'
      ? 'D0_IMMEDIATE'
      : pot.pillar === 'dreams_p2'
        ? 'D1_SHORT'
        : 'D30_MEDIUM');

  const isShieldEligible =
    liquidityTier === 'D0_IMMEDIATE' || liquidityTier === 'D1_SHORT';

  const defaultNomBps = pot.pillar === 'freedom_p3' ? 1200 : 1065;
  const annualNominalRateBps = Math.round(
    sanitizeNumber(
      overrideNominalRateBps ??
        pot.projectionConfig?.annualNominalRateBps ??
        defaultNomBps,
      defaultNomBps,
    ),
  );
  const annualInflationBps = Math.round(
    sanitizeNumber(
      pot.projectionConfig?.annualInflationBps ?? defaultInflationBps,
      defaultInflationBps,
    ),
  );
  const incomeTaxRateBps = Math.round(
    sanitizeNumber(pot.projectionConfig?.incomeTaxRateBps ?? 1500, 1500),
  );

  const contributionCents = Math.max(
    0,
    Math.round(
      sanitizeNumber(
        overrideMonthlyContributionCents ??
          pot.projectionConfig?.monthlyContributionCents ??
          pot.monthlyContributionGoalCents ??
          0,
        0,
      ),
    ),
  );

  const { monthlyNetNominalRate, monthlyRealNetRate } =
    computeMonthlyRatesFromBps(
      annualNominalRateBps,
      annualInflationBps,
      incomeTaxRateBps,
    );

  const safeInfAnnual = Math.max(-9900, annualInflationBps) / 10000;
  const monthlyInflationRate = Math.pow(1 + safeInfAnnual, 1 / 12) - 1;

  const safeTarget =
    targetAmountCents !== null
      ? Math.max(0, Math.round(sanitizeNumber(targetAmountCents, 0)))
      : null;

  const simMonths =
    safeTarget !== null
      ? Math.max(horizonMonths, 60, 360)
      : Math.max(horizonMonths, 60);

  let currentNominalCents = Math.max(
    0,
    Math.round(sanitizeNumber(pot.balanceCents, 0)),
  );
  let currentPrincipalCents = Math.max(
    0,
    Math.round(
      sanitizeNumber(pot.investedPrincipalCents ?? pot.balanceCents, 0),
    ),
  );

  const initialPoint: WealthMonthlyProjectionPoint = {
    monthIndex: 0,
    monthKey: startMonthKey,
    nominalBalanceCents: currentNominalCents,
    principalCents: currentPrincipalCents,
    nominalYieldCents: safeSub(currentNominalCents, currentPrincipalCents),
    realPurchasingPowerCents: currentNominalCents,
  };

  const series: WealthMonthlyProjectionPoint[] = [initialPoint];

  let projected12mNominalCents = currentNominalCents;
  let projected12mRealCents = currentNominalCents;
  let projected60mNominalCents = currentNominalCents;
  let projected60mRealCents = currentNominalCents;

  let estimatedMonthsToTarget: number | null =
    safeTarget !== null && currentNominalCents >= safeTarget ? 0 : null;
  let estimatedTargetMonthKey: MonthKey | null =
    estimatedMonthsToTarget === 0 ? startMonthKey : null;

  for (let m = 1; m <= simMonths; m += 1) {
    const nominalInterestCents = Math.round(
      currentNominalCents * monthlyNetNominalRate,
    );
    currentNominalCents = Math.max(
      0,
      safeAdd(currentNominalCents, nominalInterestCents, contributionCents),
    );
    currentPrincipalCents = safeAdd(currentPrincipalCents, contributionCents);
    const nominalYieldCents = safeSub(
      currentNominalCents,
      currentPrincipalCents,
    );
    const inflationFactor = Math.pow(1 + monthlyInflationRate, m);
    const realPurchasingPowerCents = Math.max(
      0,
      Math.round(
        inflationFactor > 0
          ? currentNominalCents / inflationFactor
          : currentNominalCents,
      ),
    );
    const monthKey = addMonthsToMonthKey(startMonthKey, m);

    if (m <= horizonMonths) {
      series.push({
        monthIndex: m,
        monthKey,
        nominalBalanceCents: currentNominalCents,
        principalCents: currentPrincipalCents,
        nominalYieldCents,
        realPurchasingPowerCents,
      });
    }

    if (m === 12) {
      projected12mNominalCents = currentNominalCents;
      projected12mRealCents = realPurchasingPowerCents;
    }
    if (m === 60) {
      projected60mNominalCents = currentNominalCents;
      projected60mRealCents = realPurchasingPowerCents;
    }

    if (
      safeTarget !== null &&
      estimatedMonthsToTarget === null &&
      currentNominalCents >= safeTarget
    ) {
      estimatedMonthsToTarget = m;
      estimatedTargetMonthKey = monthKey;
    }
  }

  const finalPoint = series[series.length - 1] ?? initialPoint;

  return {
    potId: pot.id,
    pillar: pot.pillar,
    liquidityTier,
    isShieldEligible,
    effectiveNetMonthlyRate: monthlyNetNominalRate,
    effectiveRealMonthlyRate: monthlyRealNetRate,
    horizonMonths,
    finalNominalBalanceCents: finalPoint.nominalBalanceCents,
    finalRealBalanceCents: finalPoint.realPurchasingPowerCents,
    totalPrincipalCents: finalPoint.principalCents,
    totalNominalYieldCents: finalPoint.nominalYieldCents,
    estimatedMonthsToTarget,
    estimatedTargetMonthKey,
    projected12mNominalCents,
    projected12mRealCents,
    projected60mNominalCents,
    projected60mRealCents,
    points: series,
    series,
  };
}

function buildFallbackPot(pillar: WealthPillar): Pot {
  const defaults: Record<
    WealthPillar,
    { id: string; name: string; tier: LiquidityTier; bps: BasisPoints }
  > = {
    shield_p1: {
      id: 'pot_shield',
      name: 'Escudo Patrimonial',
      tier: 'D0_IMMEDIATE',
      bps: 1065,
    },
    dreams_p2: {
      id: 'pot_dreams',
      name: 'Sonhos & Metas',
      tier: 'D1_SHORT',
      bps: 1100,
    },
    freedom_p3: {
      id: 'pot_freedom',
      name: 'Liberdade & Multiplicação',
      tier: 'D30_MEDIUM',
      bps: 1220,
    },
  };
  const cfg = defaults[pillar];
  return {
    id: cfg.id,
    pillar,
    name: cfg.name,
    balanceCents: 0,
    investedPrincipalCents: 0,
    liquidityTier: cfg.tier,
    projectionConfig: {
      potId: cfg.id,
      liquidityTier: cfg.tier,
      annualNominalRateBps: cfg.bps,
      annualInflationBps: 450,
      incomeTaxRateBps: 1500,
      monthlyContributionCents: 0,
    },
  };
}

/**
 * Consolida a projeção composta completa dos 3 Blocos de Patrimônio, auditoria de liquidez do Escudo (Lei #14)
 * e prazos estimados individuais dos Sonhos no `startMonthKey`.
 */
export function buildWealthStudioProjections(
  state: DomainSnapshotInput,
  startMonthKey: MonthKey,
  horizonMonths = 60,
  overrideFirePortfolioTotalCents?: Cents,
): WealthStudioProjectionSummary {
  const safeHorizon = Math.max(
    1,
    Math.trunc(sanitizeNumber(horizonMonths, 60)),
  );
  const { settings } = state.household;
  const inflationBps = Math.round(
    sanitizeNumber(settings.defaultAnnualInflationBps ?? 450, 450),
  );
  const essentialMonthlyCostCents = Math.max(
    0,
    Math.round(sanitizeNumber(settings.essentialMonthlyCostCents, 0)),
  );
  const shieldTargetMonths = Math.max(
    1,
    Math.trunc(sanitizeNumber(settings.shieldTargetMonths, 6)),
  );

  const shieldAudit = auditShieldLiquidityGuard(
    state.pots,
    essentialMonthlyCostCents,
  );

  const pot1 =
    state.pots.find((p) => p.pillar === 'shield_p1') ??
    buildFallbackPot('shield_p1');
  const pot2 =
    state.pots.find((p) => p.pillar === 'dreams_p2') ??
    buildFallbackPot('dreams_p2');
  const rawPot3 =
    state.pots.find((p) => p.pillar === 'freedom_p3') ??
    buildFallbackPot('freedom_p3');
  const pot3 =
    typeof overrideFirePortfolioTotalCents === 'number' &&
    Number.isFinite(overrideFirePortfolioTotalCents)
      ? {
          ...rawPot3,
          balanceCents: Math.max(0, Math.round(overrideFirePortfolioTotalCents)),
        }
      : rawPot3;

  const shieldTargetCents =
    essentialMonthlyCostCents > 0
      ? essentialMonthlyCostCents * shieldTargetMonths
      : (pot1.targetCents ?? null);

  const dreamsList = pot2.dreams ?? [];
  const totalDreamsTargetCents = dreamsList.reduce(
    (acc, d) => safeAdd(acc, Math.max(0, d.targetAmountCents)),
    0,
  );
  const dreamsTargetCents =
    totalDreamsTargetCents > 0
      ? totalDreamsTargetCents
      : (pot2.targetCents ?? null);

  const freedomTargetCents =
    essentialMonthlyCostCents > 0
      ? essentialMonthlyCostCents * 24
      : (pot3.targetCents ?? null);

  const shieldProj = projectSinglePotWealth({
    pot: pot1,
    targetAmountCents: shieldTargetCents,
    startMonthKey,
    defaultInflationBps: inflationBps,
    horizonMonths: safeHorizon,
  });

  const dreamsProj = projectSinglePotWealth({
    pot: pot2,
    targetAmountCents: dreamsTargetCents,
    startMonthKey,
    defaultInflationBps: inflationBps,
    horizonMonths: safeHorizon,
  });

  const freedomProj = projectSinglePotWealth({
    pot: pot3,
    targetAmountCents: freedomTargetCents,
    startMonthKey,
    defaultInflationBps: inflationBps,
    horizonMonths: safeHorizon,
  });

  const pot2ContribTotal = Math.max(
    0,
    Math.round(
      sanitizeNumber(
        pot2.projectionConfig?.monthlyContributionCents ??
          pot2.monthlyContributionGoalCents ??
          0,
        0,
      ),
    ),
  );
  const perDreamContrib =
    dreamsList.length > 0
      ? safeDivCents(pot2ContribTotal, dreamsList.length)
      : 0;

  const dreamGoalProjections: DreamGoalTimelineProjection[] = dreamsList.map(
    (dream) => {
      const syntheticDreamPot: Pot = {
        ...pot2,
        id: dream.id,
        name: dream.title,
        balanceCents: Math.max(0, dream.allocatedAmountCents),
        investedPrincipalCents: Math.max(0, dream.allocatedAmountCents),
      };
      const dreamProj = projectSinglePotWealth({
        pot: syntheticDreamPot,
        targetAmountCents: Math.max(0, dream.targetAmountCents),
        startMonthKey,
        defaultInflationBps: inflationBps,
        horizonMonths: safeHorizon,
        overrideMonthlyContributionCents: perDreamContrib,
      });

      return {
        goalId: dream.id,
        title: dream.title,
        targetAmountCents: Math.max(0, dream.targetAmountCents),
        allocatedAmountCents: Math.max(0, dream.allocatedAmountCents),
        estimatedMonthsToTarget: dreamProj.estimatedMonthsToTarget,
        estimatedTargetMonthKey: dreamProj.estimatedTargetMonthKey,
      };
    },
  );

  const potProjections: Record<WealthPillar, WealthPotProjectionDetail> = {
    shield_p1: shieldProj,
    dreams_p2: dreamsProj,
    freedom_p3: freedomProj,
  };

  return {
    horizonMonths: safeHorizon,
    inflationBps,
    shieldAudit,
    potProjections,
    dreamGoalProjections,
    totalProjected12mNominalCents: safeAdd(
      shieldProj.projected12mNominalCents,
      dreamsProj.projected12mNominalCents,
      freedomProj.projected12mNominalCents,
    ),
    totalProjected12mRealCents: safeAdd(
      shieldProj.projected12mRealCents,
      dreamsProj.projected12mRealCents,
      freedomProj.projected12mRealCents,
    ),
    totalProjected60mNominalCents: safeAdd(
      shieldProj.projected60mNominalCents,
      dreamsProj.projected60mNominalCents,
      freedomProj.projected60mNominalCents,
    ),
    totalProjected60mRealCents: safeAdd(
      shieldProj.projected60mRealCents,
      dreamsProj.projected60mRealCents,
      freedomProj.projected60mRealCents,
    ),
  };
}
