/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowLeft, Coffee, FlaskConical, Scale, X } from 'lucide-react';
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
import { simulateWhatIfScenario } from './domain/whatIfSandboxEngine';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { formatBRL, parseBRLInput } from './utils/currency';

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
    referenceDate,
    isClosingRitualOpen,
    setClosingRitualOpen,
    isWhatIfDrawerOpen,
    setWhatIfDrawerOpen,
    reconcilingAccountId,
    setReconcilingAccountId,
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
    calibrateAccountRealBalance,
  } = useFinanceActions();

  const [flowSubTab, setFlowSubTab] = useState<FlowSubTab>('ledger');
  const [reconcileInput, setReconcileInput] = useState('0,00');
  const [whatIfDraftAmount, setWhatIfDraftAmount] = useState('1200,00');
  const [whatIfMode, setWhatIfMode] = useState<'extra_income' | 'add_purchase'>(
    'add_purchase',
  );

  useEffect(() => {
    if (activeSuperTab === 'operations') {
      if (activeSubModule === 'budgets_rollover') {
        setFlowSubTab('budgets');
      } else if (activeSubModule === 'ledger') {
        setFlowSubTab('ledger');
      }
    }
  }, [activeSuperTab, activeSubModule]);

  const reconcilingAccount = reconcilingAccountId
    ? state.accounts.find((a) => a.id === reconcilingAccountId) ?? null
    : null;

  useEffect(() => {
    if (reconcilingAccount) {
      setReconcileInput(
        (reconcilingAccount.currentBalanceCents / 100)
          .toFixed(2)
          .replace('.', ','),
      );
    }
  }, [reconcilingAccount]);

  const handleNavigateFlow = (tab: FlowSubTab = 'ledger') => {
    setFlowSubTab(tab);
    openSubModule('operations', tab === 'budgets' ? 'budgets_rollover' : 'ledger');
  };

  const { visibilityFlags } = snapshot;

  const whatIfPreview = isWhatIfDrawerOpen
    ? simulateWhatIfScenario({
        state,
        baselineSnapshot: snapshot,
        targetMonth,
        referenceDate,
        draft: {
          extraShiftsCount: whatIfMode === 'extra_income' ? 1 : 0,
          extraShiftNetCents:
            whatIfMode === 'extra_income'
              ? Math.max(0, parseBRLInput(whatIfDraftAmount))
              : 0,
          newMonthlyFixedExpenseCents:
            whatIfMode === 'add_purchase'
              ? Math.max(0, parseBRLInput(whatIfDraftAmount))
              : 0,
        },
      })
    : null;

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
                onNavigateFlow={handleNavigateFlow}
                onNavigateCredit={() => openSubModule('operations', 'credit')}
              />
            )}

            {activeSuperTab === 'operations' && (
              <>
                {activeSubModule === 'shifts' && visibilityFlags.showMedicalModule ? (
                  <MedicalCareerScreen />
                ) : activeSubModule === 'credit' ? (
                  <CreditScreen />
                ) : (
                  <FlowHubScreen
                    activeTab={flowSubTab}
                    onChangeTab={setFlowSubTab}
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
                          Teste compras, plantões extras ou cortes sem alterar nenhum saldo real até você confirmar.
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
                        Voltar para Casal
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

      {/* Pontes Interativas Leves (Evitam cliques mortos antes de V2-19, V2-23 e V2-24) */}
      {isClosingRitualOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coffee-ritual-preview-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setClosingRitualOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#F9C846]/20 text-[var(--text-marigold)] flex items-center justify-center shrink-0">
                  <Coffee className="w-5 h-5" />
                </span>
                <div>
                  <h2
                    id="coffee-ritual-preview-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Ritual do Café — Fechamento de Ciclo
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {snapshot.closingEligibility.windowLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setClosingRitualOpen(false)}
                aria-label="Fechar Ritual do Café"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Ciclo sugerido
                </span>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {snapshot.closingEligibility.suggestedClosedMonthKey} →{' '}
                  {snapshot.closingEligibility.suggestedTargetMonthKey}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Chão de Investimento
                </span>
                <p className="text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                  {snapshot.rolloverSummary.elasticity.effectiveInvestmentPercent}% ·{' '}
                  {formatBRL(
                    snapshot.rolloverSummary.elasticity.executableInvestmentNowCents,
                  )}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {snapshot.rolloverSummary.elasticity.explanation}
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setClosingRitualOpen(false);
                  openSubModule('wealth', 'windfall');
                }}
                className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                Ver Destino de Sobras
              </button>
              <button
                type="button"
                onClick={() => setClosingRitualOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {isWhatIfDrawerOpen && whatIfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatif-sandbox-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setWhatIfDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#10B981]/15 text-[var(--text-emerald)] flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5" />
                </span>
                <div>
                  <h2
                    id="whatif-sandbox-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Sandbox &ldquo;E Se?&rdquo; (Rascunho Isolado)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Simula o impacto no Livre Hoje sem gravar no seu livro-razão.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatIfDrawerOpen(false)}
                aria-label="Fechar Sandbox"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWhatIfMode('add_purchase')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  whatIfMode === 'add_purchase'
                    ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                Simular Compra
              </button>
              <button
                type="button"
                onClick={() => setWhatIfMode('extra_income')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  whatIfMode === 'extra_income'
                    ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                Simular Entrada Extra
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Valor simulado (R$)
              </span>
              <input
                type="text"
                value={whatIfDraftAmount}
                onChange={(e) => setWhatIfDraftAmount(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Livre Hoje Atual
                </span>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {formatBRL(whatIfPreview.baseline.safeToSpendCents)}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Livre Hoje Simulado
                </span>
                <p className="text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                  {formatBRL(whatIfPreview.simulated.safeToSpendCents)}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {whatIfPreview.verdictSummary}
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setWhatIfDrawerOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Descartar Simulação
              </button>
            </div>
          </div>
        </div>
      )}

      {reconcilingAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reconcile-balance-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setReconcilingAccountId(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              calibrateAccountRealBalance({
                accountId: reconcilingAccount.id,
                realReportedBalanceCents: parseBRLInput(reconcileInput),
                reason: 'manual_calibration',
              });
              setReconcilingAccountId(null);
            }}
            className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#10B981]/15 text-[var(--text-emerald)] flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </span>
                <div>
                  <h2
                    id="reconcile-balance-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Calibrar Saldo Real
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {reconcilingAccount.name} · Atual:{' '}
                    {formatBRL(reconcilingAccount.currentBalanceCents)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReconcilingAccountId(null)}
                aria-label="Fechar calibração"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Saldo real observado no app do banco (R$)
              </span>
              <input
                type="text"
                value={reconcileInput}
                onChange={(e) => setReconcileInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReconcilingAccountId(null)}
                className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Ajustar &amp; Auditar
              </button>
            </div>
          </form>
        </div>
      )}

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
