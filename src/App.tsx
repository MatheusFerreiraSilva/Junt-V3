/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ShieldCheck, Sparkles, Stethoscope, X } from 'lucide-react';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import { CoupleHubScreen } from './components/couple/CoupleHubScreen';
import { CreditScreen } from './components/credit/CreditScreen';
import {
  FlowHubScreen,
  type FlowSubTab,
} from './components/flow/FlowHubScreen';
import { MedicalCareerScreen } from './components/medical/MedicalCareerScreen';
import { OmniInputDrawer } from './components/omni/OmniInputDrawer';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import { WealthProtocolXScreen } from './components/wealth/WealthProtocolXScreen';
import {
  FinanceProvider,
  useFinanceData,
  useFinanceUI,
} from './context/FinanceContext';
import { formatBRL } from './utils/currency';

type WealthMedicalSubTab = 'medical' | 'wealth';

const JuntoWorkspace: React.FC = () => {
  const { snapshot } = useFinanceData();
  const {
    activeDestination,
    setActiveDestination,
    targetMonth,
    isAssistantOpen,
    setAssistantOpen,
  } = useFinanceUI();

  const [flowSubTab, setFlowSubTab] = useState<FlowSubTab>('ledger');
  const [wealthMedicalSubTab, setWealthMedicalSubTab] =
    useState<WealthMedicalSubTab>('medical');

  const handleNavigateFlow = (tab: FlowSubTab = 'ledger') => {
    setFlowSubTab(tab);
    setActiveDestination('flow');
  };

  const { cockpit, credit, wealth, visibilityFlags } = snapshot;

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

      {/* Drawers & Feedbacks Universais */}
      <OmniInputDrawer />
      <NotificationDrawer />
      <ToastFeedback />

      {/* Resumo Contextual do Assistente (Baseado exclusivamente no snapshot) */}
      {isAssistantOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assistant-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-[var(--pop-pink)]" />
                <h2
                  id="assistant-modal-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                >
                  Assistente Juntô
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                aria-label="Fechar assistente"
                className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bento-subcard p-4 space-y-2 text-xs sm:text-sm text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Leitura ao vivo do seu ciclo ({targetMonth}):
              </p>
              <p>
                • Livre para gastar:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatBRL(cockpit.safeToSpend.safeToSpendCents)}
                </strong>
              </p>
              <p>
                • Fatura atual:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatBRL(credit.tripartiteSummary.totalInvoiceCents)}
                </strong>{' '}
                (Teto {credit.capHorizon.currentCommitmentPercent.toFixed(1)}%)
              </p>
              <p>
                • Escudo Patrimonial:{' '}
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {wealth.shieldStatus.shieldedMonths.toFixed(1)} meses
                </strong>
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setAssistantOpen(false);
                  setActiveDestination('credit');
                }}
                className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                Ver Crédito
              </button>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="min-h-[42px] px-5 rounded-full bg-[var(--pop-pink)] text-[#141518] font-bold text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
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
