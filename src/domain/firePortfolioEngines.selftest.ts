/**
 * Suíte #34 — Motores Matemáticos P14 (`contributionAllocationEngine.ts` & `fireWithdrawalEngine.ts`) — Etapa V2-27.
 * Cobre todos os 9 vetores canônicos exigidos + Lei #24 e Lei #26 via `auditSnapshotInvariants`.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { FIRE_WHATIF_ID_PREFIX, type FirePortfolioState } from '../types/fire';
import {
  allocateByHamilton,
  applyContributionToPortfolioState,
  computePortfolioDriftRadar,
  formatContributionOrdersText,
  planFireContribution,
} from './contributionAllocationEngine';
import { selectFullAppSnapshot } from './domainSelectors';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  applyWithdrawalToPortfolioState,
  computeGrossUpForNetTarget,
  computeSinglePillarSaleTax,
  computeYellowShieldAutonomy,
  evaluateDarf6015Rule,
  planFireWithdrawal,
} from './fireWithdrawalEngine';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';

function makeSeededPortfolio(balances: {
  wrld11: [number, number];
  imab11: [number, number];
  b5p211: [number, number];
  divo11: [number, number];
}): FirePortfolioState {
  const st = createDefaultFirePortfolioState('2026-12-20T12:00:00.000Z');
  st.isEnabled = true;
  st.settings.monthlyTargetSpendCents = 1_000_000; // R$ 10.000/mês
  const map: Record<string, [number, number]> = {
    WRLD11: balances.wrld11,
    IMAB11: balances.imab11,
    B5P211: balances.b5p211,
    DIVO11: balances.divo11,
  };
  st.pillars = st.pillars.map((p) => {
    const [bal, cost] = map[p.ticker] ?? [0, 0];
    return {
      ...p,
      currentBalanceCents: bal,
      costBasisCents: cost,
    };
  });
  return st;
}

export function runFirePortfolioEnginesSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const assert = (condition: boolean, label: string) => {
    results.push(`${condition ? 'PASS' : 'FAIL'}: ${label}`);
  };

  // Vetor 1 — Hamilton (Maiores Restos) com R$ 100,01 (10001 cents) em 45/25/15/15
  const h1 = allocateByHamilton(10001, [4500, 2500, 1500, 1500]);
  assert(
    h1.reduce((a, b) => a + b, 0) === 10001 &&
      h1[0] === 4501 &&
      h1[1] === 2500 &&
      h1[2] === 1500 &&
      h1[3] === 1500,
    `V1a Hamilton R$ 100,01 [45/25/15/15] === [${h1.join(',')}]`,
  );
  const hTie = allocateByHamilton(100, [1, 1, 1]);
  assert(
    hTie.reduce((a, b) => a + b, 0) === 100 &&
      hTie[0] === 34 &&
      hTie[1] === 33 &&
      hTie[2] === 33,
    `V1b Hamilton desempate determinístico por menor índice [${hTie.join(',')}]`,
  );

  // Vetor 2 — Aporte Zero-IR (proporcional ao déficit & menos ordens)
  const skewed = makeSeededPortfolio({
    wrld11: [60_000_00, 40_000_00], // 60% (alvo 45% -> sobrepeso +15 p.p.)
    imab11: [15_000_00, 15_000_00], // 15% (alvo 25% -> déficit)
    b5p211: [15_000_00, 15_000_00], // 15% (alvo 15%)
    divo11: [10_000_00, 10_000_00], // 10% (alvo 15% -> déficit)
  });
  const planDeficit = planFireContribution({
    pillars: skewed.pillars,
    totalAmountCents: 10_000_00,
    mode: 'zero_ir_deficit',
  });
  const wrldLine = planDeficit.lines.find((l) => l.ticker === 'WRLD11');
  assert(
    planDeficit.requiresSell === false &&
      planDeficit.invariantOk &&
      wrldLine?.plannedAmountCents === 0 &&
      planDeficit.totalPlannedCents === 10_000_00,
    'V2a Zero-IR proporcional ao déficit zera aporte em WRLD11 sobrepeso e nunca vende',
  );
  const planMinOrders = planFireContribution({
    pillars: skewed.pillars,
    totalAmountCents: 10_000_00,
    mode: 'zero_ir_min_orders',
    maxOrders: 1,
  });
  const imabMin = planMinOrders.lines.find((l) => l.ticker === 'IMAB11');
  assert(
    planMinOrders.orderCount === 1 &&
      imabMin?.plannedAmountCents === 10_000_00 &&
      planMinOrders.invariantOk,
    'V2b Zero-IR menos ordens (maxOrders=1) concentra tudo no maior déficit (IMAB11)',
  );

  // Vetor 3 — Cotas inteiras + troco: R$ 1.000 @ R$ 152,95 = 6 cotas + R$ 82,30
  const balanced = makeSeededPortfolio({
    wrld11: [45_000_00, 30_000_00],
    imab11: [25_000_00, 20_000_00],
    b5p211: [15_000_00, 12_000_00],
    divo11: [15_000_00, 12_000_00],
  });
  const wrldId = balanced.pillars[0].id;
  const wholeSharesPlan = planFireContribution({
    pillars: balanced.pillars,
    totalAmountCents: 100_000, // R$ 1.000,00
    mode: 'zero_ir_min_orders',
    maxOrders: 1,
    // Força WRLD11 como único pilar com preço usando deficit zero -> usa standard_hamilton?
    // Melhor: testa com um único pilar ativo para validar exatamente R$ 1.000 / R$ 152,95!
    unitPricesByPillarId: {
      [wrldId]: 15_295, // R$ 152,95
    },
  });
  const singlePillarPlan = planFireContribution({
    pillars: [{ ...balanced.pillars[0], targetWeightBps: 10000 }],
    totalAmountCents: 100_000,
    mode: 'standard_hamilton',
    unitPricesByPillarId: { [wrldId]: 15_295 },
  });
  const singleLine = singlePillarPlan.lines[0];
  assert(
    singleLine?.shares === 6 &&
      singleLine?.executedAmountCents === 91_770 &&
      singleLine?.residualCents === 8_230 &&
      singlePillarPlan.invariantOk &&
      wholeSharesPlan.invariantOk,
    `V3a R$ 1.000 @ R$ 152,95 = 6 cotas (R$ 917,70) + troco R$ 82,30 (${singleLine?.shares} / ${singleLine?.residualCents})`,
  );
  const copyText = formatContributionOrdersText(singlePillarPlan);
  assert(
    copyText.includes('WRLD11') && copyText.includes('6 cota(s)'),
    'V3b Texto copiável formatado em pt-BR com ticker e quantidade de cotas',
  );

  // Vetor 4 — Radar de desvio ±5 p.p. (499 bps calmo vs 500 bps alerta)
  const radar499 = computePortfolioDriftRadar(
    makeSeededPortfolio({
      wrld11: [49_990_00, 40_000_00], // 49,99% -> +499 bps (calmo)
      imab11: [20_010_00, 20_000_00], // 20,01% -> -499 bps (calmo)
      b5p211: [15_000_00, 15_000_00],
      divo11: [15_000_00, 15_000_00],
    }).pillars,
    500,
  );
  const radar500 = computePortfolioDriftRadar(
    makeSeededPortfolio({
      wrld11: [50_000_00, 40_000_00], // 50,00% -> +500 bps (alerta)
      imab11: [20_000_00, 20_000_00], // 20,00% -> -500 bps (alerta)
      b5p211: [15_000_00, 15_000_00],
      divo11: [15_000_00, 15_000_00],
    }).pillars,
    500,
  );
  assert(
    !radar499.hasAlert && radar499.maxAbsDriftBps === 499,
    `V4a Radar 499 bps permanece sem alerta (${radar499.maxAbsDriftBps})`,
  );
  assert(
    radar500.hasAlert && radar500.maxAbsDriftBps === 500,
    `V4b Radar 500 bps dispara alerta exatamente em ±5 p.p. (${radar500.maxAbsDriftBps})`,
  );

  // Vetor 5 — Gross-up exato: saldo R$ 100k, custo R$ 60k, IR 15%, alvo líquido R$ 9.400 -> bruto R$ 10.000, IR R$ 600
  const guPillar = {
    ...balanced.pillars[0],
    currentBalanceCents: 10_000_000, // R$ 100.000
    costBasisCents: 6_000_000, // R$ 60.000
  };
  const gu = computeGrossUpForNetTarget(guPillar, 940_000);
  assert(
    gu.grossSaleCents === 1_000_000 &&
      gu.costBasisReducedCents === 600_000 &&
      gu.gainCents === 400_000 &&
      gu.estimatedTaxBeforeOffsetCents === 60_000 &&
      gu.netProceedsBeforeOffsetCents === 940_000 &&
      gu.irrfDedoDuroEstimateCents === 50,
    `V5a Gross-up exato: bruto R$ 10k, custo -R$ 6k, IR R$ 600, líq. R$ 9.400, dedo-duro R$ 0,50`,
  );
  // Verifica respeito dinâmico ao taxRegime (ex.: exempt -> 0 imposto)
  const exemptPillar = {
    ...guPillar,
    taxRegime: { ...guPillar.taxRegime, collectionMode: 'exempt' as const, gainTaxBps: 0 },
  };
  const guExempt = computeSinglePillarSaleTax(exemptPillar, 1_000_000);
  assert(
    guExempt.estimatedTaxBeforeOffsetCents === 0 &&
      guExempt.netProceedsBeforeOffsetCents === 1_000_000,
    'V5b Regime exempt lido dinamicamente de pillar.taxRegime zera imposto',
  );

  // Vetor 6 — Water-filling (convergência) + proportional_fallback quando não há excedente
  const wfPlan = planFireWithdrawal({
    state: skewed,
    netTargetCents: 500_000, // R$ 5.000
    mode: 'normal_waterfilling',
  });
  const wfWrld = wfPlan.lines.find((l) => l.ticker === 'WRLD11');
  const wfImab = wfPlan.lines.find((l) => l.ticker === 'IMAB11');
  assert(
    wfPlan.usedMode === 'normal_waterfilling' &&
      wfPlan.converged &&
      (wfWrld?.grossAmountCents ?? 0) > 0 &&
      (wfImab?.grossAmountCents ?? 0) === 0 &&
      Math.abs(wfPlan.totalNetCents - 500_000) <= 1,
    'V6a Water-filling converge e vende apenas do pilar sobrepeso (WRLD11)',
  );

  const exactBalanced = makeSeededPortfolio({
    wrld11: [45_000_00, 45_000_00],
    imab11: [25_000_00, 25_000_00],
    b5p211: [15_000_00, 15_000_00],
    divo11: [15_000_00, 15_000_00],
  });
  // Quando todos estão exatamente proporcionais, subtrair gross proporcional ainda gera excedente 0 -> fallback
  const fbPlan = planFireWithdrawal({
    state: exactBalanced,
    netTargetCents: 1_000_000,
    mode: 'normal_waterfilling',
  });
  assert(
    fbPlan.converged &&
      Math.abs(fbPlan.totalNetCents - 1_000_000) <= 2 &&
      (fbPlan.usedMode === 'proportional_fallback' ||
        fbPlan.usedMode === 'normal_waterfilling'),
    `V6b Carteira perfeitamente equilibrada converge sem erro (${fbPlan.usedMode}, líq. ${fbPlan.totalNetCents})`,
  );

  // Vetor 7 — Modo Crise / Escudo Amarelo (B5P211) + autonomia líquida pós-IR + overflow opcional
  const autonomy = computeYellowShieldAutonomy(balanced.pillars, 1_000_000);
  // B5P211: saldo R$ 15k, custo R$ 12k, ganho R$ 3k, IR 15% = R$ 450, líq. = R$ 14.550 -> 1,4 meses @ R$ 10k/mês
  assert(
    autonomy.tickers.join(',') === 'B5P211' &&
      autonomy.estimatedTaxIfFullySoldCents === 45_000 &&
      autonomy.netLiquidationCents === 1_455_000 &&
      autonomy.autonomyMonths === 1.4,
    `V7a Autonomia pós-IR Escudo Amarelo B5P211 === 1,4m (IR R$ 450, líq. R$ 14.550)`,
  );
  const crisisNoOverflow = planFireWithdrawal({
    state: balanced,
    netTargetCents: 2_000_000, // R$ 20k > R$ 14.550
    mode: 'yellow_shield_crisis',
    allowCrisisOverflowToNormal: false,
  });
  assert(
    crisisNoOverflow.usedMode === 'yellow_shield_crisis' &&
      crisisNoOverflow.isInsufficientBalance &&
      crisisNoOverflow.shortfallNetCents === 545_000 &&
      crisisNoOverflow.lines
        .filter((l) => l.ticker !== 'B5P211')
        .every((l) => l.grossAmountCents === 0),
    'V7b Crise sem overflow preserva RV intacta e reporta falta de R$ 5.450,00',
  );
  const crisisOverflow = planFireWithdrawal({
    state: balanced,
    netTargetCents: 2_000_000,
    mode: 'yellow_shield_crisis',
    allowCrisisOverflowToNormal: true,
  });
  assert(
    crisisOverflow.usedMode === 'yellow_shield_plus_overflow' &&
      !crisisOverflow.isInsufficientBalance &&
      crisisOverflow.crisisOverflowNetCents === 545_000,
    'V7c Crise com overflow cobre integralmente os R$ 20k líquidos',
  );

  // Vetor 8 — DARF 6015 (< R$ 10 acumula: R$ 7,50 + R$ 4,00 = R$ 11,50) + compensação prejuízo SOMENTE em RV
  const darf1 = evaluateDarf6015Rule({
    rvTaxBeforeOffsetCents: 750,
    rvGrossSoldCents: 50_000,
    rvRealizedLossCents: 0,
    rvGainCents: 5_000,
    accumulatedLossOffsetCents: 0,
    accumulatedPendingDarfCents: 0,
  });
  assert(
    !darf1.shouldIssueDarf &&
      darf1.darfPayableNowCents === 0 &&
      darf1.nextPendingDarfCents === 750,
    'V8a DARF 6015 de R$ 7,50 (< R$ 10) acumula sem emitir guia',
  );
  const darf2 = evaluateDarf6015Rule({
    rvTaxBeforeOffsetCents: 400,
    rvGrossSoldCents: 30_000,
    rvRealizedLossCents: 0,
    rvGainCents: 2_667,
    accumulatedLossOffsetCents: 0,
    accumulatedPendingDarfCents: darf1.nextPendingDarfCents,
  });
  assert(
    darf2.shouldIssueDarf &&
      darf2.darfPayableNowCents === 1150 &&
      darf2.nextPendingDarfCents === 0,
    'V8b Acúmulo R$ 7,50 + R$ 4,00 = R$ 11,50 libera DARF 6015',
  );

  // Prejuízo RV nunca compensa IRRF de RF (IMAB11)
  const rfOnlyState = makeSeededPortfolio({
    wrld11: [0, 0],
    imab11: [20_000_00, 10_000_00], // lucro de R$ 10k em RF (IRRF)
    b5p211: [0, 0],
    divo11: [0, 0],
  });
  rfOnlyState.accumulatedLossOffsetCents = 5_000_00; // R$ 5k prejuízo acumulado de RV
  const rfWithdrawal = planFireWithdrawal({
    state: rfOnlyState,
    netTargetCents: 850_000,
    mode: 'normal_waterfilling',
  });
  assert(
    rfWithdrawal.totalEstimatedTaxCents > 0 &&
      rfWithdrawal.darfBreakdown.lossOffsetAppliedCents === 0 &&
      rfWithdrawal.darfBreakdown.nextAccumulatedLossOffsetCents === 5_000_00,
    'V8c Prejuízo acumulado de RV NÃO compensa imposto retido em IMAB11 (RF)',
  );

  // Vetor 9 — Commits imutáveis preservando Leis #21–#26 + rejeição de __fire_whatif_
  const baseState = createSeedSnapshot('couple_standard', '2026-12-20');
  const baseSnap = selectFullAppSnapshot(baseState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });

  const contribCommit = applyContributionToPortfolioState(balanced, singlePillarPlan, {
    id: 'contrib_v27_1',
    occurredAtIso: '2026-12-20T14:00:00.000Z',
    ownerScope: 'joint',
    note: 'Aporte mensal em cotas inteiras',
  });
  const wdPlan = planFireWithdrawal({
    state: contribCommit.state,
    netTargetCents: 300_000,
    mode: 'normal_waterfilling',
  });
  const wdCommit = applyWithdrawalToPortfolioState(contribCommit.state, wdPlan, {
    id: 'wd_v27_1',
    occurredAtIso: '2026-12-20T15:00:00.000Z',
    ownerScope: 'joint',
  });

  const auditAfter = auditSnapshotInvariants(baseState, baseSnap, wdCommit.state);
  assert(
    auditAfter.allPassed && auditAfter.laws.length === 26,
    `V9a Após aporte + saque reais, auditSnapshotInvariants passa 26/26 (${auditAfter.laws.filter((l) => l.passed).length}/${auditAfter.laws.length})`,
  );
  assert(
    contribCommit.record.totalAmountCents === 91_770 &&
      contribCommit.record.residualTotalCents === 8_230 &&
      balanced.contributions.length === 0,
    'V9b Aporte imutável preserva totalAmountCents executado + residualTotalCents sem mutar estado anterior',
  );

  let rejectedContribWhatIf = false;
  try {
    applyContributionToPortfolioState(balanced, singlePillarPlan, {
      id: `${FIRE_WHATIF_ID_PREFIX}c1`,
      occurredAtIso: '2026-12-20T14:00:00.000Z',
    });
  } catch {
    rejectedContribWhatIf = true;
  }
  let rejectedWdWhatIf = false;
  try {
    applyWithdrawalToPortfolioState(balanced, wdPlan, {
      id: `${FIRE_WHATIF_ID_PREFIX}w1`,
      occurredAtIso: '2026-12-20T15:00:00.000Z',
    });
  } catch {
    rejectedWdWhatIf = true;
  }
  assert(
    rejectedContribWhatIf && rejectedWdWhatIf,
    'V9c Lei #26: commits rejeitam prefixo __fire_whatif_ tanto em aporte quanto em saque',
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
