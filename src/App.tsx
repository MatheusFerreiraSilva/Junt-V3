/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { CockpitScreen } from './components/cockpit/CockpitScreen';
import { CreditScreen } from './components/credit/CreditScreen';
import {
  FlowHubScreen,
  type FlowSubTab,
} from './components/flow/FlowHubScreen';
import { MedicalCareerScreen } from './components/medical/MedicalCareerScreen';
import { OmniInputDrawer } from './components/omni/OmniInputDrawer';
import { BentoCard } from './components/shared/BentoCard';
import { JuntoMascot } from './components/shared/JuntoMascot';
import { NotificationDrawer } from './components/shared/NotificationDrawer';
import { StatPill } from './components/shared/StatPill';
import { ToastFeedback } from './components/shared/ToastFeedback';
import { AppShell } from './components/ui/AppShell';
import {
  FinanceProvider,
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from './context/FinanceContext';
import { resolveHouseholdPartners } from './domain/unifiedLedger';
import {
  clearAllLocalStorage,
  exportSnapshotAsJSON,
} from './services/storagePersistence';
import { formatBRL } from './utils/currency';

type WealthMedicalSubTab = 'medical' | 'wealth';

const JuntoWorkspace: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    activeDestination,
    setActiveDestination,
    targetMonth,
    isAssistantOpen,
    setAssistantOpen,
  } = useFinanceUI();
  const { executeWindfallSplit, switchExperienceTier, resetScenario } =
    useFinanceActions();

  const [flowSubTab, setFlowSubTab] = useState<FlowSubTab>('ledger');
  const [wealthMedicalSubTab, setWealthMedicalSubTab] =
    useState<WealthMedicalSubTab>('medical');
  const [copiedCopilot, setCopiedCopilot] = useState(false);

  const handleNavigateFlow = (tab: FlowSubTab = 'ledger') => {
    setFlowSubTab(tab);
    setActiveDestination('flow');
  };

  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );

  const { cockpit, credit, wealth, couple, visibilityFlags } = snapshot;

  const handleCopyCopilot = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(couple.copilotWhatsAppText);
        setCopiedCopilot(true);
        window.setTimeout(() => setCopiedCopilot(false), 2500);
      }
    } catch {
      setCopiedCopilot(false);
    }
  };

  const handleExportJSON = () => {
    if (typeof window === 'undefined') return;
    const json = exportSnapshotAsJSON(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `junto-backup-${targetMonth}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleClearStorage = () => {
    clearAllLocalStorage();
    resetScenario();
  };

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
            <BentoCard
              title="Protocolo X · Escudo Patrimonial & 3 Potes"
              subtitle={wealth.shieldStatus.phaseLabel}
              rightAction={
                <button
                  type="button"
                  onClick={() => executeWindfallSplit(50000, [50, 30, 20])}
                  className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Ratear +R$ 500</span>
                </button>
              }
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
                <div className="bento-subcard p-4 flex items-center">
                  <JuntoMascot
                    mood={wealth.shieldStatus.mascotMood}
                    size="sm"
                    headline={`${wealth.shieldStatus.shieldedMonths.toFixed(1)} meses`}
                    message={`Meta: ${wealth.shieldStatus.targetMonths} meses de custo essencial`}
                  />
                </div>
                <div data-testid="wealth-total">
                  <StatPill
                    label="Patrimônio Total"
                    value={formatBRL(wealth.shieldStatus.totalWealthCents)}
                    hint={`Rendimento: ${formatBRL(wealth.shieldStatus.totalMarketYieldCents)}`}
                    tone="lime"
                    className="h-full"
                  />
                </div>
                <StatPill
                  label="Pote 1 · Escudo"
                  value={formatBRL(wealth.shieldStatus.shieldBalanceCents)}
                  deltaLabel={`${wealth.shieldStatus.coveragePercent.toFixed(0)}%`}
                  tone={
                    wealth.shieldStatus.isShieldFloorBreached
                      ? 'coral'
                      : 'emerald'
                  }
                />
                <StatPill
                  label="Potes 2 & 3 · Sonhos + Liberdade"
                  value={formatBRL(
                    wealth.shieldStatus.dreamsBalanceCents +
                      wealth.shieldStatus.freedomBalanceCents,
                  )}
                  hint="Metas e longo prazo"
                  tone="cobalt"
                />
              </div>
            </BentoCard>
          )}
        </div>
      )}

      {/* 5. HUB DO CASAL & AJUSTES */}
      {activeDestination === 'couple_hub' && (
        <div className="space-y-5">
          {visibilityFlags.showCoupleFeatures && (
            <BentoCard
              title="Equalização do Casal & Modo Copiloto"
              subtitle={`Competência ${targetMonth} · Rateio automático sem atritos`}
              rightAction={
                <button
                  type="button"
                  onClick={handleCopyCopilot}
                  className="min-h-[40px] px-4 rounded-full bg-[var(--pop-pink)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-4 h-4" />
                  <span>
                    {copiedCopilot
                      ? 'Copiado para WhatsApp!'
                      : 'Copiar Resumo WhatsApp'}
                  </span>
                </button>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <StatPill
                  label="Total Compartilhado"
                  value={formatBRL(couple.equalization.totalSharedExpenseCents)}
                  tone="cobalt"
                />
                <StatPill
                  label={partnerA?.name ?? 'Parceiro A'}
                  value={formatBRL(couple.equalization.partnerAPaidCents)}
                  hint="Pago no mês"
                  tone="lime"
                />
                <StatPill
                  label={partnerB?.name ?? 'Parceiro B'}
                  value={formatBRL(couple.equalization.partnerBPaidCents)}
                  hint="Pago no mês"
                  tone="emerald"
                />
              </div>

              <div className="bento-subcard p-4 text-sm text-[var(--text-primary)] mb-4">
                {couple.equalization.settlementAmountCents === 0 ||
                couple.equalization.debtorRole === 'settled' ? (
                  <p>As contas compartilhadas do mês estão quitadas entre vocês.</p>
                ) : (
                  <p>
                    <strong>Acerto do Mês:</strong>{' '}
                    {couple.equalization.debtorRole === 'partnerA'
                      ? partnerA?.name ?? 'Parceiro A'
                      : partnerB?.name ?? 'Parceiro B'}{' '}
                    transfere{' '}
                    <strong className="tabular-nums text-[var(--pop-lime)]">
                      {formatBRL(couple.equalization.settlementAmountCents)}
                    </strong>{' '}
                    para{' '}
                    {couple.equalization.creditorRole === 'partnerA'
                      ? partnerA?.name ?? 'Parceiro A'
                      : partnerB?.name ?? 'Parceiro B'}
                    .
                  </p>
                )}
              </div>

              {couple.agreements.length > 0 && (
                <ul className="space-y-2">
                  {couple.agreements.map((agr) => (
                    <li
                      key={agr.id}
                      className="bento-subcard px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {agr.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {agr.description}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] whitespace-nowrap">
                        {agr.valueLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </BentoCard>
          )}

          <BentoCard
            title="Configurações & Dados Local-First"
            subtitle="Progressive Disclosure e portabilidade completa em JSON"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Nível de Experiência
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Alterne entre Essencial (enxuto) e Avançado (Simulador VPL e
                  detalhes dos 3 Potes).
                </p>
              </div>

              <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => switchExperienceTier('essential')}
                  aria-pressed={state.household.experienceTier === 'essential'}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                    state.household.experienceTier === 'essential'
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Essencial
                </button>
                <button
                  type="button"
                  onClick={() => switchExperienceTier('advanced')}
                  aria-pressed={state.household.experienceTier === 'advanced'}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold cursor-pointer ${
                    state.household.experienceTier === 'advanced'
                      ? 'bg-[var(--pop-lime)] text-[#141518]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Avançado
                </button>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportJSON}
                className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exportar Backup JSON</span>
              </button>

              <button
                type="button"
                onClick={handleClearStorage}
                className="min-h-[42px] px-4 rounded-full bg-[var(--pop-coral)]/15 border border-[var(--pop-coral)]/40 text-xs font-bold text-[var(--pop-coral)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpar LocalStorage</span>
              </button>
            </div>
          </BentoCard>
        </div>
      )}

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
