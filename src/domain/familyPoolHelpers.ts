/**
 * Engine Pura do "Dinheiro da Família" (Etapa V3-04 · Protocolo 17).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero React, zero DOM, zero efeitos colaterais.
 * - Todo valor monetário é inteiro em centavos (`Cents`), sem `-0`, `NaN` ou `Infinity`.
 * - No modo oficial `Dinheiro da Família` (`family_pool`), todas as contas operacionais
 *   somam no caixa da família e a dívida entre parceiros é SEMPRE `R$ 0,00`.
 * - `splitPayments` ("Divisão entre bancos") apenas concilia extratos bancários —
 *   a despesa ou receita da família continua sendo contada UMA ÚNICA VEZ (`tx.amountCents`).
 * - Protocolo Refino: linguagem natural em português do Brasil em toda cópia exposta.
 */

import type {
  BankAccount,
  Cents,
  Household,
  HouseholdSettings,
  SplitPaymentLeg,
  SplitRuleMode,
  Transaction,
} from '../types/finance';
import { safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { resolveHouseholdPartners } from './unifiedLedger';

export const FAMILY_POOL_COPY = {
  modeLabel: 'Dinheiro da Família',
  splitLegsLabel: 'Divisão entre bancos',
  noSettlementLabel: 'Sem acerto entre vocês',
  familyCashLabel: 'Caixa da família',
  settledShortLabel: 'Sem acerto',
  equalizationSubtitle: 'Tudo soma no caixa da família · sem acerto entre vocês',
  whatsappLine:
    'Dinheiro da Família: tudo soma no caixa da casa. Sem acerto entre vocês!',
  migrationNote:
    'Casa atualizada para Dinheiro da Família. Suas contas seguem separadas só para bater o saldo de cada banco.',
} as const;

export const SPLIT_RULE_REFINO_LABELS: Readonly<Record<SplitRuleMode, string>> = {
  family_pool: FAMILY_POOL_COPY.modeLabel,
  '50_50': 'Divisão 50/50',
  proportional: 'Proporcional à renda',
  custom_category: 'Por categoria',
};

export interface SplitPaymentsValidationResult {
  valid: boolean;
  legs: SplitPaymentLeg[];
  totalCents: Cents;
  reason?: string;
}

export interface TransactionBankDelta {
  accountId: string;
  deltaCents: Cents;
}

export interface FamilyCashPoolAccountItem {
  accountId: string;
  name: string;
  institution: string;
  ownerUid: string | 'joint';
  balanceCents: Cents;
}

export interface FamilyCashPoolSummary {
  totalFamilyCashCents: Cents;
  partnerACashCents: Cents;
  partnerBCashCents: Cents;
  jointCashCents: Cents;
  accountsCount: number;
  byAccount: FamilyCashPoolAccountItem[];
  interPartnerDebtCents: 0;
  label: typeof FAMILY_POOL_COPY.modeLabel;
  settlementLabel: typeof FAMILY_POOL_COPY.noSettlementLabel;
}

function toSafeIntCents(value: unknown): Cents {
  const n = Math.round(sanitizeNumber(value, 0));
  return n === 0 ? 0 : n;
}

function isStrictPositiveIntCents(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    !Object.is(value, -0) &&
    value > 0
  );
}

/**
 * Indica se a casa opera no modo oficial "Dinheiro da Família".
 */
export function isFamilyPoolMode(
  household: Pick<Household, 'settings'> | HouseholdSettings,
): boolean {
  const settings = 'settings' in household ? household.settings : household;
  return settings.splitRuleMode === 'family_pool';
}

/**
 * Retorna o rótulo amigável em português (Protocolo Refino) para o modo de organização do casal.
 */
export function resolveSplitRuleLabel(mode: SplitRuleMode): string {
  return SPLIT_RULE_REFINO_LABELS[mode] ?? FAMILY_POOL_COPY.modeLabel;
}

/**
 * Mapeia um modo legado para o identificador gravado em `migratedFromSplitMode`.
 */
export function mapLegacySplitModeOrigin(
  mode: SplitRuleMode,
): 'proportional' | 'equal' | null {
  if (mode === '50_50') return 'equal';
  if (mode === 'proportional' || mode === 'custom_category') {
    return 'proportional';
  }
  return null;
}

/**
 * Migra de forma pura e idempotente as configurações da casa para "Dinheiro da Família".
 * Respeita estritamente `legacySplitOptIn === true` para nunca sobrescrever escolha explícita.
 */
export function migrateHouseholdSettingsToFamilyPool(
  settings: HouseholdSettings,
): HouseholdSettings {
  if (settings.legacySplitOptIn === true) {
    return { ...settings };
  }

  if (settings.splitRuleMode === 'family_pool') {
    return {
      ...settings,
      legacySplitOptIn: false,
      ...(settings.migratedFromSplitMode !== undefined
        ? { migratedFromSplitMode: settings.migratedFromSplitMode }
        : {}),
    };
  }

  const origin = mapLegacySplitModeOrigin(settings.splitRuleMode);

  return {
    ...settings,
    splitRuleMode: 'family_pool',
    migratedFromSplitMode: settings.migratedFromSplitMode ?? origin,
    legacySplitOptIn: false,
  };
}

/**
 * Valida e normaliza a divisão entre bancos (`splitPayments`).
 * - Cada perna precisa ter `accountId` não vazio e valor inteiro > 0 em centavos.
 * - Pernas repetidas para o mesmo banco são somadas preservando o total exato.
 * - A soma final precisa ser EXATAMENTE igual a `amountCents`.
 */
export function normalizeAndValidateSplitPayments(
  amountCents: Cents,
  legs: SplitPaymentLeg[] | undefined,
  validAccountIds?: ReadonlySet<string>,
): SplitPaymentsValidationResult {
  if (!legs || legs.length === 0) {
    return {
      valid: true,
      legs: [],
      totalCents: 0,
    };
  }

  const expectedTotal = toSafeIntCents(amountCents);
  if (expectedTotal <= 0) {
    return {
      valid: false,
      legs: [],
      totalCents: 0,
      reason: 'Divisão entre bancos exige um valor total maior que zero.',
    };
  }

  const aggregated = new Map<string, SplitPaymentLeg>();

  for (const leg of legs) {
    const accountId = typeof leg?.accountId === 'string' ? leg.accountId.trim() : '';
    if (!accountId) {
      return {
        valid: false,
        legs: [],
        totalCents: 0,
        reason: 'Cada parte da divisão entre bancos precisa indicar uma conta válida.',
      };
    }

    if (validAccountIds && !validAccountIds.has(accountId)) {
      return {
        valid: false,
        legs: [],
        totalCents: 0,
        reason: 'Uma das contas da divisão entre bancos não foi encontrada.',
      };
    }

    if (!isStrictPositiveIntCents(leg.amountCents)) {
      return {
        valid: false,
        legs: [],
        totalCents: 0,
        reason:
          'Cada parte da divisão entre bancos deve ser um valor inteiro em centavos maior que zero.',
      };
    }

    const existing = aggregated.get(accountId);
    const ownerId =
      typeof leg.ownerId === 'string' && leg.ownerId.trim().length > 0
        ? leg.ownerId.trim()
        : undefined;

    if (existing) {
      aggregated.set(accountId, {
        accountId,
        amountCents: safeAdd(existing.amountCents, leg.amountCents),
        ...(existing.ownerId
          ? { ownerId: existing.ownerId }
          : ownerId
            ? { ownerId }
            : {}),
      });
    } else {
      aggregated.set(accountId, {
        accountId,
        amountCents: leg.amountCents,
        ...(ownerId ? { ownerId } : {}),
      });
    }
  }

  const normalizedLegs = Array.from(aggregated.values());
  const totalCents = normalizedLegs.reduce(
    (acc, item) => safeAdd(acc, item.amountCents),
    0,
  );

  if (totalCents !== expectedTotal) {
    return {
      valid: false,
      legs: [],
      totalCents,
      reason: 'A soma da divisão entre bancos precisa bater exatamente com o valor total.',
    };
  }

  return {
    valid: true,
    legs: normalizedLegs,
    totalCents,
  };
}

/**
 * Calcula os ajustes exatos por conta bancária para uma transação liquidada (não-crédito).
 * Quando `splitPayments` está presente e válido, distribui por banco sem duplicar o lançamento.
 * Quando `splitPayments` está presente porém inválido, não altera saldos em silêncio.
 */
export function resolveTransactionBankDeltas(
  tx: Transaction,
  directionSign: 1 | -1,
): TransactionBankDelta[] {
  if (!tx.isSettled || tx.paymentMethod === 'credit') {
    return [];
  }

  const safeAmount = toSafeIntCents(tx.amountCents);
  if (safeAmount <= 0) {
    return [];
  }

  if (tx.type === 'internal_transfer') {
    const deltas: TransactionBankDelta[] = [];
    if (tx.accountId) {
      deltas.push({
        accountId: tx.accountId,
        deltaCents: toSafeIntCents(-safeAmount * directionSign),
      });
    }
    if (tx.targetAccountId && tx.targetAccountId !== tx.accountId) {
      deltas.push({
        accountId: tx.targetAccountId,
        deltaCents: toSafeIntCents(safeAmount * directionSign),
      });
    }
    return deltas;
  }

  if (tx.type !== 'income' && tx.type !== 'expense') {
    return [];
  }

  const typeSign = tx.type === 'income' ? 1 : -1;

  if (tx.splitPayments && tx.splitPayments.length > 0) {
    const validation = normalizeAndValidateSplitPayments(
      safeAmount,
      tx.splitPayments,
    );
    if (!validation.valid) {
      return [];
    }
    return validation.legs.map((leg) => ({
      accountId: leg.accountId,
      deltaCents: toSafeIntCents(leg.amountCents * typeSign * directionSign),
    }));
  }

  if (!tx.accountId) {
    return [];
  }

  return [
    {
      accountId: tx.accountId,
      deltaCents: toSafeIntCents(safeAmount * typeSign * directionSign),
    },
  ];
}

/**
 * Soma todo o caixa operacional (não-cofre) das contas da família,
 * preservando a visão separada por banco sem gerar dívida entre parceiros.
 */
export function computeFamilyCashPoolSummary(
  accounts: BankAccount[],
  household: Household,
): FamilyCashPoolSummary {
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  let totalFamilyCashCents: Cents = 0;
  let partnerACashCents: Cents = 0;
  let partnerBCashCents: Cents = 0;
  let jointCashCents: Cents = 0;

  const byAccount: FamilyCashPoolAccountItem[] = [];

  for (const account of accounts) {
    if (account.isVaultAccount) continue;
    const balanceCents = toSafeIntCents(account.currentBalanceCents);
    totalFamilyCashCents = safeAdd(totalFamilyCashCents, balanceCents);

    if (account.ownerUid === 'joint') {
      jointCashCents = safeAdd(jointCashCents, balanceCents);
    } else if (partnerA && account.ownerUid === partnerA.uid) {
      partnerACashCents = safeAdd(partnerACashCents, balanceCents);
    } else if (partnerB && account.ownerUid === partnerB.uid) {
      partnerBCashCents = safeAdd(partnerBCashCents, balanceCents);
    } else {
      partnerACashCents = safeAdd(partnerACashCents, balanceCents);
    }

    byAccount.push({
      accountId: account.id,
      name: account.name,
      institution: account.institution,
      ownerUid: account.ownerUid,
      balanceCents,
    });
  }

  return {
    totalFamilyCashCents,
    partnerACashCents,
    partnerBCashCents,
    jointCashCents,
    accountsCount: byAccount.length,
    byAccount,
    interPartnerDebtCents: 0,
    label: FAMILY_POOL_COPY.modeLabel,
    settlementLabel: FAMILY_POOL_COPY.noSettlementLabel,
  };
}

/**
 * Aplica deltas bancários em uma lista de contas retornando novo array sem mutação.
 */
export function applyBankDeltasToAccounts(
  accounts: BankAccount[],
  deltas: TransactionBankDelta[],
): BankAccount[] {
  if (deltas.length === 0) return accounts;

  const deltaByAccount = new Map<string, Cents>();
  for (const entry of deltas) {
    deltaByAccount.set(
      entry.accountId,
      safeAdd(deltaByAccount.get(entry.accountId) ?? 0, entry.deltaCents),
    );
  }

  return accounts.map((acc) => {
    const delta = deltaByAccount.get(acc.id);
    if (!delta) return acc;
    return {
      ...acc,
      currentBalanceCents:
        delta >= 0
          ? safeAdd(acc.currentBalanceCents, delta)
          : safeSub(acc.currentBalanceCents, Math.abs(delta)),
    };
  });
}
