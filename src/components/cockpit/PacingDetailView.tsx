import React, { useMemo } from 'react';
import {
  ArrowRight,
  CreditCard,
  Info,
  ListOrdered,
  Plus,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { FoodPacingCard } from './FoodPacingCard';

export const PacingDetailView: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, openSubModule, openOmni } = useFinanceUI();

  const { cockpit, flowHub, rolloverSummary } = snapshot;
  const { foodPacing } = cockpit;
  const { elasticity } = rolloverSummary;

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of state.categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [state.categories]);

  const monitoredSet = useMemo(
    () => new Set(foodPacing.monitoredCategoryIds),
    [foodPacing.monitoredCategoryIds],
  );

  // Apenas saídas variáveis reais do ciclo (Lei #3/#9: invoice_payment já fica como neutral_transfer)
  const variableEntries = useMemo(() => {
    return flowHub.ledgerEntries.filter((entry) => {
      if (entry.monthKey !== targetMonth || entry.flowDirection !== 'outflow') {
        return false;
      }
      if (monitoredSet.size > 0) {
        return monitoredSet.has(entry.categoryId);
      }
      return true;
    });
  }, [flowHub.ledgerEntries, monitoredSet, targetMonth]);

  return (
    <div data-testid="cockpit-pacing-detail" className="space-y-5">
      {/* Destaque do Ritmo de Gastos */}
      <FoodPacingCard
        foodPacing={foodPacing}
        onAdjustBudgets={() => openSubModule('operations', 'budgets_rollover')}
      />

      {/* Banner de Justiça Temporal (Front-Loaded Dias 01-10) */}
      <BentoCard className="border-[var(--pop-cobalt)]/35 bg-[var(--pop-cobalt)]/[0.06]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-2xl bg-[var(--pop-cobalt)]/15 text-[var(--pop-cobalt)] flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </span>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Justiça Temporal (Dias 01–10 isolados)
              </h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Boletos e gastos essenciais concentrados entre os dias 01 e 10 (
                <strong className="text-[var(--text-primary)] tabular-nums">
                  {formatBRL(elasticity.frontLoadedEssentialsCents)}
                </strong>
                ) ficam isolados do termômetro diário de consumo variável para
                não gerar falso alarme de ritmo acelerado.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="bento-subcard px-3 py-2 text-right">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Essenciais Dias 01–10
              </span>
              <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums">
                {formatBRL(elasticity.frontLoadedEssentialsCents)}
              </span>
            </div>
            <div className="bento-subcard px-3 py-2 text-right">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Cota Sugerida Restante
              </span>
              <span className="text-xs sm:text-sm font-bold text-[var(--text-emerald)] tabular-nums">
                {formatBRL(foodPacing.suggestedDailyQuotaCents)}/dia
              </span>
            </div>
          </div>
        </div>
      </BentoCard>

      {/* Lançamentos Variáveis que Compõem o Ritmo */}
      <BentoCard
        title="Gastos Variáveis & Alimentação no Ciclo"
        subtitle={`Distinção entre dinheiro imediato (PIX/Débito) e Crédito — sem contagem dupla de faturas (${variableEntries.length} itens)`}
        rightAction={
          <button
            type="button"
            onClick={() => openOmni('expense')}
            data-testid="pacing-add-expense-btn"
            className="min-h-[38px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>+ Registrar gasto</span>
          </button>
        }
      >
        {variableEntries.length === 0 ? (
          <div className="bento-subcard p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Nenhum gasto variável ou de alimentação registrado em {targetMonth}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Registre uma compra de mercado, refeição ou gasto do dia a dia
              para acompanhar a velocidade em tempo real.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {variableEntries.map((entry) => {
              const isCredit = entry.paymentMethod === 'credit';
              return (
                <li
                  key={entry.id}
                  className="bento-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isCredit
                          ? 'bg-[#F9C846]/18 text-[var(--text-marigold)]'
                          : 'bg-[#10B981]/15 text-[var(--text-emerald)]'
                      }`}
                    >
                      {isCredit ? (
                        <CreditCard className="w-4 h-4" />
                      ) : (
                        <Wallet className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                        {entry.description}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {entry.date} ·{' '}
                        {categoryNameMap.get(entry.categoryId) ?? 'Variável'} ·{' '}
                        {isCredit ? 'Crédito na fatura' : 'PIX / Débito à vista'}
                      </p>
                    </div>
                  </div>

                  <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                    -{formatBRL(entry.effectiveAmountCents)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-4 mt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => openSubModule('operations', 'ledger')}
            className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
            <span>Ver extrato completo</span>
          </button>
          <button
            type="button"
            onClick={() => openSubModule('operations', 'budgets_rollover')}
            className="min-h-[40px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
            <span>Ajustar teto / rebalancear</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </BentoCard>
    </div>
  );
};
