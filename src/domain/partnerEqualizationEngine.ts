import type {
  Cents,
  CoupleAgreement,
  Household,
  InstallmentPurchase,
  MonthKey,
  PartnerEqualizationResult,
  SafeToSpendResult,
  ShieldStatusResult,
  Transaction,
} from '../types/finance';
import {
  allocateByWeights,
  formatBRL,
  safeAdd,
  safeSub,
} from '../utils/currency';
import {
  FAMILY_POOL_COPY,
  isFamilyPoolMode,
} from './familyPoolHelpers';
import { projectAllInstallmentsForMonth } from './occurrenceProjection';
import {
  resolveHouseholdPartners,
  resolvePartnerAWeight,
} from './unifiedLedger';

export interface CalculatePartnerEqualizationParams {
  household: Household;
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  targetMonth: MonthKey;
}

interface SharedExpenseItem {
  amountCents: Cents;
  categoryId: string;
  paidByUid: string;
  customPartnerAWeight?: number;
}

/**
 * Calcula a equalização bilateral entre Parceiro A e Parceiro B nas despesas compartilhadas do mês (Lei #8).
 */
export function calculatePartnerEqualization({
  household,
  transactions,
  installments,
  targetMonth,
}: CalculatePartnerEqualizationParams): PartnerEqualizationResult {
  const { partnerA, partnerB } = resolveHouseholdPartners(household);

  if (household.profileMode === 'individual_solo' || !partnerA || !partnerB) {
    return {
      enabled: false,
      monthKey: targetMonth,
      totalSharedExpenseCents: 0,
      totalSharedCents: 0,
      partnerAPaidCents: 0,
      partnerBPaidCents: 0,
      paidByPartnerACents: 0,
      paidByPartnerBCents: 0,
      partnerADueCents: 0,
      partnerBDueCents: 0,
      dueQuotaPartnerACents: 0,
      dueQuotaPartnerBCents: 0,
      partnerAWeight: 1,
      balanceDeltaACents: 0,
      settlementBalancePartnerACents: 0,
      debtorRole: 'settled',
      creditorRole: 'settled',
      debtorUid: null,
      creditorUid: null,
      settlementAmountCents: 0,
      transferAmountCents: 0,
    };
  }

  const sharedItems: SharedExpenseItem[] = [];

  const familyPoolActive = isFamilyPoolMode(household);

  for (const tx of transactions) {
    if (tx.monthKey !== targetMonth) continue;
    if (tx.type !== 'expense') continue;
    if (tx.isProgrammed) continue;
    if (tx.installmentPurchaseId) continue;

    if (
      familyPoolActive &&
      tx.scope === 'couple' &&
      tx.splitPayments &&
      tx.splitPayments.length > 0
    ) {
      const legsSum = tx.splitPayments.reduce(
        (acc, leg) => safeAdd(acc, Math.max(0, Math.round(leg.amountCents))),
        0,
      );
      if (legsSum === tx.amountCents && tx.amountCents > 0) {
        for (const leg of tx.splitPayments) {
          if (leg.amountCents <= 0) continue;
          sharedItems.push({
            amountCents: leg.amountCents,
            categoryId: tx.categoryId,
            paidByUid: leg.ownerId ?? tx.paidByUid,
          });
        }
        continue;
      }
    }

    if (tx.splits && tx.splits.length > 0) {
      for (const split of tx.splits) {
        if (split.paidForScope !== 'couple' || split.amountCents <= 0) continue;
        sharedItems.push({
          amountCents: split.amountCents,
          categoryId: split.categoryId,
          paidByUid: tx.paidByUid,
          customPartnerAWeight: split.customPartnerAWeight,
        });
      }
      continue;
    }

    if (tx.scope === 'couple' && tx.amountCents > 0) {
      sharedItems.push({
        amountCents: tx.amountCents,
        categoryId: tx.categoryId,
        paidByUid: tx.paidByUid,
      });
    }
  }

  const virtualInstallments = projectAllInstallmentsForMonth(
    installments,
    targetMonth,
    { scope: 'couple' },
  );
  for (const occ of virtualInstallments) {
    if (occ.amountCents <= 0) continue;
    sharedItems.push({
      amountCents: occ.amountCents,
      categoryId: occ.categoryId,
      paidByUid: occ.paidByUid,
    });
  }

  let totalSharedCents: Cents = 0;
  let paidByPartnerACents: Cents = 0;
  let paidByPartnerBCents: Cents = 0;

  for (const item of sharedItems) {
    totalSharedCents = safeAdd(totalSharedCents, item.amountCents);
    if (item.paidByUid === partnerB.uid) {
      paidByPartnerBCents = safeAdd(paidByPartnerBCents, item.amountCents);
    } else {
      paidByPartnerACents = safeAdd(paidByPartnerACents, item.amountCents);
    }
  }

  if (familyPoolActive) {
    const paidRatioA =
      totalSharedCents > 0 ? paidByPartnerACents / totalSharedCents : 0.5;
    return {
      enabled: true,
      monthKey: targetMonth,
      totalSharedExpenseCents: totalSharedCents,
      totalSharedCents,
      partnerAPaidCents: paidByPartnerACents,
      partnerBPaidCents: paidByPartnerBCents,
      paidByPartnerACents,
      paidByPartnerBCents,
      partnerADueCents: paidByPartnerACents,
      partnerBDueCents: paidByPartnerBCents,
      dueQuotaPartnerACents: paidByPartnerACents,
      dueQuotaPartnerBCents: paidByPartnerBCents,
      partnerAWeight: paidRatioA,
      balanceDeltaACents: 0,
      settlementBalancePartnerACents: 0,
      debtorRole: 'settled',
      creditorRole: 'settled',
      debtorUid: null,
      creditorUid: null,
      settlementAmountCents: 0,
      transferAmountCents: 0,
    };
  }

  let dueQuotaPartnerACents: Cents = 0;
  let partnerAWeight = 0.5;

  if (household.settings.splitRuleMode === 'custom_category') {
    for (const item of sharedItems) {
      const itemWeightA = resolvePartnerAWeight(
        household,
        item.categoryId,
        item.customPartnerAWeight,
      );
      const [shareA] = allocateByWeights(item.amountCents, [
        itemWeightA,
        Math.max(0, 1 - itemWeightA),
      ]);
      dueQuotaPartnerACents = safeAdd(dueQuotaPartnerACents, shareA ?? 0);
    }
    partnerAWeight =
      totalSharedCents > 0 ? dueQuotaPartnerACents / totalSharedCents : 0.5;
  } else {
    partnerAWeight = resolvePartnerAWeight(household);
    const [shareA] = allocateByWeights(totalSharedCents, [
      partnerAWeight,
      Math.max(0, 1 - partnerAWeight),
    ]);
    dueQuotaPartnerACents = shareA ?? 0;
  }

  const dueQuotaPartnerBCents = safeSub(totalSharedCents, dueQuotaPartnerACents);
  const settlementBalancePartnerACents = safeSub(
    paidByPartnerACents,
    dueQuotaPartnerACents,
  );

  let debtorRole: 'partnerA' | 'partnerB' | 'settled' = 'settled';
  let creditorRole: 'partnerA' | 'partnerB' | 'settled' = 'settled';
  let debtorUid: string | null = null;
  let creditorUid: string | null = null;
  let transferAmountCents: Cents = 0;

  if (settlementBalancePartnerACents > 0) {
    debtorRole = 'partnerB';
    creditorRole = 'partnerA';
    debtorUid = partnerB.uid;
    creditorUid = partnerA.uid;
    transferAmountCents = settlementBalancePartnerACents;
  } else if (settlementBalancePartnerACents < 0) {
    debtorRole = 'partnerA';
    creditorRole = 'partnerB';
    debtorUid = partnerA.uid;
    creditorUid = partnerB.uid;
    transferAmountCents = Math.abs(settlementBalancePartnerACents);
  }

  return {
    enabled: true,
    monthKey: targetMonth,
    totalSharedExpenseCents: totalSharedCents,
    totalSharedCents,
    partnerAPaidCents: paidByPartnerACents,
    partnerBPaidCents: paidByPartnerBCents,
    paidByPartnerACents,
    paidByPartnerBCents,
    partnerADueCents: dueQuotaPartnerACents,
    partnerBDueCents: dueQuotaPartnerBCents,
    dueQuotaPartnerACents,
    dueQuotaPartnerBCents,
    partnerAWeight,
    balanceDeltaACents: settlementBalancePartnerACents,
    settlementBalancePartnerACents,
    debtorRole,
    creditorRole,
    debtorUid,
    creditorUid,
    settlementAmountCents: transferAmountCents,
    transferAmountCents,
  };
}

export interface BuildCopilotSummaryParams {
  household: Household;
  targetMonth: MonthKey;
  equalization: PartnerEqualizationResult;
  safeToSpend: SafeToSpendResult;
  shieldStatus: ShieldStatusResult;
  agreements: CoupleAgreement[];
}

/**
 * Gera resumo humano pronto para envio via WhatsApp no Modo Copiloto (Lei #8).
 */
export function buildCopilotWhatsAppSummary({
  household,
  targetMonth,
  equalization,
  safeToSpend,
  shieldStatus,
  agreements,
}: BuildCopilotSummaryParams): string {
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  const nameA = partnerA?.name ?? 'Parceiro(a) A';
  const nameB = partnerB?.name ?? 'Parceiro(a) B';

  let settlementLine = isFamilyPoolMode(household)
    ? FAMILY_POOL_COPY.whatsappLine
    : 'Acerto do mês: tudo quitado entre vocês!';
  if (
    !isFamilyPoolMode(household) &&
    equalization.enabled &&
    equalization.transferAmountCents > 0
  ) {
    const debtorName =
      equalization.debtorRole === 'partnerA' ? nameA : nameB;
    const creditorName =
      equalization.creditorRole === 'partnerA' ? nameA : nameB;
    settlementLine = `Acerto do mês: ${debtorName} transfere ${formatBRL(equalization.transferAmountCents)} para ${creditorName}.`;
  }

  const visibleAgreements = isFamilyPoolMode(household)
    ? agreements.filter((a) => a.ruleType !== 'split_rule')
    : agreements;
  const agreementsBlock =
    visibleAgreements.length > 0
      ? visibleAgreements
          .slice(0, 4)
          .map((a) => `• ${a.title}: ${a.valueLabel}`)
          .join('\n')
      : isFamilyPoolMode(household)
        ? '• Sem acerto entre vocês — tudo soma no caixa da família.'
        : '• Nenhum combinado registrado ainda.';

  return [
    `Resumo Juntô (${targetMonth}) — ${household.name}`,
    '',
    `1) Livre para Gastar: ${formatBRL(safeToSpend.safeToSpendCents)} (cota diária segura de ${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia)`,
    `2) ${settlementLine}`,
    `3) Escudo Patrimonial: ${shieldStatus.shieldedMonths.toFixed(1).replace('.', ',')} meses blindados (${formatBRL(shieldStatus.shieldBalanceCents)}) — Fase ${shieldStatus.phase}: ${shieldStatus.phaseLabel}`,
    '',
    'Combinados ativos do casal:',
    agreementsBlock,
  ].join('\n');
}
