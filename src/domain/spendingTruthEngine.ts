/**
 * Motor Puro dos 3 Pilares da Verdade Financeira (Etapa V3-08 · Protocolo 19):
 * 1) Gasto real, "Fora da rotina" e Média de 6 meses (janelas fechadas, histórico curto honesto)
 * 2) Gasto programado (Valor previsto vs. Valor confirmado vs. Pulou este mês)
 * 3) Guardado para fatura (cobertura sem dupla contagem com o Livre Hoje)
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro e determinístico: nunca muta entradas.
 * - Valores monetários em centavos inteiros (`Cents`) e percentuais em pontos-base (`bps`).
 * - Zero `NaN`, zero `Infinity`, zero `-0`.
 * - Datas sempre no formato local `AAAA-MM-DD` (nunca `toISOString().slice(0, 10)`).
 * - Respeita `splitPayments` da V3-04: cada despesa familiar conta 1 única vez.
 */

import type {
  BankAccount,
  Cents,
  CreditCard,
  FixedBill,
  Household,
  InstallmentPurchase,
  InvoiceReserveEntry,
  InvoiceReserveMode,
  ISODate,
  MonthKey,
  PlannedExpenseConfirmation,
  PlannedExpenseStatus,
  RecurringRule,
  Transaction,
  ViewScope,
} from '../types/finance';
import { safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { buildInvoiceTripartiteSummary } from './creditDebitEngine';
import { addMonthsToMonthKey } from './occurrenceProjection';
import {
  resolveAmountForScope,
  resolveTransactionEffectiveAmountForScope,
} from './unifiedLedger';

// ============================================================================
// UTILITÁRIOS INTERNOS SEGUROS (INTEIROS, BPS E DATAS LOCAIS)
// ============================================================================

const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_REGEX = /^\d{4}-\d{2}$/;

function normalizeZero(n: number): number {
  return n === 0 || Object.is(n, -0) ? 0 : n;
}

function toSafeIntCents(value: unknown): Cents {
  const rounded = Math.round(sanitizeNumber(value, 0));
  return normalizeZero(rounded);
}

function toNonNegativeIntCents(value: unknown): Cents {
  const safe = toSafeIntCents(value);
  return safe > 0 ? safe : 0;
}

function computePctBps(part: Cents, base: Cents): number | null {
  const safeBase = toNonNegativeIntCents(base);
  if (safeBase <= 0) return null;
  const safePart = toSafeIntCents(part);
  return normalizeZero(Math.round((safePart * 10_000) / safeBase));
}

function sanitizeLocalDateOrNull(date?: string | null): ISODate | null {
  if (!date) return null;
  const trimmed = date.trim();
  return LOCAL_DATE_REGEX.test(trimmed) ? trimmed : null;
}

/**
 * Rótulos oficiais do Protocolo Refino V3 para o Protocolo 19.
 */
export const SPENDING_TRUTH_COPY = Object.freeze({
  realSpending: 'Gasto real',
  outlier: 'Fora da rotina',
  sixMonthAverage: 'Média de 6 meses',
  plannedExpense: 'Gasto programado',
  estimatedValue: 'Valor previsto',
  confirmedValue: 'Valor confirmado',
  varianceLabel: 'Diferença do previsto',
  savedForInvoice: 'Guardado para fatura',
  noHistoryYet: 'Sem histórico completo ainda',
  skippedThisMonth: 'Pulou este mês',
} as const);

// ============================================================================
// PILAR 1 · GASTO REAL, "FORA DA ROTINA" & MÉDIA MÓVEL DE 6 MESES
// ============================================================================

export type AverageConfidenceLevel = 'high' | 'medium' | 'low' | 'none';

export interface ExcludedOutlierItem {
  id: string;
  description: string;
  date: ISODate;
  monthKey: MonthKey;
  categoryId: string;
  amountCents: Cents;
  outlierReason?: string;
}

export interface SixMonthAverageMetrics {
  windowMonthKeys: readonly MonthKey[];
  monthsUsed: number;
  isPartialHistory: boolean;
  confidence: AverageConfidenceLevel;
  routineSumCents: Cents;
  routineAverageCents: Cents;
  totalSumIncludingOutliersCents: Cents;
  totalAverageIncludingOutliersCents: Cents;
  excludedOutliersCount: number;
  excludedOutliersCents: Cents;
  excludedOutliers: readonly ExcludedOutlierItem[];
  /** Gasto real do mês atual, SEMPRE incluindo itens marcados "Fora da rotina". */
  currentMonthRealCents: Cents;
  /** Gasto de rotina do mês atual (sem itens "Fora da rotina"). */
  currentMonthRoutineCents: Cents;
  currentMonthOutliersCents: Cents;
  /** Diferença entre o gasto de rotina do mês atual e a média de 6 meses. */
  deltaVsAverageCents: Cents;
  /** Diferença entre o gasto real total (com fora da rotina) e a média de 6 meses. */
  deltaRealVsAverageCents: Cents;
  /** Variação percentual em pontos-base (null quando a média é zero). */
  deltaVsAveragePctBps: number | null;
  helperNotePtBr: string;
}

export interface CategorySixMonthAverage extends SixMonthAverageMetrics {
  categoryId: string;
  categoryName: string;
}

export interface RealSpendingAndSixMonthAverageReport {
  referenceMonthKey: MonthKey;
  scope: ViewScope;
  windowMonthKeys: readonly MonthKey[];
  monthsUsed: number;
  consolidated: SixMonthAverageMetrics;
  byCategory: Record<string, CategorySixMonthAverage>;
  categoriesList: readonly CategorySixMonthAverage[];
}

export interface SixMonthAverageParams {
  transactions: readonly Transaction[];
  referenceMonthKey: MonthKey;
  scope: ViewScope;
  household: Household;
  categoryIds?: readonly string[];
  categoryNamesById?: Record<string, string>;
}

/**
 * Retorna exatamente os 6 meses fechados anteriores a `referenceMonthKey`
 * (ex.: `'2026-12'` -> `['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']`).
 * O mês atual em andamento NUNCA entra na janela para não derrubar artificialmente a média.
 */
export function buildClosedSixMonthWindow(referenceMonthKey: MonthKey): MonthKey[] {
  const safeRef = MONTH_KEY_REGEX.test(referenceMonthKey)
    ? referenceMonthKey
    : '2026-12';
  const windowKeys: MonthKey[] = [];
  for (let offset = -6; offset <= -1; offset += 1) {
    windowKeys.push(addMonthsToMonthKey(safeRef, offset));
  }
  return windowKeys;
}

/**
 * Somente despesas reais entram na média de gastos:
 * - Exclui SEMPRE receitas, transferências internas, movimentos de pote,
 *   reservas de cofre e pagamentos de fatura.
 * - Exclui lançamentos com valor <= 0.
 * - Lançamentos com `splitPayments` entram 1 única vez pelo valor total efetivo.
 */
export function isEligibleRealExpenseTransaction(tx: Transaction): boolean {
  return tx.type === 'expense' && toNonNegativeIntCents(tx.amountCents) > 0;
}

/**
 * Marca ou desmarca uma despesa como "Fora da rotina" de forma imutável.
 * Nunca altera valor, conta, data, mês, liquidação nem saldo bancário.
 */
export function applyTransactionOutlierFlag(
  tx: Transaction,
  isOutlier: boolean,
  outlierReason?: string,
): Transaction {
  const trimmedReason = outlierReason?.trim();
  const next: Transaction = {
    ...tx,
    isOutlier: Boolean(isOutlier),
  };
  if (isOutlier && trimmedReason) {
    next.outlierReason = trimmedReason;
  } else {
    delete next.outlierReason;
  }
  return next;
}

function resolveConfidence(monthsUsed: number): AverageConfidenceLevel {
  if (monthsUsed >= 6) return 'high';
  if (monthsUsed >= 3) return 'medium';
  if (monthsUsed >= 1) return 'low';
  return 'none';
}

function buildAverageHelperNote(monthsUsed: number): string {
  if (monthsUsed <= 0) {
    return 'Sem histórico completo ainda — registre despesas para formar sua média de 6 meses.';
  }
  if (monthsUsed === 1) {
    return 'Ainda temos 1 mês de histórico — a média fica mais fiel com o tempo.';
  }
  if (monthsUsed < 6) {
    return `Ainda temos ${monthsUsed} meses de histórico — a média fica mais fiel com o tempo.`;
  }
  return 'Baseada nos últimos 6 meses fechados.';
}

interface BucketAccumulator {
  routineSumCents: Cents;
  totalSumIncludingOutliersCents: Cents;
  excludedOutliersCents: Cents;
  excludedOutliers: ExcludedOutlierItem[];
  currentMonthRealCents: Cents;
  currentMonthRoutineCents: Cents;
  currentMonthOutliersCents: Cents;
}

function createEmptyBucket(): BucketAccumulator {
  return {
    routineSumCents: 0,
    totalSumIncludingOutliersCents: 0,
    excludedOutliersCents: 0,
    excludedOutliers: [],
    currentMonthRealCents: 0,
    currentMonthRoutineCents: 0,
    currentMonthOutliersCents: 0,
  };
}

function finalizeBucket(
  bucket: BucketAccumulator,
  windowMonthKeys: readonly MonthKey[],
  monthsUsed: number,
): SixMonthAverageMetrics {
  const safeMonths = Math.max(0, Math.min(6, Math.trunc(monthsUsed)));
  const routineAverageCents =
    safeMonths > 0
      ? normalizeZero(Math.round(bucket.routineSumCents / safeMonths))
      : 0;
  const totalAverageIncludingOutliersCents =
    safeMonths > 0
      ? normalizeZero(
          Math.round(bucket.totalSumIncludingOutliersCents / safeMonths),
        )
      : 0;
  const deltaVsAverageCents =
    safeMonths > 0
      ? toSafeIntCents(safeSub(bucket.currentMonthRoutineCents, routineAverageCents))
      : 0;
  const deltaRealVsAverageCents =
    safeMonths > 0
      ? toSafeIntCents(safeSub(bucket.currentMonthRealCents, routineAverageCents))
      : 0;

  return Object.freeze({
    windowMonthKeys: Object.freeze([...windowMonthKeys]),
    monthsUsed: safeMonths,
    isPartialHistory: safeMonths < 6,
    confidence: resolveConfidence(safeMonths),
    routineSumCents: bucket.routineSumCents,
    routineAverageCents,
    totalSumIncludingOutliersCents: bucket.totalSumIncludingOutliersCents,
    totalAverageIncludingOutliersCents,
    excludedOutliersCount: bucket.excludedOutliers.length,
    excludedOutliersCents: bucket.excludedOutliersCents,
    excludedOutliers: Object.freeze(
      bucket.excludedOutliers.map((item) => Object.freeze({ ...item })),
    ),
    currentMonthRealCents: bucket.currentMonthRealCents,
    currentMonthRoutineCents: bucket.currentMonthRoutineCents,
    currentMonthOutliersCents: bucket.currentMonthOutliersCents,
    deltaVsAverageCents,
    deltaRealVsAverageCents,
    deltaVsAveragePctBps: computePctBps(deltaVsAverageCents, routineAverageCents),
    helperNotePtBr: buildAverageHelperNote(safeMonths),
  });
}

/**
 * Calcula o Gasto real do mês e a Média de 6 meses (por categoria e consolidado).
 *
 * Regra explícita de `monthsUsed`:
 * - Considera os meses fechados dentro da janela de 6 meses anteriores que tiveram
 *   ao menos 1 despesa real válida no escopo consultado (`monthsUsed: 0..6`).
 * - Assim, uma família com apenas 2 meses de histórico divide seus gastos por 2
 *   (e não por 6), evitando uma média artificialmente baixa e exibindo aviso honesto.
 * - Categorias usam o mesmo `monthsUsed` da casa para não distorcer despesas esporádicas.
 */
export function buildRealSpendingAndSixMonthAverage(
  params: SixMonthAverageParams,
): RealSpendingAndSixMonthAverageReport {
  const {
    transactions,
    referenceMonthKey,
    scope,
    household,
    categoryIds = [],
    categoryNamesById = {},
  } = params;

  const windowMonthKeys = buildClosedSixMonthWindow(referenceMonthKey);
  const windowSet = new Set<MonthKey>(windowMonthKeys);
  const activeMonthsInWindow = new Set<MonthKey>();

  const totalBucket = createEmptyBucket();
  const categoryBuckets = new Map<string, BucketAccumulator>();

  for (const catId of categoryIds) {
    if (!categoryBuckets.has(catId)) {
      categoryBuckets.set(catId, createEmptyBucket());
    }
  }

  for (const tx of transactions) {
    if (!isEligibleRealExpenseTransaction(tx)) continue;

    const isInWindow = windowSet.has(tx.monthKey);
    const isCurrentMonth = tx.monthKey === referenceMonthKey;
    if (!isInWindow && !isCurrentMonth) continue;

    // Respeita `splitPayments` contando a despesa familiar 1 única vez.
    const effectiveCents = toNonNegativeIntCents(
      resolveTransactionEffectiveAmountForScope(tx, scope, household),
    );
    if (effectiveCents <= 0) continue;

    const isOutlier = Boolean(tx.isOutlier);
    let catBucket = categoryBuckets.get(tx.categoryId);
    if (!catBucket) {
      catBucket = createEmptyBucket();
      categoryBuckets.set(tx.categoryId, catBucket);
    }

    if (isInWindow) {
      activeMonthsInWindow.add(tx.monthKey);
      totalBucket.totalSumIncludingOutliersCents = safeAdd(
        totalBucket.totalSumIncludingOutliersCents,
        effectiveCents,
      );
      catBucket.totalSumIncludingOutliersCents = safeAdd(
        catBucket.totalSumIncludingOutliersCents,
        effectiveCents,
      );

      if (isOutlier) {
        const outlierItem: ExcludedOutlierItem = {
          id: tx.id,
          description: tx.description,
          date: tx.date,
          monthKey: tx.monthKey,
          categoryId: tx.categoryId,
          amountCents: effectiveCents,
          ...(tx.outlierReason ? { outlierReason: tx.outlierReason } : {}),
        };
        totalBucket.excludedOutliersCents = safeAdd(
          totalBucket.excludedOutliersCents,
          effectiveCents,
        );
        totalBucket.excludedOutliers.push(outlierItem);
        catBucket.excludedOutliersCents = safeAdd(
          catBucket.excludedOutliersCents,
          effectiveCents,
        );
        catBucket.excludedOutliers.push(outlierItem);
      } else {
        totalBucket.routineSumCents = safeAdd(
          totalBucket.routineSumCents,
          effectiveCents,
        );
        catBucket.routineSumCents = safeAdd(
          catBucket.routineSumCents,
          effectiveCents,
        );
      }
    }

    if (isCurrentMonth) {
      totalBucket.currentMonthRealCents = safeAdd(
        totalBucket.currentMonthRealCents,
        effectiveCents,
      );
      catBucket.currentMonthRealCents = safeAdd(
        catBucket.currentMonthRealCents,
        effectiveCents,
      );

      if (isOutlier) {
        totalBucket.currentMonthOutliersCents = safeAdd(
          totalBucket.currentMonthOutliersCents,
          effectiveCents,
        );
        catBucket.currentMonthOutliersCents = safeAdd(
          catBucket.currentMonthOutliersCents,
          effectiveCents,
        );
      } else {
        totalBucket.currentMonthRoutineCents = safeAdd(
          totalBucket.currentMonthRoutineCents,
          effectiveCents,
        );
        catBucket.currentMonthRoutineCents = safeAdd(
          catBucket.currentMonthRoutineCents,
          effectiveCents,
        );
      }
    }
  }

  const monthsUsed = activeMonthsInWindow.size;
  const consolidated = finalizeBucket(totalBucket, windowMonthKeys, monthsUsed);

  const byCategory: Record<string, CategorySixMonthAverage> = {};
  const categoriesList: CategorySixMonthAverage[] = [];

  for (const [categoryId, bucket] of categoryBuckets.entries()) {
    const finalized: CategorySixMonthAverage = Object.freeze({
      ...finalizeBucket(bucket, windowMonthKeys, monthsUsed),
      categoryId,
      categoryName: categoryNamesById[categoryId] ?? categoryId,
    });
    byCategory[categoryId] = finalized;
    categoriesList.push(finalized);
  }

  categoriesList.sort(
    (a, b) =>
      b.currentMonthRealCents - a.currentMonthRealCents ||
      b.routineAverageCents - a.routineAverageCents ||
      a.categoryName.localeCompare(b.categoryName, 'pt-BR'),
  );

  return Object.freeze({
    referenceMonthKey,
    scope,
    windowMonthKeys: Object.freeze([...windowMonthKeys]),
    monthsUsed,
    consolidated,
    byCategory: Object.freeze(byCategory),
    categoriesList: Object.freeze(categoriesList),
  });
}

// ============================================================================
// PILAR 2 · GASTO PROGRAMADO (PREVISTO VS. VALOR CONFIRMADO VS. PULOU ESTE MÊS)
// ============================================================================

export function buildPlannedExpenseKey(
  ruleId: string,
  monthKey: MonthKey,
): string {
  return `${ruleId.trim()}:${monthKey.trim()}`;
}

export interface UpsertPlannedExpenseInput {
  ruleId: string;
  monthKey: MonthKey;
  status: PlannedExpenseStatus;
  estimatedAmountCents: Cents;
  confirmedAmountCents?: Cents;
  linkedTransactionId?: string | null;
  confirmedAtDateLocal?: ISODate | null;
  note?: string;
}

/**
 * Registra ou atualiza de forma idempotente o status mensal de um gasto programado.
 */
export function upsertPlannedExpenseConfirmation(
  existing: Record<string, PlannedExpenseConfirmation> | undefined,
  input: UpsertPlannedExpenseInput,
): Record<string, PlannedExpenseConfirmation> {
  const ruleId = input.ruleId.trim();
  const monthKey = input.monthKey.trim();
  const key = buildPlannedExpenseKey(ruleId, monthKey);
  const estimatedAmountCents = toNonNegativeIntCents(input.estimatedAmountCents);

  const entry: PlannedExpenseConfirmation = {
    key,
    ruleId,
    monthKey,
    status: input.status,
    estimatedAmountCents,
  };

  if (input.status === 'confirmed') {
    entry.confirmedAmountCents = toNonNegativeIntCents(
      input.confirmedAmountCents ?? estimatedAmountCents,
    );
    entry.linkedTransactionId = input.linkedTransactionId ?? null;
    entry.confirmedAtDateLocal = sanitizeLocalDateOrNull(input.confirmedAtDateLocal);
  } else {
    entry.linkedTransactionId = null;
    entry.confirmedAtDateLocal = null;
  }

  const trimmedNote = input.note?.trim();
  if (trimmedNote) {
    entry.note = trimmedNote;
  }

  return {
    ...(existing ?? {}),
    [key]: entry,
  };
}

export function skipPlannedExpenseForMonth(
  existing: Record<string, PlannedExpenseConfirmation> | undefined,
  params: {
    ruleId: string;
    monthKey: MonthKey;
    estimatedAmountCents: Cents;
    note?: string;
  },
): Record<string, PlannedExpenseConfirmation> {
  return upsertPlannedExpenseConfirmation(existing, {
    ruleId: params.ruleId,
    monthKey: params.monthKey,
    status: 'skipped',
    estimatedAmountCents: params.estimatedAmountCents,
    note: params.note,
  });
}

export interface PlannedExpenseItemSummary {
  key: string;
  ruleId: string;
  source: 'recurring_rule' | 'fixed_bill';
  title: string;
  categoryId: string;
  status: PlannedExpenseStatus;
  statusLabelPtBr: string;
  estimatedAmountCents: Cents;
  confirmedAmountCents: Cents | null;
  /** Valor considerado no mês: 0 se pulou, confirmado se confirmou, previsto se estimado. */
  effectiveAmountCents: Cents;
  /** Diferença do previsto = confirmado - previsto (quando confirmado; senão 0). */
  deltaFromEstimatedCents: Cents;
  deltaFromEstimatedPctBps: number | null;
  deltaLabelPtBr: string;
  linkedTransactionId: string | null;
  confirmedAtDateLocal: ISODate | null;
  note?: string;
}

export interface PlannedExpenseMonthSummary {
  targetMonth: MonthKey;
  scope: ViewScope;
  items: readonly PlannedExpenseItemSummary[];
  estimatedCount: number;
  confirmedCount: number;
  skippedCount: number;
  /** Soma dos previstos de itens NÃO pulados. */
  totalEstimatedCents: Cents;
  /** Soma dos previstos incluindo itens pulados (informativo). */
  allEstimatedIncludingSkippedCents: Cents;
  /** Soma dos valores confirmados (status === 'confirmed'). */
  totalConfirmedCents: Cents;
  /** Soma dos valores previstos ainda não confirmados (status === 'estimated'). */
  pendingEstimatedCents: Cents;
  /** Soma efetiva do mês (confirmados + previstos pendentes). */
  totalEffectivePlannedCents: Cents;
  /** Soma das diferenças entre valor confirmado e valor previsto (apenas confirmados). */
  totalDeltaFromEstimatedCents: Cents;
  helperNotePtBr: string;
}

export interface BuildPlannedExpenseMonthParams {
  recurringRules?: readonly RecurringRule[];
  fixedBills?: readonly FixedBill[];
  transactions: readonly Transaction[];
  confirmations?: Record<string, PlannedExpenseConfirmation>;
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
}

function getPlannedStatusLabelPtBr(status: PlannedExpenseStatus): string {
  switch (status) {
    case 'confirmed':
      return SPENDING_TRUTH_COPY.confirmedValue;
    case 'skipped':
      return SPENDING_TRUTH_COPY.skippedThisMonth;
    default:
      return SPENDING_TRUTH_COPY.estimatedValue;
  }
}

function getDeltaLabelPtBr(
  status: PlannedExpenseStatus,
  deltaCents: Cents,
): string {
  if (status === 'skipped') return 'Pulou este mês';
  if (status === 'estimated') return 'Aguardando confirmação';
  if (deltaCents === 0) return 'Igual ao previsto';
  return deltaCents > 0 ? 'Acima do previsto' : 'Abaixo do previsto';
}

/**
 * Consolida os gastos programados do mês reaproveitando `recurringRules` e `fixedBills`
 * existentes — sem criar nenhum sistema paralelo de contas fixas.
 */
export function buildPlannedExpenseMonthSummary(
  params: BuildPlannedExpenseMonthParams,
): PlannedExpenseMonthSummary {
  const {
    recurringRules = [],
    fixedBills = [],
    transactions,
    confirmations = {},
    targetMonth,
    scope,
    household,
  } = params;

  const items: PlannedExpenseItemSummary[] = [];
  const coveredNormalizedTitles = new Set<string>();

  const linkedTxByRuleId = new Map<string, Transaction>();
  for (const tx of transactions) {
    if (
      tx.type === 'expense' &&
      tx.monthKey === targetMonth &&
      tx.recurringRuleId
    ) {
      linkedTxByRuleId.set(tx.recurringRuleId, tx);
    }
  }

  // 1. Regras recorrentes de despesa fixas/variáveis
  for (const rule of recurringRules) {
    if (!rule.active || rule.kind !== 'fixed_expense') continue;
    const rawEstimated = toNonNegativeIntCents(rule.amountCents);
    const scopedEstimated = toNonNegativeIntCents(
      resolveAmountForScope(rawEstimated, rule.scope, rule.categoryId, scope, household),
    );
    if (scopedEstimated <= 0 && !confirmations[buildPlannedExpenseKey(rule.id, targetMonth)]) {
      continue;
    }

    coveredNormalizedTitles.add(rule.title.trim().toLowerCase());
    const key = buildPlannedExpenseKey(rule.id, targetMonth);
    const confirmation = confirmations[key];
    const autoLinkedTx = linkedTxByRuleId.get(rule.id);

    const status: PlannedExpenseStatus = confirmation
      ? confirmation.status
      : autoLinkedTx
        ? 'confirmed'
        : 'estimated';

    const estimatedAmountCents = confirmation
      ? toNonNegativeIntCents(
          resolveAmountForScope(
            confirmation.estimatedAmountCents,
            rule.scope,
            rule.categoryId,
            scope,
            household,
          ),
        )
      : scopedEstimated;

    const confirmedAmountCents =
      status === 'confirmed'
        ? confirmation?.confirmedAmountCents !== undefined
          ? toNonNegativeIntCents(
              resolveAmountForScope(
                confirmation.confirmedAmountCents,
                rule.scope,
                rule.categoryId,
                scope,
                household,
              ),
            )
          : autoLinkedTx
            ? toNonNegativeIntCents(
                resolveTransactionEffectiveAmountForScope(
                  autoLinkedTx,
                  scope,
                  household,
                ),
              )
            : estimatedAmountCents
        : null;

    const effectiveAmountCents =
      status === 'skipped'
        ? 0
        : status === 'confirmed'
          ? (confirmedAmountCents ?? 0)
          : estimatedAmountCents;

    const deltaFromEstimatedCents =
      status === 'confirmed'
        ? toSafeIntCents(
            safeSub(confirmedAmountCents ?? 0, estimatedAmountCents),
          )
        : 0;

    items.push(
      Object.freeze({
        key,
        ruleId: rule.id,
        source: 'recurring_rule',
        title: rule.title,
        categoryId: rule.categoryId,
        status,
        statusLabelPtBr: getPlannedStatusLabelPtBr(status),
        estimatedAmountCents,
        confirmedAmountCents,
        effectiveAmountCents,
        deltaFromEstimatedCents,
        deltaFromEstimatedPctBps:
          status === 'confirmed'
            ? computePctBps(deltaFromEstimatedCents, estimatedAmountCents)
            : null,
        deltaLabelPtBr: getDeltaLabelPtBr(status, deltaFromEstimatedCents),
        linkedTransactionId:
          confirmation?.linkedTransactionId ?? autoLinkedTx?.id ?? null,
        confirmedAtDateLocal:
          sanitizeLocalDateOrNull(confirmation?.confirmedAtDateLocal) ??
          sanitizeLocalDateOrNull(autoLinkedTx?.date) ??
          null,
        ...(confirmation?.note ? { note: confirmation.note } : {}),
      }),
    );
  }

  // 2. Contas fixas que ainda não estejam cobertas por uma regra recorrente
  for (const bill of fixedBills) {
    if (coveredNormalizedTitles.has(bill.title.trim().toLowerCase())) {
      continue;
    }
    const key = buildPlannedExpenseKey(bill.id, targetMonth);
    const confirmation = confirmations[key];
    const billStatus = bill.statusByMonth[targetMonth];
    const scopedBillAmount = toNonNegativeIntCents(
      resolveAmountForScope(bill.amountCents, bill.scope, bill.categoryId, scope, household),
    );
    if (scopedBillAmount <= 0 && !confirmation) continue;

    const status: PlannedExpenseStatus = confirmation
      ? confirmation.status
      : billStatus === 'paid'
        ? 'confirmed'
        : 'estimated';

    const estimatedAmountCents = confirmation
      ? toNonNegativeIntCents(
          resolveAmountForScope(
            confirmation.estimatedAmountCents,
            bill.scope,
            bill.categoryId,
            scope,
            household,
          ),
        )
      : scopedBillAmount;

    const confirmedAmountCents =
      status === 'confirmed'
        ? confirmation?.confirmedAmountCents !== undefined
          ? toNonNegativeIntCents(
              resolveAmountForScope(
                confirmation.confirmedAmountCents,
                bill.scope,
                bill.categoryId,
                scope,
                household,
              ),
            )
          : estimatedAmountCents
        : null;

    const effectiveAmountCents =
      status === 'skipped'
        ? 0
        : status === 'confirmed'
          ? (confirmedAmountCents ?? 0)
          : estimatedAmountCents;

    const deltaFromEstimatedCents =
      status === 'confirmed'
        ? toSafeIntCents(
            safeSub(confirmedAmountCents ?? 0, estimatedAmountCents),
          )
        : 0;

    items.push(
      Object.freeze({
        key,
        ruleId: bill.id,
        source: 'fixed_bill',
        title: bill.title,
        categoryId: bill.categoryId,
        status,
        statusLabelPtBr: getPlannedStatusLabelPtBr(status),
        estimatedAmountCents,
        confirmedAmountCents,
        effectiveAmountCents,
        deltaFromEstimatedCents,
        deltaFromEstimatedPctBps:
          status === 'confirmed'
            ? computePctBps(deltaFromEstimatedCents, estimatedAmountCents)
            : null,
        deltaLabelPtBr: getDeltaLabelPtBr(status, deltaFromEstimatedCents),
        linkedTransactionId: confirmation?.linkedTransactionId ?? null,
        confirmedAtDateLocal: sanitizeLocalDateOrNull(
          confirmation?.confirmedAtDateLocal,
        ),
        ...(confirmation?.note ? { note: confirmation.note } : {}),
      }),
    );
  }

  let estimatedCount = 0;
  let confirmedCount = 0;
  let skippedCount = 0;
  let totalEstimatedCents = 0;
  let allEstimatedIncludingSkippedCents = 0;
  let totalConfirmedCents = 0;
  let pendingEstimatedCents = 0;
  let totalDeltaFromEstimatedCents = 0;

  for (const item of items) {
    allEstimatedIncludingSkippedCents = safeAdd(
      allEstimatedIncludingSkippedCents,
      item.estimatedAmountCents,
    );
    if (item.status === 'skipped') {
      skippedCount += 1;
      continue;
    }
    totalEstimatedCents = safeAdd(totalEstimatedCents, item.estimatedAmountCents);
    if (item.status === 'confirmed') {
      confirmedCount += 1;
      totalConfirmedCents = safeAdd(
        totalConfirmedCents,
        item.confirmedAmountCents ?? 0,
      );
      totalDeltaFromEstimatedCents = safeAdd(
        totalDeltaFromEstimatedCents,
        item.deltaFromEstimatedCents,
      );
    } else {
      estimatedCount += 1;
      pendingEstimatedCents = safeAdd(
        pendingEstimatedCents,
        item.estimatedAmountCents,
      );
    }
  }

  const totalEffectivePlannedCents = safeAdd(
    totalConfirmedCents,
    pendingEstimatedCents,
  );

  const helperNotePtBr =
    items.length === 0
      ? 'Nenhum gasto programado para este mês ainda.'
      : estimatedCount === 0
        ? 'Todos os gastos programados deste mês já foram revisados.'
        : `${estimatedCount} gasto(s) programado(s) aguardando confirmação do valor real.`;

  return Object.freeze({
    targetMonth,
    scope,
    items: Object.freeze(items),
    estimatedCount,
    confirmedCount,
    skippedCount,
    totalEstimatedCents,
    allEstimatedIncludingSkippedCents,
    totalConfirmedCents,
    pendingEstimatedCents,
    totalEffectivePlannedCents,
    totalDeltaFromEstimatedCents,
    helperNotePtBr,
  });
}

// ============================================================================
// PILAR 3 · GUARDADO PARA FATURA (COBERTURA SEM DUPLA CONTAGEM)
// ============================================================================

export function buildInvoiceReserveKey(
  creditCardId: string | 'all',
  monthKey: MonthKey,
): string {
  return `${creditCardId.trim()}:${monthKey.trim()}`;
}

export interface UpsertInvoiceReserveInput {
  creditCardId: string | 'all';
  monthKey: MonthKey;
  mode: InvoiceReserveMode;
  reservedAmountCents: Cents;
  linkedAccountId?: string | null;
  updatedAtDateLocal?: ISODate | null;
}

/**
 * Registra ou atualiza de forma idempotente o valor separado em "Guardado para fatura".
 */
export function upsertInvoiceReserve(
  existing: Record<string, InvoiceReserveEntry> | undefined,
  input: UpsertInvoiceReserveInput,
): Record<string, InvoiceReserveEntry> {
  const creditCardId = input.creditCardId.trim() || 'all';
  const monthKey = input.monthKey.trim();
  const key = buildInvoiceReserveKey(creditCardId, monthKey);
  const safeReserved =
    input.mode === 'off' ? 0 : toNonNegativeIntCents(input.reservedAmountCents);

  const entry: InvoiceReserveEntry = {
    key,
    creditCardId,
    monthKey,
    mode: input.mode,
    reservedAmountCents: safeReserved,
    linkedAccountId: input.linkedAccountId ?? null,
    updatedAtDateLocal: sanitizeLocalDateOrNull(input.updatedAtDateLocal),
  };

  return {
    ...(existing ?? {}),
    [key]: entry,
  };
}

export interface CardInvoiceReserveItem {
  key: string;
  creditCardId: string;
  cardName: string;
  monthKey: MonthKey;
  mode: InvoiceReserveMode;
  totalInvoiceCents: Cents;
  configuredReserveCents: Cents;
  effectiveReservedCents: Cents;
  excessReservedCents: Cents;
  remainingToCoverCents: Cents;
  coverageBps: number;
  isFullyCovered: boolean;
  linkedAccountId: string | null;
  linkedAccountIsVault: boolean;
  statusLabelPtBr: string;
}

export interface InvoiceReserveSummary {
  targetMonth: MonthKey;
  scope: ViewScope;
  cards: readonly CardInvoiceReserveItem[];
  totalInvoiceCents: Cents;
  configuredReserveCents: Cents;
  effectiveReservedCents: Cents;
  excessReservedCents: Cents;
  /** Parcela da fatura que ainda não está separada em "Guardado para fatura". */
  remainingToCoverCents: Cents;
  coverageBps: number;
  isFullyCovered: boolean;
  /**
   * Garantia explícita contra dupla contagem no Livre Hoje:
   * - Como `Livre Hoje` já subtrai a fatura inteira (`currentInvoiceTotalCents`),
   *   `safeToSpendExtraDeductionCents` é SEMPRE `0`.
   * - Se o valor guardado estiver em uma conta-cofre excluída do caixa inicial,
   *   ele é exposto em `vaultCoverageCreditCents` para transparência futura.
   */
  safeToSpendExtraDeductionCents: 0;
  vaultCoverageCreditCents: Cents;
  isDoubleCountingBlocked: true;
  statusLabelPtBr: string;
  helperNotePtBr: string;
}

export interface BuildInvoiceReserveSummaryParams {
  creditCards: readonly CreditCard[];
  accounts?: readonly BankAccount[];
  transactions: readonly Transaction[];
  installments: readonly InstallmentPurchase[];
  invoiceReserves?: Record<string, InvoiceReserveEntry>;
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
}

function resolveReserveStatusLabel(
  invoiceCents: Cents,
  effectiveReservedCents: Cents,
  mode: InvoiceReserveMode,
): string {
  if (invoiceCents <= 0) return 'Sem fatura aberta neste mês';
  if (mode === 'off' || effectiveReservedCents <= 0) {
    return 'Sem valor separado para fatura';
  }
  if (effectiveReservedCents >= invoiceCents) {
    return 'Fatura totalmente coberta';
  }
  return 'Cobertura parcial da fatura';
}

/**
 * Calcula a cobertura de "Guardado para fatura" por cartão e no consolidado.
 * Conserva sempre: `effectiveReservedCents + remainingToCoverCents === totalInvoiceCents`.
 */
export function buildInvoiceReserveSummary(
  params: BuildInvoiceReserveSummaryParams,
): InvoiceReserveSummary {
  const {
    creditCards,
    accounts = [],
    transactions,
    installments,
    invoiceReserves = {},
    targetMonth,
    scope,
    household,
  } = params;

  const vaultAccountIds = new Set(
    accounts.filter((a) => a.isVaultAccount).map((a) => a.id),
  );

  const cardItems: CardInvoiceReserveItem[] = [];
  let totalInvoiceCents = 0;
  let configuredReserveCents = 0;
  let effectiveReservedCents = 0;
  let excessReservedCents = 0;
  let vaultCoverageCreditCents = 0;

  for (const card of creditCards) {
    const tripartite = buildInvoiceTripartiteSummary({
      creditCards: [...creditCards],
      transactions: [...transactions],
      installments: [...installments],
      targetMonth,
      scope,
      household,
      creditCardId: card.id,
    });
    const cardInvoiceCents = toNonNegativeIntCents(tripartite.totalInvoiceCents);
    const key = buildInvoiceReserveKey(card.id, targetMonth);
    const entry = invoiceReserves[key];
    const mode: InvoiceReserveMode = entry?.mode ?? 'off';
    const rawReserve =
      mode === 'off'
        ? 0
        : mode === 'full'
          ? entry?.reservedAmountCents !== undefined && entry.reservedAmountCents > 0
            ? toNonNegativeIntCents(entry.reservedAmountCents)
            : cardInvoiceCents
          : toNonNegativeIntCents(entry?.reservedAmountCents ?? 0);

    const effective = Math.min(cardInvoiceCents, rawReserve);
    const excess = Math.max(0, safeSub(rawReserve, cardInvoiceCents));
    const remaining = Math.max(0, safeSub(cardInvoiceCents, effective));
    const coverageBps =
      cardInvoiceCents > 0
        ? (computePctBps(effective, cardInvoiceCents) ?? 0)
        : 10_000;
    const linkedAccountId = entry?.linkedAccountId ?? null;
    const linkedAccountIsVault = Boolean(
      linkedAccountId && vaultAccountIds.has(linkedAccountId),
    );

    if (linkedAccountIsVault && effective > 0) {
      vaultCoverageCreditCents = safeAdd(vaultCoverageCreditCents, effective);
    }

    totalInvoiceCents = safeAdd(totalInvoiceCents, cardInvoiceCents);
    configuredReserveCents = safeAdd(configuredReserveCents, rawReserve);
    effectiveReservedCents = safeAdd(effectiveReservedCents, effective);
    excessReservedCents = safeAdd(excessReservedCents, excess);

    cardItems.push(
      Object.freeze({
        key,
        creditCardId: card.id,
        cardName: card.name,
        monthKey: targetMonth,
        mode,
        totalInvoiceCents: cardInvoiceCents,
        configuredReserveCents: rawReserve,
        effectiveReservedCents: effective,
        excessReservedCents: excess,
        remainingToCoverCents: remaining,
        coverageBps,
        isFullyCovered: cardInvoiceCents === 0 || effective >= cardInvoiceCents,
        linkedAccountId,
        linkedAccountIsVault,
        statusLabelPtBr: resolveReserveStatusLabel(
          cardInvoiceCents,
          effective,
          mode,
        ),
      }),
    );
  }

  // Suporte opcional a uma reserva consolidada (`all:${monthKey}`) quando não há reserva por cartão
  const globalEntry = invoiceReserves[buildInvoiceReserveKey('all', targetMonth)];
  if (
    globalEntry &&
    globalEntry.mode !== 'off' &&
    configuredReserveCents === 0 &&
    totalInvoiceCents > 0
  ) {
    const rawGlobal =
      globalEntry.mode === 'full' && globalEntry.reservedAmountCents <= 0
        ? totalInvoiceCents
        : toNonNegativeIntCents(globalEntry.reservedAmountCents);
    configuredReserveCents = rawGlobal;
    effectiveReservedCents = Math.min(totalInvoiceCents, rawGlobal);
    excessReservedCents = Math.max(0, safeSub(rawGlobal, totalInvoiceCents));
    if (
      globalEntry.linkedAccountId &&
      vaultAccountIds.has(globalEntry.linkedAccountId)
    ) {
      vaultCoverageCreditCents = effectiveReservedCents;
    }
  }

  const remainingToCoverCents = Math.max(
    0,
    safeSub(totalInvoiceCents, effectiveReservedCents),
  );
  const coverageBps =
    totalInvoiceCents > 0
      ? (computePctBps(effectiveReservedCents, totalInvoiceCents) ?? 0)
      : 10_000;
  const isFullyCovered =
    totalInvoiceCents === 0 || effectiveReservedCents >= totalInvoiceCents;

  const overallMode: InvoiceReserveMode =
    effectiveReservedCents <= 0
      ? 'off'
      : isFullyCovered
        ? 'full'
        : 'partial';

  const statusLabelPtBr = resolveReserveStatusLabel(
    totalInvoiceCents,
    effectiveReservedCents,
    overallMode,
  );

  const helperNotePtBr =
    totalInvoiceCents <= 0
      ? 'Nenhuma fatura aberta para cobrir neste mês.'
      : isFullyCovered
        ? 'A fatura do mês já está protegida sem descontar em dobro do Livre Hoje.'
        : 'O valor guardado para fatura ajuda a acompanhar a cobertura sem descontar em dobro do Livre Hoje.';

  return Object.freeze({
    targetMonth,
    scope,
    cards: Object.freeze(cardItems),
    totalInvoiceCents,
    configuredReserveCents,
    effectiveReservedCents,
    excessReservedCents,
    remainingToCoverCents,
    coverageBps,
    isFullyCovered,
    safeToSpendExtraDeductionCents: 0 as const,
    vaultCoverageCreditCents,
    isDoubleCountingBlocked: true as const,
    statusLabelPtBr,
    helperNotePtBr,
  });
}
