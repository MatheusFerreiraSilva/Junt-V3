import React, { useMemo, useState } from 'react';
import { Hourglass, Scale } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import {
  buildDecisionThreePaths,
  getWishCoolingStatus,
} from '../../domain/decisionArenaHelpers';
import {
  DECISION_QUICK_CATALOG,
  searchDecisionCatalog,
} from '../../domain/decisionCatalogData';
import { normalizeDopamineProfile } from '../../domain/dopamineDirector';
import type {
  AllowanceFundingSource,
  Cents,
  DomainSnapshotInput,
  ISODate,
  MonthKey,
  SubModuleId,
  SuperTabId,
  ViewScope,
  WishQuarantineItem,
} from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { PurchaseSimulatorModal } from '../credit/PurchaseSimulatorModal';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { BentoCard } from '../shared/BentoCard';
import { PotMovementModal } from '../wealth/PotMovementModal';
import { DecisionCatalogPicker } from './decision/DecisionCatalogPicker';
import { DecisionThreePathsCard } from './decision/DecisionThreePathsCard';
import { WishQuarantineBoard } from './decision/WishQuarantineBoard';

export interface DecisionEntryViewProps {
  state: DomainSnapshotInput;
  targetMonth: MonthKey;
  referenceDate: ISODate;
  effectiveScope: ViewScope;
  showCoupleFeatures: boolean;
  onCommitDecisionPurchase: (params: {
    title: string;
    amountCents: number;
    installments: number;
    fundingSource: AllowanceFundingSource;
    cardId?: string;
    accountId?: string;
    categoryId?: string;
    purchaseDate?: ISODate;
    scope?: ViewScope;
  }) => void;
  onAddWishToQuarantine: (params: {
    title: string;
    amountCents: number;
    fundingSource: AllowanceFundingSource;
    desiredInstallments: number;
    catalogItemId?: string;
    reasonNote?: string;
    createdAtISO?: string;
  }) => WishQuarantineItem;
  onUpdateWishQuarantineStatus: (
    wishId: string,
    status: WishQuarantineItem['status'],
    extendHours?: number,
  ) => void;
  onRemoveWishFromQuarantine: (wishId: string) => void;
  onNavigateSubModule: (superTab: SuperTabId, subModule: SubModuleId) => void;
}

type DecisionTab = 'arena' | 'pause_48h';

export const DecisionEntryView: React.FC<DecisionEntryViewProps> = ({
  state,
  targetMonth,
  referenceDate,
  effectiveScope,
  showCoupleFeatures,
  onCommitDecisionPurchase,
  onAddWishToQuarantine,
  onUpdateWishQuarantineStatus,
  onRemoveWishFromQuarantine,
  onNavigateSubModule,
}) => {
  const { snapshot } = useFinanceData();
  const { recordPotMovement } = useFinanceActions();
  const { openSubModule } = useFinanceUI();
  const { emitEvent } = useDopamineStage();

  const initialItem =
    DECISION_QUICK_CATALOG.find((i) => i.label.toLowerCase().includes('fone')) ??
    DECISION_QUICK_CATALOG[0];

  const [activeTab, setActiveTab] = useState<DecisionTab>('arena');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState(
    initialItem?.id ?? 'cat_smartphone',
  );
  const [customTitle, setCustomTitle] = useState(
    initialItem?.label ?? 'Fone / Smartwatch',
  );
  const [rawAmount, setRawAmount] = useState('1.800,00');
  const [installments, setInstallments] = useState(6);
  const [cashDiscountPercent, setCashDiscountPercent] = useState(8);
  const [savePlanMonths, setSavePlanMonths] = useState<2 | 3 | 6 | 12>(6);
  const [fundingSource, setFundingSource] = useState<AllowanceFundingSource>(
    showCoupleFeatures ? 'couple_allowance_pool' : 'partner_a_allowance',
  );
  const [selectedCardId, setSelectedCardId] = useState(
    state.creditCards[0]?.id ?? '',
  );
  const [eventDate, setEventDate] = useState<ISODate>(referenceDate);
  const [isAdvancedSimOpen, setIsAdvancedSimOpen] = useState(false);
  const [shieldModalAmount, setShieldModalAmount] = useState<Cents | null>(null);

  const filteredCatalog = useMemo(
    () => searchDecisionCatalog(searchQuery),
    [searchQuery],
  );
  const selectedItem = useMemo(
    () => DECISION_QUICK_CATALOG.find((i) => i.id === selectedItemId),
    [selectedItemId],
  );
  const amountCents = Math.max(0, parseBRLInput(rawAmount));

  const arenaModel = useMemo(
    () =>
      buildDecisionThreePaths({
        title: customTitle.trim() || selectedItem?.label || 'Compra',
        amountCents,
        desiredInstallments: installments,
        cashDiscountPercent,
        savePlanMonths,
        fundingSource,
        cardId: selectedCardId || undefined,
        catalogItemId: selectedItem?.id,
        eventDate: selectedItem?.requiresEventDate ? eventDate : undefined,
        state,
        safeToSpendCents: snapshot.cockpit.safeToSpend.safeToSpendCents,
        monthlyNetIncomeCents: snapshot.credit.monthlyNetIncomeBaseCents,
        existingInstallmentMonthlyCents:
          snapshot.credit.tripartiteSummary.oldInstallmentsCents +
          snapshot.credit.tripartiteSummary.newInstallmentsCents,
        referenceDate,
        targetMonth,
        scope: effectiveScope,
      }),
    [
      amountCents,
      cashDiscountPercent,
      customTitle,
      effectiveScope,
      eventDate,
      fundingSource,
      installments,
      referenceDate,
      savePlanMonths,
      selectedCardId,
      selectedItem,
      snapshot.cockpit.safeToSpend.safeToSpendCents,
      snapshot.credit.tripartiteSummary.newInstallmentsCents,
      snapshot.credit.tripartiteSummary.oldInstallmentsCents,
      snapshot.credit.monthlyNetIncomeBaseCents,
      state,
      targetMonth,
    ],
  );

  const quarantineItems = useMemo(
    () =>
      [...(state.wishQuarantine ?? [])].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    [state.wishQuarantine],
  );

  const pendingBadgeCount = useMemo(() => {
    const nowISO = new Date().toISOString();
    return quarantineItems.filter((w) => {
      const s = getWishCoolingStatus(w, nowISO).derivedStatus;
      return s === 'cooling' || s === 'ready_to_decide';
    }).length;
  }, [quarantineItems]);

  const savedFromImpulseTotalCents = normalizeDopamineProfile(
    state.dopamineProfile,
    referenceDate,
  ).savedFromImpulseTotalCents;

  const shieldPot = state.pots.find((p) => p.pillar === 'shield_p1');

  const handleSelectCatalogItem = (itemId: string) => {
    setSelectedItemId(itemId);
    const item = DECISION_QUICK_CATALOG.find((i) => i.id === itemId);
    if (!item) return;
    setCustomTitle(item.label);
    if (item.forceSinglePayment) {
      setInstallments(1);
    } else if (installments > item.recommendedMaxInstallments) {
      setInstallments(item.recommendedMaxInstallments);
    }
  };

  const handleCoolFor48h = () => {
    if (amountCents <= 0) return;
    const title = customTitle.trim() || selectedItem?.label || 'Desejo pausado';
    const wish = onAddWishToQuarantine({
      title,
      amountCents,
      fundingSource,
      desiredInstallments: arenaModel.installmentCard.installments,
      catalogItemId: selectedItem?.id,
      reasonNote: `Uso diário estimado: ${formatBRL(arenaModel.simulation.costPerDayCents)}/dia`,
    });
    emitEvent('QUARANTINE_STARTED', {
      entityId: wish.id,
      amountCents,
      label: title,
      referenceDate,
    });
    setActiveTab('pause_48h');
  };

  const handleCommitNow = () => {
    if (amountCents <= 0) return;
    const title = customTitle.trim() || selectedItem?.label || 'Nova Compra';
    onCommitDecisionPurchase({
      title,
      amountCents,
      installments: arenaModel.installmentCard.installments,
      fundingSource,
      cardId: selectedCardId || undefined,
      categoryId: selectedItem?.defaultCategoryId,
      purchaseDate: referenceDate,
      scope: effectiveScope,
    });
    emitEvent('QUICK_LOG_ADDED', {
      amountCents,
      label: title,
      referenceDate,
    });
  };

  return (
    <div data-testid="couple-decision-view" className="space-y-4">
      {/* Navegação enxuta em 2 pills */}
      <div
        role="tablist"
        aria-label="Modos de decisão"
        className="inline-flex items-center gap-1.5 p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'arena'}
          onClick={() => setActiveTab('arena')}
          data-testid="decision-tab-arena"
          className={`min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'arena'
              ? 'bg-[var(--pop-lime)] text-[#141518]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>Arena</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pause_48h'}
          onClick={() => setActiveTab('pause_48h')}
          data-testid="decision-tab-quarantine"
          className={`min-h-[38px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'pause_48h'
              ? 'bg-[var(--pop-lime)] text-[#141518]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Hourglass className="w-3.5 h-3.5" />
          <span>Pausa de 48h</span>
          {pendingBadgeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] tabular-nums">
              {pendingBadgeCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'arena' ? (
        <BentoCard
          title="Arena Decisão"
          subtitle="Compare à vista, esfriar/juntar e parcelar lado a lado antes de decidir"
        >
          <div className="space-y-5">
            <DecisionCatalogPicker
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              filteredCatalog={filteredCatalog}
              selectedItem={selectedItem}
              onSelectItem={handleSelectCatalogItem}
              customTitle={customTitle}
              onCustomTitleChange={setCustomTitle}
              rawAmount={rawAmount}
              onRawAmountChange={setRawAmount}
              installments={installments}
              onInstallmentsChange={setInstallments}
              cashDiscountPercent={cashDiscountPercent}
              onCashDiscountPercentChange={setCashDiscountPercent}
              fundingSource={fundingSource}
              onFundingSourceChange={setFundingSource}
              selectedCardId={selectedCardId}
              onSelectedCardIdChange={setSelectedCardId}
              creditCards={state.creditCards}
              eventDate={eventDate}
              onEventDateChange={setEventDate}
              showCoupleFeatures={showCoupleFeatures}
            />

            <div className="pt-4 border-t border-[var(--border-subtle)]">
              <DecisionThreePathsCard
                model={arenaModel}
                amountCents={amountCents}
                savePlanMonths={savePlanMonths}
                onSavePlanMonthsChange={setSavePlanMonths}
                onCoolFor48h={handleCoolFor48h}
                onCommitPurchase={handleCommitNow}
                onOpenAdvancedSimulator={() => setIsAdvancedSimOpen(true)}
                onOpenCardsView={() =>
                  (onNavigateSubModule ?? openSubModule)('operations', 'credit')
                }
              />
            </div>
          </div>
        </BentoCard>
      ) : (
        <WishQuarantineBoard
          items={quarantineItems}
          savedFromImpulseTotalCents={savedFromImpulseTotalCents}
          onAddQuickWish={({ title, amountCents: cents, reasonNote }) => {
            const wish = onAddWishToQuarantine({
              title,
              amountCents: cents,
              fundingSource,
              desiredInstallments: 1,
              reasonNote,
            });
            emitEvent('QUARANTINE_STARTED', {
              entityId: wish.id,
              amountCents: cents,
              label: title,
              referenceDate,
            });
          }}
          onAvoidWish={(wish) => {
            onUpdateWishQuarantineStatus(wish.id, 'discarded');
            emitEvent('QUARANTINE_DISCARDED', {
              entityId: wish.id,
              amountCents: wish.amountCents,
              label: wish.title,
              referenceDate,
            });
          }}
          onBuyWish={(wish) => {
            onUpdateWishQuarantineStatus(wish.id, 'approved');
            emitEvent('QUARANTINE_APPROVED', {
              entityId: wish.id,
              amountCents: wish.amountCents,
              label: wish.title,
              referenceDate,
            });
          }}
          onExtend48h={(wish) =>
            onUpdateWishQuarantineStatus(wish.id, 'cooling_off', 48)
          }
          onDiscardTestWish={(wish) => onRemoveWishFromQuarantine(wish.id)}
          onSendSavedToShield={(cents) => setShieldModalAmount(cents)}
        />
      )}

      <PurchaseSimulatorModal
        isOpen={isAdvancedSimOpen}
        onClose={() => setIsAdvancedSimOpen(false)}
        initialTitle={customTitle}
        initialAmountCents={amountCents}
        initialInstallments={arenaModel.installmentCard.installments}
        initialDiscountPercent={cashDiscountPercent}
      />

      <PotMovementModal
        isOpen={shieldModalAmount !== null && Boolean(shieldPot)}
        onClose={() => setShieldModalAmount(null)}
        pots={state.pots}
        accounts={state.accounts}
        experienceTier={state.household.experienceTier}
        referenceDate={referenceDate}
        initialPotId={shieldPot?.id}
        initialType="contribution"
        initialAmountCents={shieldModalAmount ?? undefined}
        isShieldFloorBreached={snapshot.wealth.shieldStatus.isShieldFloorBreached}
        onRecordMovement={recordPotMovement}
      />
    </div>
  );
};
