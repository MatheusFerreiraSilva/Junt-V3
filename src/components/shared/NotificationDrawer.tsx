import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Clock,
  Info,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import {
  addLocalDays,
  buildUpcomingAndAlertsReport,
} from '../../domain/upcomingAndAlertsEngine';
import {
  mergeBellEntries,
  UPCOMING_ALERTS_COPY,
  type UnifiedBellEntry,
} from '../../domain/upcomingAndAlertsViewHelpers';
import type { FlowSubTab } from '../flow/FlowHubScreen';
import { JuntoMascot } from './JuntoMascot';

export interface NotificationDrawerProps {
  onNavigateFlow?: (tab?: FlowSubTab) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  onNavigateFlow,
}) => {
  const { state, snapshot } = useFinanceData();
  const {
    isNotificationsOpen,
    setNotificationsOpen,
    setActiveDestination,
    markNotificationRead,
    targetMonth,
    referenceDate,
  } = useFinanceUI();
  const {
    setAlertUserState,
    markAllAlertsRead,
    updateAlertPreferences,
  } = useFinanceActions();

  const [showPrefs, setShowPrefs] = useState(false);

  const report = useMemo(
    () =>
      buildUpcomingAndAlertsReport({
        household: state.household,
        creditCards: state.creditCards,
        transactions: state.transactions,
        installments: state.installments,
        fixedBills: state.fixedBills,
        recurringRules: state.recurringRules,
        medicalShifts: state.medicalShifts,
        plannedExpenseConfirmations: state.plannedExpenseConfirmations,
        alertUserStates: state.alertUserStates,
        alertPreferences: state.alertPreferences,
        targetMonth,
        todayLocal: referenceDate,
        scope: snapshot.effectiveScope,
      }),
    [
      referenceDate,
      snapshot.effectiveScope,
      state.alertPreferences,
      state.alertUserStates,
      state.creditCards,
      state.fixedBills,
      state.household,
      state.installments,
      state.medicalShifts,
      state.plannedExpenseConfirmations,
      state.recurringRules,
      state.transactions,
      targetMonth,
    ],
  );

  const { entries, unreadCount } = useMemo(
    () => mergeBellEntries(report, snapshot.notifications),
    [report, snapshot.notifications],
  );

  if (!isNotificationsOpen) return null;

  const isMedical = state.household.profileMode === 'medical_shift';
  const prefs = report.preferences;
  const unreadKeys = entries.filter((e) => !e.isRead).map((e) => e.id);

  const handleMarkRead = (entry: UnifiedBellEntry) => {
    if (entry.origin === 'protocol20') {
      setAlertUserState(entry.id, 'read');
    } else {
      markNotificationRead(entry.id);
    }
  };

  const handleSnooze = (entry: UnifiedBellEntry) => {
    setAlertUserState(entry.id, 'snoozed', addLocalDays(referenceDate, 1));
  };

  const handleAction = (entry: UnifiedBellEntry) => {
    handleMarkRead(entry);
    if (entry.actionRoute === 'flow_calendar' && onNavigateFlow) {
      onNavigateFlow('calendar');
    } else if (entry.actionRoute === 'flow_recurrences' && onNavigateFlow) {
      onNavigateFlow('recurrences');
    } else if (entry.actionRoute === 'flow' && onNavigateFlow) {
      onNavigateFlow('ledger');
    } else if (entry.actionRoute === 'credit') {
      setActiveDestination('credit');
    } else if (entry.actionRoute === 'medical' || entry.actionRoute === 'wealth') {
      setActiveDestination('wealth_medical');
    } else if (entry.actionRoute === 'couple') {
      setActiveDestination('couple_hub');
    } else {
      setActiveDestination('cockpit');
    }
    setNotificationsOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
    >
      <div
        className="flex-1"
        onClick={() => setNotificationsOpen(false)}
        aria-hidden="true"
      />
      <aside className="w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] p-5 sm:p-6 flex flex-col justify-between shadow-2xl overflow-y-auto">
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--pop-coral)]">
                <Bell className="w-5 h-5" />
              </span>
              <div>
                <h2
                  id="notifications-drawer-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                >
                  Avisos e Lembretes
                </h2>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {unreadCount === 0
                    ? UPCOMING_ALERTS_COPY.emptyUpcomingBody
                    : `${unreadCount} aviso(s) por ler`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowPrefs((v) => !v)}
                aria-expanded={showPrefs}
                aria-label={UPCOMING_ALERTS_COPY.checkInDay}
                data-testid="bell-prefs-toggle-btn"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Fechar central de avisos"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Preferências colapsáveis: Dia de conferência */}
          {showPrefs && (
            <div
              data-testid="bell-preferences-panel"
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-3 text-xs"
            >
              <p className="font-bold text-[var(--text-primary)]">
                {UPCOMING_ALERTS_COPY.checkInDay}
              </p>

              <label className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">
                  Avisar na véspera (dias antes)
                </span>
                <select
                  aria-label="Dias antes para aviso de véspera"
                  value={prefs.reminderDaysBefore}
                  onChange={(e) =>
                    updateAlertPreferences({
                      reminderDaysBefore: Number(e.target.value),
                    })
                  }
                  className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2 py-1 text-[var(--text-primary)] font-bold tabular-nums"
                >
                  {[0, 1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      {d === 0 ? 'No dia' : `${d}d`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">
                  Janela Próximos dias
                </span>
                <select
                  aria-label="Janela de próximos dias"
                  value={prefs.upcomingWindowDays}
                  onChange={(e) =>
                    updateAlertPreferences({
                      upcomingWindowDays: Number(e.target.value),
                    })
                  }
                  className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2 py-1 text-[var(--text-primary)] font-bold tabular-nums"
                >
                  {[3, 7, 14, 30].map((d) => (
                    <option key={d} value={d}>
                      {d} dias
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">
                  Conferir após o dia
                </span>
                <select
                  aria-label="Dias após a data esperada para conferir"
                  value={prefs.checkInDayOffset}
                  onChange={(e) =>
                    updateAlertPreferences({
                      checkInDayOffset: Number(e.target.value),
                    })
                  }
                  className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2 py-1 text-[var(--text-primary)] font-bold tabular-nums"
                >
                  {[0, 1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      {d === 0 ? 'No dia' : `+${d}d`}
                    </option>
                  ))}
                </select>
              </label>

              {isMedical && (
                <label className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)] cursor-pointer">
                  <span className="text-[var(--text-secondary)]">
                    Lembretes de plantão previsto
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.showShiftReminders}
                    onChange={(e) =>
                      updateAlertPreferences({
                        showShiftReminders: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#8B5CF6] cursor-pointer"
                  />
                </label>
              )}
            </div>
          )}

          {/* Barra rápida: Marcar tudo como lido + Abrir calendário */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (onNavigateFlow) {
                  onNavigateFlow('calendar');
                } else {
                  setActiveDestination('flow');
                }
                setNotificationsOpen(false);
              }}
              className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
              <span>{UPCOMING_ALERTS_COPY.openCalendar}</span>
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                data-testid="bell-mark-all-read-btn"
                onClick={() => markAllAlertsRead(unreadKeys)}
                className="min-h-[34px] px-3 rounded-full bg-transparent border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Marcar tudo como lido</span>
              </button>
            )}
          </div>

          {entries.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-6 text-center space-y-3">
              <div className="flex justify-center">
                <JuntoMascot mood="sun_cheerful" size="md" />
              </div>
              <p className="font-editorial text-base font-bold text-[var(--text-primary)]">
                {UPCOMING_ALERTS_COPY.emptyUpcomingTitle}
              </p>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                {UPCOMING_ALERTS_COPY.emptyUpcomingBody}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {entries.map((entry) => {
                const SeverityIcon =
                  entry.severity === 'critical'
                    ? AlertOctagon
                    : entry.severity === 'warning'
                      ? AlertTriangle
                      : Info;

                const severityStyle =
                  entry.severity === 'critical'
                    ? 'text-[var(--pop-coral)]'
                    : entry.severity === 'warning'
                      ? 'text-[var(--text-marigold)]'
                      : 'text-[var(--pop-cobalt)]';

                return (
                  <li
                    key={entry.id}
                    data-testid={`bell-entry-${entry.id}`}
                    className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-2.5 ${
                      entry.isRead ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-bold ${severityStyle}`}
                      >
                        <SeverityIcon className="w-4 h-4 shrink-0" />
                        <span>{entry.badgeLabel}</span>
                      </span>
                      <span className="text-[var(--text-secondary)] tabular-nums">
                        {entry.isRead ? 'Lido' : 'Novo'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {entry.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {entry.message}
                      </p>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
                      {entry.canSnooze && (
                        <button
                          type="button"
                          onClick={() => handleSnooze(entry)}
                          className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Clock className="w-3 h-3" />
                          <span>{UPCOMING_ALERTS_COPY.snoozeAlert}</span>
                        </button>
                      )}
                      {entry.canMarkRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(entry)}
                          className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {UPCOMING_ALERTS_COPY.markRead}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAction(entry)}
                        className="min-h-[34px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap cursor-pointer"
                      >
                        <span>{entry.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="pt-4 mt-6 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            onClick={() => setNotificationsOpen(false)}
            className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-sm font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </aside>
    </div>
  );
};
