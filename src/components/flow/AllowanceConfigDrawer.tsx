import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useFinanceActions, useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { computeAllowanceMonthlySummary, resolveAllowancePartners } from '../../domain/allowanceEngine';
import {
  ALLOWANCE_DESTINATION_OPTIONS, ALLOWANCE_POOL_INPUT_OPTIONS,
  ALLOWANCE_RESERVE_COVERAGE_OPTIONS, ALLOWANCE_ROLLOVER_OPTIONS,
  ALLOWANCE_SPLIT_UI_OPTIONS, buildOpenAllowanceDraft, parseAllowanceConfigDraft,
} from '../../domain/allowanceViewHelpers';
import { formatBRL } from '../../utils/currency';

export interface AllowanceConfigDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  availableSurplusCents: number;
  pendingFireContributionsCents: number;
}

const ELEV = 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)]';
const INP = `w-full min-h-[44px] rounded-xl border px-3.5 text-sm font-bold tabular-nums text-[var(--text-primary)] ${ELEV}`;
const OPT_ON = 'bg-[var(--pop-lime)] text-[#141518] border-transparent font-bold';
const OPT_OFF = `${ELEV} text-[var(--text-primary)]`;
const LIME = 'bg-[var(--pop-lime)]/20 border-[var(--pop-lime)] font-bold';
const SEC = 'text-[var(--text-secondary)]';
const BTN = 'min-h-[44px] px-3 rounded-2xl border text-xs cursor-pointer';

export const AllowanceConfigDrawer: React.FC<AllowanceConfigDrawerProps> = ({
  isOpen, onClose, availableSurplusCents, pendingFireContributionsCents,
}) => {
  const { state } = useFinanceData();
  const { targetMonth, referenceDate } = useFinanceUI();
  const { updateAllowanceConfig } = useFinanceActions();

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const prevRef = useRef<HTMLElement | null>(null);

  const isSolo = state.household.profileMode === 'individual_solo';
  const partners = useMemo(() => resolveAllowancePartners(state.household), [state.household]);
  const openDraft = useMemo(
    () => buildOpenAllowanceDraft({ config: state.allowanceConfig, partners, availableSurplusCents }),
    [availableSurplusCents, partners, state.allowanceConfig],
  );

  const [draft, setDraft] = useState(openDraft);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(openDraft);
    setFormError(null);
  }, [openDraft, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    prevRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const els = dialogRef.current.querySelectorAll<HTMLElement>('button,input,select,[tabindex]:not([tabindex="-1"])');
      if (!els.length) return;
      const [first, last] = [els[0], els[els.length - 1]];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prevRef.current?.focus(); };
  }, [isOpen, onClose]);

  const parsed = useMemo(
    () => parseAllowanceConfigDraft({ ...draft, isSolo, partners, availableSurplusCents }),
    [availableSurplusCents, draft, isSolo, partners],
  );

  const preview = useMemo(() => {
    if (!isOpen || !parsed.ok || !parsed.patch) return null;
    return computeAllowanceMonthlySummary({
      ...state, allowanceConfig: parsed.patch, pendingFireContributionsCents, targetMonth, referenceDate,
    });
  }, [isOpen, parsed, pendingFireContributionsCents, referenceDate, state, targetMonth]);

  if (!isOpen) return null;

  const set = <K extends keyof typeof draft>(k: K, v: (typeof draft)[K]) => {
    setDraft((p) => ({ ...p, [k]: v }));
    setFormError(null);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.ok || !parsed.patch) return setFormError(parsed.error ?? 'Revise os campos antes de salvar.');
    updateAllowanceConfig(parsed.patch);
    onClose();
  };

  const isFixed = draft.poolInputMode === 'fixed_amount';
  const showCust = draft.splitUiMode === 'custom_percent' || draft.splitUiMode === 'custom_fixed';
  const isPct = draft.splitUiMode === 'custom_percent';

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="allowance-config-drawer-title" className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <div ref={dialogRef} data-testid="allowance-config-drawer" className="w-full max-w-lg h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] p-5 sm:p-6 overflow-y-auto shadow-2xl">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <h2 id="allowance-config-drawer-title" className="font-editorial text-xl font-bold">Configurar mesada do mês</h2>
              <p className={`text-xs tabular-nums ${SEC}`}>Sobra disponível hoje: {formatBRL(availableSurplusCents)}</p>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar configuração da mesada" className={`min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center hover:bg-[var(--bg-surface-elevated)] cursor-pointer ${SEC}`}>
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold">Como definir a mesada</p>
            <div className="grid grid-cols-3 gap-2">
              {ALLOWANCE_POOL_INPUT_OPTIONS.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={draft.poolInputMode === id} data-testid={`allowance-mode-opt-${id}`} onClick={() => set('poolInputMode', id)} className={`${BTN} ${draft.poolInputMode === id ? OPT_ON : OPT_OFF}`}>{label}</button>
              ))}
            </div>
          </div>

          {draft.poolInputMode !== 'off' && (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">{isFixed ? 'Valor mensal (R$)' : 'Porcentagem da sobra (1% a 100%)'}</span>
                <input type="text" inputMode="decimal" data-testid={isFixed ? 'allowance-fixed-pool-input' : 'allowance-surplus-pct-input'} value={isFixed ? draft.fixedPoolBrl : draft.surplusPercent} onChange={(e) => set(isFixed ? 'fixedPoolBrl' : 'surplusPercent', e.target.value)} className={INP} />
              </label>

              {!isSolo && partners.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold">Divisão do casal</p>
                  <div className="grid grid-cols-2 gap-2">
                    {ALLOWANCE_SPLIT_UI_OPTIONS.map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={draft.splitUiMode === id} data-testid={`allowance-split-opt-${id}`} onClick={() => set('splitUiMode', id)} className={`${BTN} text-left ${draft.splitUiMode === id ? OPT_ON : OPT_OFF}`}>{label}</button>
                    ))}
                  </div>
                  {showCust && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {partners.map((p) => {
                        const k = isPct ? 'customPercentByPartnerId' : 'customFixedByPartnerId';
                        return (
                          <label key={p.uid} className="space-y-1">
                            <span className={`text-[11px] font-semibold ${SEC}`}>{p.name.split(' ')[0]} ({isPct ? '%' : 'R$'})</span>
                            <input type="text" inputMode="decimal" value={draft[k][p.uid] ?? (isPct ? '50' : '0,00')} onChange={(e) => set(k, { ...draft[k], [p.uid]: e.target.value })} className={INP} />
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-bold">Na virada do mês</p>
                {ALLOWANCE_ROLLOVER_OPTIONS.map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={draft.rolloverPolicy === id} data-testid={`allowance-rollover-opt-${id}`} onClick={() => set('rolloverPolicy', id)} className={`w-full ${BTN} px-3.5 flex items-center justify-between ${draft.rolloverPolicy === id ? LIME : OPT_OFF}`}>
                    <span>{label}</span>
                    {draft.rolloverPolicy === id && <Check className="w-4 h-4" />}
                  </button>
                ))}
                {draft.rolloverPolicy === 'accumulate_capped' && (
                  <label className="block space-y-1 pt-1">
                    <span className={`text-xs font-semibold ${SEC}`}>Teto acumulado por pessoa (R$)</span>
                    <input type="text" inputMode="decimal" data-testid="allowance-rollover-cap-input" value={draft.rolloverCapBrl} onChange={(e) => set('rolloverCapBrl', e.target.value)} className={INP} />
                  </label>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold">Integração com Guardado para fatura</p>
                <div className="grid grid-cols-2 gap-2">
                  {ALLOWANCE_RESERVE_COVERAGE_OPTIONS.map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={draft.invoiceReserveCoverageMode === id} onClick={() => set('invoiceReserveCoverageMode', id)} className={`${BTN} ${draft.invoiceReserveCoverageMode === id ? 'bg-[var(--pop-cobalt)] text-white border-transparent font-bold' : OPT_OFF}`}>{label}</button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold">Destino da sobra restante</p>
                <div className="grid grid-cols-2 gap-2">
                  {ALLOWANCE_DESTINATION_OPTIONS.map((d) => (
                    <button key={d.id} type="button" aria-pressed={draft.defaultSurplusDestination === d.id} data-testid={`allowance-dest-opt-${d.id}`} onClick={() => set('defaultSurplusDestination', d.id)} className={`${BTN} text-left ${draft.defaultSurplusDestination === d.id ? LIME : OPT_OFF}`}>{d.label}</button>
                  ))}
                </div>
              </div>

              {preview?.mode === 'optional_enabled' && (
                <div data-testid="allowance-config-live-preview" className={`rounded-2xl border p-3 space-y-1 text-xs tabular-nums ${ELEV}`}>
                  <div className="flex justify-between font-bold"><span>Mesada ativa no mês</span><span>{formatBRL(preview.effectivePoolCents)}</span></div>
                  {preview.partners.map((p) => (
                    <div key={p.partnerId} className={`flex justify-between ${SEC}`}><span>{isSolo ? 'Sua cota' : p.partnerName}</span><span>{formatBRL(p.allocatedCents)}</span></div>
                  ))}
                </div>
              )}
            </>
          )}

          {formError && <p role="alert" data-testid="allowance-config-error" className="rounded-xl border border-[var(--pop-coral)]/50 bg-[#F15B4C]/10 px-3.5 py-2.5 text-xs font-semibold text-[var(--text-coral)]">{formError}</p>}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
            <button type="button" onClick={onClose} className={`min-h-[44px] px-4 rounded-full border text-xs font-semibold cursor-pointer ${ELEV} ${SEC}`}>Cancelar</button>
            <button type="submit" data-testid="allowance-save-config-btn" className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold hover:brightness-95 cursor-pointer">Salvar mesada</button>
          </div>
        </form>
      </div>
    </div>
  );
};
