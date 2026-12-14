# 03_ARCHITECTURE_STATE — Tipagem Estrita, Estado Reativo & Projeções

---

## 1. Interfaces TypeScript Completas (`src/types/finance.ts`)

Todas as entidades do sistema devem seguir estritamente as definições abaixo (TypeScript `strict: true`). Todo valor monetário usa o sufixo `*Cents` e é `number` inteiro.

```ts
export type Cents = number;
export type ISODate = string;
export type MonthKey = string;

export type ProfileMode =
  | 'couple_standard'
  | 'medical_shift'
  | 'college_mode'
  | 'individual_solo';

export type ExperienceTier = 'essential' | 'advanced';

export type ViewScope = 'couple' | 'partnerA' | 'partnerB';

export type MemberRole = 'owner' | 'partner';

export type ThemeMode = 'obsidian_dark' | 'warm_paper_light' | 'system';

export type MascotMood =
  | 'sun_cheerful'
  | 'flower_wink'
  | 'cloud_calm'
  | 'mountain_sweating'
  | 'coral_alert';

export type SplitRuleMode = '50_50' | 'proportional' | 'custom_category';

export type TaxRegimeType =
  | 'pf_carne_leao'
  | 'pj_simples_iii'
  | 'pj_simples_v'
  | 'pj_lucro_presumido'
  | 'custom';

export interface Member {
  uid: string;
  name: string;
  monogram: string;
  color: string;
  role: MemberRole;
  incomeWeight: number;
  isCopilotPassive?: boolean;
  monthlyIncomeCents?: Cents;
  isMedicalProfessional?: boolean;
}

export interface HouseholdSettings {
  cycleClosingDay: number;
  installmentCapPercent: number;
  splitRuleMode: SplitRuleMode;
  customCategorySplits?: Record<string, number>;
  taxRegime: TaxRegimeType;
  customTaxRate?: number;
  shieldTargetMonths: number;
  essentialMonthlyCostCents: Cents;
  riskFreeMonthlyRate: number;
  unilateralSpendAlertCents: Cents;
  theme?: ThemeMode;
  foodBudgetCategoryId?: string;
}

export interface Household {
  id: string;
  name: string;
  profileMode: ProfileMode;
  experienceTier: ExperienceTier;
  inviteCode: string;
  members: Record<string, Member>;
  settings: HouseholdSettings;
  createdAt: string;
  updatedAt: string;
}

export interface BankAccount {
  id: string;
  name: string;
  institution: string;
  ownerUid: string | 'joint';
  initialBalanceCents: Cents;
  currentBalanceCents: Cents;
  isVaultAccount?: boolean;
  color?: string;
}

export interface CreditCard {
  id: string;
  name: string;
  lastFourDigits?: string;
  ownerUid: string | 'joint';
  limitCents: Cents;
  closingDay: number;
  dueDay: number;
  color: string;
}

export type PaymentMethod =
  | 'pix'
  | 'debit'
  | 'credit'
  | 'cash'
  | 'transfer'
  | 'boleto';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'internal_transfer'
  | 'invoice_payment'
  | 'vault_reserve'
  | 'pot_movement';

export type TriageStatus = 'verified' | 'pending_triage' | 'possible_duplicate';

export interface PurchaseSplit {
  id: string;
  categoryId: string;
  amountCents: Cents;
  paidForScope: ViewScope;
  customPartnerAWeight?: number;
  note?: string;
}

export interface Transaction {
  id: string;
  householdId: string;
  type: TransactionType;
  description: string;
  amountCents: Cents;
  date: ISODate;
  monthKey: MonthKey;
  categoryId: string;
  paymentMethod: PaymentMethod;
  accountId?: string;
  targetAccountId?: string;
  creditCardId?: string;
  paidByUid: string;
  scope: ViewScope;
  splits?: PurchaseSplit[];
  installmentPurchaseId?: string;
  installmentNumber?: number;
  isProgrammed?: boolean;
  isSettled: boolean;
  triageStatus: TriageStatus;
  duplicateOfId?: string;
  importedFrom?: 'manual' | 'nlp' | 'csv' | 'ofx';
  notes?: string;
  createdAt: string;
}

export interface InstallmentPurchase {
  id: string;
  householdId: string;
  description: string;
  totalAmountCents: Cents;
  installmentCount: number;
  installmentAmountCents: Cents;
  firstInstallmentMonth: MonthKey;
  purchaseDate: ISODate;
  creditCardId: string;
  categoryId: string;
  paidByUid: string;
  scope: ViewScope;
  anticipatedCount: number;
  anticipationDiscountCents: Cents;
  isActive: boolean;
  createdAt?: string;
}

export interface VirtualInstallmentOccurrence {
  installmentPurchaseId: string;
  description: string;
  creditCardId: string;
  categoryId: string;
  monthKey: MonthKey;
  installmentNumber: number;
  installmentCount: number;
  amountCents: Cents;
  layer: 'old_installment' | 'new_installment';
  paidByUid: string;
  scope: ViewScope;
}

export type FixedBillStatus = 'pending' | 'reserved' | 'paid';

export interface FixedBill {
  id: string;
  householdId: string;
  title: string;
  amountCents: Cents;
  dueDay: number;
  categoryId: string;
  accountId?: string;
  statusByMonth: Record<MonthKey, FixedBillStatus>;
  scope: ViewScope;
  isRecurring: boolean;
}

export interface CategoryDefinition {
  id: string;
  name: string;
  icon: string;
  colorToken: string;
  isFoodOrVariableHighFreq?: boolean;
  isCollegeCategory?: boolean;
}

export interface BudgetReinforcement {
  id: string;
  monthKey: MonthKey;
  fromCategoryId: string | 'free_reserve';
  toCategoryId: string;
  amountCents: Cents;
  reason?: string;
  createdAt: string;
}

export interface CategoryBudget {
  id: string;
  monthKey: MonthKey;
  categoryId: string;
  baseLimitCents: Cents;
}

export type ShiftType =
  | 'day_12h'
  | 'night_12h'
  | 'full_24h'
  | 'outpatient_procedure';

export type ShiftLifecycleStatus =
  | 'scheduled'
  | 'completed_pending'
  | 'paid_reconciled';

export interface MedicalShift {
  id: string;
  householdId: string;
  hospitalName: string;
  date: ISODate;
  monthKey: MonthKey;
  shiftType: ShiftType;
  durationHours: number;
  grossAmountCents: Cents;
  expectedPaymentDate: ISODate;
  actualPaymentDate?: ISODate;
  status: ShiftLifecycleStatus;
  doctorUid: string;
  taxRateSnapshot: number;
  taxReservedCents: Cents;
  deductionsOrGlosasCents: Cents;
  netReceivedCents?: Cents;
  targetAccountId?: string;
  notes?: string;
}

export interface HospitalStats {
  hospitalName: string;
  totalShifts: number;
  averagePayoutDays: number;
  delayRatePercent: number;
  glosaRatePercent: number;
  averageNetHourlyCents: Cents;
  pendingAmountCents: Cents;
}

export type CareerCostCategory =
  | 'crm_rqe'
  | 'insurance'
  | 'accounting'
  | 'postgrad'
  | 'equipment_transport';

export interface CareerCost {
  id: string;
  householdId: string;
  title: string;
  category: CareerCostCategory;
  monthlyEquivalentCents: Cents;
  doctorUid: string;
  isActive: boolean;
}

export type PotPillar = 'shield_p1' | 'dreams_p2' | 'freedom_p3';

export interface DreamGoal {
  id: string;
  title: string;
  targetAmountCents: Cents;
  allocatedAmountCents: Cents;
  targetDate: ISODate;
  icon?: string;
}

export interface Pot {
  id: string;
  pillar: PotPillar;
  name: string;
  balanceCents: Cents;
  investedPrincipalCents: Cents;
  dreams?: DreamGoal[];
  monthlyContributionGoalCents?: Cents;
  targetCents?: Cents;
}

export type PotMovementType =
  | 'contribution'
  | 'redemption'
  | 'internal_pot_transfer'
  | 'mark_to_market'
  | 'windfall_split';

export interface PotMovement {
  id: string;
  potId: string;
  targetPotId?: string;
  type: PotMovementType;
  amountCents: Cents;
  date: ISODate;
  monthKey: MonthKey;
  justification?: string;
  linkedAccountId?: string;
}

export interface CoupleAgreementHistoryEntry {
  previousValue: string;
  newValue: string;
  changedAt: string;
  changedByUid: string;
}

export interface CoupleAgreement {
  id: string;
  householdId: string;
  title: string;
  description: string;
  ruleType: 'installment_cap' | 'unilateral_spend' | 'split_rule' | 'custom';
  valueLabel: string;
  updatedAt: string;
  updatedByUid: string;
  history: CoupleAgreementHistoryEntry[];
}

export interface SafeToSpendMemoryStep {
  id: string;
  label: string;
  amountCents: Cents;
  operator: '+' | '-' | '=';
  sign: '+' | '-' | '=';
  group: 'income' | 'protected' | 'consumption' | 'result';
  hint?: string;
}

export interface SafeToSpendResult {
  monthKey: MonthKey;
  scope: ViewScope;
  availableReceiptsCents: Cents;
  availableIncomeCents: Cents;
  protectedCommitmentsCents: Cents;
  currentConsumptionCents: Cents;
  currentInvoiceTotalCents: Cents;
  safeToSpendCents: Cents;
  rawNetBalanceCents: Cents;
  deficitCents: Cents;
  dailySafeQuotaCents: Cents;
  daysRemainingInMonth: number;
  billReserveVaultCents: Cents;
  taxReserveVaultCents: Cents;
  pendingShiftsReceivableCents: Cents;
  mascotMood: MascotMood;
  calculationMemory: SafeToSpendMemoryStep[];
}

export interface BudgetProvenanceEntry {
  id: string;
  direction: 'in' | 'out';
  counterpartyCategoryId: string | 'free_reserve';
  counterpartyName: string;
  amountCents: Cents;
  reason?: string;
  createdAt: string;
}

export interface CategoryBudgetStatus {
  categoryId: string;
  categoryName: string;
  icon: string;
  colorToken: string;
  isFoodOrVariableHighFreq: boolean;
  monthKey: MonthKey;
  scope: ViewScope;
  baseLimitCents: Cents;
  receivedReinforcementsCents: Cents;
  cededReinforcementsCents: Cents;
  effectiveLimitCents: Cents;
  spentCents: Cents;
  remainingCents: Cents;
  overrunCents: Cents;
  usagePercent: number;
  provenanceTrail: BudgetProvenanceEntry[];
}

export interface BudgetInvariantCheck {
  totalBaseCents: Cents;
  totalEffectiveCents: Cents;
  freeReserveInjectedCents: Cents;
  isBalanced: boolean;
}

export interface CategoryBudgetsReport {
  monthKey: MonthKey;
  scope: ViewScope;
  statuses: CategoryBudgetStatus[];
  invariantCheck: BudgetInvariantCheck;
  totalSpentCents: Cents;
  totalRemainingCents: Cents;
}

export interface RebalanceDonorOption {
  categoryId: string;
  categoryName: string;
  availableSlackCents: Cents;
  suggestedTransferCents: Cents;
}

export interface RebalanceSuggestion {
  deficitCategoryId: string;
  deficitCategoryName: string;
  deficitAmountCents: Cents;
  recommendedDonorCategoryId: string;
  donorCategoryName: string;
  suggestedAmountCents: Cents;
  coversFullDeficit: boolean;
  alternativeDonors: RebalanceDonorOption[];
}

export interface FoodPacingResult {
  monthKey: MonthKey;
  categoryId: string;
  monitoredCategoryIds: string[];
  spentCents: Cents;
  totalSpentCents: Cents;
  effectiveBudgetCents: Cents;
  totalEffectiveBudgetCents: Cents;
  percentSpent: number;
  percentTimeElapsed: number;
  elapsedDays: number;
  totalDaysInMonth: number;
  elapsedTimeRatio: number;
  budgetUsedRatio: number;
  pacingRatio: number;
  idealSpentByTodayCents: Cents;
  deltaFromIdealCents: Cents;
  status: 'healthy' | 'attention' | 'critical';
  mascotMood: MascotMood;
  headline: string;
  humanMessage: string;
  dailyBurnRateCents: Cents;
  dailyAverageSpentCents: Cents;
  projectedEndOfMonthCents: Cents;
  projectedExhaustionDay: number | null;
  suggestedDailyQuotaCents: Cents;
  noBudgetConfigured: boolean;
}

export interface InvoiceTripartiteSummary {
  monthKey: MonthKey;
  creditCardId: string | 'all';
  oldInstallmentsCents: Cents;
  legacyInstallmentsCents: Cents;
  newInstallmentsCents: Cents;
  spotCreditCents: Cents;
  spotExpensesCents: Cents;
  totalInvoiceCents: Cents;
  oldPercent: number;
  newPercent: number;
  spotPercent: number;
  legacyRatioPercent: number;
  newRatioPercent: number;
  spotRatioPercent: number;
  totalLimitCents: Cents;
  committedLimitCents: Cents;
  availableLimitCents: Cents;
  closingDay: number | null;
  dueDay: number | null;
  bestPurchaseDay: number | null;
}

export interface InstallmentCapMonthPoint {
  monthKey: MonthKey;
  committedInstallmentsCents: Cents;
  capLimitCents: Cents;
  commitmentIndexPercent: number;
  freeMarginCents: Cents;
  isOverCap: boolean;
}

export interface InstallmentCapHorizonResult {
  targetMonth: MonthKey;
  monthlyNetIncomeBaseCents: Cents;
  installmentCapPercent: number;
  capLimitCents: Cents;
  currentCommitmentCents: Cents;
  currentCommitmentPercent: number;
  maxCommitmentPercent: number;
  dropOffHorizonMonth: MonthKey | null;
  months: InstallmentCapMonthPoint[];
}

export interface PurchaseSimulationMonthImpact {
  monthKey: MonthKey;
  committedBeforeCents: Cents;
  addedInstallmentCents: Cents;
  committedAfterCents: Cents;
  commitmentBeforePercent: number;
  commitmentAfterPercent: number;
  projectedICPercent: number;
}

export interface PurchaseSimulationResult {
  description: string;
  totalAmountCents: Cents;
  cashDiscountPercent: number;
  cashPriceCents: Cents;
  installmentCount: number;
  monthlyInstallmentCents: Cents;
  installmentNpvCents: Cents;
  npvInstallmentsCents: Cents;
  netAdvantageCents: Cents;
  realGainCents: Cents;
  recommendation: 'cash_with_discount' | 'installment_invest_difference';
  financiallyBetterOption: 'cash' | 'installments' | 'neutral';
  verdict: 'approved' | 'warning' | 'blocked';
  bottleneckMonth: MonthKey | null;
  mascotMood: MascotMood;
  humanHeadline: string;
  humanExplanation: string;
  maxProjectedCommitmentPercent: number;
  capPercent: number;
  firstInstallmentMonth: MonthKey;
  impactedMonths: PurchaseSimulationMonthImpact[];
}

export interface CreditHealthScoreResult {
  score: number;
  gradeLabel: string;
  showFragmentationAlert: boolean;
  fragmentedCount: number;
  fragmentationMonthlyNoiseCents: Cents;
  fragmentedPurchases: InstallmentPurchase[];
  pillars: {
    capRespectPts: number;
    spotVsInstallmentPts: number;
    antiFragmentationPts: number;
    limitHeadroomPts: number;
  };
  tips: string[];
}

export interface InstallmentAnticipationResult {
  installmentPurchaseId: string;
  anticipatedCount: number;
  grossAnticipatedCents: Cents;
  discountAmountCents: Cents;
  netToPayTodayCents: Cents;
  newRemainingInstallments: number;
}

export interface ShiftTaxBreakdown {
  grossAmountCents: Cents;
  taxReservedCents: Cents;
  deductionsOrGlosasCents: Cents;
  netAmountCents: Cents;
  netHourlyRateCents: Cents;
}

export interface MonthlyShiftsSummary {
  monthKey: MonthKey;
  scope: ViewScope;
  totalShiftsCount: number;
  producedGrossCents: Cents;
  producedNetExpectedCents: Cents;
  paidReconciledCount: number;
  receivedNetCents: Cents;
  taxVaultLockedCents: Cents;
  pendingReceivableCount: number;
  pendingNetCents: Cents;
  scheduledCount: number;
  scheduledGrossCents: Cents;
  scheduledNetExpectedCents: Cents;
  totalHoursWorked: number;
  averageNetHourlyCents: Cents;
}

export interface MedicalCareerBreakEvenResult {
  monthKey: MonthKey;
  scope: ViewScope;
  totalMonthlyCareerCostCents: Cents;
  breakdownByCategory: Record<CareerCostCategory, Cents>;
  averageNetPerShiftCents: Cents;
  minimumShiftsPerMonth: number;
  completedOrPaidShiftsCount: number;
  careerOverheadPerHourCents: Cents;
  isBreakEvenReached: boolean;
}

export interface DreamGoalProjection {
  id: string;
  title: string;
  targetAmountCents: Cents;
  allocatedAmountCents: Cents;
  remainingCents: Cents;
  targetDate: ISODate;
  monthsRemaining: number;
  requiredMonthlyContributionCents: Cents;
  progressPercent: number;
  icon?: string;
}

export interface ShieldStatusResult {
  shieldBalanceCents: Cents;
  targetShieldCents: Cents;
  shieldTargetCents: Cents;
  essentialMonthlyBaseCents: Cents;
  targetMonths: number;
  shieldedMonths: number;
  coveragePercent: number;
  shieldProgressPercent: number;
  dreamsBalanceCents: Cents;
  freedomBalanceCents: Cents;
  totalWealthCents: Cents;
  totalInvestedPrincipalCents: Cents;
  totalMarketYieldCents: Cents;
  phase: 1 | 2 | 3;
  phaseLabel: string;
  shouldPrioritizeShield: boolean;
  isShieldFloorBreached: boolean;
  mascotMood: MascotMood;
  dreamProjections: DreamGoalProjection[];
}

export interface WindfallAllocationResult {
  windfallAmountCents: Cents;
  weightsUsed: [number, number, number];
  shieldAllocationCents: Cents;
  dreamsAllocationCents: Cents;
  coupleFreeAllocationCents: Cents;
  prioritizedShield: boolean;
}

export interface PartnerEqualizationResult {
  enabled: boolean;
  monthKey: MonthKey;
  totalSharedExpenseCents: Cents;
  totalSharedCents: Cents;
  partnerAPaidCents: Cents;
  partnerBPaidCents: Cents;
  paidByPartnerACents: Cents;
  paidByPartnerBCents: Cents;
  partnerADueCents: Cents;
  partnerBDueCents: Cents;
  dueQuotaPartnerACents: Cents;
  dueQuotaPartnerBCents: Cents;
  partnerAWeight: number;
  balanceDeltaACents: Cents;
  settlementBalancePartnerACents: Cents;
  debtorRole: 'partnerA' | 'partnerB' | 'settled';
  creditorRole: 'partnerA' | 'partnerB' | 'settled';
  debtorUid: string | null;
  creditorUid: string | null;
  settlementAmountCents: Cents;
  transferAmountCents: Cents;
}

export interface DailyCashflowPoint {
  date: ISODate;
  dayOfMonth: number;
  openingBalanceCents: Cents;
  inflowsCents: Cents;
  outflowsCents: Cents;
  projectedBalanceCents: Cents;
  projectedEndBalanceCents: Cents;
  isCashValley: boolean;
  eventLabels: string[];
}

export interface MonthlyCalendarCashflowResult {
  monthKey: MonthKey;
  scope: ViewScope;
  openingBalanceCents: Cents;
  days: DailyCashflowPoint[];
  hasCashValley: boolean;
  firstValleyDate: ISODate | null;
  lowestProjectedBalanceCents: Cents;
  closingProjectedBalanceCents: Cents;
}

export interface ForecastMonthPoint {
  monthKey: MonthKey;
  projectedInflowsCents: Cents;
  projectedIncomeCents: Cents;
  fixedOutflowsCents: Cents;
  committedInstallmentsCents: Cents;
  projectedFixedAndInstallmentsCents: Cents;
  variableOutflowsCents: Cents;
  projectedVariableExpensesCents: Cents;
  netMonthlyDeltaCents: Cents;
  projectedNetSavingsCents: Cents;
  projectedCashEndCents: Cents;
  cumulativeWealthCents: Cents;
  isCashValley: boolean;
}

export interface MacroCashflowForecastResult {
  startMonth: MonthKey;
  horizonMonths: 3 | 6 | 12 | 24;
  scope: ViewScope;
  openingCashCents: Cents;
  points: ForecastMonthPoint[];
  valleyMonthsCount: number;
  minProjectedCashCents: Cents;
}

export interface NotificationItem {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  actionRoute?: 'cockpit' | 'flow' | 'credit' | 'medical' | 'wealth' | 'couple';
  createdAt: string;
  isRead: boolean;
}

export interface DomainSnapshotInput {
  household: Household;
  accounts: BankAccount[];
  creditCards: CreditCard[];
  categories: CategoryDefinition[];
  transactions: Transaction[];
  installments: InstallmentPurchase[];
  fixedBills: FixedBill[];
  budgets: CategoryBudget[];
  reinforcements: BudgetReinforcement[];
  medicalShifts: MedicalShift[];
  careerCosts: CareerCost[];
  pots: Pot[];
  potMovements: PotMovement[];
  agreements: CoupleAgreement[];
}

export interface SelectorQueryParams {
  targetMonth: MonthKey;
  referenceDate: ISODate;
  viewScope: ViewScope;
  selectedCreditCardId?: string | 'all';
  forecastHorizonMonths?: 3 | 6 | 12 | 24;
}

export interface VisibilityFlags {
  showCoupleFeatures: boolean;
  showMedicalModule: boolean;
  showCollegeBanner: boolean;
  isAdvancedTier: boolean;
  showVplSimulator: boolean;
  showProtocolXDetails: boolean;
}

export interface FullAppDomainSnapshot {
  effectiveScope: ViewScope;
  visibilityFlags: VisibilityFlags;
  cockpit: CockpitDomainData;
  flowHub: FlowHubDomainData;
  credit: CreditScreenDomainData;
  medical: MedicalCareerDomainData;
  wealth: WealthProtocolXDomainData;
  couple: CoupleHubDomainData;
  notifications: NotificationItem[];
}
```

---

## 4. Fachada Única `src/domain/domainSelectors.ts` & Seeds `src/data/seedHouseholdData.ts`

- **`domainSelectors.ts` (Lei Inviolável #1):**
  - `resolveEffectiveScopeAndVisibility(household, requestedScope)`: força `effectiveScope = 'partnerA'` em `individual_solo` e deriva `VisibilityFlags` determinísticas (`showCoupleFeatures`, `showMedicalModule`, `showCollegeBanner`, `isAdvancedTier`, `showVplSimulator`, `showProtocolXDetails`).
  - Seletores exportados: `selectCockpitData`, `selectFlowHubData`, `selectCreditScreenData`, `selectMedicalCareerData`, `selectWealthProtocolXData`, `selectCoupleHubData`, `selectNotifications` e `selectFullAppSnapshot`.
- **`src/data/seedHouseholdData.ts`:**
  - `createSeedSnapshot(scenario: 'medical_shift' | 'couple_standard' | 'college_mode' | 'clean_slate', referenceDate?: ISODate): DomainSnapshotInput`.
  - Garante datasets auditados, sem `NaN`/`Infinity`, com datas relativas à `referenceDate`.

---

## 2. Arquitetura de Estado Reativo (`FinanceContext`)

Para evitar re-renderizações em cascata em todo o aplicativo quando apenas um campo muda, o contexto é estritamente dividido em **dois contextos independentes**:

1. **`FinanceStateContext`:**
   - Contém: `household`, `accounts`, `creditCards`, `transactions`, `installments`, `fixedBills`, `budgets`, `reinforcements`, `medicalShifts`, `careerCosts`, `pots`, `potMovements`, `coupleAgreements`, `notifications`.
   - Contém estado efêmero de navegação/filtros: `activeMonthKey` (`YYYY-MM`), `viewScope` (`'couple' | 'partnerA' | 'partnerB'`), `isHydrated`, `syncStatus` (`'local' | 'syncing' | 'synced' | 'error'`).

2. **`FinanceDispatchContext`:**
   - Expõe apenas funções memoizadas (`useCallback` / `dispatch` estável) que **nunca mudam de referência**:
     - `setProfileMode(mode: ProfileMode)` & `loadSeedForProfile(mode: ProfileMode)`
     - `setExperienceTier(tier: ExperienceTier)`
     - `setViewScope(scope: ViewScope)` & `setActiveMonth(monthKey: string)`
     - `setTheme(theme: ThemeMode)` & `updateHouseholdSettings(partial: Partial<HouseholdSettings>)`
     - `addTransaction(payload)` (suporta `purchaseSplits` e atualiza saldo da conta atômicamente se não for crédito)
     - `deleteTransaction(txId)` / `resolveDuplicateTransaction(txId, action: 'keep' | 'merge' | 'discard')`
     - `addInstallmentPurchase(payload)` (cria **1 único** `InstallmentPurchase`, nunca `N` transactions)
     - `prepayInstallments(installmentId, count, discountCents, accountId)`
     - `reserveFixedBill(billId)` / `payFixedBill(billId, accountId)` / `addFixedBill(payload)`
     - `rebalanceBudget(fromCategory, toCategory, amountCents, reason?)`
     - `addMedicalShift(payload)` / `updateMedicalShiftStatus(shiftId, nextStatus)`
     - `reconcileMedicalShift(shiftId, { actualGrossCents, glosaCents, paidAt, accountId })` (muda para `paid_reconciled`, calcula imposto via `taxShiftEngine`, credita conta líquida e registra no `TaxReserveVault`)
     - `addCareerCost(payload)` / `toggleCareerCost(costId)`
     - `movePotBalance(potId, kind: 'deposit' | 'withdraw', amountCents, accountId)` (garante Soma Zero)
     - `markToMarketPot(potId, newActualBalanceCents, note?)` (gera `PotMovement` tipo `yield_adjustment`)
     - `recordPartnerSettlement(fromRole, toRole, amountCents, fromAccountId, toAccountId)`
     - `updateCoupleAgreement(agreementId, patch, changedBy)`
     - `importBankStatementTransactions(items)`

---

## 3. Funcionamento de `occurrenceProjection.ts` & `unifiedLedger.ts`

### `occurrenceProjection.ts` — Projeção Virtual de Parcelas e Faturas
1. **Cálculo de Competência pelo `closingDay`:**
   - Dada uma compra na data `YYYY-MM-DD` (dia `d`) em um cartão com `closingDay = C`:
     - Se `d <= C`: a primeira fatura impactada é o próprio mês `YYYY-MM`.
     - Se `d > C`: a fatura já fechou, então a primeira fatura impactada é `addMonths(YYYY-MM, 1)`.
2. **Projeção `1/N` até `N/N`:**
   - Para cada `InstallmentPurchase` ativa com `totalInstallments = N`:
     - Parcela base = `Math.floor(totalAmountCents / N)`
     - Resto = `totalAmountCents - (parcelaBase * N)` (adicionado à última parcela `N/N` ou à 1ª conforme configuração, garantindo que a soma exata das `N` ocorrências seja igual a `totalAmountCents`).
     - Parcelas já antecipadas (`prepaidInstallmentsCount = K`): as últimas `K` parcelas (`N - K + 1 .. N`) são marcadas como `isPrepaid = true` e **não geram desembolso futuro** nas faturas dos meses correspondentes.
   - Para um `targetMonthKey` pedido: calcula `index = monthDiff(firstCompetenceMonth, targetMonthKey) + 1`. Se `1 <= index <= N - prepaidInstallmentsCount`, projeta uma `ProjectedInstallmentOccurrence` em memória contendo `{ installmentId, installmentNumber: index, totalInstallments: N, amountCents, isLegacy: index >= 2, isNew: index === 1 }`.

### `unifiedLedger.ts` — Livro-Razão Normalizado
- Consolida para o `scope` e `monthKey` selecionados:
  1. Todas as `Transaction` reais do mês (filtradas por `competenceMonth` para crédito/orçamento ou `date` para fluxo de caixa);
  2. Todas as `ProjectedInstallmentOccurrence` do mês vindas de `occurrenceProjection.ts`;
  3. Repasses de `MedicalShift` conciliados (`paid_reconciled`);
  4. Classifica explicitamente cada item em `affectsCashflow`, `affectsBudget`, `affectsInvoice` e `isInternalZeroSum` (`account_transfer`, `pot_deposit`, `pot_withdraw`, `partner_settlement`), impedindo dupla contagem em qualquer seletor do sistema.
