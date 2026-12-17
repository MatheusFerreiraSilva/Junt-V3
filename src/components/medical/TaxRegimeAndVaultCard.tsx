import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useFinanceActions, useFinanceData } from '../../context/FinanceContext';
import { TAX_REGIME_OPTIONS } from '../../domain/creditMedicalHelpers';
import {
  calculateHybridMedicalShiftTax,
  resolveEffectiveTaxRate,
  SIMPLES_NACIONAL_RBT12_CEILING_CENTS,
} from '../../domain/taxShiftEngine';
import type {
  Cents,
  HouseholdSettings,
  MedicalContractRegime,
  MedicalTaxProfile,
  TaxRegimeType,
} from '../../types/finance';
import {
  formatBRL,
  formatCompactBRL,
  formatPercent,
  parseBRLInput,
  sanitizeNumber,
} from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface TaxRegimeAndVaultCardProps {
  taxReserveVaultCents: Cents;
  paidReconciledCount: number;
  settings: HouseholdSettings;
  onUpdateSettings: (patch: Partial<HouseholdSettings>) => void;
}

const CONTRACT_REGIME_LABEL: Record<MedicalContractRegime, string> = {
  pf_carne_leao: 'PF Carnê-Leão',
  pj_simples_anexo3: 'PJ Simples Anexo III',
  pj_simples_anexo5: 'PJ Simples Anexo V',
  pj_lucro_presumido: 'PJ Lucro Presumido',
};

export const TaxRegimeAndVaultCard: React.FC<TaxRegimeAndVaultCardProps> = ({
  taxReserveVaultCents,
  paidReconciledCount,
  settings,
  onUpdateSettings,
}) => {
  const { state } = useFinanceData();
  const { upsertMedicalTaxProfile } = useFinanceActions();

  const effectiveRatePercent = resolveEffectiveTaxRate(settings) * 100;
  const [customRateInput, setCustomRateInput] = useState<string>(() =>
    ((settings.customTaxRate ?? 0.1) * 100).toFixed(1).replace('.', ','),
  );
  const [previewGrossInput, setPreviewGrossInput] = useState<string>('2400,00');

  const primaryProfile: MedicalTaxProfile | null =
    state.medicalTaxProfiles?.[0] ?? null;

  const [factorRInput, setFactorRInput] = useState<string>(() =>
    String(primaryProfile?.pjFactorRRatioPercent ?? 28),
  );
  const [rbt12Input, setRbt12Input] = useState<string>(() =>
    formatBRL(primaryProfile?.rolling12MonthsPjRevenueCents ?? 24_000_000, {
      showSymbol: false,
    }),
  );
  const [pfDeductionInput, setPfDeductionInput] = useState<string>(() =>
    formatBRL(primaryProfile?.pfMonthlyDeductionsCents ?? 0, {
      showSymbol: false,
    }),
  );

  useEffect(() => {
    if (typeof settings.customTaxRate === 'number') {
      setCustomRateInput(
        (settings.customTaxRate * 100).toFixed(1).replace('.', ','),
      );
    }
  }, [settings.customTaxRate]);

  useEffect(() => {
    if (primaryProfile) {
      setFactorRInput(String(primaryProfile.pjFactorRRatioPercent));
      setRbt12Input(
        formatBRL(primaryProfile.rolling12MonthsPjRevenueCents, {
          showSymbol: false,
        }),
      );
      setPfDeductionInput(
        formatBRL(primaryProfile.pfMonthlyDeductionsCents, {
          showSymbol: false,
        }),
      );
    }
  }, [primaryProfile]);

  const applyCustomRate = () => {
    const parsed = Number.parseFloat(customRateInput.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;
    const clampedRate = Math.min(0.6, Math.max(0, parsed / 100));
    onUpdateSettings({
      taxRegime: 'custom',
      customTaxRate: clampedRate,
    });
  };

  const handleSaveHybridProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const doctorUid =
      Object.values(state.household.members).find((m) => m.isMedicalProfessional)
        ?.uid ??
      Object.keys(state.household.members)[0] ??
      'partner_a';

    const factorR = Math.min(
      100,
      Math.max(0, sanitizeNumber(factorRInput.replace(',', '.'), 28)),
    );
    const rbt12Cents = Math.max(0, parseBRLInput(rbt12Input));
    const pfDeductCents = Math.max(0, parseBRLInput(pfDeductionInput));

    upsertMedicalTaxProfile({
      id: primaryProfile?.id,
      doctorUid,
      label: primaryProfile?.label ?? 'Perfil Híbrido PF/PJ Principal',
      hospitalName: primaryProfile?.hospitalName,
      contractRegime:
        primaryProfile?.contractRegime ??
        (settings.taxRegime === 'pf_carne_leao'
          ? 'pf_carne_leao'
          : settings.taxRegime === 'pj_simples_v'
            ? 'pj_simples_anexo5'
            : settings.taxRegime === 'pj_lucro_presumido'
              ? 'pj_lucro_presumido'
              : 'pj_simples_anexo3'),
      primaryRegime: settings.taxRegime,
      hybridSplitEnabled: true,
      hospitalRegimeOverrides: primaryProfile?.hospitalRegimeOverrides,
      pjFactorRRatioPercent: factorR,
      pfMonthlyDeductionsCents: pfDeductCents,
      rolling12MonthsPjRevenueCents: rbt12Cents,
    });
  };

  const previewGrossCents = Math.max(0, parseBRLInput(previewGrossInput));

  const hybridComparison = useMemo(() => {
    const baseProfile: MedicalTaxProfile = primaryProfile ?? {
      id: 'preview_profile',
      doctorUid: 'partner_a',
      primaryRegime: settings.taxRegime,
      hybridSplitEnabled: true,
      pjFactorRRatioPercent: sanitizeNumber(factorRInput.replace(',', '.'), 28),
      pfMonthlyDeductionsCents: Math.max(0, parseBRLInput(pfDeductionInput)),
      rolling12MonthsPjRevenueCents: Math.max(0, parseBRLInput(rbt12Input)),
    };

    const pfCalc = calculateHybridMedicalShiftTax({
      grossAmountCents: previewGrossCents,
      profiles: [
        {
          ...baseProfile,
          primaryRegime: 'pf_carne_leao',
          contractRegime: 'pf_carne_leao',
        },
      ],
      fallbackTaxRatePercent: 27.5,
    });

    const pjCalc = calculateHybridMedicalShiftTax({
      grossAmountCents: previewGrossCents,
      profiles: [
        {
          ...baseProfile,
          primaryRegime:
            settings.taxRegime === 'pf_carne_leao'
              ? 'pj_simples_iii'
              : settings.taxRegime,
          contractRegime:
            settings.taxRegime === 'pj_lucro_presumido'
              ? 'pj_lucro_presumido'
              : settings.taxRegime === 'pj_simples_v'
                ? 'pj_simples_anexo5'
                : 'pj_simples_anexo3',
        },
      ],
      fallbackTaxRatePercent: effectiveRatePercent,
    });

    return {
      pfCalc,
      pjCalc,
      savingsWithPjCents: pfCalc.taxReservedCents - pjCalc.taxReservedCents,
    };
  }, [
    effectiveRatePercent,
    factorRInput,
    pfDeductionInput,
    previewGrossCents,
    primaryProfile,
    rbt12Input,
    settings.taxRegime,
  ]);

  const activeRbt12Cents = Math.max(
    0,
    primaryProfile?.rolling12MonthsPjRevenueCents ?? parseBRLInput(rbt12Input),
  );
  const rbt12Pct = Math.min(
    100,
    Math.round((activeRbt12Cents / SIMPLES_NACIONAL_RBT12_CEILING_CENTS) * 100),
  );
  const activeFactorR =
    primaryProfile?.pjFactorRRatioPercent ??
    sanitizeNumber(factorRInput.replace(',', '.'), 28);
  const isFactorRBelowThreshold = activeFactorR < 28;

  const uniqueHospitals = useMemo(() => {
    const names = new Set<string>();
    for (const s of state.medicalShifts) {
      if (s.hospitalName.trim()) names.add(s.hospitalName.trim());
    }
    return Array.from(names);
  }, [state.medicalShifts]);

  const handleToggleHospitalOverride = (
    hospitalName: string,
    regime: TaxRegimeType,
  ) => {
    const doctorUid =
      Object.values(state.household.members).find((m) => m.isMedicalProfessional)
        ?.uid ??
      Object.keys(state.household.members)[0] ??
      'partner_a';

    const nextOverrides = {
      ...(primaryProfile?.hospitalRegimeOverrides ?? {}),
      [hospitalName]: regime,
    };

    upsertMedicalTaxProfile({
      id: primaryProfile?.id,
      doctorUid,
      label: primaryProfile?.label ?? 'Perfil Híbrido PF/PJ Principal',
      primaryRegime: primaryProfile?.primaryRegime ?? settings.taxRegime,
      contractRegime: primaryProfile?.contractRegime ?? 'pj_simples_anexo3',
      hybridSplitEnabled: true,
      hospitalRegimeOverrides: nextOverrides,
      pjFactorRRatioPercent: activeFactorR,
      pfMonthlyDeductionsCents:
        primaryProfile?.pfMonthlyDeductionsCents ??
        Math.max(0, parseBRLInput(pfDeductionInput)),
      rolling12MonthsPjRevenueCents: activeRbt12Cents,
    });
  };

  return (
    <div data-testid="medical-tax-oracle-panel" className="space-y-5">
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
            <strong>Livre Hoje</strong> no Cockpit.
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

      {/* Oráculo Fiscal Híbrido PF/PJ (Fator R & RBT12 — Lei #15) */}
      <BentoCard
        title="Oráculo Híbrido PF / PJ (Simples & Carnê-Leão)"
        subtitle="Calcule o Fator R (>= 28%), acompanhe o teto RBT12 de R$ 4,8M e compare PF vs. PJ antes de aceitar plantões"
        rightAction={
          <span
            className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 tabular-nums ${
              isFactorRBelowThreshold
                ? 'bg-[#F9C846]/20 border-[#F59E0B]/45 text-[var(--text-marigold)]'
                : 'bg-[#10B981]/15 border-[#10B981]/40 text-[var(--text-emerald)]'
            }`}
          >
            {isFactorRBelowThreshold ? (
              <AlertTriangle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>
              Fator R: {formatPercent(activeFactorR, 1)} (
              {isFactorRBelowThreshold ? 'Anexo V' : 'Anexo III'})
            </span>
          </span>
        }
      >
        <div className="space-y-4">
          {/* Progresso do Teto RBT12 (R$ 4,8M) */}
          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Faturamento PJ 12 meses (RBT12) vs. Teto Simples Nacional
              </span>
              <span className="font-bold tabular-nums text-[var(--text-primary)]">
                {formatCompactBRL(activeRbt12Cents)} de{' '}
                {formatCompactBRL(SIMPLES_NACIONAL_RBT12_CEILING_CENTS)} ({rbt12Pct}
                %)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Uso do teto anual RBT12 do Simples Nacional"
              aria-valuenow={rbt12Pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 rounded-full bg-[var(--bg-surface)] overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  rbt12Pct >= 80
                    ? 'bg-[var(--pop-coral)]'
                    : 'bg-[var(--pop-violet)]'
                }`}
                style={{ width: `${rbt12Pct}%` }}
              />
            </div>
          </div>

          {/* Parâmetros do Perfil Híbrido */}
          <form
            onSubmit={handleSaveHybridProfile}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Fator R PJ (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={factorRInput}
                onChange={(e) => setFactorRInput(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-bold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                RBT12 PJ acumulado (R$)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={rbt12Input}
                onChange={(e) => setRbt12Input(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-bold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Livro-Caixa PF mensal (R$)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={pfDeductionInput}
                onChange={(e) => setPfDeductionInput(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-bold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                data-testid="save-hybrid-tax-profile"
                className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Atualizar Perfil Híbrido PF/PJ</span>
              </button>
            </div>
          </form>

          {/* Simulador Instantâneo PF vs PJ por Plantão */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Comparador Instantâneo por Plantão (PF vs. PJ)
              </span>
              <label className="inline-flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Bruto (R$):</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={previewGrossInput}
                  onChange={(e) => setPreviewGrossInput(e.target.value)}
                  className="w-28 min-h-[34px] px-2.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] font-bold text-[var(--text-primary)] tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bento-subcard p-3.5 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Via PF Carnê-Leão
                </span>
                <p className="text-base font-bold text-[var(--text-coral)] tabular-nums">
                  Imposto: {formatBRL(hybridComparison.pfCalc.taxReservedCents)}
                </p>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Líquido: {formatBRL(hybridComparison.pfCalc.netShiftCents)} (
                  {formatPercent(
                    hybridComparison.pfCalc.effectiveTaxRateBps / 100,
                    2,
                  )}
                  )
                </p>
              </div>

              <div className="bento-subcard p-3.5 space-y-1 border-[#10B981]/35">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-emerald)]">
                  {CONTRACT_REGIME_LABEL[hybridComparison.pjCalc.regimeUsed]}
                </span>
                <p className="text-base font-bold text-[var(--text-emerald)] tabular-nums">
                  Imposto: {formatBRL(hybridComparison.pjCalc.taxReservedCents)}
                </p>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Líquido: {formatBRL(hybridComparison.pjCalc.netShiftCents)} (
                  {formatPercent(
                    hybridComparison.pjCalc.effectiveTaxRateBps / 100,
                    2,
                  )}
                  )
                </p>
              </div>
            </div>

            {hybridComparison.savingsWithPjCents > 0 && (
              <p className="text-xs font-semibold text-[var(--text-emerald)] tabular-nums">
                Economia tributária estimada no PJ neste plantão:{' '}
                {formatBRL(hybridComparison.savingsWithPjCents)}
              </p>
            )}

            {hybridComparison.pjCalc.warnings.length > 0 && (
              <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F9C846]/12 p-3 space-y-1">
                {hybridComparison.pjCalc.warnings.map((warn) => (
                  <p
                    key={warn}
                    className="text-xs text-[var(--text-primary)] leading-snug"
                  >
                    {warn}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Vínculo por Hospital (Override PF/PJ) */}
          {uniqueHospitals.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Regime por Hospital / Vínculo</span>
              </p>
              <div className="space-y-2">
                {uniqueHospitals.map((hospital) => {
                  const currentOverride =
                    primaryProfile?.hospitalRegimeOverrides?.[hospital] ??
                    settings.taxRegime;
                  return (
                    <div
                      key={hospital}
                      className="bento-subcard px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {hospital}
                      </span>
                      <select
                        aria-label={`Regime fiscal para ${hospital}`}
                        value={currentOverride}
                        onChange={(e) =>
                          handleToggleHospitalOverride(
                            hospital,
                            e.target.value as TaxRegimeType,
                          )
                        }
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <option value="pj_simples_iii">PJ Simples III</option>
                        <option value="pj_simples_v">PJ Simples V</option>
                        <option value="pj_lucro_presumido">
                          PJ Lucro Presumido
                        </option>
                        <option value="pf_carne_leao">PF Carnê-Leão</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </BentoCard>
    </div>
  );
};
