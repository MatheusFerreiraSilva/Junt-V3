/**
 * Contrato Estrito de Tipagem do Módulo FIRE & Carteira do "Juntô" (Protocolos 13 & 14).
 *
 * REGRAS INVIOLÁVEIS:
 * - Todo valor monetário é inteiro em centavos de BRL (`Cents`).
 * - Toda taxa ou peso percentual é inteiro em basis points (`Bps`, onde `10000 === 100,00%`).
 * - Proibido float solto em saldo, `-0`, `NaN`, `Infinity` ou termos específicos de profissão.
 */

export type Cents = number;
export type Bps = number;

export const FIRE_SCHEMA_VERSION = 1 as const;
export const FIRE_WHATIF_ID_PREFIX = '__fire_whatif_' as const;
export const BPS_TOTAL = 10000 as const;

export type FireTaxCollectionMode = 'darf_6015' | 'withheld_irrf' | 'exempt';

export type FireAssetOwnerScope = 'joint' | 'partnerA' | 'partnerB';

export type FirePillarCategory =
  | 'equity_global'
  | 'fixed_income_inflation'
  | 'fixed_income_short_inflation'
  | 'equity_brazil_dividends';

export type FirePillarColorToken = 'cobalt' | 'emerald' | 'amber' | 'coral';

export interface FireTaxRegime {
  id: string;
  label: string;
  shortBadge: string;
  collectionMode: FireTaxCollectionMode;
  gainTaxBps: Bps;
  dayTradeTaxBps?: Bps;
  has20kMonthlyExemption: boolean;
  hasComeCotas: boolean;
  hasIof: boolean;
  irpfGroupCode: string;
  irpfItemCode: string;
  darfCode?: string;
  darfMinimumCents?: Cents;
  taxNotesLastReviewedYear: number;
}

export interface FireAssetPillar {
  id: string;
  ticker: string;
  displayName: string;
  roleLabel: string;
  category: FirePillarCategory;
  colorToken: FirePillarColorToken;
  targetWeightBps: Bps;
  driftBandBps?: Bps;
  adminFeeBps: Bps;
  currentBalanceCents: Cents;
  costBasisCents: Cents;
  ownerScope: FireAssetOwnerScope;
  ownerBalances?: Partial<Record<FireAssetOwnerScope, Cents>>;
  lastUnitPriceCents?: Cents;
  taxRegime: FireTaxRegime;
  isActive: boolean;
  updatedAt: string;
}

export interface FireContributionLine {
  pillarId: string;
  ticker: string;
  amountCents: Cents;
  plannedAmountCents?: Cents;
  shares?: number;
  unitPriceCents?: Cents;
  residualCents?: Cents;
}

export interface FireContributionRecord {
  id: string;
  date: string;
  totalAmountCents: Cents;
  residualTotalCents?: Cents;
  ownerScope?: FireAssetOwnerScope;
  lines: FireContributionLine[];
  note?: string;
  createdAt: string;
}

export interface FireWithdrawalLine {
  pillarId: string;
  ticker: string;
  grossAmountCents: Cents;
  costBasisReducedCents?: Cents;
  gainCents?: Cents;
  lossCents?: Cents;
  estimatedTaxCents: Cents;
  netAmountCents: Cents;
  collectionMode: FireTaxCollectionMode;
}

export interface FireWithdrawalRecord {
  id: string;
  date: string;
  totalGrossCents: Cents;
  totalEstimatedTaxCents: Cents;
  totalNetCents: Cents;
  darfGeneratedCents?: Cents;
  darfPayableNowCents?: Cents;
  ownerScope?: FireAssetOwnerScope;
  lines: FireWithdrawalLine[];
  note?: string;
  createdAt: string;
}

export interface FireAnnualSnapshot {
  id: string;
  year: number;
  recordedAt: string;
  totalBalanceCents: Cents;
  totalCostBasisCents: Cents;
  inflationBpsUsed: Bps;
  pillarBalances: Array<{
    pillarId: string;
    ticker: string;
    balanceCents: Cents;
    costBasisCents: Cents;
  }>;
}

export interface FireHorizonSettings {
  monthlyTargetSpendCents: Cents;
  essentialMonthlySpendCents?: Cents;
  comfortMonthlySpendCents?: Cents;
  extraBufferCents: Cents;
  swrBps: Bps;
  realReturnBps: Bps;
  inflationBps: Bps;
  rebalanceBandBps: Bps;
  targetAgeYears?: number;
  currentAgeYears?: number;
  monthlyPlannedContributionCents?: Cents;
  showCockpitFreedomPill?: boolean;
  coastYearsToRetirement?: number;
  modeView?: 'real' | 'nominal';
  checkInCadenceMonths?: number;
  lastCheckInAtIso?: string;
  nextCheckInAtIso?: string;
}

export type Pot3FireMigrationStatus =
  | 'not_needed'
  | 'pending_review'
  | 'migrated'
  | 'kept_pending_allocation';

export type Pot3FireMigrationResolution =
  | 'distribute_by_target_weights'
  | 'keep_unallocated_pending'
  | 'use_fire_as_truth'
  | 'record_gap_as_adjustment';

export interface Pot3FireMigrationRecord {
  status: Pot3FireMigrationStatus;
  resolution?: Pot3FireMigrationResolution;
  pot3LegacyBackupCents: Cents;
  fireValueAtCheckCents: Cents;
  /** Diferença `fireValueAtCheckCents - pot3LegacyBackupCents`. */
  gapCents: Cents;
  adjustmentNote?: string;
  checkedAtLocal: string;
  resolvedAtLocal?: string;
}

export type PendingFireContributionOrigin =
  | 'windfall_split'
  | 'monthly_closing'
  | 'manual_pot_contribution'
  | 'migration_adjustment';

export type PendingFireContributionStatus =
  | 'pending'
  | 'allocated'
  | 'cancelled';

export interface PendingFireContribution {
  id: string;
  idempotencyKey: string;
  origin: PendingFireContributionOrigin;
  amountCents: Cents;
  createdAtLocal: string;
  sourceMonthKey?: string;
  note?: string;
  status: PendingFireContributionStatus;
  allocatedAtLocal?: string;
}

export interface FirePortfolioState {
  schemaVersion: typeof FIRE_SCHEMA_VERSION;
  isEnabled: boolean;
  settings: FireHorizonSettings;
  pillars: FireAssetPillar[];
  contributions: FireContributionRecord[];
  withdrawals: FireWithdrawalRecord[];
  annualSnapshots: FireAnnualSnapshot[];
  accumulatedLossOffsetCents?: Cents;
  accumulatedPendingDarfCents?: Cents;
  /** Registro opcional da migração assistida Pote 3 → Carteira FIRE (Etapa V3-06). */
  pot3FireMigration?: Pot3FireMigrationRecord;
  /** Fila idempotente opcional de aportes aguardando distribuição na Carteira FIRE (Etapa V3-06). */
  pendingFireContributions?: PendingFireContribution[];
  updatedAt: string;
}

export interface FireBackupEnvelope {
  app: 'Juntô';
  module: 'fire_portfolio';
  schemaVersion: typeof FIRE_SCHEMA_VERSION;
  exportedAt: string;
  payload: FirePortfolioState;
}
