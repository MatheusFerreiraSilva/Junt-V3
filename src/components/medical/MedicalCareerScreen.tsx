import React, { useMemo } from 'react';
import { Plus, Stethoscope } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { filterMedicalShiftsForScopeAndMonth } from '../../domain/creditMedicalHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { CareerBreakEvenCard } from './CareerBreakEvenCard';
import { HospitalScoreboardCard } from './HospitalScoreboardCard';
import { ShiftsReceivablesBoard } from './ShiftsReceivablesBoard';
import { TaxRegimeAndVaultCard } from './TaxRegimeAndVaultCard';

export const MedicalCareerScreen: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, referenceDate, openOmni } = useFinanceUI();
  const {
    transitionMedicalShiftStatus,
    addCareerCost,
    toggleCareerCost,
    deleteCareerCost,
    updateHouseholdSettings,
    switchScenario,
  } = useFinanceActions();

  const { medical } = snapshot;
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );

  const monthShifts = useMemo(
    () =>
      filterMedicalShiftsForScopeAndMonth(
        state.medicalShifts,
        targetMonth,
        medical.effectiveScope,
        state.household,
      ),
    [state.medicalShifts, targetMonth, medical.effectiveScope, state.household],
  );

  const scopedCareerCosts = useMemo(
    () =>
      state.careerCosts.filter((cost) => {
        if (
          state.household.profileMode === 'individual_solo' ||
          medical.effectiveScope === 'couple'
        ) {
          return true;
        }
        if (medical.effectiveScope === 'partnerA') {
          return partnerA ? cost.doctorUid === partnerA.uid : true;
        }
        return partnerB ? cost.doctorUid === partnerB.uid : true;
      }),
    [
      state.careerCosts,
      state.household.profileMode,
      medical.effectiveScope,
      partnerA,
      partnerB,
    ],
  );

  const isEmptyState =
    state.medicalShifts.length === 0 && scopedCareerCosts.length === 0;

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Módulo Médico */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Plantões, Impostos & Carreira
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Competência{' '}
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {targetMonth}
            </span>{' '}
            · Repasses hospitalares, Cofre Tributário e Break-Even profissional
          </p>
        </div>

        <button
          type="button"
          onClick={() => openOmni('medical_shift')}
          className="min-h-[42px] px-4 rounded-full bg-[var(--pop-violet)] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Registrar Plantão</span>
        </button>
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
          {monthShifts.length === 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                Nenhum plantão nesta competência ({targetMonth}). O histórico
                de hospitais e seus custos de carreira seguem ativos abaixo.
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
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-6 space-y-5">
              <HospitalScoreboardCard
                hospitalScoreboard={medical.hospitalScoreboard}
              />
              <TaxRegimeAndVaultCard
                taxReserveVaultCents={medical.taxReserveVaultCents}
                paidReconciledCount={medical.shiftsSummary.paidReconciledCount}
                settings={state.household.settings}
                onUpdateSettings={updateHouseholdSettings}
              />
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
        </>
      )}
    </div>
  );
};
