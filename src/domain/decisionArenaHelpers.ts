/**
 * Helpers puros da Arena Decisão (3 caminhos lado a lado) e do ciclo de vida
 * da Pausa de 48h (`wishQuarantine`) — V2-22.
 * Zero React, zero DOM, zero dinheiro fantasma, zero float na UI.
 */

import {
  analyzeCardBillingCycles,
  type CardBillingRadarSummary,
} from './cardCycleEngine';
import {
  simulateDecisionPurchase,
  type DecisionSimulationResult,
} from './decisionEngine';
import type {
  AllowanceFundingSource,
  Cents,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  ViewScope,
  WishQuarantineItem,
} from '../types/finance';
import { formatBRL, safeAdd, safeSub, sanitizeNumber } from '../utils/currency';

export type WishDerivedStatus =
  | 'cooling'
  | 'ready_to_decide'
  | 'avoided'
  | 'purchased'
  | 'discarded';

export interface WishCoolingStatusInfo {
  derivedStatus: WishDerivedStatus;
  remainingHours: number;
  remainingMinutes: number;
  remainingTotalMinutes: number;
  progressPercent: number;
  countdownLabel: string;
}

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const COOLING_WINDOW_MS = 48 * MS_PER_HOUR;

/**
 * Calcula de forma pura e determinística o estágio real de um desejo em pausa de 48h.
 * Compatível com `WishQuarantineItem['status']` (`cooling_off`, `ready_to_decide`, `approved`, `discarded`).
 */
export function getWishCoolingStatus(
  item: WishQuarantineItem,
  nowISO: string,
): WishCoolingStatusInfo {
  if (item.status === 'discarded') {
    return {
      derivedStatus: 'avoided',
      remainingHours: 0,
      remainingMinutes: 0,
      remainingTotalMinutes: 0,
      progressPercent: 100,
      countdownLabel: 'Você deixou pra lá',
    };
  }
  if (item.status === 'approved') {
    return {
      derivedStatus: 'purchased',
      remainingHours: 0,
      remainingMinutes: 0,
      remainingTotalMinutes: 0,
      progressPercent: 100,
      countdownLabel: 'Compra decidida',
    };
  }

  const nowMs = Date.parse(nowISO);
  const createdMs = Date.parse(item.createdAt);
  const unlockMs = Date.parse(item.unlockAtISO);
  const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
  const safeUnlock = Number.isFinite(unlockMs)
    ? unlockMs
    : Number.isFinite(createdMs)
      ? createdMs + COOLING_WINDOW_MS
      : safeNow;
  const safeStart = Number.isFinite(createdMs)
    ? createdMs
    : safeUnlock - COOLING_WINDOW_MS;

  const totalSpan = Math.max(MS_PER_MINUTE, safeUnlock - safeStart);
  const remainingMs = Math.max(0, safeUnlock - safeNow);

  if (item.status === 'ready_to_decide' || remainingMs <= 0) {
    return {
      derivedStatus: 'ready_to_decide',
      remainingHours: 0,
      remainingMinutes: 0,
      remainingTotalMinutes: 0,
      progressPercent: 100,
      countdownLabel: '48h concluídas · pronto pra decidir',
    };
  }

  const elapsedMs = Math.max(0, totalSpan - remainingMs);
  const progressPercent = Math.min(
    99,
    Math.max(1, Math.round((elapsedMs / totalSpan) * 100)),
  );
  const remainingTotalMinutes = Math.ceil(remainingMs / MS_PER_MINUTE);
  const remainingHours = Math.floor(remainingTotalMinutes / 60);
  const remainingMinutes = remainingTotalMinutes % 60;

  return {
    derivedStatus: 'cooling',
    remainingHours,
    remainingMinutes,
    remainingTotalMinutes,
    progressPercent,
    countdownLabel:
      remainingHours > 0
        ? `${remainingHours}h ${String(remainingMinutes).padStart(2, '0')}min restantes`
        : `${remainingMinutes}min restantes`,
  };
}

/**
 * Resolve de forma idempotente o ato de "Deixar pra lá" um desejo pausado.
 * Nunca altera saldos bancários, transações ou `safeToSpendCents` (zero dinheiro fantasma!).
 */
export function resolveWishAsAvoidedPure(
  item: WishQuarantineItem,
  alreadyCountedSavedKeys: ReadonlySet<string>,
): {
  applied: boolean;
  savedCents: Cents;
  nextItem: WishQuarantineItem;
  idempotencyKey: string;
} {
  const idempotencyKey = `wish_avoided:${item.id}`;
  if (item.status === 'discarded' || alreadyCountedSavedKeys.has(idempotencyKey)) {
    return {
      applied: false,
      savedCents: 0,
      nextItem: item.status === 'discarded' ? item : { ...item, status: 'discarded' },
      idempotencyKey,
    };
  }

  const savedCents = Math.max(
    0,
    Math.round(sanitizeNumber(item.amountCents, 0)),
  );
  return {
    applied: true,
    savedCents,
    nextItem: {
      ...item,
      status: 'discarded',
    },
    idempotencyKey,
  };
}

export interface DecisionThreePathsViewModel {
  simulation: DecisionSimulationResult;
  winningPath: 'cash_now' | 'cool_or_save' | 'installment_card';
  verdictHeadline: string;
  cardRadar: CardBillingRadarSummary;
  cashNow: {
    priceCents: Cents;
    discountSavedCents: Cents;
    postBalanceCents: Cents;
    impactLabel: string;
    tone: 'emerald' | 'amber' | 'slate';
  };
  coolOrSave: {
    coolingCostTodayCents: 0;
    monthlySaveCents: Cents;
    monthsToGoal: number;
    estimatedYieldCents: Cents;
    readyMonthKey: MonthKey;
    label: string;
  };
  installmentCard: {
    installments: number;
    monthlySliceCents: Cents;
    isForcedSinglePayment: boolean;
    capPercentBefore: number;
    capPercentAfter: number;
    exceedsCap20: boolean;
    bestCardName: string | null;
    daysOfFloat: number;
    hasCards: boolean;
    lifespanMonths: number;
    lifespanSummary: string;
    hasLifespanMismatch: boolean;
    vplBreakEvenPercent: number;
  };
}

export interface BuildDecisionArenaInput {
  title: string;
  amountCents: Cents;
  desiredInstallments: number;
  cashDiscountPercent: number;
  savePlanMonths?: 2 | 3 | 6 | 12;
  fundingSource: AllowanceFundingSource;
  cardId?: string;
  catalogItemId?: string;
  eventDate?: ISODate;
  state: DomainSnapshotInput;
  safeToSpendCents: Cents;
  monthlyNetIncomeCents: Cents;
  existingInstallmentMonthlyCents: Cents;
  referenceDate: ISODate;
  targetMonth: MonthKey;
  scope: ViewScope;
}

/**
 * Monta os 3 caminhos comparativos lado a lado da Arena Decisão (V2-22)
 * delegando exclusivamente para `decisionEngine.ts` e `cardCycleEngine.ts`.
 */
export function buildDecisionThreePaths(
  input: BuildDecisionArenaInput,
): DecisionThreePathsViewModel {
  const safeAmount = Math.max(0, Math.round(sanitizeNumber(input.amountCents, 0)));
  const safeBalance = Math.round(sanitizeNumber(input.safeToSpendCents, 0));
  const safeIncome = Math.max(
    0,
    Math.round(sanitizeNumber(input.monthlyNetIncomeCents, 0)),
  );
  const safeExistingMonthly = Math.max(
    0,
    Math.round(sanitizeNumber(input.existingInstallmentMonthlyCents, 0)),
  );

  const selectedPlanMonths = input.savePlanMonths ?? 6;
  const planDepositCents =
    safeAmount > 0 ? Math.max(100, Math.ceil(safeAmount / selectedPlanMonths)) : 0;

  const simulation = simulateDecisionPurchase({
    title: input.title,
    amountCents: safeAmount,
    desiredInstallments: input.desiredInstallments,
    cashDiscountPercent: input.cashDiscountPercent,
    fundingSource: input.fundingSource,
    cardId: input.cardId,
    catalogItemId: input.catalogItemId,
    eventDate: input.eventDate,
    monthlySaveCapacityCents: planDepositCents > 0 ? planDepositCents : undefined,
    state: input.state,
    referenceDate: input.referenceDate,
    targetMonth: input.targetMonth,
    scope: input.scope,
  });

  const isForcedSinglePayment = Boolean(
    simulation.catalogItem?.forceSinglePayment,
  );
  const effectiveInstallments = isForcedSinglePayment
    ? 1
    : Math.max(1, simulation.desiredInstallments);

  // Caminho 1 — À vista agora
  const cashPriceCents = simulation.arena.buyToday.cashDiscountedCents;
  const cashDiscountSavedCents = Math.max(0, safeSub(safeAmount, cashPriceCents));
  const postBalanceCents = safeSub(safeBalance, cashPriceCents);

  let impactLabel = 'Cabe tranquilo';
  let cashTone: 'emerald' | 'amber' | 'slate' = 'emerald';
  if (safeBalance <= 0) {
    impactLabel = 'Mês já está apertado';
    cashTone = 'slate';
  } else if (postBalanceCents < 0) {
    impactLabel = 'Deixa o mês negativo';
    cashTone = 'amber';
  } else if (safeAmount > 0 && postBalanceCents < Math.round(safeBalance * 0.25)) {
    impactLabel = 'Aperta o mês';
    cashTone = 'amber';
  }

  // Caminho 2 — Esfriar / Juntar
  const coolOrSave = {
    coolingCostTodayCents: 0 as const,
    monthlySaveCents: simulation.arena.caixinhaTurbo.monthlyDepositCents,
    monthsToGoal:
      safeAmount > 0 ? simulation.arena.caixinhaTurbo.monthsToAccumulate : 0,
    estimatedYieldCents: simulation.arena.caixinhaTurbo.estimatedYieldEarnedCents,
    readyMonthKey: simulation.arena.caixinhaTurbo.estimatedReadyMonthKey,
    label:
      safeAmount > 0
        ? `Guardando ${formatBRL(simulation.arena.caixinhaTurbo.monthlyDepositCents)}/mês, compra à vista em ${simulation.arena.caixinhaTurbo.monthsToAccumulate} ${simulation.arena.caixinhaTurbo.monthsToAccumulate === 1 ? 'mês' : 'meses'}`
        : 'Deixe esfriar 48h (R$ 0 hoje)',
  };

  // Caminho 3 — Parcelado no cartão (via cardCycleEngine + decisionEngine)
  const cardRadar = analyzeCardBillingCycles(input.state, input.referenceDate);
  const bestCard =
    cardRadar.bestCardToday ??
    cardRadar.cards.find((c) => c.cardId === input.cardId) ??
    cardRadar.cards[0] ??
    null;

  const monthlySliceCents = isForcedSinglePayment
    ? safeAmount
    : simulation.arena.buyToday.monthlySliceCents;
  const capPercentBefore =
    safeIncome > 0
      ? Number(((safeExistingMonthly / safeIncome) * 100).toFixed(1))
      : 0;
  const capPercentAfter =
    safeIncome > 0
      ? Number(
          (
            (safeAdd(safeExistingMonthly, monthlySliceCents) / safeIncome) *
            100
          ).toFixed(1),
        )
      : monthlySliceCents > 0
        ? 100
        : 0;
  const exceedsCap20 = capPercentAfter > 20;

  const lifespanMonths = Math.max(
    1,
    Math.round(simulation.estimatedLifespanDays / 30),
  );
  const hasLifespanMismatch =
    !isForcedSinglePayment && effectiveInstallments > lifespanMonths;

  let lifespanSummary: string;
  if (isForcedSinglePayment) {
    lifespanSummary = 'Consumo imediato combina com 1x à vista.';
  } else if (hasLifespanMismatch) {
    lifespanSummary = `Você ainda paga depois que acabou (${effectiveInstallments}x vs ~${lifespanMonths}m de uso)`;
  } else {
    lifespanSummary = `Termina de pagar em ${effectiveInstallments}m · dura ~${lifespanMonths}m`;
  }

  // Escolha do caminho vencedor (tom calmo e humano!)
  let winningPath: DecisionThreePathsViewModel['winningPath'];
  let verdictHeadline: string;
  if (safeBalance <= 0 || postBalanceCents < 0 || exceedsCap20 || hasLifespanMismatch) {
    winningPath = 'cool_or_save';
    verdictHeadline = 'Vale mais deixar esfriar por 48h ou juntar com calma.';
  } else if (
    isForcedSinglePayment ||
    simulation.arena.buyToday.vplAnalysis.verdict === 'prefer_cash_discount'
  ) {
    winningPath = 'cash_now';
    verdictHeadline = 'À vista mantém sua folga intacta e evita parcela solta.';
  } else {
    winningPath = 'installment_card';
    verdictHeadline =
      'Parcelado cabe no teto e acompanha o tempo de uso do item.';
  }

  return {
    simulation,
    winningPath,
    verdictHeadline,
    cardRadar,
    cashNow: {
      priceCents: cashPriceCents,
      discountSavedCents: cashDiscountSavedCents,
      postBalanceCents,
      impactLabel,
      tone: cashTone,
    },
    coolOrSave,
    installmentCard: {
      installments: effectiveInstallments,
      monthlySliceCents,
      isForcedSinglePayment,
      capPercentBefore,
      capPercentAfter,
      exceedsCap20,
      bestCardName: bestCard?.cardName ?? null,
      daysOfFloat: bestCard?.daysOfFloatToday ?? 0,
      hasCards: cardRadar.cards.length > 0,
      lifespanMonths,
      lifespanSummary,
      hasLifespanMismatch,
      vplBreakEvenPercent:
        simulation.arena.buyToday.vplAnalysis
          .minimumCashDiscountPercentToBeatInstallments,
    },
  };
}
