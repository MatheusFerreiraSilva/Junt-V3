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
