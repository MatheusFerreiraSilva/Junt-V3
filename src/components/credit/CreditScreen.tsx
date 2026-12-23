import React, { useMemo, useState } from 'react';
import { Calculator, CreditCard, Plus } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { buildInvoiceTripartiteSummary } from '../../domain/creditDebitEngine';
import { computeFamilyCashPoolSummary } from '../../domain/familyPoolHelpers';
import { buildInvoiceReserveSummary } from '../../domain/spendingTruthEngine';
import {
  buildInvoiceReserveDisplayModel,
  type InvoiceReserveChoiceOption,
} from '../../domain/spendingTruthViewHelpers';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { BestCardTodayCard } from './BestCardTodayCard';
import { CreditHealthAndInstallments } from './CreditHealthAndInstallments';
import { InstallmentCapGauge } from './InstallmentCapGauge';
import { InvoiceReserveVaultCard } from './InvoiceReserveVaultCard';
import { InvoiceTripartiteCard } from './InvoiceTripartiteCard';
import { PurchaseSimulatorModal } from './PurchaseSimulatorModal';

export const CreditScreen: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    targetMonth,
    referenceDate,
    selectedCreditCardId,
    setSelectedCreditCardId,
    openOmni,
  } = useFinanceUI();
  const {
    anticipateInstallment,
    updateHouseholdSettings,
    switchScenario,
    upsertInvoiceReserveEntry,
  } = useFinanceActions();

  const [isSimulatorOpen, setSimulatorOpen] = useState(false);

  const { credit, cardCycles, cockpit } = snapshot;
  const hasCards = state.creditCards.length > 0;
  const hasAnyCreditActivity =
    hasCards &&
    (credit.tripartiteSummary.totalInvoiceCents > 0 ||
      credit.activeCarnets.length > 0);

  const invoiceReserveModel = useMemo(() => {
    const summary = buildInvoiceReserveSummary({
      creditCards: state.creditCards,
      accounts: state.accounts,
      transactions: state.transactions,
      installments: state.installments,
      invoiceReserves: state.invoiceReserves,
      targetMonth,
      scope: cockpit.effectiveScope,
      household: state.household,
    });
    const poolSummary = computeFamilyCashPoolSummary(
      state.accounts,
      state.household,
    );
    return buildInvoiceReserveDisplayModel({
      summary,
      selectedCardId: selectedCreditCardId,
      spotCreditCents: credit.tripartiteSummary.spotCreditCents,
      availableCashCents: poolSummary.totalFamilyCashCents,
      isSolo: state.household.profileMode === 'individual_solo',
    });
  }, [
    cockpit.effectiveScope,
    credit.tripartiteSummary.spotCreditCents,
    selectedCreditCardId,
    state.accounts,
    state.creditCards,
    state.household,
    state.installments,
    state.invoiceReserves,
    state.transactions,
    targetMonth,
  ]);

  const handleSelectReserveOption = (option: InvoiceReserveChoiceOption) => {
    if (selectedCreditCardId !== 'all') {
      upsertInvoiceReserveEntry({
        creditCardId: selectedCreditCardId,
        monthKey: targetMonth,
        mode: option.engineMode,
        reservedAmountCents: option.targetAmountCents,
        updatedAtDateLocal: referenceDate,
      });
      return;
    }

    if (state.creditCards.length === 0) {
      upsertInvoiceReserveEntry({
        creditCardId: 'all',
        monthKey: targetMonth,
        mode: option.engineMode,
        reservedAmountCents: option.targetAmountCents,
        updatedAtDateLocal: referenceDate,
      });
      return;
    }

    for (const card of state.creditCards) {
      const cardTrip = buildInvoiceTripartiteSummary({
        creditCards: state.creditCards,
        transactions: state.transactions,
        installments: state.installments,
        targetMonth,
        scope: cockpit.effectiveScope,
        household: state.household,
        creditCardId: card.id,
      });
      const amountCents =
        option.id === 'off'
          ? 0
          : option.id === 'spot_only'
            ? cardTrip.spotCreditCents
            : cardTrip.totalInvoiceCents;

      upsertInvoiceReserveEntry({
        creditCardId: card.id,
        monthKey: targetMonth,
        mode: option.engineMode,
        reservedAmountCents: amountCents,
        updatedAtDateLocal: referenceDate,
      });
    }
    if (option.id === 'off' && state.invoiceReserves?.[`all:${targetMonth}`]) {
      upsertInvoiceReserveEntry({
        creditCardId: 'all',
        monthKey: targetMonth,
        mode: 'off',
        reservedAmountCents: 0,
        updatedAtDateLocal: referenceDate,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho Editorial + Ações Primárias */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Crédito & Parcelamentos
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Competência{' '}
            <span className="tabular-nums font-medium text-[var(--text-primary)]">
              {targetMonth}
            </span>{' '}
            · Faturas claras e escolha à vista ou parcelado
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulatorOpen(true)}
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-pink)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Calculator className="w-4 h-4" />
            <span>Simular compra</span>
          </button>

          <button
            type="button"
            onClick={() => openOmni('installment_purchase')}
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Nova Compra no Crédito</span>
          </button>
        </div>
      </div>

      {/* Estado Vazio */}
      {!hasCards ? (
        <BentoCard className="py-8 px-6 text-center space-y-5">
          <div className="flex justify-center">
            <JuntoMascot mood="cloud_calm" size="lg" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
              Nenhum cartão cadastrado neste espaço
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Lance uma compra no crédito ou carregue um cenário de
              demonstração para visualizar o Raio-X Tripartite e o Teto de
              Parcelas.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openOmni('installment_purchase')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Lançar Compra no Crédito</span>
            </button>
            <button
              type="button"
              onClick={() => switchScenario('couple_standard')}
              className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Carregar cenário demo
            </button>
          </div>
        </BentoCard>
      ) : (
        <>
          {!hasAnyCreditActivity && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                Fatura zerada nesta competência. Você pode simular uma compra
                antes de parcelar.
              </span>
              <button
                type="button"
                onClick={() => setSimulatorOpen(true)}
                className="font-bold text-[var(--pop-pink)] hover:underline cursor-pointer"
              >
                Abrir simulador VPL
              </button>
            </div>
          )}

          {/* Radar de Melhor Cartão Hoje (Protocolo CADÊNCIA — Lei #12) */}
          <BestCardTodayCard
            cardCycles={cardCycles}
            onSelectCard={setSelectedCreditCardId}
          />

          {/* Grid Principal: Raio-X Tripartite + Termômetro de Teto */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-6">
              <InvoiceTripartiteCard
                creditCards={state.creditCards}
                selectedCardId={selectedCreditCardId}
                onSelectCard={setSelectedCreditCardId}
                tripartiteSummary={credit.tripartiteSummary}
                savedForInvoiceCents={invoiceReserveModel.effectiveSavedCents}
              />
            </div>

            <div className="xl:col-span-6">
              <InstallmentCapGauge
                capHorizon={credit.capHorizon}
                onUpdateCapPercent={(nextPercent) =>
                  updateHouseholdSettings({
                    installmentCapPercent: nextPercent,
                  })
                }
              />
            </div>
          </div>

          {/* Guardado para fatura (Protocolo 19) */}
          <InvoiceReserveVaultCard
            model={invoiceReserveModel}
            onSelectReserveOption={handleSelectReserveOption}
            onAdjustCardReserve={(creditCardId, mode, amountCents) =>
              upsertInvoiceReserveEntry({
                creditCardId,
                monthKey: targetMonth,
                mode,
                reservedAmountCents: amountCents,
                updatedAtDateLocal: referenceDate,
              })
            }
          />

          {/* Score Inteligente + Carnês Ativos com Antecipação */}
          <CreditHealthAndInstallments
            creditScore={credit.creditScore}
            activeCarnets={credit.activeCarnets}
            creditCards={state.creditCards}
            household={state.household}
            onAnticipateInstallment={anticipateInstallment}
          />
        </>
      )}

      <PurchaseSimulatorModal
        isOpen={isSimulatorOpen}
        onClose={() => setSimulatorOpen(false)}
      />
    </div>
  );
};
