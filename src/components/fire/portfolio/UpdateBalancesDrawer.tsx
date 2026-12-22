import React, { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useFirePortfolio } from '../../../context/FirePortfolioContext';
import { FIRE_PILLAR_COLOR_META } from '../../../domain/firePortfolioDefaults';
import { parseBRLInput } from '../../../utils/currency';
import { useDopamineStage } from '../../dopamine/DopamineStageProvider';

export interface UpdateBalancesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface RowDraft {
  balance: string;
  costBasis: string;
  unitPrice: string;
}

function centsToInput(cents: number | undefined): string {
  if (!cents || cents <= 0) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

export const UpdateBalancesDrawer: React.FC<UpdateBalancesDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const { fireState, isFireEnabled, enableFirePortfolio, updatePillarBalancesBatch } =
    useFirePortfolio();
  const { previewVisualStage } = useDopamineStage();

  const currentYear = new Date().getUTCFullYear();
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [recordSnapshot, setRecordSnapshot] = useState(false);
  const [markCheckInDone, setMarkCheckInDone] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const next: Record<string, RowDraft> = {};
    for (const pillar of fireState.pillars) {
      next[pillar.id] = {
        balance: centsToInput(pillar.currentBalanceCents),
        costBasis: centsToInput(pillar.costBasisCents),
        unitPrice: centsToInput(pillar.lastUnitPriceCents),
      };
    }
    setDrafts(next);
    setRecordSnapshot(false);
    setMarkCheckInDone(true);
    setError(null);
  }, [fireState.pillars, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activePillars = fireState.pillars.filter((p) => p.isActive);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const updates = activePillars.map((pillar) => {
      const row = drafts[pillar.id] ?? { balance: '', costBasis: '', unitPrice: '' };
      const balCents = row.balance.trim() ? parseBRLInput(row.balance) : 0;
      const costCents = row.costBasis.trim() ? parseBRLInput(row.costBasis) : 0;
      const priceCents = row.unitPrice.trim() ? parseBRLInput(row.unitPrice) : 0;
      return {
        pillarId: pillar.id,
        currentBalanceCents: Number.isFinite(balCents) && balCents >= 0 ? Math.round(balCents) : 0,
        costBasisCents: Number.isFinite(costCents) && costCents >= 0 ? Math.round(costCents) : 0,
        lastUnitPriceCents: priceCents > 0 ? Math.round(priceCents) : undefined,
      };
    });

    if (!isFireEnabled) {
      enableFirePortfolio();
    }

    const res = updatePillarBalancesBatch({
      updates,
      occurredAtIso: new Date().toISOString(),
      recordAnnualSnapshot: recordSnapshot,
      snapshotYear: currentYear,
      markCheckInDone,
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    previewVisualStage({
      title: 'Saldos atualizados',
      subtitle: recordSnapshot
        ? `Check-in concluído e foto anual de ${currentYear} guardada.`
        : 'Carteira sincronizada com o valor da sua corretora.',
      tier: 1,
      mascotMood: 'violet_zen',
      soundKey: 'soft_tap',
    });

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-update-balances-title"
      data-testid="fire-update-balances-drawer"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="fire-update-balances-title"
              className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
            >
              Atualizar Saldos
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Copie o valor atual da sua corretora em menos de 1 minuto. Atualiza
              automaticamente o saldo oficial de Liberdade sem alterar seu caixa
              do mês.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar atualização de saldos"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-3">
            {activePillars.map((pillar) => {
              const color = FIRE_PILLAR_COLOR_META[pillar.colorToken];
              const row = drafts[pillar.id] ?? { balance: '', costBasis: '', unitPrice: '' };
              return (
                <div
                  key={pillar.id}
                  className={`rounded-2xl border ${color.borderClass} bg-[var(--bg-surface-elevated)]/40 p-3.5 space-y-2.5`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${color.barClass}`} />
                    <span className="text-sm font-extrabold text-[var(--text-primary)]">
                      {pillar.ticker}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {pillar.displayName}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Saldo atual (R$)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        data-testid={`fire-balance-input-${pillar.ticker.toLowerCase()}`}
                        placeholder="0,00"
                        value={row.balance}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pillar.id]: { ...row, balance: e.target.value },
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Custo médio (opcional)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        data-testid={`fire-cost-input-${pillar.ticker.toLowerCase()}`}
                        placeholder="0,00"
                        value={row.costBasis}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pillar.id]: { ...row, costBasis: e.target.value },
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Última cota (opcional)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={row.unitPrice}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pillar.id]: { ...row, unitPrice: e.target.value },
                          }))
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-1 border-t border-[var(--border-subtle)]">
            <label className="flex items-center gap-3 text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={recordSnapshot}
                onChange={(e) => setRecordSnapshot(e.target.checked)}
                data-testid="fire-snapshot-checkbox"
                className="w-4 h-4 accent-[#10B981]"
              />
              <span>Guardar foto anual ({currentYear})</span>
            </label>

            <label className="flex items-center gap-3 text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={markCheckInDone}
                onChange={(e) => setMarkCheckInDone(e.target.checked)}
                data-testid="fire-checkin-done-checkbox"
                className="w-4 h-4 accent-[#10B981]"
              />
              <span>Marcar check-in como feito (próximo daqui a {fireState.settings.checkInCadenceMonths ?? 12} meses)</span>
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] bg-[#F15B4C]/12 border border-[#F15B4C]/30 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="fire-save-balances-btn"
              className="min-h-[44px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Salvar saldos</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
