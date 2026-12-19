import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  Check,
  Compass,
  History,
  Plus,
  Settings2,
  Shield,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { formatDateShortPtBr } from '../../domain/creditMedicalHelpers';
import { computeShieldTankMetrics } from '../../domain/wealthCoupleHelpers';
import type {
  Cents,
  CompoundProjectionConfig,
  DreamGoal,
  ISODate,
  LiquidityTier,
  Pot,
  PotMovement,
  PotMovementType,
  ShieldStatusResult,
} from '../../types/finance';
import {
  formatBRL,
  formatPercent,
  parseBRLInput,
  sanitizeNumber,
} from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface ThreePotsGridProps {
  pots: Pot[];
  potMovements?: PotMovement[];
  shieldStatus: ShieldStatusResult;
  referenceDate: ISODate;
  onOpenPotModal: (potId: string, type: PotMovementType) => void;
  onAddDreamGoal: (dream: Omit<DreamGoal, 'id'>) => void;
  onAllocateToDreamGoal: (dreamId: string, amountCents: number) => void;
  onUpdatePotConfig?: (
    potId: string,
    patch: {
      name?: string;
      liquidityTier?: LiquidityTier;
      projectionConfig?: CompoundProjectionConfig;
      targetCents?: Cents;
      monthlyContributionGoalCents?: Cents;
    },
  ) => void;
}

const LIQUIDITY_BADGE_MAP: Record<
  LiquidityTier,
  { short: string; toneClass: string }
> = {
  D0_IMMEDIATE: {
    short: 'D+0 Imediato',
    toneClass:
      'bg-[#10B981]/15 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]',
  },
  D1_SHORT: {
    short: 'D+1 Liquidez',
    toneClass:
      'bg-[#4B6BFB]/15 border-[#4B6BFB]/35 text-[#2D4AE0] dark:text-[#7C95FF]',
  },
  D30_MEDIUM: {
    short: 'D+30 Médio',
    toneClass:
      'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#B45309] dark:text-[#F9C846]',
  },
  LOCKED_LONG: {
    short: 'Carência Longa',
    toneClass:
      'bg-[#F15B4C]/15 border-[#F15B4C]/40 text-[#C93629] dark:text-[#F87171]',
  },
};

const MOVEMENT_TYPE_LABEL: Record<PotMovementType, string> = {
  contribution: 'Aporte',
  redemption: 'Resgate',
  internal_pot_transfer: 'Entre Potes',
  mark_to_market: 'Rendimento',
  windfall_split: 'Sobra / Bônus',
};

interface PotEditorState {
  potId: string;
  name: string;
  targetRaw: string;
  liquidityTier: LiquidityTier;
  nominalRatePercentRaw: string;
  inflationPercentRaw: string;
  irPercentRaw: string;
  monthlyGoalRaw: string;
}

export const ThreePotsGrid: React.FC<ThreePotsGridProps> = ({
  pots,
  potMovements = [],
  shieldStatus,
  referenceDate,
  onOpenPotModal,
  onAddDreamGoal,
  onAllocateToDreamGoal,
  onUpdatePotConfig,
}) => {
  const pot1 = pots.find((p) => p.pillar === 'shield_p1');
  const pot2 = pots.find((p) => p.pillar === 'dreams_p2');
  const pot3 = pots.find((p) => p.pillar === 'freedom_p3');

  const tank = useMemo(
    () => computeShieldTankMetrics(shieldStatus),
    [shieldStatus],
  );

  const [isAddingDream, setIsAddingDream] = useState(false);
  const [dreamTitle, setDreamTitle] = useState('');
  const [dreamTargetRaw, setDreamTargetRaw] = useState('');
  const [dreamDate, setDreamDate] = useState<ISODate>('2027-12-15');

  const [allocatingDreamId, setAllocatingDreamId] = useState<string | null>(
    null,
  );
  const [allocAmountRaw, setAllocAmountRaw] = useState('500,00');

  const [editingPot, setEditingPot] = useState<PotEditorState | null>(null);

  const openPotEditor = (pot: Pot) => {
    if (editingPot?.potId === pot.id) {
      setEditingPot(null);
      return;
    }
    const tier: LiquidityTier =
      pot.liquidityTier ??
      pot.projectionConfig?.liquidityTier ??
      (pot.pillar === 'shield_p1'
        ? 'D0_IMMEDIATE'
        : pot.pillar === 'dreams_p2'
          ? 'D1_SHORT'
          : 'D30_MEDIUM');
    const targetCents =
      pot.targetCents ??
      (pot.pillar === 'shield_p1'
        ? shieldStatus.shieldTargetCents
        : pot.pillar === 'freedom_p3'
          ? shieldStatus.essentialMonthlyBaseCents * 24
          : 0);
    const nomBps = pot.projectionConfig?.annualNominalRateBps ?? 1065;
    const infBps = pot.projectionConfig?.annualInflationBps ?? 450;
    const irBps = pot.projectionConfig?.incomeTaxRateBps ?? 1500;
    const monthlyGoal =
      pot.projectionConfig?.monthlyContributionCents ??
      pot.monthlyContributionGoalCents ??
      0;

    setEditingPot({
      potId: pot.id,
      name: pot.name,
      targetRaw: (Math.max(0, targetCents) / 100).toFixed(2).replace('.', ','),
      liquidityTier: tier,
      nominalRatePercentRaw: (nomBps / 100).toFixed(2).replace('.', ','),
      inflationPercentRaw: (infBps / 100).toFixed(2).replace('.', ','),
      irPercentRaw: (irBps / 100).toFixed(1).replace('.', ','),
      monthlyGoalRaw: (Math.max(0, monthlyGoal) / 100)
        .toFixed(2)
        .replace('.', ','),
    });
  };

  const handleSavePotEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPot || !onUpdatePotConfig) return;

    const targetCents = Math.max(0, parseBRLInput(editingPot.targetRaw));
    const monthlyContributionCents = Math.max(
      0,
      parseBRLInput(editingPot.monthlyGoalRaw),
    );
    const nomRatePct = Math.max(
      0,
      Math.min(
        40,
        sanitizeNumber(editingPot.nominalRatePercentRaw.replace(',', '.'), 10.65),
      ),
    );
    const infRatePct = Math.max(
      0,
      Math.min(
        25,
        sanitizeNumber(editingPot.inflationPercentRaw.replace(',', '.'), 4.5),
      ),
    );
    const irRatePct = Math.max(
      0,
      Math.min(
        35,
        sanitizeNumber(editingPot.irPercentRaw.replace(',', '.'), 15),
      ),
    );

    onUpdatePotConfig(editingPot.potId, {
      name: editingPot.name.trim() || undefined,
      liquidityTier: editingPot.liquidityTier,
      targetCents,
      monthlyContributionGoalCents: monthlyContributionCents,
      projectionConfig: {
        potId: editingPot.potId,
        liquidityTier: editingPot.liquidityTier,
        annualNominalRateBps: Math.round(nomRatePct * 100),
        annualInflationBps: Math.round(infRatePct * 100),
        incomeTaxRateBps: Math.round(irRatePct * 100),
        monthlyContributionCents,
      },
    });
    setEditingPot(null);
  };

  const handleCreateDream = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmountCents = parseBRLInput(dreamTargetRaw);
    if (!dreamTitle.trim() || targetAmountCents <= 0) return;
    onAddDreamGoal({
      title: dreamTitle.trim(),
      targetAmountCents,
      allocatedAmountCents: 0,
      targetDate: dreamDate || referenceDate,
    });
    setDreamTitle('');
    setDreamTargetRaw('');
    setIsAddingDream(false);
  };

  const handleConfirmAllocate = (dreamId: string) => {
    const amountCents = parseBRLInput(allocAmountRaw);
    if (amountCents <= 0) return;
    onAllocateToDreamGoal(dreamId, amountCents);
    setAllocatingDreamId(null);
  };

  const recentMovements = useMemo(
    () =>
      [...potMovements]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [potMovements],
  );

  const renderPotEditor = (pot: Pot) => {
    if (!editingPot || editingPot.potId !== pot.id || !onUpdatePotConfig) {
      return null;
    }
    const isShieldIlliquidChoice =
      pot.pillar === 'shield_p1' &&
      (editingPot.liquidityTier === 'D30_MEDIUM' ||
        editingPot.liquidityTier === 'LOCKED_LONG');

    return (
      <form
        onSubmit={handleSavePotEditor}
        data-testid={`pot-config-form-${pot.pillar}`}
        className="bento-subcard p-4 space-y-3 border-[var(--pop-cobalt)]/45"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-[var(--text-primary)]">
            Configurar {pot.name}
          </p>
          <button
            type="button"
            onClick={() => setEditingPot(null)}
            aria-label="Fechar configuração do pote"
            className="min-h-[30px] min-w-[30px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              Nome do pote
            </span>
            <input
              type="text"
              value={editingPot.name}
              onChange={(e) =>
                setEditingPot((prev) =>
                  prev ? { ...prev, name: e.target.value } : prev,
                )
              }
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              Meta financeira (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={editingPot.targetRaw}
              onChange={(e) =>
                setEditingPot((prev) =>
                  prev ? { ...prev, targetRaw: e.target.value } : prev,
                )
              }
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              Liquidez do ativo
            </span>
            <select
              value={editingPot.liquidityTier}
              onChange={(e) =>
                setEditingPot((prev) =>
                  prev
                    ? {
                        ...prev,
                        liquidityTier: e.target.value as LiquidityTier,
                      }
                    : prev,
                )
              }
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="D0_IMMEDIATE">D+0 Imediato (Emergência)</option>
              <option value="D1_SHORT">D+1 Curto Prazo (CDB/Selic)</option>
              <option value="D30_MEDIUM">D+30 Médio Prazo</option>
              <option value="LOCKED_LONG">Carência / Longo Prazo</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              Taxa Nominal (% a.a.)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={editingPot.nominalRatePercentRaw}
              onChange={(e) =>
                setEditingPot((prev) =>
                  prev
                    ? { ...prev, nominalRatePercentRaw: e.target.value }
                    : prev,
                )
              }
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              IPCA estimado (% a.a.)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={editingPot.inflationPercentRaw}
              onChange={(e) =>
                setEditingPot((prev) =>
                  prev
                    ? { ...prev, inflationPercentRaw: e.target.value }
                    : prev,
                )
              }
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">
              Aporte mensal previsto (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={editingPot.monthlyGoalRaw}
              onChange={(e) =>
                setEditingPot((prev) =>
                  prev ? { ...prev, monthlyGoalRaw: e.target.value } : prev,
                )
              }
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />
          </label>
        </div>

        {isShieldIlliquidChoice && (
          <div className="rounded-xl border border-[var(--pop-coral)]/45 bg-[var(--pop-coral)]/10 px-3 py-2 flex items-start gap-2 text-[11px] text-[var(--text-primary)]">
            <ShieldAlert className="w-4 h-4 text-[var(--pop-coral)] shrink-0 mt-0.5" />
            <span>
              Aviso (Lei #14): Pote 1 marcado fora de D+0/D+1 deixará de contar
              como meses blindados de emergência imediata até voltar para D+0 ou
              D+1.
            </span>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditingPot(null)}
            className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-h-[36px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Salvar Pote</span>
          </button>
        </div>
      </form>
    );
  };

  const pot1Tier: LiquidityTier =
    pot1?.liquidityTier ?? pot1?.projectionConfig?.liquidityTier ?? 'D0_IMMEDIATE';
  const pot2Tier: LiquidityTier =
    pot2?.liquidityTier ?? pot2?.projectionConfig?.liquidityTier ?? 'D1_SHORT';
  const pot3Tier: LiquidityTier =
    pot3?.liquidityTier ?? pot3?.projectionConfig?.liquidityTier ?? 'D30_MEDIUM';

  return (
    <div data-testid="wealth-pots-pyramid" className="space-y-4">
      {/* NÍVEL 1 DA PIRÂMIDE — BASE PROTAGONISTA: POTE 1 (ESCUDO D+0) */}
      {pot1 && (
        <BentoCard
          heroGlow={shieldStatus.isShieldFloorBreached ? 'coral' : 'emerald'}
          data-testid="pot-pyramid-level-1"
          className="col-span-full space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--pop-cobalt)]">
                  <Shield className="w-4 h-4" />
                  <span>01 · Base Protagonista · Escudo D+0</span>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${LIQUIDITY_BADGE_MAP[pot1Tier].toneClass}`}
                >
                  {LIQUIDITY_BADGE_MAP[pot1Tier].short}
                </span>
              </div>
              <h3 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                {pot1.name}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full border text-xs font-bold tabular-nums ${
                  shieldStatus.isShieldFloorBreached
                    ? 'bg-[var(--pop-coral)]/15 border-[var(--pop-coral)]/40 text-[var(--pop-coral)]'
                    : 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)]'
                }`}
              >
                {formatPercent(shieldStatus.shieldProgressPercent, 0)} da meta
              </span>
              {onUpdatePotConfig && (
                <button
                  type="button"
                  onClick={() => openPotEditor(pot1)}
                  data-testid="configure-pot-shield_p1"
                  className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Configurar Pote</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5 space-y-1">
              <p className="text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {formatBRL(pot1.balanceCents)}
              </p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {shieldStatus.essentialMonthlyBaseCents > 0
                  ? `${shieldStatus.shieldedMonths.toFixed(1).replace('.', ',')} meses blindados · Meta ${shieldStatus.targetMonths} meses (${formatBRL(shieldStatus.shieldTargetCents)})`
                  : `Meta cadastrada: ${formatBRL(pot1.targetCents ?? 0)}`}
              </p>
            </div>

            <div className="md:col-span-7 space-y-2">
              <div className="h-3 w-full rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    shieldStatus.isShieldFloorBreached
                      ? 'bg-[var(--pop-coral)]'
                      : 'bg-[var(--pop-emerald)]'
                  }`}
                  style={{
                    width: `${Math.min(100, tank.tankFillPercent)}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                <span>
                  Piso mínimo (3m):{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatBRL(shieldStatus.essentialMonthlyBaseCents * 3)}
                  </strong>
                </span>
                <span>
                  Taxa ref.:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {((pot1.projectionConfig?.annualNominalRateBps ?? 1065) / 100)
                      .toFixed(2)
                      .replace('.', ',')}
                    % a.a.
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {renderPotEditor(pot1)}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onOpenPotModal(pot1.id, 'contribution')}
              className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Aportar no Escudo</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPotModal(pot1.id, 'redemption')}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-coral)]/50 cursor-pointer"
            >
              <ArrowDownCircle className="w-4 h-4" />
              <span>Resgatar</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPotModal(pot1.id, 'internal_pot_transfer')}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Transferir entre Potes
            </button>
          </div>
        </BentoCard>
      )}

      {/* SUSSURRO EDUCATIVO ENTRE NÍVEL 1 E NÍVEL 2 (QUANDO ESCUDO < 100%) */}
      {shieldStatus.shieldProgressPercent < 100 && (
        <div
          data-testid="pyramid-priority-whisper"
          className="rounded-2xl border border-[var(--pop-marigold)]/35 bg-[var(--pop-marigold)]/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-[var(--text-primary)]"
        >
          <AlertTriangle className="w-4 h-4 text-[var(--text-marigold)] shrink-0" />
          <span>
            {shieldStatus.isShieldFloorBreached
              ? 'Prioridade sugerida: complete primeiro o piso de 3 meses do Escudo D+0 antes de acelerar Pote 2 e Pote 3.'
              : 'Escudo protegido acima do piso mínimo de 3 meses. Continue equilibrando aportes entre a base D+0 e seus objetivos abaixo.'}
          </span>
        </div>
      )}

      {/* NÍVEL 2 DA PIRÂMIDE — POTE 2 (SONHOS) E POTE 3 (LIBERDADE) LADO A LADO */}
      <div
        data-testid="pot-pyramid-level-2"
        className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch"
      >
        {/* POTE 2 — Sonhos & Projetos */}
        {pot2 && (
          <BentoCard className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--pop-violet)] whitespace-nowrap">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>02 · Sonhos</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${LIQUIDITY_BADGE_MAP[pot2Tier].toneClass}`}
                    >
                      {LIQUIDITY_BADGE_MAP[pot2Tier].short}
                    </span>
                  </div>
                  <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                    {pot2.name}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  {onUpdatePotConfig && (
                    <button
                      type="button"
                      onClick={() => openPotEditor(pot2)}
                      data-testid="configure-pot-dreams_p2"
                      className="min-h-[32px] px-2.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Settings2 className="w-3 h-3" />
                      <span>Configurar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsAddingDream((prev) => !prev)}
                    className="min-h-[32px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1 hover:border-[var(--pop-violet)] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAddingDream ? 'Fechar' : 'Novo Sonho'}</span>
                  </button>
                </div>
              </div>

              <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {formatBRL(pot2.balanceCents)}
              </p>

              {renderPotEditor(pot2)}

              {isAddingDream && (
                <form
                  onSubmit={handleCreateDream}
                  className="bento-subcard p-3 space-y-2.5 border-[var(--pop-violet)]/40"
                >
                  <input
                    type="text"
                    required
                    value={dreamTitle}
                    onChange={(e) => setDreamTitle(e.target.value)}
                    placeholder="Título do sonho (ex.: Viagem Japão)"
                    className="w-full min-h-[36px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      inputMode="decimal"
                      value={dreamTargetRaw}
                      onChange={(e) => setDreamTargetRaw(e.target.value)}
                      placeholder="Meta R$ (ex.: 15.000,00)"
                      className="w-full min-h-[36px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                    />
                    <input
                      type="date"
                      required
                      value={dreamDate}
                      onChange={(e) => setDreamDate(e.target.value)}
                      className="w-full min-h-[36px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs tabular-nums text-[var(--text-primary)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[36px] rounded-full bg-[var(--pop-violet)] text-white text-xs font-bold cursor-pointer"
                  >
                    Salvar Sonho
                  </button>
                </form>
              )}

              {shieldStatus.dreamProjections.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Nenhum sonho cadastrado ainda. Clique em &ldquo;Novo
                  Sonho&rdquo; para planejar prazos e aporte mensal.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {shieldStatus.dreamProjections.map((dream) => {
                    const isAllocating = allocatingDreamId === dream.id;
                    return (
                      <li
                        key={dream.id}
                        className="bento-subcard p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                              {dream.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                              {formatBRL(dream.allocatedAmountCents)} /{' '}
                              {formatBRL(dream.targetAmountCents)} · Alvo{' '}
                              {formatDateShortPtBr(dream.targetDate)}
                            </p>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-[var(--pop-violet)] shrink-0">
                            {formatPercent(dream.progressPercent, 0)}
                          </span>
                        </div>

                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--pop-violet)]"
                            style={{ width: `${dream.progressPercent}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-[var(--text-secondary)] tabular-nums">
                            Aporte ideal:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {formatBRL(dream.requiredMonthlyContributionCents)}
                              /mês
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isAllocating) {
                                setAllocatingDreamId(null);
                              } else {
                                setAllocatingDreamId(dream.id);
                                setAllocAmountRaw('500,00');
                              }
                            }}
                            className="min-h-[28px] px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--pop-violet)] cursor-pointer"
                          >
                            {isAllocating ? 'Fechar' : '+ Alocar no Sonho'}
                          </button>
                        </div>

                        {isAllocating && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Valor para alocar em ${dream.title}`}
                              value={allocAmountRaw}
                              onChange={(e) => setAllocAmountRaw(e.target.value)}
                              className="flex-1 min-h-[34px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmAllocate(dream.id)}
                              className="min-h-[34px] px-3 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Alocar</span>
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => onOpenPotModal(pot2.id, 'contribution')}
                className="flex-1 min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-violet)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Aportar no Pote 2</span>
              </button>
            </div>
          </BentoCard>
        )}

        {/* POTE 3 — Liberdade Financeira */}
        {pot3 && (
          <BentoCard className="flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--text-emerald)] whitespace-nowrap">
                      <Compass className="w-3.5 h-3.5" />
                      <span>03 · Liberdade</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${LIQUIDITY_BADGE_MAP[pot3Tier].toneClass}`}
                    >
                      {LIQUIDITY_BADGE_MAP[pot3Tier].short}
                    </span>
                  </div>
                  <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                    {pot3.name}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  <span className="px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                    {tank.freedomMonthsCovered.toFixed(1).replace('.', ',')} meses
                  </span>
                  {onUpdatePotConfig && (
                    <button
                      type="button"
                      onClick={() => openPotEditor(pot3)}
                      data-testid="configure-pot-freedom_p3"
                      className="min-h-[32px] px-2.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Settings2 className="w-3 h-3" />
                      <span>Configurar</span>
                    </button>
                  )}
                </div>
              </div>

              <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {formatBRL(pot3.balanceCents)}
              </p>

              <p className="text-xs text-[var(--text-secondary)] tabular-nums leading-relaxed">
                {shieldStatus.essentialMonthlyBaseCents > 0 ? (
                  <>
                    Equivale a{' '}
                    <strong className="text-[var(--text-primary)]">
                      {tank.freedomMonthsCovered.toFixed(1).replace('.', ',')}{' '}
                      meses
                    </strong>{' '}
                    do custo essencial mensal (
                    {formatBRL(shieldStatus.essentialMonthlyBaseCents)}/mês).
                    Meta Fase 3: 24 meses.
                  </>
                ) : (
                  'Defina o custo essencial mensal no Escudo para medir quantos meses de autonomia o Pote 3 já cobre.'
                )}
              </p>

              <div className="bento-subcard p-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Taxa projetada líquida de referência:</span>
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {((pot3.projectionConfig?.annualNominalRateBps ?? 1200) / 100)
                    .toFixed(2)
                    .replace('.', ',')}
                  % a.a.
                </strong>
              </div>

              {renderPotEditor(pot3)}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => onOpenPotModal(pot3.id, 'contribution')}
                className="flex-1 min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:border-[var(--pop-emerald)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Aportar</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPotModal(pot3.id, 'mark_to_market')}
                className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Rendimento
              </button>
            </div>
          </BentoCard>
        )}
      </div>

      {/* HISTÓRICO RECENTE DE MOVIMENTAÇÕES NOS POTES */}
      <BentoCard
        title="Movimentações Recentes nos 3 Potes"
        subtitle="Registro auditável de aportes, resgates, transferências entre potes e rendimentos"
        rightAction={
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
            <History className="w-3.5 h-3.5" />
            <span>{potMovements.length} registros</span>
          </span>
        }
      >
        {recentMovements.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Nenhuma movimentação registrada ainda. Faça seu primeiro aporte no
            Escudo para construir seu histórico patrimonial.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentMovements.map((mov) => {
              const sourcePot = pots.find((p) => p.id === mov.potId);
              const targetPot = mov.targetPotId
                ? pots.find((p) => p.id === mov.targetPotId)
                : undefined;
              const isOut = mov.type === 'redemption' || mov.amountCents < 0;
              return (
                <li
                  key={mov.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {MOVEMENT_TYPE_LABEL[mov.type]} ·{' '}
                      {sourcePot?.name ?? mov.potId}
                      {targetPot ? ` → ${targetPot.name}` : ''}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {formatDateShortPtBr(mov.date)}
                      {mov.justification ? ` · ${mov.justification}` : ''}
                    </p>
                  </div>
                  <strong
                    className={`tabular-nums font-bold ${
                      isOut
                        ? 'text-[var(--pop-coral)]'
                        : 'text-[var(--text-emerald)]'
                    }`}
                  >
                    {mov.type === 'redemption' ? '-' : ''}
                    {formatBRL(Math.abs(mov.amountCents))}
                  </strong>
                </li>
              );
            })}
          </ul>
        )}
      </BentoCard>
    </div>
  );
};
