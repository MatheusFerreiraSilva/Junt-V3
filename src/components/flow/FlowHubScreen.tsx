import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  FileSpreadsheet,
  ListOrdered,
  PieChart,
  Plus,
  Repeat,
  Scale,
  SlidersHorizontal,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { buildAllowanceDisplayModel } from '../../domain/allowanceViewHelpers';
import { countBudgetOverruns } from '../../domain/flowLedgerHelpers';
import { buildRealSpendingAndSixMonthAverage } from '../../domain/spendingTruthEngine';
import { buildRoutineAverageDisplayModel } from '../../domain/spendingTruthViewHelpers';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import { AccountReconciliationPanel } from './AccountReconciliationPanel';
import { AllowanceConfigDrawer } from './AllowanceConfigDrawer';
import { AllowanceDashboardCard } from './AllowanceDashboardCard';
import { CashflowCalendarForecast } from './CashflowCalendarForecast';
import { CategoryBudgetsPanel } from './CategoryBudgetsPanel';
import { ElasticityRolloverPanel } from './ElasticityRolloverPanel';
import { RecurringRulesManagerPanel } from './RecurringRulesManagerPanel';
import { RoutineAverageSixMonthsCard } from './RoutineAverageSixMonthsCard';
import { UnifiedLedgerList } from './UnifiedLedgerList';

export type FlowSubTab = 'ledger' | 'budgets' | 'calendar' | 'recurrences';
export type BudgetRolloverPill = 'categories' | 'elasticity' | 'reconcile';

export interface FlowHubScreenProps {
  mode?: 'ledger' | 'budgets_rollover';
  activeTab: FlowSubTab;
  onChangeTab: (tab: FlowSubTab) => void;
}

export const FlowHubScreen: React.FC<FlowHubScreenProps> = ({
  mode = 'ledger',
  activeTab,
  onChangeTab,
}) => {
  const { state, snapshot } = useFinanceData();
  const {
    targetMonth,
    setImportOpen,
    openOmni,
    reconcilingAccountId,
  } = useFinanceUI();
  const { applyAllowanceCarryoverClose } = useFinanceActions();
  const familySnapshot = useFamilyFinancialSnapshot();

  const [budgetPill, setBudgetPill] =
    useState<BudgetRolloverPill>('categories');
  const [allowanceDrawerOpen, setAllowanceDrawerOpen] = useState(false);

  const allowanceModel = useMemo(
    () =>
      buildAllowanceDisplayModel({
        summary: familySnapshot.allowanceSummary,
        household: state.household,
      }),
    [familySnapshot.allowanceSummary, state.household],
  );

  useEffect(() => {
    if (mode === 'budgets_rollover' && reconcilingAccountId) {
      setBudgetPill('reconcile');
    }
  }, [mode, reconcilingAccountId]);

  const { flowHub, cockpit, recurrences, rolloverSummary } = snapshot;

  const triageTotalCount =
    flowHub.pendingTriageCount + flowHub.possibleDuplicateCount;

  const overrunCount = useMemo(
    () => countBudgetOverruns(cockpit.budgetsReport.statuses),
    [cockpit.budgetsReport.statuses],
  );

  const hasCashValley = flowHub.calendarCashflow.hasCashValley;
  const learnedRulesCount =
    state.household.settings.learnedMerchantCategories?.length ?? 0;

  const routineAverageModel = useMemo(() => {
    const categoryNamesById: Record<string, string> = {};
    for (const cat of state.categories) {
      categoryNamesById[cat.id] = cat.name;
    }
    const report = buildRealSpendingAndSixMonthAverage({
      transactions: state.transactions,
      referenceMonthKey: targetMonth,
      scope: cockpit.effectiveScope,
      household: state.household,
      categoryIds: state.categories.map((c) => c.id),
      categoryNamesById,
    });
    return buildRoutineAverageDisplayModel({
      report,
      isSolo: state.household.profileMode === 'individual_solo',
    });
  }, [
    cockpit.effectiveScope,
    state.categories,
    state.household,
    state.transactions,
    targetMonth,
  ]);

  // Garante aba válida no modo 'ledger'
  const effectiveLedgerTab: 'ledger' | 'recurrences' | 'calendar' =
    activeTab === 'calendar'
      ? 'calendar'
      : activeTab === 'recurrences'
        ? 'recurrences'
        : 'ledger';

  if (mode === 'budgets_rollover') {
    const budgetTabs: Array<{
      id: BudgetRolloverPill;
      label: string;
      icon: React.FC<{ className?: string }>;
      badgeCount?: number;
    }> = [
      {
        id: 'categories',
        label: 'Categorias',
        icon: PieChart,
        badgeCount: overrunCount > 0 ? overrunCount : undefined,
      },
      {
        id: 'elasticity',
        label: 'Divisão & sobra',
        icon: SlidersHorizontal,
      },
      {
        id: 'reconcile',
        label: 'Saldo Real',
        icon: Scale,
        badgeCount: rolloverSummary.needsStatementImportAlert ? 1 : undefined,
      },
    ];

    return (
      <div data-testid="flow-budgets-rollover-screen" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              Orçamento e saldo real
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Tetos por área, divisão 60/30/10, o que sobra do mês e acerto com
              o banco em 1 toque
            </p>
          </div>

          <nav
            aria-label="Seções de orçamento"
            className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            {budgetTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = budgetPill === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBudgetPill(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`budgets-pill-${tab.id}`}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.badgeCount === 'number' && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums inline-flex items-center justify-center ${
                        isActive
                          ? 'bg-[#141518] text-[var(--pop-lime)]'
                          : 'bg-[var(--pop-coral)] text-white'
                      }`}
                    >
                      {tab.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {budgetPill === 'categories' && (
          <CategoryBudgetsPanel
            routineAverageModel={routineAverageModel}
            onQuickAddExpense={() => openOmni('expense')}
          />
        )}
        {budgetPill === 'elasticity' && <ElasticityRolloverPanel />}
        {budgetPill === 'reconcile' && <AccountReconciliationPanel />}
      </div>
    );
  }

  const ledgerTabs: Array<{
    id: 'ledger' | 'recurrences' | 'calendar';
    label: string;
    icon: React.FC<{ className?: string }>;
    badgeCount?: number;
    hasAlertDot?: boolean;
  }> = [
    {
      id: 'ledger',
      label: 'Extrato',
      icon: ListOrdered,
      badgeCount: triageTotalCount > 0 ? triageTotalCount : undefined,
    },
    {
      id: 'recurrences',
      label: 'Contas Fixas',
      icon: Repeat,
      badgeCount:
        recurrences.pendingOccurrences.length > 0
          ? recurrences.pendingOccurrences.length
          : undefined,
    },
    {
      id: 'calendar',
      label: 'Calendário',
      icon: CalendarRange,
      hasAlertDot: hasCashValley,
    },
  ];

  return (
    <div data-testid="flow-ledger-screen" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Extrato, Contas Fixas &amp; Calendário
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Livro-razão em centavos, recorrências idempotentes e fluxo diário
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openOmni()}
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Lançamento</span>
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            data-testid="open-statement-import-flow"
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4B6BFB]" />
            <span>Importar CSV/OFX</span>
            {learnedRulesCount > 0 && (
              <span
                title="Estabelecimentos aprendidos no dicionário local"
                className="px-2 py-0.5 rounded-full bg-[#4B6BFB]/15 text-[#2D4AE0] dark:text-[#7C95FF] text-[10px] font-bold tabular-nums"
              >
                {learnedRulesCount} aprendidas
              </span>
            )}
          </button>

          <nav
            aria-label="Sub-abas de Extrato e Recorrências"
            className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            {ledgerTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = effectiveLedgerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`ledger-pill-${tab.id}`}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.badgeCount === 'number' && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums inline-flex items-center justify-center ${
                        isActive
                          ? 'bg-[#141518] text-[var(--pop-lime)]'
                          : 'bg-[var(--pop-coral)] text-white'
                      }`}
                    >
                      {tab.badgeCount}
                    </span>
                  )}
                  {tab.hasAlertDot && (
                    <AlertTriangle
                      aria-label="Vale de caixa detectado"
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-[#141518]' : 'text-[var(--pop-coral)]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {effectiveLedgerTab === 'ledger' && (
        <div className="space-y-5">
          <AllowanceDashboardCard
            model={allowanceModel}
            onOpenConfig={() => setAllowanceDrawerOpen(true)}
            onConfirmCloseMonth={() =>
              applyAllowanceCarryoverClose(
                allowanceModel.monthKey,
                allowanceModel.nextMonthKey,
              )
            }
          />
          <UnifiedLedgerList />
          <RoutineAverageSixMonthsCard
            model={routineAverageModel}
            onQuickAddExpense={() => openOmni('expense')}
          />
        </div>
      )}
      {effectiveLedgerTab === 'recurrences' && <RecurringRulesManagerPanel />}
      {effectiveLedgerTab === 'calendar' && <CashflowCalendarForecast />}

      <AllowanceConfigDrawer
        isOpen={allowanceDrawerOpen}
        onClose={() => setAllowanceDrawerOpen(false)}
        availableSurplusCents={
          familySnapshot.allowanceSummary.surplus.availableSurplusCents
        }
        pendingFireContributionsCents={
          familySnapshot.potsAndFireBridge.inTransitToFireCents
        }
      />
    </div>
  );
};
