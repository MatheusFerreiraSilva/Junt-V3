import { useCallback, useState } from 'react';
import {
  loadCinemaVault,
  markMilestoneUnlocked,
  recordMilestonePlayed,
  saveCinemaVault,
  type CinemaMilestoneId,
  type CinemaVaultState,
} from '../domain/cinemaVaultHelpers';

/**
 * Hook isolado para o Cofre de Cinema Tier 3 (`junto_cinema_vault_v1`).
 * Zero impacto em `FinanceContext.tsx`, `FirePortfolioContext.tsx` ou `firestore.rules`.
 */
export function useCinemaVault() {
  const [vault, setVault] = useState<CinemaVaultState>(() => loadCinemaVault());

  const unlockMilestone = useCallback(
    (
      milestoneId: CinemaMilestoneId,
      options?: {
        nowISO?: string;
        highlightValueCents?: number;
        markPlayed?: boolean;
      },
    ): { wasNewlyUnlocked: boolean; nextVault: CinemaVaultState } => {
      const nowISO = options?.nowISO ?? new Date().toISOString();
      let wasNewlyUnlocked = false;
      let computedNext: CinemaVaultState = vault;

      setVault((prev) => {
        const res = markMilestoneUnlocked(prev, milestoneId, nowISO, {
          highlightValueCents: options?.highlightValueCents,
          markPlayed: options?.markPlayed,
        });
        wasNewlyUnlocked = res.wasNewlyUnlocked;
        computedNext = res.nextVault;
        if (res.wasNewlyUnlocked) {
          saveCinemaVault(res.nextVault);
        }
        return res.nextVault;
      });

      return { wasNewlyUnlocked, nextVault: computedNext };
    },
    [vault],
  );

  const registerReplay = useCallback(
    (milestoneId: CinemaMilestoneId, nowISO = new Date().toISOString()) => {
      setVault((prev) => {
        const next = recordMilestonePlayed(prev, milestoneId, nowISO);
        saveCinemaVault(next);
        return next;
      });
    },
    [],
  );

  return {
    vault,
    unlockMilestone,
    registerReplay,
  };
}
