import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { buildCashflowChartSeries } from '../../domain/flowChartsViewHelpers';
import { detectInstallmentDropMonths } from '../../domain/flowLedgerHelpers';
import { buildUpcomingAndAlertsReport } from '../../domain/upcomingAndAlertsEngine';
import {
  summarizeCalendarDayMarkers,
  UPCOMING_ALERTS_COPY,
} from '../../domain/upcomingAndAlertsViewHelpers';
import { formatBRL, formatCompactBRL } from '../../utils/currency';
import { SvgAreaTrendChart } from '../charts/SvgAreaTrendChart';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';

const HORIZON_OPTIONS = [3, 6, 12, 24] as const;

export const CashflowCalendarForecast: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    targetMonth,
    referenceDate,
    forecastHorizonMonths,
    setForecastHorizonMonths,
  } = useFinanceUI();

  const { calendarCashflow, macroForecast } = snapshot.flowHub;

  const upcomingReport = useMemo(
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

  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const firstValley = calendarCashflow.days.find((d) => d.isCashValley);
    if (firstValley) return firstValley.dayOfMonth;
    const firstEvent = calendarCashflow.days.find(
      (d) => d.inflowsCents > 0 || d.outflowsCents > 0,
    );
    return firstEvent?.dayOfMonth ?? 1;
  });

  const [showTrendChart, setShowTrendChart] = useState(true);

  const activeDayPoint = useMemo(
    () =>
      calendarCashflow.days.find((d) => d.dayOfMonth === selectedDay) ??
      calendarCashflow.days[0],
    [calendarCashflow.days, selectedDay],
  );

  const cashflowSeries = useMemo(
    () => buildCashflowChartSeries(calendarCashflow),
    [calendarCashflow],
  );

  const installmentDropMonths = useMemo(
    () => detectInstallmentDropMonths(macroForecast.points),
    [macroForecast.points],
  );

  const maxChartScaleCents = useMemo(() => {
    let maxVal = 1;
    for (const pt of macroForecast.points) {
      maxVal = Math.max(
        maxVal,
        pt.projectedIncomeCents,
        pt.projectedFixedAndInstallmentsCents + pt.projectedVariableExpensesCents,
      );
    }
    return maxVal;
  }, [macroForecast.points]);

  return (
    <div className="space-y-5">
      {/* Alerta Preventivo de Vale de Caixa */}
      {calendarCashflow.hasCashValley && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--pop-coral)]/50 bg-[#F15B4C]/12 p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-[var(--text-coral)] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
            <strong>Atenção:</strong> projeção de saldo negativo (
            <span className="font-bold tabular-nums text-[var(--text-coral)]">
              {formatBRL(calendarCashflow.lowestProjectedBalanceCents)}
            </span>
            ) a partir de{' '}
            <span className="font-bold tabular-nums">
              {calendarCashflow.firstValleyDate}
            </span>
            .
          </p>
        </div>
      )}

      {/* 1. Calendário Diário de Fluxo */}
      <BentoCard
        title={UPCOMING_ALERTS_COPY.monthCalendar}
        subtitle={`Competência ${targetMonth} · Saldo de abertura: ${formatBRL(calendarCashflow.openingBalanceCents)}`}
        rightAction={
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
            <CalendarDays className="w-4 h-4 text-[var(--pop-cobalt)]" />
            <span>{calendarCashflow.days.length} dias</span>
          </span>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <StatPill
            label="Saldo Inicial"
            value={formatBRL(calendarCashflow.openingBalanceCents)}
            tone="neutral"
          />
          <StatPill
            label="Menor Saldo Projetado"
            value={formatBRL(calendarCashflow.lowestProjectedBalanceCents)}
            hint={
              calendarCashflow.hasCashValley
                ? `Vale em ${calendarCashflow.firstValleyDate}`
                : 'Sem vales no mês'
            }
            tone={calendarCashflow.hasCashValley ? 'coral' : 'emerald'}
          />
          <StatPill
            label="Saldo Final do Mês"
            value={formatBRL(calendarCashflow.closingProjectedBalanceCents)}
            tone={
              calendarCashflow.closingProjectedBalanceCents < 0
                ? 'coral'
                : 'cobalt'
            }
          />
          <StatPill
            label="Dias em Vale (< 0)"
            value={String(
              calendarCashflow.days.filter((d) => d.isCashValley).length,
            )}
            tone={calendarCashflow.hasCashValley ? 'coral' : 'emerald'}
          />
        </div>

        {/* Curva Interativa de Caixa Projetado (Etapa V2-33) */}
        <div className="mb-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                Curva de Caixa Projetado
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Menor ponto: {formatBRL(cashflowSeries.lowestProjectedBalanceCents)} · Fechamento: {formatBRL(cashflowSeries.closingProjectedBalanceCents)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTrendChart((v) => !v)}
              aria-expanded={showTrendChart}
              data-testid="cashflow-chart-toggle-btn"
              className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>{showTrendChart ? 'Ocultar curva' : 'Ver curva'}</span>
              {showTrendChart ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {showTrendChart && (
            <SvgAreaTrendChart
              ariaLabel={`Curva diária do saldo projetado em ${targetMonth}`}
              points={cashflowSeries.points}
              initialActiveIndex={
                cashflowSeries.hasCashValley
                  ? cashflowSeries.lowestIndex
                  : cashflowSeries.closingIndex
              }
              onSelectPoint={(_pt, idx) => {
                const targetDay = calendarCashflow.days[idx]?.dayOfMonth;
                if (targetDay) setSelectedDay(targetDay);
              }}
              testId="cashflow-projected-curve-chart"
            />
          )}
        </div>

        {/* Legenda unificada (Protocolo 20) */}
        <div
          data-testid="calendar-unified-legend"
          className="mb-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--pop-cobalt)]" />
            <span>{UPCOMING_ALERTS_COPY.plannedExpense}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--pop-marigold)]" />
            <span>{UPCOMING_ALERTS_COPY.invoiceClosing}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--pop-pink)]" />
            <span>{UPCOMING_ALERTS_COPY.invoiceDue}</span>
          </span>
          {state.household.profileMode === 'medical_shift' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#8B5CF6]" />
              <span>{UPCOMING_ALERTS_COPY.plannedShift} (informativo)</span>
            </span>
          )}
        </div>

        {/* Grade de Dias 1..daysInMonth */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {calendarCashflow.days.map((day) => {
            const isSelected = activeDayPoint?.dayOfMonth === day.dayOfMonth;
            const dayMarkers = summarizeCalendarDayMarkers(
              upcomingReport.calendarMarkersByDate[day.date],
            );
            const hasEvents =
              day.inflowsCents > 0 ||
              day.outflowsCents > 0 ||
              dayMarkers.labels.length > 0;

            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDay(day.dayOfMonth)}
                aria-pressed={isSelected}
                aria-label={`Dia ${day.dayOfMonth}: saldo projetado ${formatBRL(day.projectedEndBalanceCents)}`}
                className={`rounded-2xl border p-2 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[82px] ${
                  day.isCashValley
                    ? 'border-[var(--pop-coral)] bg-[var(--pop-coral)]/12'
                    : isSelected
                      ? 'border-[var(--pop-lime)] bg-[var(--bg-surface-elevated)]'
                      : hasEvents
                        ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">
                    {day.dayOfMonth}
                  </span>
                  {day.isCashValley ? (
                    <span className="text-[10px] font-bold text-[var(--text-coral)]">
                      Vale
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5">
                      {dayMarkers.hasPlanned && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--pop-cobalt)]" />
                      )}
                      {dayMarkers.hasInvoiceClosing && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--pop-marigold)]" />
                      )}
                      {dayMarkers.hasInvoiceDue && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--pop-pink)]" />
                      )}
                      {dayMarkers.hasShift && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6]" />
                      )}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 text-[10px] tabular-nums leading-tight">
                  {day.inflowsCents > 0 && (
                    <p className="text-[var(--text-emerald)] font-semibold truncate">
                      +{formatCompactBRL(day.inflowsCents)}
                    </p>
                  )}
                  {day.outflowsCents > 0 && (
                    <p className="text-[var(--text-coral)] font-semibold truncate">
                      -{formatCompactBRL(day.outflowsCents)}
                    </p>
                  )}
                  <p
                    className={`font-bold truncate pt-0.5 ${
                      day.isCashValley
                        ? 'text-[var(--text-coral)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatCompactBRL(day.projectedEndBalanceCents)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detalhe do Dia Selecionado */}
        {activeDayPoint && (
          <div className="mt-4 bento-subcard p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums">
                Dia {activeDayPoint.dayOfMonth} ({activeDayPoint.date}) · Saldo
                projetado:{' '}
                <span
                  className={
                    activeDayPoint.isCashValley
                      ? 'text-[var(--text-coral)]'
                      : 'text-[var(--text-emerald)]'
                  }
                >
                  {formatBRL(activeDayPoint.projectedEndBalanceCents)}
                </span>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {activeDayPoint.eventLabels.length > 0
                  ? activeDayPoint.eventLabels.join(' · ')
                  : 'Sem movimentações previstas para este dia.'}
              </p>
              {(upcomingReport.calendarMarkersByDate[activeDayPoint.date]?.length ?? 0) > 0 && (
                <p
                  data-testid="calendar-selected-day-markers"
                  className="text-[11px] text-[var(--text-secondary)] font-medium"
                >
                  {summarizeCalendarDayMarkers(
                    upcomingReport.calendarMarkersByDate[activeDayPoint.date],
                  ).labels.join(' · ')}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
              <span className="text-[var(--text-emerald)] font-bold">
                Entradas +{formatBRL(activeDayPoint.inflowsCents)}
              </span>
              <span className="text-[var(--text-coral)] font-bold">
                Saídas -{formatBRL(activeDayPoint.outflowsCents)}
              </span>
            </div>
          </div>
        )}
      </BentoCard>

      {/* 2. Previsão Macro Multi-Horizonte */}
      <BentoCard
        title="Previsão Macro Multi-Horizonte"
        subtitle="Projeção consolidada de receitas, fixos + parcelas e patrimônio acumulado"
        rightAction={
          <div
            role="group"
            aria-label="Horizonte de projeção"
            className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
          >
            {HORIZON_OPTIONS.map((h) => {
              const active = forecastHorizonMonths === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => setForecastHorizonMonths(h)}
                  aria-pressed={active}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold tabular-nums cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {h} meses
                </button>
              );
            })}
          </div>
        }
      >
        {/* Gráfico Comparativo Responsivo (CSS/SVG limpo) */}
        <div className="space-y-3 mb-5">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-emerald)]" />
              <span>Receita Projetada</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-coral)]" />
              <span>Fixos + Parcelas</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-marigold)]" />
              <span>Variáveis</span>
            </span>
            {installmentDropMonths.size > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-emerald)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Meses marcados indicam queda na carga de parcelas</span>
              </span>
            )}
          </div>

          <div className="bento-subcard p-4 overflow-x-auto">
            <div className="min-w-[520px] h-44 flex items-end justify-between gap-2 pt-4">
              {macroForecast.points.map((pt) => {
                const incomeHeightPct = Math.max(
                  4,
                  Math.round(
                    (pt.projectedIncomeCents / maxChartScaleCents) * 100,
                  ),
                );
                const fixedInstHeightPct = Math.round(
                  (pt.projectedFixedAndInstallmentsCents / maxChartScaleCents) *
                    100,
                );
                const varHeightPct = Math.round(
                  (pt.projectedVariableExpensesCents / maxChartScaleCents) *
                    100,
                );
                const hasDrop = installmentDropMonths.has(pt.monthKey);

                return (
                  <div
                    key={`chart_${pt.monthKey}`}
                    className="flex-1 min-w-[28px] h-full flex flex-col items-center justify-end gap-1.5"
                  >
                    <div className="w-full flex-1 flex items-end justify-center gap-1">
                      <div
                        title={`${pt.monthKey} · Receita: ${formatBRL(pt.projectedIncomeCents)}`}
                        className="w-2.5 sm:w-3 rounded-t-md bg-[var(--pop-emerald)] transition-all"
                        style={{ height: `${incomeHeightPct}%` }}
                      />
                      <div className="w-2.5 sm:w-3 h-full flex flex-col justify-end gap-0.5">
                        {varHeightPct > 0 && (
                          <div
                            title={`Variáveis: ${formatBRL(pt.projectedVariableExpensesCents)}`}
                            className="w-full rounded-t-md bg-[var(--pop-marigold)] transition-all"
                            style={{ height: `${varHeightPct}%` }}
                          />
                        )}
                        <div
                          title={`Fixos + Parcelas: ${formatBRL(pt.projectedFixedAndInstallmentsCents)}`}
                          className="w-full rounded-t-md bg-[var(--pop-coral)] transition-all"
                          style={{
                            height: `${Math.max(2, fixedInstHeightPct)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-semibold tabular-nums whitespace-nowrap ${
                        hasDrop
                          ? 'text-[var(--text-emerald)] font-bold'
                          : pt.isCashValley
                            ? 'text-[var(--text-coral)] font-bold'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {pt.monthKey.slice(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tabela Detalhada Mês a Mês */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] text-xs">
                <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                  Mês
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Receita Projetada
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Fixos + Parcelas
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Variáveis
                </th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                  Saldo Líquido
                </th>
                <th className="py-2.5 pl-3 font-semibold text-right whitespace-nowrap">
                  Patrimônio Acumulado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {macroForecast.points.map((pt) => {
                const hasDrop = installmentDropMonths.has(pt.monthKey);
                return (
                  <tr
                    key={pt.monthKey}
                    className={
                      pt.isCashValley
                        ? 'bg-[var(--pop-coral)]/8'
                        : hasDrop
                          ? 'bg-[var(--pop-emerald)]/6'
                          : ''
                    }
                  >
                    <td className="py-2.5 pr-3 font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                      <span>{pt.monthKey}</span>
                      {hasDrop && (
                        <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-emerald)]">
                          <TrendingUp className="w-3 h-3" />
                          <span>Alívio de parcelas</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--text-emerald)] font-semibold whitespace-nowrap">
                      {formatBRL(pt.projectedIncomeCents)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                      <span>
                        {formatBRL(pt.projectedFixedAndInstallmentsCents)}
                      </span>
                      {pt.committedInstallmentsCents > 0 && (
                        <span className="block text-[10px] text-[var(--text-secondary)]">
                          Parcelas: {formatBRL(pt.committedInstallmentsCents)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {formatBRL(pt.projectedVariableExpensesCents)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right tabular-nums font-bold whitespace-nowrap ${
                        pt.netMonthlyDeltaCents >= 0
                          ? 'text-[var(--text-emerald)]'
                          : 'text-[var(--text-coral)]'
                      }`}
                    >
                      {pt.netMonthlyDeltaCents > 0 ? '+' : ''}
                      {formatBRL(pt.netMonthlyDeltaCents)}
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right tabular-nums font-bold whitespace-nowrap ${
                        pt.isCashValley
                          ? 'text-[var(--text-coral)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatBRL(pt.cumulativeWealthCents)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </BentoCard>
    </div>
  );
};
