import React from 'react';
import { CalendarCheck, CheckCircle2, Lock, Plus, Shield } from 'lucide-react';
import type {
  FixedBillsMonthSummary,
  FixedBillStatus,
  MonthKey,
  Transaction,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface ProtectedCommitmentsCardProps {
  targetMonth: MonthKey;
  fixedBillsSummary: FixedBillsMonthSummary;
  showMedicalModule: boolean;
  taxReserveVaultCents: number;
  programmedExpenses: Transaction[];
  onToggleFixedBillStatus: (billId: string, monthKey: MonthKey) => void;
  onSettleProgrammedExpense: (txId: string) => void;
  onQuickAddExpense: () => void;
}

const BILL_STATUS_LABEL: Record<FixedBillStatus, string> = {
  pending: 'Pendente',
  reserved: 'Reservado no Cofre',
  paid: 'Pago',
};

const BILL_STATUS_CLASSES: Record<FixedBillStatus, string> = {
  pending:
    'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-marigold)] hover:border-[var(--pop-marigold)]',
  reserved:
    'bg-[var(--pop-cobalt)]/12 border-[var(--pop-cobalt)]/40 text-[var(--pop-cobalt)] hover:bg-[var(--pop-cobalt)]/20',
  paid: 'bg-[var(--pop-emerald)]/12 border-[var(--pop-emerald)]/40 text-[var(--text-emerald)] hover:bg-[var(--pop-emerald)]/20',
};

export const ProtectedCommitmentsCard: React.FC<
  ProtectedCommitmentsCardProps
> = ({
  targetMonth,
  fixedBillsSummary,
  showMedicalModule,
  taxReserveVaultCents,
  programmedExpenses,
  onToggleFixedBillStatus,
  onSettleProgrammedExpense,
  onQuickAddExpense,
}) => {
  return (
    <BentoCard
      title="Compromissos Protegidos"
      subtitle="Cofre de Contas Fixas e reservas carimbadas do ciclo"
      rightAction={
        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
          {fixedBillsSummary.paidCount}/{fixedBillsSummary.totalCount} pagas
        </span>
      }
      className="h-full flex flex-col justify-between gap-4"
    >
      <div className="space-y-4">
        {/* Resumo Consolidado das Contas Fixas */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bento-subcard px-3 py-2.5 space-y-0.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Total Fixo
            </span>
            <p className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
              {formatBRL(fixedBillsSummary.totalAmountCents)}
            </p>
          </div>
          <div className="bento-subcard px-3 py-2.5 space-y-0.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Já Pago
            </span>
            <p className="text-sm font-bold text-[var(--text-emerald)] tabular-nums">
              {formatBRL(fixedBillsSummary.paidAmountCents)}
            </p>
          </div>
          <div className="bento-subcard px-3 py-2.5 space-y-0.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Reservado
            </span>
            <p className="text-sm font-bold text-[var(--pop-cobalt)] tabular-nums">
              {formatBRL(fixedBillsSummary.reservedAmountCents)}
            </p>
          </div>
          <div className="bento-subcard px-3 py-2.5 space-y-0.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Falta Pagar
            </span>
            <p className="text-sm font-bold text-[var(--text-marigold)] tabular-nums">
              {formatBRL(fixedBillsSummary.pendingAmountCents)}
            </p>
          </div>
        </div>

        {/* Lista Interativa de Contas Fixas (1 clique alterna Pendente -> Reservado -> Pago) */}
        {fixedBillsSummary.items.length === 0 ? (
          <div className="bento-subcard p-5 text-center space-y-2.5">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Nenhuma conta fixa registrada nesta competência.
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Contas fixas e despesas recorrentes protegem automaticamente seu
              Livre Hoje.
            </p>
            <button
              type="button"
              onClick={onQuickAddExpense}
              className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar despesa</span>
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {fixedBillsSummary.items.map(
              ({ bill, status, effectiveAmountCents }) => (
                <li
                  key={bill.id}
                  className="bento-subcard px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {bill.title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      Dia {bill.dueDay} · {formatBRL(effectiveAmountCents)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onToggleFixedBillStatus(bill.id, targetMonth)
                    }
                    aria-label={`Alternar status de ${bill.title} (atual: ${BILL_STATUS_LABEL[status]})`}
                    className={`min-h-[36px] px-3 rounded-full border text-xs font-bold whitespace-nowrap transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${BILL_STATUS_CLASSES[status]}`}
                  >
                    {status === 'reserved' && <Lock className="w-3 h-3" />}
                    {status === 'paid' && (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                    <span>{BILL_STATUS_LABEL[status]}</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}

        {/* Cofre Tributário Médico (Condicional) */}
        {showMedicalModule && (
          <div className="rounded-2xl border border-[var(--pop-violet)]/35 bg-[var(--pop-violet)]/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span className="w-8 h-8 rounded-xl bg-[var(--pop-violet)]/20 text-[var(--pop-violet)] flex items-center justify-center shrink-0 mt-0.5">
                <Shield className="w-4 h-4" />
              </span>
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  Cofre Tributário Médico (DAS / Carnê-Leão)
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-snug">
                  Valor retido automaticamente dos plantões recebidos no mês e já
                  descontado do Livre Hoje.
                </p>
              </div>
            </div>

            <span className="text-base sm:text-lg font-bold text-[var(--pop-violet)] tabular-nums whitespace-nowrap">
              {formatBRL(taxReserveVaultCents)}
            </span>
          </div>
        )}

        {/* Despesas Programadas (isProgrammed && !isSettled) */}
        {programmedExpenses.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <CalendarCheck className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
                <span>Despesas Programadas no Mês</span>
              </span>
              <span className="tabular-nums text-[var(--text-secondary)]">
                {programmedExpenses.length} item(ns)
              </span>
            </div>

            <ul className="space-y-2">
              {programmedExpenses.map((tx) => (
                <li
                  key={tx.id}
                  className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {tx.description}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {tx.date} · {formatBRL(tx.amountCents)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSettleProgrammedExpense(tx.id)}
                    className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold whitespace-nowrap hover:brightness-95 transition-all cursor-pointer shrink-0"
                  >
                    Efetivar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </BentoCard>
  );
};
