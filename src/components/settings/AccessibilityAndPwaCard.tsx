import React, { useEffect, useMemo, useState } from 'react';
import { Accessibility, RefreshCw, Stethoscope, Wifi, WifiOff } from 'lucide-react';
import type {
  CareerCost,
  Household,
  MedicalShift,
  MonthKey,
} from '../../types/finance';
import {
  applyA11yDocumentAttributes,
  buildMedicalReadinessSummary,
  buildOfflineQueueStatusView,
  compactOfflineQueueEntries,
  evaluateSwUpdateState,
  getA11yPrefSummaryLabel,
  MEDICAL_A11Y_PWA_COPY,
  readA11yPreferences,
  saveA11yPreferences,
  type A11yFontScale,
  type A11yMotionOverride,
  type A11yPreferences,
  type OfflineQueueLikeEntry,
} from '../../domain/medicalA11yPwaHelpers';
import { JUNTO_OFFLINE_QUEUE_KEY } from '../../services/firebaseAdapter';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';

export interface AccessibilityAndPwaCardProps {
  household: Household;
  medicalShifts: readonly MedicalShift[];
  careerCosts: readonly CareerCost[];
  targetMonth: MonthKey;
  todayLocal: string;
  onOpenMedical?: () => void;
}

const FONT_SCALE_OPTIONS: ReadonlyArray<{ id: A11yFontScale; label: string }> = [
  { id: 'normal', label: 'Padrão' },
  { id: 'comfortable', label: 'Confortável' },
  { id: 'large', label: 'Grande' },
];

const MOTION_OPTIONS: ReadonlyArray<{ id: A11yMotionOverride; label: string }> = [
  { id: 'system', label: 'Sistema' },
  { id: 'reduce', label: 'Reduzido' },
  { id: 'full', label: 'Completo' },
];

function readOfflineQueue(): OfflineQueueLikeEntry[] {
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

export const AccessibilityAndPwaCard: React.FC<AccessibilityAndPwaCardProps> = ({
  household,
  medicalShifts,
  careerCosts,
  targetMonth,
  todayLocal,
  onOpenMedical,
}) => {
  const [prefs, setPrefs] = useState<A11yPreferences>(() => readA11yPreferences());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true,
  );
  const [queueEntries, setQueueEntries] = useState<OfflineQueueLikeEntry[]>(() =>
    readOfflineQueue(),
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [hasActiveController, setHasActiveController] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? Boolean(navigator.serviceWorker.controller)
      : false,
  );

  useEffect(() => {
    applyA11yDocumentAttributes(prefs);
    saveA11yPreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = () => {
      setIsOnline(typeof navigator.onLine === 'boolean' ? navigator.onLine : true);
      setQueueEntries(readOfflineQueue());
      if ('serviceWorker' in navigator) {
        setHasActiveController(Boolean(navigator.serviceWorker.controller));
      }
    };
    window.addEventListener('online', handleSync);
    window.addEventListener('offline', handleSync);
    return () => {
      window.removeEventListener('online', handleSync);
      window.removeEventListener('offline', handleSync);
    };
  }, []);

  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const swView = useMemo(
    () =>
      evaluateSwUpdateState({
        supported: swSupported,
        isOnline,
        hasWaitingWorker: false,
        hasActiveController,
      }),
    [hasActiveController, isOnline, swSupported],
  );
  const queueView = useMemo(
    () => buildOfflineQueueStatusView({ isOnline, queueEntries, swState: swView }),
    [isOnline, queueEntries, swView],
  );

  const medicalSummary = useMemo(
    () =>
      buildMedicalReadinessSummary({
        household,
        shifts: medicalShifts,
        careerCosts,
        targetMonth,
        todayLocal,
      }),
    [careerCosts, household, medicalShifts, targetMonth, todayLocal],
  );

  const handleCompact = () => {
    try {
      const compacted = compactOfflineQueueEntries(readOfflineQueue());
      window.localStorage.setItem(
        JUNTO_OFFLINE_QUEUE_KEY,
        JSON.stringify(compacted.entries),
      );
      setQueueEntries(compacted.entries);
      setFeedback(
        compacted.compactedCount > 0
          ? `${compacted.compactedCount} cópia(s) antiga(s) removida(s) da fila.`
          : 'Fila já está organizada.',
      );
    } catch {
      setFeedback('Não foi possível organizar a fila neste navegador.');
    }
  };

  return (
    <div className="space-y-4">
      <BentoCard
        title={MEDICAL_A11Y_PWA_COPY.a11ySectionTitle}
        subtitle={MEDICAL_A11Y_PWA_COPY.a11ySectionSubtitle}
        rightAction={
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
            {getA11yPrefSummaryLabel(prefs)}
          </span>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={prefs.highContrast}
              data-testid="a11y-high-contrast-toggle"
              onClick={() =>
                setPrefs((prev) => ({ ...prev, highContrast: !prev.highContrast }))
              }
              className="bento-subcard min-h-[56px] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Accessibility className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0" />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-[var(--text-primary)]">
                    {MEDICAL_A11Y_PWA_COPY.highContrastLabel}
                  </span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {MEDICAL_A11Y_PWA_COPY.highContrastHint}
                  </span>
                </span>
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                  prefs.highContrast
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {prefs.highContrast ? 'Ligado' : 'Desligado'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={prefs.focusHighlightStrong}
              data-testid="a11y-focus-strong-toggle"
              onClick={() =>
                setPrefs((prev) => ({
                  ...prev,
                  focusHighlightStrong: !prev.focusHighlightStrong,
                }))
              }
              className="bento-subcard min-h-[56px] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="space-y-0.5 min-w-0">
                <span className="block text-xs font-bold text-[var(--text-primary)]">
                  {MEDICAL_A11Y_PWA_COPY.focusStrongLabel}
                </span>
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  {MEDICAL_A11Y_PWA_COPY.focusStrongHint}
                </span>
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                  prefs.focusHighlightStrong
                    ? 'bg-[var(--pop-lime)] text-[#141518]'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {prefs.focusHighlightStrong ? 'Ligado' : 'Desligado'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bento-subcard p-3.5 space-y-2">
              <span className="block text-xs font-bold text-[var(--text-primary)]">
                {MEDICAL_A11Y_PWA_COPY.fontScaleLabel}
              </span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tamanho do texto">
                {FONT_SCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={prefs.fontScale === opt.id}
                    data-testid={`a11y-scale-${opt.id}`}
                    onClick={() => setPrefs((prev) => ({ ...prev, fontScale: opt.id }))}
                    className={`min-h-[40px] px-3 rounded-full border text-xs font-bold cursor-pointer ${
                      prefs.fontScale === opt.id
                        ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bento-subcard p-3.5 space-y-2">
              <span className="block text-xs font-bold text-[var(--text-primary)]">
                {MEDICAL_A11Y_PWA_COPY.motionLabel}
              </span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ritmo de movimento">
                {MOTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={prefs.motionOverride === opt.id}
                    data-testid={`a11y-motion-${opt.id}`}
                    onClick={() =>
                      setPrefs((prev) => ({ ...prev, motionOverride: opt.id }))
                    }
                    className={`min-h-[40px] px-3 rounded-full border text-xs font-bold cursor-pointer ${
                      prefs.motionOverride === opt.id
                        ? 'bg-[var(--pop-lime)] border-transparent text-[#141518]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </BentoCard>

      <BentoCard
        title={MEDICAL_A11Y_PWA_COPY.pwaSectionTitle}
        subtitle={MEDICAL_A11Y_PWA_COPY.pwaSectionSubtitle}
      >
        <div className="space-y-3">
          <div className="bento-subcard p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-[var(--text-emerald)] shrink-0" />
              ) : (
                <WifiOff className="w-4 h-4 text-[var(--text-marigold)] shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  {isOnline
                    ? MEDICAL_A11Y_PWA_COPY.onlineLabel
                    : MEDICAL_A11Y_PWA_COPY.offlineLabel}{' '}
                  · {swView.badgeLabel}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {queueView.title} — {queueView.detail}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCompact}
              data-testid="pwa-compact-queue-btn"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{MEDICAL_A11Y_PWA_COPY.queueCompactAction}</span>
            </button>
          </div>

          {feedback && (
            <p role="status" aria-live="polite" className="text-xs font-semibold text-[var(--text-emerald)]">
              {feedback}
            </p>
          )}

          {medicalSummary.enabled && (
            <div
              data-testid="settings-medical-readiness-strip"
              className="rounded-2xl border border-[var(--pop-violet)]/35 bg-[var(--pop-violet)]/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Stethoscope className="w-4 h-4 text-[var(--pop-violet)] shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    {MEDICAL_A11Y_PWA_COPY.medicalBannerTitle}: {medicalSummary.headline}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Em aberto: {formatBRL(medicalSummary.openReceivablesCents)} ·{' '}
                    Cofre de impostos: {formatBRL(medicalSummary.taxReserveVaultCents)} ·{' '}
                    {medicalSummary.detail}
                  </p>
                </div>
              </div>
              {onOpenMedical && (
                <button
                  type="button"
                  onClick={onOpenMedical}
                  className="min-h-[40px] px-3.5 rounded-full bg-[var(--pop-violet)] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Abrir Plantões
                </button>
              )}
            </div>
          )}
        </div>
      </BentoCard>
    </div>
  );
};
