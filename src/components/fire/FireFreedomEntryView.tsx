import React, { useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { useFinanceData } from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import { buildFreedomScreenViewModel } from '../../domain/fireFreedomViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { FreedomHeroCard } from './freedom/FreedomHeroCard';
import { FreedomMilestonesLadder } from './freedom/FreedomMilestonesLadder';
import { HorizonGoalsSheet } from './freedom/HorizonGoalsSheet';
import { RecordContributionDrawer } from './portfolio/RecordContributionDrawer';
import { FireWhatIfView } from './whatif/FireWhatIfView';

export interface FireFreedomEntryViewProps {
  onOpenPortfolio: () => void;
}

export const FireFreedomEntryView: React.FC<FireFreedomEntryViewProps> = ({
  onOpenPortfolio,
}) => {
  const { state } = useFinanceData();
  const {
    fireState,
    isFireEnabled,
    enableFirePortfolio,
    setSwrBps,
    setModeView,
    setShowCockpitFreedomPill,
    saveHorizonGoals,
  } = useFirePortfolio();

  const [subTab, setSubTab] = useState<'overview' | 'whatif'>('overview');
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [contributionOpen, setContributionOpen] = useState(false);

  const isSolo = state.household.profileMode === 'individual_solo';
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );
  const partnerALabel = partnerA?.name?.split(' ')[0] || 'Membro 1';
  const partnerBLabel = partnerB?.name?.split(' ')[0] || 'Membro 2';

  const viewModel = useMemo(
    () => buildFreedomScreenViewModel(fireState, new Date().toISOString()),
    [fireState],
  );

  return (
    <div
      data-testid={isFireEnabled ? 'fire-freedom-active' : 'fire-freedom-view'}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Seções de Liberdade FIRE"
          className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
        >
          {(
            [
              { id: 'overview', label: 'Visão geral' },
              { id: 'whatif', label: 'E se? FIRE' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`fire-freedom-tab-${tab.id}`}
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                    : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'whatif' ? (
        <FireWhatIfView />
      ) : (
        <>
          <FreedomHeroCard
            isFireEnabled={isFireEnabled}
            viewModel={viewModel}
            pillars={fireState.pillars}
            showCockpitPill={fireState.settings.showCockpitFreedomPill === true}
            onEnableFire={enableFirePortfolio}
            onChangeSwr={setSwrBps}
            onChangeModeView={setModeView}
            onToggleCockpitPill={setShowCockpitFreedomPill}
            onOpenGoals={() => setGoalsOpen(true)}
            onOpenContribution={() => setContributionOpen(true)}
            onOpenPortfolio={onOpenPortfolio}
          />

          {isFireEnabled && (
            <FreedomMilestonesLadder milestones={viewModel.milestones} />
          )}

          <p className="text-[11px] text-[var(--text-secondary)] px-1 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Conteúdo educativo. Não constitui recomendação de investimento (CVM).
            </span>
          </p>
        </>
      )}

      <HorizonGoalsSheet
        isOpen={goalsOpen}
        settings={fireState.settings}
        onClose={() => setGoalsOpen(false)}
        onSave={saveHorizonGoals}
      />

      <RecordContributionDrawer
        isOpen={contributionOpen}
        onClose={() => setContributionOpen(false)}
        partnerALabel={partnerALabel}
        partnerBLabel={partnerBLabel}
        isSolo={isSolo}
      />
    </div>
  );
};
