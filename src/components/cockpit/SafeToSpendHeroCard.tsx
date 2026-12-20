import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
} from 'lucide-react';
import type {
  MonthKey,
  SafeToSpendResult,
  ViewScope,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { AnimatedNumberRoll } from '../dopamine/AnimatedNumberRoll';
import { JuntoMascot } from '../shared/JuntoMascot';
import { StatPill } from '../shared/StatPill';

export interface SafeToSpendHeroCardProps {
  safeToSpend: SafeToSpendResult;
  targetMonth: MonthKey;
  effectiveScope: ViewScope;
  partnerAName?: string;
  partnerBName?: string;
  onNavigateToFlow: () => void;
  onQuickExpense: () => void;
  onOpenDetail?: () => void;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

function formatFullMonth(monthKey: MonthKey): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number.parseInt(yearStr ?? '', 10);
  const monthIdx = Number.parseInt(monthStr ?? '', 10) - 1;
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) {
    return monthKey;
  }
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

export const SafeToSpendHeroCard: React.FC<SafeToSpendHeroCardProps> = ({
  safeToSpend,
  targetMonth,
  effectiveScope,
  partnerAName = 'Parceiro A',
  partnerBName = 'Parceiro B',
  onNavigateToFlow,
  onQuickExpense,
  onOpenDetail,
}) => {
  const [isMemoryExpanded, setIsMemoryExpanded] = useState(false);

  const scopeLabel =
    effectiveScope === 'couple'
      ? 'Casal'
      : effectiveScope === 'partnerA'
        ? partnerAName
        : partnerBName;

  const isNegativeNet = safeToSpend.rawNetBalanceCents < 0;
  const deficitAbsCents = Math.abs(safeToSpend.rawNetBalanceCents);

  return (
    <BentoCard
      heroGlow={isNegativeNet ? 'coral' : 'lime'}
      className="space-y-5"
    >
      {/* Cabeçalho de Contexto */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <span>Livre para Gastar</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--text-primary)]">{scopeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatFullMonth(targetMonth)}</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Quanto posso gastar hoje sem comprometer nossas contas?
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <JuntoMascot mood={safeToSpend.mascotMood} size="sm" />
          {onOpenDetail && (
            <button
              type="button"
              onClick={onOpenDetail}
              data-testid="hero-open-safe-to-spend-detail"
              className="min-h-[42px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Entender cálculo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onQuickExpense}
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Lançar Gasto</span>
          </button>
        </div>
      </div>

      {/* Número Herói */}
      <div className="space-y-2">
        <p
          data-testid="hero-safe-to-spend"
          className={`font-editorial text-4xl sm:text-[42px] font-bold tracking-tight leading-none tabular-nums junto-mask-reveal ${
            isNegativeNet
              ? 'text-[var(--text-coral)]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          <AnimatedNumberRoll valueCents={safeToSpend.safeToSpendCents} />
        </p>

        {/* Trava Visual de Competência vs. Caixa (Lei #6) */}
        {safeToSpend.pendingShiftsReceivableCents > 0 && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--pop-cobalt)]/35 bg-[var(--pop-cobalt)]/10 px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]">
            <Clock className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
            <span className="tabular-nums">
              +{' '}
              <strong className="text-[var(--pop-cobalt)]">
                {formatBRL(safeToSpend.pendingShiftsReceivableCents)}
              </strong>{' '}
              em plantões aguardando repasse (protegidos fora do caixa livre até
              cair na conta)
            </span>
          </div>
        )}
      </div>

      {/* Banner de Alerta de Estouro (rawNetBalanceCents < 0) */}
      {isNegativeNet && (
        <div
          role="alert"
          className="rounded-2xl border border-[var(--pop-coral)]/50 bg-[#F15B4C]/12 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[var(--pop-coral)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Atenção: déficit projetado de{' '}
                <span className="tabular-nums text-[var(--pop-coral)]">
                  {formatBRL(deficitAbsCents)}
                </span>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Os compromissos protegidos e o consumo do ciclo superam o saldo
                confirmado até o momento.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNavigateToFlow}
            className="min-h-[40px] px-4 rounded-full bg-[#F15B4C] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap cursor-pointer shrink-0"
          >
            <span>Ver onde ajustar no Fluxo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-cards de Apoio */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatPill
          label="Cota Diária Segura"
          value={`${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia`}
          hint={`Pelos próximos ${safeToSpend.daysRemainingInMonth} dias`}
          tone="emerald"
        />
        <StatPill
          label="Receita & Saldo Verificável"
          value={formatBRL(safeToSpend.availableIncomeCents)}
          hint="Saldo inicial + entradas confirmadas"
          tone="cobalt"
        />
        <StatPill
          label="Compromissos Protegidos"
          value={formatBRL(safeToSpend.protectedCommitmentsCents)}
          hint="Fixas pendentes, cofres e agendados"
          tone="marigold"
        />
      </div>

      {/* Acordeão Interativo: Como chegamos nesse valor? */}
      <div className="pt-1 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setIsMemoryExpanded((prev) => !prev)}
          aria-expanded={isMemoryExpanded}
          aria-controls="safe-to-spend-memory-panel"
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] flex items-center justify-between gap-2 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <span>Como chegamos nesse valor?</span>
          {isMemoryExpanded ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          )}
        </button>

        {isMemoryExpanded && (
          <div
            id="safe-to-spend-memory-panel"
            className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-2"
          >
            <ul className="space-y-2">
              {safeToSpend.calculationMemory.map((step) => {
                const isResult = step.group === 'result';
                const isIncome = step.operator === '+';
                return (
                  <li
                    key={step.id}
                    className={`flex items-start justify-between gap-3 text-xs sm:text-sm ${
                      isResult
                        ? 'pt-2.5 mt-1 border-t border-[var(--border-subtle)] font-bold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span
                        className={
                          isResult
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-primary)] font-medium'
                        }
                      >
                        <span
                          className={`inline-block w-4 font-bold tabular-nums ${
                            isResult
                              ? 'text-[var(--text-primary)]'
                              : isIncome
                                ? 'text-[var(--text-emerald)]'
                                : 'text-[var(--text-coral)]'
                          }`}
                        >
                          {step.operator}
                        </span>
                        {step.label}
                      </span>
                      {step.hint && (
                        <p className="text-[11px] text-[var(--text-secondary)] pl-4">
                          {step.hint}
                        </p>
                      )}
                    </div>

                    <span
                      className={`tabular-nums whitespace-nowrap shrink-0 font-bold ${
                        isResult
                          ? isNegativeNet
                            ? 'text-[var(--text-coral)]'
                            : 'text-[var(--text-emerald)]'
                          : isIncome
                            ? 'text-[var(--text-emerald)]'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatBRL(step.amountCents)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </BentoCard>
  );
};
