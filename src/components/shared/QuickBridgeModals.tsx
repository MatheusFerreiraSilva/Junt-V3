import React, { useEffect, useState } from 'react';
import { Coffee, FlaskConical, Scale, X } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { simulateWhatIfScenario } from '../../domain/whatIfSandboxEngine';
import { formatBRL, parseBRLInput } from '../../utils/currency';

export const QuickBridgeModals: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    activeSuperTab,
    activeSubModule,
    activeViewMode,
    openSubModule,
    targetMonth,
    referenceDate,
    isClosingRitualOpen,
    setClosingRitualOpen,
    isWhatIfDrawerOpen,
    setWhatIfDrawerOpen,
    reconcilingAccountId,
    setReconcilingAccountId,
  } = useFinanceUI();
  const { calibrateAccountRealBalance } = useFinanceActions();

  const [reconcileInput, setReconcileInput] = useState('0,00');
  const [whatIfDraftAmount, setWhatIfDraftAmount] = useState('1200,00');
  const [whatIfMode, setWhatIfMode] = useState<'extra_income' | 'add_purchase'>(
    'add_purchase',
  );

  const isInlineReconcileScreenActive =
    activeViewMode === 'module' &&
    activeSuperTab === 'operations' &&
    activeSubModule === 'budgets_rollover';

  const reconcilingAccount =
    reconcilingAccountId && !isInlineReconcileScreenActive
      ? state.accounts.find((a) => a.id === reconcilingAccountId) ?? null
      : null;

  useEffect(() => {
    if (reconcilingAccount) {
      setReconcileInput(
        (reconcilingAccount.currentBalanceCents / 100)
          .toFixed(2)
          .replace('.', ','),
      );
    }
  }, [reconcilingAccount]);

  useEffect(() => {
    if (!isClosingRitualOpen && !isWhatIfDrawerOpen && !reconcilingAccount) {
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (reconcilingAccount) {
        setReconcilingAccountId(null);
      } else if (isWhatIfDrawerOpen) {
        setWhatIfDrawerOpen(false);
      } else if (isClosingRitualOpen) {
        setClosingRitualOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [
    isClosingRitualOpen,
    isWhatIfDrawerOpen,
    reconcilingAccount,
    setClosingRitualOpen,
    setReconcilingAccountId,
    setWhatIfDrawerOpen,
  ]);

  const whatIfPreview = isWhatIfDrawerOpen
    ? simulateWhatIfScenario({
        state,
        baselineSnapshot: snapshot,
        targetMonth,
        referenceDate,
        draft: {
          extraShiftsCount: whatIfMode === 'extra_income' ? 1 : 0,
          extraShiftNetCents:
            whatIfMode === 'extra_income'
              ? Math.max(0, parseBRLInput(whatIfDraftAmount))
              : 0,
          newMonthlyFixedExpenseCents:
            whatIfMode === 'add_purchase'
              ? Math.max(0, parseBRLInput(whatIfDraftAmount))
              : 0,
        },
      })
    : null;

  const isMedicalMode = state.household.profileMode === 'medical_shift';

  return (
    <>
      {isClosingRitualOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coffee-ritual-preview-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setClosingRitualOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#F9C846]/20 text-[var(--text-marigold)] flex items-center justify-center shrink-0">
                  <Coffee className="w-5 h-5" />
                </span>
                <div>
                  <h2
                    id="coffee-ritual-preview-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Ritual do Café — Fechamento de Ciclo
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {snapshot.closingEligibility.windowLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setClosingRitualOpen(false)}
                aria-label="Fechar Ritual do Café"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Ciclo sugerido
                </span>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {snapshot.closingEligibility.suggestedClosedMonthKey} →{' '}
                  {snapshot.closingEligibility.suggestedTargetMonthKey}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Chão de Investimento
                </span>
                <p className="text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                  {snapshot.rolloverSummary.elasticity.effectiveInvestmentPercent}% ·{' '}
                  {formatBRL(
                    snapshot.rolloverSummary.elasticity
                      .executableInvestmentNowCents,
                  )}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {snapshot.rolloverSummary.elasticity.explanation}
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setClosingRitualOpen(false);
                  openSubModule('wealth', 'windfall');
                }}
                className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                Ver Destino de Sobras
              </button>
              <button
                type="button"
                onClick={() => setClosingRitualOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {isWhatIfDrawerOpen && whatIfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatif-sandbox-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setWhatIfDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#10B981]/15 text-[var(--text-emerald)] flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5" />
                </span>
                <div>
                  <h2
                    id="whatif-sandbox-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Sandbox &ldquo;E Se?&rdquo; (Rascunho Isolado)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Simula o impacto no Livre Hoje sem gravar no seu livro-razão.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatIfDrawerOpen(false)}
                aria-label="Fechar Sandbox"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWhatIfMode('add_purchase')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  whatIfMode === 'add_purchase'
                    ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                Simular Compra
              </button>
              <button
                type="button"
                onClick={() => setWhatIfMode('extra_income')}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  whatIfMode === 'extra_income'
                    ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                    : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                {isMedicalMode ? 'Simular Plantão Extra' : 'Simular Entrada Extra'}
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Valor simulado (R$)
              </span>
              <input
                type="text"
                value={whatIfDraftAmount}
                onChange={(e) => setWhatIfDraftAmount(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Livre Hoje Atual
                </span>
                <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {formatBRL(whatIfPreview.baseline.safeToSpendCents)}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Livre Hoje Simulado
                </span>
                <p className="text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                  {formatBRL(whatIfPreview.simulated.safeToSpendCents)}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {whatIfPreview.verdictSummary}
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setWhatIfDrawerOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Descartar Simulação
              </button>
            </div>
          </div>
        </div>
      )}

      {reconcilingAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reconcile-balance-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setReconcilingAccountId(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              calibrateAccountRealBalance({
                accountId: reconcilingAccount.id,
                realReportedBalanceCents: parseBRLInput(reconcileInput),
                reason: 'manual_calibration',
              });
              setReconcilingAccountId(null);
            }}
            className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#10B981]/15 text-[var(--text-emerald)] flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </span>
                <div>
                  <h2
                    id="reconcile-balance-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Calibrar Saldo Real
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {reconcilingAccount.name} · Atual:{' '}
                    {formatBRL(reconcilingAccount.currentBalanceCents)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReconcilingAccountId(null)}
                aria-label="Fechar calibração"
                className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Saldo real observado no app do banco (R$)
              </span>
              <input
                type="text"
                value={reconcileInput}
                onChange={(e) => setReconcileInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReconcilingAccountId(null)}
                className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Ajustar &amp; Auditar
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
