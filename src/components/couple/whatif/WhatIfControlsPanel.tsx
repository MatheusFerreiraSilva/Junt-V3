import React from 'react';
import {
  CreditCard,
  Minus,
  Plus,
  RotateCcw,
  Scissors,
  Shield,
  Sparkles,
  Stethoscope,
  TrendingUp,
} from 'lucide-react';
import type {
  WhatIfPresetItem,
  WhatIfWorkbenchInputs,
} from '../../../domain/whatIfWorkbenchHelpers';
import type { InstallmentPurchase, ProfileMode } from '../../../types/finance';
import { formatBRL, parseBRLInput } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface WhatIfControlsPanelProps {
  profileMode: ProfileMode;
  inputs: WhatIfWorkbenchInputs;
  presets: WhatIfPresetItem[];
  activeInstallments: InstallmentPurchase[];
  variableExpensesMonthCents: number;
  onChangeInputs: (next: WhatIfWorkbenchInputs) => void;
  onApplyPreset: (preset: WhatIfPresetItem) => void;
  onReset: () => void;
}

export const WhatIfControlsPanel: React.FC<WhatIfControlsPanelProps> = ({
  profileMode,
  inputs,
  presets,
  activeInstallments,
  variableExpensesMonthCents,
  onChangeInputs,
  onApplyPreset,
  onReset,
}) => {
  const isMedical = profileMode === 'medical_shift';

  const handleMoneyField = (
    key:
      | 'extraShiftGrossCents'
      | 'genericExtraIncomeCents'
      | 'extraShieldDepositCents'
      | 'extraLeisureCents',
    raw: string,
  ) => {
    const parsed = Math.max(0, Math.min(500_000_000, parseBRLInput(raw)));
    onChangeInputs({ ...inputs, [key]: parsed });
  };

  const toInputStr = (cents: number): string =>
    cents <= 0 ? '' : (cents / 100).toFixed(2).replace('.', ',');

  return (
    <BentoCard
      title="Testar hipóteses"
      subtitle={
        isMedical
          ? 'Ajuste plantões, gastos, parcela ou Escudo em tempo real'
          : 'Ajuste renda extra, gastos, parcela ou Escudo em tempo real'
      }
      rightAction={
        <button
          type="button"
          onClick={onReset}
          data-testid="whatif-reset-btn"
          className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Zerar</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Presets em 1 toque */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Atalhos de simulação">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={preset.disabled}
              onClick={() => onApplyPreset(preset)}
              data-testid={`whatif-preset-${preset.id}`}
              className="min-h-[38px] px-3.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--pop-lime)] hover:bg-[var(--pop-lime)]/12 text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              title={preset.hint}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--pop-violet)] shrink-0" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-3.5 pt-1">
          {/* Controle exclusivo Médico: Plantões extras */}
          {isMedical && (
            <div
              data-testid="whatif-medical-shifts-control"
              className="bento-subcard p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Stethoscope className="w-4 h-4 text-[var(--pop-violet)] shrink-0" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Plantões extras
                  </span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Diminuir plantões extras"
                    onClick={() =>
                      onChangeInputs({
                        ...inputs,
                        extraShiftsCount: Math.max(0, inputs.extraShiftsCount - 1),
                      })
                    }
                    className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span
                    data-testid="whatif-shifts-count-value"
                    className="min-w-[24px] text-center text-sm font-bold text-[var(--text-primary)] tabular-nums"
                  >
                    {inputs.extraShiftsCount}
                  </span>
                  <button
                    type="button"
                    aria-label="Aumentar plantões extras"
                    onClick={() =>
                      onChangeInputs({
                        ...inputs,
                        extraShiftsCount: Math.min(10, inputs.extraShiftsCount + 1),
                      })
                    }
                    className="w-8 h-8 rounded-full bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <label className="block space-y-1 text-[11px]">
                <span className="text-[var(--text-secondary)]">
                  Valor bruto médio por plantão (R$)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="1.800,00"
                  value={toInputStr(inputs.extraShiftGrossCents)}
                  onChange={(e) =>
                    handleMoneyField('extraShiftGrossCents', e.target.value)
                  }
                  className="w-full min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] tabular-nums"
                />
              </label>
            </div>
          )}

          {/* Renda extra genérica */}
          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--text-emerald)] shrink-0" />
                <span>Renda extra líquida</span>
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {formatBRL(inputs.genericExtraIncomeCents)}
              </span>
            </div>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 1500,00"
              aria-label="Renda extra líquida em reais"
              value={toInputStr(inputs.genericExtraIncomeCents)}
              onChange={(e) =>
                handleMoneyField('genericExtraIncomeCents', e.target.value)
              }
              className="w-full min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] tabular-nums"
            />
          </div>

          {/* Corte de gastos variáveis */}
          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Scissors className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
                <span>Enxugar gastos variáveis</span>
              </span>
              <span
                data-testid="whatif-varcut-value"
                className="font-bold text-[var(--pop-cobalt)] tabular-nums"
              >
                {inputs.variableCutPercent}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={5}
              value={inputs.variableCutPercent}
              aria-label="Percentual de corte nos gastos variáveis"
              onChange={(e) =>
                onChangeInputs({
                  ...inputs,
                  variableCutPercent: Number(e.target.value),
                })
              }
              className="w-full accent-[#4B6BFB] cursor-pointer"
            />
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              Base variável atual no mês: {formatBRL(variableExpensesMonthCents)}
            </p>
          </div>

          {/* Quitar parcela ativa */}
          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <CreditCard className="w-4 h-4 text-[var(--pop-pink)] shrink-0" />
              <span>Quitar parcela ativa</span>
            </div>
            {activeInstallments.length === 0 ? (
              <p className="text-[11px] text-[var(--text-secondary)]">
                Nenhuma parcela ativa pra quitar agora.
              </p>
            ) : (
              <select
                value={inputs.payoffInstallmentGroupId ?? ''}
                aria-label="Escolher parcela para simular quitação"
                onChange={(e) =>
                  onChangeInputs({
                    ...inputs,
                    payoffInstallmentGroupId: e.target.value || null,
                  })
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="">Não quitar nenhuma</option>
                {activeInstallments.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.description} · {formatBRL(inst.totalAmountCents)} ({inst.installmentCount}x)
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Reforçar Escudo + Plano extra (viagem/jantar) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="bento-subcard p-3.5 space-y-1.5 text-xs">
              <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[var(--text-emerald)] shrink-0" />
                <span>Aporte no Escudo (R$)</span>
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ex.: 1000,00"
                value={toInputStr(inputs.extraShieldDepositCents)}
                onChange={(e) =>
                  handleMoneyField('extraShieldDepositCents', e.target.value)
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <label className="bento-subcard p-3.5 space-y-1.5 text-xs">
              <span className="font-bold text-[var(--text-primary)]">
                Plano / viagem extra (R$)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ex.: 800,00"
                value={toInputStr(inputs.extraLeisureCents)}
                onChange={(e) =>
                  handleMoneyField('extraLeisureCents', e.target.value)
                }
                className="w-full min-h-[38px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] tabular-nums"
              />
            </label>
          </div>
        </div>
      </div>
    </BentoCard>
  );
};
