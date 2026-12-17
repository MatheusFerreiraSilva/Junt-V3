import type { DomainSnapshotInput } from '../types/finance';
import {
  isValidDomainSnapshot,
  migrateSnapshotToV2,
  stripUndefinedDeep,
} from './storagePersistence';

export const JUNTO_OFFLINE_QUEUE_KEY = 'junto_os_offline_queue_v1';

export type CloudSyncStatus =
  | 'local_only'
  | 'connecting'
  | 'synced'
  | 'offline_queued'
  | 'error';

export interface OfflineSyncQueueEntry {
  householdId: string;
  snapshot: DomainSnapshotInput;
  queuedAt: string;
}

export interface CloudSyncAdapter {
  status: CloudSyncStatus;
  isConfigured: boolean;
  pushSnapshotOrMutation: (
    householdId: string,
    snapshot: DomainSnapshotInput,
  ) => Promise<void>;
  subscribeHouseholdSnapshot: (
    householdId: string,
    onRemoteUpdate: (remote: DomainSnapshotInput) => void,
  ) => () => void;
  joinHouseholdByInviteCode: (
    inviteCode: string,
  ) => Promise<DomainSnapshotInput | null>;
  flushOfflineQueue?: () => Promise<number>;
  getOfflineQueueLength?: () => number;
}

interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

interface DynamicFirebaseModules {
  appModule: {
    getApps: () => unknown[];
    initializeApp: (config: FirebaseRuntimeConfig) => unknown;
  };
  authModule: {
    getAuth: (app: unknown) => { currentUser: { uid: string } | null };
    signInAnonymously?: (auth: unknown) => Promise<unknown>;
  };
  firestoreModule: {
    getFirestore: (app: unknown) => unknown;
    doc: (db: unknown, path: string, ...segments: string[]) => unknown;
    setDoc: (
      ref: unknown,
      data: unknown,
      options?: { merge?: boolean },
    ) => Promise<void>;
    onSnapshot: (
      ref: unknown,
      onNext: (snap: { exists: () => boolean; data: () => unknown }) => void,
      onError?: (err: unknown) => void,
    ) => () => void;
    collection: (db: unknown, path: string) => unknown;
    query: (ref: unknown, ...constraints: unknown[]) => unknown;
    where: (field: string, op: string, value: unknown) => unknown;
    getDocs: (
      q: unknown,
    ) => Promise<{ empty: boolean; docs: Array<{ data: () => unknown }> }>;
  };
}

const INVALID_PLACEHOLDERS = new Set([
  '',
  'your_api_key',
  'my_api_key',
  'my_firebase_api_key',
  'replace_me',
]);

function readEnvValue(key: string): string {
  try {
    const meta = import.meta as unknown as {
      env?: Record<string, string | undefined>;
    };
    return (meta.env?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readOfflineQueue(): OfflineSyncQueueEntry[] {
  const storage = getSafeStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(JUNTO_OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineSyncQueueEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as OfflineSyncQueueEntry).householdId === 'string' &&
        typeof (item as OfflineSyncQueueEntry).queuedAt === 'string' &&
        isValidDomainSnapshot((item as OfflineSyncQueueEntry).snapshot),
    );
  } catch {
    return [];
  }
}

function writeOfflineQueue(entries: OfflineSyncQueueEntry[]): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    if (entries.length === 0) {
      storage.removeItem(JUNTO_OFFLINE_QUEUE_KEY);
    } else {
      storage.setItem(JUNTO_OFFLINE_QUEUE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignora quota/privacidade para preservar operação Local-First
  }
}

function enqueueOfflineSnapshot(
  householdId: string,
  snapshot: DomainSnapshotInput,
): void {
  const normalized = stripUndefinedDeep(migrateSnapshotToV2(snapshot));
  const current = readOfflineQueue().filter(
    (entry) => entry.householdId !== householdId,
  );
  current.push({
    householdId,
    snapshot: normalized,
    queuedAt: new Date().toISOString(),
  });
  writeOfflineQueue(current);
}

function dequeueOfflineSnapshot(householdId: string): void {
  const filtered = readOfflineQueue().filter(
    (entry) => entry.householdId !== householdId,
  );
  writeOfflineQueue(filtered);
}

export function resolveFirebaseRuntimeConfig(): FirebaseRuntimeConfig | null {
  const apiKey = readEnvValue('VITE_FIREBASE_API_KEY');
  const projectId = readEnvValue('VITE_FIREBASE_PROJECT_ID');
  const appId = readEnvValue('VITE_FIREBASE_APP_ID');

  if (
    INVALID_PLACEHOLDERS.has(apiKey.toLowerCase()) ||
    !projectId ||
    !appId
  ) {
    return null;
  }

  return {
    apiKey,
    authDomain: readEnvValue('VITE_FIREBASE_AUTH_DOMAIN') || undefined,
    projectId,
    storageBucket: readEnvValue('VITE_FIREBASE_STORAGE_BUCKET') || undefined,
    messagingSenderId:
      readEnvValue('VITE_FIREBASE_MESSAGING_SENDER_ID') || undefined,
    appId,
  };
}

let cachedModules: DynamicFirebaseModules | null | undefined;

async function loadFirebaseModulesIfAvailable(): Promise<DynamicFirebaseModules | null> {
  if (cachedModules !== undefined) {
    return cachedModules;
  }

  try {
    const appPath = ['firebase', 'app'].join('/');
    const authPath = ['firebase', 'auth'].join('/');
    const firestorePath = ['firebase', 'firestore'].join('/');

    const [appModule, authModule, firestoreModule] = await Promise.all([
      import(/* @vite-ignore */ appPath),
      import(/* @vite-ignore */ authPath),
      import(/* @vite-ignore */ firestorePath),
    ]);

    cachedModules = {
      appModule,
      authModule,
      firestoreModule,
    } as DynamicFirebaseModules;
    return cachedModules;
  } catch {
    cachedModules = null;
    return null;
  }
}

/**
 * Constrói o documento sanitizado para envio ao Firestore (`setDoc`), migrando para V2.2
 * e removendo recursivamente qualquer propriedade `undefined`.
 */
export function buildFirestoreHouseholdPayload(
  snapshot: DomainSnapshotInput,
  updatedAtOverride?: string,
): Record<string, unknown> {
  const normalized = migrateSnapshotToV2(snapshot);
  const stampedAt =
    updatedAtOverride ||
    normalized.household.updatedAt ||
    new Date().toISOString();

  return stripUndefinedDeep({
    ...normalized.household,
    snapshotPayload: normalized,
    updatedAt: stampedAt,
  });
}

/**
 * Cria o adaptador Firebase seguro com fila offline persistente (`junto_os_offline_queue_v1`),
 * resolução de conflito Last-Write-Wins por `updatedAt` e fallback automático `local_only`.
 */
export function createCloudSyncAdapter(): CloudSyncAdapter {
  const runtimeConfig = resolveFirebaseRuntimeConfig();
  const isConfigured = runtimeConfig !== null;
  const localUpdatedAtByHousehold = new Map<string, string>();

  const pushToFirestore = async (
    householdId: string,
    snapshot: DomainSnapshotInput,
  ): Promise<boolean> => {
    if (!runtimeConfig) {
      adapter.status = 'local_only';
      return false;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueOfflineSnapshot(householdId, snapshot);
      adapter.status = 'offline_queued';
      return false;
    }

    const modules = await loadFirebaseModulesIfAvailable();
    if (!modules) {
      adapter.status = 'local_only';
      return false;
    }

    try {
      const app =
        modules.appModule.getApps().length > 0
          ? modules.appModule.getApps()[0]
          : modules.appModule.initializeApp(runtimeConfig);

      const auth = modules.authModule.getAuth(app);
      if (!auth.currentUser && modules.authModule.signInAnonymously) {
        await modules.authModule.signInAnonymously(auth);
      }

      const db = modules.firestoreModule.getFirestore(app);
      const hhRef = modules.firestoreModule.doc(db, 'households', householdId);
      const stampedAt = snapshot.household.updatedAt || new Date().toISOString();
      localUpdatedAtByHousehold.set(householdId, stampedAt);

      const cleanPayload = buildFirestoreHouseholdPayload(
        snapshot,
        stampedAt,
      );

      await modules.firestoreModule.setDoc(
        hhRef,
        cleanPayload,
        { merge: true },
      );

      dequeueOfflineSnapshot(householdId);
      adapter.status = 'synced';
      return true;
    } catch {
      enqueueOfflineSnapshot(householdId, snapshot);
      adapter.status = 'offline_queued';
      return false;
    }
  };

  const adapter: CloudSyncAdapter = {
    status: isConfigured ? 'connecting' : 'local_only',
    isConfigured,

    async pushSnapshotOrMutation(
      householdId: string,
      snapshot: DomainSnapshotInput,
    ): Promise<void> {
      const localStamp = snapshot.household.updatedAt || new Date().toISOString();
      localUpdatedAtByHousehold.set(householdId, localStamp);
      await pushToFirestore(householdId, snapshot);
    },

    async flushOfflineQueue(): Promise<number> {
      const pending = readOfflineQueue();
      if (pending.length === 0 || !runtimeConfig) return 0;

      let flushed = 0;
      for (const entry of pending) {
        const ok = await pushToFirestore(entry.householdId, entry.snapshot);
        if (ok) flushed += 1;
      }
      return flushed;
    },

    getOfflineQueueLength(): number {
      return readOfflineQueue().length;
    },

    subscribeHouseholdSnapshot(
      householdId: string,
      onRemoteUpdate: (remote: DomainSnapshotInput) => void,
    ): () => void {
      if (!runtimeConfig) {
        adapter.status = 'local_only';
        return () => undefined;
      }

      let active = true;
      let unsubscribeRemote: (() => void) | null = null;

      const handleOnlineRecovery = () => {
        if (!active) return;
        void adapter.flushOfflineQueue?.();
      };

      if (typeof window !== 'undefined') {
        window.addEventListener('online', handleOnlineRecovery);
      }

      void (async () => {
        const modules = await loadFirebaseModulesIfAvailable();
        if (!modules || !active) {
          adapter.status = 'local_only';
          return;
        }

        try {
          const app =
            modules.appModule.getApps().length > 0
              ? modules.appModule.getApps()[0]
              : modules.appModule.initializeApp(runtimeConfig);
          const db = modules.firestoreModule.getFirestore(app);
          const hhRef = modules.firestoreModule.doc(
            db,
            'households',
            householdId,
          );

          unsubscribeRemote = modules.firestoreModule.onSnapshot(
            hhRef,
            (snap) => {
              if (!active || !snap.exists()) return;
              const data = snap.data() as
                | { snapshotPayload?: unknown; updatedAt?: unknown }
                | undefined;

              if (data && isValidDomainSnapshot(data.snapshotPayload)) {
                // Guardião Last-Write-Wins: ignora snapshot remoto mais antigo que a última escrita local confirmada
                const remoteUpdatedAt =
                  typeof data.updatedAt === 'string'
                    ? data.updatedAt
                    : data.snapshotPayload.household.updatedAt;
                const localKnownUpdatedAt =
                  localUpdatedAtByHousehold.get(householdId);

                if (
                  localKnownUpdatedAt &&
                  remoteUpdatedAt &&
                  remoteUpdatedAt < localKnownUpdatedAt
                ) {
                  return;
                }

                if (remoteUpdatedAt) {
                  localUpdatedAtByHousehold.set(householdId, remoteUpdatedAt);
                }

                adapter.status = 'synced';
                onRemoteUpdate(migrateSnapshotToV2(data.snapshotPayload));
              }
            },
            () => {
              adapter.status = 'offline_queued';
            },
          );
        } catch {
          adapter.status = 'local_only';
        }
      })();

      return () => {
        active = false;
        if (typeof window !== 'undefined') {
          window.removeEventListener('online', handleOnlineRecovery);
        }
        if (unsubscribeRemote) {
          unsubscribeRemote();
        }
      };
    },

    async joinHouseholdByInviteCode(
      inviteCode: string,
    ): Promise<DomainSnapshotInput | null> {
      const cleanCode = inviteCode.trim().toUpperCase();
      if (!cleanCode || !runtimeConfig) {
        return null;
      }

      const modules = await loadFirebaseModulesIfAvailable();
      if (!modules) {
        adapter.status = 'local_only';
        return null;
      }

      try {
        const app =
          modules.appModule.getApps().length > 0
            ? modules.appModule.getApps()[0]
            : modules.appModule.initializeApp(runtimeConfig);
        const db = modules.firestoreModule.getFirestore(app);
        const colRef = modules.firestoreModule.collection(db, 'households');
        const q = modules.firestoreModule.query(
          colRef,
          modules.firestoreModule.where('inviteCode', '==', cleanCode),
        );
        const result = await modules.firestoreModule.getDocs(q);
        if (result.empty) return null;

        const first = result.docs[0]?.data() as
          | { snapshotPayload?: unknown }
          | undefined;
        if (first && isValidDomainSnapshot(first.snapshotPayload)) {
          adapter.status = 'synced';
          return migrateSnapshotToV2(first.snapshotPayload);
        }
        return null;
      } catch {
        adapter.status = 'error';
        return null;
      }
    },
  };

  return adapter;
}

export const defaultCloudSyncAdapter = createCloudSyncAdapter();
