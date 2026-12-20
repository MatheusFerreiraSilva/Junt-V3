import { createSeedSnapshot } from '../data/seedHouseholdData';
import { applyContributionToPortfolioState } from './contributionAllocationEngine';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from './fireBackupSchema';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  addMonthsIso,
  applyManualBalanceUpdate,
  buildSimpleContributionPreview,
  computeCheckInZenStatus,
  computeOwnerFilteredPillarView,
} from './firePortfolioViewHelpers';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';

export function runFirePortfolioUiHelpersSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const assert = (cond: boolean, label: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}`);
  };

  const baseIso = '2026-12-20T12:00:00.000Z';
  const baseState = { ...createDefaultFirePortfolioState(baseIso), isEnabled: true };

  // 1. Clean slate: zero NaN, zero Infinity, zero -0, gainLossBps null
  const cleanView = computeOwnerFilteredPillarView(baseState.pillars, 'joint');
  assert(
    cleanView.totalBalanceCents === 0 &&
      cleanView.totalCostBasisCents === 0 &&
      cleanView.totalGainLossCents === 0 &&
      !Object.is(cleanView.totalGainLossCents, -0) &&
      cleanView.totalGainLossBps === null &&
      cleanView.hasAnyBalance === false,
    'clean_slate exibe zeros seguros sem NaN, -0 ou divisão por zero',
  );

  // 2. Contador Zen de check-in: 4 estados
  const unscheduled = computeCheckInZenStatus(baseState.settings, baseIso);
  assert(unscheduled.state === 'unscheduled', 'Check-in Zen inicia em unscheduled');

  const calm = computeCheckInZenStatus(
    { ...baseState.settings, checkInCadenceMonths: 12, nextCheckInAtIso: addMonthsIso(baseIso, 6) },
    baseIso,
  );
  assert(calm.state === 'calm' && (calm.monthsRemaining ?? 0) >= 5, 'Check-in Zen calm a 6 meses');

  const dueSoon = computeCheckInZenStatus(
    { ...baseState.settings, nextCheckInAtIso: '2027-01-05T12:00:00.000Z' },
    baseIso,
  );
  assert(dueSoon.state === 'due_soon' && (dueSoon.daysRemaining ?? 0) <= 30, 'Check-in Zen due_soon <= 30 dias');

  const dueNow = computeCheckInZenStatus(
    { ...baseState.settings, nextCheckInAtIso: '2026-12-19T12:00:00.000Z' },
    baseIso,
  );
  assert(dueNow.state === 'due_now' && dueNow.daysRemaining === 0, 'Check-in Zen due_now quando vencido');

  // 3. Preview Hamilton simples (R$ 100,01 = 10001 centavos) fecha exatamente
  const hPlan = buildSimpleContributionPreview(baseState, {
    totalAmountCents: 10001,
    ownerScope: 'partnerA',
  });
  assert(
    hPlan.invariantOk &&
      hPlan.mode === 'standard_hamilton' &&
      hPlan.totalPlannedCents === 10001 &&
      hPlan.totalExecutedCents === 10001 &&
      hPlan.totalResidualCents === 0,
    'Hamilton R$ 100,01 soma exatamente 10001 centavos sem perder centavo',
  );

  // 4. Preview com preço de cota calcula cotas inteiras + troco e aplica ownerBalances
  const wrld = baseState.pillars.find((p) => p.ticker === 'WRLD11')!;
  const sharePlan = buildSimpleContributionPreview(baseState, {
    totalAmountCents: 100000, // R$ 1.000,00
    ownerScope: 'partnerA',
    unitPricesByPillarId: { [wrld.id]: 14930 }, // R$ 149,30
  });
  const wrldLine = sharePlan.lines.find((l) => l.ticker === 'WRLD11')!;
  assert(
    sharePlan.invariantOk &&
      wrldLine.shares === 3 &&
      wrldLine.executedAmountCents === 44790 &&
      wrldLine.residualCents === 210 &&
      sharePlan.totalExecutedCents + sharePlan.totalResidualCents === 100000,
    'Cotas inteiras WRLD11 (450,00 / 149,30 = 3 cotas + R$ 2,10 troco)',
  );

  const afterContrib = applyContributionToPortfolioState(baseState, sharePlan, {
    id: 'fire_contrib_suite35_a',
    occurredAtIso: baseIso,
    ownerScope: 'partnerA',
    note: 'Aporte teste suíte 35',
  }).state;

  const partnerAView = computeOwnerFilteredPillarView(afterContrib.pillars, 'partnerA');
  const partnerBView = computeOwnerFilteredPillarView(afterContrib.pillars, 'partnerB');
  const jointView = computeOwnerFilteredPillarView(afterContrib.pillars, 'joint');
  assert(
    partnerAView.totalBalanceCents === sharePlan.totalExecutedCents &&
      partnerBView.totalBalanceCents === 0 &&
      jointView.totalBalanceCents === sharePlan.totalExecutedCents,
    'Filtro de titularidade separa corretamente joint, partnerA e partnerB',
  );

  // 5. Atualização manual de saldos + Snapshot Anual idempotente + Check-in cadence
  const updated1 = applyManualBalanceUpdate(afterContrib, {
    updates: [
      {
        pillarId: wrld.id,
        currentBalanceCents: 500000,
        costBasisCents: 420000,
        lastUnitPriceCents: 15250,
      },
    ],
    occurredAtIso: baseIso,
    recordAnnualSnapshot: true,
    snapshotYear: 2026,
    markCheckInDone: true,
  });
  const updated2 = applyManualBalanceUpdate(updated1, {
    updates: [
      {
        pillarId: wrld.id,
        currentBalanceCents: 510000,
        costBasisCents: 420000,
        lastUnitPriceCents: 15400,
      },
    ],
    occurredAtIso: '2026-12-22T12:00:00.000Z',
    recordAnnualSnapshot: true,
    snapshotYear: 2026,
    markCheckInDone: true,
  });
  assert(
    updated2.annualSnapshots.length === 1 &&
      updated2.annualSnapshots[0].year === 2026 &&
      updated2.annualSnapshots[0].pillarBalances.find((pb) => pb.ticker === 'WRLD11')
        ?.balanceCents === 510000 &&
      typeof updated2.settings.nextCheckInAtIso === 'string' &&
      updated2.settings.nextCheckInAtIso.startsWith('2027-12-22'),
    'Snapshot anual é idempotente por ano e marca próximo check-in em +12 meses',
  );

  // 6. Bloqueio de prefixo reservado __fire_whatif_ (Lei #26)
  let blockedWhatIf = false;
  try {
    applyManualBalanceUpdate(updated2, {
      updates: [{ pillarId: '__fire_whatif_fake', currentBalanceCents: 100 }],
      occurredAtIso: baseIso,
    });
  } catch {
    blockedWhatIf = true;
  }
  assert(blockedWhatIf, 'Lei #26: applyManualBalanceUpdate rejeita __fire_whatif_');

  // 7. Auditoria #1 — Roundtrip JSON preserva 100% dos campos V2-27 + V2-28 + V2-29
  const enrichedState = {
    ...updated2,
    settings: {
      ...updated2.settings,
      essentialMonthlySpendCents: 600000,
      comfortMonthlySpendCents: 1050000,
      monthlyTargetSpendCents: 800000,
      monthlyPlannedContributionCents: 250000,
      showCockpitFreedomPill: true,
      coastYearsToRetirement: 18,
      modeView: 'nominal' as const,
      checkInCadenceMonths: 6,
    },
    accumulatedLossOffsetCents: 12345,
    accumulatedPendingDarfCents: 450,
    withdrawals: [
      {
        id: 'fire_wd_suite35',
        date: '2026-12-20',
        totalGrossCents: 10000,
        totalEstimatedTaxCents: 150,
        totalNetCents: 9850,
        darfGeneratedCents: 150,
        darfPayableNowCents: 0,
        ownerScope: 'joint' as const,
        lines: [
          {
            pillarId: wrld.id,
            ticker: 'WRLD11',
            grossAmountCents: 10000,
            costBasisReducedCents: 9000,
            gainCents: 1000,
            lossCents: 0,
            estimatedTaxCents: 150,
            netAmountCents: 9850,
            collectionMode: 'darf_6015' as const,
          },
        ],
        createdAt: baseIso,
      },
    ],
  };

  const json = exportFirePortfolioToJson(enrichedState);
  const parsed = validateAndParseFirePortfolioJson(json);
  assert(parsed.ok, 'Backup JSON enriquecido valida com sucesso');
  if (parsed.ok) {
    const pWrld = parsed.state.pillars.find((p) => p.ticker === 'WRLD11')!;
    const pLine = parsed.state.contributions[0].lines.find((l) => l.ticker === 'WRLD11')!;
    const pWd = parsed.state.withdrawals[0];
    assert(
      pWrld.ownerBalances?.partnerA === 44790 &&
        pWrld.lastUnitPriceCents === 15400 &&
        pLine.shares === 3 &&
        pLine.unitPriceCents === 14930 &&
        pLine.residualCents === 210 &&
        parsed.state.contributions[0].residualTotalCents === 210 &&
        parsed.state.contributions[0].ownerScope === 'partnerA' &&
        pWd.darfGeneratedCents === 150 &&
        pWd.darfPayableNowCents === 0 &&
        pWd.ownerScope === 'joint' &&
        pWd.lines[0].costBasisReducedCents === 9000 &&
        pWd.lines[0].gainCents === 1000 &&
        pWd.lines[0].lossCents === 0 &&
        parsed.state.settings.essentialMonthlySpendCents === 600000 &&
        parsed.state.settings.comfortMonthlySpendCents === 1050000 &&
        parsed.state.settings.monthlyPlannedContributionCents === 250000 &&
        parsed.state.settings.showCockpitFreedomPill === true &&
        parsed.state.settings.coastYearsToRetirement === 18 &&
        parsed.state.settings.modeView === 'nominal' &&
        parsed.state.settings.checkInCadenceMonths === 6 &&
        parsed.state.settings.nextCheckInAtIso === updated2.settings.nextCheckInAtIso &&
        parsed.state.accumulatedLossOffsetCents === 12345 &&
        parsed.state.accumulatedPendingDarfCents === 450,
      'Auditoria #1: Roundtrip JSON preserva 100% dos campos opcionais V2-27/28/29',
    );
  }

  // 8. 26/26 leis invioláveis preservadas com seed padrão + estado FIRE enriquecido
  const seedState = createSeedSnapshot('couple_standard', '2026-12-20');
  const seedSnap = selectFullAppSnapshot(seedState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const audit = auditSnapshotInvariants(seedState, seedSnap, enrichedState);
  assert(
    audit.allPassed && audit.totalLaws === 26,
    `Leis invioláveis permanecem 26/26 (obtido ${audit.passedCount}/${audit.totalLaws})`,
  );

  // 9. Zero termos médicos/profissão nos rótulos dos helpers
  const combinedCopy = JSON.stringify({
    unscheduled: unscheduled.label,
    calm: calm.label,
    dueSoon: dueSoon.label,
    dueNow: dueNow.label,
    pillars: baseState.pillars.map((p) => `${p.displayName} ${p.roleLabel}`),
  });
  assert(
    !/médic|plantão|plantões|crm|residência/i.test(combinedCopy),
    'Helpers da Carteira são 100% agnósticos de profissão',
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
