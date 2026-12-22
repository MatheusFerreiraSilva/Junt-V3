/**
 * Helpers puros de Lembrete Local de Backup (Etapa V3-02 · Protocolo 16).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero React, zero datas UTC (`toISOString()`) para comparações de dia local.
 * - Sempre usa calendário local (`AAAA-MM-DD`).
 * - Falha de `localStorage` (ex.: modo privado) nunca derruba a interface.
 */

import type { ISODate } from '../types/finance';

export const BACKUP_REMINDER_STORAGE_KEY = 'junto_backup_reminder_v1' as const;
export const BACKUP_REMINDER_EVENT = 'junto:backup-reminder-updated' as const;
export const DEFAULT_BACKUP_REMINDER_THRESHOLD_DAYS = 7;

export interface BackupReminderMeta {
  firstUseDateLocal: ISODate;
  lastExportDateLocal: ISODate | null;
  snoozedDateLocal: ISODate | null;
}

export interface BackupReminderEvaluationInput {
  todayLocal: string;
  lastExportDateLocal: string | null;
  firstUseDateLocal: string | null;
  snoozedDateLocal: string | null;
  isCloudSyncActive: boolean;
  /** Quando informado, permite detectar cobertura parcial entre Casa e Carteira de Longo Prazo. */
  isFireCloudSyncActive?: boolean;
  isSandboxOrOnboarding: boolean;
  isIosOrSafari: boolean;
  thresholdDays?: number;
}

export interface BackupReminderEvaluation {
  shouldShow: boolean;
  daysSinceReference: number;
  isIosOrSafari: boolean;
  title: string;
  message: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseLocalCalendarDateUtcMs(isoDate: string | null | undefined): number | null {
  if (typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

/**
 * Retorna a data local atual no formato `AAAA-MM-DD` sem conversão para UTC.
 */
export function getTodayLocalDate(date: Date = new Date()): ISODate {
  const safeDate =
    date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const year = safeDate.getFullYear();
  const month = pad2(safeDate.getMonth() + 1);
  const day = pad2(safeDate.getDate());
  return `${year}-${month}-${day}` as ISODate;
}

/**
 * Calcula a diferença em dias inteiros de calendário local entre duas datas `AAAA-MM-DD`.
 * Nunca retorna valores negativos.
 */
export function diffLocalCalendarDays(
  fromIsoDate: string | null | undefined,
  toIsoDate: string | null | undefined,
): number {
  const fromMs = parseLocalCalendarDateUtcMs(fromIsoDate);
  const toMs = parseLocalCalendarDateUtcMs(toIsoDate);
  if (fromMs === null || toMs === null) return 0;
  const diffDays = Math.round((toMs - fromMs) / 86_400_000);
  return diffDays > 0 ? diffDays : 0;
}

/**
 * Detecta iPhone, iPad, iPod ou Safari (onde o navegador pode limpar dados locais após dias sem uso).
 */
export function detectIosOrSafari(
  userAgent?: string,
  maxTouchPoints?: number,
  platform?: string,
): boolean {
  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent ?? ''
        : '';
  const touchPoints =
    typeof maxTouchPoints === 'number'
      ? maxTouchPoints
      : typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
        ? navigator.maxTouchPoints
        : 0;
  const navPlatform =
    typeof platform === 'string'
      ? platform
      : typeof navigator !== 'undefined'
        ? navigator.platform ?? ''
        : '';

  if (/iPhone|iPad|iPod/i.test(ua)) {
    return true;
  }

  if ((/Macintosh|MacIntel/i.test(ua) || navPlatform === 'MacIntel') && touchPoints > 1) {
    return true;
  }

  const hasSafari = /Safari/i.test(ua);
  const isOtherBrowserOnWebkit =
    /Chrome|Chromium|CriOS|Edg|EdgiOS|FxiOS|Firefox|OPR|SamsungBrowser|Android/i.test(ua);

  return hasSafari && !isOtherBrowserOnWebkit;
}

/**
 * Avalia de forma 100% determinística se o aviso calmo de backup deve ser exibido.
 */
export function evaluateBackupReminder(
  input: BackupReminderEvaluationInput,
): BackupReminderEvaluation {
  const threshold =
    typeof input.thresholdDays === 'number' &&
    Number.isFinite(input.thresholdDays) &&
    input.thresholdDays >= 1
      ? Math.trunc(input.thresholdDays)
      : DEFAULT_BACKUP_REMINDER_THRESHOLD_DAYS;

  const validToday = parseLocalCalendarDateUtcMs(input.todayLocal) !== null;
  const referenceDate =
    parseLocalCalendarDateUtcMs(input.lastExportDateLocal) !== null
      ? input.lastExportDateLocal
      : parseLocalCalendarDateUtcMs(input.firstUseDateLocal) !== null
        ? input.firstUseDateLocal
        : null;

  const daysSinceReference =
    validToday && referenceDate
      ? diffLocalCalendarDays(referenceDate, input.todayLocal)
      : 0;

  const isSnoozedToday =
    Boolean(input.snoozedDateLocal) &&
    input.snoozedDateLocal === input.todayLocal;

  const hasFireFlag = typeof input.isFireCloudSyncActive === 'boolean';
  const coreSynced = Boolean(input.isCloudSyncActive);
  const fireSynced = hasFireFlag ? Boolean(input.isFireCloudSyncActive) : coreSynced;
  const isFullySynced = coreSynced && fireSynced;
  const isPartialCoverage = hasFireFlag && coreSynced !== fireSynced;

  const shouldShow =
    validToday &&
    Boolean(referenceDate) &&
    !isFullySynced &&
    !input.isSandboxOrOnboarding &&
    !isSnoozedToday &&
    daysSinceReference >= threshold;

  const daysLabel = `${daysSinceReference} ${daysSinceReference === 1 ? 'dia' : 'dias'}`;

  if (isPartialCoverage) {
    const missingSide = coreSynced
      ? 'Carteira de Longo Prazo'
      : 'Casa e lançamentos do mês';
    return {
      shouldShow,
      daysSinceReference,
      isIosOrSafari: input.isIosOrSafari,
      title: 'Cópia parcial na nuvem',
      message: `Faz ${daysLabel} sem salvar backup completo. A parte de ${missingSide} ainda fica só neste aparelho.`,
    };
  }

  if (input.isIosOrSafari) {
    return {
      shouldShow,
      daysSinceReference,
      isIosOrSafari: true,
      title: 'Hora de guardar uma cópia',
      message: `Faz ${daysLabel} sem salvar backup. No iPhone/Safari, guardar uma cópia evita perder seus lançamentos.`,
    };
  }

  return {
    shouldShow,
    daysSinceReference,
    isIosOrSafari: false,
    title: 'Lembrete de backup',
    message: `Faz ${daysLabel} desde a última cópia dos seus dados. Vale salvar uma nova quando puder.`,
  };
}

function sanitizeMeta(raw: unknown, fallbackToday: ISODate): BackupReminderMeta {
  if (!raw || typeof raw !== 'object') {
    return {
      firstUseDateLocal: fallbackToday,
      lastExportDateLocal: null,
      snoozedDateLocal: null,
    };
  }
  const obj = raw as Record<string, unknown>;
  const firstUse =
    typeof obj.firstUseDateLocal === 'string' &&
    parseLocalCalendarDateUtcMs(obj.firstUseDateLocal) !== null
      ? (obj.firstUseDateLocal as ISODate)
      : fallbackToday;
  const lastExport =
    typeof obj.lastExportDateLocal === 'string' &&
    parseLocalCalendarDateUtcMs(obj.lastExportDateLocal) !== null
      ? (obj.lastExportDateLocal as ISODate)
      : null;
  const snoozed =
    typeof obj.snoozedDateLocal === 'string' &&
    parseLocalCalendarDateUtcMs(obj.snoozedDateLocal) !== null
      ? (obj.snoozedDateLocal as ISODate)
      : null;

  return {
    firstUseDateLocal: firstUse,
    lastExportDateLocal: lastExport,
    snoozedDateLocal: snoozed,
  };
}

function writeMetaSafe(meta: BackupReminderMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BACKUP_REMINDER_STORAGE_KEY, JSON.stringify(meta));
    window.dispatchEvent(new CustomEvent(BACKUP_REMINDER_EVENT, { detail: meta }));
  } catch {
    // Silencioso em modo privado ou armazenamento cheio
  }
}

export function loadBackupReminderMeta(
  todayLocal: ISODate = getTodayLocalDate(),
): BackupReminderMeta {
  const fallback: BackupReminderMeta = {
    firstUseDateLocal: todayLocal,
    lastExportDateLocal: null,
    snoozedDateLocal: null,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(BACKUP_REMINDER_STORAGE_KEY);
    if (!raw) {
      writeMetaSafe(fallback);
      return fallback;
    }
    const parsed = sanitizeMeta(JSON.parse(raw), todayLocal);
    return parsed;
  } catch {
    return fallback;
  }
}

export function markBackupExported(
  dateLocal: ISODate = getTodayLocalDate(),
): BackupReminderMeta {
  const current = loadBackupReminderMeta(dateLocal);
  const next: BackupReminderMeta = {
    firstUseDateLocal: current.firstUseDateLocal,
    lastExportDateLocal: dateLocal,
    snoozedDateLocal: null,
  };
  writeMetaSafe(next);
  return next;
}

export function snoozeBackupReminderToday(
  dateLocal: ISODate = getTodayLocalDate(),
): BackupReminderMeta {
  const current = loadBackupReminderMeta(dateLocal);
  const next: BackupReminderMeta = {
    ...current,
    snoozedDateLocal: dateLocal,
  };
  writeMetaSafe(next);
  return next;
}
