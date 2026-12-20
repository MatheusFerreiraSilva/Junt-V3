import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Info,
  Shield,
  Wallet,
} from 'lucide-react';
import { useFinanceData } from '../../../context/FinanceContext';
import { useFirePortfolio } from '../../../context/FirePortfolioContext';
import {
  buildWithdrawalSimulatorView,
  type WithdrawalMarketRegime,
} from '../../../domain/fireExecutionViewHelpers';
import {
  FIRE_PILLAR_COLOR_META,
  formatBpsLabel,
} from '../../../domain/firePortfolioDefaults';
import { resolveHouseholdPartners } from '../../../domain/unifiedLedger';
import type { FireAssetOwnerScope } from '../../../types/fire';
import { formatBRL, parseBRLInput } from '../../../utils/currency';
import { BentoCard } from '../../shared/BentoCard';

export interface WithdrawalSimulatorPanelProps {
  onGoToCarteira: () => void;
  onOpenContribution: () => void;
}

export const WithdrawalSimulatorPanel: React.FC<WithdrawalSimulatorPanelProps> = ({
  onGoToCarteira,
  onOpenContribution,
}) => {
  const { state } = useFinanceData();
  const { fireState, ownerFilter } = useFirePortfolio();

  const [rawAmount, setRawAmount] = useState('10000,00');
  const [ownerScope, setOwnerScope] = useState<FireAssetOwnerScope>(ownerFilter);
  const [marketRegime, setMarketRegime] =
    useState<WithdrawalMarketRegime>('normal');
  const [showFiscalDetails, setShowFiscalDetails] = useState(false);

  const isSolo = state.household.profileMode === 'individual_solo';
  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );
  const partnerALabel = partnerA?.name?.split(' ')[0] || 'Membro 1';
  const partnerBLabel = partnerB?.name?.split(' ')[0] || 'Membro 2';

  const ownerOptions: Array<{ id: FireAssetOwnerScope; label: string }> = isSolo
    ? [
        { id: 'joint', label: 'Carteira' },
        { id: 'partnerA', label: partnerALabel },
      ]
    : [
        { id: 'joint', label: 'Casal' },
        { id: 'partnerA', label: partnerALabel },
        { id: 'partnerB', label: partnerBLabel },
      ];

  const amountCents = useMemo(() => {
    const parsed = parseBRLInput(rawAmount);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [rawAmount]);

  const sim = useMemo(
    () =>
      buildWithdrawalSimulatorView(fireState, {
        amountCents,
        marketRegime,
        ownerScope,
        applyLossOffset: true,
        allowCrisisOverflowToNormal: true,
      }),
    [amountCents, fireState, marketRegime, ownerScope],
  );

  return (
    <div data-testid="fire-withdrawal-simulator" className="space-y-4">
      {/* Banner honesto de simulação pura */}
      <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 flex items-start gap-2.5 text-xs">
        <Shield className="w-4 h-4 text-[#047857] dark:text-[#34D399] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold text-[var(--text-primary)]">
            Simulação pura — não altera sua carteira real nem suas contas.
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Veja quanto vender em cada ETF, quanto fica retido na fonte ou em DARF 6015 e como sua carteira fica depois.
          </p>
        </div>
      </div>

      {/* Controles */}
      <BentoCard className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <label className="space-y-1.5 block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
              Valor líquido desejado (R$)
            </span>
            <input
              type="text"
              inputMode="decimal"
              data-testid="fire-withdrawal-amount-input"
              placeholder="Ex.: 10.000,00"
              value={rawAmount}
              onChange={(e) => setRawAmount(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-base font-extrabold tabular-nums text-[var(--text-primary)]"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
              Titularidade
            </span>
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] max-w-full overflow-x-auto">
              {ownerOptions.map((opt) => {
                const active = ownerScope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`fire-withdrawal-owner-${opt.id}`}
                    onClick={() => setOwnerScope(opt.id)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                        : 'text-[var(--text-secondary)] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
              Regime de mercado
            </span>
            <div
              role="group"
              aria-label="Modo do saque simulado"
              className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] w-full sm:w-auto"
            >
              <button
                type="button"
                aria-pressed={marketRegime === 'normal'}
                data-testid="fire-withdrawal-regime-normal"
                onClick={() => setMarketRegime('normal')}
                className={`flex-1 sm:flex-initial min-h-[36px] px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                  marketRegime === 'normal'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                    : 'text-[var(--text-secondary)] border border-transparent'
                }`}
              >
                Mercado normal
              </button>
              <button
                type="button"
                aria-pressed={marketRegime === 'shield_yellow_b5p211'}
                data-testid="fire-withdrawal-regime-shield"
                onClick={() => setMarketRegime('shield_yellow_b5p211')}
                className={`flex-1 sm:flex-initial min-h-[36px] px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                  marketRegime === 'shield_yellow_b5p211'
                    ? 'bg-[#F59E0B]/20 text-[#92400E] dark:text-[#FCD34D] border border-[#F59E0B]/40'
                    : 'text-[var(--text-secondary)] border border-transparent'
                }`}
              >
                Escudo Amarelo (B5P211)
              </button>
            </div>
          </div>
        </div>

        {/* Estado vazio calmo */}
        {sim.isEmptyPortfolio ? (
          <div
            data-testid="fire-withdrawal-empty-state"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/60 p-5 text-center space-y-3"
          >
            <Wallet className="w-6 h-6 mx-auto text-[var(--text-secondary)]" />
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Carteira ainda em R$ 0,00 neste recorte
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Registre seu primeiro aporte ou atualize os saldos atuais para simular saques com precisão tributária.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={onOpenContribution}
                className="min-h-[40px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
              >
                Registrar Aporte
              </button>
              <button
                type="button"
                onClick={onGoToCarteira}
                className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                Voltar para Carteira
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Resumo numérico */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Bruto a vender
                </span>
                <p
                  data-testid="fire-withdrawal-total-gross"
                  className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-primary)]"
                >
                  {formatBRL(sim.plan.totalGrossCents)}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Imposto estimado
                </span>
                <p
                  data-testid="fire-withdrawal-total-tax"
                  className="text-base sm:text-lg font-extrabold tabular-nums text-[#92400E] dark:text-[#FCD34D]"
                >
                  {formatBRL(sim.plan.totalEstimatedTaxCents)}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Líquido em conta
                </span>
                <p
                  data-testid="fire-withdrawal-total-net"
                  className="text-base sm:text-lg font-extrabold tabular-nums text-[#047857] dark:text-[#34D399]"
                >
                  {formatBRL(sim.plan.totalNetCents)}
                </p>
              </div>
              <div className="bento-subcard p-3 space-y-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Autonomia B5P211
                </span>
                <p className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                  {sim.yellowShieldAutonomy.autonomyMonths !== null
                    ? `${sim.yellowShieldAutonomy.autonomyMonths.toFixed(1).replace('.', ',')} meses`
                    : formatBRL(sim.yellowShieldAutonomy.netLiquidationCents)}
                </p>
              </div>
            </div>

            {sim.plan.crisisOverflowNetCents > 0 && (
              <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3.5 py-2.5 text-xs flex items-start gap-2 text-[#92400E] dark:text-[#FCD34D]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  O Escudo Amarelo (B5P211) cobriu até o limite disponível; os{' '}
                  <strong className="tabular-nums">
                    {formatBRL(sim.plan.crisisOverflowNetCents)}
                  </strong>{' '}
                  restantes foram completados pelos demais pilares sem deixar o saque falhar.
                </span>
              </div>
            )}

            {sim.plan.isInsufficientBalance && (
              <div className="rounded-xl border border-[#F15B4C]/35 bg-[#F15B4C]/12 px-3.5 py-2.5 text-xs flex items-start gap-2 text-[#B91C1C] dark:text-[#FCA5A5]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  O saldo líquido da carteira é menor que o pedido; faltam{' '}
                  <strong className="tabular-nums">
                    {formatBRL(sim.plan.shortfallNetCents)}
                  </strong>{' '}
                  para atingir o líquido desejado.
                </span>
              </div>
            )}

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="py-2 pr-3 font-bold">ETF</th>
                    <th className="py-2 px-3 font-bold text-right">Antes</th>
                    <th className="py-2 px-3 font-bold text-right">Vender (Bruto / IR)</th>
                    <th className="py-2 px-3 font-bold text-right">Líquido</th>
                    <th className="py-2 pl-3 font-bold text-right">Depois</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {sim.rows.map((row) => {
                    const color = FIRE_PILLAR_COLOR_META[row.colorToken];
                    return (
                      <tr key={row.pillarId} data-testid={`fire-withdrawal-row-${row.ticker.toLowerCase()}`}>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${color.barClass}`} />
                            <div>
                              <p className="font-bold text-[var(--text-primary)]">{row.ticker}</p>
                              <p className="text-[11px] text-[var(--text-secondary)]">{row.taxShortBadge}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {formatBRL(row.beforeBalanceCents)}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {formatBpsLabel(row.beforeWeightBps)}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <p className="font-bold text-[var(--text-primary)]">
                            {formatBRL(row.sellGrossCents)}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            IR {formatBRL(row.estimatedTaxCents)} · Custo -{formatBRL(row.costBasisReducedCents)}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-[#047857] dark:text-[#34D399]">
                          {formatBRL(row.sellNetCents)}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {formatBRL(row.afterBalanceCents)}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {formatBpsLabel(row.afterWeightBps)}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile 390px cards */}
            <div className="md:hidden space-y-2.5">
              {sim.rows.map((row) => {
                const color = FIRE_PILLAR_COLOR_META[row.colorToken];
                return (
                  <div
                    key={`m-${row.pillarId}`}
                    className="bento-subcard p-3 space-y-2 text-xs tabular-nums"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                        <span className={`w-2 h-2 rounded-full ${color.barClass}`} />
                        <span>{row.ticker}</span>
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {row.taxShortBadge}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Antes: {formatBRL(row.beforeBalanceCents)}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span className="font-bold">Depois: {formatBRL(row.afterBalanceCents)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>Vender {formatBRL(row.sellGrossCents)} (IR {formatBRL(row.estimatedTaxCents)})</span>
                      <strong className="text-[#047857] dark:text-[#34D399]">
                        Líq. {formatBRL(row.sellNetCents)}
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Guia DARF 6015 vs Retido na Fonte */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  data-testid="fire-darf-status-label"
                  className="text-xs font-bold text-[var(--text-primary)] tabular-nums"
                >
                  {sim.darfStatusLabel}
                </p>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Dedo-duro 0,005%: {formatBRL(sim.plan.darfBreakdown.irrfDedoDuroEstimateCents)}{' '}
                  {sim.isDedoDuroWaived ? '(dispensado < R$ 1,00)' : '(retido na nota)'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {sim.darfStatusHint}
              </p>

              <button
                type="button"
                onClick={() => setShowFiscalDetails((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer pt-1"
              >
                <Info className="w-3.5 h-3.5" />
                <span>Regras fiscais de ETFs no Brasil (dez/2026) e custo médio</span>
                {showFiscalDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showFiscalDetails && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  <p>
                    <strong className="text-[var(--text-primary)]">Renda Variável (WRLD11, DIVO11):</strong>{' '}
                    alíquota de 15% sobre ganho em operação comum (20% day trade). Não há isenção para vendas até R$ 20 mil/mês em ETFs. Recolha via DARF código 6015 até o último dia útil do mês seguinte (mínimo R$ 10,00; valores menores acumulam). Prejuízos em RV compensam apenas vendas futuras de RV.
                  </p>
                  <p>
                    <strong className="text-[var(--text-primary)]">Renda Fixa (IMAB11, B5P211):</strong>{' '}
                    IR de 15% retido direto na fonte pela corretora no resgate (carteira &gt; 720 dias, Lei 13.043/2014), sem DARF e sem come-cotas. A MP 1.303/2025 caducou em outubro/2025, mantendo estas regras vigentes.
                  </p>
                  <p>
                    <strong className="text-[var(--text-primary)]">Custo médio proporcional:</strong>{' '}
                    ao vender parte de um ETF, o custo médio reduz na exata proporção do valor bruto vendido sobre o saldo total antes do saque.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </BentoCard>
    </div>
  );
};
