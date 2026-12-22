import React, { useEffect, useMemo, useState } from 'react';
import { Check, Info, Sparkles, TrendingUp } from 'lucide-react';
import {
  computeMonthlyRatesFromBps,
  projectSinglePotWealth,
  type WealthStudioProjectionSummary,
} from '../../domain/wealthProjectionEngine';
import type {
  Cents,
  CompoundProjectionConfig,
  LiquidityTier,
  MonthKey,
  Pot,
  ShieldStatusResult,
  WealthPillar,
} from '../../types/finance';
import { formatBRL, parseBRLInput, sanitizeNumber } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { StatPill } from '../shared/StatPill';
import { ThreePotsDonutCard } from './ThreePotsDonutCard';

export interface WealthProjectionsViewProps {
  pots: Pot[];
  shieldStatus: ShieldStatusResult;
  wealthProjections: WealthStudioProjectionSummary;
  targetMonth: MonthKey;
  overrideFirePortfolioTotalCents?: Cents;
  onUpdatePotConfig: (
    potId: string,
    patch: {
      liquidityTier?: LiquidityTier;
      projectionConfig?: CompoundProjectionConfig;
      targetCents?: Cents;
      monthlyContributionGoalCents?: Cents;
    },
  ) => void;
}

const HORIZON_OPTIONS = [
  { months: 6, label: '6 meses' },
  { months: 12, label: '1 ano' },
  { months: 24, label: '2 anos' },
  { months: 60, label: '5 anos' },
  { months: 120, label: '10 anos' },
] as const;

export const WealthProjectionsView: React.FC<WealthProjectionsViewProps> = ({
  pots,
  shieldStatus,
  wealthProjections,
  targetMonth,
  overrideFirePortfolioTotalCents,
  onUpdatePotConfig,
}) => {
  const [selectedPillar, setSelectedPillar] =
    useState<WealthPillar>('shield_p1');
  const [horizonMonths, setHorizonMonths] = useState<number>(60);

  const selectedPot = useMemo(
    () => pots.find((p) => p.pillar === selectedPillar) ?? pots[0],
    [pots, selectedPillar],
  );

  const [contribRaw, setContribRaw] = useState('1.000,00');
  const [cdiSharePercent, setCdiSharePercent] = useState('100');
  const [cdiAnnualPercent, setCdiAnnualPercent] = useState('10,65');
  const [ipcaAnnualPercent, setIpcaAnnualPercent] = useState('4,50');
  const [irPercent, setIrPercent] = useState('15');

  useEffect(() => {
    if (!selectedPot) return;
    const cfg = selectedPot.projectionConfig;
    const monthlyCents =
      cfg?.monthlyContributionCents ??
      selectedPot.monthlyContributionGoalCents ??
      100_000;
    const nomPct = (cfg?.annualNominalRateBps ?? 1065) / 100;
    const infPct =
      (cfg?.annualInflationBps ?? wealthProjections.inflationBps ?? 450) / 100;
    const taxPct = (cfg?.incomeTaxRateBps ?? 1500) / 100;

    setContribRaw((Math.max(0, monthlyCents) / 100).toFixed(2).replace('.', ','));
    setCdiAnnualPercent('10,65');
    setCdiSharePercent(
      String(Math.round((nomPct / 10.65) * 100)) || '100',
    );
    setIpcaAnnualPercent(infPct.toFixed(2).replace('.', ','));
    setIrPercent(taxPct.toFixed(1).replace('.', ','));
  }, [selectedPot, wealthProjections.inflationBps]);

  const simulation = useMemo(() => {
    if (!selectedPot) return null;

    const contribCents = Math.max(0, parseBRLInput(contribRaw));
    const sharePct = Math.max(
      20,
      Math.min(250, sanitizeNumber(cdiSharePercent.replace(',', '.'), 100)),
    );
    const cdiBasePct = Math.max(
      1,
      Math.min(30, sanitizeNumber(cdiAnnualPercent.replace(',', '.'), 10.65)),
    );
    const ipcaPct = Math.max(
      0,
      Math.min(20, sanitizeNumber(ipcaAnnualPercent.replace(',', '.'), 4.5)),
    );
    const irPct = Math.max(
      0,
      Math.min(30, sanitizeNumber(irPercent.replace(',', '.'), 15)),
    );

    const annualNominalRateBps = Math.round(cdiBasePct * (sharePct / 100) * 100);
    const annualInflationBps = Math.round(ipcaPct * 100);
    const incomeTaxRateBps = Math.round(irPct * 100);

    const targetAmountCents =
      selectedPot.pillar === 'shield_p1'
        ? shieldStatus.shieldTargetCents || selectedPot.targetCents || null
        : selectedPot.pillar === 'dreams_p2'
          ? selectedPot.dreams?.reduce(
              (acc, d) => acc + Math.max(0, d.targetAmountCents),
              0,
            ) ||
            selectedPot.targetCents ||
            null
          : (shieldStatus.essentialMonthlyBaseCents > 0
              ? shieldStatus.essentialMonthlyBaseCents * 24
              : selectedPot.targetCents ?? null);

    const syntheticPot: Pot = {
      ...selectedPot,
      projectionConfig: {
        potId: selectedPot.id,
        liquidityTier:
          selectedPot.liquidityTier ??
          selectedPot.projectionConfig?.liquidityTier ??
          'D0_IMMEDIATE',
        annualNominalRateBps,
        annualInflationBps,
        incomeTaxRateBps,
        monthlyContributionCents: contribCents,
      },
    };

    const result = projectSinglePotWealth({
      pot: syntheticPot,
      targetAmountCents,
      startMonthKey: targetMonth,
      defaultInflationBps: annualInflationBps,
      horizonMonths,
    });

    const rates = computeMonthlyRatesFromBps(
      annualNominalRateBps,
      annualInflationBps,
      incomeTaxRateBps,
    );

    return {
      result,
      rates,
      annualNominalRateBps,
      annualInflationBps,
      incomeTaxRateBps,
      contribCents,
      targetAmountCents,
    };
  }, [
    selectedPot,
    contribRaw,
    cdiSharePercent,
    cdiAnnualPercent,
    ipcaAnnualPercent,
    irPercent,
    horizonMonths,
    targetMonth,
    shieldStatus.shieldTargetCents,
    shieldStatus.essentialMonthlyBaseCents,
  ]);

  const handlePersistPotRates = () => {
    if (!selectedPot || !simulation) return;
    const tier: LiquidityTier =
      selectedPot.liquidityTier ??
      selectedPot.projectionConfig?.liquidityTier ??
      'D0_IMMEDIATE';

    onUpdatePotConfig(selectedPot.id, {
      liquidityTier: tier,
      monthlyContributionGoalCents: simulation.contribCents,
      projectionConfig: {
        potId: selectedPot.id,
        liquidityTier: tier,
        annualNominalRateBps: simulation.annualNominalRateBps,
        annualInflationBps: simulation.annualInflationBps,
        incomeTaxRateBps: simulation.incomeTaxRateBps,
        monthlyContributionCents: simulation.contribCents,
      },
    });
  };

  if (!selectedPot || !simulation) return null;

  const { result, rates } = simulation;
  const nominalTotal = Math.max(1, result.finalNominalBalanceCents);
  const principalPct = Math.min(
    100,
    Math.round((result.totalPrincipalCents / nominalTotal) * 100),
  );
  const yieldPct = Math.max(0, 100 - principalPct);
  const realSharePct = Math.min(
    100,
    Math.round((result.finalRealBalanceCents / nominalTotal) * 100),
  );

  return (
    <div data-testid="wealth-projections-view" className="space-y-4">
      {/* KPIs Consolidados dos 3 Potes (12m e 60m) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatPill
          label="Projeção Real em 12 meses"
          value={formatBRL(wealthProjections.totalProjected12mRealCents)}
          hint="Poder de compra já descontando IPCA"
          tone="cobalt"
        />
        <StatPill
          label="Projeção Nominal em 12 meses"
          value={formatBRL(wealthProjections.totalProjected12mNominalCents)}
          hint="Saldo bruto líquido de IR"
          tone="emerald"
        />
        <StatPill
          label="Projeção Real em 5 anos"
          value={formatBRL(wealthProjections.totalProjected60mRealCents)}
          hint="Quanto vale em dinheiro de hoje"
          tone="lime"
        />
        <StatPill
          label="Projeção Nominal em 5 anos"
          value={formatBRL(wealthProjections.totalProjected60mNominalCents)}
          hint="Juros compostos com aportes atuais"
          tone="cobalt"
        />
      </div>

      {/* Rosca Fina dos 3 Potes */}
      <ThreePotsDonutCard
        shieldStatus={shieldStatus}
        overrideFirePortfolioTotalCents={overrideFirePortfolioTotalCents}
      />

      {/* Simulador Interativo por Pote */}
      <BentoCard
        title="Simulador de Juros Reais (Nominal vs. Poder de Compra IPCA)"
        subtitle="Ajuste aporte mensal, % do CDI, IPCA e horizonte sem risco de ilusão nominal (Lei #13)"
        rightAction={
          <button
            type="button"
            onClick={handlePersistPotRates}
            data-testid="save-projection-rates-btn"
            className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Salvar estas taxas no pote</span>
          </button>
        }
      >
        <div className="space-y-5">
          {/* Seletor do Pote + Horizonte */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {pots.map((pot) => {
                const active = pot.pillar === selectedPot.pillar;
                return (
                  <button
                    key={pot.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedPillar(pot.pillar)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0EA5E9]/18 border-[#0EA5E9]/50 text-[#0369A1] dark:text-[#38BDF8]'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {pot.name}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {HORIZON_OPTIONS.map((opt) => {
                const active = horizonMonths === opt.months;
                return (
                  <button
                    key={opt.months}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setHorizonMonths(opt.months)}
                    data-testid={`projection-horizon-${opt.months}`}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-bold border cursor-pointer ${
                      active
                        ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                        : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controles de Entrada */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                Aporte mensal (R$)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={contribRaw}
                onChange={(e) => setContribRaw(e.target.value)}
                data-testid="projection-contrib-input"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                % do CDI
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={cdiSharePercent}
                onChange={(e) => setCdiSharePercent(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                CDI base (% a.a.)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={cdiAnnualPercent}
                onChange={(e) => setCdiAnnualPercent(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                IPCA (% a.a.)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={ipcaAnnualPercent}
                onChange={(e) => setIpcaAnnualPercent(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-secondary)]">
                IR retido (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={irPercent}
                onChange={(e) => setIrPercent(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-bold tabular-nums text-[var(--text-primary)]"
              />
            </label>
          </div>

          {/* Resultado Comparativo Principal vs Juros vs Real */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bento-subcard p-4 space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">
                Saldo Nominal Final ({horizonMonths}m)
              </span>
              <p
                data-testid="projection-final-nominal"
                className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]"
              >
                {formatBRL(result.finalNominalBalanceCents)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Principal: {formatBRL(result.totalPrincipalCents)} · Juros:{' '}
                <strong className="text-[var(--text-emerald)]">
                  +{formatBRL(result.totalNominalYieldCents)}
                </strong>
              </p>
            </div>

            <div className="bento-subcard p-4 space-y-1 border-[#0EA5E9]/35">
              <span className="text-xs text-[#0369A1] dark:text-[#38BDF8] font-semibold">
                Poder de Compra Real (Hoje · Descontado IPCA)
              </span>
              <p
                data-testid="projection-final-real"
                className="text-2xl font-extrabold tabular-nums text-[#0369A1] dark:text-[#38BDF8]"
              >
                {formatBRL(result.finalRealBalanceCents)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Juro real líquido:{' '}
                {(rates.effectiveMonthlyRealRateBps / 100)
                  .toFixed(2)
                  .replace('.', ',')}
                % ao mês
              </p>
            </div>

            <div className="bento-subcard p-4 space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">
                Previsão de atingir a meta
              </span>
              <p className="text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {result.estimatedTargetMonthKey
                  ? result.estimatedTargetMonthKey
                  : result.estimatedMonthsToTarget === 0
                    ? 'Já atingida'
                    : 'Acima de 30 anos'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {simulation.targetAmountCents
                  ? `Meta de referência: ${formatBRL(simulation.targetAmountCents)}`
                  : 'Configure uma meta no pote para acompanhar o prazo'}
              </p>
            </div>
          </div>

          {/* Barra Proporcional Limpa (CSS puro sem SVG complexo) */}
          <div className="bento-subcard p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#0EA5E9]" />
                <span>Composição Final vs. Poder de Compra Descontado</span>
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {principalPct}% aportes próprios · {yieldPct}% rendimento líquido
              </span>
            </div>

            <div className="space-y-2">
              <div className="h-4 w-full rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden flex">
                <div
                  className="h-full bg-[#4B6BFB]"
                  style={{ width: `${principalPct}%` }}
                  title="Capital próprio aportado"
                />
                <div
                  className="h-full bg-[#10B981]"
                  style={{ width: `${yieldPct}%` }}
                  title="Juros líquidos acumulados"
                />
              </div>

              <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full bg-[#0EA5E9]"
                  style={{ width: `${realSharePct}%` }}
                  title="Equivalente em poder de compra atual (descontado IPCA)"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>
                  Barra superior: dinheiro guardado ({principalPct}%) + juros ({yieldPct}%)
                </span>
                <span>
                  Barra inferior: equivalência em dinheiro de hoje ({realSharePct}% do nominal)
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] p-3 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
            <Info className="w-4 h-4 text-[#0EA5E9] shrink-0 mt-0.5" />
            <span>
              <strong>Por que olhamos para o valor real?</strong> Um saldo futuro
              em R$ parece maior no papel, mas o IPCA corrói parte do poder de
              compra. Aqui você sempre compara quanto aqueles reais comprarão na
              prática em preços de hoje.
            </span>
          </div>
        </div>
      </BentoCard>

      {/* Prazos dos Sonhos (Pote 2) */}
      {wealthProjections.dreamGoalProjections.length > 0 && (
        <BentoCard
          title="Prazos Estimados dos Sonhos (Pote 2)"
          subtitle="Calculado com base no saldo alocado hoje e no aporte mensal configurado no Pote 2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {wealthProjections.dreamGoalProjections.map((goal) => (
              <div key={goal.goalId} className="bento-subcard p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {goal.title}
                  </span>
                  <Sparkles className="w-3.5 h-3.5 text-[var(--pop-violet)] shrink-0" />
                </div>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {formatBRL(goal.allocatedAmountCents)} /{' '}
                  {formatBRL(goal.targetAmountCents)}
                </p>
                <p className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] tabular-nums">
                  {goal.estimatedTargetMonthKey
                    ? `Previsão: ${goal.estimatedTargetMonthKey} (${goal.estimatedMonthsToTarget ?? 0} meses)`
                    : 'Defina aporte mensal no Pote 2 para estimar prazo'}
                </p>
              </div>
            ))}
          </div>
        </BentoCard>
      )}
    </div>
  );
};
