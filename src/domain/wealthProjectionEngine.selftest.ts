import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { Pot } from '../types/finance';
import {
  auditShieldLiquidityGuard,
  buildWealthStudioProjections,
  computeMonthlyRatesFromBps,
  projectSinglePotWealth,
} from './wealthProjectionEngine';

export function runWealthProjectionEngineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let allOk = true;

  const assert = (condition: boolean, label: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      allOk = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // 1. Conservação de Rendimento Real (Lei Inviolável #13)
  const rates = computeMonthlyRatesFromBps(1065, 450, 1500);
  assert(
    rates.monthlyNetNominalRate > 0 &&
      rates.monthlyRealNetRate > 0 &&
      rates.effectiveMonthlyRealRateBps > 0,
    'computeMonthlyRatesFromBps retorna taxas mensais compostas reais positivas quando nominal líquido > IPCA',
  );

  const testPot: Pot = {
    id: 'pot_test_real',
    pillar: 'shield_p1',
    name: 'Escudo Teste',
    balanceCents: 1000000, // R$ 10.000,00
    investedPrincipalCents: 1000000,
    liquidityTier: 'D0_IMMEDIATE',
    projectionConfig: {
      potId: 'pot_test_real',
      liquidityTier: 'D0_IMMEDIATE',
      annualNominalRateBps: 1065,
      annualInflationBps: 450,
      incomeTaxRateBps: 1500,
      monthlyContributionCents: 100000, // R$ 1.000,00/mês
    },
  };

  const proj = projectSinglePotWealth({
    pot: testPot,
    targetAmountCents: 2200000, // R$ 22.000,00
    startMonthKey: '2026-12',
    defaultInflationBps: 450,
    horizonMonths: 60,
  });

  const point12 = proj.series[12];
  const invariantHolds = proj.series.every(
    (p) =>
      Number.isInteger(p.nominalBalanceCents) &&
      Number.isInteger(p.principalCents) &&
      Number.isInteger(p.nominalYieldCents) &&
      Number.isInteger(p.realPurchasingPowerCents) &&
      p.nominalBalanceCents === p.principalCents + p.nominalYieldCents,
  );

  assert(
    invariantHolds &&
      proj.series.length === 61 &&
      Boolean(point12) &&
      proj.projected12mNominalCents > proj.projected12mRealCents &&
      proj.projected12mRealCents > point12.principalCents,
    'Lei #13: nominalBalance === principal + yield em centavos inteiros e nominal12m > real12m > principal12m',
  );

  // 2. Cálculo exato de prazo até a meta com juros compostos
  assert(
    proj.estimatedMonthsToTarget !== null &&
      proj.estimatedMonthsToTarget <= 12 &&
      proj.estimatedTargetMonthKey !== null,
    `Pote com R$ 10k + R$ 1k/mês atinge meta R$ 22k em <= 12 meses via juros compostos (obtido: ${proj.estimatedMonthsToTarget} meses)`,
  );

  // 3. Barreira de Liquidez do Escudo (Lei Inviolável #14)
  const seedMed = createSeedSnapshot('medical_shift', '2026-12-14');
  const compliantAudit = auditShieldLiquidityGuard(
    seedMed.pots,
    seedMed.household.settings.essentialMonthlyCostCents,
  );

  const lockedPots: Pot[] = seedMed.pots.map((p) =>
    p.pillar === 'shield_p1'
      ? {
          ...p,
          liquidityTier: 'LOCKED_LONG',
          projectionConfig: p.projectionConfig
            ? { ...p.projectionConfig, liquidityTier: 'LOCKED_LONG' }
            : undefined,
        }
      : p,
  );
  const blockedAudit = auditShieldLiquidityGuard(
    lockedPots,
    seedMed.household.settings.essentialMonthlyCostCents,
  );

  assert(
    compliantAudit.isCompliantWithLaw14 === true &&
      compliantAudit.immediateLiquidCents === compliantAudit.totalPot1Cents &&
      compliantAudit.effectiveLiquidShieldMonths > 0 &&
      blockedAudit.isCompliantWithLaw14 === false &&
      blockedAudit.effectiveLiquidShieldMonths === 0 &&
      blockedAudit.lockedOrDelayedCents === blockedAudit.totalPot1Cents &&
      Boolean(blockedAudit.warningMessage),
    'Lei #14: LOCKED_LONG zera meses blindados do Escudo e dispara alerta; D0_IMMEDIATE contabiliza 100%',
  );

  // 4. Estúdio consolidado multi-bloco sem NaN
  const studio = buildWealthStudioProjections(seedMed, '2026-12', 60);
  assert(
    studio.totalProjected60mNominalCents > studio.totalProjected12mNominalCents &&
      studio.totalProjected60mNominalCents > studio.totalProjected60mRealCents &&
      studio.dreamGoalProjections.length ===
        (seedMed.pots.find((p) => p.pillar === 'dreams_p2')?.dreams?.length ?? 0),
    'buildWealthStudioProjections consolida 3 blocos e prazos de sonhos em 12m/60m',
  );

  return { passed: allOk, results };
}
