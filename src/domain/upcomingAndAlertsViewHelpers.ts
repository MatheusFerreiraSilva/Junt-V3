/**
 * Helpers puros de apresentação do Protocolo 20 (Etapa V3-10).
 * Vocabulário estritamente alinhado ao Protocolo Refino V3.
 */

import type { ISODate, NotificationItem } from '../types/finance';
import { formatBRL } from '../utils/currency';
import type {
  CalendarUnifiedMarker,
  UnifiedAlertItem,
  UnifiedUpcomingItem,
  UpcomingAndAlertsReport,
  UpcomingItemKind,
  UpcomingUrgency,
} from './upcomingAndAlertsEngine';

export const UPCOMING_ALERTS_COPY = Object.freeze({
  upcomingTitle: 'Próximos dias',
  today: 'Hoje',
  tomorrow: 'Amanhã',
  eve: 'Véspera',
  overdue: 'Passou do dia',
  toConfirm: 'A confirmar',
  confirmReal: 'Confirmar valor real',
  changeDate: 'Alterar data',
  skipMonth: 'Pular este mês',
  snoozeAlert: 'Adiar aviso',
  markRead: 'Marcar como lido',
  openCalendar: 'Abrir calendário',
  monthCalendar: 'Calendário do mês',
  checkInDay: 'Dia de conferência',
  emptyUpcomingTitle: 'Sem pendências nos próximos dias',
  emptyUpcomingBody: 'Tudo tranquilo por aqui.',
  invoiceDue: 'Vencimento de fatura',
  invoiceClosing: 'Fechamento de fatura',
  plannedExpense: 'Gasto programado',
  plannedShift: 'Plantão previsto',
} as const);

export function formatLocalDatePtBrShort(isoDate: ISODate): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function getUrgencyBadgeLabel(urgency: UpcomingUrgency, daysFromToday: number): string {
  if (urgency === 'overdue') return UPCOMING_ALERTS_COPY.overdue;
  if (urgency === 'today') return UPCOMING_ALERTS_COPY.today;
  if (urgency === 'tomorrow') return UPCOMING_ALERTS_COPY.tomorrow;
  return `Em ${daysFromToday} dias`;
}

export function getUpcomingKindLabel(kind: UpcomingItemKind): string {
  switch (kind) {
    case 'planned_expense':
      return UPCOMING_ALERTS_COPY.plannedExpense;
    case 'invoice_closing':
      return UPCOMING_ALERTS_COPY.invoiceClosing;
    case 'invoice_due':
      return UPCOMING_ALERTS_COPY.invoiceDue;
    case 'medical_shift':
      return UPCOMING_ALERTS_COPY.plannedShift;
  }
}

export interface UpcomingCardRowViewModel {
  id: string;
  title: string;
  kind: UpcomingItemKind;
  kindLabel: string;
  dateShort: string;
  urgency: UpcomingUrgency;
  urgencyLabel: string;
  amountFormatted: string;
  showInformativeOnlyNote: boolean;
  canConfirmOrSkip: boolean;
  ruleId?: string;
  monthKey: string;
  amountCents: number;
  actionRoute: UnifiedUpcomingItem['actionRoute'];
}

export interface UpcomingDaysCardViewModel {
  state: 'ready' | 'empty';
  windowLabel: string;
  overdueCount: number;
  rows: readonly UpcomingCardRowViewModel[];
  emptyTitle: string;
  emptyBody: string;
}

export function buildUpcomingDaysCardViewModel(
  report: UpcomingAndAlertsReport,
  maxItems = 6,
): UpcomingDaysCardViewModel {
  const visible = report.upcomingItems.slice(0, Math.max(1, maxItems));
  const rows: UpcomingCardRowViewModel[] = visible.map((item) => ({
    id: item.id,
    title: item.title,
    kind: item.kind,
    kindLabel: getUpcomingKindLabel(item.kind),
    dateShort: formatLocalDatePtBrShort(item.dateLocal),
    urgency: item.urgency,
    urgencyLabel: getUrgencyBadgeLabel(item.urgency, item.daysFromToday),
    amountFormatted: formatBRL(item.amountCents),
    showInformativeOnlyNote: item.kind === 'medical_shift',
    canConfirmOrSkip: item.kind === 'planned_expense' && Boolean(item.ruleId),
    ruleId: item.ruleId,
    monthKey: item.monthKey,
    amountCents: item.amountCents,
    actionRoute: item.actionRoute,
  }));

  return {
    state: rows.length === 0 ? 'empty' : 'ready',
    windowLabel: `Próximos ${report.preferences.upcomingWindowDays} dias`,
    overdueCount: report.overduePlannedCount,
    rows,
    emptyTitle: UPCOMING_ALERTS_COPY.emptyUpcomingTitle,
    emptyBody: UPCOMING_ALERTS_COPY.emptyUpcomingBody,
  };
}

export interface UnifiedBellEntry {
  id: string;
  origin: 'protocol20' | 'domain';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  badgeLabel: string;
  isRead: boolean;
  impactsSafeToSpend: boolean;
  actionRoute: 'cockpit' | 'flow_calendar' | 'flow_recurrences' | 'flow' | 'credit' | 'medical' | 'wealth' | 'couple';
  ctaLabel: string;
  canSnooze: boolean;
  canMarkRead: boolean;
}

function getProtocol20Badge(item: UnifiedAlertItem): string {
  switch (item.kind) {
    case 'planned_eve':
    case 'invoice_closing_eve':
    case 'invoice_due_eve':
      return UPCOMING_ALERTS_COPY.eve;
    case 'planned_post_day_x':
      return UPCOMING_ALERTS_COPY.toConfirm;
    case 'invoice_due_overdue':
      return UPCOMING_ALERTS_COPY.overdue;
    case 'shift_expected_day':
      return 'Informativo';
  }
}

function getProtocol20Cta(item: UnifiedAlertItem): string {
  switch (item.kind) {
    case 'planned_eve':
    case 'planned_post_day_x':
      return UPCOMING_ALERTS_COPY.confirmReal;
    case 'invoice_closing_eve':
    case 'invoice_due_eve':
    case 'invoice_due_overdue':
      return 'Ver fatura';
    case 'shift_expected_day':
      return 'Abrir plantões';
  }
}

const DOMAIN_CTA_MAP: Record<NonNullable<NotificationItem['actionRoute']>, string> = {
  cockpit: 'Ir para Cockpit',
  flow: 'Ver no Fluxo',
  credit: 'Abrir Crédito',
  medical: 'Abrir Plantões',
  wealth: 'Ver Patrimônio',
  couple: 'Abrir Casal',
};

/**
 * Mescla e deduplica os avisos do Protocolo 20 com notificações de domínio legadas,
 * garantindo contagem exata para o selo do sino.
 */
export function mergeBellEntries(
  report: UpcomingAndAlertsReport,
  domainNotifications: readonly NotificationItem[],
): { entries: readonly UnifiedBellEntry[]; unreadCount: number } {
  const entries: UnifiedBellEntry[] = [];
  const coveredCardDue = new Set(
    report.alerts
      .filter((a) => a.kind === 'invoice_due_eve' || a.kind === 'invoice_due_overdue')
      .map((a) => `${a.creditCardId ?? ''}_${a.monthKey}`),
  );

  for (const item of report.alerts) {
    entries.push({
      id: item.key,
      origin: 'protocol20',
      severity: item.severity,
      title: item.title,
      message: `${item.message} (${formatBRL(item.amountCents)})`,
      badgeLabel: getProtocol20Badge(item),
      isRead: item.isRead,
      impactsSafeToSpend: item.impactsSafeToSpend,
      actionRoute: item.actionRoute,
      ctaLabel: getProtocol20Cta(item),
      canSnooze: true,
      canMarkRead: !item.isRead,
    });
  }

  for (const notif of domainNotifications) {
    // Evita duplicar aviso de vencimento de fatura já coberto pelo Protocolo 20
    if (notif.id.startsWith('notif_card_due_')) {
      const suffix = notif.id.replace('notif_card_due_', '');
      if (coveredCardDue.has(suffix)) continue;
    }
    const route = notif.actionRoute ?? 'cockpit';
    entries.push({
      id: notif.id,
      origin: 'domain',
      severity: notif.severity,
      title: notif.title,
      message: notif.message,
      badgeLabel: notif.severity === 'critical' ? 'Atenção' : notif.severity === 'warning' ? 'Aviso' : 'Info',
      isRead: notif.isRead,
      impactsSafeToSpend: true,
      actionRoute: route,
      ctaLabel: DOMAIN_CTA_MAP[route],
      canSnooze: false,
      canMarkRead: !notif.isRead,
    });
  }

  const rank: Record<UnifiedBellEntry['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  entries.sort((a, b) => rank[a.severity] - rank[b.severity]);

  return {
    entries,
    unreadCount: entries.filter((e) => !e.isRead).length,
  };
}

export function summarizeCalendarDayMarkers(
  markers: readonly CalendarUnifiedMarker[] | undefined,
): {
  hasPlanned: boolean;
  hasInvoiceClosing: boolean;
  hasInvoiceDue: boolean;
  hasShift: boolean;
  labels: string[];
} {
  if (!markers || markers.length === 0) {
    return {
      hasPlanned: false,
      hasInvoiceClosing: false,
      hasInvoiceDue: false,
      hasShift: false,
      labels: [],
    };
  }
  return {
    hasPlanned: markers.some((m) => m.kind === 'planned_expense'),
    hasInvoiceClosing: markers.some((m) => m.kind === 'invoice_closing'),
    hasInvoiceDue: markers.some((m) => m.kind === 'invoice_due'),
    hasShift: markers.some((m) => m.kind === 'medical_shift'),
    labels: markers.map((m) =>
      m.kind === 'medical_shift'
        ? `${m.title} (informativo)`
        : m.title,
    ),
  };
}
