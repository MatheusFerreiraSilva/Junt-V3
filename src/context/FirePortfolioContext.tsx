import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  applyContributionToPortfolioState,
  planFireContribution,
  type FireContributionMode,
} from '../domain/contributionAllocationEngine';
import {
  exportFirePortfolioSnapshotCsv,
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from '../domain/fireBackupSchema';
import {
  createOwnerScopedPillars,
  validateAndBuildPillarConfigPatch,
} from '../domain/fireExecutionViewHelpers';
import {
  createDefaultFirePortfolioState,
  isValidFireWeightSum,
  sumPillarTargetWeightsBps,
} from '../domain/firePortfolioDefaults';
import {
  applyManualBalanceUpdate,
  upsertAnnualSnapshot,
  type ManualBalanceUpdateInput,
} from '../domain/firePortfolioViewHelpers';
import {
  computeFirePortfolioSummary,
  type FirePortfolioSummary,
} from '../domain/freedomFireBridge';
import {
  createFireAutoSyncController,
  getFireAutoSyncDisplayMeta,
  loadFireAutoSyncEnabled,
  type FireAutoSyncController,
  type FireAutoSyncDisplayMeta,
  type FireAutoSyncStatus,
  type FireSyncConflictChoice,
  type FireSyncConflictInfo,
} from '../domain/fireAutoSyncController';
import {
  isFireCloudSyncAvailable,
  pushFirePortfolioSnapshot,
} from '../services/fireCloudSyncAdapter';
import {
  loadFirePortfolioState,
  saveFirePortfolioState,
} from '../services/fireStoragePersistence';
import type {
  Bps,
  Cents,
  FireAssetOwnerScope,
  FireContributionRecord,
  FireHorizonSettings,
  FirePortfolioState,
} from '../types/fire';

export interface RecordStandardContributionInput {
  totalAmountCents: Cents;
  occurredAtIso: string;
  ownerScope?: FireAssetOwnerScope;
  unitPricesByPillarId?: Readonly<Record<string, Cents | undefined>>;
  note?: string;
}

export interface RecordAdvancedContributionInput
  extends RecordStandardContributionInput {
  mode: FireContributionMode;
  maxOrders?: number;
}

export interface UpdatePillarTargetsAndCadenceInput {
  targetsById: Readonly<Record<string, Bps>>;
  driftBandBps: Bps;
  checkInCadenceMonths: number;
}

export interface FirePortfolioSyncEnv {
  householdId: string;
  uid: string | null;
  isSandboxOrOnboarding: boolean;
  isCloudConfigured?: boolean;
}

export interface FirePortfolioContextValue {
  fireState: FirePortfolioState;
  isFireEnabled: boolean;
  totalFireBalanceCents: Cents;
  totalFireCostBasisCents: Cents;
  portfolioSummary: FirePortfolioSummary;
  weightSumBps: Bps;
  isWeightSumValid: boolean;
  ownerFilter: FireAssetOwnerScope;
  setOwnerFilter: (scope: FireAssetOwnerScope) => void;
  enableFirePortfolio: () => void;
  disableFirePortfolio: () => void;
  resetFirePortfolioToPreset: () => void;
  updateFireSettings: (patch: Partial<FireHorizonSettings>) => void;
  saveHorizonGoals: (patch: Partial<FireHorizonSettings>) => void;
  setSwrBps: (swrBps: 400 | 350) => void;
  setModeView: (modeView: 'real' | 'nominal') => void;
  setShowCockpitFreedomPill: (show: boolean) => void;
  recordStandardContribution: (
    input: RecordStandardContributionInput,
  ) => { ok: true; record: FireContributionRecord } | { ok: false; error: string };
  recordAdvancedContribution: (
    input: RecordAdvancedContributionInput,
  ) => { ok: true; record: FireContributionRecord } | { ok: false; error: string };
  updatePillarTargetsAndCadence: (
    input: UpdatePillarTargetsAndCadenceInput,
  ) => { ok: true } | { ok: false; error: string };
  updatePillarBalancesBatch: (
    input: ManualBalanceUpdateInput,
  ) => { ok: true } | { ok: false; error: string };
  captureAnnualSnapshotNow: (
    year?: number,
  ) => { ok: true; year: number } | { ok: false; error: string };
  importFirePortfolioJson: (
    rawJson: string,
  ) => { ok: true } | { ok: false; error: string };
  exportFirePortfolioJson: () => string;
  exportFirePortfolioCsv: () => string;
  // Sincronização automática suave (Etapa V3-03)
  autoSyncEnabled: boolean;
  setAutoSyncEnabled: (enabled: boolean) => void;
  autoSyncStatus: FireAutoSyncStatus;
  autoSyncDisplay: FireAutoSyncDisplayMeta;
  lastFireSyncedAtLocal: string | null;
  fireSyncConflict: FireSyncConflictInfo | null;
  fireSyncBusy: boolean;
  isFireCloudConfigured: boolean;
  triggerManualFireSync: () => Promise<void>;
  resolveFireSyncConflict: (
    choice: FireSyncConflictChoice,
  ) => Promise<{ ok: boolean }>;
}

const FirePortfolioContext = createContext<FirePortfolioContextValue | null>(
  null,
);

function generateContributionId(occurredAtIso: string): string {
  const datePart = occurredAtIso.slice(0, 10).replace(/-/g, '') || '20261220';
  const rand = Math.random().toString(36).slice(2, 8);
  return `fire_contrib_${datePart}_${Date.now().toString(36)}_${rand}`;
}

export const FirePortfolioProvider: React.FC<{
  children: React.ReactNode;
  syncEnv?: FirePortfolioSyncEnv;
}> = ({ children, syncEnv }) => {
  const [fireState, setFireState] = useState<FirePortfolioState>(() =>
    loadFirePortfolioState(),
  );
  const [ownerFilter, setOwnerFilter] = useState<FireAssetOwnerScope>('joint');

  const syncEnvRef = useRef<FirePortfolioSyncEnv>({
    householdId: syncEnv?.householdId ?? 'local',
    uid: syncEnv?.uid ?? null,
    isSandboxOrOnboarding: syncEnv?.isSandboxOrOnboarding ?? true,
    isCloudConfigured: syncEnv?.isCloudConfigured,
  });
  syncEnvRef.current = {
    householdId: syncEnv?.householdId ?? 'local',
    uid: syncEnv?.uid ?? null,
    isSandboxOrOnboarding: syncEnv?.isSandboxOrOnboarding ?? true,
    isCloudConfigured: syncEnv?.isCloudConfigured,
  };

  const skipNextAutoNotifyRef = useRef(false);
  const controllerRef = useRef<FireAutoSyncController | null>(null);

  const [autoSyncEnabled, setAutoSyncEnabledState] = useState<boolean>(() =>
    loadFireAutoSyncEnabled(),
  );
  const [autoSyncStatus, setAutoSyncStatus] = useState<FireAutoSyncStatus>('local_only');
  const [autoSyncDisplay, setAutoSyncDisplay] = useState<FireAutoSyncDisplayMeta>(() =>
    getFireAutoSyncDisplayMeta('local_only', null, null),
  );
  const [lastFireSyncedAtLocal, setLastFireSyncedAtLocal] = useState<string | null>(null);
  const [fireSyncConflict, setFireSyncConflict] = useState<FireSyncConflictInfo | null>(null);
  const [fireSyncBusy, setFireSyncBusy] = useState(false);

  const isFireCloudConfigured = useMemo(
    () => Boolean(syncEnv?.isCloudConfigured ?? isFireCloudSyncAvailable()),
    [syncEnv?.isCloudConfigured],
  );

  // Cria o controlador puro 1 única vez e faz cleanup dos listeners
  useEffect(() => {
    const controller = createFireAutoSyncController({
      isOnline: () => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true),
      isCloudAvailable: () =>
        Boolean(syncEnvRef.current.isCloudConfigured ?? isFireCloudSyncAvailable()),
      isAuthenticated: () => Boolean(syncEnvRef.current.uid),
      isSandboxOrOnboarding: () => Boolean(syncEnvRef.current.isSandboxOrOnboarding),
      uploadFn: async (candidateState, options) => {
        const env = syncEnvRef.current;
        if (!env.uid || env.isSandboxOrOnboarding) {
          return { ok: false, status: 'local_only' };
        }
        const res = await pushFirePortfolioSnapshot(
          env.householdId,
          env.uid,
          candidateState,
          { forceOverwrite: options?.forceOverwrite },
        );
        if (res.ok && res.status === 'synced') {
          return { ok: true, status: 'synced', message: res.message };
        }
        if (res.status === 'conflict' && res.remoteState) {
          return {
            ok: false,
            status: 'conflict',
            message: res.message,
            remoteState: res.remoteState,
            remoteUpdatedAtIso: res.remoteUpdatedAtIso,
            remoteChecksum: res.remoteChecksum,
          };
        }
        if (res.status === 'offline_pending') {
          return { ok: false, status: 'offline_queued', message: res.message };
        }
        if (res.status === 'local_only') {
          return { ok: false, status: 'local_only', message: res.message };
        }
        return { ok: false, status: 'error', message: res.message };
      },
      onStateChange: (snap) => {
        setAutoSyncEnabledState(snap.autoSyncEnabled);
        setAutoSyncStatus(snap.status);
        setAutoSyncDisplay(snap.display);
        setLastFireSyncedAtLocal(snap.lastSyncedAtLocal);
        setFireSyncConflict(snap.pendingConflict);
        setFireSyncBusy(snap.isBusy);
      },
    });
    controllerRef.current = controller;

    const handleOnline = () => controller.handleOnline();
    const handleOffline = () => controller.handleOffline();
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        void controller.flushIfPending();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Persistência primária local-first + notificação suave ao controlador
  useEffect(() => {
    saveFirePortfolioState(fireState);
    if (skipNextAutoNotifyRef.current) {
      skipNextAutoNotifyRef.current = false;
      return;
    }
    controllerRef.current?.notifyLocalChange(fireState);
  }, [fireState]);

  const setAutoSyncEnabled = useCallback((enabled: boolean) => {
    controllerRef.current?.setEnabled(enabled);
  }, []);

  const triggerManualFireSync = useCallback(async () => {
    if (!controllerRef.current) return;
    await controllerRef.current.triggerManualSync(fireState);
  }, [fireState]);

  const resolveFireSyncConflict = useCallback(
    async (choice: FireSyncConflictChoice): Promise<{ ok: boolean }> => {
      if (!controllerRef.current) return { ok: false };
      const res = await controllerRef.current.resolveConflict(choice);
      if (res.ok && choice === 'use_remote' && res.appliedRemoteState) {
        const revalidated = validateAndParseFirePortfolioJson(
          exportFirePortfolioToJson(res.appliedRemoteState),
        );
        if (revalidated.ok) {
          skipNextAutoNotifyRef.current = true;
          setFireState(revalidated.state);
          controllerRef.current.markRemoteBaselineApplied(revalidated.state);
        }
      }
      return { ok: res.ok };
    },
    [],
  );

  const enableFirePortfolio = useCallback(() => {
    setFireState((prev) => ({
      ...prev,
      isEnabled: true,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const disableFirePortfolio = useCallback(() => {
    setFireState((prev) => ({
      ...prev,
      isEnabled: false,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const resetFirePortfolioToPreset = useCallback(() => {
    const fresh = createDefaultFirePortfolioState();
    setFireState(fresh);
    setOwnerFilter('joint');
  }, []);

  const updateFireSettings = useCallback(
    (patch: Partial<FireHorizonSettings>) => {
      setFireState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
        },
        updatedAt: new Date().toISOString(),
      }));
    },
    [],
  );

  const saveHorizonGoals = useCallback(
    (patch: Partial<FireHorizonSettings>) => {
      updateFireSettings(patch);
    },
    [updateFireSettings],
  );

  const setSwrBps = useCallback(
    (swrBps: 400 | 350) => {
      updateFireSettings({ swrBps });
    },
    [updateFireSettings],
  );

  const setModeView = useCallback(
    (modeView: 'real' | 'nominal') => {
      updateFireSettings({ modeView });
    },
    [updateFireSettings],
  );

  const setShowCockpitFreedomPill = useCallback(
    (show: boolean) => {
      updateFireSettings({ showCockpitFreedomPill: show });
    },
    [updateFireSettings],
  );

  const recordAdvancedContribution = useCallback(
    (
      input: RecordAdvancedContributionInput,
    ): { ok: true; record: FireContributionRecord } | { ok: false; error: string } => {
      if (!Number.isInteger(input.totalAmountCents) || input.totalAmountCents <= 0) {
        return { ok: false, error: 'Informe um valor maior que R$ 0,00.' };
      }
      const occurredAtIso = input.occurredAtIso.trim() || new Date().toISOString();
      const scope = input.ownerScope ?? 'joint';
      try {
        const scopedPillars = createOwnerScopedPillars(fireState.pillars, scope);
        const plan = planFireContribution({
          pillars: scopedPillars,
          totalAmountCents: input.totalAmountCents,
          mode: input.mode,
          toleranceBps: fireState.settings.rebalanceBandBps,
          unitPricesByPillarId: input.unitPricesByPillarId,
          maxOrders: input.maxOrders ?? 2,
          ownerScope: scope,
        });
        if (!plan.invariantOk) {
          return { ok: false, error: 'Falha na conferência do rateio do aporte.' };
        }
        const id = generateContributionId(occurredAtIso);
        const result = applyContributionToPortfolioState(fireState, plan, {
          id,
          occurredAtIso,
          ownerScope: scope,
          note: input.note,
        });
        setFireState(result.state);
        return { ok: true, record: result.record };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível registrar o aporte.',
        };
      }
    },
    [fireState],
  );

  const recordStandardContribution = useCallback(
    (
      input: RecordStandardContributionInput,
    ): { ok: true; record: FireContributionRecord } | { ok: false; error: string } =>
      recordAdvancedContribution({ ...input, mode: 'standard_hamilton' }),
    [recordAdvancedContribution],
  );

  const updatePillarTargetsAndCadence = useCallback(
    (input: UpdatePillarTargetsAndCadenceInput): { ok: true } | { ok: false; error: string } => {
      const validation = validateAndBuildPillarConfigPatch(
        fireState.pillars,
        input.targetsById,
        input.driftBandBps,
        input.checkInCadenceMonths,
        fireState.settings,
      );
      if (!validation.ok) return validation;
      const nowIso = new Date().toISOString();
      setFireState((prev) => ({
        ...prev,
        pillars: validation.nextPillars.map((p) => ({ ...p, updatedAt: nowIso })),
        settings: { ...prev.settings, ...validation.settingsPatch },
        updatedAt: nowIso,
      }));
      return { ok: true };
    },
    [fireState.pillars, fireState.settings],
  );

  const updatePillarBalancesBatch = useCallback(
    (input: ManualBalanceUpdateInput): { ok: true } | { ok: false; error: string } => {
      try {
        setFireState((prev) => applyManualBalanceUpdate(prev, input));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível atualizar os saldos.',
        };
      }
    },
    [],
  );

  const captureAnnualSnapshotNow = useCallback(
    (year?: number): { ok: true; year: number } | { ok: false; error: string } => {
      const nowIso = new Date().toISOString();
      const targetYear = year ?? Number(nowIso.slice(0, 4));
      try {
        setFireState((prev) => ({
          ...prev,
          annualSnapshots: upsertAnnualSnapshot(
            prev.annualSnapshots,
            prev.pillars,
            prev.settings.inflationBps,
            targetYear,
            nowIso,
          ),
          updatedAt: nowIso,
        }));
        return { ok: true, year: targetYear };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível salvar a foto anual.',
        };
      }
    },
    [],
  );

  const importFirePortfolioJson = useCallback(
    (rawJson: string): { ok: true } | { ok: false; error: string } => {
      const parsed = validateAndParseFirePortfolioJson(rawJson);
      if (!parsed.ok) {
        return { ok: false, error: parsed.error };
      }
      setFireState({
        ...parsed.state,
        updatedAt: new Date().toISOString(),
      });
      return { ok: true };
    },
    [],
  );

  const exportFirePortfolioJson = useCallback(
    () => exportFirePortfolioToJson(fireState),
    [fireState],
  );

  const exportFirePortfolioCsv = useCallback(
    () => exportFirePortfolioSnapshotCsv(fireState),
    [fireState],
  );

  const totalFireBalanceCents = useMemo(
    () =>
      fireState.pillars.reduce(
        (acc, p) => (p.isActive ? acc + p.currentBalanceCents : acc),
        0,
      ),
    [fireState.pillars],
  );

  const totalFireCostBasisCents = useMemo(
    () =>
      fireState.pillars.reduce(
        (acc, p) => (p.isActive ? acc + p.costBasisCents : acc),
        0,
      ),
    [fireState.pillars],
  );

  const portfolioSummary = useMemo(
    () => computeFirePortfolioSummary(fireState),
    [fireState],
  );

  const weightSumBps = useMemo(
    () => sumPillarTargetWeightsBps(fireState.pillars),
    [fireState.pillars],
  );

  const isWeightSumValid = useMemo(
    () => isValidFireWeightSum(fireState.pillars),
    [fireState.pillars],
  );

  const value = useMemo<FirePortfolioContextValue>(
    () => ({
      fireState,
      isFireEnabled: fireState.isEnabled,
      totalFireBalanceCents,
      totalFireCostBasisCents,
      portfolioSummary,
      weightSumBps,
      isWeightSumValid,
      ownerFilter,
      setOwnerFilter,
      enableFirePortfolio,
      disableFirePortfolio,
      resetFirePortfolioToPreset,
      updateFireSettings,
      saveHorizonGoals,
      setSwrBps,
      setModeView,
      setShowCockpitFreedomPill,
      recordStandardContribution,
      recordAdvancedContribution,
      updatePillarTargetsAndCadence,
      updatePillarBalancesBatch,
      captureAnnualSnapshotNow,
      importFirePortfolioJson,
      exportFirePortfolioJson,
      exportFirePortfolioCsv,
      autoSyncEnabled,
      setAutoSyncEnabled,
      autoSyncStatus,
      autoSyncDisplay,
      lastFireSyncedAtLocal,
      fireSyncConflict,
      fireSyncBusy,
      isFireCloudConfigured,
      triggerManualFireSync,
      resolveFireSyncConflict,
    }),
    [
      fireState,
      totalFireBalanceCents,
      totalFireCostBasisCents,
      portfolioSummary,
      weightSumBps,
      isWeightSumValid,
      ownerFilter,
      enableFirePortfolio,
      disableFirePortfolio,
      resetFirePortfolioToPreset,
      updateFireSettings,
      saveHorizonGoals,
      setSwrBps,
      setModeView,
      setShowCockpitFreedomPill,
      recordStandardContribution,
      recordAdvancedContribution,
      updatePillarTargetsAndCadence,
      updatePillarBalancesBatch,
      captureAnnualSnapshotNow,
      importFirePortfolioJson,
      exportFirePortfolioJson,
      exportFirePortfolioCsv,
      autoSyncEnabled,
      setAutoSyncEnabled,
      autoSyncStatus,
      autoSyncDisplay,
      lastFireSyncedAtLocal,
      fireSyncConflict,
      fireSyncBusy,
      isFireCloudConfigured,
      triggerManualFireSync,
      resolveFireSyncConflict,
    ],
  );

  return (
    <FirePortfolioContext.Provider value={value}>
      {children}
    </FirePortfolioContext.Provider>
  );
};

export function useFirePortfolio(): FirePortfolioContextValue {
  const ctx = useContext(FirePortfolioContext);
  if (!ctx) {
    throw new Error(
      'useFirePortfolio deve ser usado dentro de <FirePortfolioProvider>.',
    );
  }
  return ctx;
}
