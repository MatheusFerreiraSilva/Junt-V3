import React, { useMemo } from 'react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  buildCopilotFinancialSnapshot,
  buildWhatsAppBriefText,
} from '../../domain/copilotContextAndGuardrails';
import { isFamilyPoolMode } from '../../domain/familyPoolHelpers';
import { summarizeFamilyPoolMonthFlow } from '../../domain/familyPoolViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import type { SubModuleId } from '../../types/finance';
import { CoupleAgreementsView } from './CoupleAgreementsView';
import { CoupleSyncView } from './CoupleSyncView';
import { DecisionEntryView } from './DecisionEntryView';
import { WhatIfEntryView } from './WhatIfEntryView';

export interface CoupleHubScreenProps {
  subModule?: SubModuleId;
}

export const CoupleHubScreen: React.FC<CoupleHubScreenProps> = ({
  subModule = 'couple_sync',
}) => {
  const { state, snapshot } = useFinanceData();
  const { fireState } = useFirePortfolio();
  const {
    referenceDate,
    targetMonth,
    openSettingsPanel,
    openSubModule,
    setWhatIfDrawerOpen,
    setClosingRitualOpen,
  } = useFinanceUI();
  const {
    addTransaction,
    saveCoupleAgreement,
    updateHouseholdSettings,
    commitDecisionPurchase,
    addWishToQuarantine,
    updateWishQuarantineStatus,
    removeWishFromQuarantine,
  } = useFinanceActions();

  const { couple, visibilityFlags, allowanceCommitmentsSummary } = snapshot;
  const { partnerA } = resolveHouseholdPartners(state.household);
  const memberList = Object.values(state.household.members);
  const isFamilyPool = isFamilyPoolMode(state.household);

  const briefWhatsAppText = useMemo(
    () =>
      buildWhatsAppBriefText(
        buildCopilotFinancialSnapshot(state, fireState, snapshot),
      ),
    [fireState, snapshot, state],
  );

  const monthlyFlowSummary = useMemo(
    () =>
      summarizeFamilyPoolMonthFlow(
        snapshot.flowHub.ledgerEntries,
        state.potMovements,
        targetMonth,
      ),
    [snapshot.flowHub.ledgerEntries, state.potMovements, targetMonth],
  );

  const resolvedSubModule =
    subModule === 'agreements' ||
    subModule === 'decision' ||
    subModule === 'whatif'
      ? subModule
      : 'couple_sync';

  const headerTitle = visibilityFlags.showCoupleFeatures
    ? 'Casal & Decisões'
    : 'Meu Espaço & Decisões';
  const headerSubtitle = visibilityFlags.showCoupleFeatures
    ? isFamilyPool
      ? 'Dinheiro da Família, mesada, decisões com calma e testes "E Se?"'
      : 'Modo antigo, mesada, decisões com calma e testes "E Se?"'
    : 'Combinados, mesada, pausa de 48h e testes "E Se?"';

  return (
    <div data-testid="couple-hub-screen" className="space-y-5">
      <div className="space-y-1">
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
          {headerTitle}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          {headerSubtitle}
        </p>
      </div>

      {resolvedSubModule === 'couple_sync' && (
        <CoupleSyncView
          household={state.household}
          accounts={state.accounts}
          equalization={couple.equalization}
          copilotWhatsAppText={couple.copilotWhatsAppText}
          briefWhatsAppText={briefWhatsAppText}
          referenceDate={referenceDate}
          targetMonth={targetMonth}
          showCoupleFeatures={visibilityFlags.showCoupleFeatures}
          monthlySummary={monthlyFlowSummary}
          onRegisterSettlement={addTransaction}
          onOpenSettings={openSettingsPanel}
          onOpenClosingRitual={() => setClosingRitualOpen(true)}
          onSwitchToFamilyPool={() =>
            updateHouseholdSettings({
              splitRuleMode: 'family_pool',
              legacySplitOptIn: false,
            })
          }
        />
      )}

      {resolvedSubModule === 'agreements' && (
        <CoupleAgreementsView
          state={state}
          targetMonth={targetMonth}
          agreements={couple.agreements}
          members={memberList}
          currentAuthorUid={partnerA?.uid ?? 'owner'}
          activeAllowanceCommitments={allowanceCommitmentsSummary.activeItems}
          showCoupleFeatures={visibilityFlags.showCoupleFeatures}
          onSaveAgreement={saveCoupleAgreement}
        />
      )}

      {resolvedSubModule === 'decision' && (
        <DecisionEntryView
          state={state}
          targetMonth={targetMonth}
          referenceDate={referenceDate}
          effectiveScope={snapshot.effectiveScope}
          showCoupleFeatures={visibilityFlags.showCoupleFeatures}
          onCommitDecisionPurchase={commitDecisionPurchase}
          onAddWishToQuarantine={addWishToQuarantine}
          onUpdateWishQuarantineStatus={updateWishQuarantineStatus}
          onRemoveWishFromQuarantine={removeWishFromQuarantine}
          onNavigateSubModule={openSubModule}
        />
      )}

      {resolvedSubModule === 'whatif' && (
        <WhatIfEntryView
          state={state}
          baselineSnapshot={snapshot}
          targetMonth={targetMonth}
          referenceDate={referenceDate}
          profileMode={state.household.profileMode}
          onOpenSandboxDrawer={() => setWhatIfDrawerOpen(true)}
          onOpenClosingRitual={() => setClosingRitualOpen(true)}
        />
      )}
    </div>
  );
};
