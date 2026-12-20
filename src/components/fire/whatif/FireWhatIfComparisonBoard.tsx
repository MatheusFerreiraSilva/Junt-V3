import React from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { formatEtaHuman } from '../../../domain/fireFreedomViewHelpers';
import type {
  FireWhatIfComparisonResult,
  FireWhatIfHorizonYears,
} from '../../../domain/fireWhatIfSandboxHelpers';
import { formatBRL, formatCompactBRL } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';
import { BentoCard } from '../../shared/BentoCard';

export interface FireWhatIfComparisonBoardProps {
  comparison: FireWhatIfComparisonResult;
  modeView: 'real' | 'nominal';
  horizonYears: FireWhatIfHorizonYears;
}

function formatEtaDeltaLabel(deltaMonths: number | null): string {
  if (deltaMonths === null || deltaMonths === 0) return 'Sem variação de prazo';
  const abs = Math.abs(deltaMonths);
  const y = Math.floor(abs / 12);
  const m = abs % 12;
  const span = y > 0 ? `${y}a${m > 0 ? ` ${m}m` : ''}` : `${m}m`;
  return deltaMonths < 0 ? `${span} mais cedo` : `${span} depois`;
}

export const FireWhatIfComparisonBoard: React.FC<
  FireWhatIfComparisonBoardProps
> = ({ comparison, modeView, horizonYears }) => {
  const { base, scenario } = comparison;

  const maxBarCents = Math.max(
    1,
    scenario.targetFireNumberCents,
    ...base.checkpoints.map((c) =>
      modeView === 'nominal' ? c.nominalBalanceCents : c.realBalanceCents,
    ),
    ...scenario.checkpoints.map((c) =>
      modeView === 'nominal' ? c.nominalBalanceCents : c.realBalanceCents,
    ),
  );

  const baseEtaText = formatEtaHuman(base.monthsToTarget, base.status);
  const scenarioEtaText = formatEtaHuman(scenario.monthsToTarget, scenario.status);

  return (
    <BentoCard
      title="Base atual vs. Simulação"
      subtitle={`Comparação em poder de compra ${modeView === 'real' ? 'de hoje' : 'nominal'} · horizonte de ${horizonYears} anos`}
    >
      <div className="space-y-4">
        {/* Hero comparativo */}
        <div
          data-testid="fire-whatif-comparison-hero"
          className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 space-y-3"
        >
          <div className="space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Saldo simulado em {horizonYears} anos ({modeView === 'real' ? 'Real' : 'Nominal'})
            </span>
            <p
              data-testid="fire-whatif-horizon-balance"
              className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums"
            >
              <AnimatedNumberRoll
                valueCents={scenario.displayHorizonBalanceCents}
                format={(c) => formatBRL(c)}
              />
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
              <span>Base: {formatBRL(base.displayHorizonBalanceCents)}</span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                  comparison.horizonBalanceDeltaCents >= 0
                    ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#047857] dark:text-[#34D399]'
                    : 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#92400E] dark:text-[#FCD34D]'
                }`}
              >
                {formatBRL(comparison.horizonBalanceDeltaCents, { showSign: true })}
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1">
            <p
              data-testid="fire-whatif-verdict-title"
              className="text-sm font-bold text-[var(--text-primary)]"
            >
              {comparison.verdictTitle}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {comparison.verdictSubtitle}
            </p>
          </div>
        </div>

        {scenario.lumpSumCapped && (
          <div
            data-testid="fire-whatif-lump-capped-warning"
            className="rounded-xl border border-[#F15B4C]/35 bg-[#F15B4C]/12 px-3.5 py-2.5 text-xs flex items-start gap-2 text-[#B91C1C] dark:text-[#FCA5A5]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Um dos saques planejados superou o saldo acumulado no ano escolhido; o simulador travou o saldo em R$ 0,00 para evitar dívida fantasma.
            </span>
          </div>
        )}

        {/* Métricas Lado a Lado */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
          <div className="bento-subcard p-3 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              Meta de Liberdade (alvo + folga)
            </span>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                {formatCompactBRL(base.displayTargetFireNumberCents)}
              </span>
              <ArrowRight className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
              <strong className="text-[var(--text-primary)]">
                {formatCompactBRL(scenario.displayTargetFireNumberCents)}
              </strong>
            </div>
            {scenario.extraBufferCapitalEquivalentCents > 0 && (
              <p className="text-[10px] text-[var(--text-secondary)]">
                Folga extra exige +{formatCompactBRL(scenario.extraBufferCapitalEquivalentCents)}
              </p>
            )}
          </div>

          <div className="bento-subcard p-3 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              Tempo até Liberdade
            </span>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--text-secondary)]">{baseEtaText}</span>
              <ArrowRight className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
              <strong className="text-[var(--text-primary)]">{scenarioEtaText}</strong>
            </div>
            <p className="text-[10px] font-semibold text-[var(--text-secondary)]">
              {formatEtaDeltaLabel(comparison.etaDeltaMonths)}
            </p>
          </div>
        </div>

        {/* Marcos horizontais HTML/CSS (0 · 5 · 10 · 15 · 20 · Horizonte) */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <span>Linha do tempo em barras</span>
            <span className="normal-case font-semibold">
              Cinza = base · Destaque = cenário
            </span>
          </div>

          <div className="space-y-2.5">
            {scenario.checkpoints.map((cp, idx) => {
              const baseCp = base.checkpoints[idx];
              const baseVal = baseCp
                ? modeView === 'nominal'
                  ? baseCp.nominalBalanceCents
                  : baseCp.realBalanceCents
                : 0;
              const scenVal =
                modeView === 'nominal' ? cp.nominalBalanceCents : cp.realBalanceCents;
              const baseWidth = Math.min(100, Math.round((baseVal / maxBarCents) * 100));
              const scenWidth = Math.min(100, Math.round((scenVal / maxBarCents) * 100));

              return (
                <div
                  key={`cp-${cp.year}`}
                  data-testid={`fire-whatif-checkpoint-${cp.year}`}
                  className="space-y-1 text-xs tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--text-primary)]">
                      Ano {cp.year}
                      {cp.lumpSumAppliedAtYearCents > 0
                        ? ` (saque -${formatCompactBRL(cp.lumpSumAppliedAtYearCents)})`
                        : ''}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Base {formatCompactBRL(baseVal)} →{' '}
                      <strong className="text-[var(--text-primary)]">
                        {formatCompactBRL(scenVal)}
                      </strong>
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--text-secondary)]/45 transition-all duration-300"
                        style={{ width: `${Math.max(baseVal > 0 ? 2 : 0, baseWidth)}%` }}
                      />
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4B6BFB] transition-all duration-300"
                        style={{ width: `${Math.max(scenVal > 0 ? 2 : 0, scenWidth)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Escada de 5 Marcos comparada */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            5 marcos (Base vs. Simulação)
          </p>
          <div className="divide-y divide-[var(--border-subtle)] text-xs tabular-nums">
            {comparison.milestoneRows.map((m) => (
              <div
                key={m.id}
                className="py-1.5 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-semibold text-[var(--text-primary)]">
                  {m.label}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {m.baseEtaMonths === null ? '—' : formatEtaHuman(m.baseEtaMonths, 'reached')}{' '}
                  →{' '}
                  <strong className="text-[var(--text-primary)]">
                    {m.scenarioEtaMonths === null
                      ? '—'
                      : formatEtaHuman(m.scenarioEtaMonths, 'reached')}
                  </strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </BentoCard>
  );
};
