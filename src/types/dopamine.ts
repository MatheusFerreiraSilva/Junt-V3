/**
 * Contratos puros do Protocolo Dopamina Cinematográfico (V2-20).
 * Sem acoplamento a React, DOM, Web Audio ou relógio global.
 */

import type { Cents, ISODate, ProfileMode } from './finance';

export type DopamineIntensity = 'cinematic' | 'calm' | 'minimal';

/**
 * Hierarquia de recompensa:
 * 0 = Silencioso (micro-registro ou trava ética)
 * 1 = Micro-sinal tátil/sutil (≤ 300ms)
 * 2 = Card/Toast editorial de conquista ou janela aberta
 * 3 = Momento cinematográfico reservado (V2-32 — Sala de Cinema / Cutscene)
 */
export type DopamineTier = 0 | 1 | 2 | 3;

export type DopamineChannel =
  | 'silent'
  | 'micro'
  | 'card'
  | 'tray'
  | 'cinema_reserved';

export type MascotMood =
  | 'cloud_calm'
  | 'mint_spark'
  | 'lime_cheer'
  | 'amber_focus'
  | 'coral_care'
  | 'violet_zen';

export type DopamineSoundKey =
  | 'none'
  | 'soft_tap'
  | 'coin_settle'
  | 'chime_milestone'
  | 'shutter_warm'
  | 'cinema_chord';

export type DopaminePillar =
  | 'weekly_care'
  | 'closing_ritual'
  | 'calm_spending'
  | 'reserve_growth';

export type DopamineEventType =
  | 'QUICK_LOG_ADDED'
  | 'BILL_PAID'
  | 'SHIFT_REGISTERED'
  | 'SHIFT_RECEIVED'
  | 'QUARANTINE_STARTED'
  | 'QUARANTINE_DISCARDED'
  | 'QUARANTINE_APPROVED'
  | 'BANK_RECONCILED'
  | 'MONTHLY_CLOSING_COMPLETED'
  | 'SHIELD_MONTHS_UNLOCKED'
  | 'POT_GOAL_REACHED'
  | 'FIRE_MILESTONE_REACHED';

export type AmbientMoodKey =
  | 'morning_calm'
  | 'balanced_glow'
  | 'focus_amber'
  | 'care_soft'
  | 'milestone_bloom'
  | 'coffee_ritual';

export interface WeeklyCadenceState {
  currentIsoWeek: string;
  consecutiveWeeks: number;
  bestWeeks: number;
  graceUsedThisCycle: boolean;
  lastActiveIsoWeek?: string;
}

export interface DopamineMilestoneRecord {
  milestoneKey: string;
  eventType: DopamineEventType;
  unlockedAtISO: string;
  label: string;
  tier: DopamineTier;
}

export interface PendingAchievementItem {
  id: string;
  eventType: DopamineEventType;
  title: string;
  subtitle: string;
  tier: DopamineTier;
  createdAtISO: string;
  milestoneKey?: string;
  savedDeltaCents?: Cents;
}

export interface DopamineProfile {
  intensity: DopamineIntensity;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  ambientMotionEnabled: boolean;
  savedFromImpulseTotalCents: Cents;
  lastHighTierShownAtISO?: string;
  lastEventAtByKey: Record<string, string>;
  seenMilestones: string[];
  milestoneRecords: DopamineMilestoneRecord[];
  pendingAchievements: PendingAchievementItem[];
  cadenceByPillar: Record<DopaminePillar, WeeklyCadenceState>;
}

export interface DopamineContextSnapshot {
  nowISO: string;
  referenceDate: ISODate;
  profileMode: ProfileMode;
  safeToSpendCents: Cents;
  isCleanSlate?: boolean;
  /** Ex.: valor salvo da quarentena descartada ou ganho de marco. */
  amountCents?: Cents;
  /** Identificador estável para idempotência e deduplicação. */
  entityId?: string;
  /** Chave única de marco (ex.: 'shield_3m', 'fire_coast', 'pot_sonho_1'). */
  milestoneKey?: string;
  /** Rótulo curto amigável (ex.: '3 meses blindados', 'Viagem'). */
  label?: string;
  /** Indica se é plantão apenas concluído (aguardando repasse). */
  isPendingShift?: boolean;
}

export interface DopamineDecision {
  tier: DopamineTier;
  channel: DopamineChannel;
  ambientMood: AmbientMoodKey;
  mascotMood: MascotMood;
  soundKey: DopamineSoundKey;
  hapticPattern: number[];
  copyTitle: string;
  copySubtitle: string;
  blockedReason?:
    | 'cooldown_24h'
    | 'anti_burst'
    | 'duplicate_milestone'
    | 'tight_budget'
    | 'unreceived_shift'
    | 'intensity_minimal'
    | 'clean_slate'
    | 'profile_filtered';
  nextProfile: DopamineProfile;
}
