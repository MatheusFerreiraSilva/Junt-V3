/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ShieldCheck, Stethoscope } from 'lucide-react';
import { GeminiAdvisorDrawer } from './components/ai/GeminiAdvisorDrawer';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import { CoupleHubScreen } from './components/couple/CoupleHubScreen';
import { CreditScreen } from './components/credit/CreditScreen';
import {
  FlowHubScreen,
  type FlowSubTab,
} from './components/flow/FlowHubScreen';
import { StatementImportModal } from './components/import/StatementImportModal';
import { MedicalCareerScreen } from './components/medical/MedicalCareerScreen';
import { OmniInputDrawer } from './components/omni/OmniInputDrawer';
import { OnboardingWizardModal } from './components/onboarding/OnboardingWizardModal';
import { KeyboardShortcutsModal } from './components/shared/KeyboardShortcutsModal';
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

type WealthMedicalSubTab = 'medical' | 'wealth';

const JuntoWorkspace: React.FC = () => {
  useKeyboardShortcuts();
  const { snapshot } = useFinanceData();
  const { activeDestination, setActiveDestination } = useFinanceUI();

  const [flowSubTab, setFlowSubTab] = useState<FlowSubTab>('ledger');
  const [wealthMedicalSubTab, setWealthMedicalSubTab] =
    useState<WealthMedicalSubTab>('medical');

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

      {/* Drawers, Modais & Feedbacks Universais */}
      <OmniInputDrawer />
      <NotificationDrawer />
      <StatementImportModal />
      <OnboardingWizardModal />
      <KeyboardShortcutsModal />
      <GeminiAdvisorDrawer
        onNavigateFlowTab={handleNavigateFlow}
        onOpenWealthMedicalTab={setWealthMedicalSubTab}
      />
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
