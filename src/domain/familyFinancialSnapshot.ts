/**
 * Ponte de Leitura Unificada da Família (`FamilyFinancialSnapshot`)
 * (Etapa V3-03 · Protocolo 16).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% pura e somente leitura: NUNCA muta `state`, `fireState` nem `coreSnapshot`.
 * - Zero `FinanceContext` nem `FirePortfolioContext` acoplados aqui.
 * - Todo valor monetário é inteiro em centavos (`Cents`) e todo peso/taxa em `bps`, sem `-0`, `NaN` ou `Infinity`.
 * - Zero datas UTC para `asOfDateLocal` (reusa `getTodayLocalDate` do calendário local).
 * - Preserva fronteira: `reservedForInvoiceCents` sem dupla contagem e `allowanceSummary` com `mode: 'off'` por padrão (Etapa V3-11).
 */

import type {
  Cents,
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ISODate,
  MonthKey,
} from '../types/finance';
import type { Bps, FirePortfolioState } from '../types/fire';
import { safeAdd, safeSub, sanitizeNumber } from '../utils/currency';
import { getTodayLocalDate } from './backupReminderHelpers';
import {
  FAMILY_POOL_COPY,
  isFamilyPoolMode,
} from './familyPoolHelpers';
import {
  buildUnifiedNetWorth,
  planPot3ToFireMigration,
  sumPendingFireContributionsCents,
  type Pot3ToFireMigrationPlan,
} from './freedomFireBridge';
import {
  buildInvoiceReserveSummary,
  buildPlannedExpenseMonthSummary,
  buildRealSpendingAndSixMonthAverage,
  type InvoiceReserveSummary,
  type PlannedExpenseMonthSummary,
  type RealSpendingAndSixMonthAverageReport,
} from './spendingTruthEngine';
import {
  computeAllowanceMonthlySummary,
  type AllowanceMonthlySummary,
} from './allowanceEngine';

export const FAMILY_FINANCIAL_SNAPSHOT_SCHEMA_VERSION = 'v3-bridge-1' as const;

export type Pot3FireReconciliationStatus =
  | 'aligned'
  | 'needs_reconciliation'
  | 'fire_empty';

export interface FamilyFinancialSnapshotInput {
  state: DomainSnapshotInput;
  coreSnapshot: FullAppDomainSnapshot;
  fireState: FirePortfolioState;
  asOfDateLocal?: ISODate;
  referenceMonthKey?: MonthKey;
  syncCoverage?: {
    coreCloudConfigured?: boolean;
    fireAutoSyncEnabled?: boolean;
    fireSyncSynced?: boolean;
  };
}

export interface FamilyFinancialSnapshot {
  schemaVersion: typeof FAMILY_FINANCIAL_SNAPSHOT_SCHEMA_VERSION;
  asOfDateLocal: ISODate;
  referenceMonthKey: MonthKey;
  cashAndPool: {
    safeToSpendCents: Cents;
    totalBankCashCents: Cents;
    taxReserveVaultCents: Cents;
    billReserveVaultCents: Cents;
    rawNetBalanceCents: Cents;
    deficitCents: Cents;
    isFamilyPoolMode: boolean;
    poolModeLabel: string;
    poolSettlementLabel: string;
  };
  potsAndFireBridge: {
    pot1ShieldCents: Cents;
    pot2DreamsCents: Cents;
    pot3LegacyCents: Cents;
    pot3LegacyBackupCents: Cents;
    canonicalPot3Cents: Cents;
    inTransitToFireCents: Cents;
    firePortfolioTotalCents: Cents;
    firePrincipalInvestedCents: Cents;
    fireMarketDeltaCents: Cents;
    /** Mantém convenção histórica da Suíte #49: `pot3LegacyCents - firePortfolioTotalCents`. */
    pot3VsFireGapCents: Cents;
    hasPot3FireMismatch: boolean;
    reconciliationStatus: Pot3FireReconciliationStatus;
    totalNetWorthWithCurrentPotsCents: Cents;
    totalNetWorthWithFireAsPot3Cents: Cents;
    totalNetWorthOfficialCents: Cents;
    totalNetWorthWithInTransitCents: Cents;
    isDoubleCountingBlocked: true;
    migrationPlan: Pot3ToFireMigrationPlan;
    shieldCoverageBps: Bps;
  };
  commitmentsAndSafeToSpend: {
    availableReceiptsCents: Cents;
    protectedCommitmentsCents: Cents;
    currentConsumptionCents: Cents;
    currentInvoiceTotalCents: Cents;
    fixedBillsPendingCents: Cents;
    fixedBillsReservedCents: Cents;
    fixedBillsPaidCents: Cents;
    /** Valor efetivamente separado em "Guardado para fatura" (0 quando não configurado; sem dupla contagem). */
    reservedForInvoiceCents: Cents;
  };
  spendingTruth: {
    realSpending6m: RealSpendingAndSixMonthAverageReport;
    plannedExpenses: PlannedExpenseMonthSummary;
    invoiceReserve: InvoiceReserveSummary;
  };
  medicalReceivablesSummary: {
    isMedicalModuleVisible: boolean;
    pendingReceivableCount: number;
    pendingNetCents: Cents;
    receivedNetCents: Cents;
    taxVaultLockedCents: Cents;
    scheduledNetExpectedCents: Cents;
  };
  allowanceReadiness: {
    status: 'inactive_until_v3_11' | 'optional_enabled';
    activeCommitmentsCount: number;
    committedMonthlyCents: Cents;
    configuredMonthlyAllowanceCents: Cents;
    remainingAllowanceCents: Cents;
  };
  allowanceSummary: AllowanceMonthlySummary;
  syncCoverage: {
    coreCloudConfigured: boolean;
    fireAutoSyncEnabled: boolean;
    fireSyncSynced: boolean;
    isFullyCloudCovered: boolean;
    status: 'local_only' | 'partial' | 'full';
  };
  diagnostics: {
    hasPot3FireMismatch: boolean;
    warningsPtBr: readonly string[];
  };
}

function toSafeCents(value: unknown): Cents {
  const n = Math.round(sanitizeNumber(value, 0));
  return n === 0 ? 0 : n;
}

function toNonNegativeCents(value: unknown): Cents {
  const n = toSafeCents(value);
  return n > 0 ? n : 0;
}

function toSafeBps(value: unknown): Bps {
  const n = Math.round(sanitizeNumber(value, 0));
  return n > 0 ? n : 0;
}

/**
 * Constrói uma foto consolidada, somente leitura e auditável da casa + Carteira (FIRE).
 * Não modifica nenhum objeto de entrada e não executa dupla contagem entre Pote 3 e FIRE.
 */
export function buildFamilyFinancialSnapshot(
  input: FamilyFinancialSnapshotInput,
): FamilyFinancialSnapshot {
  const { state, coreSnapshot, fireState } = input;

  const asOfDateLocal = input.asOfDateLocal ?? getTodayLocalDate();
  const referenceMonthKey =
    input.referenceMonthKey ?? coreSnapshot.cockpit.safeToSpend.monthKey;

  // 1. Caixa e reservas
  const safeToSpend = coreSnapshot.cockpit.safeToSpend;
  const totalBankCashCents = (state.accounts ?? []).reduce(
    (acc, account) => safeAdd(acc, toSafeCents(account.currentBalanceCents)),
    0,
  );

  const familyPoolActive = isFamilyPoolMode(state.household);
  const cashAndPool = Object.freeze({
    safeToSpendCents: toSafeCents(safeToSpend.safeToSpendCents),
    totalBankCashCents: toSafeCents(totalBankCashCents),
    taxReserveVaultCents: toNonNegativeCents(safeToSpend.taxReserveVaultCents),
    billReserveVaultCents: toNonNegativeCents(safeToSpend.billReserveVaultCents),
    rawNetBalanceCents: toSafeCents(safeToSpend.rawNetBalanceCents),
    deficitCents: toNonNegativeCents(safeToSpend.deficitCents),
    isFamilyPoolMode: familyPoolActive,
    poolModeLabel: familyPoolActive
      ? FAMILY_POOL_COPY.modeLabel
      : 'Divisão entre parceiros',
    poolSettlementLabel: familyPoolActive
      ? FAMILY_POOL_COPY.noSettlementLabel
      : 'Acerto opcional ativo',
  });

  // 2. Ponte explícita Liberdade <-> Carteira FIRE via freedomFireBridge (zero dupla contagem!)
  const shield = coreSnapshot.wealth.shieldStatus;
  const pot1ShieldCents = toNonNegativeCents(shield.shieldBalanceCents);
  const pot2DreamsCents = toNonNegativeCents(shield.dreamsBalanceCents);
  const pot3LegacyCents = toNonNegativeCents(shield.freedomBalanceCents);

  const pendingContributions =
    state.pendingFireContributions ?? fireState.pendingFireContributions ?? [];
  const inTransitToFireCents = sumPendingFireContributionsCents(pendingContributions);

  const unified = buildUnifiedNetWorth({
    pot1ShieldCents,
    pot2DreamsCents,
    pot3LegacyCents,
    firePortfolio: fireState,
    pendingFireContributionsCents: inTransitToFireCents,
    profileMode: state.household.profileMode,
  });

  const migrationPlan = planPot3ToFireMigration({
    pot3LegacyCents,
    portfolio: fireState,
    existingRecord: state.pot3FireMigration ?? fireState.pot3FireMigration ?? null,
    todayLocal: asOfDateLocal,
  });

  const firePortfolioTotalCents = unified.canonicalPot3Cents;
  const firePrincipalInvestedCents = unified.fireSummary.principalInvestedCents;
  const fireMarketDeltaCents = unified.fireSummary.marketDeltaCents;

  // Preserva o sinal histórico `pot3LegacyCents - firePortfolioTotalCents` (Suíte #49)
  const pot3VsFireGapCents = safeSub(pot3LegacyCents, firePortfolioTotalCents);
  const hasPot3FireMismatch = pot3VsFireGapCents !== 0;

  let reconciliationStatus: Pot3FireReconciliationStatus = 'aligned';
  if (unified.pot3Status === 'fire_empty_with_legacy') {
    reconciliationStatus = 'fire_empty';
  } else if (unified.pot3Status === 'divergent') {
    reconciliationStatus = 'needs_reconciliation';
  }

  const totalNetWorthWithCurrentPotsCents = unified.legacyComparisonNetWorthCents;
  const totalNetWorthWithFireAsPot3Cents = unified.totalNetWorthCents;

  const shieldCoverageBps =
    shield.targetShieldCents > 0
      ? toSafeBps((pot1ShieldCents * 10_000) / toNonNegativeCents(shield.targetShieldCents))
      : 0;

  const potsAndFireBridge = Object.freeze({
    pot1ShieldCents,
    pot2DreamsCents,
    pot3LegacyCents,
    pot3LegacyBackupCents: unified.pot3LegacyBackupCents,
    canonicalPot3Cents: unified.canonicalPot3Cents,
    inTransitToFireCents: unified.inTransitToFireCents,
    firePortfolioTotalCents,
    firePrincipalInvestedCents,
    fireMarketDeltaCents,
    pot3VsFireGapCents,
    hasPot3FireMismatch,
    reconciliationStatus,
    totalNetWorthWithCurrentPotsCents,
    totalNetWorthWithFireAsPot3Cents,
    totalNetWorthOfficialCents: unified.totalNetWorthCents,
    totalNetWorthWithInTransitCents: unified.totalNetWorthWithInTransitCents,
    isDoubleCountingBlocked: true as const,
    migrationPlan,
    shieldCoverageBps,
  });

  // 3. Compromissos e Livre Hoje (+ 3 Pilares V3-08 somente leitura)
  const categoryNamesById: Record<string, string> = {};
  for (const cat of state.categories ?? []) {
    categoryNamesById[cat.id] = cat.name;
  }
  const realSpending6m = buildRealSpendingAndSixMonthAverage({
    transactions: state.transactions ?? [],
    referenceMonthKey,
    scope: 'couple',
    household: state.household,
    categoryIds: (state.categories ?? []).map((c) => c.id),
    categoryNamesById,
  });
  const plannedExpenses = buildPlannedExpenseMonthSummary({
    recurringRules: state.recurringRules ?? [],
    fixedBills: state.fixedBills ?? [],
    transactions: state.transactions ?? [],
    confirmations: state.plannedExpenseConfirmations,
    targetMonth: referenceMonthKey,
    scope: 'couple',
    household: state.household,
  });
  const invoiceReserve = buildInvoiceReserveSummary({
    creditCards: state.creditCards ?? [],
    accounts: state.accounts ?? [],
    transactions: state.transactions ?? [],
    installments: state.installments ?? [],
    invoiceReserves: state.invoiceReserves,
    targetMonth: referenceMonthKey,
    scope: 'couple',
    household: state.household,
  });
  const spendingTruth = Object.freeze({
    realSpending6m,
    plannedExpenses,
    invoiceReserve,
  });

  const fixedBills = coreSnapshot.cockpit.fixedBillsSummary;
  const commitmentsAndSafeToSpend = Object.freeze({
    availableReceiptsCents: toSafeCents(safeToSpend.availableReceiptsCents),
    protectedCommitmentsCents: toNonNegativeCents(safeToSpend.protectedCommitmentsCents),
    currentConsumptionCents: toNonNegativeCents(safeToSpend.currentConsumptionCents),
    currentInvoiceTotalCents: toNonNegativeCents(safeToSpend.currentInvoiceTotalCents),
    fixedBillsPendingCents: toNonNegativeCents(fixedBills.pendingAmountCents),
    fixedBillsReservedCents: toNonNegativeCents(fixedBills.reservedAmountCents),
    fixedBillsPaidCents: toNonNegativeCents(fixedBills.paidAmountCents),
    reservedForInvoiceCents: invoiceReserve.effectiveReservedCents,
  });

  // 4. Resumo médico / renda variável
  const medical = coreSnapshot.medical;
  const medicalReceivablesSummary = Object.freeze({
    isMedicalModuleVisible: Boolean(coreSnapshot.visibilityFlags.showMedicalModule),
    pendingReceivableCount: Math.max(
      0,
      Math.trunc(sanitizeNumber(medical.shiftsSummary.pendingReceivableCount, 0)),
    ),
    pendingNetCents: toNonNegativeCents(medical.shiftsSummary.pendingNetCents),
    receivedNetCents: toNonNegativeCents(medical.shiftsSummary.receivedNetCents),
    taxVaultLockedCents: toNonNegativeCents(medical.taxReserveVaultCents),
    scheduledNetExpectedCents: toNonNegativeCents(
      medical.shiftsSummary.scheduledNetExpectedCents,
    ),
  });

  // 5. Mesada Opcional (Etapa V3-11 — padrão mode: 'off', zero impacto quando desligada)
  const allowanceItems = state.allowanceCommitments ?? [];
  const activeAllowanceItems = allowanceItems.filter((item) => item.active);
  const committedMonthlyCents = activeAllowanceItems.reduce(
    (acc, item) => safeAdd(acc, toNonNegativeCents(item.monthlyInstallmentCents)),
    0,
  );
  const allowanceSummary = computeAllowanceMonthlySummary({
    household: state.household,
    accounts: state.accounts ?? [],
    creditCards: state.creditCards ?? [],
    transactions: state.transactions ?? [],
    installments: state.installments ?? [],
    fixedBills: state.fixedBills ?? [],
    medicalShifts: state.medicalShifts ?? [],
    invoiceReserves: state.invoiceReserves,
    allowanceConfig: state.allowanceConfig,
    allowanceCarryoverByMonth: state.allowanceCarryoverByMonth,
    pendingFireContributionsCents: inTransitToFireCents,
    targetMonth: referenceMonthKey,
    referenceDate: asOfDateLocal,
  });
  const isAllowanceEnabled = allowanceSummary.mode === 'optional_enabled';
  const allowanceReadiness = Object.freeze({
    status: isAllowanceEnabled
      ? ('optional_enabled' as const)
      : ('inactive_until_v3_11' as const),
    activeCommitmentsCount: activeAllowanceItems.length,
    committedMonthlyCents,
    configuredMonthlyAllowanceCents: isAllowanceEnabled
      ? allowanceSummary.effectivePoolCents
      : 0,
    remainingAllowanceCents: isAllowanceEnabled
      ? allowanceSummary.totals.remainingCents
      : 0,
  });

  // 6. Cobertura de nuvem (Casa vs. Carteira de Longo Prazo)
  const coreCloudConfigured = Boolean(input.syncCoverage?.coreCloudConfigured);
  const fireAutoSyncEnabled = Boolean(input.syncCoverage?.fireAutoSyncEnabled);
  const fireSyncSynced = Boolean(input.syncCoverage?.fireSyncSynced);
  const fireCovered = fireAutoSyncEnabled && fireSyncSynced;
  const isFullyCloudCovered = coreCloudConfigured && fireCovered;

  const syncStatus: 'local_only' | 'partial' | 'full' = isFullyCloudCovered
    ? 'full'
    : coreCloudConfigured || fireCovered
      ? 'partial'
      : 'local_only';

  const syncCoverage = Object.freeze({
    coreCloudConfigured,
    fireAutoSyncEnabled,
    fireSyncSynced,
    isFullyCloudCovered,
    status: syncStatus,
  });

  // 7. Diagnósticos calmos em português
  const warnings: string[] = [];
  if (reconciliationStatus === 'fire_empty') {
    warnings.push(
      'O Pote 3 possui saldo e a Carteira de Longo Prazo ainda está zerada. Nenhum valor foi somado em dobro.',
    );
  } else if (reconciliationStatus === 'needs_reconciliation') {
    warnings.push(
      'O saldo do Pote 3 difere da Carteira de Longo Prazo. Os totais continuam separados até uma conciliação futura.',
    );
  }
  if (syncStatus === 'partial') {
    warnings.push(
      coreCloudConfigured
        ? 'A casa usa nuvem, mas a Carteira de Longo Prazo ainda fica só neste aparelho.'
        : 'A Carteira de Longo Prazo está na nuvem, mas a casa ainda fica só neste aparelho.',
    );
  }

  return Object.freeze({
    schemaVersion: FAMILY_FINANCIAL_SNAPSHOT_SCHEMA_VERSION,
    asOfDateLocal,
    referenceMonthKey,
    cashAndPool,
    potsAndFireBridge,
    commitmentsAndSafeToSpend,
    spendingTruth,
    medicalReceivablesSummary,
    allowanceReadiness,
    allowanceSummary,
    syncCoverage,
    diagnostics: Object.freeze({
      hasPot3FireMismatch,
      warningsPtBr: Object.freeze(warnings),
    }),
  });
}
