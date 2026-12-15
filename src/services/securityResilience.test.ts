import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { DomainSnapshotInput } from '../types/finance';
import {
  createCloudSyncAdapter,
  JUNTO_OFFLINE_QUEUE_KEY,
} from './firebaseAdapter';
import {
  computeSnapshotChecksum,
  exportSnapshotAsJSON,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
  SNAPSHOT_SCHEMA_VERSION,
} from './storagePersistence';

export interface SecurityResilienceSelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[SecurityResilience SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

/**
 * Suíte pura de testes de integridade, backup com checksum e fila offline (Etapa 20/21).
 * Executa de forma determinística tanto no navegador quanto em Node.
 */
export function runSecurityResilienceSelfTests(): SecurityResilienceSelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (condition: boolean, label: string): void => {
    if (!assertCondition(condition, label, results)) {
      allPassed = false;
    }
  };

  // 1. Exportação com envelope oficial e checksum determinístico
  const medicalSnapshot = createSeedSnapshot('medical_shift');
  const rawExport = exportSnapshotAsJSON(medicalSnapshot);
  const parsedEnvelope = JSON.parse(rawExport) as {
    app: string;
    schemaVersion: number;
    checksum: string;
    stats: {
      accountsCount: number;
      transactionsCount: number;
      installmentsCount: number;
      shiftsCount: number;
    };
    snapshot: typeof medicalSnapshot;
  };

  check(
    parsedEnvelope.app === 'Juntô' &&
      parsedEnvelope.schemaVersion === SNAPSHOT_SCHEMA_VERSION &&
      parsedEnvelope.schemaVersion === 2 &&
      typeof parsedEnvelope.checksum === 'string' &&
      parsedEnvelope.checksum.length === 16 &&
      parsedEnvelope.checksum === computeSnapshotChecksum(medicalSnapshot) &&
      parsedEnvelope.stats.accountsCount === medicalSnapshot.accounts.length &&
      parsedEnvelope.stats.transactionsCount ===
        medicalSnapshot.transactions.length &&
      parsedEnvelope.stats.installmentsCount ===
        medicalSnapshot.installments.length &&
      parsedEnvelope.stats.shiftsCount === medicalSnapshot.medicalShifts.length,
    'exportSnapshotAsJSON gera envelope oficial Juntô V2 com checksum FNV-1a e stats exatas',
  );

  // 2. Round-trip completo de importação íntegra (incluindo contratos V2)
  const restored = parseImportedSnapshotJSON(rawExport);
  check(
    restored.household.id === medicalSnapshot.household.id &&
      restored.transactions.length === medicalSnapshot.transactions.length &&
      (restored.recurringRules?.length ?? 0) ===
        (medicalSnapshot.recurringRules?.length ?? 0) &&
      (restored.medicalTaxProfiles?.length ?? 0) ===
        (medicalSnapshot.medicalTaxProfiles?.length ?? 0),
    'parseImportedSnapshotJSON restaura backup íntegro V2 (recorrências e perfis fiscais preservados)',
  );

  // 3. Rejeição de adulteração de 1 centavo quando checksum está presente
  const coupleSnapshot = createSeedSnapshot('couple_standard');
  const coupleRaw = exportSnapshotAsJSON(coupleSnapshot);
  const tampered = JSON.parse(coupleRaw) as {
    checksum: string;
    snapshot: typeof coupleSnapshot;
  };
  tampered.snapshot.accounts[0].currentBalanceCents += 1;

  let tamperRejected = false;
  try {
    parseImportedSnapshotJSON(JSON.stringify(tampered));
  } catch (err) {
    tamperRejected =
      err instanceof Error && /Integridade violada/i.test(err.message);
  }
  check(
    tamperRejected,
    'parseImportedSnapshotJSON bloqueia backup adulterado em 1 centavo via checksum',
  );

  // 4. Retrocompatibilidade com backups legados sem checksum
  const collegeSnapshot = createSeedSnapshot('college_mode');
  const legacyRaw = JSON.stringify({
    version: 1,
    exportedAt: '2026-12-01T10:00:00.000Z',
    app: 'Juntô',
    snapshot: collegeSnapshot,
  });
  const legacyRestored = parseImportedSnapshotJSON(legacyRaw);
  check(
    legacyRestored.household.profileMode === 'college_mode' &&
      legacyRestored.accounts.length === collegeSnapshot.accounts.length,
    'parseImportedSnapshotJSON mantém retrocompatibilidade para backups legados sem checksum',
  );

  // 5. Determinismo do checksum e estado seguro local_only do CloudSyncAdapter
  const cleanSnapshot = createSeedSnapshot('clean_slate');
  const hashA = computeSnapshotChecksum(cleanSnapshot);
  const hashB = computeSnapshotChecksum(cleanSnapshot);
  const adapter = createCloudSyncAdapter();
  const safeConfiguredCheck = adapter.isConfigured
    ? typeof JUNTO_OFFLINE_QUEUE_KEY === 'string'
    : adapter.status === 'local_only' &&
      (adapter.getOfflineQueueLength?.() ?? 0) === 0;

  check(
    hashA === hashB &&
      hashA !== computeSnapshotChecksum(coupleSnapshot) &&
      typeof JUNTO_OFFLINE_QUEUE_KEY === 'string' &&
      safeConfiguredCheck,
    'computeSnapshotChecksum é determinístico e CloudSyncAdapter mantém fallback seguro local_only',
  );

  // 6. Migração pura V1 -> V2 preservando saldos e preenchendo contratos V2 seguros
  const strippedV1: DomainSnapshotInput = {
    ...coupleSnapshot,
    household: {
      ...coupleSnapshot.household,
      settings: {
        ...coupleSnapshot.household.settings,
      },
    },
    pots: coupleSnapshot.pots.map((pot) => ({
      id: pot.id,
      pillar: pot.pillar,
      name: pot.name,
      balanceCents: pot.balanceCents,
      investedPrincipalCents: pot.investedPrincipalCents,
      dreams: pot.dreams,
      monthlyContributionGoalCents: pot.monthlyContributionGoalCents,
      targetCents: pot.targetCents,
    })),
  };
  delete strippedV1.household.settings.defaultAnnualInflationBps;
  delete strippedV1.household.settings.learnedMerchantCategories;
  delete strippedV1.recurringRules;
  delete strippedV1.medicalTaxProfiles;

  const migratedFromV1 = migrateSnapshotToV2(strippedV1);
  const shieldPot = migratedFromV1.pots.find((p) => p.pillar === 'shield_p1');
  const dreamsPot = migratedFromV1.pots.find((p) => p.pillar === 'dreams_p2');
  const freedomPot = migratedFromV1.pots.find(
    (p) => p.pillar === 'freedom_p3',
  );
  check(
    migratedFromV1.accounts[0].currentBalanceCents ===
      coupleSnapshot.accounts[0].currentBalanceCents &&
      shieldPot?.balanceCents === coupleSnapshot.pots[0].balanceCents &&
      shieldPot?.liquidityTier === 'D0_IMMEDIATE' &&
      dreamsPot?.liquidityTier === 'D1_SHORT' &&
      freedomPot?.liquidityTier === 'D30_MEDIUM' &&
      shieldPot?.projectionConfig?.annualInflationBps === 450 &&
      migratedFromV1.household.settings.defaultAnnualInflationBps === 450 &&
      Array.isArray(
        migratedFromV1.household.settings.learnedMerchantCategories,
      ) &&
      Array.isArray(migratedFromV1.recurringRules) &&
      Array.isArray(migratedFromV1.medicalTaxProfiles),
    'migrateSnapshotToV2 hidrata snapshot V1 sem perder saldos e preenche liquidez/IPCA/recorrências',
  );

  // 7. Importação de backup V1 com checksum V1 válido valida integridade antes de migrar para V2
  const v1EnvelopeWithChecksum = JSON.stringify({
    app: 'Juntô',
    schemaVersion: 1,
    version: 1,
    exportedAt: '2026-12-05T12:00:00.000Z',
    checksum: computeSnapshotChecksum(strippedV1),
    snapshot: strippedV1,
  });
  const importedAndMigratedV1 = parseImportedSnapshotJSON(
    v1EnvelopeWithChecksum,
  );
  check(
    importedAndMigratedV1.pots[0].liquidityTier === 'D0_IMMEDIATE' &&
      importedAndMigratedV1.household.settings.defaultAnnualInflationBps ===
        450 &&
      Array.isArray(importedAndMigratedV1.recurringRules),
    'parseImportedSnapshotJSON valida checksum de backup V1 antes de migrar para V2',
  );

  return {
    passed: allPassed,
    results,
  };
}
