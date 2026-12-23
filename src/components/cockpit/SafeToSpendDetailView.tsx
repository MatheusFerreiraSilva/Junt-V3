import React, { useMemo } from 'react';
import {
  AlertCircle,
  Calendar,
  Compass,
  Plus,
  Scale,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { buildInvoiceReserveSummary } from '../../domain/spendingTruthEngine';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { StatPill } from '../shared/StatPill';

export const SafeToSpendDetailView: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const {
    targetMonth,
    openSubModule,
    openOmni,
    setReconcilingAccountId,
  } = useFinanceUI();
  const { allowanceSummary } = useFamilyFinancialSnapshot();

  const { cockpit, visibilityFlags, medical } = snapshot;
  const { safeToSpend } = cockpit;

  const invoiceReserveSummary = useMemo(
    () =>
      buildInvoiceReserveSummary({
        creditCards: state.creditCards,
        accounts: state.accounts,
        transactions: state.transactions,
        installments: state.installments,
        invoiceReserves: state.invoiceReserves,
        targetMonth,
        scope: cockpit.effectiveScope,
        household: state.household,
      }),
    [
      cockpit.effectiveScope,
      state.accounts,
      state.creditCards,
      state.household,
      state.installments,
      state.invoiceReserves,
      state.transactions,
      targetMonth,
    ],
  );

  const isDeficit = safeToSpend.rawNetBalanceCents < 0;
  const isAttention =
    !isDeficit &&
    (safeToSpend.safeToSpendCents === 0 ||
      safeToSpend.mascotMood === 'mountain_sweating' ||
      safeToSpend.mascotMood === 'coral_alert');

  const statusMeta = isDeficit
    ? {
        label: 'Déficit projetado',
        pillClass:
          'bg-[#F15B4C]/15 border-[#F15B4C]/40 text-[#C93629] dark:text-[#F87171]',
      }
    : isAttention
      ? {
          label: 'Zona de atenção',
          pillClass:
            'bg-[#F9C846]/20 border-[#F59E0B]/45 text-[#B45309] dark:text-[#F9C846]',
        }
      : {
          label: 'Folga saudável',
          pillClass:
            'bg-[#10B981]/15 border-[#10B981]/40 text-[#047857] dark:text-[#34D399]',
        };

  const primaryAccountId =
    state.accounts.find((acc) => !acc.isVaultAccount)?.id ??
    state.accounts[0]?.id ??
    null;

  return (
    <div
      data-testid="cockpit-safe-to-spend-detail"
      className="space-y-5"
    >
      {/* Hero Livre Hoje & Cota Diária */}
      <BentoCard
        heroGlow={isDeficit ? 'coral' : 'lime'}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <ShieldCheck className="w-4 h-4 text-[var(--text-emerald)]" />
                <span>Livre Hoje · {targetMonth}</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.pillClass}`}
              >
                {statusMeta.label}
              </span>
            </div>

            <h1
              data-testid="detail-safe-to-spend-value"
              className={`font-editorial text-4xl sm:text-5xl font-bold tracking-tight tabular-nums leading-none ${
                isDeficit
                  ? 'text-[var(--text-coral)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {formatBRL(safeToSpend.safeToSpendCents)}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
              Caixa realmente livre após blindar contas fixas pendentes, faturas,
              cofres e obrigações do mês — sem contar dinheiro ainda não recebido.
            </p>
          </div>

          <JuntoMascot mood={safeToSpend.mascotMood} size="md" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatPill
            label="Cota Diária Segura"
            value={`${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia`}
            hint="Divisão exata pelos dias restantes"
            tone="emerald"
          />
          <StatPill
            label="Dias Restantes no Ciclo"
            value={`${safeToSpend.daysRemainingInMonth} ${safeToSpend.daysRemainingInMonth === 1 ? 'dia' : 'dias'}`}
            hint="Inclui o dia de hoje"
            tone="cobalt"
          />
          <StatPill
            label="Saldo Líquido Projetado"
            value={formatBRL(safeToSpend.rawNetBalanceCents)}
            hint={
              isDeficit
                ? `Déficit de ${formatBRL(safeToSpend.deficitCents)}`
                : 'Base exata antes de zerar piso em R$ 0,00'
            }
            tone={isDeficit ? 'coral' : 'neutral'}
          />
        </div>

        {/* Barra de Ações em 1 Toque */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => openSubModule('strategy', 'decision')}
            data-testid="safe-detail-decide-purchase"
            className="min-h-[42px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>Decidir Compra</span>
          </button>

          {primaryAccountId && (
            <button
              type="button"
              onClick={() => {
                setReconcilingAccountId(primaryAccountId);
                openSubModule('operations', 'budgets_rollover');
              }}
              data-testid="safe-detail-calibrate-bank"
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Scale className="w-4 h-4 text-[var(--text-emerald)]" />
              <span>Calibrar saldo com meu banco</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openOmni('expense')}
            data-testid="safe-detail-new-entry"
            className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Novo lançamento</span>
          </button>
        </div>
      </BentoCard>

      {/* Orientação Calma se Déficit ou Livre Zero */}
      {(isDeficit || safeToSpend.safeToSpendCents === 0) && (
        <BentoCard className="border-[var(--pop-coral)]/40 bg-[#F15B4C]/[0.07]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <AlertCircle className="w-5 h-5 text-[var(--text-coral)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {isDeficit
                    ? 'Atenção calma: compromissos atuais superam o caixa confirmado'
                    : 'Caixa livre zerado para novos gastos avulsos hoje'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Nenhuma conta essencial foi deixada para trás na soma acima.
                  Você pode calibrar o saldo real do seu banco ou revisar os
                  tetos por categoria no Fluxo para reequilibrar o ciclo.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openSubModule('operations', 'budgets_rollover')}
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              Revisar Orçamento &amp; Teto
            </button>
          </div>
        </BentoCard>
      )}

      {/* Cascata Auditável Completa (calculationMemory) */}
      <BentoCard
        title="Cascata Auditável do Cálculo"
        subtitle="Cada centavo subtraído ou somado diretamente do motor puro"
      >
        <div className="divide-y divide-[var(--border-subtle)]">
          {safeToSpend.calculationMemory.map((step) => {
            const isResult = step.group === 'result';
            const isPositive = step.operator === '+';
            return (
              <div
                key={step.id}
                className={`py-3 flex items-start justify-between gap-4 ${
                  isResult
                    ? 'bg-[var(--bg-surface-elevated)] -mx-2 px-3 rounded-xl border border-[var(--border-subtle)] mt-2'
                    : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg text-xs font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums ${
                      isResult
                        ? 'bg-[var(--pop-lime)] text-[#141518]'
                        : isPositive
                          ? 'bg-[#10B981]/15 text-[var(--text-emerald)]'
                          : 'bg-[#F15B4C]/15 text-[var(--text-coral)]'
                    }`}
                  >
                    {step.operator}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-xs sm:text-sm ${
                        isResult
                          ? 'font-bold text-[var(--text-primary)]'
                          : 'font-semibold text-[var(--text-primary)]'
                      }`}
                    >
                      {step.label}
                    </p>
                    {step.hint && (
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {step.hint}
                      </p>
                    )}
                  </div>
                </div>

                <span
                  className={`text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                    isResult
                      ? isDeficit
                        ? 'text-[var(--text-coral)]'
                        : 'text-[var(--text-emerald)]'
                      : isPositive
                        ? 'text-[var(--text-emerald)]'
                        : 'text-[var(--text-primary)]'
                  }`}
                >
                  {formatBRL(step.amountCents)}
                </span>
              </div>
            );
          })}
        </div>

        {(invoiceReserveSummary.totalInvoiceCents > 0 ||
          invoiceReserveSummary.effectiveReservedCents > 0) && (
          <div
            data-testid="safe-detail-invoice-reserve-note"
            className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[var(--text-primary)]">
                Guardado para fatura (informativo, sem descontar duas vezes)
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                A fatura aberta de{' '}
                <span className="tabular-nums">
                  {formatBRL(invoiceReserveSummary.totalInvoiceCents)}
                </span>{' '}
                já entra uma única vez no cálculo acima.
              </p>
            </div>
            <span className="font-bold text-[var(--text-emerald)] tabular-nums whitespace-nowrap">
              {formatBRL(invoiceReserveSummary.effectiveReservedCents)} de{' '}
              {formatBRL(invoiceReserveSummary.totalInvoiceCents)}
            </span>
          </div>
        )}

        {allowanceSummary.mode === 'optional_enabled' &&
          allowanceSummary.safeToSpendImpact.netSafeToSpendDeductionCents > 0 && (
            <div
              data-testid="safe-detail-allowance-reserve-note"
              className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[var(--text-primary)]">
                  Mesada reservada (sem descontar faturas duas vezes)
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Saldo ainda disponível para gastos da mesada neste mês.
                  Compras no cartão já entram uma única vez na fatura acima.
                </p>
              </div>
              <span className="font-bold text-[var(--pop-cobalt)] tabular-nums whitespace-nowrap">
                {formatBRL(
                  allowanceSummary.safeToSpendImpact
                    .netSafeToSpendDeductionCents,
                )}
              </span>
            </div>
          )}
      </BentoCard>

      {/* Caixa de Honestidade Médica (Leis #2 e #6) */}
      {visibilityFlags.showMedicalModule && (
        <BentoCard
          title="Caixa Confirmado vs. Plantões em Trânsito"
          subtitle="Regra de honestidade financeira (Leis #2 e #6): repasses não caídos não inflam o Livre Hoje"
          rightAction={
            <button
              type="button"
              onClick={() => openSubModule('operations', 'shifts')}
              className="min-h-[34px] px-3 rounded-full bg-[var(--pop-violet)]/15 border border-[var(--pop-violet)]/35 text-xs font-bold text-[var(--pop-violet)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Abrir Plantões</span>
            </button>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bento-subcard p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Caixa Confirmado na Conta
              </span>
              <p className="text-base font-bold text-[var(--text-emerald)] tabular-nums">
                {formatBRL(safeToSpend.availableIncomeCents)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Já inclui plantões conciliados e líquidos
              </p>
            </div>

            <div className="bento-subcard p-3.5 space-y-1 border-[var(--pop-cobalt)]/35">
              <span className="text-[11px] font-semibold text-[var(--pop-cobalt)]">
                A Receber (Realizados Pendentes)
              </span>
              <p className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                {formatBRL(safeToSpend.pendingShiftsReceivableCents)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Fora do Livre Hoje até cair no banco
              </p>
            </div>

            <div className="bento-subcard p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>Agendados ({medical.shiftsSummary.scheduledCount})</span>
              </span>
              <p className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                {formatBRL(medical.shiftsSummary.scheduledNetExpectedCents)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Apenas previsão futura de agenda
              </p>
            </div>
          </div>
        </BentoCard>
      )}
    </div>
  );
};
