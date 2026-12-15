import type {
  AnomalyAlert,
  Cents,
  DomainSnapshotInput,
  ISODate,
  MedicalShift,
  MonthKey,
  RecurringFrequency,
  RecurringKind,
  RecurringRule,
  Transaction,
  ViewScope,
} from '../types/finance';
import { safeAdd, safeDivCents, sanitizeNumber } from '../utils/currency';
import { getDaysInMonth } from './occurrenceProjection';
import {
  calculateShiftNetBreakdown,
  resolveEffectiveTaxRate,
} from './taxShiftEngine';

export type RecurringOccurrenceStatus =
  | 'already_materialized'
  | 'overdue'
  | 'due_today'
  | 'upcoming';

export interface ProjectedRecurringOccurrence {
  occurrenceKey: string;
  ruleId: string;
  title: string;
  kind: RecurringKind;
  expectedDate: ISODate;
  monthKey: MonthKey;
  amountCents: Cents;
  expectedAverageCents: Cents;
  categoryId: string;
  accountId?: string;
  creditCardId?: string;
  hospitalId?: string;
  scope: ViewScope;
  paidByUid: string;
  splitOverride?: Record<string, number>;
  isVariableAmount: boolean;
  status: RecurringOccurrenceStatus;
  materializedEntityId?: string;
  anomaly?: AnomalyAlert;
}

export interface RecurringEngineSummary {
  targetMonth: MonthKey;
  occurrences: ProjectedRecurringOccurrence[];
  pendingOccurrences: ProjectedRecurringOccurrence[];
  materializedCount: number;
  pendingFixedExpensesCents: Cents;
  pendingFixedIncomeCents: Cents;
  pendingMedicalShiftsCents: Cents;
  anomalies: AnomalyAlert[];
}

function normalizeTitleForMatch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function buildISODateInMonth(monthKey: MonthKey, day: number): ISODate {
  return `${monthKey}-${String(day).padStart(2, '0')}`;
}

function addDaysToISO(isoDate: ISODate, days: number): ISODate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  const utc = new Date(Date.UTC(year, month, day + days));
  const y = String(utc.getUTCFullYear()).padStart(4, '0');
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveDefaultReferenceDate(): ISODate {
  const now = new Date();
  const y = String(now.getUTCFullYear()).padStart(4, '0');
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveOccurrenceDays(
  dayOfMonth: number,
  frequency: RecurringFrequency,
  lastDayOfMonth: number,
): number[] {
  const safeDay = Math.min(
    lastDayOfMonth,
    Math.max(1, Math.trunc(sanitizeNumber(dayOfMonth, 1))),
  );

  if (frequency === 'monthly') {
    return [safeDay];
  }

  if (frequency === 'biweekly') {
    const secondDay = Math.min(lastDayOfMonth, safeDay + 15);
    return [safeDay, secondDay];
  }

  // 'weekly': 4 ocorrências semanais espaçadas de 7 dias dentro do mês
  const anchorDay = ((safeDay - 1) % 7) + 1;
  const days: number[] = [];
  for (let seq = 0; seq < 4; seq += 1) {
    days.push(Math.min(lastDayOfMonth, anchorDay + seq * 7));
  }
  return days;
}

/**
 * Calcula a média móvel inteira em centavos considerando até os 3 ciclos mais recentes.
 */
export function calculateHistoricalAverageCents(
  historicalAmountsCents: Cents[],
  fallbackCents: Cents,
): Cents {
  const validHistory = historicalAmountsCents
    .map((val) => Math.round(sanitizeNumber(val, -1)))
    .filter((val) => val >= 0);

  if (validHistory.length === 0) {
    return Math.max(0, Math.round(sanitizeNumber(fallbackCents, 0)));
  }

  const recentThree = validHistory.slice(-3);
  const total = safeAdd(...recentThree);
  return safeDivCents(total, recentThree.length);
}

/**
 * Detecta anomalia (> 20% acima da média móvel de 3 ciclos) em regras variáveis.
 */
export function detectRecurringAnomaly(
  rule: RecurringRule,
  candidateAmountCents: Cents,
): AnomalyAlert | undefined {
  if (!rule.isVariableAmount || rule.historicalAmountsCents.length === 0) {
    return undefined;
  }

  const expectedAverageCents = calculateHistoricalAverageCents(
    rule.historicalAmountsCents,
    candidateAmountCents,
  );
  if (expectedAverageCents <= 0) {
    return undefined;
  }

  const safeCandidate = Math.max(
    0,
    Math.round(sanitizeNumber(candidateAmountCents, 0)),
  );
  const deviationPercent = Math.round(
    ((safeCandidate - expectedAverageCents) * 100) / expectedAverageCents,
  );

  if (deviationPercent <= 20) {
    return undefined;
  }

  return {
    id: `anomaly_${rule.id}`,
    ruleId: rule.id,
    title: rule.title,
    expectedAverageCents,
    currentAmountCents: safeCandidate,
    deviationPercent,
    severity: deviationPercent >= 50 ? 'critical' : 'warning',
  };
}

function findMaterializedTransactionId(
  transactions: Transaction[],
  rule: RecurringRule,
  targetMonth: MonthKey,
  occurrenceKey: string,
  seq: number,
): string | undefined {
  const tag = `[rec:${occurrenceKey}]`;
  const tagged = transactions.find(
    (tx) =>
      (tx.notes && tx.notes.includes(tag)) ||
      (tx.description && tx.description.includes(tag)),
  );
  if (tagged) return tagged.id;

  if (rule.frequency === 'monthly') {
    const byRuleId = transactions.find(
      (tx) => tx.recurringRuleId === rule.id && tx.monthKey === targetMonth,
    );
    if (byRuleId) return byRuleId.id;
  }

  if (seq === 1) {
    const expectedType =
      rule.kind === 'fixed_income' ? 'income' : 'expense';
    const normalizedRuleTitle = normalizeTitleForMatch(rule.title);
    const bySemanticMatch = transactions.find(
      (tx) =>
        tx.monthKey === targetMonth &&
        tx.type === expectedType &&
        tx.categoryId === rule.categoryId &&
        normalizeTitleForMatch(tx.description) === normalizedRuleTitle,
    );
    if (bySemanticMatch) return bySemanticMatch.id;
  }

  return undefined;
}

function findMaterializedShiftId(
  shifts: MedicalShift[],
  rule: RecurringRule,
  targetMonth: MonthKey,
  occurrenceKey: string,
  seq: number,
): string | undefined {
  const tag = `[rec:${occurrenceKey}]`;
  const tagged = shifts.find((s) => s.notes && s.notes.includes(tag));
  if (tagged) return tagged.id;

  if (rule.frequency === 'monthly') {
    const byRuleId = shifts.find(
      (s) => s.recurringRuleId === rule.id && s.monthKey === targetMonth,
    );
    if (byRuleId) return byRuleId.id;
  }

  if (seq === 1 && rule.hospitalName) {
    const normalizedHospital = normalizeTitleForMatch(rule.hospitalName);
    const expectedDayMatch = shifts.find(
      (s) =>
        s.monthKey === targetMonth &&
        s.recurringRuleId === rule.id &&
        normalizeTitleForMatch(s.hospitalName) === normalizedHospital,
    );
    if (expectedDayMatch) return expectedDayMatch.id;
  }

  return undefined;
}

/**
 * Projeta todas as ocorrências recorrentes ativas para `targetMonth` com garantia
 * estrita de idempotência (Lei Inviolável #11) e detecção de anomalias (> 20%).
 */
export function projectRecurringOccurrencesForMonth(
  state: DomainSnapshotInput,
  targetMonth: MonthKey,
  referenceDate: ISODate = resolveDefaultReferenceDate(),
): RecurringEngineSummary {
  const rules = state.recurringRules ?? [];
  const lastDay = getDaysInMonth(targetMonth);

  const occurrences: ProjectedRecurringOccurrence[] = [];
  const pendingOccurrences: ProjectedRecurringOccurrence[] = [];
  const anomalies: AnomalyAlert[] = [];

  let materializedCount = 0;
  let pendingFixedExpensesCents: Cents = 0;
  let pendingFixedIncomeCents: Cents = 0;
  let pendingMedicalShiftsCents: Cents = 0;

  for (const rule of rules) {
    if (!rule.active) continue;

    const days = resolveOccurrenceDays(rule.dayOfMonth, rule.frequency, lastDay);
    const expectedAverageCents = calculateHistoricalAverageCents(
      rule.historicalAmountsCents,
      rule.amountCents,
    );
    const ruleAnomaly = detectRecurringAnomaly(rule, rule.amountCents);

    for (let idx = 0; idx < days.length; idx += 1) {
      const seq = idx + 1;
      const expectedDate = buildISODateInMonth(targetMonth, days[idx]);
      const occurrenceKey = `${rule.id}:${targetMonth}:${seq}`;

      let materializedEntityId: string | undefined;
      if (rule.kind === 'medical_shift') {
        materializedEntityId = findMaterializedShiftId(
          state.medicalShifts,
          rule,
          targetMonth,
          occurrenceKey,
          seq,
        );
      } else {
        materializedEntityId = findMaterializedTransactionId(
          state.transactions,
          rule,
          targetMonth,
          occurrenceKey,
          seq,
        );
      }

      const isMarkedLastGenerated =
        seq === 1 && rule.lastGeneratedMonthKey === targetMonth;
      const isMaterialized =
        Boolean(materializedEntityId) || isMarkedLastGenerated;

      let status: RecurringOccurrenceStatus;
      if (isMaterialized) {
        status = 'already_materialized';
        materializedCount += 1;
      } else if (expectedDate < referenceDate) {
        status = 'overdue';
      } else if (expectedDate === referenceDate) {
        status = 'due_today';
      } else {
        status = 'upcoming';
      }

      const amountCents = Math.max(
        0,
        Math.round(sanitizeNumber(rule.amountCents, 0)),
      );

      const projected: ProjectedRecurringOccurrence = {
        occurrenceKey,
        ruleId: rule.id,
        title: rule.title,
        kind: rule.kind,
        expectedDate,
        monthKey: targetMonth,
        amountCents,
        expectedAverageCents,
        categoryId: rule.categoryId,
        accountId: rule.accountId,
        creditCardId: rule.creditCardId,
        hospitalId: rule.hospitalId,
        scope: rule.scope,
        paidByUid: rule.paidByUid,
        splitOverride: rule.splitOverride
          ? { ...rule.splitOverride }
          : undefined,
        isVariableAmount: rule.isVariableAmount,
        status,
        materializedEntityId,
        anomaly: ruleAnomaly,
      };

      occurrences.push(projected);

      if (!isMaterialized) {
        pendingOccurrences.push(projected);
        if (rule.kind === 'fixed_expense') {
          pendingFixedExpensesCents = safeAdd(
            pendingFixedExpensesCents,
            amountCents,
          );
        } else if (rule.kind === 'fixed_income') {
          pendingFixedIncomeCents = safeAdd(
            pendingFixedIncomeCents,
            amountCents,
          );
        } else {
          pendingMedicalShiftsCents = safeAdd(
            pendingMedicalShiftsCents,
            amountCents,
          );
        }
      }
    }

    if (ruleAnomaly) {
      anomalies.push(ruleAnomaly);
    }
  }

  occurrences.sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
  pendingOccurrences.sort((a, b) =>
    a.expectedDate.localeCompare(b.expectedDate),
  );

  return {
    targetMonth,
    occurrences,
    pendingOccurrences,
    materializedCount,
    pendingFixedExpensesCents,
    pendingFixedIncomeCents,
    pendingMedicalShiftsCents,
    anomalies,
  };
}

/**
 * Materializa de forma pura uma ocorrência pendente em `Transaction` ou `MedicalShift`
 * com tag idempotente `[rec:${occurrenceKey}]`, retenção tributária e atualização da regra.
 */
export function buildMaterializedEntryFromOccurrence(
  occurrence: ProjectedRecurringOccurrence,
  rule: RecurringRule,
  state: DomainSnapshotInput,
  overrideAmountCents?: Cents,
): {
  transaction?: Transaction;
  medicalShift?: MedicalShift;
  updatedRule: RecurringRule;
} {
  const finalAmountCents = Math.max(
    0,
    Math.round(sanitizeNumber(overrideAmountCents, occurrence.amountCents)),
  );
  const tagNote = `[rec:${occurrence.occurrenceKey}]`;
  const safeIdSuffix = occurrence.occurrenceKey.replace(/[^a-zA-Z0-9_-]/g, '_');

  const updatedHistory = [
    ...rule.historicalAmountsCents,
    finalAmountCents,
  ].slice(-6);

  const updatedRule: RecurringRule = {
    ...rule,
    lastGeneratedMonthKey: occurrence.monthKey,
    historicalAmountsCents: updatedHistory,
  };

  if (rule.kind === 'medical_shift') {
    const effectiveRate = resolveEffectiveTaxRate(state.household.settings);
    const breakdown = calculateShiftNetBreakdown({
      grossAmountCents: finalAmountCents,
      durationHours: 12,
      taxRate: effectiveRate,
      deductionsOrGlosasCents: 0,
    });

    const medicalShift: MedicalShift = {
      id: `sh_rec_${safeIdSuffix}`,
      householdId: state.household.id,
      hospitalName: rule.hospitalName?.trim() || rule.title,
      date: occurrence.expectedDate,
      monthKey: occurrence.monthKey,
      shiftType: 'night_12h',
      durationHours: 12,
      grossAmountCents: breakdown.grossAmountCents,
      expectedPaymentDate: addDaysToISO(occurrence.expectedDate, 30),
      status: 'scheduled',
      doctorUid: rule.paidByUid,
      taxRateSnapshot: effectiveRate,
      taxReservedCents: breakdown.taxReservedCents,
      deductionsOrGlosasCents: 0,
      netReceivedCents: breakdown.netAmountCents,
      targetAccountId: rule.accountId,
      recurringRuleId: rule.id,
      notes: tagNote,
    };

    return {
      medicalShift,
      updatedRule,
    };
  }

  const fallbackAccountId =
    state.accounts.find((a) => !a.isVaultAccount)?.id ?? state.accounts[0]?.id;
  const usesCredit = Boolean(rule.creditCardId) && rule.kind === 'fixed_expense';

  const transaction: Transaction = {
    id: `tx_rec_${safeIdSuffix}`,
    householdId: state.household.id,
    type: rule.kind === 'fixed_income' ? 'income' : 'expense',
    description: rule.title,
    amountCents: finalAmountCents,
    date: occurrence.expectedDate,
    monthKey: occurrence.monthKey,
    categoryId: rule.categoryId,
    paymentMethod: usesCredit ? 'credit' : 'pix',
    accountId: usesCredit ? undefined : (rule.accountId ?? fallbackAccountId),
    creditCardId: usesCredit ? rule.creditCardId : undefined,
    paidByUid: rule.paidByUid,
    scope: rule.scope,
    isSettled: !usesCredit,
    triageStatus: 'verified',
    importedFrom: 'manual',
    recurringRuleId: rule.id,
    notes: tagNote,
    createdAt: `${occurrence.expectedDate}T09:00:00.000Z`,
  };

  return {
    transaction,
    updatedRule,
  };
}
