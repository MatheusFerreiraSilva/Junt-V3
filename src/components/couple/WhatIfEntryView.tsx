import React, { useMemo, useState } from 'react';
import {
  Coffee,
  FlaskConical,
  Lock,
  PlusCircle,
  Scissors,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { simulateWhatIfScenario } from '../../domain/whatIfSandboxEngine';
import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ISODate,
  MonthKey,
  ProfileMode,
  WhatIfScenarioDraft,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';

export interface WhatIfEntryViewProps {
  state: DomainSnapshotInput;
  baselineSnapshot: FullAppDomainSnapshot;
  targetMonth: MonthKey;
  referenceDate: ISODate;
  profileMode: ProfileMode;
  onOpenSandboxDrawer: () => void;
  onOpenClosingRitual: () => void;
}

type PresetId = 'big_purchase' | 'extra_boost' | 'cut_fixed';

export const WhatIfEntryView: React.FC<WhatIfEntryViewProps> = ({
  state,
  baselineSnapshot,
  targetMonth,
  referenceDate,
  profileMode,
  onOpenSandboxDrawer,
  onOpenClosingRitual,
}) => {
  const isMedical = profileMode === 'medical_shift';
  const [selectedPreset, setSelectedPreset] =
    useState<PresetId>('big_purchase');

  const activeDraft: WhatIfScenarioDraft = useMemo(() => {
    switch (selectedPreset) {
      case 'extra_boost':
        return {
          extraShiftsCount: 1,
          extraShiftNetCents: isMedical ? 220_000 : 180_000,
          newMonthlyFixedExpenseCents: 0,
        };
      case 'cut_fixed':
        return {
          extraShiftsCount: 0,
          extraShiftNetCents: 0,
          extraMonthlyShieldContributionCents: 45_000,
          newMonthlyFixedExpenseCents: 0,
        };
      case 'big_purchase':
      default:
        return {
          extraShiftsCount: 0,
          extraShiftNetCents: 0,
          newMonthlyFixedExpenseCents: 65_000,
        };
    }
  }, [selectedPreset, isMedical]);

  const preview = useMemo(
    () =>
      simulateWhatIfScenario({
        state,
        baselineSnapshot,
        targetMonth,
        referenceDate,
        draft: activeDraft,
      }),
    [state, baselineSnapshot, targetMonth, referenceDate, activeDraft],
  );

  const presets: Array<{
    id: PresetId;
    label: string;
    hint: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'big_purchase',
      label: 'Nova Parcela Fixa (+R$ 650/mês)',
      hint: 'Mede impacto no Livre Hoje e na cota diária',
      icon: <ShoppingCart className="w-4 h-4 text-[#F59E0B]" />,
    },
    {
      id: 'extra_boost',
      label: isMedical
        ? '+1 Plantão Extra (+R$ 2.200 líq.)'
        : '+1 Renda Extra / Freelance (+R$ 1.800)',
      hint: 'Simula reforço de caixa imediato sem sujar histórico',
      icon: <PlusCircle className="w-4 h-4 text-[#10B981]" />,
    },
    {
      id: 'cut_fixed',
      label: 'Redirecionar R$ 450/mês ao Escudo',
      hint: 'Acelera meses blindados no Pote 1',
      icon: <Scissors className="w-4 h-4 text-[#4B6BFB]" />,
    },
  ];

  return (
    <div data-testid="couple-whatif-view" className="space-y-5">
      {/* Selo de Isolamento da Lei #16 */}
      <div
        data-testid="whatif-law16-seal"
        className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <Lock className="w-5 h-5 text-[#047857] dark:text-[#34D399] shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs sm:text-sm">
            <p className="font-bold text-[var(--text-primary)]">
              Sandbox Isolado (Lei #16): 0 alterações no razão real
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Simulações rodam em cópia descartável em memória. Seus saldos,
              parcelas e contas do mês continuam intactos.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSandboxDrawer}
          data-testid="whatif-open-drawer-btn"
          className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer whitespace-nowrap"
        >
          <FlaskConical className="w-4 h-4" />
          <span>Abrir Simulador Interativo</span>
        </button>
      </div>

      {/* Presets em 1 Clique + Prévia Ao Vivo */}
      <BentoCard
        title='Ensaios Rápidos "E Se?"'
        subtitle={
          isMedical
            ? 'Escolha um cenário pronto (incluindo plantão extra) ou abra o simulador completo'
            : 'Escolha um cenário pronto de entrada extra, compra ou reforço patrimonial'
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {presets.map((preset) => {
              const active = selectedPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedPreset(preset.id)}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-[#10B981]/12 border-[#10B981]/50 text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {preset.icon}
                    <span className="text-xs font-bold">{preset.label}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {preset.hint}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatPill
              label="Livre Hoje Simulado"
              value={formatBRL(preview.simulated.safeToSpendCents)}
              hint={`Variação: ${formatBRL(preview.deltas.safeToSpendDeltaCents, { showSign: true })}`}
              tone={preview.deltas.safeToSpendDeltaCents >= 0 ? 'emerald' : 'marigold'}
            />
            <StatPill
              label="Cota Diária Simulada"
              value={`${formatBRL(preview.simulated.dailySafeQuotaCents)}/dia`}
              hint={`Delta: ${formatBRL(preview.deltas.dailyQuotaDeltaCents, { showSign: true })}/dia`}
              tone="cobalt"
            />
            <StatPill
              label="Escudo Projetado"
              value={`${preview.simulated.shieldedMonths.toFixed(1).replace('.', ',')} meses`}
              hint={`Comprometimento máx.: ${preview.simulated.maxInstallmentCommitmentPercent.toFixed(1).replace('.', ',')}%`}
              tone="lime"
            />
          </div>

          <div className="bento-subcard p-3.5 flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
            <Sparkles className="w-4 h-4 text-[var(--pop-violet)] shrink-0" />
            <span>{preview.verdictSummary}</span>
          </div>
        </div>
      </BentoCard>

      {/* Atalho Discreto para o Ritual do Café */}
      <div className="bento-subcard p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 text-xs">
          <p className="font-bold text-[var(--text-primary)]">
            Pronto para fechar o ciclo mensal em dupla ou solo?
          </p>
          <p className="text-[var(--text-secondary)]">
            O Ritual do Café conduz o fechamento e a abertura do próximo mês sem
            dinheiro fantasma.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenClosingRitual}
          className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Coffee className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
          <span>Abrir Ritual do Café</span>
        </button>
      </div>
    </div>
  );
};
