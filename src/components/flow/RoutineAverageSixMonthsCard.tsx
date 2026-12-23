import React from 'react';
import { AlertCircle, History, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { RoutineAverageDisplayModel } from '../../domain/spendingTruthViewHelpers';
import { SvgHorizontalComparisonBars } from '../charts/SvgHorizontalComparisonBars';
import { BentoCard } from '../shared/BentoCard';

export interface RoutineAverageSixMonthsCardProps {
  model: RoutineAverageDisplayModel;
  onQuickAddExpense?: () => void;
}

export const RoutineAverageSixMonthsCard: React.FC<
  RoutineAverageSixMonthsCardProps
> = ({ model, onQuickAddExpense }) => {
  if (model.state === 'loading') {
    return (
      <BentoCard
        title="Gasto real vs. Média de 6 meses"
        subtitle="Carregando histórico fechado..."
        className="space-y-3"
      >
        <div
          data-testid="routine-average-loading"
          className="animate-pulse space-y-2.5"
        >
          <div className="h-16 rounded-2xl bg-[var(--bg-surface-elevated)]" />
          <div className="h-24 rounded-2xl bg-[var(--bg-surface-elevated)]" />
        </div>
      </BentoCard>
    );
  }

  if (model.state === 'error') {
    return (
      <BentoCard title="Gasto real vs. Média de 6 meses">
        <div
          role="alert"
          data-testid="routine-average-error"
          className="rounded-2xl border border-[var(--pop-coral)]/40 bg-[#F15B4C]/10 p-4 flex items-start gap-2.5 text-xs text-[var(--text-primary)]"
        >
          <AlertCircle className="w-4 h-4 text-[var(--text-coral)] shrink-0 mt-0.5" />
          <span>{model.errorMessage ?? 'Não foi possível carregar a média de 6 meses agora.'}</span>
        </div>
      </BentoCard>
    );
  }

  const DeltaIcon =
    model.deltaDirection === 'above'
      ? TrendingUp
      : model.deltaDirection === 'below'
        ? TrendingDown
        : History;

  const deltaToneClass =
    model.deltaDirection === 'above'
      ? 'text-[var(--text-coral)]'
      : model.deltaDirection === 'below'
        ? 'text-[var(--text-emerald)]'
        : 'text-[var(--text-secondary)]';

  return (
    <BentoCard
      title="Gasto real vs. Média de 6 meses"
      subtitle={model.historyNoteText}
      rightAction={
        <span
          data-testid="routine-average-history-badge"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap"
        >
          <History className="w-3.5 h-3.5 text-[var(--pop-cobalt)] shrink-0" />
          <span>{model.historyBadgeText}</span>
        </span>
      }
      className="space-y-4"
    >
      {model.state === 'empty' ? (
        <div
          data-testid="routine-average-empty"
          className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-2.5"
        >
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Sem histórico completo ainda
          </p>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Registre suas despesas do dia a dia para comparar o gasto real do mês com a média dos últimos 6 meses fechados.
          </p>
          {onQuickAddExpense && (
            <button
              type="button"
              onClick={onQuickAddExpense}
              className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
            >
              Lançar primeira despesa
            </button>
          )}
        </div>
      ) : (
        <div data-testid="routine-average-card" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bento-subcard p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Gasto real no mês
              </span>
              <p
                data-testid="routine-current-real-value"
                className="text-lg font-bold text-[var(--text-primary)] tabular-nums"
              >
                {model.currentMonthRealFormatted}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Rotina: {model.currentMonthRoutineFormatted}
              </p>
            </div>

            <div className="bento-subcard p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Média de 6 meses
              </span>
              <p
                data-testid="routine-six-month-value"
                className="text-lg font-bold text-[var(--text-primary)] tabular-nums"
              >
                {model.routineAverageFormatted}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {model.isPartialHistory
                  ? `${model.monthsUsed} de 6 meses fechados`
                  : 'Janela de 6 meses fechados'}
              </p>
            </div>

            <div className="bento-subcard p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Ritmo da rotina
              </span>
              <p
                className={`text-sm font-bold inline-flex items-center gap-1.5 tabular-nums ${deltaToneClass}`}
              >
                <DeltaIcon className="w-4 h-4 shrink-0" />
                <span>{model.deltaBadgeText}</span>
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Itens fora da rotina não distorcem a média
              </p>
            </div>
          </div>

          {model.outliersInclusionNote && (
            <div
              data-testid="routine-outliers-note"
              className="rounded-xl border border-[var(--pop-marigold)]/35 bg-[var(--pop-marigold)]/10 px-3.5 py-2 flex items-center gap-2 text-xs text-[var(--text-primary)] tabular-nums"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--text-marigold)] shrink-0" />
              <span>{model.outliersInclusionNote}</span>
            </div>
          )}

          {model.comparisonBarItems.length > 0 && (
            <SvgHorizontalComparisonBars
              ariaLabel="Comparativo por categoria entre gasto real do mês e média de 6 meses"
              items={model.comparisonBarItems}
              actualCaption="Gasto real"
              targetCaption="Média de 6 meses"
              emptyTitle="Sem categorias com gasto histórico"
              emptyDescription="As categorias com despesas recentes aparecem aqui assim que houver movimentações."
              testId="routine-average-bars"
            />
          )}
        </div>
      )}
    </BentoCard>
  );
};
