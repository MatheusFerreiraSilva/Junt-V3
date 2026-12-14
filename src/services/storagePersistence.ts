import type { SeedScenarioKey } from '../data/seedHouseholdData';
import type {
  DomainSnapshotInput,
  MonthKey,
  ThemeMode,
  ViewScope,
} from '../types/finance';

export const JUNTO_STORAGE_KEY = 'junto_os_snapshot_v1';
export const JUNTO_UI_PREFS_KEY = 'junto_os_ui_prefs_v1';

const STORAGE_VERSION = 1;

const VALID_SCENARIOS: ReadonlySet<SeedScenarioKey> = new Set([
  'medical_shift',
  'couple_standard',
  'college_mode',
  'clean_slate',
]);

const VALID_PROFILE_MODES = new Set([
  'couple_standard',
  'medical_shift',
  'college_mode',
  'individual_solo',
]);

const VALID_THEME_MODES: ReadonlySet<ThemeMode> = new Set([
  'obsidian_dark',
  'warm_paper_light',
  'system',
]);

const VALID_VIEW_SCOPES: ReadonlySet<ViewScope> = new Set([
  'couple',
  'partnerA',
  'partnerB',
]);

export interface PersistedSnapshotEnvelope {
  version: number;
  updatedAt: string;
  scenarioKey: SeedScenarioKey;
  snapshot: DomainSnapshotInput;
}

export interface PersistedUIPreferences {
  themeMode: ThemeMode;
  viewScope: ViewScope;
  targetMonth: MonthKey;
}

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validação estrutural estrita de `DomainSnapshotInput` antes de hidratar ou importar.
 */
export function isValidDomainSnapshot(
  value: unknown,
): value is DomainSnapshotInput {
  if (!isRecord(value)) return false;

  const { household, accounts, pots, categories } = value;
  if (!isRecord(household)) return false;
  if (
    typeof household.id !== 'string' ||
    typeof household.name !== 'string' ||
    typeof household.profileMode !== 'string' ||
    !VALID_PROFILE_MODES.has(household.profileMode) ||
    !isRecord(household.members) ||
    !isRecord(household.settings)
  ) {
    return false;
  }

  if (
    !Array.isArray(accounts) ||
    !Array.isArray(pots) ||
    !Array.isArray(categories)
  ) {
    return false;
  }

  const optionalArrays = [
    'creditCards',
    'transactions',
    'installments',
    'fixedBills',
    'budgets',
    'reinforcements',
    'medicalShifts',
    'careerCosts',
    'potMovements',
    'agreements',
  ] as const;

  for (const key of optionalArrays) {
    if (!Array.isArray(value[key])) {
      return false;
    }
  }

  return true;
}

export function loadPersistedSnapshot(): {
  snapshot: DomainSnapshotInput;
  scenarioKey: SeedScenarioKey;
} | null {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(JUNTO_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== STORAGE_VERSION) return null;
    if (!isValidDomainSnapshot(parsed.snapshot)) return null;

    const scenarioKey: SeedScenarioKey =
      typeof parsed.scenarioKey === 'string' &&
      VALID_SCENARIOS.has(parsed.scenarioKey as SeedScenarioKey)
        ? (parsed.scenarioKey as SeedScenarioKey)
        : 'medical_shift';

    return {
      snapshot: parsed.snapshot,
      scenarioKey,
    };
  } catch {
    return null;
  }
}

export function savePersistedSnapshot(
  snapshot: DomainSnapshotInput,
  scenarioKey: SeedScenarioKey,
): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    const envelope: PersistedSnapshotEnvelope = {
      version: STORAGE_VERSION,
      updatedAt: new Date().toISOString(),
      scenarioKey,
      snapshot,
    };
    storage.setItem(JUNTO_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Falha silenciosa em modo privado ou quota excedida para preservar fluidez Local-First
  }
}

export function loadUIPreferences(): PersistedUIPreferences | null {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(JUNTO_UI_PREFS_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    const themeMode =
      typeof parsed.themeMode === 'string' &&
      VALID_THEME_MODES.has(parsed.themeMode as ThemeMode)
        ? (parsed.themeMode as ThemeMode)
        : null;

    const viewScope =
      typeof parsed.viewScope === 'string' &&
      VALID_VIEW_SCOPES.has(parsed.viewScope as ViewScope)
        ? (parsed.viewScope as ViewScope)
        : null;

    const targetMonth =
      typeof parsed.targetMonth === 'string' &&
      /^\d{4}-\d{2}$/.test(parsed.targetMonth)
        ? parsed.targetMonth
        : null;

    if (!themeMode || !viewScope || !targetMonth) return null;

    return {
      themeMode,
      viewScope,
      targetMonth,
    };
  } catch {
    return null;
  }
}

export function saveUIPreferences(prefs: PersistedUIPreferences): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.setItem(JUNTO_UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignora erro de quota/privacidade
  }
}

export function exportSnapshotAsJSON(snapshot: DomainSnapshotInput): string {
  return JSON.stringify(
    {
      version: STORAGE_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'Juntô',
      snapshot,
    },
    null,
    2,
  );
}

export function parseImportedSnapshotJSON(rawJson: string): DomainSnapshotInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Arquivo JSON inválido ou malformado.');
  }

  const candidate =
    isRecord(parsed) && 'snapshot' in parsed ? parsed.snapshot : parsed;

  if (!isValidDomainSnapshot(candidate)) {
    throw new Error(
      'O JSON informado não contém uma estrutura válida de household, contas, categorias e potes do Juntô.',
    );
  }

  return candidate;
}

export function clearAllLocalStorage(): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.removeItem(JUNTO_STORAGE_KEY);
    storage.removeItem(JUNTO_UI_PREFS_KEY);
  } catch {
    // Ignora falhas de acesso ao storage
  }
}
