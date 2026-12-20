import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Hourglass,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import type { DecisionThreePathsViewModel } from '../../../domain/decisionArenaHelpers';
import { formatBRL, formatPercent } from '../../../utils/currency';
import { AnimatedNumberRoll } from '../../dopamine/AnimatedNumberRoll';

export interface DecisionThreePathsCardProps {
  model: DecisionThreePathsViewModel;
  amountCents: number;
  savePlanMonths: 2 | 3 | 6 | 12;
  onSavePlanMonthsChange: (months: 2 | 3 | 6 | 12) => void;
  onCoolFor48h: () => void;
  onCommitPurchase: () => void;
  onOpenAdvancedSimulator: () => void;
  onOpenCardsView: () => void;
}

const SAVE_MONTHS_OPTIONS: Array<2 | 3 | 6 | 12> = [2, 3, 6, 12];

export const DecisionThreePathsCard: React.FC<DecisionThreePathsCardProps> = ({
  model,
  amountCents,
  savePlanMonths,
  onSavePlanMonthsChange,
  onCoolFor48h,
  onCommitPurchase,
  onOpenAdvancedSimulator,
  onOpenCardsView,
}) => {
  const [showMathLayer, setShowMathLayer] = useState(false);

  const isWinner = (key: DecisionThreePathsViewModel['winningPath']) =>
    model.winningPath === key;

  const cashToneClass =
    model.cashNow.tone === 'emerald'
      ? 'text-[var(--text-emerald)]'
      : model.cashNow.tone === 'amber'
        ? 'text-[#B45309] dark:text-[#F9C846]'
        : 'text-[var(--text-secondary)]';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            {model.verdictHeadline}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            Uso diário estimado:{' '}
            <strong
              data-testid="decision-cost-per-day"
              className="text-[var(--text-primary)]"
            >
              {formatBRL(model.simulation.costPerDayCents)}/dia
            </strong>{' '}
            ao longo de {model.simulation.estimatedLifespanDays} dias.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowMathLayer((prev) => !prev)}
          data-testid="decision-how-we-calc-toggle"
          className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Como calculamos</span>
          {showMathLayer ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Arena 3 Caminhos Lado a Lado */}
      <div
        data-testid="decision-three-paths-grid"
        className="grid grid-cols-1 lg:grid-cols-3 gap-3.5"
      >
        {/* 01 · À vista agora */}
        <article
          data-testid="decision-path-cash"
          className={`bento-subcard p-4 flex flex-col justify-between gap-3 transition-colors ${
            isWinner('cash_now')
              ? 'border-[#10B981]/55 bg-[#10B981]/[0.06]'
              : ''
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                01 · À vista agora
              </span>
              {isWinner('cash_now') && (
                <span className="px-2 py-0.5 rounded-full bg-[#10B981]/18 text-[var(--text-emerald)] text-[10px] font-bold">
                  Mais leve agora
                </span>
              )}
            </div>

            <p className="font-editorial text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <AnimatedNumberRoll valueCents={model.cashNow.priceCents} />
            </p>

            {model.cashNow.discountSavedCents > 0 && (
              <p className="text-[11px] font-semibold text-[var(--text-emerald)] tabular-nums">
                Economiza {formatBRL(model.cashNow.discountSavedCents)} no Pix
              </p>
            )}

            <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1 text-xs">
              <p className={`font-bold ${cashToneClass}`}>
                {model.cashNow.impactLabel}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                Folga após compra:{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatBRL(model.cashNow.postBalanceCents)}
                </strong>
              </p>
            </div>
          </div>
        </article>

        {/* 02 · Esfriar ou juntar */}
        <article
          data-testid="decision-path-save"
          className={`bento-subcard p-4 flex flex-col justify-between gap-3 transition-colors ${
            isWinner('cool_or_save')
              ? 'border-[var(--pop-lime)]/65 bg-[var(--pop-lime)]/[0.08]'
              : ''
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                02 · Esfriar ou juntar
              </span>
              {isWinner('cool_or_save') && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--pop-lime)]/25 text-[var(--text-primary)] text-[10px] font-bold">
                  Mais leve agora
                </span>
              )}
            </div>

            <p className="font-editorial text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <AnimatedNumberRoll valueCents={model.coolOrSave.monthlySaveCents} />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                /mês
              </span>
            </p>

            <div className="flex items-center gap-1.5" role="group" aria-label="Prazo para juntar">
              {SAVE_MONTHS_OPTIONS.map((m) => {
                const active = savePlanMonths === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSavePlanMonthsChange(m)}
                    className={`min-h-[28px] px-2.5 rounded-full border text-[11px] font-bold tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m}m
                  </button>
                );
              })}
            </div>

            <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1 text-xs">
              <p className="text-[11px] text-[var(--text-secondary)]">
                Hoje custa <strong className="text-[var(--text-primary)]">R$ 0,00</strong>.{' '}
                {model.coolOrSave.label}.
              </p>
              {model.coolOrSave.estimatedYieldCents > 0 && (
                <p className="text-[11px] font-semibold text-[var(--text-emerald)] tabular-nums">
                  Rendimento estimado: +{formatBRL(model.coolOrSave.estimatedYieldCents)}
                </p>
              )}
            </div>
          </div>
        </article>

        {/* 03 · Parcelado no cartão */}
        <article
          data-testid="decision-path-installment"
          className={`bento-subcard p-4 flex flex-col justify-between gap-3 transition-colors ${
            isWinner('installment_card')
              ? 'border-[#4B6BFB]/55 bg-[#4B6BFB]/[0.07]'
              : ''
          }`}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                03 · Parcelado ({model.installmentCard.installments}x)
              </span>
              {isWinner('installment_card') && (
                <span className="px-2 py-0.5 rounded-full bg-[#4B6BFB]/18 text-[#2D4AE0] dark:text-[#9CB0FF] text-[10px] font-bold">
                  Mais leve agora
                </span>
              )}
            </div>

            <p className="font-editorial text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <AnimatedNumberRoll
                valueCents={model.installmentCard.monthlySliceCents}
              />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                /mês
              </span>
            </p>

            <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1 text-[11px]">
              <p className="text-[var(--text-secondary)] tabular-nums">
                Teto 20%:{' '}
                <strong
                  className={
                    model.installmentCard.exceedsCap20
                      ? 'text-[#F15B4C]'
                      : 'text-[var(--text-primary)]'
                  }
                >
                  {formatPercent(model.installmentCard.capPercentBefore)} →{' '}
                  {formatPercent(model.installmentCard.capPercentAfter)}
                </strong>
              </p>

              <p className="text-[var(--text-secondary)] tabular-nums">
                {model.installmentCard.hasCards && model.installmentCard.bestCardName
                  ? `${model.installmentCard.bestCardName} · ${model.installmentCard.daysOfFloat} dias de fôlego`
                  : 'Sem cartão cadastrado ainda'}
              </p>

              <p
                className={
                  model.installmentCard.hasLifespanMismatch
                    ? 'font-semibold text-[#B45309] dark:text-[#F9C846] flex items-center gap-1'
                    : 'text-[var(--text-secondary)]'
                }
              >
                {model.installmentCard.hasLifespanMismatch && (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{model.installmentCard.lifespanSummary}</span>
              </p>
            </div>
          </div>
        </article>
      </div>

      {/* Camada 3 expansível: Como calculamos */}
      {showMathLayer && (
        <div
          data-testid="decision-math-layer"
          className="bento-subcard p-4 text-xs text-[var(--text-secondary)] space-y-1.5"
        >
          <p className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
            <span>Detalhes da conta (tudo em centavos exatos)</span>
          </p>
          <p className="tabular-nums">
            • Desconto mínimo no Pix para empatar com parcelar sem juros:{' '}
            <strong className="text-[var(--text-primary)]">
              {model.installmentCard.vplBreakEvenPercent
                .toFixed(2)
                .replace('.', ',')}
              %
            </strong>
          </p>
          <p className="tabular-nums">
            • Limite saudável de parcelas do mês:{' '}
            <strong className="text-[var(--text-primary)]">20% da renda</strong>{' '}
            (antes: {formatPercent(model.installmentCard.capPercentBefore)} ·
            depois: {formatPercent(model.installmentCard.capPercentAfter)}).
          </p>
          <p>
            • Regra do tempo de uso: parcelar nunca deveria durar mais do que o
            tempo que você vai aproveitar o item.
          </p>
        </div>
      )}

      {/* Ações */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onCoolFor48h}
          disabled={amountCents <= 0}
          data-testid="decision-send-quarantine-btn"
          className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-2 hover:brightness-95 disabled:opacity-45 cursor-pointer"
        >
          <Hourglass className="w-4 h-4" />
          <span>Deixar esfriar 48h</span>
        </button>

        <button
          type="button"
          onClick={onCommitPurchase}
          disabled={amountCents <= 0}
          data-testid="decision-commit-purchase-btn"
          className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>
            Vou levar ({model.installmentCard.installments}x)
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenAdvancedSimulator}
          data-testid="open-vpl-simulator-btn"
          className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Calculator className="w-4 h-4 text-[var(--pop-violet)]" />
          <span>Comparar detalhes</span>
        </button>

        <button
          type="button"
          onClick={onOpenCardsView}
          className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <CreditCard className="w-4 h-4 text-[#F59E0B]" />
          <span>Ver cartões e teto</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
