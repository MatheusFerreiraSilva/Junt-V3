import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  exportSnapshotAsJSON,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
} from '../services/storagePersistence';
import {
  DECISION_QUICK_CATALOG,
  searchDecisionCatalog,
} from './decisionCatalogData';
import {
  commitStampedAllowanceDecision,
  createWishQuarantineItem,
  evaluateAllowanceBurnGauge,
  simulateDecisionPurchase,
} from './decisionEngine';
import { selectFullAppSnapshot } from './domainSelectors';
import { getSuperTabMeta } from './microenvironmentConfig';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';
import { calculateWindfallAllocation } from './shieldEngine';
import {
  auditShieldLiquidityGuard,
  projectSinglePotWealth,
} from './wealthProjectionEngine';
import { simulateWhatIfScenario } from './whatIfSandboxEngine';

function assert(condition: boolean, message: string, results: string[]): void {
  if (condition) {
    results.push(`PASS: ${message}`);
  } else {
    results.push(`FAIL: ${message}`);
  }
}

/**
 * Suíte #25 — Etapa V2-18: Cenários Reais Integrados de Patrimônio (Pirâmide 3 Potes + Lastro),
 * Casal Puro (Rateio, Burn Gauge, Decisão + Quarentena 48h, E Se?) & Central de Ajustes/Persistência.
 */
export function runPatrimonioCasalSettingsScenariosSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];

  // ============================================================================
  // CENÁRIO 1: Pirâmide dos 3 Potes + Barreira D+0/D+1 (Lei #14) + Juros Reais (Lei #13)
  // ============================================================================
  const medBase = migrateSnapshotToV2(
    createSeedSnapshot('medical_shift', '2026-12-17'),
  );
  const lockedPot1State = {
    ...medBase,
    pots: medBase.pots.map((p) =>
      p.pillar === 'shield_p1'
        ? {
            ...p,
            liquidityTier: 'D30_MEDIUM' as const,
            projectionConfig: p.projectionConfig
              ? {
                  ...p.projectionConfig,
                  liquidityTier: 'D30_MEDIUM' as const,
                }
              : undefined,
          }
        : p,
    ),
  };

  const shieldAuditLocked = auditShieldLiquidityGuard(
    lockedPot1State.pots,
    lockedPot1State.household.settings.essentialMonthlyCostCents,
  );
  assert(
    shieldAuditLocked.isCompliantWithLaw14 === false &&
      shieldAuditLocked.immediateLiquidCents === 0 &&
      shieldAuditLocked.lockedOrDelayedCents === shieldAuditLocked.totalPot1Cents,
    'Lei #14: Pote 1 configurado em D30_MEDIUM zera immediateLiquidCents e sinaliza não-conformidade',
    results,
  );

  const pot1 = medBase.pots.find((p) => p.pillar === 'shield_p1')!;
  const realProjection = projectSinglePotWealth({
    pot: pot1,
    targetAmountCents:
      medBase.household.settings.essentialMonthlyCostCents *
      medBase.household.settings.shieldTargetMonths,
    startMonthKey: '2026-12',
    defaultInflationBps: 450,
    horizonMonths: 60,
    overrideMonthlyContributionCents: 150_000,
    overrideNominalRateBps: 1065,
  });
  assert(
    realProjection.finalRealBalanceCents > 0 &&
      realProjection.finalRealBalanceCents <
        realProjection.finalNominalBalanceCents &&
      Number.isInteger(realProjection.finalNominalBalanceCents) &&
      Number.isInteger(realProjection.finalRealBalanceCents),
    'Lei #13: projeção em centavos inteiros separa saldo nominal líquido e poder de compra real IPCA',
    results,
  );

  // ============================================================================
  // CENÁRIO 2: WindfallRouter Conservação Exata de Centavos Ímpares
  // ============================================================================
  const medSnapshot = selectFullAppSnapshot(medBase, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });
  const oddWindfallCents = 333_337; // R$ 3.333,37
  const splitPriority = calculateWindfallAllocation({
    windfallAmountCents: oddWindfallCents,
    shieldStatus: medSnapshot.wealth.shieldStatus,
    weights: [70, 20, 10],
  });
  assert(
    splitPriority.shieldAllocationCents +
      splitPriority.dreamsAllocationCents +
      splitPriority.coupleFreeAllocationCents ===
      oddWindfallCents,
    'WindfallRouter: divisão 70/20/10 sobre valor ímpar (333.337 cents) conserva 100% dos centavos sem perda',
    results,
  );

  const splitBalanced = calculateWindfallAllocation({
    windfallAmountCents: oddWindfallCents,
    shieldStatus: {
      ...medSnapshot.wealth.shieldStatus,
      isShieldFloorBreached: false,
      shouldPrioritizeShield: false,
    },
    weights: [33, 33, 34],
  });
  assert(
    splitBalanced.shieldAllocationCents +
      splitBalanced.dreamsAllocationCents +
      splitBalanced.coupleFreeAllocationCents ===
      oddWindfallCents,
    'WindfallRouter: divisão 33/33/34 sobre valor ímpar conserva 100% dos centavos',
    results,
  );

  // ============================================================================
  // CENÁRIO 3: Casal Padrão Sem Superfície Médica + Burn Gauge Lei #19 (Verde/Âmbar/Coral)
  // ============================================================================
  const coupleBase = migrateSnapshotToV2(
    createSeedSnapshot('couple_standard', '2026-12-17'),
  );
  const coupleSnapshot = selectFullAppSnapshot(coupleBase, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });

  assert(
    coupleSnapshot.visibilityFlags.showMedicalModule === false &&
      coupleSnapshot.microenvironments.operations.subModules.every(
        (m) => m.id !== 'shifts' || m.hidden === true,
      ),
    'Perfil couple_standard oculta módulo shifts/plantões em Fluxo e preserva Patrimônio puro',
    results,
  );

  const wealthMeta = getSuperTabMeta('wealth', 'couple_standard');
  assert(
    !wealthMeta.hubSubtitle.toLowerCase().includes('plant'),
    'Super-aba Patrimônio não menciona plantões fora do perfil médico',
    results,
  );

  const { commitment: allowGreen } = commitStampedAllowanceDecision({
    householdId: coupleBase.household.id,
    title: 'Fone Esportivo',
    amountCents: 60_000,
    installments: 3, // R$ 200/mês sobre budget de R$ 1.000 = 20%
    fundingSource: 'couple_allowance_pool',
    purchaseDate: '2026-12-05',
    closingDay: 10,
  });
  const stateGreen = {
    ...coupleBase,
    allowanceCommitments: allowGreen ? [allowGreen] : [],
  };
  const gaugeGreen = evaluateAllowanceBurnGauge({
    state: stateGreen,
    targetMonth: '2026-12',
    fundingSource: 'couple_allowance_pool',
    monthlyAllowanceBudgetCents: 100_000,
  });
  const gaugeAmber = evaluateAllowanceBurnGauge({
    state: stateGreen,
    targetMonth: '2026-12',
    fundingSource: 'couple_allowance_pool',
    additionalMonthlyInstallmentCents: 20_000, // total 40% -> amber
    monthlyAllowanceBudgetCents: 100_000,
  });
  const gaugeCoral = evaluateAllowanceBurnGauge({
    state: stateGreen,
    targetMonth: '2026-12',
    fundingSource: 'couple_allowance_pool',
    additionalMonthlyInstallmentCents: 40_000, // total 60% -> coral
    monthlyAllowanceBudgetCents: 100_000,
  });
  assert(
    gaugeGreen.burnPercent === 20 &&
      gaugeGreen.zone === 'green' &&
      gaugeAmber.burnPercent === 40 &&
      gaugeAmber.zone === 'amber' &&
      gaugeCoral.burnPercent === 60 &&
      gaugeCoral.zone === 'coral',
    'Lei #19 Burn Gauge classifica exatamente Zona Esmeralda (20%), Âmbar (40%) e Coral (60%)',
    results,
  );

  // ============================================================================
  // CENÁRIO 4: Catálogo 20 Itens (1x), Quarentena 48h & Sandbox Isolado (Lei #16)
  // ============================================================================
  const immediateItems = DECISION_QUICK_CATALOG.filter(
    (item) => item.group === 'immediate_consumption',
  );
  assert(
    DECISION_QUICK_CATALOG.length === 20 &&
      immediateItems.length === 4 &&
      immediateItems.every((i) => i.forceSinglePayment === true) &&
      searchDecisionCatalog('jantar').some((i) => i.id === 'cat_dinner'),
    'Catálogo Decisão possui 20 itens exatos, busca funcional e forceSinglePayment=true em consumo imediato',
    results,
  );

  const dinnerSim = simulateDecisionPurchase({
    title: 'Jantar Especial',
    amountCents: 30_000,
    desiredInstallments: 4,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_dinner',
    state: coupleBase,
    referenceDate: '2026-12-17',
    targetMonth: '2026-12',
  });
  assert(
    dinnerSim.hasDurationMismatch === true &&
      dinnerSim.recommendedBounds.max === 1 &&
      dinnerSim.costPerDayCents === 30_000,
    'Simulador Decisão sinaliza descasamento de prazo em consumo imediato (4x > 1x) e calcula Custo/Dia',
    results,
  );

  const wishItem = createWishQuarantineItem({
    householdId: coupleBase.household.id,
    title: 'Cafeteira Espresso',
    amountCents: 180_000,
    fundingSource: 'couple_allowance_pool',
    desiredInstallments: 6,
    createdAtISO: '2026-12-17T10:00:00.000Z',
  });
  const diffHours =
    (Date.parse(wishItem.unlockAtISO) - Date.parse(wishItem.createdAt)) /
    (3600 * 1000);
  assert(
    wishItem.status === 'cooling_off' && diffHours === 48,
    'Quarentena Anti-Impulso cria desejo em cooling_off com desbloqueio exato em +48h',
    results,
  );

  const beforeSafe = coupleSnapshot.cockpit.safeToSpend.safeToSpendCents;
  const beforeTxCount = coupleBase.transactions.length;
  const whatIfRes = simulateWhatIfScenario({
    state: coupleBase,
    baselineSnapshot: coupleSnapshot,
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    draft: {
      extraShiftsCount: 1,
      extraShiftNetCents: 200_000,
      newMonthlyFixedExpenseCents: 0,
    },
  });
  assert(
    whatIfRes.simulated.safeToSpendCents > beforeSafe &&
      coupleBase.transactions.length === beforeTxCount,
    'Lei #16: Sandbox "E Se?" simula impacto positivo sem mutar o razão real',
    results,
  );

  // ============================================================================
  // CENÁRIO 5: Clean Slate (Zero Division Protection) & Round-Trip Persistência V2
  // ============================================================================
  const cleanBase = migrateSnapshotToV2(
    createSeedSnapshot('clean_slate', '2026-12-17'),
  );
  const cleanSnap = selectFullAppSnapshot(cleanBase, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-17',
    viewScope: 'couple',
  });
  const cleanAudit = auditSnapshotInvariants(cleanBase, cleanSnap);
  assert(
    cleanSnap.wealth.shieldStatus.shieldedMonths === 0 &&
      Number.isFinite(cleanSnap.wealth.shieldStatus.shieldProgressPercent) &&
      cleanAudit.allPassed &&
      cleanAudit.passedCount === cleanAudit.totalLaws,
    `Cenário clean_slate protege divisão por zero e aprova ${cleanAudit.passedCount}/${cleanAudit.totalLaws} Leis Invioláveis`,
    results,
  );

  const enrichedState = {
    ...coupleBase,
    wishQuarantine: [wishItem],
    allowanceCommitments: allowGreen ? [allowGreen] : [],
    pots: coupleBase.pots.map((p) =>
      p.pillar === 'shield_p1'
        ? {
            ...p,
            name: 'Reserva D+0 Customizada',
            liquidityTier: 'D1_SHORT' as const,
          }
        : p,
    ),
  };
  const exportedJson = exportSnapshotAsJSON(enrichedState);
  const importedBack = parseImportedSnapshotJSON(exportedJson);
  const roundTripPot1 = importedBack?.pots.find(
    (p) => p.pillar === 'shield_p1',
  );
  assert(
    importedBack !== null &&
      roundTripPot1?.name === 'Reserva D+0 Customizada' &&
      roundTripPot1?.liquidityTier === 'D1_SHORT' &&
      (importedBack.wishQuarantine?.length ?? 0) === 1 &&
      (importedBack.allowanceCommitments?.length ?? 0) === 1,
    'Round-trip de persistência JSON/V2 preserva liquidityTier, nome do pote, wishQuarantine e allowanceCommitments',
    results,
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
