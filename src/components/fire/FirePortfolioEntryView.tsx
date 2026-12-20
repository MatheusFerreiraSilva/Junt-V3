import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Info, RotateCcw, Upload } from 'lucide-react';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import { FIRE_PILLAR_COLOR_META, formatBpsLabel } from '../../domain/firePortfolioDefaults';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

const save = (body: string, name: string, type: string) => {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};
const BTN = 'min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer';

export const FirePortfolioEntryView: React.FC = () => {
  const { fireState, totalFireBalanceCents, weightSumBps, exportFirePortfolioJson, exportFirePortfolioCsv, importFirePortfolioJson, resetFirePortfolioToPreset } = useFirePortfolio();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fb, setFb] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirm, setConfirm] = useState(false);

  const pillars = fireState.pillars.filter((p) => p.isActive);
  const year = pillars[0]?.taxRegime.taxNotesLastReviewedYear ?? 2026;

  const exp = (k: 'json' | 'csv') => {
    save(k === 'json' ? exportFirePortfolioJson() : exportFirePortfolioCsv(), `junto-carteira-fire-v1.${k}`, k === 'json' ? 'application/json' : 'text/csv');
    setFb({ ok: true, msg: k === 'json' ? 'Backup JSON exportado.' : 'Planilha CSV exportada.' });
  };
  const imp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const r = importFirePortfolioJson(await f.text());
      setFb(r.ok ? { ok: true, msg: 'Backup importado.' } : { ok: false, msg: r.error });
    } catch {
      setFb({ ok: false, msg: 'Falha ao ler arquivo.' });
    }
  };
  const rst = () => {
    if (!confirm) return setConfirm(true);
    resetFirePortfolioToPreset();
    setConfirm(false);
    setFb({ ok: true, msg: 'Preset 45/25/15/15 restaurado.' });
  };

  return (
    <div data-testid="fire-portfolio-view" className="space-y-4">
      <BentoCard title="Alocação Alvo · 4 ETFs" subtitle={`Soma: ${formatBpsLabel(weightSumBps)} · Saldo: ${formatBRL(totalFireBalanceCents)}`}>
        <div className="space-y-4">
          <div data-testid="fire-allocation-bar" role="img" aria-label="WRLD11 45%, IMAB11 25%, B5P211 15%, DIVO11 15%" className="h-4 w-full rounded-full overflow-hidden flex gap-0.5 bg-[var(--bg-surface-elevated)]">
            {pillars.map((p) => (
              <div key={p.id} style={{ width: `${p.targetWeightBps / 100}%` }} className={`${FIRE_PILLAR_COLOR_META[p.colorToken].barClass} h-full`} title={`${p.ticker}: ${formatBpsLabel(p.targetWeightBps)}`} />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pillars.map((p) => {
              const c = FIRE_PILLAR_COLOR_META[p.colorToken];
              return (
                <div key={p.id} data-testid={`fire-etf-card-${p.ticker.toLowerCase()}`} className={`bento-subcard p-4 space-y-2 border ${c.borderClass}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${c.barClass}`} />
                        <span className="text-sm font-extrabold text-[var(--text-primary)]">{p.ticker}</span>
                        <span className={`text-xs font-bold tabular-nums ${c.textClass}`}>{formatBpsLabel(p.targetWeightBps)}</span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">{p.displayName}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">{p.roleLabel}</p>
                    </div>
                    <p className="text-sm font-extrabold tabular-nums text-[var(--text-primary)] shrink-0">{formatBRL(p.currentBalanceCents)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)] text-[11px]">
                    <span className={`px-2 py-0.5 rounded-md font-bold ${c.softBgClass} ${c.textClass}`}>{p.taxRegime.shortBadge}</span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] tabular-nums">Grupo {p.taxRegime.irpfGroupCode} · Cód. {p.taxRegime.irpfItemCode}</span>
                    <span className="text-[var(--text-secondary)] tabular-nums ml-auto">Taxa {formatBpsLabel(p.adminFeeBps)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </BentoCard>
      <BentoCard title="Backup & Segurança" subtitle={`Local · regras fiscais ${year}`}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => exp('json')} data-testid="fire-export-json-btn" className={BTN}><Download className="w-3.5 h-3.5" />Exportar JSON</button>
            <button type="button" onClick={() => exp('csv')} data-testid="fire-export-csv-btn" className={BTN}><FileSpreadsheet className="w-3.5 h-3.5" />Exportar CSV</button>
            <button type="button" onClick={() => fileRef.current?.click()} data-testid="fire-import-json-btn" className={BTN}><Upload className="w-3.5 h-3.5" />Importar backup</button>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={imp} className="hidden" data-testid="fire-import-file-input" />
            <button type="button" onClick={rst} data-testid="fire-reset-preset-btn" className={`min-h-[40px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${confirm ? 'bg-[#F15B4C] border-transparent text-white' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
              <RotateCcw className="w-3.5 h-3.5" />{confirm ? 'Confirmar reset' : 'Restaurar preset'}
            </button>
            {confirm && <button type="button" onClick={() => setConfirm(false)} className="min-h-[40px] px-3 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer">Cancelar</button>}
          </div>
          {fb && (
            <div role="status" data-testid="fire-backup-feedback" className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 border ${fb.ok ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#047857] dark:text-[#34D399]' : 'bg-[#F15B4C]/12 border-[#F15B4C]/30 text-[#B91C1C] dark:text-[#FCA5A5]'}`}>
              {fb.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}<span>{fb.msg}</span>
            </div>
          )}
          <p className="text-[11px] text-[var(--text-secondary)]">Aportes e rebalanceamento (±5 p.p.) chegam nas etapas V2-27+.</p>
        </div>
      </BentoCard>
      <p className="text-[11px] text-[var(--text-secondary)] px-1 flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />Preset educativo B3 (dez/2026: RV sem isenção R$ 20k · RF 15% na fonte). Não constitui recomendação (CVM).
      </p>
    </div>
  );
};
