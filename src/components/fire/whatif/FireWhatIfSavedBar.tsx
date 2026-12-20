import React, { useState } from 'react';
import { BookmarkPlus, CheckCircle2, Info, Trash2 } from 'lucide-react';
import {
  MAX_SAVED_FIRE_WHATIF_SCENARIOS,
  type FireWhatIfScenario,
} from '../../../domain/fireWhatIfSandboxHelpers';
import { formatCompactBRL } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface FireWhatIfSavedBarProps {
  savedScenarios: FireWhatIfScenario[];
  onSaveCurrent: (name: string) => void;
  onLoadScenario: (id: string) => void;
  onDeleteScenario: (id: string) => void;
  onApplyOnlyGoals: () => { ok: true } | { ok: false; error: string };
}

export const FireWhatIfSavedBar: React.FC<FireWhatIfSavedBarProps> = ({
  savedScenarios,
  onSaveCurrent,
  onLoadScenario,
  onDeleteScenario,
  onApplyOnlyGoals,
}) => {
  const [name, setName] = useState('');
  const [confirmApply, setConfirmApply] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const label = name.trim() || `Cenário ${savedScenarios.length + 1}`;
    onSaveCurrent(label);
    setName('');
    setStatusMsg(`Cenário "${label}" salvo só neste laboratório.`);
  };

  const handleConfirmApply = () => {
    if (!confirmApply) {
      setConfirmApply(true);
      return;
    }
    const res = onApplyOnlyGoals();
    setConfirmApply(false);
    setStatusMsg(
      res.ok
        ? 'Metas atualizadas em Liberdade (saldos reais continuaram intactos).'
        : res.error,
    );
  };

  return (
    <div className="space-y-4">
      {/* Ponte explícita em 2 cliques */}
      <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/8 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 max-w-lg text-xs">
          <p className="font-bold text-[var(--text-primary)]">
            Gostou dessas premissas? Leve apenas as metas para Liberdade.
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Atualiza só gasto alvo, aporte planejado, SWR, retorno e inflação — nunca mexe no saldo atual da carteira nem no Cockpit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleConfirmApply}
            data-testid="fire-whatif-apply-goals-btn"
            className={`min-h-[40px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              confirmApply
                ? 'bg-[#10B981] text-white'
                : 'bg-[var(--pop-lime)] text-[#141518]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {confirmApply
                ? 'Confirmar aplicação das metas'
                : 'Aplicar só as metas na Liberdade'}
            </span>
          </button>
          {confirmApply && (
            <button
              type="button"
              onClick={() => setConfirmApply(false)}
              className="min-h-[40px] px-3 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <p
          role="status"
          data-testid="fire-whatif-status-msg"
          className="text-xs font-semibold text-[#047857] dark:text-[#34D399] px-1"
        >
          {statusMsg}
        </p>
      )}

      {/* Cenários salvos isolados (junto_fire_whatif_v1) */}
      <BentoCard
        title="Cenários salvos no laboratório"
        subtitle={`Guarde até ${MAX_SAVED_FIRE_WHATIF_SCENARIOS} simulações (__fire_whatif_) — nunca entra no backup da carteira real`}
      >
        <div className="space-y-3">
          <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Sabático ano 8 + SWR 3,5%"
              aria-label="Nome do cenário FIRE salvo"
              data-testid="fire-whatif-scenario-name-input"
              className="flex-1 min-h-[40px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-primary)]"
            />
            <button
              type="submit"
              data-testid="fire-whatif-save-scenario-btn"
              className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Salvar cenário</span>
            </button>
          </form>

          {savedScenarios.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Nenhum cenário salvo ainda. Monte suas premissas acima para comparar depois.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {savedScenarios.map((sc) => (
                <div
                  key={sc.id}
                  data-testid={`fire-whatif-saved-item-${sc.id}`}
                  className="bento-subcard p-3 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onLoadScenario(sc.id);
                      setStatusMsg(`Cenário "${sc.name}" carregado na bancada.`);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                  >
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {sc.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {sc.horizonYears}a · Aporte {formatCompactBRL(sc.baseMonthlyContributionCents)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteScenario(sc.id)}
                    aria-label={`Excluir cenário ${sc.name}`}
                    className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[#B91C1C] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5 pt-1">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Simulação educativa em centavos inteiros. Não constitui recomendação de investimento (CVM).
            </span>
          </p>
        </div>
      </BentoCard>
    </div>
  );
};
