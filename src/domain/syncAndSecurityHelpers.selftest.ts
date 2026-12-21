/**
 * Suíte #45 — Segurança, Sanitização Cloud, Conflito Offline-First & Backup Unificado (V2-38).
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { exportSnapshotAsJSON } from '../services/storagePersistence';
import { exportFirePortfolioToJson } from './fireBackupSchema';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  buildUnifiedLocalBackupBundle,
  computeRetryBackoffMs,
  computeStablePayloadChecksum,
  MAX_RETRY_BACKOFF_MS,
  resolveSyncConflict,
  sanitizeCloudPayloadForWrite,
  validateFireCloudEnvelope,
  verifyUnifiedLocalBackupBundle,
} from './syncAndSecurityHelpers';

export function runSyncAndSecurityHelpersSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (condition: boolean, label: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // 1. Sanitização remove chaves perigosas/sensíveis, undefined, NaN e Infinity
  const dirtyRaw = '{"safe":1,"apiKey":"AIzaFakeKey1234567","geminiApiKey":"x","token":"abc","secret":"xyz","__proto__":{"polluted":true},"nested":{"ok":true,"bad":null}}';
  const parsedDirty = JSON.parse(dirtyRaw) as Record<string, unknown>;
  parsedDirty.missing = undefined;
  parsedDirty.nanVal = Number.NaN;
  parsedDirty.infVal = Number.POSITIVE_INFINITY;
  parsedDirty.negZero = -0;

  const sanitized = sanitizeCloudPayloadForWrite<Record<string, unknown>>(parsedDirty);
  check(
    sanitized.ok &&
      sanitized.value !== undefined &&
      !('apiKey' in sanitized.value) &&
      !('geminiApiKey' in sanitized.value) &&
      !('token' in sanitized.value) &&
      !('secret' in sanitized.value) &&
      !('missing' in sanitized.value) &&
      !('nanVal' in sanitized.value) &&
      !('infVal' in sanitized.value) &&
      Object.is(sanitized.value.negZero, 0) &&
      sanitized.removedKeys.includes('apiKey') &&
      sanitized.removedKeys.includes('__proto__'),
    'sanitizeCloudPayloadForWrite remove __proto__, chaves sensíveis, undefined, NaN, Infinity e -0',
  );

  // 2. Sanitização bloqueia __fire_whatif_ e __whatif_ e payloads gigantes
  const blockedSandbox = sanitizeCloudPayloadForWrite({
    id: '__fire_whatif_cenario_1',
    name: 'Simulação',
  });
  const blockedLegacySandbox = sanitizeCloudPayloadForWrite({
    note: 'rascunho __whatif_teste',
  });
  const hugeString = 'x'.repeat(910_000);
  const blockedHuge = sanitizeCloudPayloadForWrite({ data: hugeString });
  check(
    !blockedSandbox.ok && !blockedLegacySandbox.ok && !blockedHuge.ok,
    'sanitizeCloudPayloadForWrite bloqueia __fire_whatif_, __whatif_ e payloads >= 900 KB',
  );

  // 3. validateFireCloudEnvelope rejeita householdId inválido, targetBps != 10000 e __fire_whatif_
  const baseFire = createDefaultFirePortfolioState('2026-12-21T12:00:00.000Z');
  const validEnvelope = {
    schemaVersion: 1,
    householdId: 'casa_junto_01',
    updatedAtIso: '2026-12-21T12:00:00.000Z',
    updatedByUid: 'uid_alice',
    checksum: computeStablePayloadChecksum(baseFire),
    payload: baseFire,
  };
  const okEnv = validateFireCloudEnvelope(validEnvelope);
  const badIdEnv = validateFireCloudEnvelope({
    ...validEnvelope,
    householdId: '../escape',
  });
  const badWeightsFire = {
    ...baseFire,
    pillars: baseFire.pillars.map((p, idx) =>
      idx === 0 ? { ...p, targetWeightBps: p.targetWeightBps - 1 } : p,
    ),
  };
  const badWeightsEnv = validateFireCloudEnvelope({
    ...validEnvelope,
    checksum: computeStablePayloadChecksum(badWeightsFire),
    payload: badWeightsFire,
  });
  const badSandboxFire = {
    ...baseFire,
    contributions: [
      {
        id: '__fire_whatif_leak',
        date: '2026-12-21',
        totalAmountCents: 1000,
        lines: [],
        createdAt: '2026-12-21T12:00:00.000Z',
      },
    ],
  };
  const badSandboxEnv = validateFireCloudEnvelope({
    ...validEnvelope,
    checksum: computeStablePayloadChecksum(badSandboxFire),
    payload: badSandboxFire,
  });
  check(
    okEnv.ok && !badIdEnv.ok && !badWeightsEnv.ok && !badSandboxEnv.ok,
    'validateFireCloudEnvelope aceita envelope íntegro e rejeita path inválido, pesos 9999 bps e __fire_whatif_',
  );

  // 4. resolveSyncConflict cobre noop, push_local, pull_remote e conflict_needs_user
  const rNoop = resolveSyncConflict({
    localUpdatedAtIso: '2026-12-21T12:00:00.000Z',
    remoteUpdatedAtIso: '2026-12-21T12:05:00.000Z',
    hasLocalDirtyChanges: true,
    localChecksum: 'aaaa1111bbbb2222',
    remoteChecksum: 'aaaa1111bbbb2222',
  });
  const rPush = resolveSyncConflict({
    localUpdatedAtIso: '2026-12-21T13:00:00.000Z',
    remoteUpdatedAtIso: '2026-12-21T12:00:00.000Z',
    hasLocalDirtyChanges: false,
    localChecksum: '1111',
    remoteChecksum: '2222',
  });
  const rPull = resolveSyncConflict({
    localUpdatedAtIso: '2026-12-21T12:00:00.000Z',
    remoteUpdatedAtIso: '2026-12-21T13:00:00.000Z',
    hasLocalDirtyChanges: false,
    localChecksum: '1111',
    remoteChecksum: '2222',
  });
  const rConflict = resolveSyncConflict({
    localUpdatedAtIso: '2026-12-21T12:01:00.000Z',
    remoteUpdatedAtIso: '2026-12-21T12:02:00.000Z',
    hasLocalDirtyChanges: true,
    localChecksum: '1111',
    remoteChecksum: '2222',
  });
  check(
    rNoop === 'noop' &&
      rPush === 'push_local' &&
      rPull === 'pull_remote' &&
      rConflict === 'conflict_needs_user',
    'resolveSyncConflict cobre noop, push_local, pull_remote e conflict_needs_user sem sobrescrita silenciosa',
  );

  // 5. Backoff exponencial limitado a <= 60_000 ms
  const b0 = computeRetryBackoffMs(0);
  const b1 = computeRetryBackoffMs(1);
  const b3 = computeRetryBackoffMs(3);
  const b20 = computeRetryBackoffMs(20);
  check(
    b0 < b1 && b1 < b3 && b3 <= MAX_RETRY_BACKOFF_MS && b20 === MAX_RETRY_BACKOFF_MS,
    'computeRetryBackoffMs cresce exponencialmente e trava em <= 60.000 ms',
  );

  // 6. Roundtrip de backup unificado + rejeição de adulteração de 1 caractere
  const sampleFinanceJson = exportSnapshotAsJSON(createSeedSnapshot('clean_slate'));
  const sampleFireJson = exportFirePortfolioToJson(baseFire);
  const bundle = buildUnifiedLocalBackupBundle({
    financeJson: sampleFinanceJson,
    fireJson: sampleFireJson,
    appVersion: '1.0.0',
    exportedAtIso: '2026-12-21T12:00:00.000Z',
  });
  const rawBundle = JSON.stringify(bundle);
  const verifiedOk = verifyUnifiedLocalBackupBundle(rawBundle);
  const tamperedBundle = JSON.stringify({
    ...bundle,
    financeJson: `${bundle.financeJson} `,
  });
  const verifiedTampered = verifyUnifiedLocalBackupBundle(tamperedBundle);
  check(
    verifiedOk.ok &&
      verifiedOk.bundle?.checksum === bundle.checksum &&
      !verifiedTampered.ok &&
      bundle.excludedKeys.includes('junto_fire_whatif_v1'),
    'buildUnifiedLocalBackupBundle + verifyUnifiedLocalBackupBundle validam integridade FNV-1a e bloqueiam adulteração',
  );

  return { passed, results };
}
