import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  createCloudSyncAdapter,
  JUNTO_OFFLINE_QUEUE_KEY,
} from './firebaseAdapter';
import {
  computeSnapshotChecksum,
  exportSnapshotAsJSON,
  parseImportedSnapshotJSON,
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
      parsedEnvelope.schemaVersion === 1 &&
      typeof parsedEnvelope.checksum === 'string' &&
      parsedEnvelope.checksum.length === 16 &&
      parsedEnvelope.checksum === computeSnapshotChecksum(medicalSnapshot) &&
      parsedEnvelope.stats.accountsCount === medicalSnapshot.accounts.length &&
      parsedEnvelope.stats.transactionsCount ===
        medicalSnapshot.transactions.length &&
      parsedEnvelope.stats.installmentsCount ===
        medicalSnapshot.installments.length &&
      parsedEnvelope.stats.shiftsCount === medicalSnapshot.medicalShifts.length,
    'exportSnapshotAsJSON gera envelope oficial Juntô com checksum FNV-1a e stats exatas',
  );

  // 2. Round-trip completo de importação íntegra
  const restored = parseImportedSnapshotJSON(rawExport);
  check(
    restored.household.id === medicalSnapshot.household.id &&
      restored.transactions.length === medicalSnapshot.transactions.length,
    'parseImportedSnapshotJSON restaura backup íntegro sem alterações',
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

  return {
    passed: allPassed,
    results,
  };
}
