import React, { useEffect, useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { TAX_REGIME_OPTIONS } from '../../domain/creditMedicalHelpers';
import { resolveEffectiveTaxRate } from '../../domain/taxShiftEngine';
import type { Cents, HouseholdSettings } from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface TaxRegimeAndVaultCardProps {
  taxReserveVaultCents: Cents;
  paidReconciledCount: number;
  settings: HouseholdSettings;
  onUpdateSettings: (patch: Partial<HouseholdSettings>) => void;
}

export const TaxRegimeAndVaultCard: React.FC<TaxRegimeAndVaultCardProps> = ({
  taxReserveVaultCents,
  paidReconciledCount,
  settings,
  onUpdateSettings,
}) => {
  const effectiveRatePercent = resolveEffectiveTaxRate(settings) * 100;
  const [customRateInput, setCustomRateInput] = useState<string>(() =>
    ((settings.customTaxRate ?? 0.1) * 100).toFixed(1).replace('.', ','),
  );

  useEffect(() => {
    if (typeof settings.customTaxRate === 'number') {
      setCustomRateInput(
        (settings.customTaxRate * 100).toFixed(1).replace('.', ','),
      );
    }
  }, [settings.customTaxRate]);

  const applyCustomRate = () => {
    const parsed = Number.parseFloat(customRateInput.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;
    const clampedRate = Math.min(0.6, Math.max(0, parsed / 100));
    onUpdateSettings({
      taxRegime: 'custom',
      customTaxRate: clampedRate,
    });
  };

  return (
    <BentoCard
      title="Cofre Tributário & Regime Fiscal"
      subtitle="Segregação automática do imposto nos plantões conciliados para evitar sustos no DARF/DAS"
    >
      {/* Cofre Tributário */}
      <div className="bento-subcard p-4 space-y-2 mb-4 border-[var(--pop-violet)]/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--pop-violet)] shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pop-violet)]">
              Cofre Tributário Segregado
            </span>
          </div>
          <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
            Alíquota ativa:{' '}
            <strong className="text-[var(--text-primary)]">
              {formatPercent(effectiveRatePercent, 2)}
            </strong>
          </span>
        </div>

        <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
          {formatBRL(taxReserveVaultCents)}
        </p>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Valor carimbado a partir de{' '}
          <strong className="tabular-nums text-[var(--text-primary)]">
            {paidReconciledCount}
          </strong>{' '}
          plantão(ões) conciliado(s). Esse montante já está subtraído do seu{' '}
          <strong>Livre para Gastar</strong> no Cockpit.
        </p>
      </div>

      {/* Seletor de Regime Tributário */}
      <div className="space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Regime Tributário dos Novos Plantões
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TAX_REGIME_OPTIONS.map((option) => {
            const isSelected = settings.taxRegime === option.regime;
            return (
              <button
                key={option.regime}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  onUpdateSettings(
                    option.regime === 'custom'
                      ? {
                          taxRegime: 'custom',
                          customTaxRate:
                            settings.customTaxRate ?? option.defaultRate,
                        }
                      : { taxRegime: option.regime },
                  )
                }
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--pop-violet)]/15 border-[var(--pop-violet)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{option.label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--pop-violet)]">
                    {option.regime === 'custom' && isSelected
                      ? formatPercent(effectiveRatePercent, 1)
                      : option.rateLabel}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-snug">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>

        {settings.taxRegime === 'custom' && (
          <div className="bento-subcard p-3 flex flex-wrap items-center justify-between gap-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <span>Alíquota customizada (%):</span>
              <input
                type="text"
                inputMode="decimal"
                value={customRateInput}
                onChange={(e) => setCustomRateInput(e.target.value)}
                className="w-20 min-h-[34px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <button
              type="button"
              onClick={applyCustomRate}
              className="min-h-[34px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
            >
              Aplicar Alíquota
            </button>
          </div>
        )}

        <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)] pt-1">
          <ShieldAlert className="w-4 h-4 text-[var(--pop-violet)] shrink-0 mt-0.5" />
          <span>
            Plantões já lançados mantêm o snapshot da alíquota do momento do
            registro; novos plantões passam a usar o regime selecionado acima.
          </span>
        </div>
      </div>
    </BentoCard>
  );
};
