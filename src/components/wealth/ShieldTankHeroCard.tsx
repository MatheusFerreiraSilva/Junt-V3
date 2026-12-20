import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { computeShieldTankMetrics } from '../../domain/wealthCoupleHelpers';
import type { HouseholdSettings, ShieldStatusResult } from '../../types/finance';
import {
  formatBRL,
  formatPercent,
  parseBRLInput,
  sanitizeNumber,
} from '../../utils/currency';
import { AnimatedNumberRoll } from '../dopamine/AnimatedNumberRoll';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { StatPill } from '../shared/StatPill';

export interface ShieldTankHeroCardProps {
  shieldStatus: ShieldStatusResult;
  onUpdateSettings: (patch: Partial<HouseholdSettings>) => void;
  onOpenShieldDeposit: () => void;
}

const PHASE_BADGE_META: Record<
  1 | 2 | 3,
  { title: string; badgeClass: string }
> = {
  1: {
    title: 'Fase 1 — Blindagem',
    badgeClass:
      'bg-[var(--pop-cobalt)]/15 border-[var(--pop-cobalt)]/45 text-[var(--pop-cobalt)]',
  },
  2: {
    title: 'Fase 2 — Aceleração Equilibrada',
    badgeClass:
      'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/45 text-[var(--text-emerald)]',
  },
  3: {
    title: 'Fase 3 — Independência & Multiplicação',
    badgeClass:
      'bg-[var(--pop-lime)]/25 border-[var(--pop-lime)]/60 text-[var(--text-primary)]',
  },
};

export const ShieldTankHeroCard: React.FC<ShieldTankHeroCardProps> = ({
  shieldStatus,
  onUpdateSettings,
  onOpenShieldDeposit,
}) => {
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [targetMonthsInput, setTargetMonthsInput] = useState(
    String(shieldStatus.targetMonths),
  );
  const [essentialCostInput, setEssentialCostInput] = useState(
    (shieldStatus.essentialMonthlyBaseCents / 100)
      .toFixed(2)
      .replace('.', ','),
  );

  const tank = useMemo(
    () => computeShieldTankMetrics(shieldStatus),
    [shieldStatus],
  );

  const phaseMeta = PHASE_BADGE_META[shieldStatus.phase];

  const handleOpenEdit = () => {
    setTargetMonthsInput(String(shieldStatus.targetMonths));
    setEssentialCostInput(
      (shieldStatus.essentialMonthlyBaseCents / 100)
        .toFixed(2)
        .replace('.', ','),
    );
    setIsEditingGoal(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const months = Math.min(
      24,
      Math.max(
        3,
        Math.round(
          sanitizeNumber(targetMonthsInput, shieldStatus.targetMonths),
        ),
      ),
    );
    const essentialCents = Math.max(
      10000,
      parseBRLInput(essentialCostInput) ||
        shieldStatus.essentialMonthlyBaseCents,
    );

    onUpdateSettings({
      shieldTargetMonths: months,
      essentialMonthlyCostCents: essentialCents,
    });
    setIsEditingGoal(false);
  };

  return (
    <BentoCard
      heroGlow={shieldStatus.isShieldFloorBreached ? 'coral' : 'emerald'}
      className="space-y-5"
    >
      {/* Linha Superior: Fase do Protocolo X + Mascote + CTA Primário */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 ${phaseMeta.badgeClass}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{phaseMeta.title}</span>
            </span>
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Seus 3 potes
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-2.5">
            <p
              data-testid="shield-months-hero"
              className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums"
            >
              {shieldStatus.shieldedMonths.toFixed(1).replace('.', ',')} meses
            </p>
            <span className="text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
              blindados de{' '}
              <strong className="text-[var(--text-primary)]">
                {shieldStatus.targetMonths} meses
              </strong>{' '}
              ({formatBRL(shieldStatus.shieldTargetCents)})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenEdit}
            className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
            <span>Editar Meta</span>
          </button>

          <button
            type="button"
            onClick={onOpenShieldDeposit}
            className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <TrendingUp className="w-4 h-4" />
            <span>Reforçar Escudo</span>
          </button>
        </div>
      </div>

      {/* Edição Inline de Meta & Custo Essencial Base */}
      {isEditingGoal && (
        <form
          onSubmit={handleSaveGoal}
          className="bento-subcard p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end border-[var(--pop-cobalt)]/40"
        >
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Meta do Escudo (3 a 24 meses)
            </span>
            <input
              type="number"
              min={3}
              max={24}
              value={targetMonthsInput}
              onChange={(e) => setTargetMonthsInput(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Custo Essencial Mensal (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={essentialCostInput}
              onChange={(e) => setEssentialCostInput(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Salvar</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditingGoal(false)}
              aria-label="Cancelar edição da meta do Escudo"
              className="min-h-[38px] min-w-[38px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* Tanque Visual do Escudo com Marcadores de Piso (3 meses) e Meta (100%) */}
      <div className="bento-subcard p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            Tanque do Escudo Patrimonial (Pote 1)
          </span>
          <span className="tabular-nums font-bold text-[var(--text-secondary)]">
            <AnimatedNumberRoll valueCents={shieldStatus.shieldBalanceCents} /> ·{' '}
            {formatPercent(shieldStatus.shieldProgressPercent, 1)} da meta
          </span>
        </div>

        <div className="relative h-5 w-full rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              shieldStatus.isShieldFloorBreached
                ? 'bg-[var(--pop-coral)]'
                : shieldStatus.shieldProgressPercent >= 100
                  ? 'bg-[var(--pop-emerald)]'
                  : 'bg-[var(--pop-cobalt)]'
            }`}
            style={{ width: `${tank.tankFillPercent}%` }}
          />
          {/* Marcador do Piso de Segurança: 3 meses */}
          <div
            aria-hidden="true"
            title="Piso mínimo de segurança: 3 meses"
            className="absolute top-0 bottom-0 w-0.5 bg-[var(--pop-marigold)]"
            style={{ left: `${tank.floorMarkerPercent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
          <span>0 meses</span>
          <span className="font-semibold text-[var(--text-marigold)]">
            Piso de Segurança: 3 meses (
            {formatBRL(shieldStatus.essentialMonthlyBaseCents * 3)})
          </span>
          <span className="font-semibold text-[var(--text-primary)]">
            Meta: {shieldStatus.targetMonths} meses (
            {formatBRL(shieldStatus.shieldTargetCents)})
          </span>
        </div>
      </div>

      {/* Alerta Lei Inviolável #7 se < 3 meses */}
      {shieldStatus.isShieldFloorBreached && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--pop-coral)]/45 bg-[var(--pop-coral)]/10 px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-[var(--text-primary)]"
        >
          <AlertTriangle className="w-4 h-4 text-[var(--pop-coral)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Piso de segurança abaixo de 3 meses:</strong> priorize
            reforçar o <strong>Pote 1 (Escudo)</strong> antes de acelerar
            sonhos ou renda variável.
          </p>
        </div>
      )}

      {/* Mascote + 3 Métricas Patrimoniais */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
        <div className="bento-subcard p-4 flex items-center">
          <JuntoMascot
            mood={shieldStatus.mascotMood}
            size="sm"
            headline={shieldStatus.phaseLabel}
            message={`Base mensal: ${formatBRL(shieldStatus.essentialMonthlyBaseCents)}`}
          />
        </div>

        <div data-testid="wealth-total">
          <StatPill
            label="Patrimônio Total Consolidado"
            value={formatBRL(shieldStatus.totalWealthCents)}
            hint="Soma dos 3 Potes"
            tone="lime"
            className="h-full"
          />
        </div>

        <StatPill
          label="Capital Próprio Aportado"
          value={formatBRL(shieldStatus.totalInvestedPrincipalCents)}
          hint="Principal investido pelo casal"
          tone="cobalt"
        />

        <StatPill
          label="Rendimento & Marcação"
          value={formatBRL(shieldStatus.totalMarketYieldCents, {
            showSign: true,
          })}
          hint="Variação de mercado acumulada"
          tone={
            shieldStatus.totalMarketYieldCents >= 0 ? 'emerald' : 'coral'
          }
        />
      </div>
    </BentoCard>
  );
};
