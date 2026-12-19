/**
 * Motor Diretor Puro do Protocolo Dopamina Cinematográfico (V2-20).
 *
 * Regras éticas inegociáveis:
 * - Zero React, zero DOM, zero localStorage, zero Date.now() implícito.
 * - Sempre recebe nowISO / referenceDate explicitamente (100% determinístico).
 * - Nunca muta o perfil de entrada (retorna sempre um novo nextProfile).
 * - Nunca comemora plantão ainda não recebido como dinheiro disponível.
 * - Respeita trava ética quando Livre Hoje <= 0 (sem confete, sem culpa).
 * - Nunca zera bestWeeks nem apaga conquistas vistas na Grace Window.
 */

import type { Cents, ISODate } from '../types/finance';
import type {
  AmbientMoodKey,
  DopamineChannel,
  DopamineContextSnapshot,
  DopamineDecision,
  DopamineEventType,
  DopamineIntensity,
  DopamineMilestoneRecord,
  DopaminePillar,
  DopamineProfile,
  DopamineSoundKey,
  DopamineTier,
  MascotMood,
  PendingAchievementItem,
  WeeklyCadenceState,
} from '../types/dopamine';
import { formatBRL } from '../utils/currency';

const MS_PER_HOUR = 3_600_000;
const COOLDOWN_HIGH_TIER_MS = 24 * MS_PER_HOUR;
const ANTI_BURST_DUPLICATE_MS = 12 * MS_PER_HOUR;
const ANTI_BURST_GLOBAL_MS = 600;
const MAX_PENDING_ACHIEVEMENTS = 24;
const MAX_MILESTONE_RECORDS = 60;
const MAX_EVENT_TIMESTAMP_KEYS = 80;

const ALL_PILLARS: DopaminePillar[] = [
  'weekly_care',
  'closing_ritual',
  'calm_spending',
  'reserve_growth',
];

const MEDICAL_ONLY_EVENTS = new Set<DopamineEventType>([
  'SHIFT_REGISTERED',
  'SHIFT_RECEIVED',
]);

function safeNonNegativeCents(value: unknown): Cents {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function safeTimestampMs(iso: string | undefined): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseIsoDateToUtcDate(raw: string): Date {
  const datePart = /^\d{4}-\d{2}-\d{2}/.exec(raw)?.[0];
  if (datePart) {
    const [y, m, d] = datePart.split('-').map((n) => Number.parseInt(n, 10));
    if (
      Number.isFinite(y) &&
      Number.isFinite(m) &&
      Number.isFinite(d) &&
      m >= 1 &&
      m <= 12 &&
      d >= 1 &&
      d <= 31
    ) {
      return new Date(Date.UTC(y, m - 1, d));
    }
  }
  const ms = Date.parse(raw);
  if (Number.isFinite(ms)) {
    const dt = new Date(ms);
    return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  }
  return new Date(Date.UTC(2026, 11, 19));
}

/**
 * Calcula a chave de semana ISO-8601 em UTC (ex.: '2026-W52', '2027-W01').
 * Robusto contra virada de ano e fuso horário.
 */
export function getIsoWeekKey(dateInput: ISODate | string): string {
  const dt = parseIsoDateToUtcDate(dateInput);
  // Move para quinta-feira da mesma semana ISO para determinar o ano ISO correto.
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Retorna o número inteiro de semanas ISO decorridas entre fromWeek e toWeek.
 * Ex.: diffIsoWeeks('2026-W52', '2027-W01') === 1.
 */
function isoWeekStartUtcMs(weekKey: string): number | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) return null;
  const isoYear = Number.parseInt(match[1], 10);
  const isoWeek = Number.parseInt(match[2], 10);
  if (!Number.isFinite(isoYear) || !Number.isFinite(isoWeek) || isoWeek < 1 || isoWeek > 53) {
    return null;
  }
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const week1Monday = new Date(jan4.getTime());
  week1Monday.setUTCDate(jan4.getUTCDate() - jan4Day + 1);
  week1Monday.setUTCDate(week1Monday.getUTCDate() + (isoWeek - 1) * 7);
  return week1Monday.getTime();
}

export function diffIsoWeeks(fromWeek: string, toWeek: string): number {
  const fromMs = isoWeekStartUtcMs(fromWeek);
  const toMs = isoWeekStartUtcMs(toWeek);
  if (fromMs === null || toMs === null) return 0;
  return Math.round((toMs - fromMs) / (7 * 86_400_000));
}

function createEmptyCadenceState(initialIsoWeek: string): WeeklyCadenceState {
  return {
    currentIsoWeek: initialIsoWeek,
    consecutiveWeeks: 0,
    bestWeeks: 0,
    graceUsedThisCycle: false,
  };
}

export function createDefaultDopamineProfile(
  referenceDate: ISODate = '2026-12-19',
): DopamineProfile {
  const isoWeek = getIsoWeekKey(referenceDate);
  return {
    intensity: 'cinematic',
    soundEnabled: false,
    hapticsEnabled: true,
    ambientMotionEnabled: true,
    savedFromImpulseTotalCents: 0,
    lastEventAtByKey: {},
    seenMilestones: [],
    milestoneRecords: [],
    pendingAchievements: [],
    cadenceByPillar: {
      weekly_care: createEmptyCadenceState(isoWeek),
      closing_ritual: createEmptyCadenceState(isoWeek),
      calm_spending: createEmptyCadenceState(isoWeek),
      reserve_growth: createEmptyCadenceState(isoWeek),
    },
  };
}

function isValidIntensity(value: unknown): value is DopamineIntensity {
  return value === 'cinematic' || value === 'calm' || value === 'minimal';
}

function sanitizeCadenceState(
  raw: unknown,
  fallbackWeek: string,
): WeeklyCadenceState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyCadenceState(fallbackWeek);
  }
  const obj = raw as Partial<WeeklyCadenceState>;
  const currentIsoWeek =
    typeof obj.currentIsoWeek === 'string' && /^\d{4}-W\d{2}$/.test(obj.currentIsoWeek)
      ? obj.currentIsoWeek
      : fallbackWeek;
  const consecutiveWeeks =
    typeof obj.consecutiveWeeks === 'number' && Number.isFinite(obj.consecutiveWeeks)
      ? Math.max(0, Math.floor(obj.consecutiveWeeks))
      : 0;
  const bestWeeks =
    typeof obj.bestWeeks === 'number' && Number.isFinite(obj.bestWeeks)
      ? Math.max(consecutiveWeeks, Math.floor(obj.bestWeeks))
      : consecutiveWeeks;
  return {
    currentIsoWeek,
    consecutiveWeeks,
    bestWeeks,
    graceUsedThisCycle: Boolean(obj.graceUsedThisCycle),
    ...(typeof obj.lastActiveIsoWeek === 'string' && /^\d{4}-W\d{2}$/.test(obj.lastActiveIsoWeek)
      ? { lastActiveIsoWeek: obj.lastActiveIsoWeek }
      : {}),
  };
}

/**
 * Normaliza perfis legados ou parciais preservando preferências e evitando NaN/null.
 */
export function normalizeDopamineProfile(
  raw: unknown,
  referenceDate: ISODate = '2026-12-19',
): DopamineProfile {
  const base = createDefaultDopamineProfile(referenceDate);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<DopamineProfile>;

  const lastEventAtByKey: Record<string, string> = {};
  if (obj.lastEventAtByKey && typeof obj.lastEventAtByKey === 'object') {
    for (const [k, v] of Object.entries(obj.lastEventAtByKey)) {
      if (typeof v === 'string' && safeTimestampMs(v) !== null) {
        lastEventAtByKey[k] = v;
      }
    }
  }

  const seenMilestones = Array.isArray(obj.seenMilestones)
    ? Array.from(
        new Set(obj.seenMilestones.filter((m): m is string => typeof m === 'string' && m.length > 0)),
      )
    : [];

  const milestoneRecords: DopamineMilestoneRecord[] = Array.isArray(obj.milestoneRecords)
    ? obj.milestoneRecords
        .filter(
          (r): r is DopamineMilestoneRecord =>
            Boolean(r) &&
            typeof r === 'object' &&
            typeof r.milestoneKey === 'string' &&
            typeof r.unlockedAtISO === 'string' &&
            typeof r.label === 'string',
        )
        .slice(0, MAX_MILESTONE_RECORDS)
    : [];

  const pendingAchievements: PendingAchievementItem[] = Array.isArray(
    obj.pendingAchievements,
  )
    ? obj.pendingAchievements
        .filter(
          (p): p is PendingAchievementItem =>
            Boolean(p) &&
            typeof p === 'object' &&
            typeof p.id === 'string' &&
            typeof p.title === 'string' &&
            typeof p.subtitle === 'string' &&
            typeof p.createdAtISO === 'string',
        )
        .slice(0, MAX_PENDING_ACHIEVEMENTS)
    : [];

  const fallbackWeek = getIsoWeekKey(referenceDate);
  const rawCadence = (obj.cadenceByPillar ?? {}) as Partial<
    Record<DopaminePillar, unknown>
  >;

  const cadenceByPillar = {
    weekly_care: sanitizeCadenceState(rawCadence.weekly_care, fallbackWeek),
    closing_ritual: sanitizeCadenceState(rawCadence.closing_ritual, fallbackWeek),
    calm_spending: sanitizeCadenceState(rawCadence.calm_spending, fallbackWeek),
    reserve_growth: sanitizeCadenceState(rawCadence.reserve_growth, fallbackWeek),
  };

  return {
    intensity: isValidIntensity(obj.intensity) ? obj.intensity : base.intensity,
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : false,
    hapticsEnabled: typeof obj.hapticsEnabled === 'boolean' ? obj.hapticsEnabled : true,
    ambientMotionEnabled:
      typeof obj.ambientMotionEnabled === 'boolean' ? obj.ambientMotionEnabled : true,
    savedFromImpulseTotalCents: safeNonNegativeCents(obj.savedFromImpulseTotalCents),
    ...(typeof obj.lastHighTierShownAtISO === 'string' &&
    safeTimestampMs(obj.lastHighTierShownAtISO) !== null
      ? { lastHighTierShownAtISO: obj.lastHighTierShownAtISO }
      : {}),
    lastEventAtByKey,
    seenMilestones,
    milestoneRecords,
    pendingAchievements,
    cadenceByPillar,
  };
}

export function resolveAmbientMood(params: {
  safeToSpendCents: Cents;
  isCleanSlate?: boolean;
  hasRecentMilestone?: boolean;
  isCareFocus?: boolean;
}): AmbientMoodKey {
  if (params.isCleanSlate) return 'morning_calm';
  if (typeof params.safeToSpendCents !== 'number' || !Number.isFinite(params.safeToSpendCents)) {
    return 'care_soft';
  }
  if (params.safeToSpendCents <= 0) return 'care_soft';
  if (params.hasRecentMilestone) return 'milestone_bloom';
  if (params.isCareFocus) return 'focus_amber';
  return 'balanced_glow';
}

/**
 * Avança a cadência semanal com Grace Window:
 * - Mesmo weekKey: idempotente (não infla contador).
 * - Próxima semana (diff === 1): incrementa sequência e reseta graceUsedThisCycle.
 * - Uma semana pulada (diff === 2) com graça ainda livre: mantém a sequência e marca graceUsedThisCycle = true.
 * - Duas ou mais semanas puladas (diff > 2 ou graça já usada): reinicia apenas consecutiveWeeks, NUNCA bestWeeks.
 */
export function advanceWeeklyCadence(
  state: WeeklyCadenceState,
  eventDate: ISODate | string,
): WeeklyCadenceState {
  const nextWeek = getIsoWeekKey(eventDate);

  if (!state.lastActiveIsoWeek) {
    const consecutiveWeeks = Math.max(1, state.consecutiveWeeks || 1);
    return {
      currentIsoWeek: nextWeek,
      lastActiveIsoWeek: nextWeek,
      consecutiveWeeks,
      bestWeeks: Math.max(state.bestWeeks, consecutiveWeeks),
      graceUsedThisCycle: false,
    };
  }

  const weekDiff = diffIsoWeeks(state.lastActiveIsoWeek, nextWeek);

  if (weekDiff <= 0) {
    return { ...state };
  }

  if (weekDiff === 1) {
    const consecutiveWeeks = state.consecutiveWeeks + 1;
    return {
      currentIsoWeek: nextWeek,
      lastActiveIsoWeek: nextWeek,
      consecutiveWeeks,
      bestWeeks: Math.max(state.bestWeeks, consecutiveWeeks),
      graceUsedThisCycle: false,
    };
  }

  if (weekDiff === 2 && !state.graceUsedThisCycle) {
    const consecutiveWeeks = Math.max(1, state.consecutiveWeeks);
    return {
      currentIsoWeek: nextWeek,
      lastActiveIsoWeek: nextWeek,
      consecutiveWeeks,
      bestWeeks: Math.max(state.bestWeeks, consecutiveWeeks),
      graceUsedThisCycle: true,
    };
  }

  // Reinicia apenas a sequência ativa; melhor marca histórica é inviolável.
  return {
    currentIsoWeek: nextWeek,
    lastActiveIsoWeek: nextWeek,
    consecutiveWeeks: 1,
    bestWeeks: Math.max(state.bestWeeks, 1),
    graceUsedThisCycle: false,
  };
}

function eventToPillar(event: DopamineEventType): DopaminePillar {
  switch (event) {
    case 'MONTHLY_CLOSING_COMPLETED':
      return 'closing_ritual';
    case 'QUARANTINE_STARTED':
    case 'QUARANTINE_DISCARDED':
    case 'QUARANTINE_APPROVED':
      return 'calm_spending';
    case 'SHIELD_MONTHS_UNLOCKED':
    case 'POT_GOAL_REACHED':
    case 'FIRE_MILESTONE_REACHED':
      return 'reserve_growth';
    default:
      return 'weekly_care';
  }
}

function baseSpecForEvent(
  event: DopamineEventType,
  ctx: DopamineContextSnapshot,
): {
  baseTier: DopamineTier;
  mascotMood: MascotMood;
  soundKey: DopamineSoundKey;
  hapticPattern: number[];
  copyTitle: string;
  copySubtitle: string;
} {
  const safeAmount = safeNonNegativeCents(ctx.amountCents);
  const label = ctx.label?.trim();

  switch (event) {
    case 'QUICK_LOG_ADDED':
      return {
        baseTier: 1,
        mascotMood: 'cloud_calm',
        soundKey: 'soft_tap',
        hapticPattern: [12],
        copyTitle: 'Salvo no extrato',
        copySubtitle: 'Seu Livre Hoje já está atualizado.',
      };
    case 'BILL_PAID':
      return {
        baseTier: 1,
        mascotMood: 'mint_spark',
        soundKey: 'coin_settle',
        hapticPattern: [15],
        copyTitle: label ? `${label} paga` : 'Conta marcada como paga',
        copySubtitle: 'Um item a menos na cabeça este mês.',
      };
    case 'SHIFT_REGISTERED':
      return {
        baseTier: 1,
        mascotMood: 'amber_focus',
        soundKey: 'soft_tap',
        hapticPattern: [14],
        copyTitle: 'Plantão registrado — aguardando cair',
        copySubtitle: 'Fica em previsão até o repasse entrar na conta.',
      };
    case 'SHIFT_RECEIVED':
      return {
        baseTier: 2,
        mascotMood: 'mint_spark',
        soundKey: 'coin_settle',
        hapticPattern: [16, 40, 22],
        copyTitle: 'Repasse entrou na conta',
        copySubtitle:
          safeAmount > 0
            ? `${formatBRL(safeAmount)} líquido já entrou no seu fluxo real.`
            : 'O imposto separado segue protegido fora do Livre Hoje.',
      };
    case 'QUARANTINE_STARTED':
      return {
        baseTier: 1,
        mascotMood: 'violet_zen',
        soundKey: 'shutter_warm',
        hapticPattern: [14],
        copyTitle: 'Esfriando por 48h',
        copySubtitle: 'Boa pausa. A gente pergunta de novo em dois dias.',
      };
    case 'QUARANTINE_DISCARDED':
      return {
        baseTier: 2,
        mascotMood: 'lime_cheer',
        soundKey: 'chime_milestone',
        hapticPattern: [18, 35, 24],
        copyTitle: 'Boa! Você poupou esse dinheiro',
        copySubtitle:
          safeAmount > 0
            ? `${formatBRL(safeAmount)} continuam com você e somados às suas pausas.`
            : 'Menos impulso, mais calma para o que importa.',
      };
    case 'QUARANTINE_APPROVED':
      return {
        baseTier: 1,
        mascotMood: 'cloud_calm',
        soundKey: 'soft_tap',
        hapticPattern: [12],
        copyTitle: 'Compra decidida com calma',
        copySubtitle: 'Passou pela pausa de 48h e entrou no plano.',
      };
    case 'BANK_RECONCILED':
      return {
        baseTier: 2,
        mascotMood: 'mint_spark',
        soundKey: 'coin_settle',
        hapticPattern: [15, 30, 18],
        copyTitle: 'Saldo batendo com o banco',
        copySubtitle: 'Seu Livre Hoje voltou a refletir a vida real.',
      };
    case 'MONTHLY_CLOSING_COMPLETED':
      return {
        baseTier: 3,
        mascotMood: 'lime_cheer',
        soundKey: 'cinema_chord',
        hapticPattern: [22, 45, 28, 45, 36],
        copyTitle: 'Mês fechado com tranquilidade',
        copySubtitle: 'O próximo ciclo já começa organizado e sem ruído.',
      };
    case 'SHIELD_MONTHS_UNLOCKED':
      return {
        baseTier: 3,
        mascotMood: 'violet_zen',
        soundKey: 'cinema_chord',
        hapticPattern: [24, 50, 32],
        copyTitle: label ? `Escudo: ${label}` : 'Novo patamar de escudo',
        copySubtitle: 'Mais fôlego real pronto para imprevistos.',
      };
    case 'POT_GOAL_REACHED':
      return {
        baseTier: 3,
        mascotMood: 'lime_cheer',
        soundKey: 'cinema_chord',
        hapticPattern: [20, 40, 26, 40, 34],
        copyTitle: label ? `Meta alcançada: ${label}` : 'Pote chegou no alvo',
        copySubtitle: 'Constância tranquila deu resultado.',
      };
    case 'FIRE_MILESTONE_REACHED':
      return {
        baseTier: 3,
        mascotMood: 'violet_zen',
        soundKey: 'cinema_chord',
        hapticPattern: [24, 50, 32, 50, 40],
        copyTitle: label ? `Marco de liberdade: ${label}` : 'Novo marco de independência',
        copySubtitle: 'O tempo começa a trabalhar com mais leveza a seu favor.',
      };
  }
}

function channelForTier(tier: DopamineTier): DopamineChannel {
  switch (tier) {
    case 0:
      return 'silent';
    case 1:
      return 'micro';
    case 2:
      return 'card';
    case 3:
      return 'cinema_reserved';
  }
}

function pruneEventTimestamps(
  map: Record<string, string>,
): Record<string, string> {
  const entries = Object.entries(map);
  if (entries.length <= MAX_EVENT_TIMESTAMP_KEYS) return map;
  entries.sort((a, b) => (safeTimestampMs(b[1]) ?? 0) - (safeTimestampMs(a[1]) ?? 0));
  return Object.fromEntries(entries.slice(0, MAX_EVENT_TIMESTAMP_KEYS));
}

function cloneProfile(profile: DopamineProfile): DopamineProfile {
  return {
    ...profile,
    lastEventAtByKey: { ...profile.lastEventAtByKey },
    seenMilestones: [...profile.seenMilestones],
    milestoneRecords: profile.milestoneRecords.map((r) => ({ ...r })),
    pendingAchievements: profile.pendingAchievements.map((p) => ({ ...p })),
    cadenceByPillar: {
      weekly_care: { ...profile.cadenceByPillar.weekly_care },
      closing_ritual: { ...profile.cadenceByPillar.closing_ritual },
      calm_spending: { ...profile.cadenceByPillar.calm_spending },
      reserve_growth: { ...profile.cadenceByPillar.reserve_growth },
    },
  };
}

/**
 * Avalia um evento de domínio e decide tier, canal, tom, som, háptica e próximo perfil.
 */
export function evaluateDopamineEvent(
  event: DopamineEventType,
  ctx: DopamineContextSnapshot,
  currentProfile: DopamineProfile,
): DopamineDecision {
  const safeProfile = cloneProfile(normalizeDopamineProfile(currentProfile, ctx.referenceDate));
  const nowMs = safeTimestampMs(ctx.nowISO) ?? Date.parse('2026-12-19T12:00:00Z');
  const eventKey = `${event}:${ctx.entityId ?? ctx.milestoneKey ?? 'global'}`;
  const lastSameMs = safeTimestampMs(safeProfile.lastEventAtByKey[eventKey]);
  const lastAnyMs = Object.values(safeProfile.lastEventAtByKey)
    .map((iso) => safeTimestampMs(iso))
    .filter((v): v is number => v !== null)
    .reduce((max, v) => Math.max(max, v), -1);

  const safeToSpendFinite =
    typeof ctx.safeToSpendCents === 'number' && Number.isFinite(ctx.safeToSpendCents)
      ? ctx.safeToSpendCents
      : 0;
  const isTightBudget = safeToSpendFinite <= 0;
  const spec = baseSpecForEvent(event, ctx);
  const ambientBase = resolveAmbientMood({
    safeToSpendCents: safeToSpendFinite,
    isCleanSlate: ctx.isCleanSlate,
    hasRecentMilestone: spec.baseTier >= 3 && !isTightBudget,
  });

  // Helper para saída com som/háptica respeitando preferências.
  const gateOutput = (soundKey: DopamineSoundKey, hapticPattern: number[]) => ({
    soundKey: safeProfile.soundEnabled ? soundKey : ('none' as DopamineSoundKey),
    hapticPattern: safeProfile.hapticsEnabled ? hapticPattern : [],
  });

  // Regra 1: Isolamento de perfil — eventos médicos nunca disparam fora do modo médico.
  if (MEDICAL_ONLY_EVENTS.has(event) && ctx.profileMode !== 'medical_shift') {
    const out = gateOutput('none', []);
    return {
      tier: 0,
      channel: 'silent',
      ambientMood: ambientBase,
      mascotMood: 'cloud_calm',
      ...out,
      copyTitle: 'Registro salvo',
      copySubtitle: 'Acompanhamento mantido no seu perfil atual.',
      blockedReason: 'profile_filtered',
      nextProfile: safeProfile,
    };
  }

  // Regra 2: Clean Slate — nunca celebração pesada ou cobrança em conta vazia.
  if (ctx.isCleanSlate && spec.baseTier >= 2) {
    safeProfile.lastEventAtByKey[eventKey] = ctx.nowISO;
    safeProfile.lastEventAtByKey = pruneEventTimestamps(safeProfile.lastEventAtByKey);
    const out = gateOutput('none', []);
    return {
      tier: 0,
      channel: 'silent',
      ambientMood: 'morning_calm',
      mascotMood: 'cloud_calm',
      ...out,
      copyTitle: spec.copyTitle,
      copySubtitle: 'Adicione seu primeiro mês quando estiver pronto.',
      blockedReason: 'clean_slate',
      nextProfile: safeProfile,
    };
  }

  // Regra 3: Anti-rajada global (<600ms) ou mesmo evento+entidade (<12h).
  const isGlobalBurst = lastAnyMs > 0 && nowMs - lastAnyMs >= 0 && nowMs - lastAnyMs < ANTI_BURST_GLOBAL_MS;
  const isSameBurst =
    lastSameMs !== null && nowMs - lastSameMs >= 0 && nowMs - lastSameMs < ANTI_BURST_DUPLICATE_MS;
  if (isGlobalBurst || isSameBurst) {
    const out = gateOutput('none', []);
    return {
      tier: 0,
      channel: 'silent',
      ambientMood: ambientBase,
      mascotMood: 'cloud_calm',
      ...out,
      copyTitle: spec.copyTitle,
      copySubtitle: 'Registro já contabilizado sem repetir o aviso.',
      blockedReason: 'anti_burst',
      nextProfile: safeProfile,
    };
  }

  // Regra 4: Honestidade de plantão — plantão não recebido jamais vira festa de caixa.
  if (event === 'SHIFT_REGISTERED' || (event === 'SHIFT_RECEIVED' && ctx.isPendingShift)) {
    const pillar = eventToPillar('SHIFT_REGISTERED');
    safeProfile.cadenceByPillar[pillar] = advanceWeeklyCadence(
      safeProfile.cadenceByPillar[pillar],
      ctx.referenceDate,
    );
    safeProfile.lastEventAtByKey[eventKey] = ctx.nowISO;
    safeProfile.lastEventAtByKey = pruneEventTimestamps(safeProfile.lastEventAtByKey);
    const shiftTier: DopamineTier =
      isTightBudget || safeProfile.intensity === 'minimal' ? 0 : 1;
    const out = gateOutput(shiftTier > 0 ? 'soft_tap' : 'none', shiftTier > 0 ? [12] : []);
    return {
      tier: shiftTier,
      channel: channelForTier(shiftTier),
      ambientMood: isTightBudget ? 'care_soft' : 'focus_amber',
      mascotMood: 'amber_focus',
      ...out,
      copyTitle: 'Plantão registrado — aguardando cair',
      copySubtitle: 'Só entra no Livre Hoje depois que o repasse cair na conta.',
      blockedReason: event === 'SHIFT_RECEIVED' ? 'unreceived_shift' : undefined,
      nextProfile: safeProfile,
    };
  }

  // Deduplicação de marcos únicos (seenMilestones).
  if (
    ctx.milestoneKey &&
    spec.baseTier >= 2 &&
    safeProfile.seenMilestones.includes(ctx.milestoneKey)
  ) {
    const out = gateOutput('none', []);
    return {
      tier: 0,
      channel: 'silent',
      ambientMood: ambientBase,
      mascotMood: 'cloud_calm',
      ...out,
      copyTitle: spec.copyTitle,
      copySubtitle: 'Esse marco já está guardado nas suas conquistas.',
      blockedReason: 'duplicate_milestone',
      nextProfile: safeProfile,
    };
  }

  // Contabiliza economia anti-impulso quando uma pausa de 48h é descartada.
  const savedDeltaCents =
    event === 'QUARANTINE_DISCARDED' ? safeNonNegativeCents(ctx.amountCents) : 0;
  if (savedDeltaCents > 0) {
    safeProfile.savedFromImpulseTotalCents =
      safeNonNegativeCents(safeProfile.savedFromImpulseTotalCents) + savedDeltaCents;
  }

  // Atualiza cadência semanal do pilar correspondente.
  const pillar = eventToPillar(event);
  safeProfile.cadenceByPillar[pillar] = advanceWeeklyCadence(
    safeProfile.cadenceByPillar[pillar],
    ctx.referenceDate,
  );
  safeProfile.lastEventAtByKey[eventKey] = ctx.nowISO;
  safeProfile.lastEventAtByKey = pruneEventTimestamps(safeProfile.lastEventAtByKey);

  // Regra 5: Trava ética com orçamento apertado (safeToSpend <= 0).
  // Rebaixa para tier 0/1, tom calmo/acolhedor, sem confete e sem culpa.
  if (isTightBudget) {
    const tightTier: DopamineTier =
      event === 'QUARANTINE_DISCARDED' && safeProfile.intensity !== 'minimal' ? 1 : 0;
    const out = gateOutput(tightTier > 0 ? 'soft_tap' : 'none', tightTier > 0 ? [12] : []);
    return {
      tier: tightTier,
      channel: channelForTier(tightTier),
      ambientMood: 'care_soft',
      mascotMood: 'coral_care',
      ...out,
      copyTitle:
        event === 'QUARANTINE_DISCARDED'
          ? 'Boa pausa para proteger o mês'
          : 'Mês apertado — um passo de cada vez',
      copySubtitle:
        event === 'QUARANTINE_DISCARDED' && savedDeltaCents > 0
          ? `${formatBRL(savedDeltaCents)} preservados enquanto o caixa respira.`
          : 'Ação registrada com calma. Que tal revisar o que vence nos próximos dias?',
      blockedReason: 'tight_budget',
      nextProfile: safeProfile,
    };
  }

  // Regra 6: Cooldown de 24h para eventos de alto tier (>= 2).
  // Evento não se perde: é guardado na Bandeja de Conquistas (pendingAchievements).
  const lastHighMs = safeTimestampMs(safeProfile.lastHighTierShownAtISO);
  const inHighCooldown =
    spec.baseTier >= 2 &&
    lastHighMs !== null &&
    nowMs - lastHighMs >= 0 &&
    nowMs - lastHighMs < COOLDOWN_HIGH_TIER_MS;

  if (inHighCooldown) {
    const trayItem: PendingAchievementItem = {
      id: `ach_${event.toLowerCase()}_${ctx.milestoneKey ?? ctx.entityId ?? nowMs}`,
      eventType: event,
      title: spec.copyTitle,
      subtitle: spec.copySubtitle,
      tier: spec.baseTier,
      createdAtISO: ctx.nowISO,
      ...(ctx.milestoneKey ? { milestoneKey: ctx.milestoneKey } : {}),
      ...(savedDeltaCents > 0 ? { savedDeltaCents } : {}),
    };
    safeProfile.pendingAchievements = [
      trayItem,
      ...safeProfile.pendingAchievements.filter((item) => item.id !== trayItem.id),
    ].slice(0, MAX_PENDING_ACHIEVEMENTS);

    if (ctx.milestoneKey && !safeProfile.seenMilestones.includes(ctx.milestoneKey)) {
      safeProfile.seenMilestones.push(ctx.milestoneKey);
      safeProfile.milestoneRecords = [
        {
          milestoneKey: ctx.milestoneKey,
          eventType: event,
          unlockedAtISO: ctx.nowISO,
          label: ctx.label?.trim() || spec.copyTitle,
          tier: spec.baseTier,
        },
        ...safeProfile.milestoneRecords,
      ].slice(0, MAX_MILESTONE_RECORDS);
    }

    const out = gateOutput('none', []);
    return {
      tier: 0,
      channel: 'tray',
      ambientMood: ambientBase,
      mascotMood: 'cloud_calm',
      ...out,
      copyTitle: spec.copyTitle,
      copySubtitle: 'Guardado na Bandeja de Conquistas para ver com calma depois.',
      blockedReason: 'cooldown_24h',
      nextProfile: safeProfile,
    };
  }

  // Marca marco único como visto e registra timestamp de alto tier quando aplicável.
  if (ctx.milestoneKey && spec.baseTier >= 2) {
    safeProfile.seenMilestones.push(ctx.milestoneKey);
    safeProfile.milestoneRecords = [
      {
        milestoneKey: ctx.milestoneKey,
        eventType: event,
        unlockedAtISO: ctx.nowISO,
        label: ctx.label?.trim() || spec.copyTitle,
        tier: spec.baseTier,
      },
      ...safeProfile.milestoneRecords,
    ].slice(0, MAX_MILESTONE_RECORDS);
  }

  // Regra 7: Preferência de intensidade.
  let finalTier: DopamineTier = spec.baseTier;
  let blockedReason: DopamineDecision['blockedReason'];

  if (safeProfile.intensity === 'minimal') {
    finalTier = 0;
    if (spec.baseTier > 0) blockedReason = 'intensity_minimal';
  } else if (safeProfile.intensity === 'calm') {
    if (spec.baseTier === 3) finalTier = 2;
    else if (spec.baseTier === 2) finalTier = 2;
    else finalTier = spec.baseTier;
  }

  // Se o evento final exibido for de alto tier (>= 2), abre janela de cooldown de 24h.
  if (finalTier >= 2) {
    safeProfile.lastHighTierShownAtISO = ctx.nowISO;
  }

  const out = gateOutput(
    finalTier > 0 ? spec.soundKey : 'none',
    finalTier > 0 ? spec.hapticPattern : [],
  );

  return {
    tier: finalTier,
    channel: channelForTier(finalTier),
    ambientMood: ambientBase,
    mascotMood: finalTier === 0 ? 'cloud_calm' : spec.mascotMood,
    ...out,
    copyTitle: spec.copyTitle,
    copySubtitle: spec.copySubtitle,
    ...(blockedReason ? { blockedReason } : {}),
    nextProfile: safeProfile,
  };
}

/**
 * Resumo humano em português para a economia acumulada das pausas de 48h.
 */
export function formatImpulseSavingsSummary(totalCents: Cents): string {
  const safe = safeNonNegativeCents(totalCents);
  if (safe === 0) return 'Nenhuma compra pausada e descartada ainda';
  return `${formatBRL(safe)} preservados com pausas de 48h`;
}

/**
 * Lista auxiliar dos pilares para UI e testes.
 */
export function listDopaminePillars(): DopaminePillar[] {
  return [...ALL_PILLARS];
}
