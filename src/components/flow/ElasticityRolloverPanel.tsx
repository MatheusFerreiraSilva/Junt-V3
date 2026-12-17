import React from 'react';
import { AlertCircle, ArrowRightLeft, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
} from '../../context/FinanceContext';
import type {
  BudgetElasticityMode,
  CategoryRolloverPolicy,
} from '../../types/finance';
import { formatBRL, formatPercent, sanitizeNumber } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';

const POLICY_LABEL: Record<CategoryRolloverPolicy, string> = {
  carry_over: 'Carregar p/ próx. mês',
  sweep_to_wealth: 'Varrer p/ Patrimônio',
  reset_zero: 'Zerar no ciclo',
};

const SLACK_MODE_LABEL: Record<BudgetElasticityMode, string> = {
  wealth_acceleration: '100% para Investimentos (Acelerar)',
  balanced_50_50: '50% Variáveis / 50% Investimentos',
  defensive_compression: 'Modo Defensivo (Proteger caixa)',
};

export const ElasticityRolloverPanel: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { updateBudgetElasticityConfig } = useFinanceActions();

  const { rolloverSummary } = snapshot;
  const {
    elasticity,
    categoryRollovers,
    totalCarriedOverCents,
    totalSweptToWealthCents,
  } = rolloverSummary;

  const cfg = state.household.settings.elasticityConfig;
  const essentialCeiling = cfg?.essentialCeilingPercent ?? elasticity.essentialCeilingPercent;
  const investmentFloor = Math.max(
    10,
    cfg?.investmentFloorPercent ?? elasticity.investmentFloorPercent,
  );
  const variableShare = Math.max(0, 100 - essentialCeiling - investmentFloor);
  const maxCarryover = cfg?.maxRolloverCarryoverPercent ?? 100;
  const slackMode = cfg?.structuralSlackMode ?? elasticity.modeUsed;

  const handleAdjustCeiling = (nextCeiling: number) => {
    const safeCeiling = Math.min(80, Math.max(20, Math.round(nextCeiling)));
    const safeFloor = Math.min(
      50,
      Math.max(10, Math.min(investmentFloor, 100 - safeCeiling)),
    );
    updateBudgetElasticityConfig({
      essentialCeilingPercent: safeCeiling,
      investmentFloorPercent: safeFloor,
      variableBasePercent: Math.max(0, 100 - safeCeiling - safeFloor),
    });
  };

  const handleAdjustFloor = (nextFloor: number) => {
    // Lei #18: Piso de investimentos sempre >= 10%
    const safeFloor = Math.min(50, Math.max(10, Math.round(nextFloor)));
    const safeCeiling = Math.min(essentialCeiling, 100 - safeFloor);
    updateBudgetElasticityConfig({
      essentialCeilingPercent: safeCeiling,
      investmentFloorPercent: safeFloor,
      variableBasePercent: Math.max(0, 100 - safeCeiling - safeFloor),
    });
  };

  return (
    <div data-testid="elasticity-rollover-panel" className="space-y-5">
      {/* Resumo da Elasticidade 60/30/10 */}
      <BentoCard
        title="Elasticidade Orçamentária 60 / 30 / 10 (Tetos vs. Chão)"
        subtitle="Essenciais funcionam como teto máximo, Variáveis como manobra e Investimentos como chão mínimo >= 10% (Lei #18)"
        rightAction={
          <span className="px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/35 text-[var(--text-emerald)] text-xs font-bold tabular-nums">
            Efetivo: {elasticity.effectiveEssentialPercent}% /{' '}
            {elasticity.effectiveVariablePercent}% /{' '}
            {elasticity.effectiveInvestmentPercent}%
          </span>
        }
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <StatPill
            label="Renda Base Planejada"
            value={formatBRL(elasticity.plannedNetIncomeCents)}
            hint="Base do ciclo atual"
            tone="cobalt"
          />
          <StatPill
            label="Essenciais Reais"
            value={`${formatPercent(elasticity.actualEssentialPercent, 1)}`}
            hint={formatBRL(elasticity.actualEssentialsCents)}
            tone="neutral"
          />
          <StatPill
            label="Folga Estrutural"
            value={formatBRL(elasticity.structuralSlackCents)}
            hint={`${formatPercent(elasticity.structuralSlackPercent, 1)} abaixo do teto`}
            tone="emerald"
          />
          <StatPill
            label="Aporte Executável Agora"
            value={formatBRL(elasticity.executableInvestmentNowCents)}
            hint={`Alvo chão: ${formatBRL(elasticity.plannedInvestmentTargetCents)}`}
            tone={elasticity.defensiveCompressionActive ? 'marigold' : 'emerald'}
          />
        </div>

        {/* Diagnóstico do Motor + Compressão Defensiva */}
        <div
          className={`rounded-2xl border p-3.5 text-xs leading-relaxed flex items-start gap-2.5 ${
            elasticity.defensiveCompressionActive
              ? 'border-[#F59E0B]/45 bg-[#F9C846]/12 text-[var(--text-primary)]'
              : 'border-[#10B981]/35 bg-[#10B981]/[0.07] text-[var(--text-primary)]'
          }`}
        >
          {elasticity.defensiveCompressionActive ? (
            <AlertCircle className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-semibold">{elasticity.explanation}</p>
            {elasticity.cashShortfallForInvestmentCents > 0 && (
              <p className="text-[var(--text-secondary)] tabular-nums">
                Diferença de caixa momentânea para completar o aporte:{' '}
                {formatBRL(elasticity.cashShortfallForInvestmentCents)}.
              </p>
            )}
          </div>
        </div>

        {/* Controles Interativos de Tetos, Chão >= 10% e Folga Estrutural */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Teto Essenciais
              </span>
              <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                {essentialCeiling}%
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[50, 60, 70].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAdjustCeiling(val)}
                  className={`flex-1 min-h-[32px] rounded-lg text-xs font-bold tabular-nums border cursor-pointer ${
                    essentialCeiling === val
                      ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>

          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Chão Investimentos (&ge; 10%)
              </span>
              <span className="font-extrabold text-[var(--text-emerald)] tabular-nums">
                {investmentFloor}%
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[10, 15, 20, 25].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAdjustFloor(val)}
                  data-testid={`elasticity-floor-${val}`}
                  className={`flex-1 min-h-[32px] rounded-lg text-xs font-bold tabular-nums border cursor-pointer ${
                    investmentFloor === val
                      ? 'bg-[#10B981] text-white border-[#10B981]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>

          <div className="bento-subcard p-3.5 space-y-2">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Roteamento da Folga Estrutural
            </span>
            <select
              aria-label="Modo de roteamento da folga estrutural"
              value={slackMode}
              onChange={(e) =>
                updateBudgetElasticityConfig({
                  structuralSlackMode: e.target.value as BudgetElasticityMode,
                })
              }
              data-testid="elasticity-slack-mode-select"
              className="w-full min-h-[34px] px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="wealth_acceleration">
                {SLACK_MODE_LABEL.wealth_acceleration}
              </option>
              <option value="balanced_50_50">
                {SLACK_MODE_LABEL.balanced_50_50}
              </option>
              <option value="defensive_compression">
                {SLACK_MODE_LABEL.defensive_compression}
              </option>
            </select>
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              Faixa variável base resultante: {variableShare}%
            </p>
          </div>

          <div className="bento-subcard p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Teto de Carryover
              </span>
              <span className="font-extrabold text-[var(--text-primary)] tabular-nums">
                {maxCarryover}%
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[25, 50, 100].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    updateBudgetElasticityConfig({
                      maxRolloverCarryoverPercent: val,
                    })
                  }
                  data-testid={`elasticity-carryover-${val}`}
                  className={`flex-1 min-h-[32px] rounded-lg text-xs font-bold tabular-nums border cursor-pointer ${
                    maxCarryover === val
                      ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Assimetria Temporal Front-Loaded (Dias 01-10) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="bento-subcard p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Essenciais Dias 01–10 (Front-Loaded)
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Isolados para não distorcer seu ritmo diário
              </p>
            </div>
            <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
              {formatBRL(elasticity.frontLoadedEssentialsCents)}
            </span>
          </div>

          <div className="bento-subcard p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Essenciais Dias 11–31
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Demais contas essenciais ao longo do mês
              </p>
            </div>
            <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
              {formatBRL(elasticity.nonFrontLoadedEssentialsCents)}
            </span>
          </div>
        </div>
      </BentoCard>

      {/* Carregamento Entre Ciclos & Varredura por Categoria */}
      <BentoCard
        title="Carregamento Entre Ciclos (Rollover por Categoria)"
        subtitle={`Saldo transportado do mês anterior (${formatBRL(totalCarriedOverCents)}) e sobras varridas para Patrimônio (${formatBRL(totalSweptToWealthCents)})`}
        rightAction={
          <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#4B6BFB]/15 text-[#2D4AE0] dark:text-[#7C95FF]">
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Carryover: {formatBRL(totalCarriedOverCents)}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/15 text-[var(--text-emerald)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Varredura: {formatBRL(totalSweptToWealthCents)}</span>
            </span>
          </div>
        }
      >
        {categoryRollovers.length === 0 ? (
          <div className="bento-subcard p-5 text-center space-y-1.5">
            <Layers className="w-5 h-5 text-[var(--text-secondary)] mx-auto" />
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Nenhuma categoria configurada para rollover neste ciclo.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {categoryRollovers.map((row) => {
              const effectivePolicy =
                cfg?.categoryPolicies?.[row.categoryId] ?? row.policy;
              return (
                <div
                  key={row.categoryId}
                  className="bento-subcard p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {row.categoryName}
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                        Ciclo {row.prevMonthKey}:{' '}
                        {row.prevDeltaCents >= 0 ? 'sobra de ' : 'excesso de '}
                        {formatBRL(Math.abs(row.prevDeltaCents))}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      Base: {formatBRL(row.targetMonthBaseLimitCents)} ·{' '}
                      Carryover: {formatBRL(row.carriedOverToCurrentMonthCents)} ·{' '}
                      Patrimônio: {formatBRL(row.sweptToWealthCents)} ·{' '}
                      <strong className="text-[var(--text-primary)]">
                        Efetivo: {formatBRL(row.effectiveAdjustedLimitCents)}
                      </strong>
                    </p>
                  </div>

                  <select
                    aria-label={`Política de rollover de ${row.categoryName}`}
                    value={effectivePolicy}
                    onChange={(e) =>
                      updateBudgetElasticityConfig({
                        categoryPolicies: {
                          [row.categoryId]: e.target
                            .value as CategoryRolloverPolicy,
                        },
                      })
                    }
                    className="min-h-[36px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] shrink-0"
                  >
                    <option value="carry_over">{POLICY_LABEL.carry_over}</option>
                    <option value="sweep_to_wealth">
                      {POLICY_LABEL.sweep_to_wealth}
                    </option>
                    <option value="reset_zero">{POLICY_LABEL.reset_zero}</option>
                  </select>
                </div>
              );
            })}
          </div>
        )}
      </BentoCard>
    </div>
  );
};
