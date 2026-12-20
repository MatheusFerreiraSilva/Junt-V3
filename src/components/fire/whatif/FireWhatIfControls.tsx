import React from 'react';
import { CalendarRange, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import {
  CAREER_STEP_PRESETS,
  MAX_WHATIF_CAREER_STEPS,
  MAX_WHATIF_LUMP_SUMS,
  ensureWhatIfScenarioId,
  type FireWhatIfHorizonYears,
  type FireWhatIfScenario,
} from '../../../domain/fireWhatIfSandboxHelpers';
import { formatBRL, parseBRLInput } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface FireWhatIfControlsProps {
  draft: FireWhatIfScenario;
  onChange: React.Dispatch<React.SetStateAction<FireWhatIfScenario>>;
  onReset: () => void;
}

const HORIZON_OPTIONS: readonly FireWhatIfHorizonYears[] = [10, 15, 20, 25, 30];

function centsToInputStr(cents: number): string {
  return cents <= 0 ? '' : (cents / 100).toFixed(2).replace('.', ',');
}

function bpsToPctInput(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace('.', ',');
}

function parsePctToBps(raw: string, fallback: number): number {
  const clean = raw.trim().replace(/[^0-9.,]/g, '').replace(',', '.');
  if (!clean) return fallback;
  const num = Number.parseFloat(clean);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.max(0, Math.min(2000, Math.round(num * 100)));
}

export const FireWhatIfControls: React.FC<FireWhatIfControlsProps> = ({
  draft,
  onChange,
  onReset,
}) => {
  const updateCentsField = (
    key:
      | 'baseMonthlyContributionCents'
      | 'monthlyTargetSpendCents'
      | 'extraMonthlyBufferCents',
    raw: string,
  ) => {
    const cents = Math.max(0, Math.min(500_000_000, parseBRLInput(raw)));
    onChange((prev) => ({
      ...prev,
      [key]: cents,
      updatedAtIso: new Date().toISOString(),
    }));
  };

  const handleAddCareerStep = (label: string, fromYear: number, monthlyContributionCents: number) => {
    onChange((prev) => {
      if (prev.careerSteps.length >= MAX_WHATIF_CAREER_STEPS) return prev;
      const nextStep = {
        id: ensureWhatIfScenarioId(`step_${prev.careerSteps.length + 1}_${Date.now().toString(36)}`),
        label,
        fromYear: Math.max(1, Math.min(30, fromYear)),
        monthlyContributionCents: Math.max(0, monthlyContributionCents),
      };
      return {
        ...prev,
        careerSteps: [...prev.careerSteps, nextStep],
        updatedAtIso: new Date().toISOString(),
      };
    });
  };

  const handleAddLumpSum = () => {
    onChange((prev) => {
      if (prev.lumpSums.length >= MAX_WHATIF_LUMP_SUMS) return prev;
      const nextLump = {
        id: ensureWhatIfScenarioId(`lump_${prev.lumpSums.length + 1}_${Date.now().toString(36)}`),
        label: `Projeto ano ${5 + prev.lumpSums.length * 5}`,
        atYear: Math.min(prev.horizonYears, 5 + prev.lumpSums.length * 5),
        amountCents: 10_000_000, // R$ 100.000,00 padrão editável
      };
      return {
        ...prev,
        lumpSums: [...prev.lumpSums, nextLump],
        updatedAtIso: new Date().toISOString(),
      };
    });
  };

  return (
    <BentoCard
      title="Parâmetros do cenário"
      subtitle="Teste horizonte, aporte em degraus, folga extra e saques pontuais"
      rightAction={
        <button
          type="button"
          onClick={onReset}
          data-testid="fire-whatif-reset-btn"
          className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Resetar do real</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Horizonte + SWR + Visão Real/Nominal */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Horizonte de simulação</span>
            </span>
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
              {HORIZON_OPTIONS.map((yr) => {
                const active = draft.horizonYears === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    aria-pressed={active}
                    data-testid={`fire-whatif-horizon-${yr}`}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        horizonYears: yr,
                        updatedAtIso: new Date().toISOString(),
                      }))
                    }
                    className={`min-h-[32px] px-2.5 rounded-full text-xs font-bold tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                        : 'text-[var(--text-secondary)] border border-transparent'
                    }`}
                  >
                    {yr}a
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
              {([400, 350] as const).map((rate) => {
                const active = draft.swrBps === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    aria-pressed={active}
                    data-testid={`fire-whatif-swr-${rate}`}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        swrBps: rate,
                        updatedAtIso: new Date().toISOString(),
                      }))
                    }
                    className={`min-h-[32px] px-3 rounded-full text-xs font-bold tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                        : 'text-[var(--text-secondary)] border border-transparent'
                    }`}
                  >
                    SWR {(rate / 100).toFixed(1).replace('.', ',')}%
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
              {(['real', 'nominal'] as const).map((m) => {
                const active = draft.modeView === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={active}
                    data-testid={`fire-whatif-mode-${m}`}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        modeView: m,
                        updatedAtIso: new Date().toISOString(),
                      }))
                    }
                    className={`min-h-[32px] px-3 rounded-full text-xs font-bold cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                        : 'text-[var(--text-secondary)] border border-transparent'
                    }`}
                  >
                    {m === 'real' ? 'Real (hoje)' : 'Nominal'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Inputs principais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="bento-subcard p-3 space-y-1 block">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] block">
              Aporte mensal inicial (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              data-testid="fire-whatif-contrib-input"
              placeholder="Ex.: 4.000,00"
              value={centsToInputStr(draft.baseMonthlyContributionCents)}
              onChange={(e) =>
                updateCentsField('baseMonthlyContributionCents', e.target.value)
              }
              className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="bento-subcard p-3 space-y-1 block">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] block">
              Gasto mensal alvo na liberdade (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              data-testid="fire-whatif-spend-input"
              placeholder="Ex.: 12.000,00"
              value={centsToInputStr(draft.monthlyTargetSpendCents)}
              onChange={(e) =>
                updateCentsField('monthlyTargetSpendCents', e.target.value)
              }
              className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="bento-subcard p-3 space-y-1 block">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] block">
              Folga extra mensal (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              data-testid="fire-whatif-extra-buffer-input"
              placeholder="Ex.: 2.000,00"
              value={centsToInputStr(draft.extraMonthlyBufferCents)}
              onChange={(e) =>
                updateCentsField('extraMonthlyBufferCents', e.target.value)
              }
              className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <div className="bento-subcard p-3 grid grid-cols-2 gap-2">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-[var(--text-secondary)] block">
                Retorno real (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-whatif-return-input"
                value={bpsToPctInput(draft.realReturnBps)}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    realReturnBps: parsePctToBps(e.target.value, prev.realReturnBps),
                    updatedAtIso: new Date().toISOString(),
                  }))
                }
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-[var(--text-secondary)] block">
                Inflação (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-testid="fire-whatif-inflation-input"
                value={bpsToPctInput(draft.inflationBps)}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    inflationBps: parsePctToBps(e.target.value, prev.inflationBps),
                    updatedAtIso: new Date().toISOString(),
                  }))
                }
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>
          </div>
        </div>

        {/* Degraus de carreira (até 4) */}
        <div className="bento-subcard p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Degraus de aporte na carreira ({draft.careerSteps.length}/{MAX_WHATIF_CAREER_STEPS})
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Mude quanto você consegue aportar a partir de um ano futuro
              </p>
            </div>
            <button
              type="button"
              disabled={draft.careerSteps.length >= MAX_WHATIF_CAREER_STEPS}
              data-testid="fire-whatif-add-step-btn"
              onClick={() =>
                handleAddCareerStep(
                  `Degrau ${draft.careerSteps.length + 1}`,
                  Math.min(30, 3 + draft.careerSteps.length * 3),
                  Math.round(
                    Math.max(100_000, draft.baseMonthlyContributionCents) * 1.5,
                  ),
                )
              }
              className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo degrau</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CAREER_STEP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={draft.careerSteps.length >= MAX_WHATIF_CAREER_STEPS}
                data-testid={`fire-whatif-step-preset-${preset.id}`}
                onClick={() =>
                  handleAddCareerStep(
                    preset.label,
                    preset.fromYear,
                    Math.round(
                      (Math.max(100_000, draft.baseMonthlyContributionCents) *
                        preset.multiplierPct) /
                        100,
                    ),
                  )
                }
                className="min-h-[32px] px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <Sparkles className="w-3 h-3 text-[var(--pop-cobalt)] shrink-0" />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          {draft.careerSteps.map((step, idx) => (
            <div
              key={step.id}
              data-testid={`fire-whatif-step-row-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-2 border-t border-[var(--border-subtle)]"
            >
              <input
                type="text"
                maxLength={32}
                value={step.label}
                aria-label={`Nome do degrau ${idx + 1}`}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    careerSteps: prev.careerSteps.map((s) =>
                      s.id === step.id ? { ...s, label: e.target.value } : s,
                    ),
                  }))
                }
                className="sm:col-span-5 min-h-[36px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
              <label className="sm:col-span-3 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <span>Ano</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  data-testid={`fire-whatif-step-year-${idx}`}
                  value={step.fromYear}
                  onChange={(e) => {
                    const yr = Math.max(1, Math.min(30, Number(e.target.value) || 1));
                    onChange((prev) => ({
                      ...prev,
                      careerSteps: prev.careerSteps.map((s) =>
                        s.id === step.id ? { ...s, fromYear: yr } : s,
                      ),
                    }));
                  }}
                  className="w-16 min-h-[36px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                />
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Novo aporte mensal do degrau ${idx + 1}`}
                  data-testid={`fire-whatif-step-amount-${idx}`}
                  value={centsToInputStr(step.monthlyContributionCents)}
                  onChange={(e) => {
                    const val = Math.max(0, parseBRLInput(e.target.value));
                    onChange((prev) => ({
                      ...prev,
                      careerSteps: prev.careerSteps.map((s) =>
                        s.id === step.id ? { ...s, monthlyContributionCents: val } : s,
                      ),
                    }));
                  }}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>
              <button
                type="button"
                aria-label={`Remover degrau ${step.label}`}
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    careerSteps: prev.careerSteps.filter((s) => s.id !== step.id),
                  }))
                }
                className="sm:col-span-1 w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[#B91C1C] cursor-pointer justify-self-end"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Grande saque único futuro (até 3) */}
        <div className="bento-subcard p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Saques únicos futuros ({draft.lumpSums.length}/{MAX_WHATIF_LUMP_SUMS})
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Teste projetos grandes (imóvel, ano sabático ou troca de carro)
              </p>
            </div>
            <button
              type="button"
              disabled={draft.lumpSums.length >= MAX_WHATIF_LUMP_SUMS}
              data-testid="fire-whatif-add-lump-btn"
              onClick={handleAddLumpSum}
              className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar saque único</span>
            </button>
          </div>

          {draft.lumpSums.map((ls, idx) => (
            <div
              key={ls.id}
              data-testid={`fire-whatif-lump-row-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-2 border-t border-[var(--border-subtle)]"
            >
              <input
                type="text"
                maxLength={32}
                value={ls.label}
                aria-label={`Descrição do saque ${idx + 1}`}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    lumpSums: prev.lumpSums.map((item) =>
                      item.id === ls.id ? { ...item, label: e.target.value } : item,
                    ),
                  }))
                }
                className="sm:col-span-5 min-h-[36px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
              <label className="sm:col-span-3 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <span>Ano</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  data-testid={`fire-whatif-lump-year-${idx}`}
                  value={ls.atYear}
                  onChange={(e) => {
                    const yr = Math.max(1, Math.min(30, Number(e.target.value) || 1));
                    onChange((prev) => ({
                      ...prev,
                      lumpSums: prev.lumpSums.map((item) =>
                        item.id === ls.id ? { ...item, atYear: yr } : item,
                      ),
                    }));
                  }}
                  className="w-16 min-h-[36px] px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                />
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Valor do saque ${idx + 1}`}
                  data-testid={`fire-whatif-lump-amount-${idx}`}
                  value={centsToInputStr(ls.amountCents)}
                  onChange={(e) => {
                    const val = Math.max(0, parseBRLInput(e.target.value));
                    onChange((prev) => ({
                      ...prev,
                      lumpSums: prev.lumpSums.map((item) =>
                        item.id === ls.id ? { ...item, amountCents: val } : item,
                      ),
                    }));
                  }}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                />
              </div>
              <button
                type="button"
                aria-label={`Remover saque ${ls.label}`}
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    lumpSums: prev.lumpSums.filter((item) => item.id !== ls.id),
                  }))
                }
                className="sm:col-span-1 w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[#B91C1C] cursor-pointer justify-self-end"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {draft.lumpSums.length > 0 && (
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              Total planejado em saques pontuais:{' '}
              <strong className="text-[var(--text-primary)]">
                {formatBRL(draft.lumpSums.reduce((acc, item) => acc + item.amountCents, 0))}
              </strong>
            </p>
          )}
        </div>
      </div>
    </BentoCard>
  );
};
