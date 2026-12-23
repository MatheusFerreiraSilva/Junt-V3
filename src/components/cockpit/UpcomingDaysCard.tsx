import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  SkipForward,
  Stethoscope,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { buildUpcomingAndAlertsReport } from '../../domain/upcomingAndAlertsEngine';
import {
  buildUpcomingDaysCardViewModel,
  UPCOMING_ALERTS_COPY,
} from '../../domain/upcomingAndAlertsViewHelpers';
import { BentoCard } from '../shared/BentoCard';
import type { FlowSubTab } from '../flow/FlowHubScreen';

export interface UpcomingDaysCardProps {
  onNavigateFlow: (tab?: FlowSubTab) => void;
  onNavigateCredit: () => void;
  onNavigateShifts?: () => void;
}

export const UpcomingDaysCard: React.FC<UpcomingDaysCardProps> = ({
  onNavigateFlow,
  onNavigateCredit,
  onNavigateShifts,
}) => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, referenceDate } = useFinanceUI();
  const { skipPlannedExpenseMonth } = useFinanceActions();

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

  const vm = useMemo(() => buildUpcomingDaysCardViewModel(report, 6), [report]);

  const handleOpenRow = (route: (typeof vm.rows)[number]['actionRoute']) => {
    if (route === 'credit') {
      onNavigateCredit();
    } else if (route === 'medical' && onNavigateShifts) {
      onNavigateShifts();
    } else if (route === 'flow_recurrences') {
      onNavigateFlow('recurrences');
    } else {
      onNavigateFlow('calendar');
    }
  };

  return (
    <BentoCard
      data-testid="cockpit-upcoming-days-card"
      title={UPCOMING_ALERTS_COPY.upcomingTitle}
      subtitle={
        vm.overdueCount > 0
          ? `${vm.windowLabel} · ${vm.overdueCount} passou do dia`
          : vm.windowLabel
      }
      rightAction={
        <button
          type="button"
          data-testid="upcoming-open-calendar-btn"
          onClick={() => onNavigateFlow('calendar')}
          className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <CalendarDays className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
          <span>{UPCOMING_ALERTS_COPY.openCalendar}</span>
        </button>
      }
      className="space-y-3"
    >
      {vm.state === 'empty' ? (
        <div
          data-testid="upcoming-days-empty"
          className="bento-subcard p-5 text-center space-y-1.5"
        >
          <CheckCircle2 className="w-5 h-5 text-[var(--text-emerald)] mx-auto" />
          <p className="text-sm font-bold text-[var(--text-primary)]">
            {vm.emptyTitle}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">{vm.emptyBody}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {vm.rows.map((row) => {
            const urgencyTone =
              row.urgency === 'overdue'
                ? 'bg-[#F15B4C]/15 text-[var(--text-coral)]'
                : row.urgency === 'today'
                  ? 'bg-[#F9C846]/20 text-[var(--text-marigold)]'
                  : row.urgency === 'tomorrow'
                    ? 'bg-[#4B6BFB]/15 text-[var(--pop-cobalt)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]';

            return (
              <li
                key={row.id}
                data-testid={`upcoming-row-${row.id}`}
                className="bento-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {row.kind === 'medical_shift' ? (
                      <Stethoscope className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
                    ) : row.kind === 'invoice_due' || row.kind === 'invoice_closing' ? (
                      <CreditCard className="w-3.5 h-3.5 text-[var(--pop-pink)] shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[var(--pop-cobalt)] shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                      {row.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${urgencyTone}`}
                    >
                      {row.urgencyLabel}
                    </span>
                    {row.showInformativeOnlyNote && (
                      <span className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#C4B5FD] text-[10px] font-bold shrink-0">
                        Informativo
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {row.kindLabel} · {row.dateShort} ·{' '}
                    <strong className="text-[var(--text-primary)]">
                      {row.amountFormatted}
                    </strong>
                    {row.showInformativeOnlyNote ? ' · Não entra no Livre Hoje' : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {row.canConfirmOrSkip && row.ruleId && (
                    <button
                      type="button"
                      onClick={() =>
                        skipPlannedExpenseMonth({
                          ruleId: row.ruleId!,
                          monthKey: row.monthKey,
                          estimatedAmountCents: row.amountCents,
                        })
                      }
                      aria-label={`${UPCOMING_ALERTS_COPY.skipMonth}: ${row.title}`}
                      className="min-h-[34px] px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SkipForward className="w-3 h-3" />
                      <span className="hidden sm:inline">{UPCOMING_ALERTS_COPY.skipMonth}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenRow(row.actionRoute)}
                    className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {row.canConfirmOrSkip
                        ? UPCOMING_ALERTS_COPY.confirmReal
                        : row.kind === 'medical_shift'
                          ? 'Ver'
                          : 'Abrir'}
                    </span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </BentoCard>
  );
};
