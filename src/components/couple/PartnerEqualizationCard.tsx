import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Landmark,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  computeFamilyCashPoolSummary,
  FAMILY_POOL_COPY,
  isFamilyPoolMode,
  resolveSplitRuleLabel,
} from '../../domain/familyPoolHelpers';
import {
  buildBankLiquidityBarItems,
  getHouseholdModeCopy,
} from '../../domain/familyPoolViewHelpers';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import { buildPartnerSettlementTransactionParams } from '../../domain/wealthCoupleHelpers';
import type {
  BankAccount,
  Cents,
  Household,
  ISODate,
  PartnerEqualizationResult,
  Transaction,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { BentoCard } from '../shared/BentoCard';
import { JuntoMascot } from '../shared/JuntoMascot';
import { PartnerMonogram } from '../ui/PartnerMonogram';

export interface PartnerEqualizationCardProps {
  household: Household;
  accounts: BankAccount[];
  equalization: PartnerEqualizationResult;
  referenceDate: ISODate;
  onRegisterSettlement: (
    tx: Omit<Transaction, 'id' | 'householdId' | 'monthKey' | 'createdAt'>,
  ) => void;
  monthlyInflowsCents?: Cents;
  monthlyOutflowsCents?: Cents;
  monthlyContributedCents?: Cents;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onSwitchToFamilyPool?: () => void;
  onOpenSettings?: () => void;
}

export const PartnerEqualizationCard: React.FC<
  PartnerEqualizationCardProps
> = ({
  household,
  accounts,
  equalization,
  referenceDate,
  onRegisterSettlement,
  monthlyInflowsCents = 0,
  monthlyOutflowsCents = 0,
  monthlyContributedCents = 0,
  isLoading = false,
  errorMessage = null,
  onRetry,
  onSwitchToFamilyPool,
  onOpenSettings,
}) => {
  const { emitEvent } = useDopamineStage();
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  const nameA = partnerA?.name ?? 'Pessoa A';
  const nameB = partnerB?.name ?? 'Pessoa B';

  const memberNamesByUid = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const member of Object.values(household.members)) {
      map[member.uid] = member.name;
    }
    return map;
  }, [household.members]);

  const poolSummary = React.useMemo(
    () => computeFamilyCashPoolSummary(accounts, household),
    [accounts, household],
  );
  const bankItems = React.useMemo(
    () => buildBankLiquidityBarItems(poolSummary, memberNamesByUid),
    [memberNamesByUid, poolSummary],
  );

  const isFamilyPool = isFamilyPoolMode(household);
  const isSolo = household.profileMode === 'individual_solo';
  const modeCopy = getHouseholdModeCopy(
    household.settings.splitRuleMode,
    household.profileMode,
  );

  // Estado 1: Carregando
  if (isLoading) {
    return (
      <BentoCard
        title={modeCopy.title}
        subtitle={`Competência ${equalization.monthKey}`}
      >
        <div
          data-testid="partner-equalization-loading"
          role="status"
          aria-live="polite"
          className="space-y-3 py-2 animate-pulse"
        >
          <div className="h-9 w-48 rounded-xl bg-[var(--bg-surface-elevated)]" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="h-16 rounded-2xl bg-[var(--bg-surface-elevated)]" />
            <div className="h-16 rounded-2xl bg-[var(--bg-surface-elevated)]" />
            <div className="h-16 rounded-2xl bg-[var(--bg-surface-elevated)]" />
          </div>
          <div className="h-24 rounded-2xl bg-[var(--bg-surface-elevated)]" />
        </div>
      </BentoCard>
    );
  }

  // Estado 2: Erro recuperável
  if (errorMessage) {
    return (
      <BentoCard
        title={modeCopy.title}
        subtitle={`Competência ${equalization.monthKey}`}
      >
        <div
          data-testid="partner-equalization-error"
          role="alert"
          className="rounded-2xl border border-[#F15B4C]/40 bg-[#F15B4C]/10 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-5 h-5 text-[var(--text-coral)] shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[var(--text-primary)]">
                Não foi possível atualizar a visão dos bancos
              </p>
              <p className="text-[var(--text-secondary)]">{errorMessage}</p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Tentar novamente</span>
            </button>
          )}
        </div>
      </BentoCard>
    );
  }

  // Estado 3: Vazio (sem contas operacionais ativas)
  if (poolSummary.accountsCount === 0) {
    return (
      <BentoCard
        title={modeCopy.title}
        subtitle={`Competência ${equalization.monthKey} · ${modeCopy.subtitle}`}
        rightAction={
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/14 border border-[#10B981]/35 text-xs font-bold text-[var(--text-emerald)]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{modeCopy.statusBadge}</span>
          </span>
        }
      >
        <div
          data-testid="partner-equalization-empty"
          className="bento-subcard p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <Landmark className="w-5 h-5 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-bold text-[var(--text-primary)] text-sm">
                Nenhuma conta bancária ativa neste momento
              </p>
              <p className="text-[var(--text-secondary)]">
                Adicione pelo menos uma conta corrente ou carteira para enxergar{' '}
                {isSolo ? 'seus saldos reunidos' : 'o dinheiro da família por banco'}.
              </p>
            </div>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>Adicionar conta em Ajustes</span>
            </button>
          )}
        </div>
      </BentoCard>
    );
  }

  // Estado 4A: Dinheiro da Família (Padrão oficial V3) ou Solo
  if (isFamilyPool || isSolo) {
    return (
      <BentoCard
        title={modeCopy.title}
        subtitle={`Competência ${equalization.monthKey} · ${modeCopy.subtitle}`}
        rightAction={
          <span
            data-testid="family-pool-status-badge"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/14 border border-[#10B981]/35 text-xs font-bold text-[var(--text-emerald)] whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{modeCopy.statusBadge}</span>
          </span>
        }
      >
        <div data-testid="family-pool-card" className="space-y-5">
          {/* Saldo Total Reunido + Resumo do Mês */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {isSolo ? 'Seu caixa reunido' : FAMILY_POOL_COPY.familyCashLabel}
                </p>
                <p
                  data-testid="family-pool-total-cash"
                  className="font-editorial text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tabular-nums"
                >
                  {formatBRL(poolSummary.totalFamilyCashCents)}
                </p>
              </div>
              <p className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                {poolSummary.accountsCount}{' '}
                {poolSummary.accountsCount === 1
                  ? 'conta operacional'
                  : 'contas operacionais'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  Entrou no mês
                </span>
                <span className="text-sm sm:text-base font-bold text-[var(--text-emerald)] tabular-nums">
                  {formatBRL(monthlyInflowsCents)}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  Saiu no mês
                </span>
                <span className="text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums">
                  {formatBRL(monthlyOutflowsCents)}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  {isSolo ? 'Guardado em metas' : 'Aportado juntos'}
                </span>
                <span className="text-sm sm:text-base font-bold text-[var(--pop-cobalt)] tabular-nums">
                  {formatBRL(monthlyContributedCents)}
                </span>
              </div>
            </div>
          </div>

          {/* Lista horizontal: Em qual banco está o dinheiro hoje */}
          <div data-testid="family-pool-bank-bars" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[var(--pop-cobalt)]" />
                <span>Em qual banco está o dinheiro hoje</span>
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Saldo separado apenas para consulta
              </span>
            </div>

            <ul className="space-y-2.5">
              {bankItems.map((bank) => (
                <li
                  key={bank.accountId}
                  className="bento-subcard p-3 sm:p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                        {bank.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {bank.institution} · {bank.ownerLabel}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                        {formatBRL(bank.balanceCents)}
                      </p>
                      <p className="text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                        {bank.sharePercentLabel} do caixa
                      </p>
                    </div>
                  </div>
                  <div
                    className="h-2 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-[#4B6BFB] transition-all duration-300"
                      style={{ width: `${bank.barWidthPct}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed flex items-start gap-2 pt-0.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
              <span>
                {isSolo
                  ? 'Serve para saber de qual conta pagar suas contas sem precisar somar manualmente.'
                  : 'Serve só para saber de qual conta pagar um boleto — sem dívida entre vocês.'}
              </span>
            </p>
          </div>
        </div>
      </BentoCard>
    );
  }

  // Estado 4B: Modo antigo ativado (Opt-in explícito legado)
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
        label: 'Modo antigo — ajuste entre contas',
        referenceDate,
      });
    }
  };

  return (
    <BentoCard
      title="Modo antigo ativado"
      subtitle={`Competência ${equalization.monthKey} · ${resolveSplitRuleLabel(household.settings.splitRuleMode)} (${weightAPercent}% / ${weightBPercent}%)`}
      rightAction={
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="legacy-mode-active-badge"
            className="px-3 py-1 rounded-full bg-[#F9C846]/20 border border-[#F59E0B]/40 text-xs font-bold text-[#92400E] dark:text-[#FCD34D] whitespace-nowrap"
          >
            Modo antigo ativado
          </span>
          {onSwitchToFamilyPool && (
            <button
              type="button"
              onClick={onSwitchToFamilyPool}
              data-testid="return-family-pool-card-btn"
              className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-95 whitespace-nowrap"
            >
              <span>Voltar ao Dinheiro da Família</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bento-subcard p-4 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Despesas conjuntas
            </span>
            <p className="text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
              {formatBRL(equalization.totalSharedExpenseCents)}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Total da casa no ciclo
            </p>
          </div>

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
                  Parte {weightAPercent}% ({formatBRL(equalization.dueQuotaPartnerACents)})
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
                  Parte {weightBPercent}% ({formatBRL(equalization.dueQuotaPartnerBCents)})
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

        {isSettled ? (
          <div className="rounded-2xl border border-[var(--text-emerald)]/35 bg-[var(--text-emerald)]/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <JuntoMascot
              mood="flower_wink"
              size="sm"
              headline="Tudo equilibrado entre vocês!"
              message="As despesas conjuntas deste ciclo estão em equilíbrio."
            />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--text-emerald)]/15 text-[var(--text-emerald)] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Sem diferença pendente</span>
            </span>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Diferença sugerida no modo antigo
              </p>
              <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                <span className="font-bold">{debtorName}</span> envia{' '}
                <strong className="font-editorial text-lg text-[var(--text-emerald)] tabular-nums">
                  {formatBRL(equalization.transferAmountCents)}
                </strong>{' '}
                para <span className="font-bold">{creditorName}</span>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Transferência soma-zero entre contas sem alterar gastos nem receitas.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSettlement}
              data-testid="register-partner-settlement-btn"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:brightness-95 transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Registrar transferência</span>
            </button>
          </div>
        )}
      </div>
    </BentoCard>
  );
};
