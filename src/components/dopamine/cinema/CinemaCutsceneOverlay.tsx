import React, { useEffect, useRef, useState } from 'react';
import { Award, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import {
  buildCutsceneTimelineState,
  type CutsceneStagePayload,
} from '../../../domain/cinemaVaultHelpers';
import { playMaj9CinemaChord } from '../../../services/softFoleyAudio';
import { JuntoMascot } from '../../shared/JuntoMascot';
import { AnimatedNumberRoll } from '../AnimatedNumberRoll';

export interface CinemaCutsceneOverlayProps {
  payload: CutsceneStagePayload | null;
  isReducedMotion: boolean;
  soundEnabled: boolean;
  onToggleSound?: () => void;
  onClose: () => void;
}

const CUTSCENE_TOTAL_MS = 5600;

/**
 * Overlay cinematográfico Tier 3 em full-screen letterbox.
 * Suporta Press & Hold para pausar, Space para Pausar/Retomar, Esc para Fechar
 * e respeita estritamente `prefers-reduced-motion`.
 */
export const CinemaCutsceneOverlay: React.FC<CinemaCutsceneOverlayProps> = ({
  payload,
  isReducedMotion,
  soundEnabled,
  onToggleSound,
  onClose,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isButtonPaused, setIsButtonPaused] = useState(false);
  const [isHoldPaused, setIsHoldPaused] = useState(false);
  const playedAudioRef = useRef<string | null>(null);

  const isPaused = isButtonPaused || isHoldPaused;

  useEffect(() => {
    if (!payload) {
      setElapsedMs(0);
      setIsButtonPaused(false);
      setIsHoldPaused(false);
      playedAudioRef.current = null;
      return;
    }

    setElapsedMs(0);
    setIsButtonPaused(false);
    setIsHoldPaused(false);

    const token = `${payload.milestoneId}_${payload.isPreview ? 'preview' : 'real'}`;
    if (playedAudioRef.current !== token) {
      playedAudioRef.current = token;
      playMaj9CinemaChord(payload.chordPreset, {
        enabled: soundEnabled,
        previewBypass: payload.isPreview && soundEnabled,
        durationSec: 2.6,
      });
    }
  }, [payload, soundEnabled]);

  useEffect(() => {
    if (!payload || isPaused) return;
    if (elapsedMs >= CUTSCENE_TOTAL_MS) return;

    const timer = window.setInterval(() => {
      setElapsedMs((prev) => Math.min(CUTSCENE_TOTAL_MS, prev + 80));
    }, 80);

    return () => window.clearInterval(timer);
  }, [elapsedMs, isPaused, payload]);

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setIsButtonPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose, payload]);

  if (!payload) return null;

  const timeline = buildCutsceneTimelineState(
    elapsedMs,
    CUTSCENE_TOTAL_MS,
    isPaused,
    isReducedMotion,
  );

  const progressPct = Math.round(timeline.progressRatio * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cinema-cutscene-title"
      data-testid="cinema-cutscene-overlay"
      onPointerDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button')) return;
        setIsHoldPaused(true);
      }}
      onPointerUp={() => setIsHoldPaused(false)}
      onPointerCancel={() => setIsHoldPaused(false)}
      onPointerLeave={() => setIsHoldPaused(false)}
      className="fixed inset-0 z-[95] bg-[#07080B] text-[#F8FAFC] flex flex-col justify-between select-none overflow-hidden"
    >
      {/* Halo radial calmo no tom do marco */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 44%, ${payload.accentHex}24 0%, rgba(15, 17, 23, 0.92) 56%, #07080B 100%)`,
        }}
      />

      {/* Barra Letterbox Superior (transform: scaleY apenas) */}
      <div
        aria-hidden="true"
        className="relative z-10 h-10 sm:h-14 bg-black origin-top transition-transform duration-300"
        style={{
          transform: 'scaleY(1)',
        }}
      />

      {/* Palco Central */}
      <div
        className={`relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4 text-center max-w-xl mx-auto space-y-5 ${
          isReducedMotion ? '' : 'junto-focus-pull-enter'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold"
            style={{
              borderColor: `${payload.accentHex}66`,
              backgroundColor: `${payload.accentHex}1A`,
              color: payload.accentHex,
            }}
          >
            <Award className="w-3.5 h-3.5" />
            <span>{payload.badge}</span>
          </span>

          {payload.isPreview && (
            <span
              data-testid="cinema-preview-notice"
              className="inline-flex items-center px-3 py-1 rounded-full border border-white/20 bg-white/10 text-[11px] font-bold text-slate-200"
            >
              Prévia — não desbloqueia conquista real
            </span>
          )}
        </div>

        <div className="flex justify-center">
          <JuntoMascot
            mood={payload.mascotMood}
            size="lg"
            animate={!isReducedMotion && !isPaused}
          />
        </div>

        <div className="space-y-2.5">
          <h2
            id="cinema-cutscene-title"
            className={`font-editorial text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight ${
              isReducedMotion ? '' : 'junto-mask-reveal'
            }`}
          >
            {payload.title}
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md mx-auto">
            {payload.subtitle}
          </p>
        </div>

        {typeof payload.highlightValueCents === 'number' && (
          <div className="rounded-2xl border border-white/15 bg-white/[0.05] px-5 py-3 space-y-0.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {payload.highlightLabel}
            </span>
            <AnimatedNumberRoll
              valueCents={payload.highlightValueCents}
              className="font-editorial text-2xl sm:text-3xl font-bold text-white tabular-nums"
            />
          </div>
        )}

        {/* Aviso Press & Hold / Pausa */}
        <p
          data-testid="cinema-pause-hint"
          className="text-xs font-semibold text-slate-400"
        >
          {isHoldPaused
            ? 'Pausado · solte para continuar'
            : isButtonPaused
              ? 'Pausado · toque em Retomar ou Espaço'
              : 'Segure a tela para pausar · Barra de espaço pausa'}
        </p>

        {/* Controles acessíveis */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setIsButtonPaused((p) => !p)}
            data-testid="cinema-toggle-pause-btn"
            className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Retomar</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </>
            )}
          </button>

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              data-testid="cinema-sound-toggle-btn"
              className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#D2F865]" />
                  <span>Som ligado</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-slate-300" />
                  <span>Som desligado</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            data-testid="cinema-close-overlay-btn"
            className="min-h-[44px] px-5 rounded-full bg-[#D2F865] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Fechar (Esc)</span>
          </button>
        </div>
      </div>

      {/* Barra Letterbox Inferior com progresso discreto */}
      <div
        className="relative z-10 h-10 sm:h-14 bg-black origin-bottom transition-transform duration-300 flex items-center px-6"
        style={{
          transform: 'scaleY(1)',
        }}
      >
        <div className="w-full max-w-xl mx-auto h-1 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-100"
            style={{
              width: `${progressPct}%`,
              backgroundColor: payload.accentHex,
            }}
          />
        </div>
      </div>
    </div>
  );
};
