/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState } from 'react';
import { ArrowLeft, FlaskConical } from 'lucide-react';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import { CoupleHubScreen } from './components/couple/CoupleHubScreen';
import { HouseholdSettingsPanel } from './components/couple/HouseholdSettingsPanel';
import { CreditScreen } from './components/credit/CreditScreen';
import {
  FlowHubScreen,
  type FlowSubTab,
} from './components/flow/FlowHubScreen';
import { MedicalCareerScreen } from './components/medical/MedicalCareerScreen';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { QuickBridgeModals } from './components/shared/QuickBridgeModals';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import { SubModuleContextBar } from './components/ui/SubModuleContextBar';
import { SuperTabHubScreen } from './components/ui/SuperTabHubScreen';
import { WealthProtocolXScreen } from './components/wealth/WealthProtocolXScreen';
import {
  FinanceProvider,
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from './context/FinanceContext';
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
  const { state, snapshot, scenarioKey } = useFinanceData();
  const {
    activeSuperTab,
    activeSubModule,
    activeViewMode,
    openSubModule,
    openSuperTabHub,
    closeSettingsPanel,
    targetMonth,
    setWhatIfDrawerOpen,
    isOmniOpen,
    isImportOpen,
    isOnboardingOpen,
    isShortcutsOpen,
    isGeminiOpen,
    setImportOpen,
    setOnboardingOpen,
  } = useFinanceUI();
  const {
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
      {/* ROTA UTILITÁRIA: AJUSTES & SAÚDE DO SISTEMA */}
      {activeViewMode === 'settings' && (
        <section
          aria-label="Ajustes e Saúde do Sistema"
          data-testid="settings-utility-view"
          className="junto-module-enter space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={closeSettingsPanel}
                data-testid="settings-back-btn"
                className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight pt-1">
                Ajustes &amp; Saúde do Sistema
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Perfil de uso, contas, cartões, backup Local-First e auditoria das 20 Leis Invioláveis
              </p>
            </div>
          </div>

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
        </section>
      )}

      {/* NÍVEL 1: TELA INTERMEDIÁRIA COLORIDA (HUB DA SUPER-ABA) */}
      {activeViewMode === 'hub' && <SuperTabHubScreen />}

      {/* NÍVEL 2: MÓDULO ATIVO COM BARRA DE CONTEXTO SUPERIOR */}
      {activeViewMode === 'module' && (
        <div className="space-y-4">
          <SubModuleContextBar />

          <div
            key={`${activeSuperTab}_${activeSubModule}`}
            className="junto-module-enter"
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

            {activeSuperTab === 'wealth' && <WealthProtocolXScreen />}

            {activeSuperTab === 'strategy' && (
              <>
                {activeSubModule === 'whatif' ? (
                  <div
                    data-testid="strategy-whatif-bridge"
                    className="bento-card p-6 space-y-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-11 h-11 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/35 text-[#047857] dark:text-[#34D399] flex items-center justify-center shrink-0">
                        <FlaskConical className="w-5 h-5" />
                      </span>
                      <div className="space-y-1">
                        <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                          Simulador &ldquo;E Se?&rdquo; (Sandbox Seguro)
                        </h1>
                        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                          {visibilityFlags.showMedicalModule
                            ? 'Teste compras, plantões extras ou cortes sem alterar nenhum saldo real até você confirmar.'
                            : 'Teste compras, entradas extras ou cortes sem alterar nenhum saldo real até você confirmar.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setWhatIfDrawerOpen(true)}
                        className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <FlaskConical className="w-4 h-4" />
                        <span>Abrir Simulador &ldquo;E Se?&rdquo;</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openSuperTabHub('strategy')}
                        className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                      >
                        Voltar para {visibilityFlags.showCoupleFeatures ? 'Casal' : 'Meu Espaço'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <CoupleHubScreen />
                )}
              </>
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
      <JuntoWorkspace />
    </FinanceProvider>
  );
}
