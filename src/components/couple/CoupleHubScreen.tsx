import React from 'react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { CopilotWhatsAppCard } from './CopilotWhatsAppCard';
import { CoupleAgreementsBoard } from './CoupleAgreementsBoard';
import { HouseholdSettingsPanel } from './HouseholdSettingsPanel';
import { PartnerEqualizationCard } from './PartnerEqualizationCard';

export const CoupleHubScreen: React.FC = () => {
  const { state, snapshot, scenarioKey } = useFinanceData();
  const { referenceDate, targetMonth, setImportOpen, setOnboardingOpen } =
    useFinanceUI();
  const {
    addTransaction,
    saveCoupleAgreement,
    switchProfileMode,
    switchExperienceTier,
    updateHouseholdSettings,
    updatePartnerIncomeWeights,
    addBankAccount,
    addCreditCard,
    switchScenario,
    resetScenario,
    importSnapshot,
  } = useFinanceActions();

  const { couple, visibilityFlags } = snapshot;
  const { partnerA } = resolveHouseholdPartners(state.household);
  const memberList = Object.values(state.household.members);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
          {visibilityFlags.showCoupleFeatures
            ? 'Hub do Casal & Ajustes'
            : 'Meu Espaço & Ajustes'}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          {visibilityFlags.showCoupleFeatures
            ? 'Equalização bilateral sem atritos, combinados com histórico, Modo Copiloto e ajustes do espaço'
            : 'Preferências de perfil, contas, cartões e portabilidade Local-First dos seus dados'}
        </p>
      </div>

      {visibilityFlags.showCoupleFeatures && (
        <>
          <PartnerEqualizationCard
            household={state.household}
            accounts={state.accounts}
            equalization={couple.equalization}
            referenceDate={referenceDate}
            onRegisterSettlement={addTransaction}
          />

          <CopilotWhatsAppCard
            copilotWhatsAppText={couple.copilotWhatsAppText}
            monthKey={targetMonth}
          />

          <CoupleAgreementsBoard
            agreements={couple.agreements}
            members={memberList}
            currentAuthorUid={partnerA?.uid ?? 'owner'}
            onSaveAgreement={saveCoupleAgreement}
          />
        </>
      )}

      <HouseholdSettingsPanel
        state={state}
        scenarioKey={scenarioKey}
        showCoupleFeatures={visibilityFlags.showCoupleFeatures}
        targetMonth={targetMonth}
        onSwitchProfileMode={switchProfileMode}
        onSwitchExperienceTier={switchExperienceTier}
        onUpdateSettings={updateHouseholdSettings}
        onUpdatePartnerIncomeWeights={updatePartnerIncomeWeights}
        onAddBankAccount={addBankAccount}
        onAddCreditCard={addCreditCard}
        onSwitchScenario={switchScenario}
        onResetScenario={resetScenario}
        onImportSnapshot={importSnapshot}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        onOpenImport={() => setImportOpen(true)}
      />
    </div>
  );
};
