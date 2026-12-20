/**
 * Suíte #33 — Motor Matemático P13 (`fireIndependenceEngine.ts`) — Etapa V2-26.
 * Cobre todos os 8 vetores canônicos exigidos + bordas (`t=0`, `A=0`, `P0>=N`, `r<=0`, `E=0`).
 */

import {
  MAX_FIRE_MONTHS,
  annualBpsToMonthlyRate,
  buildFireIndependenceSummary,
  computeAllFireTiers,
  computeCoastFireTarget,
  computeFireNumberCents,
  computeNominalAnnualRateBps,
  computeRealMarginDeltaBps,
  computeUnlockedMonthlyIncomeCents,
  convertRealToNominalCents,
  simulateExtraIncomePlus,
  simulateLargeOneOffWithdrawal,
  simulateTimeToFire,
} from './fireIndependenceEngine';
import type { FireHorizonSettings } from '../types/fire';

export interface SelfTestOutput {
  passed: boolean;
  results: string[];
}

export function runFireIndependenceEngineSelfTests(): SelfTestOutput {
  const results: string[] = [];

  const assert = (condition: boolean, label: string) => {
    results.push(`${condition ? 'PASS' : 'FAIL'}: ${label}`);
  };

  // Vetor 1 — Número FIRE: SWR 4,0% vs 3,5% sobre R$ 20.000/mês
  const n40 = computeFireNumberCents(2_000_000, 400);
  const n35 = computeFireNumberCents(2_000_000, 350);
  assert(n40 === 600_000_000, `V1a SWR 4,0% R$ 20k/mês === R$ 6.000.000 (${n40})`);
  assert(
    Math.abs(n35 - 685_714_286) <= 1,
    `V1b SWR 3,5% R$ 20k/mês ≈ R$ 6.857.142,86 (${n35})`,
  );
  assert(
    computeUnlockedMonthlyIncomeCents(600_000_000, 400) === 2_000_000,
    'V1c Renda desbloqueada de R$ 6M @ 4% === R$ 20.000/mês',
  );
  assert(
    computeRealMarginDeltaBps(500, 400) === 100 &&
      computeRealMarginDeltaBps(500, 350) === 150,
    'V1d Margem Δ: 5%-4% = +100 bps e 5%-3,5% = +150 bps',
  );

  // Vetor 2 — Capitalização composta geométrica (12 meses @ 5% a.a. sem aporte)
  const rMonth = annualBpsToMonthlyRate(500);
  const compoundedFactor = Math.pow(1 + rMonth, 12);
  assert(
    Math.abs(compoundedFactor - 1.05) < 1e-12,
    `V2a (1 + r_m)^12 === 1,05 (${compoundedFactor.toFixed(12)})`,
  );
  const sim12m = simulateTimeToFire({
    initialBalanceCents: 10_000_000, // R$ 100.000
    targetFireNumberCents: 99_000_000,
    baseMonthlyContributionCents: 0,
    expectedRealReturnBps: 500,
    expectedInflationBps: 450,
    maxMonths: 12,
  });
  assert(
    Math.abs(sim12m.finalRealBalanceCents - 10_500_000) <= 1,
    `V2b R$ 100k após 12m @ 5% real === R$ 105.000 (${sim12m.finalRealBalanceCents})`,
  );

  // Vetor 3 — Equação de Fisher (5% real + 4,5% inflação = 9,725% ≈ 973 bps)
  const fisherBps = computeNominalAnnualRateBps(500, 450);
  assert(
    fisherBps === 973,
    `V3a Fisher 5% real + 4,5% inf === 973 bps (${fisherBps})`,
  );
  const nom12m = convertRealToNominalCents(10_500_000, 450, 12);
  assert(
    Math.abs(nom12m - 10_972_500) <= 1,
    `V3b R$ 105k real -> R$ 109.725 nominal em 12m (${nom12m})`,
  );

  // Vetor 4 — Coast FIRE ("Piloto automático"): R$ 6M / 5% / 20 anos ≈ R$ 2.261.336,90
  const coast = computeCoastFireTarget({
    fireNumberCents: 600_000_000,
    yearsToRetirement: 20,
    expectedRealReturnBps: 500,
    currentBalanceCents: 100_000_000,
  });
  assert(
    Math.abs(coast.coastNumberCents - 226_133_690) <= 5,
    `V4a Coast FIRE R$ 6M/5%/20a ≈ R$ 2.261.336,90 (${coast.coastNumberCents})`,
  );
  assert(!coast.isCoastReached, 'V4b Coast FIRE não atingido com R$ 1M');
  assert(
    coast.yearsUntilFireIfStopped !== null && coast.yearsUntilFireIfStopped > 30,
    `V4c Tempo até FIRE sem aportes (${coast.yearsUntilFireIfStopped}a) > 30 anos`,
  );

  // Vetor 5 — Simulação com 3 degraus de carreira + teto de 1.200 meses
  const flatSim = simulateTimeToFire({
    initialBalanceCents: 10_000_000,
    targetFireNumberCents: 300_000_000,
    baseMonthlyContributionCents: 200_000,
    expectedRealReturnBps: 500,
    expectedInflationBps: 450,
  });
  const steppedSim = simulateTimeToFire({
    initialBalanceCents: 10_000_000,
    targetFireNumberCents: 300_000_000,
    baseMonthlyContributionCents: 200_000,
    contributionSteps: [
      { fromMonth: 13, monthlyContributionCents: 400_000 },
      { fromMonth: 37, monthlyContributionCents: 700_000 },
      { fromMonth: 61, monthlyContributionCents: 1_000_000 },
      { fromMonth: 72, monthlyContributionCents: 99_900_000 }, // 4º degrau ignorado (teto 3)
    ],
    expectedRealReturnBps: 500,
    expectedInflationBps: 450,
  });
  assert(
    steppedSim.status === 'reached' &&
      flatSim.monthsToTarget !== null &&
      steppedSim.monthsToTarget !== null &&
      steppedSim.monthsToTarget < flatSim.monthsToTarget,
    `V5a 3 degraus antecipam meta (${steppedSim.monthsToTarget}m vs ${flatSim.monthsToTarget}m)`,
  );
  // Verifica que o 4º degrau foi ignorado (resultado idêntico com 3 degraus apenas)
  const threeStepsOnly = simulateTimeToFire({
    initialBalanceCents: 10_000_000,
    targetFireNumberCents: 300_000_000,
    baseMonthlyContributionCents: 200_000,
    contributionSteps: [
      { fromMonth: 13, monthlyContributionCents: 400_000 },
      { fromMonth: 37, monthlyContributionCents: 700_000 },
      { fromMonth: 61, monthlyContributionCents: 1_000_000 },
    ],
    expectedRealReturnBps: 500,
    expectedInflationBps: 450,
  });
  assert(
    steppedSim.monthsToTarget === threeStepsOnly.monthsToTarget &&
      steppedSim.totalContributedCents === threeStepsOnly.totalContributedCents,
    'V5b 4º degrau ignorado respeitando teto de 3 degraus',
  );
  const cappedSim = simulateTimeToFire({
    initialBalanceCents: 100_000,
    targetFireNumberCents: 900_000_000,
    baseMonthlyContributionCents: 0,
    expectedRealReturnBps: 100,
    expectedInflationBps: 400,
    maxMonths: 5000,
  });
  assert(
    cappedSim.status === 'unreachable_within_horizon' &&
      cappedSim.monthsToTarget === null &&
      cappedSim.yearlySeries[cappedSim.yearlySeries.length - 1]?.month === MAX_FIRE_MONTHS,
    'V5c Teto rígido de 1.200 meses respeitado mesmo com maxMonths=5000',
  );

  // Vetor 6 — Grande saque único: R$ 2M de R$ 10M (-20%)
  const oneOff = simulateLargeOneOffWithdrawal({
    balanceCents: 1_000_000_000, // R$ 10M
    withdrawalAmountCents: 200_000_000, // R$ 2M
    swrBps: 400,
    expectedRealReturnBps: 500,
    monthlyContributionAfterCents: 0,
  });
  assert(
    oneOff.postBalanceCents === 800_000_000 && oneOff.balanceDropBps === 2000,
    `V6a R$ 10M - R$ 2M = R$ 8M (-2000 bps)`,
  );
  assert(
    oneOff.monthlyIncomeLostCents === 666_666 ||
      Math.abs(oneOff.monthlyIncomeLostCents - 666_667) <= 1,
    `V6b Perda de renda mensal @ 4% ≈ R$ 6.666,67 (${oneOff.monthlyIncomeLostCents})`,
  );
  assert(
    oneOff.monthsToRecoverBalance !== null && oneOff.monthsToRecoverBalance > 40,
    `V6c Recuperação sem aporte > 40m (${oneOff.monthsToRecoverBalance}m)`,
  );
  const clampedWithdraw = simulateLargeOneOffWithdrawal({
    balanceCents: 50_000_000,
    withdrawalAmountCents: 99_000_000,
    swrBps: 400,
    expectedRealReturnBps: 500,
  });
  assert(
    clampedWithdraw.clampedToZero && clampedWithdraw.postBalanceCents === 0,
    'V6d Saque maior que patrimônio limita saldo em zero sem valor negativo',
  );

  // Vetor 7 — "Folga Extra": R$ 20k/mês equivale a R$ 6M @ 4%
  const extra = simulateExtraIncomePlus({
    baseSimulationInput: {
      initialBalanceCents: 50_000_000,
      targetFireNumberCents: 600_000_000,
      baseMonthlyContributionCents: 500_000,
      expectedRealReturnBps: 500,
      expectedInflationBps: 450,
    },
    monthlyExtraCents: 2_000_000,
    swrBps: 400,
  });
  assert(
    extra.capitalEquivalentForExtraCents === 600_000_000,
    `V7a Folga Extra R$ 20k/mês === R$ 6.000.000 eq. (${extra.capitalEquivalentForExtraCents})`,
  );
  assert(
    extra.monthsSaved !== null && extra.monthsSaved > 0,
    `V7b Folga Extra antecipa horizonte em ${extra.monthsSaved} meses`,
  );

  // Vetor 8 — Bordas e orquestrador (`t=0`, `A=0`, `P0>=N`, `r<=0`, `E=0`) + 5 marcos
  const zeroTarget = simulateTimeToFire({
    initialBalanceCents: 1_000_000,
    targetFireNumberCents: 0,
    baseMonthlyContributionCents: 100_000,
    expectedRealReturnBps: 500,
    expectedInflationBps: 450,
  });
  assert(zeroTarget.status === 'no_target' && zeroTarget.monthsToTarget === null, 'V8a E=0 => no_target');

  const already = simulateTimeToFire({
    initialBalanceCents: 600_000_000,
    targetFireNumberCents: 600_000_000,
    baseMonthlyContributionCents: 0,
    expectedRealReturnBps: 500,
    expectedInflationBps: 450,
  });
  assert(already.status === 'already_reached' && already.monthsToTarget === 0, 'V8b P0>=N => already_reached (0m)');

  const negRate = simulateTimeToFire({
    initialBalanceCents: 10_000_000,
    targetFireNumberCents: 20_000_000,
    baseMonthlyContributionCents: 0,
    expectedRealReturnBps: -200,
    expectedInflationBps: 450,
    maxMonths: 24,
  });
  assert(
    negRate.status === 'unreachable_within_horizon' &&
      negRate.finalRealBalanceCents < 10_000_000 &&
      Number.isInteger(negRate.finalRealBalanceCents) &&
      !Object.is(negRate.finalRealBalanceCents, -0),
    'V8c r<=0 e A=0 reduz saldo real sem NaN/-0',
  );

  const settings: FireHorizonSettings = {
    monthlyTargetSpendCents: 2_000_000,
    essentialMonthlySpendCents: 1_400_000,
    comfortMonthlySpendCents: 2_800_000,
    extraBufferCents: 50_000_000,
    swrBps: 400,
    realReturnBps: 500,
    inflationBps: 450,
    rebalanceBandBps: 500,
    currentAgeYears: 32,
    targetAgeYears: 52,
  };
  const tiers = computeAllFireTiers(settings, 120_000_000);
  assert(
    tiers.essential.fireNumberCents === 420_000_000 &&
      tiers.target.fireNumberCents === 600_000_000 &&
      tiers.comfort.fireNumberCents === 840_000_000,
    'V8d 3 degraus de padrão de vida calculados com precisão',
  );

  const summary = buildFireIndependenceSummary({
    settings,
    currentBalanceCents: 120_000_000,
    baseMonthlyContributionCents: 1_500_000,
  });
  assert(
    summary.milestones.length === 5 &&
      summary.milestones.map((m) => m.id).join(',') ===
        'one_million,coast_fire,essential,target,comfort',
    'V8e Escada canônica com exatamente 5 marcos na ordem oficial',
  );
  assert(
    summary.milestones[0]?.isReached === true &&
      summary.milestones[0]?.etaMonths === 0,
    'V8f Marco 1º Milhão já marcado como atingido para saldo R$ 1,2M',
  );
  assert(
    summary.extraBufferAdjustedTargetCents === 650_000_000,
    'V8g Folga extra patrimonial somada ao alvo (R$ 6M + R$ 500k = R$ 6,5M)',
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
