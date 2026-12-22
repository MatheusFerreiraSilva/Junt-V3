import React from 'react';
import { Award, Calendar, X } from 'lucide-react';
import {
  formatMonthKeyHuman,
  generateCoffeeRitualWhatsAppText,
} from '../../../domain/coffeeRitualHelpers';
import type {
  MonthlyClosingRecord,
  ProfileMode,
  SplitRuleMode,
} from '../../../types/finance';
import { formatBRL } from '../../../utils/currency';

export interface ClosedSeasonsHistoryDrawerProps {
  closings: MonthlyClosingRecord[];
  householdName: string;
  profileMode: ProfileMode;
  splitRuleMode?: SplitRuleMode;
  onClose: () => void;
  onReviewLetter: (letterText: string, label: string) => void;
}

export const ClosedSeasonsHistoryDrawer: React.FC<
  ClosedSeasonsHistoryDrawerProps
> = ({
  closings,
  householdName,
  profileMode,
  splitRuleMode,
  onClose,
  onReviewLetter,
}) => {
  return (
    <div
      data-testid="coffee-history-panel"
      className="space-y-4 junto-focus-pull-enter"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
            Temporadas fechadas
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Arquivo de ciclos selados pelo Ritual do Café
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Voltar ao Ritual do Café"
          className="min-h-[38px] min-w-[38px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {closings.length === 0 ? (
        <div
          data-testid="coffee-history-empty"
          className="bento-subcard p-6 text-center space-y-2"
        >
          <Calendar className="w-6 h-6 text-[var(--text-marigold)] mx-auto" />
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Seu primeiro café ainda vem por aí
          </p>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            Quando você selar o primeiro mês entre os dias 25 e 5, a carta e o
            marco ficam guardados aqui.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {closings.map((rec) => {
            const label = `${formatMonthKeyHuman(rec.closedMonthKey)} → ${formatMonthKeyHuman(rec.targetMonthKey)}`;
            const letter = generateCoffeeRitualWhatsAppText({
              closedMonthKey: rec.closedMonthKey,
              targetMonthKey: rec.targetMonthKey,
              householdName,
              profileMode,
              isPreview: false,
              realInflowsCents: rec.essentialCommitmentsTotalCents + rec.variableAllowancePoolCents + rec.carryoverCents,
              realOutflowsCents: rec.essentialCommitmentsTotalCents + rec.variableAllowancePoolCents,
              netSavedCents: rec.carryoverCents,
              carryoverRouting: rec.carryoverRouting,
              routedToWealthCents: rec.investedAmountCents,
              cashKeptCents: Math.max(0, rec.carryoverCents - rec.investedAmountCents),
              savedFromImpulseTotalCents: 0,
              coupleBalanceCents: 0,
              coupleAction: 'carry_to_next_month',
              elasticityMode: rec.elasticityMode ?? 'balanced_50_50',
              intentionNote: rec.intentionNote,
              splitRuleMode,
            });
            return (
              <li
                key={rec.id}
                className="bento-subcard p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[var(--text-marigold)] shrink-0" />
                    <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                      {label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Guardado: {formatBRL(rec.investedAmountCents)} · Sobra:{' '}
                    {formatBRL(rec.carryoverCents)}
                  </p>
                  {rec.intentionNote && (
                    <p className="text-[11px] italic text-[var(--text-secondary)] truncate max-w-xs">
                      &ldquo;{rec.intentionNote}&rdquo;
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onReviewLetter(letter, label)}
                  className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  Rever resumo
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
