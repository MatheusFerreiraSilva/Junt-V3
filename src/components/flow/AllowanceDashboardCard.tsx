import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import {
  ALLOWANCE_REFINO_COPY,
  type AllowanceDisplayModel,
} from '../../domain/allowanceViewHelpers';
import { SvgHorizontalComparisonBars } from '../charts/SvgHorizontalComparisonBars';
import { BentoCard } from '../shared/BentoCard';

export interface AllowanceDashboardCardProps {
  model: AllowanceDisplayModel;
  onOpenConfig: () => void;
  onConfirmCloseMonth: () => void;
}

const PILL_BTN =
  'min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer';

export const AllowanceDashboardCard: React.FC<AllowanceDashboardCardProps> = ({
  model,
  onOpenConfig,
  onConfirmCloseMonth,
}) => {
  const [confirmingClose, setConfirmingClose] = useState(false);

  if (model.viewState === 'loading') {
    return (
      <BentoCard data-testid="allowance-dashboard-card" className="space-y-3">
        <div className="h-5 w-44 rounded-lg bg-[var(--bg-surface-elevated)] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="h-24 rounded-2xl bg-[var(--bg-surface-elevated)] animate-pulse" />
          <div className="h-24 rounded-2xl bg-[var(--bg-surface-elevated)] animate-pulse" />
        </div>
        <p className="text-xs text-[var(--text-secondary)]">{ALLOWANCE_REFINO_COPY.loadingLabel}</p>
      </BentoCard>
    );
  }

  if (model.viewState === 'error') {
    return (
      <BentoCard data-testid="allowance-dashboard-card" className="border-[var(--pop-coral)]/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-bold">{ALLOWANCE_REFINO_COPY.errorFallbackTitle}</h2>
            <p className="text-xs text-[var(--text-secondary)]">{model.errorMessage}</p>
          </div>
          <button type="button" onClick={onOpenConfig} data-testid="allowance-open-config-btn" className={PILL_BTN}>
            {ALLOWANCE_REFINO_COPY.configureButton}
          </button>
        </div>
      </BentoCard>
    );
  }

  if (model.viewState === 'off') {
    return (
      <BentoCard data-testid="allowance-dashboard-card" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="w-10 h-10 rounded-2xl bg-[var(--pop-lime)]/18 border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-[var(--text-emerald)]" />
          </span>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-lg font-bold">{ALLOWANCE_REFINO_COPY.offTitle}</h2>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Opcional · Zero impacto no caixa</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              {model.isSolo ? ALLOWANCE_REFINO_COPY.offDescriptionSolo : ALLOWANCE_REFINO_COPY.offDescriptionCouple}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenConfig}
          data-testid="allowance-activate-btn"
          className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 whitespace-nowrap cursor-pointer shrink-0"
        >
          <span>{ALLOWANCE_REFINO_COPY.activateButton}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </BentoCard>
    );
  }

  return (
    <BentoCard
      data-testid="allowance-dashboard-card"
      title={ALLOWANCE_REFINO_COPY.cardTitle}
      subtitle={model.subtitle}
      rightAction={
        <button type="button" onClick={onOpenConfig} data-testid="allowance-open-config-btn" className={PILL_BTN}>
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{ALLOWANCE_REFINO_COPY.configureButton}</span>
        </button>
      }
      className="space-y-4"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bento-subcard p-3.5 space-y-0.5">
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Sobra disponível</span>
          <p data-testid="allowance-available-surplus" className="text-base sm:text-lg font-extrabold tabular-nums">
            {model.availableSurplusFormatted}
          </p>
          <span className="text-[11px] text-[var(--text-secondary)]">Após contas protegidas</span>
        </div>

        <div className="bento-subcard p-3.5 space-y-0.5">
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Mesada ({model.splitModeLabel})</span>
          <p data-testid="allowance-effective-pool" className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-emerald)]">
            {model.effectivePoolFormatted}
          </p>
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            Gasto: {model.totalSpentFormatted} · Resta: {model.totalRemainingFormatted}
          </span>
        </div>

        <div className="bento-subcard p-3.5 space-y-0.5">
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Sobra para {model.destinationMeta.label}</span>
          <p data-testid="allowance-unallocated-surplus" className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--pop-cobalt)]">
            {model.unallocatedSurplusFormatted}
          </p>
          <span className="text-[11px] text-[var(--text-secondary)]">{model.rolloverRuleLabel}</span>
        </div>
      </div>

      {model.hasShortfall && model.shortfallBannerTitle && (
        <div role="status" data-testid="allowance-shortfall-banner" className="rounded-2xl border border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/12 px-4 py-3 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">{model.shortfallBannerTitle}</p>
            <p className="text-[var(--text-secondary)] tabular-nums">{model.shortfallBannerDetail}</p>
          </div>
        </div>
      )}

      {model.viewState === 'empty_surplus' ? (
        <div data-testid="allowance-empty-surplus" className="bento-subcard p-5 text-center space-y-2">
          <p className="text-sm font-bold">{ALLOWANCE_REFINO_COPY.emptySurplusTitle}</p>
          <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto">{ALLOWANCE_REFINO_COPY.emptySurplusBody}</p>
        </div>
      ) : (
        <>
          <div className={`grid grid-cols-1 ${model.partnerCards.length > 1 ? 'md:grid-cols-2' : ''} gap-3`}>
            {model.partnerCards.map((p) => {
              const barCls = p.tone === 'over' ? 'bg-[var(--pop-coral)]' : p.tone === 'watch' ? 'bg-[var(--pop-marigold)]' : 'bg-[var(--pop-emerald)]';
              const txtCls = p.tone === 'over' ? 'text-[var(--text-coral)]' : p.tone === 'watch' ? 'text-[var(--text-marigold)]' : 'text-[var(--text-emerald)]';
              return (
                <div key={p.partnerId} data-testid={`allowance-partner-card-${p.partnerId}`} className="bento-subcard p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{p.firstName}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        Cota: {p.allocatedFormatted}{p.carryoverInCents > 0 ? ` + acum. ${p.carryoverInFormatted}` : ''}
                      </p>
                    </div>
                    <span className={`text-xs font-bold tabular-nums whitespace-nowrap ${txtCls}`}>{p.statusLabel}</span>
                  </div>
                  <div role="progressbar" aria-valuenow={Math.round(p.progressBarPercent)} aria-valuemin={0} aria-valuemax={100} aria-label={`Uso da mesada de ${p.firstName}`} className="h-2.5 w-full rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-300 ${barCls}`} style={{ width: `${p.progressBarPercent}%` }} />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-xs tabular-nums text-[var(--text-secondary)]">
                    <span>Gasto: <strong className="text-[var(--text-primary)]">{p.spentFormatted}</strong></span>
                    <span>Disponível: {p.availableBudgetFormatted}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <SvgHorizontalComparisonBars
            ariaLabel="Comparativo da mesada e sobra do mês"
            items={model.chartItems}
            actualCaption="Alocado/Gasto"
            targetCaption="Referência"
            testId="allowance-svg-bars"
            scalePerRow
          />
        </>
      )}

      <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)] max-w-xl">
          <ShieldCheck className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[var(--text-primary)]">{ALLOWANCE_REFINO_COPY.antiDoubleCountingTitle}:</strong>{' '}
            {model.antiDoubleCountingNote}
          </p>
        </div>

        {!confirmingClose ? (
          <button type="button" onClick={() => setConfirmingClose(true)} data-testid="allowance-close-month-trigger" className={PILL_BTN}>
            <CalendarCheck className="w-4 h-4 text-[var(--pop-cobalt)]" />
            <span>{ALLOWANCE_REFINO_COPY.closeMonthButton}</span>
          </button>
        ) : (
          <div data-testid="allowance-close-month-confirm-box" className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-3 py-1.5">
            <span className="text-xs font-semibold">{ALLOWANCE_REFINO_COPY.confirmCloseMonthTitle}</span>
            <button
              type="button"
              onClick={() => { onConfirmCloseMonth(); setConfirmingClose(false); }}
              data-testid="allowance-close-month-confirm-btn"
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{ALLOWANCE_REFINO_COPY.confirmCloseMonthButton}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmingClose(false)}
              className="min-h-[38px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              {ALLOWANCE_REFINO_COPY.cancelButton}
            </button>
          </div>
        )}
      </div>
    </BentoCard>
  );
};
