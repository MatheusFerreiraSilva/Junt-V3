import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, FileText, X } from 'lucide-react';
import {
  buildCollectionDossierAndMessage,
  resolveShiftReceivableState,
  type PayerReliabilityProfile,
} from '../../domain/payerReliabilityEngine';
import {
  formatCollectionDossierMetaSummary,
  PAYER_RELIABILITY_REFINO_COPY,
} from '../../domain/payerReliabilityViewHelpers';
import type { ISODate, MedicalShift } from '../../types/finance';
import { formatBRL } from '../../utils/currency';

export interface CollectionDossierDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  payerProfile: Pick<PayerReliabilityProfile, 'payerKey' | 'displayName'> | null;
  shifts: readonly MedicalShift[];
  todayLocal: ISODate;
  profileName?: string;
  onOpenShiftPartialDrawer?: (shift: MedicalShift) => void;
}

const ELEV = 'border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]';
const TXT_P = 'text-[var(--text-primary)]';
const TXT_S = 'text-[var(--text-secondary)]';

export const CollectionDossierDrawer: React.FC<CollectionDossierDrawerProps> = ({
  isOpen, onClose, payerProfile, shifts, todayLocal, profileName, onOpenShiftPartialDrawer,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const prevRef = useRef<HTMLElement | null>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  const payerShifts = useMemo(() => {
    if (!payerProfile) return [];
    return shifts.filter((s) => {
      const st = resolveShiftReceivableState(s, todayLocal);
      return st.payerKey === payerProfile.payerKey && st.remainingCents > 0 && st.bucket !== 'cancelled';
    });
  }, [payerProfile, shifts, todayLocal]);

  const dossier = useMemo(() => {
    if (!payerProfile) return null;
    return buildCollectionDossierAndMessage(payerProfile, payerShifts, todayLocal, profileName);
  }, [payerProfile, payerShifts, profileName, todayLocal]);

  useEffect(() => {
    if (!isOpen) return;
    setCopyState('idle');
    prevRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const els = dialogRef.current.querySelectorAll<HTMLElement>('button,input,textarea,[tabindex]:not([tabindex="-1"])');
      if (!els.length) return;
      const [first, last] = [els[0], els[els.length - 1]];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prevRef.current?.focus(); };
  }, [isOpen, onClose]);

  if (!isOpen || !dossier || !payerProfile) return null;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(dossier.messagePtBr);
        setCopyState('copied');
        return;
      }
    } catch {
      // Fallback via textarea/execCommand abaixo
    }
    try {
      const ta = msgRef.current;
      if (ta) {
        ta.focus();
        ta.select();
        if (document.execCommand('copy')) {
          setCopyState('copied');
          return;
        }
      }
      setCopyState('error');
    } catch {
      setCopyState('error');
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="collection-dossier-title" className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <div ref={dialogRef} data-testid="collection-dossier-drawer" className="w-full max-w-lg h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] p-5 sm:p-6 overflow-y-auto shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--pop-cobalt)]">
              <FileText className="w-4 h-4" />
              <span>{PAYER_RELIABILITY_REFINO_COPY.openCollectionButton}</span>
            </div>
            <h2 id="collection-dossier-title" className={`font-editorial text-xl font-bold truncate ${TXT_P}`}>{dossier.payerName}</h2>
            <p className={`text-xs tabular-nums ${TXT_S}`}>{formatCollectionDossierMetaSummary(dossier)}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar resumo para cobrança" data-testid="close-dossier-btn" className={`min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0 ${TXT_S}`}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <p className={`text-xs font-bold ${TXT_P}`}>Plantões incluídos ({dossier.totalShiftsCount})</p>
          {dossier.lines.length === 0 ? (
            <p className={`rounded-2xl p-4 text-xs ${ELEV} ${TXT_S}`}>Não há plantões em atraso ou em aberto para este pagador no momento.</p>
          ) : (
            <div className="space-y-2">
              {dossier.lines.map((line) => {
                const matchedShift = payerShifts.find((s) => s.id === line.shiftId);
                return (
                  <div key={line.shiftId} className={`rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${ELEV}`}>
                    <div className="space-y-0.5 min-w-0">
                      <p className={`font-bold tabular-nums ${TXT_P}`}>Plantão {line.shiftDateLocal} · {line.statusLabelPtBr}</p>
                      <p className={`text-[11px] tabular-nums ${TXT_S}`}>
                        {line.invoiceOrGuideRef ? `Guia: ${line.invoiceOrGuideRef} · ` : ''}
                        {line.daysOverdue > 0
                          ? `${line.daysOverdue} ${line.daysOverdue === 1 ? 'dia' : 'dias'} em atraso`
                          : line.expectedPaymentDateLocal ? `Previsto para ${line.expectedPaymentDateLocal}` : 'Sem previsão informada'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`font-bold tabular-nums ${TXT_P}`}>{formatBRL(line.remainingCents)}</span>
                      {matchedShift && onOpenShiftPartialDrawer && (
                        <button type="button" onClick={() => { onClose(); onOpenShiftPartialDrawer(matchedShift); }} className={`min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-bold ${TXT_P} cursor-pointer`}>
                          Baixa parcial
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="collection-message-preview" className={`text-xs font-bold ${TXT_P}`}>Mensagem pronta para copiar</label>
            <span className={`text-[11px] ${TXT_S}`}>Revise antes de enviar</span>
          </div>
          <textarea id="collection-message-preview" ref={msgRef} readOnly rows={9} data-testid="dossier-message-textarea" value={dossier.messagePtBr} className={`w-full rounded-2xl p-3.5 text-xs leading-relaxed tabular-nums ${ELEV} ${TXT_P}`} />
        </div>

        {copyState === 'error' && (
          <p role="alert" className="rounded-xl border border-[var(--pop-coral)]/50 bg-[#F15B4C]/10 px-3.5 py-2.5 text-xs font-semibold text-[var(--text-coral)]">
            O texto foi selecionado acima para você copiar manualmente.
          </p>
        )}

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className={`min-h-[44px] px-4 rounded-full text-xs font-semibold cursor-pointer ${ELEV} ${TXT_S}`}>Fechar</button>
          <button type="button" data-testid="copy-dossier-message-btn" onClick={handleCopy} className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer">
            {copyState === 'copied'
              ? <><Check className="w-4 h-4" /><span>{PAYER_RELIABILITY_REFINO_COPY.copiedFeedback}</span></>
              : <><Copy className="w-4 h-4" /><span>{PAYER_RELIABILITY_REFINO_COPY.copyCollectionButton}</span></>}
          </button>
        </div>
      </div>
    </div>
  );
};
