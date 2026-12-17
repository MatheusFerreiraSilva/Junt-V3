import React, { useState } from 'react';
import { Check, Edit3, Sparkles, TrendingDown, X } from 'lucide-react';
import { formatMonthKeyShort } from '../../domain/creditMedicalHelpers';
import type { InstallmentCapHorizonResult } from '../../types/finance';
import {
  formatBRL,
  formatCompactBRL,
  formatPercent,
  sanitizeNumber,
} from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface InstallmentCapGaugeProps {
  capHorizon: InstallmentCapHorizonResult;
  onUpdateCapPercent: (nextPercent: number) => void;
}

export const InstallmentCapGauge: React.FC<InstallmentCapGaugeProps> = ({
  capHorizon,
  onUpdateCapPercent,
}) => {
  const [isEditingCap, setIsEditingCap] = useState(false);
  const [capInput, setCapInput] = useState(
    String(capHorizon.installmentCapPercent),
  );

  const {
    currentCommitmentCents,
    currentCommitmentPercent,
    installmentCapPercent,
    capLimitCents,
    monthlyNetIncomeBaseCents,
    dropOffHorizonMonth,
    months,
  } = capHorizon;

  const currentPoint = months[0];
  const isOverCapNow = currentCommitmentCents > capLimitCents;
  const excessNowCents = isOverCapNow
    ? currentCommitmentCents - capLimitCents
    : 0;
  const freeMarginNowCents = currentPoint?.freeMarginCents ?? 0;

  const gaugeRatioPercent =
    installmentCapPercent > 0
      ? Math.min(100, Math.round((currentCommitmentPercent / installmentCapPercent) * 100))
      : 0;

  const maxChartCents = Math.max(
    1,
    capLimitCents,
    ...months.map((m) => m.committedInstallmentsCents),
  );
  const capLineBottomPercent = Math.min(
    94,
    Math.max(8, Math.round((capLimitCents / maxChartCents) * 100)),
  );

  const handleSaveCap = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(sanitizeNumber(capInput.replace(',', '.'), 25));
    const clamped = Math.min(60, Math.max(5, parsed));
    onUpdateCapPercent(clamped);
    setCapInput(String(clamped));
    setIsEditingCap(false);
  };

  return (
    <BentoCard
      title="Teto de Parcelas"
      subtitle="Comprometimento mensal das parcelas e projeção dos próximos 12 meses"
      rightAction={
        !isEditingCap ? (
          <button
            type="button"
            onClick={() => {
              setCapInput(String(installmentCapPercent));
              setIsEditingCap(true);
            }}
            className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] cursor-pointer whitespace-nowrap tabular-nums"
          >
            <Edit3 className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
            <span>Teto: {installmentCapPercent}%</span>
          </button>
        ) : (
          <form
            onSubmit={handleSaveCap}
            className="inline-flex items-center gap-1.5"
          >
            <label htmlFor="cap-percent-input" className="sr-only">
              Novo teto de parcelas em percentual
            </label>
            <input
              id="cap-percent-input"
              type="number"
              min={5}
              max={60}
              value={capInput}
              onChange={(e) => setCapInput(e.target.value)}
              className="w-16 h-9 px-2.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] tabular-nums"
            />
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              %
            </span>
            <button
              type="submit"
              aria-label="Salvar teto de parcelas"
              className="w-9 h-9 rounded-full bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center cursor-pointer"
            >
              <Check className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsEditingCap(false)}
              aria-label="Cancelar edição do teto"
              className="w-9 h-9 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        )
      }
      className="space-y-5"
    >
      {/* Termômetro Atual IC_0 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bento-subcard p-3.5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">
            Comprometido Agora
          </span>
          <p
            className={`text-xl font-bold tabular-nums ${
              isOverCapNow
                ? 'text-[var(--pop-coral)]'
                : currentCommitmentPercent > installmentCapPercent * 0.85
                  ? 'text-[var(--text-marigold)]'
                  : 'text-[var(--text-emerald)]'
            }`}
          >
            {formatPercent(currentCommitmentPercent, 1)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {formatBRL(currentCommitmentCents)} / mês
          </p>
        </div>

        <div className="bento-subcard p-3.5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">
            Teto Combinado ({installmentCapPercent}%)
          </span>
          <p className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatBRL(capLimitCents)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            Base renda: {formatCompactBRL(monthlyNetIncomeBaseCents)}
          </p>
        </div>

        <div className="bento-subcard p-3.5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">
            {isOverCapNow ? 'Excesso sobre o teto' : 'Margem livre mensal'}
          </span>
          <p
            className={`text-xl font-bold tabular-nums ${
              isOverCapNow
                ? 'text-[var(--pop-coral)]'
                : 'text-[var(--text-emerald)]'
            }`}
          >
            {formatBRL(isOverCapNow ? excessNowCents : freeMarginNowCents)}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {isOverCapNow
              ? 'Evite novas parcelas agora'
              : 'Espaço seguro para novas parcelas'}
          </p>
        </div>
      </div>

      {/* Barra do Termômetro em relação ao Teto */}
      <div className="space-y-2">
        <div
          className="h-3 w-full rounded-full overflow-hidden bg-[var(--bg-surface-elevated)]"
          role="progressbar"
          aria-label="Uso do teto de parcelas no mês atual"
          aria-valuenow={gaugeRatioPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isOverCapNow
                ? 'bg-[var(--pop-coral)]'
                : currentCommitmentPercent > installmentCapPercent * 0.85
                  ? 'bg-[var(--pop-marigold)]'
                  : 'bg-[var(--pop-cobalt)]'
            }`}
            style={{ width: `${gaugeRatioPercent}%` }}
          />
        </div>

        {(isOverCapNow ||
          currentCommitmentPercent >= installmentCapPercent * 0.8) && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold tabular-nums ${
              isOverCapNow
                ? 'border-[var(--pop-coral)]/45 bg-[#F15B4C]/12 text-[var(--text-coral)]'
                : 'border-[#F59E0B]/45 bg-[#F9C846]/15 text-[var(--text-marigold)]'
            }`}
          >
            {isOverCapNow
              ? `Alerta de Teto: comprometimento (${formatPercent(currentCommitmentPercent, 1)}) ultrapassou o teto de ${installmentCapPercent}%.`
              : `Zona de Atenção: parcelas atingiram ${formatPercent(currentCommitmentPercent, 1)} (acima de 80% do teto combinado).`}
          </div>
        )}
      </div>

      {/* Gráfico de Barras — Horizonte 12 Meses */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">
            Projeção de parcelas nos próximos 12 meses
          </span>
          <span className="inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-cobalt)]" />
              <span>Dentro do teto</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[var(--pop-coral)]" />
              <span>Acima do teto</span>
            </span>
          </span>
        </div>

        <div className="bento-subcard p-4">
          <div className="relative h-40 flex items-end gap-1.5 sm:gap-2 pt-4">
            {/* Linha tracejada do Teto */}
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[var(--pop-marigold)]/80 pointer-events-none z-10"
              style={{ bottom: `${capLineBottomPercent}%` }}
            >
              <span className="absolute right-0 -top-4 px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[10px] font-bold text-[var(--text-marigold)] tabular-nums">
                Teto {installmentCapPercent}%
              </span>
            </div>

            {months.map((pt, index) => {
              const barHeightPercent = Math.max(
                pt.committedInstallmentsCents > 0 ? 8 : 2,
                Math.round((pt.committedInstallmentsCents / maxChartCents) * 100),
              );
              return (
                <div
                  key={pt.monthKey}
                  className="flex-1 h-full flex flex-col justify-end items-center gap-1.5 min-w-0"
                  title={`${formatMonthKeyShort(pt.monthKey)}: ${formatBRL(pt.committedInstallmentsCents)} (${formatPercent(pt.commitmentIndexPercent, 1)})`}
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-full max-w-[26px] rounded-t-lg transition-all duration-300 ${
                        pt.isOverCap
                          ? 'bg-[var(--pop-coral)]'
                          : index === 0
                            ? 'bg-[var(--pop-lime)]'
                            : 'bg-[var(--pop-cobalt)]/85'
                      }`}
                      style={{ height: `${barHeightPercent}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-[var(--text-secondary)] tabular-nums truncate w-full text-center">
                    {formatMonthKeyShort(pt.monthKey).split('/')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Insight de Alívio Futuro */}
      {dropOffHorizonMonth !== null ? (
        <div className="rounded-2xl border border-[var(--pop-emerald)]/35 bg-[var(--pop-emerald)]/10 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm">
          <TrendingDown className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
          <p className="text-[var(--text-primary)]">
            <strong className="text-[var(--text-emerald)]">
              Alívio previsto em {formatMonthKeyShort(dropOffHorizonMonth)} (
              {dropOffHorizonMonth}):
            </strong>{' '}
            a carga de parcelas cai naturalmente com o fim de carnês atuais.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <Sparkles className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
          <span>
            Mantenha novos parcelamentos abaixo de{' '}
            <strong className="text-[var(--text-primary)] tabular-nums">
              {formatBRL(capLimitCents)}/mês
            </strong>{' '}
            para evitar efeito bola de neve.
          </span>
        </div>
      )}
    </BentoCard>
  );
};
