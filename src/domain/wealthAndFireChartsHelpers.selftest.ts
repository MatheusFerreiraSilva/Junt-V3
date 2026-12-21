/**
 * Suíte #41 — Gráficos SVG Interativos de Patrimônio & FIRE (Etapa V2-34).
 * Valida rosca fina (soma exata 10.000 bps), modo target_ghost em saldo zero,
 * arco 360° sem colapso, filtro por titularidade, exclusão de __fire_whatif_,
 * timeline de snapshots anuais, curva dupla Real vs Nominal (Fisher) e rosca dos 3 Potes.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { selectWealthProtocolXData } from './domainSelectors';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  buildFirePortfolioDonutModel,
  buildFireSnapshotsTimelineModel,
  buildFreedomDualCurveModel,
  buildThinDonutSegments,
  buildThreePotsDonutModel,
  describeSvgArc,
} from './wealthAndFireChartsHelpers';
import { BPS_TOTAL, FIRE_WHATIF_ID_PREFIX } from '../types/fire';

export function runWealthAndFireChartsHelpersSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (label: string, cond: boolean, detail?: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
  };

  // 1. Arco 360 graus não colapsa e contém dois comandos A (semicírculos)
  const fullArc = describeSvgArc(100, 100, 74, -90, 270);
  const arcCmdCount = (fullArc.match(/\bA\b/g) ?? []).length;
  check(
    'describeSvgArc divide arco completo (>=359.9°) em dois semicírculos sem colapso',
    fullArc.length > 0 && arcCmdCount === 2 && !fullArc.includes('NaN'),
  );

  // 2. Soma exata de shareBps === 10.000 bps pelo método dos maiores restos
  const donutSample = buildThinDonutSegments([
    { id: 'a', label: 'A', valueCents: 100_000, targetBps: 3334, color: '#4B6BFB' },
    { id: 'b', label: 'B', valueCents: 100_000, targetBps: 3333, color: '#10B981' },
    { id: 'c', label: 'C', valueCents: 100_000, targetBps: 3333, color: '#D97706' },
  ]);
  const shareSum = donutSample.segments.reduce((acc, s) => acc + s.shareBps, 0);
  check(
    'buildThinDonutSegments soma exatamente 10.000 bps via maiores restos',
    donutSample.mode === 'actual' &&
      shareSum === BPS_TOTAL &&
      donutSample.segments.every((s) => s.pathData.length > 0 && !s.pathData.includes('NaN')),
  );

  // 3. Saldo zero ativa modo target_ghost sereno com pesos alvo preservados
  const defaultFire = createDefaultFirePortfolioState('2026-12-20T12:00:00.000Z');
  const zeroModel = buildFirePortfolioDonutModel(defaultFire.pillars, 'joint', 500);
  check(
    'Carteira com saldo R$ 0,00 entra em modo target_ghost sem NaN ou erro',
    zeroModel.donut.mode === 'target_ghost' &&
      !zeroModel.hasAnyBalance &&
      zeroModel.donut.segments.length === 4 &&
      zeroModel.donut.segments.every((s) => s.isGhost && s.pathData.length > 0),
  );

  // 4. Exclui estritamente registros sintéticos __fire_whatif_ e calcula drift por titularidade
  const seededPillars = defaultFire.pillars.map((p, idx) => ({
    ...p,
    currentBalanceCents: idx === 0 ? 6_000_000 : idx === 1 ? 2_000_000 : 1_000_000,
    costBasisCents: idx === 0 ? 5_000_000 : idx === 1 ? 1_800_000 : 900_000,
    ownerBalances: {
      joint: idx === 0 ? 4_000_000 : 1_000_000,
      partnerA: idx === 0 ? 2_000_000 : idx === 1 ? 1_000_000 : 0,
      partnerB: 0,
    },
  }));
  const contaminatedPillars = [
    ...seededPillars,
    {
      ...defaultFire.pillars[0],
      id: `${FIRE_WHATIF_ID_PREFIX}ghost_pillar`,
      ticker: 'FAKE11',
      currentBalanceCents: 99_900_000,
    },
  ];
  const jointModel = buildFirePortfolioDonutModel(contaminatedPillars, 'joint', 500);
  const partnerAModel = buildFirePortfolioDonutModel(contaminatedPillars, 'partnerA', 500);
  check(
    'Rosca 4 ETFs ignora __fire_whatif_ e aplica filtro de titularidade fielmente',
    jointModel.totalBalanceCents === 10_000_000 &&
      partnerAModel.totalBalanceCents === 3_000_000 &&
      jointModel.overBandCount >= 1 &&
      !jointModel.donut.segments.some((s) => s.id.startsWith(FIRE_WHATIF_ID_PREFIX)),
  );

  // 5. Snapshots anuais (estados empty, single_point, ready)
  const emptyTl = buildFireSnapshotsTimelineModel([]);
  const singleTl = buildFireSnapshotsTimelineModel([
    {
      id: 'fire_snapshot_2025',
      year: 2025,
      recordedAt: '2025-12-31T12:00:00Z',
      totalBalanceCents: 5_000_000,
      totalCostBasisCents: 4_500_000,
      inflationBpsUsed: 450,
      pillarBalances: [],
    },
  ]);
  const readyTl = buildFireSnapshotsTimelineModel([
    {
      id: `${FIRE_WHATIF_ID_PREFIX}2030`,
      year: 2030,
      recordedAt: '2030-12-31T12:00:00Z',
      totalBalanceCents: 999_999_900,
      totalCostBasisCents: 100_000_000,
      inflationBpsUsed: 450,
      pillarBalances: [],
    },
    {
      id: 'fire_snapshot_2026',
      year: 2026,
      recordedAt: '2026-12-20T12:00:00Z',
      totalBalanceCents: 8_200_000,
      totalCostBasisCents: 6_900_000,
      inflationBpsUsed: 450,
      pillarBalances: [],
    },
    {
      id: 'fire_snapshot_2024',
      year: 2024,
      recordedAt: '2024-12-31T12:00:00Z',
      totalBalanceCents: 3_000_000,
      totalCostBasisCents: 2_800_000,
      inflationBpsUsed: 450,
      pillarBalances: [],
    },
  ]);
  check(
    'Linha do tempo anual trata empty / single_point / ready, ordena por ano e ignora __fire_whatif_',
    emptyTl.state === 'empty' &&
      singleTl.state === 'single_point' &&
      readyTl.state === 'ready' &&
      readyTl.points.length === 2 &&
      readyTl.points[0].year === 2024 &&
      readyTl.points[1].year === 2026,
  );

  // 6. Curva dupla Real vs Nominal (Fisher) na Liberdade FIRE
  const dualState = {
    ...defaultFire,
    enabled: true,
    settings: {
      ...defaultFire.settings,
      monthlyTargetSpendCents: 800_000,
      monthlyPlannedContributionCents: 300_000,
      realReturnBps: 500,
      inflationBps: 450,
      coastYearsToRetirement: 20,
    },
    pillars: seededPillars,
  };
  const dual = buildFreedomDualCurveModel(dualState);
  const lastPt = dual.points[dual.points.length - 1];
  check(
    'Curva dupla Fisher projeta 25 anos com nominal >= real e linha tracejada da Meta Liberdade positiva',
    !dual.isEmpty &&
      dual.horizonYears === 25 &&
      dual.fireNumberRealCents === 240_000_000 &&
      lastPt !== undefined &&
      lastPt.nominalBalanceCents > lastPt.realBalanceCents &&
      dual.points.every(
        (p) => Number.isInteger(p.realBalanceCents) && Number.isInteger(p.nominalBalanceCents),
      ),
  );

  // 7. Rosca dos 3 Potes em Patrimônio (sem termos médicos nem valores negativos)
  const coupleSnap = createSeedSnapshot('couple_standard');
  const wealthData = selectWealthProtocolXData(coupleSnap, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const potsDonut = buildThreePotsDonutModel(wealthData.shieldStatus);
  const potsShareSum = potsDonut.segments.reduce((acc, s) => acc + s.shareBps, 0);
  check(
    'Rosca dos 3 Potes soma 10.000 bps e preserva zero termos médicos no texto',
    potsDonut.segments.length === 3 &&
      potsShareSum === BPS_TOTAL &&
      !JSON.stringify(potsDonut).toLowerCase().includes('plant'),
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
