import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  Car,
  Check,
  CheckCircle2,
  GraduationCap,
  HeartPulse,
  Home,
  LayoutGrid,
  Pencil,
  ShieldAlert,
  Sparkles,
  Tag,
  User,
  Utensils,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { buildCategoryBudgetBarsData } from '../../domain/flowChartsViewHelpers';
import type { RoutineAverageDisplayModel } from '../../domain/spendingTruthViewHelpers';
import type { CategoryBudgetStatus } from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { SvgHorizontalComparisonBars } from '../charts/SvgHorizontalComparisonBars';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';
import { QuickRebalanceModal } from './QuickRebalanceModal';
import { ReinforcementProvenanceBar } from './ReinforcementProvenanceBar';
import { RoutineAverageSixMonthsCard } from './RoutineAverageSixMonthsCard';

export interface CategoryBudgetsPanelProps {
  routineAverageModel?: RoutineAverageDisplayModel;
  onQuickAddExpense?: () => void;
}

function renderCategoryIcon(iconName: string): React.ReactNode {
  const cls = 'w-4 h-4';
  switch (iconName) {
    case 'utensils':
      return <Utensils className={cls} />;
    case 'home':
      return <Home className={cls} />;
    case 'car':
      return <Car className={cls} />;
    case 'heart-pulse':
      return <HeartPulse className={cls} />;
    case 'sparkles':
      return <Sparkles className={cls} />;
    case 'user':
      return <User className={cls} />;
    case 'graduation-cap':
      return <GraduationCap className={cls} />;
    default:
      return <Tag className={cls} />;
  }
}

export const CategoryBudgetsPanel: React.FC<CategoryBudgetsPanelProps> = ({
  routineAverageModel,
  onQuickAddExpense,
}) => {
  const { snapshot } = useFinanceData();
  const { targetMonth } = useFinanceUI();
  const { applyBudgetRebalance, setCategoryBaseBudget } = useFinanceActions();

  const { budgetsReport, safeToSpend } = snapshot.cockpit;
  const { statuses, invariantCheck } = budgetsReport;

  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [editingLimitText, setEditingLimitText] = useState('');
  const [rebalanceTarget, setRebalanceTarget] =
    useState<CategoryBudgetStatus | null>(null);
  const [viewMode, setViewMode] = useState<'both' | 'chart' | 'list'>('both');

  const barsData = useMemo(
    () => buildCategoryBudgetBarsData(statuses),
    [statuses],
  );

  const startEditLimit = (st: CategoryBudgetStatus) => {
    setEditingCategoryId(st.categoryId);
    setEditingLimitText(formatBRL(st.baseLimitCents, { showSymbol: false }));
  };

  const commitEditLimit = (categoryId: string) => {
    const parsedCents = Math.max(0, parseBRLInput(editingLimitText));
    setCategoryBaseBudget(categoryId, targetMonth, parsedCents);
    setEditingCategoryId(null);
  };

  return (
    <div className="space-y-5">
      {/* Resumo Global de Integridade Orçamentária */}
      <BentoCard
        title="Orçamentos & Integridade"
        subtitle={`Competência ${targetMonth} · Conservação de soma garantida pela Lei #4`}
        rightAction={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border whitespace-nowrap ${
              invariantCheck.isBalanced
                ? 'bg-[var(--pop-emerald)]/12 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]'
                : 'bg-[var(--pop-coral)]/12 border-[var(--pop-coral)]/40 text-[var(--pop-coral)]'
            }`}
          >
            {invariantCheck.isBalanced ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5" />
            )}
            <span>
              {invariantCheck.isBalanced
                ? 'Orçamento Equilibrado'
                : 'Revisar Balanço'}
            </span>
          </span>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatPill
            label="Total Base Configurado"
            value={formatBRL(invariantCheck.totalBaseCents)}
            hint="Soma original das categorias"
            tone="cobalt"
          />
          <StatPill
            label="Total Efetivo Atual"
            value={formatBRL(invariantCheck.totalEffectiveCents)}
            hint={
              invariantCheck.freeReserveInjectedCents > 0
                ? `Inclui ${formatBRL(invariantCheck.freeReserveInjectedCents)} da Reserva Livre`
                : 'Igual ao total base após remanejamentos'
            }
            tone="emerald"
          />
          <StatPill
            label="Gasto Realizado no Mês"
            value={formatBRL(budgetsReport.totalSpentCents)}
            hint={`Saldo livre nos tetos: ${formatBRL(budgetsReport.totalRemainingCents)}`}
            tone={budgetsReport.totalRemainingCents < 0 ? 'coral' : 'neutral'}
          />
        </div>
      </BentoCard>

      {/* Comparativo Visual Orçado vs. Realizado (Etapa V2-33) */}
      <BentoCard
        title="Comparativo Orçado vs. Realizado"
        subtitle={
          barsData.isEmpty
            ? 'Nenhuma categoria configurada ainda neste ciclo'
            : `${barsData.items.length} categorias · ${barsData.attentionCount === 0 ? 'todas sob controle' : `${barsData.attentionCount} exigem atenção`}`
        }
        rightAction={
          <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'chart' ? 'both' : 'chart')}
              aria-pressed={viewMode !== 'list'}
              data-testid="budgets-view-chart-btn"
              className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                viewMode !== 'list'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <BarChart3 className="w-3 h-3" />
              <span>Gráfico</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'list' ? 'both' : 'list')}
              aria-pressed={viewMode !== 'chart'}
              data-testid="budgets-view-list-btn"
              className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                viewMode !== 'chart'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Lista</span>
            </button>
          </div>
        }
      >
        {viewMode !== 'list' ? (
          <SvgHorizontalComparisonBars
            ariaLabel="Comparativo entre gasto realizado e teto efetivo por categoria"
            items={barsData.items}
            actualCaption="Realizado"
            targetCaption="Teto"
            emptyTitle="Sem orçamentos neste ciclo"
            emptyDescription="Carregue um cenário ou defina tetos mensais para comparar o avanço por categoria."
            testId="budgets-comparison-bars"
          />
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">
            Exibindo apenas os cards de edição abaixo. Toque em Gráfico para comparar lado a lado.
          </p>
        )}
      </BentoCard>

      {routineAverageModel && (
        <RoutineAverageSixMonthsCard
          model={routineAverageModel}
          onQuickAddExpense={onQuickAddExpense}
        />
      )}

      {/* Grid de Categorias */}
      {viewMode === 'chart' ? null : statuses.length === 0 ? (
        <BentoCard className="py-8 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhuma categoria disponível no ciclo.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Carregue um cenário ou registre lançamentos para gerenciar tetos
            mensais.
          </p>
        </BentoCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {statuses.map((st) => {
            const isOver = st.overrunCents > 0;
            const barPct = Math.min(100, Math.max(0, Math.round(st.usagePercent)));
            const barColor = isOver
              ? 'bg-[var(--pop-coral)]'
              : st.usagePercent >= 80
                ? 'bg-[var(--pop-marigold)]'
                : 'bg-[var(--pop-emerald)]';

            const showProvenance =
              st.receivedReinforcementsCents > 0 ||
              st.cededReinforcementsCents > 0 ||
              st.provenanceTrail.length > 0;

            const isEditing = editingCategoryId === st.categoryId;

            return (
              <BentoCard
                key={st.categoryId}
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Cabeçalho da Categoria */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                        {renderCategoryIcon(st.icon)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                          {st.categoryName}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {st.usagePercent.toFixed(0)}% do teto efetivo usado
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm sm:text-base font-bold tabular-nums ${
                          isOver
                            ? 'text-[var(--pop-coral)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatBRL(st.spentCents)}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        de {formatBRL(st.effectiveLimitCents)}
                      </p>
                    </div>
                  </div>

                  {/* Barra de Progresso */}
                  <div className="space-y-1.5">
                    <div
                      role="progressbar"
                      aria-label={`Consumo em ${st.categoryName}`}
                      aria-valuenow={barPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      {/* Edição Inline do Teto Base */}
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Novo teto base para ${st.categoryName}`}
                            value={editingLimitText}
                            onChange={(e) => setEditingLimitText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitEditLimit(st.categoryId);
                              } else if (e.key === 'Escape') {
                                setEditingCategoryId(null);
                              }
                            }}
                            className="w-28 min-h-[32px] rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--pop-lime)] px-2 text-xs font-bold text-[var(--text-primary)] tabular-nums"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => commitEditLimit(st.categoryId)}
                            aria-label={`Salvar teto de ${st.categoryName}`}
                            className="min-h-[32px] min-w-[32px] rounded-lg bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCategoryId(null)}
                            aria-label="Cancelar edição do teto"
                            className="min-h-[32px] min-w-[32px] rounded-lg bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditLimit(st)}
                          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer tabular-nums"
                        >
                          <span>
                            Teto base: {formatBRL(st.baseLimitCents)}
                          </span>
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}

                      <span
                        className={`tabular-nums font-semibold ${
                          isOver
                            ? 'text-[var(--pop-coral)]'
                            : 'text-[var(--text-emerald)]'
                        }`}
                      >
                        {isOver
                          ? `Estouro de ${formatBRL(st.overrunCents)}`
                          : `Folga ${formatBRL(st.remainingCents)}`}
                      </span>
                    </div>

                    <p
                      data-testid={`category-six-month-avg-${st.categoryId}`}
                      className="text-[11px] text-[var(--text-secondary)] tabular-nums"
                    >
                      {routineAverageModel?.categoryAverageMap[st.categoryId]
                        ?.labelText ?? 'Média de 6 meses: —'}
                    </p>
                  </div>

                  {/* Barra de Proveniência (Lei #4) */}
                  {showProvenance && <ReinforcementProvenanceBar status={st} />}
                </div>

                {/* Botão Contextual de Remanejamento */}
                <button
                  type="button"
                  onClick={() => setRebalanceTarget(st)}
                  className={`w-full min-h-[40px] px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    isOver
                      ? 'bg-[var(--pop-coral)] text-white hover:brightness-95'
                      : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--pop-lime)]'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>
                    {isOver
                      ? `Cobrir estouro de ${formatBRL(st.overrunCents)}`
                      : 'Remanejar teto'}
                  </span>
                </button>
              </BentoCard>
            );
          })}
        </div>
      )}

      <QuickRebalanceModal
        isOpen={Boolean(rebalanceTarget)}
        targetCategory={rebalanceTarget}
        statuses={statuses}
        availableFreeReserveCents={safeToSpend.safeToSpendCents}
        onClose={() => setRebalanceTarget(null)}
        onApplyRebalance={applyBudgetRebalance}
      />
    </div>
  );
};
