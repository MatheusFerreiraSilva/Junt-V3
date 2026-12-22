import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Clock, Film, Info } from 'lucide-react';
import { useFinanceData } from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import { detectNewlyUnlockedFireMilestones } from '../../domain/cinemaVaultHelpers';
import { buildFreedomScreenViewModel } from '../../domain/fireFreedomViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import { formatBRL } from '../../utils/currency';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { FreedomRealVsNominalChart } from './charts/FreedomRealVsNominalChart';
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
  const { cinemaVault, openCinemaRoom, triggerRareCinemaMilestone } =
    useDopamineStage();
  const familySnapshot = useFamilyFinancialSnapshot();
  const inTransitToFireCents =
    familySnapshot.potsAndFireBridge.inTransitToFireCents;

  const [subTab, setSubTab] = useState<'overview' | 'whatif'>('overview');
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [contributionOpen, setContributionOpen] = useState(false);
  const sessionCheckDoneRef = useRef(false);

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

  // Checagem única por sessão (máx. 1 cutscene; grava antes para jamais entrar em loop no F5)
  useEffect(() => {
    if (sessionCheckDoneRef.current) return;
    if (!isFireEnabled || viewModel.currentBalanceCents <= 0) return;

    sessionCheckDoneRef.current = true;
    const newly = detectNewlyUnlockedFireMilestones({
      isFireEnabled,
      currentBalanceCents: viewModel.currentBalanceCents,
      milestones: viewModel.milestones,
      vault: cinemaVault,
    });

    if (newly.length === 0) return;

    newly.forEach((item, index) => {
      triggerRareCinemaMilestone(item.milestoneId, {
        highlightValueCents: item.targetCents,
        autoOpenOverlay: index === 0,
      });
    });
  }, [
    cinemaVault,
    isFireEnabled,
    triggerRareCinemaMilestone,
    viewModel.currentBalanceCents,
    viewModel.milestones,
  ]);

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

        <button
          type="button"
          onClick={openCinemaRoom}
          data-testid="fire-open-cinema-room-btn"
          className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Film className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
          <span>Sala de Cinema</span>
        </button>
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

          {inTransitToFireCents > 0 && (
            <div
              data-testid="freedom-in-transit-notice"
              className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/[0.05] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-primary)] font-semibold tabular-nums">
                <Clock className="w-4 h-4 text-[#047857] dark:text-[#34D399] shrink-0" />
                <span>
                  Em trânsito para a Carteira FIRE:{' '}
                  <strong>{formatBRL(inTransitToFireCents)}</strong> aguardando
                  distribuição
                </span>
              </span>
              <button
                type="button"
                onClick={onOpenPortfolio}
                className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] cursor-pointer"
              >
                <span>Ir para Carteira FIRE</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isFireEnabled && (
            <>
              <FreedomMilestonesLadder milestones={viewModel.milestones} />
              <FreedomRealVsNominalChart fireState={fireState} />
            </>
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
