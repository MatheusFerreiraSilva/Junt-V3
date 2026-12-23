import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, Receipt, X } from 'lucide-react';
import { resolveShiftReceivableState } from '../../domain/payerReliabilityEngine';
import {
  buildInitialPartialDrawerDraft, formatCentsForInputPtBr, mapShiftBucketLabelPtBr,
  parseCollectionMetaDraft, parsePartialPaymentDraft,
  PAYER_RELIABILITY_REFINO_COPY as C, type ShiftPartialDrawerDraft,
} from '../../domain/payerReliabilityViewHelpers';
import type { BankAccount, ISODate, MedicalShift, ShiftPaymentEntry } from '../../types/finance';
import { formatBRL } from '../../utils/currency';

export interface ShiftPartialPaymentDrawerProps {
  isOpen: boolean; onClose: () => void; shift: MedicalShift | null;
  todayLocal: ISODate; accounts: readonly BankAccount[];
  onRecordPartialPayment: (id: string, e: Omit<ShiftPaymentEntry, 'id'>) => { ok: boolean; error?: string };
  onUpdateCollectionMeta: (id: string, p: { invoiceOrGuideRef?: string | null; disputeNote?: string | null; promisedPaymentDateLocal?: ISODate | null }) => { ok: boolean; error?: string };
}

const EL = 'border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]';
const INP = `w-full min-h-[44px] rounded-xl px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)] ${EL}`;
const TP = 'text-[var(--text-primary)]';
const TS = 'text-[var(--text-secondary)]';
const BT = 'w-full min-h-[44px] rounded-full text-xs font-bold cursor-pointer';
const BX = `rounded-2xl p-4 space-y-3 ${EL}`;
const F: React.FC<{ l: string; children: React.ReactNode }> = ({ l, children }) => (
  <label className="block space-y-1"><span className={`text-[11px] font-semibold ${TS}`}>{l}</span>{children}</label>
);
const E0: ShiftPartialDrawerDraft = { amt: '', dt: '', accId: '', note: '', guide: '', promDt: '', disp: false, dispNote: '' };

export const ShiftPartialPaymentDrawer: React.FC<ShiftPartialPaymentDrawerProps> = ({
  isOpen, onClose, shift, todayLocal, accounts, onRecordPartialPayment, onUpdateCollectionMeta,
}) => {
  const dlg = useRef<HTMLDivElement>(null);
  const cls = useRef<HTMLButtonElement>(null);
  const prv = useRef<HTMLElement | null>(null);
  const nonVault = useMemo(() => accounts.filter((a) => !a.isVaultAccount), [accounts]);
  const st = useMemo(() => (shift ? resolveShiftReceivableState(shift, todayLocal) : null), [shift, todayLocal]);
  const [d, setD] = useState<ShiftPartialDrawerDraft>(E0);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const up = <K extends keyof ShiftPartialDrawerDraft>(k: K) => (v: ShiftPartialDrawerDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (!isOpen || !shift) return;
    setD(buildInitialPartialDrawerDraft(shift, todayLocal, nonVault[0]?.id ?? ''));
    setMsg({}); prv.current = document.activeElement as HTMLElement | null; cls.current?.focus();
    const onK = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); return onClose(); }
      if (e.key !== 'Tab' || !dlg.current) return;
      const els = dlg.current.querySelectorAll<HTMLElement>('button,input,select,textarea,[tabindex]:not([tabindex="-1"])');
      if (!els.length) return;
      const [f, l] = [els[0], els[els.length - 1]];
      if (e.shiftKey && document.activeElement === f) { e.preventDefault(); l.focus(); }
      else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); }
    };
    window.addEventListener('keydown', onK);
    return () => { window.removeEventListener('keydown', onK); prv.current?.focus(); };
  }, [isOpen, nonVault, onClose, shift, todayLocal]);

  if (!isOpen || !shift || !st) return null;

  const savePay = (ev: React.FormEvent) => {
    ev.preventDefault();
    const p = parsePartialPaymentDraft({ amountText: d.amt, receivedDateLocal: d.dt, remainingCents: st.remainingCents, targetAccountId: d.accId, note: d.note });
    if (!p.ok || !p.amountCents || !p.receivedDateLocal) return setMsg({ e: p.error ?? 'Revise os dados.' });
    const r = onRecordPartialPayment(shift.id, { amountCents: p.amountCents, receivedDateLocal: p.receivedDateLocal, targetAccountId: p.targetAccountId, note: p.note });
    if (!r.ok) return setMsg({ e: r.error ?? 'Erro ao registrar.' });
    setD((v) => ({ ...v, amt: '', note: '' })); setMsg({ ok: 'Recebimento registrado no saldo real.' });
  };

  const saveMeta = (ev: React.FormEvent) => {
    ev.preventDefault();
    const p = parseCollectionMetaDraft({ invoiceOrGuideRef: d.guide, disputeNote: d.disp ? d.dispNote.trim() || 'Em conferência.' : '', promisedPaymentDateLocal: d.promDt });
    if (!p.ok || !p.patch) return setMsg({ e: p.error ?? 'Revise os dados.' });
    const r = onUpdateCollectionMeta(shift.id, p.patch);
    setMsg(r.ok ? { ok: 'Dados de cobrança atualizados.' } : { e: r.error ?? 'Erro ao atualizar.' });
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="pt-t" className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <div ref={dlg} data-testid="shift-partial-payment-drawer" className="w-full max-w-lg h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] p-5 overflow-y-auto shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--pop-cobalt)]"><Receipt className="w-4 h-4" />{C.partialOrCollectionButton}</div>
            <h2 id="pt-t" className={`font-editorial text-xl font-bold truncate ${TP}`}>{shift.hospitalName}</h2>
            <p className={`text-xs tabular-nums ${TS}`}>Plantão {shift.date} · {mapShiftBucketLabelPtBr(st.bucket)}</p>
          </div>
          <button ref={cls} type="button" onClick={onClose} aria-label="Fechar painel" className={`min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center cursor-pointer ${TS}`}><X className="w-5 h-5" /></button>
        </div>
        <div className={`grid grid-cols-3 gap-2 rounded-2xl p-3 text-xs tabular-nums ${EL}`}>
          <div><p className={TS}>Previsto</p><p className={`font-bold ${TP}`}>{formatBRL(st.netExpectedCents)}</p></div>
          <div><p className={TS}>Recebido</p><p className="font-bold text-[var(--text-emerald)]">{formatBRL(st.receivedCents)}</p></div>
          <div><p className={TS}>Restante</p><p data-testid="partial-remaining-cents" className={`font-bold ${TP}`}>{formatBRL(st.remainingCents)}</p></div>
        </div>
        {msg.e && <p role="alert" data-testid="partial-drawer-error" className="rounded-xl bg-[#F15B4C]/10 px-3 py-2 text-xs font-semibold text-[var(--text-coral)]">{msg.e}</p>}
        {msg.ok && <p role="status" data-testid="partial-drawer-success" className="rounded-xl bg-[#10B981]/10 px-3 py-2 text-xs font-semibold text-[var(--text-emerald)] flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{msg.ok}</p>}
        <form onSubmit={savePay} className={BX}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`text-xs font-bold ${TP}`}>{C.registerPartialButton}</h3>
            {st.remainingCents > 0 && <button type="button" data-testid="fill-remaining-btn" onClick={() => up('amt')(formatCentsForInputPtBr(st.remainingCents))} className={`min-h-[44px] px-3 rounded-full border border-[var(--border-strong)] text-[11px] font-bold ${TP} cursor-pointer`}>Preencher restante</button>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <F l="Valor recebido (R$)"><input inputMode="decimal" placeholder="900,00" data-testid="partial-amount-input" value={d.amt} onChange={(e) => up('amt')(e.target.value)} className={INP} /></F>
            <F l="Data recebida"><input type="date" data-testid="partial-date-input" value={d.dt} onChange={(e) => up('dt')(e.target.value)} className={INP} /></F>
          </div>
          {nonVault.length > 0 && <F l="Conta de destino"><select data-testid="partial-account-select" value={d.accId} onChange={(e) => up('accId')(e.target.value)} className={INP}>{nonVault.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></F>}
          <F l="Observação (opcional)"><input placeholder="1ª parcela" data-testid="partial-note-input" value={d.note} onChange={(e) => up('note')(e.target.value)} className={INP} /></F>
          <button type="submit" disabled={st.remainingCents <= 0} data-testid="save-partial-payment-btn" className={`${BT} bg-[var(--pop-lime)] text-[#141518] disabled:opacity-50`}>{C.registerPartialButton}</button>
        </form>
        <form onSubmit={saveMeta} className={BX}>
          <div className={`flex items-center gap-2 text-xs font-bold ${TP}`}><CalendarDays className="w-4 h-4 text-[var(--pop-cobalt)]" />Guia e contestação</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <F l={C.invoiceOrGuideLabel}><input placeholder="NF-4821" data-testid="meta-guide-input" value={d.guide} onChange={(e) => up('guide')(e.target.value)} className={INP} /></F>
            <F l={C.promisedDateLabel}><input type="date" data-testid="meta-promised-date-input" value={d.promDt} onChange={(e) => up('promDt')(e.target.value)} className={INP} /></F>
          </div>
          <label className="flex items-center gap-2 min-h-[44px] cursor-pointer"><input type="checkbox" data-testid="meta-disputed-checkbox" checked={d.disp} onChange={(e) => up('disp')(e.target.checked)} className="w-4 h-4" /><span className={`text-xs font-semibold ${TP}`}>{C.disputedLabel}</span></label>
          {d.disp && <F l="Motivo ou protocolo"><input placeholder="Glosa em revisão" data-testid="meta-dispute-note-input" value={d.dispNote} onChange={(e) => up('dispNote')(e.target.value)} className={INP} /></F>}
          <button type="submit" data-testid="save-collection-meta-btn" className={`${BT} border border-[var(--border-strong)] ${TP}`}>Salvar dados de cobrança</button>
        </form>
      </div>
    </div>
  );
};
