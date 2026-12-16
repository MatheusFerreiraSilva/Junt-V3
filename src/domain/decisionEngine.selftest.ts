import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput } from '../types/finance';
import {
  computeRecommendedInstallmentBounds,
  DECISION_QUICK_CATALOG,
  findDecisionCatalogItemById,
  searchDecisionCatalog,
} from './decisionCatalogData';
import {
  commitStampedAllowanceDecision,
  computeActiveAllowanceCommitmentsForMonth,
  createWishQuarantineItem,
  evaluateAllowanceBurnGauge,
  simulateDecisionPurchase,
} from './decisionEngine';

export function runDecisionEngineSelfTests(): {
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

  // ============================================================================
  // 1. CATÁLOGO RÁPIDO (20 ITENS EM 5 GRUPOS) & BUSCA
  // ============================================================================
  const uniqueGroups = new Set(DECISION_QUICK_CATALOG.map((item) => item.group));
  const tvItem = findDecisionCatalogItemById('cat_tv');
  const dinnerItem = findDecisionCatalogItemById('cat_dinner');
  const travelItem = findDecisionCatalogItemById('cat_travel');
  const searchCafe = searchDecisionCatalog('café');

  assert(
    DECISION_QUICK_CATALOG.length === 20 &&
      uniqueGroups.size === 5 &&
      Boolean(tvItem) &&
      tvItem!.estimatedLifespanDays === 1825 &&
      Boolean(dinnerItem) &&
      dinnerItem!.forceSinglePayment === true &&
      Boolean(travelItem) &&
      travelItem!.requiresEventDate === true &&
      searchCafe.some((i) => i.id === 'cat_delivery'),
    'DECISÃO Catálogo: exatamente 20 itens pré-calibrados em 5 grupos distintos com busca sem acento',
  );

  // ============================================================================
  // 2. CASAMENTO VIDA ÚTIL × PRAZO (CONSUMO IMEDIATO & DATA DO EVENTO)
  // ============================================================================
  const seed = createSeedSnapshot('couple_standard', '2026-12-16');
  const cleanState: DomainSnapshotInput = {
    ...seed,
    allowanceCommitments: [],
  };

  const dinnerBounds = computeRecommendedInstallmentBounds(
    dinnerItem!,
    '2026-12-16',
  );
  const dinnerSim = simulateDecisionPurchase({
    title: 'Jantar Especial',
    amountCents: 45_000, // R$ 450
    desiredInstallments: 3,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_dinner',
    monthlyAllowanceBudgetCents: 250_000,
    state: cleanState,
    referenceDate: '2026-12-16',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    dinnerBounds.min === 1 &&
      dinnerBounds.max === 1 &&
      dinnerSim.hasDurationMismatch &&
      Boolean(dinnerSim.durationWarningMessage),
    'DECISÃO Vida Útil: Consumo imediato (jantar) trava max = 1x e alerta descasamento em 3x',
  );

  const travelBounds = computeRecommendedInstallmentBounds(
    travelItem!,
    '2026-12-16',
    '2027-04-15',
  );
  const travelSim = simulateDecisionPurchase({
    title: 'Passagens Páscoa 2027',
    amountCents: 400_000,
    desiredInstallments: 10,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_travel',
    eventDate: '2027-04-15',
    monthlyAllowanceBudgetCents: 250_000,
    state: cleanState,
    referenceDate: '2026-12-16',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    travelBounds.max === 4 &&
      travelSim.recommendedBounds.max === 4 &&
      travelSim.hasDurationMismatch &&
      travelSim.durationWarningMessage!.includes('4x'),
    'DECISÃO Evento: Viagem em 2027-04-15 a partir de 2026-12-16 limita teto a 4x e avisa se pedir 10x',
  );

  // ============================================================================
  // 3. TV R$ 6.000 EM 10x vs. MESADA DO CASAL R$ 2.500 (ARENA 3 CAMINHOS)
  // ============================================================================
  const tvSim = simulateDecisionPurchase({
    title: 'TV OLED Sala 55"',
    amountCents: 600_000, // R$ 6.000,00
    desiredInstallments: 10,
    cashDiscountPercent: 5,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_tv',
    monthlyAllowanceBudgetCents: 250_000, // R$ 2.500,00/mês
    state: cleanState,
    referenceDate: '2026-12-16',
    targetMonth: '2026-12',
    scope: 'couple',
  });

  assert(
    tvSim.costPerDayCents === 329 &&
      !tvSim.hasDurationMismatch &&
      tvSim.burnGauge.monthlyAllowanceBudgetCents === 250_000 &&
      tvSim.burnGauge.additionalMonthlyInstallmentCents === 60_000 &&
      tvSim.burnGauge.burnPercent === 24 &&
      tvSim.burnGauge.zone === 'green' &&
      tvSim.arena.buyToday.monthlySliceCents === 60_000 &&
      tvSim.arena.buyToday.vplAnalysis.minimumCashDiscountPercentToBeatInstallments > 0 &&
      tvSim.arena.caixinhaTurbo.monthsToAccumulate > 0 &&
      tvSim.arena.caixinhaTurbo.discountSavedCents === 30_000 &&
      tvSim.arena.hybrid.hybridInstallments <= 6,
    'DECISÃO Arena 3 Caminhos: TV R$ 6.000 em 10x = R$ 3,29/dia, 24% da mesada (green), calcula break-even PIX e Caixinha Turbo',
  );

  // ============================================================================
  // 4. LEI INVIOLÁVEL #19 — CUSTEIO CARIMBADO NA MESADA & ESTOURO DE TERMÔMETRO
  // ============================================================================
  const nonStampedGeneral = commitStampedAllowanceDecision({
    householdId: cleanState.household.id,
    title: 'Compra Orçamento Geral',
    amountCents: 120_000,
    installments: 6,
    fundingSource: 'general_budget',
    purchaseDate: '2026-12-05',
  });
  const nonStampedSingle = commitStampedAllowanceDecision({
    householdId: cleanState.household.id,
    title: 'Jantar à Vista',
    amountCents: 30_000,
    installments: 1,
    fundingSource: 'couple_allowance_pool',
    purchaseDate: '2026-12-05',
  });

  const tvCommit = commitStampedAllowanceDecision({
    householdId: cleanState.household.id,
    title: 'TV OLED Sala 55"',
    amountCents: 600_000,
    installments: 10,
    fundingSource: 'couple_allowance_pool',
    purchaseDate: '2026-12-05',
    closingDay: 10,
  });

  assert(
    nonStampedGeneral.commitment === null &&
      nonStampedSingle.commitment === null &&
      tvCommit.commitment !== null &&
      tvCommit.commitment!.monthlyInstallmentCents === 60_000 &&
      tvCommit.commitment!.startMonthKey === '2026-12' &&
      tvCommit.commitment!.endMonthKey === '2027-09',
    'Lei #19: Custeio carimbado gera AllowanceCommitment apenas para parcelamento > 1x fora de general_budget (janela 10 meses)',
  );

  const activeDec = computeActiveAllowanceCommitmentsForMonth(
    [tvCommit.commitment!],
    '2026-12',
    'couple_allowance_pool',
  );
  const activeOctAfter = computeActiveAllowanceCommitmentsForMonth(
    [tvCommit.commitment!],
    '2027-10',
    'couple_allowance_pool',
  );

  const coralGauge = evaluateAllowanceBurnGauge({
    state: {
      ...cleanState,
      allowanceCommitments: [tvCommit.commitment!],
    },
    targetMonth: '2027-03',
    fundingSource: 'couple_allowance_pool',
    additionalMonthlyInstallmentCents: 80_000, // 60k + 80k = 140k / 250k = 56% -> coral
    monthlyAllowanceBudgetCents: 250_000,
  });

  assert(
    activeDec.totalMonthlyCents === 60_000 &&
      activeOctAfter.totalMonthlyCents === 0 &&
      coralGauge.totalCommittedCents === 140_000 &&
      coralGauge.burnPercent === 56 &&
      coralGauge.zone === 'coral',
    'Lei #19: Compromisso abate meses [2026-12..2027-09], zera em 2027-10 e dispara zona coral (> 50%)',
  );

  // ============================================================================
  // 5. QUARENTENA ANTI-IMPULSO DE 48 HORAS
  // ============================================================================
  const wish = createWishQuarantineItem({
    householdId: cleanState.household.id,
    title: 'Fone Noise Cancelling',
    amountCents: 180_000,
    fundingSource: 'partner_a_allowance',
    desiredInstallments: 6,
    catalogItemId: 'cat_wearable',
    createdAtISO: '2026-12-16T10:00:00.000Z',
  });

  assert(
    wish.status === 'cooling_off' &&
      wish.createdAt === '2026-12-16T10:00:00.000Z' &&
      wish.unlockAtISO === '2026-12-18T10:00:00.000Z',
    'DECISÃO Quarentena 48h: cria WishQuarantineItem com unlockAtISO exatamente +48 horas',
  );

  return {
    passed: allOk,
    results,
  };
}
