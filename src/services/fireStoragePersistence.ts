import {
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from '../domain/fireBackupSchema';
import { createDefaultFirePortfolioState } from '../domain/firePortfolioDefaults';
import type { FirePortfolioState } from '../types/fire';

export const JUNTO_FIRE_STORAGE_KEY = 'junto_fire_portfolio_v1';

const memoryFallback = new Map<string, string>();

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object' && value !== null) {
    const cleaned: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (child !== undefined) {
        cleaned[key] = stripUndefinedDeep(child);
      }
    }
    return cleaned as T;
  }
  return value;
}

/**
 * Sanitização pura preparatória para futura sincronização Firestore (Etapa V2-38).
 */
export function sanitizeFireStateForCloud(
  state: FirePortfolioState,
): FirePortfolioState {
  return stripUndefinedDeep(state);
}

/**
 * Carrega e valida o estado local da Carteira & Liberdade.
 * Retorna o preset zerado seguro se não existir registro ou se o payload estiver corrompido.
 */
export function loadFirePortfolioState(): FirePortfolioState {
  const storage = getSafeStorage();
  try {
    const raw = storage
      ? storage.getItem(JUNTO_FIRE_STORAGE_KEY)
      : memoryFallback.get(JUNTO_FIRE_STORAGE_KEY) ?? null;
    if (!raw) {
      return createDefaultFirePortfolioState();
    }
    const parsed = validateAndParseFirePortfolioJson(raw);
    if (!parsed.ok) {
      return createDefaultFirePortfolioState();
    }
    return parsed.state;
  } catch {
    return createDefaultFirePortfolioState();
  }
}

/**
 * Persiste o estado validado em `junto_fire_portfolio_v1` com fallback seguro em memória.
 */
export function saveFirePortfolioState(state: FirePortfolioState): void {
  const serialized = exportFirePortfolioToJson(sanitizeFireStateForCloud(state));
  const storage = getSafeStorage();
  try {
    if (storage) {
      storage.setItem(JUNTO_FIRE_STORAGE_KEY, serialized);
    } else {
      memoryFallback.set(JUNTO_FIRE_STORAGE_KEY, serialized);
    }
  } catch {
    memoryFallback.set(JUNTO_FIRE_STORAGE_KEY, serialized);
  }
}

/**
 * Remove a chave local isolada da Carteira & Liberdade.
 */
export function clearFirePortfolioState(): void {
  memoryFallback.delete(JUNTO_FIRE_STORAGE_KEY);
  const storage = getSafeStorage();
  try {
    storage?.removeItem(JUNTO_FIRE_STORAGE_KEY);
  } catch {
    // Falha silenciosa em modo privado
  }
}
