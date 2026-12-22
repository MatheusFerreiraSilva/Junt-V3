import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Lock, Plus, ShieldCheck, Vault } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import { selectWealthProtocolXData } from '../../domain/domainSelectors';
import type { ApplyPot3MigrationChoiceResult } from '../../domain/freedomFireBridge';
import { calculateWindfallAllocation } from '../../domain/shieldEngine';
import { buildWealthStudioProjections } from '../../domain/wealthProjectionEngine';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import type { Cents, PotMovementType, SubModuleId } from '../../types/finance';
import type { PendingFireContribution } from '../../types/fire';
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

export interface FirePortfolioPrefillAction {
  pendingItem?: PendingFireContribution | null;
  amountCents?: Cents;
  note?: string;
}

export interface WealthProtocolXScreenProps {
  subModule?: SubModuleId;
  prefillFireAction?: FirePortfolioPrefillAction | null;
  onSetPrefillFireAction?: (action: FirePortfolioPrefillAction | null) => void;
}

export const WealthProtocolXScreen: React.FC<WealthProtocolXScreenProps> = ({
  subModule = 'shield',
  prefillFireAction: externalPrefillFireAction,
  onSetPrefillFireAction,
}) => {
  const { state, snapshot } = useFinanceData();
  const { referenceDate, targetMonth, openSubModule } = useFinanceUI();
  const {
    recordPotMovement,
    addDreamGoal,
    allocateToDreamGoal,
    updateHouseholdSettings,
    updateWealthPotConfig,
    switchScenario,
    enqueuePendingFireContribution,
    cancelFireContribution,
    savePot3FireMigrationRecord,
  } = useFinanceActions();

  const { fireState } = useFirePortfolio();
  const familySnapshot = useFamilyFinancialSnapshot();

  const {
    canonicalPot3Cents,
    inTransitToFireCents,
    totalNetWorthOfficialCents,
    firePrincipalInvestedCents,
  } = familySnapshot.potsAndFireBridge;

  const viewScope =
    state.household.profileMode === 'individual_solo' ? 'partnerA' : 'couple';

  const unifiedWealth = useMemo(
    () =>
      selectWealthProtocolXData(
        state,
        { targetMonth, referenceDate, viewScope },
        canonicalPot3Cents,
      ),
    [canonicalPot3Cents, referenceDate, state, targetMonth, viewScope],
  );

  const unifiedProjections = useMemo(
    () => buildWealthStudioProjections(state, targetMonth, 60, canonicalPot3Cents),
    [canonicalPot3Cents, state, targetMonth],
  );

  const unifiedPots = useMemo(
    () =>
      unifiedWealth.pots.map((pot) =>
        pot.pillar === 'freedom_p3'
          ? {
              ...pot,
              balanceCents: canonicalPot3Cents,
              investedPrincipalCents: firePrincipalInvestedCents,
            }
          : pot,
      ),
    [canonicalPot3Cents, firePrincipalInvestedCents, unifiedWealth.pots],
  );

  const { rolloverSummary } = snapshot;
  const shieldPot = unifiedPots.find((p) => p.pillar === 'shield_p1');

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

  const [localPrefillFireAction, setLocalPrefillFireAction] =
    useState<FirePortfolioPrefillAction | null>(null);
  const prefillFireAction = onSetPrefillFireAction
    ? (externalPrefillFireAction ?? null)
    : localPrefillFireAction;
  const setPrefillFireAction =
    onSetPrefillFireAction ?? setLocalPrefillFireAction;

  const openPotModal = (
    potId: string,
    type: PotMovementType,
    initialAmountCents?: Cents,
  ) => {
    setModalState({ isOpen: true, potId, type, initialAmountCents });
  };

  const pendingQueue =
    state.pendingFireContributions ?? fireState.pendingFireContributions ?? [];

  const hasAnyWealth =
    totalNetWorthOfficialCents > 0 ||
    inTransitToFireCents > 0 ||
    unifiedWealth.shieldStatus.dreamProjections.length > 0 ||
    unifiedWealth.potMovements.length > 0;

  const immediateLiquidCents = unifiedPots.reduce((acc, pot) => {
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
    totalNetWorthOfficialCents - immediateLiquidCents,
  );
  const isShieldNonCompliant = !unifiedProjections.shieldAudit.isCompliantWithLaw14;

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

  const handleApplyMigrationChoice = (result: ApplyPot3MigrationChoiceResult) => {
    savePot3FireMigrationRecord(result.updatedRecord);
    if (result.pendingContributionToEnqueue) {
      enqueuePendingFireContribution(result.pendingContributionToEnqueue);
    }
  };

  const handleOpenMigrationDistributedContribution = (
    amountCents: Cents,
    note?: string,
  ) => {
    setPrefillFireAction({
      pendingItem: null,
      amountCents,
      note,
    });
    openSubModule('wealth', 'fire_portfolio');
  };

  const handleDistributePendingFire = (item: PendingFireContribution) => {
    setPrefillFireAction({
      pendingItem: item,
      amountCents: item.amountCents,
      note: item.note,
    });
    openSubModule('wealth', 'fire_portfolio');
  };

  const handleExecuteWindfallSplit = (
    totalWindfallCents: Cents,
    weights?: [number, number, number],
  ) => {
    const safeTotal = Math.max(0, Math.round(totalWindfallCents));
    if (safeTotal <= 0) return;

    const split = calculateWindfallAllocation({
      windfallAmountCents: safeTotal,
      shieldStatus: unifiedWealth.shieldStatus,
      weights,
    });

    const pot1Target = unifiedWealth.pots.find((p) => p.pillar === 'shield_p1');
    const pot2Target = unifiedWealth.pots.find((p) => p.pillar === 'dreams_p2');

    if (pot1Target && split.shieldAllocationCents > 0) {
      recordPotMovement({
        potId: pot1Target.id,
        type: 'windfall_split',
        amountCents: split.shieldAllocationCents,
        date: referenceDate,
        justification: split.prioritizedShield
          ? 'Sobra destinada prioritariamente ao Escudo'
          : 'Divisão de renda extra · Escudo',
      });
    }

    if (pot2Target && split.dreamsAllocationCents > 0) {
      recordPotMovement({
        potId: pot2Target.id,
        type: 'windfall_split',
        amountCents: split.dreamsAllocationCents,
        date: referenceDate,
        justification: 'Divisão de renda extra · Sonhos',
      });
    }

    if (split.coupleFreeAllocationCents > 0) {
      const nonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      enqueuePendingFireContribution({
        id: `pfc_wf_${nonce}`,
        idempotencyKey: `windfall_split:${referenceDate}:${safeTotal}:${split.coupleFreeAllocationCents}:${nonce}`,
        origin: 'windfall_split',
        amountCents: split.coupleFreeAllocationCents,
        createdAtLocal: referenceDate,
        sourceMonthKey: targetMonth,
        note: `Parcela de Liberdade (${split.weightsUsed[2]}%) da divisão de renda extra`,
        status: 'pending',
      });
    }
  };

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
                ? 'Carteira de longo prazo em 4 ETFs integrada ao saldo oficial de Liberdade'
                : 'Escudo da casa, sonhos com prazo e Liberdade ligada à Carteira FIRE'}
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
              <p
                data-testid="wealth-official-networth"
                className="text-lg sm:text-xl font-extrabold tabular-nums text-[var(--text-primary)]"
              >
                {formatBRL(totalNetWorthOfficialCents)}
              </p>
              {inTransitToFireCents > 0 && (
                <p
                  data-testid="wealth-in-transit-strip-note"
                  className="text-[11px] font-semibold text-[#047857] dark:text-[#34D399] tabular-nums mt-0.5"
                >
                  Em trânsito para a Carteira FIRE: {formatBRL(inTransitToFireCents)}
                </p>
              )}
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
                Liquidez imediata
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
                Médio e Longo Prazo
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
              Proteja primeiro a reserva da família antes de acelerar seus
              investimentos. Faça seu primeiro aporte no Pote 1 (Escudo) ou
              carregue um cenário de demonstração.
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
              shieldStatus={unifiedWealth.shieldStatus}
              shieldAudit={unifiedProjections.shieldAudit}
              pots={unifiedPots}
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
                  pots={unifiedPots}
                  potMovements={unifiedWealth.potMovements}
                  shieldStatus={unifiedWealth.shieldStatus}
                  referenceDate={referenceDate}
                  onOpenPotModal={(id, type) => openPotModal(id, type)}
                  onAddDreamGoal={addDreamGoal}
                  onAllocateToDreamGoal={allocateToDreamGoal}
                  onUpdatePotConfig={updateWealthPotConfig}
                  familySnapshot={familySnapshot}
                  firePillars={fireState.pillars}
                  pendingFireContributions={pendingQueue}
                  accounts={state.accounts}
                  profileMode={state.household.profileMode}
                  onGoToFirePortfolio={() =>
                    openSubModule('wealth', 'fire_portfolio')
                  }
                  onApplyMigrationChoice={handleApplyMigrationChoice}
                  onDistributePendingFire={handleDistributePendingFire}
                  onCancelPendingFire={cancelFireContribution}
                  onOpenMigrationDistributedContribution={
                    handleOpenMigrationDistributedContribution
                  }
                />
              )}

              {activePotsTab === 'projections' && (
                <WealthProjectionsView
                  pots={unifiedPots}
                  shieldStatus={unifiedWealth.shieldStatus}
                  wealthProjections={unifiedProjections}
                  targetMonth={targetMonth}
                  overrideFirePortfolioTotalCents={canonicalPot3Cents}
                  onUpdatePotConfig={updateWealthPotConfig}
                />
              )}

              {activePotsTab === 'windfall' && (
                <WindfallRouterView
                  shieldStatus={unifiedWealth.shieldStatus}
                  profileMode={state.household.profileMode}
                  suggestedWindfallCents={suggestedWindfallCents}
                  onExecuteWindfallSplit={handleExecuteWindfallSplit}
                  onOpenPrefilledPot1Deposit={(amountCents) =>
                    shieldPot &&
                    openPotModal(shieldPot.id, 'contribution', amountCents)
                  }
                  onGoToFirePortfolio={() =>
                    openSubModule('wealth', 'fire_portfolio')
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
                initialPendingContribution={
                  prefillFireAction?.pendingItem ?? null
                }
                initialPrefillAmountCents={prefillFireAction?.amountCents}
                initialPrefillNote={prefillFireAction?.note}
                onClearInitialPrefill={() => setPrefillFireAction(null)}
              />
            </Suspense>
          )}
        </>
      )}

      <PotMovementModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        pots={unifiedPots}
        accounts={state.accounts}
        experienceTier={state.household.experienceTier}
        referenceDate={referenceDate}
        initialPotId={modalState.potId}
        initialType={modalState.type}
        initialAmountCents={modalState.initialAmountCents}
        isShieldFloorBreached={unifiedWealth.shieldStatus.isShieldFloorBreached}
        onRecordMovement={recordPotMovement}
        onGoToFirePortfolio={() => openSubModule('wealth', 'fire_portfolio')}
      />
    </div>
  );
};
