import React from 'react';
import { ArrowRightLeft, CheckCircle2, Scale } from 'lucide-react';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { buildPartnerSettlementTransactionParams } from '../../domain/wealthCoupleHelpers';
import type {
  BankAccount,
  Household,
  ISODate,
  PartnerEqualizationResult,
  Transaction,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { StatPill } from '../shared/StatPill';
import { PartnerMonogram } from '../ui/PartnerMonogram';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';

export interface PartnerEqualizationCardProps {
  household: Household;
  accounts: BankAccount[];
  equalization: PartnerEqualizationResult;
  referenceDate: ISODate;
  onRegisterSettlement: (
    tx: Omit<Transaction, 'id' | 'householdId' | 'monthKey' | 'createdAt'>,
  ) => void;
}

const SPLIT_RULE_LABELS = {
  family_pool: 'Dinheiro da Família',
  '50_50': 'Rateio 50/50',
  proportional: 'Proporcional à renda',
  custom_category: 'Personalizado por categoria',
} as const;

export const PartnerEqualizationCard: React.FC<
  PartnerEqualizationCardProps
> = ({
  household,
  accounts,
  equalization,
  referenceDate,
  onRegisterSettlement,
}) => {
  const { emitEvent } = useDopamineStage();
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  const nameA = partnerA?.name ?? 'Parceiro A';
  const nameB = partnerB?.name ?? 'Parceiro B';

  const weightAPercent = Math.round(equalization.partnerAWeight * 100);
  const weightBPercent = 100 - weightAPercent;

  const isSettled =
    equalization.transferAmountCents === 0 ||
    equalization.debtorRole === 'settled';

  const debtorName =
    equalization.debtorRole === 'partnerA'
      ? nameA
      : equalization.debtorRole === 'partnerB'
        ? nameB
        : '';
  const creditorName =
    equalization.creditorRole === 'partnerA'
      ? nameA
      : equalization.creditorRole === 'partnerB'
        ? nameB
        : '';

  const handleSettlement = () => {
    const txParams = buildPartnerSettlementTransactionParams({
      household,
      accounts,
      equalization,
      referenceDate,
    });
    if (txParams) {
      onRegisterSettlement(txParams);
      emitEvent('BILL_PAID', {
        entityId: `settlement_${equalization.monthKey}`,
        amountCents: equalization.transferAmountCents,
        label: 'Acerto do casal',
        referenceDate,
      });
    }
  };

  return (
    <BentoCard
      title="Acerto do casal"
      subtitle={`Competência ${equalization.monthKey} · ${SPLIT_RULE_LABELS[household.settings.splitRuleMode]}`}
      rightAction={
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] tabular-nums">
          <Scale className="w-3.5 h-3.5 text-[var(--pop-lime)]" />
          <span>
            {weightAPercent}% / {weightBPercent}%
          </span>
        </span>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatPill
            label="Total Compartilhado"
            value={formatBRL(equalization.totalSharedExpenseCents)}
            hint="Despesas do casal no ciclo"
            tone="cobalt"
          />

          <div className="bento-subcard p-4 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <PartnerMonogram
                name={nameA}
                monogram={partnerA?.monogram ?? 'PA'}
                color={partnerA?.color ?? '#D2F865'}
                shape="squircle"
                size="md"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {nameA}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Cota: {weightAPercent}% ({formatBRL(equalization.dueQuotaPartnerACents)})
                </p>
              </div>
            </div>
            <div className="flex items-baseline justify-between pt-1 border-t border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-secondary)]">
                Pago no mês
              </span>
              <span className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                {formatBRL(equalization.paidByPartnerACents)}
              </span>
            </div>
          </div>

          <div className="bento-subcard p-4 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <PartnerMonogram
                name={nameB}
                monogram={partnerB?.monogram ?? 'PB'}
                color={partnerB?.color ?? '#F472B6'}
                shape="flower"
                size="md"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {nameB}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Cota: {weightBPercent}% ({formatBRL(equalization.dueQuotaPartnerBCents)})
                </p>
              </div>
            </div>
            <div className="flex items-baseline justify-between pt-1 border-t border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-secondary)]">
                Pago no mês
              </span>
              <span className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                {formatBRL(equalization.paidByPartnerBCents)}
              </span>
            </div>
          </div>
        </div>

        {/* Veredicto de Acerto ou Quitação */}
        {isSettled ? (
          <div className="rounded-2xl border border-[var(--text-emerald)]/35 bg-[var(--text-emerald)]/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <JuntoMascot
              mood="flower_wink"
              size="sm"
              headline="Tudo equilibrado entre vocês!"
              message="As despesas compartilhadas deste ciclo estão 100% quitadas."
            />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--text-emerald)]/15 text-[var(--text-emerald)] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Sem saldo pendente</span>
            </span>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Resumo do acerto
              </p>
              <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                <span className="font-bold">{debtorName}</span> transfere{' '}
                <strong className="font-editorial text-lg text-[var(--text-emerald)] tabular-nums">
                  {formatBRL(equalization.transferAmountCents)}
                </strong>{' '}
                para <span className="font-bold">{creditorName}</span>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Lançamento soma-zero entre contas sem inflar gastos nem receitas do casal.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSettlement}
              data-testid="register-partner-settlement-btn"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:brightness-95 transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Registrar Acerto Entre Nós</span>
            </button>
          </div>
        )}
      </div>
    </BentoCard>
  );
};
