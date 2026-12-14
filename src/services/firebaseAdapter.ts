import type { DomainSnapshotInput } from '../types/finance';
import { isValidDomainSnapshot } from './storagePersistence';

export type CloudSyncStatus =
  | 'local_only'
  | 'connecting'
  | 'synced'
  | 'offline_queued'
  | 'error';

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
 * Cria o adaptador Firebase seguro com fallback automático para Modo Local-First
 * quando o SDK `firebase` não está instalado ou as chaves `VITE_FIREBASE_*` estão ausentes.
 */
export function createCloudSyncAdapter(): CloudSyncAdapter {
  const runtimeConfig = resolveFirebaseRuntimeConfig();
  const isConfigured = runtimeConfig !== null;

  const adapter: CloudSyncAdapter = {
    status: isConfigured ? 'connecting' : 'local_only',
    isConfigured,

    async pushSnapshotOrMutation(
      householdId: string,
      snapshot: DomainSnapshotInput,
    ): Promise<void> {
      if (!runtimeConfig) {
        adapter.status = 'local_only';
        return;
      }

      const modules = await loadFirebaseModulesIfAvailable();
      if (!modules) {
        adapter.status = 'local_only';
        return;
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
        await modules.firestoreModule.setDoc(
          hhRef,
          {
            ...snapshot.household,
            snapshotPayload: snapshot,
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
        adapter.status = 'synced';
      } catch {
        adapter.status = 'offline_queued';
      }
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
                | { snapshotPayload?: unknown }
                | undefined;
              if (data && isValidDomainSnapshot(data.snapshotPayload)) {
                adapter.status = 'synced';
                onRemoteUpdate(data.snapshotPayload);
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
          return first.snapshotPayload;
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
