import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { CreditCard, DomainSnapshotInput } from '../types/finance';
import {
  analyzeCardBillingCycles,
  computeSingleCardCycleInsight,
} from './cardCycleEngine';

export function runCardCycleEngineSelfTests(): {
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

  const baseSeed = createSeedSnapshot('medical_shift', '2026-12-14');
  const nuCard: CreditCard = {
    id: 'card_test_nu',
    name: 'Nubank Teste',
    ownerUid: 'u_camila',
    limitCents: 1000000, // R$ 10.000
    closingDay: 10,
    dueDay: 20,
    color: '#8B5CF6',
  };

  const cleanState: DomainSnapshotInput = {
    ...baseSeed,
    creditCards: [nuCard],
    transactions: [],
    installments: [],
  };

  // 1. Virada exata do fechamento (dia anterior vs. dia do fechamento) — Lei #12
  const beforeClose = computeSingleCardCycleInsight(
    nuCard,
    cleanState,
    '2026-12-09',
  );
  const onClose = computeSingleCardCycleInsight(
    nuCard,
    cleanState,
    '2026-12-10',
  );
  const afterClose = computeSingleCardCycleInsight(
    nuCard,
    cleanState,
    '2026-12-11',
  );

  assert(
    beforeClose.daysUntilClosing === 1 &&
      beforeClose.daysOfFloatToday === 11 &&
      onClose.daysUntilClosing === 31 &&
      onClose.daysOfFloatToday === 41 &&
      afterClose.daysOfFloatToday === 40 &&
      onClose.daysOfFloatToday - beforeClose.daysOfFloatToday >= 28,
    'Lei #12: compra no closingDay ou após ganha um ciclo inteiro (~30 dias) de fôlego extra',
  );

  // 2. Virada de ano (Dezembro -> Janeiro/Fevereiro) e meses curtos (Fevereiro 28 dias, Abril 30 dias)
  const monthEndCard: CreditCard = {
    id: 'card_month_end',
    name: 'Cartão Dia 31',
    ownerUid: 'u_camila',
    limitCents: 800000,
    closingDay: 31,
    dueDay: 10,
    color: '#10B981',
  };

  const febBefore = computeSingleCardCycleInsight(
    monthEndCard,
    { ...cleanState, creditCards: [monthEndCard] },
    '2026-02-27',
  );
  const febOnClose = computeSingleCardCycleInsight(
    monthEndCard,
    { ...cleanState, creditCards: [monthEndCard] },
    '2026-02-28',
  );
  const decCrossYear = computeSingleCardCycleInsight(
    monthEndCard,
    { ...cleanState, creditCards: [monthEndCard] },
    '2026-12-26',
  );

  assert(
    Number.isFinite(febBefore.daysUntilClosing) &&
      febBefore.daysUntilClosing === 1 &&
      febBefore.daysOfFloatToday === 11 &&
      febOnClose.daysUntilClosing === 31 &&
      febOnClose.daysOfFloatToday === 41 &&
      decCrossYear.daysUntilClosing === 5 &&
      decCrossYear.daysOfFloatToday === 15,
    'Virada de ano (Dez->Jan) e clamp em Fevereiro (closingDay 31->28) funcionam sem NaN',
  );

  // 3. Seleção de isBestCardToday ignorando cartão estourado (>= 85% utilizado)
  const highUsageCard: CreditCard = {
    id: 'card_full',
    name: 'Cartão Quase Cheio',
    ownerUid: 'u_camila',
    limitCents: 1000000, // R$ 10.000
    closingDay: 12,
    dueDay: 25, // Em 14/12 teria maior float (42 dias), porém está em 90%
    color: '#F15B4C',
  };
  const healthyCard: CreditCard = {
    id: 'card_healthy',
    name: 'Cartão Saudável',
    ownerUid: 'u_lucas',
    limitCents: 1000000,
    closingDay: 14,
    dueDay: 22, // Em 14/12 tem 39 dias de float e 10% usado
    color: '#4B6BFB',
  };

  const radarState: DomainSnapshotInput = {
    ...cleanState,
    creditCards: [highUsageCard, healthyCard],
    transactions: [
      {
        id: 'tx_high_usage',
        householdId: cleanState.household.id,
        type: 'expense',
        description: 'Gasto elevado cartão 1',
        amountCents: 900000, // 90% do limite
        date: '2026-12-05',
        monthKey: '2026-12',
        categoryId: 'cat_moradia',
        paymentMethod: 'credit',
        creditCardId: 'card_full',
        paidByUid: 'u_camila',
        scope: 'couple',
        isSettled: false,
        triageStatus: 'verified',
        createdAt: '2026-12-05T10:00:00.000Z',
      },
      {
        id: 'tx_low_usage',
        householdId: cleanState.household.id,
        type: 'expense',
        description: 'Gasto leve cartão 2',
        amountCents: 100000, // 10% do limite
        date: '2026-12-05',
        monthKey: '2026-12',
        categoryId: 'cat_food',
        paymentMethod: 'credit',
        creditCardId: 'card_healthy',
        paidByUid: 'u_lucas',
        scope: 'couple',
        isSettled: false,
        triageStatus: 'verified',
        createdAt: '2026-12-05T10:00:00.000Z',
      },
    ],
  };

  const radar = analyzeCardBillingCycles(radarState, '2026-12-14');
  const bestList = radar.cards.filter((c) => c.isBestCardToday);

  assert(
    bestList.length === 1 &&
      bestList[0].cardId === 'card_healthy' &&
      radar.bestCardToday?.cardId === 'card_healthy' &&
      radar.cards.find((c) => c.cardId === 'card_full')?.utilizationPercent === 90,
    'analyzeCardBillingCycles seleciona exclusivamente o melhor cartão saudável (< 85% de uso)',
  );

  return { passed: allOk, results };
}
