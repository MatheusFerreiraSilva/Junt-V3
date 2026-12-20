import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Award, CheckCircle2, Sparkles, X } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import {
  coalesceStageQueue,
  type DopamineStageItem,
} from '../../domain/dopamineMotionHelpers';
import {
  normalizeDopamineProfile,
  resolveAmbientMood,
} from '../../domain/dopamineDirector';
import {
  playDopamineSound,
  triggerHaptic,
  type FoleyRecipeId,
} from '../../services/softFoleyAudio';
import type {
  AmbientMoodKey,
  DopamineContextSnapshot,
  DopamineDecision,
  DopamineEventType,
  DopamineSoundKey,
  MascotMood,
} from '../../types/dopamine';
import { JuntoMascot } from '../shared/JuntoMascot';
import { LivingMeshCanvas } from './LivingMeshCanvas';

export interface DopamineStageContextValue {
  emitEvent: (
    event: DopamineEventType,
    contextOverrides?: Partial<DopamineContextSnapshot>,
  ) => DopamineDecision | null;
  previewVisualStage: (item: {
    title: string;
    subtitle: string;
    tier?: 1 | 2 | 3;
    mascotMood?: MascotMood;
    soundKey?: DopamineSoundKey | FoleyRecipeId;
    isMilestoneSeal?: boolean;
  }) => void;
  previewSound: (key: DopamineSoundKey | FoleyRecipeId) => boolean;
  currentAmbientMood: AmbientMoodKey;
  setAmbientMoodOverride: (mood: AmbientMoodKey | null) => void;
  currentMascotMood: MascotMood;
  isReducedMotion: boolean;
  activeBanner: DopamineStageItem | null;
  dismissActiveBanner: () => void;
}

const DopamineStageContext = createContext<DopamineStageContextValue | null>(
  null,
);

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const DopamineStageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { state, snapshot, scenarioKey } = useFinanceData();
  const { resolvedTheme } = useFinanceUI();
  const { recordDopamineEvent } = useFinanceActions();

  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(
    detectReducedMotion,
  );
  const [queue, setQueue] = useState<DopamineStageItem[]>([]);
  const [waveKey, setWaveKey] = useState(0);
  const [tempMascotMood, setTempMascotMood] = useState<MascotMood | null>(null);
  const [ambientMoodOverride, setAmbientMoodOverride] =
    useState<AmbientMoodKey | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setIsReducedMotion(ev.matches);
    setIsReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const dopamineProfile = useMemo(
    () => normalizeDopamineProfile(state.dopamineProfile),
    [state.dopamineProfile],
  );

  // Sincronia silenciosa do clima de fundo (sem toast, sem gravar evento ruidoso).
  const safeToSpendCents = snapshot.cockpit.safeToSpend.safeToSpendCents;
  const hasDueSoon = snapshot.cockpit.fixedBillsSummary.pendingCount > 0;
  const currentAmbientMood: AmbientMoodKey = useMemo(() => {
    if (safeToSpendCents <= 0) {
      return 'care_soft';
    }
    if (queue[0]?.tier && queue[0].tier >= 2) {
      return 'milestone_bloom';
    }
    if (ambientMoodOverride) {
      return ambientMoodOverride;
    }
    return resolveAmbientMood({
      safeToSpendCents,
      isCleanSlate: scenarioKey === 'clean_slate',
      isCareFocus: hasDueSoon || snapshot.closingEligibility.isWindowOpen,
    });
  }, [
    ambientMoodOverride,
    hasDueSoon,
    queue,
    safeToSpendCents,
    scenarioKey,
    snapshot.closingEligibility.isWindowOpen,
  ]);

  const activeBanner = queue[0] ?? null;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.sealToast = activeBanner ? '1' : '0';
    return () => {
      document.documentElement.dataset.sealToast = '0';
    };
  }, [activeBanner]);

  const dismissActiveBanner = useCallback(() => {
    setQueue((prev) => prev.slice(1));
    setTempMascotMood(null);
  }, []);

  useEffect(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!activeBanner || typeof window === 'undefined') return;
    timerRef.current = window.setTimeout(() => {
      dismissActiveBanner();
    }, activeBanner.autoDismissMs);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activeBanner, dismissActiveBanner]);

  useEffect(() => {
    if (!activeBanner) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissActiveBanner();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBanner, dismissActiveBanner]);

  const pushStageItem = useCallback((item: DopamineStageItem) => {
    setQueue((prev) => coalesceStageQueue(prev, item, 3));
    setTempMascotMood(item.mascotMood);
    if (item.tier >= 2) {
      setWaveKey((k) => k + 1);
    }
  }, []);

  const emitEvent = useCallback(
    (
      event: DopamineEventType,
      contextOverrides?: Partial<DopamineContextSnapshot>,
    ): DopamineDecision | null => {
      const decision = recordDopamineEvent(event, contextOverrides);

      if (decision.soundKey !== 'none') {
        playDopamineSound(decision.soundKey, {
          soundEnabled: dopamineProfile.soundEnabled,
        });
      }
      if (decision.hapticPattern.length > 0) {
        triggerHaptic(decision.hapticPattern, dopamineProfile.hapticsEnabled);
      }

      if (decision.tier >= 1) {
        const isMilestone = decision.tier === 3 || decision.channel === 'cinema_reserved';
        pushStageItem({
          id: `stage_${event}_${Date.now()}`,
          tier: decision.tier,
          title: decision.copyTitle,
          subtitle: isMilestone
            ? `${decision.copySubtitle} Marco salvo · Cinema na V2-32.`
            : decision.copySubtitle,
          mascotMood: decision.mascotMood,
          ambientMood: decision.ambientMood,
          milestoneKey: contextOverrides?.milestoneKey,
          autoDismissMs: isMilestone ? 4200 : decision.tier === 2 ? 3400 : 2100,
          isMilestoneSeal: isMilestone,
        });
      }

      return decision;
    },
    [
      dopamineProfile.hapticsEnabled,
      dopamineProfile.soundEnabled,
      pushStageItem,
      recordDopamineEvent,
    ],
  );

  const previewVisualStage = useCallback<
    DopamineStageContextValue['previewVisualStage']
  >(
    ({
      title,
      subtitle,
      tier = 2,
      mascotMood = 'lime_cheer',
      soundKey = 'seal',
      isMilestoneSeal = tier === 3,
    }) => {
      if (dopamineProfile.soundEnabled && soundKey !== 'none') {
        playDopamineSound(soundKey, {
          soundEnabled: true,
        });
      }
      triggerHaptic([16, 35, 22], dopamineProfile.hapticsEnabled);
      pushStageItem({
        id: `preview_${Date.now()}`,
        tier,
        title,
        subtitle: isMilestoneSeal
          ? `${subtitle} (Marco salvo · Cinema na V2-32)`
          : subtitle,
        mascotMood,
        ambientMood: 'milestone_bloom',
        autoDismissMs: isMilestoneSeal ? 4200 : 3400,
        isMilestoneSeal,
      });
    },
    [
      dopamineProfile.hapticsEnabled,
      dopamineProfile.soundEnabled,
      pushStageItem,
    ],
  );

  const previewSound = useCallback((key: DopamineSoundKey | FoleyRecipeId) => {
    return playDopamineSound(key, {
      soundEnabled: true,
      previewBypass: true,
    });
  }, []);

  const currentMascotMood: MascotMood =
    tempMascotMood ??
    (safeToSpendCents <= 0 ? 'coral_care' : 'cloud_calm');

  const value = useMemo<DopamineStageContextValue>(
    () => ({
      emitEvent,
      previewVisualStage,
      previewSound,
      currentAmbientMood,
      setAmbientMoodOverride,
      currentMascotMood,
      isReducedMotion,
      activeBanner,
      dismissActiveBanner,
    }),
    [
      activeBanner,
      currentAmbientMood,
      currentMascotMood,
      dismissActiveBanner,
      emitEvent,
      isReducedMotion,
      previewSound,
      previewVisualStage,
      setAmbientMoodOverride,
    ],
  );

  const ambientEnabled =
    dopamineProfile.ambientMotionEnabled &&
    dopamineProfile.intensity !== 'minimal';

  return (
    <DopamineStageContext.Provider value={value}>
      <LivingMeshCanvas
        ambientMood={currentAmbientMood}
        resolvedTheme={resolvedTheme}
        enabled={ambientEnabled}
        isReducedMotion={isReducedMotion}
        waveKey={waveKey}
      />

      <div className="relative z-[1] min-h-screen">{children}</div>

      {/* Camada Tier 2 — Selo Editorial (nunca cobre o dock no mobile: bottom-24!) */}
      {activeBanner && (
        <div
          role="status"
          aria-live="polite"
          data-testid="dopamine-seal-toast"
          data-tier={activeBanner.tier}
          className="fixed bottom-24 lg:bottom-6 left-4 right-4 lg:left-auto lg:right-6 z-[70] flex justify-center lg:justify-end pointer-events-none"
        >
          <button
            type="button"
            onClick={dismissActiveBanner}
            aria-label={`Fechar selo: ${activeBanner.title}`}
            className={`pointer-events-auto relative w-full max-w-sm text-left rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl flex items-center gap-3 cursor-pointer transition-transform ${
              activeBanner.isMilestoneSeal
                ? 'bg-[#141518]/94 border-[#F9C846]/55 text-[#F8FAFC]'
                : activeBanner.tier === 2
                  ? 'bg-[#141518]/92 border-[#10B981]/45 text-[#F8FAFC]'
                  : 'bg-[#141518]/88 border-white/15 text-[#F8FAFC]'
            } ${isReducedMotion ? '' : 'junto-focus-pull-enter'}`}
          >
            <span className="relative shrink-0 inline-flex items-center justify-center">
              {!isReducedMotion && activeBanner.tier >= 2 && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full border-2 junto-seal-ring ${
                    activeBanner.isMilestoneSeal
                      ? 'border-[#F9C846]/60'
                      : 'border-[#10B981]/55'
                  }`}
                />
              )}
              <span
                className={`${isReducedMotion ? '' : 'junto-seal-pop'} inline-flex items-center justify-center`}
              >
                <JuntoMascot
                  mood={activeBanner.mascotMood}
                  size="sm"
                  animate={!isReducedMotion && activeBanner.tier >= 2}
                />
              </span>
            </span>

            <span className="min-w-0 flex-1 space-y-0.5">
              {activeBanner.isMilestoneSeal && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F9C846]/18 border border-[#F9C846]/45 text-[10px] font-bold text-[#F9C846]">
                  <Award className="w-3 h-3" />
                  <span>Marco salvo · Cinema na V2-32</span>
                </span>
              )}
              <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold leading-snug text-white">
                {activeBanner.tier >= 2 ? (
                  <Sparkles className="w-3.5 h-3.5 text-[#D2F865] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                )}
                <span className="truncate">{activeBanner.title}</span>
              </span>
              <span className="block text-[11px] text-slate-300 leading-snug">
                {activeBanner.subtitle}
              </span>
            </span>

            <X className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      )}
    </DopamineStageContext.Provider>
  );
};

export function useDopamineStage(): DopamineStageContextValue {
  const ctx = useContext(DopamineStageContext);
  if (!ctx) {
    throw new Error(
      'useDopamineStage precisa ser usado dentro de <DopamineStageProvider />.',
    );
  }
  return ctx;
}
