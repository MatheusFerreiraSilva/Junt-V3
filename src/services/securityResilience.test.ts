import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  computeSnapshotChecksum,
  exportSnapshotAsJSON,
  parseImportedSnapshotJSON,
} from './storagePersistence';
import {
  createCloudSyncAdapter,
  JUNTO_OFFLINE_QUEUE_KEY,
} from './firebaseAdapter';

test('exportSnapshotAsJSON gera envelope oficial Juntô com checksum e estatísticas válidas', () => {
  const snapshot = createSeedSnapshot('medical_shift');
  const raw = exportSnapshotAsJSON(snapshot);
  const parsed = JSON.parse(raw) as {
    app: string;
    schemaVersion: number;
    checksum: string;
    stats: {
      accountsCount: number;
      transactionsCount: number;
      installmentsCount: number;
      shiftsCount: number;
    };
    snapshot: typeof snapshot;
  };

  assert.equal(parsed.app, 'Juntô');
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.checksum.length, 16);
  assert.equal(parsed.checksum, computeSnapshotChecksum(snapshot));
  assert.equal(parsed.stats.accountsCount, snapshot.accounts.length);
  assert.equal(parsed.stats.transactionsCount, snapshot.transactions.length);
  assert.equal(parsed.stats.installmentsCount, snapshot.installments.length);
  assert.equal(parsed.stats.shiftsCount, snapshot.medicalShifts.length);

  const imported = parseImportedSnapshotJSON(raw);
  assert.equal(imported.household.id, snapshot.household.id);
  assert.equal(imported.transactions.length, snapshot.transactions.length);
});

test('parseImportedSnapshotJSON rejeita adulteração de 1 centavo quando checksum está presente', () => {
  const snapshot = createSeedSnapshot('couple_standard');
  const raw = exportSnapshotAsJSON(snapshot);
  const tampered = JSON.parse(raw) as {
    checksum: string;
    snapshot: typeof snapshot;
  };

  tampered.snapshot.accounts[0].currentBalanceCents += 1;

  assert.throws(
    () => parseImportedSnapshotJSON(JSON.stringify(tampered)),
    /Integridade violada/i,
  );
});

test('parseImportedSnapshotJSON preserva retrocompatibilidade para backups legados sem checksum', () => {
  const snapshot = createSeedSnapshot('college_mode');
  const legacyPayload = JSON.stringify({
    version: 1,
    exportedAt: '2026-12-01T10:00:00.000Z',
    app: 'Juntô',
    snapshot,
  });

  const imported = parseImportedSnapshotJSON(legacyPayload);
  assert.equal(imported.household.profileMode, 'college_mode');
  assert.equal(imported.accounts.length, snapshot.accounts.length);
});

test('createCloudSyncAdapter inicia em local_only quando não configurado e expõe fila offline segura', async () => {
  const snapshot = createSeedSnapshot('clean_slate');
  const adapter = createCloudSyncAdapter();

  assert.equal(adapter.isConfigured, false);
  assert.equal(adapter.status, 'local_only');
  assert.equal(typeof JUNTO_OFFLINE_QUEUE_KEY, 'string');

  await adapter.pushSnapshotOrMutation(snapshot.household.id, snapshot);
  assert.equal(adapter.status, 'local_only');
  assert.equal(adapter.getOfflineQueueLength?.(), 0);
});
