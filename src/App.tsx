/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { DopamineStageProvider } from './components/dopamine/DopamineStageProvider';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import type { FlowSubTab } from './components/flow/FlowHubScreen';
import { LazyModuleFallback } from './components/shared/LazyModuleFallback';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { QuickBridgeModals } from './components/shared/QuickBridgeModals';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import { SubModuleContextBar } from './components/ui/SubModuleContextBar';
import { SuperTabHubScreen } from './components/ui/SuperTabHubScreen';
import {
  FinanceProvider,
  useFinanceData,
  useFinanceUI,
} from './context/FinanceContext';
import {
  FirePortfolioProvider,
  type FirePortfolioSyncEnv,
} from './context/FirePortfolioContext';
import type { FirePortfolioPrefillAction } from './components/wealth/WealthProtocolXScreen';
import { parseManifestShortcutAction } from './domain/medicalA11yPwaHelpers';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';

// Telas secundárias carregadas sob demanda (Code-Splitting React.lazy)
const LazyFlowHubScreen = lazy(() =>
  import('./components/flow/FlowHubScreen').then((m) => ({
    default: m.FlowHubScreen,
  })),
);
const LazyCreditScreen = lazy(() =>
  import('./components/credit/CreditScreen').then((m) => ({
    default: m.CreditScreen,
  })),
);
const LazyMedicalCareerScreen = lazy(() =>
  import('./components/medical/MedicalCareerScreen').then((m) => ({
    default: m.MedicalCareerScreen,
  })),
);
const LazyWealthProtocolXScreen = lazy(() =>
  import('./components/wealth/WealthProtocolXScreen').then((m) => ({
    default: m.WealthProtocolXScreen,
  })),
);
const LazyCoupleHubScreen = lazy(() =>
  import('./components/couple/CoupleHubScreen').then((m) => ({
    default: m.CoupleHubScreen,
  })),
);
const LazySettingsScreen = lazy(() =>
  import('./components/settings/SettingsScreen').then((m) => ({
    default: m.SettingsScreen,
  })),
);

// Drawers & Modais sob demanda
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
    openOmni,
    isOmniOpen,
    isImportOpen,
    isOnboardingOpen,
    isShortcutsOpen,
    isGeminiOpen,
  } = useFinanceUI();

  const [ledgerSectionTab, setLedgerSectionTab] = useState<FlowSubTab>('ledger');
  const [prefillFireAction, setPrefillFireAction] =
    useState<FirePortfolioPrefillAction | null>(null);
  const { visibilityFlags } = snapshot;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (parseManifestShortcutAction(window.location.search) !== 'omni') return;
    openOmni();
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [openOmni]);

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
      {activeViewMode === 'settings' && (
        <Suspense
          fallback={<LazyModuleFallback variant="screen" label="Ajustes e Saúde" />}
        >
          <LazySettingsScreen />
        </Suspense>
      )}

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
              <Suspense
                fallback={
                  <LazyModuleFallback variant="screen" label="Fluxo e Operações" />
                }
              >
                {activeSubModule === 'shifts' ? (
                  <LazyMedicalCareerScreen />
                ) : activeSubModule === 'credit' ? (
                  <LazyCreditScreen />
                ) : activeSubModule === 'budgets_rollover' ? (
                  <LazyFlowHubScreen
                    mode="budgets_rollover"
                    activeTab={ledgerSectionTab}
                    onChangeTab={setLedgerSectionTab}
                  />
                ) : (
                  <LazyFlowHubScreen
                    mode="ledger"
                    activeTab={ledgerSectionTab}
                    onChangeTab={setLedgerSectionTab}
                  />
                )}
              </Suspense>
            )}

            {activeSuperTab === 'wealth' && (
              <Suspense
                fallback={
                  <LazyModuleFallback variant="screen" label="Patrimônio e 3 Potes" />
                }
              >
                <LazyWealthProtocolXScreen
                  subModule={activeSubModule}
                  prefillFireAction={prefillFireAction}
                  onSetPrefillFireAction={setPrefillFireAction}
                />
              </Suspense>
            )}

            {activeSuperTab === 'strategy' && (
              <Suspense
                fallback={
                  <LazyModuleFallback variant="screen" label="Casal e Decisões" />
                }
              >
                <LazyCoupleHubScreen subModule={activeSubModule} />
              </Suspense>
            )}
          </div>
        </div>
      )}

      {/* Drawers & Modais Sob Demanda (Code-Splitting React.lazy) */}
      <Suspense fallback={<LazyModuleFallback variant="modal" label="painel" />}>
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
      <NotificationDrawer onNavigateFlow={handleNavigateFlow} />
      <ToastFeedback />
    </AppShell>
  );
};

const FirePortfolioSyncBridge: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { state, scenarioKey, isFirebaseConfigured } = useFinanceData();
  const { isOnboardingOpen } = useFinanceUI();
  const firstMemberUid = Object.keys(state.household.members)[0] ?? null;

  const syncEnv: FirePortfolioSyncEnv = {
    householdId: state.household.id,
    uid: firstMemberUid,
    isSandboxOrOnboarding: isOnboardingOpen || scenarioKey === 'clean_slate',
    isCloudConfigured: isFirebaseConfigured,
  };

  return (
    <FirePortfolioProvider syncEnv={syncEnv}>{children}</FirePortfolioProvider>
  );
};

export default function App() {
  return (
    <FinanceProvider>
      <FirePortfolioSyncBridge>
        <DopamineStageProvider>
          <JuntoWorkspace />
        </DopamineStageProvider>
      </FirePortfolioSyncBridge>
    </FinanceProvider>
  );
}
