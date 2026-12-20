import React, { useMemo, useState } from 'react';
import { Coffee, Lock } from 'lucide-react';
import { useFinanceActions, useFinanceUI } from '../../context/FinanceContext';
import {
  buildWhatIfComparison,
  computeVariableExpensesInMonth,
  createEmptyWhatIfInputs,
  getWhatIfPresets,
  loadSavedWhatIfDrafts,
  persistSavedWhatIfDrafts,
  removeSavedWhatIfScenario,
  resolveDefaultShiftGrossCents,
  upsertSavedWhatIfScenario,
  type SavedWhatIfScenario,
  type WhatIfPresetItem,
  type WhatIfWorkbenchInputs,
} from '../../domain/whatIfWorkbenchHelpers';
import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ISODate,
  MonthKey,
  ProfileMode,
} from '../../types/finance';
import { PotMovementModal } from '../wealth/PotMovementModal';
import { WhatIfComparisonBoard } from './whatif/WhatIfComparisonBoard';
import { WhatIfControlsPanel } from './whatif/WhatIfControlsPanel';
import { WhatIfSavedScenariosBar } from './whatif/WhatIfSavedScenariosBar';

export interface WhatIfEntryViewProps {
  state: DomainSnapshotInput;
  baselineSnapshot: FullAppDomainSnapshot;
  targetMonth: MonthKey;
  referenceDate: ISODate;
  profileMode: ProfileMode;
  onOpenSandboxDrawer?: () => void;
  onOpenClosingRitual: () => void;
}

export const WhatIfEntryView: React.FC<WhatIfEntryViewProps> = ({
  state,
  baselineSnapshot,
  targetMonth,
  referenceDate,
  profileMode,
  onOpenClosingRitual,
}) => {
  const { openSubModule, openOmni } = useFinanceUI();
  const { recordPotMovement } = useFinanceActions();

  const defaultShiftGross = useMemo(
    () => resolveDefaultShiftGrossCents(state),
    [state],
  );
  const [inputs, setInputs] = useState<WhatIfWorkbenchInputs>(() =>
    createEmptyWhatIfInputs(defaultShiftGross),
  );
  const [savedDrafts, setSavedDrafts] = useState<SavedWhatIfScenario[]>(() =>
    loadSavedWhatIfDrafts(),
  );
  const [isShieldModalOpen, setIsShieldModalOpen] = useState(false);

  const activeInstallments = useMemo(
    () => state.installments.filter((i) => i.isActive),
    [state.installments],
  );
  const variableExpensesMonthCents = useMemo(
    () => computeVariableExpensesInMonth(state, targetMonth),
    [state, targetMonth],
  );

  const presets = useMemo(
    () =>
      getWhatIfPresets(profileMode, {
        defaultShiftGrossCents: defaultShiftGross,
        firstActiveInstallmentId: activeInstallments[0]?.id ?? null,
      }),
    [profileMode, defaultShiftGross, activeInstallments],
  );

  const comparison = useMemo(
    () =>
      buildWhatIfComparison({
        state,
        baselineSnapshot,
        inputs,
        targetMonth,
        referenceDate,
      }),
    [state, baselineSnapshot, inputs, targetMonth, referenceDate],
  );

  const shieldPot = state.pots.find((p) => p.pillar === 'shield_p1') ?? state.pots[0];

  const handleApplyPreset = (preset: WhatIfPresetItem) => {
    setInputs((prev) => ({
      ...createEmptyWhatIfInputs(prev.extraShiftGrossCents || defaultShiftGross),
      ...preset.patch,
    }));
  };

  const handleReset = () => {
    setInputs(createEmptyWhatIfInputs(defaultShiftGross));
  };

  const handleSaveCurrentDraft = (name: string) => {
    const next = upsertSavedWhatIfScenario(savedDrafts, {
      id: `draft_${Date.now()}`,
      name,
      savedAtISO: new Date().toISOString(),
      inputs: { ...inputs },
      safeToSpendDeltaCents: comparison.deltas.safeToSpendCents,
      shieldMonthsDelta: comparison.deltas.shieldMonthsCovered,
    });
    setSavedDrafts(next);
    persistSavedWhatIfDrafts(next);
  };

  const handleDeleteDraft = (id: string) => {
    const next = removeSavedWhatIfScenario(savedDrafts, id);
    setSavedDrafts(next);
    persistSavedWhatIfDrafts(next);
  };

  return (
    <div data-testid="couple-whatif-view" className="space-y-5">
      {/* Banner discreto de parede de vidro */}
      <div
        data-testid="whatif-law16-seal"
        className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <Lock className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-[var(--text-primary)]">
              Simulação isolada · nada mexe no seu dinheiro real
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Este é o E Se? do mês. O Simular liberdade (10–30 anos) chega em
              Patrimônio na V2-31.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenClosingRitual}
          className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Coffee className="w-3.5 h-3.5 text-[var(--text-marigold)]" />
          <span>Ritual do Café</span>
        </button>
      </div>

      {/* Workbench Lado a Lado */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <WhatIfControlsPanel
          profileMode={profileMode}
          inputs={inputs}
          presets={presets}
          activeInstallments={activeInstallments}
          variableExpensesMonthCents={variableExpensesMonthCents}
          onChangeInputs={setInputs}
          onApplyPreset={handleApplyPreset}
          onReset={handleReset}
        />

        <WhatIfComparisonBoard
          comparison={comparison}
          profileMode={profileMode}
        />
      </div>

      <WhatIfSavedScenariosBar
        profileMode={profileMode}
        inputs={inputs}
        isEmptyScenario={comparison.isEmptyScenario}
        savedDrafts={savedDrafts}
        onSaveCurrentDraft={handleSaveCurrentDraft}
        onLoadDraft={(draft) => setInputs({ ...draft.inputs })}
        onDeleteDraft={handleDeleteDraft}
        onBridgeShield={() => setIsShieldModalOpen(true)}
        onBridgeShifts={() => openSubModule('operations', 'shifts')}
        onBridgeExtraIncome={() => openOmni('income')}
        onBridgeBudgets={() => openSubModule('operations', 'budgets_rollover')}
      />

      {isShieldModalOpen && shieldPot && (
        <PotMovementModal
          isOpen={isShieldModalOpen}
          onClose={() => setIsShieldModalOpen(false)}
          pots={state.pots}
          accounts={state.accounts}
          experienceTier={state.household.experienceTier}
          referenceDate={referenceDate}
          initialPotId={shieldPot.id}
          initialType="contribution"
          initialAmountCents={inputs.extraShieldDepositCents || undefined}
          isShieldFloorBreached={
            baselineSnapshot.wealth.shieldStatus.isShieldFloorBreached
          }
          onRecordMovement={(movement) => {
            recordPotMovement(movement);
            setIsShieldModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
