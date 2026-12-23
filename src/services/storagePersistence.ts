import type { SeedScenarioKey } from '../data/seedHouseholdData';
import { normalizeAllowanceConfig } from '../domain/allowanceEngine';
import { normalizeDopamineProfile } from '../domain/dopamineDirector';
import { migrateHouseholdSettingsToFamilyPool } from '../domain/familyPoolHelpers';
import type {
  BudgetElasticityConfig,
  CompoundProjectionConfig,
  DomainSnapshotInput,
  LiquidityTier,
  MonthKey,
  PotPillar,
  ThemeMode,
  ViewScope,
} from '../types/finance';

export const JUNTO_STORAGE_KEY = 'junto_os_snapshot_v1';
export const JUNTO_UI_PREFS_KEY = 'junto_os_ui_prefs_v1';

export const SNAPSHOT_SCHEMA_VERSION = 2;
const STORAGE_VERSION = SNAPSHOT_SCHEMA_VERSION;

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
 * Remove recursivamente todas as chaves com valor `undefined` em objetos e arrays,
 * prevenindo rejeições do Firestore (`setDoc`) e garantindo serialização determinística.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isRecord(value)) {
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

  if (
    value.recurringRules !== undefined &&
    !Array.isArray(value.recurringRules)
  ) {
    return false;
  }

  if (
    value.medicalTaxProfiles !== undefined &&
    !Array.isArray(value.medicalTaxProfiles)
  ) {
    return false;
  }

  const optionalV22Arrays = [
    'reconciliationAdjustments',
    'allowanceCommitments',
    'wishQuarantine',
    'monthlyClosings',
  ] as const;

  for (const key of optionalV22Arrays) {
    if (value[key] !== undefined && !Array.isArray(value[key])) {
      return false;
    }
  }

  if (
    value.pendingFireContributions !== undefined &&
    !Array.isArray(value.pendingFireContributions)
  ) {
    return false;
  }

  if (
    value.pot3FireMigration !== undefined &&
    value.pot3FireMigration !== null &&
    !isRecord(value.pot3FireMigration)
  ) {
    return false;
  }

  if (
    value.plannedExpenseConfirmations !== undefined &&
    !isRecord(value.plannedExpenseConfirmations)
  ) {
    return false;
  }

  if (
    value.invoiceReserves !== undefined &&
    !isRecord(value.invoiceReserves)
  ) {
    return false;
  }

  if (
    value.alertUserStates !== undefined &&
    !isRecord(value.alertUserStates)
  ) {
    return false;
  }

  if (
    value.alertPreferences !== undefined &&
    !isRecord(value.alertPreferences)
  ) {
    return false;
  }

  if (
    value.allowanceConfig !== undefined &&
    !isRecord(value.allowanceConfig)
  ) {
    return false;
  }

  if (
    value.allowanceCarryoverByMonth !== undefined &&
    !isRecord(value.allowanceCarryoverByMonth)
  ) {
    return false;
  }

  return true;
}

const DEFAULT_LIQUIDITY_BY_PILLAR: Record<PotPillar, LiquidityTier> = {
  shield_p1: 'D0_IMMEDIATE',
  dreams_p2: 'D1_SHORT',
  freedom_p3: 'D30_MEDIUM',
};

const DEFAULT_NOMINAL_RATE_BPS_BY_PILLAR: Record<PotPillar, number> = {
  shield_p1: 1065,
  dreams_p2: 1100,
  freedom_p3: 1220,
};

export const DEFAULT_ELASTICITY_CONFIG: BudgetElasticityConfig = {
  essentialCeilingPercent: 60,
  variableBasePercent: 30,
  investmentFloorPercent: 10,
  structuralSlackMode: 'wealth_acceleration',
  maxRolloverCarryoverPercent: 100,
  categoryPolicies: {},
};

/**
 * Migra de forma pura e determinística qualquer snapshot V1/V2 para o contrato V2.2
 * sem mutar o objeto original e preservando 100% dos saldos, contas e lançamentos.
 */
export function migrateSnapshotToV2(
  input: DomainSnapshotInput,
): DomainSnapshotInput {
  const defaultAnnualInflationBps =
    typeof input.household.settings.defaultAnnualInflationBps === 'number' &&
    Number.isFinite(input.household.settings.defaultAnnualInflationBps)
      ? Math.round(input.household.settings.defaultAnnualInflationBps)
      : 450;

  const learnedMerchantCategories = Array.isArray(
    input.household.settings.learnedMerchantCategories,
  )
    ? input.household.settings.learnedMerchantCategories.map((rule) => ({
        ...rule,
      }))
    : [];

  const rawElasticity = input.household.settings.elasticityConfig;
  const elasticityConfig: BudgetElasticityConfig = rawElasticity
    ? {
        essentialCeilingPercent:
          typeof rawElasticity.essentialCeilingPercent === 'number' &&
          Number.isFinite(rawElasticity.essentialCeilingPercent)
            ? rawElasticity.essentialCeilingPercent
            : DEFAULT_ELASTICITY_CONFIG.essentialCeilingPercent,
        variableBasePercent:
          typeof rawElasticity.variableBasePercent === 'number' &&
          Number.isFinite(rawElasticity.variableBasePercent)
            ? rawElasticity.variableBasePercent
            : DEFAULT_ELASTICITY_CONFIG.variableBasePercent,
        investmentFloorPercent:
          typeof rawElasticity.investmentFloorPercent === 'number' &&
          Number.isFinite(rawElasticity.investmentFloorPercent)
            ? rawElasticity.investmentFloorPercent
            : DEFAULT_ELASTICITY_CONFIG.investmentFloorPercent,
        structuralSlackMode:
          rawElasticity.structuralSlackMode ??
          DEFAULT_ELASTICITY_CONFIG.structuralSlackMode,
        maxRolloverCarryoverPercent:
          typeof rawElasticity.maxRolloverCarryoverPercent === 'number' &&
          Number.isFinite(rawElasticity.maxRolloverCarryoverPercent)
            ? rawElasticity.maxRolloverCarryoverPercent
            : DEFAULT_ELASTICITY_CONFIG.maxRolloverCarryoverPercent,
        categoryPolicies: isRecord(rawElasticity.categoryPolicies)
          ? { ...rawElasticity.categoryPolicies }
          : {},
      }
    : {
        ...DEFAULT_ELASTICITY_CONFIG,
        categoryPolicies: {},
      };

  const migratedPots = input.pots.map((pot) => {
    const resolvedTier: LiquidityTier =
      pot.liquidityTier ??
      pot.projectionConfig?.liquidityTier ??
      DEFAULT_LIQUIDITY_BY_PILLAR[pot.pillar];

    const existingConfig = pot.projectionConfig;
    const projectionConfig: CompoundProjectionConfig = existingConfig
      ? {
          ...existingConfig,
          potId: existingConfig.potId || pot.id,
          liquidityTier: existingConfig.liquidityTier ?? resolvedTier,
        }
      : {
          potId: pot.id,
          liquidityTier: resolvedTier,
          annualNominalRateBps:
            DEFAULT_NOMINAL_RATE_BPS_BY_PILLAR[pot.pillar],
          annualInflationBps: defaultAnnualInflationBps,
          incomeTaxRateBps: 1500,
          monthlyContributionCents: Math.max(
            0,
            Math.round(pot.monthlyContributionGoalCents ?? 0),
          ),
        };

    return {
      ...pot,
      liquidityTier: resolvedTier,
      projectionConfig,
    };
  });

  return stripUndefinedDeep({
    ...input,
    household: {
      ...input.household,
      settings: migrateHouseholdSettingsToFamilyPool({
        ...input.household.settings,
        defaultAnnualInflationBps,
        learnedMerchantCategories,
        elasticityConfig,
      }),
    },
    pots: migratedPots,
    medicalShifts: Array.isArray(input.medicalShifts)
      ? input.medicalShifts.map((shift) => ({
          ...shift,
          ...(Array.isArray(shift.partialPayments)
            ? {
                partialPayments: shift.partialPayments.map((entry) => ({
                  ...entry,
                })),
              }
            : {}),
        }))
      : [],
    recurringRules: Array.isArray(input.recurringRules)
      ? input.recurringRules.map((rule) => ({
          ...rule,
          historicalAmountsCents: [...rule.historicalAmountsCents],
        }))
      : [],
    medicalTaxProfiles: Array.isArray(input.medicalTaxProfiles)
      ? input.medicalTaxProfiles.map((profile) => {
          const baseProfile = { ...profile };
          if (profile.hospitalRegimeOverrides) {
            baseProfile.hospitalRegimeOverrides = {
              ...profile.hospitalRegimeOverrides,
            };
          } else {
            delete baseProfile.hospitalRegimeOverrides;
          }
          return baseProfile;
        })
      : [],
    reconciliationAdjustments: Array.isArray(input.reconciliationAdjustments)
      ? input.reconciliationAdjustments.map((adj) => ({ ...adj }))
      : [],
    allowanceCommitments: Array.isArray(input.allowanceCommitments)
      ? input.allowanceCommitments.map((item) => ({ ...item }))
      : [],
    wishQuarantine: Array.isArray(input.wishQuarantine)
      ? input.wishQuarantine.map((item) => ({ ...item }))
      : [],
    monthlyClosings: Array.isArray(input.monthlyClosings)
      ? input.monthlyClosings.map((item) => ({ ...item }))
      : [],
    dopamineProfile: normalizeDopamineProfile(input.dopamineProfile),
    ...(input.pot3FireMigration
      ? { pot3FireMigration: { ...input.pot3FireMigration } }
      : {}),
    pendingFireContributions: Array.isArray(input.pendingFireContributions)
      ? input.pendingFireContributions.map((item) => ({ ...item }))
      : [],
    plannedExpenseConfirmations: isRecord(input.plannedExpenseConfirmations)
      ? Object.fromEntries(
          Object.entries(input.plannedExpenseConfirmations)
            .filter(([, item]) => isRecord(item))
            .map(([k, item]) => [k, { ...item }]),
        )
      : {},
    invoiceReserves: isRecord(input.invoiceReserves)
      ? Object.fromEntries(
          Object.entries(input.invoiceReserves)
            .filter(([, item]) => isRecord(item))
            .map(([k, item]) => [k, { ...item }]),
        )
      : {},
    alertUserStates: isRecord(input.alertUserStates)
      ? Object.fromEntries(
          Object.entries(input.alertUserStates)
            .filter(([, item]) => isRecord(item))
            .map(([k, item]) => [k, { ...item }]),
        )
      : {},
    ...(isRecord(input.alertPreferences)
      ? { alertPreferences: { ...input.alertPreferences } }
      : {}),
    ...(isRecord(input.allowanceConfig)
      ? { allowanceConfig: { ...normalizeAllowanceConfig(input.allowanceConfig) } }
      : {}),
    ...(isRecord(input.allowanceCarryoverByMonth)
      ? {
          allowanceCarryoverByMonth: Object.fromEntries(
            Object.entries(input.allowanceCarryoverByMonth)
              .filter(([, entry]) => isRecord(entry))
              .map(([mKey, entry]) => [
                mKey,
                {
                  ...entry,
                  byPartnerId: isRecord(entry.byPartnerId)
                    ? { ...entry.byPartnerId }
                    : {},
                },
              ]),
          ),
        }
      : {}),
  });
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
    if (parsed.version !== 1 && parsed.version !== STORAGE_VERSION) return null;
    if (!isValidDomainSnapshot(parsed.snapshot)) return null;

    const scenarioKey: SeedScenarioKey =
      typeof parsed.scenarioKey === 'string' &&
      VALID_SCENARIOS.has(parsed.scenarioKey as SeedScenarioKey)
        ? (parsed.scenarioKey as SeedScenarioKey)
        : 'medical_shift';

    return {
      snapshot: migrateSnapshotToV2(parsed.snapshot),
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
    const normalized = migrateSnapshotToV2(snapshot);
    const envelope: PersistedSnapshotEnvelope = {
      version: STORAGE_VERSION,
      updatedAt: new Date().toISOString(),
      scenarioKey,
      snapshot: normalized,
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

export interface JuntoBackupEnvelope {
  app: 'Juntô';
  schemaVersion: number;
  version: number;
  exportedAt: string;
  checksum: string;
  stats: {
    accountsCount: number;
    transactionsCount: number;
    installmentsCount: number;
    shiftsCount: number;
  };
  snapshot: DomainSnapshotInput;
}

function canonicalizeForHash(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeForHash);
  }
  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const child = value[key];
      if (child !== undefined) {
        sorted[key] = canonicalizeForHash(child);
      }
    }
    return sorted;
  }
  return value;
}

function fnv1a32Hex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Gera um checksum determinístico síncrono de 16 caracteres hex para validar
 * integridade do snapshot em backups exportados/importados.
 */
export function computeSnapshotChecksum(snapshot: DomainSnapshotInput): string {
  const canonicalJson = JSON.stringify(canonicalizeForHash(snapshot));
  const partA = fnv1a32Hex(canonicalJson, 0x811c9dc5);
  const partB = fnv1a32Hex(`junto:${canonicalJson}`, 0x9e3779b9);
  return `${partA}${partB}`;
}

export function exportSnapshotAsJSON(snapshot: DomainSnapshotInput): string {
  const envelope: JuntoBackupEnvelope = {
    app: 'Juntô',
    schemaVersion: STORAGE_VERSION,
    version: STORAGE_VERSION,
    exportedAt: new Date().toISOString(),
    checksum: computeSnapshotChecksum(snapshot),
    stats: {
      accountsCount: snapshot.accounts.length,
      transactionsCount: snapshot.transactions.length,
      installmentsCount: snapshot.installments.length,
      shiftsCount: snapshot.medicalShifts.length,
    },
    snapshot,
  };

  return JSON.stringify(envelope, null, 2);
}

export function parseImportedSnapshotJSON(rawJson: string): DomainSnapshotInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Arquivo JSON inválido ou malformado.');
  }

  const envelopeRecord =
    isRecord(parsed) && 'snapshot' in parsed ? parsed : null;
  const candidate = envelopeRecord ? envelopeRecord.snapshot : parsed;

  if (!isValidDomainSnapshot(candidate)) {
    throw new Error(
      'O JSON informado não contém uma estrutura válida de household, contas, categorias e potes do Juntô.',
    );
  }

  if (envelopeRecord && typeof envelopeRecord.checksum === 'string') {
    const expectedChecksum = computeSnapshotChecksum(candidate);
    if (envelopeRecord.checksum.trim().toLowerCase() !== expectedChecksum) {
      throw new Error(
        'Integridade violada: o arquivo de backup foi adulterado ou corrompido (checksum inválido).',
      );
    }
  }

  return migrateSnapshotToV2(candidate);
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
