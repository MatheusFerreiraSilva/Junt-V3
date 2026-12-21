/**
 * Helpers puros de Segurança, Sanitização Cloud, Resolução de Conflito Offline-First
 * e Integridade de Backups Unificados do Juntô (Etapa V2-38).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero React, zero DOM, zero chamadas de rede, zero secrets.
 * - Bloqueia `__proto__`, `constructor`, `prototype`, chaves sensíveis e qualquer `__fire_whatif_` / `__whatif_`.
 * - Nunca sobrescreve silenciosamente conflitos concorrentes (`conflict_needs_user`).
 */

import { validateAndParseFirePortfolioJson } from './fireBackupSchema';
import { BPS_TOTAL, FIRE_WHATIF_ID_PREFIX, type FirePortfolioState } from '../types/fire';

export const MAX_CLOUD_DEPTH = 8;
export const MAX_CLOUD_PAYLOAD_BYTES = 900_000;
export const MAX_RETRY_BACKOFF_MS = 60_000;
export const UNIFIED_BACKUP_APP = 'Juntô' as const;
export const UNIFIED_BACKUP_SCHEMA_VERSION = 1;

export const HOUSEHOLD_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

const DANGEROUS_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

const SENSITIVE_KEY_NAMES: ReadonlySet<string> = new Set([
  'apikey',
  'geminiapikey',
  'vite_gemini_api_key',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'secret',
  'clientsecret',
  'password',
  'emailraw',
  'cpf',
  'authorization',
]);

const FORBIDDEN_ID_PREFIXES = [
  FIRE_WHATIF_ID_PREFIX,
  '__whatif_',
] as const;

const EXCLUDED_STORAGE_KEYS = [
  'junto_fire_whatif_v1',
  'junto_whatif_drafts_v1',
  'junto_cinema_vault_v1',
  'junto_onboarding_draft_v1',
] as const;

export type SyncConflictResolution =
  | 'noop'
  | 'push_local'
  | 'pull_remote'
  | 'conflict_needs_user';

export interface SyncConflictInput {
  localUpdatedAtIso: string | null;
  remoteUpdatedAtIso: string | null;
  hasLocalDirtyChanges: boolean;
  localChecksum: string;
  remoteChecksum: string;
  /** Janela em ms usada quando ambos lados parecem concorrentes (padrão: 5 min). */
  concurrencyWindowMs?: number;
}

export interface FireCloudEnvelope {
  schemaVersion: number;
  householdId: string;
  updatedAtIso: string;
  updatedByUid: string;
  checksum: string;
  payload: FirePortfolioState;
}

export interface FireEnvelopeValidationResult {
  ok: boolean;
  error?: string;
  envelope?: FireCloudEnvelope;
}

export interface UnifiedLocalBackupBundle {
  app: typeof UNIFIED_BACKUP_APP;
  module: 'junto_unified_backup';
  schemaVersion: number;
  appVersion: string;
  exportedAtIso: string;
  excludedKeys: readonly string[];
  financeJson: string;
  fireJson: string | null;
  checksum: string;
}

export interface UnifiedBackupVerificationResult {
  ok: boolean;
  error?: string;
  bundle?: UnifiedLocalBackupBundle;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function containsForbiddenSandboxToken(value: string): boolean {
  return FORBIDDEN_ID_PREFIXES.some((prefix) => value.includes(prefix));
}

function isSensitiveKeyName(key: string): boolean {
  return SENSITIVE_KEY_NAMES.has(key.trim().toLowerCase());
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length < 10) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

/**
 * Valida `householdId` seguro para caminhos do Firestore (sem path traversal ou espaços).
 */
export function isSafeHouseholdId(value: unknown): value is string {
  return typeof value === 'string' && HOUSEHOLD_ID_REGEX.test(value);
}

/**
 * Hash FNV-1a determinístico de 16 caracteres hex (JS puro, síncrono e sem dependências).
 */
function fnv1a32Hex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function canonicalizeValue(value: unknown, depth = 0): unknown {
  if (depth > MAX_CLOUD_DEPTH + 2) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item, depth + 1));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      if (DANGEROUS_KEYS.has(key)) continue;
      const child = value[key];
      if (child !== undefined && typeof child !== 'function') {
        out[key] = canonicalizeValue(child, depth + 1);
      }
    }
    return out;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    if (Object.is(value, -0)) return 0;
  }
  return value;
}

export function computeStablePayloadChecksum(payload: unknown): string {
  const canonical = JSON.stringify(canonicalizeValue(payload)) ?? 'null';
  const a = fnv1a32Hex(canonical, 0x811c9dc5);
  const b = fnv1a32Hex(`junto_v1:${canonical}`, 0x9e3779b9);
  return `${a}${b}`;
}

export function estimateSerializedBytes(value: unknown): number {
  const serialized = JSON.stringify(value) ?? '';
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length * 2;
}

export interface SanitizeCloudResult<T = unknown> {
  ok: boolean;
  value?: T;
  bytes: number;
  removedKeys: string[];
  error?: string;
}

/**
 * Sanitização profunda para escrita no Firestore:
 * - Remove `__proto__`, `constructor`, `prototype` e chaves sensíveis (`apiKey`, `token`, `secret`, `cpf`, etc.).
 * - Bloqueia qualquer string/ID contendo `__fire_whatif_` ou `__whatif_`.
 * - Remove `undefined`, `NaN`, `Infinity`, funções e `-0`.
 * - Impõe profundidade <= 8 e tamanho serializado <= 900.000 B (margem segura abaixo de 1 MiB).
 */
export function sanitizeCloudPayloadForWrite<T = unknown>(
  raw: unknown,
  options?: { maxDepth?: number; maxBytes?: number },
): SanitizeCloudResult<T> {
  const maxDepth = options?.maxDepth ?? MAX_CLOUD_DEPTH;
  const maxBytes = options?.maxBytes ?? MAX_CLOUD_PAYLOAD_BYTES;
  const removedKeys: string[] = [];

  const cleanNode = (node: unknown, depth: number): { blocked?: string; out: unknown } => {
    if (depth > maxDepth) {
      return { blocked: `Profundidade máxima excedida (limite ${maxDepth}).`, out: undefined };
    }

    if (node === null || node === undefined) {
      return { out: undefined };
    }

    if (typeof node === 'string') {
      if (containsForbiddenSandboxToken(node)) {
        return {
          blocked: 'Conteúdo de simulação isolada (__fire_whatif_ / __whatif_) não pode ir para a nuvem.',
          out: undefined,
        };
      }
      return { out: node };
    }

    if (typeof node === 'number') {
      if (!Number.isFinite(node)) {
        return { out: undefined };
      }
      return { out: Object.is(node, -0) ? 0 : node };
    }

    if (typeof node === 'boolean') {
      return { out: node };
    }

    if (typeof node === 'function' || typeof node === 'symbol' || typeof node === 'bigint') {
      return { out: undefined };
    }

    if (Array.isArray(node)) {
      const cleanedArray: unknown[] = [];
      for (const item of node) {
        const res = cleanNode(item, depth + 1);
        if (res.blocked) return res;
        if (res.out !== undefined) {
          cleanedArray.push(res.out);
        }
      }
      return { out: cleanedArray };
    }

    if (isPlainObject(node)) {
      const cleanedObj: Record<string, unknown> = {};
      for (const key of Object.getOwnPropertyNames(node)) {
        if (DANGEROUS_KEYS.has(key) || isSensitiveKeyName(key)) {
          removedKeys.push(key);
          continue;
        }
        if (containsForbiddenSandboxToken(key)) {
          return {
            blocked: 'Chave de simulação isolada (__fire_whatif_ / __whatif_) bloqueada na nuvem.',
            out: undefined,
          };
        }
        const child = node[key];
        const res = cleanNode(child, depth + 1);
        if (res.blocked) return res;
        if (res.out !== undefined) {
          cleanedObj[key] = res.out;
        }
      }
      return { out: cleanedObj };
    }

    return { out: undefined };
  };

  // Detecta tentativa explícita de prototype pollution via Object.keys/getOwnPropertyNames
  const result = cleanNode(raw, 0);
  if (result.blocked) {
    return {
      ok: false,
      bytes: 0,
      removedKeys,
      error: result.blocked,
    };
  }

  const finalValue = result.out === undefined ? ({} as T) : (result.out as T);
  const bytes = estimateSerializedBytes(finalValue);
  if (bytes > maxBytes) {
    return {
      ok: false,
      bytes,
      removedKeys,
      error: `Payload excede o teto seguro para nuvem (${bytes} B > ${maxBytes} B).`,
    };
  }

  return {
    ok: true,
    value: finalValue,
    bytes,
    removedKeys,
  };
}

/**
 * Valida estritamente um envelope de sincronização FIRE antes de gravar ou aplicar do Firestore.
 */
export function validateFireCloudEnvelope(
  raw: unknown,
  options?: { requireUid?: boolean },
): FireEnvelopeValidationResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Envelope FIRE inválido: esperado objeto.' };
  }

  for (const key of Object.getOwnPropertyNames(raw)) {
    if (DANGEROUS_KEYS.has(key)) {
      return { ok: false, error: 'Envelope FIRE rejeitado por conter chave não permitida.' };
    }
  }

  if (
    typeof raw.schemaVersion !== 'number' ||
    !Number.isInteger(raw.schemaVersion) ||
    raw.schemaVersion !== 1
  ) {
    return { ok: false, error: 'Versão de schema do envelope FIRE não suportada.' };
  }

  if (!isSafeHouseholdId(raw.householdId)) {
    return { ok: false, error: 'householdId inválido para sincronização FIRE.' };
  }

  if (!isValidIsoTimestamp(raw.updatedAtIso)) {
    return { ok: false, error: 'Timestamp updatedAtIso inválido no envelope FIRE.' };
  }

  const uid = typeof raw.updatedByUid === 'string' ? raw.updatedByUid.trim() : '';
  if ((options?.requireUid ?? true) && uid.length === 0) {
    return { ok: false, error: 'Identificador do usuário autenticado ausente.' };
  }

  const sanitized = sanitizeCloudPayloadForWrite<FirePortfolioState>(raw.payload);
  if (!sanitized.ok || !sanitized.value) {
    return { ok: false, error: sanitized.error ?? 'Payload FIRE bloqueado na sanitização.' };
  }

  const wrappedForSchema = JSON.stringify({
    app: 'Juntô',
    module: 'fire_portfolio',
    schemaVersion: sanitized.value.schemaVersion,
    exportedAt: raw.updatedAtIso,
    payload: sanitized.value,
  });

  if (containsForbiddenSandboxToken(wrappedForSchema)) {
    return {
      ok: false,
      error: 'Dados de simulação (__fire_whatif_) detectados no payload FIRE.',
    };
  }

  const parsed = validateAndParseFirePortfolioJson(wrappedForSchema);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const activeWeightSum = parsed.state.pillars
    .filter((p) => p.isActive)
    .reduce((acc, p) => acc + p.targetWeightBps, 0);
  if (activeWeightSum !== BPS_TOTAL) {
    return {
      ok: false,
      error: `Soma de pesos alvo inválida (${activeWeightSum} bps; esperado ${BPS_TOTAL}).`,
    };
  }

  const computedChecksum = computeStablePayloadChecksum(parsed.state);
  if (
    typeof raw.checksum === 'string' &&
    raw.checksum.trim().length > 0 &&
    raw.checksum.trim().toLowerCase() !== computedChecksum
  ) {
    return {
      ok: false,
      error: 'Integridade FIRE violada: checksum divergente no envelope remoto.',
    };
  }

  return {
    ok: true,
    envelope: {
      schemaVersion: 1,
      householdId: raw.householdId,
      updatedAtIso: raw.updatedAtIso,
      updatedByUid: uid || 'local',
      checksum: computedChecksum,
      payload: parsed.state,
    },
  };
}

/**
 * Resolução determinística de conflito offline-first.
 * Nunca sobrescreve silenciosamente quando há alterações concorrentes divergentes.
 */
export function resolveSyncConflict(
  input: SyncConflictInput,
): SyncConflictResolution {
  const {
    localUpdatedAtIso,
    remoteUpdatedAtIso,
    hasLocalDirtyChanges,
    localChecksum,
    remoteChecksum,
    concurrencyWindowMs = 5 * 60 * 1000,
  } = input;

  if (localChecksum && remoteChecksum && localChecksum === remoteChecksum) {
    return 'noop';
  }

  const localMs = localUpdatedAtIso ? Date.parse(localUpdatedAtIso) : NaN;
  const remoteMs = remoteUpdatedAtIso ? Date.parse(remoteUpdatedAtIso) : NaN;
  const hasLocalTime = Number.isFinite(localMs);
  const hasRemoteTime = Number.isFinite(remoteMs);

  if (!hasRemoteTime) {
    return hasLocalDirtyChanges || hasLocalTime ? 'push_local' : 'noop';
  }

  if (!hasLocalTime) {
    return hasLocalDirtyChanges ? 'conflict_needs_user' : 'pull_remote';
  }

  if (hasLocalDirtyChanges) {
    const diffMs = Math.abs(localMs - remoteMs);
    if (remoteMs >= localMs || diffMs <= concurrencyWindowMs) {
      return 'conflict_needs_user';
    }
    return 'push_local';
  }

  if (remoteMs > localMs) {
    return 'pull_remote';
  }
  if (localMs > remoteMs) {
    return 'push_local';
  }

  return 'conflict_needs_user';
}

/**
 * Backoff exponencial seguro limitado a <= 60.000 ms para filas offline.
 */
export function computeRetryBackoffMs(attempt: number): number {
  const safeAttempt = Number.isFinite(attempt) ? Math.max(0, Math.floor(attempt)) : 0;
  const raw = 1000 * Math.pow(2, Math.min(safeAttempt, 10));
  return Math.min(MAX_RETRY_BACKOFF_MS, Math.round(raw));
}

/**
 * Monta envelope de backup local unificado (Casa + FIRE opcional) com checksum FNV-1a.
 * Exclui rascunhos de simulação, cofre de cinema e qualquer chave sensível.
 */
export function buildUnifiedLocalBackupBundle(params: {
  financeJson: string;
  fireJson?: string | null;
  appVersion: string;
  exportedAtIso?: string;
}): UnifiedLocalBackupBundle {
  const exportedAtIso = params.exportedAtIso ?? new Date().toISOString();
  const financeJson = params.financeJson;
  const fireJson =
    typeof params.fireJson === 'string' && params.fireJson.trim().length > 0
      ? params.fireJson
      : null;

  if (containsForbiddenSandboxToken(financeJson) || (fireJson && containsForbiddenSandboxToken(fireJson))) {
    throw new Error('Dados de simulação isolada não podem entrar no backup unificado.');
  }

  const basePayload = {
    app: UNIFIED_BACKUP_APP,
    module: 'junto_unified_backup' as const,
    schemaVersion: UNIFIED_BACKUP_SCHEMA_VERSION,
    appVersion: params.appVersion,
    exportedAtIso,
    excludedKeys: EXCLUDED_STORAGE_KEYS,
    financeJson,
    fireJson,
  };

  return {
    ...basePayload,
    checksum: computeStablePayloadChecksum({
      schemaVersion: basePayload.schemaVersion,
      appVersion: basePayload.appVersion,
      financeJson: basePayload.financeJson,
      fireJson: basePayload.fireJson,
    }),
  };
}

/**
 * Valida integridade estrutural, ausência de `__proto__` e checksum de um backup unificado.
 */
export function verifyUnifiedLocalBackupBundle(
  raw: string,
): UnifiedBackupVerificationResult {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'Backup unificado vazio ou ilegível.' };
  }

  if (/"(__proto__|constructor|prototype)"\s*:/.test(raw)) {
    return { ok: false, error: 'Backup rejeitado por conter chaves não permitidas.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'JSON de backup unificado inválido.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Formato raiz do backup unificado inválido.' };
  }

  if (
    parsed.app !== UNIFIED_BACKUP_APP ||
    parsed.module !== 'junto_unified_backup' ||
    parsed.schemaVersion !== UNIFIED_BACKUP_SCHEMA_VERSION ||
    typeof parsed.appVersion !== 'string' ||
    typeof parsed.exportedAtIso !== 'string' ||
    typeof parsed.financeJson !== 'string' ||
    typeof parsed.checksum !== 'string'
  ) {
    return { ok: false, error: 'Metadados obrigatórios do backup unificado ausentes.' };
  }

  const fireJson =
    parsed.fireJson === null || parsed.fireJson === undefined
      ? null
      : typeof parsed.fireJson === 'string'
        ? parsed.fireJson
        : null;

  if (parsed.fireJson !== null && parsed.fireJson !== undefined && typeof parsed.fireJson !== 'string') {
    return { ok: false, error: 'Bloco FIRE do backup unificado inválido.' };
  }

  if (
    containsForbiddenSandboxToken(parsed.financeJson) ||
    (fireJson && containsForbiddenSandboxToken(fireJson))
  ) {
    return { ok: false, error: 'Backup rejeitado por conter IDs de simulação isolada.' };
  }

  const expectedChecksum = computeStablePayloadChecksum({
    schemaVersion: parsed.schemaVersion,
    appVersion: parsed.appVersion,
    financeJson: parsed.financeJson,
    fireJson,
  });

  if (parsed.checksum.trim().toLowerCase() !== expectedChecksum) {
    return {
      ok: false,
      error: 'Integridade violada: o checksum do backup unificado não confere.',
    };
  }

  if (fireJson) {
    const fireValidation = validateAndParseFirePortfolioJson(fireJson);
    if (!fireValidation.ok) {
      return { ok: false, error: `Bloco FIRE inválido: ${fireValidation.error}` };
    }
  }

  return {
    ok: true,
    bundle: {
      app: UNIFIED_BACKUP_APP,
      module: 'junto_unified_backup',
      schemaVersion: UNIFIED_BACKUP_SCHEMA_VERSION,
      appVersion: parsed.appVersion,
      exportedAtIso: parsed.exportedAtIso,
      excludedKeys: EXCLUDED_STORAGE_KEYS,
      financeJson: parsed.financeJson,
      fireJson,
      checksum: expectedChecksum,
    },
  };
}
