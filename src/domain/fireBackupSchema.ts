import {
  BPS_TOTAL,
  FIRE_SCHEMA_VERSION,
  FIRE_WHATIF_ID_PREFIX,
  type FireAssetOwnerScope,
  type FireAssetPillar,
  type FireBackupEnvelope,
  type FireContributionRecord,
  type FireHorizonSettings,
  type FirePillarCategory,
  type FirePillarColorToken,
  type FirePortfolioState,
  type FireTaxCollectionMode,
  type FireTaxRegime,
  type FireWithdrawalRecord,
  type FireAnnualSnapshot,
  type PendingFireContribution,
  type PendingFireContributionOrigin,
  type PendingFireContributionStatus,
  type Pot3FireMigrationRecord,
  type Pot3FireMigrationResolution,
  type Pot3FireMigrationStatus,
} from '../types/fire';
import { formatBRL } from '../utils/currency';
import { sumPillarTargetWeightsBps } from './firePortfolioDefaults';

const DANGEROUS_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

const VALID_COLLECTION_MODES: ReadonlySet<FireTaxCollectionMode> = new Set([
  'darf_6015',
  'withheld_irrf',
  'exempt',
]);

const VALID_OWNER_SCOPES: ReadonlySet<FireAssetOwnerScope> = new Set([
  'joint',
  'partnerA',
  'partnerB',
]);

const VALID_CATEGORIES: ReadonlySet<FirePillarCategory> = new Set([
  'equity_global',
  'fixed_income_inflation',
  'fixed_income_short_inflation',
  'equity_brazil_dividends',
]);

const VALID_COLOR_TOKENS: ReadonlySet<FirePillarColorToken> = new Set([
  'cobalt',
  'emerald',
  'amber',
  'coral',
]);

const VALID_MIGRATION_STATUSES: ReadonlySet<Pot3FireMigrationStatus> = new Set([
  'not_needed',
  'pending_review',
  'migrated',
  'kept_pending_allocation',
]);

const VALID_MIGRATION_RESOLUTIONS: ReadonlySet<Pot3FireMigrationResolution> = new Set([
  'distribute_by_target_weights',
  'keep_unallocated_pending',
  'use_fire_as_truth',
  'record_gap_as_adjustment',
]);

const VALID_PENDING_ORIGINS: ReadonlySet<PendingFireContributionOrigin> = new Set([
  'windfall_split',
  'monthly_closing',
  'manual_pot_contribution',
  'migration_adjustment',
]);

const VALID_PENDING_STATUSES: ReadonlySet<PendingFireContributionStatus> = new Set([
  'pending',
  'allocated',
  'cancelled',
]);

export type FireJsonParseResult =
  | { ok: true; state: FirePortfolioState }
  | { ok: false; error: string };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStrictNonNegativeInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    !Object.is(value, -0) &&
    value >= 0
  );
}

function isStrictNonNegativeBps(value: unknown): value is number {
  return isStrictNonNegativeInt(value) && value <= BPS_TOTAL;
}

function isValidStringId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !value.startsWith(FIRE_WHATIF_ID_PREFIX)
  );
}

/**
 * Varre profundamente o JSON bruto (e seu texto) em busca de chaves perigosas
 * para bloquear ataques de prototype pollution.
 */
function hasDangerousObjectKeys(rawJson: string, parsed: unknown): boolean {
  if (/"(__proto__|constructor|prototype)"\s*:/.test(rawJson)) {
    return true;
  }

  const stack: unknown[] = [parsed];
  while (stack.length > 0) {
    const current = stack.pop();
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
      continue;
    }
    if (isPlainRecord(current)) {
      for (const key of Object.getOwnPropertyNames(current)) {
        if (DANGEROUS_KEYS.has(key)) return true;
        stack.push(current[key]);
      }
    }
  }
  return false;
}

function parseTaxRegime(raw: unknown): FireTaxRegime | null {
  if (!isPlainRecord(raw)) return null;
  if (!isValidStringId(raw.id)) return null;
  if (typeof raw.label !== 'string' || typeof raw.shortBadge !== 'string') {
    return null;
  }
  if (
    typeof raw.collectionMode !== 'string' ||
    !VALID_COLLECTION_MODES.has(raw.collectionMode as FireTaxCollectionMode)
  ) {
    return null;
  }
  if (!isStrictNonNegativeBps(raw.gainTaxBps)) return null;
  if (
    raw.dayTradeTaxBps !== undefined &&
    !isStrictNonNegativeBps(raw.dayTradeTaxBps)
  ) {
    return null;
  }
  if (
    typeof raw.has20kMonthlyExemption !== 'boolean' ||
    typeof raw.hasComeCotas !== 'boolean' ||
    typeof raw.hasIof !== 'boolean'
  ) {
    return null;
  }
  if (
    typeof raw.irpfGroupCode !== 'string' ||
    typeof raw.irpfItemCode !== 'string'
  ) {
    return null;
  }
  if (
    raw.darfCode !== undefined &&
    typeof raw.darfCode !== 'string'
  ) {
    return null;
  }
  if (
    raw.darfMinimumCents !== undefined &&
    !isStrictNonNegativeInt(raw.darfMinimumCents)
  ) {
    return null;
  }
  if (
    typeof raw.taxNotesLastReviewedYear !== 'number' ||
    !Number.isInteger(raw.taxNotesLastReviewedYear) ||
    raw.taxNotesLastReviewedYear < 2020 ||
    raw.taxNotesLastReviewedYear > 2100
  ) {
    return null;
  }

  const regime: FireTaxRegime = {
    id: raw.id,
    label: raw.label,
    shortBadge: raw.shortBadge,
    collectionMode: raw.collectionMode as FireTaxCollectionMode,
    gainTaxBps: raw.gainTaxBps,
    has20kMonthlyExemption: raw.has20kMonthlyExemption,
    hasComeCotas: raw.hasComeCotas,
    hasIof: raw.hasIof,
    irpfGroupCode: raw.irpfGroupCode,
    irpfItemCode: raw.irpfItemCode,
    taxNotesLastReviewedYear: raw.taxNotesLastReviewedYear,
  };
  if (raw.dayTradeTaxBps !== undefined) {
    regime.dayTradeTaxBps = raw.dayTradeTaxBps;
  }
  if (raw.darfCode !== undefined) {
    regime.darfCode = raw.darfCode;
  }
  if (raw.darfMinimumCents !== undefined) {
    regime.darfMinimumCents = raw.darfMinimumCents;
  }
  return regime;
}

function parsePillar(raw: unknown): FireAssetPillar | null {
  if (!isPlainRecord(raw)) return null;
  if (!isValidStringId(raw.id)) return null;
  if (
    typeof raw.ticker !== 'string' ||
    raw.ticker.trim().length === 0 ||
    typeof raw.displayName !== 'string' ||
    typeof raw.roleLabel !== 'string' ||
    typeof raw.updatedAt !== 'string' ||
    typeof raw.isActive !== 'boolean'
  ) {
    return null;
  }
  if (
    typeof raw.category !== 'string' ||
    !VALID_CATEGORIES.has(raw.category as FirePillarCategory)
  ) {
    return null;
  }
  if (
    typeof raw.colorToken !== 'string' ||
    !VALID_COLOR_TOKENS.has(raw.colorToken as FirePillarColorToken)
  ) {
    return null;
  }
  if (
    typeof raw.ownerScope !== 'string' ||
    !VALID_OWNER_SCOPES.has(raw.ownerScope as FireAssetOwnerScope)
  ) {
    return null;
  }
  if (
    !isStrictNonNegativeBps(raw.targetWeightBps) ||
    !isStrictNonNegativeBps(raw.adminFeeBps) ||
    !isStrictNonNegativeInt(raw.currentBalanceCents) ||
    !isStrictNonNegativeInt(raw.costBasisCents)
  ) {
    return null;
  }
  const taxRegime = parseTaxRegime(raw.taxRegime);
  if (!taxRegime) return null;

  const pillar: FireAssetPillar = {
    id: raw.id,
    ticker: raw.ticker.trim().toUpperCase(),
    displayName: raw.displayName,
    roleLabel: raw.roleLabel,
    category: raw.category as FirePillarCategory,
    colorToken: raw.colorToken as FirePillarColorToken,
    targetWeightBps: raw.targetWeightBps,
    adminFeeBps: raw.adminFeeBps,
    currentBalanceCents: raw.currentBalanceCents,
    costBasisCents: raw.costBasisCents,
    ownerScope: raw.ownerScope as FireAssetOwnerScope,
    taxRegime,
    isActive: raw.isActive,
    updatedAt: raw.updatedAt,
  };

  if (raw.ownerBalances !== undefined) {
    if (!isPlainRecord(raw.ownerBalances)) return null;
    const ownerBalances: Partial<Record<FireAssetOwnerScope, number>> = {};
    for (const key of Object.getOwnPropertyNames(raw.ownerBalances)) {
      if (!VALID_OWNER_SCOPES.has(key as FireAssetOwnerScope)) {
        return null;
      }
      const val = raw.ownerBalances[key];
      if (val === undefined) continue;
      if (!isStrictNonNegativeInt(val)) return null;
      ownerBalances[key as FireAssetOwnerScope] = val;
    }
    pillar.ownerBalances = ownerBalances;
  }

  if (raw.lastUnitPriceCents !== undefined) {
    if (!isStrictNonNegativeInt(raw.lastUnitPriceCents)) return null;
    pillar.lastUnitPriceCents = raw.lastUnitPriceCents;
  }

  if (raw.driftBandBps !== undefined) {
    if (!isStrictNonNegativeBps(raw.driftBandBps) || raw.driftBandBps < 100 || raw.driftBandBps > 2000) {
      return null;
    }
    pillar.driftBandBps = raw.driftBandBps;
  }

  return pillar;
}

function parseSettings(raw: unknown): FireHorizonSettings | null {
  if (!isPlainRecord(raw)) return null;
  if (
    !isStrictNonNegativeInt(raw.monthlyTargetSpendCents) ||
    !isStrictNonNegativeInt(raw.extraBufferCents) ||
    !isStrictNonNegativeBps(raw.swrBps) ||
    raw.swrBps < 100 ||
    raw.swrBps > 1000 ||
    !isStrictNonNegativeBps(raw.realReturnBps) ||
    !isStrictNonNegativeBps(raw.inflationBps) ||
    !isStrictNonNegativeBps(raw.rebalanceBandBps)
  ) {
    return null;
  }
  const settings: FireHorizonSettings = {
    monthlyTargetSpendCents: raw.monthlyTargetSpendCents,
    extraBufferCents: raw.extraBufferCents,
    swrBps: raw.swrBps,
    realReturnBps: raw.realReturnBps,
    inflationBps: raw.inflationBps,
    rebalanceBandBps: raw.rebalanceBandBps,
  };
  if (raw.targetAgeYears !== undefined) {
    if (!isStrictNonNegativeInt(raw.targetAgeYears) || raw.targetAgeYears > 120) {
      return null;
    }
    settings.targetAgeYears = raw.targetAgeYears;
  }
  if (raw.currentAgeYears !== undefined) {
    if (!isStrictNonNegativeInt(raw.currentAgeYears) || raw.currentAgeYears > 120) {
      return null;
    }
    settings.currentAgeYears = raw.currentAgeYears;
  }
  if (raw.essentialMonthlySpendCents !== undefined) {
    if (!isStrictNonNegativeInt(raw.essentialMonthlySpendCents)) return null;
    settings.essentialMonthlySpendCents = raw.essentialMonthlySpendCents;
  }
  if (raw.comfortMonthlySpendCents !== undefined) {
    if (!isStrictNonNegativeInt(raw.comfortMonthlySpendCents)) return null;
    settings.comfortMonthlySpendCents = raw.comfortMonthlySpendCents;
  }
  if (raw.monthlyPlannedContributionCents !== undefined) {
    if (!isStrictNonNegativeInt(raw.monthlyPlannedContributionCents)) return null;
    settings.monthlyPlannedContributionCents = raw.monthlyPlannedContributionCents;
  }
  if (raw.showCockpitFreedomPill !== undefined) {
    if (typeof raw.showCockpitFreedomPill !== 'boolean') return null;
    settings.showCockpitFreedomPill = raw.showCockpitFreedomPill;
  }
  if (raw.coastYearsToRetirement !== undefined) {
    if (
      !isStrictNonNegativeInt(raw.coastYearsToRetirement) ||
      raw.coastYearsToRetirement < 1 ||
      raw.coastYearsToRetirement > 60
    ) {
      return null;
    }
    settings.coastYearsToRetirement = raw.coastYearsToRetirement;
  }
  if (raw.modeView !== undefined) {
    if (raw.modeView !== 'real' && raw.modeView !== 'nominal') return null;
    settings.modeView = raw.modeView;
  }
  if (raw.checkInCadenceMonths !== undefined) {
    if (
      !isStrictNonNegativeInt(raw.checkInCadenceMonths) ||
      raw.checkInCadenceMonths < 1 ||
      raw.checkInCadenceMonths > 24
    ) {
      return null;
    }
    settings.checkInCadenceMonths = raw.checkInCadenceMonths;
  }
  if (raw.lastCheckInAtIso !== undefined) {
    if (typeof raw.lastCheckInAtIso !== 'string') return null;
    settings.lastCheckInAtIso = raw.lastCheckInAtIso;
  }
  if (raw.nextCheckInAtIso !== undefined) {
    if (typeof raw.nextCheckInAtIso !== 'string') return null;
    settings.nextCheckInAtIso = raw.nextCheckInAtIso;
  }
  return settings;
}

function parseContributions(raw: unknown): FireContributionRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FireContributionRecord[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) return null;
    if (
      !isValidStringId(item.id) ||
      typeof item.date !== 'string' ||
      typeof item.createdAt !== 'string' ||
      !isStrictNonNegativeInt(item.totalAmountCents) ||
      !Array.isArray(item.lines)
    ) {
      return null;
    }
    const lines: FireContributionRecord['lines'] = [];
    for (const line of item.lines) {
      if (!isPlainRecord(line)) return null;
      if (
        !isValidStringId(line.pillarId) ||
        typeof line.ticker !== 'string' ||
        !isStrictNonNegativeInt(line.amountCents)
      ) {
        return null;
      }
      const parsedLine: FireContributionRecord['lines'][number] = {
        pillarId: line.pillarId,
        ticker: line.ticker,
        amountCents: line.amountCents,
      };
      if (line.plannedAmountCents !== undefined) {
        if (!isStrictNonNegativeInt(line.plannedAmountCents)) return null;
        parsedLine.plannedAmountCents = line.plannedAmountCents;
      }
      if (line.shares !== undefined) {
        if (!isStrictNonNegativeInt(line.shares)) return null;
        parsedLine.shares = line.shares;
      }
      if (line.unitPriceCents !== undefined) {
        if (!isStrictNonNegativeInt(line.unitPriceCents)) return null;
        parsedLine.unitPriceCents = line.unitPriceCents;
      }
      if (line.residualCents !== undefined) {
        if (!isStrictNonNegativeInt(line.residualCents)) return null;
        parsedLine.residualCents = line.residualCents;
      }
      lines.push(parsedLine);
    }
    const record: FireContributionRecord = {
      id: item.id,
      date: item.date,
      totalAmountCents: item.totalAmountCents,
      lines,
      createdAt: item.createdAt,
    };
    if (item.residualTotalCents !== undefined) {
      if (!isStrictNonNegativeInt(item.residualTotalCents)) return null;
      record.residualTotalCents = item.residualTotalCents;
    }
    if (item.ownerScope !== undefined) {
      if (
        typeof item.ownerScope !== 'string' ||
        !VALID_OWNER_SCOPES.has(item.ownerScope as FireAssetOwnerScope)
      ) {
        return null;
      }
      record.ownerScope = item.ownerScope as FireAssetOwnerScope;
    }
    if (typeof item.note === 'string') record.note = item.note;
    out.push(record);
  }
  return out;
}

function parseWithdrawals(raw: unknown): FireWithdrawalRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FireWithdrawalRecord[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) return null;
    if (
      !isValidStringId(item.id) ||
      typeof item.date !== 'string' ||
      typeof item.createdAt !== 'string' ||
      !isStrictNonNegativeInt(item.totalGrossCents) ||
      !isStrictNonNegativeInt(item.totalEstimatedTaxCents) ||
      !isStrictNonNegativeInt(item.totalNetCents) ||
      !Array.isArray(item.lines)
    ) {
      return null;
    }
    const lines: FireWithdrawalRecord['lines'] = [];
    for (const line of item.lines) {
      if (!isPlainRecord(line)) return null;
      if (
        !isValidStringId(line.pillarId) ||
        typeof line.ticker !== 'string' ||
        !isStrictNonNegativeInt(line.grossAmountCents) ||
        !isStrictNonNegativeInt(line.estimatedTaxCents) ||
        !isStrictNonNegativeInt(line.netAmountCents) ||
        typeof line.collectionMode !== 'string' ||
        !VALID_COLLECTION_MODES.has(line.collectionMode as FireTaxCollectionMode)
      ) {
        return null;
      }
      const parsedLine: FireWithdrawalRecord['lines'][number] = {
        pillarId: line.pillarId,
        ticker: line.ticker,
        grossAmountCents: line.grossAmountCents,
        estimatedTaxCents: line.estimatedTaxCents,
        netAmountCents: line.netAmountCents,
        collectionMode: line.collectionMode as FireTaxCollectionMode,
      };
      if (line.costBasisReducedCents !== undefined) {
        if (!isStrictNonNegativeInt(line.costBasisReducedCents)) return null;
        parsedLine.costBasisReducedCents = line.costBasisReducedCents;
      }
      if (line.gainCents !== undefined) {
        if (!isStrictNonNegativeInt(line.gainCents)) return null;
        parsedLine.gainCents = line.gainCents;
      }
      if (line.lossCents !== undefined) {
        if (!isStrictNonNegativeInt(line.lossCents)) return null;
        parsedLine.lossCents = line.lossCents;
      }
      lines.push(parsedLine);
    }
    const record: FireWithdrawalRecord = {
      id: item.id,
      date: item.date,
      totalGrossCents: item.totalGrossCents,
      totalEstimatedTaxCents: item.totalEstimatedTaxCents,
      totalNetCents: item.totalNetCents,
      lines,
      createdAt: item.createdAt,
    };
    if (item.darfGeneratedCents !== undefined) {
      if (!isStrictNonNegativeInt(item.darfGeneratedCents)) return null;
      record.darfGeneratedCents = item.darfGeneratedCents;
    }
    if (item.darfPayableNowCents !== undefined) {
      if (!isStrictNonNegativeInt(item.darfPayableNowCents)) return null;
      record.darfPayableNowCents = item.darfPayableNowCents;
    }
    if (item.ownerScope !== undefined) {
      if (
        typeof item.ownerScope !== 'string' ||
        !VALID_OWNER_SCOPES.has(item.ownerScope as FireAssetOwnerScope)
      ) {
        return null;
      }
      record.ownerScope = item.ownerScope as FireAssetOwnerScope;
    }
    if (typeof item.note === 'string') record.note = item.note;
    out.push(record);
  }
  return out;
}

function parseAnnualSnapshots(raw: unknown): FireAnnualSnapshot[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FireAnnualSnapshot[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) return null;
    if (
      !isValidStringId(item.id) ||
      typeof item.year !== 'number' ||
      !Number.isInteger(item.year) ||
      item.year < 1990 ||
      item.year > 2200 ||
      typeof item.recordedAt !== 'string' ||
      !isStrictNonNegativeInt(item.totalBalanceCents) ||
      !isStrictNonNegativeInt(item.totalCostBasisCents) ||
      !isStrictNonNegativeBps(item.inflationBpsUsed) ||
      !Array.isArray(item.pillarBalances)
    ) {
      return null;
    }
    const pillarBalances: FireAnnualSnapshot['pillarBalances'] = [];
    for (const pb of item.pillarBalances) {
      if (!isPlainRecord(pb)) return null;
      if (
        !isValidStringId(pb.pillarId) ||
        typeof pb.ticker !== 'string' ||
        !isStrictNonNegativeInt(pb.balanceCents) ||
        !isStrictNonNegativeInt(pb.costBasisCents)
      ) {
        return null;
      }
      pillarBalances.push({
        pillarId: pb.pillarId,
        ticker: pb.ticker,
        balanceCents: pb.balanceCents,
        costBasisCents: pb.costBasisCents,
      });
    }
    out.push({
      id: item.id,
      year: item.year,
      recordedAt: item.recordedAt,
      totalBalanceCents: item.totalBalanceCents,
      totalCostBasisCents: item.totalCostBasisCents,
      inflationBpsUsed: item.inflationBpsUsed,
      pillarBalances,
    });
  }
  return out;
}

function isStrictFiniteInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    !Object.is(value, -0)
  );
}

function parsePot3FireMigration(raw: unknown): Pot3FireMigrationRecord | null {
  if (!isPlainRecord(raw)) return null;
  if (
    typeof raw.status !== 'string' ||
    !VALID_MIGRATION_STATUSES.has(raw.status as Pot3FireMigrationStatus) ||
    !isStrictNonNegativeInt(raw.pot3LegacyBackupCents) ||
    !isStrictNonNegativeInt(raw.fireValueAtCheckCents) ||
    !isStrictFiniteInt(raw.gapCents) ||
    typeof raw.checkedAtLocal !== 'string'
  ) {
    return null;
  }
  const record: Pot3FireMigrationRecord = {
    status: raw.status as Pot3FireMigrationStatus,
    pot3LegacyBackupCents: raw.pot3LegacyBackupCents,
    fireValueAtCheckCents: raw.fireValueAtCheckCents,
    gapCents: raw.gapCents,
    checkedAtLocal: raw.checkedAtLocal,
  };
  if (raw.resolution !== undefined) {
    if (
      typeof raw.resolution !== 'string' ||
      !VALID_MIGRATION_RESOLUTIONS.has(raw.resolution as Pot3FireMigrationResolution)
    ) {
      return null;
    }
    record.resolution = raw.resolution as Pot3FireMigrationResolution;
  }
  if (raw.adjustmentNote !== undefined) {
    if (typeof raw.adjustmentNote !== 'string') return null;
    record.adjustmentNote = raw.adjustmentNote;
  }
  if (raw.resolvedAtLocal !== undefined) {
    if (typeof raw.resolvedAtLocal !== 'string') return null;
    record.resolvedAtLocal = raw.resolvedAtLocal;
  }
  return record;
}

function parsePendingFireContributions(
  raw: unknown,
): PendingFireContribution[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PendingFireContribution[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) return null;
    if (
      !isValidStringId(item.id) ||
      typeof item.idempotencyKey !== 'string' ||
      item.idempotencyKey.trim().length === 0 ||
      typeof item.origin !== 'string' ||
      !VALID_PENDING_ORIGINS.has(item.origin as PendingFireContributionOrigin) ||
      !isStrictNonNegativeInt(item.amountCents) ||
      item.amountCents <= 0 ||
      typeof item.createdAtLocal !== 'string' ||
      typeof item.status !== 'string' ||
      !VALID_PENDING_STATUSES.has(item.status as PendingFireContributionStatus)
    ) {
      return null;
    }
    const parsed: PendingFireContribution = {
      id: item.id,
      idempotencyKey: item.idempotencyKey,
      origin: item.origin as PendingFireContributionOrigin,
      amountCents: item.amountCents,
      createdAtLocal: item.createdAtLocal,
      status: item.status as PendingFireContributionStatus,
    };
    if (typeof item.sourceMonthKey === 'string') {
      parsed.sourceMonthKey = item.sourceMonthKey;
    }
    if (typeof item.note === 'string') {
      parsed.note = item.note;
    }
    if (typeof item.allocatedAtLocal === 'string') {
      parsed.allocatedAtLocal = item.allocatedAtLocal;
    }
    out.push(parsed);
  }
  return out;
}

/**
 * Serializa o estado da Carteira & Liberdade em envelope JSON versionado.
 */
export function exportFirePortfolioToJson(state: FirePortfolioState): string {
  const envelope: FireBackupEnvelope = {
    app: 'Juntô',
    module: 'fire_portfolio',
    schemaVersion: FIRE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    payload: state,
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Valida e interpreta um backup JSON da Carteira & Liberdade.
 * Nunca lança exceção; retorna `{ ok: false, error }` para qualquer violação.
 */
export function validateAndParseFirePortfolioJson(
  rawJson: string,
): FireJsonParseResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, error: 'Arquivo JSON vazio ou ilegível.' };
  }

  // Rejeita `-0` explícito em campos numéricos antes do JSON.parse
  if (/:\s*-0(?:\s*[,}\]]|$)/.test(rawJson)) {
    return { ok: false, error: 'Detectado valor monetário inválido (-0).' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Formato JSON inválido ou corrompido.' };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, error: 'Estrutura raiz do backup deve ser um objeto.' };
  }

  if (hasDangerousObjectKeys(rawJson, parsed)) {
    return {
      ok: false,
      error: 'Backup rejeitado por conter chaves não permitidas.',
    };
  }

  if (parsed.schemaVersion !== FIRE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão de schema não suportada (esperada v${FIRE_SCHEMA_VERSION}).`,
    };
  }

  const candidate = isPlainRecord(parsed.payload) ? parsed.payload : parsed;
  if (candidate.schemaVersion !== FIRE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão interna do estado inválida (esperada v${FIRE_SCHEMA_VERSION}).`,
    };
  }

  if (typeof candidate.isEnabled !== 'boolean' || typeof candidate.updatedAt !== 'string') {
    return { ok: false, error: 'Metadados obrigatórios ausentes no backup.' };
  }

  const settings = parseSettings(candidate.settings);
  if (!settings) {
    return { ok: false, error: 'Configurações de horizonte ou taxas inválidas.' };
  }

  if (!Array.isArray(candidate.pillars) || candidate.pillars.length === 0) {
    return { ok: false, error: 'O backup precisa conter ao menos 1 pilar ativo.' };
  }

  const pillars: FireAssetPillar[] = [];
  for (const rawPillar of candidate.pillars) {
    const parsedPillar = parsePillar(rawPillar);
    if (!parsedPillar) {
      return {
        ok: false,
        error:
          'Um ou mais pilares possuem valores inválidos, modo fiscal desconhecido ou ID reservado.',
      };
    }
    pillars.push(parsedPillar);
  }

  const weightSum = sumPillarTargetWeightsBps(pillars);
  if (weightSum !== BPS_TOTAL) {
    return {
      ok: false,
      error: `A soma dos pesos ativos deve ser exatamente 100% (10.000 bps). Recebido: ${weightSum} bps.`,
    };
  }

  const contributions = parseContributions(candidate.contributions);
  const withdrawals = parseWithdrawals(candidate.withdrawals);
  const annualSnapshots = parseAnnualSnapshots(candidate.annualSnapshots);
  if (!contributions || !withdrawals || !annualSnapshots) {
    return {
      ok: false,
      error: 'Histórico de aportes, retiradas ou fotos anuais contém dados inválidos.',
    };
  }

  const parsedState: FirePortfolioState = {
    schemaVersion: FIRE_SCHEMA_VERSION,
    isEnabled: candidate.isEnabled,
    settings,
    pillars,
    contributions,
    withdrawals,
    annualSnapshots,
    updatedAt: candidate.updatedAt,
  };
  if (candidate.accumulatedLossOffsetCents !== undefined) {
    if (!isStrictNonNegativeInt(candidate.accumulatedLossOffsetCents)) {
      return {
        ok: false,
        error: 'Saldo acumulado de prejuízo fiscal inválido.',
      };
    }
    parsedState.accumulatedLossOffsetCents = candidate.accumulatedLossOffsetCents;
  }
  if (candidate.accumulatedPendingDarfCents !== undefined) {
    if (!isStrictNonNegativeInt(candidate.accumulatedPendingDarfCents)) {
      return {
        ok: false,
        error: 'Saldo acumulado de DARF pendente inválido.',
      };
    }
    parsedState.accumulatedPendingDarfCents = candidate.accumulatedPendingDarfCents;
  }
  if (candidate.pot3FireMigration !== undefined) {
    const parsedMigration = parsePot3FireMigration(candidate.pot3FireMigration);
    if (!parsedMigration) {
      return {
        ok: false,
        error: 'Registro de conferência entre Liberdade e Carteira FIRE inválido.',
      };
    }
    parsedState.pot3FireMigration = parsedMigration;
  }
  if (candidate.pendingFireContributions !== undefined) {
    const parsedPending = parsePendingFireContributions(
      candidate.pendingFireContributions,
    );
    if (!parsedPending) {
      return {
        ok: false,
        error: 'Lista de aportes a distribuir inválida.',
      };
    }
    parsedState.pendingFireContributions = parsedPending;
  }

  return {
    ok: true,
    state: parsedState,
  };
}

/**
 * Escapa uma célula CSV prevenindo CSV Formula Injection (OWASP).
 */
export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Exporta um snapshot CSV seguro da Carteira de ETFs com proteção contra formula injection.
 */
export function exportFirePortfolioSnapshotCsv(
  state: FirePortfolioState,
): string {
  const header = [
    'ticker',
    'nome',
    'papel',
    'categoria',
    'peso_alvo_bps',
    'taxa_adm_bps',
    'saldo_centavos',
    'saldo_brl',
    'custo_medio_centavos',
    'custo_medio_brl',
    'regime_fiscal',
    'irpf_grupo',
    'irpf_codigo',
    'ano_revisao_fiscal',
  ]
    .map(escapeCsvCell)
    .join(',');

  const rows = state.pillars.map((pillar) =>
    [
      pillar.ticker,
      pillar.displayName,
      pillar.roleLabel,
      pillar.category,
      pillar.targetWeightBps,
      pillar.adminFeeBps,
      pillar.currentBalanceCents,
      formatBRL(pillar.currentBalanceCents),
      pillar.costBasisCents,
      formatBRL(pillar.costBasisCents),
      pillar.taxRegime.shortBadge,
      pillar.taxRegime.irpfGroupCode,
      pillar.taxRegime.irpfItemCode,
      pillar.taxRegime.taxNotesLastReviewedYear,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header, ...rows].join('\n');
}
