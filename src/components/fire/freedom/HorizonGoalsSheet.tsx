import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { validateHorizonGoalsInput } from '../../../domain/fireFreedomViewHelpers';
import type { FireHorizonSettings } from '../../../types/fire';
import { parseBRLInput } from '../../../utils/currency';

export interface HorizonGoalsSheetProps {
  isOpen: boolean;
  settings: FireHorizonSettings;
  onClose: () => void;
  onSave: (patch: Partial<FireHorizonSettings>) => void;
}

function centsToInput(cents: number | undefined): string {
  if (!cents || cents <= 0) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

function bpsToPctInput(bps: number): string {
  return (bps / 100).toFixed(1).replace('.', ',');
}

function parsePctToBps(raw: string): number {
  const clean = raw.trim().replace('%', '').replace(',', '.');
  if (!clean) return 0;
  const num = Number(clean);
  if (!Number.isFinite(num)) return -1;
  return Math.round(num * 100);
}

export const HorizonGoalsSheet: React.FC<HorizonGoalsSheetProps> = ({
  isOpen,
  settings,
  onClose,
  onSave,
}) => {
  const [essentialRaw, setEssentialRaw] = useState('');
  const [targetRaw, setTargetRaw] = useState('');
  const [comfortRaw, setComfortRaw] = useState('');
  const [contribRaw, setContribRaw] = useState('');
  const [realReturnRaw, setRealReturnRaw] = useState('');
  const [inflationRaw, setInflationRaw] = useState('');
  const [coastYearsRaw, setCoastYearsRaw] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEssentialRaw(centsToInput(settings.essentialMonthlySpendCents));
    setTargetRaw(centsToInput(settings.monthlyTargetSpendCents));
    setComfortRaw(centsToInput(settings.comfortMonthlySpendCents));
    setContribRaw(centsToInput(settings.monthlyPlannedContributionCents));
    setRealReturnRaw(bpsToPctInput(settings.realReturnBps));
    setInflationRaw(bpsToPctInput(settings.inflationBps));
    setCoastYearsRaw(String(settings.coastYearsToRetirement ?? 20));
    setError(null);
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const ess = essentialRaw.trim() ? parseBRLInput(essentialRaw) : 0;
    const tgt = targetRaw.trim() ? parseBRLInput(targetRaw) : 0;
    const com = comfortRaw.trim() ? parseBRLInput(comfortRaw) : 0;
    const contrib = contribRaw.trim() ? parseBRLInput(contribRaw) : 0;
    const realReturnBps = parsePctToBps(realReturnRaw);
    const inflationBps = parsePctToBps(inflationRaw);
    const coastYears = Number.parseInt(coastYearsRaw, 10);

    const result = validateHorizonGoalsInput({
      essentialMonthlySpendCents: essentialRaw.trim() ? Math.round(ess) : undefined,
      monthlyTargetSpendCents: Math.round(tgt),
      comfortMonthlySpendCents: comfortRaw.trim() ? Math.round(com) : undefined,
      monthlyPlannedContributionCents: Math.round(contrib),
      realReturnBps,
      inflationBps,
      coastYearsToRetirement: Number.isFinite(coastYears) ? coastYears : 0,
    });

    if (!result.ok) {
      setError(result.error);
      return;
    }

    onSave(result.patch);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fire-goals-sheet-title"
      data-testid="fire-goals-sheet"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="fire-goals-sheet-title"
              className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]"
            >
              Ajustar metas e horizonte
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Defina os valores em poder de compra de hoje. Tudo pode ser mudado quando quiser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor de metas"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Essencial /mês
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-goal-essential-input"
                placeholder="Ex.: 6.000,00"
                value={essentialRaw}
                onChange={(e) => setEssentialRaw(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-semibold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Alvo /mês
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-goal-target-input"
                placeholder="Ex.: 8.000,00"
                value={targetRaw}
                onChange={(e) => setTargetRaw(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Conforto /mês
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-goal-comfort-input"
                placeholder="Ex.: 10.500,00"
                value={comfortRaw}
                onChange={(e) => setComfortRaw(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-semibold tabular-nums text-[var(--text-primary)]"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Aporte mensal planejado (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              data-testid="fire-goal-contrib-input"
              placeholder="Ex.: 2.500,00"
              value={contribRaw}
              onChange={(e) => setContribRaw(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Retorno real %
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-goal-real-return-input"
                placeholder="5,0"
                value={realReturnRaw}
                onChange={(e) => setRealReturnRaw(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Inflação %
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-goal-inflation-input"
                placeholder="4,5"
                value={inflationRaw}
                onChange={(e) => setInflationRaw(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Horizonte (anos)
              </span>
              <input
                type="number"
                min={1}
                max={60}
                data-testid="fire-goal-coast-years-input"
                value={coastYearsRaw}
                onChange={(e) => setCoastYearsRaw(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm tabular-nums text-[var(--text-primary)]"
              />
            </label>
          </div>

          <p className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Para simular o mês atual, use Casal → Simulador "E Se?". Projeções educativas não garantem retorno futuro (CVM).
            </span>
          </p>

          {error && (
            <p
              role="alert"
              data-testid="fire-goals-error"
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
              data-testid="fire-save-goals-btn"
              className="min-h-[44px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Salvar metas</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
