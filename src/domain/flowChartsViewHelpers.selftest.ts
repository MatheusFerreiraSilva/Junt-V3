/**
 * Suíte #40 — Primitivas SVG Puras & Gráficos Interativos de Fluxo (Etapa V2-33).
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  buildAreaPath,
  buildCashflowChartSeries,
  buildCategoryBudgetBarsData,
  buildElasticityBalanceSummary,
  buildNiceTicks,
  buildSmoothLinePath,
  computeLinearScale,
  formatCompactBrlAxis,
} from './flowChartsViewHelpers';

export function runFlowChartsViewHelpersSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  // 1. Escala linear com casos degenerados (vazio, zero constante, valores negativos)
  const emptyScale = computeLinearScale([]);
  const zeroScale = computeLinearScale([0, 0, 0]);
  const valleyScale = computeLinearScale([-45000, 120000, 30000]);

  check(
    'computeLinearScale protege arrays vazios e constantes sem NaN/Infinity',
    Number.isFinite(emptyScale.span) &&
      emptyScale.span >= 1 &&
      Number.isFinite(zeroScale.toPixel(0, 100, 10)),
  );
  check(
    'computeLinearScale preserva zeroRatio entre 0 e 1 quando série cruza zero',
    valleyScale.zeroRatio > 0 && valleyScale.zeroRatio < 1,
  );

  // 2. Nice ticks <= 3 e zero -R$ 0
  const ticks = buildNiceTicks(-45000, 120000, 3);
  check(
    'buildNiceTicks respeita limite <= 3 e inclui marca zero em séries com vale',
    ticks.length <= 3 && ticks.includes(0),
  );
  check(
    'formatCompactBrlAxis evita "-R$ 0" para -0',
    formatCompactBrlAxis(-0) === 'R$ 0' &&
      formatCompactBrlAxis(1250000) === 'R$ 12,5k',
  );

  // 3. Curva suave e área fechada
  const line = buildSmoothLinePath([
    { x: 0, y: 100 },
    { x: 50, y: 40 },
    { x: 100, y: 80 },
  ]);
  const area = buildAreaPath(
    [
      { x: 0, y: 100 },
      { x: 50, y: 40 },
      { x: 100, y: 80 },
    ],
    120,
  );
  check(
    'buildSmoothLinePath e buildAreaPath geram comandos SVG válidos (M/C/Z)',
    line.startsWith('M ') &&
      line.includes(' C ') &&
      area.endsWith(' Z') &&
      !line.includes('NaN'),
  );

  // 4. Integração real com seeds oficiais (medical_shift, couple_standard, clean_slate)
  const medSnap = selectFullAppSnapshot(createSeedSnapshot('medical_shift'), {
    targetMonth: '2026-12',
    referenceDate: '2026-12-19',
    viewScope: 'couple',
  });
  const coupleSnap = selectFullAppSnapshot(createSeedSnapshot('couple_standard'), {
    targetMonth: '2026-12',
    referenceDate: '2026-12-19',
    viewScope: 'couple',
  });
  const cleanSnap = selectFullAppSnapshot(createSeedSnapshot('clean_slate'), {
    targetMonth: '2026-12',
    referenceDate: '2026-12-19',
    viewScope: 'couple',
  });

  const cashSeries = buildCashflowChartSeries(medSnap.flowHub.calendarCashflow);
  check(
    'buildCashflowChartSeries preserva exatamente os saldos do motor de calendário sem recálculo',
    !cashSeries.isEmpty &&
      cashSeries.points.length === medSnap.flowHub.calendarCashflow.days.length &&
      cashSeries.closingProjectedBalanceCents ===
        medSnap.flowHub.calendarCashflow.closingProjectedBalanceCents,
  );

  const budgetBars = buildCategoryBudgetBarsData(
    coupleSnap.cockpit.budgetsReport.statuses,
  );
  const hasBannedCopy = budgetBars.items.some((item) =>
    /(estourado|inadimplente|violação|punição)/i.test(
      `${item.statusLabel} ${item.detailText}`,
    ),
  );
  check(
    'buildCategoryBudgetBarsData ordena por uso sem termos punitivos nem recálculo',
    !budgetBars.isEmpty &&
      !hasBannedCopy &&
      budgetBars.items.every((it, idx, arr) =>
        idx === 0 ? true : arr[idx - 1].usagePercent >= it.usagePercent,
      ),
  );

  const elasticityBars = buildElasticityBalanceSummary(coupleSnap.rolloverSummary);
  check(
    'buildElasticityBalanceSummary produz 3 blocos 60/30/10 coerentes e sem NaN',
    !elasticityBars.isEmpty &&
      elasticityBars.items.length === 3 &&
      elasticityBars.items.every((it) => Number.isFinite(it.actualCents)),
  );

  const cleanBudgetBars = buildCategoryBudgetBarsData(
    cleanSnap.cockpit.budgetsReport.statuses,
  );
  const cleanElasticityBars = buildElasticityBalanceSummary(cleanSnap.rolloverSummary);
  check(
    'Conta Limpa (clean_slate) degrada com estado vazio calmo e zero quebras',
    cleanBudgetBars.isEmpty && cleanElasticityBars.isEmpty,
  );

  return { passed, results };
}
