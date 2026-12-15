import React, { useState } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import type { PotMovementType } from '../../types/finance';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { PotMovementModal } from './PotMovementModal';
import { ShieldTankHeroCard } from './ShieldTankHeroCard';
import { ThreePotsGrid } from './ThreePotsGrid';
import { WindfallRouterCard } from './WindfallRouterCard';

export const WealthProtocolXScreen: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { referenceDate } = useFinanceUI();
  const {
    recordPotMovement,
    addDreamGoal,
    allocateToDreamGoal,
    executeWindfallSplit,
    updateHouseholdSettings,
    switchScenario,
  } = useFinanceActions();

  const { wealth } = snapshot;
  const shieldPot = wealth.pots.find((p) => p.pillar === 'shield_p1');

  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    potId?: string;
    type: PotMovementType;
  }>({
    isOpen: false,
    potId: shieldPot?.id,
    type: 'contribution',
  });

  const openPotModal = (potId: string, type: PotMovementType) => {
    setModalState({ isOpen: true, potId, type });
  };

  const hasAnyWealth =
    wealth.shieldStatus.totalWealthCents > 0 ||
    wealth.shieldStatus.dreamProjections.length > 0 ||
    wealth.potMovements.length > 0;

  return (
    <div className="space-y-5">
      {/* Cabeçalho Editorial */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Patrimônio & Protocolo X
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Construção patrimonial em 3 Potes: Escudo de tranquilidade, Sonhos e
            Liberdade Financeira
          </p>
        </div>

        {shieldPot && (
          <button
            type="button"
            onClick={() => openPotModal(shieldPot.id, 'contribution')}
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Novo Aporte</span>
          </button>
        )}
      </div>

      {!hasAnyWealth ? (
        <BentoCard className="py-8 px-6 text-center space-y-5">
          <div className="flex justify-center">
            <JuntoMascot mood="sun_cheerful" size="lg" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
              Comece seu Escudo Patrimonial hoje
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              O Protocolo X protege sua família antes de acelerar investimentos.
              Faça seu primeiro aporte no Pote 1 (Escudo) ou carregue um
              cenário de demonstração.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {shieldPot && (
              <button
                type="button"
                onClick={() => openPotModal(shieldPot.id, 'contribution')}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Fazer Primeiro Aporte no Escudo</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => switchScenario('couple_standard')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Carregar cenário demo
            </button>
          </div>
        </BentoCard>
      ) : (
        <>
          <ShieldTankHeroCard
            shieldStatus={wealth.shieldStatus}
            onUpdateSettings={updateHouseholdSettings}
            onOpenShieldDeposit={() =>
              shieldPot && openPotModal(shieldPot.id, 'contribution')
            }
          />

          <ThreePotsGrid
            pots={wealth.pots}
            shieldStatus={wealth.shieldStatus}
            referenceDate={referenceDate}
            onOpenPotModal={openPotModal}
            onAddDreamGoal={addDreamGoal}
            onAllocateToDreamGoal={allocateToDreamGoal}
          />

          <WindfallRouterCard
            shieldStatus={wealth.shieldStatus}
            onExecuteWindfallSplit={executeWindfallSplit}
          />
        </>
      )}

      <PotMovementModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        pots={wealth.pots}
        accounts={state.accounts}
        experienceTier={state.household.experienceTier}
        referenceDate={referenceDate}
        initialPotId={modalState.potId}
        initialType={modalState.type}
        isShieldFloorBreached={wealth.shieldStatus.isShieldFloorBreached}
        onRecordMovement={recordPotMovement}
      />
    </div>
  );
};
