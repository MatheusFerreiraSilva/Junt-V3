import type {
  Cents,
  Household,
  InstallmentPurchase,
  ISODate,
  Member,
  MonthKey,
  PaymentMethod,
  Transaction,
  TriageStatus,
  ViewScope,
} from '../types/finance';
import {
  allocateByWeights,
  safeAdd,
  sanitizeNumber,
} from '../utils/currency';
import { projectAllInstallmentsForMonth } from './occurrenceProjection';

export type LedgerFlowDirection = 'inflow' | 'outflow' | 'neutral_transfer';

export interface UnifiedLedgerEntry {
  id: string;
  date: ISODate;
  monthKey: MonthKey;
  description: string;
  categoryId: string;
  effectiveAmountCents: Cents;
  originalAmountCents: Cents;
  flowDirection: LedgerFlowDirection;
  sourceKind: 'transaction' | 'virtual_installment';
  paymentMethod: PaymentMethod;
  creditCardId?: string;
  paidByUid: string;
  scope: ViewScope;
  isSettled: boolean;
  triageStatus: TriageStatus;
  badgeLabel?: string;
}

export interface ResolvedPartners {
  partnerA?: Member;
  partnerB?: Member;
}

/**
 * Identifica determinísticamente `partnerA` (`owner`) e `partnerB` (`partner`) no household.
 */
export function resolveHouseholdPartners(household: Household): ResolvedPartners {
  const members = Object.values(household.members).sort((a, b) =>
    a.uid.localeCompare(b.uid),
  );
  const owner = members.find((m) => m.role === 'owner') ?? members[0];
  const partner =
    members.find((m) => m.role === 'partner' && m.uid !== owner?.uid) ??
    members.find((m) => m.uid !== owner?.uid);
  return { partnerA: owner, partnerB: partner };
}

/**
 * Calcula o peso do Parceiro A (`0..1`) para despesas compartilhadas segundo as regras do household.
 */
export function resolvePartnerAWeight(
  household: Household,
  categoryId?: string,
  customPartnerAWeight?: number,
): number {
  if (typeof customPartnerAWeight === 'number' && Number.isFinite(customPartnerAWeight)) {
    return Math.min(1, Math.max(0, customPartnerAWeight));
  }

  if (household.profileMode === 'individual_solo') {
    return 1;
  }

  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  if (!partnerA || !partnerB) {
    return 1;
  }

  const mode = household.settings.splitRuleMode;
  if (
    mode === 'custom_category' &&
    categoryId &&
    household.settings.customCategorySplits &&
    typeof household.settings.customCategorySplits[categoryId] === 'number'
  ) {
    return Math.min(
      1,
      Math.max(0, sanitizeNumber(household.settings.customCategorySplits[categoryId], 0.5)),
    );
  }

  if (mode === 'proportional') {
    const wA = Math.max(0, sanitizeNumber(partnerA.incomeWeight, 0));
    const wB = Math.max(0, sanitizeNumber(partnerB.incomeWeight, 0));
    const sumW = wA + wB;
    if (sumW > 0) {
      return wA / sumW;
    }

    const incA = Math.max(0, sanitizeNumber(partnerA.monthlyIncomeCents, 0));
    const incB = Math.max(0, sanitizeNumber(partnerB.monthlyIncomeCents, 0));
    const sumInc = incA + incB;
    if (sumInc > 0) {
      return incA / sumInc;
    }
  }

  return 0.5;
}

/**
 * Converte um valor em centavos atribuído a `itemScope` para a parcela efetiva visível em `targetScope`,
 * garantindo conservação estrita de centavos (`partnerA + partnerB === couple`).
 */
export function resolveAmountForScope(
  amountCents: Cents,
  itemScope: ViewScope,
  categoryId: string,
  targetScope: ViewScope,
  household: Household,
  customPartnerAWeight?: number,
): Cents {
  const safeAmount = Math.max(0, Math.round(sanitizeNumber(amountCents, 0)));
  if (safeAmount === 0) return 0;

  if (household.profileMode === 'individual_solo') {
    return safeAmount;
  }

  if (targetScope === 'couple') {
    return itemScope === 'couple' ? safeAmount : 0;
  }

  if (itemScope === targetScope) {
    return safeAmount;
  }

  if (itemScope === 'couple') {
    const weightA = resolvePartnerAWeight(
      household,
      categoryId,
      customPartnerAWeight,
    );
    const [shareA, shareB] = allocateByWeights(safeAmount, [
      weightA,
      Math.max(0, 1 - weightA),
    ]);
    return targetScope === 'partnerA' ? shareA : shareB;
  }

  return 0;
}

/**
 * Resolve o valor efetivo de uma `Transaction` para um `ViewScope` (e opcionalmente `categoryFilter`),
 * respeitando `PurchaseSplit` mistos e regras de rateio sem nunca exceder `tx.amountCents`.
 */
export function resolveTransactionEffectiveAmountForScope(
  tx: Transaction,
  scope: ViewScope,
  household: Household,
  categoryFilter?: string,
): Cents {
  if (tx.splits && tx.splits.length > 0) {
    let total = 0;
    for (const split of tx.splits) {
      if (categoryFilter && split.categoryId !== categoryFilter) {
        continue;
      }
      total = safeAdd(
        total,
        resolveAmountForScope(
          split.amountCents,
          split.paidForScope,
          split.categoryId,
          scope,
          household,
          split.customPartnerAWeight,
        ),
      );
    }
    return Math.min(tx.amountCents, total);
  }

  if (categoryFilter && tx.categoryId !== categoryFilter) {
    return 0;
  }

  return resolveAmountForScope(
    tx.amountCents,
    tx.scope,
    tx.categoryId,
    scope,
    household,
  );
}

export interface BuildUnifiedLedgerParams {
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  targetMonth: MonthKey;
  scope: ViewScope;
  household: Household;
  includeProjectedInstallments?: boolean;
}

function resolveFlowDirection(tx: Transaction): LedgerFlowDirection {
  switch (tx.type) {
    case 'income':
      return 'inflow';
    case 'expense':
      return 'outflow';
    case 'internal_transfer':
    case 'invoice_payment':
    case 'vault_reserve':
    case 'pot_movement':
    default:
      return 'neutral_transfer';
  }
}

function resolveTransactionBadge(tx: Transaction): string | undefined {
  if (
    tx.type === 'internal_transfer' ||
    tx.type === 'invoice_payment' ||
    tx.type === 'vault_reserve' ||
    tx.type === 'pot_movement'
  ) {
    return 'Transferência Interna';
  }
  if (tx.splitPayments && tx.splitPayments.length > 1) {
    return 'Divisão entre bancos';
  }
  if (tx.splits && tx.splits.length > 0) {
    return 'Rateio Misto';
  }
  if (tx.triageStatus === 'possible_duplicate') {
    return 'Possível Duplicidade';
  }
  if (tx.isProgrammed) {
    return 'Programado';
  }
  return undefined;
}

/**
 * Consolida o Livro-Razão Unificado do mês `targetMonth` com proteção contra
 * duplicação de parcelas (Lei #5) e neutralização de transferências internas (Lei #9).
 */
export function buildUnifiedLedger({
  transactions,
  installments,
  targetMonth,
  scope,
  household,
  includeProjectedInstallments = true,
}: BuildUnifiedLedgerParams): UnifiedLedgerEntry[] {
  const entries: UnifiedLedgerEntry[] = [];

  for (const tx of transactions) {
    if (tx.monthKey !== targetMonth) continue;

    // Lei #5: ignora transações legadas duplicadas ligadas a um parcelamento mestre
    if (includeProjectedInstallments && tx.installmentPurchaseId) {
      continue;
    }

    const effectiveAmountCents = resolveTransactionEffectiveAmountForScope(
      tx,
      scope,
      household,
    );

    if (effectiveAmountCents <= 0) {
      continue;
    }

    entries.push({
      id: tx.id,
      date: tx.date,
      monthKey: tx.monthKey,
      description: tx.description,
      categoryId: tx.categoryId,
      effectiveAmountCents,
      originalAmountCents: tx.amountCents,
      flowDirection: resolveFlowDirection(tx),
      sourceKind: 'transaction',
      paymentMethod: tx.paymentMethod,
      creditCardId: tx.creditCardId,
      paidByUid: tx.paidByUid,
      scope: tx.scope,
      isSettled: tx.isSettled,
      triageStatus: tx.triageStatus,
      badgeLabel: resolveTransactionBadge(tx),
    });
  }

  if (includeProjectedInstallments) {
    const purchaseById = new Map<string, InstallmentPurchase>();
    for (const p of installments) {
      purchaseById.set(p.id, p);
    }

    const virtualOccurrences = projectAllInstallmentsForMonth(
      installments,
      targetMonth,
    );

    for (const occ of virtualOccurrences) {
      const effectiveAmountCents = resolveAmountForScope(
        occ.amountCents,
        occ.scope,
        occ.categoryId,
        scope,
        household,
      );

      if (effectiveAmountCents <= 0) {
        continue;
      }

      const master = purchaseById.get(occ.installmentPurchaseId);
      entries.push({
        id: `virt_${occ.installmentPurchaseId}_${occ.installmentNumber}`,
        date: master?.purchaseDate ?? `${targetMonth}-01`,
        monthKey: occ.monthKey,
        description: occ.description,
        categoryId: occ.categoryId,
        effectiveAmountCents,
        originalAmountCents: occ.amountCents,
        flowDirection: 'outflow',
        sourceKind: 'virtual_installment',
        paymentMethod: 'credit',
        creditCardId: occ.creditCardId,
        paidByUid: occ.paidByUid,
        scope: occ.scope,
        isSettled: false,
        triageStatus: 'verified',
        badgeLabel: `Parcela ${occ.installmentNumber}/${occ.installmentCount}`,
      });
    }
  }

  entries.sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    if (dateCompare !== 0) return dateCompare;
    return a.id.localeCompare(b.id);
  });

  return entries;
}
