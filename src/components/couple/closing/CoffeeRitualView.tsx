import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Coffee,
  History,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../../context/FinanceContext';
import {
  buildCoffeeRitualDraft,
  evaluateCoffeeRitualCommitGuard,
  formatMonthKeyHuman,
  generateCoffeeRitualWhatsAppText,
  sanitizeIntentionNote,
  type CoffeeRitualCoupleAction,
} from '../../../domain/coffeeRitualHelpers';
import { isFamilyPoolMode } from '../../../domain/familyPoolHelpers';
import type {
  BudgetElasticityMode,
  CarryoverRoutingMode,
} from '../../../types/finance';
import { useDopamineStage } from '../../dopamine/DopamineStageProvider';
import { ActsCoupleIntentionAndSeal } from './ActsCoupleIntentionAndSeal';
import { ActsOpeningAndReview } from './ActsOpeningAndReview';
import { ClosedSeasonsHistoryDrawer } from './ClosedSeasonsHistoryDrawer';

export interface CoffeeRitualViewProps {
  onClose: () => void;
  simulatedWindowOpen?: boolean;
}

const TOTAL_ACTS = 7;

export const CoffeeRitualView: React.FC<CoffeeRitualViewProps> = ({
  onClose,
  simulatedWindowOpen = false,
}) => {
  const { state, snapshot } = useFinanceData();
  const { referenceDate } = useFinanceUI();
  const { commitMonthlyClosingRitual } = useFinanceActions();
  const { emitEvent, previewVisualStage, setAmbientMoodOverride } =
    useDopamineStage();

  const [actIndex, setActIndex] = useState(0);
  const [selectedRouting, setSelectedRouting] =
    useState<CarryoverRoutingMode>('split_50_50');
  const [coupleAction, setCoupleAction] = useState<CoffeeRitualCoupleAction>(
    'carry_to_next_month',
  );
  const [elasticityMode, setElasticityMode] = useState<BudgetElasticityMode>(
    state.household.settings.elasticityConfig?.structuralSlackMode ??
      'balanced_50_50',
  );
  const [intentionNote, setIntentionNote] = useState('');
  const [isSealed, setIsSealed] = useState(false);
  const [wasPreviewRun, setWasPreviewRun] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [reviewLetterOverride, setReviewLetterOverride] = useState<{
    text: string;
    label: string;
  } | null>(null);

  // Ativa atmosfera quente coffee_ritual enquanto o Ritual do Café estiver aberto
  useEffect(() => {
    setAmbientMoodOverride('coffee_ritual');
    return () => setAmbientMoodOverride(null);
  }, [setAmbientMoodOverride]);

  const nowISO = useMemo(() => `${referenceDate}T12:00:00Z`, [referenceDate]);

  const draft = useMemo(
    () =>
      buildCoffeeRitualDraft({
        state,
        nowISO,
        simulatedWindowOpen,
        overrideCarryoverRouting: selectedRouting,
      }),
    [state, nowISO, simulatedWindowOpen, selectedRouting],
  );

  // Navegação por teclado: ArrowLeft, ArrowRight e Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'TEXTAREA' || target?.tagName === 'INPUT';
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (showHistory) {
          setShowHistory(false);
        } else {
          onClose();
        }
        return;
      }
      if (isTyping || showHistory) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActIndex((i) => Math.min(TOTAL_ACTS - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () =>
      window.removeEventListener('keydown', onKey, { capture: true });
  }, [onClose, showHistory]);

  const whatsAppText = useMemo(() => {
    if (reviewLetterOverride) return reviewLetterOverride.text;
    const opt = draft.preview.act2_CoupleAndCarryover.routingOptions.find(
      (o) => o.mode === selectedRouting,
    );
    return generateCoffeeRitualWhatsAppText({
      closedMonthKey: draft.availability.closedMonthKey,
      targetMonthKey: draft.availability.targetMonthKey,
      householdName: state.household.name,
      profileMode: state.household.profileMode,
      isPreview: draft.availability.mode === 'preview',
      realInflowsCents: draft.preview.act1_Wrapped.realInflowsCents,
      realOutflowsCents: draft.preview.act1_Wrapped.realOutflowsCents,
      netSavedCents: draft.preview.act1_Wrapped.netSavedCents,
      carryoverRouting: selectedRouting,
      routedToWealthCents: opt?.routedToWealthCents ?? 0,
      cashKeptCents: opt?.cashKeptCents ?? 0,
      savedFromImpulseTotalCents: draft.savedFromImpulseTotalCents,
      coupleBalanceCents:
        draft.preview.act2_CoupleAndCarryover.equalization.settlementAmountCents,
      couplePayerName: draft.couplePayerName,
      coupleReceiverName: draft.coupleReceiverName,
      coupleAction: draft.isCoupleMode ? coupleAction : 'skip_solo',
      elasticityMode,
      intentionNote,
      splitRuleMode: state.household.settings.splitRuleMode,
    });
  }, [
    coupleAction,
    draft,
    elasticityMode,
    intentionNote,
    reviewLetterOverride,
    selectedRouting,
    state.household.name,
    state.household.profileMode,
    state.household.settings.splitRuleMode,
  ]);

  const handleSealNow = () => {
    const cleanIntention = sanitizeIntentionNote(intentionNote);
    const guard = evaluateCoffeeRitualCommitGuard({
      state,
      availabilityMode: draft.availability.mode,
      draft,
      choices: {
        closedMonthKey: draft.availability.closedMonthKey,
        targetMonthKey: draft.availability.targetMonthKey,
        carryoverRouting: selectedRouting,
        payYourselfFirstPercent: draft.preview.act3_CascadeInvest.selectedPercent,
        coupleAction: draft.isCoupleMode ? coupleAction : 'skip_solo',
        elasticityMode,
        intentionNote: cleanIntention,
        executeInvestmentTransferNow: false,
        completedAtISO: nowISO,
      },
    });

    if (!guard.applied) {
      if (guard.reason === 'preview_mode') {
        setWasPreviewRun(true);
        previewVisualStage({
          title: 'Prévia concluída!',
          subtitle: 'Nenhum dado real foi alterado. Sua carta está pronta.',
          tier: 2,
          mascotMood: 'amber_focus',
          soundKey: 'seal',
          isMilestoneSeal: false,
        });
      }
      setActIndex(6);
      return;
    }

    commitMonthlyClosingRitual(
      {
        closedMonthKey: draft.availability.closedMonthKey,
        targetMonthKey: draft.availability.targetMonthKey,
        carryoverRouting: selectedRouting,
        payYourselfFirstPercent: draft.preview.act3_CascadeInvest.selectedPercent,
        executeInvestmentTransferNow: false,
        markCoupleSettlementAsPaid: guard.shouldEmitCoupleEqualized,
        completedAtISO: nowISO,
        intentionNote: cleanIntention || undefined,
        elasticityMode,
      },
      draft.preview,
    );

    emitEvent('MONTHLY_CLOSING_COMPLETED', {
      milestoneKey: draft.idempotencySealKey,
      entityId: draft.idempotencySealKey,
      label: `Ritual do Café ${formatMonthKeyHuman(draft.availability.closedMonthKey)}`,
      referenceDate,
      safeToSpendCents: snapshot.cockpit.safeToSpend.safeToSpendCents,
    });

    setIsSealed(true);
    setActIndex(6);
  };

  const progressPercent = ((actIndex + 1) / TOTAL_ACTS) * 100;
  const isPreview = draft.availability.mode === 'preview';

  return (
    <div
      data-testid="coffee-ritual-view"
      className="relative z-10 w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl flex flex-col"
    >
      {/* Topo editorial */}
      <div className="px-5 pt-4 pb-3 border-b border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#F9C846]/18 text-[var(--text-marigold)] flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                  Ritual do Café
                </span>
                {isPreview && (
                  <span
                    data-testid="coffee-preview-badge"
                    className="px-2 py-0.5 rounded-full bg-[#F9C846]/20 border border-[#F9C846]/45 text-[10px] font-bold text-[var(--text-marigold)] whitespace-nowrap"
                  >
                    Modo Prévia
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {draft.availability.windowLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setReviewLetterOverride(null);
                setShowHistory((v) => !v);
              }}
              aria-label="Ver histórico de temporadas fechadas"
              data-testid="coffee-history-toggle-btn"
              className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Histórico</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Ritual do Café"
              className="min-h-[36px] min-w-[36px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barra de progresso 1/7 .. 7/7 */}
        {!showHistory && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
              <span data-testid="coffee-act-counter">
                Ato {actIndex + 1} de {TOTAL_ACTS}
              </span>
              <span>
                {formatMonthKeyHuman(draft.availability.closedMonthKey)} →{' '}
                {formatMonthKeyHuman(draft.availability.targetMonthKey)}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#F9C846] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Corpo do Ato ou Histórico */}
      <div className="p-5 flex-1">
        {showHistory ? (
          <ClosedSeasonsHistoryDrawer
            closings={state.monthlyClosings ?? []}
            householdName={state.household.name}
            profileMode={state.household.profileMode}
            splitRuleMode={state.household.settings.splitRuleMode}
            onClose={() => setShowHistory(false)}
            onReviewLetter={(letter, label) => {
              setReviewLetterOverride({ text: letter, label });
              setShowHistory(false);
              setActIndex(6);
            }}
          />
        ) : actIndex <= 2 ? (
          <ActsOpeningAndReview
            actIndex={actIndex as 0 | 1 | 2}
            draft={draft}
            profileMode={state.household.profileMode}
            householdName={state.household.name}
            selectedRouting={selectedRouting}
            onChangeRouting={setSelectedRouting}
          />
        ) : (
          <ActsCoupleIntentionAndSeal
            actIndex={actIndex as 3 | 4 | 5 | 6}
            draft={draft}
            isFamilyPool={isFamilyPoolMode(state.household)}
            coupleAction={coupleAction}
            onChangeCoupleAction={setCoupleAction}
            elasticityMode={elasticityMode}
            onChangeElasticityMode={setElasticityMode}
            intentionNote={intentionNote}
            onChangeIntentionNote={setIntentionNote}
            isSealed={isSealed}
            wasPreviewRun={wasPreviewRun}
            onSealNow={handleSealNow}
            whatsAppText={whatsAppText}
            onFinish={onClose}
          />
        )}
      </div>

      {/* Navegação inferior */}
      {!showHistory && (
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={actIndex === 0}
            onClick={() => setActIndex((i) => Math.max(0, i - 1))}
            data-testid="coffee-prev-btn"
            className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar</span>
          </button>

          {actIndex < TOTAL_ACTS - 1 ? (
            <button
              type="button"
              onClick={() => {
                setReviewLetterOverride(null);
                setActIndex((i) => Math.min(TOTAL_ACTS - 1, i + 1));
              }}
              data-testid="coffee-next-btn"
              className="min-h-[40px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Próximo ato</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
            >
              Fechar
            </button>
          )}
        </div>
      )}
    </div>
  );
};
