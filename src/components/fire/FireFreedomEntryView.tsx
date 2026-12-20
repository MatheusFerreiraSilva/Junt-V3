import React from 'react';
import { ArrowRight, CheckCircle2, Compass, Info, PieChart, ShieldCheck } from 'lucide-react';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import { formatBpsLabel } from '../../domain/firePortfolioDefaults';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

const STEPS = [
  ['1', 'Base Pronta', 'Escudo + 5% da meta'],
  ['2', '10% da Meta', 'Juros começam a pesar'],
  ['3', 'Meio do Caminho', 'Metade já construída'],
  ['4', 'Modo Embalado', 'Tempo completa o resto'],
  ['5', 'Liberdade Total', 'Trabalhar vira escolha'],
] as const;

const LBL = 'text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]';
const Note = () => (
  <p className="text-[11px] text-[var(--text-secondary)] px-1 flex items-start gap-1.5">
    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
    <span>Conteúdo educativo. Não constitui recomendação de investimento (CVM).</span>
  </p>
);

export const FireFreedomEntryView: React.FC<{ onOpenPortfolio: () => void }> = ({ onOpenPortfolio }) => {
  const { fireState, isFireEnabled, totalFireBalanceCents, enableFirePortfolio, disableFirePortfolio, updateFireSettings } = useFirePortfolio();

  if (!isFireEnabled) {
    return (
      <div data-testid="fire-freedom-onboarding" className="space-y-4">
        <BentoCard className="p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0EA5E9]/14 border border-[#0EA5E9]/30 flex items-center justify-center text-[#0369A1] dark:text-[#38BDF8]">
            <Compass className="w-7 h-7" />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">Liberdade de longo prazo</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Separado do caixa do mês: começa em <strong className="text-[var(--text-primary)] tabular-nums">R$ 0,00</strong> sem alterar seu Livre Hoje nem o Escudo.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={enableFirePortfolio} data-testid="fire-enable-btn" className="min-h-[44px] px-6 rounded-full bg-[var(--pop-lime)] text-[#141518] text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer">
              <CheckCircle2 className="w-4 h-4" /><span>Ativar Liberdade</span>
            </button>
            <button type="button" onClick={onOpenPortfolio} data-testid="fire-goto-portfolio-btn" className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer">
              <PieChart className="w-4 h-4" /><span>Ver Carteira</span>
            </button>
          </div>
          <p className="flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />Salvo só neste aparelho. Nenhum saldo é inventado.
          </p>
        </BentoCard>
        <Note />
      </div>
    );
  }

  const { swrBps, realReturnBps, inflationBps } = fireState.settings;
  return (
    <div data-testid="fire-freedom-active" className="space-y-4">
      <BentoCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className={LBL}>Saldo de Liberdade</span>
            <p data-testid="fire-freedom-balance" className="font-editorial text-3xl sm:text-4xl font-bold tabular-nums text-[var(--text-primary)]">{formatBRL(totalFireBalanceCents)}</p>
            <p className="text-xs text-[var(--text-secondary)]">Isolado do Cockpit e do Escudo · pronto para aportes.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onOpenPortfolio} data-testid="fire-open-portfolio-btn" className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <span>Ver Carteira</span><ArrowRight className="w-4 h-4" />
            </button>
            <button type="button" onClick={disableFirePortfolio} className="min-h-[42px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer">
              Desativar
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bento-subcard p-3.5 space-y-2">
            <span className={LBL}>Retirada (SWR)</span>
            <div className="flex gap-1.5">
              {([400, 350] as const).map((r) => (
                <button key={r} type="button" aria-pressed={swrBps === r} onClick={() => updateFireSettings({ swrBps: r })} className={`min-h-[34px] px-3 rounded-full text-xs font-bold tabular-nums border cursor-pointer ${swrBps === r ? 'bg-[#0EA5E9] border-transparent text-white' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                  {formatBpsLabel(r)}
                </button>
              ))}
            </div>
          </div>
          <div className="bento-subcard p-3.5 space-y-1">
            <span className={LBL}>Retorno Real</span>
            <p className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]">{formatBpsLabel(realReturnBps)} a.a.</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Acima de {formatBpsLabel(inflationBps)} IPCA</p>
          </div>
          <div className="bento-subcard p-3.5 space-y-1">
            <span className={LBL}>Motor</span>
            <p className="text-sm font-bold text-[var(--text-primary)]">Base V2-25 pronta</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Projeções 10–30 anos na V2-26.</p>
          </div>
        </div>
      </BentoCard>
      <BentoCard title="Escada dos 5 Marcos" subtitle="Etapas até viver de renda">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {STEPS.map(([n, t, d]) => (
            <div key={n} className="bento-subcard p-3.5 space-y-1">
              <span className="inline-flex w-6 h-6 rounded-lg bg-[#0EA5E9]/14 text-[#0369A1] dark:text-[#38BDF8] text-xs font-extrabold items-center justify-center tabular-nums">{n}</span>
              <p className="text-xs font-bold text-[var(--text-primary)]">{t}</p>
              <p className="text-[11px] text-[var(--text-secondary)]">{d}</p>
            </div>
          ))}
        </div>
      </BentoCard>
      <Note />
    </div>
  );
};
