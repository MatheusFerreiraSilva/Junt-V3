import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { NavDestination } from '../components/ui/FloatingPillDock';
import {
  createSeedSnapshot,
  type SeedScenarioKey,
} from '../data/seedHouseholdData';
import {
  buildAllowancePeriodClosePatch,
  computeAllowanceMonthlySummary,
  isEligibleAllowanceExpense,
  normalizeAllowanceConfig,
} from '../domain/allowanceEngine';
import { calculateInstallmentAnticipation } from '../domain/creditDebitEngine';
import {
  commitStampedAllowanceDecision,
  createWishQuarantineItem,
  type DecisionSimulationResult,
} from '../domain/decisionEngine';
import { selectFullAppSnapshot } from '../domain/domainSelectors';
import { resolveWishAsAvoidedPure } from '../domain/decisionArenaHelpers';
import {
  evaluateDopamineEvent,
  normalizeDopamineProfile,
} from '../domain/dopamineDirector';
import {
  applyBankDeltasToAccounts,
  normalizeAndValidateSplitPayments,
  resolveTransactionBankDeltas,
} from '../domain/familyPoolHelpers';
import {
  cancelPendingFireContribution,
  markPendingFireContributionAllocated,
  reconcilePendingFireContributions,
} from '../domain/freedomFireBridge';
import {
  mapLegacyDestinationToModule,
  mapModuleToLegacyDestination,
  resolveDefaultSubModule,
} from '../domain/microenvironmentConfig';
import {
  buildMonthlyClosingCommitPlan,
  buildMonthlyClosingRitualPreview,
  type MonthlyClosingCommitChoices,
  type MonthlyClosingRitualPreview,
} from '../domain/monthlyClosingEngine';
import {
  addMonthsToMonthKey,
  resolveFirstInstallmentMonth,
} from '../domain/occurrenceProjection';
import type { OmniEntryKind } from '../domain/omniInputParser';
import { validateBudgetRebalance } from '../domain/rebalanceBudgetEngine';
import {
  buildMaterializedEntryFromOccurrence,
  type ProjectedRecurringOccurrence,
} from '../domain/recurringEngine';
import { buildReconciliationAdjustment } from '../domain/rolloverAndReconciliationEngine';
import { evaluateProtocolXStatus } from '../domain/shieldEngine';
import {
  applyTransactionOutlierFlag,
  skipPlannedExpenseForMonth,
  upsertInvoiceReserve,
  upsertPlannedExpenseConfirmation,
  type UpsertInvoiceReserveInput,
  type UpsertPlannedExpenseInput,
} from '../domain/spendingTruthEngine';
import type { ImportedStatementCandidate } from '../domain/statementImportParser';
import {
  calculateShiftNetBreakdown,
  resolveEffectiveTaxRate,
} from '../domain/taxShiftEngine';
import { resolveShiftExpectedNetCents } from '../domain/shiftsEngine';
import {
  markAlertKeysAsRead,
  mergeAlertPreferences,
  parseLocalDateParts,
  setAlertUserStateEntry,
} from '../domain/upcomingAndAlertsEngine';
import { resolveHouseholdPartners } from '../domain/unifiedLedger';
import {
  defaultCloudSyncAdapter,
  type CloudSyncStatus,
} from '../services/firebaseAdapter';
import {
  DEFAULT_ELASTICITY_CONFIG,
  loadPersistedSnapshot,
  loadUIPreferences,
  migrateSnapshotToV2,
  savePersistedSnapshot,
  saveUIPreferences,
} from '../services/storagePersistence';
import type {
  AlertPreferences,
  AlertUserStatus,
  AllowanceCarryoverLedger,
  AllowanceConfig,
  AllowanceFundingSource,
  BankAccount,
  BudgetElasticityConfig,
  BudgetReinforcement,
  CareerCost,
  Cents,
  CompoundProjectionConfig,
  CoupleAgreement,
  CreditCard,
  DomainSnapshotInput,
  DreamGoal,
  ExperienceTier,
  FixedBillStatus,
  FullAppDomainSnapshot,
  HouseholdSettings,
  InstallmentPurchase,
  ISODate,
  LearnedMerchantRule,
  LiquidityTier,
  MedicalShift,
  MedicalTaxProfile,
  MonthKey,
  PotMovement,
  ProfileMode,
  ReconciliationReason,
  RecurringRule,
  ShiftLifecycleStatus,
  ShiftPaymentEntry,
  SplitRuleMode,
  SubModuleId,
  SuperTabId,
  SuperTabViewMode,
  ThemeMode,
  Transaction,
  ViewScope,
  WishQuarantineItem,
  BudgetElasticityMode,
} from '../types/finance';
import type {
  PendingFireContribution,
  Pot3FireMigrationRecord,
} from '../types/fire';
import {
  allocateByWeights,
  formatBRL,
  safeAdd,
  safeSub,
  sanitizeNumber,
  splitInstallmentCents,
} from '../utils/currency';

export const DEFAULT_REFERENCE_DATE: ISODate = '2026-12-14';
export const DEFAULT_MONTH_KEY: MonthKey = '2026-12';

export interface UndoEntry {
  label: string;
  previousState: DomainSnapshotInput;
  previousScenarioKey: SeedScenarioKey;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'warning' | 'info';
  canUndo?: boolean;
}

export interface FinanceDataContextValue {
  state: DomainSnapshotInput;
  snapshot: FullAppDomainSnapshot;
  scenarioKey: SeedScenarioKey;
  syncStatus: CloudSyncStatus;
  isFirebaseConfigured: boolean;
  lastUndoAction: UndoEntry | null;
}

export interface UIStateContextValue {
  activeDestination: NavDestination;
  setActiveDestination: (destination: NavDestination) => void;
  activeSuperTab: SuperTabId;
  activeSubModule: SubModuleId;
  activeViewMode: SuperTabViewMode;
  lastSubModuleBySuperTab: Record<SuperTabId, SubModuleId>;
  openSuperTabHub: (superTab: SuperTabId) => void;
  openSubModule: (superTab: SuperTabId, subModule: SubModuleId) => void;
  openSettingsPanel: () => void;
  closeSettingsPanel: () => void;
  navigateToModule: (superTab: SuperTabId, subModule?: SubModuleId) => void;
  isCommandLauncherOpen: boolean;
  setCommandLauncherOpen: (open: boolean) => void;
  isClosingRitualOpen: boolean;
  setClosingRitualOpen: (open: boolean) => void;
  isWhatIfDrawerOpen: boolean;
  setWhatIfDrawerOpen: (open: boolean) => void;
  reconcilingAccountId: string | null;
  setReconcilingAccountId: (accountId: string | null) => void;
  targetMonth: MonthKey;
  setTargetMonth: (monthKey: MonthKey) => void;
  stepMonth: (offset: number) => void;
  referenceDate: ISODate;
  viewScope: ViewScope;
  setViewScope: (scope: ViewScope) => void;
  themeMode: ThemeMode;
  setThemeMode: (theme: ThemeMode) => void;
  resolvedTheme: 'obsidian_dark' | 'warm_paper_light';
  selectedCreditCardId: string | 'all';
  setSelectedCreditCardId: (cardId: string | 'all') => void;
  forecastHorizonMonths: 3 | 6 | 12 | 24;
  setForecastHorizonMonths: (horizon: 3 | 6 | 12 | 24) => void;
  isOmniOpen: boolean;
  omniInitialKind?: OmniEntryKind;
  openOmni: (initialKind?: OmniEntryKind) => void;
  closeOmni: () => void;
  isNotificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  isAssistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  isGeminiOpen: boolean;
  setGeminiOpen: (open: boolean) => void;
  isImportOpen: boolean;
  setImportOpen: (open: boolean) => void;
  isOnboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  isShortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  readNotificationIds: string[];
  markNotificationRead: (id: string) => void;
  toastMessage: ToastMessage | null;
  dismissToast: () => void;
}

export interface FinanceActionsContextValue {
  undoLastAction: () => void;
  addTransaction: (
    input: Omit<Transaction, 'id' | 'householdId' | 'monthKey' | 'createdAt'>,
  ) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;
  resolveTransactionTriage: (
    id: string,
    action: 'verify' | 'discard_duplicate',
  ) => void;
  addInstallmentPurchase: (
    input: Omit<
      InstallmentPurchase,
      | 'id'
      | 'householdId'
      | 'installmentAmountCents'
      | 'firstInstallmentMonth'
      | 'anticipatedCount'
      | 'anticipationDiscountCents'
      | 'isActive'
    >,
  ) => void;
  anticipateInstallment: (
    installmentId: string,
    count: number,
    discountCents: Cents,
  ) => void;
  toggleFixedBillStatus: (billId: string, monthKey: MonthKey) => void;
  applyBudgetRebalance: (params: {
    fromCategoryId: string | 'free_reserve';
    toCategoryId: string;
    amountCents: Cents;
    reason?: string;
  }) => { valid: boolean; reason?: string };
  setCategoryBaseBudget: (
    categoryId: string,
    monthKey: MonthKey,
    baseLimitCents: Cents,
  ) => void;
  addMedicalShift: (
    input: Omit<
      MedicalShift,
      'id' | 'householdId' | 'monthKey' | 'taxRateSnapshot' | 'taxReservedCents'
    >,
  ) => void;
  transitionMedicalShiftStatus: (
    shiftId: string,
    nextStatus: ShiftLifecycleStatus,
    payload?: {
      actualPaymentDate?: ISODate;
      deductionsOrGlosasCents?: Cents;
      targetAccountId?: string;
    },
  ) => void;
  recordShiftPartialPayment: (
    shiftId: string,
    entry: Omit<ShiftPaymentEntry, 'id'>,
  ) => { ok: boolean; error?: string };
  updateShiftCollectionMeta: (
    shiftId: string,
    patch: {
      invoiceOrGuideRef?: string | null;
      disputeNote?: string | null;
      promisedPaymentDateLocal?: ISODate | null;
    },
  ) => { ok: boolean; error?: string };
  addCareerCost: (input: Omit<CareerCost, 'id' | 'householdId'>) => void;
  toggleCareerCost: (costId: string) => void;
  deleteCareerCost: (costId: string) => void;
  recordPotMovement: (input: Omit<PotMovement, 'id' | 'monthKey'>) => void;
  addDreamGoal: (dream: Omit<DreamGoal, 'id'>) => void;
  allocateToDreamGoal: (dreamId: string, amountCents: Cents) => void;
  executeWindfallSplit: (
    totalWindfallCents: Cents,
    weights: [number, number, number],
  ) => void;
  updateHouseholdSettings: (patch: Partial<HouseholdSettings>) => void;
  updatePartnerIncomeWeights: (partnerAWeight: number) => void;
  addBankAccount: (
    input: Omit<BankAccount, 'id' | 'currentBalanceCents'>,
  ) => void;
  addCreditCard: (input: Omit<CreditCard, 'id'>) => void;
  switchProfileMode: (mode: ProfileMode) => void;
  switchExperienceTier: (tier: ExperienceTier) => void;
  saveCoupleAgreement: (
    agreement: Omit<
      CoupleAgreement,
      'id' | 'householdId' | 'updatedAt' | 'history'
    > & { id?: string },
  ) => void;
  switchScenario: (scenario: SeedScenarioKey) => void;
  resetScenario: () => void;
  importSnapshot: (imported: DomainSnapshotInput) => void;
  importStatementCandidates: (params: {
    candidates: ImportedStatementCandidate[];
    format: 'ofx' | 'csv' | 'text' | 'json';
    targetAccountId?: string;
    targetCreditCardId?: string;
    convertInstallmentsToSinglePurchase?: boolean;
  }) => { importedTransactions: number; importedInstallments: number };
  completeOnboardingSetup: (params: {
    profileMode: ProfileMode;
    experienceTier: ExperienceTier;
    householdName: string;
    partnerAName: string;
    partnerBName?: string;
    splitRuleMode: SplitRuleMode;
    seedChoice: 'demo' | 'clean_slate';
  }) => void;
  // Protocolo CADÊNCIA (V2.2)
  upsertRecurringRule: (
    rule: Omit<RecurringRule, 'id' | 'householdId' | 'historicalAmountsCents'> & {
      id?: string;
      historicalAmountsCents?: Cents[];
    },
  ) => void;
  deleteRecurringRule: (ruleId: string) => void;
  materializeRecurringOccurrence: (
    occurrence: ProjectedRecurringOccurrence,
    overrideAmountCents?: Cents,
  ) => { created: boolean; entityId?: string };
  saveLearnedMerchantRules: (
    rules: Array<
      Omit<LearnedMerchantRule, 'updatedAt' | 'hitCount'> & {
        updatedAt?: string;
        hitCount?: number;
      }
    >,
  ) => void;
  removeLearnedMerchantRule: (normalizedPattern: string) => void;
  // Protocolo LASTRO (V2.2)
  updateWealthPotConfig: (
    potId: string,
    patch: {
      name?: string;
      liquidityTier?: LiquidityTier;
      projectionConfig?: CompoundProjectionConfig;
      targetCents?: Cents;
      targetAmountCents?: Cents;
      monthlyContributionGoalCents?: Cents;
    },
  ) => void;
  // Protocolo ORÁCULO (V2.2)
  upsertMedicalTaxProfile: (
    profile: Omit<MedicalTaxProfile, 'id'> & { id?: string },
  ) => void;
  deleteMedicalTaxProfile: (profileId: string) => void;
  // Protocolo ROLLOVER (V2.2)
  updateBudgetElasticityConfig: (patch: Partial<BudgetElasticityConfig>) => void;
  calibrateAccountRealBalance: (params: {
    accountId: string;
    realReportedBalanceCents: Cents;
    reason: ReconciliationReason;
    date?: ISODate;
    note?: string;
  }) => { adjusted: boolean; deltaCents: Cents };
  // Protocolo DECISÃO (V2.2)
  commitDecisionPurchase: (params: {
    title: string;
    amountCents: Cents;
    installments: number;
    fundingSource: AllowanceFundingSource;
    cardId?: string;
    accountId?: string;
    categoryId?: string;
    purchaseDate?: ISODate;
    scope?: ViewScope;
    paidByUid?: string;
    simulation?: DecisionSimulationResult;
  }) => { purchaseId?: string; transactionId?: string; commitmentId?: string };
  addWishToQuarantine: (params: {
    title: string;
    amountCents: Cents;
    fundingSource: AllowanceFundingSource;
    desiredInstallments: number;
    catalogItemId?: string;
    reasonNote?: string;
    createdAtISO?: string;
  }) => WishQuarantineItem;
  updateWishQuarantineStatus: (
    wishId: string,
    status: WishQuarantineItem['status'],
    extendHours?: number,
  ) => void;
  removeWishFromQuarantine: (wishId: string) => void;
  // Protocolo FECHAMENTO (V2.2)
  commitMonthlyClosingRitual: (
    choices: MonthlyClosingCommitChoices & {
      intentionNote?: string;
      elasticityMode?: BudgetElasticityMode;
    },
    overridePreview?: MonthlyClosingRitualPreview,
  ) => { committed: boolean; isRecalibration: boolean; recordId: string };
  updateDopaminePreferences: (
    patch: Partial<
      Pick<
        NonNullable<DomainSnapshotInput['dopamineProfile']>,
        'intensity' | 'soundEnabled' | 'hapticsEnabled' | 'ambientMotionEnabled'
      >
    >,
  ) => void;
  recordDopamineEvent: (
    event: Parameters<typeof evaluateDopamineEvent>[0],
    ctx?: Partial<Parameters<typeof evaluateDopamineEvent>[1]>,
  ) => ReturnType<typeof evaluateDopamineEvent>;
  // Ponte Liberdade = Carteira FIRE (Etapa V3-06)
  enqueuePendingFireContribution: (event: PendingFireContribution) => void;
  markFireContributionAllocated: (
    idempotencyKey: string,
    allocatedAtLocal?: string,
  ) => void;
  cancelFireContribution: (idempotencyKey: string) => void;
  savePot3FireMigrationRecord: (record: Pot3FireMigrationRecord | null) => void;
  // Gasto Real, Gasto Programado e Guardado para Fatura (Etapa V3-08)
  setTransactionOutlier: (
    txId: string,
    isOutlier: boolean,
    outlierReason?: string,
  ) => void;
  upsertPlannedExpenseStatus: (input: UpsertPlannedExpenseInput) => void;
  skipPlannedExpenseMonth: (params: {
    ruleId: string;
    monthKey: MonthKey;
    estimatedAmountCents: Cents;
    note?: string;
  }) => void;
  upsertInvoiceReserveEntry: (input: UpsertInvoiceReserveInput) => void;
  // Próximos dias & Sino de Avisos (Etapa V3-10 · Protocolo 20)
  setAlertUserState: (
    key: string,
    status: AlertUserStatus,
    snoozedUntilDateLocal?: ISODate | null,
  ) => void;
  markAllAlertsRead: (keys: readonly string[]) => void;
  updateAlertPreferences: (patch: Partial<AlertPreferences>) => void;
  // Engine "Mesada" Opcional (Etapa V3-11)
  updateAllowanceConfig: (patch: Partial<AllowanceConfig>) => void;
  assignTransactionAllowancePartner: (
    txId: string,
    partnerId: string | null,
  ) => void;
  applyAllowanceCarryoverClose: (
    sourceMonthKey: MonthKey,
    nextMonthKey: MonthKey,
  ) => AllowanceCarryoverLedger | null;
}

const FinanceDataContext = createContext<FinanceDataContextValue | null>(null);
const UIStateContext = createContext<UIStateContextValue | null>(null);
const FinanceActionsContext = createContext<FinanceActionsContextValue | null>(
  null,
);

function createUniqueId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function scenarioForProfileMode(mode: ProfileMode): SeedScenarioKey {
  switch (mode) {
    case 'medical_shift':
      return 'medical_shift';
    case 'college_mode':
      return 'college_mode';
    case 'couple_standard':
    case 'individual_solo':
    default:
      return 'couple_standard';
  }
}

function applySettledTransactionToAccounts(
  accounts: DomainSnapshotInput['accounts'],
  tx: Transaction,
  directionSign: 1 | -1,
): DomainSnapshotInput['accounts'] {
  const deltas = resolveTransactionBankDeltas(tx, directionSign);
  return applyBankDeltasToAccounts(accounts, deltas);
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialPersisted = useMemo(() => loadPersistedSnapshot(), []);
  const initialPrefs = useMemo(() => loadUIPreferences(), []);

  const [scenarioKey, setScenarioKey] = useState<SeedScenarioKey>(
    () => initialPersisted?.scenarioKey ?? 'couple_standard',
  );
  const [state, setState] = useState<DomainSnapshotInput>(() =>
    migrateSnapshotToV2(
      initialPersisted?.snapshot ??
        createSeedSnapshot('couple_standard', DEFAULT_REFERENCE_DATE),
    ),
  );
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(
    () => defaultCloudSyncAdapter.status,
  );

  // UI state (navegação em 2 níveis: Hub da Super-Aba vs. Módulo Ativo vs. Ajustes Utilitários)
  const [activeDestination, setActiveDestinationState] =
    useState<NavDestination>('cockpit');
  const [activeSuperTab, setActiveSuperTab] =
    useState<SuperTabId>('cockpit');
  const [activeSubModule, setActiveSubModule] =
    useState<SubModuleId>('overview');
  const [activeViewMode, setActiveViewMode] =
    useState<SuperTabViewMode>('module');
  const [lastSubModuleBySuperTab, setLastSubModuleBySuperTab] = useState<
    Record<SuperTabId, SubModuleId>
  >(() => ({
    cockpit: 'overview',
    operations: resolveDefaultSubModule(
      'operations',
      (initialPersisted?.snapshot ?? createSeedSnapshot('couple_standard', DEFAULT_REFERENCE_DATE))
        .household.profileMode,
    ),
    wealth: 'shield',
    strategy: 'couple_sync',
  }));
  const previousNavRef = useRef<{
    superTab: SuperTabId;
    subModule: SubModuleId;
    viewMode: Exclude<SuperTabViewMode, 'settings'>;
  }>({
    superTab: 'cockpit',
    subModule: 'overview',
    viewMode: 'module',
  });
  const [isCommandLauncherOpen, setCommandLauncherOpen] = useState(false);
  const [isClosingRitualOpen, setClosingRitualOpen] = useState(false);
  const [isWhatIfDrawerOpen, setWhatIfDrawerOpen] = useState(false);
  const [reconcilingAccountId, setReconcilingAccountId] = useState<string | null>(
    null,
  );
  const [targetMonth, setTargetMonth] = useState<MonthKey>(
    () => initialPrefs?.targetMonth ?? DEFAULT_MONTH_KEY,
  );
  const [viewScope, setViewScope] = useState<ViewScope>(
    () => initialPrefs?.viewScope ?? 'couple',
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    () =>
      initialPrefs?.themeMode ??
      initialPersisted?.snapshot.household.settings.theme ??
      'obsidian_dark',
  );
  const [selectedCreditCardId, setSelectedCreditCardId] = useState<
    string | 'all'
  >('all');
  const [forecastHorizonMonths, setForecastHorizonMonths] = useState<
    3 | 6 | 12 | 24
  >(12);
  const [isOmniOpen, setIsOmniOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('action') === 'omni';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('action') === 'omni') {
        url.searchParams.delete('action');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignora ambiente sem history.replaceState
    }
  }, []);
  const [omniInitialKind, setOmniInitialKind] = useState<
    OmniEntryKind | undefined
  >(undefined);
  const [isNotificationsOpen, setNotificationsOpen] = useState(false);
  const [isAssistantOpen, setAssistantOpen] = useState(false);
  const [isImportOpen, setImportOpen] = useState(false);
  const [isOnboardingOpen, setOnboardingOpen] = useState(false);
  const [isShortcutsOpen, setShortcutsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<ToastMessage | null>(null);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const resolvedTheme: 'obsidian_dark' | 'warm_paper_light' =
    themeMode === 'system'
      ? systemPrefersDark
        ? 'obsidian_dark'
        : 'warm_paper_light'
      : themeMode;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolvedTheme);
    }
  }, [resolvedTheme]);

  // Persistência Local-First automática
  useEffect(() => {
    savePersistedSnapshot(state, scenarioKey);
    if (defaultCloudSyncAdapter.isConfigured) {
      void defaultCloudSyncAdapter
        .pushSnapshotOrMutation(state.household.id, state)
        .then(() => {
          setSyncStatus(defaultCloudSyncAdapter.status);
        });
    } else {
      setSyncStatus('local_only');
    }
  }, [state, scenarioKey]);

  useEffect(() => {
    saveUIPreferences({ themeMode, viewScope, targetMonth });
  }, [themeMode, viewScope, targetMonth]);

  // Subscrição opcional Cloud Sync
  useEffect(() => {
    if (!defaultCloudSyncAdapter.isConfigured) return;
    const unsub = defaultCloudSyncAdapter.subscribeHouseholdSnapshot(
      state.household.id,
      (remote) => {
        setState(remote);
        setSyncStatus(defaultCloudSyncAdapter.status);
      },
    );
    return unsub;
  }, [state.household.id]);

  // Auto-dismiss Toast
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'success',
      canUndo = true,
    ) => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
      setToastMessage({
        id: createUniqueId('toast'),
        text,
        tone,
        canUndo,
      });
      if (typeof window !== 'undefined') {
        toastTimerRef.current = window.setTimeout(() => {
          setToastMessage(null);
        }, 5500);
      }
    },
    [],
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(null);
  }, []);

  // Auto-abertura segura do Onboarding apenas em conta limpa sem lançamentos e sem histórico prévio
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const seen = window.localStorage.getItem('junto_os_onboarding_seen_v1');
      if (!seen && scenarioKey === 'clean_slate' && state.transactions.length === 0) {
        setOnboardingOpen(true);
      }
    } catch {
      // Ignora acesso bloqueado a localStorage
    }
  }, [scenarioKey, state.transactions.length]);

  // Atalhos globais gerenciados pelo hook dedicado `useKeyboardShortcuts` (Etapa 19).

  // FACHADA ÚNICA: toda derivação financeira do app vem exclusivamente de selectFullAppSnapshot
  const rawSnapshot = useMemo(
    () =>
      selectFullAppSnapshot(state, {
        targetMonth,
        referenceDate: DEFAULT_REFERENCE_DATE,
        viewScope,
        selectedCreditCardId,
        forecastHorizonMonths,
      }),
    [state, targetMonth, viewScope, selectedCreditCardId, forecastHorizonMonths],
  );

  const snapshot = useMemo<FullAppDomainSnapshot>(() => {
    const readSet = new Set(readNotificationIds);
    return {
      ...rawSnapshot,
      notifications: rawSnapshot.notifications.map((n) => ({
        ...n,
        isRead: n.isRead || readSet.has(n.id),
      })),
    };
  }, [rawSnapshot, readNotificationIds]);

  const stateRef = useRef(state);
  stateRef.current = state;
  const scenarioRef = useRef(scenarioKey);
  scenarioRef.current = scenarioKey;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const commitStateMutation = useCallback(
    (
      label: string,
      updater: (prev: DomainSnapshotInput) => DomainSnapshotInput,
      options?: {
        nextScenarioKey?: SeedScenarioKey;
        toastTone?: ToastMessage['tone'];
        skipUndo?: boolean;
      },
    ) => {
      setState((prev) => {
        const next = updater(prev);
        if (!options?.skipUndo) {
          setUndoStack((stack) => [
            {
              label,
              previousState: prev,
              previousScenarioKey: scenarioRef.current,
            },
            ...stack.slice(0, 9),
          ]);
        }
        return next;
      });
      if (options?.nextScenarioKey) {
        setScenarioKey(options.nextScenarioKey);
      }
      showToast(label, options?.toastTone ?? 'success', !options?.skipUndo);
    },
    [showToast],
  );

  const undoLastAction = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const [latest, ...rest] = stack;
      setState(latest.previousState);
      setScenarioKey(latest.previousScenarioKey);
      showToast(`Ação desfeita: ${latest.label}`, 'info', false);
      return rest;
    });
  }, [showToast]);

  const stepMonth = useCallback((offset: number) => {
    setTargetMonth((prev) => addMonthsToMonthKey(prev, offset));
  }, []);

  const lastSubModuleRef = useRef(lastSubModuleBySuperTab);
  lastSubModuleRef.current = lastSubModuleBySuperTab;
  const activeSuperTabRef = useRef(activeSuperTab);
  activeSuperTabRef.current = activeSuperTab;
  const activeSubModuleRef = useRef(activeSubModule);
  activeSubModuleRef.current = activeSubModule;
  const activeViewModeRef = useRef(activeViewMode);
  activeViewModeRef.current = activeViewMode;

  const openSuperTabHub = useCallback((superTab: SuperTabId) => {
    const remembered = lastSubModuleRef.current[superTab];
    setActiveSuperTab(superTab);
    setActiveViewMode('hub');
    setActiveDestinationState(mapModuleToLegacyDestination(superTab, remembered));
    setCommandLauncherOpen(false);
  }, []);

  const openSubModule = useCallback(
    (superTab: SuperTabId, subModule: SubModuleId) => {
      const profileMode = stateRef.current.household.profileMode;
      if (
        superTab === 'operations' &&
        subModule === 'shifts' &&
        profileMode !== 'medical_shift'
      ) {
        setActiveSuperTab('operations');
        setActiveSubModule('ledger');
        setActiveViewMode('hub');
        setActiveDestinationState('flow');
        setCommandLauncherOpen(false);
        return;
      }

      setActiveSuperTab(superTab);
      setActiveSubModule(subModule);
      setActiveViewMode('module');
      setLastSubModuleBySuperTab((prev) => ({
        ...prev,
        [superTab]: subModule,
      }));
      setActiveDestinationState(
        mapModuleToLegacyDestination(superTab, subModule),
      );
      setCommandLauncherOpen(false);
    },
    [],
  );

  const openSettingsPanel = useCallback(() => {
    if (activeViewModeRef.current !== 'settings') {
      previousNavRef.current = {
        superTab: activeSuperTabRef.current,
        subModule: activeSubModuleRef.current,
        viewMode: activeViewModeRef.current,
      };
    }
    setActiveViewMode('settings');
    setCommandLauncherOpen(false);
  }, []);

  const closeSettingsPanel = useCallback(() => {
    const prev = previousNavRef.current;
    const isInvalidShifts =
      prev.superTab === 'operations' &&
      prev.subModule === 'shifts' &&
      stateRef.current.household.profileMode !== 'medical_shift';

    setActiveSuperTab(prev.superTab);
    setActiveSubModule(isInvalidShifts ? 'ledger' : prev.subModule);
    setActiveViewMode(isInvalidShifts ? 'hub' : prev.viewMode);
    setActiveDestinationState(
      mapModuleToLegacyDestination(
        prev.superTab,
        isInvalidShifts ? 'ledger' : prev.subModule,
      ),
    );
  }, []);

  const setActiveDestination = useCallback(
    (destination: NavDestination) => {
      const mapped = mapLegacyDestinationToModule(
        destination,
        stateRef.current.household.profileMode,
      );
      openSubModule(mapped.superTab, mapped.subModule);
      setActiveDestinationState(destination);
    },
    [openSubModule],
  );

  const navigateToModule = useCallback(
    (superTab: SuperTabId, subModule?: SubModuleId) => {
      if (subModule) {
        openSubModule(superTab, subModule);
      } else {
        openSuperTabHub(superTab);
      }
    },
    [openSubModule, openSuperTabHub],
  );

  // Guardião reativo: se o perfil deixar de ser médico, tira 'shifts' de foco com redirecionamento suave ao Hub
  useEffect(() => {
    if (
      activeSuperTab === 'operations' &&
      activeSubModule === 'shifts' &&
      state.household.profileMode !== 'medical_shift'
    ) {
      setActiveSubModule('ledger');
      setLastSubModuleBySuperTab((prev) => ({
        ...prev,
        operations: 'ledger',
      }));
      if (activeViewMode === 'module') {
        setActiveViewMode('hub');
      }
      setActiveDestinationState('flow');
    }
  }, [activeSubModule, activeSuperTab, activeViewMode, state.household.profileMode]);

  const openOmni = useCallback((initialKind?: OmniEntryKind) => {
    setOmniInitialKind(initialKind);
    setIsOmniOpen(true);
  }, []);

  const closeOmni = useCallback(() => {
    setIsOmniOpen(false);
    setOmniInitialKind(undefined);
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setReadNotificationIds((prev) =>
      prev.includes(id) ? prev : [...prev, id],
    );
  }, []);

  const addTransaction = useCallback<
    FinanceActionsContextValue['addTransaction']
  >(
    (input) => {
      const safeAmount = Math.max(
        0,
        Math.round(sanitizeNumber(input.amountCents, 0)),
      );
      if (safeAmount <= 0) return;

      let validatedSplits = input.splits;
      if (validatedSplits && validatedSplits.length > 0) {
        const cleanSplits = validatedSplits.map((s) => ({
          ...s,
          amountCents: Math.max(0, Math.round(sanitizeNumber(s.amountCents, 0))),
        }));
        const splitSum = cleanSplits.reduce(
          (acc, item) => safeAdd(acc, item.amountCents),
          0,
        );
        if (splitSum !== safeAmount) {
          throw new Error(
            'A soma do rateio misto (PurchaseSplit) deve ser exatamente igual ao valor total.',
          );
        }
        validatedSplits = cleanSplits;
      }

      let validatedSplitPayments = input.splitPayments;
      if (validatedSplitPayments && validatedSplitPayments.length > 0) {
        const accountIds = new Set(stateRef.current.accounts.map((a) => a.id));
        const check = normalizeAndValidateSplitPayments(
          safeAmount,
          validatedSplitPayments,
          accountIds,
        );
        if (!check.valid) {
          throw new Error(
            check.reason ??
              'A soma da divisão entre bancos deve ser exatamente igual ao valor total.',
          );
        }
        validatedSplitPayments = check.legs;
      }

      const monthKey = input.date.slice(0, 7);
      const newTx: Transaction = {
        ...input,
        id: createUniqueId('tx'),
        householdId: stateRef.current.household.id,
        amountCents: safeAmount,
        monthKey,
        splits: validatedSplits,
        ...(validatedSplitPayments && validatedSplitPayments.length > 0
          ? { splitPayments: validatedSplitPayments }
          : {}),
        createdAt: new Date().toISOString(),
      };

      const actionLabel =
        newTx.type === 'income'
          ? `Receita registrada: ${newTx.description}`
          : newTx.type === 'internal_transfer'
            ? `Transferência interna registrada`
            : `Lançamento registrado: ${newTx.description}`;

      commitStateMutation(actionLabel, (prev) => ({
        ...prev,
        accounts: applySettledTransactionToAccounts(prev.accounts, newTx, 1),
        transactions: [newTx, ...prev.transactions],
      }));
    },
    [commitStateMutation],
  );

  const updateTransaction = useCallback<
    FinanceActionsContextValue['updateTransaction']
  >(
    (id, patch) => {
      commitStateMutation('Lançamento atualizado', (prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        if (!existing) return prev;
        let nextAccounts = applySettledTransactionToAccounts(
          prev.accounts,
          existing,
          -1,
        );
        const nextAmount =
          patch.amountCents !== undefined
            ? Math.max(0, Math.round(sanitizeNumber(patch.amountCents, existing.amountCents)))
            : existing.amountCents;
        const candidateSplitPayments =
          patch.splitPayments !== undefined
            ? patch.splitPayments
            : existing.splitPayments;
        let normalizedSplitPayments = candidateSplitPayments;
        if (candidateSplitPayments && candidateSplitPayments.length > 0) {
          const accountIds = new Set(prev.accounts.map((a) => a.id));
          const check = normalizeAndValidateSplitPayments(
            nextAmount,
            candidateSplitPayments,
            accountIds,
          );
          if (!check.valid) {
            return prev;
          }
          normalizedSplitPayments = check.legs;
        }
        const updated: Transaction = {
          ...existing,
          ...patch,
          amountCents: nextAmount,
          ...(normalizedSplitPayments && normalizedSplitPayments.length > 0
            ? { splitPayments: normalizedSplitPayments }
            : { splitPayments: undefined }),
          monthKey: patch.date ? patch.date.slice(0, 7) : existing.monthKey,
        };
        nextAccounts = applySettledTransactionToAccounts(
          nextAccounts,
          updated,
          1,
        );
        return {
          ...prev,
          accounts: nextAccounts,
          transactions: prev.transactions.map((t) =>
            t.id === id ? updated : t,
          ),
        };
      });
    },
    [commitStateMutation],
  );

  const deleteTransaction = useCallback<
    FinanceActionsContextValue['deleteTransaction']
  >(
    (id) => {
      commitStateMutation('Lançamento removido', (prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        if (!existing) return prev;
        return {
          ...prev,
          accounts: applySettledTransactionToAccounts(
            prev.accounts,
            existing,
            -1,
          ),
          transactions: prev.transactions.filter((t) => t.id !== id),
        };
      });
    },
    [commitStateMutation],
  );

  const resolveTransactionTriage = useCallback<
    FinanceActionsContextValue['resolveTransactionTriage']
  >(
    (id, action) => {
      if (action === 'discard_duplicate') {
        deleteTransaction(id);
        return;
      }
      commitStateMutation('Lançamento confirmado na triagem', (prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id ? { ...t, triageStatus: 'verified' } : t,
        ),
      }));
    },
    [commitStateMutation, deleteTransaction],
  );

  const addInstallmentPurchase = useCallback<
    FinanceActionsContextValue['addInstallmentPurchase']
  >(
    (input) => {
      const safeTotal = Math.max(
        0,
        Math.round(sanitizeNumber(input.totalAmountCents, 0)),
      );
      const count = Math.max(
        2,
        Math.trunc(sanitizeNumber(input.installmentCount, 2)),
      );
      if (safeTotal <= 0) return;

      const card = stateRef.current.creditCards.find(
        (c) => c.id === input.creditCardId,
      );
      const closingDay =
        card?.closingDay ?? stateRef.current.household.settings.cycleClosingDay;
      const firstInstallmentMonth = resolveFirstInstallmentMonth(
        input.purchaseDate,
        closingDay,
      );
      const slices = splitInstallmentCents(safeTotal, count);

      const newPurchase: InstallmentPurchase = {
        ...input,
        id: createUniqueId('inst'),
        householdId: stateRef.current.household.id,
        totalAmountCents: safeTotal,
        installmentCount: count,
        installmentAmountCents: slices[0] ?? 0,
        firstInstallmentMonth,
        anticipatedCount: 0,
        anticipationDiscountCents: 0,
        isActive: true,
        createdAt: new Date().toISOString(),
      };

      // Lei Inviolável #5: cria apenas 1 documento mestre em installments
      commitStateMutation(
        `Parcelamento ${count}x registrado: ${newPurchase.description}`,
        (prev) => ({
          ...prev,
          installments: [newPurchase, ...prev.installments],
        }),
      );
    },
    [commitStateMutation],
  );

  const anticipateInstallment = useCallback<
    FinanceActionsContextValue['anticipateInstallment']
  >(
    (installmentId, count, discountCents) => {
      commitStateMutation('Antecipação de parcelas registrada', (prev) => ({
        ...prev,
        installments: prev.installments.map((purchase) => {
          if (purchase.id !== installmentId) return purchase;
          const preview = calculateInstallmentAnticipation({
            purchase,
            installmentsToAnticipate: count,
            discountAmountCents: discountCents,
          });
          if (preview.anticipatedCount <= 0) return purchase;
          return {
            ...purchase,
            anticipatedCount:
              purchase.anticipatedCount + preview.anticipatedCount,
            anticipationDiscountCents: safeAdd(
              purchase.anticipationDiscountCents,
              preview.discountAmountCents,
            ),
            isActive: preview.newRemainingInstallments > 0,
          };
        }),
      }));
    },
    [commitStateMutation],
  );

  const toggleFixedBillStatus = useCallback<
    FinanceActionsContextValue['toggleFixedBillStatus']
  >(
    (billId, monthKey) => {
      const order: FixedBillStatus[] = ['pending', 'reserved', 'paid'];
      const bill = stateRef.current.fixedBills.find((b) => b.id === billId);
      if (!bill) return;

      const currentStatus: FixedBillStatus =
        bill.statusByMonth[monthKey] ?? 'pending';
      const nextStatus =
        order[(order.indexOf(currentStatus) + 1) % order.length];

      const labelMap: Record<FixedBillStatus, string> = {
        pending: 'Conta fixa marcada como pendente',
        reserved: 'Conta fixa reservada no cofre',
        paid: 'Baixa efetuada na conta fixa',
      };

      commitStateMutation(`${labelMap[nextStatus]}: ${bill.title}`, (prev) => {
        const autoTxNote = `fixed_bill:${bill.id}:${monthKey}`;
        let nextAccounts = prev.accounts;
        let nextTransactions = prev.transactions;

        if (nextStatus === 'paid' && currentStatus !== 'paid') {
          const alreadyHasBillTx = prev.transactions.some(
            (t) =>
              t.monthKey === monthKey &&
              t.type === 'expense' &&
              (t.notes === autoTxNote || t.description === bill.title),
          );
          if (!alreadyHasBillTx) {
            const billTx: Transaction = {
              id: createUniqueId('tx_bill'),
              householdId: prev.household.id,
              type: 'expense',
              description: bill.title,
              amountCents: bill.amountCents,
              date: `${monthKey}-${String(Math.min(28, bill.dueDay)).padStart(2, '0')}`,
              monthKey,
              categoryId: bill.categoryId,
              paymentMethod: 'boleto',
              accountId:
                bill.accountId ??
                prev.accounts.find((a) => !a.isVaultAccount)?.id,
              paidByUid:
                resolveHouseholdPartners(prev.household).partnerA?.uid ??
                'u_owner',
              scope: bill.scope,
              isSettled: true,
              triageStatus: 'verified',
              notes: autoTxNote,
              createdAt: new Date().toISOString(),
            };
            nextAccounts = applySettledTransactionToAccounts(
              prev.accounts,
              billTx,
              1,
            );
            nextTransactions = [billTx, ...prev.transactions];
          }
        } else if (currentStatus === 'paid' && nextStatus !== 'paid') {
          const autoTx = prev.transactions.find(
            (t) => t.notes === autoTxNote,
          );
          if (autoTx) {
            nextAccounts = applySettledTransactionToAccounts(
              prev.accounts,
              autoTx,
              -1,
            );
            nextTransactions = prev.transactions.filter(
              (t) => t.id !== autoTx.id,
            );
          }
        }

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: nextTransactions,
          fixedBills: prev.fixedBills.map((item) =>
            item.id === billId
              ? {
                  ...item,
                  statusByMonth: {
                    ...item.statusByMonth,
                    [monthKey]: nextStatus,
                  },
                }
              : item,
          ),
        };
      });
    },
    [commitStateMutation],
  );

  const applyBudgetRebalance = useCallback<
    FinanceActionsContextValue['applyBudgetRebalance']
  >(
    ({ fromCategoryId, toCategoryId, amountCents, reason }) => {
      const validation = validateBudgetRebalance({
        fromCategoryId,
        toCategoryId,
        amountCents,
        statuses: snapshotRef.current.cockpit.budgetsReport.statuses,
        availableFreeReserveCents:
          snapshotRef.current.cockpit.safeToSpend.safeToSpendCents,
      });

      if (!validation.valid) {
        showToast(
          validation.reason ?? 'Remanejamento inválido.',
          'warning',
          false,
        );
        return validation;
      }

      const newReinforcement: BudgetReinforcement = {
        id: createUniqueId('reinf'),
        monthKey: targetMonth,
        fromCategoryId,
        toCategoryId,
        amountCents: Math.round(sanitizeNumber(amountCents, 0)),
        reason,
        createdAt: new Date().toISOString(),
      };

      commitStateMutation('Orçamento remanejado com sucesso', (prev) => ({
        ...prev,
        reinforcements: [...prev.reinforcements, newReinforcement],
      }));
      return { valid: true };
    },
    [commitStateMutation, showToast, targetMonth],
  );

  const setCategoryBaseBudget = useCallback<
    FinanceActionsContextValue['setCategoryBaseBudget']
  >(
    (categoryId, monthKey, baseLimitCents) => {
      const safeLimit = Math.max(
        0,
        Math.round(sanitizeNumber(baseLimitCents, 0)),
      );
      commitStateMutation('Limite da categoria atualizado', (prev) => {
        const exists = prev.budgets.some(
          (b) => b.categoryId === categoryId && b.monthKey === monthKey,
        );
        if (exists) {
          return {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.categoryId === categoryId && b.monthKey === monthKey
                ? { ...b, baseLimitCents: safeLimit }
                : b,
            ),
          };
        }
        return {
          ...prev,
          budgets: [
            ...prev.budgets,
            {
              id: createUniqueId('bud'),
              categoryId,
              monthKey,
              baseLimitCents: safeLimit,
            },
          ],
        };
      });
    },
    [commitStateMutation],
  );

  const addMedicalShift = useCallback<
    FinanceActionsContextValue['addMedicalShift']
  >(
    (input) => {
      const taxRateSnapshot = resolveEffectiveTaxRate(
        stateRef.current.household.settings,
      );
      const breakdown = calculateShiftNetBreakdown({
        grossAmountCents: input.grossAmountCents,
        durationHours: input.durationHours,
        taxRate: taxRateSnapshot,
        deductionsOrGlosasCents: input.deductionsOrGlosasCents,
      });
      const isPaid = input.status === 'paid_reconciled';
      const netReceived = isPaid
        ? input.netReceivedCents ?? breakdown.netAmountCents
        : undefined;

      const newShift: MedicalShift = {
        ...input,
        id: createUniqueId('shift'),
        householdId: stateRef.current.household.id,
        monthKey: input.date.slice(0, 7),
        taxRateSnapshot,
        taxReservedCents: breakdown.taxReservedCents,
        netReceivedCents: netReceived,
      };

      commitStateMutation(
        `Plantão registrado: ${newShift.hospitalName}`,
        (prev) => {
          let nextAccounts = prev.accounts;
          if (isPaid && newShift.targetAccountId && netReceived) {
            nextAccounts = prev.accounts.map((acc) =>
              acc.id === newShift.targetAccountId
                ? {
                    ...acc,
                    currentBalanceCents: safeAdd(
                      acc.currentBalanceCents,
                      netReceived,
                    ),
                  }
                : acc,
            );
          }
          return {
            ...prev,
            accounts: nextAccounts,
            medicalShifts: [newShift, ...prev.medicalShifts],
          };
        },
      );
    },
    [commitStateMutation],
  );

  const transitionMedicalShiftStatus = useCallback<
    FinanceActionsContextValue['transitionMedicalShiftStatus']
  >(
    (shiftId, nextStatus, payload) => {
      commitStateMutation('Status do plantão atualizado', (prev) => {
        const target = prev.medicalShifts.find((s) => s.id === shiftId);
        if (!target) return prev;

        const glosas =
          payload?.deductionsOrGlosasCents ?? target.deductionsOrGlosasCents;
        const breakdown = calculateShiftNetBreakdown({
          grossAmountCents: target.grossAmountCents,
          durationHours: target.durationHours,
          taxRate: target.taxRateSnapshot,
          deductionsOrGlosasCents: glosas,
        });

        let nextAccounts = prev.accounts;
        const transitioningToPaid =
          target.status !== 'paid_reconciled' &&
          nextStatus === 'paid_reconciled';
        const destinationAccId =
          payload?.targetAccountId ??
          target.targetAccountId ??
          prev.accounts.find((a) => !a.isVaultAccount)?.id;

        if (transitioningToPaid && destinationAccId) {
          nextAccounts = prev.accounts.map((acc) =>
            acc.id === destinationAccId
              ? {
                  ...acc,
                  currentBalanceCents: safeAdd(
                    acc.currentBalanceCents,
                    breakdown.netAmountCents,
                  ),
                }
              : acc,
          );
        }

        return {
          ...prev,
          accounts: nextAccounts,
          medicalShifts: prev.medicalShifts.map((s) =>
            s.id === shiftId
              ? {
                  ...s,
                  status: nextStatus,
                  deductionsOrGlosasCents: glosas,
                  taxReservedCents: breakdown.taxReservedCents,
                  actualPaymentDate:
                    nextStatus === 'paid_reconciled'
                      ? payload?.actualPaymentDate ?? DEFAULT_REFERENCE_DATE
                      : s.actualPaymentDate,
                  netReceivedCents:
                    nextStatus === 'paid_reconciled'
                      ? breakdown.netAmountCents
                      : undefined,
                  targetAccountId: destinationAccId,
                }
              : s,
          ),
        };
      });
    },
    [commitStateMutation],
  );

  const recordShiftPartialPayment = useCallback<
    FinanceActionsContextValue['recordShiftPartialPayment']
  >(
    (shiftId, entry) => {
      const target = stateRef.current.medicalShifts.find(
        (s) => s.id === shiftId,
      );
      if (!target) {
        return { ok: false, error: 'Plantão não encontrado.' };
      }
      if (target.status === 'paid_reconciled') {
        return { ok: false, error: 'Este plantão já está quitado.' };
      }
      if (
        typeof entry.amountCents !== 'number' ||
        !Number.isFinite(entry.amountCents) ||
        !Number.isInteger(entry.amountCents) ||
        entry.amountCents <= 0
      ) {
        return {
          ok: false,
          error: 'Informe um valor de recebimento parcial maior que zero.',
        };
      }
      if (!parseLocalDateParts(entry.receivedDateLocal)) {
        return {
          ok: false,
          error: 'Data local de recebimento inválida (use AAAA-MM-DD).',
        };
      }

      const netExpectedCents = Math.max(0, resolveShiftExpectedNetCents(target));
      const existingPartials = target.partialPayments ?? [];
      const receivedSoFar = existingPartials.reduce(
        (acc, p) => safeAdd(acc, p.amountCents),
        0,
      );
      if (safeAdd(receivedSoFar, entry.amountCents) > netExpectedCents) {
        return {
          ok: false,
          error: 'O valor ultrapassa o saldo líquido a receber deste plantão.',
        };
      }

      const newEntry: ShiftPaymentEntry = {
        id: createUniqueId('shift_pay'),
        amountCents: entry.amountCents,
        receivedDateLocal: entry.receivedDateLocal.trim(),
        ...(entry.targetAccountId
          ? { targetAccountId: entry.targetAccountId }
          : {}),
        ...(entry.note?.trim() ? { note: entry.note.trim() } : {}),
      };
      const nextTotalReceived = safeAdd(receivedSoFar, newEntry.amountCents);
      const isNowFullyPaid = nextTotalReceived === netExpectedCents;

      commitStateMutation(
        isNowFullyPaid
          ? `Plantão quitado: ${target.hospitalName}`
          : `Recebimento parcial registrado: ${target.hospitalName}`,
        (prev) => {
          const accountId =
            newEntry.targetAccountId ??
            target.targetAccountId ??
            prev.accounts.find((a) => !a.isVaultAccount)?.id;
          const nextAccounts = accountId
            ? prev.accounts.map((acc) =>
                acc.id === accountId
                  ? {
                      ...acc,
                      currentBalanceCents: safeAdd(
                        acc.currentBalanceCents,
                        newEntry.amountCents,
                      ),
                    }
                  : acc,
              )
            : prev.accounts;

          return {
            ...prev,
            accounts: nextAccounts,
            medicalShifts: prev.medicalShifts.map((s) =>
              s.id === shiftId
                ? {
                    ...s,
                    partialPayments: [...(s.partialPayments ?? []), newEntry],
                    ...(isNowFullyPaid
                      ? {
                          status: 'paid_reconciled' as const,
                          actualPaymentDate: newEntry.receivedDateLocal,
                          netReceivedCents: netExpectedCents,
                        }
                      : {}),
                  }
                : s,
            ),
          };
        },
      );

      return { ok: true };
    },
    [commitStateMutation],
  );

  const updateShiftCollectionMeta = useCallback<
    FinanceActionsContextValue['updateShiftCollectionMeta']
  >(
    (shiftId, patch) => {
      const target = stateRef.current.medicalShifts.find(
        (s) => s.id === shiftId,
      );
      if (!target) {
        return { ok: false, error: 'Plantão não encontrado.' };
      }
      if (
        patch.promisedPaymentDateLocal !== undefined &&
        patch.promisedPaymentDateLocal !== null &&
        patch.promisedPaymentDateLocal.trim() !== '' &&
        !parseLocalDateParts(patch.promisedPaymentDateLocal)
      ) {
        return {
          ok: false,
          error: 'Data prometida inválida (use AAAA-MM-DD).',
        };
      }

      commitStateMutation(
        `Dados de cobrança atualizados: ${target.hospitalName}`,
        (prev) => ({
          ...prev,
          medicalShifts: prev.medicalShifts.map((s) => {
            if (s.id !== shiftId) return s;
            const updated: MedicalShift = { ...s };
            if (patch.invoiceOrGuideRef !== undefined) {
              const cleaned = patch.invoiceOrGuideRef?.trim();
              if (cleaned) updated.invoiceOrGuideRef = cleaned;
              else delete updated.invoiceOrGuideRef;
            }
            if (patch.disputeNote !== undefined) {
              const cleaned = patch.disputeNote?.trim();
              if (cleaned) updated.disputeNote = cleaned;
              else delete updated.disputeNote;
            }
            if (patch.promisedPaymentDateLocal !== undefined) {
              const cleaned = patch.promisedPaymentDateLocal?.trim();
              if (cleaned) updated.promisedPaymentDateLocal = cleaned;
              else delete updated.promisedPaymentDateLocal;
            }
            return updated;
          }),
        }),
      );

      return { ok: true };
    },
    [commitStateMutation],
  );

  const addCareerCost = useCallback<
    FinanceActionsContextValue['addCareerCost']
  >(
    (input) => {
      const newCost: CareerCost = {
        ...input,
        id: createUniqueId('cost'),
        householdId: stateRef.current.household.id,
      };
      commitStateMutation(
        `Custo de carreira adicionado: ${newCost.title}`,
        (prev) => ({
          ...prev,
          careerCosts: [...prev.careerCosts, newCost],
        }),
      );
    },
    [commitStateMutation],
  );

  const toggleCareerCost = useCallback<
    FinanceActionsContextValue['toggleCareerCost']
  >(
    (costId) => {
      commitStateMutation('Custo de carreira atualizado', (prev) => ({
        ...prev,
        careerCosts: prev.careerCosts.map((c) =>
          c.id === costId ? { ...c, isActive: !c.isActive } : c,
        ),
      }));
    },
    [commitStateMutation],
  );

  const deleteCareerCost = useCallback<
    FinanceActionsContextValue['deleteCareerCost']
  >(
    (costId) => {
      commitStateMutation('Custo de carreira removido', (prev) => ({
        ...prev,
        careerCosts: prev.careerCosts.filter((c) => c.id !== costId),
      }));
    },
    [commitStateMutation],
  );

  const recordPotMovement = useCallback<
    FinanceActionsContextValue['recordPotMovement']
  >(
    (input) => {
      const movement: PotMovement = {
        ...input,
        id: createUniqueId('pmov'),
        monthKey: input.date.slice(0, 7),
      };

      commitStateMutation('Movimentação nos Potes registrada', (prev) => {
        let nextAccounts = prev.accounts;
        const delta = Math.round(sanitizeNumber(movement.amountCents, 0));

        const nextPots = prev.pots.map((pot) => {
          if (movement.type === 'mark_to_market' && pot.id === movement.potId) {
            // Lei #7: mark_to_market altera saldo de mercado sem alterar principal investido
            return {
              ...pot,
              balanceCents: Math.max(0, safeAdd(pot.balanceCents, delta)),
            };
          }

          if (
            (movement.type === 'contribution' ||
              movement.type === 'windfall_split') &&
            pot.id === movement.potId
          ) {
            return {
              ...pot,
              balanceCents: safeAdd(pot.balanceCents, Math.abs(delta)),
              investedPrincipalCents: safeAdd(
                pot.investedPrincipalCents,
                Math.abs(delta),
              ),
            };
          }

          if (movement.type === 'redemption' && pot.id === movement.potId) {
            const absDelta = Math.min(pot.balanceCents, Math.abs(delta));
            return {
              ...pot,
              balanceCents: safeSub(pot.balanceCents, absDelta),
              investedPrincipalCents: Math.max(
                0,
                safeSub(pot.investedPrincipalCents, absDelta),
              ),
            };
          }

          if (movement.type === 'internal_pot_transfer') {
            if (pot.id === movement.potId) {
              const absDelta = Math.min(pot.balanceCents, Math.abs(delta));
              return {
                ...pot,
                balanceCents: safeSub(pot.balanceCents, absDelta),
                investedPrincipalCents: Math.max(
                  0,
                  safeSub(pot.investedPrincipalCents, absDelta),
                ),
              };
            }
            if (pot.id === movement.targetPotId) {
              return {
                ...pot,
                balanceCents: safeAdd(pot.balanceCents, Math.abs(delta)),
                investedPrincipalCents: safeAdd(
                  pot.investedPrincipalCents,
                  Math.abs(delta),
                ),
              };
            }
          }

          return pot;
        });

        if (movement.linkedAccountId) {
          const absDelta = Math.abs(delta);
          nextAccounts = prev.accounts.map((acc) => {
            if (acc.id !== movement.linkedAccountId) return acc;
            if (movement.type === 'contribution') {
              return {
                ...acc,
                currentBalanceCents: safeSub(acc.currentBalanceCents, absDelta),
              };
            }
            if (movement.type === 'redemption') {
              return {
                ...acc,
                currentBalanceCents: safeAdd(acc.currentBalanceCents, absDelta),
              };
            }
            return acc;
          });
        }

        return {
          ...prev,
          accounts: nextAccounts,
          pots: nextPots,
          potMovements: [movement, ...prev.potMovements],
        };
      });
    },
    [commitStateMutation],
  );

  const addDreamGoal = useCallback<FinanceActionsContextValue['addDreamGoal']>(
    (dream) => {
      const newDream: DreamGoal = {
        ...dream,
        id: createUniqueId('dream'),
      };
      commitStateMutation(`Sonho adicionado: ${newDream.title}`, (prev) => ({
        ...prev,
        pots: prev.pots.map((pot) =>
          pot.pillar === 'dreams_p2'
            ? { ...pot, dreams: [...(pot.dreams ?? []), newDream] }
            : pot,
        ),
      }));
    },
    [commitStateMutation],
  );

  const allocateToDreamGoal = useCallback<
    FinanceActionsContextValue['allocateToDreamGoal']
  >(
    (dreamId, amountCents) => {
      const safeAmount = Math.max(
        0,
        Math.round(sanitizeNumber(amountCents, 0)),
      );
      if (safeAmount <= 0) return;

      commitStateMutation('Valor alocado ao sonho', (prev) => ({
        ...prev,
        pots: prev.pots.map((pot) => {
          if (pot.pillar !== 'dreams_p2' || !pot.dreams) return pot;
          return {
            ...pot,
            dreams: pot.dreams.map((d) =>
              d.id === dreamId
                ? {
                    ...d,
                    allocatedAmountCents: safeAdd(
                      d.allocatedAmountCents,
                      safeAmount,
                    ),
                  }
                : d,
            ),
          };
        }),
      }));
    },
    [commitStateMutation],
  );

  const executeWindfallSplit = useCallback<
    FinanceActionsContextValue['executeWindfallSplit']
  >(
    (totalWindfallCents, weights) => {
      const safeTotal = Math.max(
        0,
        Math.round(sanitizeNumber(totalWindfallCents, 0)),
      );
      if (safeTotal <= 0) return;

      const [p1Share, p2Share, p3Share] = allocateByWeights(safeTotal, weights);

      commitStateMutation('Windfall distribuído nos 3 Potes', (prev) => {
        const shieldStatus = evaluateProtocolXStatus({
          pots: prev.pots,
          settings: prev.household.settings,
          potMovements: prev.potMovements,
          targetMonth,
        });
        const newMovements: PotMovement[] = [];
        const sharesByPillar: Record<
          'shield_p1' | 'dreams_p2' | 'freedom_p3',
          Cents
        > = {
          shield_p1: p1Share ?? 0,
          dreams_p2: p2Share ?? 0,
          freedom_p3: p3Share ?? 0,
        };

        const nextPots = prev.pots.map((pot) => {
          const share = sharesByPillar[pot.pillar] ?? 0;
          if (share <= 0) return pot;
          newMovements.push({
            id: createUniqueId(`pmov_${pot.pillar}`),
            potId: pot.id,
            type: 'windfall_split',
            amountCents: share,
            date: DEFAULT_REFERENCE_DATE,
            monthKey: targetMonth,
            justification: shieldStatus.isShieldFloorBreached
              ? 'Windfall prioritário para Escudo'
              : 'Rateio Windfall Protocolo X',
          });
          return {
            ...pot,
            balanceCents: safeAdd(pot.balanceCents, share),
            investedPrincipalCents: safeAdd(pot.investedPrincipalCents, share),
          };
        });

        return {
          ...prev,
          pots: nextPots,
          potMovements: [...newMovements, ...prev.potMovements],
        };
      });
    },
    [commitStateMutation, targetMonth],
  );

  const updateHouseholdSettings = useCallback<
    FinanceActionsContextValue['updateHouseholdSettings']
  >(
    (patch) => {
      commitStateMutation('Configurações atualizadas', (prev) => ({
        ...prev,
        household: {
          ...prev.household,
          settings: {
            ...prev.household.settings,
            ...patch,
          },
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [commitStateMutation],
  );

  const updatePartnerIncomeWeights = useCallback<
    FinanceActionsContextValue['updatePartnerIncomeWeights']
  >(
    (partnerAWeightRaw) => {
      const weightA = Math.min(
        0.95,
        Math.max(0.05, Math.round(sanitizeNumber(partnerAWeightRaw, 0.5) * 100) / 100),
      );
      const weightB = Math.round((1 - weightA) * 100) / 100;

      commitStateMutation('Pesos proporcionais de renda atualizados', (prev) => {
        const { partnerA, partnerB } = resolveHouseholdPartners(prev.household);
        if (!partnerA || !partnerB) return prev;

        return {
          ...prev,
          household: {
            ...prev.household,
            members: {
              ...prev.household.members,
              [partnerA.uid]: { ...partnerA, incomeWeight: weightA },
              [partnerB.uid]: { ...partnerB, incomeWeight: weightB },
            },
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [commitStateMutation],
  );

  const addBankAccount = useCallback<
    FinanceActionsContextValue['addBankAccount']
  >(
    (input) => {
      const initialCents = Math.round(
        sanitizeNumber(input.initialBalanceCents, 0),
      );
      const created: BankAccount = {
        ...input,
        id: createUniqueId('acc'),
        initialBalanceCents: initialCents,
        currentBalanceCents: initialCents,
      };
      commitStateMutation(`Conta adicionada: ${created.name}`, (prev) => ({
        ...prev,
        accounts: [...prev.accounts, created],
      }));
    },
    [commitStateMutation],
  );

  const addCreditCard = useCallback<
    FinanceActionsContextValue['addCreditCard']
  >(
    (input) => {
      const created: CreditCard = {
        ...input,
        id: createUniqueId('card'),
        limitCents: Math.max(0, Math.round(sanitizeNumber(input.limitCents, 0))),
      };
      commitStateMutation(`Cartão adicionado: ${created.name}`, (prev) => ({
        ...prev,
        creditCards: [...prev.creditCards, created],
      }));
    },
    [commitStateMutation],
  );

  const switchProfileMode = useCallback<
    FinanceActionsContextValue['switchProfileMode']
  >(
    (mode) => {
      const nextScenario = scenarioForProfileMode(mode);
      const rawSeed =
        mode === 'individual_solo'
          ? createSeedSnapshot('individual_solo', DEFAULT_REFERENCE_DATE)
          : createSeedSnapshot(nextScenario, DEFAULT_REFERENCE_DATE);
      const nextSeed = migrateSnapshotToV2(rawSeed);
      nextSeed.household.profileMode = mode;
      if (mode === 'individual_solo') {
        setViewScope('partnerA');
      } else {
        setViewScope('couple');
      }
      commitStateMutation(
        `Perfil alterado para ${mode === 'medical_shift' ? 'Casal Médico' : mode === 'college_mode' ? 'Modo Faculdade' : mode === 'individual_solo' ? 'Individual Solo' : 'Casal Padrão'}`,
        () => nextSeed,
        { nextScenarioKey: nextScenario },
      );
    },
    [commitStateMutation],
  );

  const switchExperienceTier = useCallback<
    FinanceActionsContextValue['switchExperienceTier']
  >(
    (tier) => {
      commitStateMutation(
        tier === 'advanced'
          ? 'Modo Avançado ativado'
          : 'Modo Essencial ativado',
        (prev) => ({
          ...prev,
          household: {
            ...prev.household,
            experienceTier: tier,
            updatedAt: new Date().toISOString(),
          },
        }),
      );
    },
    [commitStateMutation],
  );

  const saveCoupleAgreement = useCallback<
    FinanceActionsContextValue['saveCoupleAgreement']
  >(
    (agreement) => {
      const now = new Date().toISOString();
      commitStateMutation(
        `Combinado salvo: ${agreement.title}`,
        (prev) => {
          const existing = agreement.id
            ? prev.agreements.find((a) => a.id === agreement.id)
            : undefined;
          if (existing) {
            const historyEntry = {
              previousValue: existing.valueLabel,
              newValue: agreement.valueLabel,
              changedAt: now,
              changedByUid: agreement.updatedByUid,
            };
            return {
              ...prev,
              agreements: prev.agreements.map((a) =>
                a.id === existing.id
                  ? {
                      ...a,
                      ...agreement,
                      id: existing.id,
                      updatedAt: now,
                      history: [historyEntry, ...a.history],
                    }
                  : a,
              ),
            };
          }
          const created: CoupleAgreement = {
            ...agreement,
            id: createUniqueId('agr'),
            householdId: prev.household.id,
            updatedAt: now,
            history: [],
          };
          return {
            ...prev,
            agreements: [...prev.agreements, created],
          };
        },
      );
    },
    [commitStateMutation],
  );

  const switchScenario = useCallback<
    FinanceActionsContextValue['switchScenario']
  >(
    (nextScenario) => {
      const fresh = migrateSnapshotToV2(
        createSeedSnapshot(nextScenario, DEFAULT_REFERENCE_DATE),
      );
      setTargetMonth(DEFAULT_MONTH_KEY);
      setSelectedCreditCardId('all');
      setViewScope(
        fresh.household.profileMode === 'individual_solo' ? 'partnerA' : 'couple',
      );
      if (fresh.household.settings.theme) {
        setThemeMode(fresh.household.settings.theme);
      }

      const labelMap: Record<SeedScenarioKey, string> = {
        medical_shift: 'Casal Médico',
        couple_standard: 'Casal Padrão',
        college_mode: 'Modo Faculdade',
        clean_slate: 'Conta Limpa',
      };

      commitStateMutation(
        `Cenário carregado: ${labelMap[nextScenario]}`,
        () => fresh,
        { nextScenarioKey: nextScenario, toastTone: 'info' },
      );
    },
    [commitStateMutation],
  );

  const resetScenario = useCallback(() => {
    const fresh = migrateSnapshotToV2(
      createSeedSnapshot(scenarioRef.current, DEFAULT_REFERENCE_DATE),
    );
    setTargetMonth(DEFAULT_MONTH_KEY);
    setSelectedCreditCardId('all');
    setViewScope(
      fresh.household.profileMode === 'individual_solo' ? 'partnerA' : 'couple',
    );
    commitStateMutation('Dados demo restaurados', () => fresh, {
      toastTone: 'info',
    });
  }, [commitStateMutation]);

  const importSnapshot = useCallback<
    FinanceActionsContextValue['importSnapshot']
  >(
    (imported) => {
      const migrated = migrateSnapshotToV2(imported);
      commitStateMutation('Backup JSON importado', () => migrated, {
        toastTone: 'info',
      });
    },
    [commitStateMutation],
  );

  const importStatementCandidates = useCallback<
    FinanceActionsContextValue['importStatementCandidates']
  >(
    ({
      candidates,
      format,
      targetAccountId,
      targetCreditCardId,
      convertInstallmentsToSinglePurchase = true,
    }) => {
      const selectedRows = candidates.filter(
        (item) => item.selected && item.amountCents > 0,
      );
      if (selectedRows.length === 0) {
        return { importedTransactions: 0, importedInstallments: 0 };
      }

      const { partnerA } = resolveHouseholdPartners(stateRef.current.household);
      const fallbackAccId =
        targetAccountId ??
        stateRef.current.accounts.find((a) => !a.isVaultAccount)?.id ??
        stateRef.current.accounts[0]?.id;
      const fallbackCardId =
        targetCreditCardId ?? stateRef.current.creditCards[0]?.id;
      const sourceTag: Transaction['importedFrom'] =
        format === 'ofx' ? 'ofx' : 'csv';

      const newTransactions: Transaction[] = [];
      const newInstallments: InstallmentPurchase[] = [];

      for (const item of selectedRows) {
        const effectiveCardId =
          item.paymentMethod === 'credit'
            ? targetCreditCardId ?? fallbackCardId
            : undefined;

        if (
          convertInstallmentsToSinglePurchase &&
          item.type === 'expense' &&
          item.installmentInfo &&
          item.installmentInfo.total >= 2 &&
          effectiveCardId
        ) {
          const card = stateRef.current.creditCards.find(
            (c) => c.id === effectiveCardId,
          );
          const closingDay =
            card?.closingDay ??
            stateRef.current.household.settings.cycleClosingDay;
          const totalMonths = item.installmentInfo.total;
          const offsetFromFirst = -(item.installmentInfo.current - 1);
          const baseMonth = resolveFirstInstallmentMonth(item.date, closingDay);
          const firstMonth = addMonthsToMonthKey(baseMonth, offsetFromFirst);
          const totalCents = item.amountCents * totalMonths;

          newInstallments.push({
            id: createUniqueId('inst_imp'),
            householdId: stateRef.current.household.id,
            description: item.description,
            totalAmountCents: totalCents,
            installmentCount: totalMonths,
            installmentAmountCents: item.amountCents,
            firstInstallmentMonth: firstMonth,
            purchaseDate: item.date,
            creditCardId: effectiveCardId,
            categoryId: item.suggestedCategoryId,
            paidByUid: partnerA?.uid ?? 'u_owner',
            scope: item.scope,
            anticipatedCount: 0,
            anticipationDiscountCents: 0,
            isActive: true,
            createdAt: new Date().toISOString(),
          });
          continue;
        }

        const isCreditTx =
          Boolean(effectiveCardId) &&
          item.paymentMethod === 'credit' &&
          item.type === 'expense';
        const tx: Transaction = {
          id: createUniqueId('tx_imp'),
          householdId: stateRef.current.household.id,
          type: item.type,
          description: item.description,
          amountCents: item.amountCents,
          date: item.date,
          monthKey: item.date.slice(0, 7),
          categoryId: item.suggestedCategoryId,
          paymentMethod: isCreditTx ? 'credit' : item.paymentMethod,
          accountId: isCreditTx ? undefined : fallbackAccId,
          targetAccountId:
            item.type === 'internal_transfer'
              ? stateRef.current.accounts.find((a) => a.id !== fallbackAccId)?.id
              : undefined,
          creditCardId: isCreditTx ? effectiveCardId : undefined,
          paidByUid: partnerA?.uid ?? 'u_owner',
          scope: item.scope,
          isSettled: !isCreditTx,
          triageStatus: item.isDuplicate ? 'possible_duplicate' : 'verified',
          duplicateOfId: item.duplicateOfId,
          importedFrom: sourceTag,
          createdAt: new Date().toISOString(),
        };
        newTransactions.push(tx);
      }

      const totalCount = newTransactions.length + newInstallments.length;
      commitStateMutation(
        `${totalCount} ${totalCount === 1 ? 'lançamento importado' : 'lançamentos importados'} com sucesso`,
        (prev) => {
          let nextAccounts = prev.accounts;
          for (const tx of newTransactions) {
            nextAccounts = applySettledTransactionToAccounts(
              nextAccounts,
              tx,
              1,
            );
          }
          return {
            ...prev,
            accounts: nextAccounts,
            transactions: [...newTransactions, ...prev.transactions],
            installments: [...newInstallments, ...prev.installments],
          };
        },
      );

      return {
        importedTransactions: newTransactions.length,
        importedInstallments: newInstallments.length,
      };
    },
    [commitStateMutation],
  );

  const completeOnboardingSetup = useCallback<
    FinanceActionsContextValue['completeOnboardingSetup']
  >(
    ({
      profileMode,
      experienceTier,
      householdName,
      partnerAName,
      partnerBName,
      splitRuleMode,
      seedChoice,
    }) => {
      const nextScenario: SeedScenarioKey =
        seedChoice === 'clean_slate'
          ? 'clean_slate'
          : scenarioForProfileMode(profileMode);
      const baseSnapshot = migrateSnapshotToV2(
        createSeedSnapshot(
          seedChoice !== 'clean_slate' && profileMode === 'individual_solo'
            ? 'individual_solo'
            : nextScenario,
          DEFAULT_REFERENCE_DATE,
        ),
      );

      baseSnapshot.household.profileMode = profileMode;
      baseSnapshot.household.experienceTier = experienceTier;
      baseSnapshot.household.settings.splitRuleMode = splitRuleMode;
      baseSnapshot.household.settings.legacySplitOptIn =
        splitRuleMode !== 'family_pool';
      baseSnapshot.household.updatedAt = new Date().toISOString();

      const { partnerA, partnerB } = resolveHouseholdPartners(
        baseSnapshot.household,
      );

      const makeMonogram = (name: string, fallback: string) => {
        const clean = name
          .replace(/^dra?\.\s+/i, '')
          .trim()
          .split(/\s+/);
        if (clean.length >= 2) {
          return `${clean[0][0] ?? ''}${clean[1][0] ?? ''}`.toUpperCase();
        }
        return (clean[0]?.slice(0, 2) || fallback).toUpperCase();
      };

      const trimmedA = partnerAName.trim();
      const trimmedB = partnerBName?.trim() ?? '';

      if (partnerA && trimmedA) {
        baseSnapshot.household.members[partnerA.uid] = {
          ...partnerA,
          name: trimmedA,
          monogram: makeMonogram(trimmedA, partnerA.monogram),
          isMedicalProfessional: profileMode === 'medical_shift',
        };
      }

      if (profileMode === 'individual_solo') {
        if (partnerA) {
          baseSnapshot.household.members = {
            [partnerA.uid]: baseSnapshot.household.members[partnerA.uid],
          };
        }
        baseSnapshot.household.name =
          householdName.trim() || `Espaço ${trimmedA || 'Solo'}`;
        setViewScope('partnerA');
      } else {
        if (partnerB && trimmedB) {
          baseSnapshot.household.members[partnerB.uid] = {
            ...partnerB,
            name: trimmedB,
            monogram: makeMonogram(trimmedB, partnerB.monogram),
          };
        } else if (!partnerB && trimmedB) {
          baseSnapshot.household.members.u_partner = {
            uid: 'u_partner',
            name: trimmedB,
            monogram: makeMonogram(trimmedB, 'PB'),
            color: '#10B981',
            role: 'partner',
            incomeWeight: 0.5,
            monthlyIncomeCents: 0,
          };
        }

        baseSnapshot.household.name =
          householdName.trim() ||
          (trimmedA && trimmedB ? `${trimmedA} & ${trimmedB}` : baseSnapshot.household.name);
        setViewScope('couple');
      }

      setTargetMonth(DEFAULT_MONTH_KEY);
      setSelectedCreditCardId('all');

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('junto_os_onboarding_seen_v1', '1');
        } catch {
          // Ignora falha de escrita
        }
      }

      commitStateMutation(
        `Espaço "${baseSnapshot.household.name}" configurado`,
        () => baseSnapshot,
        { nextScenarioKey: nextScenario, toastTone: 'success' },
      );
    },
    [commitStateMutation],
  );

  // ============================================================================
  // AÇÕES ATÔMICAS V2.2 — CADÊNCIA, LASTRO, ORÁCULO, ROLLOVER, DECISÃO & FECHAMENTO
  // ============================================================================

  const upsertRecurringRule = useCallback<
    FinanceActionsContextValue['upsertRecurringRule']
  >(
    (ruleInput) => {
      const safeAmount = Math.max(
        0,
        Math.round(sanitizeNumber(ruleInput.amountCents, 0)),
      );
      commitStateMutation(
        ruleInput.id
          ? `Recorrência atualizada: ${ruleInput.title}`
          : `Recorrência criada: ${ruleInput.title}`,
        (prev) => {
          const existingList = prev.recurringRules ?? [];
          const existing = ruleInput.id
            ? existingList.find((r) => r.id === ruleInput.id)
            : undefined;
          const nextRule: RecurringRule = {
            ...ruleInput,
            id: existing?.id ?? createUniqueId('rec'),
            householdId: prev.household.id,
            amountCents: safeAmount,
            dayOfMonth: Math.min(
              31,
              Math.max(1, Math.trunc(sanitizeNumber(ruleInput.dayOfMonth, 5))),
            ),
            historicalAmountsCents:
              ruleInput.historicalAmountsCents ??
              existing?.historicalAmountsCents ?? [safeAmount],
          };
          return {
            ...prev,
            recurringRules: existing
              ? existingList.map((r) => (r.id === existing.id ? nextRule : r))
              : [nextRule, ...existingList],
          };
        },
      );
    },
    [commitStateMutation],
  );

  const deleteRecurringRule = useCallback<
    FinanceActionsContextValue['deleteRecurringRule']
  >(
    (ruleId) => {
      commitStateMutation('Regra de recorrência removida', (prev) => ({
        ...prev,
        recurringRules: (prev.recurringRules ?? []).filter(
          (r) => r.id !== ruleId,
        ),
      }));
    },
    [commitStateMutation],
  );

  const materializeRecurringOccurrence = useCallback<
    FinanceActionsContextValue['materializeRecurringOccurrence']
  >(
    (occurrence, overrideAmountCents) => {
      const current = stateRef.current;
      const tagNote = `[rec:${occurrence.occurrenceKey}]`;
      const existingTx = current.transactions.find((t) =>
        t.notes?.includes(tagNote),
      );
      const existingShift = current.medicalShifts.find((s) =>
        s.notes?.includes(tagNote),
      );

      // Lei Inviolável #11: idempotência estrita por (ruleId, monthKey / occurrenceKey)
      if (existingTx || existingShift) {
        showToast('Ocorrência recorrente já materializada neste ciclo.', 'info', false);
        return {
          created: false,
          entityId: existingTx?.id ?? existingShift?.id,
        };
      }

      const rule = (current.recurringRules ?? []).find(
        (r) => r.id === occurrence.ruleId,
      );
      if (!rule) {
        showToast('Regra de recorrência não encontrada.', 'warning', false);
        return { created: false };
      }

      const preview = buildMaterializedEntryFromOccurrence(
        occurrence,
        rule,
        current,
        overrideAmountCents,
      );
      const entityId = preview.transaction?.id ?? preview.medicalShift?.id;

      commitStateMutation(
        `Recorrência confirmada: ${occurrence.title}`,
        (prev) => {
          const alreadyTx = prev.transactions.some((t) =>
            t.notes?.includes(tagNote),
          );
          const alreadyShift = prev.medicalShifts.some((s) =>
            s.notes?.includes(tagNote),
          );
          if (alreadyTx || alreadyShift) {
            return prev;
          }

          const materialized = buildMaterializedEntryFromOccurrence(
            occurrence,
            (prev.recurringRules ?? []).find((r) => r.id === rule.id) ?? rule,
            prev,
            overrideAmountCents,
          );

          const nextRules = (prev.recurringRules ?? []).map((r) =>
            r.id === rule.id ? materialized.updatedRule : r,
          );

          if (materialized.medicalShift) {
            return {
              ...prev,
              recurringRules: nextRules,
              medicalShifts: [materialized.medicalShift, ...prev.medicalShifts],
            };
          }

          if (materialized.transaction) {
            return {
              ...prev,
              recurringRules: nextRules,
              accounts: applySettledTransactionToAccounts(
                prev.accounts,
                materialized.transaction,
                1,
              ),
              transactions: [materialized.transaction, ...prev.transactions],
            };
          }

          return {
            ...prev,
            recurringRules: nextRules,
          };
        },
      );

      return { created: true, entityId };
    },
    [commitStateMutation, showToast],
  );

  const saveLearnedMerchantRules = useCallback<
    FinanceActionsContextValue['saveLearnedMerchantRules']
  >(
    (rulesInput) => {
      if (rulesInput.length === 0) return;
      const nowISO = new Date().toISOString();
      commitStateMutation(
        `${rulesInput.length} ${rulesInput.length === 1 ? 'regra de estabelecimento salva' : 'regras de estabelecimento salvas'}`,
        (prev) => {
          const existing = prev.household.settings.learnedMerchantCategories ?? [];
          const map = new Map<string, LearnedMerchantRule>(
            existing.map((r) => [r.normalizedPattern, r]),
          );
          for (const item of rulesInput) {
            const key = item.normalizedPattern.trim().toLowerCase();
            if (!key) continue;
            const prevRule = map.get(key);
            map.set(key, {
              ...item,
              normalizedPattern: key,
              hitCount: item.hitCount ?? (prevRule ? prevRule.hitCount + 1 : 1),
              updatedAt: item.updatedAt ?? nowISO,
            });
          }
          return {
            ...prev,
            household: {
              ...prev.household,
              settings: {
                ...prev.household.settings,
                learnedMerchantCategories: Array.from(map.values()),
              },
              updatedAt: nowISO,
            },
          };
        },
      );
    },
    [commitStateMutation],
  );

  const removeLearnedMerchantRule = useCallback<
    FinanceActionsContextValue['removeLearnedMerchantRule']
  >(
    (normalizedPattern) => {
      const targetKey = normalizedPattern.trim().toLowerCase();
      commitStateMutation('Regra aprendida removida', (prev) => ({
        ...prev,
        household: {
          ...prev.household,
          settings: {
            ...prev.household.settings,
            learnedMerchantCategories: (
              prev.household.settings.learnedMerchantCategories ?? []
            ).filter((r) => r.normalizedPattern !== targetKey),
          },
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [commitStateMutation],
  );

  const updateWealthPotConfig = useCallback<
    FinanceActionsContextValue['updateWealthPotConfig']
  >(
    (potId, patch) => {
      const targetPot = stateRef.current.pots.find((p) => p.id === potId);
      const isShieldIlliquidWarning =
        targetPot?.pillar === 'shield_p1' &&
        (patch.liquidityTier === 'D30_MEDIUM' ||
          patch.liquidityTier === 'LOCKED_LONG');

      const resolvedTargetCents =
        patch.targetCents !== undefined
          ? Math.max(0, Math.round(sanitizeNumber(patch.targetCents, 0)))
          : patch.targetAmountCents !== undefined
            ? Math.max(0, Math.round(sanitizeNumber(patch.targetAmountCents, 0)))
            : undefined;

      commitStateMutation(
        isShieldIlliquidWarning
          ? 'Aviso (Lei #14): Pote 1 Escudo exige liquidez D+0 ou D+1 para blindagem.'
          : `Configuração do pote atualizada`,
        (prev) => ({
          ...prev,
          pots: prev.pots.map((pot) => {
            if (pot.id !== potId) return pot;
            const nextName =
              typeof patch.name === 'string' && patch.name.trim().length > 0
                ? patch.name.trim()
                : pot.name;
            return {
              ...pot,
              name: nextName,
              liquidityTier: patch.liquidityTier ?? pot.liquidityTier,
              projectionConfig: patch.projectionConfig
                ? {
                    ...patch.projectionConfig,
                    potId: pot.id,
                    liquidityTier:
                      patch.liquidityTier ??
                      patch.projectionConfig.liquidityTier,
                  }
                : pot.projectionConfig,
              targetCents:
                resolvedTargetCents !== undefined
                  ? resolvedTargetCents
                  : pot.targetCents,
              monthlyContributionGoalCents:
                patch.monthlyContributionGoalCents !== undefined
                  ? Math.max(
                      0,
                      Math.round(
                        sanitizeNumber(patch.monthlyContributionGoalCents, 0),
                      ),
                    )
                  : pot.monthlyContributionGoalCents,
            };
          }),
        }),
        { toastTone: isShieldIlliquidWarning ? 'warning' : 'success' },
      );
    },
    [commitStateMutation],
  );

  const upsertMedicalTaxProfile = useCallback<
    FinanceActionsContextValue['upsertMedicalTaxProfile']
  >(
    (profileInput) => {
      commitStateMutation(
        profileInput.id
          ? 'Perfil fiscal médico atualizado'
          : 'Perfil fiscal médico criado',
        (prev) => {
          const existing = prev.medicalTaxProfiles ?? [];
          const id = profileInput.id ?? createUniqueId('mtp');
          const nextProfile: MedicalTaxProfile = {
            ...profileInput,
            id,
            pjFactorRRatioPercent: Math.min(
              100,
              Math.max(
                0,
                Math.round(sanitizeNumber(profileInput.pjFactorRRatioPercent, 28)),
              ),
            ),
            pfMonthlyDeductionsCents: Math.max(
              0,
              Math.round(
                sanitizeNumber(profileInput.pfMonthlyDeductionsCents, 0),
              ),
            ),
            rolling12MonthsPjRevenueCents: Math.max(
              0,
              Math.round(
                sanitizeNumber(profileInput.rolling12MonthsPjRevenueCents, 0),
              ),
            ),
          };
          const exists = existing.some((p) => p.id === id);
          return {
            ...prev,
            medicalTaxProfiles: exists
              ? existing.map((p) => (p.id === id ? nextProfile : p))
              : [...existing, nextProfile],
          };
        },
      );
    },
    [commitStateMutation],
  );

  const deleteMedicalTaxProfile = useCallback<
    FinanceActionsContextValue['deleteMedicalTaxProfile']
  >(
    (profileId) => {
      commitStateMutation('Perfil fiscal médico removido', (prev) => ({
        ...prev,
        medicalTaxProfiles: (prev.medicalTaxProfiles ?? []).filter(
          (p) => p.id !== profileId,
        ),
      }));
    },
    [commitStateMutation],
  );

  const updateBudgetElasticityConfig = useCallback<
    FinanceActionsContextValue['updateBudgetElasticityConfig']
  >(
    (patch) => {
      commitStateMutation(
        'Configuração de Elasticidade 60/30/10 atualizada',
        (prev) => {
          const current = prev.household.settings.elasticityConfig ?? {
            ...DEFAULT_ELASTICITY_CONFIG,
            categoryPolicies: {},
          };

          // Lei #18: investimentos funcionam como piso mínimo (>= 10%)
          const floor = Math.min(
            50,
            Math.max(
              10,
              Math.round(
                sanitizeNumber(
                  patch.investmentFloorPercent ?? current.investmentFloorPercent,
                  10,
                ),
              ),
            ),
          );
          const ceiling = Math.min(
            85,
            Math.max(
              10,
              Math.round(
                sanitizeNumber(
                  patch.essentialCeilingPercent ??
                    current.essentialCeilingPercent,
                  60,
                ),
              ),
            ),
          );
          const variableBase =
            patch.variableBasePercent !== undefined
              ? Math.max(
                  0,
                  Math.round(sanitizeNumber(patch.variableBasePercent, 30)),
                )
              : Math.max(0, 100 - ceiling - floor);
          const maxCarry = Math.min(
            100,
            Math.max(
              0,
              Math.round(
                sanitizeNumber(
                  patch.maxRolloverCarryoverPercent ??
                    current.maxRolloverCarryoverPercent,
                  100,
                ),
              ),
            ),
          );

          const nextConfig: BudgetElasticityConfig = {
            ...current,
            ...patch,
            essentialCeilingPercent: ceiling,
            variableBasePercent: variableBase,
            investmentFloorPercent: floor,
            maxRolloverCarryoverPercent: maxCarry,
            categoryPolicies: {
              ...current.categoryPolicies,
              ...(patch.categoryPolicies ?? {}),
            },
          };

          return {
            ...prev,
            household: {
              ...prev.household,
              settings: {
                ...prev.household.settings,
                elasticityConfig: nextConfig,
              },
              updatedAt: new Date().toISOString(),
            },
          };
        },
      );
    },
    [commitStateMutation],
  );

  const calibrateAccountRealBalance = useCallback<
    FinanceActionsContextValue['calibrateAccountRealBalance']
  >(
    ({ accountId, realReportedBalanceCents, reason, date, note }) => {
      const current = stateRef.current;
      const account = current.accounts.find((a) => a.id === accountId);
      if (!account) {
        showToast('Conta bancária não encontrada.', 'warning', false);
        return { adjusted: false, deltaCents: 0 };
      }

      const effectiveDate = date ?? DEFAULT_REFERENCE_DATE;
      const preview = buildReconciliationAdjustment({
        householdId: current.household.id,
        account,
        realReportedBalanceCents,
        reason,
        monthKey: effectiveDate.slice(0, 7),
        date: effectiveDate,
        note,
      });

      if (!preview) {
        showToast('Saldo bancário já está 100% conciliado.', 'info', false);
        setReconcilingAccountId(null);
        return { adjusted: false, deltaCents: 0 };
      }

      const deltaSign = preview.adjustment.deltaCents > 0 ? '+' : '';
      commitStateMutation(
        `Saldo de ${account.name} calibrado (${deltaSign}${formatBRL(preview.adjustment.deltaCents)})`,
        (prev) => {
          const liveAcc = prev.accounts.find((a) => a.id === accountId);
          if (!liveAcc) return prev;
          const result = buildReconciliationAdjustment({
            householdId: prev.household.id,
            account: liveAcc,
            realReportedBalanceCents,
            reason,
            monthKey: effectiveDate.slice(0, 7),
            date: effectiveDate,
            note,
          });
          if (!result) return prev;
          return {
            ...prev,
            accounts: prev.accounts.map((a) =>
              a.id === accountId ? result.updatedAccount : a,
            ),
            reconciliationAdjustments: [
              result.adjustment,
              ...(prev.reconciliationAdjustments ?? []),
            ],
          };
        },
      );

      setReconcilingAccountId(null);
      return { adjusted: true, deltaCents: preview.adjustment.deltaCents };
    },
    [commitStateMutation, showToast],
  );

  const commitDecisionPurchase = useCallback<
    FinanceActionsContextValue['commitDecisionPurchase']
  >(
    ({
      title,
      amountCents,
      installments,
      fundingSource,
      cardId,
      accountId,
      categoryId = 'cat_lazer',
      purchaseDate = DEFAULT_REFERENCE_DATE,
      scope,
      paidByUid,
    }) => {
      const current = stateRef.current;
      const safeAmount = Math.max(
        0,
        Math.round(sanitizeNumber(amountCents, 0)),
      );
      const safeInstallments = Math.max(
        1,
        Math.trunc(sanitizeNumber(installments, 1)),
      );
      if (safeAmount <= 0) {
        return {};
      }

      const { partnerA } = resolveHouseholdPartners(current.household);
      const resolvedPaidBy = paidByUid ?? partnerA?.uid ?? 'u_owner';
      const resolvedScope: ViewScope =
        scope ??
        (fundingSource === 'partner_a_allowance'
          ? 'partnerA'
          : fundingSource === 'partner_b_allowance'
            ? 'partnerB'
            : current.household.profileMode === 'individual_solo'
              ? 'partnerA'
              : 'couple');

      if (safeInstallments > 1) {
        const resolvedCardId = cardId ?? current.creditCards[0]?.id ?? 'card_main';
        const card = current.creditCards.find((c) => c.id === resolvedCardId);
        const closingDay =
          card?.closingDay ?? current.household.settings.cycleClosingDay;
        const firstInstallmentMonth = resolveFirstInstallmentMonth(
          purchaseDate,
          closingDay,
        );
        const slices = splitInstallmentCents(safeAmount, safeInstallments);
        const purchaseId = createUniqueId('inst_dec');

        const newPurchase: InstallmentPurchase = {
          id: purchaseId,
          householdId: current.household.id,
          description: title.trim() || 'Compra Decisão',
          totalAmountCents: safeAmount,
          installmentCount: safeInstallments,
          installmentAmountCents: slices[0] ?? 0,
          firstInstallmentMonth,
          purchaseDate,
          creditCardId: resolvedCardId,
          categoryId,
          paidByUid: resolvedPaidBy,
          scope: resolvedScope,
          anticipatedCount: 0,
          anticipationDiscountCents: 0,
          isActive: true,
          createdAt: new Date().toISOString(),
        };

        // Lei Inviolável #19: carimba compromisso na mesada escolhida
        const { commitment } = commitStampedAllowanceDecision({
          householdId: current.household.id,
          title: newPurchase.description,
          amountCents: safeAmount,
          installments: safeInstallments,
          fundingSource,
          purchaseDate,
          closingDay,
          linkedInstallmentPurchaseId: purchaseId,
        });

        commitStateMutation(
          commitment
            ? `Compra ${safeInstallments}x carimbada na mesada: ${newPurchase.description}`
            : `Parcelamento ${safeInstallments}x registrado: ${newPurchase.description}`,
          (prev) => ({
            ...prev,
            installments: [newPurchase, ...prev.installments],
            allowanceCommitments: commitment
              ? [commitment, ...(prev.allowanceCommitments ?? [])]
              : prev.allowanceCommitments,
          }),
        );

        return {
          purchaseId,
          commitmentId: commitment?.id,
        };
      }

      // Compra em 1x (à vista ou crédito à vista)
      const useCredit = Boolean(cardId);
      const fallbackAccId =
        accountId ??
        current.accounts.find((a) => !a.isVaultAccount)?.id ??
        current.accounts[0]?.id;
      const txId = createUniqueId('tx_dec');
      const newTx: Transaction = {
        id: txId,
        householdId: current.household.id,
        type: 'expense',
        description: title.trim() || 'Compra Decisão',
        amountCents: safeAmount,
        date: purchaseDate,
        monthKey: purchaseDate.slice(0, 7),
        categoryId,
        paymentMethod: useCredit ? 'credit' : 'pix',
        accountId: useCredit ? undefined : fallbackAccId,
        creditCardId: useCredit ? cardId : undefined,
        paidByUid: resolvedPaidBy,
        scope: resolvedScope,
        isSettled: !useCredit,
        triageStatus: 'verified',
        importedFrom: 'manual',
        createdAt: new Date().toISOString(),
      };

      commitStateMutation(
        `Compra à vista registrada: ${newTx.description}`,
        (prev) => ({
          ...prev,
          accounts: applySettledTransactionToAccounts(prev.accounts, newTx, 1),
          transactions: [newTx, ...prev.transactions],
        }),
      );

      return { transactionId: txId };
    },
    [commitStateMutation],
  );

  const addWishToQuarantine = useCallback<
    FinanceActionsContextValue['addWishToQuarantine']
  >(
    ({
      title,
      amountCents,
      fundingSource,
      desiredInstallments,
      catalogItemId,
      reasonNote,
      createdAtISO,
    }) => {
      const current = stateRef.current;
      const wish = createWishQuarantineItem({
        householdId: current.household.id,
        title,
        amountCents,
        fundingSource,
        desiredInstallments,
        catalogItemId,
        reasonNote,
        createdAtISO: createdAtISO ?? new Date().toISOString(),
      });

      commitStateMutation(
        `Desejo colocado em Quarentena 48h: ${wish.title}`,
        (prev) => ({
          ...prev,
          wishQuarantine: [wish, ...(prev.wishQuarantine ?? [])],
        }),
      );

      return wish;
    },
    [commitStateMutation],
  );

  const updateWishQuarantineStatus = useCallback<
    FinanceActionsContextValue['updateWishQuarantineStatus']
  >(
    (wishId, status, extendHours) => {
      commitStateMutation('Status do desejo atualizado', (prev) => {
        if (extendHours && extendHours > 0) {
          return {
            ...prev,
            wishQuarantine: (prev.wishQuarantine ?? []).map((w) => {
              if (w.id !== wishId) return w;
              const base = Math.max(Date.now(), Date.parse(w.unlockAtISO) || 0);
              return {
                ...w,
                status: 'cooling_off',
                unlockAtISO: new Date(base + extendHours * 3_600_000).toISOString(),
              };
            }),
          };
        }
        const dp = normalizeDopamineProfile(prev.dopamineProfile, DEFAULT_REFERENCE_DATE);
        const seen = new Set(dp.seenMilestones);
        let nextDp = dp;
        const nextList = (prev.wishQuarantine ?? []).map((w) => {
          if (w.id !== wishId) return w;
          if (status !== 'discarded') return { ...w, status };
          const res = resolveWishAsAvoidedPure(w, seen);
          if (res.applied) {
            seen.add(res.idempotencyKey);
            nextDp = {
              ...nextDp,
              savedFromImpulseTotalCents:
                nextDp.savedFromImpulseTotalCents + res.savedCents,
              seenMilestones: Array.from(seen),
            };
          }
          return res.nextItem;
        });
        return { ...prev, wishQuarantine: nextList, dopamineProfile: nextDp };
      });
    },
    [commitStateMutation],
  );

  const removeWishFromQuarantine = useCallback<
    FinanceActionsContextValue['removeWishFromQuarantine']
  >(
    (wishId) => {
      commitStateMutation('Item removido da Quarentena', (prev) => ({
        ...prev,
        wishQuarantine: (prev.wishQuarantine ?? []).filter(
          (w) => w.id !== wishId,
        ),
      }));
    },
    [commitStateMutation],
  );

  const commitMonthlyClosingRitual = useCallback<
    FinanceActionsContextValue['commitMonthlyClosingRitual']
  >(
    (choices, overridePreview) => {
      const current = stateRef.current;
      const preview =
        overridePreview ??
        buildMonthlyClosingRitualPreview({
          state: current,
          closedMonthKey: choices.closedMonthKey,
          targetMonthKey: choices.targetMonthKey,
          referenceDate: DEFAULT_REFERENCE_DATE,
          overrideInvestmentRatePercent: choices.payYourselfFirstPercent,
          overrideCarryoverRouting: choices.carryoverRouting,
        });

      const previewPlan = buildMonthlyClosingCommitPlan(
        current,
        preview,
        choices,
      );

      commitStateMutation(
        previewPlan.isRecalibration
          ? `Ciclo ${choices.targetMonthKey} recalibrado com sucesso`
          : `Ritual do Café selado: ${choices.closedMonthKey} → ${choices.targetMonthKey}`,
        (prev) => {
          const livePlan = buildMonthlyClosingCommitPlan(prev, preview, choices);
          if (choices.intentionNote) livePlan.record.intentionNote = choices.intentionNote.slice(0, 140);
          if (choices.elasticityMode) livePlan.record.elasticityMode = choices.elasticityMode;
          const existingClosings = prev.monthlyClosings ?? [];
          const hasExisting = existingClosings.some(
            (c) => c.targetMonthKey === choices.targetMonthKey,
          );
          const nextClosings = hasExisting
            ? existingClosings.map((c) =>
                c.targetMonthKey === choices.targetMonthKey
                  ? livePlan.record
                  : c,
              )
            : [livePlan.record, ...existingClosings];

          if (livePlan.isRecalibration) {
            // Lei #20: recalibração jamais duplica potMovements ou transactions
            return {
              ...prev,
              monthlyClosings: nextClosings,
            };
          }

          let nextPots = prev.pots;
          let nextAccounts = prev.accounts;

          for (const pm of livePlan.potMovementsToCreate) {
            nextPots = nextPots.map((pot) =>
              pot.id === pm.potId
                ? {
                    ...pot,
                    balanceCents: safeAdd(pot.balanceCents, pm.amountCents),
                    investedPrincipalCents: safeAdd(
                      pot.investedPrincipalCents,
                      pm.amountCents,
                    ),
                  }
                : pot,
            );
            if (pm.linkedAccountId) {
              nextAccounts = nextAccounts.map((acc) =>
                acc.id === pm.linkedAccountId
                  ? {
                      ...acc,
                      currentBalanceCents: safeSub(
                        acc.currentBalanceCents,
                        pm.amountCents,
                      ),
                    }
                  : acc,
              );
            }
          }

          return {
            ...prev,
            accounts: nextAccounts,
            pots: nextPots,
            potMovements: [
              ...livePlan.potMovementsToCreate,
              ...prev.potMovements,
            ],
            transactions: [
              ...livePlan.transactionsToCreate,
              ...prev.transactions,
            ],
            monthlyClosings: nextClosings,
          };
        },
      );

      setTargetMonth(choices.targetMonthKey);
      setClosingRitualOpen(false);

      return {
        committed: true,
        isRecalibration: previewPlan.isRecalibration,
        recordId: previewPlan.record.id,
      };
    },
    [commitStateMutation],
  );

  const dataValue = useMemo<FinanceDataContextValue>(
    () => ({
      state,
      snapshot,
      scenarioKey,
      syncStatus,
      isFirebaseConfigured: defaultCloudSyncAdapter.isConfigured,
      lastUndoAction: undoStack[0] ?? null,
    }),
    [state, snapshot, scenarioKey, syncStatus, undoStack],
  );

  const uiValue = useMemo<UIStateContextValue>(
    () => ({
      activeDestination,
      setActiveDestination,
      activeSuperTab,
      activeSubModule,
      activeViewMode,
      lastSubModuleBySuperTab,
      openSuperTabHub,
      openSubModule,
      openSettingsPanel,
      closeSettingsPanel,
      navigateToModule,
      isCommandLauncherOpen,
      setCommandLauncherOpen,
      isClosingRitualOpen,
      setClosingRitualOpen,
      isWhatIfDrawerOpen,
      setWhatIfDrawerOpen,
      reconcilingAccountId,
      setReconcilingAccountId,
      targetMonth,
      setTargetMonth,
      stepMonth,
      referenceDate: DEFAULT_REFERENCE_DATE,
      viewScope,
      setViewScope,
      themeMode,
      setThemeMode,
      resolvedTheme,
      selectedCreditCardId,
      setSelectedCreditCardId,
      forecastHorizonMonths,
      setForecastHorizonMonths,
      isOmniOpen,
      omniInitialKind,
      openOmni,
      closeOmni,
      isNotificationsOpen,
      setNotificationsOpen,
      isAssistantOpen,
      setAssistantOpen,
      isGeminiOpen: isAssistantOpen,
      setGeminiOpen: setAssistantOpen,
      isImportOpen,
      setImportOpen,
      isOnboardingOpen,
      setOnboardingOpen,
      isShortcutsOpen,
      setShortcutsOpen,
      readNotificationIds,
      markNotificationRead,
      toastMessage,
      dismissToast,
    }),
    [
      activeDestination,
      setActiveDestination,
      activeSuperTab,
      activeSubModule,
      activeViewMode,
      lastSubModuleBySuperTab,
      openSuperTabHub,
      openSubModule,
      openSettingsPanel,
      closeSettingsPanel,
      navigateToModule,
      isCommandLauncherOpen,
      isClosingRitualOpen,
      isWhatIfDrawerOpen,
      reconcilingAccountId,
      targetMonth,
      stepMonth,
      viewScope,
      themeMode,
      resolvedTheme,
      selectedCreditCardId,
      forecastHorizonMonths,
      isOmniOpen,
      omniInitialKind,
      openOmni,
      closeOmni,
      isNotificationsOpen,
      isAssistantOpen,
      isImportOpen,
      isOnboardingOpen,
      isShortcutsOpen,
      readNotificationIds,
      markNotificationRead,
      toastMessage,
      dismissToast,
    ],
  );

  const updateDopaminePreferences = useCallback(
    (
      patch: Partial<
        Pick<
          NonNullable<DomainSnapshotInput['dopamineProfile']>,
          'intensity' | 'soundEnabled' | 'hapticsEnabled' | 'ambientMotionEnabled'
        >
      >,
    ) => {
      setState((prev) => ({
        ...prev,
        dopamineProfile: {
          ...normalizeDopamineProfile(prev.dopamineProfile, DEFAULT_REFERENCE_DATE),
          ...patch,
        },
      }));
    },
    [],
  );

  const recordDopamineEvent = useCallback(
    (
      event: Parameters<typeof evaluateDopamineEvent>[0],
      ctx?: Partial<Parameters<typeof evaluateDopamineEvent>[1]>,
    ) => {
      const s = stateRef.current;
      const current = normalizeDopamineProfile(s.dopamineProfile, DEFAULT_REFERENCE_DATE);
      const decision = evaluateDopamineEvent(
        event,
        {
          nowISO: ctx?.nowISO ?? new Date().toISOString(),
          referenceDate: ctx?.referenceDate ?? DEFAULT_REFERENCE_DATE,
          profileMode: ctx?.profileMode ?? s.household.profileMode,
          safeToSpendCents:
            ctx?.safeToSpendCents ?? snapshot.cockpit.safeToSpend.safeToSpendCents,
          isCleanSlate: ctx?.isCleanSlate ?? scenarioKey === 'clean_slate',
          amountCents: ctx?.amountCents,
          entityId: ctx?.entityId,
          milestoneKey: ctx?.milestoneKey,
          label: ctx?.label,
          isPendingShift: ctx?.isPendingShift,
        },
        current,
      );
      setState((prev) => ({ ...prev, dopamineProfile: decision.nextProfile }));
      return decision;
    },
    [scenarioKey, snapshot.cockpit.safeToSpend.safeToSpendCents],
  );

  const enqueuePendingFireContribution = useCallback<
    FinanceActionsContextValue['enqueuePendingFireContribution']
  >((event) => {
    commitStateMutation(
      'Aporte a distribuir registrado',
      (prev) => ({
        ...prev,
        pendingFireContributions: reconcilePendingFireContributions(
          prev.pendingFireContributions ?? [],
          event,
        ),
      }),
      { toastTone: 'info' },
    );
  }, [commitStateMutation]);

  const markFireContributionAllocated = useCallback<
    FinanceActionsContextValue['markFireContributionAllocated']
  >((idempotencyKey, allocatedAtLocal) => {
    commitStateMutation(
      'Aporte marcado como distribuído na Carteira FIRE',
      (prev) => ({
        ...prev,
        pendingFireContributions: markPendingFireContributionAllocated(
          prev.pendingFireContributions ?? [],
          idempotencyKey,
          allocatedAtLocal,
        ),
      }),
    );
  }, [commitStateMutation]);

  const cancelFireContribution = useCallback<
    FinanceActionsContextValue['cancelFireContribution']
  >((idempotencyKey) => {
    commitStateMutation(
      'Aporte a distribuir cancelado',
      (prev) => ({
        ...prev,
        pendingFireContributions: cancelPendingFireContribution(
          prev.pendingFireContributions ?? [],
          idempotencyKey,
        ),
      }),
      { toastTone: 'info' },
    );
  }, [commitStateMutation]);

  const savePot3FireMigrationRecord = useCallback<
    FinanceActionsContextValue['savePot3FireMigrationRecord']
  >((record) => {
    commitStateMutation(
      'Conferência de Liberdade atualizada',
      (prev) => ({
        ...prev,
        pot3FireMigration: record ? { ...record } : null,
      }),
      { toastTone: 'info' },
    );
  }, [commitStateMutation]);

  const setTransactionOutlier = useCallback<
    FinanceActionsContextValue['setTransactionOutlier']
  >((txId, isOutlier, outlierReason) => {
    commitStateMutation(
      isOutlier
        ? 'Despesa marcada como fora da rotina'
        : 'Despesa voltou para a média de rotina',
      (prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === txId
            ? applyTransactionOutlierFlag(tx, isOutlier, outlierReason)
            : tx,
        ),
      }),
      { toastTone: 'info' },
    );
  }, [commitStateMutation]);

  const upsertPlannedExpenseStatus = useCallback<
    FinanceActionsContextValue['upsertPlannedExpenseStatus']
  >((input) => {
    commitStateMutation(
      input.status === 'confirmed'
        ? 'Gasto programado confirmado'
        : input.status === 'skipped'
          ? 'Gasto programado pulado neste mês'
          : 'Gasto programado atualizado',
      (prev) => ({
        ...prev,
        plannedExpenseConfirmations: upsertPlannedExpenseConfirmation(
          prev.plannedExpenseConfirmations,
          input,
        ),
      }),
      { toastTone: 'success' },
    );
  }, [commitStateMutation]);

  const skipPlannedExpenseMonth = useCallback<
    FinanceActionsContextValue['skipPlannedExpenseMonth']
  >((params) => {
    commitStateMutation(
      'Gasto programado pulado neste mês',
      (prev) => ({
        ...prev,
        plannedExpenseConfirmations: skipPlannedExpenseForMonth(
          prev.plannedExpenseConfirmations,
          params,
        ),
      }),
      { toastTone: 'info' },
    );
  }, [commitStateMutation]);

  const upsertInvoiceReserveEntry = useCallback<
    FinanceActionsContextValue['upsertInvoiceReserveEntry']
  >((input) => {
    commitStateMutation(
      'Guardado para fatura atualizado',
      (prev) => ({
        ...prev,
        invoiceReserves: upsertInvoiceReserve(prev.invoiceReserves, input),
      }),
      { toastTone: 'success' },
    );
  }, [commitStateMutation]);

  const setAlertUserState = useCallback<
    FinanceActionsContextValue['setAlertUserState']
  >(
    (key, status, snoozedUntilDateLocal) => {
      setState((prev) => ({
        ...prev,
        alertUserStates: setAlertUserStateEntry(
          prev.alertUserStates,
          key,
          status,
          DEFAULT_REFERENCE_DATE,
          snoozedUntilDateLocal,
        ),
      }));
      if (status === 'snoozed') {
        showToast('Aviso adiado até amanhã', 'info', false);
      }
    },
    [showToast],
  );

  const markAllAlertsRead = useCallback<
    FinanceActionsContextValue['markAllAlertsRead']
  >((keys) => {
    if (keys.length === 0) return;
    setState((prev) => ({
      ...prev,
      alertUserStates: markAlertKeysAsRead(
        prev.alertUserStates,
        keys,
        DEFAULT_REFERENCE_DATE,
      ),
    }));
    setReadNotificationIds((prev) => {
      const merged = new Set(prev);
      for (const k of keys) merged.add(k);
      return Array.from(merged);
    });
    showToast('Todos os avisos marcados como lidos', 'info', false);
  }, [showToast]);

  const updateAlertPreferences = useCallback<
    FinanceActionsContextValue['updateAlertPreferences']
  >((patch) => {
    setState((prev) => ({
      ...prev,
      alertPreferences: mergeAlertPreferences(prev.alertPreferences, patch),
    }));
  }, []);

  const updateAllowanceConfig = useCallback<
    FinanceActionsContextValue['updateAllowanceConfig']
  >(
    (patch) => {
      commitStateMutation(
        'Configuração da mesada atualizada',
        (prev) => ({
          ...prev,
          allowanceConfig: normalizeAllowanceConfig({
            ...(prev.allowanceConfig ?? {}),
            ...patch,
          }),
        }),
        { toastTone: 'info' },
      );
    },
    [commitStateMutation],
  );

  const assignTransactionAllowancePartner = useCallback<
    FinanceActionsContextValue['assignTransactionAllowancePartner']
  >(
    (txId, partnerId) => {
      const cleaned = partnerId?.trim() || undefined;
      commitStateMutation(
        cleaned
          ? 'Despesa vinculada à mesada'
          : 'Despesa removida da mesada',
        (prev) => ({
          ...prev,
          transactions: prev.transactions.map((tx) => {
            if (tx.id !== txId) return tx;
            // Somente despesas reais positivas podem ser carimbadas na Mesada
            if (!isEligibleAllowanceExpense(tx)) return tx;
            if (!cleaned) {
              const { allowancePartnerId: _removed, ...rest } = tx;
              void _removed;
              return rest;
            }
            return { ...tx, allowancePartnerId: cleaned };
          }),
        }),
        { toastTone: 'info' },
      );
    },
    [commitStateMutation],
  );

  const applyAllowanceCarryoverClose = useCallback<
    FinanceActionsContextValue['applyAllowanceCarryoverClose']
  >(
    (sourceMonthKey, nextMonthKey) => {
      const s = stateRef.current;
      const summary = computeAllowanceMonthlySummary({
        household: s.household,
        accounts: s.accounts,
        creditCards: s.creditCards,
        transactions: s.transactions,
        installments: s.installments,
        fixedBills: s.fixedBills,
        medicalShifts: s.medicalShifts,
        invoiceReserves: s.invoiceReserves,
        allowanceConfig: s.allowanceConfig,
        allowanceCarryoverByMonth: s.allowanceCarryoverByMonth,
        pendingFireContributionsCents: (s.pendingFireContributions ?? [])
          .filter((item) => item.status === 'pending')
          .reduce((acc, item) => safeAdd(acc, item.amountCents), 0),
        targetMonth: sourceMonthKey,
        referenceDate: DEFAULT_REFERENCE_DATE,
      });
      if (summary.mode === 'off') return null;

      const patch = buildAllowancePeriodClosePatch(
        summary,
        nextMonthKey,
        DEFAULT_REFERENCE_DATE,
      );
      commitStateMutation(
        'Fechamento da mesada aplicado',
        (prev) => ({
          ...prev,
          allowanceCarryoverByMonth: {
            ...(prev.allowanceCarryoverByMonth ?? {}),
            [nextMonthKey]: {
              ...patch,
              byPartnerId: { ...patch.byPartnerId },
            },
          },
        }),
        { toastTone: 'success' },
      );
      return patch;
    },
    [commitStateMutation],
  );

  const actionsValue = useMemo<FinanceActionsContextValue>(
    () => ({
      undoLastAction,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      resolveTransactionTriage,
      addInstallmentPurchase,
      anticipateInstallment,
      toggleFixedBillStatus,
      applyBudgetRebalance,
      setCategoryBaseBudget,
      addMedicalShift,
      transitionMedicalShiftStatus,
      recordShiftPartialPayment,
      updateShiftCollectionMeta,
      addCareerCost,
      toggleCareerCost,
      deleteCareerCost,
      recordPotMovement,
      addDreamGoal,
      allocateToDreamGoal,
      executeWindfallSplit,
      updateHouseholdSettings,
      updatePartnerIncomeWeights,
      addBankAccount,
      addCreditCard,
      switchProfileMode,
      switchExperienceTier,
      saveCoupleAgreement,
      switchScenario,
      resetScenario,
      importSnapshot,
      importStatementCandidates,
      completeOnboardingSetup,
      upsertRecurringRule,
      deleteRecurringRule,
      materializeRecurringOccurrence,
      saveLearnedMerchantRules,
      removeLearnedMerchantRule,
      updateWealthPotConfig,
      upsertMedicalTaxProfile,
      deleteMedicalTaxProfile,
      updateBudgetElasticityConfig,
      calibrateAccountRealBalance,
      commitDecisionPurchase,
      addWishToQuarantine,
      updateWishQuarantineStatus,
      removeWishFromQuarantine,
      commitMonthlyClosingRitual,
      updateDopaminePreferences,
      recordDopamineEvent,
      enqueuePendingFireContribution,
      markFireContributionAllocated,
      cancelFireContribution,
      savePot3FireMigrationRecord,
      setTransactionOutlier,
      upsertPlannedExpenseStatus,
      skipPlannedExpenseMonth,
      upsertInvoiceReserveEntry,
      setAlertUserState,
      markAllAlertsRead,
      updateAlertPreferences,
      updateAllowanceConfig,
      assignTransactionAllowancePartner,
      applyAllowanceCarryoverClose,
    }),
    [
      undoLastAction,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      resolveTransactionTriage,
      addInstallmentPurchase,
      anticipateInstallment,
      toggleFixedBillStatus,
      applyBudgetRebalance,
      setCategoryBaseBudget,
      addMedicalShift,
      transitionMedicalShiftStatus,
      recordShiftPartialPayment,
      updateShiftCollectionMeta,
      addCareerCost,
      toggleCareerCost,
      deleteCareerCost,
      recordPotMovement,
      addDreamGoal,
      allocateToDreamGoal,
      executeWindfallSplit,
      updateHouseholdSettings,
      updatePartnerIncomeWeights,
      addBankAccount,
      addCreditCard,
      switchProfileMode,
      switchExperienceTier,
      saveCoupleAgreement,
      switchScenario,
      resetScenario,
      importSnapshot,
      importStatementCandidates,
      completeOnboardingSetup,
      upsertRecurringRule,
      deleteRecurringRule,
      materializeRecurringOccurrence,
      saveLearnedMerchantRules,
      removeLearnedMerchantRule,
      updateWealthPotConfig,
      upsertMedicalTaxProfile,
      deleteMedicalTaxProfile,
      updateBudgetElasticityConfig,
      calibrateAccountRealBalance,
      commitDecisionPurchase,
      addWishToQuarantine,
      updateWishQuarantineStatus,
      removeWishFromQuarantine,
      commitMonthlyClosingRitual,
      updateDopaminePreferences,
      recordDopamineEvent,
      enqueuePendingFireContribution,
      markFireContributionAllocated,
      cancelFireContribution,
      savePot3FireMigrationRecord,
      setTransactionOutlier,
      upsertPlannedExpenseStatus,
      skipPlannedExpenseMonth,
      upsertInvoiceReserveEntry,
      setAlertUserState,
      markAllAlertsRead,
      updateAlertPreferences,
      updateAllowanceConfig,
      assignTransactionAllowancePartner,
      applyAllowanceCarryoverClose,
    ],
  );

  return (
    <FinanceDataContext.Provider value={dataValue}>
      <UIStateContext.Provider value={uiValue}>
        <FinanceActionsContext.Provider value={actionsValue}>
          {children}
        </FinanceActionsContext.Provider>
      </UIStateContext.Provider>
    </FinanceDataContext.Provider>
  );
};

export function useFinanceData(): FinanceDataContextValue {
  const ctx = useContext(FinanceDataContext);
  if (!ctx) {
    throw new Error('useFinanceData deve ser usado dentro de FinanceProvider.');
  }
  return ctx;
}

export function useFinanceUI(): UIStateContextValue {
  const ctx = useContext(UIStateContext);
  if (!ctx) {
    throw new Error('useFinanceUI deve ser usado dentro de FinanceProvider.');
  }
  return ctx;
}

export function useFinanceActions(): FinanceActionsContextValue {
  const ctx = useContext(FinanceActionsContext);
  if (!ctx) {
    throw new Error(
      'useFinanceActions deve ser usado dentro de FinanceProvider.',
    );
  }
  return ctx;
}
