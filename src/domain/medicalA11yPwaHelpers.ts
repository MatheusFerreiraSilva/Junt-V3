/**
 * Helpers puros — Etapa V3-15 (Modo Médico, Acessibilidade Avançada e Polimento PWA Offline / Fila sob Demanda).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero React, zero DOM obrigatório (compatível com Node/browser sem jsdom).
 * - Centavos inteiros (Cents), pesos/alíquotas em basis points (Bps), datas locais AAAA-MM-DD.
 * - Zero NaN, zero Infinity, zero -0 e zero mutação das entradas (Object.freeze-safe).
 * - Modo Médico sempre retorna `enabled: false` e zero texto médico fora de `profileMode === 'medical_shift'`.
 * - Plantões futuros/abertos/atrasados/parciais/contestados têm impacto EXATAMENTE 0 no Livre Hoje.
 */

import type {
  CareerCost,
  Household,
  MedicalShift,
  MonthKey,
  ProfileMode,
  ViewScope,
} from '../types/finance';
import { calculateMedicalCareerBreakEven } from './careerCostEngine';
import { resolveShiftReceivableState } from './payerReliabilityEngine';
import { summarizeMedicalShiftsForMonth } from './shiftsEngine';

export const A11Y_PREFS_STORAGE_KEY = 'junto_a11y_prefs_v1' as const;
export const SW_CACHE_VERSION = 'junto-v1.0.2' as const;
export const MAX_OFFLINE_QUEUE_ITEMS = 50 as const;

export const SW_BYPASS_HOSTS: readonly string[] = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseio.com',
  'generativelanguage.googleapis.com',
] as const;

export type A11yFontScale = 'normal' | 'comfortable' | 'large';
export type A11yMotionOverride = 'system' | 'reduce' | 'full';

export interface A11yPreferences {
  highContrast: boolean;
  fontScale: A11yFontScale;
  motionOverride: A11yMotionOverride;
  focusHighlightStrong: boolean;
}

export const DEFAULT_A11Y_PREFERENCES: Readonly<A11yPreferences> = Object.freeze({
  highContrast: false,
  fontScale: 'normal',
  motionOverride: 'system',
  focusHighlightStrong: false,
});

export interface OfflineQueueLikeEntry {
  householdId: string;
  queuedAt: string;
  snapshot?: unknown;
}

export interface CompactOfflineQueueResult<T extends OfflineQueueLikeEntry> {
  entries: T[];
  inputCount: number;
  keptCount: number;
  compactedCount: number;
  droppedCount: number;
  reachedLimit: boolean;
}

export type SwLifecycleState =
  | 'unsupported'
  | 'active'
  | 'waiting_update'
  | 'offline_ready';

export interface SwStatusView {
  state: SwLifecycleState;
  badgeLabel: string;
  title: string;
  detail: string;
  canApplyUpdate: boolean;
}

export interface OfflineQueueStatusView {
  shouldShowBanner: boolean;
  tone: 'calm' | 'attention' | 'update';
  badgeLabel: string;
  title: string;
  detail: string;
  pendingCount: number;
  hasDuplicates: boolean;
  canCompact: boolean;
  canApplyUpdate: boolean;
}

export interface MedicalReadinessSummary {
  enabled: boolean;
  profileMode: ProfileMode;
  targetMonth: MonthKey;
  todayLocal: string;
  safeToSpendImpactCents: 0;
  receivedNetCents: number;
  openReceivablesCents: number;
  scheduledCount: number;
  awaitingPayoutCount: number;
  overdueCount: number;
  partialCount: number;
  taxReserveVaultCents: number;
  taxReserveRatioBps: number;
  breakEvenShiftsNeeded: number;
  monthlyCareerCostCents: number;
  headline: string;
  detail: string;
}

export const MEDICAL_A11Y_PWA_COPY = Object.freeze({
  a11ySectionTitle: 'Acessibilidade e leitura',
  a11ySectionSubtitle:
    'Contraste, tamanho do texto, foco de teclado e ritmo de movimento neste aparelho',
  highContrastLabel: 'Alto contraste',
  highContrastHint: 'Reforça bordas e leitura em telas claras ou escuras',
  focusStrongLabel: 'Contorno de foco reforçado',
  focusStrongHint: 'Facilita navegar com teclado (Tab e setas)',
  fontScaleLabel: 'Tamanho do texto',
  motionLabel: 'Movimento e animações',
  pwaSectionTitle: 'Uso offline e fila de sincronização',
  pwaSectionSubtitle:
    'Tudo fica salvo neste aparelho primeiro e sobe quando houver conexão',
  onlineLabel: 'Conectado',
  offlineLabel: 'Sem internet · modo offline',
  queueEmptyTitle: 'Tudo em dia neste aparelho',
  queueEmptyDetail: 'Nenhuma alteração aguardando internet no momento.',
  queueCompactAction: 'Organizar fila',
  updateActionLabel: 'Atualizar com calma',
  medicalBannerTitle: 'Resumo rápido do modo médico',
  medicalOutsideCashNote:
    'Valores a receber ficam fora do Livre Hoje até entrarem na conta.',
});

function cleanNonNegInt(n: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n) || Number.isNaN(n)) return 0;
  const rounded = Math.round(n);
  return rounded <= 0 ? 0 : rounded;
}

function clampBps(bps: number): number {
  if (!Number.isFinite(bps) || Number.isNaN(bps)) return 0;
  const rounded = Math.round(bps);
  if (rounded <= 0) return 0;
  if (rounded >= 10_000) return 10_000;
  return rounded;
}

export function isValidLocalDateStrict(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth =
    month === 2
      ? isLeap
        ? 29
        : 28
      : [4, 6, 9, 11].includes(month)
        ? 30
        : 31;
  return day <= daysInMonth;
}

function extractSortableTimestamp(raw: string): number {
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (isValidLocalDateStrict(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Normaliza preferências de acessibilidade garantindo defaults seguros.
 */
export function normalizeA11yPreferences(raw: unknown): A11yPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_A11Y_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  const fontScale: A11yFontScale =
    obj.fontScale === 'comfortable' || obj.fontScale === 'large'
      ? obj.fontScale
      : 'normal';
  const motionOverride: A11yMotionOverride =
    obj.motionOverride === 'reduce' || obj.motionOverride === 'full'
      ? obj.motionOverride
      : 'system';

  return {
    highContrast: obj.highContrast === true,
    fontScale,
    motionOverride,
    focusHighlightStrong: obj.focusHighlightStrong === true,
  };
}

export function readA11yPreferences(
  storage?: Pick<Storage, 'getItem'> | null,
): A11yPreferences {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage;
            } catch {
              return null;
            }
          })()
        : null;
  if (!target) return { ...DEFAULT_A11Y_PREFERENCES };
  try {
    const raw = target.getItem(A11Y_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_A11Y_PREFERENCES };
    return normalizeA11yPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_A11Y_PREFERENCES };
  }
}

export function saveA11yPreferences(
  prefs: A11yPreferences,
  storage?: Pick<Storage, 'setItem'> | null,
): boolean {
  const normalized = normalizeA11yPreferences(prefs);
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage;
            } catch {
              return null;
            }
          })()
        : null;
  if (!target) return false;
  try {
    target.setItem(A11Y_PREFS_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Preferência explícita do sistema (`prefers-reduced-motion: reduce`) sempre vence.
 */
export function resolveEffectiveMotionMode(
  osPrefersReducedMotion: boolean,
  appOverride: A11yMotionOverride,
): 'reduce' | 'full' {
  if (osPrefersReducedMotion) return 'reduce';
  return appOverride === 'reduce' ? 'reduce' : 'full';
}

export function buildA11yDocumentAttributes(
  prefs: A11yPreferences,
): Record<string, string> {
  const n = normalizeA11yPreferences(prefs);
  return {
    'data-a11y-contrast': n.highContrast ? 'high' : 'normal',
    'data-a11y-scale': n.fontScale,
    'data-a11y-focus': n.focusHighlightStrong ? 'strong' : 'normal',
    'data-a11y-motion': n.motionOverride,
  };
}

export function applyA11yDocumentAttributes(
  prefs: A11yPreferences,
  rootElement?: Pick<HTMLElement, 'setAttribute'> | null,
): void {
  const el =
    rootElement !== undefined
      ? rootElement
      : typeof document !== 'undefined'
        ? document.documentElement
        : null;
  if (!el) return;
  const attrs = buildA11yDocumentAttributes(prefs);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

export function getA11yPrefSummaryLabel(prefs: A11yPreferences): string {
  const active: string[] = [];
  if (prefs.highContrast) active.push('Alto contraste');
  if (prefs.fontScale === 'comfortable') active.push('Texto confortável');
  if (prefs.fontScale === 'large') active.push('Texto grande');
  if (prefs.motionOverride === 'reduce') active.push('Movimento reduzido');
  if (prefs.focusHighlightStrong) active.push('Foco reforçado');
  return active.length > 0 ? active.join(' · ') : 'Padrão do sistema';
}

/**
 * Política espelhada de `public/sw.js` para validação pura e testes determinísticos.
 */
export function shouldBypassSwRequestPolicy(input: {
  method: string;
  hasAuthorization: boolean;
  urlOrigin: string;
  selfOrigin: string;
  hostname: string;
}): boolean {
  if (input.method.toUpperCase() !== 'GET') return true;
  if (input.hasAuthorization) return true;
  if (input.urlOrigin !== input.selfOrigin) return true;
  const host = input.hostname.trim().toLowerCase();
  return SW_BYPASS_HOSTS.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}

export function isCacheableViteAssetPath(pathname: string): boolean {
  return (
    typeof pathname === 'string' &&
    pathname.startsWith('/assets/') &&
    (pathname.endsWith('.js') || pathname.endsWith('.css'))
  );
}

/**
 * Compacta a fila offline deduplicando por `householdId` (mantém a entrada mais recente)
 * e respeitando o limite máximo `MAX_OFFLINE_QUEUE_ITEMS`, sem mutar a entrada.
 */
export function compactOfflineQueueEntries<T extends OfflineQueueLikeEntry>(
  rawEntries: readonly T[],
  maxItems: number = MAX_OFFLINE_QUEUE_ITEMS,
): CompactOfflineQueueResult<T> {
  const safeMax = Math.max(1, Math.floor(Number.isFinite(maxItems) ? maxItems : MAX_OFFLINE_QUEUE_ITEMS));
  const inputCount = rawEntries.length;
  const validByKey = new Map<string, { entry: T; ts: number; idx: number }>();
  let droppedInvalid = 0;

  rawEntries.forEach((entry, idx) => {
    const key = typeof entry?.householdId === 'string' ? entry.householdId.trim() : '';
    if (!key) {
      droppedInvalid += 1;
      return;
    }
    const ts = extractSortableTimestamp(entry.queuedAt);
    const prev = validByKey.get(key);
    if (!prev || ts > prev.ts || (ts === prev.ts && idx > prev.idx)) {
      validByKey.set(key, { entry, ts, idx });
    }
  });

  const deduped = Array.from(validByKey.values()).sort((a, b) => a.ts - b.ts || a.idx - b.idx);
  const compactedCount = Math.max(0, inputCount - droppedInvalid - deduped.length);
  const overflowCount = Math.max(0, deduped.length - safeMax);
  const sliced = overflowCount > 0 ? deduped.slice(deduped.length - safeMax) : deduped;

  return {
    entries: sliced.map((item) => item.entry),
    inputCount,
    keptCount: sliced.length,
    compactedCount,
    droppedCount: droppedInvalid + overflowCount,
    reachedLimit: deduped.length >= safeMax,
  };
}

export function evaluateSwUpdateState(input: {
  supported: boolean;
  isOnline: boolean;
  hasWaitingWorker: boolean;
  hasActiveController: boolean;
}): SwStatusView {
  if (!input.supported) {
    return {
      state: 'unsupported',
      badgeLabel: 'Modo local',
      title: 'Cache offline indisponível neste navegador',
      detail: 'Seus registros continuam salvos localmente neste aparelho.',
      canApplyUpdate: false,
    };
  }
  if (input.hasWaitingWorker) {
    return {
      state: 'waiting_update',
      badgeLabel: 'Atualização pronta',
      title: 'Nova versão do Juntô disponível',
      detail: 'Toque para atualizar com calma sem perder o que está salvo.',
      canApplyUpdate: true,
    };
  }
  if (!input.isOnline) {
    return {
      state: 'offline_ready',
      badgeLabel: 'Offline ativo',
      title: 'Operando sem internet',
      detail: 'Você pode consultar e registrar normalmente; tudo fica guardado aqui.',
      canApplyUpdate: false,
    };
  }
  return {
    state: 'active',
    badgeLabel: input.hasActiveController ? 'Pronto offline' : 'Ativo',
    title: input.hasActiveController
      ? 'Versão offline pronta'
      : 'Pronto para salvar neste aparelho',
    detail: 'Arquivos principais preparados para abrir mesmo sem sinal.',
    canApplyUpdate: false,
  };
}

export function buildOfflineQueueStatusView<T extends OfflineQueueLikeEntry>(input: {
  isOnline: boolean;
  queueEntries: readonly T[];
  swState: SwStatusView;
}): OfflineQueueStatusView {
  const compacted = compactOfflineQueueEntries(input.queueEntries);
  const pendingCount = input.queueEntries.length;
  const hasDuplicates = compacted.compactedCount > 0;
  const canApplyUpdate = input.swState.canApplyUpdate;

  if (canApplyUpdate) {
    return {
      shouldShowBanner: true,
      tone: 'update',
      badgeLabel: 'Atualização pronta',
      title: input.swState.title,
      detail: input.swState.detail,
      pendingCount,
      hasDuplicates,
      canCompact: hasDuplicates,
      canApplyUpdate: true,
    };
  }

  if (!input.isOnline) {
    const queueText =
      pendingCount > 0
        ? `${pendingCount} registro(s) aguardando conexão para sincronizar.`
        : 'Seus dados seguem seguros neste aparelho até o sinal voltar.';
    return {
      shouldShowBanner: true,
      tone: 'attention',
      badgeLabel: 'Sem internet',
      title: 'Modo offline ativo',
      detail: queueText,
      pendingCount,
      hasDuplicates,
      canCompact: hasDuplicates,
      canApplyUpdate: false,
    };
  }

  if (pendingCount > 0) {
    return {
      shouldShowBanner: true,
      tone: 'attention',
      badgeLabel: `${pendingCount} na fila`,
      title:
        pendingCount === 1
          ? '1 alteração aguardando envio'
          : `${pendingCount} alterações aguardando envio`,
      detail: hasDuplicates
        ? 'Há cópias antigas na fila. Você pode organizar para manter só a mais recente.'
        : 'Elas serão enviadas automaticamente quando a conexão estabilizar.',
      pendingCount,
      hasDuplicates,
      canCompact: hasDuplicates,
      canApplyUpdate: false,
    };
  }

  return {
    shouldShowBanner: false,
    tone: 'calm',
    badgeLabel: 'Tudo em dia',
    title: MEDICAL_A11Y_PWA_COPY.queueEmptyTitle,
    detail: MEDICAL_A11Y_PWA_COPY.queueEmptyDetail,
    pendingCount: 0,
    hasDuplicates: false,
    canCompact: false,
    canApplyUpdate: false,
  };
}

/**
 * Interpreta o parâmetro `?action=` do manifesto PWA (`/?action=omni`).
 */
export function parseManifestShortcutAction(search: string): 'omni' | null {
  if (typeof search !== 'string' || !search) return null;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const action = (params.get('action') ?? '').trim().toLowerCase();
    return action === 'omni' ? 'omni' : null;
  } catch {
    return null;
  }
}

/**
 * Resumo operacional enxuto e somente leitura para o Modo Médico.
 * Nunca expõe termos médicos nem números em outros perfis (`enabled: false`).
 * Nunca soma valores a receber no Livre Hoje (`safeToSpendImpactCents: 0`).
 */
export function buildMedicalReadinessSummary(input: {
  household: Household;
  shifts: readonly MedicalShift[];
  careerCosts: readonly CareerCost[];
  targetMonth: MonthKey;
  todayLocal: string;
  scope?: ViewScope;
}): MedicalReadinessSummary {
  const { household, shifts, careerCosts, targetMonth } = input;
  const todayLocal = isValidLocalDateStrict(input.todayLocal)
    ? input.todayLocal
    : '2026-12-21';

  if (household.profileMode !== 'medical_shift') {
    return {
      enabled: false,
      profileMode: household.profileMode,
      targetMonth,
      todayLocal,
      safeToSpendImpactCents: 0,
      receivedNetCents: 0,
      openReceivablesCents: 0,
      scheduledCount: 0,
      awaitingPayoutCount: 0,
      overdueCount: 0,
      partialCount: 0,
      taxReserveVaultCents: 0,
      taxReserveRatioBps: 0,
      breakEvenShiftsNeeded: 0,
      monthlyCareerCostCents: 0,
      headline: 'Modo padrão ativo',
      detail: 'Recursos específicos ficam ocultos neste perfil.',
    };
  }

  const scope = input.scope ?? 'couple';
  const summary = summarizeMedicalShiftsForMonth({
    shifts: [...shifts],
    targetMonth,
    scope,
    household,
  });
  const breakEven = calculateMedicalCareerBreakEven({
    careerCosts: [...careerCosts],
    shifts: [...shifts],
    targetMonth,
    scope,
    household,
  });

  let overdueCount = 0;
  let partialCount = 0;
  let openReceivablesCents = 0;

  for (const shift of shifts) {
    const rec = resolveShiftReceivableState(shift, todayLocal);
    if (
      rec.bucket === 'cancelled' ||
      rec.bucket === 'paid_on_time' ||
      rec.bucket === 'paid_late'
    ) {
      continue;
    }
    if (rec.receivedCents > 0 && rec.remainingCents > 0) {
      partialCount += 1;
    }
    if (shift.status === 'completed_pending' && rec.remainingCents > 0) {
      openReceivablesCents += cleanNonNegInt(rec.remainingCents);
      if (rec.isOverdue) {
        overdueCount += 1;
      }
    }
  }

  const taxReserveVaultCents = cleanNonNegInt(summary.taxVaultLockedCents);
  const taxDenom = cleanNonNegInt(summary.receivedNetCents) + taxReserveVaultCents;
  const taxReserveRatioBps =
    taxDenom > 0 ? clampBps((taxReserveVaultCents * 10_000) / taxDenom) : 0;

  const headline =
    overdueCount > 0
      ? `${overdueCount} repasse(s) em atraso para conferir`
      : summary.pendingReceivableCount > 0
        ? `${summary.pendingReceivableCount} plantão(ões) aguardando repasse`
        : 'Escala e repasses em dia';

  const detail =
    overdueCount > 0
      ? 'Confira a aba Pagadores e atrasos. Nada em aberto entra no Livre Hoje.'
      : MEDICAL_A11Y_PWA_COPY.medicalOutsideCashNote;

  return {
    enabled: true,
    profileMode: household.profileMode,
    targetMonth,
    todayLocal,
    safeToSpendImpactCents: 0,
    receivedNetCents: cleanNonNegInt(summary.receivedNetCents),
    openReceivablesCents: cleanNonNegInt(openReceivablesCents),
    scheduledCount: cleanNonNegInt(summary.scheduledCount),
    awaitingPayoutCount: cleanNonNegInt(summary.pendingReceivableCount),
    overdueCount,
    partialCount,
    taxReserveVaultCents,
    taxReserveRatioBps,
    breakEvenShiftsNeeded: cleanNonNegInt(breakEven.minimumShiftsPerMonth),
    monthlyCareerCostCents: cleanNonNegInt(breakEven.totalMonthlyCareerCostCents),
    headline,
    detail,
  };
}
