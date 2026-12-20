import React from 'react';
import { Lock } from 'lucide-react';
import { useFireWhatIfSandbox } from '../../../hooks/useFireWhatIfSandbox';
import { FireWhatIfComparisonBoard } from './FireWhatIfComparisonBoard';
import { FireWhatIfControls } from './FireWhatIfControls';
import { FireWhatIfSavedBar } from './FireWhatIfSavedBar';

export const FireWhatIfView: React.FC = () => {
  const {
    draft,
    setDraft,
    comparison,
    savedScenarios,
    resetDraftFromRealState,
    saveDraftAsScenario,
    loadScenario,
    deleteScenario,
    applyOnlyGoalsToFreedom,
  } = useFireWhatIfSandbox();

  return (
    <div data-testid="fire-whatif-view" className="space-y-4">
      {/* Banner discreto da parede de vidro Lei #26 */}
      <div
        data-testid="fire-whatif-law26-banner"
        className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 flex items-start gap-2.5 text-xs"
      >
        <Lock className="w-4 h-4 text-[#047857] dark:text-[#34D399] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold text-[var(--text-primary)]">
            Laboratório isolado de longo prazo — nada altera sua carteira real ou extrato.
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Cada hipótese roda em área separada (<code>__fire_whatif_</code>) com histórico independente.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <FireWhatIfControls
          draft={draft}
          onChange={setDraft}
          onReset={resetDraftFromRealState}
        />

        <FireWhatIfComparisonBoard
          comparison={comparison}
          modeView={draft.modeView}
          horizonYears={draft.horizonYears}
        />
      </div>

      <FireWhatIfSavedBar
        savedScenarios={savedScenarios}
        onSaveCurrent={(name) => saveDraftAsScenario(name)}
        onLoadScenario={loadScenario}
        onDeleteScenario={deleteScenario}
        onApplyOnlyGoals={applyOnlyGoalsToFreedom}
      />
    </div>
  );
};
