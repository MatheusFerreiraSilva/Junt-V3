/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ShieldCheck, Stethoscope } from 'lucide-react';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import { CoupleHubScreen } from './components/couple/CoupleHubScreen';
import { CreditScreen } from './components/credit/CreditScreen';
import {
  FlowHubScreen,
  type FlowSubTab,
} from './components/flow/FlowHubScreen';
import { MedicalCareerScreen } from './components/medical/MedicalCareerScreen';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import { WealthProtocolXScreen } from './components/wealth/WealthProtocolXScreen';
import {
  FinanceProvider,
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

type WealthMedicalSubTab = 'medical' | 'wealth';

const JuntoWorkspace: React.FC = () => {
  useKeyboardShortcuts();
  const { snapshot } = useFinanceData();
  const {
    activeDestination,
    setActiveDestination,
    activeSuperTab,
    activeSubModule,
    isOmniOpen,
    isImportOpen,
    isOnboardingOpen,
    isShortcutsOpen,
    isGeminiOpen,
  } = useFinanceUI();

  const [flowSubTab, setFlowSubTab] = useState<FlowSubTab>('ledger');
  const [wealthMedicalSubTab, setWealthMedicalSubTab] =
    useState<WealthMedicalSubTab>('medical');

  useEffect(() => {
    if (activeSuperTab === 'operations') {
      if (activeSubModule === 'budgets') setFlowSubTab('budgets');
      else if (activeSubModule === 'ledger') setFlowSubTab('ledger');
      else if (activeSubModule === 'shifts') setWealthMedicalSubTab('medical');
    } else if (activeSuperTab === 'strategy') {
      if (
        activeSubModule === 'calendar_invoices' ||
        activeSubModule === 'forecast_macro'
      ) {
        setFlowSubTab('calendar');
      }
    } else if (activeSuperTab === 'wealth') {
      setWealthMedicalSubTab('wealth');
    }
  }, [activeSuperTab, activeSubModule]);

  const handleNavigateFlow = (tab: FlowSubTab = 'ledger') => {
    setFlowSubTab(tab);
    setActiveDestination('flow');
  };

  const { visibilityFlags } = snapshot;

  return (
    <AppShell>
      {/* 1. COCKPIT EXECUTIVO */}
      {activeDestination === 'cockpit' && (
        <CockpitScreen
          onNavigateFlow={handleNavigateFlow}
          onNavigateCredit={() => setActiveDestination('credit')}
        />
      )}

      {/* 2. FLUXO, RAZÃO, ORÇAMENTOS & PREVISÕES */}
      {activeDestination === 'flow' && (
        <FlowHubScreen activeTab={flowSubTab} onChangeTab={setFlowSubTab} />
      )}

      {/* 3. CRÉDITO & PARCELAMENTO INTELIGENTE */}
      {activeDestination === 'credit' && <CreditScreen />}

      {/* 4. PLANTÕES MÉDICOS & PROTOCOLO X */}
      {activeDestination === 'wealth_medical' && (
        <div className="space-y-5">
          {visibilityFlags.showMedicalModule && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Sub-módulos de Carreira Médica e Patrimônio"
                className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={wealthMedicalSubTab === 'medical'}
                  onClick={() => setWealthMedicalSubTab('medical')}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    wealthMedicalSubTab === 'medical'
                      ? 'bg-[var(--pop-violet)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>Plantões & Carreira</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={wealthMedicalSubTab === 'wealth'}
                  onClick={() => setWealthMedicalSubTab('wealth')}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    wealthMedicalSubTab === 'wealth'
                      ? 'bg-[var(--pop-lime)] text-[#141518] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Patrimônio & Protocolo X</span>
                </button>
              </div>
            </div>
          )}

          {visibilityFlags.showMedicalModule &&
          wealthMedicalSubTab === 'medical' ? (
            <MedicalCareerScreen />
          ) : (
            <WealthProtocolXScreen />
          )}
        </div>
      )}

      {/* 5. HUB DO CASAL & AJUSTES */}
      {activeDestination === 'couple_hub' && <CoupleHubScreen />}

      {/* Drawers & Modais Sob Demanda (Code-Splitting React.lazy) */}
      <Suspense fallback={null}>
        {isOmniOpen && <LazyOmniInputDrawer />}
        {isImportOpen && <LazyStatementImportModal />}
        {isOnboardingOpen && <LazyOnboardingWizardModal />}
        {isShortcutsOpen && <LazyKeyboardShortcutsModal />}
        {isGeminiOpen && (
          <LazyGeminiAdvisorDrawer
            onNavigateFlowTab={handleNavigateFlow}
            onOpenWealthMedicalTab={setWealthMedicalSubTab}
          />
        )}
      </Suspense>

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
