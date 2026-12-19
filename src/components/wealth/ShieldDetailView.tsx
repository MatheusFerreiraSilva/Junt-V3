import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Lock,
  ShieldCheck,
  TrendingUp,
  Vault,
} from 'lucide-react';
import type { ShieldLiquidityAudit } from '../../domain/wealthProjectionEngine';
import type {
  HouseholdSettings,
  LiquidityTier,
  Pot,
  ShieldStatusResult,
  SubModuleId,
  SuperTabId,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { ShieldTankHeroCard } from './ShieldTankHeroCard';

const LIQUIDITY_LABELS: Record<LiquidityTier, string> = {
  D0_IMMEDIATE: 'D+0 Imediato (Pix / Conta Remunerada)',
  D1_SHORT: 'D+1 Curto Prazo (CDB 100% CDI / Tesouro Selic)',
  D30_MEDIUM: 'D+30 Médio Prazo',
  LOCKED_LONG: 'Carência / Longo Prazo Travado',
};

export interface ShieldDetailViewProps {
  shieldStatus: ShieldStatusResult;
  shieldAudit: ShieldLiquidityAudit;
  pots: Pot[];
  onUpdateSettings: (patch: Partial<HouseholdSettings>) => void;
  onOpenShieldDeposit: () => void;
  onNavigateWealthSubModule: (superTab: SuperTabId, subModule: SubModuleId) => void;
}

export const ShieldDetailView: React.FC<ShieldDetailViewProps> = ({
  shieldStatus,
  shieldAudit,
  pots,
  onUpdateSettings,
  onOpenShieldDeposit,
  onNavigateWealthSubModule,
}) => {
  const pot1 = pots.find((p) => p.pillar === 'shield_p1');
  const pot2 = pots.find((p) => p.pillar === 'dreams_p2');
  const pot3 = pots.find((p) => p.pillar === 'freedom_p3');

  const mediumOrLockedCents = pots.reduce((acc, pot) => {
    const tier = pot.liquidityTier ?? pot.projectionConfig?.liquidityTier ?? 'D0_IMMEDIATE';
    if (tier === 'D30_MEDIUM' || tier === 'LOCKED_LONG') {
      return acc + Math.max(0, pot.balanceCents);
    }
    return acc;
  }, 0);

  const missingToTargetCents = Math.max(
    0,
    shieldStatus.shieldTargetCents - shieldAudit.immediateLiquidCents,
  );
  const safeBaseMonths =
    shieldStatus.essentialMonthlyBaseCents > 0
      ? shieldAudit.effectiveLiquidShieldMonths
      : 0;

  return (
    <div data-testid="wealth-shield-view" className="space-y-5">
      <ShieldTankHeroCard
        shieldStatus={shieldStatus}
        onUpdateSettings={onUpdateSettings}
        onOpenShieldDeposit={onOpenShieldDeposit}
      />

      {/* Alerta Educativo Calmo caso Pote 1 esteja configurado fora de D+0/D+1 (Lei #14) */}
      {!shieldAudit.isCompliantWithLaw14 && (
        <div
          role="alert"
          data-testid="shield-law14-alert"
          className="rounded-2xl border border-[var(--pop-coral)]/50 bg-[var(--pop-coral)]/12 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <AlertTriangle className="w-5 h-5 text-[var(--pop-coral)] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm">
              <p className="font-bold text-[var(--text-primary)]">
                Barreira de Liquidez (Lei #14): Pote 1 fora de D+0/D+1
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Atualmente o Pote 1 está marcado como{' '}
                <strong className="text-[var(--text-primary)]">
                  {LIQUIDITY_LABELS[shieldAudit.liquidityTier]}
                </strong>
                . Por segurança real, valores com carência ou resgate D+30 não
                contam como reserva de emergência imediata ({formatBRL(shieldAudit.immediateLiquidCents)}{' '}
                líquidos hoje).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateWealthSubModule('wealth', 'pots')}
            className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Ajustar Liquidez nos 3 Potes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Memória de Cálculo Auditável + Barreira D+0/D+1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BentoCard
          title="Memória Auditável do Escudo"
          subtitle="Como calculamos sua cobertura em meses sem depender de ativos travados"
          rightAction={
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-emerald)]">
              <Calculator className="w-3.5 h-3.5" />
              <span>Fórmula Aberta</span>
            </span>
          }
        >
          <div className="space-y-3 text-xs sm:text-sm">
            <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">
                1. Saldo imediato elegível (D+0 / D+1)
              </span>
              <strong className="tabular-nums text-[var(--text-emerald)]">
                {formatBRL(shieldAudit.immediateLiquidCents)}
              </strong>
            </div>

            <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">
                2. Custo essencial mensal × Meta ({shieldStatus.targetMonths} meses)
              </span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {shieldStatus.essentialMonthlyBaseCents > 0
                  ? `${formatBRL(shieldStatus.essentialMonthlyBaseCents)} × ${shieldStatus.targetMonths} = ${formatBRL(shieldStatus.shieldTargetCents)}`
                  : 'Defina o custo essencial acima'}
              </strong>
            </div>

            <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">
                3. Cobertura líquida real hoje
              </span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {shieldStatus.essentialMonthlyBaseCents > 0
                  ? `${safeBaseMonths.toFixed(1).replace('.', ',')} meses`
                  : '0,0 meses (sem base cadastrada)'}
              </strong>
            </div>

            <div className="rounded-xl bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 flex items-center justify-between text-xs border border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">
                Falta para completar {shieldStatus.targetMonths} meses:
              </span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {missingToTargetCents > 0
                  ? formatBRL(missingToTargetCents)
                  : 'Meta 100% atingida'}
              </strong>
            </div>
          </div>
        </BentoCard>

        <BentoCard
          title="Barreira de Liquidez (Lei #14)"
          subtitle="Por que Pote 3 e ativos com carência não inflam sua emergência"
          rightAction={
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-secondary)]">
              <Lock className="w-3.5 h-3.5" />
              <span>Separação Segura</span>
            </span>
          }
        >
          <div className="space-y-3 text-xs sm:text-sm">
            <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Pote 1 · {pot1?.name ?? 'Escudo'}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {LIQUIDITY_LABELS[shieldAudit.liquidityTier]}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                  shieldAudit.isCompliantWithLaw14
                    ? 'bg-[#10B981]/15 text-[#047857] dark:text-[#34D399]'
                    : 'bg-[#F15B4C]/15 text-[#C93629] dark:text-[#F87171]'
                }`}
              >
                {shieldAudit.isCompliantWithLaw14 ? 'Elegível' : 'Travado'}
              </span>
            </div>

            <div className="bento-subcard p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Pote 2 · {pot2?.name ?? 'Sonhos'} + Pote 3 · {pot3?.name ?? 'Liberdade'}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Total em médio/longo prazo excluído da reserva de emergência:{' '}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {formatBRL(mediumOrLockedCents)}
                  </strong>
                </p>
              </div>
              <ShieldCheck className="w-4 h-4 text-[var(--pop-emerald)] shrink-0" />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigateWealthSubModule('wealth', 'pots')}
                className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Vault className="w-3.5 h-3.5 text-[var(--text-marigold)]" />
                <span>Ver Pirâmide dos 3 Potes</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateWealthSubModule('wealth', 'projections')}
                className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5 text-[#0EA5E9]" />
                <span>Simular Juros Reais</span>
              </button>
            </div>
          </div>
        </BentoCard>
      </div>
    </div>
  );
};
