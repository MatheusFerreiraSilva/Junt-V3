import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import {
  buildOfflineQueueStatusView,
  compactOfflineQueueEntries,
  evaluateSwUpdateState,
  MEDICAL_A11Y_PWA_COPY,
  type OfflineQueueLikeEntry,
} from '../../domain/medicalA11yPwaHelpers';
import { JUNTO_OFFLINE_QUEUE_KEY } from '../../services/firebaseAdapter';

function readRawOfflineQueue(): OfflineQueueLikeEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(JUNTO_OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueLikeEntry[]) : [];
  } catch {
    return [];
  }
}

export const OfflineQueueBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true,
  );
  const [queueEntries, setQueueEntries] = useState<OfflineQueueLikeEntry[]>(() =>
    readRawOfflineQueue(),
  );
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [hasActiveController, setHasActiveController] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? Boolean(navigator.serviceWorker.controller)
      : false,
  );
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncNetwork = () => {
      setIsOnline(
        typeof navigator.onLine === 'boolean' ? navigator.onLine : true,
      );
      setQueueEntries(readRawOfflineQueue());
    };
    const syncStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === JUNTO_OFFLINE_QUEUE_KEY) {
        setQueueEntries(readRawOfflineQueue());
      }
    };
    window.addEventListener('online', syncNetwork);
    window.addEventListener('offline', syncNetwork);
    window.addEventListener('storage', syncStorage);

    let active = true;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!active || !reg) return;
          setWaitingWorker(reg.waiting ?? null);
          setHasActiveController(Boolean(navigator.serviceWorker.controller));
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (
                active &&
                installing.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                setWaitingWorker(installing);
              }
            });
          });
        })
        .catch(() => undefined);
    }

    return () => {
      active = false;
      window.removeEventListener('online', syncNetwork);
      window.removeEventListener('offline', syncNetwork);
      window.removeEventListener('storage', syncStorage);
    };
  }, []);

  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const swView = evaluateSwUpdateState({
    supported: swSupported,
    isOnline,
    hasWaitingWorker: Boolean(waitingWorker),
    hasActiveController,
  });
  const statusView = buildOfflineQueueStatusView({
    isOnline,
    queueEntries,
    swState: swView,
  });

  const bannerKey = `${statusView.tone}:${statusView.pendingCount}:${statusView.canApplyUpdate ? 1 : 0}`;
  if (!statusView.shouldShowBanner || dismissedKey === bannerKey) {
    return null;
  }

  const handleCompactQueue = () => {
    try {
      const compacted = compactOfflineQueueEntries(readRawOfflineQueue());
      window.localStorage.setItem(
        JUNTO_OFFLINE_QUEUE_KEY,
        JSON.stringify(compacted.entries),
      );
      setQueueEntries(compacted.entries);
    } catch {
      // Sem bloqueio caso storage falhe
    }
  };

  const handleApplyUpdate = () => {
    if (!waitingWorker) return;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setWaitingWorker(null);
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-queue-banner"
      className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
        statusView.tone === 'update'
          ? 'border-[var(--pop-cobalt)]/40 bg-[var(--pop-cobalt)]/10'
          : 'border-[var(--pop-marigold)]/45 bg-[var(--pop-marigold)]/10'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {statusView.canApplyUpdate ? (
          <RefreshCw className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
        ) : (
          <WifiOff className="w-4 h-4 text-[var(--text-marigold)] shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            {statusView.title}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {statusView.detail}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {statusView.canCompact && (
          <button
            type="button"
            onClick={handleCompactQueue}
            className="min-h-[44px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer whitespace-nowrap"
          >
            {MEDICAL_A11Y_PWA_COPY.queueCompactAction}
          </button>
        )}
        {statusView.canApplyUpdate && (
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold hover:brightness-95 cursor-pointer whitespace-nowrap"
          >
            {MEDICAL_A11Y_PWA_COPY.updateActionLabel}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissedKey(bannerKey)}
          aria-label="Ocultar aviso temporariamente"
          className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
