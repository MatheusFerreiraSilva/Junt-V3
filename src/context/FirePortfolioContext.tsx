import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  exportFirePortfolioSnapshotCsv,
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from '../domain/fireBackupSchema';
import {
  createDefaultFirePortfolioState,
  isValidFireWeightSum,
  sumPillarTargetWeightsBps,
} from '../domain/firePortfolioDefaults';
import {
  loadFirePortfolioState,
  saveFirePortfolioState,
} from '../services/fireStoragePersistence';
import type {
  Bps,
  Cents,
  FireHorizonSettings,
  FirePortfolioState,
} from '../types/fire';

export interface FirePortfolioContextValue {
  fireState: FirePortfolioState;
  isFireEnabled: boolean;
  totalFireBalanceCents: Cents;
  totalFireCostBasisCents: Cents;
  weightSumBps: Bps;
  isWeightSumValid: boolean;
  enableFirePortfolio: () => void;
  disableFirePortfolio: () => void;
  resetFirePortfolioToPreset: () => void;
  updateFireSettings: (patch: Partial<FireHorizonSettings>) => void;
  importFirePortfolioJson: (
    rawJson: string,
  ) => { ok: true } | { ok: false; error: string };
  exportFirePortfolioJson: () => string;
  exportFirePortfolioCsv: () => string;
}

const FirePortfolioContext = createContext<FirePortfolioContextValue | null>(
  null,
);

export const FirePortfolioProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [fireState, setFireState] = useState<FirePortfolioState>(() =>
    loadFirePortfolioState(),
  );

  useEffect(() => {
    saveFirePortfolioState(fireState);
  }, [fireState]);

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
      weightSumBps,
      isWeightSumValid,
      enableFirePortfolio,
      disableFirePortfolio,
      resetFirePortfolioToPreset,
      updateFireSettings,
      importFirePortfolioJson,
      exportFirePortfolioJson,
      exportFirePortfolioCsv,
    }),
    [
      fireState,
      totalFireBalanceCents,
      totalFireCostBasisCents,
      weightSumBps,
      isWeightSumValid,
      enableFirePortfolio,
      disableFirePortfolio,
      resetFirePortfolioToPreset,
      updateFireSettings,
      importFirePortfolioJson,
      exportFirePortfolioJson,
      exportFirePortfolioCsv,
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
