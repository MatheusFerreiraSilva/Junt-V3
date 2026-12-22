import React from 'react';
import { Landmark, Plus, Trash2, Wand2 } from 'lucide-react';
import { buildSplitEditorSummary } from '../../domain/familyPoolViewHelpers';
import type { BankAccount, Cents } from '../../types/finance';
import { formatBRL, parseBRLInput, safeSub } from '../../utils/currency';

export interface SplitPaymentDraftLeg {
  id: string;
  accountId: string;
  rawAmount: string;
}

export interface SplitPaymentEditorProps {
  totalAmountCents: Cents;
  accounts: BankAccount[];
  legs: SplitPaymentDraftLeg[];
  modeLabel?: 'expense' | 'income';
  onChange: (nextLegs: SplitPaymentDraftLeg[]) => void;
}

export const SplitPaymentEditor: React.FC<SplitPaymentEditorProps> = ({
  totalAmountCents,
  accounts,
  legs,
  modeLabel = 'expense',
  onChange,
}) => {
  const validAccountIds = React.useMemo(
    () => new Set(accounts.map((a) => a.id)),
    [accounts],
  );

  const parsedLegs = React.useMemo(
    () =>
      legs.map((leg) => ({
        accountId: leg.accountId,
        amountCents: Math.max(0, parseBRLInput(leg.rawAmount)),
      })),
    [legs],
  );

  const summary = React.useMemo(
    () =>
      buildSplitEditorSummary(totalAmountCents, parsedLegs, validAccountIds),
    [parsedLegs, totalAmountCents, validAccountIds],
  );

  const handleLegAccountChange = (id: string, accountId: string) => {
    onChange(legs.map((leg) => (leg.id === id ? { ...leg, accountId } : leg)));
  };

  const handleLegAmountChange = (id: string, rawAmount: string) => {
    onChange(legs.map((leg) => (leg.id === id ? { ...leg, rawAmount } : leg)));
  };

  const handleAddLeg = () => {
    const usedIds = new Set(legs.map((l) => l.accountId));
    const nextAccount =
      accounts.find((a) => !usedIds.has(a.id))?.id ?? accounts[0]?.id ?? '';
    onChange([
      ...legs,
      {
        id: `bank_leg_${Date.now()}_${legs.length}`,
        accountId: nextAccount,
        rawAmount: '',
      },
    ]);
  };

  const handleRemoveLeg = (id: string) => {
    if (legs.length <= 2) return;
    onChange(legs.filter((leg) => leg.id !== id));
  };

  const handleFillRemainderLast = () => {
    if (legs.length === 0) return;
    const sumBeforeLast = legs
      .slice(0, -1)
      .reduce((acc, item) => acc + Math.max(0, parseBRLInput(item.rawAmount)), 0);
    const remainder = Math.max(0, safeSub(totalAmountCents, sumBeforeLast));
    const lastId = legs[legs.length - 1].id;
    onChange(
      legs.map((leg) =>
        leg.id === lastId
          ? { ...leg, rawAmount: (remainder / 100).toFixed(2).replace('.', ',') }
          : leg,
      ),
    );
  };

  return (
    <div
      data-testid="split-payment-editor"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
          <Landmark className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
          <span>
            {modeLabel === 'income'
              ? 'Divisão entre bancos (onde entrou)'
              : 'Divisão entre bancos (de onde saiu)'}
          </span>
        </span>
        <span
          data-testid="split-payment-status"
          className={`text-xs font-bold tabular-nums ${
            summary.isBalanced
              ? 'text-[var(--text-emerald)]'
              : 'text-[var(--text-coral)]'
          }`}
        >
          {summary.statusLabel}
        </span>
      </div>

      <div className="space-y-2">
        {legs.map((leg, idx) => (
          <div
            key={leg.id}
            className="grid grid-cols-12 gap-2 items-center"
          >
            <select
              aria-label={`Banco da parte ${idx + 1}`}
              value={leg.accountId}
              onChange={(e) => handleLegAccountChange(leg.id, e.target.value)}
              className="col-span-6 min-h-[44px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)]"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              inputMode="decimal"
              aria-label={`Valor no banco ${idx + 1}`}
              value={leg.rawAmount}
              onChange={(e) => handleLegAmountChange(leg.id, e.target.value)}
              placeholder="0,00"
              className="col-span-4 min-h-[44px] px-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold tabular-nums text-[var(--text-primary)]"
            />

            <button
              type="button"
              onClick={() => handleRemoveLeg(leg.id)}
              disabled={legs.length <= 2}
              aria-label={`Remover banco ${idx + 1}`}
              className="col-span-2 min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-coral)] disabled:opacity-35 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddLeg}
            data-testid="split-payment-add-leg-btn"
            className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-[var(--pop-cobalt)] hover:bg-[var(--bg-surface)] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar banco</span>
          </button>

          {!summary.isBalanced && totalAmountCents > 0 && (
            <button
              type="button"
              onClick={handleFillRemainderLast}
              data-testid="split-payment-fill-remainder-btn"
              className="min-h-[44px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 text-[var(--pop-lime)]" />
              <span>Preencher restante</span>
            </button>
          )}
        </div>

        <span className="text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
          Alocado: {formatBRL(summary.allocatedCents)} /{' '}
          {formatBRL(summary.totalAmountCents)}
        </span>
      </div>
    </div>
  );
};
