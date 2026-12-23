import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import type {
  InvoiceReserveChoiceOption,
  InvoiceReserveDisplayModel,
} from '../../domain/spendingTruthViewHelpers';
import type { Cents, InvoiceReserveMode } from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface InvoiceReserveVaultCardProps {
  model: InvoiceReserveDisplayModel;
  onSelectReserveOption: (option: InvoiceReserveChoiceOption) => void;
  onAdjustCardReserve?: (
    creditCardId: string,
    mode: InvoiceReserveMode,
    amountCents: Cents,
  ) => void;
}

export const InvoiceReserveVaultCard: React.FC<
  InvoiceReserveVaultCardProps
> = ({ model, onSelectReserveOption, onAdjustCardReserve }) => {
  if (model.state === 'loading') {
    return (
      <BentoCard title="Guardado para fatura" subtitle="Carregando cobertura da fatura...">
        <div data-testid="invoice-reserve-loading" className="animate-pulse space-y-2">
          <div className="h-12 rounded-2xl bg-[var(--bg-surface-elevated)]" />
          <div className="h-20 rounded-2xl bg-[var(--bg-surface-elevated)]" />
        </div>
      </BentoCard>
    );
  }

  if (model.state === 'error') {
    return (
      <BentoCard title="Guardado para fatura">
        <div
          role="alert"
          data-testid="invoice-reserve-error"
          className="rounded-2xl border border-[var(--pop-coral)]/40 bg-[#F15B4C]/10 p-4 flex items-start gap-2 text-xs text-[var(--text-primary)]"
        >
          <AlertCircle className="w-4 h-4 text-[var(--text-coral)] shrink-0 mt-0.5" />
          <span>{model.errorMessage ?? 'Erro ao carregar guardado para fatura.'}</span>
        </div>
      </BentoCard>
    );
  }

  const badgeTone = {
    covered: 'text-[var(--text-emerald)]',
    excess: 'text-[var(--text-coral)]',
    shortfall: 'text-[var(--text-coral)]',
    partial: 'text-[var(--text-marigold)]',
    off: 'text-[var(--text-secondary)]',
    empty: 'text-[var(--text-secondary)]',
  }[model.statusTone];

  return (
    <BentoCard
      title="Guardado para fatura"
      subtitle="Acompanhe o valor separado sem contar duas vezes no cálculo do mês"
      rightAction={
        <span data-testid="invoice-reserve-status-headline" className={`text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${badgeTone}`}>
          {model.statusTone === 'covered' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
          <span>{model.statusHeadline}</span>
        </span>
      }
      className="space-y-4"
    >
      {model.state === 'empty' ? (
        <div data-testid="invoice-reserve-empty" className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-1.5">
          <p className="text-sm font-bold text-[var(--text-primary)]">Nenhuma fatura aberta neste ciclo</p>
          <p className="text-xs text-[var(--text-secondary)]">Ao lançar compras no crédito, escolha guardar só as compras à vista ou a fatura aberta inteira.</p>
        </div>
      ) : (
        <div data-testid="invoice-reserve-card" className="space-y-4">
          <div role="group" aria-label="Modo de separação guardado para fatura" className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
            {model.options.map((opt) => {
              const selected = model.activeOption === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectReserveOption(opt)}
                  aria-pressed={selected}
                  data-testid={`invoice-reserve-mode-${opt.id}`}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-center ${selected ? 'bg-[var(--pop-lime)] text-[#141518] font-bold' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'}`}
                >
                  <span className="text-xs font-bold leading-tight">{opt.label}</span>
                  <span className={`text-[11px] tabular-nums ${selected ? 'text-[#141518]/80' : 'text-[var(--text-secondary)]'}`}>
                    {opt.id === 'off' ? 'R$ 0,00' : opt.targetFormatted}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: 'Guardado para fatura', value: model.effectiveSavedFormatted, sub: `${model.coveragePercent}% da fatura aberta`, cls: 'text-[var(--text-emerald)]', tid: 'invoice-reserve-saved-amount' },
              { label: 'Falta cobrir na fatura', value: model.remainingToCoverFormatted, sub: `Fatura aberta: ${model.totalOpenInvoiceFormatted}`, cls: model.remainingToCoverCents > 0 ? 'text-[var(--text-marigold)]' : 'text-[var(--text-primary)]', tid: 'invoice-reserve-remaining-amount' },
              { label: model.hasExcessToRelease ? 'Excesso para liberar' : 'Compras à vista (1/1)', value: model.hasExcessToRelease ? model.excessToReleaseFormatted : model.spotCreditFormatted, sub: model.hasExcessToRelease ? 'Acima da fatura atual' : 'Referência à vista', cls: model.hasExcessToRelease ? 'text-[var(--text-coral)]' : 'text-[var(--text-primary)]', tid: 'invoice-reserve-excess-or-spot' },
            ].map((kpi) => (
              <div key={kpi.tid} className="bento-subcard p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">{kpi.label}</span>
                <p data-testid={kpi.tid} className={`text-lg font-bold tabular-nums ${kpi.cls}`}>{kpi.value}</p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {model.shortfallWarningText && (
            <div role="alert" data-testid="invoice-reserve-shortfall-warning" className="rounded-xl border border-[var(--pop-marigold)]/40 bg-[var(--pop-marigold)]/12 px-3 py-2 flex items-start gap-2 text-xs text-[var(--text-primary)] tabular-nums">
              <AlertTriangle className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
              <span>{model.shortfallWarningText}</span>
            </div>
          )}

          {model.excessWarningText && (
            <div data-testid="invoice-reserve-excess-warning" className="rounded-xl border border-[var(--pop-coral)]/40 bg-[#F15B4C]/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-primary)] tabular-nums">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-[var(--text-coral)] shrink-0 mt-0.5" />
                <span>{model.excessWarningText}</span>
              </div>
              <button
                type="button"
                onClick={() => onSelectReserveOption(model.totalOpenInvoiceCents > 0 ? model.options[2] : model.options[0])}
                data-testid="invoice-reserve-release-excess-btn"
                className="min-h-[36px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] font-bold cursor-pointer shrink-0"
              >
                {model.totalOpenInvoiceCents > 0 ? 'Ajustar à fatura' : 'Zerar reserva'}
              </button>
            </div>
          )}

          {model.selectedCardId === 'all' && model.cardRows.length > 1 && (
            <ul className="space-y-1.5">
              {model.cardRows.map((c) => (
                <li key={c.creditCardId} className="bento-subcard px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--text-primary)] truncate">{c.cardName}</p>
                    <p className="text-[var(--text-secondary)]">{formatBRL(c.effectiveSavedCents)} de {formatBRL(c.totalOpenInvoiceCents)} ({c.coveragePercent}%)</p>
                  </div>
                  {onAdjustCardReserve && c.excessToReleaseCents > 0 && (
                    <button
                      type="button"
                      onClick={() => onAdjustCardReserve(c.creditCardId, c.totalOpenInvoiceCents > 0 ? 'full' : 'off', c.totalOpenInvoiceCents)}
                      className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] font-bold cursor-pointer"
                    >
                      Liberar {formatBRL(c.excessToReleaseCents)}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
            <span>{model.antiDoubleCountingNote}</span>
          </p>
        </div>
      )}
    </BentoCard>
  );
};
