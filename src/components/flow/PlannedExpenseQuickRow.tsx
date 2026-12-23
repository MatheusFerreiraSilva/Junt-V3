import React, { useState } from 'react';
import { Check, CheckCircle2, Edit3, RotateCcw, SkipForward, X } from 'lucide-react';
import type { PlannedExpenseRowModel } from '../../domain/spendingTruthViewHelpers';
import type { Cents } from '../../types/finance';
import { formatBRL, parseBRLInput } from '../../utils/currency';

export interface PlannedExpenseQuickRowProps {
  row: PlannedExpenseRowModel;
  onConfirmRealValue: (row: PlannedExpenseRowModel, confirmedCents: Cents) => void;
  onSkipMonth: (row: PlannedExpenseRowModel) => void;
  onUndoSkip: (row: PlannedExpenseRowModel) => void;
}

export const PlannedExpenseQuickRow: React.FC<PlannedExpenseQuickRowProps> = ({
  row,
  onConfirmRealValue,
  onSkipMonth,
  onUndoSkip,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const openEditor = () => {
    const initialCents =
      row.confirmedAmountCents !== null
        ? row.confirmedAmountCents
        : row.estimatedAmountCents;
    setAmountInput(formatBRL(initialCents, { showSymbol: false }));
    setInputError(null);
    setIsEditing(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCents = parseBRLInput(amountInput);
    if (!Number.isFinite(parsedCents) || parsedCents < 0) {
      setInputError('Informe um valor válido em reais.');
      return;
    }
    onConfirmRealValue(row, parsedCents);
    setIsEditing(false);
    setInputError(null);
  };

  const statusTextClass =
    row.status === 'confirmed'
      ? 'text-[var(--text-emerald)]'
      : row.status === 'skipped'
        ? 'text-[var(--text-secondary)]'
        : 'text-[var(--text-marigold)]';

  const deltaTextClass =
    row.deltaDirection === 'higher'
      ? 'text-[var(--text-coral)]'
      : row.deltaDirection === 'lower'
        ? 'text-[var(--text-emerald)]'
        : 'text-[var(--text-secondary)]';

  return (
    <li
      data-testid={`planned-expense-row-${row.ruleId}`}
      className={`bento-subcard px-3.5 py-3 space-y-2.5 ${
        row.status === 'skipped' ? 'opacity-75' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)] truncate">
              {row.title}
            </span>
            <span
              data-testid={`planned-expense-status-${row.ruleId}`}
              className={`text-xs font-bold inline-flex items-center gap-1 ${statusTextClass}`}
            >
              {row.status === 'confirmed' && <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{row.statusLabel}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>{row.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span>Valor previsto: {row.estimatedFormatted}</span>
            {row.status === 'confirmed' && (
              <>
                <span aria-hidden="true">·</span>
                <strong className="text-[var(--text-primary)]">
                  Valor confirmado: {row.confirmedFormatted}
                </strong>
              </>
            )}
          </div>

          <p className={`text-xs font-semibold tabular-nums ${deltaTextClass}`}>
            {row.status === 'confirmed'
              ? `Diferença do previsto: ${row.deltaHelperText}`
              : row.deltaHelperText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {row.status === 'skipped' ? (
            <button
              type="button"
              onClick={() => onUndoSkip(row)}
              data-testid={`planned-undo-skip-${row.ruleId}`}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{row.skipButtonLabel}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={openEditor}
                data-testid={`planned-confirm-btn-${row.ruleId}`}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  row.status === 'confirmed'
                    ? 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    : 'bg-[var(--pop-lime)] text-[#141518] hover:brightness-95'
                }`}
              >
                {row.status === 'confirmed' ? (
                  <Edit3 className="w-3.5 h-3.5" />
                ) : (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
                <span>{row.confirmButtonLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => onSkipMonth(row)}
                data-testid={`planned-skip-btn-${row.ruleId}`}
                className="min-h-[40px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>{row.skipButtonLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isEditing && (
        <form
          onSubmit={handleSave}
          data-testid={`planned-confirm-form-${row.ruleId}`}
          className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2"
        >
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <span>Valor real pago (R$):</span>
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (inputError) setInputError(null);
              }}
              data-testid={`planned-confirm-input-${row.ruleId}`}
              className="w-32 min-h-[40px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--pop-lime)] text-xs font-bold text-[var(--text-primary)] tabular-nums"
              autoFocus
            />
          </label>
          <button
            type="submit"
            data-testid={`planned-confirm-save-${row.ruleId}`}
            className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Salvar valor</span>
          </button>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            aria-label="Cancelar confirmação de valor real"
            className="min-h-[40px] min-w-[40px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          {inputError && (
            <p className="w-full text-xs text-[var(--text-coral)] font-semibold">
              {inputError}
            </p>
          )}
        </form>
      )}
    </li>
  );
};
