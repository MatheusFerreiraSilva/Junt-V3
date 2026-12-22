import { useMemo } from 'react';
import { useFinanceData, useFinanceUI } from '../context/FinanceContext';
import { useFirePortfolio } from '../context/FirePortfolioContext';
import {
  buildFamilyFinancialSnapshot,
  type FamilyFinancialSnapshot,
} from '../domain/familyFinancialSnapshot';
import { getTodayLocalDate } from '../domain/backupReminderHelpers';

/**
 * Hook fino e somente leitura que combina os dados da Casa e da Carteira (FIRE)
 * sem acoplar um contexto dentro do outro.
 */
export function useFamilyFinancialSnapshot(): FamilyFinancialSnapshot {
  const { state, snapshot, isFirebaseConfigured } = useFinanceData();
  const { targetMonth } = useFinanceUI();
  const { fireState, autoSyncEnabled, autoSyncStatus } = useFirePortfolio();

  return useMemo(
    () =>
      buildFamilyFinancialSnapshot({
        state,
        coreSnapshot: snapshot,
        fireState,
        asOfDateLocal: getTodayLocalDate(),
        referenceMonthKey: targetMonth,
        syncCoverage: {
          coreCloudConfigured: isFirebaseConfigured,
          fireAutoSyncEnabled: autoSyncEnabled,
          fireSyncSynced: autoSyncStatus === 'idle_synced',
        },
      }),
    [
      autoSyncEnabled,
      autoSyncStatus,
      fireState,
      isFirebaseConfigured,
      snapshot,
      state,
      targetMonth,
    ],
  );
}
