import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Info, X } from 'lucide-react';
import { useFirePortfolio } from '../../../context/FirePortfolioContext';
import {
  FIRE_PILLAR_COLOR_META,
  formatBpsLabel,
} from '../../../domain/firePortfolioDefaults';
import { buildSimpleContributionPreview } from '../../../domain/firePortfolioViewHelpers';
import type { Cents, FireAssetOwnerScope } from '../../../types/fire';
import { formatBRL, parseBRLInput } from '../../../utils/currency';
import { useDopamineStage } from '../../dopamine/DopamineStageProvider';

export interface RecordContributionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  partnerALabel: string;
  partnerBLabel: string;
  isSolo: boolean;
  defaultOwnerScope?: FireAssetOwnerScope;
}

export const RecordContributionDrawer: React.FC<RecordContributionDrawerProps> = ({
  isOpen,
  onClose,
  partnerALabel,
  partnerBLabel,
  isSolo,
  defaultOwnerScope = 'joint',
}) => {
  const { fireState, isFireEnabled, enableFirePortfolio, recordStandardContribution } =
    useFirePortfolio();
  const { previewVisualStage } = useDopamineStage();

  const [rawAmount, setRawAmount] = useState('');
  const [ownerScope, setOwnerScope] = useState<FireAssetOwnerScope>(defaultOwnerScope);
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [showSharePrices, setShowSharePrices] = useState(false);
  const [rawUnitPrices, setRawUnitPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setOwnerScope(defaultOwnerScope);
    setDateStr(new Date().toISOString().slice(0, 10));
    setError(null);
    const initialPrices: Record<string, string> = {};
    for (const pillar of fireState.pillars) {
      if (pillar.lastUnitPriceCents && pillar.lastUnitPriceCents > 0) {
        initialPrices[pillar.id] = (pillar.lastUnitPriceCents / 100)
          .toFixed(2)
          .replace('.', ',');
      }
    }
    setRawUnitPrices(initialPrices);
  }, [defaultOwnerScope, fireState.pillars, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const parsedAmountCents = useMemo<Cents>(() => {
    const val = parseBRLInput(rawAmount);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [rawAmount]);

  const unitPricesByPillarId = useMemo<Record<string, Cents | undefined>>(() => {
    const map: Record<string, Cents | undefined> = {};
    for (const pillar of fireState.pillars) {
      const raw = rawUnitPrices[pillar.id];
      if (!raw || !raw.trim()) continue;
      const cents = parseBRLInput(raw);
      if (Number.isFinite(cents) && cents > 0) {
        map[pillar.id] = cents;
      }
    }
    return map;
  }, [fireState.pillars, rawUnitPrices]);

  const previewPlan = useMemo(
    () =>
      buildSimpleContributionPreview(fireState, {
        totalAmountCents: parsedAmountCents,
        unitPricesByPillarId: showSharePrices ? unitPricesByPillarId : undefined,
        ownerScope,
      }),
    [fireState, ownerScope, parsedAmountCents, showSharePrices, unitPricesByPillarId],
  );

  if (!isOpen) return null;

  const ownerOptions: Array<{ id: FireAssetOwnerScope; label: string }> = isSolo
    ? [
        { id: 'joint', label: 'Carteira' },
        { id: 'partnerA', label: partnerALabel },
      ]
    : [
        { id: 'joint', label: 'Casal' },
        { id: 'partnerA', label: partnerALabel },
        { id: 'partnerB', label: partnerBLabel },
      ];

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedAmountCents <= 0) {
      setError('Digite um valor de aporte maior que R$ 0,00.');
      return;
    }

    if (!isFireEnabled) {
      enableFirePortfolio();
    }

    const occurredAtIso = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? `${dateStr}T12:00:00.000Z`
      : new Date().toISOString();

    const result = recordStandardContribution({
      totalAmountCents: parsedAmountCents,
      occurredAtIso,
      ownerScope,
      unitPricesByPillarId: showSharePrices ? unitPricesByPillarId : undefined,
      note: note.trim() || undefined,
    });

    if (!result.ok) {
      setError(result.error);
      return;
    }

    previewVisualStage({
      title: 'Aporte registrado',
      subtitle: `${formatBRL(result.record.totalAmountCents)} adicionado à carteira de longo prazo`,
      tier: 1,
      mascotMood: 'mint_spark',
      soundKey: 'coin_settle',
    });

    setRawAmount('');
    setNote('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-contribution-drawer-title"
      data-testid="fire-contribution-drawer"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="fire-contribution-drawer-title"
              className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
            >
              Registrar Aporte
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Este registro acompanha sua carteira de ETFs e não altera o Livre Hoje nem suas contas do mês.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de aporte"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4">
          {/* Valor */}
          <div className="space-y-1.5">
            <label
              htmlFor="fire-contrib-amount"
              className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Valor do aporte (R$)
            </label>
            <input
              id="fire-contrib-amount"
              data-testid="fire-contrib-amount-input"
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 1.000,00"
              value={rawAmount}
              onChange={(e) => {
                setRawAmount(e.target.value);
                if (error) setError(null);
              }}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-lg font-extrabold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          {/* Titularidade + Data */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Titularidade
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ownerOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={ownerScope === opt.id}
                    data-testid={`fire-contrib-owner-${opt.id}`}
                    onClick={() => setOwnerScope(opt.id)}
                    className={`min-h-[40px] px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      ownerScope === opt.id
                        ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="fire-contrib-date"
                className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                Data
              </label>
              <input
                id="fire-contrib-date"
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
              />
            </div>
          </div>

          {/* Nota opcional */}
          <div className="space-y-1.5">
            <label
              htmlFor="fire-contrib-note"
              className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Nota opcional
            </label>
            <input
              id="fire-contrib-note"
              type="text"
              maxLength={120}
              placeholder="Ex.: Aporte mensal de dezembro"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
          </div>

          {/* Toggle opcional: Preço da cota */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-3.5 space-y-3">
            <button
              type="button"
              onClick={() => setShowSharePrices((prev) => !prev)}
              data-testid="fire-toggle-share-prices-btn"
              className="w-full flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer min-h-[32px]"
            >
              <span>Calcular cotas inteiras e troco (opcional)</span>
              {showSharePrices ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showSharePrices && (
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
                {fireState.pillars
                  .filter((p) => p.isActive)
                  .map((pillar) => (
                    <label key={pillar.id} className="space-y-1 block">
                      <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                        {pillar.ticker} (R$/cota)
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        data-testid={`fire-unit-price-${pillar.ticker.toLowerCase()}`}
                        placeholder="Ex.: 149,30"
                        value={rawUnitPrices[pillar.id] ?? ''}
                        onChange={(e) =>
                          setRawUnitPrices((prev) => ({
                            ...prev,
                            [pillar.id]: e.target.value,
                          }))
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                      />
                    </label>
                  ))}
              </div>
            )}
          </div>

          {/* Preview instantâneo Hamilton 45/25/15/15 */}
          <div className="rounded-2xl border border-[var(--border-subtle)] p-4 space-y-2.5 bg-[var(--bg-surface-elevated)]/40">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Sugestão proporcional ao alvo</span>
              <span className="tabular-nums">
                {previewPlan.totalExecutedCents > 0
                  ? `Executado ${formatBRL(previewPlan.totalExecutedCents)}`
                  : '45/25/15/15'}
              </span>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {previewPlan.lines.map((line) => {
                const pillar = fireState.pillars.find((p) => p.id === line.pillarId);
                const color =
                  FIRE_PILLAR_COLOR_META[pillar?.colorToken ?? 'cobalt'];
                return (
                  <div
                    key={line.pillarId}
                    data-testid={`fire-preview-line-${line.ticker.toLowerCase()}`}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${color.barClass}`}
                      />
                      <span className="font-bold text-[var(--text-primary)]">
                        {line.ticker}
                      </span>
                      <span className="text-[var(--text-secondary)] tabular-nums">
                        {formatBpsLabel(line.targetWeightBps)}
                      </span>
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <p className="font-bold text-[var(--text-primary)]">
                        {formatBRL(line.executedAmountCents)}
                      </p>
                      {line.shares !== undefined && line.unitPriceCents !== undefined && (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {line.shares} cota{line.shares === 1 ? '' : 's'} · troco{' '}
                          {formatBRL(line.residualCents)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {previewPlan.totalResidualCents > 0 && (
              <p
                data-testid="fire-preview-residual"
                className="text-xs font-semibold text-[var(--text-secondary)] pt-1 tabular-nums"
              >
                Troco que fica na corretora:{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatBRL(previewPlan.totalResidualCents)}
                </strong>
              </p>
            )}
          </div>

          <p className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Aporte inteligente para reduzir desvios sem vender nada (Zero-IR) chega na etapa V2-30.
            </span>
          </p>

          {error && (
            <p
              role="alert"
              className="text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] bg-[#F15B4C]/12 border border-[#F15B4C]/30 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="fire-confirm-contribution-btn"
              className="min-h-[44px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirmar aporte</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
