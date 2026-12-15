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
import { calculateInstallmentAnticipation } from '../domain/creditDebitEngine';
import { selectFullAppSnapshot } from '../domain/domainSelectors';
import {
  addMonthsToMonthKey,
  resolveFirstInstallmentMonth,
} from '../domain/occurrenceProjection';
import type { OmniEntryKind } from '../domain/omniInputParser';
import { validateBudgetRebalance } from '../domain/rebalanceBudgetEngine';
import { evaluateProtocolXStatus } from '../domain/shieldEngine';
import type { ImportedStatementCandidate } from '../domain/statementImportParser';
import {
  calculateShiftNetBreakdown,
  resolveEffectiveTaxRate,
} from '../domain/taxShiftEngine';
import { resolveHouseholdPartners } from '../domain/unifiedLedger';
import {
  defaultCloudSyncAdapter,
  type CloudSyncStatus,
} from '../services/firebaseAdapter';
import {
  loadPersistedSnapshot,
  loadUIPreferences,
  migrateSnapshotToV2,
  savePersistedSnapshot,
  saveUIPreferences,
} from '../services/storagePersistence';
import type {
  BankAccount,
  BudgetReinforcement,
  CareerCost,
  Cents,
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
  MedicalShift,
  MonthKey,
  PotMovement,
  ProfileMode,
  ShiftLifecycleStatus,
  SplitRuleMode,
  ThemeMode,
  Transaction,
  ViewScope,
} from '../types/finance';
import {
  allocateByWeights,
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
  if (!tx.isSettled || tx.paymentMethod === 'credit') {
    return accounts;
  }

  const delta = Math.round(sanitizeNumber(tx.amountCents, 0)) * directionSign;
  if (delta === 0) return accounts;

  return accounts.map((acc) => {
    if (tx.type === 'income' && acc.id === tx.accountId) {
      return {
        ...acc,
        currentBalanceCents: safeAdd(acc.currentBalanceCents, delta),
      };
    }
    if (tx.type === 'expense' && acc.id === tx.accountId) {
      return {
        ...acc,
        currentBalanceCents: safeSub(acc.currentBalanceCents, delta),
      };
    }
    if (tx.type === 'internal_transfer') {
      if (acc.id === tx.accountId) {
        return {
          ...acc,
          currentBalanceCents: safeSub(acc.currentBalanceCents, delta),
        };
      }
      if (acc.id === tx.targetAccountId) {
        return {
          ...acc,
          currentBalanceCents: safeAdd(acc.currentBalanceCents, delta),
        };
      }
    }
    return acc;
  });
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

  // UI state
  const [activeDestination, setActiveDestination] =
    useState<NavDestination>('cockpit');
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

      const monthKey = input.date.slice(0, 7);
      const newTx: Transaction = {
        ...input,
        id: createUniqueId('tx'),
        householdId: stateRef.current.household.id,
        amountCents: safeAmount,
        monthKey,
        splits: validatedSplits,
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
        const updated: Transaction = {
          ...existing,
          ...patch,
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
