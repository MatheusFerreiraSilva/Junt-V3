import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Info, Stethoscope } from 'lucide-react';
import type { WhatIfComparisonOutput } from '../../../domain/whatIfWorkbenchHelpers';
import type { ProfileMode } from '../../../types/finance';
import { formatBRL } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';
import { BentoCard } from '../../shared/BentoCard';
import { JuntoMascot } from '../../shared/JuntoMascot';

export interface WhatIfComparisonBoardProps {
  comparison: WhatIfComparisonOutput;
  profileMode: ProfileMode;
}

function formatBpsPercent(bps: number): string {
  return `${(bps / 100).toFixed(1).replace('.', ',')}%`;
}

function formatMonths(m: number): string {
  return `${m.toFixed(1).replace('.', ',')}m`;
}

function signedDeltaClass(delta: number, invertGood = false): string {
  if (delta === 0) return 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
  const good = invertGood ? delta < 0 : delta > 0;
  return good
    ? 'bg-[#10B981]/15 text-[var(--text-emerald)] border-[#10B981]/35'
    : 'bg-[#F59E0B]/15 text-[var(--text-marigold)] border-[#F59E0B]/35';
}

export const WhatIfComparisonBoard: React.FC<WhatIfComparisonBoardProps> = ({
  comparison,
  profileMode,
}) => {
  const [showExplain, setShowExplain] = useState(false);
  const { baseline, scenario, deltas, taxBreakdown } = comparison;
  const isMedical = profileMode === 'medical_shift';

  const metrics: Array<{
    key: string;
    label: string;
    today: string;
    simulated: string;
    deltaText: string;
    deltaNum: number;
    invertGood?: boolean;
    highlight?: boolean;
  }> = [
    {
      key: 'daily',
      label: 'Ritmo diário',
      today: `${formatBRL(baseline.dailyPaceCents)}/dia`,
      simulated: `${formatBRL(scenario.dailyPaceCents)}/dia`,
      deltaText: `${formatBRL(deltas.dailyPaceCents, { showSign: true })}/dia`,
      deltaNum: deltas.dailyPaceCents,
    },
    {
      key: 'cap',
      label: 'Teto parcelas',
      today: formatBpsPercent(baseline.installmentCapRatioBps),
      simulated: formatBpsPercent(scenario.installmentCapRatioBps),
      deltaText: `${deltas.installmentCapRatioBps >= 0 ? '+' : ''}${formatBpsPercent(deltas.installmentCapRatioBps)}`,
      deltaNum: deltas.installmentCapRatioBps,
      invertGood: true,
      highlight: comparison.crossedCap20Down || comparison.crossedCap20Up,
    },
    {
      key: 'shield',
      label: 'Escudo',
      today: formatMonths(baseline.shieldMonthsCovered),
      simulated: formatMonths(scenario.shieldMonthsCovered),
      deltaText: `${deltas.shieldMonthsCovered >= 0 ? '+' : ''}${formatMonths(deltas.shieldMonthsCovered)}`,
      deltaNum: deltas.shieldMonthsCovered,
    },
    {
      key: 'savings',
      label: 'Sobra do mês',
      today: formatBRL(baseline.projectedMonthSavingsCents),
      simulated: formatBRL(scenario.projectedMonthSavingsCents),
      deltaText: formatBRL(deltas.projectedMonthSavingsCents, { showSign: true }),
      deltaNum: deltas.projectedMonthSavingsCents,
    },
  ];

  return (
    <BentoCard
      title="Hoje vs. No cenário"
      subtitle="Comparação instantânea sem alterar seus dados reais"
    >
      <div className="space-y-4">
        {/* Hero Livre Hoje */}
        <div
          data-testid="whatif-hero-comparison"
          className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Livre Hoje simulado
              </span>
              <div className="text-2xl sm:text-3xl font-editorial font-bold text-[var(--text-primary)] tabular-nums">
                <AnimatedNumberRoll
                  valueCents={scenario.safeToSpendCents}
                  format={(c) => formatBRL(c)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                <span>Hoje: {formatBRL(baseline.safeToSpendCents)}</span>
                <span
                  data-testid="whatif-hero-delta-pill"
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-bold tabular-nums ${signedDeltaClass(deltas.safeToSpendCents)}`}
                >
                  {formatBRL(deltas.safeToSpendCents, { showSign: true })}
                </span>
              </div>
            </div>

            <JuntoMascot mood={comparison.mascotMood} size="sm" animate={!comparison.isEmptyScenario} />
          </div>

          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1">
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              {comparison.verdictTitle}
            </p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {comparison.verdictSubtitle}
            </p>
            {comparison.impactTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {comparison.impactTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-primary)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 4 indicadores comparativos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {metrics.map((m) => (
            <div
              key={m.key}
              className={`bento-subcard p-3 space-y-1.5 ${
                m.highlight ? 'border-[#10B981]/45' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {m.label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold tabular-nums ${signedDeltaClass(m.deltaNum, m.invertGood)}`}
                >
                  {m.deltaText}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs tabular-nums">
                <span className="text-[var(--text-secondary)]">{m.today}</span>
                <ArrowRight className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
                <strong className="text-[var(--text-primary)]">{m.simulated}</strong>
              </div>
            </div>
          ))}
        </div>

        {/* Card exclusivo Médico: bruto vs imposto vs líquido */}
        {isMedical && taxBreakdown && (
          <div
            data-testid="whatif-medical-tax-card"
            className="rounded-2xl border border-[var(--pop-violet)]/35 bg-[var(--pop-violet)]/10 p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
              <Stethoscope className="w-4 h-4 text-[var(--pop-violet)] shrink-0" />
              <span>Extra de plantões (imposto separado)</span>
            </div>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <div>
                <span className="text-[10px] text-[var(--text-secondary)] block">Bruto</span>
                <strong className="text-[var(--text-primary)]">
                  {formatBRL(taxBreakdown.grossExtraCents)}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-[var(--text-secondary)] block">
                  Pro imposto ({taxBreakdown.taxRatePercent.toFixed(1).replace('.', ',')}%)
                </span>
                <strong className="text-[var(--text-marigold)]">
                  -{formatBRL(taxBreakdown.taxReservedCents)}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-[var(--text-secondary)] block">
                  Cai limpo
                </span>
                <strong className="text-[var(--text-emerald)]">
                  {formatBRL(taxBreakdown.netExtraCents)}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Camada 3 expansível: Como calculamos */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowExplain((v) => !v)}
            aria-expanded={showExplain}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Como calculamos</span>
            {showExplain ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {showExplain && (
            <div className="mt-2 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] p-3 text-[11px] text-[var(--text-secondary)] space-y-1.5 leading-relaxed">
              <p>
                Toda hipótese roda sobre um clone descartável em memória com
                identificação isolada (<code>__whatif_</code>) — nada entra no
                seu extrato, contas ou patrimônio real.
              </p>
              {isMedical && (
                <p>
                  Plantões extras aplicam sua alíquota configurada antes de
                  somar no Livre Hoje, evitando contar imposto como dinheiro livre.
                </p>
              )}
              <p>
                O corte percentual atua somente sobre gastos variáveis do mês,
                mantendo contas fixas e parcelas inalteradas.
              </p>
            </div>
          )}
        </div>
      </div>
    </BentoCard>
  );
};
