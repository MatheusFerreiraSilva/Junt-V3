import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { useFirePortfolio } from '../../../context/FirePortfolioContext';
import {
  getPresetTargetsById,
  getRemainingBpsTo100,
} from '../../../domain/fireExecutionViewHelpers';
import { FIRE_PILLAR_COLOR_META } from '../../../domain/firePortfolioDefaults';
import type { Bps } from '../../../types/fire';
import { useDopamineStage } from '../../dopamine/DopamineStageProvider';

export interface EditPillarsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

function bpsToPercentInput(bps: Bps): string {
  const pct = bps / 100;
  return Number.isInteger(pct)
    ? String(pct)
    : pct.toFixed(1).replace('.', ',');
}

function parsePercentInputToBps(raw: string): number {
  const cleaned = raw.trim().replace(/[^0-9.,]/g, '').replace(',', '.');
  if (!cleaned) return 0;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(10000, Math.round(num * 100));
}

export const EditPillarsDrawer: React.FC<EditPillarsDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const { fireState, updatePillarTargetsAndCadence } = useFirePortfolio();
  const { previewVisualStage } = useDopamineStage();

  const [rawWeights, setRawWeights] = useState<Record<string, string>>({});
  const [bandPctStr, setBandPctStr] = useState('5');
  const [cadenceMonths, setCadenceMonths] = useState(12);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const weights: Record<string, string> = {};
    for (const p of fireState.pillars) {
      if (p.isActive) {
        weights[p.id] = bpsToPercentInput(p.targetWeightBps);
      }
    }
    setRawWeights(weights);
    setBandPctStr(String(Math.round((fireState.settings.rebalanceBandBps || 500) / 100)));
    setCadenceMonths(fireState.settings.checkInCadenceMonths ?? 12);
    setError(null);
  }, [fireState.pillars, fireState.settings, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activePillars = useMemo(
    () => fireState.pillars.filter((p) => p.isActive),
    [fireState.pillars],
  );

  const targetsById = useMemo(() => {
    const out: Record<string, Bps> = {};
    for (const p of activePillars) {
      out[p.id] = parsePercentInputToBps(rawWeights[p.id] ?? '0');
    }
    return out;
  }, [activePillars, rawWeights]);

  const remainingBps = useMemo(
    () => getRemainingBpsTo100(targetsById),
    [targetsById],
  );
  const totalBps = 10000 - remainingBps;
  const isSumExact = remainingBps === 0;

  if (!isOpen) return null;

  const handleResetPreset = () => {
    const preset = getPresetTargetsById(fireState.pillars);
    const next: Record<string, string> = {};
    for (const p of activePillars) {
      next[p.id] = bpsToPercentInput(preset[p.id] ?? p.targetWeightBps);
    }
    setRawWeights(next);
    setBandPctStr('5');
    setError(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedBandPct = Number.parseInt(bandPctStr.replace(/[^0-9]/g, ''), 10);
    const driftBandBps = Number.isFinite(parsedBandPct) ? parsedBandPct * 100 : 500;

    const res = updatePillarTargetsAndCadence({
      targetsById,
      driftBandBps,
      checkInCadenceMonths: cadenceMonths,
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    previewVisualStage({
      title: 'Pesos atualizados',
      subtitle: 'Distribuição alvo e cadência salvas com soma exata de 100%',
      tier: 1,
      mascotMood: 'cloud_calm',
      soundKey: 'seal',
    });
    onClose();
  };

  const diffAbsPct = (Math.abs(remainingBps) / 100).toFixed(1).replace('.', ',');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-edit-pillars-title"
      data-testid="fire-edit-pillars-drawer"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="fire-edit-pillars-title"
              className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
            >
              Editar Pilares & Radar
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Os pesos dos 4 ETFs precisam somar exatamente 100,0% para manter o rateio consistente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor de pilares"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Soma ao vivo */}
          <div
            data-testid="fire-pillars-sum-banner"
            className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums ${
              isSumExact
                ? 'bg-[#10B981]/12 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]'
                : 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#92400E] dark:text-[#FCD34D]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {isSumExact ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>
                Soma: {(totalBps / 100).toFixed(1).replace('.', ',')}%{' '}
                {isSumExact
                  ? '✓'
                  : remainingBps > 0
                    ? `· Faltam ${diffAbsPct} p.p.`
                    : `· Sobram ${diffAbsPct} p.p.`}
              </span>
            </span>

            <button
              type="button"
              onClick={handleResetPreset}
              data-testid="fire-pillars-reset-45251515-btn"
              className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Voltar para 45 / 25 / 15 / 15</span>
            </button>
          </div>

          {/* 4 ETFs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activePillars.map((pillar) => {
              const color = FIRE_PILLAR_COLOR_META[pillar.colorToken];
              return (
                <label
                  key={pillar.id}
                  className="bento-subcard p-3.5 space-y-1.5 block"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                      <span className={`w-2.5 h-2.5 rounded-full ${color.barClass}`} />
                      <span>{pillar.ticker}</span>
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] truncate">
                      {pillar.displayName}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid={`fire-pillar-weight-input-${pillar.ticker.toLowerCase()}`}
                      value={rawWeights[pillar.id] ?? ''}
                      onChange={(e) => {
                        setRawWeights((prev) => ({
                          ...prev,
                          [pillar.id]: e.target.value,
                        }));
                        if (error) setError(null);
                      }}
                      className="w-full min-h-[42px] pl-3.5 pr-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-extrabold tabular-nums text-[var(--text-primary)]"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-secondary)]">
                      %
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Banda do Radar + Cadência Zen */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="bento-subcard p-3.5 space-y-1.5 block">
              <span className="text-xs font-bold text-[var(--text-primary)] block">
                Banda do radar (± p.p.)
              </span>
              <input
                type="number"
                min={1}
                max={20}
                step={1}
                data-testid="fire-radar-band-input"
                value={bandPctStr}
                onChange={(e) => setBandPctStr(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Padrão recomendado: ±5 p.p. (entre 1 e 20 p.p.)
              </span>
            </label>

            <div className="bento-subcard p-3.5 space-y-2">
              <span className="text-xs font-bold text-[var(--text-primary)] block">
                Cadência do check-in Zen (meses)
              </span>
              <div className="flex items-center gap-1.5">
                {[6, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={cadenceMonths === m}
                    onClick={() => setCadenceMonths(m)}
                    className={`min-h-[38px] px-3 rounded-full text-xs font-bold border cursor-pointer whitespace-nowrap ${
                      cadenceMonths === m
                        ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={24}
                  aria-label="Cadência personalizada em meses"
                  data-testid="fire-checkin-cadence-input"
                  value={cadenceMonths}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value || '12', 10);
                    if (Number.isFinite(n)) setCadenceMonths(Math.max(1, Math.min(24, n)));
                  }}
                  className="w-20 min-h-[38px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Intervalo tranquilo entre revisões (1 a 24 meses)
              </span>
            </div>
          </div>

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
              disabled={!isSumExact}
              data-testid="fire-save-pillars-btn"
              className="min-h-[44px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Salvar pilares</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
