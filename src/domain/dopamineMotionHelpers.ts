/**
 * Helpers puros de movimento, hodômetro inteiro e tokens visuais do
 * Protocolo Dopamina Cinematográfico (V2-21).
 * Zero React, zero DOM, 100% determinístico e testável em Node.
 */

import type {
  AmbientMoodKey,
  DopamineTier,
  MascotMood,
} from '../types/dopamine';
import type { Cents } from '../types/finance';

export interface AmbientMoodVisualTokens {
  label: string;
  warmPaperOrbs: [string, string, string];
  obsidianOrbs: [string, string, string];
  durationSec: number;
  pausedInCalm: boolean;
}

export interface MascotMoodMetadata {
  mood: MascotMood;
  label: string;
  ariaLabel: string;
  reactionDurationMs: number;
}

export interface DopamineStageItem {
  id: string;
  tier: DopamineTier;
  title: string;
  subtitle: string;
  mascotMood: MascotMood;
  ambientMood: AmbientMoodKey;
  milestoneKey?: string;
  autoDismissMs: number;
  isMilestoneSeal?: boolean;
}

/**
 * Curva suave inspirada em obturador óptico/Apple (ease-out cúbico/exponencial).
 * Clampa `t` em `[0, 1]` e protege contra NaN/Infinity.
 */
export function easeOutExpoCubic(t: number): number {
  if (typeof t !== 'number' || !Number.isFinite(t)) return 1;
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped === 0) return 0;
  if (clamped === 1) return 1;
  const inv = 1 - clamped;
  return 1 - inv * inv * inv;
}

/**
 * Interpola valores monetários em centavos inteiros para o hodômetro `AnimatedNumberRoll`.
 * Sempre devolve inteiro finito seguro e normaliza `-0` para `0`.
 */
export function interpolateIntegerCents(
  fromCents: Cents,
  toCents: Cents,
  progress: number,
  reducedMotion: boolean,
): Cents {
  const safeFrom =
    typeof fromCents === 'number' && Number.isFinite(fromCents)
      ? Math.round(fromCents)
      : 0;
  const safeTo =
    typeof toCents === 'number' && Number.isFinite(toCents)
      ? Math.round(toCents)
      : 0;

  if (reducedMotion || typeof progress !== 'number' || !Number.isFinite(progress)) {
    return Object.is(safeTo, -0) ? 0 : safeTo;
  }
  if (progress <= 0) {
    return Object.is(safeFrom, -0) ? 0 : safeFrom;
  }
  if (progress >= 1) {
    return Object.is(safeTo, -0) ? 0 : safeTo;
  }

  const eased = easeOutExpoCubic(progress);
  const interpolated = Math.round(safeFrom + (safeTo - safeFrom) * eased);
  return Object.is(interpolated, -0) ? 0 : interpolated;
}

/**
 * Cobertura exaustiva dos 5 humores de ambiente (`AmbientMoodKey`) do `LivingMeshCanvas`.
 * Warm Paper: película quente e sutil (0.05–0.09).
 * Obsidian Studio: darkroom / sala de cinema (0.09–0.14).
 */
export const AMBIENT_MOOD_TOKENS: Record<
  AmbientMoodKey,
  AmbientMoodVisualTokens
> = {
  morning_calm: {
    label: 'Manhã calma',
    warmPaperOrbs: [
      'rgba(16, 185, 129, 0.065)',
      'rgba(249, 200, 70, 0.06)',
      'rgba(75, 107, 251, 0.045)',
    ],
    obsidianOrbs: [
      'rgba(16, 185, 129, 0.11)',
      'rgba(249, 200, 70, 0.09)',
      'rgba(75, 107, 251, 0.1)',
    ],
    durationSec: 26,
    pausedInCalm: false,
  },
  balanced_glow: {
    label: 'Fluxo em equilíbrio',
    warmPaperOrbs: [
      'rgba(16, 185, 129, 0.075)',
      'rgba(210, 248, 101, 0.08)',
      'rgba(249, 200, 70, 0.055)',
    ],
    obsidianOrbs: [
      'rgba(16, 185, 129, 0.12)',
      'rgba(210, 248, 101, 0.095)',
      'rgba(75, 107, 251, 0.11)',
    ],
    durationSec: 22,
    pausedInCalm: false,
  },
  focus_amber: {
    label: 'Foco de vencimento',
    warmPaperOrbs: [
      'rgba(245, 158, 11, 0.07)',
      'rgba(249, 200, 70, 0.065)',
      'rgba(16, 185, 129, 0.045)',
    ],
    obsidianOrbs: [
      'rgba(245, 158, 11, 0.12)',
      'rgba(249, 200, 70, 0.09)',
      'rgba(139, 92, 246, 0.095)',
    ],
    durationSec: 24,
    pausedInCalm: false,
  },
  care_soft: {
    label: 'Aperto sereno',
    warmPaperOrbs: [
      'rgba(100, 116, 139, 0.065)',
      'rgba(71, 85, 105, 0.05)',
      'rgba(148, 163, 184, 0.045)',
    ],
    obsidianOrbs: [
      'rgba(71, 85, 105, 0.14)',
      'rgba(51, 65, 85, 0.12)',
      'rgba(100, 116, 139, 0.1)',
    ],
    durationSec: 36,
    pausedInCalm: true,
  },
  milestone_bloom: {
    label: 'Onda de conquista',
    warmPaperOrbs: [
      'rgba(16, 185, 129, 0.09)',
      'rgba(210, 248, 101, 0.09)',
      'rgba(249, 200, 70, 0.08)',
    ],
    obsidianOrbs: [
      'rgba(16, 185, 129, 0.14)',
      'rgba(210, 248, 101, 0.12)',
      'rgba(249, 200, 70, 0.11)',
    ],
    durationSec: 18,
    pausedInCalm: false,
  },
  coffee_ritual: {
    label: 'Manhã de café',
    warmPaperOrbs: [
      'rgba(217, 119, 6, 0.085)',
      'rgba(180, 83, 9, 0.065)',
      'rgba(249, 200, 70, 0.075)',
    ],
    obsidianOrbs: [
      'rgba(217, 119, 6, 0.14)',
      'rgba(180, 83, 9, 0.11)',
      'rgba(249, 200, 70, 0.1)',
    ],
    durationSec: 28,
    pausedInCalm: false,
  },
};

export const ALL_MASCOT_MOODS: readonly MascotMood[] = [
  'cloud_calm',
  'mint_spark',
  'lime_cheer',
  'amber_focus',
  'coral_care',
  'violet_zen',
] as const;

export const MASCOT_MOOD_META: Record<MascotMood, MascotMoodMetadata> = {
  cloud_calm: {
    mood: 'cloud_calm',
    label: 'Sereno',
    ariaLabel: 'Mascote Juntô sereno: tudo sob controle',
    reactionDurationMs: 1800,
  },
  mint_spark: {
    mood: 'mint_spark',
    label: 'Orgulhoso',
    ariaLabel: 'Mascote Juntô orgulhoso: avanço real registrado',
    reactionDurationMs: 2600,
  },
  lime_cheer: {
    mood: 'lime_cheer',
    label: 'Comemorando',
    ariaLabel: 'Mascote Juntô comemorando uma boa escolha',
    reactionDurationMs: 3200,
  },
  amber_focus: {
    mood: 'amber_focus',
    label: 'Atento',
    ariaLabel: 'Mascote Juntô atento: vale olhar com calma',
    reactionDurationMs: 2400,
  },
  coral_care: {
    mood: 'coral_care',
    label: 'Acolhedor',
    ariaLabel: 'Mascote Juntô acolhedor: um passo de cada vez',
    reactionDurationMs: 2400,
  },
  violet_zen: {
    mood: 'violet_zen',
    label: 'Focado',
    ariaLabel: 'Mascote Juntô focado: pausa e estratégia',
    reactionDurationMs: 2600,
  },
};

/**
 * Empilha selos no palco evitando rajada visual e nunca duplicando o mesmo `milestoneKey`.
 */
export function coalesceStageQueue(
  queue: DopamineStageItem[],
  incoming: DopamineStageItem,
  maxQueueSize = 3,
): DopamineStageItem[] {
  const safeLimit = Math.max(1, Math.floor(maxQueueSize));
  if (incoming.milestoneKey) {
    const alreadyQueued = queue.some(
      (item) => item.milestoneKey === incoming.milestoneKey,
    );
    if (alreadyQueued) {
      return [...queue];
    }
  }
  const alreadyById = queue.some((item) => item.id === incoming.id);
  if (alreadyById) {
    return [...queue];
  }

  const next = [...queue, incoming];
  if (next.length <= safeLimit) return next;

  // Preserva o item mais importante (maior tier) e o mais recente.
  const sortedByWeight = [...next].sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier;
    return next.indexOf(b) - next.indexOf(a);
  });
  return sortedByWeight.slice(0, safeLimit);
}
