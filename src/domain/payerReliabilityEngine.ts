/**
 * Motor Puro de Pagadores e Atrasos (Etapa V3-13 · Protocolo 22).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro e determinístico: zero React, zero DOM, zero Firebase, zero IA.
 * - Valores monetários sempre em centavos inteiros (`Cents`) sem `NaN`, `Infinity` ou `-0`.
 * - Datas estritamente no calendário local `AAAA-MM-DD` (reaproveita `upcomingAndAlertsEngine`).
 * - Nenhuma entrada é mutada (seguro sob `Object.freeze` profundo).
 * - Lei de Honestidade de Caixa: plantões agendados, realizados a receber, em atraso,
 *   com saldo parcial aberto ou em contestação NUNCA entram no Livre Hoje (`safeToSpendImpactCents === 0`).
 * - Anti-viés estatístico: pagadores com menos de 3 eventos encerrados/vencidos ficam
 *   estritamente em `tier: 'insufficient_history'` e `reliabilityScore: null`.
 */

import type {
  Cents,
  HouseholdSettings,
  ISODate,
  MedicalShift,
  MonthKey,
  PayerReliabilityTier,
  Pot,
  PotMovement,
  ShiftPaymentEntry,
} from '../types/finance';
import { formatBRL, safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { evaluateProtocolXStatus } from './shieldEngine';
import { resolveShiftExpectedNetCents } from './shiftsEngine';
import { calculateShiftNetBreakdown } from './taxShiftEngine';
import {
  addLocalDays,
  diffLocalDays,
  parseLocalDateParts,
} from './upcomingAndAlertsEngine';

// ============================================================================
// CONSTANTES & NORMALIZADORES PUROS
// ============================================================================

export const DEFAULT_MIN_HISTORY_COUNT = 3;
export const MAX_FORECAST_LAG_DAYS = 180;

export const PAYER_RELIABILITY_TIER_LABELS: Readonly<Record<PayerReliabilityTier, string>> =
  Object.freeze({
    high: 'Alta',
    watch: 'Atenção',
    risk: 'Risco de atraso',
    insufficient_history: 'Sem histórico suficiente',
  });

export type ShiftReceivableBucket =
  | 'paid_on_time'
  | 'paid_late'
  | 'overdue'
  | 'partial'
  | 'disputed'
  | 'pending_future'
  | 'cancelled';

export type PayerConfidenceBand = 'insufficient' | 'low' | 'medium' | 'high';

export type ForecastBucketId = '0_15' | '16_30' | '31_60' | 'over_60' | 'uncertain';

function normalizeZero(n: number): number {
  return n === 0 || Object.is(n, -0) ? 0 : n;
}

function toNonNegativeIntCents(value: unknown): Cents {
  const n = Math.round(sanitizeNumber(value, 0));
  return n > 0 ? normalizeZero(n) : 0;
}

function clampInt(value: number, min: number, max: number): number {
  const rounded = Math.round(sanitizeNumber(value, 0));
  if (rounded < min) return min;
  if (rounded > max) return max;
  return normalizeZero(rounded);
}

export function isValidLocalDate(value: string | undefined | null): value is ISODate {
  if (typeof value !== 'string') return false;
  return parseLocalDateParts(value) !== null;
}

export function formatLocalDatePtBr(isoDate: ISODate | null | undefined): string {
  if (!isoDate) return '—';
  const parts = parseLocalDateParts(isoDate);
  if (!parts) return isoDate;
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${String(parts.year).padStart(4, '0')}`;
}

export function normalizePayerKey(rawName: string | undefined | null): string {
  if (typeof rawName !== 'string') return 'pagador_nao_informado';
  const stripped = rawName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return stripped.length > 0 ? stripped : 'pagador_nao_informado';
}

function computeIntegerMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return normalizeZero(Math.round(sorted[mid]));
  }
  return normalizeZero(Math.round((sorted[mid - 1] + sorted[mid]) / 2));
}

function sanitizePartialPayments(
  partialPayments: readonly ShiftPaymentEntry[] | undefined,
): ShiftPaymentEntry[] {
  if (!Array.isArray(partialPayments)) return [];
  const valid: ShiftPaymentEntry[] = [];
  for (const entry of partialPayments) {
    if (!entry || typeof entry !== 'object') continue;
    const amountCents = toNonNegativeIntCents(entry.amountCents);
    if (amountCents <= 0) continue;
    if (!isValidLocalDate(entry.receivedDateLocal)) continue;
    valid.push({
      id: typeof entry.id === 'string' ? entry.id : '',
      amountCents,
      receivedDateLocal: entry.receivedDateLocal.trim(),
      ...(entry.targetAccountId ? { targetAccountId: entry.targetAccountId } : {}),
      ...(entry.note ? { note: entry.note } : {}),
    });
  }
  return valid;
}

// ============================================================================
// 1. RESOLUÇÃO DE ESTADO DO RECEBÍVEL
// ============================================================================

export interface ShiftTaxRuleOverride {
  taxRate?: number;
}

export interface ShiftReceivableState {
  shiftId: string;
  payerKey: string;
  payerName: string;
  shiftDateLocal: ISODate;
  expectedPaymentDateLocal: ISODate | null;
  actualPaymentDateLocal: ISODate | null;
  promisedPaymentDateLocal: ISODate | null;
  bucket: ShiftReceivableBucket;
  grossAmountCents: Cents;
  taxReservedCents: Cents;
  deductionsOrGlosasCents: Cents;
  netExpectedCents: Cents;
  receivedCents: Cents;
  remainingCents: Cents;
  partialPaymentsCount: number;
  rawPartialSumCents: Cents;
  hasOverpaymentAttempt: boolean;
  delayDays: number | null;
  daysOverdue: number;
  isOverdue: boolean;
  isDisputed: boolean;
  countsTowardPayerDelayStats: boolean;
  invoiceOrGuideRef: string | null;
  disputeNote: string | null;
  safeToSpendImpactCents: 0;
}

export function resolveShiftReceivableState(
  shift: MedicalShift,
  todayLocal: ISODate,
  taxRule?: ShiftTaxRuleOverride,
): ShiftReceivableState {
  const safeToday = isValidLocalDate(todayLocal) ? todayLocal.trim() : shift.date;
  const payerName =
    typeof shift.hospitalName === 'string' && shift.hospitalName.trim().length > 0
      ? shift.hospitalName.trim()
      : 'Pagador não informado';
  const payerKey = normalizePayerKey(payerName);

  const grossAmountCents = toNonNegativeIntCents(shift.grossAmountCents);
  const deductionsOrGlosasCents = toNonNegativeIntCents(shift.deductionsOrGlosasCents);

  let taxReservedCents = toNonNegativeIntCents(shift.taxReservedCents);
  let netExpectedCents: Cents;

  if (taxRule && typeof taxRule.taxRate === 'number' && Number.isFinite(taxRule.taxRate)) {
    const breakdown = calculateShiftNetBreakdown({
      grossAmountCents,
      durationHours: Math.max(0, sanitizeNumber(shift.durationHours, 12)),
      taxRate: Math.max(0, Math.min(1, taxRule.taxRate)),
      deductionsOrGlosasCents,
    });
    taxReservedCents = toNonNegativeIntCents(breakdown.taxReservedCents);
    netExpectedCents = toNonNegativeIntCents(breakdown.netAmountCents);
  } else {
    netExpectedCents = toNonNegativeIntCents(resolveShiftExpectedNetCents(shift));
  }

  const expectedPaymentDateLocal = isValidLocalDate(shift.expectedPaymentDate)
    ? shift.expectedPaymentDate.trim()
    : null;
  const actualPaymentDateLocal = isValidLocalDate(shift.actualPaymentDate)
    ? shift.actualPaymentDate.trim()
    : null;
  const promisedPaymentDateLocal = isValidLocalDate(shift.promisedPaymentDateLocal)
    ? shift.promisedPaymentDateLocal.trim()
    : null;

  const disputeNote =
    typeof shift.disputeNote === 'string' && shift.disputeNote.trim().length > 0
      ? shift.disputeNote.trim()
      : null;
  const invoiceOrGuideRef =
    typeof shift.invoiceOrGuideRef === 'string' && shift.invoiceOrGuideRef.trim().length > 0
      ? shift.invoiceOrGuideRef.trim()
      : null;

  const validPartials = sanitizePartialPayments(shift.partialPayments);
  const rawPartialSumCents = validPartials.reduce(
    (acc, entry) => safeAdd(acc, entry.amountCents),
    0,
  );

  const rawStatus = shift.status as string;
  const isCancelled = rawStatus === 'cancelled';
  const isPaidReconciled = rawStatus === 'paid_reconciled';
  const isScheduled = rawStatus === 'scheduled';

  let rawReceivedCents = 0;
  if (isPaidReconciled) {
    rawReceivedCents =
      typeof shift.netReceivedCents === 'number' && Number.isFinite(shift.netReceivedCents)
        ? toNonNegativeIntCents(shift.netReceivedCents)
        : Math.max(netExpectedCents, rawPartialSumCents);
  } else if (!isCancelled) {
    rawReceivedCents = rawPartialSumCents;
  }

  const hasOverpaymentAttempt =
    !isCancelled && netExpectedCents >= 0 && rawReceivedCents > netExpectedCents;
  const receivedCents = isCancelled
    ? 0
    : Math.min(netExpectedCents, rawReceivedCents);
  const remainingCents = isCancelled
    ? 0
    : Math.max(0, safeSub(netExpectedCents, receivedCents));

  const pastExpectedDays =
    expectedPaymentDateLocal !== null
      ? diffLocalDays(expectedPaymentDateLocal, safeToday)
      : 0;
  const isPastExpected = expectedPaymentDateLocal !== null && pastExpectedDays > 0;

  let bucket: ShiftReceivableBucket;
  let delayDays: number | null = null;
  let daysOverdue = 0;
  let isOverdue = false;
  let isDisputed = false;
  let countsTowardPayerDelayStats = false;

  if (isCancelled) {
    bucket = 'cancelled';
  } else if (isPaidReconciled) {
    const computedDelay =
      expectedPaymentDateLocal !== null && actualPaymentDateLocal !== null
        ? diffLocalDays(expectedPaymentDateLocal, actualPaymentDateLocal)
        : 0;
    delayDays = normalizeZero(computedDelay);
    bucket = computedDelay > 0 ? 'paid_late' : 'paid_on_time';
    countsTowardPayerDelayStats = true;
  } else if (disputeNote !== null) {
    isDisputed = true;
    bucket = 'disputed';
    if (isPastExpected) {
      isOverdue = true;
      daysOverdue = normalizeZero(pastExpectedDays);
      delayDays = normalizeZero(pastExpectedDays);
      countsTowardPayerDelayStats = true;
    }
  } else if (receivedCents > 0 && remainingCents > 0) {
    bucket = 'partial';
    if (isPastExpected) {
      isOverdue = true;
      daysOverdue = normalizeZero(pastExpectedDays);
      delayDays = normalizeZero(pastExpectedDays);
      countsTowardPayerDelayStats = true;
    }
  } else if (isScheduled) {
    bucket = 'pending_future';
  } else if (isPastExpected) {
    bucket = 'overdue';
    isOverdue = true;
    daysOverdue = normalizeZero(pastExpectedDays);
    delayDays = normalizeZero(pastExpectedDays);
    countsTowardPayerDelayStats = true;
  } else {
    bucket = 'pending_future';
  }

  return Object.freeze({
    shiftId: shift.id,
    payerKey,
    payerName,
    shiftDateLocal: shift.date,
    expectedPaymentDateLocal,
    actualPaymentDateLocal,
    promisedPaymentDateLocal,
    bucket,
    grossAmountCents,
    taxReservedCents,
    deductionsOrGlosasCents,
    netExpectedCents,
    receivedCents,
    remainingCents,
    partialPaymentsCount: validPartials.length,
    rawPartialSumCents,
    hasOverpaymentAttempt,
    delayDays,
    daysOverdue,
    isOverdue,
    isDisputed,
    countsTowardPayerDelayStats,
    invoiceOrGuideRef,
    disputeNote,
    safeToSpendImpactCents: 0 as const,
  });
}

// ============================================================================
// 2. PERFIL DE CONFIABILIDADE DO PAGADOR (ANTI-VIÉS < 3 EVENTOS)
// ============================================================================

export interface ComputePayerProfilesOptions {
  minHistoryCount?: number;
}

export interface PayerReliabilityProfile {
  payerKey: string;
  displayName: string;
  totalShiftsCount: number;
  settledOrDueCount: number;
  paidOnTimeCount: number;
  paidLateCount: number;
  overdueCount: number;
  partialCount: number;
  disputedCount: number;
  pendingFutureCount: number;
  cancelledCount: number;
  totalExpectedNetCents: Cents;
  totalReceivedCents: Cents;
  totalRemainingCents: Cents;
  overdueOpenCents: Cents;
  pendingOpenCents: Cents;
  partialOpenCents: Cents;
  disputedOpenCents: Cents;
  /** Taxa de pontualidade em bps (0..10000), ou null quando settledOrDueCount === 0. */
  onTimeRateBps: number | null;
  /** Taxa de atraso em bps (0..10000), ou null quando settledOrDueCount === 0. */
  lateRateBps: number | null;
  averageDelayDays: number;
  medianDelayDays: number;
  maxDelayDays: number;
  expectedLagDaysForForecast: number;
  confidenceBand: PayerConfidenceBand;
  /** Nota 0..100 apenas quando settledOrDueCount >= minHistoryCount; caso contrário null. */
  reliabilityScore: number | null;
  tier: PayerReliabilityTier;
  tierLabelPtBr: string;
  hasSufficientHistory: boolean;
}

function resolveConfidenceBand(
  settledOrDueCount: number,
  minHistoryCount: number,
): PayerConfidenceBand {
  if (settledOrDueCount < minHistoryCount) return 'insufficient';
  if (settledOrDueCount <= 5) return 'low';
  if (settledOrDueCount <= 11) return 'medium';
  return 'high';
}

function resolveReliabilityTier(
  settledOrDueCount: number,
  minHistoryCount: number,
  score: number | null,
  overdueCount: number,
  disputedCount: number,
): PayerReliabilityTier {
  if (settledOrDueCount < minHistoryCount || score === null) {
    return 'insufficient_history';
  }
  if (score >= 80 && overdueCount === 0 && disputedCount === 0) {
    return 'high';
  }
  if (score >= 55 && overdueCount <= 1) {
    return 'watch';
  }
  return 'risk';
}

export function computePayerReliabilityProfiles(
  shifts: readonly MedicalShift[],
  todayLocal: ISODate,
  taxRulesByPayerOrShift?: Readonly<Record<string, ShiftTaxRuleOverride>>,
  options?: ComputePayerProfilesOptions,
): readonly PayerReliabilityProfile[] {
  const minHistoryCount = Math.max(
    1,
    Math.trunc(sanitizeNumber(options?.minHistoryCount, DEFAULT_MIN_HISTORY_COUNT)),
  );

  const grouped = new Map<
    string,
    {
      nameCounts: Map<string, number>;
      states: ShiftReceivableState[];
    }
  >();

  for (const shift of shifts) {
    const key = normalizePayerKey(shift.hospitalName);
    const rule =
      taxRulesByPayerOrShift?.[shift.id] ?? taxRulesByPayerOrShift?.[key];
    const state = resolveShiftReceivableState(shift, todayLocal, rule);
    const existing = grouped.get(key) ?? {
      nameCounts: new Map<string, number>(),
      states: [],
    };
    existing.states.push(state);
    existing.nameCounts.set(
      state.payerName,
      (existing.nameCounts.get(state.payerName) ?? 0) + 1,
    );
    grouped.set(key, existing);
  }

  const profiles: PayerReliabilityProfile[] = [];

  for (const [payerKey, bucket] of grouped.entries()) {
    let displayName = payerKey;
    let bestCount = -1;
    for (const [name, count] of bucket.nameCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        displayName = name;
      }
    }

    let paidOnTimeCount = 0;
    let paidLateCount = 0;
    let overdueCount = 0;
    let partialCount = 0;
    let disputedCount = 0;
    let pendingFutureCount = 0;
    let cancelledCount = 0;

    let totalExpectedNetCents = 0;
    let totalReceivedCents = 0;
    let totalRemainingCents = 0;
    let overdueOpenCents = 0;
    let pendingOpenCents = 0;
    let partialOpenCents = 0;
    let disputedOpenCents = 0;

    const observedDelays: number[] = [];

    for (const st of bucket.states) {
      if (st.bucket === 'cancelled') {
        cancelledCount += 1;
        continue;
      }

      totalExpectedNetCents = safeAdd(totalExpectedNetCents, st.netExpectedCents);
      totalReceivedCents = safeAdd(totalReceivedCents, st.receivedCents);
      totalRemainingCents = safeAdd(totalRemainingCents, st.remainingCents);

      switch (st.bucket) {
        case 'paid_on_time':
          paidOnTimeCount += 1;
          break;
        case 'paid_late':
          paidLateCount += 1;
          break;
        case 'overdue':
          overdueCount += 1;
          overdueOpenCents = safeAdd(overdueOpenCents, st.remainingCents);
          break;
        case 'partial':
          partialCount += 1;
          partialOpenCents = safeAdd(partialOpenCents, st.remainingCents);
          if (st.isOverdue) {
            overdueOpenCents = safeAdd(overdueOpenCents, st.remainingCents);
          }
          break;
        case 'disputed':
          disputedCount += 1;
          disputedOpenCents = safeAdd(disputedOpenCents, st.remainingCents);
          break;
        case 'pending_future':
          pendingFutureCount += 1;
          pendingOpenCents = safeAdd(pendingOpenCents, st.remainingCents);
          break;
      }

      if (st.countsTowardPayerDelayStats) {
        // Pagamentos adiantados contam como atraso 0 para não mascarar atrasos recorrentes
        observedDelays.push(Math.max(0, st.delayDays ?? 0));
      }
    }

    const settledOrDueCount = observedDelays.length;
    const onTimeRateBps =
      settledOrDueCount > 0
        ? clampInt((paidOnTimeCount * 10_000) / settledOrDueCount, 0, 10_000)
        : null;
    const lateRateBps =
      onTimeRateBps !== null ? normalizeZero(10_000 - onTimeRateBps) : null;

    const sumDelays = observedDelays.reduce((acc, d) => acc + d, 0);
    const averageDelayDays =
      settledOrDueCount > 0
        ? normalizeZero(Math.round(sumDelays / settledOrDueCount))
        : 0;
    const medianDelayDays = computeIntegerMedian(observedDelays);
    const maxDelayDays =
      observedDelays.length > 0 ? normalizeZero(Math.max(...observedDelays)) : 0;

    const confidenceBand = resolveConfidenceBand(settledOrDueCount, minHistoryCount);
    const hasSufficientHistory = settledOrDueCount >= minHistoryCount;

    let reliabilityScore: number | null = null;
    if (hasSufficientHistory && onTimeRateBps !== null) {
      const punctualityPts = (onTimeRateBps / 100) * 0.65;
      const delayPts = Math.max(0, 25 - Math.min(25, averageDelayDays));
      const openIssuePts = Math.max(
        0,
        10 - Math.min(10, overdueCount * 3 + disputedCount * 4),
      );
      reliabilityScore = clampInt(punctualityPts + delayPts + openIssuePts, 0, 100);
    }

    const tier = resolveReliabilityTier(
      settledOrDueCount,
      minHistoryCount,
      reliabilityScore,
      overdueCount,
      disputedCount,
    );

    const expectedLagDaysForForecast = hasSufficientHistory
      ? clampInt(
          Math.max(medianDelayDays, Math.round((medianDelayDays + averageDelayDays) / 2)),
          0,
          MAX_FORECAST_LAG_DAYS,
        )
      : 0;

    profiles.push(
      Object.freeze({
        payerKey,
        displayName,
        totalShiftsCount: bucket.states.length,
        settledOrDueCount,
        paidOnTimeCount,
        paidLateCount,
        overdueCount,
        partialCount,
        disputedCount,
        pendingFutureCount,
        cancelledCount,
        totalExpectedNetCents,
        totalReceivedCents,
        totalRemainingCents,
        overdueOpenCents,
        pendingOpenCents,
        partialOpenCents,
        disputedOpenCents,
        onTimeRateBps,
        lateRateBps,
        averageDelayDays,
        medianDelayDays,
        maxDelayDays,
        expectedLagDaysForForecast,
        confidenceBand,
        reliabilityScore,
        tier,
        tierLabelPtBr: PAYER_RELIABILITY_TIER_LABELS[tier],
        hasSufficientHistory,
      }),
    );
  }

  const tierRank: Record<PayerReliabilityTier, number> = {
    risk: 0,
    watch: 1,
    insufficient_history: 2,
    high: 3,
  };

  profiles.sort(
    (a, b) =>
      tierRank[a.tier] - tierRank[b.tier] ||
      b.overdueOpenCents - a.overdueOpenCents ||
      a.displayName.localeCompare(b.displayName, 'pt-BR'),
  );

  return Object.freeze(profiles);
}

// ============================================================================
// 3. PREVISÃO AJUSTADA POR RISCO (ISOLADA DO LIVRE HOJE)
// ============================================================================

export interface ForecastReceivableItem {
  shiftId: string;
  payerKey: string;
  payerName: string;
  originalExpectedDateLocal: ISODate | null;
  adjustedDateLocal: ISODate | null;
  lagDaysApplied: number;
  daysFromToday: number | null;
  remainingCents: Cents;
  bucketId: ForecastBucketId;
  sourceBucket: ShiftReceivableBucket;
  isGuaranteedCash: false;
  safeToSpendImpactCents: 0;
}

export interface ForecastBucketSummary {
  bucketId: ForecastBucketId;
  labelPtBr: string;
  count: number;
  amountCents: Cents;
}

export interface RiskAdjustedReceivablesForecast {
  todayLocal: ISODate;
  windowDays: number;
  isGuaranteedCash: false;
  safeToSpendImpactCents: 0;
  totalOpenReceivablesCents: Cents;
  withinWindowCents: Cents;
  uncertainOrDisputedCents: Cents;
  buckets: readonly ForecastBucketSummary[];
  items: readonly ForecastReceivableItem[];
}

const FORECAST_BUCKET_META: ReadonlyArray<{ id: ForecastBucketId; labelPtBr: string }> = [
  { id: '0_15', labelPtBr: '0–15 dias' },
  { id: '16_30', labelPtBr: '16–30 dias' },
  { id: '31_60', labelPtBr: '31–60 dias' },
  { id: 'over_60', labelPtBr: 'Mais de 60 dias' },
  { id: 'uncertain', labelPtBr: 'Sem previsão segura / contestado' },
];

export function buildRiskAdjustedReceivablesForecast(
  shifts: readonly MedicalShift[],
  profiles: readonly PayerReliabilityProfile[],
  todayLocal: ISODate,
  windowDays = 60,
): RiskAdjustedReceivablesForecast {
  const safeWindowDays = clampInt(windowDays, 1, 365);
  const profileByKey = new Map<string, PayerReliabilityProfile>();
  for (const profile of profiles) {
    profileByKey.set(profile.payerKey, profile);
  }

  const bucketAmounts: Record<ForecastBucketId, number> = {
    '0_15': 0,
    '16_30': 0,
    '31_60': 0,
    over_60: 0,
    uncertain: 0,
  };
  const bucketCounts: Record<ForecastBucketId, number> = {
    '0_15': 0,
    '16_30': 0,
    '31_60': 0,
    over_60: 0,
    uncertain: 0,
  };

  const items: ForecastReceivableItem[] = [];
  let totalOpenReceivablesCents = 0;
  let withinWindowCents = 0;

  for (const shift of shifts) {
    const state = resolveShiftReceivableState(shift, todayLocal);
    if (
      state.bucket === 'paid_on_time' ||
      state.bucket === 'paid_late' ||
      state.bucket === 'cancelled' ||
      state.remainingCents <= 0
    ) {
      continue;
    }

    const profile = profileByKey.get(state.payerKey);
    const lagDaysApplied = profile
      ? clampInt(profile.expectedLagDaysForForecast, 0, MAX_FORECAST_LAG_DAYS)
      : 0;

    const hasFuturePromise =
      state.promisedPaymentDateLocal !== null &&
      state.promisedPaymentDateLocal >= todayLocal;

    let adjustedDateLocal: ISODate | null = null;
    let daysFromToday: number | null = null;
    let bucketId: ForecastBucketId = 'uncertain';

    if (
      state.isDisputed ||
      (state.isOverdue && !hasFuturePromise) ||
      (!hasFuturePromise && state.expectedPaymentDateLocal === null)
    ) {
      bucketId = 'uncertain';
    } else if (hasFuturePromise && state.promisedPaymentDateLocal !== null) {
      adjustedDateLocal = state.promisedPaymentDateLocal;
      daysFromToday = diffLocalDays(todayLocal, adjustedDateLocal);
    } else if (state.expectedPaymentDateLocal !== null) {
      adjustedDateLocal = addLocalDays(state.expectedPaymentDateLocal, lagDaysApplied);
      daysFromToday = diffLocalDays(todayLocal, adjustedDateLocal);
    }

    if (daysFromToday !== null) {
      if (daysFromToday < 0) {
        bucketId = 'uncertain';
        adjustedDateLocal = null;
        daysFromToday = null;
      } else if (daysFromToday <= 15) {
        bucketId = '0_15';
      } else if (daysFromToday <= 30) {
        bucketId = '16_30';
      } else if (daysFromToday <= 60) {
        bucketId = '31_60';
      } else {
        bucketId = 'over_60';
      }
    }

    bucketAmounts[bucketId] = safeAdd(bucketAmounts[bucketId], state.remainingCents);
    bucketCounts[bucketId] += 1;
    totalOpenReceivablesCents = safeAdd(totalOpenReceivablesCents, state.remainingCents);

    if (daysFromToday !== null && daysFromToday >= 0 && daysFromToday <= safeWindowDays) {
      withinWindowCents = safeAdd(withinWindowCents, state.remainingCents);
    }

    items.push(
      Object.freeze({
        shiftId: state.shiftId,
        payerKey: state.payerKey,
        payerName: state.payerName,
        originalExpectedDateLocal: state.expectedPaymentDateLocal,
        adjustedDateLocal,
        lagDaysApplied: bucketId === 'uncertain' ? 0 : lagDaysApplied,
        daysFromToday,
        remainingCents: state.remainingCents,
        bucketId,
        sourceBucket: state.bucket,
        isGuaranteedCash: false as const,
        safeToSpendImpactCents: 0 as const,
      }),
    );
  }

  items.sort((a, b) => {
    if (a.adjustedDateLocal === null && b.adjustedDateLocal === null) {
      return a.payerName.localeCompare(b.payerName, 'pt-BR');
    }
    if (a.adjustedDateLocal === null) return 1;
    if (b.adjustedDateLocal === null) return -1;
    return a.adjustedDateLocal.localeCompare(b.adjustedDateLocal);
  });

  const buckets: ForecastBucketSummary[] = FORECAST_BUCKET_META.map((meta) =>
    Object.freeze({
      bucketId: meta.id,
      labelPtBr: meta.labelPtBr,
      count: bucketCounts[meta.id],
      amountCents: bucketAmounts[meta.id],
    }),
  );

  return Object.freeze({
    todayLocal,
    windowDays: safeWindowDays,
    isGuaranteedCash: false as const,
    safeToSpendImpactCents: 0 as const,
    totalOpenReceivablesCents,
    withinWindowCents,
    uncertainOrDisputedCents: bucketAmounts.uncertain,
    buckets: Object.freeze(buckets),
    items: Object.freeze(items),
  });
}

// ============================================================================
// 4. TESTE DE ESTRESSE DE ATRASO (+15 / +30 / +60 DIAS) NO ESCUDO
// ============================================================================

export type DelayStressDays = 15 | 30 | 60;

export interface SimulatePayerDelayStressInput {
  shifts: readonly MedicalShift[];
  todayLocal: ISODate;
  extraDelayDays: DelayStressDays | number;
  payerKey?: string;
  liquidCashCents: Cents;
  currentMonthCommitmentsCents: Cents;
  essentialMonthlyCostCents: Cents;
  shieldBalanceCents?: Cents;
  pots?: readonly Pot[];
  settings?: HouseholdSettings;
  potMovements?: readonly PotMovement[];
  targetMonth?: MonthKey;
}

export interface PayerDelayStressResult {
  extraDelayDays: number;
  payerKeyFilter: string | null;
  delayedReceivablesCount: number;
  delayedOpenAmountCents: Cents;
  liquidCashCents: Cents;
  projectedCommitmentsDuringDelayCents: Cents;
  baselineRunwayMonths: number;
  stressedRunwayMonths: number;
  stressedCashGapCents: Cents;
  needsShieldDrawCents: Cents;
  unfundedAfterShieldCents: Cents;
  severityPtBr: 'Tranquilo' | 'Atenção' | 'Risco de caixa';
  summaryPtBr: string;
}

export function simulatePayerDelayStress(
  input: SimulatePayerDelayStressInput,
): PayerDelayStressResult {
  const extraDelayDays = clampInt(input.extraDelayDays, 0, 180);
  const targetPayerKey = input.payerKey ? normalizePayerKey(input.payerKey) : null;

  let shieldBalanceCents = toNonNegativeIntCents(input.shieldBalanceCents ?? 0);
  let essentialMonthlyCostCents = toNonNegativeIntCents(input.essentialMonthlyCostCents);

  if (input.pots && input.settings) {
    const shieldStatus = evaluateProtocolXStatus({
      pots: [...input.pots],
      settings: input.settings,
      potMovements: input.potMovements ? [...input.potMovements] : [],
      targetMonth: input.targetMonth ?? input.todayLocal.slice(0, 7),
    });
    shieldBalanceCents = toNonNegativeIntCents(shieldStatus.shieldBalanceCents);
    if (essentialMonthlyCostCents === 0) {
      essentialMonthlyCostCents = toNonNegativeIntCents(
        shieldStatus.essentialMonthlyBaseCents,
      );
    }
  }

  let delayedReceivablesCount = 0;
  let delayedOpenAmountCents = 0;

  for (const shift of input.shifts) {
    const state = resolveShiftReceivableState(shift, input.todayLocal);
    if (
      state.bucket === 'paid_on_time' ||
      state.bucket === 'paid_late' ||
      state.bucket === 'cancelled' ||
      state.remainingCents <= 0
    ) {
      continue;
    }
    if (targetPayerKey !== null && state.payerKey !== targetPayerKey) {
      continue;
    }
    delayedReceivablesCount += 1;
    delayedOpenAmountCents = safeAdd(delayedOpenAmountCents, state.remainingCents);
  }

  const liquidCashCents = toNonNegativeIntCents(input.liquidCashCents);
  const currentMonthCommitmentsCents = toNonNegativeIntCents(
    input.currentMonthCommitmentsCents,
  );
  const extraDaysBeyondMonth = Math.max(0, extraDelayDays - 30);
  const extraEssentialBurnCents =
    extraDaysBeyondMonth > 0
      ? Math.round((essentialMonthlyCostCents * extraDaysBeyondMonth) / 30)
      : 0;

  const projectedCommitmentsDuringDelayCents = safeAdd(
    currentMonthCommitmentsCents,
    extraEssentialBurnCents,
  );

  // Lacuna real de caixa considerando somente o que já está em conta + impacto do atraso
  const stressedCashGapCents = Math.max(
    0,
    safeSub(projectedCommitmentsDuringDelayCents, liquidCashCents),
  );
  const needsShieldDrawCents = Math.min(shieldBalanceCents, stressedCashGapCents);
  const unfundedAfterShieldCents = Math.max(
    0,
    safeSub(stressedCashGapCents, needsShieldDrawCents),
  );

  const baselineRunwayMonths =
    essentialMonthlyCostCents > 0
      ? normalizeZero(Math.round((shieldBalanceCents / essentialMonthlyCostCents) * 10) / 10)
      : 0;
  const remainingShieldCents = Math.max(0, safeSub(shieldBalanceCents, needsShieldDrawCents));
  const stressedRunwayMonths =
    essentialMonthlyCostCents > 0
      ? normalizeZero(Math.round((remainingShieldCents / essentialMonthlyCostCents) * 10) / 10)
      : 0;

  let severityPtBr: PayerDelayStressResult['severityPtBr'] = 'Tranquilo';
  if (unfundedAfterShieldCents > 0 || needsShieldDrawCents > 0 || (essentialMonthlyCostCents > 0 && stressedRunwayMonths < 3)) {
    severityPtBr = 'Risco de caixa';
  } else if (delayedOpenAmountCents > 0 || (essentialMonthlyCostCents > 0 && stressedRunwayMonths < 6)) {
    severityPtBr = 'Atenção';
  }

  let summaryPtBr: string;
  if (delayedOpenAmountCents === 0 && stressedCashGapCents === 0) {
    summaryPtBr = `Sem valores em aberto nesta simulação de +${extraDelayDays} dias.`;
  } else if (stressedCashGapCents === 0) {
    summaryPtBr = `Mesmo com atraso de +${extraDelayDays} dias em ${formatBRL(delayedOpenAmountCents)}, o caixa atual cobre os compromissos sem usar o escudo.`;
  } else if (unfundedAfterShieldCents === 0) {
    summaryPtBr = `Com atraso de +${extraDelayDays} dias, seria preciso usar ${formatBRL(needsShieldDrawCents)} do escudo para manter as contas em dia.`;
  } else {
    summaryPtBr = `Com atraso de +${extraDelayDays} dias, faltariam ${formatBRL(unfundedAfterShieldCents)} mesmo após usar todo o escudo disponível.`;
  }

  return Object.freeze({
    extraDelayDays,
    payerKeyFilter: targetPayerKey,
    delayedReceivablesCount,
    delayedOpenAmountCents,
    liquidCashCents,
    projectedCommitmentsDuringDelayCents,
    baselineRunwayMonths,
    stressedRunwayMonths,
    stressedCashGapCents,
    needsShieldDrawCents,
    unfundedAfterShieldCents,
    severityPtBr,
    summaryPtBr,
  });
}

// ============================================================================
// 5. DOSSIÊ E MENSAGEM PRONTA DE COBRANÇA (COPIAR E COLAR — ZERO IA)
// ============================================================================

export interface CollectionDossierLine {
  shiftId: string;
  shiftDateLocal: ISODate;
  expectedPaymentDateLocal: ISODate | null;
  invoiceOrGuideRef: string | null;
  daysOverdue: number;
  netExpectedCents: Cents;
  receivedCents: Cents;
  remainingCents: Cents;
  statusLabelPtBr: string;
}

export interface CollectionDossierAndMessage {
  payerName: string;
  generatedAtDateLocal: ISODate;
  totalShiftsCount: number;
  totalExpectedNetCents: Cents;
  totalPartialReceivedCents: Cents;
  totalRemainingDueCents: Cents;
  maxDaysOverdue: number;
  titlePtBr: string;
  lines: readonly CollectionDossierLine[];
  messagePtBr: string;
}

export function buildCollectionDossierAndMessage(
  payerProfile: Pick<PayerReliabilityProfile, 'payerKey' | 'displayName'>,
  overdueShifts: readonly MedicalShift[],
  todayLocal: ISODate,
  profileName?: string,
): CollectionDossierAndMessage {
  const safeToday = isValidLocalDate(todayLocal) ? todayLocal.trim() : todayLocal;
  const payerName = payerProfile.displayName.trim() || 'Pagador';
  const senderName = typeof profileName === 'string' && profileName.trim().length > 0
    ? profileName.trim()
    : '';

  const lines: CollectionDossierLine[] = [];
  let totalExpectedNetCents = 0;
  let totalPartialReceivedCents = 0;
  let totalRemainingDueCents = 0;
  let maxDaysOverdue = 0;

  for (const shift of overdueShifts) {
    const st = resolveShiftReceivableState(shift, safeToday);
    if (
      st.bucket === 'paid_on_time' ||
      st.bucket === 'paid_late' ||
      st.bucket === 'cancelled' ||
      st.remainingCents <= 0
    ) {
      continue;
    }

    const statusLabelPtBr = st.isDisputed
      ? 'Em conferência'
      : st.receivedCents > 0
        ? 'Pagamento parcial'
        : st.isOverdue
          ? 'Em atraso'
          : 'A receber';

    totalExpectedNetCents = safeAdd(totalExpectedNetCents, st.netExpectedCents);
    totalPartialReceivedCents = safeAdd(totalPartialReceivedCents, st.receivedCents);
    totalRemainingDueCents = safeAdd(totalRemainingDueCents, st.remainingCents);
    if (st.daysOverdue > maxDaysOverdue) {
      maxDaysOverdue = st.daysOverdue;
    }

    lines.push(
      Object.freeze({
        shiftId: st.shiftId,
        shiftDateLocal: st.shiftDateLocal,
        expectedPaymentDateLocal: st.expectedPaymentDateLocal,
        invoiceOrGuideRef: st.invoiceOrGuideRef,
        daysOverdue: st.daysOverdue,
        netExpectedCents: st.netExpectedCents,
        receivedCents: st.receivedCents,
        remainingCents: st.remainingCents,
        statusLabelPtBr,
      }),
    );
  }

  lines.sort(
    (a, b) =>
      b.daysOverdue - a.daysOverdue ||
      a.shiftDateLocal.localeCompare(b.shiftDateLocal),
  );

  const messageLines: string[] = [];
  messageLines.push(`Olá, equipe do ${payerName}. Tudo bem?`);
  messageLines.push('');

  if (lines.length === 0) {
    messageLines.push(
      'Passando apenas para confirmar que não há repasses em atraso registrados até o momento.',
    );
  } else {
    messageLines.push(
      `Resumo para cobrança referente a ${lines.length} ${lines.length === 1 ? 'plantão' : 'plantões'} em aberto (posição em ${formatLocalDatePtBr(safeToday)}):`,
    );
    messageLines.push('');

    for (const line of lines) {
      const refText = line.invoiceOrGuideRef
        ? ` · Guia/NF ${line.invoiceOrGuideRef}`
        : '';
      const delayText =
        line.daysOverdue > 0
          ? ` · ${line.daysOverdue} ${line.daysOverdue === 1 ? 'dia em atraso' : 'dias em atraso'}`
          : '';
      const partialText =
        line.receivedCents > 0
          ? ` (pagamento parcial já recebido: ${formatBRL(line.receivedCents)})`
          : '';
      messageLines.push(
        `- ${formatLocalDatePtBr(line.shiftDateLocal)}${refText}: saldo a receber ${formatBRL(line.remainingCents)}${partialText}${delayText}`,
      );
    }

    messageLines.push('');
    if (totalPartialReceivedCents > 0) {
      messageLines.push(
        `Total líquido previsto: ${formatBRL(totalExpectedNetCents)}`,
      );
      messageLines.push(
        `Total já recebido (pagamento parcial): ${formatBRL(totalPartialReceivedCents)}`,
      );
    }
    messageLines.push(
      `Saldo total em atraso / a receber: ${formatBRL(totalRemainingDueCents)}.`,
    );
    messageLines.push(
      'Poderiam me informar a previsão de liquidação ou se há alguma pendência de conferência?',
    );
  }

  messageLines.push('');
  messageLines.push(
    senderName ? `Obrigado,\n${senderName}` : 'Obrigado pela atenção!',
  );

  return Object.freeze({
    payerName,
    generatedAtDateLocal: safeToday,
    totalShiftsCount: lines.length,
    totalExpectedNetCents,
    totalPartialReceivedCents,
    totalRemainingDueCents,
    maxDaysOverdue,
    titlePtBr: `Resumo para cobrança · ${payerName}`,
    lines: Object.freeze(lines),
    messagePtBr: messageLines.join('\n'),
  });
}
