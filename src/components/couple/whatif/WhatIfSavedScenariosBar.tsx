import React, { useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Shield,
  SlidersHorizontal,
  Stethoscope,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  MAX_SAVED_WHATIF_SCENARIOS,
  type SavedWhatIfScenario,
  type WhatIfWorkbenchInputs,
} from '../../../domain/whatIfWorkbenchHelpers';
import type { ProfileMode } from '../../../types/finance';
import { formatBRL } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface WhatIfSavedScenariosBarProps {
  profileMode: ProfileMode;
  inputs: WhatIfWorkbenchInputs;
  isEmptyScenario: boolean;
  savedDrafts: SavedWhatIfScenario[];
  onSaveCurrentDraft: (name: string) => void;
  onLoadDraft: (draft: SavedWhatIfScenario) => void;
  onDeleteDraft: (id: string) => void;
  onBridgeShield: () => void;
  onBridgeShifts: () => void;
  onBridgeExtraIncome: () => void;
  onBridgeBudgets: () => void;
}

export const WhatIfSavedScenariosBar: React.FC<WhatIfSavedScenariosBarProps> = ({
  profileMode,
  inputs,
  isEmptyScenario,
  savedDrafts,
  onSaveCurrentDraft,
  onLoadDraft,
  onDeleteDraft,
  onBridgeShield,
  onBridgeShifts,
  onBridgeExtraIncome,
  onBridgeBudgets,
}) => {
  const [draftName, setDraftName] = useState('');
  const isMedical = profileMode === 'medical_shift';

  const hasAnyBridge =
    inputs.extraShieldDepositCents > 0 ||
    (isMedical && inputs.extraShiftsCount > 0) ||
    inputs.genericExtraIncomeCents > 0 ||
    inputs.variableCutPercent > 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackName = `Plano ${savedDrafts.length + 1}`;
    onSaveCurrentDraft(draftName.trim() || fallbackName);
    setDraftName('');
  };

  return (
    <div className="space-y-4">
      {/* Pontes Conscientes (nunca gravação silenciosa) */}
      {hasAnyBridge && (
        <div
          data-testid="whatif-conscious-bridges"
          className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/8 p-4 space-y-2.5"
        >
          <p className="text-xs font-bold text-[var(--text-primary)]">
            Gostou desse cenário? Leve só o que quiser pra vida real:
          </p>
          <div className="flex flex-wrap gap-2">
            {inputs.extraShieldDepositCents > 0 && (
              <button
                type="button"
                onClick={onBridgeShield}
                data-testid="whatif-bridge-shield-btn"
                className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Mandar pro Escudo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {isMedical && inputs.extraShiftsCount > 0 && (
              <button
                type="button"
                onClick={onBridgeShifts}
                data-testid="whatif-bridge-shifts-btn"
                className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Stethoscope className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
                <span>Agendar plantão</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {inputs.genericExtraIncomeCents > 0 && (
              <button
                type="button"
                onClick={onBridgeExtraIncome}
                data-testid="whatif-bridge-income-btn"
                className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
                <span>Anotar entrada</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {inputs.variableCutPercent > 0 && (
              <button
                type="button"
                onClick={onBridgeBudgets}
                data-testid="whatif-bridge-budgets-btn"
                className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
                <span>Ajustar metas</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rascunhos salvos localmente (máx 3) */}
      <BentoCard
        title="Rascunhos salvos"
        subtitle={`Compare até ${MAX_SAVED_WHATIF_SCENARIOS} ideias lado a lado — salvo só neste aparelho`}
      >
        <div className="space-y-3">
          <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={32}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Ex.: Plano B dezembro"
              aria-label="Nome do rascunho de simulação"
              data-testid="whatif-draft-name-input"
              className="flex-1 min-h-[40px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={isEmptyScenario}
              data-testid="whatif-save-draft-btn"
              className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Salvar rascunho</span>
            </button>
          </form>

          {savedDrafts.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Nenhum rascunho salvo ainda. Monte uma hipótese acima para comparar
              depois sem alterar seu mês real.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {savedDrafts.map((draft) => (
                <div
                  key={draft.id}
                  data-testid={`whatif-saved-draft-${draft.id}`}
                  className="bento-subcard p-3 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onLoadDraft(draft)}
                    className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                  >
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {draft.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      Livre:{' '}
                      <strong
                        className={
                          draft.safeToSpendDeltaCents >= 0
                            ? 'text-[var(--text-emerald)]'
                            : 'text-[var(--text-marigold)]'
                        }
                      >
                        {formatBRL(draft.safeToSpendDeltaCents, { showSign: true })}
                      </strong>
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDraft(draft.id)}
                    aria-label={`Remover rascunho ${draft.name}`}
                    className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-coral)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </BentoCard>
    </div>
  );
};
