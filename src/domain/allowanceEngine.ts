/**
 * Motor Puro da "Mesada" Opcional (Etapa V3-11 · Protocolo de Domínio).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro, imutável e determinístico: zero React, zero DOM, zero Firebase.
 * - Valores monetários sempre em centavos inteiros (`Cents`), sem `NaN`, `Infinity` ou `-0`.
 * - Padrão obrigatório: `mode: 'off'` — impacto zero no Livre Hoje, sobra e fechamento.
 * - Plantões médicos (`scheduled` / `completed_pending`) nunca inflam a base de sobra.
 * - Conservação exata por Maiores Restos (`allocateByWeights` / `splitInstallmentCents`).
 * - Ponte explícita anti-dupla contagem com `Guardado para fatura` (`spendingTruthEngine.ts`).
 */

import type {
  AllowanceCarryoverLedger,
  AllowanceConfig,
  AllowanceInvoiceReserveCoverageMode,
  AllowanceMode,
  AllowanceRolloverPolicy,
  AllowanceSplitMode,
  AllowanceUnallocatedDestination,
  BankAccount,
  Cents,
  CreditCard,
  FixedBill,
  Household,
  InstallmentPurchase,
  InvoiceReserveEntry,
  ISODate,
  MedicalShift,
  MonthKey,
  Transaction,
  ViewScope,
} from '../types/finance';
import {
  allocateByWeights,
  safeAdd,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';
import { calculateSafeToSpend } from './safeToSpendEngine';
import { buildInvoiceReserveSummary } from './spendingTruthEngine';
import { resolveHouseholdPartners } from './unifiedLedger';

// ============================================================================
// CONSTANTES & NORMALIZAÇÃO SEGURA
// ============================================================================

export const DEFAULT_ALLOWANCE_CONFIG: Readonly<AllowanceConfig> = Object.freeze({
  mode: 'off' as const,
  monthlyPoolTargetCents: 0,
  splitMode: 'equal' as const,
  rolloverPolicy: 'reset' as const,
  rolloverCapPerPartnerCents: 0,
  invoiceReserveCoverageMode: 'credit_1x_only' as const,
  defaultSurplusDestination: 'keep_in_cash' as const,
});

const VALID_MODES: ReadonlySet<AllowanceMode> = new Set([
  'off',
  'optional_enabled',
]);

const VALID_SPLIT_MODES: ReadonlySet<AllowanceSplitMode> = new Set([
  'equal',
  'proportional_income',
  'custom_fixed',
]);

const VALID_ROLLOVER_POLICIES: ReadonlySet<AllowanceRolloverPolicy> = new Set([
  'reset',
  'accumulate_capped',
  'return_to_surplus',
]);

const VALID_RESERVE_MODES: ReadonlySet<AllowanceInvoiceReserveCoverageMode> =
  new Set(['credit_1x_only', 'full_open_invoice']);

const VALID_SURPLUS_DESTINATIONS: ReadonlySet<AllowanceUnallocatedDestination> =
  new Set(['shield_p1', 'dreams_p2', 'fire_queue', 'keep_in_cash']);

const EXCLUDED_ALLOWANCE_TX_TYPES: ReadonlySet<Transaction['type']> = new Set([
  'income',
  'internal_transfer',
  'invoice_payment',
  'vault_reserve',
  'pot_movement',
]);

const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normalizeZero(n: number): number {
  return n === 0 || Object.is(n, -0) ? 0 : n;
}

function toNonNegativeIntCents(value: unknown): Cents {
  const n = Math.round(sanitizeNumber(value, 0));
  return n > 0 ? normalizeZero(n) : 0;
}

function toSafeIntCents(value: unknown): Cents {
  return normalizeZero(Math.round(sanitizeNumber(value, 0)));
}

export interface AllowancePartnerRef {
  uid: string;
  name: string;
  monthlyIncomeCents: Cents;
  incomeWeight: number;
}

/**
 * Resolve os parceiros elegíveis para a Mesada em ordem determinística (`partnerA`, depois `partnerB`).
 * Em `individual_solo` ou casa com 1 membro, retorna apenas 1 titular.
 */
export function resolveAllowancePartners(
  household: Household,
): AllowancePartnerRef[] {
  const { partnerA, partnerB } = resolveHouseholdPartners(household);
  const list: AllowancePartnerRef[] = [];

  if (partnerA) {
    list.push({
      uid: partnerA.uid,
      name: partnerA.name,
      monthlyIncomeCents: toNonNegativeIntCents(partnerA.monthlyIncomeCents),
      incomeWeight: Math.max(0, sanitizeNumber(partnerA.incomeWeight, 0)),
    });
  }

  if (
    household.profileMode !== 'individual_solo' &&
    partnerB &&
    (!partnerA || partnerB.uid !== partnerA.uid)
  ) {
    list.push({
      uid: partnerB.uid,
      name: partnerB.name,
      monthlyIncomeCents: toNonNegativeIntCents(partnerB.monthlyIncomeCents),
      incomeWeight: Math.max(0, sanitizeNumber(partnerB.incomeWeight, 0)),
    });
  }

  return list;
}

/**
 * Normaliza qualquer configuração parcial ou legada de Mesada para um contrato seguro,
 * imutável, em centavos inteiros não negativos e sem `-0`.
 */
export function normalizeAllowanceConfig(
  input?: Partial<AllowanceConfig> | null,
): AllowanceConfig {
  const mode: AllowanceMode =
    input?.mode && VALID_MODES.has(input.mode)
      ? input.mode
      : DEFAULT_ALLOWANCE_CONFIG.mode;

  const splitMode: AllowanceSplitMode =
    input?.splitMode && VALID_SPLIT_MODES.has(input.splitMode)
      ? input.splitMode
      : DEFAULT_ALLOWANCE_CONFIG.splitMode;

  const rolloverPolicy: AllowanceRolloverPolicy =
    input?.rolloverPolicy && VALID_ROLLOVER_POLICIES.has(input.rolloverPolicy)
      ? input.rolloverPolicy
      : DEFAULT_ALLOWANCE_CONFIG.rolloverPolicy;

  const invoiceReserveCoverageMode: AllowanceInvoiceReserveCoverageMode =
    input?.invoiceReserveCoverageMode &&
    VALID_RESERVE_MODES.has(input.invoiceReserveCoverageMode)
      ? input.invoiceReserveCoverageMode
      : DEFAULT_ALLOWANCE_CONFIG.invoiceReserveCoverageMode;

  const defaultSurplusDestination: AllowanceUnallocatedDestination =
    input?.defaultSurplusDestination &&
    VALID_SURPLUS_DESTINATIONS.has(input.defaultSurplusDestination)
      ? input.defaultSurplusDestination
      : DEFAULT_ALLOWANCE_CONFIG.defaultSurplusDestination;

  const customFixedByPartnerId: Record<string, Cents> = {};
  if (
    input?.customFixedByPartnerId &&
    typeof input.customFixedByPartnerId === 'object' &&
    !Array.isArray(input.customFixedByPartnerId)
  ) {
    for (const [partnerId, rawVal] of Object.entries(
      input.customFixedByPartnerId,
    )) {
      const cleanId = partnerId.trim();
      if (!cleanId) continue;
      customFixedByPartnerId[cleanId] = toNonNegativeIntCents(rawVal);
    }
  }

  const base: AllowanceConfig = {
    mode,
    monthlyPoolTargetCents: toNonNegativeIntCents(input?.monthlyPoolTargetCents),
    splitMode,
    rolloverPolicy,
    rolloverCapPerPartnerCents: toNonNegativeIntCents(
      input?.rolloverCapPerPartnerCents,
    ),
    invoiceReserveCoverageMode,
    defaultSurplusDestination,
  };

  if (Object.keys(customFixedByPartnerId).length > 0) {
    base.customFixedByPartnerId = Object.freeze(customFixedByPartnerId);
  }

  return Object.freeze(base);
}

// ============================================================================
// BASE DE SOBRA REAL (REUSA SafeToSpend + EXCLUI PLANTÕES FUTUROS/PENDENTES)
// ============================================================================

export interface ComputeAllowanceSurplusParams {
  household: Household;
  accounts: BankAccount[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  fixedBills: FixedBill[];
  medicalShifts: MedicalShift[];
  targetMonth: MonthKey;
  referenceDate: ISODate;
  scope?: ViewScope;
  pendingFireContributionsCents?: Cents;
}

export interface AllowanceSurplusResult {
  rawSafeToSpendCents: Cents;
  pendingFireCommitmentsCents: Cents;
  excludedPendingShiftsCents: Cents;
  availableSurplusCents: Cents;
  deficitCents: Cents;
}

/**
 * Calcula a sobra disponível segura para alimentar a Mesada:
 * - Parte diretamente de `calculateSafeToSpend` (mesma verdade única do Cockpit).
 * - Exclui explicitamente compromissos pendentes em trânsito para a Carteira FIRE.
 * - Plantões `scheduled` e `completed_pending` permanecem 100% fora da base (`Lei #6`).
 */
export function computeAvailableSurplusForAllowance({
  household,
  accounts,
  transactions,
  installments,
  fixedBills,
  medicalShifts,
  targetMonth,
  referenceDate,
  scope = 'couple',
  pendingFireContributionsCents = 0,
}: ComputeAllowanceSurplusParams): AllowanceSurplusResult {
  const safeToSpend = calculateSafeToSpend({
    household,
    accounts,
    transactions,
    installments,
    fixedBills,
    medicalShifts,
    targetMonth,
    referenceDate,
    scope,
  });

  const rawSafeToSpendCents = toNonNegativeIntCents(safeToSpend.safeToSpendCents);
  const pendingFireCommitmentsCents = toNonNegativeIntCents(
    pendingFireContributionsCents,
  );
  const availableSurplusCents = Math.max(
    0,
    safeSub(rawSafeToSpendCents, pendingFireCommitmentsCents),
  );

  // Soma informativa de plantões scheduled / completed_pending (JAMAIS entram no availableSurplusCents)
  let scheduledExpectedNetCents = 0;
  for (const shift of medicalShifts) {
    if (shift.monthKey !== targetMonth || shift.status !== 'scheduled') continue;
    const expectedNet = Math.max(
      0,
      safeSub(
        toNonNegativeIntCents(shift.grossAmountCents),
        safeAdd(
          toNonNegativeIntCents(shift.taxReservedCents),
          toNonNegativeIntCents(shift.deductionsOrGlosasCents),
        ),
      ),
    );
    scheduledExpectedNetCents = safeAdd(scheduledExpectedNetCents, expectedNet);
  }

  const excludedPendingShiftsCents = safeAdd(
    toNonNegativeIntCents(safeToSpend.pendingShiftsReceivableCents),
    scheduledExpectedNetCents,
  );

  return Object.freeze({
    rawSafeToSpendCents,
    pendingFireCommitmentsCents,
    excludedPendingShiftsCents,
    availableSurplusCents,
    deficitCents: toNonNegativeIntCents(safeToSpend.deficitCents),
  });
}

// ============================================================================
// RATEIO EXATO DO BOLO DA MESADA (MAIORES RESTOS)
// ============================================================================

export interface AllocateAllowancePoolParams {
  effectivePoolCents: Cents;
  partners: readonly AllowancePartnerRef[];
  splitMode: AllowanceSplitMode;
  customFixedByPartnerId?: Record<string, Cents>;
}

export interface AllowancePartnerAllocation {
  partnerId: string;
  partnerName: string;
  allocatedCents: Cents;
}

export interface AllowanceAllocationResult {
  requestedPoolCents: Cents;
  effectivePoolCents: Cents;
  splitModeUsed: AllowanceSplitMode;
  fallbackApplied: 'none' | 'proportional_to_equal';
  scaledDownCustomFixed: boolean;
  allocations: readonly AllowancePartnerAllocation[];
  allocatedTotalCents: Cents;
}

/**
 * Divide `effectivePoolCents` entre os parceiros com conservação exata de centavos:
 * - `equal`: divisão igualitária por Maiores Restos (`10001c` em 2 → `[5001, 5000]`).
 * - `proportional_income`: proporcional a `monthlyIncomeCents`; se ambos forem `0`, cai
 *   automaticamente para `equal` (`fallbackApplied: 'proportional_to_equal'`).
 * - `custom_fixed`: usa os valores configurados; se a soma superar `effectivePoolCents`,
 *   reduz proporcionalmente preservando soma exata === `effectivePoolCents`.
 */
export function allocateAllowancePool({
  effectivePoolCents,
  partners,
  splitMode,
  customFixedByPartnerId,
}: AllocateAllowancePoolParams): AllowanceAllocationResult {
  const safePool = toNonNegativeIntCents(effectivePoolCents);
  const safePartners = partners;

  if (safePartners.length === 0) {
    return Object.freeze({
      requestedPoolCents: safePool,
      effectivePoolCents: 0,
      splitModeUsed: splitMode,
      fallbackApplied: 'none' as const,
      scaledDownCustomFixed: false,
      allocations: Object.freeze([]),
      allocatedTotalCents: 0,
    });
  }

  if (safePool === 0) {
    const zeros = safePartners.map((p) =>
      Object.freeze({
        partnerId: p.uid,
        partnerName: p.name,
        allocatedCents: 0,
      }),
    );
    return Object.freeze({
      requestedPoolCents: 0,
      effectivePoolCents: 0,
      splitModeUsed: splitMode,
      fallbackApplied: 'none' as const,
      scaledDownCustomFixed: false,
      allocations: Object.freeze(zeros),
      allocatedTotalCents: 0,
    });
  }

  if (splitMode === 'equal') {
    const shares = splitInstallmentCents(safePool, safePartners.length);
    const allocations = safePartners.map((p, idx) =>
      Object.freeze({
        partnerId: p.uid,
        partnerName: p.name,
        allocatedCents: toNonNegativeIntCents(shares[idx]),
      }),
    );
    return Object.freeze({
      requestedPoolCents: safePool,
      effectivePoolCents: safePool,
      splitModeUsed: 'equal' as const,
      fallbackApplied: 'none' as const,
      scaledDownCustomFixed: false,
      allocations: Object.freeze(allocations),
      allocatedTotalCents: allocations.reduce(
        (acc, a) => safeAdd(acc, a.allocatedCents),
        0,
      ),
    });
  }

  if (splitMode === 'proportional_income') {
    const incomes = safePartners.map((p) =>
      toNonNegativeIntCents(p.monthlyIncomeCents),
    );
    const totalIncome = incomes.reduce((acc, v) => safeAdd(acc, v), 0);

    if (totalIncome <= 0) {
      const equalShares = splitInstallmentCents(safePool, safePartners.length);
      const allocations = safePartners.map((p, idx) =>
        Object.freeze({
          partnerId: p.uid,
          partnerName: p.name,
          allocatedCents: toNonNegativeIntCents(equalShares[idx]),
        }),
      );
      return Object.freeze({
        requestedPoolCents: safePool,
        effectivePoolCents: safePool,
        splitModeUsed: 'equal' as const,
        fallbackApplied: 'proportional_to_equal' as const,
        scaledDownCustomFixed: false,
        allocations: Object.freeze(allocations),
        allocatedTotalCents: allocations.reduce(
          (acc, a) => safeAdd(acc, a.allocatedCents),
          0,
        ),
      });
    }

    const shares = allocateByWeights(safePool, incomes);
    const allocations = safePartners.map((p, idx) =>
      Object.freeze({
        partnerId: p.uid,
        partnerName: p.name,
        allocatedCents: toNonNegativeIntCents(shares[idx]),
      }),
    );
    return Object.freeze({
      requestedPoolCents: safePool,
      effectivePoolCents: safePool,
      splitModeUsed: 'proportional_income' as const,
      fallbackApplied: 'none' as const,
      scaledDownCustomFixed: false,
      allocations: Object.freeze(allocations),
      allocatedTotalCents: allocations.reduce(
        (acc, a) => safeAdd(acc, a.allocatedCents),
        0,
      ),
    });
  }

  // splitMode === 'custom_fixed'
  const rawTargets = safePartners.map((p) =>
    toNonNegativeIntCents(customFixedByPartnerId?.[p.uid] ?? 0),
  );
  const targetSum = rawTargets.reduce((acc, v) => safeAdd(acc, v), 0);

  if (targetSum === 0) {
    const zeros = safePartners.map((p) =>
      Object.freeze({
        partnerId: p.uid,
        partnerName: p.name,
        allocatedCents: 0,
      }),
    );
    return Object.freeze({
      requestedPoolCents: 0,
      effectivePoolCents: 0,
      splitModeUsed: 'custom_fixed' as const,
      fallbackApplied: 'none' as const,
      scaledDownCustomFixed: false,
      allocations: Object.freeze(zeros),
      allocatedTotalCents: 0,
    });
  }

  const scaledDownCustomFixed = targetSum > safePool;
  const finalShares = scaledDownCustomFixed
    ? allocateByWeights(safePool, rawTargets)
    : rawTargets;

  const allocations = safePartners.map((p, idx) =>
    Object.freeze({
      partnerId: p.uid,
      partnerName: p.name,
      allocatedCents: toNonNegativeIntCents(finalShares[idx]),
    }),
  );
  const allocatedTotalCents = allocations.reduce(
    (acc, a) => safeAdd(acc, a.allocatedCents),
    0,
  );

  return Object.freeze({
    requestedPoolCents: targetSum,
    effectivePoolCents: allocatedTotalCents,
    splitModeUsed: 'custom_fixed' as const,
    fallbackApplied: 'none' as const,
    scaledDownCustomFixed,
    allocations: Object.freeze(allocations),
    allocatedTotalCents,
  });
}

// ============================================================================
// VERIFICAÇÃO DE ELEGIBILIDADE DE GASTO NA MESADA
// ============================================================================

/**
 * Apenas despesas reais positivas podem ser vinculadas à Mesada.
 * Exclui receitas, transferências internas, movimentos de pote,
 * pagamento de fatura e reservas de cofre.
 */
export function isEligibleAllowanceExpense(tx: Transaction): boolean {
  if (EXCLUDED_ALLOWANCE_TX_TYPES.has(tx.type)) return false;
  if (tx.type !== 'expense') return false;
  return toNonNegativeIntCents(tx.amountCents) > 0;
}

// ============================================================================
// RESUMO MENSAL COMPLETO & PONTE ANTI-DUPLA CONTAGEM
// ============================================================================

export interface ComputeAllowanceMonthlySummaryParams {
  household: Household;
  accounts: BankAccount[];
  creditCards: CreditCard[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  fixedBills: FixedBill[];
  medicalShifts: MedicalShift[];
  invoiceReserves?: Record<string, InvoiceReserveEntry>;
  allowanceConfig?: Partial<AllowanceConfig> | null;
  allowanceCarryoverByMonth?: Record<MonthKey, AllowanceCarryoverLedger>;
  pendingFireContributionsCents?: Cents;
  targetMonth: MonthKey;
  referenceDate: ISODate;
}

export interface AllowancePartnerMonthlySummary {
  partnerId: string;
  partnerName: string;
  allocatedCents: Cents;
  carryoverInCents: Cents;
  availableBudgetCents: Cents;
  spentCents: Cents;
  spentCashOrDebitCents: Cents;
  spentCreditSpotCents: Cents;
  spentCreditInstallmentCents: Cents;
  remainingCents: Cents;
  overageCents: Cents;
  projectedCarryoverOutCents: Cents;
  projectedReturnedToSurplusCents: Cents;
}

export interface AllowanceSafeToSpendImpact {
  reservedUnspentAllowanceCents: Cents;
  invoiceEffectiveReservedCents: Cents;
  eligibleCreditAllowanceSpentCents: Cents;
  creditAlreadyReservedOverlapCents: Cents;
  netSafeToSpendDeductionCents: Cents;
  safeToSpendBeforeAllowanceCents: Cents;
  safeToSpendAfterAllowanceCents: Cents;
  isDoubleCountingBlocked: true;
}

export interface AllowanceMonthlySummary {
  mode: AllowanceMode;
  monthKey: MonthKey;
  config: AllowanceConfig;
  surplus: AllowanceSurplusResult;
  desiredPoolCents: Cents;
  effectivePoolCents: Cents;
  hasShortfall: boolean;
  shortfallCents: Cents;
  allocation: AllowanceAllocationResult;
  partners: readonly AllowancePartnerMonthlySummary[];
  totals: {
    allocatedCents: Cents;
    carryoverInCents: Cents;
    availableBudgetCents: Cents;
    spentCents: Cents;
    remainingCents: Cents;
    overageCents: Cents;
    projectedCarryoverOutCents: Cents;
    projectedReturnedToSurplusCents: Cents;
  };
  safeToSpendImpact: AllowanceSafeToSpendImpact;
  unallocatedSurplusCents: Cents;
  availableSurplusDestinations: readonly AllowanceUnallocatedDestination[];
}

const ALL_SURPLUS_DESTINATIONS: readonly AllowanceUnallocatedDestination[] =
  Object.freeze(['shield_p1', 'dreams_p2', 'fire_queue', 'keep_in_cash']);

/**
 * Calcula o resumo mensal completo da Mesada Opcional com:
 * - Shortfall guard (`effectivePoolCents <= availableSurplusCents`).
 * - Conservação exata por Maiores Restos (`sum(partner.allocatedCents) === effectivePoolCents`).
 * - 3 políticas de carregamento (`reset`, `accumulate_capped`, `return_to_surplus`).
 * - Ponte anti-dupla contagem com `Guardado para fatura` (`spendingTruthEngine.ts`).
 */
export function computeAllowanceMonthlySummary({
  household,
  accounts,
  creditCards,
  transactions,
  installments,
  fixedBills,
  medicalShifts,
  invoiceReserves,
  allowanceConfig,
  allowanceCarryoverByMonth,
  pendingFireContributionsCents = 0,
  targetMonth,
  referenceDate,
}: ComputeAllowanceMonthlySummaryParams): AllowanceMonthlySummary {
  const config = normalizeAllowanceConfig(allowanceConfig);
  const surplus = computeAvailableSurplusForAllowance({
    household,
    accounts,
    transactions,
    installments,
    fixedBills,
    medicalShifts,
    targetMonth,
    referenceDate,
    scope: 'couple',
    pendingFireContributionsCents,
  });

  const partnerRefs = resolveAllowancePartners(household);

  // Modo desligado (padrão obrigatório): ZERO impacto em tudo
  if (config.mode === 'off') {
    const emptyAllocation = allocateAllowancePool({
      effectivePoolCents: 0,
      partners: partnerRefs,
      splitMode: config.splitMode,
      customFixedByPartnerId: config.customFixedByPartnerId,
    });
    const emptyPartners = partnerRefs.map((p) =>
      Object.freeze({
        partnerId: p.uid,
        partnerName: p.name,
        allocatedCents: 0,
        carryoverInCents: 0,
        availableBudgetCents: 0,
        spentCents: 0,
        spentCashOrDebitCents: 0,
        spentCreditSpotCents: 0,
        spentCreditInstallmentCents: 0,
        remainingCents: 0,
        overageCents: 0,
        projectedCarryoverOutCents: 0,
        projectedReturnedToSurplusCents: 0,
      }),
    );

    return Object.freeze({
      mode: 'off' as const,
      monthKey: targetMonth,
      config,
      surplus,
      desiredPoolCents: 0,
      effectivePoolCents: 0,
      hasShortfall: false,
      shortfallCents: 0,
      allocation: emptyAllocation,
      partners: Object.freeze(emptyPartners),
      totals: Object.freeze({
        allocatedCents: 0,
        carryoverInCents: 0,
        availableBudgetCents: 0,
        spentCents: 0,
        remainingCents: 0,
        overageCents: 0,
        projectedCarryoverOutCents: 0,
        projectedReturnedToSurplusCents: 0,
      }),
      safeToSpendImpact: Object.freeze({
        reservedUnspentAllowanceCents: 0,
        invoiceEffectiveReservedCents: 0,
        eligibleCreditAllowanceSpentCents: 0,
        creditAlreadyReservedOverlapCents: 0,
        netSafeToSpendDeductionCents: 0,
        safeToSpendBeforeAllowanceCents: surplus.rawSafeToSpendCents,
        safeToSpendAfterAllowanceCents: surplus.rawSafeToSpendCents,
        isDoubleCountingBlocked: true as const,
      }),
      unallocatedSurplusCents: surplus.availableSurplusCents,
      availableSurplusDestinations: ALL_SURPLUS_DESTINATIONS,
    });
  }

  // Determina o bolo desejado e aplica shortfall guard sobre a sobra real
  const customFixedSum =
    config.splitMode === 'custom_fixed'
      ? partnerRefs.reduce(
          (acc, p) =>
            safeAdd(
              acc,
              toNonNegativeIntCents(config.customFixedByPartnerId?.[p.uid] ?? 0),
            ),
          0,
        )
      : config.monthlyPoolTargetCents;

  const desiredPoolCents = toNonNegativeIntCents(customFixedSum);
  const cappedBySurplusPool = Math.min(
    desiredPoolCents,
    surplus.availableSurplusCents,
  );
  const hasShortfall = cappedBySurplusPool < desiredPoolCents;
  const shortfallCents = Math.max(0, safeSub(desiredPoolCents, cappedBySurplusPool));

  const allocation = allocateAllowancePool({
    effectivePoolCents: cappedBySurplusPool,
    partners: partnerRefs,
    splitMode: config.splitMode,
    customFixedByPartnerId: config.customFixedByPartnerId,
  });

  // Carregamento vindo do fechamento anterior (se política permitir acumular)
  const incomingLedger = allowanceCarryoverByMonth?.[targetMonth];
  const validPartnerIds = new Set(partnerRefs.map((p) => p.uid));

  // Soma estritamente despesas reais carimbadas com `allowancePartnerId` no mês alvo
  const spentByPartner = new Map<
    string,
    {
      cashOrDebit: Cents;
      creditSpot: Cents;
      creditInstallment: Cents;
    }
  >();

  for (const tx of transactions) {
    if (tx.monthKey !== targetMonth) continue;
    if (!tx.allowancePartnerId) continue;
    if (!validPartnerIds.has(tx.allowancePartnerId)) continue;
    if (!isEligibleAllowanceExpense(tx)) continue;

    const amount = toNonNegativeIntCents(tx.amountCents);
    if (amount <= 0) continue;

    const current = spentByPartner.get(tx.allowancePartnerId) ?? {
      cashOrDebit: 0,
      creditSpot: 0,
      creditInstallment: 0,
    };

    if (tx.paymentMethod === 'credit') {
      if (tx.installmentPurchaseId) {
        current.creditInstallment = safeAdd(current.creditInstallment, amount);
      } else {
        current.creditSpot = safeAdd(current.creditSpot, amount);
      }
    } else {
      current.cashOrDebit = safeAdd(current.cashOrDebit, amount);
    }

    spentByPartner.set(tx.allowancePartnerId, current);
  }

  let totalAllocated = 0;
  let totalCarryoverIn = 0;
  let totalAvailableBudget = 0;
  let totalSpent = 0;
  let totalRemaining = 0;
  let totalOverage = 0;
  let totalCarryoverOut = 0;
  let totalReturnedToSurplus = 0;
  let eligibleCreditAllowanceSpentCents = 0;

  const partners: AllowancePartnerMonthlySummary[] = allocation.allocations.map(
    (item) => {
      const rawCarryIn =
        config.rolloverPolicy === 'accumulate_capped'
          ? toNonNegativeIntCents(incomingLedger?.byPartnerId?.[item.partnerId] ?? 0)
          : 0;
      const carryoverInCents =
        config.rolloverPolicy === 'accumulate_capped'
          ? Math.min(rawCarryIn, config.rolloverCapPerPartnerCents)
          : 0;

      const availableBudgetCents = safeAdd(item.allocatedCents, carryoverInCents);
      const buckets = spentByPartner.get(item.partnerId) ?? {
        cashOrDebit: 0,
        creditSpot: 0,
        creditInstallment: 0,
      };
      const spentCents = safeAdd(
        buckets.cashOrDebit,
        buckets.creditSpot,
        buckets.creditInstallment,
      );

      const rawRemaining = safeSub(availableBudgetCents, spentCents);
      const remainingCents = rawRemaining > 0 ? normalizeZero(rawRemaining) : 0;
      const overageCents =
        rawRemaining < 0 ? normalizeZero(Math.abs(rawRemaining)) : 0;

      let projectedCarryoverOutCents = 0;
      let projectedReturnedToSurplusCents = 0;

      if (overageCents === 0 && remainingCents > 0) {
        if (config.rolloverPolicy === 'accumulate_capped') {
          projectedCarryoverOutCents = Math.min(
            remainingCents,
            config.rolloverCapPerPartnerCents,
          );
          projectedReturnedToSurplusCents = Math.max(
            0,
            safeSub(remainingCents, projectedCarryoverOutCents),
          );
        } else if (config.rolloverPolicy === 'return_to_surplus') {
          projectedCarryoverOutCents = 0;
          projectedReturnedToSurplusCents = remainingCents;
        }
      }

      const partnerEligibleCredit =
        config.invoiceReserveCoverageMode === 'full_open_invoice'
          ? safeAdd(buckets.creditSpot, buckets.creditInstallment)
          : buckets.creditSpot;

      eligibleCreditAllowanceSpentCents = safeAdd(
        eligibleCreditAllowanceSpentCents,
        partnerEligibleCredit,
      );

      totalAllocated = safeAdd(totalAllocated, item.allocatedCents);
      totalCarryoverIn = safeAdd(totalCarryoverIn, carryoverInCents);
      totalAvailableBudget = safeAdd(totalAvailableBudget, availableBudgetCents);
      totalSpent = safeAdd(totalSpent, spentCents);
      totalRemaining = safeAdd(totalRemaining, remainingCents);
      totalOverage = safeAdd(totalOverage, overageCents);
      totalCarryoverOut = safeAdd(totalCarryoverOut, projectedCarryoverOutCents);
      totalReturnedToSurplus = safeAdd(
        totalReturnedToSurplus,
        projectedReturnedToSurplusCents,
      );

      return Object.freeze({
        partnerId: item.partnerId,
        partnerName: item.partnerName,
        allocatedCents: item.allocatedCents,
        carryoverInCents,
        availableBudgetCents,
        spentCents,
        spentCashOrDebitCents: buckets.cashOrDebit,
        spentCreditSpotCents: buckets.creditSpot,
        spentCreditInstallmentCents: buckets.creditInstallment,
        remainingCents,
        overageCents,
        projectedCarryoverOutCents,
        projectedReturnedToSurplusCents,
      });
    },
  );

  // Ponte anti-dupla contagem com "Guardado para fatura" (Protocolo 19)
  const reserveSummary = buildInvoiceReserveSummary({
    creditCards,
    accounts,
    transactions,
    installments,
    invoiceReserves,
    targetMonth,
    scope: 'couple',
    household,
  });
  const invoiceEffectiveReservedCents = toNonNegativeIntCents(
    reserveSummary.effectiveReservedCents,
  );
  const creditAlreadyReservedOverlapCents = Math.min(
    invoiceEffectiveReservedCents,
    eligibleCreditAllowanceSpentCents,
  );

  // O que já foi gasto (incluindo crédito) já está descontado UMA VEZ em `calculateSafeToSpend`.
  // Portanto, a retenção adicional sobre o Livre Hoje nunca excede o saldo ainda não gasto
  // da Mesada nem a sobra real disponível.
  const reservedUnspentAllowanceCents = totalRemaining;
  const netSafeToSpendDeductionCents = Math.max(
    0,
    Math.min(reservedUnspentAllowanceCents, surplus.availableSurplusCents),
  );
  const safeToSpendAfterAllowanceCents = Math.max(
    0,
    safeSub(surplus.rawSafeToSpendCents, netSafeToSpendDeductionCents),
  );
  const unallocatedSurplusCents = Math.max(
    0,
    safeSub(surplus.availableSurplusCents, allocation.effectivePoolCents),
  );

  return Object.freeze({
    mode: 'optional_enabled' as const,
    monthKey: targetMonth,
    config,
    surplus,
    desiredPoolCents,
    effectivePoolCents: allocation.effectivePoolCents,
    hasShortfall,
    shortfallCents,
    allocation,
    partners: Object.freeze(partners),
    totals: Object.freeze({
      allocatedCents: totalAllocated,
      carryoverInCents: totalCarryoverIn,
      availableBudgetCents: totalAvailableBudget,
      spentCents: totalSpent,
      remainingCents: totalRemaining,
      overageCents: totalOverage,
      projectedCarryoverOutCents: totalCarryoverOut,
      projectedReturnedToSurplusCents: totalReturnedToSurplus,
    }),
    safeToSpendImpact: Object.freeze({
      reservedUnspentAllowanceCents,
      invoiceEffectiveReservedCents,
      eligibleCreditAllowanceSpentCents,
      creditAlreadyReservedOverlapCents,
      netSafeToSpendDeductionCents,
      safeToSpendBeforeAllowanceCents: surplus.rawSafeToSpendCents,
      safeToSpendAfterAllowanceCents,
      isDoubleCountingBlocked: true as const,
    }),
    unallocatedSurplusCents,
    availableSurplusDestinations: ALL_SURPLUS_DESTINATIONS,
  });
}

// ============================================================================
// FECHAMENTO DE PERÍODO DA MESADA (CARREGAMENTO IMUTÁVEL)
// ============================================================================

/**
 * Gera o registro imutável `AllowanceCarryoverLedger` para o próximo mês a partir
 * do resumo mensal da Mesada:
 * - Em estouro (`overageCents > 0`): carryover do parceiro é sempre `0` (zero dívida negativa).
 * - Em `'reset'`: tudo `0`.
 * - Em `'return_to_surplus'`: carryover `0` e toda sobra registrada em `returnedToSurplusCents`.
 * - Em `'accumulate_capped'`: respeita `rolloverCapPerPartnerCents`; excedente vai para `returnedToSurplusCents`.
 */
export function buildAllowancePeriodClosePatch(
  summary: AllowanceMonthlySummary,
  nextMonthKey: MonthKey,
  closedAtDateLocal: ISODate,
): AllowanceCarryoverLedger {
  const safeDate = LOCAL_DATE_REGEX.test(closedAtDateLocal.trim())
    ? closedAtDateLocal.trim()
    : `${summary.monthKey}-28`;

  const byPartnerId: Record<string, Cents> = {};
  let returnedToSurplusCents = 0;

  if (summary.mode === 'optional_enabled') {
    for (const p of summary.partners) {
      byPartnerId[p.partnerId] = toNonNegativeIntCents(
        p.projectedCarryoverOutCents,
      );
      returnedToSurplusCents = safeAdd(
        returnedToSurplusCents,
        toNonNegativeIntCents(p.projectedReturnedToSurplusCents),
      );
    }
  } else {
    for (const p of summary.partners) {
      byPartnerId[p.partnerId] = 0;
    }
  }

  return Object.freeze({
    monthKey: nextMonthKey,
    sourceMonthKey: summary.monthKey,
    rolloverPolicyApplied: summary.config.rolloverPolicy,
    byPartnerId: Object.freeze(byPartnerId),
    returnedToSurplusCents: toSafeIntCents(returnedToSurplusCents),
    closedAtDateLocal: safeDate,
  });
}
