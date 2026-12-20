import { FIRE_WHATIF_ID_PREFIX, type FirePortfolioState } from '../types/fire';
import {
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from './fireBackupSchema';
import {
  CONTRIBUTION_MODE_META,
  buildAdvancedContributionPreview,
  buildDriftRadarView,
  buildWithdrawalSimulatorView,
  formatContributionOrdersClipboardText,
  formatSignedBpsPoints,
  getPresetTargetsById,
  getRemainingBpsTo100,
  validateAndBuildPillarConfigPatch,
} from './fireExecutionViewHelpers';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';

function buildPopulatedPortfolio(baseIso: string): FirePortfolioState {
  const base = createDefaultFirePortfolioState(baseIso);
  return {
    ...base,
    isEnabled: true,
    settings: {
      ...base.settings,
      monthlyTargetSpendCents: 1_000_000, // R$ 10.000,00
      monthlyPlannedContributionCents: 500_000,
      rebalanceBandBps: 500,
      lastCheckInAtIso: baseIso,
    },
    pillars: base.pillars.map((p) => {
      if (p.ticker === 'WRLD11') {
        return {
          ...p,
          currentBalanceCents: 10_000_000, // R$ 100.000 (76,9% vs 45% alvo -> over_band)
          costBasisCents: 7_000_000,
          ownerBalances: { partnerA: 6_000_000, partnerB: 4_000_000 },
        };
      }
      if (p.ticker === 'IMAB11') {
        return {
          ...p,
          currentBalanceCents: 2_000_000, // R$ 20.000 (15,4% vs 25% alvo)
          costBasisCents: 1_800_000,
          ownerBalances: { partnerA: 1_000_000, partnerB: 1_000_000 },
        };
      }
      if (p.ticker === 'B5P211') {
        return {
          ...p,
          currentBalanceCents: 500_000, // R$ 5.000 (3,8% vs 15% alvo)
          costBasisCents: 450_000,
          ownerBalances: { partnerA: 500_000, partnerB: 0 },
        };
      }
      return {
        ...p,
        currentBalanceCents: 500_000, // DIVO11 R$ 5.000 (3,8% vs 15% alvo)
        costBasisCents: 400_000,
        ownerBalances: { partnerA: 0, partnerB: 500_000 },
      };
    }),
  };
}

export function runFireExecutionAndWithdrawalUiSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const assert = (cond: boolean, label: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}`);
  };

  const baseIso = '2026-12-20T12:00:00.000Z';
  const emptyState = { ...createDefaultFirePortfolioState(baseIso), isEnabled: true };

  // 1. Radar de desvio — estado vazio e formatação signed bps
  const emptyRadar = buildDriftRadarView(emptyState.pillars, 'joint', 500);
  assert(
    emptyRadar.overallStatus === 'empty' &&
      emptyRadar.totalBalanceCents === 0 &&
      emptyRadar.items.length === 4 &&
      formatSignedBpsPoints(0) === '0,0 p.p.' &&
      formatSignedBpsPoints(-0) === '0,0 p.p.' &&
      formatSignedBpsPoints(325) === '+3,3 p.p.' &&
      formatSignedBpsPoints(-510) === '-5,1 p.p.',
    'Radar vazio não quebra e formatSignedBpsPoints formata sem -0',
  );

  // 2. Radar equilibrado, atenção leve (>=60% banda) e acima da banda (>500 bps)
  const balancedPillars = emptyState.pillars.map((p) => ({
    ...p,
    currentBalanceCents: p.targetWeightBps * 100, // 450k, 250k, 150k, 150k -> 0 bps drift
    costBasisCents: p.targetWeightBps * 90,
  }));
  const balancedRadar = buildDriftRadarView(balancedPillars, 'joint', 500);
  assert(
    balancedRadar.overallStatus === 'balanced' &&
      balancedRadar.needsRebalanceCount === 0 &&
      balancedRadar.maxAbsDeviationBps === 0,
    'Radar marca Equilibrado quando pesos coincidem com os alvos',
  );

  const watchPillars = balancedPillars.map((p) =>
    p.ticker === 'WRLD11'
      ? { ...p, currentBalanceCents: 480_000 }
      : p.ticker === 'IMAB11'
        ? { ...p, currentBalanceCents: 220_000 }
        : p,
  );
  const watchRadar = buildDriftRadarView(watchPillars, 'joint', 500);
  assert(
    watchRadar.overallStatus === 'watch' && watchRadar.watchCount >= 2,
    'Radar detecta Atenção leve quando desvio está entre 60% e 100% da banda',
  );

  const populated = buildPopulatedPortfolio(baseIso);
  const overRadar = buildDriftRadarView(populated.pillars, 'joint', 500);
  const overWrld = overRadar.items.find((i) => i.pillar.ticker === 'WRLD11')!;
  assert(
    overRadar.overallStatus === 'over_band' &&
      overRadar.needsRebalanceCount >= 1 &&
      overWrld.deviationBps > 500 &&
      overWrld.direction === 'over' &&
      overWrld.trackPercentFromCenter > 0,
    'Radar identifica desvio > ±5 p.p. em WRLD11 e posiciona barra à direita de 0 p.p.',
  );

  const partnerARadar = buildDriftRadarView(populated.pillars, 'partnerA', 500);
  assert(
    partnerARadar.totalBalanceCents === 7_500_000,
    'Radar respeita escopo partnerA sem misturar saldos do parceiro B',
  );

  // 3. Edição de Pilares (100% exato = 10.000 bps) + Cadência Zen + Roundtrip JSON
  const targetMap98: Record<string, number> = {
    fire_pillar_wrld11: 4300,
    fire_pillar_imab11: 2500,
    fire_pillar_b5p211: 1500,
    fire_pillar_divo11: 1500,
  };
  assert(getRemainingBpsTo100(targetMap98) === 200, 'Soma 98% detecta falta de 200 bps');
  const fail98 = validateAndBuildPillarConfigPatch(
    populated.pillars,
    targetMap98,
    500,
    12,
    populated.settings,
  );
  assert(
    !fail98.ok && fail98.error.includes('Faltam 2,0 p.p.'),
    'Validação bloqueia soma 98% indicando Faltam 2,0 p.p.',
  );

  const fail102 = validateAndBuildPillarConfigPatch(
    populated.pillars,
    { ...targetMap98, fire_pillar_wrld11: 4700 },
    500,
    12,
    populated.settings,
  );
  assert(
    !fail102.ok && fail102.error.includes('Sobram 2,0 p.p.'),
    'Validação bloqueia soma 102% indicando Sobram 2,0 p.p.',
  );

  const failBand = validateAndBuildPillarConfigPatch(
    populated.pillars,
    getPresetTargetsById(populated.pillars),
    50,
    12,
    populated.settings,
  );
  assert(!failBand.ok, 'Validação rejeita banda fora de [100..2000] bps');

  const failWhatIfPillar = validateAndBuildPillarConfigPatch(
    populated.pillars.map((p, idx) =>
      idx === 0 ? { ...p, id: `${FIRE_WHATIF_ID_PREFIX}hack` } : p,
    ),
    {
      [`${FIRE_WHATIF_ID_PREFIX}hack`]: 4500,
      fire_pillar_imab11: 2500,
      fire_pillar_b5p211: 1500,
      fire_pillar_divo11: 1500,
    },
    500,
    12,
    populated.settings,
  );
  assert(!failWhatIfPillar.ok, 'Lei #26: rejeita __fire_whatif_ na edição de pilares');

  const validTargets: Record<string, number> = {
    fire_pillar_wrld11: 5000,
    fire_pillar_imab11: 2000,
    fire_pillar_b5p211: 1500,
    fire_pillar_divo11: 1500,
  };
  const validPatch = validateAndBuildPillarConfigPatch(
    populated.pillars,
    validTargets,
    400,
    6,
    populated.settings,
  );
  assert(
    validPatch.ok &&
      validPatch.settingsPatch.rebalanceBandBps === 400 &&
      validPatch.settingsPatch.checkInCadenceMonths === 6 &&
      typeof validPatch.settingsPatch.nextCheckInAtIso === 'string' &&
      validPatch.nextPillars[0].driftBandBps === 400,
    'Aceita soma 100% (50/20/15/15), banda ±4 p.p. e cadência Zen 6 meses',
  );

  if (validPatch.ok) {
    const editedState: FirePortfolioState = {
      ...populated,
      pillars: validPatch.nextPillars,
      settings: { ...populated.settings, ...validPatch.settingsPatch },
    };
    const json = exportFirePortfolioToJson(editedState);
    const reparsed = validateAndParseFirePortfolioJson(json);
    assert(
      reparsed.ok &&
        reparsed.state.pillars[0].targetWeightBps === 5000 &&
        reparsed.state.pillars[0].driftBandBps === 400 &&
        reparsed.state.settings.rebalanceBandBps === 400 &&
        reparsed.state.settings.checkInCadenceMonths === 6,
      'Backup JSON preserva targetWeightBps, driftBandBps e checkInCadenceMonths',
    );
  }

  // 4. Aporte avançado (Hamilton / Zero-IR / Menos ordens) + Copiar 4 ordens
  const planZeroIr = buildAdvancedContributionPreview(populated, {
    totalAmountCents: 500_000,
    mode: 'zero_ir_deficit',
    ownerScope: 'joint',
  });
  const wrldZeroIr = planZeroIr.lines.find((l) => l.ticker === 'WRLD11')!;
  assert(
    planZeroIr.invariantOk &&
      planZeroIr.requiresSell === false &&
      wrldZeroIr.executedAmountCents === 0 &&
      planZeroIr.totalExecutedCents === 500_000 &&
      planZeroIr.driftAfter.maxAbsDriftBps < planZeroIr.driftBefore.maxAbsDriftBps,
    'Zero-IR poupa WRLD11 super-alocado, não vende nada e reduz desvio máximo',
  );

  const planMinOrders = buildAdvancedContributionPreview(populated, {
    totalAmountCents: 500_000,
    mode: 'zero_ir_min_orders',
    ownerScope: 'joint',
  });
  assert(
    planMinOrders.invariantOk &&
      planMinOrders.orderCount <= 2 &&
      planMinOrders.totalExecutedCents === 500_000,
    'Menos ordens concentra aporte em no máximo 2 ordens somando 100% do valor',
  );

  const clipboardText = formatContributionOrdersClipboardText(planZeroIr, {
    modeLabel: CONTRIBUTION_MODE_META.zero_ir_deficit.label,
    ownerLabel: 'Casal',
    dateIso: '2026-12-20',
  });
  assert(
    clipboardText.includes('Juntô') &&
      clipboardText.includes('WRLD11') &&
      clipboardText.includes('CVM') &&
      !clipboardText.includes(FIRE_WHATIF_ID_PREFIX),
    'Texto "Copiar 4 ordens" sai limpo em pt-BR sem prefixos internos',
  );

  // 5. Simulador de Saques (Mercado normal vs Escudo Amarelo + DARF 6015 vs IRRF + zero mutação)
  const snapshotBeforeJson = JSON.stringify(populated.pillars);
  const simEmpty = buildWithdrawalSimulatorView(emptyState, {
    amountCents: 500_000,
    marketRegime: 'normal',
    ownerScope: 'joint',
  });
  assert(
    simEmpty.isEmptyPortfolio && simEmpty.plan.totalNetCents === 0,
    'Simulador de saques lida com carteira zerada sem erro',
  );

  const simNormal = buildWithdrawalSimulatorView(populated, {
    amountCents: 1_000_000, // R$ 10.000,00 líquidos
    marketRegime: 'normal',
    ownerScope: 'joint',
  });
  assert(
    !simNormal.isEmptyPortfolio &&
      simNormal.plan.totalGrossCents - simNormal.plan.totalEstimatedTaxCents ===
        simNormal.plan.totalNetCents &&
      simNormal.plan.darfBreakdown.shouldIssueDarf &&
      simNormal.plan.darfBreakdown.darfPayableNowCents >= 1000 &&
      simNormal.darfStatusLabel.includes('Emitir DARF 6015'),
    'Saque normal preserva gross - imposto === líquido e detecta emissão de DARF 6015',
  );

  const simSmallRv = buildWithdrawalSimulatorView(populated, {
    amountCents: 10_000, // R$ 100,00 líquidos -> lucro R$ ~30, DARF ~ R$ 4,50 (< R$ 10)
    marketRegime: 'normal',
    ownerScope: 'joint',
  });
  assert(
    !simSmallRv.plan.darfBreakdown.shouldIssueDarf &&
      simSmallRv.plan.darfBreakdown.nextPendingDarfCents > 0 &&
      simSmallRv.darfStatusLabel.includes('DARF acumulado') &&
      simSmallRv.isDedoDuroWaived,
    'DARF 6015 < R$ 10,00 acumula sem emissão imediata e dedo-duro < R$ 1,00 é dispensado',
  );

  const simShield = buildWithdrawalSimulatorView(populated, {
    amountCents: 300_000, // R$ 3.000,00 cobertos dentro do B5P211 (R$ 5.000)
    marketRegime: 'shield_yellow_b5p211',
    ownerScope: 'joint',
  });
  const shieldB5Line = simShield.rows.find((r) => r.ticker === 'B5P211')!;
  const shieldWrldLine = simShield.rows.find((r) => r.ticker === 'WRLD11')!;
  assert(
    shieldB5Line.sellGrossCents > 0 &&
      shieldWrldLine.sellGrossCents === 0 &&
      simShield.darfStatusLabel === 'IR retido direto na corretora' &&
      simShield.yellowShieldAutonomy.netLiquidationCents > 0,
    'Escudo Amarelo saca primeiro de B5P211 (retido na fonte), poupa RV e calcula autonomia',
  );

  assert(
    JSON.stringify(populated.pillars) === snapshotBeforeJson,
    'Simulador de saques não muta os pilares reais da carteira',
  );

  // 6. Zero jargão específico de profissão nos textos gerados
  const copyBlob = JSON.stringify({
    emptyRadarSummary: emptyRadar.summaryLabel,
    overRadarHint: overRadar.summaryHint,
    clipboardText,
    darfNormal: simNormal.darfStatusLabel,
    darfShield: simShield.darfStatusHint,
    modes: CONTRIBUTION_MODE_META,
  });
  assert(
    !/médic|plantão|plantões|crm|fator r|rbt12|residência/i.test(copyBlob),
    'Helpers da Etapa V2-30 são 100% agnósticos a profissão',
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
