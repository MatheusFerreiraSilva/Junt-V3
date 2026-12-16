import type {
  CardCycleInsight,
  Cents,
  CreditCard,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
} from '../types/finance';
import {
  safeAdd,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';
import {
  addMonthsToMonthKey,
  diffMonths,
  getDaysInMonth,
} from './occurrenceProjection';

export interface CardBillingRadarSummary {
  referenceDate: ISODate;
  cards: CardCycleInsight[];
  bestCardToday: CardCycleInsight | null;
  maxFloatDaysToday: number;
  totalLimitCents: Cents;
  totalCommittedLimitCents: Cents;
  totalAvailableLimitCents: Cents;
  globalUtilizationPercent: number;
}

function resolveTodayISO(): ISODate {
  const now = new Date();
  const y = String(now.getUTCFullYear()).padStart(4, '0');
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseISODateParts(isoDate: ISODate): {
  year: number;
  month: number;
  day: number;
  monthKey: MonthKey;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return { year: 2026, month: 12, day: 1, monthKey: '2026-12' };
  }
  const year = Math.trunc(sanitizeNumber(Number.parseInt(match[1], 10), 2026));
  const rawMonth = Math.trunc(
    sanitizeNumber(Number.parseInt(match[2], 10), 12),
  );
  const month = Math.min(12, Math.max(1, rawMonth));
  const monthKey: MonthKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
  const lastDay = getDaysInMonth(monthKey);
  const rawDay = Math.trunc(sanitizeNumber(Number.parseInt(match[3], 10), 1));
  const day = Math.min(lastDay, Math.max(1, rawDay));
  return { year, month, day, monthKey };
}

function buildClampedDateInMonth(
  monthKey: MonthKey,
  rawDay: number,
): { iso: ISODate; effectiveDay: number } {
  const lastDay = getDaysInMonth(monthKey);
  const effectiveDay = Math.min(
    lastDay,
    Math.max(1, Math.trunc(sanitizeNumber(rawDay, 1))),
  );
  return {
    iso: `${monthKey}-${String(effectiveDay).padStart(2, '0')}`,
    effectiveDay,
  };
}

function diffDaysISO(fromISO: ISODate, toISO: ISODate): number {
  const from = parseISODateParts(fromISO);
  const to = parseISODateParts(toISO);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function computeCommittedLimitForCard(
  cardId: string,
  referenceMonth: MonthKey,
  state: DomainSnapshotInput,
): Cents {
  // 1. Compras à vista no crédito ainda não liquidadas
  let openSpotCents: Cents = 0;
  let invoicePaymentsCents: Cents = 0;

  for (const tx of state.transactions) {
    if (tx.creditCardId !== cardId) continue;

    if (tx.type === 'invoice_payment' && tx.monthKey === referenceMonth) {
      invoicePaymentsCents = safeAdd(
        invoicePaymentsCents,
        Math.max(0, tx.amountCents),
      );
      continue;
    }

    if (
      tx.type === 'expense' &&
      tx.paymentMethod === 'credit' &&
      !tx.installmentPurchaseId &&
      !tx.isProgrammed &&
      !tx.isSettled
    ) {
      openSpotCents = safeAdd(openSpotCents, Math.max(0, tx.amountCents));
    }
  }

  // 2. Parcelas em aberto (mês corrente + parcelas futuras ainda não vencidas/antecipadas)
  let openInstallmentsCents: Cents = 0;
  for (const purchase of state.installments) {
    if (!purchase.isActive || purchase.creditCardId !== cardId) continue;

    const totalCount = Math.trunc(sanitizeNumber(purchase.installmentCount, 0));
    if (totalCount < 1) continue;

    const anticipated = Math.max(
      0,
      Math.trunc(sanitizeNumber(purchase.anticipatedCount, 0)),
    );
    const effectiveMax = totalCount - anticipated;
    if (effectiveMax < 1) continue;

    const currentIdx =
      diffMonths(purchase.firstInstallmentMonth, referenceMonth) + 1;
    const startOpenIdx = Math.max(1, currentIdx);
    if (startOpenIdx > effectiveMax) continue;

    const slices = splitInstallmentCents(purchase.totalAmountCents, totalCount);
    for (let idx = startOpenIdx; idx <= effectiveMax; idx += 1) {
      openInstallmentsCents = safeAdd(
        openInstallmentsCents,
        slices[idx - 1] ?? 0,
      );
    }
  }

  const grossCommitted = safeAdd(openSpotCents, openInstallmentsCents);
  return Math.max(0, safeSub(grossCommitted, invoicePaymentsCents));
}

/**
 * Calcula métricas exatas do ciclo de faturamento de um cartão frente à `referenceDate`
 * garantindo alinhamento integral à Lei Inviolável #12 e `resolveFirstInstallmentMonth`.
 */
export function computeSingleCardCycleInsight(
  card: CreditCard,
  state: DomainSnapshotInput,
  referenceDate: ISODate,
): CardCycleInsight {
  const { day, monthKey: thisMonth } = parseISODateParts(referenceDate);
  const nextMonth = addMonthsToMonthKey(thisMonth, 1);

  const rawClosingDay = Math.min(
    31,
    Math.max(1, Math.trunc(sanitizeNumber(card.closingDay, 1))),
  );
  const rawDueDay = Math.min(
    31,
    Math.max(1, Math.trunc(sanitizeNumber(card.dueDay, 1))),
  );

  const closingThisMonth = buildClampedDateInMonth(thisMonth, rawClosingDay);
  const dueThisMonth = buildClampedDateInMonth(thisMonth, rawDueDay);

  let closingDateISO: ISODate;
  let purchaseDueDateISO: ISODate;

  if (day < closingThisMonth.effectiveDay) {
    // Compra ainda entra na fatura que fecha neste mês
    closingDateISO = closingThisMonth.iso;
    const dueOffset = rawDueDay > rawClosingDay ? 0 : 1;
    const targetDueMonth = addMonthsToMonthKey(thisMonth, dueOffset);
    purchaseDueDateISO = buildClampedDateInMonth(targetDueMonth, rawDueDay).iso;
  } else {
    // Compra feita no dia do fechamento ou depois já salta para a próxima fatura
    closingDateISO = buildClampedDateInMonth(nextMonth, rawClosingDay).iso;
    const dueOffset = rawDueDay > rawClosingDay ? 1 : 2;
    const targetDueMonth = addMonthsToMonthKey(thisMonth, dueOffset);
    purchaseDueDateISO = buildClampedDateInMonth(targetDueMonth, rawDueDay).iso;
  }

  const daysUntilClosing = Math.max(0, diffDaysISO(referenceDate, closingDateISO));
  const daysOfFloatToday = Math.max(
    1,
    diffDaysISO(referenceDate, purchaseDueDateISO),
  );

  // Próximo vencimento calendário da fatura vigente do cartão
  const nextCalendarDueISO =
    day <= dueThisMonth.effectiveDay
      ? dueThisMonth.iso
      : buildClampedDateInMonth(nextMonth, rawDueDay).iso;
  const daysUntilDueDate = Math.max(
    0,
    diffDaysISO(referenceDate, nextCalendarDueISO),
  );

  const limitCents = Math.max(0, Math.round(sanitizeNumber(card.limitCents, 0)));
  const committedLimitCents = computeCommittedLimitForCard(
    card.id,
    thisMonth,
    state,
  );
  const availableLimitCents = Math.max(
    0,
    safeSub(limitCents, committedLimitCents),
  );
  const utilizationPercent =
    limitCents > 0
      ? Math.min(100, Math.round((committedLimitCents * 100) / limitCents))
      : 0;

  return {
    cardId: card.id,
    cardName: card.name,
    closingDay: rawClosingDay,
    dueDay: rawDueDay,
    daysUntilClosing,
    daysUntilDueDate,
    daysOfFloatToday,
    isBestCardToday: false,
    availableLimitCents,
    committedLimitCents,
    utilizationPercent,
  };
}

/**
 * Analisa todos os cartões do household e elege deterministicamente o melhor cartão
 * para compras realizadas na `referenceDate` (Lei Inviolável #12).
 */
export function analyzeCardBillingCycles(
  state: DomainSnapshotInput,
  referenceDate: ISODate = resolveTodayISO(),
): CardBillingRadarSummary {
  const rawInsights = state.creditCards.map((card) =>
    computeSingleCardCycleInsight(card, state, referenceDate),
  );

  const withLimit = rawInsights.filter((c) => c.availableLimitCents > 0);
  const healthyCandidates = withLimit.filter((c) => c.utilizationPercent < 85);
  const candidatePool =
    healthyCandidates.length > 0 ? healthyCandidates : withLimit;

  let bestCardId: string | null = null;
  if (candidatePool.length > 0) {
    const sorted = [...candidatePool].sort((a, b) => {
      if (b.daysOfFloatToday !== a.daysOfFloatToday) {
        return b.daysOfFloatToday - a.daysOfFloatToday;
      }
      if (b.availableLimitCents !== a.availableLimitCents) {
        return b.availableLimitCents - a.availableLimitCents;
      }
      if (a.utilizationPercent !== b.utilizationPercent) {
        return a.utilizationPercent - b.utilizationPercent;
      }
      return a.cardId.localeCompare(b.cardId);
    });
    bestCardId = sorted[0]?.cardId ?? null;
  }

  const cards: CardCycleInsight[] = rawInsights.map((insight) => ({
    ...insight,
    isBestCardToday: bestCardId !== null && insight.cardId === bestCardId,
  }));

  const bestCardToday = cards.find((c) => c.isBestCardToday) ?? null;
  const maxFloatDaysToday = bestCardToday?.daysOfFloatToday ?? 0;

  const totalLimitCents = state.creditCards.reduce(
    (acc, card) =>
      safeAdd(acc, Math.max(0, Math.round(sanitizeNumber(card.limitCents, 0)))),
    0,
  );
  const totalCommittedLimitCents = cards.reduce(
    (acc, c) => safeAdd(acc, c.committedLimitCents),
    0,
  );
  const totalAvailableLimitCents = Math.max(
    0,
    safeSub(totalLimitCents, totalCommittedLimitCents),
  );
  const globalUtilizationPercent =
    totalLimitCents > 0
      ? Math.min(100, Math.round((totalCommittedLimitCents * 100) / totalLimitCents))
      : 0;

  return {
    referenceDate,
    cards,
    bestCardToday,
    maxFloatDaysToday,
    totalLimitCents,
    totalCommittedLimitCents,
    totalAvailableLimitCents,
    globalUtilizationPercent,
  };
}
