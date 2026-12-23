import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus,
  Stethoscope,
  Wallet,
} from 'lucide-react';
import {
  filterMedicalShiftsForScopeAndMonth,
  formatDateShortPtBr,
  groupMedicalShiftsByLifecycle,
  SHIFT_TYPE_META,
} from '../../domain/creditMedicalHelpers';
import { resolveShiftReceivableState } from '../../domain/payerReliabilityEngine';
import { resolveShiftExpectedNetCents } from '../../domain/shiftsEngine';
import { calculateShiftNetBreakdown } from '../../domain/taxShiftEngine';
import type {
  BankAccount,
  Cents,
  Household,
  ISODate,
  MedicalShift,
  MonthlyShiftsSummary,
  MonthKey,
  ShiftLifecycleStatus,
  ViewScope,
} from '../../types/finance';
import { formatBRL, formatPercent, parseBRLInput } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';

export interface ShiftsReceivablesBoardProps {
  shifts: MedicalShift[];
  targetMonth: MonthKey;
  referenceDate: ISODate;
  effectiveScope: ViewScope;
  household: Household;
  accounts: BankAccount[];
  shiftsSummary: MonthlyShiftsSummary;
  emTransitoCents: Cents;
  onTransitionShiftStatus: (
    shiftId: string,
    nextStatus: ShiftLifecycleStatus,
    payload?: {
      actualPaymentDate?: ISODate;
      deductionsOrGlosasCents?: Cents;
      targetAccountId?: string;
    },
  ) => void;
  onOpenNewShift: () => void;
  onOpenPartialPaymentDrawer?: (shift: MedicalShift) => void;
  onOpenPayerDossier?: (payerKey: string) => void;
}

export const ShiftsReceivablesBoard: React.FC<ShiftsReceivablesBoardProps> = ({
  shifts,
  targetMonth,
  referenceDate,
  effectiveScope,
  household,
  accounts,
  shiftsSummary,
  emTransitoCents,
  onTransitionShiftStatus,
  onOpenNewShift,
  onOpenPartialPaymentDrawer,
  onOpenPayerDossier,
}) => {
  const { emitEvent } = useDopamineStage();
  const operationalAccounts = useMemo(() => {
    const nonVault = accounts.filter((a) => !a.isVaultAccount);
    return nonVault.length > 0 ? nonVault : accounts;
  }, [accounts]);

  const [reconcilingShiftId, setReconcilingShiftId] = useState<string | null>(
    null,
  );
  const [actualPaymentDate, setActualPaymentDate] =
    useState<ISODate>(referenceDate);
  const [glosaInput, setGlosaInput] = useState<string>('');
  const [targetAccountId, setTargetAccountId] = useState<string>(
    operationalAccounts[0]?.id ?? '',
  );

  const monthShifts = useMemo(
    () =>
      filterMedicalShiftsForScopeAndMonth(
        shifts,
        targetMonth,
        effectiveScope,
        household,
      ),
    [shifts, targetMonth, effectiveScope, household],
  );

  const grouped = useMemo(
    () => groupMedicalShiftsByLifecycle(monthShifts),
    [monthShifts],
  );

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of accounts) {
      map.set(acc.id, acc.name);
    }
    return map;
  }, [accounts]);

  const startReconciliation = (shift: MedicalShift) => {
    if (reconcilingShiftId === shift.id) {
      setReconcilingShiftId(null);
      return;
    }
    setReconcilingShiftId(shift.id);
    setActualPaymentDate(referenceDate);
    setGlosaInput(
      shift.deductionsOrGlosasCents > 0
        ? (shift.deductionsOrGlosasCents / 100).toFixed(2).replace('.', ',')
        : '',
    );
    setTargetAccountId(
      shift.targetAccountId ?? operationalAccounts[0]?.id ?? '',
    );
  };

  const confirmReconciliation = (shift: MedicalShift) => {
    const glosaCents = glosaInput.trim() ? parseBRLInput(glosaInput) : 0;
    const netExpected = resolveShiftExpectedNetCents({
      ...shift,
      deductionsOrGlosasCents: Math.max(0, glosaCents),
    });
    onTransitionShiftStatus(shift.id, 'paid_reconciled', {
      actualPaymentDate: actualPaymentDate || referenceDate,
      deductionsOrGlosasCents: Math.max(0, glosaCents),
      targetAccountId:
        targetAccountId || operationalAccounts[0]?.id || undefined,
    });
    emitEvent('SHIFT_RECEIVED', {
      entityId: shift.id,
      amountCents: netExpected,
      label: shift.hospitalName,
      referenceDate,
    });
    setReconcilingShiftId(null);
  };

  return (
    <BentoCard
      heroGlow="emerald"
      title="Competência vs. Caixa · Plantões & Repasses"
      subtitle="Plantões agendados ou a receber nunca inflam o Saldo Livre antes da conciliação bancária"
      rightAction={
        <button
          type="button"
          onClick={onOpenNewShift}
          className="min-h-[40px] px-4 rounded-full bg-[var(--pop-violet)] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Registrar Plantão</span>
        </button>
      }
    >
      {/* 3 Pilares Competência vs Caixa */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        <div className="bento-subcard p-4 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Produzido no Mês (Competência)
            </span>
            <Stethoscope className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
          </div>
          <p className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatBRL(shiftsSummary.producedNetExpectedCents)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            Bruto {formatBRL(shiftsSummary.producedGrossCents)} ·{' '}
            {shiftsSummary.totalShiftsCount} plantão(ões) ·{' '}
            {shiftsSummary.totalHoursWorked}h
          </p>
        </div>

        <div className="bento-subcard p-4 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Recebido em Caixa (Conciliado)
            </span>
            <CheckCircle2 className="w-4 h-4 text-[var(--text-emerald)] shrink-0" />
          </div>
          <p className="text-xl font-bold tabular-nums text-[var(--text-emerald)]">
            {formatBRL(shiftsSummary.receivedNetCents)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {shiftsSummary.paidReconciledCount} repasse(s) confirmado(s) no
            extrato
          </p>
        </div>

        <div
          data-testid="medical-em-transito"
          className="bento-subcard p-4 space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Em Trânsito (A Receber)
            </span>
            <Clock className="w-4 h-4 text-[var(--text-marigold)] shrink-0" />
          </div>
          <p className="text-xl font-bold tabular-nums text-[var(--text-marigold)]">
            {formatBRL(emTransitoCents)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {shiftsSummary.pendingReceivableCount} realizado(s) aguardando
            pagamento
          </p>
        </div>
      </div>

      {monthShifts.length === 0 ? (
        <div className="bento-subcard p-5 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum plantão registrado nesta competência ({targetMonth}).
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Use &ldquo;Registrar Plantão&rdquo; para acompanhar repasses,
            glosas e impostos sem distorcer o Saldo Livre.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Estágio 2: Realizados · A Receber (prioridade visual de conciliação) */}
          {grouped.completedPending.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-marigold)]">
                  Realizados · Aguardando Repasse (
                  {grouped.completedPending.length})
                </h3>
                <span className="text-xs text-[var(--text-secondary)]">
                  Confirme ao cair na conta
                </span>
              </div>

              <ul className="space-y-2.5">
                {grouped.completedPending.map((shift) => {
                  const recState = resolveShiftReceivableState(shift, referenceDate);
                  const isOverdue = recState.isOverdue;
                  const isExpanded = reconcilingShiftId === shift.id;
                  const previewGlosaCents = glosaInput.trim()
                    ? parseBRLInput(glosaInput)
                    : 0;
                  const previewBreakdown = isExpanded
                    ? calculateShiftNetBreakdown({
                        grossAmountCents: shift.grossAmountCents,
                        durationHours: shift.durationHours,
                        taxRate: shift.taxRateSnapshot,
                        deductionsOrGlosasCents: previewGlosaCents,
                      })
                    : null;

                  return (
                    <li
                      key={shift.id}
                      className={`bento-subcard p-4 space-y-3 ${
                        isOverdue ? 'border-[var(--pop-coral)]/50' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {shift.hospitalName}
                            </p>
                            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                              {SHIFT_TYPE_META[shift.shiftType].label} ·{' '}
                              {shift.durationHours}h
                            </span>
                            {isOverdue && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--pop-coral)]/15 border border-[var(--pop-coral)]/40 text-[var(--pop-coral)] text-xs font-bold inline-flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Repasse em atraso</span>
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                            Plantão {formatDateShortPtBr(shift.date)} · Previsão{' '}
                            {formatDateShortPtBr(shift.expectedPaymentDate)} ·
                            Bruto {formatBRL(shift.grossAmountCents)} · IR/Imp.{' '}
                            {formatBRL(shift.taxReservedCents)} (
                            {formatPercent(shift.taxRateSnapshot * 100, 1)})
                            {recState.receivedCents > 0
                              ? ` · Parcial recebido ${formatBRL(recState.receivedCents)}`
                              : ''}
                            {shift.invoiceOrGuideRef ? ` · Guia ${shift.invoiceOrGuideRef}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="text-right">
                            <p className="text-xs text-[var(--text-secondary)]">
                              {recState.receivedCents > 0 ? 'Saldo restante' : 'Líquido esperado'}
                            </p>
                            <p className="text-sm font-bold tabular-nums text-[var(--text-marigold)]">
                              {formatBRL(recState.remainingCents)}
                            </p>
                          </div>

                          {onOpenPartialPaymentDrawer && (
                            <button type="button" data-testid={`open-partial-drawer-${shift.id}`} onClick={() => onOpenPartialPaymentDrawer(shift)} className="min-h-[44px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer whitespace-nowrap">
                              Recebimento parcial / cobrança
                            </button>
                          )}
                          {isOverdue && onOpenPayerDossier && (
                            <button type="button" onClick={() => onOpenPayerDossier(recState.payerKey)} className="min-h-[44px] px-3 rounded-full border border-[var(--pop-coral)]/40 text-xs font-bold text-[var(--text-coral)] cursor-pointer whitespace-nowrap">
                              Resumo para cobrança
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startReconciliation(shift)}
                            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer whitespace-nowrap"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>
                              {isExpanded ? 'Fechar' : 'Recebi o Repasse'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {isExpanded && previewBreakdown && (
                        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-3.5 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <label className="space-y-1 text-xs">
                              <span className="font-semibold text-[var(--text-secondary)]">
                                Data do recebimento
                              </span>
                              <input
                                type="date"
                                value={actualPaymentDate}
                                onChange={(e) =>
                                  setActualPaymentDate(e.target.value)
                                }
                                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                              />
                            </label>

                            <label className="space-y-1 text-xs">
                              <span className="font-semibold text-[var(--text-secondary)]">
                                Glosa / Desconto (opcional)
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={glosaInput}
                                onChange={(e) => setGlosaInput(e.target.value)}
                                placeholder="0,00"
                                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                              />
                            </label>

                            <label className="space-y-1 text-xs">
                              <span className="font-semibold text-[var(--text-secondary)]">
                                Conta de destino
                              </span>
                              <select
                                value={targetAccountId}
                                onChange={(e) =>
                                  setTargetAccountId(e.target.value)
                                }
                                className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {operationalAccounts.map((acc) => (
                                  <option key={acc.id} value={acc.id}>
                                    {acc.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                              Entra no caixa:{' '}
                              <strong className="text-[var(--text-emerald)]">
                                {formatBRL(previewBreakdown.netAmountCents)}
                              </strong>{' '}
                              · Vai para o Cofre Tributário:{' '}
                              <strong className="text-[var(--pop-violet)]">
                                {formatBRL(previewBreakdown.taxReservedCents)}
                              </strong>
                            </p>

                            <button
                              type="button"
                              onClick={() => confirmReconciliation(shift)}
                              className="min-h-[38px] px-4 rounded-full bg-[var(--pop-emerald)] text-[#141518] text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              Confirmar Conciliação
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Estágio 1: Agendados */}
          {grouped.scheduled.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--pop-cobalt)]">
                  Agendados ({grouped.scheduled.length})
                </h3>
                <span className="text-xs text-[var(--text-secondary)]">
                  1 clique para concluir após o plantão
                </span>
              </div>

              <ul className="space-y-2">
                {grouped.scheduled.map((shift) => {
                  const expectedNetCents = resolveShiftExpectedNetCents(shift);
                  return (
                    <li
                      key={shift.id}
                      className="bento-subcard px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {shift.hospitalName}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                            {SHIFT_TYPE_META[shift.shiftType].label} ·{' '}
                            {shift.durationHours}h
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {formatDateShortPtBr(shift.date)} · Repasse previsto{' '}
                          {formatDateShortPtBr(shift.expectedPaymentDate)} ·
                          Bruto {formatBRL(shift.grossAmountCents)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs sm:text-sm font-bold tabular-nums text-[var(--text-primary)]">
                          {formatBRL(expectedNetCents)} líq.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onTransitionShiftStatus(
                              shift.id,
                              'completed_pending',
                            );
                            emitEvent('SHIFT_REGISTERED', {
                              entityId: shift.id,
                              amountCents: expectedNetCents,
                              label: shift.hospitalName,
                              isPendingShift: true,
                              referenceDate,
                            });
                          }}
                          className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--pop-lime)] cursor-pointer whitespace-nowrap"
                        >
                          Concluir Plantão
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Estágio 3: Conciliados em Caixa */}
          {grouped.paidReconciled.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-emerald)]">
                  Conciliados em Caixa ({grouped.paidReconciled.length})
                </h3>
                <span className="text-xs text-[var(--text-secondary)]">
                  Impostos segregados automaticamente
                </span>
              </div>

              <ul className="space-y-2">
                {grouped.paidReconciled.map((shift) => {
                  const netCents = resolveShiftExpectedNetCents(shift);
                  const destAccountName = shift.targetAccountId
                    ? accountNameById.get(shift.targetAccountId)
                    : undefined;
                  return (
                    <li
                      key={shift.id}
                      className="bento-subcard px-4 py-3 flex items-start sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {shift.hospitalName}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-[var(--pop-emerald)]/15 border border-[var(--pop-emerald)]/35 text-xs font-bold text-[var(--text-emerald)]">
                            Recebido
                          </span>
                          {destAccountName && (
                            <span className="text-xs text-[var(--text-secondary)]">
                              · {destAccountName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          Plantão {formatDateShortPtBr(shift.date)} · Pago em{' '}
                          {formatDateShortPtBr(
                            shift.actualPaymentDate ??
                              shift.expectedPaymentDate,
                          )}{' '}
                          · Cofre IR {formatBRL(shift.taxReservedCents)}
                          {shift.deductionsOrGlosasCents > 0
                            ? ` · Glosa ${formatBRL(shift.deductionsOrGlosasCents)}`
                            : ''}
                        </p>
                      </div>

                      <div className="text-right tabular-nums shrink-0">
                        <p className="text-sm font-bold text-[var(--text-emerald)] whitespace-nowrap">
                          +{formatBRL(netCents)}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          Bruto {formatBRL(shift.grossAmountCents)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </BentoCard>
  );
};
