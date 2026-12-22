import React, { useEffect, useMemo, useState } from 'react';
import { Download, HardDriveDownload, X } from 'lucide-react';
import {
  BACKUP_REMINDER_EVENT,
  detectIosOrSafari,
  evaluateBackupReminder,
  getTodayLocalDate,
  loadBackupReminderMeta,
  snoozeBackupReminderToday,
  type BackupReminderMeta,
} from '../../domain/backupReminderHelpers';

export interface BackupReminderBannerProps {
  isCloudSyncActive: boolean;
  isFireCloudSyncActive?: boolean;
  isSandboxOrOnboarding: boolean;
  isModalOrCinemaOpen: boolean;
  onDownloadBackup: () => void;
  variant?: 'settings' | 'cockpit';
  testId?: string;
}

export const BackupReminderBanner: React.FC<BackupReminderBannerProps> = ({
  isCloudSyncActive,
  isFireCloudSyncActive,
  isSandboxOrOnboarding,
  isModalOrCinemaOpen,
  onDownloadBackup,
  variant = 'settings',
  testId = 'backup-reminder-banner',
}) => {
  const [todayLocal, setTodayLocal] = useState(() => getTodayLocalDate());
  const [meta, setMeta] = useState<BackupReminderMeta>(() =>
    loadBackupReminderMeta(getTodayLocalDate()),
  );

  useEffect(() => {
    const syncMeta = () => {
      const today = getTodayLocalDate();
      setTodayLocal(today);
      setMeta(loadBackupReminderMeta(today));
    };

    window.addEventListener(BACKUP_REMINDER_EVENT, syncMeta);
    window.addEventListener('storage', syncMeta);
    return () => {
      window.removeEventListener(BACKUP_REMINDER_EVENT, syncMeta);
      window.removeEventListener('storage', syncMeta);
    };
  }, []);

  const isIosOrSafari = useMemo(() => detectIosOrSafari(), []);

  const evaluation = useMemo(
    () =>
      evaluateBackupReminder({
        todayLocal,
        lastExportDateLocal: meta.lastExportDateLocal,
        firstUseDateLocal: meta.firstUseDateLocal,
        snoozedDateLocal: meta.snoozedDateLocal,
        isCloudSyncActive,
        isFireCloudSyncActive,
        isSandboxOrOnboarding,
        isIosOrSafari,
      }),
    [
      isCloudSyncActive,
      isFireCloudSyncActive,
      isIosOrSafari,
      isSandboxOrOnboarding,
      meta.firstUseDateLocal,
      meta.lastExportDateLocal,
      meta.snoozedDateLocal,
      todayLocal,
    ],
  );

  if (isModalOrCinemaOpen || !evaluation.shouldShow) {
    return null;
  }

  if (variant === 'cockpit' && !evaluation.isIosOrSafari) {
    return null;
  }

  const handleDownload = () => {
    onDownloadBackup();
  };

  const handleSnoozeToday = () => {
    const today = getTodayLocalDate();
    setTodayLocal(today);
    setMeta(snoozeBackupReminderToday(today));
  };

  return (
    <aside
      aria-label={evaluation.title}
      data-testid={testId}
      className="bento-card px-4 py-3.5 sm:px-5 sm:py-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-[#4B6BFB]/12 text-[#2D4AE0] dark:text-[#7C95FF] flex items-center justify-center shrink-0 mt-0.5">
          <HardDriveDownload className="w-4 h-4" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              {evaluation.title}
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
              {evaluation.daysSinceReference}{' '}
              {evaluation.daysSinceReference === 1 ? 'dia' : 'dias'} sem cópia
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {evaluation.message}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleDownload}
          data-testid={`${testId}-download-btn`}
          className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Baixar backup agora</span>
        </button>

        <button
          type="button"
          onClick={handleSnoozeToday}
          data-testid={`${testId}-snooze-btn`}
          className="min-h-[44px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
        >
          <X className="w-3.5 h-3.5" />
          <span>Ocultar por hoje</span>
        </button>
      </div>
    </aside>
  );
};
