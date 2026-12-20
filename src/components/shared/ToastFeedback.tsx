import React from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';
import { useFinanceActions, useFinanceData, useFinanceUI } from '../../context/FinanceContext';

export const ToastFeedback: React.FC = () => {
  const { toastMessage, dismissToast } = useFinanceUI();
  const { lastUndoAction } = useFinanceData();
  const { undoLastAction } = useFinanceActions();

  if (!toastMessage) return null;

  const Icon =
    toastMessage.tone === 'warning'
      ? AlertTriangle
      : toastMessage.tone === 'info'
        ? Info
        : CheckCircle2;

  const iconColor =
    toastMessage.tone === 'warning'
      ? 'text-[var(--pop-marigold)]'
      : toastMessage.tone === 'info'
        ? 'text-[var(--pop-cobalt)]'
        : 'text-[var(--pop-lime)]';

  const canUndo = Boolean(toastMessage.canUndo && lastUndoAction);

  return (
    <div
      role="status"
      aria-live="polite"
      className="junto-toast-feedback fixed bottom-24 lg:bottom-6 right-4 lg:right-6 z-40 max-w-sm w-[calc(100%-2rem)] sm:w-auto transition-transform duration-200"
    >
      <div className="rounded-2xl bg-[#141518] text-[#F8FAFC] border border-white/15 shadow-2xl px-4 py-3 flex items-center gap-3">
        <Icon className={`w-5 h-5 shrink-0 ${iconColor}`} />
        <p className="text-xs sm:text-sm font-medium flex-1 leading-snug">
          {toastMessage.text}
        </p>

        {canUndo && (
          <button
            type="button"
            onClick={undoLastAction}
            className="min-h-[36px] px-3 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Desfazer</span>
          </button>
        )}

        <button
          type="button"
          onClick={dismissToast}
          aria-label="Fechar aviso"
          className="min-h-[36px] min-w-[36px] rounded-full inline-flex items-center justify-center text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
