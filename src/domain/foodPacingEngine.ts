import type {
  CategoryBudgetStatus,
  CategoryDefinition,
  Cents,
  FoodPacingResult,
  ISODate,
  MascotMood,
  MonthKey,
} from '../types/finance';
import {
  formatBRL,
  safeAdd,
  safeDivCents,
  safeMulPercent,
  safeSub,
} from '../utils/currency';
import { getDaysInMonth } from './occurrenceProjection';

const FOOD_FALLBACK_PATTERN =
  /alimenta|mercado|supermercado|restaurante|delivery|ifood|padaria|lanche|refeic|feira/i;

export interface CalculateFoodPacingParams {
  targetMonth: MonthKey;
  referenceDate: ISODate;
  statuses: CategoryBudgetStatus[];
  categories?: CategoryDefinition[];
  groupLabel?: string;
}

function selectMonitoredStatuses(
  statuses: CategoryBudgetStatus[],
  categories?: CategoryDefinition[],
): CategoryBudgetStatus[] {
  const flaggedFromCategories = new Set(
    (categories ?? [])
      .filter((c) => c.isFoodOrVariableHighFreq)
      .map((c) => c.id),
  );

  const explicitMatches = statuses.filter(
    (s) => s.isFoodOrVariableHighFreq || flaggedFromCategories.has(s.categoryId),
  );
  if (explicitMatches.length > 0) {
    return explicitMatches;
  }

  return statuses.filter(
    (s) =>
      FOOD_FALLBACK_PATTERN.test(s.categoryId) ||
      FOOD_FALLBACK_PATTERN.test(s.categoryName),
  );
}

function resolveMonthTemporalProgress(
  targetMonth: MonthKey,
  referenceDate: ISODate,
): { totalDaysInMonth: number; elapsedDays: number; isFutureMonth: boolean } {
  const totalDaysInMonth = getDaysInMonth(targetMonth);
  const match = /^(\d{4}-\d{2})-(\d{2})$/.exec(referenceDate.trim());
  if (!match) {
    return {
      totalDaysInMonth,
      elapsedDays: totalDaysInMonth,
      isFutureMonth: false,
    };
  }

  const refMonth = match[1];
  const currentDay = Number.parseInt(match[2], 10);

  if (refMonth === targetMonth) {
    return {
      totalDaysInMonth,
      elapsedDays: Math.min(totalDaysInMonth, Math.max(1, currentDay)),
      isFutureMonth: false,
    };
  }

  if (targetMonth < refMonth) {
    return {
      totalDaysInMonth,
      elapsedDays: totalDaysInMonth,
      isFutureMonth: false,
    };
  }

  return {
    totalDaysInMonth,
    elapsedDays: 0,
    isFutureMonth: true,
  };
}

/**
 * Motor puro de Ritmo de Gastos ("Food Pacing") para categorias de alta frequência
 * (Mercado, Delivery, Restaurantes e variáveis), traduzindo o ritmo matemático em
 * diagnóstico humano e estado do `<JuntôMascot />`.
 */
export function calculateFoodPacing({
  targetMonth,
  referenceDate,
  statuses,
  categories,
  groupLabel = 'Alimentação',
}: CalculateFoodPacingParams): FoodPacingResult {
  const monitoredStatuses = selectMonitoredStatuses(statuses, categories);
  const monitoredCategoryIds = monitoredStatuses.map((s) => s.categoryId);

  let totalEffectiveBudgetCents: Cents = 0;
  let totalSpentCents: Cents = 0;

  for (const s of monitoredStatuses) {
    totalEffectiveBudgetCents = safeAdd(
      totalEffectiveBudgetCents,
      Math.max(0, s.effectiveLimitCents),
    );
    totalSpentCents = safeAdd(totalSpentCents, Math.max(0, s.spentCents));
  }

  const noBudgetConfigured = totalEffectiveBudgetCents <= 0;
  const primaryCategoryId =
    monitoredCategoryIds.length === 1
      ? monitoredCategoryIds[0]
      : 'food_variable_group';

  const { totalDaysInMonth, elapsedDays, isFutureMonth } =
    resolveMonthTemporalProgress(targetMonth, referenceDate);

  const elapsedTimeRatio =
    totalDaysInMonth > 0 ? elapsedDays / totalDaysInMonth : 0;
  const budgetUsedRatio =
    totalEffectiveBudgetCents > 0
      ? totalSpentCents / totalEffectiveBudgetCents
      : totalSpentCents > 0
        ? 1.5
        : 0;
  const pacingRatio =
    elapsedTimeRatio > 0 ? budgetUsedRatio / elapsedTimeRatio : 0;

  const idealSpentByTodayCents = safeMulPercent(
    totalEffectiveBudgetCents,
    elapsedTimeRatio,
  );
  const deltaFromIdealCents = safeSub(totalSpentCents, idealSpentByTodayCents);
  const dailyAverageSpentCents =
    elapsedDays > 0 ? safeDivCents(totalSpentCents, elapsedDays) : 0;
  const remainingDays = Math.max(0, totalDaysInMonth - elapsedDays);
  const projectedEndOfMonthCents = safeAdd(
    totalSpentCents,
    dailyAverageSpentCents * remainingDays,
  );

  const projectedExhaustionDay =
    !isFutureMonth &&
    totalEffectiveBudgetCents > 0 &&
    dailyAverageSpentCents > 0 &&
    projectedEndOfMonthCents > totalEffectiveBudgetCents
      ? Math.min(
          totalDaysInMonth,
          Math.max(
            elapsedDays,
            Math.floor(totalEffectiveBudgetCents / dailyAverageSpentCents),
          ),
        )
      : null;

  const remainingBudgetCents = Math.max(
    0,
    safeSub(totalEffectiveBudgetCents, totalSpentCents),
  );
  const suggestedDailyQuotaCents =
    remainingDays > 0
      ? safeDivCents(remainingBudgetCents, remainingDays)
      : remainingBudgetCents;

  let status: 'healthy' | 'attention' | 'critical' = 'healthy';
  let mascotMood: MascotMood = 'cloud_calm';
  let headline = 'Ritmo sob controle';
  let humanMessage = '';

  if (isFutureMonth) {
    status = 'healthy';
    mascotMood = 'cloud_calm';
    headline = 'Mês ainda não iniciado';
    humanMessage = `O acompanhamento do ritmo de ${groupLabel} começa automaticamente no primeiro dia do mês.`;
  } else if (noBudgetConfigured && totalSpentCents === 0) {
    status = 'healthy';
    mascotMood = 'cloud_calm';
    headline = 'Defina um limite para acompanhar o ritmo';
    humanMessage = `Configure um teto mensal para ${groupLabel} e acompanhe se os gastos seguem saudáveis ao longo do mês.`;
  } else if (totalSpentCents > totalEffectiveBudgetCents || pacingRatio > 1.25) {
    status = 'critical';
    mascotMood = 'coral_alert';
    headline = 'Ritmo acelerado nos gastos variáveis';

    if (totalSpentCents > totalEffectiveBudgetCents) {
      const overrun = safeSub(totalSpentCents, totalEffectiveBudgetCents);
      humanMessage = `O limite de ${groupLabel} já foi ultrapassado em ${formatBRL(overrun)}.`;
    } else if (projectedExhaustionDay !== null) {
      humanMessage = `Nesse ritmo, o orçamento de ${groupLabel} acaba por volta do dia ${projectedExhaustionDay}.`;
    } else {
      humanMessage = `Os gastos em ${groupLabel} estão muito acima do esperado para esta altura do mês.`;
    }
  } else if (pacingRatio > 1.05) {
    status = 'attention';
    mascotMood = 'mountain_sweating';
    headline = 'Atenção ao ritmo da semana';
    const pctUsed = Math.round(budgetUsedRatio * 100);
    const pctTime = Math.round(elapsedTimeRatio * 100);
    humanMessage = `Você já usou ${pctUsed}% do previsto para ${groupLabel}, enquanto ${pctTime}% do mês se passou.`;
  } else {
    status = 'healthy';
    mascotMood =
      budgetUsedRatio <= 0.85 * elapsedTimeRatio
        ? 'flower_wink'
        : 'sun_cheerful';
    headline = 'Ritmo sob controle';
    humanMessage =
      remainingDays > 0
        ? `Tudo em equilíbrio! Vocês ainda têm cerca de ${formatBRL(suggestedDailyQuotaCents)} por dia até o fim do mês.`
        : `Mês encerrado dentro do limite previsto para ${groupLabel}.`;
  }

  return {
    monthKey: targetMonth,
    categoryId: primaryCategoryId,
    monitoredCategoryIds,
    spentCents: totalSpentCents,
    totalSpentCents,
    effectiveBudgetCents: totalEffectiveBudgetCents,
    totalEffectiveBudgetCents,
    percentSpent: budgetUsedRatio * 100,
    percentTimeElapsed: elapsedTimeRatio * 100,
    elapsedDays,
    totalDaysInMonth,
    elapsedTimeRatio,
    budgetUsedRatio,
    pacingRatio,
    idealSpentByTodayCents,
    deltaFromIdealCents,
    status,
    mascotMood,
    headline,
    humanMessage,
    dailyBurnRateCents: dailyAverageSpentCents,
    dailyAverageSpentCents,
    projectedEndOfMonthCents,
    projectedExhaustionDay,
    suggestedDailyQuotaCents,
    noBudgetConfigured,
  };
}
