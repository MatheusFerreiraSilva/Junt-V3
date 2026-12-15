import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  FileSpreadsheet,
  ListOrdered,
  SlidersHorizontal,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { countBudgetOverruns } from '../../domain/flowLedgerHelpers';
import { CashflowCalendarForecast } from './CashflowCalendarForecast';
import { CategoryBudgetsPanel } from './CategoryBudgetsPanel';
import { UnifiedLedgerList } from './UnifiedLedgerList';

export type FlowSubTab = 'ledger' | 'budgets' | 'calendar';

export interface FlowHubScreenProps {
  activeTab: FlowSubTab;
  onChangeTab: (tab: FlowSubTab) => void;
}

export const FlowHubScreen: React.FC<FlowHubScreenProps> = ({
  activeTab,
  onChangeTab,
}) => {
  const { snapshot } = useFinanceData();
  const { setImportOpen } = useFinanceUI();
  const { flowHub, cockpit } = snapshot;

  const triageTotalCount =
    flowHub.pendingTriageCount + flowHub.possibleDuplicateCount;

  const overrunCount = useMemo(
    () => countBudgetOverruns(cockpit.budgetsReport.statuses),
    [cockpit.budgetsReport.statuses],
  );

  const hasCashValley = flowHub.calendarCashflow.hasCashValley;

  const tabs: Array<{
    id: FlowSubTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badgeCount?: number;
    hasAlertDot?: boolean;
  }> = [
    {
      id: 'ledger',
      label: 'Extrato Unificado',
      icon: ListOrdered,
      badgeCount: triageTotalCount > 0 ? triageTotalCount : undefined,
    },
    {
      id: 'budgets',
      label: 'Orçamentos & Remanejamento',
      icon: SlidersHorizontal,
      badgeCount: overrunCount > 0 ? overrunCount : undefined,
    },
    {
      id: 'calendar',
      label: 'Calendário & Previsão',
      icon: CalendarRange,
      hasAlertDot: hasCashValley,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Navegação por Sub-Abas do Fluxo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Fluxo, Razão &amp; Orçamentos
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Extrato em centavos, proveniência de tetos e previsão de caixa
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            data-testid="open-statement-import-flow"
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[var(--pop-lime)]" />
            <span>Importar Extrato (CSV/OFX)</span>
          </button>

          <nav
            aria-label="Sub-abas do Fluxo"
            className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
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

      {/* Conteúdo da Sub-Aba Ativa */}
      {activeTab === 'ledger' && <UnifiedLedgerList />}
      {activeTab === 'budgets' && <CategoryBudgetsPanel />}
      {activeTab === 'calendar' && <CashflowCalendarForecast />}
    </div>
  );
};
