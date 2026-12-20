/**
 * Suíte #29 (V2-22) — Arena Decisão (3 Caminhos Lado a Lado), Ciclo Completo
 * da Pausa de 48h, Idempotência de "Deixar pra lá" (Zero Dinheiro Fantasma)
 * e Cobertura Multi-Perfil (`medical_shift`, `couple_standard`, `clean_slate`).
 */
import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  buildDecisionThreePaths,
  getWishCoolingStatus,
  resolveWishAsAvoidedPure,
} from './decisionArenaHelpers';
import { selectFullAppSnapshot } from './domainSelectors';
import { calculateSafeToSpend } from './safeToSpendEngine';
import type { WishQuarantineItem } from '../types/finance';

export function runDecisionArenaAndQuarantineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (label: string, cond: boolean, detail?: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}${detail ? ` (${detail})` : ''}`);
  };

  const referenceDate = '2026-12-19';
  const targetMonth = '2026-12';

  // 1. Consumo imediato (ex.: Jantar) → 1x obrigatório
  const medState = createSeedSnapshot('medical_shift');
  const medSnap = selectFullAppSnapshot(medState, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });

  const dinnerArena = buildDecisionThreePaths({
    title: 'Jantar especial',
    amountCents: 38000,
    desiredInstallments: 6,
    cashDiscountPercent: 5,
    savePlanMonths: 3,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_dinner',
    state: medState,
    safeToSpendCents: medSnap.cockpit.safeToSpend.safeToSpendCents,
    monthlyNetIncomeCents: medSnap.credit.monthlyNetIncomeBaseCents,
    existingInstallmentMonthlyCents:
      medSnap.credit.tripartiteSummary.oldInstallmentsCents +
      medSnap.credit.tripartiteSummary.newInstallmentsCents,
    referenceDate,
    targetMonth,
    scope: 'couple',
  });
  check(
    'Consumo imediato (Jantar) força 1x mesmo quando usuário pede 6x',
    dinnerArena.installmentCard.isForcedSinglePayment === true &&
      dinnerArena.installmentCard.installments === 1,
  );

  // 2. Bem durável (Notebook R$ 6.000 em 12x) → 3 caminhos inteiros, custo/dia > 0
  const laptopArena = buildDecisionThreePaths({
    title: 'Notebook de trabalho',
    amountCents: 600000,
    desiredInstallments: 12,
    cashDiscountPercent: 10,
    savePlanMonths: 6,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_laptop',
    state: medState,
    safeToSpendCents: medSnap.cockpit.safeToSpend.safeToSpendCents,
    monthlyNetIncomeCents: medSnap.credit.monthlyNetIncomeBaseCents,
    existingInstallmentMonthlyCents:
      medSnap.credit.tripartiteSummary.oldInstallmentsCents +
      medSnap.credit.tripartiteSummary.newInstallmentsCents,
    referenceDate,
    targetMonth,
    scope: 'couple',
  });
  check(
    'Notebook R$ 6.000 em 12x mantém centavos inteiros e custo/dia > 0',
    Number.isInteger(laptopArena.cashNow.priceCents) &&
      Number.isInteger(laptopArena.coolOrSave.monthlySaveCents) &&
      Number.isInteger(laptopArena.installmentCard.monthlySliceCents) &&
      laptopArena.simulation.costPerDayCents > 0 &&
      laptopArena.cashNow.discountSavedCents === 60000 &&
      laptopArena.installmentCard.hasLifespanMismatch === false,
  );

  // 3. Viagem / Experiência com parcelamento maior que vida útil gera aviso
  const tripArena = buildDecisionThreePaths({
    title: 'Show / Festival',
    amountCents: 120000,
    desiredInstallments: 10,
    cashDiscountPercent: 0,
    savePlanMonths: 3,
    fundingSource: 'couple_allowance_pool',
    catalogItemId: 'cat_concert',
    state: medState,
    safeToSpendCents: medSnap.cockpit.safeToSpend.safeToSpendCents,
    monthlyNetIncomeCents: medSnap.credit.monthlyNetIncomeBaseCents,
    existingInstallmentMonthlyCents: 0,
    referenceDate,
    targetMonth,
    scope: 'couple',
  });
  check(
    'Experiência curta (Show) força 1x ou sinaliza descasamento de duração',
    tripArena.installmentCard.isForcedSinglePayment ||
      tripArena.installmentCard.hasLifespanMismatch,
  );

  // 4. Ciclo completo de 48h (0h → +24h → +48h → Deixar pra lá idempotente)
  const createdISO = '2026-12-19T12:00:00.000Z';
  const unlockISO = '2026-12-21T12:00:00.000Z';
  const wish: WishQuarantineItem = {
    id: 'wish_tenis_test',
    householdId: 'h_test',
    title: 'Tênis de corrida',
    amountCents: 68000,
    fundingSource: 'partner_a_allowance',
    desiredInstallments: 3,
    createdAt: createdISO,
    unlockAtISO: unlockISO,
    status: 'cooling_off',
  };

  const at24h = getWishCoolingStatus(wish, '2026-12-20T12:00:00.000Z');
  check(
    'Em +24h o desejo está "cooling" com progresso exato de 50%',
    at24h.derivedStatus === 'cooling' && at24h.progressPercent === 50,
  );

  const at48h = getWishCoolingStatus(wish, '2026-12-21T12:00:01.000Z');
  check(
    'Em +48h o desejo vira "ready_to_decide" com 100%',
    at48h.derivedStatus === 'ready_to_decide' && at48h.progressPercent === 100,
  );

  const seenKeys = new Set<string>();
  const safeBefore = calculateSafeToSpend({
    household: medState.household,
    accounts: medState.accounts,
    transactions: medState.transactions,
    fixedBills: medState.fixedBills,
    installments: medState.installments,
    medicalShifts: medState.medicalShifts,
    targetMonth,
    referenceDate,
    scope: 'couple',
  }).safeToSpendCents;

  const firstAvoid = resolveWishAsAvoidedPure(wish, seenKeys);
  if (firstAvoid.applied) seenKeys.add(firstAvoid.idempotencyKey);
  const secondAvoid = resolveWishAsAvoidedPure(firstAvoid.nextItem, seenKeys);
  const thirdAvoidFromOriginal = resolveWishAsAvoidedPure(wish, seenKeys);

  const safeAfter = calculateSafeToSpend({
    household: medState.household,
    accounts: medState.accounts,
    transactions: medState.transactions,
    fixedBills: medState.fixedBills,
    installments: medState.installments,
    medicalShifts: medState.medicalShifts,
    targetMonth,
    referenceDate,
    scope: 'couple',
  }).safeToSpendCents;

  check(
    'Deixar pra lá é estritamente idempotente (1ª aplica 68000, 2ª e 3ª aplicam 0)',
    firstAvoid.applied === true &&
      firstAvoid.savedCents === 68000 &&
      secondAvoid.applied === false &&
      secondAvoid.savedCents === 0 &&
      thirdAvoidFromOriginal.applied === false &&
      thirdAvoidFromOriginal.savedCents === 0,
  );
  check(
    'Zero dinheiro fantasma: evitar impulso não altera safeToSpendCents',
    safeBefore === safeAfter,
  );

  // 5. Cenário clean_slate (0 cartões, renda 0, saldo <= 0) → sem NaN/-0 e vencedor calmo
  const cleanState = createSeedSnapshot('clean_slate');
  const cleanArena = buildDecisionThreePaths({
    title: 'Fone novo',
    amountCents: 49900,
    desiredInstallments: 6,
    cashDiscountPercent: 5,
    savePlanMonths: 6,
    fundingSource: 'general_budget',
    state: cleanState,
    safeToSpendCents: 0,
    monthlyNetIncomeCents: 0,
    existingInstallmentMonthlyCents: 0,
    referenceDate,
    targetMonth,
    scope: 'partnerA',
  });
  check(
    'clean_slate (0 cartões, saldo 0) não gera NaN e recomenda esfriar/juntar',
    cleanArena.installmentCard.hasCards === false &&
      cleanArena.winningPath === 'cool_or_save' &&
      Number.isFinite(cleanArena.installmentCard.capPercentAfter) &&
      Number.isFinite(cleanArena.cashNow.postBalanceCents) &&
      !Object.is(cleanArena.cashNow.postBalanceCents, -0),
  );

  // 6. Cenário couple_standard → sem termos médicos na manchete/resumo
  const coupleState = createSeedSnapshot('couple_standard');
  const coupleSnap = selectFullAppSnapshot(coupleState, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });
  const coupleArena = buildDecisionThreePaths({
    title: 'Cafeteira',
    amountCents: 95000,
    desiredInstallments: 5,
    cashDiscountPercent: 8,
    savePlanMonths: 3,
    fundingSource: 'couple_allowance_pool',
    state: coupleState,
    safeToSpendCents: coupleSnap.cockpit.safeToSpend.safeToSpendCents,
    monthlyNetIncomeCents: coupleSnap.credit.monthlyNetIncomeBaseCents,
    existingInstallmentMonthlyCents: 0,
    referenceDate,
    targetMonth,
    scope: 'couple',
  });
  const combinedCopy = `${coupleArena.verdictHeadline} ${coupleArena.coolOrSave.label} ${coupleArena.installmentCard.lifespanSummary}`.toLowerCase();
  check(
    'couple_standard não vaza termos médicos na Arena Decisão',
    !/plantão|plantao|glosa|hospital|crm|médic/.test(combinedCopy),
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
