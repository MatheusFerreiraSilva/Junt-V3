import React, { Suspense, lazy, useState } from 'react';
import { Lock, Plus, ShieldCheck, Vault } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import type { Cents, PotMovementType, SubModuleId } from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { LazyModuleFallback } from '../shared/LazyModuleFallback';
import { PotMovementModal } from './PotMovementModal';
import { ShieldDetailView } from './ShieldDetailView';
import { ThreePotsGrid } from './ThreePotsGrid';
import { WealthProjectionsView } from './WealthProjectionsView';
import { WindfallRouterView } from './WindfallRouterView';

const LazyFireFreedomEntryView = lazy(() =>
  import('../fire/FireFreedomEntryView').then((m) => ({
    default: m.FireFreedomEntryView,
  })),
);
const LazyFirePortfolioEntryView = lazy(() =>
  import('../fire/FirePortfolioEntryView').then((m) => ({
    default: m.FirePortfolioEntryView,
  })),
);

export interface WealthProtocolXScreenProps {
  subModule?: SubModuleId;
}

export const WealthProtocolXScreen: React.FC<WealthProtocolXScreenProps> = ({
  subModule = 'shield',
}) => {
  const { state, snapshot } = useFinanceData();
  const { referenceDate, targetMonth, openSubModule } = useFinanceUI();
  const {
    recordPotMovement,
    addDreamGoal,
    allocateToDreamGoal,
    executeWindfallSplit,
    updateHouseholdSettings,
    updateWealthPotConfig,
    switchScenario,
  } = useFinanceActions();

  const { wealth, wealthProjections, rolloverSummary } = snapshot;
  const shieldPot = wealth.pots.find((p) => p.pillar === 'shield_p1');

  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    potId?: string;
    type: PotMovementType;
    initialAmountCents?: Cents;
  }>({
    isOpen: false,
    potId: shieldPot?.id,
    type: 'contribution',
  });

  const openPotModal = (
    potId: string,
    type: PotMovementType,
    initialAmountCents?: Cents,
  ) => {
    setModalState({ isOpen: true, potId, type, initialAmountCents });
  };

  const hasAnyWealth =
    wealth.shieldStatus.totalWealthCents > 0 ||
    wealth.shieldStatus.dreamProjections.length > 0 ||
    wealth.potMovements.length > 0;

  const immediateLiquidCents = wealth.pots.reduce((acc, pot) => {
    const tier =
      pot.liquidityTier ??
      pot.projectionConfig?.liquidityTier ??
      (pot.pillar === 'shield_p1'
        ? 'D0_IMMEDIATE'
        : pot.pillar === 'dreams_p2'
          ? 'D1_SHORT'
          : 'D30_MEDIUM');
    return tier === 'D0_IMMEDIATE' || tier === 'D1_SHORT'
      ? acc + Math.max(0, pot.balanceCents)
      : acc;
  }, 0);
  const mediumOrLockedCents = Math.max(
    0,
    wealth.shieldStatus.totalWealthCents - immediateLiquidCents,
  );
  const isShieldNonCompliant = !wealthProjections.shieldAudit.isCompliantWithLaw14;

  const suggestedWindfallCents =
    rolloverSummary.elasticity.structuralSlackCents > 0
      ? rolloverSummary.elasticity.structuralSlackCents
      : Math.max(0, snapshot.cockpit.safeToSpend.safeToSpendCents);

  const [potsInternalTab, setPotsInternalTab] = useState<
    'overview' | 'projections' | 'windfall'
  >(() =>
    subModule === 'projections'
      ? 'projections'
      : subModule === 'windfall'
        ? 'windfall'
        : 'overview',
  );

  const resolvedSubModule:
    | 'shield'
    | 'pots'
    | 'fire_freedom'
    | 'fire_portfolio' =
    subModule === 'fire_freedom' || subModule === 'fire_portfolio'
      ? subModule
      : subModule === 'pots' ||
          subModule === 'projections' ||
          subModule === 'windfall'
        ? 'pots'
        : 'shield';

  const activePotsTab: 'overview' | 'projections' | 'windfall' =
    subModule === 'projections'
      ? 'projections'
      : subModule === 'windfall'
        ? 'windfall'
        : potsInternalTab;

  const isFireTab =
    resolvedSubModule === 'fire_freedom' ||
    resolvedSubModule === 'fire_portfolio';

  return (
    <div data-testid="wealth-screen" className="space-y-5">
      {/* Cabeçalho Editorial */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            {resolvedSubModule === 'fire_freedom'
              ? 'Liberdade'
              : resolvedSubModule === 'fire_portfolio'
                ? 'Carteira de ETFs'
                : 'Patrimônio & Seus 3 Potes'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {resolvedSubModule === 'fire_freedom'
              ? 'Planejamento de longo prazo em valores reais, separado do caixa do mês'
              : resolvedSubModule === 'fire_portfolio'
                ? 'Preset 45/25/15/15 com tributação brasileira 2026 e backup seguro'
                : 'Reserva de emergência, 3 Potes com juros reais (IPCA + IR) e destino das sobras'}
          </p>
        </div>

        {!isFireTab && shieldPot && (
          <button
            type="button"
            onClick={() => openPotModal(shieldPot.id, 'contribution')}
            data-testid="wealth-new-deposit-btn"
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Novo Aporte</span>
          </button>
        )}
      </div>

      {/* Faixa Superior de Verdade Patrimonial (apenas em Escudo & 3 Potes) */}
      {!isFireTab && (
      <div
        data-testid="wealth-truth-strip"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Patrimônio nos 3 Potes
            </span>
            <p className="text-lg sm:text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatBRL(wealth.shieldStatus.totalWealthCents)}
            </p>
          </div>
          <Vault className="w-5 h-5 text-[var(--text-marigold)] shrink-0" />
        </div>

        <div
          className={`bento-subcard p-3.5 flex items-center justify-between gap-3 ${
            isShieldNonCompliant
              ? 'border-[var(--pop-coral)]/50'
              : 'border-[#10B981]/30'
          }`}
        >
          <div>
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                isShieldNonCompliant
                  ? 'text-[var(--text-coral)]'
                  : 'text-[#047857] dark:text-[#34D399]'
              }`}
            >
              Liquidez Imediata D+0/D+1
            </span>
            <p
              className={`text-lg sm:text-xl font-extrabold tabular-nums ${
                isShieldNonCompliant
                  ? 'text-[var(--text-coral)]'
                  : 'text-[#047857] dark:text-[#34D399]'
              }`}
            >
              {formatBRL(immediateLiquidCents)}
            </p>
          </div>
          <ShieldCheck
            className={`w-5 h-5 shrink-0 ${
              isShieldNonCompliant ? 'text-[var(--pop-coral)]' : 'text-[#10B981]'
            }`}
          />
        </div>

        <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Médio/Longo Prazo (travado)
            </span>
            <p className="text-lg sm:text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatBRL(mediumOrLockedCents)}
            </p>
          </div>
          <Lock className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
        </div>
      </div>
      )}

      {!hasAnyWealth && resolvedSubModule === 'shield' ? (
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
          {resolvedSubModule === 'shield' && (
            <ShieldDetailView
              shieldStatus={wealth.shieldStatus}
              shieldAudit={wealthProjections.shieldAudit}
              pots={wealth.pots}
              onUpdateSettings={updateHouseholdSettings}
              onOpenShieldDeposit={() =>
                shieldPot && openPotModal(shieldPot.id, 'contribution')
              }
              onNavigateWealthSubModule={openSubModule}
            />
          )}

          {resolvedSubModule === 'pots' && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Seções de 3 Potes"
                className="flex flex-wrap items-center gap-2"
              >
                {(
                  [
                    { id: 'overview', label: 'Potes' },
                    { id: 'projections', label: 'Projeções' },
                    { id: 'windfall', label: 'Sobras' },
                  ] as const
                ).map((tab) => {
                  const active = activePotsTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`pots-inner-tab-${tab.id}`}
                      onClick={() => {
                        setPotsInternalTab(tab.id);
                        if (subModule !== 'pots') {
                          openSubModule('wealth', 'pots');
                        }
                      }}
                      className={`min-h-[38px] px-4 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {activePotsTab === 'overview' && (
                <ThreePotsGrid
                  pots={wealth.pots}
                  potMovements={wealth.potMovements}
                  shieldStatus={wealth.shieldStatus}
                  referenceDate={referenceDate}
                  onOpenPotModal={(id, type) => openPotModal(id, type)}
                  onAddDreamGoal={addDreamGoal}
                  onAllocateToDreamGoal={allocateToDreamGoal}
                  onUpdatePotConfig={updateWealthPotConfig}
                />
              )}

              {activePotsTab === 'projections' && (
                <WealthProjectionsView
                  pots={wealth.pots}
                  shieldStatus={wealth.shieldStatus}
                  wealthProjections={wealthProjections}
                  targetMonth={targetMonth}
                  onUpdatePotConfig={updateWealthPotConfig}
                />
              )}

              {activePotsTab === 'windfall' && (
                <WindfallRouterView
                  shieldStatus={wealth.shieldStatus}
                  profileMode={state.household.profileMode}
                  suggestedWindfallCents={suggestedWindfallCents}
                  onExecuteWindfallSplit={executeWindfallSplit}
                  onOpenPrefilledPot1Deposit={(amountCents) =>
                    shieldPot &&
                    openPotModal(shieldPot.id, 'contribution', amountCents)
                  }
                />
              )}
            </div>
          )}

          {resolvedSubModule === 'fire_freedom' && (
            <Suspense
              fallback={<LazyModuleFallback variant="screen" label="Liberdade" />}
            >
              <LazyFireFreedomEntryView
                onOpenPortfolio={() => openSubModule('wealth', 'fire_portfolio')}
              />
            </Suspense>
          )}

          {resolvedSubModule === 'fire_portfolio' && (
            <Suspense
              fallback={<LazyModuleFallback variant="screen" label="Carteira" />}
            >
              <LazyFirePortfolioEntryView
                onOpenFreedom={() => openSubModule('wealth', 'fire_freedom')}
              />
            </Suspense>
          )}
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
        initialAmountCents={modalState.initialAmountCents}
        isShieldFloorBreached={wealth.shieldStatus.isShieldFloorBreached}
        onRecordMovement={recordPotMovement}
      />
    </div>
  );
};
