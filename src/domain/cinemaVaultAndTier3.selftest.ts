/**
 * Suíte #39 — Cutscenes Tier 3 & Sala de Cinema (Etapa V2-32 — Protocolo Dopamina).
 */

import {
  CINEMA_MILESTONE_CATALOG,
  CINEMA_VAULT_STORAGE_KEY,
  buildCutscenePayload,
  buildCutsceneTimelineState,
  createEmptyCinemaVault,
  detectNewlyUnlockedFireMilestones,
  loadCinemaVault,
  markMilestoneUnlocked,
  recordMilestonePlayed,
  sanitizeCinemaVault,
  saveCinemaVault,
} from './cinemaVaultHelpers';
import { playMaj9CinemaChord } from '../services/softFoleyAudio';

export function runCinemaVaultAndTier3SelfTests(): {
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

  // 1. Catálogo canônico de 7 marcos e grafia oficial Juntô
  check(
    'Catálogo canônico da Sala de Cinema possui exatamente 7 marcos raros',
    CINEMA_MILESTONE_CATALOG.length === 7,
  );
  check(
    'Chave isolada de cofre é junto_cinema_vault_v1',
    CINEMA_VAULT_STORAGE_KEY === 'junto_cinema_vault_v1',
  );

  const hasBannedOrMedicalTerms = CINEMA_MILESTONE_CATALOG.some((item) =>
    /(plantão|crm|cnpj|fator r|estourado|punição)/i.test(
      `${item.title} ${item.subtitle} ${item.badge}`,
    ),
  );
  check(
    'Catálogo da Sala de Cinema é 100% agnóstico a profissão e sem termos punitivos',
    !hasBannedOrMedicalTerms,
  );

  // 2. Desbloqueio idempotente & anti-loop no F5
  const emptyVault = createEmptyCinemaVault();
  const firstUnlock = markMilestoneUnlocked(
    emptyVault,
    'first_serene_closing',
    '2026-12-20T12:00:00Z',
    { highlightValueCents: 210_000, markPlayed: true },
  );
  const secondUnlock = markMilestoneUnlocked(
    firstUnlock.nextVault,
    'first_serene_closing',
    '2026-12-21T08:00:00Z',
    { highlightValueCents: 300_000, markPlayed: true },
  );
  check(
    'Desbloqueio do mesmo marco é estritamente idempotente (zero repetição no F5)',
    firstUnlock.wasNewlyUnlocked &&
      !secondUnlock.wasNewlyUnlocked &&
      secondUnlock.nextVault.unlocked.first_serene_closing?.unlockedAtISO ===
        '2026-12-20T12:00:00Z',
  );

  // 3. Reassistir incrementa seenCount sem alterar unlockedAtISO
  const replayed = recordMilestonePlayed(
    firstUnlock.nextVault,
    'first_serene_closing',
    '2026-12-22T18:30:00Z',
  );
  check(
    'Reassistir incrementa seenCount e atualiza lastPlayedAtISO',
    replayed.unlocked.first_serene_closing?.seenCount === 2 &&
      replayed.unlocked.first_serene_closing?.lastPlayedAtISO ===
        '2026-12-22T18:30:00Z',
  );

  // 4. Detecção de marcos FIRE inéditos sem loop e sem conta desligada/zerada
  const skippedDisabled = detectNewlyUnlockedFireMilestones({
    isFireEnabled: false,
    currentBalanceCents: 150_000_000,
    milestones: [
      { id: 'one_million', isConfigured: true, isReached: true, targetCents: 100_000_000 },
    ],
    vault: emptyVault,
  });
  check(
    'Marcos FIRE não disparam quando Liberdade FIRE está desligada ou saldo <= 0',
    skippedDisabled.length === 0,
  );

  const newlyFire = detectNewlyUnlockedFireMilestones({
    isFireEnabled: true,
    currentBalanceCents: 120_000_000,
    milestones: [
      { id: 'one_million', isConfigured: true, isReached: true, targetCents: 100_000_000 },
      { id: 'coast_fire', isConfigured: true, isReached: true, targetCents: 80_000_000 },
      { id: 'target', isConfigured: true, isReached: false, targetCents: 250_000_000 },
    ],
    vault: emptyVault,
  });
  check(
    'Detecção FIRE retorna apenas marcos inéditos alcançados',
    newlyFire.length === 2 &&
      newlyFire[0]?.milestoneId === 'fire_one_million' &&
      newlyFire[1]?.milestoneId === 'fire_coast',
  );

  // 5. Persistência isolada em Storage simulado + proteção contra __proto__
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => store.get(k) ?? null,
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (k) => {
      store.delete(k);
    },
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
  saveCinemaVault(replayed, mockStorage);
  const loaded = loadCinemaVault(mockStorage);
  check(
    'Round-trip de persistência isolada do cofre funciona de forma íntegra',
    loaded.unlocked.first_serene_closing?.seenCount === 2,
  );

  const polluted = sanitizeCinemaVault(
    JSON.parse(
      '{"version":1,"unlocked":{"__proto__":{"polluted":true},"shield_full":{"unlockedAtISO":"2026-12-20T10:00:00Z","seenCount":1,"lastPlayedAtISO":null}}}',
    ),
  );
  check(
    'Sanitização do cofre ignora __proto__ e preserva entradas válidas',
    !Object.prototype.hasOwnProperty.call(polluted.unlocked, '__proto__') &&
      Boolean(polluted.unlocked.shield_full),
  );

  // 6. Press & Hold + Reduced Motion + Web Audio headless guard
  const timelineRunning = buildCutsceneTimelineState(1400, 5600, false, false);
  const timelinePaused = buildCutsceneTimelineState(5600, 5600, true, false);
  const timelineReduced = buildCutsceneTimelineState(50, 5600, false, true);
  check(
    'Press & Hold congela conclusão durante pausa e prefers-reduced-motion abre letterbox estático sem fade progressivo',
    timelineRunning.letterboxScaleY === 1 &&
      !timelinePaused.isCompleted &&
      timelineReduced.letterboxScaleY === 1 &&
      timelineReduced.contentOpacity === 1,
  );

  const previewPayload = buildCutscenePayload('fire_one_million', {
    isPreview: true,
    highlightValueCents: 100_000_000,
  });
  check(
    'Payload de cutscene preserva flag isPreview e preset Maj9 coerente',
    previewPayload.isPreview && previewPayload.chordPreset === 'maj9_bright',
  );

  const audioDisabled = playMaj9CinemaChord('maj9_warm', { enabled: false });
  const audioHeadless = playMaj9CinemaChord('maj9_deep', { enabled: true });
  check(
    'playMaj9CinemaChord retorna false com segurança quando desativado ou sem AudioContext (Node)',
    audioDisabled === false && audioHeadless === false,
  );

  return { passed, results };
}
