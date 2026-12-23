import React, { useMemo, useState } from 'react';
import { ArrowRight, Building2, CalendarClock, Lock, Plus, ShieldAlert, Stethoscope } from 'lucide-react';
import { useFinanceActions, useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { filterMedicalShiftsForScopeAndMonth } from '../../domain/creditMedicalHelpers';
import { buildMedicalPayersBundle } from '../../domain/payerReliabilityViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { StatPill } from '../shared/StatPill';
import { CareerBreakEvenCard } from './CareerBreakEvenCard';
import { CollectionDossierDrawer } from './CollectionDossierDrawer';
import { HospitalScoreboardCard } from './HospitalScoreboardCard';
import { PayerReliabilityBoard } from './PayerReliabilityBoard';
import { ReceivablesForecastAndStressCard } from './ReceivablesForecastAndStressCard';
import { ShiftPartialPaymentDrawer } from './ShiftPartialPaymentDrawer';
import { ShiftsReceivablesBoard } from './ShiftsReceivablesBoard';
import { TaxRegimeAndVaultCard } from './TaxRegimeAndVaultCard';

type MedicalSubTab = 'agenda' | 'payers' | 'hospitals' | 'tax';

export const MedicalCareerScreen: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, referenceDate, openOmni, openSubModule, openSettingsPanel } = useFinanceUI();
  const {
    transitionMedicalShiftStatus,
    recordShiftPartialPayment,
    updateShiftCollectionMeta,
    addCareerCost,
    toggleCareerCost,
    deleteCareerCost,
    updateHouseholdSettings,
    switchScenario,
  } = useFinanceActions();

  const [activeTab, setActiveTab] = useState<MedicalSubTab>('agenda');
  const [dossierPayerKey, setDossierPayerKey] = useState<string | null>(null);
  const [partialShiftId, setPartialShiftId] = useState<string | null>(null);

  const { medical, visibilityFlags } = snapshot;
  const { partnerA, partnerB } = useMemo(() => resolveHouseholdPartners(state.household), [state.household]);

  const monthShifts = useMemo(
    () => filterMedicalShiftsForScopeAndMonth(state.medicalShifts, targetMonth, medical.effectiveScope, state.household),
    [state.medicalShifts, targetMonth, medical.effectiveScope, state.household],
  );

  const scopedCareerCosts = useMemo(() => {
    const allCosts = state.household.profileMode === 'individual_solo' || medical.effectiveScope === 'couple';
    const targetDoc = medical.effectiveScope === 'partnerA' ? partnerA?.uid : partnerB?.uid;
    return state.careerCosts.filter((c) => allCosts || (targetDoc ? c.doctorUid === targetDoc : true));
  }, [state.careerCosts, state.household.profileMode, medical.effectiveScope, partnerA, partnerB]);

  const payersBundle = useMemo(
    () => buildMedicalPayersBundle(state, snapshot, referenceDate, targetMonth),
    [referenceDate, snapshot, state, targetMonth],
  );

  if (!visibilityFlags.showMedicalModule) {
    return (
      <BentoCard
        data-testid="medical-nonmedical-fallback"
        className="py-8 px-6 text-center space-y-4"
      >
        <div className="flex justify-center">
          <span className="w-12 h-12 rounded-2xl bg-[#4B6BFB]/15 text-[#2D4AE0] dark:text-[#7C95FF] flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </span>
        </div>
        <div className="max-w-md mx-auto space-y-1.5">
          <h1 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
            Plantões &amp; Renda Médica está oculto neste perfil
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Este bloco pertence ao perfil Médico Plantonista. Você pode voltar
            ao Cockpit ou ativar o modo médico em Ajustes.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => openSubModule('cockpit', 'overview')}
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Ver overview do Cockpit</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={openSettingsPanel}
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
          >
            Abrir Ajustes
          </button>
        </div>
      </BentoCard>
    );
  }

  const isEmptyState =
    state.medicalShifts.length === 0 && scopedCareerCosts.length === 0;

  const { shiftsSummary } = medical;

  const subTabs: Array<{
    id: MedicalSubTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'agenda', label: 'Agenda & Repasses', icon: CalendarClock },
    { id: 'payers', label: 'Pagadores e atrasos', icon: ShieldAlert },
    { id: 'hospitals', label: 'Hospitais & Hora', icon: Building2 },
    { id: 'tax', label: 'Impostos PF/PJ', icon: Lock },
  ];

  return (
    <div data-testid="medical-shifts-screen" className="space-y-5">
      {/* Cabeçalho do Módulo Médico (100% desacoplado de Patrimônio) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Plantões, Repasses &amp; Impostos
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Competência{' '}
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {targetMonth}
            </span>{' '}
            · Dinheiro que entra via plantões, score hospitalar D+X e Oráculo PF/PJ
          </p>
        </div>

        <button
          type="button"
          onClick={() => openOmni('medical_shift')}
          data-testid="medical-register-shift-btn"
          className="min-h-[42px] px-4 rounded-full bg-[var(--pop-violet)] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Registrar Plantão</span>
        </button>
      </div>

      {/* Faixa de 4 KPIs (tabular-nums) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatPill
          label="Recebidos Líquidos"
          value={formatBRL(shiftsSummary.receivedNetCents)}
          hint={`${shiftsSummary.paidReconciledCount} conciliado(s) no caixa`}
          tone="emerald"
        />
        <StatPill
          label="A Receber (Realizados)"
          value={formatBRL(shiftsSummary.pendingNetCents)}
          hint={`${shiftsSummary.pendingReceivableCount} plantão(ões) · Fora do Livre Hoje`}
          tone="cobalt"
        />
        <StatPill
          label="Agendados Futuros"
          value={formatBRL(shiftsSummary.scheduledNetExpectedCents)}
          hint={`${shiftsSummary.scheduledCount} escala(s) · Previsão`}
          tone="neutral"
        />
        <StatPill
          label="Imposto Reservado"
          value={formatBRL(medical.taxReserveVaultCents)}
          hint="Cofre tributário segregado (Lei #15)"
          tone="marigold"
        />
      </div>

      {isEmptyState ? (
        <BentoCard className="py-8 px-6 text-center space-y-5">
          <div className="flex justify-center">
            <JuntoMascot mood="cloud_calm" size="lg" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
              Nenhum plantão ou custo de carreira cadastrado
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Registre seu primeiro plantão para acompanhar repasses D+X,
              segregar impostos automaticamente no Cofre Tributário e medir seu
              Break-Even mensal.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openOmni('medical_shift')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-violet)] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Stethoscope className="w-4 h-4" />
              <span>Registrar Primeiro Plantão</span>
            </button>
            <button
              type="button"
              onClick={() => switchScenario('medical_shift')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Carregar cenário médico
            </button>
          </div>
        </BentoCard>
      ) : (
        <>
          {/* Chips Horizontais de Sub-Abas do Módulo Médico */}
          <nav
            aria-label="Sub-abas de Plantões e Renda"
            className="junto-no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {subTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-testid={`medical-tab-${tab.id}`}
                  className={`min-h-[40px] px-4 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--pop-violet)] text-white border-[var(--pop-violet)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {monthShifts.length === 0 && activeTab === 'agenda' && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                Nenhum plantão nesta competência ({targetMonth}). O histórico
                de hospitais e seus custos de carreira seguem ativos nas outras
                abas.
              </span>
              <button
                type="button"
                onClick={() => openOmni('medical_shift')}
                className="font-bold text-[var(--pop-violet)] hover:underline cursor-pointer"
              >
                + Registrar Plantão
              </button>
            </div>
          )}

          {activeTab === 'agenda' && (
            <ShiftsReceivablesBoard
              shifts={state.medicalShifts}
              targetMonth={targetMonth}
              referenceDate={referenceDate}
              effectiveScope={medical.effectiveScope}
              household={state.household}
              accounts={state.accounts}
              shiftsSummary={medical.shiftsSummary}
              emTransitoCents={medical.emTransitoCents}
              onTransitionShiftStatus={transitionMedicalShiftStatus}
              onOpenNewShift={() => openOmni('medical_shift')}
              onOpenPartialPaymentDrawer={(s) => setPartialShiftId(s.id)}
              onOpenPayerDossier={setDossierPayerKey}
            />
          )}

          {activeTab === 'payers' && (
            <div className="space-y-5">
              <PayerReliabilityBoard cards={payersBundle.cards} onOpenCollectionDossier={setDossierPayerKey} onNavigateToShifts={() => setActiveTab('agenda')} />
              <ReceivablesForecastAndStressCard forecast={payersBundle.forecast} cards={payersBundle.cards} stressBase={payersBundle.stressBase} />
            </div>
          )}

          {activeTab === 'hospitals' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-6">
                <HospitalScoreboardCard hospitalScoreboard={medical.hospitalScoreboard} payerReliabilityCards={payersBundle.cards} onOpenPayersTab={() => setActiveTab('payers')} />
              </div>
              <div className="xl:col-span-6">
                <CareerBreakEvenCard
                  careerBreakEven={medical.careerBreakEven}
                  careerCosts={state.careerCosts}
                  household={state.household}
                  effectiveScope={medical.effectiveScope}
                  onAddCareerCost={addCareerCost}
                  onToggleCareerCost={toggleCareerCost}
                  onDeleteCareerCost={deleteCareerCost}
                />
              </div>
            </div>
          )}

          {activeTab === 'tax' && (
            <TaxRegimeAndVaultCard
              taxReserveVaultCents={medical.taxReserveVaultCents}
              paidReconciledCount={medical.shiftsSummary.paidReconciledCount}
              settings={state.household.settings}
              onUpdateSettings={updateHouseholdSettings}
            />
          )}
        </>
      )}

      <CollectionDossierDrawer isOpen={Boolean(dossierPayerKey)} onClose={() => setDossierPayerKey(null)} payerProfile={payersBundle.profiles.find((p) => p.payerKey === dossierPayerKey) ?? null} shifts={state.medicalShifts} todayLocal={referenceDate} profileName={partnerA?.name} onOpenShiftPartialDrawer={(s) => setPartialShiftId(s.id)} />
      <ShiftPartialPaymentDrawer isOpen={Boolean(partialShiftId)} onClose={() => setPartialShiftId(null)} shift={state.medicalShifts.find((s) => s.id === partialShiftId) ?? null} todayLocal={referenceDate} accounts={state.accounts} onRecordPartialPayment={recordShiftPartialPayment} onUpdateCollectionMeta={updateShiftCollectionMeta} />
    </div>
  );
};
