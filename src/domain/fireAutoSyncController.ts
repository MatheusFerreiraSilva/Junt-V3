/**
 * Controlador determinístico de Sincronização Automática Suave da Carteira (FIRE)
 * (Etapa V3-03 · Protocolo 16).
 *
 * REGRAS INVIOLÁVEIS:
 * - 100% puro: zero React, zero DOM direto, zero imports de Firebase.
 * - Dependências de relógio, timer, rede e armazenamento são injetadas.
 * - Opt-in obrigatório (`autoSyncEnabled` inicia `false`).
 * - Bloqueio rígido em modo demonstração/sandbox, onboarding ou presença de `__fire_whatif_`.
 * - Agrupa edições rápidas por espera de 2,5 s (`2500 ms`).
 * - Envio único por vez: edições durante um envio disparam exatamente 1 envio adicional ao concluir.
 * - Evita reenvio de estado idêntico via checksum canônico (`computeStablePayloadChecksum`).
 * - Fila offline e novas tentativas progressivas: `5 s → 15 s → 45 s → 120 s` (teto `120 s`).
 * - Em conflito real, para o envio automático e exige decisão explícita do usuário (nunca sobrescreve em silêncio).
 */

import { computeStablePayloadChecksum } from './syncAndSecurityHelpers';
import { FIRE_WHATIF_ID_PREFIX, type FirePortfolioState } from '../types/fire';

export const FIRE_AUTO_SYNC_PREF_KEY = 'junto_fire_auto_sync_pref_v1' as const;
export const FIRE_AUTO_SYNC_DEBOUNCE_MS = 2_500 as const;
export const FIRE_AUTO_SYNC_BACKOFF_SCHEDULE_MS = [
  5_000,
  15_000,
  45_000,
  120_000,
] as const;

export type FireAutoSyncStatus =
  | 'local_only'
  | 'idle_synced'
  | 'pending_debounce'
  | 'syncing'
  | 'offline_queued'
  | 'conflict'
  | 'error_backoff';

export type FireSyncConflictChoice = 'keep_local' | 'use_remote' | 'export_first';

export interface FireSyncConflictInfo {
  localChecksum: string;
  localUpdatedAtIso: string;
  remoteChecksum: string;
  remoteUpdatedAtIso: string;
  remoteState: FirePortfolioState;
  message: string;
}

export interface FireAutoSyncUploadResult {
  ok: boolean;
  status: 'synced' | 'offline_queued' | 'conflict' | 'error' | 'local_only';
  message?: string;
  remoteState?: FirePortfolioState;
  remoteUpdatedAtIso?: string;
  remoteChecksum?: string;
}

export interface FireAutoSyncDisplayMeta {
  label: string;
  tone: 'neutral' | 'emerald' | 'cobalt' | 'amber' | 'coral';
  description: string;
}

export interface FireAutoSyncSnapshot {
  autoSyncEnabled: boolean;
  status: FireAutoSyncStatus;
  display: FireAutoSyncDisplayMeta;
  lastSyncedAtLocal: string | null;
  lastSyncedChecksum: string | null;
  pendingConflict: FireSyncConflictInfo | null;
  retryAttempts: number;
  lastErrorMessage: string | null;
  isBusy: boolean;
}

export interface FireAutoSyncStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface FireAutoSyncControllerDeps {
  uploadFn: (
    state: FirePortfolioState,
    options?: { forceOverwrite?: boolean; knownBaseChecksum?: string | null },
  ) => Promise<FireAutoSyncUploadResult>;
  isOnline?: () => boolean;
  isCloudAvailable?: () => boolean;
  isSandboxOrOnboarding?: () => boolean;
  isAuthenticated?: () => boolean;
  nowMs?: () => number;
  formatLocalTime?: (epochMs: number) => string;
  scheduleTimer?: (fn: () => void, delayMs: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  storage?: FireAutoSyncStorageLike | null;
  initialEnabled?: boolean;
  initialLastSyncedChecksum?: string | null;
  initialLastSyncedAtLocal?: string | null;
  onStateChange?: (snapshot: FireAutoSyncSnapshot) => void;
}

export interface FireAutoSyncController {
  getSnapshot: () => FireAutoSyncSnapshot;
  isEnabled: () => boolean;
  setEnabled: (enabled: boolean) => void;
  notifyLocalChange: (state: FirePortfolioState) => void;
  triggerManualSync: (state?: FirePortfolioState) => Promise<void>;
  flushIfPending: () => Promise<void>;
  handleOnline: () => void;
  handleOffline: () => void;
  resolveConflict: (
    choice: FireSyncConflictChoice,
  ) => Promise<{ ok: boolean; appliedRemoteState?: FirePortfolioState }>;
  markRemoteBaselineApplied: (
    state: FirePortfolioState,
    remoteChecksum?: string,
  ) => void;
  dispose: () => void;
}

function getDefaultBrowserStorage(): FireAutoSyncStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function defaultFormatLocalTime(epochMs: number): string {
  const safe = Number.isFinite(epochMs) ? new Date(epochMs) : new Date();
  return `${pad2(safe.getHours())}:${pad2(safe.getMinutes())}`;
}

export function computeFireAutoSyncBackoffMs(attemptNumber: number): number {
  const safeAttempt = Math.max(1, Math.trunc(Number.isFinite(attemptNumber) ? attemptNumber : 1));
  const idx = Math.min(
    FIRE_AUTO_SYNC_BACKOFF_SCHEDULE_MS.length - 1,
    safeAttempt - 1,
  );
  return FIRE_AUTO_SYNC_BACKOFF_SCHEDULE_MS[idx];
}

export function loadFireAutoSyncEnabled(
  storage: FireAutoSyncStorageLike | null = getDefaultBrowserStorage(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(FIRE_AUTO_SYNC_PREF_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { enabled?: unknown };
    return parsed?.enabled === true;
  } catch {
    return false;
  }
}

export function saveFireAutoSyncEnabled(
  enabled: boolean,
  storage: FireAutoSyncStorageLike | null = getDefaultBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      FIRE_AUTO_SYNC_PREF_KEY,
      JSON.stringify({ enabled: Boolean(enabled) }),
    );
  } catch {
    // Falha silenciosa em modo privado ou armazenamento cheio
  }
}

function containsWhatIfMarker(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || value === undefined) return false;
  if (typeof value === 'string') {
    return value.includes(FIRE_WHATIF_ID_PREFIX);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsWhatIfMarker(item, depth + 1));
  }
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key.includes(FIRE_WHATIF_ID_PREFIX)) return true;
      if (containsWhatIfMarker(child, depth + 1)) return true;
    }
  }
  return false;
}

/**
 * Converte o estado interno em textos simples em português do Brasil (Protocolo Refino).
 * Zero jargões técnicos crus.
 */
export function getFireAutoSyncDisplayMeta(
  status: FireAutoSyncStatus,
  lastSyncedAtLocal: string | null,
  lastErrorMessage?: string | null,
): FireAutoSyncDisplayMeta {
  switch (status) {
    case 'idle_synced':
      return {
        label: 'Sincronizada',
        tone: 'emerald',
        description: lastSyncedAtLocal
          ? `Tudo salvo neste aparelho e na nuvem (último envio às ${lastSyncedAtLocal}).`
          : 'Tudo salvo neste aparelho e na nuvem.',
      };
    case 'pending_debounce':
      return {
        label: 'Aguardando pausa para enviar',
        tone: 'cobalt',
        description: 'Agrupando suas alterações recentes antes de enviar à nuvem.',
      };
    case 'syncing':
      return {
        label: 'Enviando agora',
        tone: 'cobalt',
        description: 'Salvando sua carteira validada na nuvem com segurança.',
      };
    case 'offline_queued':
      return {
        label: 'Sem internet · pendente',
        tone: 'amber',
        description: 'Alteração guardada neste aparelho. Será enviada quando a conexão voltar.',
      };
    case 'conflict':
      return {
        label: 'Duas versões encontradas',
        tone: 'coral',
        description: 'Nada foi substituído. Escolha qual versão manter com calma.',
      };
    case 'error_backoff':
      return {
        label: 'Tentará novamente em breve',
        tone: 'amber',
        description:
          lastErrorMessage && lastErrorMessage.trim()
            ? lastErrorMessage
            : 'A nuvem não respondeu agora. Mantivemos sua cópia local segura.',
      };
    case 'local_only':
    default:
      return {
        label: 'Só neste aparelho',
        tone: 'neutral',
        description:
          'Seus dados ficam salvos primeiro neste aparelho. A nuvem é opcional e controlada por você.',
      };
  }
}

export function createFireAutoSyncController(
  deps: FireAutoSyncControllerDeps,
): FireAutoSyncController {
  const storage = deps.storage !== undefined ? deps.storage : getDefaultBrowserStorage();
  const isOnline = deps.isOnline ?? (() => true);
  const isCloudAvailable = deps.isCloudAvailable ?? (() => true);
  const isSandboxOrOnboarding = deps.isSandboxOrOnboarding ?? (() => false);
  const isAuthenticated = deps.isAuthenticated ?? (() => true);
  const nowMs = deps.nowMs ?? (() => Date.now());
  const formatLocalTime = deps.formatLocalTime ?? defaultFormatLocalTime;
  const scheduleTimer =
    deps.scheduleTimer ??
    ((fn: () => void, delayMs: number) => setTimeout(fn, delayMs));
  const clearTimer =
    deps.clearTimer ??
    ((handle: unknown) => {
      clearTimeout(handle as ReturnType<typeof setTimeout>);
    });

  let autoSyncEnabled =
    deps.initialEnabled !== undefined
      ? Boolean(deps.initialEnabled)
      : loadFireAutoSyncEnabled(storage);

  let status: FireAutoSyncStatus = 'local_only';
  let lastSyncedAtLocal: string | null = deps.initialLastSyncedAtLocal ?? null;
  let lastSyncedChecksum: string | null = deps.initialLastSyncedChecksum ?? null;
  let pendingConflict: FireSyncConflictInfo | null = null;
  let retryAttempts = 0;
  let lastErrorMessage: string | null = null;

  let latestState: FirePortfolioState | null = null;
  let latestChecksum: string | null = null;
  let inFlight = false;
  let dirtyWhileInFlight = false;
  let disposed = false;

  let debounceTimer: unknown = null;
  let retryTimer: unknown = null;

  function canRunNetworkSync(): boolean {
    return (
      !disposed &&
      isCloudAvailable() &&
      isAuthenticated() &&
      !isSandboxOrOnboarding()
    );
  }

  function clearDebounceTimer(): void {
    if (debounceTimer !== null) {
      clearTimer(debounceTimer);
      debounceTimer = null;
    }
  }

  function clearRetryTimer(): void {
    if (retryTimer !== null) {
      clearTimer(retryTimer);
      retryTimer = null;
    }
  }

  function clearAllTimers(): void {
    clearDebounceTimer();
    clearRetryTimer();
  }

  function buildSnapshot(): FireAutoSyncSnapshot {
    return {
      autoSyncEnabled,
      status,
      display: getFireAutoSyncDisplayMeta(status, lastSyncedAtLocal, lastErrorMessage),
      lastSyncedAtLocal,
      lastSyncedChecksum,
      pendingConflict,
      retryAttempts,
      lastErrorMessage,
      isBusy: inFlight,
    };
  }

  function emit(): void {
    deps.onStateChange?.(buildSnapshot());
  }

  function setStatus(nextStatus: FireAutoSyncStatus, errorMsg: string | null = null): void {
    status = nextStatus;
    lastErrorMessage = errorMsg;
    emit();
  }

  function scheduleBackoffRetry(): void {
    clearRetryTimer();
    if (disposed || !autoSyncEnabled || !canRunNetworkSync() || pendingConflict) {
      return;
    }
    retryAttempts += 1;
    const delayMs = computeFireAutoSyncBackoffMs(retryAttempts);
    retryTimer = scheduleTimer(() => {
      retryTimer = null;
      void runUpload('auto');
    }, delayMs);
  }

  function scheduleDebouncedUpload(): void {
    clearDebounceTimer();
    if (disposed || !autoSyncEnabled || !canRunNetworkSync() || pendingConflict) {
      return;
    }
    setStatus('pending_debounce', null);
    debounceTimer = scheduleTimer(() => {
      debounceTimer = null;
      void runUpload('auto');
    }, FIRE_AUTO_SYNC_DEBOUNCE_MS);
  }

  async function runUpload(
    origin: 'auto' | 'manual' | 'flush' | 'force_local',
  ): Promise<void> {
    if (disposed) return;

    if (!latestState) {
      if (origin === 'manual' && !canRunNetworkSync()) {
        setStatus('local_only', null);
      }
      return;
    }

    if (origin === 'auto' && !autoSyncEnabled) {
      return;
    }

    if (pendingConflict && origin !== 'force_local') {
      setStatus('conflict', pendingConflict.message);
      return;
    }

    if (!canRunNetworkSync()) {
      clearAllTimers();
      setStatus('local_only', null);
      return;
    }

    if (containsWhatIfMarker(latestState)) {
      clearAllTimers();
      setStatus(
        'local_only',
        'Rascunho de simulação detectado — envio automático mantido em pausa.',
      );
      return;
    }

    const candidateChecksum =
      latestChecksum ?? computeStablePayloadChecksum(latestState);
    latestChecksum = candidateChecksum;

    if (
      origin !== 'force_local' &&
      lastSyncedChecksum !== null &&
      candidateChecksum === lastSyncedChecksum
    ) {
      clearAllTimers();
      retryAttempts = 0;
      setStatus('idle_synced', null);
      return;
    }

    if (!isOnline()) {
      clearDebounceTimer();
      setStatus('offline_queued', null);
      return;
    }

    if (inFlight) {
      dirtyWhileInFlight = true;
      return;
    }

    clearAllTimers();
    const stateToUpload = latestState;
    const checksumToUpload = candidateChecksum;
    inFlight = true;
    dirtyWhileInFlight = false;
    setStatus('syncing', null);

    let result: FireAutoSyncUploadResult;
    try {
      result = await deps.uploadFn(stateToUpload, {
        forceOverwrite: origin === 'force_local',
        knownBaseChecksum: lastSyncedChecksum,
      });
    } catch {
      result = {
        ok: false,
        status: 'error',
        message: 'Falha temporária de conexão. Mantivemos sua cópia local segura.',
      };
    } finally {
      inFlight = false;
    }

    if (disposed) return;

    if (result.ok && result.status === 'synced') {
      lastSyncedChecksum = result.remoteChecksum ?? checksumToUpload;
      lastSyncedAtLocal = formatLocalTime(nowMs());
      pendingConflict = null;
      retryAttempts = 0;

      const hasPendingNewerChange =
        dirtyWhileInFlight ||
        (latestChecksum !== null && latestChecksum !== lastSyncedChecksum);
      dirtyWhileInFlight = false;

      if (hasPendingNewerChange && (autoSyncEnabled || origin === 'force_local')) {
        await runUpload(autoSyncEnabled ? 'auto' : 'manual');
        return;
      }

      setStatus('idle_synced', null);
      return;
    }

    dirtyWhileInFlight = false;

    if (result.status === 'conflict' && result.remoteState) {
      clearAllTimers();
      pendingConflict = {
        localChecksum: checksumToUpload,
        localUpdatedAtIso: stateToUpload.updatedAt,
        remoteChecksum:
          result.remoteChecksum ?? computeStablePayloadChecksum(result.remoteState),
        remoteUpdatedAtIso: result.remoteUpdatedAtIso ?? result.remoteState.updatedAt,
        remoteState: result.remoteState,
        message:
          result.message ??
          'Há uma versão diferente na nuvem. Escolha qual manter.',
      };
      setStatus('conflict', pendingConflict.message);
      return;
    }

    if (result.status === 'offline_queued') {
      setStatus('offline_queued', null);
      return;
    }

    if (result.status === 'local_only') {
      setStatus('local_only', null);
      return;
    }

    scheduleBackoffRetry();
    setStatus(
      'error_backoff',
      result.message ??
        'A nuvem não respondeu agora. Vamos tentar de novo automaticamente.',
    );
  }

  return {
    getSnapshot: buildSnapshot,

    isEnabled: () => autoSyncEnabled,

    setEnabled: (enabled: boolean) => {
      autoSyncEnabled = Boolean(enabled);
      saveFireAutoSyncEnabled(autoSyncEnabled, storage);

      if (!autoSyncEnabled) {
        clearAllTimers();
        if (!pendingConflict) {
          setStatus(
            lastSyncedAtLocal && canRunNetworkSync() ? 'idle_synced' : 'local_only',
            null,
          );
        } else {
          emit();
        }
        return;
      }

      if (!canRunNetworkSync()) {
        setStatus('local_only', null);
        return;
      }

      if (pendingConflict) {
        setStatus('conflict', pendingConflict.message);
        return;
      }

      if (latestState && latestChecksum !== lastSyncedChecksum) {
        if (!isOnline()) {
          setStatus('offline_queued', null);
        } else {
          scheduleDebouncedUpload();
        }
      } else {
        setStatus(lastSyncedAtLocal ? 'idle_synced' : 'local_only', null);
      }
    },

    notifyLocalChange: (state: FirePortfolioState) => {
      latestState = state;
      if (containsWhatIfMarker(state)) {
        clearAllTimers();
        setStatus('local_only', null);
        return;
      }

      const nextChecksum = computeStablePayloadChecksum(state);
      latestChecksum = nextChecksum;

      if (!autoSyncEnabled || !canRunNetworkSync()) {
        if (!pendingConflict) {
          setStatus('local_only', null);
        }
        return;
      }

      if (pendingConflict) {
        emit();
        return;
      }

      if (lastSyncedChecksum !== null && nextChecksum === lastSyncedChecksum) {
        clearAllTimers();
        retryAttempts = 0;
        setStatus('idle_synced', null);
        return;
      }

      if (!isOnline()) {
        clearDebounceTimer();
        setStatus('offline_queued', null);
        return;
      }

      if (inFlight) {
        dirtyWhileInFlight = true;
        return;
      }

      scheduleDebouncedUpload();
    },

    triggerManualSync: async (state?: FirePortfolioState) => {
      if (state) {
        latestState = state;
        latestChecksum = computeStablePayloadChecksum(state);
      }
      await runUpload('manual');
    },

    flushIfPending: async () => {
      if (
        disposed ||
        !autoSyncEnabled ||
        !canRunNetworkSync() ||
        pendingConflict ||
        !latestState
      ) {
        return;
      }
      if (lastSyncedChecksum !== null && latestChecksum === lastSyncedChecksum) {
        return;
      }
      if (!isOnline()) {
        clearDebounceTimer();
        setStatus('offline_queued', null);
        return;
      }
      if (debounceTimer !== null || status === 'offline_queued' || status === 'pending_debounce') {
        clearDebounceTimer();
        await runUpload('flush');
      }
    },

    handleOnline: () => {
      retryAttempts = 0;
      if (disposed || !autoSyncEnabled || !canRunNetworkSync() || pendingConflict) {
        return;
      }
      if (
        latestState &&
        (latestChecksum !== lastSyncedChecksum ||
          status === 'offline_queued' ||
          status === 'error_backoff')
      ) {
        clearAllTimers();
        void runUpload('flush');
      }
    },

    handleOffline: () => {
      clearAllTimers();
      if (disposed || !autoSyncEnabled || !canRunNetworkSync() || pendingConflict) {
        return;
      }
      if (latestState && latestChecksum !== lastSyncedChecksum) {
        setStatus('offline_queued', null);
      }
    },

    resolveConflict: async (choice: FireSyncConflictChoice) => {
      if (!pendingConflict) {
        return { ok: false };
      }

      if (choice === 'export_first') {
        // Mantém o conflito aberto para o usuário decidir depois de baixar a cópia
        emit();
        return { ok: true };
      }

      if (choice === 'keep_local') {
        pendingConflict = null;
        retryAttempts = 0;
        await runUpload('force_local');
        return { ok: status === 'idle_synced' };
      }

      // use_remote
      const remoteState = pendingConflict.remoteState;
      const remoteChecksum = pendingConflict.remoteChecksum;
      pendingConflict = null;
      retryAttempts = 0;
      clearAllTimers();
      latestState = remoteState;
      latestChecksum = remoteChecksum;
      lastSyncedChecksum = remoteChecksum;
      lastSyncedAtLocal = formatLocalTime(nowMs());
      setStatus('idle_synced', null);
      return { ok: true, appliedRemoteState: remoteState };
    },

    markRemoteBaselineApplied: (
      state: FirePortfolioState,
      remoteChecksum?: string,
    ) => {
      clearAllTimers();
      pendingConflict = null;
      retryAttempts = 0;
      latestState = state;
      const checksum = remoteChecksum ?? computeStablePayloadChecksum(state);
      latestChecksum = checksum;
      lastSyncedChecksum = checksum;
      lastSyncedAtLocal = formatLocalTime(nowMs());
      setStatus('idle_synced', null);
    },

    dispose: () => {
      disposed = true;
      clearAllTimers();
    },
  };
}
