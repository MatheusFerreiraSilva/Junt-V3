/**
 * Adaptador opcional e offline-first para sincronização da Carteira & Liberdade (FIRE)
 * no Cloud Firestore (Etapa V2-38).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% opt-in: sem variáveis `VITE_FIREBASE_*` ou sem pacote `firebase`, opera sereno em `local_only`.
 * - Reaproveita `resolveFirebaseRuntimeConfig` de `firebaseAdapter.ts` (zero segunda instância!).
 * - Nunca grava `__fire_whatif_`, PII extra ou API keys na nuvem.
 * - Usa `resolveSyncConflict` para nunca sobrescrever silenciosamente edições concorrentes.
 */

import {
  computeRetryBackoffMs,
  computeStablePayloadChecksum,
  isSafeHouseholdId,
  resolveSyncConflict,
  sanitizeCloudPayloadForWrite,
  validateFireCloudEnvelope,
  type FireCloudEnvelope,
  type SyncConflictResolution,
} from '../domain/syncAndSecurityHelpers';
import type { FirePortfolioState } from '../types/fire';
import { resolveFirebaseRuntimeConfig } from './firebaseAdapter';

export const JUNTO_FIRE_SYNC_QUEUE_META_KEY = 'junto_fire_sync_queue_meta_v1';

export type FireCloudSyncStateLabel =
  | 'local_only'
  | 'offline_pending'
  | 'ready'
  | 'synced'
  | 'conflict';

export interface FireSyncQueueMeta {
  householdId: string;
  pendingChecksum: string;
  localUpdatedAtIso: string;
  attempts: number;
  nextRetryAtIso: string;
}

export interface FireSyncOperationResult {
  ok: boolean;
  status: FireCloudSyncStateLabel;
  resolution?: SyncConflictResolution;
  message: string;
  remoteState?: FirePortfolioState;
  remoteUpdatedAtIso?: string;
  remoteChecksum?: string;
}

interface DynamicFirebaseRef {
  getApps: () => unknown[];
  getAuth: (app: unknown) => { currentUser: { uid: string } | null };
  getFirestore: (app: unknown) => unknown;
  doc: (db: unknown, path: string, ...segments: string[]) => unknown;
  getDoc: (ref: unknown) => Promise<{ exists: () => boolean; data: () => unknown }>;
  setDoc: (ref: unknown, data: unknown) => Promise<void>;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isOnlineNow(): boolean {
  if (typeof navigator === 'undefined') return true;
  if (typeof navigator.onLine !== 'boolean') return true;
  return navigator.onLine;
}

export function readFireSyncQueueMeta(): FireSyncQueueMeta | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(JUNTO_FIRE_SYNC_QUEUE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FireSyncQueueMeta>;
    if (
      typeof parsed.householdId !== 'string' ||
      !isSafeHouseholdId(parsed.householdId) ||
      typeof parsed.pendingChecksum !== 'string' ||
      typeof parsed.localUpdatedAtIso !== 'string' ||
      typeof parsed.attempts !== 'number' ||
      typeof parsed.nextRetryAtIso !== 'string'
    ) {
      return null;
    }
    return parsed as FireSyncQueueMeta;
  } catch {
    return null;
  }
}

export function writeFireSyncQueueMeta(meta: FireSyncQueueMeta | null): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    if (!meta) {
      storage.removeItem(JUNTO_FIRE_SYNC_QUEUE_META_KEY);
    } else {
      storage.setItem(JUNTO_FIRE_SYNC_QUEUE_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Falha silenciosa em modo privado/quota
  }
}

function scheduleOfflineRetry(householdId: string, state: FirePortfolioState): FireSyncQueueMeta {
  const existing = readFireSyncQueueMeta();
  const attempts = existing && existing.householdId === householdId ? existing.attempts + 1 : 1;
  const backoffMs = computeRetryBackoffMs(attempts);
  const meta: FireSyncQueueMeta = {
    householdId,
    pendingChecksum: computeStablePayloadChecksum(state),
    localUpdatedAtIso: state.updatedAt || new Date().toISOString(),
    attempts,
    nextRetryAtIso: new Date(Date.now() + backoffMs).toISOString(),
  };
  writeFireSyncQueueMeta(meta);
  return meta;
}

let cachedRef: DynamicFirebaseRef | null | undefined;

async function loadExistingFirebaseBridge(): Promise<DynamicFirebaseRef | null> {
  if (cachedRef !== undefined) return cachedRef;
  try {
    const appPath = ['firebase', 'app'].join('/');
    const authPath = ['firebase', 'auth'].join('/');
    const fsPath = ['firebase', 'firestore'].join('/');
    const [appMod, authMod, fsMod] = await Promise.all([
      import(/* @vite-ignore */ appPath),
      import(/* @vite-ignore */ authPath),
      import(/* @vite-ignore */ fsPath),
    ]);
    cachedRef = {
      getApps: appMod.getApps,
      getAuth: authMod.getAuth,
      getFirestore: fsMod.getFirestore,
      doc: fsMod.doc,
      getDoc: fsMod.getDoc,
      setDoc: fsMod.setDoc,
    } as DynamicFirebaseRef;
    return cachedRef;
  } catch {
    cachedRef = null;
    return null;
  }
}

/**
 * Indica de forma síncrona se a configuração Firebase está presente.
 * Quando `false`, a UI exibe "Somente local" sem tentar rede nem gerar erro.
 */
export function isFireCloudSyncAvailable(): boolean {
  return resolveFirebaseRuntimeConfig() !== null;
}

export function getFireCloudSyncStatusLabel(): FireCloudSyncStateLabel {
  if (!isFireCloudSyncAvailable()) return 'local_only';
  if (!isOnlineNow() || readFireSyncQueueMeta() !== null) return 'offline_pending';
  return 'ready';
}

/**
 * Envia snapshot FIRE sanitizado para `households/{householdId}/firePortfolio/current`.
 * Bloqueia automaticamente `__fire_whatif_` e chaves sensíveis; nunca lança exceção.
 */
export async function pushFirePortfolioSnapshot(
  householdId: string,
  uid: string,
  fireState: FirePortfolioState,
  options?: { forceOverwrite?: boolean },
): Promise<FireSyncOperationResult> {
  if (!isSafeHouseholdId(householdId)) {
    return { ok: false, status: 'local_only', message: 'Identificador de casa inválido para sincronização.' };
  }

  const sanitized = sanitizeCloudPayloadForWrite<FirePortfolioState>(fireState);
  if (!sanitized.ok || !sanitized.value) {
    return { ok: false, status: 'local_only', message: sanitized.error ?? 'Snapshot bloqueado pela sanitização.' };
  }

  const localChecksum = computeStablePayloadChecksum(sanitized.value);
  const envelopeCandidate: FireCloudEnvelope = {
    schemaVersion: 1,
    householdId,
    updatedAtIso: sanitized.value.updatedAt || new Date().toISOString(),
    updatedByUid: uid.trim(),
    checksum: localChecksum,
    payload: sanitized.value,
  };

  const validated = validateFireCloudEnvelope(envelopeCandidate, { requireUid: true });
  if (!validated.ok || !validated.envelope) {
    return { ok: false, status: 'local_only', message: validated.error ?? 'Envelope FIRE inválido.' };
  }

  if (!isFireCloudSyncAvailable()) {
    return { ok: false, status: 'local_only', message: 'Modo somente local — nuvem opcional não configurada.' };
  }

  if (!isOnlineNow()) {
    scheduleOfflineRetry(householdId, validated.envelope.payload);
    return {
      ok: false,
      status: 'offline_pending',
      message: 'Sem internet agora — alteração marcada como pendente neste aparelho.',
    };
  }

  const bridge = await loadExistingFirebaseBridge();
  if (!bridge || bridge.getApps().length === 0) {
    return { ok: false, status: 'local_only', message: 'Nuvem indisponível neste ambiente — mantendo cópia local.' };
  }

  try {
    const app = bridge.getApps()[0];
    const auth = bridge.getAuth(app);
    if (!auth.currentUser || auth.currentUser.uid !== uid.trim()) {
      return { ok: false, status: 'local_only', message: 'Sessão não autenticada para sincronizar com a nuvem.' };
    }

    const db = bridge.getFirestore(app);
    const docRef = bridge.doc(db, 'households', householdId, 'firePortfolio', 'current');

    if (!options?.forceOverwrite) {
      const existingSnap = await bridge.getDoc(docRef);
      if (existingSnap.exists()) {
        const remoteChecked = validateFireCloudEnvelope(existingSnap.data(), { requireUid: false });
        if (remoteChecked.ok && remoteChecked.envelope) {
          const resolution = resolveSyncConflict({
            localUpdatedAtIso: validated.envelope.updatedAtIso,
            remoteUpdatedAtIso: remoteChecked.envelope.updatedAtIso,
            hasLocalDirtyChanges: true,
            localChecksum,
            remoteChecksum: remoteChecked.envelope.checksum,
          });
          if (resolution === 'noop') {
            writeFireSyncQueueMeta(null);
            return { ok: true, status: 'synced', resolution, message: 'Carteira já está sincronizada.' };
          }
          if (resolution === 'conflict_needs_user') {
            return {
              ok: false,
              status: 'conflict',
              resolution,
              message: 'Há uma versão diferente na nuvem. Escolha manter a local ou usar a da nuvem.',
              remoteState: remoteChecked.envelope.payload,
              remoteUpdatedAtIso: remoteChecked.envelope.updatedAtIso,
              remoteChecksum: remoteChecked.envelope.checksum,
            };
          }
        }
      }
    }

    await bridge.setDoc(docRef, validated.envelope);
    writeFireSyncQueueMeta(null);
    return {
      ok: true,
      status: 'synced',
      resolution: 'push_local',
      message: 'Carteira sincronizada com segurança na nuvem.',
    };
  } catch {
    scheduleOfflineRetry(householdId, validated.envelope.payload);
    return {
      ok: false,
      status: 'offline_pending',
      message: 'Falha temporária de rede — mantida cópia local segura.',
    };
  }
}

/**
 * Busca e valida snapshot remoto de `households/{householdId}/firePortfolio/current`.
 */
export async function pullFirePortfolioSnapshot(
  householdId: string,
): Promise<FireSyncOperationResult> {
  if (!isSafeHouseholdId(householdId) || !isFireCloudSyncAvailable()) {
    return { ok: false, status: 'local_only', message: 'Modo somente local ativo.' };
  }
  if (!isOnlineNow()) {
    return { ok: false, status: 'offline_pending', message: 'Sem internet para consultar a nuvem.' };
  }

  const bridge = await loadExistingFirebaseBridge();
  if (!bridge || bridge.getApps().length === 0) {
    return { ok: false, status: 'local_only', message: 'Nuvem indisponível neste ambiente.' };
  }

  try {
    const db = bridge.getFirestore(bridge.getApps()[0]);
    const docRef = bridge.doc(db, 'households', householdId, 'firePortfolio', 'current');
    const snap = await bridge.getDoc(docRef);
    if (!snap.exists()) {
      return { ok: true, status: 'ready', message: 'Nenhuma cópia na nuvem ainda.' };
    }
    const validated = validateFireCloudEnvelope(snap.data(), { requireUid: false });
    if (!validated.ok || !validated.envelope) {
      return { ok: false, status: 'conflict', message: validated.error ?? 'Dados remotos inválidos.' };
    }
    return {
      ok: true,
      status: 'synced',
      resolution: 'pull_remote',
      message: 'Versão da nuvem validada com sucesso.',
      remoteState: validated.envelope.payload,
      remoteUpdatedAtIso: validated.envelope.updatedAtIso,
      remoteChecksum: validated.envelope.checksum,
    };
  } catch {
    return { ok: false, status: 'offline_pending', message: 'Não foi possível consultar a nuvem agora.' };
  }
}
