import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, Split } from 'lucide-react';
import { calculateWindfallAllocation } from '../../domain/shieldEngine';
import { WINDFALL_PRESETS } from '../../domain/wealthCoupleHelpers';
import type { Cents, ProfileMode, ShieldStatusResult } from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface WindfallRouterCardProps {
  shieldStatus: ShieldStatusResult;
  profileMode?: ProfileMode;
  onExecuteWindfallSplit: (
    totalWindfallCents: Cents,
    weights: [number, number, number],
  ) => void;
  onGoToFirePortfolio?: () => void;
}

export const WindfallRouterCard: React.FC<WindfallRouterCardProps> = ({
  shieldStatus,
  profileMode = 'couple_standard',
  onExecuteWindfallSplit,
  onGoToFirePortfolio,
}) => {
  const [rawAmount, setRawAmount] = useState('5.000,00');
  const [lastSentToFireCents, setLastSentToFireCents] = useState<Cents>(0);
  const [selectedPresetId, setSelectedPresetId] = useState<
    'shield_focus' | 'balanced' | 'acceleration'
  >(() => (shieldStatus.isShieldFloorBreached ? 'shield_focus' : 'balanced'));

  useEffect(() => {
    if (shieldStatus.isShieldFloorBreached) {
      setSelectedPresetId('shield_focus');
    }
  }, [shieldStatus.isShieldFloorBreached]);

  const activePreset =
    WINDFALL_PRESETS.find((p) => p.id === selectedPresetId) ??
    WINDFALL_PRESETS[0];

  const amountCents = parseBRLInput(rawAmount);

  const preview = useMemo(
    () =>
      calculateWindfallAllocation({
        windfallAmountCents: amountCents,
        shieldStatus,
        weights: activePreset.weights,
      }),
    [amountCents, shieldStatus, activePreset.weights],
  );

  const handleDistribute = (e: React.FormEvent) => {
    e.preventDefault();
    if (amountCents <= 0) return;
    onExecuteWindfallSplit(amountCents, activePreset.weights);
    setLastSentToFireCents(preview.coupleFreeAllocationCents);
  };

  const subtitleText =
    profileMode === 'medical_shift'
      ? 'Distribua 13º salário, restituição de IR, bônus ou plantão extra nos 3 Potes sem perder 1 centavo'
      : 'Distribua 13º salário, restituição de IR, bônus ou sobra do mês nos 3 Potes sem perder 1 centavo';

  return (
    <BentoCard
      title="Renda Extra · Divisão entre os 3 Potes"
      subtitle={subtitleText}
    >
      <form onSubmit={handleDistribute} className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <label className="lg:col-span-4 space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Valor Extraordinário a Roteirizar (R$)
            </span>
            <input
              id="windfall-amount-input"
              type="text"
              inputMode="decimal"
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              placeholder="Ex.: 5.000,00"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-base font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-2">
            {WINDFALL_PRESETS.map((preset) => {
              const isSelected = preset.id === activePreset.id;
              const isRecommended =
                shieldStatus.isShieldFloorBreached &&
                preset.id === 'shield_focus';
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedPresetId(preset.id)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--pop-lime)]/15 border-[var(--pop-lime)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold">{preset.label}</span>
                    {isRecommended && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--pop-coral)]/15 text-[var(--pop-coral)] text-[10px] font-bold">
                        Prioritário
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold tabular-nums text-[var(--text-secondary)] mt-0.5">
                    {preset.shortLabel}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Prévia exata ao centavo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bento-subcard p-3.5 space-y-0.5">
            <span className="text-xs text-[var(--text-secondary)]">
              Pote 1 · Escudo ({activePreset.weights[0]}%)
            </span>
            <p className="text-lg font-bold tabular-nums text-[var(--pop-cobalt)]">
              {formatBRL(preview.shieldAllocationCents)}
            </p>
          </div>

          <div className="bento-subcard p-3.5 space-y-0.5">
            <span className="text-xs text-[var(--text-secondary)]">
              Pote 2 · Sonhos ({activePreset.weights[1]}%)
            </span>
            <p className="text-lg font-bold tabular-nums text-[var(--pop-violet)]">
              {formatBRL(preview.dreamsAllocationCents)}
            </p>
          </div>

          <div className="bento-subcard p-3.5 space-y-0.5">
            <span className="text-xs text-[var(--text-secondary)]">
              Pote 3 · Liberdade ({activePreset.weights[2]}%)
            </span>
            <p className="text-lg font-bold tabular-nums text-[var(--text-emerald)]">
              {formatBRL(preview.coupleFreeAllocationCents)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Vai para Aporte a distribuir na Carteira FIRE
            </p>
          </div>
        </div>

        {lastSentToFireCents > 0 && (
          <div
            data-testid="windfall-fire-queued-banner"
            className="bento-subcard p-3.5 border-[#10B981]/35 bg-[#10B981]/[0.05] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
              <CheckCircle2 className="w-4 h-4 text-[#047857] dark:text-[#34D399] shrink-0" />
              <span>
                <strong className="tabular-nums">
                  {formatBRL(lastSentToFireCents)}
                </strong>{' '}
                enviado para Aporte a distribuir, sem debitar sua conta em dobro.
              </span>
            </div>
            {onGoToFirePortfolio && (
              <button
                type="button"
                onClick={onGoToFirePortfolio}
                data-testid="windfall-goto-fire-btn"
                className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
              >
                <span>Ir para Carteira FIRE</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--pop-pink)] shrink-0" />
            <span>{activePreset.description}</span>
          </p>

          <button
            type="submit"
            disabled={amountCents <= 0}
            className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Split className="w-4 h-4" />
            <span>Distribuir Agora</span>
          </button>
        </div>
      </form>
    </BentoCard>
  );
};
