import React, { useMemo } from 'react';
import {
  ArrowRight,
  CreditCard,
  GraduationCap,
  ListOrdered,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import type { FlowSubTab } from '../flow/FlowHubScreen';
import { FoodPacingCard } from './FoodPacingCard';
import { ProtectedCommitmentsCard } from './ProtectedCommitmentsCard';
import { SafeToSpendHeroCard } from './SafeToSpendHeroCard';

export interface CockpitScreenProps {
  onNavigateFlow: (tab?: FlowSubTab) => void;
  onNavigateCredit: () => void;
}

export const CockpitScreen: React.FC<CockpitScreenProps> = ({
  onNavigateFlow,
  onNavigateCredit,
}) => {
  const { state, snapshot } = useFinanceData();
  const { targetMonth, openOmni } = useFinanceUI();
  const {
    toggleFixedBillStatus,
    updateTransaction,
    switchScenario,
  } = useFinanceActions();

  const { partnerA, partnerB } = useMemo(
    () => resolveHouseholdPartners(state.household),
    [state.household],
  );

  const { cockpit, visibilityFlags } = snapshot;
  const isSolo = state.household.profileMode === 'individual_solo';

  const greetingHeadline = useMemo(() => {
    if (isSolo) {
      return `Olá, ${partnerA?.name ?? 'Você'}`;
    }
    if (partnerA && partnerB) {
      return `Olá, ${partnerA.name} & ${partnerB.name}`;
    }
    return `Olá, ${partnerA?.name ?? state.household.name}`;
  }, [isSolo, partnerA, partnerB, state.household.name]);

  const hasMonthActivity = useMemo(() => {
    const hasTxInMonth = state.transactions.some(
      (tx) => tx.monthKey === targetMonth,
    );
    return (
      cockpit.safeToSpend.availableIncomeCents > 0 ||
      hasTxInMonth ||
      cockpit.fixedBillsSummary.totalCount > 0 ||
      state.installments.length > 0
    );
  }, [
    cockpit.fixedBillsSummary.totalCount,
    cockpit.safeToSpend.availableIncomeCents,
    state.installments.length,
    state.transactions,
    targetMonth,
  ]);

  return (
    <div className="space-y-5">
      {/* Saudação Editorial & Banner Contextual Faculdade */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            {greetingHeadline}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Visão essencial da competência{' '}
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {targetMonth}
            </span>
          </p>
        </div>

        {visibilityFlags.showCollegeBanner && (
          <div className="rounded-2xl border border-[var(--pop-cobalt)]/35 bg-[var(--pop-cobalt)]/10 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <GraduationCap className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
            <span>
              Modo Faculdade — foco em bolsa, rateio simples e metas do semestre
            </span>
          </div>
        )}
      </div>

      {/* Estado Vazio (Clean Slate) */}
      {!hasMonthActivity ? (
        <BentoCard className="py-8 px-6 text-center space-y-5">
          <div className="flex justify-center">
            <JuntoMascot mood="cloud_calm" size="lg" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
              Seu painel está limpo e pronto para começar
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Registre sua primeira receita, saldo inicial ou conta fixa para o
              Juntô calcular automaticamente seu Livre Hoje com segurança.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openOmni('income')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>+ Lançar primeira receita ou saldo</span>
            </button>
            <button
              type="button"
              onClick={() => switchScenario('couple_standard')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[var(--pop-pink)]" />
              <span>Carregar cenário de demonstração</span>
            </button>
          </div>
        </BentoCard>
      ) : (
        <>
          {/* Bloco 1 (Topo Full-Width): Hero Livre para Gastar */}
          <SafeToSpendHeroCard
            safeToSpend={cockpit.safeToSpend}
            targetMonth={targetMonth}
            effectiveScope={cockpit.effectiveScope}
            partnerAName={partnerA?.name}
            partnerBName={partnerB?.name}
            onNavigateToFlow={() => onNavigateFlow('ledger')}
            onQuickExpense={() => openOmni('expense')}
          />

          {/* Blocos 2 e 3: Ritmo de Gastos (5 col) + Compromissos Protegidos (7 col) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5">
              <FoodPacingCard
                foodPacing={cockpit.foodPacing}
                onAdjustBudgets={() => onNavigateFlow('budgets')}
              />
            </div>

            <div className="lg:col-span-7">
              <ProtectedCommitmentsCard
                targetMonth={targetMonth}
                fixedBillsSummary={cockpit.fixedBillsSummary}
                showMedicalModule={visibilityFlags.showMedicalModule}
                taxReserveVaultCents={cockpit.safeToSpend.taxReserveVaultCents}
                programmedExpenses={cockpit.programmedExpenses}
                onToggleFixedBillStatus={toggleFixedBillStatus}
                onSettleProgrammedExpense={(txId) =>
                  updateTransaction(txId, {
                    isProgrammed: false,
                    isSettled: true,
                  })
                }
                onQuickAddExpense={() => openOmni('expense')}
              />
            </div>
          </div>
        </>
      )}

      {/* Rodapé discreto com atalhos de 1 clique */}
      <footer className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
        <span className="text-[var(--text-secondary)]">
          Atalhos rápidos do ciclo
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateFlow('ledger')}
            className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
            <span>Extrato Completo</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          </button>

          <button
            type="button"
            onClick={onNavigateCredit}
            className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold inline-flex items-center gap-1.5 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-[var(--pop-pink)]" />
            <span>Simulador de Compra</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          </button>
        </div>
      </footer>
    </div>
  );
};
