/**
 * Serviço puro de áudio procedural Soft Foley via Web Audio API (V2-21).
 * Zero arquivos .mp3, zero dependências externas e criação preguiçosa do AudioContext
 * apenas após gesto explícito do usuário.
 */

import type { DopamineSoundKey } from '../types/dopamine';

export type FoleyRecipeId = 'tick' | 'settle' | 'seal' | 'chord_maj9';

export interface FoleyRecipeNote {
  freqHz: number;
  endFreqHz?: number;
  delayMs: number;
  durationMs: number;
  gain: number;
  wave: 'sine' | 'triangle';
}

export interface FoleyAudioRecipe {
  id: FoleyRecipeId;
  label: string;
  durationMs: number;
  maxGain: number;
  filterCutoffHz: number;
  notes: FoleyRecipeNote[];
}

export const AUDIO_RECIPES: Record<FoleyRecipeId, FoleyAudioRecipe> = {
  tick: {
    id: 'tick',
    label: 'Tick amadeirado',
    durationMs: 18,
    maxGain: 0.06,
    filterCutoffHz: 1800,
    notes: [
      {
        freqHz: 520,
        endFreqHz: 210,
        delayMs: 0,
        durationMs: 16,
        gain: 0.06,
        wave: 'triangle',
      },
    ],
  },
  settle: {
    id: 'settle',
    label: 'Quinta justa abafada',
    durationMs: 180,
    maxGain: 0.055,
    filterCutoffHz: 1450,
    notes: [
      { freqHz: 293.66, delayMs: 0, durationMs: 120, gain: 0.045, wave: 'sine' }, // D4
      { freqHz: 440.0, delayMs: 55, durationMs: 125, gain: 0.055, wave: 'sine' }, // A4
    ],
  },
  seal: {
    id: 'seal',
    label: 'Toque de cerâmica quente',
    durationMs: 260,
    maxGain: 0.05,
    filterCutoffHz: 1900,
    notes: [
      { freqHz: 392.0, delayMs: 0, durationMs: 220, gain: 0.045, wave: 'sine' }, // G4
      { freqHz: 493.88, delayMs: 40, durationMs: 210, gain: 0.036, wave: 'sine' }, // B4
      { freqHz: 587.33, delayMs: 80, durationMs: 180, gain: 0.032, wave: 'triangle' }, // D5
    ],
  },
  chord_maj9: {
    id: 'chord_maj9',
    label: 'Felt piano maj9 (cinema)',
    durationMs: 1400,
    maxGain: 0.045,
    filterCutoffHz: 980,
    notes: [
      { freqHz: 261.63, delayMs: 0, durationMs: 1350, gain: 0.032, wave: 'sine' }, // C4
      { freqHz: 329.63, delayMs: 35, durationMs: 1300, gain: 0.026, wave: 'sine' }, // E4
      { freqHz: 392.0, delayMs: 70, durationMs: 1260, gain: 0.024, wave: 'sine' }, // G4
      { freqHz: 493.88, delayMs: 105, durationMs: 1220, gain: 0.022, wave: 'sine' }, // B4
      { freqHz: 587.33, delayMs: 145, durationMs: 1180, gain: 0.02, wave: 'triangle' }, // D5
    ],
  },
};

export function mapSoundKeyToRecipeId(
  key: DopamineSoundKey | FoleyRecipeId,
): FoleyRecipeId | null {
  switch (key) {
    case 'none':
      return null;
    case 'tick':
    case 'soft_tap':
      return 'tick';
    case 'settle':
    case 'coin_settle':
    case 'shutter_warm':
      return 'settle';
    case 'seal':
    case 'chime_milestone':
      return 'seal';
    case 'chord_maj9':
    case 'cinema_chord':
      return 'chord_maj9';
    default:
      return null;
  }
}

let sharedAudioCtx: AudioContext | null = null;
let lastTickPlayedAtMs = 0;

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Inicializa/desbloqueia o AudioContext apenas a partir de um gesto explícito do usuário.
 */
export function unlockAudioContextFromGesture(): AudioContext | null {
  try {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => undefined);
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Toca uma receita procedural Soft Foley respeitando o opt-in `soundEnabled`.
 * Retorna `false` silenciosamente se áudio estiver desativado, em Node ou bloqueado.
 */
export function playDopamineSound(
  key: DopamineSoundKey | FoleyRecipeId,
  options: { soundEnabled: boolean; previewBypass?: boolean },
): boolean {
  const recipeId = mapSoundKeyToRecipeId(key);
  if (!recipeId) return false;
  if (!options.soundEnabled && !options.previewBypass) return false;

  const nowMs = Date.now();
  if (recipeId === 'tick' && nowMs - lastTickPlayedAtMs < 80) {
    return false;
  }

  const ctx = unlockAudioContextFromGesture();
  if (!ctx) return false;

  try {
    const recipe = AUDIO_RECIPES[recipeId];
    const startTime = ctx.currentTime + 0.005;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(recipe.filterCutoffHz, startTime);
    filter.Q.setValueAtTime(0.7, startTime);
    filter.connect(ctx.destination);

    for (const note of recipe.notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const noteStart = startTime + note.delayMs / 1000;
      const noteDurSec = Math.max(0.012, note.durationMs / 1000);
      const attackSec = Math.min(0.018, noteDurSec * 0.25);

      osc.type = note.wave;
      osc.frequency.setValueAtTime(note.freqHz, noteStart);
      if (note.endFreqHz && note.endFreqHz > 0) {
        osc.frequency.exponentialRampToValueAtTime(
          note.endFreqHz,
          noteStart + noteDurSec,
        );
      }

      gainNode.gain.setValueAtTime(0.0001, noteStart);
      gainNode.gain.linearRampToValueAtTime(note.gain, noteStart + attackSec);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, noteStart + noteDurSec);

      osc.connect(gainNode);
      gainNode.connect(filter);

      osc.start(noteStart);
      osc.stop(noteStart + noteDurSec + 0.02);
    }

    if (recipeId === 'tick') {
      lastTickPlayedAtMs = nowMs;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Pulso háptico opcional protegido contra ambientes sem suporte a Vibration API.
 */
export function triggerHaptic(pattern: number[], enabled: boolean): boolean {
  if (!enabled || !Array.isArray(pattern) || pattern.length === 0) {
    return false;
  }
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      return navigator.vibrate(pattern);
    }
  } catch {
    return false;
  }
  return false;
}
