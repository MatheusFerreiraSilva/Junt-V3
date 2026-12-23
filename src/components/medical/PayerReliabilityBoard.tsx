import React, { useMemo, useState } from 'react';
import { AlertCircle, Building2, Clock, FileText, Lock, ShieldAlert } from 'lucide-react';
import {
  filterPayerReliabilityCards,
  PAYER_FILTER_OPTIONS,
  PAYER_RELIABILITY_REFINO_COPY,
  type PayerFilterTab,
  type PayerReliabilityCardModel,
  type PayerTone,
} from '../../domain/payerReliabilityViewHelpers';
import { BentoCard } from '../shared/BentoCard';

export interface PayerReliabilityBoardProps {
  cards: readonly PayerReliabilityCardModel[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onOpenCollectionDossier: (payerKey: string) => void;
  onNavigateToShifts?: () => void;
}

const TONE_BADGE: Record<PayerTone, string> = {
  emerald: 'bg-[#10B981]/15 text-[#047857] dark:text-[#34D399]',
  marigold: 'bg-[#F9C846]/25 text-[#92400E] dark:text-[#FCD34D]',
  coral: 'bg-[#F15B4C]/15 text-[var(--text-coral)]',
  neutral: 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
};

const ELEV = 'border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]';
const TXT_P = 'text-[var(--text-primary)]';
const TXT_S = 'text-[var(--text-secondary)]';
const TAB_CLS = 'min-h-[44px] px-3.5 rounded-full text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer';

export const PayerReliabilityBoard: React.FC<PayerReliabilityBoardProps> = ({
  cards,
  isLoading = false,
  errorMessage = null,
  onRetry,
  onOpenCollectionDossier,
  onNavigateToShifts,
}) => {
  const [filter, setFilter] = useState<PayerFilterTab>('all');

  const counts = useMemo(
    () => ({
      all: cards.length,
      overdue: cards.filter((c) => c.hasOverdue).length,
      attention_risk: cards.filter((c) => c.tier === 'watch' || c.tier === 'risk' || c.hasOverdue).length,
      insufficient: cards.filter((c) => !c.hasSufficientHistory).length,
    }),
    [cards],
  );

  const visibleCards = useMemo(
    () => filterPayerReliabilityCards(cards, filter),
    [cards, filter],
  );

  const overduePayersCount = useMemo(
    () => cards.filter((c) => c.hasOverdue).length,
    [cards],
  );

  if (isLoading) {
    return (
      <BentoCard data-testid="payer-board-loading" className="space-y-4">
        <div>
          <h3 className={`font-editorial text-xl font-bold ${TXT_P}`}>{PAYER_RELIABILITY_REFINO_COPY.loadingTitle}</h3>
          <p className={`text-xs ${TXT_S}`}>{PAYER_RELIABILITY_REFINO_COPY.loadingDescription}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-hidden="true">
          <div className={`h-36 rounded-2xl ${ELEV}`} />
          <div className={`h-36 rounded-2xl ${ELEV}`} />
        </div>
      </BentoCard>
    );
  }

  if (errorMessage) {
    return (
      <BentoCard data-testid="payer-board-error" className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[var(--text-coral)] shrink-0 mt-0.5" />
        <div className="space-y-1 flex-1 min-w-0">
          <h3 className={`font-editorial text-lg font-bold ${TXT_P}`}>{PAYER_RELIABILITY_REFINO_COPY.errorTitle}</h3>
          <p className={`text-xs ${TXT_S}`}>{errorMessage}</p>
        </div>
        {onRetry && (
          <button type="button" onClick={onRetry} className={`min-h-[44px] px-4 rounded-full text-xs font-bold ${ELEV} ${TXT_P} cursor-pointer shrink-0`}>
            Tentar novamente
          </button>
        )}
      </BentoCard>
    );
  }

  if (cards.length === 0) {
    return (
      <BentoCard data-testid="payer-board-empty" className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 max-w-xl">
          <div className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${TXT_S}`}>
            <Building2 className="w-4 h-4 text-[var(--pop-cobalt)]" />
            <span>{PAYER_RELIABILITY_REFINO_COPY.boardTitle}</span>
          </div>
          <h3 className={`font-editorial text-xl font-bold ${TXT_P}`}>{PAYER_RELIABILITY_REFINO_COPY.emptyTitle}</h3>
          <p className={`text-xs ${TXT_S}`}>{PAYER_RELIABILITY_REFINO_COPY.emptyDescription}</p>
        </div>
        {onNavigateToShifts && (
          <button type="button" onClick={onNavigateToShifts} className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold hover:brightness-95 cursor-pointer">
            Ir para agenda de plantões
          </button>
        )}
      </BentoCard>
    );
  }

  return (
    <BentoCard data-testid="payer-reliability-board" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${TXT_S}`}>
            <Building2 className="w-4 h-4 text-[var(--pop-cobalt)]" />
            <span>{PAYER_RELIABILITY_REFINO_COPY.boardTitle}</span>
          </div>
          <p className={`text-xs max-w-2xl ${TXT_S}`}>{PAYER_RELIABILITY_REFINO_COPY.boardSubtitle}</p>
        </div>
        <div className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-semibold ${ELEV} ${TXT_S}`}>
          <Lock className="w-3.5 h-3.5 text-[var(--pop-cobalt)] shrink-0" />
          <span>{PAYER_RELIABILITY_REFINO_COPY.sacredNote}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtrar pagadores">
        {PAYER_FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`payer-filter-${opt.id}`}
              onClick={() => setFilter(opt.id)}
              className={`${TAB_CLS} ${active ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]' : `${ELEV} ${TXT_S} hover:text-[var(--text-primary)]`}`}
            >
              <span>{opt.label}</span>
              <span className="tabular-nums opacity-80">({counts[opt.id]})</span>
            </button>
          );
        })}
      </div>

      {visibleCards.length === 0 ? (
        <div data-testid="payer-filter-empty" className={`rounded-2xl p-5 text-center space-y-2 ${ELEV}`}>
          <p className={`text-sm font-semibold ${TXT_P}`}>Nenhum pagador nesta seleção agora.</p>
          <button type="button" onClick={() => setFilter('all')} className={`min-h-[44px] px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-bold ${TXT_P} cursor-pointer`}>
            Ver todos os pagadores ({cards.length})
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleCards.map((card) => (
            <div key={card.payerKey} data-testid={`payer-card-${card.payerKey}`} className={`rounded-2xl p-4 flex flex-col justify-between gap-3.5 ${ELEV}`}>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <h4 className={`font-editorial text-lg font-bold truncate ${TXT_P}`}>{card.displayName}</h4>
                    <p className={`text-[11px] ${TXT_S}`}>
                      {card.confidenceLabel} · <span className="tabular-nums">{card.totalShiftsCount} {card.totalShiftsCount === 1 ? 'plantão' : 'plantões'}</span>
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 whitespace-nowrap ${TONE_BADGE[card.tone]}`}>
                    {card.tierLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-[11px]">
                  <div className="min-w-0">
                    <p className={`${TXT_S} truncate`}>{PAYER_RELIABILITY_REFINO_COPY.punctualityLabel}</p>
                    <p className={`font-bold tabular-nums mt-0.5 ${TXT_P}`}>
                      {card.hasSufficientHistory ? card.onTimeRateLabel : PAYER_RELIABILITY_REFINO_COPY.initialSampleLabel}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className={`${TXT_S} truncate`}>{PAYER_RELIABILITY_REFINO_COPY.averageDelayLabel}</p>
                    <p className={`font-bold tabular-nums mt-0.5 ${TXT_P}`}>{card.averageDelayLabel}</p>
                  </div>
                  <div className="min-w-0">
                    <p className={`${TXT_S} truncate`}>{PAYER_RELIABILITY_REFINO_COPY.maxDelayLabel}</p>
                    <p className={`font-bold tabular-nums mt-0.5 ${TXT_P}`}>{card.maxDelayLabel}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1.5 min-w-0">
                    {card.hasOverdue
                      ? <ShieldAlert className="w-4 h-4 text-[var(--text-coral)] shrink-0" />
                      : <Clock className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />}
                    <span className={TXT_S}>
                      {card.hasOverdue ? `${PAYER_RELIABILITY_REFINO_COPY.overdueLabel}:` : `${PAYER_RELIABILITY_REFINO_COPY.onTimeReceivableLabel}:`}
                    </span>
                    <span className={`font-bold tabular-nums ${card.hasOverdue ? 'text-[var(--text-coral)]' : TXT_P}`}>
                      {card.hasOverdue ? card.overdueOpenFormatted : card.totalOpenFormatted}
                    </span>
                  </div>
                  {card.hasSufficientHistory && (
                    <span className={`text-[11px] tabular-nums ${TXT_S}`}>
                      {PAYER_RELIABILITY_REFINO_COPY.medianDelayLabel}: {card.medianDelayLabel}
                    </span>
                  )}
                </div>

                <p className={`text-[11px] leading-relaxed ${TXT_S}`}>{card.statusSummaryText}</p>
              </div>

              {card.canOpenCollectionDossier && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-semibold tabular-nums ${TXT_S}`}>Aberto total: {card.totalOpenFormatted}</span>
                  <button
                    type="button"
                    data-testid={`open-dossier-btn-${card.payerKey}`}
                    onClick={() => onOpenCollectionDossier(card.payerKey)}
                    className={`min-h-[44px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--pop-lime)] hover:text-[#141518] hover:border-transparent text-xs font-bold ${TXT_P} inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{PAYER_RELIABILITY_REFINO_COPY.openCollectionButton}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {overduePayersCount > 0 && (
        <p className={`text-[11px] tabular-nums ${TXT_S}`}>
          Total em atraso entre pagadores: <strong className="text-[var(--text-coral)]">{overduePayersCount} {overduePayersCount === 1 ? 'pagador' : 'pagadores'}</strong> · Não entra no livre para gastar.
        </p>
      )}
    </BentoCard>
  );
};
