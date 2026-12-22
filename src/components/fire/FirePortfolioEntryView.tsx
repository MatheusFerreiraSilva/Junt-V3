import React, { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { useFinanceData } from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import type { FireContributionMode } from '../../domain/contributionAllocationEngine';
import { buildDriftRadarView } from '../../domain/fireExecutionViewHelpers';
import {
  computeCheckInZenStatus,
  computeOwnerFilteredPillarView,
} from '../../domain/firePortfolioViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import type { Cents, PendingFireContribution } from '../../types/fire';
import { DriftRadarCard } from './portfolio/DriftRadarCard';
import { EditPillarsDrawer } from './portfolio/EditPillarsDrawer';
import { PortfolioDonutAndDriftChart } from './charts/PortfolioDonutAndDriftChart';
import { PortfolioSnapshotsTimelineChart } from './charts/PortfolioSnapshotsTimelineChart';
import { PortfolioHistoryAndBackupCard } from './portfolio/PortfolioHistoryAndBackupCard';
import { PortfolioPillarsGrid } from './portfolio/PortfolioPillarsGrid';
import { PortfolioSummaryHeader } from './portfolio/PortfolioSummaryHeader';
import { RecordContributionDrawer } from './portfolio/RecordContributionDrawer';
import { UpdateBalancesDrawer } from './portfolio/UpdateBalancesDrawer';
import { WithdrawalSimulatorPanel } from './portfolio/WithdrawalSimulatorPanel';

export interface FirePortfolioEntryViewProps {
  onOpenFreedom?: () => void;
  initialPendingContribution?: PendingFireContribution | null;
  initialPrefillAmountCents?: Cents;
  initialPrefillNote?: string;
  onClearInitialPrefill?: () => void;
}

export const FirePortfolioEntryView: React.FC<FirePortfolioEntryViewProps> = ({
  onOpenFreedom,
  initialPendingContribution = null,
  initialPrefillAmountCents,
  initialPrefillNote,
  onClearInitialPrefill,
}) => {
  const { state } = useFinanceData();
  const {
    fireState,
    isFireEnabled,
    ownerFilter,
    setOwnerFilter,
    enableFirePortfolio,
  } = useFirePortfolio();
  const familySnapshot = useFamilyFinancialSnapshot();

  const [subTab, setSubTab] = useState<'carteira' | 'saques'>('carteira');
  const [contributionOpen, setContributionOpen] = useState(false);
  const [contributionMode, setContributionMode] =
    useState<FireContributionMode>('standard_hamilton');
  const [activePendingItem, setActivePendingItem] =
    useState<PendingFireContribution | null>(null);
  const [prefillAmountCents, setPrefillAmountCents] = useState<Cents | undefined>(
    undefined,
  );
  const [prefillNote, setPrefillNote] = useState<string | undefined>(undefined);
  const [balancesOpen, setBalancesOpen] = useState(false);
  const [editPillarsOpen, setEditPillarsOpen] = useState(false);

  const pendingQueue = useMemo(
    () =>
      (state.pendingFireContributions ?? fireState.pendingFireContributions ?? []).filter(
        (item) => item.status === 'pending' && item.amountCents > 0,
      ),
    [fireState.pendingFireContributions, state.pendingFireContributions],
  );
  const firstPending = pendingQueue[0] ?? null;
  const inTransitToFireCents =
    familySnapshot.potsAndFireBridge.inTransitToFireCents;

  useEffect(() => {
    const hasPending = Boolean(initialPendingContribution);
    const hasAmount =
      typeof initialPrefillAmountCents === 'number' &&
      initialPrefillAmountCents > 0;
    if (!hasPending && !hasAmount) return;

    setActivePendingItem(initialPendingContribution ?? null);
    setPrefillAmountCents(
      initialPendingContribution?.amountCents ?? initialPrefillAmountCents,
    );
    setPrefillNote(initialPendingContribution?.note ?? initialPrefillNote);
    setSubTab('carteira');
    setContributionMode('standard_hamilton');
    setContributionOpen(true);
  }, [
    initialPendingContribution,
    initialPrefillAmountCents,
    initialPrefillNote,
  ]);

  const isSolo = state.household.profileMode === 'individual_solo';
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );
  const partnerALabel = partnerA?.name?.split(' ')[0] || 'Membro 1';
  const partnerBLabel = partnerB?.name?.split(' ')[0] || 'Membro 2';

  const view = useMemo(
    () => computeOwnerFilteredPillarView(fireState.pillars, ownerFilter),
    [fireState.pillars, ownerFilter],
  );

  const radar = useMemo(
    () =>
      buildDriftRadarView(
        fireState.pillars,
        ownerFilter,
        fireState.settings.rebalanceBandBps,
      ),
    [fireState.pillars, fireState.settings.rebalanceBandBps, ownerFilter],
  );

  const checkInStatus = useMemo(
    () => computeCheckInZenStatus(fireState.settings, new Date().toISOString()),
    [fireState.settings],
  );

  const openContributionWithMode = (mode: FireContributionMode) => {
    setActivePendingItem(null);
    setPrefillAmountCents(undefined);
    setPrefillNote(undefined);
    setContributionMode(mode);
    setContributionOpen(true);
  };

  const handleOpenPendingContribution = (item: PendingFireContribution) => {
    setActivePendingItem(item);
    setPrefillAmountCents(item.amountCents);
    setPrefillNote(item.note);
    setContributionMode('standard_hamilton');
    setContributionOpen(true);
  };

  const handleCloseContribution = () => {
    setContributionOpen(false);
    setActivePendingItem(null);
    setPrefillAmountCents(undefined);
    setPrefillNote(undefined);
    onClearInitialPrefill?.();
  };

  return (
    <div data-testid="fire-portfolio-view" className="space-y-4">
      {/* Sub-abas internas: Carteira | Saques */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Seções da Carteira de Longo Prazo"
          className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
        >
          {(
            [
              { id: 'carteira', label: 'Carteira' },
              { id: 'saques', label: 'Saques' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`fire-portfolio-tab-${tab.id}`}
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

      {subTab === 'carteira' ? (
        <>
          <PortfolioSummaryHeader
            view={view}
            partnerALabel={partnerALabel}
            partnerBLabel={partnerBLabel}
            isSolo={isSolo}
            ownerFilter={ownerFilter}
            onChangeOwnerFilter={setOwnerFilter}
            checkInStatus={checkInStatus}
            onOpenContribution={() => openContributionWithMode('standard_hamilton')}
            onOpenUpdateBalances={() => setBalancesOpen(true)}
            onOpenFreedom={onOpenFreedom}
            inTransitToFireCents={inTransitToFireCents}
            firstPendingContribution={firstPending}
            onDistributePending={handleOpenPendingContribution}
          />

          <PortfolioDonutAndDriftChart
            pillars={fireState.pillars}
            ownerFilter={ownerFilter}
            toleranceBps={fireState.settings.rebalanceBandBps}
          />

          <DriftRadarCard
            radar={radar}
            onOpenEditPillars={() => setEditPillarsOpen(true)}
            onOpenZeroIrContribution={() => openContributionWithMode('zero_ir_deficit')}
          />

          <PortfolioPillarsGrid
            rows={view.items}
            hasAnyBalance={view.hasAnyBalance}
            isFireEnabled={isFireEnabled}
            onEnableFire={enableFirePortfolio}
          />

          <PortfolioSnapshotsTimelineChart
            annualSnapshots={fireState.annualSnapshots}
            currentBalanceCents={view.totalBalanceCents}
            currentCostBasisCents={view.totalCostBasisCents}
          />

          <PortfolioHistoryAndBackupCard />
        </>
      ) : (
        <WithdrawalSimulatorPanel
          onGoToCarteira={() => setSubTab('carteira')}
          onOpenContribution={() => openContributionWithMode('standard_hamilton')}
        />
      )}

      <p className="text-[11px] text-[var(--text-secondary)] px-1 flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          Preset educativo B3 (dez/2026: RV 15% DARF 6015 sem isenção R$ 20k · RF 15% na fonte). Não constitui recomendação de investimento (CVM).
        </span>
      </p>

      <RecordContributionDrawer
        isOpen={contributionOpen}
        onClose={handleCloseContribution}
        partnerALabel={partnerALabel}
        partnerBLabel={partnerBLabel}
        isSolo={isSolo}
        defaultOwnerScope={ownerFilter}
        initialMode={contributionMode}
        pendingContribution={activePendingItem}
        initialAmountCents={prefillAmountCents}
        initialNote={prefillNote}
      />

      <UpdateBalancesDrawer
        isOpen={balancesOpen}
        onClose={() => setBalancesOpen(false)}
      />

      <EditPillarsDrawer
        isOpen={editPillarsOpen}
        onClose={() => setEditPillarsOpen(false)}
      />
    </div>
  );
};
