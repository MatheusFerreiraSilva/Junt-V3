import { createSeedSnapshot, type SeedScenarioKey } from '../data/seedHouseholdData';
import {
  exportSnapshotAsJSON,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
} from '../services/storagePersistence';
import type { BankAccount, Transaction } from '../types/finance';
import { buildMonthlyCalendarCashflow } from './calendarEngine';
import { buildMacroCashflowForecast } from './cashflowForecastEngine';
import { generateCoffeeRitualWhatsAppText } from './coffeeRitualHelpers';
import { selectFullAppSnapshot } from './domainSelectors';
import { buildFamilyFinancialSnapshot } from './familyFinancialSnapshot';
import {
  FAMILY_POOL_COPY,
  applyBankDeltasToAccounts,
  computeFamilyCashPoolSummary,
  isFamilyPoolMode,
  migrateHouseholdSettingsToFamilyPool,
  normalizeAndValidateSplitPayments,
  resolveSplitRuleLabel,
  resolveTransactionBankDeltas,
} from './familyPoolHelpers';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  buildCopilotWhatsAppSummary,
  calculatePartnerEqualization,
} from './partnerEqualizationEngine';
import { auditSnapshotInvariants } from './runtimeInvariantAudit';
import { calculateSafeToSpend } from './safeToSpendEngine';
import { buildUnifiedLedger } from './unifiedLedger';
import { buildPartnerSettlementTransactionParams } from './wealthCoupleHelpers';

const FORBIDDEN_REFINO_TERMS = [
  'você deve',
  'quem pagou mais',
  'saldo devedor',
  'rateio proporcional',
  'family_pool',
  'poolmode',
  'equalização',
] as const;

function containsForbiddenTerm(text: string): string | null {
  const lower = text.toLowerCase();
  for (const term of FORBIDDEN_REFINO_TERMS) {
    if (lower.includes(term)) return term;
  }
  return null;
}

function isCleanZeroOrInt(value: number): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && !Object.is(value, -0);
}

export function runFamilyPoolEngineSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (cond: boolean, label: string) => {
    if (cond) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // 1. Dinheiro da Família soma R$ 1.000 (A) + R$ 9.000 (B) = R$ 10.000 sem dívida entre parceiros
  const baseSeed = migrateSnapshotToV2(
    createSeedSnapshot('couple_standard', '2026-12-14'),
  );
  const memberIds = Object.values(baseSeed.household.members).map((m) => m.uid);
  const uidA = memberIds[0];
  const uidB = memberIds[1] ?? memberIds[0];

  const twoBankAccounts: BankAccount[] = [
    {
      id: 'acc_pool_a',
      name: 'Conta A',
      institution: 'Banco Alpha',
      ownerUid: uidA,
      initialBalanceCents: 100_000, // R$ 1.000,00
      currentBalanceCents: 100_000,
    },
    {
      id: 'acc_pool_b',
      name: 'Conta B',
      institution: 'Banco Beta',
      ownerUid: uidB,
      initialBalanceCents: 900_000, // R$ 9.000,00
      currentBalanceCents: 900_000,
    },
  ];

  const poolSummary = computeFamilyCashPoolSummary(
    twoBankAccounts,
    baseSeed.household,
  );
  const safePool = calculateSafeToSpend({
    household: baseSeed.household,
    accounts: twoBankAccounts,
    transactions: [],
    installments: [],
    fixedBills: [],
    medicalShifts: [],
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    scope: 'couple',
  });
  const calendarPool = buildMonthlyCalendarCashflow({
    household: baseSeed.household,
    accounts: twoBankAccounts,
    creditCards: [],
    transactions: [],
    installments: [],
    fixedBills: [],
    medicalShifts: [],
    targetMonth: '2026-12',
    scope: 'couple',
  });
  const forecastPool = buildMacroCashflowForecast({
    household: baseSeed.household,
    accounts: twoBankAccounts,
    transactions: [],
    installments: [],
    fixedBills: [],
    medicalShifts: [],
    targetMonth: '2026-12',
    horizonMonths: 3,
    scope: 'couple',
  });

  check(
    isFamilyPoolMode(baseSeed.household) &&
      poolSummary.totalFamilyCashCents === 1_000_000 &&
      poolSummary.partnerACashCents === 100_000 &&
      poolSummary.partnerBCashCents === 900_000 &&
      poolSummary.interPartnerDebtCents === 0 &&
      safePool.availableIncomeCents === 1_000_000 &&
      safePool.safeToSpendCents === 1_000_000 &&
      calendarPool.openingBalanceCents === 1_000_000 &&
      forecastPool.openingCashCents === 1_000_000,
    'Dinheiro da Família soma R$ 1.000 (A) + R$ 9.000 (B) = R$ 10.000 em caixa, Livre Hoje, calendário e projeção',
  );

  // 2. Divisão entre bancos (R$ 400 = R$ 150 A + R$ 250 B) concilia extratos sem contar em dobro
  const splitTx: Transaction = {
    id: 'tx_split_banks_400',
    householdId: baseSeed.household.id,
    type: 'expense',
    description: 'Compra da casa dividida em 2 bancos',
    amountCents: 40_000, // R$ 400,00
    date: '2026-12-10',
    monthKey: '2026-12',
    categoryId: 'cat_mercado',
    paymentMethod: 'pix',
    accountId: 'acc_pool_a',
    paidByUid: uidA,
    scope: 'couple',
    splitPayments: [
      { accountId: 'acc_pool_a', amountCents: 15_000, ownerId: uidA },
      { accountId: 'acc_pool_b', amountCents: 25_000, ownerId: uidB },
    ],
    isSettled: true,
    triageStatus: 'verified',
    createdAt: '2026-12-10T12:00:00.000Z',
  };

  const deltasApply = resolveTransactionBankDeltas(splitTx, 1);
  const accountsAfterApply = applyBankDeltasToAccounts(twoBankAccounts, deltasApply);
  const accAAfter = accountsAfterApply.find((a) => a.id === 'acc_pool_a')?.currentBalanceCents;
  const accBAfter = accountsAfterApply.find((a) => a.id === 'acc_pool_b')?.currentBalanceCents;

  const deltasRevert = resolveTransactionBankDeltas(splitTx, -1);
  const accountsAfterRevert = applyBankDeltasToAccounts(accountsAfterApply, deltasRevert);
  const accARevert = accountsAfterRevert.find((a) => a.id === 'acc_pool_a')?.currentBalanceCents;
  const accBRevert = accountsAfterRevert.find((a) => a.id === 'acc_pool_b')?.currentBalanceCents;

  const ledgerWithSplit = buildUnifiedLedger({
    transactions: [splitTx],
    installments: [],
    targetMonth: '2026-12',
    scope: 'couple',
    household: baseSeed.household,
    includeProjectedInstallments: false,
  });
  const eqWithSplit = calculatePartnerEqualization({
    household: baseSeed.household,
    transactions: [splitTx],
    installments: [],
    targetMonth: '2026-12',
  });

  check(
    accAAfter === 85_000 &&
      accBAfter === 875_000 &&
      accARevert === 100_000 &&
      accBRevert === 900_000 &&
      ledgerWithSplit.length === 1 &&
      ledgerWithSplit[0].effectiveAmountCents === 40_000 &&
      ledgerWithSplit[0].badgeLabel === 'Divisão entre bancos' &&
      eqWithSplit.totalSharedCents === 40_000 &&
      eqWithSplit.paidByPartnerACents === 15_000 &&
      eqWithSplit.paidByPartnerBCents === 25_000 &&
      eqWithSplit.settlementAmountCents === 0 &&
      eqWithSplit.transferAmountCents === 0 &&
      eqWithSplit.debtorRole === 'settled',
    'splitPayments R$ 400 = R$ 150 + R$ 250 concilia bancos, reverte exato, conta 1x no razão e mantém R$ 0,00 de acerto',
  );

  // 3. Rejeição de splitPayments inválidos & agregação limpa de pernas repetidas
  const validAccountsSet = new Set(['acc_pool_a', 'acc_pool_b']);
  const aggCheck = normalizeAndValidateSplitPayments(
    30_000,
    [
      { accountId: 'acc_pool_a', amountCents: 10_000, ownerId: uidA },
      { accountId: 'acc_pool_a', amountCents: 5_000 },
      { accountId: 'acc_pool_b', amountCents: 15_000, ownerId: uidB },
    ],
    validAccountsSet,
  );
  const badSum = normalizeAndValidateSplitPayments(
    40_000,
    [
      { accountId: 'acc_pool_a', amountCents: 15_000 },
      { accountId: 'acc_pool_b', amountCents: 20_000 },
    ],
    validAccountsSet,
  );
  const badZero = normalizeAndValidateSplitPayments(
    10_000,
    [
      { accountId: 'acc_pool_a', amountCents: 0 },
      { accountId: 'acc_pool_b', amountCents: 10_000 },
    ],
    validAccountsSet,
  );
  const badFloat = normalizeAndValidateSplitPayments(
    10_000,
    [
      { accountId: 'acc_pool_a', amountCents: 5_000.5 },
      { accountId: 'acc_pool_b', amountCents: 4_999.5 },
    ],
    validAccountsSet,
  );
  const badUnknownAcc = normalizeAndValidateSplitPayments(
    10_000,
    [{ accountId: 'acc_inexistente', amountCents: 10_000 }],
    validAccountsSet,
  );
  const invalidDeltas = resolveTransactionBankDeltas(
    {
      ...splitTx,
      splitPayments: [{ accountId: 'acc_pool_a', amountCents: 12_345 }],
    },
    1,
  );

  check(
    aggCheck.valid &&
      aggCheck.legs.length === 2 &&
      aggCheck.legs[0].amountCents === 15_000 &&
      !badSum.valid &&
      !badZero.valid &&
      !badFloat.valid &&
      !badUnknownAcc.valid &&
      invalidDeltas.length === 0,
    'normalizeAndValidateSplitPayments agrega contas repetidas e bloqueia soma errada, zero, decimal ou conta inexistente',
  );

  // 4. Migração idempotente + respeito absoluto a legacySplitOptIn
  const mEqual = migrateHouseholdSettingsToFamilyPool({
    ...baseSeed.household.settings,
    splitRuleMode: '50_50',
    migratedFromSplitMode: undefined,
    legacySplitOptIn: undefined,
  });
  const mEqualTwice = migrateHouseholdSettingsToFamilyPool(mEqual);
  const mProp = migrateHouseholdSettingsToFamilyPool({
    ...baseSeed.household.settings,
    splitRuleMode: 'proportional',
    migratedFromSplitMode: undefined,
    legacySplitOptIn: undefined,
  });
  const mCustom = migrateHouseholdSettingsToFamilyPool({
    ...baseSeed.household.settings,
    splitRuleMode: 'custom_category',
    migratedFromSplitMode: undefined,
    legacySplitOptIn: undefined,
  });
  const mOptIn = migrateHouseholdSettingsToFamilyPool({
    ...baseSeed.household.settings,
    splitRuleMode: 'proportional',
    legacySplitOptIn: true,
  });

  check(
    mEqual.splitRuleMode === 'family_pool' &&
      mEqual.migratedFromSplitMode === 'equal' &&
      mEqualTwice.migratedFromSplitMode === 'equal' &&
      mProp.splitRuleMode === 'family_pool' &&
      mProp.migratedFromSplitMode === 'proportional' &&
      mCustom.splitRuleMode === 'family_pool' &&
      mCustom.migratedFromSplitMode === 'proportional' &&
      mOptIn.splitRuleMode === 'proportional' &&
      mOptIn.legacySplitOptIn === true,
    'Migração idempotente preserva origem (equal/proportional) e respeita legacySplitOptIn: true',
  );

  // 5. Settlement bloqueado em Dinheiro da Família
  const settlementBlocked = buildPartnerSettlementTransactionParams({
    household: baseSeed.household,
    accounts: twoBankAccounts,
    equalization: {
      ...eqWithSplit,
      transferAmountCents: 50_000,
      settlementAmountCents: 50_000,
      debtorRole: 'partnerB',
      creditorRole: 'partnerA',
      debtorUid: uidB,
      creditorUid: uidA,
    },
    referenceDate: '2026-12-14',
  });
  check(
    settlementBlocked === null,
    'buildPartnerSettlementTransactionParams retorna null em Dinheiro da Família',
  );

  // 6. Contrato de linguagem Refino (zero termos proibidos)
  const fullSnap = selectFullAppSnapshot(baseSeed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const bridge = buildFamilyFinancialSnapshot({
    state: baseSeed,
    coreSnapshot: fullSnap,
    fireState: createDefaultFirePortfolioState(),
  });
  const copilotMsg = buildCopilotWhatsAppSummary({
    household: baseSeed.household,
    targetMonth: '2026-12',
    equalization: eqWithSplit,
    safeToSpend: safePool,
    shieldStatus: fullSnap.wealth.shieldStatus,
    agreements: baseSeed.agreements,
  });
  const coffeeMsg = generateCoffeeRitualWhatsAppText({
    closedMonthKey: '2026-11',
    targetMonthKey: '2026-12',
    householdName: baseSeed.household.name,
    profileMode: baseSeed.household.profileMode,
    isPreview: false,
    realInflowsCents: 1_000_000,
    realOutflowsCents: 600_000,
    netSavedCents: 400_000,
    carryoverRouting: 'keep_in_cash',
    routedToWealthCents: 0,
    cashKeptCents: 400_000,
    savedFromImpulseTotalCents: 0,
    coupleBalanceCents: 0,
    coupleAction: 'mark_settled',
    elasticityMode: 'balanced_50_50',
    splitRuleMode: 'family_pool',
  });

  const combinedCopy = [
    FAMILY_POOL_COPY.modeLabel,
    FAMILY_POOL_COPY.splitLegsLabel,
    FAMILY_POOL_COPY.noSettlementLabel,
    FAMILY_POOL_COPY.migrationNote,
    resolveSplitRuleLabel('family_pool'),
    bridge.cashAndPool.poolModeLabel,
    bridge.cashAndPool.poolSettlementLabel,
    copilotMsg,
    coffeeMsg,
  ].join('\n');

  const leaked = containsForbiddenTerm(combinedCopy);
  check(
    leaked === null &&
      combinedCopy.includes('Dinheiro da Família') &&
      combinedCopy.includes('Divisão entre bancos') &&
      combinedCopy.includes('Sem acerto entre vocês') &&
      bridge.cashAndPool.isFamilyPoolMode === true,
    leaked === null
      ? 'Protocolo Refino V3-04: textos oficiais presentes e zero termos proibidos'
      : `Termo proibido detectado: "${leaked}"`,
  );

  // 7. 26 Leis Invioláveis em todos os 4 seeds após migrateSnapshotToV2 + detecção de corrupção em splitPayments
  const scenarios: SeedScenarioKey[] = [
    'medical_shift',
    'couple_standard',
    'college_mode',
    'clean_slate',
  ];
  let allSeedsOk = true;
  for (const key of scenarios) {
    const migrated = migrateSnapshotToV2(createSeedSnapshot(key, '2026-12-14'));
    const snap = selectFullAppSnapshot(migrated, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
      viewScope: 'couple',
    });
    const audit = auditSnapshotInvariants(migrated, snap);
    if (!audit.allPassed || audit.passedCount !== 26) {
      allSeedsOk = false;
    }
    if (key === 'clean_slate') {
      const zeroSafe =
        isCleanZeroOrInt(snap.cockpit.safeToSpend.safeToSpendCents) &&
        isCleanZeroOrInt(snap.couple.equalization.settlementAmountCents);
      if (!zeroSafe) allSeedsOk = false;
    }
  }

  const corruptedState = {
    ...baseSeed,
    accounts: twoBankAccounts,
    transactions: [
      {
        ...splitTx,
        splitPayments: [{ accountId: 'acc_pool_a', amountCents: 1_000 }],
      },
    ],
  };
  const corruptedSnap = selectFullAppSnapshot(corruptedState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const corruptedAudit = auditSnapshotInvariants(corruptedState, corruptedSnap);
  const law1FailedOnBadSplit =
    corruptedAudit.laws.find((l) => l.lawNumber === 1)?.passed === false;

  check(
    allSeedsOk && law1FailedOnBadSplit,
    '26/26 Leis aprovadas nos 4 seeds migrados e Lei #1 detecta splitPayments adulterado',
  );

  // 8. Round-trip de backup JSON preserva splitPayments e metadados de migração
  const stateForBackup = {
    ...baseSeed,
    accounts: twoBankAccounts,
    transactions: [splitTx, ...baseSeed.transactions],
  };
  const exported = exportSnapshotAsJSON(stateForBackup);
  const imported = parseImportedSnapshotJSON(exported);
  const restoredTx = imported.transactions.find((t) => t.id === splitTx.id);

  check(
    imported.household.settings.splitRuleMode === 'family_pool' &&
      imported.household.settings.migratedFromSplitMode === 'proportional' &&
      imported.household.settings.legacySplitOptIn === false &&
      restoredTx?.splitPayments?.length === 2 &&
      restoredTx.splitPayments[0].amountCents === 15_000 &&
      restoredTx.splitPayments[1].amountCents === 25_000,
    'Round-trip de backup JSON preserva splitPayments, splitRuleMode e migratedFromSplitMode',
  );

  return { passed, results };
}
