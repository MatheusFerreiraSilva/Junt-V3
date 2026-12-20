/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState } from 'react';
import { DopamineStageProvider } from './components/dopamine/DopamineStageProvider';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import { CoupleHubScreen } from './components/couple/CoupleHubScreen';
import { CreditScreen } from './components/credit/CreditScreen';
import {
  FlowHubScreen,
  type FlowSubTab,
} from './components/flow/FlowHubScreen';
import { MedicalCareerScreen } from './components/medical/MedicalCareerScreen';
import { SettingsScreen } from './components/settings/SettingsScreen';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { QuickBridgeModals } from './components/shared/QuickBridgeModals';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import { SubModuleContextBar } from './components/ui/SubModuleContextBar';
import { SuperTabHubScreen } from './components/ui/SuperTabHubScreen';
import { WealthProtocolXScreen } from './components/wealth/WealthProtocolXScreen';
import {
  FinanceProvider,
  useFinanceData,
  useFinanceUI,
} from './context/FinanceContext';
import { FirePortfolioProvider } from './context/FirePortfolioContext';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';

const LazyOmniInputDrawer = lazy(() =>
  import('./components/omni/OmniInputDrawer').then((m) => ({
    default: m.OmniInputDrawer,
  })),
);
const LazyStatementImportModal = lazy(() =>
  import('./components/import/StatementImportModal').then((m) => ({
    default: m.StatementImportModal,
  })),
);
const LazyOnboardingWizardModal = lazy(() =>
  import('./components/onboarding/OnboardingWizardModal').then((m) => ({
    default: m.OnboardingWizardModal,
  })),
);
const LazyKeyboardShortcutsModal = lazy(() =>
  import('./components/shared/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  })),
);
const LazyGeminiAdvisorDrawer = lazy(() =>
  import('./components/ai/GeminiAdvisorDrawer').then((m) => ({
    default: m.GeminiAdvisorDrawer,
  })),
);

const JuntoWorkspace: React.FC = () => {
  useKeyboardShortcuts();
  const { snapshot } = useFinanceData();
  const {
    activeSuperTab,
    activeSubModule,
    activeViewMode,
    openSubModule,
    isOmniOpen,
    isImportOpen,
    isOnboardingOpen,
    isShortcutsOpen,
    isGeminiOpen,
  } = useFinanceUI();

  const [ledgerSectionTab, setLedgerSectionTab] = useState<FlowSubTab>('ledger');
  const { visibilityFlags } = snapshot;

  const handleNavigateFlow = (tab: FlowSubTab = 'ledger') => {
    if (tab === 'budgets') {
      openSubModule('operations', 'budgets_rollover');
      return;
    }
    setLedgerSectionTab(tab);
    openSubModule('operations', 'ledger');
  };

  return (
    <AppShell>
      {/* ROTA UTILITÁRIA: CENTRAL DE AJUSTES & SAÚDE DO SISTEMA */}
      {activeViewMode === 'settings' && <SettingsScreen />}

      {/* NÍVEL 1: TELA INTERMEDIÁRIA COLORIDA (HUB DA SUPER-ABA) */}
      {activeViewMode === 'hub' && <SuperTabHubScreen />}

      {/* NÍVEL 2: MÓDULO ATIVO COM BARRA DE CONTEXTO SUPERIOR */}
      {activeViewMode === 'module' && (
        <div className="space-y-4">
          <SubModuleContextBar />

          <div
            key={`${activeSuperTab}_${activeSubModule}`}
            className="junto-focus-pull-enter"
          >
            {activeSuperTab === 'cockpit' && (
              <CockpitScreen
                subModule={activeSubModule}
                onNavigateSubModule={openSubModule}
                onNavigateFlow={handleNavigateFlow}
                onNavigateCredit={() => openSubModule('operations', 'credit')}
              />
            )}

            {activeSuperTab === 'operations' && (
              <>
                {activeSubModule === 'shifts' ? (
                  <MedicalCareerScreen />
                ) : activeSubModule === 'credit' ? (
                  <CreditScreen />
                ) : activeSubModule === 'budgets_rollover' ? (
                  <FlowHubScreen
                    mode="budgets_rollover"
                    activeTab={ledgerSectionTab}
                    onChangeTab={setLedgerSectionTab}
                  />
                ) : (
                  <FlowHubScreen
                    mode="ledger"
                    activeTab={ledgerSectionTab}
                    onChangeTab={setLedgerSectionTab}
                  />
                )}
              </>
            )}

            {activeSuperTab === 'wealth' && (
              <WealthProtocolXScreen subModule={activeSubModule} />
            )}

            {activeSuperTab === 'strategy' && (
              <CoupleHubScreen subModule={activeSubModule} />
            )}
          </div>
        </div>
      )}

      {/* Drawers & Modais Sob Demanda (Code-Splitting React.lazy) */}
      <Suspense fallback={null}>
        {isOmniOpen && <LazyOmniInputDrawer />}
        {isImportOpen && <LazyStatementImportModal />}
        {isOnboardingOpen && <LazyOnboardingWizardModal />}
        {isShortcutsOpen && <LazyKeyboardShortcutsModal />}
        {isGeminiOpen && (
          <LazyGeminiAdvisorDrawer
            onNavigateFlowTab={handleNavigateFlow}
            onOpenWealthMedicalTab={(tab) => {
              if (tab === 'medical' && visibilityFlags.showMedicalModule) {
                openSubModule('operations', 'shifts');
              } else {
                openSubModule('wealth', 'pots');
              }
            }}
          />
        )}
      </Suspense>

      <QuickBridgeModals />
      <NotificationDrawer />
      <ToastFeedback />
    </AppShell>
  );
};

export default function App() {
  return (
    <FinanceProvider>
      <FirePortfolioProvider>
        <DopamineStageProvider>
          <JuntoWorkspace />
        </DopamineStageProvider>
      </FirePortfolioProvider>
    </FinanceProvider>
  );
}
