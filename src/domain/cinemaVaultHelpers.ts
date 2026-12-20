/**
 * Cofre Isolado de Cinema Tier 3 (Etapa V2-32 — Protocolo Dopamina).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero dependências de React, DOM ou FinanceContext.
 * - Persistência 100% isolada em `junto_cinema_vault_v1` (zero impacto em FinanceContext.tsx ou firestore.rules).
 * - Anti-loop no F5: uma vez desbloqueado no cofre, nunca dispara cutscene automática repetida.
 * - 100% agnóstico a `profileMode` (zero termos médicos).
 */

import type { MascotMood } from '../types/dopamine';

export const CINEMA_VAULT_STORAGE_KEY = 'junto_cinema_vault_v1';

export type CinemaPresetId = 'maj9_warm' | 'maj9_bright' | 'maj9_deep';

export type CinemaMilestoneId =
  | 'first_serene_closing'
  | 'shield_full'
  | 'fire_one_million'
  | 'fire_coast'
  | 'fire_essential'
  | 'fire_target'
  | 'fire_comfort';

export interface CinemaMilestoneDefinition {
  id: CinemaMilestoneId;
  order: number;
  title: string;
  subtitle: string;
  badge: string;
  mascotMood: MascotMood;
  accentHex: string;
  chordPreset: CinemaPresetId;
  highlightLabel: string;
}

export const CINEMA_MILESTONE_CATALOG: readonly CinemaMilestoneDefinition[] = [
  {
    id: 'first_serene_closing',
    order: 1,
    title: 'Primeiro Fechamento Sereno',
    subtitle: 'Vocês fecharam um ciclo inteiro no Ritual do Café sem pressa e com clareza.',
    badge: 'Ritual do Café',
    mascotMood: 'amber_focus',
    accentHex: '#F9C846',
    chordPreset: 'maj9_warm',
    highlightLabel: 'Marco do ciclo',
  },
  {
    id: 'shield_full',
    order: 2,
    title: 'Escudo de Tranquilidade Completo',
    subtitle: 'A reserva de proteção atingiu a meta planejada para sustentar o mês com calma.',
    badge: 'Escudo 100%',
    mascotMood: 'mint_spark',
    accentHex: '#10B981',
    chordPreset: 'maj9_warm',
    highlightLabel: 'Proteção acumulada',
  },
  {
    id: 'fire_one_million',
    order: 3,
    title: 'R$ 1 Milhão em Reserva',
    subtitle: 'Um divisor de águas silencioso: o tempo passa a somar mais peso ao seu favor.',
    badge: 'Marco R$ 1M',
    mascotMood: 'lime_cheer',
    accentHex: '#D2F865',
    chordPreset: 'maj9_bright',
    highlightLabel: 'Patrimônio investido',
  },
  {
    id: 'fire_coast',
    order: 4,
    title: 'Piloto Automático (Coast FIRE)',
    subtitle: 'O que já está investido tende a crescer até o objetivo mesmo se o ritmo desacelerar.',
    badge: 'Coast FIRE',
    mascotMood: 'violet_zen',
    accentHex: '#8B5CF6',
    chordPreset: 'maj9_deep',
    highlightLabel: 'Base em piloto automático',
  },
  {
    id: 'fire_essential',
    order: 5,
    title: 'Essencial Garantido',
    subtitle: 'Os rendimentos estimados já sustentam o núcleo essencial da casa com serenidade.',
    badge: 'Marco Essencial',
    mascotMood: 'mint_spark',
    accentHex: '#34D399',
    chordPreset: 'maj9_warm',
    highlightLabel: 'Reserva essencial',
  },
  {
    id: 'fire_target',
    order: 6,
    title: 'Liberdade FIRE Completa',
    subtitle: 'O patrimônio alcançou o padrão de vida desenhado para escolher com liberdade total.',
    badge: 'Liberdade FIRE',
    mascotMood: 'lime_cheer',
    accentHex: '#D2F865',
    chordPreset: 'maj9_bright',
    highlightLabel: 'Reserva de liberdade',
  },
  {
    id: 'fire_comfort',
    order: 7,
    title: 'Reserva com Folga',
    subtitle: 'Além do alvo principal, agora há margem extra para planos leves e escolhas sem aperto.',
    badge: 'Marco Folga',
    mascotMood: 'amber_focus',
    accentHex: '#F9C846',
    chordPreset: 'maj9_bright',
    highlightLabel: 'Reserva com folga',
  },
] as const;

const VALID_MILESTONE_IDS = new Set<CinemaMilestoneId>(
  CINEMA_MILESTONE_CATALOG.map((m) => m.id),
);

const BANNED_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface CinemaUnlockedEntry {
  milestoneId: CinemaMilestoneId;
  unlockedAtISO: string;
  seenCount: number;
  lastPlayedAtISO: string | null;
  highlightValueCents?: number;
}

export interface CinemaVaultState {
  version: 1;
  unlocked: Partial<Record<CinemaMilestoneId, CinemaUnlockedEntry>>;
}

export function createEmptyCinemaVault(): CinemaVaultState {
  return {
    version: 1,
    unlocked: {},
  };
}

export function getCinemaMilestoneDef(
  milestoneId: CinemaMilestoneId,
): CinemaMilestoneDefinition {
  return (
    CINEMA_MILESTONE_CATALOG.find((item) => item.id === milestoneId) ??
    CINEMA_MILESTONE_CATALOG[0]
  );
}

export function sanitizeCinemaVault(raw: unknown): CinemaVaultState {
  const clean = createEmptyCinemaVault();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return clean;
  }

  const record = raw as Record<string, unknown>;
  const rawUnlocked = record.unlocked;
  if (!rawUnlocked || typeof rawUnlocked !== 'object' || Array.isArray(rawUnlocked)) {
    return clean;
  }

  for (const [key, value] of Object.entries(rawUnlocked as Record<string, unknown>)) {
    if (BANNED_OBJECT_KEYS.has(key)) continue;
    if (!VALID_MILESTONE_IDS.has(key as CinemaMilestoneId)) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;

    const entry = value as Record<string, unknown>;
    const unlockedAtISO =
      typeof entry.unlockedAtISO === 'string' && entry.unlockedAtISO.length >= 10
        ? entry.unlockedAtISO.slice(0, 40)
        : new Date(0).toISOString();
    const seenCount =
      typeof entry.seenCount === 'number' &&
      Number.isFinite(entry.seenCount) &&
      entry.seenCount >= 0
        ? Math.min(9999, Math.trunc(entry.seenCount))
        : 0;
    const lastPlayedAtISO =
      typeof entry.lastPlayedAtISO === 'string' && entry.lastPlayedAtISO.length >= 10
        ? entry.lastPlayedAtISO.slice(0, 40)
        : null;
    const highlightValueCents =
      typeof entry.highlightValueCents === 'number' &&
      Number.isFinite(entry.highlightValueCents) &&
      entry.highlightValueCents >= 0
        ? Math.trunc(entry.highlightValueCents)
        : undefined;

    clean.unlocked[key as CinemaMilestoneId] = {
      milestoneId: key as CinemaMilestoneId,
      unlockedAtISO,
      seenCount,
      lastPlayedAtISO,
      ...(highlightValueCents !== undefined ? { highlightValueCents } : {}),
    };
  }

  return clean;
}

export function loadCinemaVault(
  storage?: Pick<Storage, 'getItem'> | null,
): CinemaVaultState {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;

  if (!targetStorage) return createEmptyCinemaVault();
  try {
    const raw = targetStorage.getItem(CINEMA_VAULT_STORAGE_KEY);
    if (!raw) return createEmptyCinemaVault();
    return sanitizeCinemaVault(JSON.parse(raw));
  } catch {
    return createEmptyCinemaVault();
  }
}

export function saveCinemaVault(
  vault: CinemaVaultState,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;

  if (!targetStorage) return false;
  try {
    targetStorage.setItem(
      CINEMA_VAULT_STORAGE_KEY,
      JSON.stringify(sanitizeCinemaVault(vault)),
    );
    return true;
  } catch {
    return false;
  }
}

export function markMilestoneUnlocked(
  vault: CinemaVaultState,
  milestoneId: CinemaMilestoneId,
  nowISO: string,
  options?: { highlightValueCents?: number; markPlayed?: boolean },
): { nextVault: CinemaVaultState; wasNewlyUnlocked: boolean } {
  if (!VALID_MILESTONE_IDS.has(milestoneId)) {
    return { nextVault: vault, wasNewlyUnlocked: false };
  }

  const existing = vault.unlocked[milestoneId];
  if (existing) {
    return { nextVault: vault, wasNewlyUnlocked: false };
  }

  const safeValue =
    typeof options?.highlightValueCents === 'number' &&
    Number.isFinite(options.highlightValueCents) &&
    options.highlightValueCents >= 0
      ? Math.trunc(options.highlightValueCents)
      : undefined;

  const entry: CinemaUnlockedEntry = {
    milestoneId,
    unlockedAtISO: nowISO,
    seenCount: options?.markPlayed ? 1 : 0,
    lastPlayedAtISO: options?.markPlayed ? nowISO : null,
    ...(safeValue !== undefined ? { highlightValueCents: safeValue } : {}),
  };

  return {
    nextVault: {
      version: 1,
      unlocked: {
        ...vault.unlocked,
        [milestoneId]: entry,
      },
    },
    wasNewlyUnlocked: true,
  };
}

export function recordMilestonePlayed(
  vault: CinemaVaultState,
  milestoneId: CinemaMilestoneId,
  nowISO: string,
): CinemaVaultState {
  const existing = vault.unlocked[milestoneId];
  if (!existing) return vault;

  return {
    version: 1,
    unlocked: {
      ...vault.unlocked,
      [milestoneId]: {
        ...existing,
        seenCount: Math.min(9999, existing.seenCount + 1),
        lastPlayedAtISO: nowISO,
      },
    },
  };
}

const FIRE_TO_CINEMA_ID: Readonly<Record<string, CinemaMilestoneId>> = {
  one_million: 'fire_one_million',
  coast_fire: 'fire_coast',
  essential: 'fire_essential',
  target: 'fire_target',
  comfort: 'fire_comfort',
};

export interface FireMilestoneLike {
  id: string;
  isConfigured: boolean;
  isReached: boolean;
  targetCents: number;
}

/**
 * Detecta apenas marcos FIRE inéditos (ainda não salvos no cofre) para evitar loop no F5.
 */
export function detectNewlyUnlockedFireMilestones(params: {
  isFireEnabled: boolean;
  currentBalanceCents: number;
  milestones: readonly FireMilestoneLike[];
  vault: CinemaVaultState;
}): Array<{ milestoneId: CinemaMilestoneId; targetCents: number }> {
  if (
    !params.isFireEnabled ||
    !Number.isFinite(params.currentBalanceCents) ||
    params.currentBalanceCents <= 0
  ) {
    return [];
  }

  const newly: Array<{ milestoneId: CinemaMilestoneId; targetCents: number }> = [];
  for (const item of params.milestones) {
    if (!item.isConfigured || !item.isReached) continue;
    const mapped = FIRE_TO_CINEMA_ID[item.id];
    if (!mapped) continue;
    if (params.vault.unlocked[mapped]) continue;

    newly.push({
      milestoneId: mapped,
      targetCents:
        Number.isFinite(item.targetCents) && item.targetCents > 0
          ? Math.trunc(item.targetCents)
          : Math.trunc(params.currentBalanceCents),
    });
  }

  return newly;
}

export interface CutsceneStagePayload {
  milestoneId: CinemaMilestoneId;
  title: string;
  subtitle: string;
  badge: string;
  mascotMood: MascotMood;
  accentHex: string;
  chordPreset: CinemaPresetId;
  highlightLabel: string;
  highlightValueCents?: number;
  isPreview: boolean;
}

export function buildCutscenePayload(
  milestoneId: CinemaMilestoneId,
  options?: { highlightValueCents?: number; isPreview?: boolean },
): CutsceneStagePayload {
  const def = getCinemaMilestoneDef(milestoneId);
  const safeVal =
    typeof options?.highlightValueCents === 'number' &&
    Number.isFinite(options.highlightValueCents) &&
    options.highlightValueCents >= 0
      ? Math.trunc(options.highlightValueCents)
      : undefined;

  return {
    milestoneId: def.id,
    title: def.title,
    subtitle: def.subtitle,
    badge: def.badge,
    mascotMood: def.mascotMood,
    accentHex: def.accentHex,
    chordPreset: def.chordPreset,
    highlightLabel: def.highlightLabel,
    highlightValueCents: safeVal,
    isPreview: options?.isPreview === true,
  };
}

export interface CutsceneTimelineState {
  progressRatio: number;
  letterboxScaleY: number;
  contentOpacity: number;
  isCompleted: boolean;
}

/**
 * Calcula estado determinístico da linha do tempo de uma cutscene Tier 3.
 * Usado para testes puros da interação Press & Hold e prefers-reduced-motion.
 */
export function buildCutsceneTimelineState(
  elapsedMs: number,
  totalMs: number,
  isPaused: boolean,
  isReducedMotion: boolean,
): CutsceneTimelineState {
  const safeTotal = Number.isFinite(totalMs) && totalMs > 0 ? totalMs : 5200;
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const progressRatio = Math.min(1, Math.max(0, safeElapsed / safeTotal));

  if (isReducedMotion) {
    return {
      progressRatio: isPaused ? progressRatio : Math.min(1, progressRatio),
      letterboxScaleY: 1,
      contentOpacity: 1,
      isCompleted: !isPaused && progressRatio >= 1,
    };
  }

  const entryPhase = Math.min(1, safeElapsed / 420);
  const letterboxScaleY = Math.round(entryPhase * 1000) / 1000;
  const contentOpacity =
    safeElapsed < 140
      ? 0
      : Math.min(1, Math.round(((safeElapsed - 140) / 360) * 1000) / 1000);

  return {
    progressRatio,
    letterboxScaleY,
    contentOpacity,
    isCompleted: !isPaused && progressRatio >= 1,
  };
}
