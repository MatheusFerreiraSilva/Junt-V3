/**
 * Suíte #28 (V2-21) — Contratos puros de Web Audio Soft Foley, Motion GPU,
 * Living Mesh Canvas, 6 Humores do Mascote & Coalescer da Fila de Palco.
 */
import {
  ALL_MASCOT_MOODS,
  AMBIENT_MOOD_TOKENS,
  MASCOT_MOOD_META,
  coalesceStageQueue,
  easeOutExpoCubic,
  interpolateIntegerCents,
  type DopamineStageItem,
} from './dopamineMotionHelpers';
import {
  AUDIO_RECIPES,
  mapSoundKeyToRecipeId,
  playDopamineSound,
  triggerHaptic,
  type FoleyRecipeId,
} from '../services/softFoleyAudio';
import type { AmbientMoodKey } from '../types/dopamine';

export function runDopamineAudioAndVisualContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (label: string, cond: boolean, detail?: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}${detail ? ` (${detail})` : ''}`);
  };

  // 1. 4 receitas procedurais finitas e positivas
  const expectedRecipes: FoleyRecipeId[] = ['tick', 'settle', 'seal', 'chord_maj9'];
  check(
    'AUDIO_RECIPES contém exatamente as 4 receitas oficiais',
    expectedRecipes.every((id) => Boolean(AUDIO_RECIPES[id])) &&
      Object.keys(AUDIO_RECIPES).length === 4,
  );

  let allParamsValid = true;
  for (const id of expectedRecipes) {
    const r = AUDIO_RECIPES[id];
    if (
      r.notes.length === 0 ||
      r.durationMs <= 0 ||
      r.maxGain <= 0 ||
      r.maxGain > 0.25 ||
      !Number.isFinite(r.durationMs) ||
      !Number.isFinite(r.maxGain) ||
      r.notes.some((n) => !Number.isFinite(n.freqHz) || n.freqHz <= 0)
    ) {
      allParamsValid = false;
    }
  }
  check('Todas as receitas de áudio têm frequências/ganhos/duração finitos e suaves', allParamsValid);

  check(
    'mapSoundKeyToRecipeId mapeia "none" → null e chaves válidas corretamente',
    mapSoundKeyToRecipeId('none') === null &&
      mapSoundKeyToRecipeId('coin_settle') === 'settle' &&
      mapSoundKeyToRecipeId('seal') === 'seal' &&
      mapSoundKeyToRecipeId('chord_maj9') === 'chord_maj9',
  );

  // 2. Com som desligado ou ambiente sem AudioContext, nunca lança exceção
  check(
    'playDopamineSound("seal", { soundEnabled: false }) retorna false silenciosamente',
    playDopamineSound('seal', { soundEnabled: false }) === false,
  );
  check(
    'playDopamineSound("none", { soundEnabled: true }) retorna false silenciosamente',
    playDopamineSound('none', { soundEnabled: true }) === false,
  );
  check(
    'triggerHaptic com hapticsEnabled=false retorna false sem erro',
    triggerHaptic([16, 30], false) === false,
  );

  // 3. Easing e odômetro inteiro sem NaN / -0
  check(
    'easeOutExpoCubic respeita extremos 0 → 0 e 1 → 1 de forma monotônica',
    easeOutExpoCubic(0) === 0 &&
      easeOutExpoCubic(1) === 1 &&
      easeOutExpoCubic(0.5) > 0.5 &&
      easeOutExpoCubic(0.5) < 1,
  );

  const mid = interpolateIntegerCents(0, 100000, 0.5, false);
  check(
    'interpolateIntegerCents produz inteiros exatos em t=0, t=0.5, t=1',
    interpolateIntegerCents(0, 100000, 0, false) === 0 &&
      Number.isInteger(mid) &&
      mid > 50000 &&
      mid < 100000 &&
      interpolateIntegerCents(0, 100000, 1, false) === 100000,
  );
  check(
    'interpolateIntegerCents com reducedMotion=true salta imediatamente para destino',
    interpolateIntegerCents(100, 99999, 0.1, true) === 99999,
  );
  const zeroCheck = interpolateIntegerCents(0, -0, 1, false);
  const nanCheck = interpolateIntegerCents(Number.NaN, Number.POSITIVE_INFINITY, 0.5, false);
  check(
    'interpolateIntegerCents elimina -0 e valores não-finitos',
    !Object.is(zeroCheck, -0) && zeroCheck === 0 && Number.isFinite(nanCheck) && nanCheck === 0,
  );

  // 4. Living Mesh: 5 climas × 3 orbes × 2 temas (Warm Paper & Obsidian)
  const moodKeys: AmbientMoodKey[] = [
    'morning_calm',
    'balanced_glow',
    'focus_amber',
    'care_soft',
    'milestone_bloom',
  ];
  let meshValid = true;
  for (const key of moodKeys) {
    const token = AMBIENT_MOOD_TOKENS[key];
    if (!token) {
      meshValid = false;
      continue;
    }
    if (
      token.warmPaperOrbs.length !== 3 ||
      token.obsidianOrbs.length !== 3 ||
      !Number.isFinite(token.durationSec) ||
      token.durationSec <= 0
    ) {
      meshValid = false;
    }
  }
  check('AMBIENT_MOOD_TOKENS define 5 climas × 3 orbes × 2 temas com duração finita', meshValid);

  // 5. 6 humores únicos do JuntoMascot
  const uniqueMoods = new Set(ALL_MASCOT_MOODS);
  check(
    'ALL_MASCOT_MOODS contém 6 humores únicos e todos possuem metadados',
    ALL_MASCOT_MOODS.length === 6 &&
      uniqueMoods.size === 6 &&
      ALL_MASCOT_MOODS.every((m) => Boolean(MASCOT_MOOD_META[m]?.label)),
  );

  // 6. Queue coalescer limita fila (máx 3) e evita rajada duplicada
  const makeItem = (
    id: string,
    tier: 0 | 1 | 2 | 3,
    title: string,
    milestoneKey?: string,
  ): DopamineStageItem => ({
    id,
    tier,
    title,
    subtitle: 'sub',
    mascotMood: 'cloud_calm',
    ambientMood: 'morning_calm',
    milestoneKey,
    autoDismissMs: 2500,
    isMilestoneSeal: tier === 3,
  });

  let queue: DopamineStageItem[] = [];
  queue = coalesceStageQueue(queue, makeItem('a', 1, 'Anotado', 'ms_same'), 3);
  queue = coalesceStageQueue(queue, makeItem('b', 1, 'Anotado', 'ms_same'), 3);
  check('coalesceStageQueue evita duplicata com mesmo milestoneKey', queue.length === 1);

  queue = coalesceStageQueue(queue, makeItem('c', 2, 'Conta paga'), 3);
  queue = coalesceStageQueue(queue, makeItem('d', 2, 'Extrato ok'), 3);
  queue = coalesceStageQueue(queue, makeItem('e', 3, 'Escudo 3m'), 3);
  check(
    'coalesceStageQueue respeita teto máximo de 3 itens e preserva Tier 3',
    queue.length <= 3 && queue.some((i) => i.tier === 3),
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
