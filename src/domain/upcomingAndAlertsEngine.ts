/**
 * Motor Puro de "Próximos dias", Calendário do Mês & Sino de Avisos (Etapa V3-10 · Protocolo 20).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro e determinístico: zero React, zero DOM, zero Firebase.
 * - Datas estritamente em calendário local `AAAA-MM-DD` (zero `toISOString().slice(0, 10)`).
 * - Valores monetários sempre em centavos inteiros (`Cents`) sem `NaN`, `Infinity` ou `-0`.
 * - Reaproveita `buildPlannedExpenseMonthSummary` (Protocolo 19) e `buildInvoiceTripartiteSummary`
 *   sem duplicar regras de gasto programado ou fatura.
 * - Plantões médicos (`scheduled` / `completed_pending`) são estritamente informativos:
 *   nunca inflam o Livre Hoje (`safeToSpendImpactFromShiftsCents === 0`).
 */

import type {
  AlertKind,
  AlertPreferences,
  AlertUserState,
  AlertUserStatus,
  Cents,
  CreditCard,
  DomainSnapshotInput,
  FixedBill,
  Household,
  ISODate,
  MedicalShift,
  MonthKey,
  PlannedExpenseStatus,
  RecurringRule,
  Transaction,
  ViewScope,
} from '../types/finance';
import { sanitizeNumber } from '../utils/currency';
import { buildInvoiceTripartiteSummary } from './creditDebitEngine';
import { addMonthsToMonthKey } from './occurrenceProjection';
import { resolveShiftExpectedNetCents } from './shiftsEngine';
import { buildPlannedExpenseMonthSummary } from './spendingTruthEngine';

// ============================================================================
// CONSTANTES & ARITMÉTICA PURA DE CALENDÁRIO LOCAL (ZERO UTC)
// ============================================================================

export const DEFAULT_ALERT_PREFERENCES: Readonly<AlertPreferences> = Object.freeze({
  reminderDaysBefore: 1,
  upcomingWindowDays: 7,
  checkInDayOffset: 1,
  showShiftReminders: true,
});

const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_REGEX = /^(\d{4})-(\d{2})$/;

function normalizeZero(n: number): number {
  return n === 0 || Object.is(n, -0) ? 0 : n;
}

function toNonNegativeIntCents(value: unknown): Cents {
  const n = Math.round(sanitizeNumber(value, 0));
  return n > 0 ? normalizeZero(n) : 0;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.trunc(sanitizeNumber(value, fallback));
  if (n < min) return min;
  if (n > max) return max;
  return normalizeZero(n);
}

export function isLeapYearLocal(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonthLocal(year: number, month1To12: number): number {
  switch (month1To12) {
    case 2:
      return isLeapYearLocal(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function parseLocalDateParts(
  isoDate: string,
): { year: number; month: number; day: number } | null {
  const match = LOCAL_DATE_REGEX.exec(isoDate.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12) return null;
  const maxDay = getDaysInMonthLocal(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function formatLocalDateParts(year: number, month: number, day: number): ISODate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function buildClampedLocalDate(monthKey: MonthKey, rawDay: number): ISODate {
  const match = MONTH_KEY_REGEX.exec(monthKey.trim());
  if (!match) return `${monthKey}-01`;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const safeMonth = Math.min(12, Math.max(1, month));
  const maxDay = getDaysInMonthLocal(year, safeMonth);
  const safeDay = clampInt(rawDay, 1, maxDay, 1);
  return formatLocalDateParts(year, safeMonth, safeDay);
}

/**
 * Converte data gregoriana local em número ordinal inteiro de dias (algoritmo civil exato,
 * sem `Date`, sem DST e sem deslocamento UTC).
 */
export function localDateToEpochDay(isoDate: ISODate): number | null {
  const parts = parseLocalDateParts(isoDate);
  if (!parts) return null;
  let y = parts.year;
  const m = parts.month;
  const d = parts.day;
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function epochDayToLocalDate(z: number): ISODate {
  const shifted = Math.trunc(z) + 719468;
  const era = Math.floor(shifted / 146097);
  const doe = shifted - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const finalYear = y + (m <= 2 ? 1 : 0);
  return formatLocalDateParts(finalYear, m, d);
}

export function addLocalDays(isoDate: ISODate, deltaDays: number): ISODate {
  const base = localDateToEpochDay(isoDate);
  if (base === null) return isoDate;
  return epochDayToLocalDate(base + Math.trunc(sanitizeNumber(deltaDays, 0)));
}

export function diffLocalDays(fromISO: ISODate, toISO: ISODate): number {
  const a = localDateToEpochDay(fromISO);
  const b = localDateToEpochDay(toISO);
  if (a === null || b === null) return 0;
  return normalizeZero(b - a);
}

// ============================================================================
// PREFERÊNCIAS & ESTADO DE AVISO (LIDO / ADIADO / DISPENSADO)
// ============================================================================

export function normalizeAlertPreferences(
  input?: Partial<AlertPreferences> | null,
): AlertPreferences {
  return {
    reminderDaysBefore: clampInt(
      input?.reminderDaysBefore,
      0,
      5,
      DEFAULT_ALERT_PREFERENCES.reminderDaysBefore,
    ),
    upcomingWindowDays: clampInt(
      input?.upcomingWindowDays,
      3,
      30,
      DEFAULT_ALERT_PREFERENCES.upcomingWindowDays,
    ),
    checkInDayOffset: clampInt(
      input?.checkInDayOffset,
      0,
      5,
      DEFAULT_ALERT_PREFERENCES.checkInDayOffset,
    ),
    showShiftReminders:
      typeof input?.showShiftReminders === 'boolean'
        ? input.showShiftReminders
        : DEFAULT_ALERT_PREFERENCES.showShiftReminders,
  };
}

export function mergeAlertPreferences(
  existing: AlertPreferences | undefined,
  patch: Partial<AlertPreferences>,
): AlertPreferences {
  return normalizeAlertPreferences({
    ...(existing ?? DEFAULT_ALERT_PREFERENCES),
    ...patch,
  });
}

export function setAlertUserStateEntry(
  existing: Record<string, AlertUserState> | undefined,
  key: string,
  status: AlertUserStatus,
  updatedAtDateLocal: ISODate,
  snoozedUntilDateLocal?: ISODate | null,
): Record<string, AlertUserState> {
  const safeKey = key.trim();
  if (!safeKey) return { ...(existing ?? {}) };
  const safeUpdated = parseLocalDateParts(updatedAtDateLocal)
    ? updatedAtDateLocal.trim()
    : '2026-12-14';
  const entry: AlertUserState = {
    key: safeKey,
    status,
    updatedAtDateLocal: safeUpdated,
  };
  if (status === 'snoozed') {
    const candidate = snoozedUntilDateLocal?.trim();
    entry.snoozedUntilDateLocal =
      candidate && parseLocalDateParts(candidate)
        ? candidate
        : addLocalDays(safeUpdated, 1);
  }
  return {
    ...(existing ?? {}),
    [safeKey]: entry,
  };
}

export function markAlertKeysAsRead(
  existing: Record<string, AlertUserState> | undefined,
  keys: readonly string[],
  updatedAtDateLocal: ISODate,
): Record<string, AlertUserState> {
  let next: Record<string, AlertUserState> = { ...(existing ?? {}) };
  for (const key of keys) {
    const current = next[key];
    if (current?.status === 'dismissed') continue;
    next = setAlertUserStateEntry(next, key, 'read', updatedAtDateLocal);
  }
  return next;
}

// ============================================================================
// TIPOS DO RELATÓRIO UNIFICADO (PRÓXIMOS DIAS + SINO + CALENDÁRIO)
// ============================================================================

export type UpcomingItemKind =
  | 'planned_expense'
  | 'invoice_closing'
  | 'invoice_due'
  | 'medical_shift';

export type UpcomingUrgency = 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export interface UnifiedUpcomingItem {
  id: string;
  kind: UpcomingItemKind;
  title: string;
  dateLocal: ISODate;
  monthKey: MonthKey;
  daysFromToday: number;
  urgency: UpcomingUrgency;
  amountCents: Cents;
  status: PlannedExpenseStatus | 'open' | 'settled' | 'scheduled' | 'pending_payout';
  impactsSafeToSpend: boolean;
  ruleId?: string;
  creditCardId?: string;
  shiftId?: string;
  source?: 'recurring_rule' | 'fixed_bill';
  actionRoute: 'flow_calendar' | 'flow_recurrences' | 'credit' | 'medical';
}

export interface UnifiedAlertItem {
  key: string;
  kind: AlertKind;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  dateLocal: ISODate;
  monthKey: MonthKey;
  amountCents: Cents;
  isRead: boolean;
  isSnoozed: boolean;
  isDismissed: boolean;
  impactsSafeToSpend: boolean;
  ruleId?: string;
  creditCardId?: string;
  shiftId?: string;
  source?: 'recurring_rule' | 'fixed_bill';
  actionRoute: 'flow_calendar' | 'flow_recurrences' | 'credit' | 'medical';
}

export interface CalendarUnifiedMarker {
  id: string;
  kind: UpcomingItemKind;
  title: string;
  dateLocal: ISODate;
  amountCents: Cents;
  status: UnifiedUpcomingItem['status'];
  impactsSafeToSpend: boolean;
}

export interface UpcomingAndAlertsReport {
  todayLocal: ISODate;
  targetMonth: MonthKey;
  windowEndDateLocal: ISODate;
  preferences: AlertPreferences;
  upcomingItems: readonly UnifiedUpcomingItem[];
  overduePlannedCount: number;
  alerts: readonly UnifiedAlertItem[];
  unreadAlertsCount: number;
  calendarMarkersByDate: Readonly<Record<ISODate, readonly CalendarUnifiedMarker[]>>;
  safeToSpendImpactFromShiftsCents: 0;
}

export interface BuildUpcomingAndAlertsParams {
  household: Household;
  creditCards: readonly CreditCard[];
  transactions: readonly Transaction[];
  installments: DomainSnapshotInput['installments'];
  fixedBills: readonly FixedBill[];
  recurringRules?: readonly RecurringRule[];
  medicalShifts?: readonly MedicalShift[];
  plannedExpenseConfirmations?: DomainSnapshotInput['plannedExpenseConfirmations'];
  alertUserStates?: Record<string, AlertUserState>;
  alertPreferences?: Partial<AlertPreferences> | null;
  targetMonth: MonthKey;
  todayLocal: ISODate;
  scope: ViewScope;
}

// ============================================================================
// CONSTRUTORES INTERNOS REAPROVEITANDO OS MOTORES OFICIAIS
// ============================================================================

function resolveUrgency(daysFromToday: number): UpcomingUrgency {
  if (daysFromToday < 0) return 'overdue';
  if (daysFromToday === 0) return 'today';
  if (daysFromToday === 1) return 'tomorrow';
  return 'upcoming';
}

function hasCardPaymentInMonth(
  transactions: readonly Transaction[],
  cardId: string,
  monthKey: MonthKey,
): boolean {
  return transactions.some(
    (tx) =>
      tx.type === 'invoice_payment' &&
      tx.creditCardId === cardId &&
      tx.monthKey === monthKey &&
      tx.isSettled &&
      toNonNegativeIntCents(tx.amountCents) > 0,
  );
}

function resolveUserStateFlags(
  userState: AlertUserState | undefined,
  todayLocal: ISODate,
): { isRead: boolean; isSnoozed: boolean; isDismissed: boolean } {
  if (!userState) {
    return { isRead: false, isSnoozed: false, isDismissed: false };
  }
  if (userState.status === 'dismissed') {
    return { isRead: true, isSnoozed: false, isDismissed: true };
  }
  if (userState.status === 'snoozed') {
    const until = userState.snoozedUntilDateLocal;
    const stillSnoozed = Boolean(until && todayLocal < until);
    return { isRead: false, isSnoozed: stillSnoozed, isDismissed: false };
  }
  return { isRead: true, isSnoozed: false, isDismissed: false };
}

function resolvePlannedDueDay(
  ruleId: string,
  source: 'recurring_rule' | 'fixed_bill',
  recurringById: Map<string, RecurringRule>,
  billsById: Map<string, FixedBill>,
): number {
  if (source === 'recurring_rule') {
    return recurringById.get(ruleId)?.dayOfMonth ?? 1;
  }
  return billsById.get(ruleId)?.dueDay ?? 1;
}

export function buildUpcomingAndAlertsReport(
  params: BuildUpcomingAndAlertsParams,
): UpcomingAndAlertsReport {
  const {
    household,
    creditCards,
    transactions,
    installments,
    fixedBills,
    recurringRules = [],
    medicalShifts = [],
    plannedExpenseConfirmations = {},
    alertUserStates = {},
    alertPreferences,
    targetMonth,
    todayLocal,
    scope,
  } = params;

  const preferences = normalizeAlertPreferences(alertPreferences);
  const windowEndDateLocal = addLocalDays(todayLocal, preferences.upcomingWindowDays);
  const showMedical =
    household.profileMode === 'medical_shift' && preferences.showShiftReminders;

  const recurringById = new Map<string, RecurringRule>();
  for (const r of recurringRules) recurringById.set(r.id, r);
  const billsById = new Map<string, FixedBill>();
  for (const b of fixedBills) billsById.set(b.id, b);

  // Avalia mês alvo e (se a janela cruzar a virada) o próximo mês
  const nextMonth = addMonthsToMonthKey(targetMonth, 1);
  const windowEndMonth = windowEndDateLocal.slice(0, 7);
  const monthsToScan: MonthKey[] =
    windowEndMonth > targetMonth ? [targetMonth, nextMonth] : [targetMonth];

  const allEvents: UnifiedUpcomingItem[] = [];
  const rawAlerts: UnifiedAlertItem[] = [];
  const seenAlertKeys = new Set<string>();
  const calendarMap = new Map<ISODate, CalendarUnifiedMarker[]>();

  const pushMarker = (marker: CalendarUnifiedMarker) => {
    const existing = calendarMap.get(marker.dateLocal) ?? [];
    existing.push(marker);
    calendarMap.set(marker.dateLocal, existing);
  };

  const pushAlert = (candidate: Omit<UnifiedAlertItem, 'isRead' | 'isSnoozed' | 'isDismissed'>) => {
    if (seenAlertKeys.has(candidate.key)) return;
    seenAlertKeys.add(candidate.key);
    const flags = resolveUserStateFlags(alertUserStates[candidate.key], todayLocal);
    if (flags.isDismissed || flags.isSnoozed) return;
    rawAlerts.push({
      ...candidate,
      ...flags,
    });
  };

  for (const scanMonth of monthsToScan) {
    // 1. Gastos programados (reaproveita integralmente o motor do Protocolo 19)
    const plannedSummary = buildPlannedExpenseMonthSummary({
      recurringRules,
      fixedBills,
      transactions,
      confirmations: plannedExpenseConfirmations,
      targetMonth: scanMonth,
      scope,
      household,
    });

    for (const item of plannedSummary.items) {
      if (item.status === 'skipped') continue;
      const dueDay = resolvePlannedDueDay(item.ruleId, item.source, recurringById, billsById);
      const dateLocal = buildClampedLocalDate(scanMonth, dueDay);
      const daysFromToday = diffLocalDays(todayLocal, dateLocal);

      if (scanMonth === targetMonth) {
        pushMarker({
          id: `planned_${item.key}`,
          kind: 'planned_expense',
          title: item.title,
          dateLocal,
          amountCents: item.effectiveAmountCents,
          status: item.status,
          impactsSafeToSpend: true,
        });
      }

      if (item.status === 'estimated') {
        allEvents.push({
          id: `planned_${item.key}`,
          kind: 'planned_expense',
          title: item.title,
          dateLocal,
          monthKey: scanMonth,
          daysFromToday,
          urgency: resolveUrgency(daysFromToday),
          amountCents: item.effectiveAmountCents,
          status: item.status,
          impactsSafeToSpend: true,
          ruleId: item.ruleId,
          source: item.source,
          actionRoute: 'flow_recurrences',
        });

        // Gatilho Véspera
        if (daysFromToday >= 0 && daysFromToday <= preferences.reminderDaysBefore) {
          const whenLabel = daysFromToday === 0 ? 'hoje' : daysFromToday === 1 ? 'amanhã' : `em ${daysFromToday} dias`;
          pushAlert({
            key: `planned_eve:${item.ruleId}:${scanMonth}`,
            kind: 'planned_eve',
            severity: daysFromToday === 0 ? 'warning' : 'info',
            title: `Gasto programado ${whenLabel}`,
            message: `${item.title} previsto para ${dateLocal.slice(8, 10)}/${dateLocal.slice(5, 7)}.`,
            dateLocal,
            monthKey: scanMonth,
            amountCents: item.effectiveAmountCents,
            impactsSafeToSpend: true,
            ruleId: item.ruleId,
            source: item.source,
            actionRoute: 'flow_recurrences',
          });
        }

        // Gatilho Pós-Dia X (enquanto continuar 'estimated')
        const daysPast = diffLocalDays(dateLocal, todayLocal);
        if (
          scanMonth === targetMonth &&
          daysPast >= Math.max(0, preferences.checkInDayOffset) &&
          (preferences.checkInDayOffset > 0 ? dateLocal < todayLocal : dateLocal <= todayLocal)
        ) {
          pushAlert({
            key: `planned_post_day_x:${item.ruleId}:${scanMonth}`,
            kind: 'planned_post_day_x',
            severity: 'warning',
            title: `Confirmar valor real: ${item.title}`,
            message: `Passou do dia ${dateLocal.slice(8, 10)}/${dateLocal.slice(5, 7)} e continua aguardando confirmação.`,
            dateLocal,
            monthKey: scanMonth,
            amountCents: item.effectiveAmountCents,
            impactsSafeToSpend: true,
            ruleId: item.ruleId,
            source: item.source,
            actionRoute: 'flow_recurrences',
          });
        }
      }
    }

    // 2. Cartões: Fechamento e Vencimento de fatura
    for (const card of creditCards) {
      const closingDate = buildClampedLocalDate(scanMonth, card.closingDay);
      const dueDate = buildClampedLocalDate(scanMonth, card.dueDay);
      const closingDays = diffLocalDays(todayLocal, closingDate);
      const dueDays = diffLocalDays(todayLocal, dueDate);

      const tripartite = buildInvoiceTripartiteSummary({
        creditCards: [...creditCards],
        transactions: [...transactions],
        installments: [...installments],
        targetMonth: scanMonth,
        scope,
        household,
        creditCardId: card.id,
      });
      const openCents = toNonNegativeIntCents(tripartite.totalInvoiceCents);
      const paid = hasCardPaymentInMonth(transactions, card.id, scanMonth);

      if (scanMonth === targetMonth) {
        pushMarker({
          id: `inv_close_${card.id}_${scanMonth}`,
          kind: 'invoice_closing',
          title: `Fechamento de fatura · ${card.name}`,
          dateLocal: closingDate,
          amountCents: openCents,
          status: paid ? 'settled' : 'open',
          impactsSafeToSpend: false,
        });
        if (openCents > 0 || !paid) {
          pushMarker({
            id: `inv_due_${card.id}_${scanMonth}`,
            kind: 'invoice_due',
            title: `Vencimento de fatura · ${card.name}`,
            dateLocal: dueDate,
            amountCents: openCents,
            status: paid ? 'settled' : 'open',
            impactsSafeToSpend: openCents > 0 && !paid,
          });
        }
      }

      if (openCents > 0 && !paid) {
        allEvents.push({
          id: `inv_close_${card.id}_${scanMonth}`,
          kind: 'invoice_closing',
          title: `Fechamento de fatura · ${card.name}`,
          dateLocal: closingDate,
          monthKey: scanMonth,
          daysFromToday: closingDays,
          urgency: resolveUrgency(closingDays),
          amountCents: openCents,
          status: 'open',
          impactsSafeToSpend: false,
          creditCardId: card.id,
          actionRoute: 'credit',
        });

        allEvents.push({
          id: `inv_due_${card.id}_${scanMonth}`,
          kind: 'invoice_due',
          title: `Vencimento de fatura · ${card.name}`,
          dateLocal: dueDate,
          monthKey: scanMonth,
          daysFromToday: dueDays,
          urgency: resolveUrgency(dueDays),
          amountCents: openCents,
          status: 'open',
          impactsSafeToSpend: true,
          creditCardId: card.id,
          actionRoute: 'credit',
        });

        if (closingDays >= 0 && closingDays <= preferences.reminderDaysBefore) {
          const whenLabel = closingDays === 0 ? 'hoje' : closingDays === 1 ? 'amanhã' : `em ${closingDays} dias`;
          pushAlert({
            key: `invoice_closing_eve:${card.id}:${scanMonth}`,
            kind: 'invoice_closing_eve',
            severity: 'info',
            title: `Fechamento de fatura ${whenLabel}`,
            message: `${card.name} fecha em ${closingDate.slice(8, 10)}/${closingDate.slice(5, 7)}.`,
            dateLocal: closingDate,
            monthKey: scanMonth,
            amountCents: openCents,
            impactsSafeToSpend: false,
            creditCardId: card.id,
            actionRoute: 'credit',
          });
        }

        if (dueDays >= 0 && dueDays <= preferences.reminderDaysBefore) {
          const whenLabel = dueDays === 0 ? 'hoje' : dueDays === 1 ? 'amanhã' : `em ${dueDays} dias`;
          pushAlert({
            key: `invoice_due_eve:${card.id}:${scanMonth}`,
            kind: 'invoice_due_eve',
            severity: dueDays === 0 ? 'warning' : 'info',
            title: `Vencimento de fatura ${whenLabel}`,
            message: `${card.name} vence em ${dueDate.slice(8, 10)}/${dueDate.slice(5, 7)}.`,
            dateLocal: dueDate,
            monthKey: scanMonth,
            amountCents: openCents,
            impactsSafeToSpend: true,
            creditCardId: card.id,
            actionRoute: 'credit',
          });
        }

        const dueDaysPast = diffLocalDays(dueDate, todayLocal);
        if (
          scanMonth === targetMonth &&
          dueDaysPast >= Math.max(0, preferences.checkInDayOffset) &&
          (preferences.checkInDayOffset > 0 ? dueDate < todayLocal : dueDate <= todayLocal)
        ) {
          pushAlert({
            key: `invoice_due_overdue:${card.id}:${scanMonth}`,
            kind: 'invoice_due_overdue',
            severity: 'critical',
            title: `Fatura passou do dia: ${card.name}`,
            message: `Venceu em ${dueDate.slice(8, 10)}/${dueDate.slice(5, 7)} e ainda está em aberto.`,
            dateLocal: dueDate,
            monthKey: scanMonth,
            amountCents: openCents,
            impactsSafeToSpend: true,
            creditCardId: card.id,
            actionRoute: 'credit',
          });
        }
      }
    }
  }

  // 3. Plantões médicos previstos (estritamente informativos — ZERO impacto no Livre Hoje)
  if (showMedical) {
    for (const shift of medicalShifts) {
      if (shift.status === 'paid_reconciled') continue;
      const eventDate =
        shift.status === 'completed_pending'
          ? shift.expectedPaymentDate
          : shift.date;
      if (!parseLocalDateParts(eventDate)) continue;
      const eventMonth = eventDate.slice(0, 7);
      const netCents = toNonNegativeIntCents(resolveShiftExpectedNetCents(shift));
      const daysFromToday = diffLocalDays(todayLocal, eventDate);

      if (eventMonth === targetMonth) {
        pushMarker({
          id: `shift_${shift.id}`,
          kind: 'medical_shift',
          title: `Plantão previsto · ${shift.hospitalName}`,
          dateLocal: eventDate,
          amountCents: netCents,
          status: shift.status === 'completed_pending' ? 'pending_payout' : 'scheduled',
          impactsSafeToSpend: false,
        });
      }

      if (daysFromToday >= 0 && eventDate <= windowEndDateLocal) {
        allEvents.push({
          id: `shift_${shift.id}`,
          kind: 'medical_shift',
          title: `Plantão previsto · ${shift.hospitalName}`,
          dateLocal: eventDate,
          monthKey: eventMonth,
          daysFromToday,
          urgency: resolveUrgency(daysFromToday),
          amountCents: netCents,
          status: shift.status === 'completed_pending' ? 'pending_payout' : 'scheduled',
          impactsSafeToSpend: false,
          shiftId: shift.id,
          actionRoute: 'medical',
        });
      }

      if (daysFromToday >= 0 && daysFromToday <= preferences.reminderDaysBefore) {
        const whenLabel = daysFromToday === 0 ? 'hoje' : daysFromToday === 1 ? 'amanhã' : `em ${daysFromToday} dias`;
        pushAlert({
          key: `shift_expected_day:${shift.id}:${eventMonth}`,
          kind: 'shift_expected_day',
          severity: 'info',
          title: `Plantão previsto ${whenLabel}`,
          message: `${shift.hospitalName} (${shift.status === 'completed_pending' ? 'repasse previsto' : 'escala'}). Não entra no Livre Hoje.`,
          dateLocal: eventDate,
          monthKey: eventMonth,
          amountCents: netCents,
          impactsSafeToSpend: false,
          shiftId: shift.id,
          actionRoute: 'medical',
        });
      }
    }
  }

  // Filtra bloco "Próximos dias": janela [todayLocal, windowEndDateLocal] + atrasos do mês alvo
  const upcomingItems = allEvents
    .filter(
      (ev) =>
        (ev.dateLocal >= todayLocal && ev.dateLocal <= windowEndDateLocal) ||
        (ev.urgency === 'overdue' && ev.monthKey === targetMonth && ev.kind !== 'invoice_closing'),
    )
    .sort(
      (a, b) =>
        a.dateLocal.localeCompare(b.dateLocal) ||
        a.title.localeCompare(b.title, 'pt-BR'),
    );

  const overduePlannedCount = upcomingItems.filter(
    (ev) => ev.kind === 'planned_expense' && ev.urgency === 'overdue',
  ).length;

  const severityRank: Record<UnifiedAlertItem['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  rawAlerts.sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      a.dateLocal.localeCompare(b.dateLocal),
  );

  const calendarMarkersByDate: Record<ISODate, readonly CalendarUnifiedMarker[]> = {};
  for (const [dateKey, list] of calendarMap.entries()) {
    calendarMarkersByDate[dateKey] = Object.freeze(list);
  }

  return Object.freeze({
    todayLocal,
    targetMonth,
    windowEndDateLocal,
    preferences,
    upcomingItems: Object.freeze(upcomingItems),
    overduePlannedCount,
    alerts: Object.freeze(rawAlerts),
    unreadAlertsCount: rawAlerts.filter((a) => !a.isRead).length,
    calendarMarkersByDate: Object.freeze(calendarMarkersByDate),
    safeToSpendImpactFromShiftsCents: 0 as const,
  });
}
