import { useCallback, useMemo, useState } from 'react';
import { useFirePortfolio } from '../context/FirePortfolioContext';
import {
  compareBaseVsWhatIf,
  createDefaultWhatIfScenario,
  ensureWhatIfScenarioId,
  loadFireWhatIfScenarios,
  removeFireWhatIfScenario,
  saveFireWhatIfScenarios,
  upsertFireWhatIfScenario,
  type FireWhatIfComparisonResult,
  type FireWhatIfScenario,
} from '../domain/fireWhatIfSandboxHelpers';

export interface UseFireWhatIfSandboxResult {
  draft: FireWhatIfScenario;
  setDraft: React.Dispatch<React.SetStateAction<FireWhatIfScenario>>;
  comparison: FireWhatIfComparisonResult;
  savedScenarios: FireWhatIfScenario[];
  resetDraftFromRealState: () => void;
  saveDraftAsScenario: (name: string) => FireWhatIfScenario[];
  loadScenario: (id: string) => void;
  deleteScenario: (id: string) => void;
  applyOnlyGoalsToFreedom: () => { ok: true } | { ok: false; error: string };
}

/**
 * Hook isolado do Laboratório "E se? FIRE" (`__fire_whatif_`).
 * - Lê `FirePortfolioContext` apenas em modo leitura para base de comparação.
 * - Salva cenários exclusivamente em `junto_fire_whatif_v1` (nunca altera saldos/carteira/FinanceContext).
 * - Só atualiza metas de Liberdade quando explicitamente confirmado via `applyOnlyGoalsToFreedom`.
 */
export function useFireWhatIfSandbox(): UseFireWhatIfSandboxResult {
  const { fireState, isFireEnabled, enableFirePortfolio, saveHorizonGoals, setSwrBps, setModeView } =
    useFirePortfolio();

  const [draft, setDraft] = useState<FireWhatIfScenario>(() =>
    createDefaultWhatIfScenario(fireState, new Date().toISOString()),
  );
  const [savedScenarios, setSavedScenarios] = useState<FireWhatIfScenario[]>(() =>
    loadFireWhatIfScenarios(),
  );

  const comparison = useMemo(
    () => compareBaseVsWhatIf(fireState, draft),
    [fireState, draft],
  );

  const resetDraftFromRealState = useCallback(() => {
    setDraft(createDefaultWhatIfScenario(fireState, new Date().toISOString()));
  }, [fireState]);

  const saveDraftAsScenario = useCallback(
    (rawName: string): FireWhatIfScenario[] => {
      const nowIso = new Date().toISOString();
      const trimmed = rawName.trim() || `Cenário ${savedScenarios.length + 1}`;
      const stamped: FireWhatIfScenario = {
        ...draft,
        id: ensureWhatIfScenarioId(`saved_${Date.now().toString(36)}`),
        name: trimmed.slice(0, 48),
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      const next = upsertFireWhatIfScenario(savedScenarios, stamped);
      setSavedScenarios(next);
      saveFireWhatIfScenarios(next);
      return next;
    },
    [draft, savedScenarios],
  );

  const loadScenario = useCallback(
    (id: string) => {
      const target = savedScenarios.find((s) => s.id === id);
      if (!target) return;
      setDraft({ ...target, updatedAtIso: new Date().toISOString() });
    },
    [savedScenarios],
  );

  const deleteScenario = useCallback(
    (id: string) => {
      const next = removeFireWhatIfScenario(savedScenarios, id);
      setSavedScenarios(next);
      saveFireWhatIfScenarios(next);
    },
    [savedScenarios],
  );

  const applyOnlyGoalsToFreedom = useCallback(():
    | { ok: true }
    | { ok: false; error: string } => {
    if (!Number.isInteger(draft.monthlyTargetSpendCents) || draft.monthlyTargetSpendCents < 0) {
      return { ok: false, error: 'Gasto mensal inválido para aplicar nas metas.' };
    }
    if (!isFireEnabled) {
      enableFirePortfolio();
    }
    setSwrBps(draft.swrBps);
    setModeView(draft.modeView);
    saveHorizonGoals({
      monthlyTargetSpendCents: Math.max(
        0,
        draft.monthlyTargetSpendCents + draft.extraMonthlyBufferCents,
      ),
      monthlyPlannedContributionCents: draft.baseMonthlyContributionCents,
      realReturnBps: draft.realReturnBps,
      inflationBps: draft.inflationBps,
      coastYearsToRetirement: draft.coastYearsToRetirement,
      extraBufferCents: 0,
    });
    return { ok: true };
  }, [
    draft,
    enableFirePortfolio,
    isFireEnabled,
    saveHorizonGoals,
    setModeView,
    setSwrBps,
  ]);

  return {
    draft,
    setDraft,
    comparison,
    savedScenarios,
    resetDraftFromRealState,
    saveDraftAsScenario,
    loadScenario,
    deleteScenario,
    applyOnlyGoalsToFreedom,
  };
}
