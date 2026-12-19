/**
 * Suíte #27 — Protocolo Dopamina Cinematográfico (V2-20).
 * Valida todas as travas éticas, cooldown 24h, Bandeja de Conquistas,
 * anti-rajada, imutabilidade, Grace Window com virada de ano ISO,
 * preferências e round-trip de persistência/migração.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { buildFirestoreHouseholdPayload } from '../services/firebaseAdapter';
import {
  exportSnapshotAsJSON,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
} from '../services/storagePersistence';
import {
  advanceWeeklyCadence,
  createDefaultDopamineProfile,
  diffIsoWeeks,
  evaluateDopamineEvent,
  getIsoWeekKey,
} from './dopamineDirector';

export function runDopamineDirectorSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  // 1. Honestidade de plantão: registrado/pendente nunca dispara Tier >= 2
  const p0 = createDefaultDopamineProfile('2026-12-19');
  const dShiftReg = evaluateDopamineEvent(
    'SHIFT_REGISTERED',
    {
      nowISO: '2026-12-19T12:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'medical_shift',
      safeToSpendCents: 150_000,
      amountCents: 240_000,
      entityId: 'shift_1',
    },
    p0,
  );
  const dShiftPending = evaluateDopamineEvent(
    'SHIFT_RECEIVED',
    {
      nowISO: '2026-12-19T13:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'medical_shift',
      safeToSpendCents: 150_000,
      entityId: 'shift_1_pend',
      isPendingShift: true,
    },
    dShiftReg.nextProfile,
  );
  const dShiftPaid = evaluateDopamineEvent(
    'SHIFT_RECEIVED',
    {
      nowISO: '2026-12-20T12:00:00Z',
      referenceDate: '2026-12-20',
      profileMode: 'medical_shift',
      safeToSpendCents: 150_000,
      amountCents: 210_000,
      entityId: 'shift_1_paid',
    },
    dShiftPending.nextProfile,
  );
  check(
    'Honestidade de plantão: registrado/pendente fica <= Tier 1 e só pago vira Tier 2',
    dShiftReg.tier <= 1 &&
      dShiftPending.tier <= 1 &&
      dShiftPending.blockedReason === 'unreceived_shift' &&
      dShiftPaid.tier === 2,
    `reg=${dShiftReg.tier}, pend=${dShiftPending.tier}(${dShiftPending.blockedReason}), paid=${dShiftPaid.tier}`,
  );

  // 2. Cooldown 24h + Bandeja de Conquistas (nenhuma conquista se perde)
  const dFirstHigh = evaluateDopamineEvent(
    'SHIELD_MONTHS_UNLOCKED',
    {
      nowISO: '2026-12-19T10:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 200_000,
      milestoneKey: 'shield_3m',
      label: '3 meses blindados',
    },
    p0,
  );
  const dSecondWithin24h = evaluateDopamineEvent(
    'POT_GOAL_REACHED',
    {
      nowISO: '2026-12-19T18:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 200_000,
      milestoneKey: 'pot_viagem',
      label: 'Viagem 2027',
    },
    dFirstHigh.nextProfile,
  );
  const dThirdAfter25h = evaluateDopamineEvent(
    'FIRE_MILESTONE_REACHED',
    {
      nowISO: '2026-12-20T12:00:00Z',
      referenceDate: '2026-12-20',
      profileMode: 'couple_standard',
      safeToSpendCents: 200_000,
      milestoneKey: 'fire_coast',
      label: 'Coast FIRE',
    },
    dSecondWithin24h.nextProfile,
  );
  check(
    'Cooldown 24h: 2º alto tier vai para bandeja sem se perder; após 25h volta a exibir Tier 3',
    dFirstHigh.tier === 3 &&
      dSecondWithin24h.blockedReason === 'cooldown_24h' &&
      dSecondWithin24h.channel === 'tray' &&
      dSecondWithin24h.nextProfile.pendingAchievements.length === 1 &&
      dThirdAfter25h.tier === 3,
    `t1=${dFirstHigh.tier}, t2=${dSecondWithin24h.blockedReason}/${dSecondWithin24h.channel}, tray=${dSecondWithin24h.nextProfile.pendingAchievements.length}, t3=${dThirdAfter25h.tier}`,
  );

  // 3. Trava ética com orçamento apertado (safeToSpend <= 0)
  const dTight = evaluateDopamineEvent(
    'SHIELD_MONTHS_UNLOCKED',
    {
      nowISO: '2026-12-19T10:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: -25_000,
      milestoneKey: 'shield_tight',
    },
    p0,
  );
  const dTightDiscard = evaluateDopamineEvent(
    'QUARANTINE_DISCARDED',
    {
      nowISO: '2026-12-19T11:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 0,
      amountCents: 30_000,
      entityId: 'wish_1',
    },
    p0,
  );
  check(
    'Trava ética: Livre Hoje <= 0 bloqueia festa (tight_budget) mas contabiliza economia da pausa',
    dTight.tier === 0 &&
      dTight.blockedReason === 'tight_budget' &&
      dTight.ambientMood === 'care_soft' &&
      dTightDiscard.blockedReason === 'tight_budget' &&
      dTightDiscard.nextProfile.savedFromImpulseTotalCents === 30_000,
    `tight=${dTight.tier}/${dTight.blockedReason}, saved=${dTightDiscard.nextProfile.savedFromImpulseTotalCents}`,
  );

  // 4. Anti-rajada, deduplicação de marco e imutabilidade do perfil de entrada
  const snapshotBefore = JSON.stringify(p0);
  const dBurst1 = evaluateDopamineEvent(
    'QUICK_LOG_ADDED',
    {
      nowISO: '2026-12-19T10:00:00.000Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
      entityId: 'tx_1',
    },
    p0,
  );
  const dBurst2 = evaluateDopamineEvent(
    'QUICK_LOG_ADDED',
    {
      nowISO: '2026-12-19T10:00:00.200Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
      entityId: 'tx_2',
    },
    dBurst1.nextProfile,
  );
  const dDupMilestone = evaluateDopamineEvent(
    'SHIELD_MONTHS_UNLOCKED',
    {
      nowISO: '2026-12-25T10:00:00Z',
      referenceDate: '2026-12-25',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
      milestoneKey: 'shield_3m',
    },
    dFirstHigh.nextProfile,
  );
  check(
    'Anti-rajada (<600ms), deduplicação de marco e imutabilidade pura garantidos',
    dBurst2.blockedReason === 'anti_burst' &&
      dDupMilestone.blockedReason === 'duplicate_milestone' &&
      JSON.stringify(p0) === snapshotBefore,
  );

  // 5. Grace Window com virada de ano ISO (2026 tem 53 semanas: W52 -> W53 -> 2027-W01) e bestWeeks inviolável
  const w52 = getIsoWeekKey('2026-12-23');
  const w53 = getIsoWeekKey('2026-12-30');
  const w01 = getIsoWeekKey('2027-01-06');
  const cadStart = advanceWeeklyCadence(
    {
      currentIsoWeek: '2026-W51',
      lastActiveIsoWeek: '2026-W51',
      consecutiveWeeks: 4,
      bestWeeks: 4,
      graceUsedThisCycle: false,
    },
    '2026-12-23', // W52
  );
  const cadGrace = advanceWeeklyCadence(cadStart, '2027-01-06'); // Pula W53 -> diff === 2
  const cadReset = advanceWeeklyCadence(cadGrace, '2027-01-27'); // Pula várias semanas
  check(
    'Grace Window ISO (2026-W52 -> W53 -> 2027-W01) preserva sequência e nunca apaga bestWeeks',
    w52 === '2026-W52' &&
      w53 === '2026-W53' &&
      w01 === '2027-W01' &&
      diffIsoWeeks('2026-W53', '2027-W01') === 1 &&
      diffIsoWeeks('2026-W52', '2027-W01') === 2 &&
      cadStart.consecutiveWeeks === 5 &&
      cadGrace.graceUsedThisCycle === true &&
      cadGrace.consecutiveWeeks === 5 &&
      cadReset.consecutiveWeeks === 1 &&
      cadReset.bestWeeks === 5,
    `w52=${w52}, w53=${w53}, w01=${w01}, grace=${cadGrace.consecutiveWeeks}/${cadGrace.graceUsedThisCycle}, reset=${cadReset.consecutiveWeeks}/best=${cadReset.bestWeeks}`,
  );

  // 6. Preferências (soundEnabled default false, minimal, calm, hapticsEnabled false)
  const pCalm = { ...p0, intensity: 'calm' as const, soundEnabled: false, hapticsEnabled: false };
  const dCalm = evaluateDopamineEvent(
    'POT_GOAL_REACHED',
    {
      nowISO: '2026-12-19T12:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
      milestoneKey: 'pot_calm',
    },
    pCalm,
  );
  const pMin = { ...p0, intensity: 'minimal' as const };
  const dMin = evaluateDopamineEvent(
    'POT_GOAL_REACHED',
    {
      nowISO: '2026-12-19T12:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
      milestoneKey: 'pot_min',
    },
    pMin,
  );
  check(
    'Preferências: som nasce desligado; calm rebaixa Tier 3->2; minimal silencia Tier 0',
    p0.soundEnabled === false &&
      dCalm.tier === 2 &&
      dCalm.soundKey === 'none' &&
      dCalm.hapticPattern.length === 0 &&
      dMin.tier === 0 &&
      dMin.blockedReason === 'intensity_minimal',
  );

  // 7. Isolamento couple_standard, clean_slate e blindagem contra NaN/negativo
  const dMedLeak = evaluateDopamineEvent(
    'SHIFT_RECEIVED',
    {
      nowISO: '2026-12-19T12:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
    },
    p0,
  );
  const dClean = evaluateDopamineEvent(
    'BANK_RECONCILED',
    {
      nowISO: '2026-12-19T12:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: 100_000,
      isCleanSlate: true,
    },
    p0,
  );
  const dNan = evaluateDopamineEvent(
    'QUARANTINE_DISCARDED',
    {
      nowISO: '2026-12-19T12:00:00Z',
      referenceDate: '2026-12-19',
      profileMode: 'couple_standard',
      safeToSpendCents: Number.NaN,
      amountCents: -9999,
      entityId: 'wish_bad',
    },
    p0,
  );
  check(
    'Isolamento couple_standard, clean_slate e proteção NaN/negativo',
    dMedLeak.blockedReason === 'profile_filtered' &&
      dClean.blockedReason === 'clean_slate' &&
      dClean.tier === 0 &&
      dNan.nextProfile.savedFromImpulseTotalCents === 0 &&
      Number.isFinite(dNan.tier),
  );

  // 8. Migração legada sem dopamineProfile + round-trip JSON e Firebase payload
  const legacySeed = createSeedSnapshot('couple_standard');
  delete legacySeed.dopamineProfile;
  const migrated = migrateSnapshotToV2(legacySeed);
  const customized = {
    ...migrated,
    dopamineProfile: {
      ...dFirstHigh.nextProfile,
      intensity: 'calm' as const,
      soundEnabled: true,
      savedFromImpulseTotalCents: 45_000,
    },
  };
  const jsonText = exportSnapshotAsJSON(customized);
  const parsed = parseImportedSnapshotJSON(jsonText);
  const firebasePayload = buildFirestoreHouseholdPayload(customized);
  const fbSnapshot = firebasePayload.snapshotPayload as {
    dopamineProfile?: { savedFromImpulseTotalCents?: number; intensity?: string };
  };
  const fbDop = fbSnapshot?.dopamineProfile;

  check(
    'Migração legada + round-trip JSON e Firebase preservam dopamineProfile inteiro',
    migrated.dopamineProfile !== undefined &&
      migrated.dopamineProfile.soundEnabled === false &&
      parsed.dopamineProfile?.intensity === 'calm' &&
      parsed.dopamineProfile?.soundEnabled === true &&
      parsed.dopamineProfile?.savedFromImpulseTotalCents === 45_000 &&
      fbDop?.savedFromImpulseTotalCents === 45_000 &&
      fbDop?.intensity === 'calm',
  );

  return { passed, results };
}
