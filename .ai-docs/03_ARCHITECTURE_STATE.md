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

export interface ResolvedScopeAndVisibility {
  effectiveScope: ViewScope;
  visibilityFlags: VisibilityFlags;
}

export interface FixedBillStatusItem {
  bill: FixedBill;
  status: FixedBillStatus;
  effectiveAmountCents: Cents;
}

export interface FixedBillsMonthSummary {
  monthKey: MonthKey;
  totalCount: number;
  paidCount: number;
  reservedCount: number;
  pendingCount: number;
  totalAmountCents: Cents;
  paidAmountCents: Cents;
  reservedAmountCents: Cents;
  pendingAmountCents: Cents;
  items: FixedBillStatusItem[];
}

export interface CockpitDomainData {
  effectiveScope: ViewScope;
  visibilityFlags: VisibilityFlags;
  safeToSpend: SafeToSpendResult;
  budgetsReport: CategoryBudgetsReport;
  foodPacing: FoodPacingResult;
  fixedBillsSummary: FixedBillsMonthSummary;
  programmedExpenses: Transaction[];
}

export interface ActiveInstallmentCarnet {
  purchase: InstallmentPurchase;
  currentInstallmentNumber: number | null;
  remainingInstallments: number;
  remainingBalanceCents: Cents;
  nextSliceCents: Cents;
}

export interface CreditScreenDomainData {
  effectiveScope: ViewScope;
  monthlyNetIncomeBaseCents: Cents;
  tripartiteSummary: InvoiceTripartiteSummary;
  capHorizon: InstallmentCapHorizonResult;
  creditScore: CreditHealthScoreResult;
  activeCarnets: ActiveInstallmentCarnet[];
}

export interface MedicalCareerDomainData {
  effectiveScope: ViewScope;
  shiftsSummary: MonthlyShiftsSummary;
  emTransitoCents: Cents;
  taxReserveVaultCents: Cents;
  hospitalScoreboard: HospitalStats[];
  careerBreakEven: MedicalCareerBreakEvenResult;
}

export interface WealthProtocolXDomainData {
  effectiveScope: ViewScope;
  shieldStatus: ShieldStatusResult;
  pots: Pot[];
  potMovements: PotMovement[];
  defaultWindfallSuggestion: WindfallAllocationResult;
}

export interface CoupleHubDomainData {
  effectiveScope: ViewScope;
  equalization: PartnerEqualizationResult;
  agreements: CoupleAgreement[];
  copilotWhatsAppText: string;
}

export interface FlowHubDomainData {
  effectiveScope: ViewScope;
  ledgerEntriesCount: number;
  pendingTriageCount: number;
  possibleDuplicateCount: number;
  calendarCashflow: MonthlyCalendarCashflowResult;
  macroForecast: MacroCashflowForecastResult;
}

export interface FullAppDomainSnapshot {
  effectiveScope: ViewScope;
  visibilityFlags: VisibilityFlags;
  cockpit: CockpitDomainData;
  flowHub: Omit<FlowHubDomainData, 'ledgerEntriesCount'> & {
    ledgerEntries: Array<{
      id: string;
      date: ISODate;
      monthKey: MonthKey;
      description: string;
      categoryId: string;
      effectiveAmountCents: Cents;
      originalAmountCents: Cents;
      flowDirection: 'inflow' | 'outflow' | 'neutral_transfer';
      sourceKind: 'transaction' | 'virtual_installment';
      paymentMethod: PaymentMethod;
      creditCardId?: string;
      paidByUid: string;
      scope: ViewScope;
      isSettled: boolean;
      triageStatus: TriageStatus;
      badgeLabel?: string;
    }>;
  };
  credit: CreditScreenDomainData;
  medical: MedicalCareerDomainData;
  wealth: WealthProtocolXDomainData;
  couple: CoupleHubDomainData;
  notifications: NotificationItem[];
}
```

---

## 2. Fachada Única `src/domain/domainSelectors.ts` & Seeds `src/data/seedHouseholdData.ts`

### `src/domain/domainSelectors.ts` (Lei Inviolável #1)
- `resolveEffectiveScopeAndVisibility(household, requestedScope): ResolvedScopeAndVisibility`
  - Em `profileMode === 'individual_solo'`, força `effectiveScope = 'partnerA'` e deriva `VisibilityFlags` determinísticas (`showCoupleFeatures`, `showMedicalModule`, `showCollegeBanner`, `isAdvancedTier`, `showVplSimulator`, `showProtocolXDetails`).
- `selectCockpitData(state: DomainSnapshotInput, params: SelectorQueryParams): CockpitDomainData`
- `selectFlowHubData(state: DomainSnapshotInput, params: SelectorQueryParams)` (retorna `effectiveScope`, `ledgerEntries` de `buildUnifiedLedger`, `pendingTriageCount`, `possibleDuplicateCount`, `calendarCashflow`, `macroForecast`)
- `selectCreditScreenData(state: DomainSnapshotInput, params: SelectorQueryParams): CreditScreenDomainData`
- `selectMedicalCareerData(state: DomainSnapshotInput, params: SelectorQueryParams): MedicalCareerDomainData`
- `selectWealthProtocolXData(state: DomainSnapshotInput, params: SelectorQueryParams): WealthProtocolXDomainData`
- `selectCoupleHubData(state: DomainSnapshotInput, params: SelectorQueryParams): CoupleHubDomainData`
- `selectNotifications(state: DomainSnapshotInput, params: SelectorQueryParams): NotificationItem[]`
- `selectFullAppSnapshot(state: DomainSnapshotInput, params: SelectorQueryParams): FullAppDomainSnapshot`

### `src/data/seedHouseholdData.ts`
- Tipo `SeedScenarioKey = 'medical_shift' | 'couple_standard' | 'college_mode' | 'clean_slate'`
- `buildDefaultCategories(includeCollege = false): CategoryDefinition[]`
- `createSeedSnapshot(scenario: SeedScenarioKey, referenceDate?: ISODate): DomainSnapshotInput`
  - Gera datasets auditados em centavos inteiros, sem `NaN`/`Infinity`, com datas relativas à `referenceDate` (padrão `'2026-12-14'`).

---

## 3. Arquitetura de Estado Reativo, Persistência & Parser NLP (Etapas 09 & 10)

Para evitar re-renderizações em cascata quando apenas uma fatia muda e manter 100% de separação entre dados derivados, estado efêmero de interface e ações estáveis, `src/context/FinanceContext.tsx` implementa **3 contextos divididos** consumidos por hooks dedicados:

1. **`FinanceDataContext` / `useFinanceData()`:**
   - `state: DomainSnapshotInput`
   - `snapshot: FullAppDomainSnapshot` (derivado exclusivamente por `useMemo(() => selectFullAppSnapshot(state, ...))` com mesclagem do estado de leitura de notificações)
   - `scenarioKey: SeedScenarioKey`
   - `syncStatus: CloudSyncStatus` (`'local_only' | 'connecting' | 'synced' | 'offline_queued' | 'error'`)
   - `isFirebaseConfigured: boolean`
   - `lastUndoAction: UndoEntry | null` (`{ label, previousState, previousScenarioKey }`)

2. **`UIStateContext` / `useFinanceUI()`:**
   - Navegação e escopo: `activeDestination`, `setActiveDestination`, `targetMonth`, `setTargetMonth`, `stepMonth(offset)`, `referenceDate` (`'2026-12-14'`), `viewScope`, `setViewScope`
   - Tema e filtros: `themeMode`, `setThemeMode`, `resolvedTheme` (`'obsidian_dark' | 'warm_paper_light'`), `selectedCreditCardId`, `setSelectedCreditCardId`, `forecastHorizonMonths`, `setForecastHorizonMonths`
   - Drawers e toasts: `isOmniOpen`, `omniInitialKind`, `openOmni(initialKind?)`, `closeOmni()`, `isNotificationsOpen`, `setNotificationsOpen`, `isAssistantOpen` / `isGeminiOpen`, `setAssistantOpen` / `setGeminiOpen`, `isImportOpen`, `setImportOpen`, `isOnboardingOpen`, `setOnboardingOpen`, `isShortcutsOpen`, `setShortcutsOpen`, `readNotificationIds`, `markNotificationRead(id)`, `toastMessage`, `dismissToast()`
   - Atalhos globais de teclado (`src/hooks/useKeyboardShortcuts.ts`): `n`/`+` (Omni-Input), `1..5` (destinos), `g` (Copiloto IA), `i` (Importar Extrato), `Alt + Setas` (mês), `Ctrl/Cmd + Z` (desfazer), `?` (guia `KeyboardShortcutsModal`), e `Escape` com fechamento em cascata (bloqueando teclas simples durante digitação em campos editáveis).

3. **`FinanceActionsContext` / `useFinanceActions()` (Ações atômicas invariantes):**
   - Undo: `undoLastAction()` (restaura snapshot anterior da pilha de até 10 ações)
   - Transações e Triagem: `addTransaction(input)` (valida `PurchaseSplit` com soma exata e atualiza `currentBalanceCents` quando `isSettled && paymentMethod !== 'credit'`), `updateTransaction(id, patch)`, `deleteTransaction(id)`, `resolveTransactionTriage(id, 'verify' | 'discard_duplicate')`
   - Parcelamento Único (Lei #5): `addInstallmentPurchase(input)` (cria **1 único** `InstallmentPurchase` calculando `firstInstallmentMonth` via `resolveFirstInstallmentMonth` e fatia via `splitInstallmentCents`), `anticipateInstallment(installmentId, count, discountCents)`
   - Contas Fixas & Orçamentos: `toggleFixedBillStatus(billId, monthKey)` (ciclo `pending -> reserved -> paid` gerando/estornando lançamento liquidado correspondente para preservar `SafeToSpend`), `applyBudgetRebalance({ fromCategoryId, toCategoryId, amountCents, reason? })`, `setCategoryBaseBudget(categoryId, monthKey, baseLimitCents)`
   - Plantões Médicos & Carreira: `addMedicalShift(input)`, `transitionMedicalShiftStatus(shiftId, nextStatus, payload?)`, `addCareerCost`, `toggleCareerCost`, `deleteCareerCost`
   - Protocolo X (3 Potes): `recordPotMovement(input)`, `addDreamGoal(dream)`, `allocateToDreamGoal(dreamId, amountCents)`, `executeWindfallSplit(totalWindfallCents, weights)`
   - Casal, Cenários, Importação & Onboarding: `updateHouseholdSettings(patch)`, `updatePartnerIncomeWeights(partnerAWeight)`, `addBankAccount`, `addCreditCard`, `switchProfileMode(mode)`, `switchExperienceTier(tier)`, `saveCoupleAgreement(agreement)`, `switchScenario(scenario)`, `resetScenario()`, `importSnapshot(imported)`, `importStatementCandidates(...)`, `completeOnboardingSetup(...)`

4. **Persistência Local-First, Migração V1 → V2 & Integridade (`src/services/storagePersistence.ts`):**
   - Chaves versionadas em `localStorage`: `JUNTO_STORAGE_KEY = 'junto_os_snapshot_v1'` (`SNAPSHOT_SCHEMA_VERSION = 2`, aceitando hidratação de `version === 1` e `version === 2` via `migrateSnapshotToV2()`), `JUNTO_UI_PREFS_KEY = 'junto_os_ui_prefs_v1'` (`{ themeMode, viewScope, targetMonth }`) e `junto_os_onboarding_seen_v1`.
   - **`migrateSnapshotToV2(input)`:** função pura e imutável que garante defaults seguros (`defaultAnnualInflationBps = 450`, `learnedMerchantCategories = []`, `recurringRules = []`, `medicalTaxProfiles = []`, `liquidityTier` por pilar `D0_IMMEDIATE` / `D1_SHORT` / `D30_MEDIUM` e `projectionConfig` em `bps`) preservando integralmente saldos e lançamentos V1.
   - Exportação auditável (`JuntoBackupEnvelope`): inclui `app: 'Juntô'`, `schemaVersion: 2`, `checksum` FNV-1a de 16 caracteres (`computeSnapshotChecksum`) e `stats`. A importação (`parseImportedSnapshotJSON`) valida o checksum sobre o payload original **antes** de executar `migrateSnapshotToV2`, garantindo compatibilidade integral com backups V1 com ou sem checksum.
   - Proteção global de UI: `src/components/shared/AppErrorBoundary.tsx` envolve `<App />` em `src/main.tsx`, oferecendo recuperação limpa (`window.location.reload()` ou reset seguro do `localStorage`).

5. **Adaptador Cloud Sync Seguro (`src/services/firebaseAdapter.ts`):**
   - `resolveFirebaseRuntimeConfig()`, `createCloudSyncAdapter()`, `defaultCloudSyncAdapter: CloudSyncAdapter`.
   - Fila offline persistente em `localStorage` (`JUNTO_OFFLINE_QUEUE_KEY = 'junto_os_offline_queue_v1'`), auto-flush automático no evento `online` (`flushOfflineQueue()`) e guardião Last-Write-Wins (LWW) comparando `updatedAt` em `subscribeHouseholdSnapshot`.
   - Carrega SDK modular apenas quando `VITE_FIREBASE_*` válidos existem e o pacote está instalado; caso contrário opera em `status: 'local_only'` sem erros de runtime ou build.

6. **Parser NLP Puro (`src/domain/omniInputParser.ts`) & Parser de Extratos (`src/domain/statementImportParser.ts`):**
   - `parseOmniInputText(rawText: string, snapshot: DomainSnapshotInput): ParsedOmniDraft`
   - `parseBankStatementFile({ fileName, content, state, targetAccountId?, targetCreditCardId?, defaultScope })`: interpreta OFX (`<STMTTRN>`), CSV (`;` / `,`) e JSON/texto, detecta parcelas (`02/10`, `PARC 1/4`), bloqueia duplicidades automáticas (`±1` dia + mesmo `amountCents` + descrição compatível ou `FITID` repetido) e inclui `generateSampleStatementCSV(profileMode)`.

7. **Consultor Contextual Gemini (`src/services/geminiAdvisorService.ts` + `GeminiAdvisorDrawer`):**
   - `buildFinancialContextPrompt(snapshot, state)` + `askJuntoAdvisor(...)` usando `gemini-2.5-flash` quando `VITE_GEMINI_API_KEY` está configurada e fallback determinístico offline (`local_copilot_engine`) 100% ancorado no `FullAppDomainSnapshot`.

---

## 4. Funcionamento de `occurrenceProjection.ts` & `unifiedLedger.ts`

### `occurrenceProjection.ts` — Projeção Virtual de Parcelas e Faturas
1. **Cálculo de Competência pelo `closingDay` (`resolveFirstInstallmentMonth`):**
   - Dada uma compra na data `YYYY-MM-DD` (dia `d`) em um cartão com `closingDay = C`:
     - Se `d <= C`: a primeira fatura impactada é o próprio mês `YYYY-MM`.
     - Se `d > C`: a fatura já fechou, então a primeira fatura impactada é `addMonthsToMonthKey(YYYY-MM, 1)`.
2. **Projeção `1/N` até `N/N` (`projectInstallmentForMonth` / `projectAllInstallmentsForMonth`):**
   - Para cada `InstallmentPurchase` ativa com `installmentCount = N`:
     - Usa `splitInstallmentCents(totalAmountCents, N)` para garantir que a soma exata das `N` fatias seja igual a `totalAmountCents`.
     - Parcelas antecipadas (`anticipatedCount = K`): o teto efetivo é `N - K`; as últimas `K` parcelas não geram ocorrência futura.
   - Para um `targetMonthKey`: calcula `index = diffMonths(firstInstallmentMonth, targetMonthKey) + 1`. Se `1 <= index <= N - anticipatedCount`, projeta uma `VirtualInstallmentOccurrence` em memória com `layer: index >= 2 ? 'old_installment' : 'new_installment'`.

### `unifiedLedger.ts` — Livro-Razão Normalizado
- Consolida para o `scope` e `monthKey` selecionados:
  1. Todas as `Transaction` reais do mês (`monthKey` / `date`);
  2. Todas as `VirtualInstallmentOccurrence` do mês vindas de `occurrenceProjection.ts`;
  3. Classifica cada lançamento (`flowDirection`: `'inflow' | 'outflow' | 'neutral_transfer'`) respeitando a Lei Inviolável #9 (Soma Zero para `internal_transfer`, `vault_reserve`, `pot_movement`, `invoice_payment`) e a Lei Inviolável #10 (Competência vs. Caixa), evitando dupla contagem em qualquer seletor do sistema.

---

## 5. Evolução de Arquitetura V2 & V2.2 (Contratos Reais Implementados & Motores)

> **Princípio de Continuidade:** Todos os contratos V1 permanecem intactos. Os tipos da V2 foram implementados na **Etapa V2-02**, os seeds/migração na **Etapa V2-03** e a expansão **V2.2** (`ROLLOVER`, `DECISÃO`, `FECHAMENTO`) + **Oráculo Fiscal/VPL 2.0** nas **Etapas V2-08 e V2-09**.

### 5.1. Contratos Implementados em `src/types/finance.ts` (Etapas V2-02 & V2-08 ✅)
| Grupo / Protocolo | Tipos & Extensões Reais | Referência Detalhada |
| :--- | :--- | :--- |
| **ALFA × EIXO (Navegação)** | `SuperTabId` (`'cockpit' \| 'operations' \| 'wealth' \| 'strategy'`), `CockpitSubModuleId`, `OperationsSubModuleId`, `WealthSubModuleId`, `StrategySubModuleId`, `SubModuleId`, `ModuleAccentColor` | `.ai-docs/01_DESIGN_SYSTEM.md` (Seção 10) |
| **BETA × CADÊNCIA (Tempo & Cartões)** | `RecurringRuleKind` / `RecurringKind`, `RecurringFrequency`, `RecurringRule`, `AnomalyAlert`, `CardCycleInsight`, `LearnedMerchantRule`; `recurringRules?` em `DomainSnapshotInput`, `learnedMerchantCategories?` em `HouseholdSettings`, `recurringRuleId?` em `Transaction` e `MedicalShift` | `.ai-docs/07_CADENCE_AND_BILLING_SPEC.md` |
| **GAMA × LASTRO (Patrimônio Real)** | `LiquidityTier`, `BasisPoints`, `CompoundProjectionConfig`, `WealthMonthlyProjectionPoint`, `PotProjectionResult`, aliases `WealthPillar` / `WealthPot`; `liquidityTier?` e `projectionConfig?` em `Pot`, `defaultAnnualInflationBps?` em `HouseholdSettings` | `.ai-docs/08_LASTRO_AND_ORACLE_MATH.md` (Seção 1) |
| **DELTA × ORÁCULO (Fiscal & Sandbox)** | `MedicalContractRegime`, `MedicalTaxProfile`, `WhatIfScenarioDraft`, `WhatIfComparisonResult`; `medicalTaxProfiles?` em `DomainSnapshotInput` | `.ai-docs/08_LASTRO_AND_ORACLE_MATH.md` (Seções 2–3) |
| **ROLLOVER (Elasticidade & Caixa)** | `BudgetElasticityMode`, `CategoryRolloverPolicy`, `BudgetElasticityConfig`, `ReconciliationReason`, `ReconciliationAdjustment`; `elasticityConfig?` em `HouseholdSettings`, `reconciliationAdjustments?` em `DomainSnapshotInput` | `.ai-docs/09_ROLLOVER_AND_CLOSING_SPEC.md` (Seção 2) |
| **DECISÃO (Mesada & Catálogo)** | `AllowanceFundingSource`, `AllowanceCommitment`, `DecisionCatalogCategoryGroup`, `DecisionCatalogItem`, `WishQuarantineItem`; `allowanceCommitments?` e `wishQuarantine?` em `DomainSnapshotInput` | `.ai-docs/10_DECISION_AND_CHARTS_SPEC.md` (Seção 1) |
| **FECHAMENTO (Ritual 7 Atos)** | `CarryoverRoutingMode`, `MonthlyClosingRecord`; `monthlyClosings?` em `DomainSnapshotInput` | `.ai-docs/09_ROLLOVER_AND_CLOSING_SPEC.md` (Seção 3) |

### 5.2. Motores Puros Implementados & Planejados (`src/domain/`)
1. **`src/domain/microenvironmentConfig.ts` (V2-04 ✅):** Mapa determinístico de Super-Abas $\times$ Sub-Módulos visíveis por `ProfileMode` e `ExperienceTier`, incluindo os 8 tokens de cor e extratores puros dos KPIs do **Command Launcher Bento 2x2**.
2. **`src/domain/recurringEngine.ts` (V2-05 ✅):** Projeção de pendências recorrentes com idempotência `(ruleId, monthKey)` (**Lei #11**) e detector determinístico de anomalias (`> 20%` acima da média móvel de 3 ciclos).
3. **`src/domain/cardCycleEngine.ts` + `statementImportParser.ts` v2 (V2-06 ✅):** Radar diário de ciclo (`daysUntilClosing`, `daysUntilDueDate`, `daysOfFloatToday`, `isBestCardToday` — **Lei #12**) e normalização/aprendizado em `LearnedMerchantRule[]`.
4. **`src/domain/wealthProjectionEngine.ts` (V2-07 ✅):** Capitalização composta em `Cents` + `bps` (`CDI`, `IPCA`, IR — **Lei #13**) e barreira `D0_IMMEDIATE` / `D1_SHORT` (**Lei #14**).
5. **`src/domain/taxShiftEngine.ts` v2 & `creditDebitEngine.ts` v2 (V2-09 ✅):**
   - `calculateHybridMedicalShiftTax` (**Lei #15**): tabela progressiva mensal `pf_carne_leao` com dedução de livro-caixa/INSS, `pj_simples_anexo3`/`anexo5` com verificação dinâmica de **Fator R >= 28%** e faixas `RBT12`, `pj_lucro_presumido` e monitor preventivo do teto anual `R$ 4.800.000,00`.
   - `simulateInstallmentPurchaseV2`: integra `analyzeCardBillingCycles` + `buildWealthStudioProjections` (taxa líquida real do Escudo), checando `availableLimitCents` real do cartão escolhido, `daysOfFloatIfBoughtToday`, `minimumCashDiscountPercentToBeatInstallments` e teto global (`20%+`).
6. **`src/domain/rolloverAndReconciliationEngine.ts` (V2-10 ✅):** Elasticidade dinâmica `60/30/10` (`Tetos vs. Chão` + Trava de Caixa Real), isolamento de despesas *front-loaded* (dias 01–10), carregamento entre ciclos com teto de `100%` e varredura para Patrimônio (**Lei #18**), além de Reconciliação Bancária Auditada em 1 Toque (**Lei #17**) e Índice de Precisão Contábil 90d com alerta `> 2%`.
7. **`src/domain/decisionCatalogData.ts` & `src/domain/decisionEngine.ts` (V2-11 ✅):** Catálogo pré-calibrado de **20 itens em 5 grupos**, casamento Vida Útil $\times$ Prazo, Custeio Carimbado na Mesada (`AllowanceCommitment` — **Lei #19**), Termômetro de Mesada (`green/amber/coral`), Arena Comparativa de 3 Caminhos (*Crédito Hoje VPL 2.0* vs. *Caixinha Turbo* vs. *Híbrida Rollover*) e Quarentena Anti-Impulso de 48h.
8. **`src/domain/monthlyClosingEngine.ts` (V2-12 ✅), `src/domain/whatIfSandboxEngine.ts` (V2-13 ✅) & `src/domain/runtimeInvariantAudit.ts` (20/20 ✅):** Concluem integralmente a `Onda V2-2B` implementando o Ritual do Café em 7 Atos (**Lei #20**), o Laboratório Sandbox `"E Se?"` isolado em memória (**Lei #16**) e a auditoria em tempo real das **20 Leis Invioláveis**.

### 5.3. Camada Reativa & Seletores V2.2 Implementados (`domainSelectors.ts` V2-14 ✅ & `FinanceContext.tsx` V2-15 ✅)
- **`FullAppDomainSnapshot` V2.2 (`src/types/finance.ts` & `src/domain/domainSelectors.ts`):** Mantém integralmente `cockpit`, `flowHub`, `credit`, `medical`, `wealth`, `couple`, `notifications` e expõe `recurrences: RecurringEngineSummary`, `cardCycles: CardBillingRadarSummary`, `wealthProjections: WealthStudioProjectionSummary`, `rolloverSummary: RolloverAndReconciliationSummary`, `allowanceCommitmentsSummary` (`totalCommittedCents` + `activeItems` + campos `ActiveAllowanceCommitmentsSummary`), `closingEligibility: ClosingEligibilityStatus` e `microenvironments: Record<SuperTabId, MicroenvironmentDefinition>` sem ciclos de importação.
- **`UIStateContextValue` V2.2 (`src/context/FinanceContext.tsx`):** Preserva `activeDestination` / `setActiveDestination` sincronizados bidirecionalmente com `activeSuperTab: SuperTabId`, `activeSubModule: SubModuleId` e `navigateToModule(superTab, subModule?)`, adicionando `isCommandLauncherOpen`, `isClosingRitualOpen`, `isWhatIfDrawerOpen` e `reconcilingAccountId` (além de guardião automático que move `'shifts'` para `'credit'` quando `profileMode !== 'medical_shift'`).
- **`FinanceActionsContextValue` V2.2 (`src/context/FinanceContext.tsx`):**
  - **CADÊNCIA:** `upsertRecurringRule`, `deleteRecurringRule`, `materializeRecurringOccurrence` (Lei #11 `[rec:${occurrenceKey}]`), `saveLearnedMerchantRules`, `removeLearnedMerchantRule`.
  - **LASTRO:** `updateWealthPotConfig` (com alerta da Lei #14 se `shield_p1` receber liquidez `D30_MEDIUM` ou `LOCKED_LONG`).
  - **ORÁCULO:** `upsertMedicalTaxProfile`, `deleteMedicalTaxProfile` (Lei #15).
  - **ROLLOVER:** `updateBudgetElasticityConfig` (piso `investmentFloorPercent >= 10` pela Lei #18), `calibrateAccountRealBalance` (via `buildReconciliationAdjustment`, Lei #17).
  - **DECISÃO:** `commitDecisionPurchase` (gera `InstallmentPurchase` + `AllowanceCommitment` via `commitStampedAllowanceDecision`, Lei #19), `addWishToQuarantine`, `updateWishQuarantineStatus`, `removeWishFromQuarantine`.
  - **FECHAMENTO:** `commitMonthlyClosingRitual` (via `buildMonthlyClosingCommitPlan`, Lei #20: atualiza `MonthlyClosingRecord`, aplica movimentos sem dinheiro fantasma quando `!isRecalibration`, recalibra sem duplicar e avança `targetMonth`).

### 5.4. Persistência Blindada V2.2, Navegação em 2 Níveis (`SuperTabViewMode`) & Motion Camada 1 (`V2-16` ✅)
- **Blindagem `storagePersistence.ts` & `firebaseAdapter.ts`:**
  - `stripUndefinedDeep<T>` remove recursivamente qualquer chave `undefined` dentro de `migrateSnapshotToV2`, `savePersistedSnapshot` e `buildFirestoreHouseholdPayload`, garantindo que `setDoc` no Firestore jamais falhe por campos opcionais (`hospitalRegimeOverrides`, `accountId`, `lastGeneratedMonthKey`, etc.) e que todas as **9 coleções/configurações V2.2** sobrevivam a recargas `F5`, backups JSON e sincronização remota.
- **Contrato Definitivo de Navegação em 2 Níveis (`src/types/finance.ts`, `src/domain/microenvironmentConfig.ts`, `src/context/FinanceContext.tsx`):**
  - `SuperTabViewMode = 'hub' | 'module' | 'settings'` e 16 `SubModuleId` sem duplicação:
    - `Cockpit` (`cockpit`): `overview | safe_to_spend | pacing | fixed_commitments`
    - `Fluxo` (`operations`): `shifts | ledger | credit | budgets_rollover`
    - `Patrimônio` (`wealth`): `shield | pots | projections | windfall`
    - `Casal` (`strategy`): `couple_sync | agreements | decision | whatif`
  - `UIStateContextValue` expõe `activeSuperTab`, `activeSubModule`, `activeViewMode` (iniciando em `'module'` sobre `'cockpit'/'overview'`), `lastSubModuleBySuperTab`, `openSuperTabHub(superTab)`, `openSubModule(superTab, subModule)`, `openSettingsPanel()`, `closeSettingsPanel()` (restaurando o ponto exato via `previousNavRef`) e redirecionamento automático quando `profileMode !== 'medical_shift'`.
- **Shell Multi-Device & Motion Camada 1:**
  - `FloatingPillDock.tsx` (`w-[272px]` Desktop descritivo + Dock Tablet/Mobile sem truncar `"Patrimônio"`), `GlobalHeader.tsx` (breadcrumb Desktop + engrenagem Mobile sem lupa concorrente), `SuperTabHubScreen.tsx` (Hub colorido 2x2 com stagger `0/45/90/135ms`), `SubModuleContextBar.tsx` (`← SuperAba` + irmãs), `CommandLauncherModal.tsx` silencioso (`⌘K`) e `useAnimatedPresence.ts` + `.junto-hub-*` / `.junto-module-enter` em `src/index.css`.

### 5.5. Fatiamento Profundo de `Cockpit` + `Fluxo` & Desacoplamento Total de `Plantões` (`V2-17` ✅)
- **`App.tsx` enxuto (`~258` linhas) + `QuickBridgeModals.tsx`:** Extrai os diálogos ponte leves (`ClosingRitualPreviewModal`, `WhatIfSandboxBridgeModal` adaptado por `profileMode` e `QuickReconcileBridgeModal` com guarda `!isInlineReconcileScreenActive`) e conecta os atalhos do rodapé do `SuperTabHubScreen.tsx` (`hub-quick-import-statement` → `operations/ledger` + modal CSV/OFX; `hub-quick-reconcile` → `operations/budgets_rollover` com `reconcilingAccountId` pré-selecionado).
- **4 Blocos Fatiados de `Cockpit` (`src/components/cockpit/`):**
  - `overview`: Saudação + `SafeToSpendHeroCard` (com CTA `"Entender cálculo ->"`), Smart Strip condicional (plantões pendentes, anomalias `> 20%`, janela do Ritual do Café) e resumo 2 colunas (**Ritmo Diário** + **Contas Próximas**).
  - `safe_to_spend` (`SafeToSpendDetailView.tsx`): KPIs `Livre Hoje` / `Cota Diária Segura` / `Dias Restantes`, tabela auditável `calculationMemory`, Honesty Box Médica (Caixa Confirmado vs. Pendentes/Agendados fora do Livre Hoje — Leis #2/#6) e ações de 1 toque.
  - `pacing` (`PacingDetailView.tsx`): `<FoodPacingCard />`, banner de justiça *Front-Loaded* dias 01–10 (`elasticity.frontLoadedEssentialsCents`), razão de gastos variáveis (PIX/Débito vs. Crédito sem dupla contagem) e atalhos contextuais.
  - `fixed_commitments` (`FixedCommitmentsView.tsx`): Escudo dos compromissos + 4 grupos de urgência (*Hoje/Atraso*, *7 dias*, *Restante do mês*, *Pagas*) integrando contas fixas, pendências de `recurringEngine` com materialização em 1 toque (Lei #11) e vencimentos de faturas.
- **Desacoplamento Definitivo de `Plantões` & 4 Blocos Fatiados de `Fluxo`:**
  - `shifts` (`MedicalCareerScreen.tsx` + `TaxRegimeAndVaultCard.tsx`): 100% independente de `WealthProtocolXScreen`, com fallback em perfis não médicos, 4 KPIs `tabular-nums`, 3 sub-abas (`Agenda & Repasses`, `Hospitais & Hora`, `Impostos PF/PJ`) e Oráculo Fiscal conectado a `taxShiftEngine.ts` v2 (Fator R >= 28% Anexo III vs. V, `RBT12`, Livro-Caixa PF e comparador PF vs. PJ).
  - `credit` (`CreditScreen.tsx` + `BestCardTodayCard.tsx` + `InstallmentCapGauge.tsx`): Radar do Melhor Cartão Hoje (`cardCycleEngine.ts` / Lei #12), Tripartite, Teto 12m com alerta preventivo (`>= 80%`) e Simulador VPL.
  - `ledger` (`FlowHubScreen.tsx` mode `'ledger'`): `Extrato` (`UnifiedLedgerList` + modal CSV/OFX com selo de regras aprendidas), `Contas Fixas` (`RecurringRulesManagerPanel.tsx` com anomalias `> 20%` e criação de regras) e `Calendário` (`CashflowCalendarForecast`).
  - `budgets_rollover` (`FlowHubScreen.tsx` mode `'budgets_rollover'`): `Categorias` (`CategoryBudgetsPanel`), `Elasticidade & Rollover` (`ElasticityRolloverPanel.tsx` com teto `60%`, chão obrigatório `>= 10%` Lei #18 e modo *Front-Loaded*) e `Saldo Real` (`AccountReconciliationPanel.tsx` com Precisão 90d, alerta drift `> 2%`, auto-foco em `reconcilingAccountId` e ajuste via `calibrateAccountRealBalance` Lei #17).
- **Regressão V2-17 (`cockpitFluxoScenarios.selftest.ts` — Suíte #24):** Cobre cenários reais multi-perfil (`medical_shift`, `couple_standard`, `college_mode`, `clean_slate`), bordas de `cardCycleEngine` (fevereiro comum/bissexto, limite zero), `recurringEngine` (Lei #11 + anomalias), `rolloverAndReconciliationEngine` (Leis #17 e #18) e `taxShiftEngine` v2 (Lei #15), somando **24/24 suítes (194 asserções)** e **20/20 Leis**.

### 5.6. Hierarquia Piramidal de `Patrimônio`, `Casal` Puro & Central `SettingsScreen.tsx` (`V2-18` ✅)
- **`App.tsx` (`175` linhas):** Substitui o bloco inline de ajustes pela rota utilitária `<SettingsScreen />`, remove o bridge `strategy-whatif-bridge` e o import de `HouseholdSettingsPanel`, e repassa `subModule={activeSubModule}` para `<WealthProtocolXScreen />` e `<CoupleHubScreen />`.
- **4 Blocos de `Patrimônio` (`src/components/wealth/`, `WealthProtocolXScreen.tsx` em `254` linhas):**
  - Zero referências ou imports de Plantões/Medicina (`MedicalCareerScreen` reside exclusivamente em `operations/shifts`).
  - **Patrimonial Truth Strip** no topo: `Patrimônio nos 3 Potes` | `Liquidez Imediata D+0/D+1` | `Médio/Longo Prazo (travado)`.
  - `shield` (`ShieldDetailView.tsx`): `<ShieldTankHeroCard />`, alerta ativo da **Lei #14** quando Pote 1 perde liquidez imediata, memória de cálculo auditável protegida contra `essentialMonthlyBaseCents === 0` e atalhos contextuais.
  - `pots` (`ThreePotsGrid.tsx`): **Pirâmide em 2 níveis** (Nível 1 full-width Pote 1 Escudo D+0 → whisper prioritário se `< 100%` → Nível 2 `md:grid-cols-2` Pote 2 Sonhos & Pote 3 Liberdade), editor inline conectado a `updateWealthPotConfig` (`name`, `targetCents`, `liquidityTier`, `% a.a.`, `IPCA`, `monthlyContributionGoalCents`), CRUD de Sonhos no Pote 2 e histórico recente `PotMovement`.
  - `projections` (`WealthProjectionsView.tsx`): Conectado a `wealthProjectionEngine.ts` (`projectSinglePotWealth`, `computeMonthlyRatesFromBps`), horizontes `6/12/24/60/120`, comparação nominal vs. real (`IPCA`), barras empilhadas em CSS puro (zero SVG charts prematuros), prazos de Sonhos e botão `"Salvar estas taxas no pote"`.
  - `windfall` (`WindfallRouterView.tsx` + `WindfallRouterCard` com `profileMode`): Explicação em centavos exatos, copy adaptado por perfil (`"plantão extra"` apenas em `medical_shift`) e depósito 1-toque pré-preenchido (`PotMovementModal.initialAmountCents`).
- **4 Blocos de `Casal` Puro (`src/components/couple/`, `CoupleHubScreen.tsx` em `123` linhas):**
  - Zero `<HouseholdSettingsPanel />` duplicado.
  - `couple_sync` (`CoupleSyncView.tsx`): `<PartnerEqualizationCard />`, `<CopilotWhatsAppCard />`, nota de paz sobre mesada individual fora do rateio, atalho para `Ajustes` e estado calmo para `individual_solo`.
  - `agreements` (`CoupleAgreementsView.tsx`): **Termômetro da Mesada (Lei #19)** via `evaluateAllowanceBurnGauge` (`green 0–30%`, `amber 30–50%`, `coral >50%`, seletor de fonte, marcadores 30%/50% e lista de compromissos ativos) + `<CoupleAgreementsBoard />`.
  - `decision` (`DecisionEntryView.tsx`): Busca no catálogo pré-calibrado de **20 itens** (`DECISION_QUICK_CATALOG` / `searchDecisionCatalog`), regra `1x` em `immediate_consumption`, Custo/Dia, veredito Caixinha Turbo & Arena, fila real de **Quarentena 48h** (`wishQuarantine`) e lançador `<PurchaseSimulatorModal />`.
  - `whatif` (`WhatIfEntryView.tsx`): Selo de isolamento em memória (**Lei #16**), presets 1-clique adaptados por `profileMode`, prévia ao vivo `simulateWhatIfScenario`, lançador do Sandbox drawer e atalho discreto ao Ritual do Café.
- **Central Dedicada de Ajustes & Saúde (`src/components/settings/SettingsScreen.tsx` — `466` linhas):** Cabeçalho editorial (`← Voltar`, 3 pills: Perfil, Tema e `Integridade · 25/25 · 20/20` clicável) e 4 abas (`Casa & Perfil`, `Aparência & Atalhos`, `Cadência & Bancos`, `Saúde & Dados`) integrando `<HouseholdSettingsPanel />`, tema, atalhos, resumo de cadência com saltos 1-toque para `operations`, status Local-First/Firebase e `<SystemDiagnosticsModal />`.
- **Regressão V2-18 (`patrimonioCasalSettingsScenarios.selftest.ts` — Suíte #25):** Cobre Lei #14, Lei #13, conservação exata do Roteador de Sobras, superfície zero-médica em `couple_standard`, Burn Gauge Lei #19 exato (`20%` green / `40%` amber / `60%` coral), catálogo de 20 itens & `forceSinglePayment`, Quarentena 48h, isolamento Lei #16 do Sandbox, segurança `clean_slate` (zero-division + 20/20 Leis) e round-trip `exportSnapshotAsJSON`, somando **25/25 suítes (207 asserções)** e **20/20 Leis**.




---

## Adendo V2-20 — `dopamineProfile` & `dopamineDirector.ts`
- `src/types/dopamine.ts` (re-exportado por `src/types/finance.ts`) define `DopamineProfile`, `DopamineDecision`, `DopamineEventType` (incl. `FIRE_MILESTONE_REACHED`) e `WeeklyCadenceState`.
- `DomainSnapshotInput.dopamineProfile?: DopamineProfile` é hidratado por `normalizeDopamineProfile` dentro de `migrateSnapshotToV2` (`storagePersistence.ts`).
- `FinanceContext.tsx` (`101.749 B < 102 KB`) expõe apenas `updateDopaminePreferences` e `recordDopamineEvent` delegando integralmente a `src/domain/dopamineDirector.ts`.

## Adendo V2-21 & V2-22 — Palco Global & Modularização da Arena Decisão
- `DopamineStageProvider.tsx` envolve `<JuntoWorkspace />` fora do `FinanceContext.tsx`, mantendo timers, fila visual (`coalesceStageQueue`), Web Audio (`softFoleyAudio.ts`) e `LivingMeshCanvas` 100% fora do estado financeiro.
- `FinanceContext.tsx` (`102.987 B < 104 KB`) ganhou idempotência em `updateWishQuarantineStatus` via `resolveWishAsAvoidedPure` (`seenMilestones` chave `wish_avoided:${wish.id}`, zero mutação em contas/transações/`safeToSpendCents`), `extendHours` opcional e leitura fresca via `stateRef.current` em `recordDopamineEvent`.
- `DecisionEntryView.tsx` foi reduzido (`29,4 KB` → `14,1 KB`) e modularizado em `src/components/couple/decision/` (`DecisionCatalogPicker.tsx`, `DecisionThreePathsCard.tsx`, `WishQuarantineBoard.tsx`) sobre o helper puro `src/domain/decisionArenaHelpers.ts`.
- Total certificado: **29/29 suítes (245 asserções)** e **20/20 Leis Invioláveis** em todos os 4 seeds (`medical_shift`, `couple_standard`, `individual_solo`, `clean_slate`).

## Adendo V2-23 & V2-24 — Simulador `"E Se?"`, Ritual do Café 7 Atos & Correções de Auditoria
- **Simulador `"E Se?"` (`V2-23`):** Helper puro `src/domain/whatIfWorkbenchHelpers.ts` (prefixo `__whatif_`, dedução fiscal prévia via `taxShiftEngine.ts`, presets blindados por `ProfileMode`, até 3 rascunhos em `junto_whatif_drafts_v1`). `WhatIfEntryView.tsx` (**`7.083 B`**) modularizado em `src/components/couple/whatif/` (`WhatIfControlsPanel`, `WhatIfComparisonBoard`, `WhatIfSavedScenariosBar`) com ponte real para `<PotMovementModal />`.
- **Ritual do Café em 7 Atos (`V2-24`):** Helper puro `src/domain/coffeeRitualHelpers.ts` compondo `monthlyClosingEngine.ts` (zero reescrita de fórmula). UI modular em `src/components/couple/closing/` (`CoffeeRitualView`, `ActsOpeningAndReview`, `ActsCoupleIntentionAndSeal`, `ClosedSeasonsHistoryDrawer`), montada em `QuickBridgeModals.tsx` e na prévia diagnóstica de `DopamineSimulationWorkbench.tsx`.
- **Auditoria & Camada Reativa:** `FinanceContext.tsx` (**`103.297 B`** `< 104 KB`) recebeu apenas suporte opcional a `intentionNote` (`<= 140` chars) e `elasticityMode` em `commitMonthlyClosingRitual`. `App.tsx` permaneceu intacto (**`5.845 B`**), `DecisionEntryView.tsx` (**`14.152 B`**). `FixedCommitmentsView.tsx` passou a emitir `'BILL_PAID'` ao pagar conta fixa ou materializar recorrência de despesa; `DopamineStageProvider.tsx` expõe `setAmbientMoodOverride` + `data-seal-toast` evitando colisão com `ToastFeedback.tsx`.
- **Total certificado (`2026-12-20`):** **31/31 suítes (`261` asserções)** e **20/20 Leis Invioláveis** em todos os 4 seeds (`medical_shift`, `couple_standard`, `individual_solo`, `clean_slate`).

## Adendo V2-25 — `FirePortfolioContext` Isolado & Esqueleto `FIRE` / `CARTEIRA`
- **Isolamento estrito:** `src/types/fire.ts` (`Cents`/`Bps`, `BPS_TOTAL = 10000`, `FIRE_WHATIF_ID_PREFIX = '__fire_whatif_'`), `src/domain/firePortfolioDefaults.ts` (preset 4 ETFs zerado + fiscal BR dez/2026), `src/domain/fireBackupSchema.ts` (validador JSON zero-throw anti-`__proto__` + CSV anti-injection), `src/services/fireStoragePersistence.ts` (`junto_fire_portfolio_v1`) e `src/context/FirePortfolioContext.tsx` montado em `src/App.tsx` **sem acrescentar bytes ao `FinanceContext.tsx`**.
- **Roteamento `Patrimônio` `2×2`:** `WealthSubModuleId` inclui `fire_freedom` e `fire_portfolio` (mantendo `projections`/`windfall` retrocompatíveis, redirecionados para abas internas `Potes | Projeções | Sobras` dentro de `WealthProtocolXScreen.tsx`).
- **Auditoria `26/26`:** `runtimeInvariantAudit.ts` aceita `firePortfolioState?` como 3º parâmetro e valida **Leis #21–#26**; `SystemDiagnosticsModal.tsx` lê `useFirePortfolio()` diretamente. **Suíte #32** (`fireSkeletonAndInvariants.selftest.ts`).

## Adendo V2-26 & V2-27 — Motores Matemáticos P13 & P14 (`34/34` Suítes · `26/26` Leis)
- **Retrocompatibilidade (`src/types/fire.ts`):** `FIRE_SCHEMA_VERSION = 1` preservado; campos estritamente opcionais adicionados (`ownerBalances`, `lastUnitPriceCents`, `plannedAmountCents`, `shares`, `unitPriceCents`, `residualCents`, `residualTotalCents`, `costBasisReducedCents`, `gainCents`, `lossCents`, `darfGeneratedCents`, `darfPayableNowCents`, `ownerScope`, `essentialMonthlySpendCents`, `comfortMonthlySpendCents`, `accumulatedLossOffsetCents`, `accumulatedPendingDarfCents`).
- **P13 (`src/domain/fireIndependenceEngine.ts` + Suíte #33):** SWR `4,0%/3,5%`, Fisher, retorno real líquido, margem Δ, *Coast FIRE*, simulação mensal (até 3 degraus, teto `1.200m`), grande saque único, Folga Extra e escada canônica dos 5 marcos.
- **P14 (`src/domain/contributionAllocationEngine.ts` & `src/domain/fireWithdrawalEngine.ts` + Suíte #34):** Hamilton em `BigInt`, Aporte Zero-IR (`deficit`/`min_orders`), cotas inteiras + troco, Radar `±5 p.p.`, gross-up lendo `pillar.taxRegime`, water-filling com fallback proporcional, Escudo Amarelo (`B5P211`), `DARF 6015` (`< R$ 10` acumula), compensação exclusiva RV, IRRF dedo-duro `0,005%` informativo e commits imutáveis compatíveis com **Leis #21–#26**.
- **`SettingsScreen.tsx`:** Rótulos atualizados de `32/32` para `34/34`. `FinanceContext.tsx`, `firestore.rules` e `firebaseAdapter.ts` com **`+0 B`** de alteração.

## Adendo V2-28 & V2-29 — UI Simples `Carteira` (P14) & `Liberdade` (P13) (`36/36` Suítes · `26/26` Leis)
- **Correção crítica da Auditoria #1 (`src/domain/fireBackupSchema.ts`):** `validateAndParseFirePortfolioJson` foi atualizado para validar e preservar 100% dos campos opcionais de `V2-27`/`V2-28`/`V2-29` (`ownerBalances`, `lastUnitPriceCents`, `plannedAmountCents`, `shares`, `unitPriceCents`, `residualCents`, `residualTotalCents`, `ownerScope`, `costBasisReducedCents`, `gainCents`, `lossCents`, `darfGeneratedCents`, `darfPayableNowCents`, `essentialMonthlySpendCents`, `comfortMonthlySpendCents`, `monthlyPlannedContributionCents`, `showCockpitFreedomPill`, `coastYearsToRetirement`, `modeView`, `checkInCadenceMonths`, `lastCheckInAtIso`, `nextCheckInAtIso`, `accumulatedLossOffsetCents`, `accumulatedPendingDarfCents`).
- **Helpers puros:** `src/domain/firePortfolioViewHelpers.ts` (filtro `'joint' | 'partnerA' | 'partnerB'`, Contador Zen, preview Hamilton simples, `applyManualBalanceUpdate` + `upsertAnnualSnapshot` idempotente) e `src/domain/fireFreedomViewHelpers.ts` (`buildFreedomScreenViewModel`, `formatSwrLabel`, `formatEtaHuman`, `validateHorizonGoalsInput`, `buildCockpitFreedomPillText`).
- **Contexto isolado:** `FirePortfolioContext.tsx` (**`10.273 B`** `< 12 KB`) estendido com `ownerFilter`, `recordStandardContribution`, `updatePillarBalancesBatch`, `captureAnnualSnapshotNow`, `setSwrBps`, `setModeView`, `setShowCockpitFreedomPill` e `saveHorizonGoals`.
- **Componentes modulares:** `src/components/fire/portfolio/` (`PortfolioSummaryHeader`, `PortfolioPillarsGrid`, `RecordContributionDrawer`, `UpdateBalancesDrawer`) e `src/components/fire/freedom/` (`FreedomHeroCard`, `FreedomMilestonesLadder`, `HorizonGoalsSheet`). `FirePortfolioEntryView.tsx` e `FireFreedomEntryView.tsx` reduzidos a orquestradores enxutos; `WealthProtocolXScreen.tsx` passa `onOpenFreedom`; `CockpitScreen.tsx` renderiza pílula opt-in silenciosa quando `isFireEnabled && showCockpitFreedomPill === true`.
- **Congelamento respeitado (`+0 B`):** `FinanceContext.tsx` (`103.297 B`), `firestore.rules` (`8.275 B`), `firebaseAdapter.ts` (`14.054 B`).
- **Diagnóstico:** `SettingsScreen.tsx` atualizado para **`36/36 · 26/26`** com **Suíte #35** e **Suíte #36** registradas em `runAllSelfTests.ts`.

## Adendo V2-30 & V2-31 — Execução Avançada, Saques & Sandbox `E se? FIRE` (`38/38` Suítes · `26/26` Leis)
- **Schema & Backup (`src/types/fire.ts` + `src/domain/fireBackupSchema.ts`):** Campo opcional `driftBandBps?: Bps` adicionado em `FireAssetPillar` com validação `[100..2000]` e preservação integral em backup JSON.
- **Helpers puros (`src/domain/fireExecutionViewHelpers.ts` & `src/domain/fireWhatIfSandboxHelpers.ts`):**
  - `V2-30`: `buildDriftRadarView`, `getRemainingBpsTo100`, `validateAndBuildPillarConfigPatch`, `buildAdvancedContributionPreview`, `formatContributionOrdersClipboardText` e `buildWithdrawalSimulatorView` (zero mutação de carteira).
  - `V2-31`: `createDefaultWhatIfScenario`, `simulateFireWhatIfScenario`, `compareBaseVsWhatIf` e persistência isolada em **`junto_fire_whatif_v1`** (prefixo obrigatório `__fire_whatif_`, máx. `5` cenários, anti-prototype-pollution).
- **Estado & Hook isolados:** `FirePortfolioContext.tsx` (`< 14 KB`, zero estado do sandbox) recebeu apenas `recordAdvancedContribution` (3 modos + `ownerScope`) e `updatePillarTargetsAndCadence` (soma exata `10.000 bps`). `src/hooks/useFireWhatIfSandbox.ts` lê o snapshot real em modo somente leitura e oferece ponte em 2 passos `applyOnlyGoalsToFreedom`.
- **Modularização & Orçamento:** `FirePortfolioEntryView.tsx` (`< 8 KB`) com sub-abas `Carteira | Saques` (`DriftRadarCard`, `EditPillarsDrawer`, `PortfolioHistoryAndBackupCard`, `RecordContributionDrawer` avançado, `WithdrawalSimulatorPanel`). `FireFreedomEntryView.tsx` (`< 6 KB`) com sub-abas `Visão geral | E se? FIRE` (`src/components/fire/whatif/*`).
- **Congelamento respeitado (`+0 B`):** `FinanceContext.tsx` (`103.297 B`), `firestore.rules` (`8.275 B`), `firebaseAdapter.ts` (`14.054 B`).
- **Diagnóstico:** `SettingsScreen.tsx` atualizado para **`38/38 · 26/26`** com **Suíte #37** e **Suíte #38** registradas em `runAllSelfTests.ts`.

## Adendo V2-32 & V2-33 — Cutscenes Tier 3 / Sala de Cinema & Primitivas SVG de Fluxo (`40/40` Suítes · `26/26` Leis)
- **V2-32 (`Cutscenes Tier 3 & Sala de Cinema`):**
  - Cofre 100% isolado em **`junto_cinema_vault_v1`** (`src/domain/cinemaVaultHelpers.ts` + `src/hooks/useCinemaVault.ts`), catálogo de 7 marcos raros (`first_serene_closing`, `shield_full`, `fire_one_million`, `fire_coast`, `fire_essential`, `fire_target`, `fire_comfort`), detecção FIRE em 1 disparo por sessão sem loop no `F5`.
  - Áudio procedural `playMaj9CinemaChord` em `src/services/softFoleyAudio.ts` (`maj9_warm`, `maj9_bright`, `maj9_deep`, zero `.mp3`).
  - `CinemaCutsceneOverlay.tsx` (letterbox via `transform: scaleY`, `Press & Hold` para pausar, `Space` Pausar/Retomar, `Esc` Fechar, fallback estático `prefers-reduced-motion`) e `CinemaRoomDrawer.tsx` (`Reassistir`, bloqueados calmos e prévia explícita `"Prévia — não desbloqueia conquista real"`).
- **V2-33 (`Primitivas SVG Puras & 3 Gráficos Interativos de Fluxo`):**
  - Helpers puros `src/domain/flowChartsViewHelpers.ts` (zero recálculo contábil, zero libs externas em `package.json`).
  - Primitivas reutilizáveis para `V2-34` em `src/components/charts/` (`ChartTooltipPill`, `SvgAreaTrendChart` com linha tracejada `R$ 0` e navegação `←`/`→`, `SvgHorizontalComparisonBars` sem truncar rótulos em `390px`).
  - Integração nos 3 painéis de `Fluxo`: `CashflowCalendarForecast.tsx` (`Curva de Caixa Projetado`), `CategoryBudgetsPanel.tsx` (`Comparativo Orçado vs. Realizado`) e `ElasticityRolloverPanel.tsx` (equilíbrio `60/30/10`).
- **Congelamento respeitado (`+0 B`):** `FinanceContext.tsx` (`103.297 B`), `FirePortfolioContext.tsx` (`12.358 B`), `firestore.rules` (`8.275 B`), `firebaseAdapter.ts` (`14.054 B`), `package.json` (`920 B`).
- **Diagnóstico:** `SettingsScreen.tsx` atualizado para **`40/40 · 26/26`** com **Suíte #39** e **Suíte #40** registradas em `runAllSelfTests.ts`.

## Adendo V2-34 & V2-35 — Gráficos SVG Patrimônio/FIRE & Copiloto Juntô CVM (`42/42` Suítes · `26/26` Leis)
- **V2-34 (`src/domain/wealthAndFireChartsHelpers.ts` + `SvgThinDonutChart.tsx`):**
  - Helpers SVG puros para rosca fina (soma exata `10000 bps` via maiores restos, arcos `>= 359,9°` divididos em semicírculos, estado `target_ghost` em `R$ 0,00`), timeline de snapshots anuais (`Valor vs Você pôs`), curva dupla Fisher (`Real vs Nominal`) reaproveitando `fireIndependenceEngine.ts` + `flowChartsViewHelpers.ts`, e rosca dos `3 Potes`.
  - Integrado em `FirePortfolioEntryView.tsx` (`PortfolioDonutAndDriftChart`, `PortfolioSnapshotsTimelineChart`), `FireFreedomEntryView.tsx` (`FreedomRealVsNominalChart`) e `WealthProjectionsView.tsx` (`ThreePotsDonutCard`).
- **V2-35 (`src/domain/copilotContextAndGuardrails.ts` + `geminiAdvisorService.ts` + `GeminiAdvisorDrawer.tsx`):**
  - Snapshot sanitizado mínimo (`buildCopilotFinancialSnapshot`) com apenas agregados numéricos e flags neutras (zero PII, zero `__fire_whatif_` / `__whatif_`, zero termos médicos fora de `medical_shift`), prompt oficial Refino, auditoria pós-resposta (`sanitizeAndAuditCopilotReply` com aviso educativo CVM anti-recomendação + normalização segura `Juntô` vs `"junto com"`), `4–5` chips contextuais e fallback determinístico `offline_local`.
  - `GeminiAdvisorDrawer.tsx` (`Copiloto Juntô`) lê `useFirePortfolio()` read-only, navega via `openSubModule(...)` para os blocos exatos, exibe badges honestos (`IA conectada` / `Modo offline`, `Educativo CVM`), botão `Copiar`, rodapé de privacidade de 1 linha e fecha via `Esc`.
- **Congelamento respeitado (`+0 B`):** `FinanceContext.tsx` (`103.297 B`), `FirePortfolioContext.tsx` (`12.358 B`), `firestore.rules` (`8.275 B`), `firebaseAdapter.ts` (`14.054 B`), `package.json` (`920 B`).
- **Diagnóstico:** `SettingsScreen.tsx` atualizado para **`42/42 · 26/26`** com **Suíte #41** e **Suíte #42** registradas em `runAllSelfTests.ts`.




## Adendo V2-36 & V2-37 — Code-Splitting, `ChunkLoadError` & SW (`44/44` Suítes · `26/26` Leis)
- **V2-36 (`src/domain/onboardingCinemaLightHelpers.ts`):** Rascunho isolado `junto_onboarding_draft_v1`, zero impacto em `FinanceContext.tsx` (`+0 B`) nem em `FirePortfolioContext.tsx` (`+0 B`), reuso direto de `completeOnboardingSetup`, `enableFirePortfolio` e `disableFirePortfolio`.
- **V2-37 (`src/domain/perfAndA11yHelpers.ts` + `LazyModuleFallback.tsx`):**
  - `React.lazy` + `Suspense` em `App.tsx`, `AppShell.tsx`, `DopamineStageProvider.tsx`, `QuickBridgeModals.tsx` e `WealthProtocolXScreen.tsx`.
  - **Bundle `dist/assets/index-*.js` (Antes → Depois):** **`1.055,89 kB`** (`191,35 kB` gzip) → **`238,46 kB`** (`50,54 kB` gzip) — redução de **`-77,4%` raw / `-73,6%` gzip**. Chunks separados: `FlowHubScreen` (`130,68 kB`), `CoupleHubScreen` (`126,64 kB`), `WealthProtocolXScreen` (`100,83 kB`), `FirePortfolioEntryView` (`87,09 kB`), `FireFreedomEntryView` (`79,95 kB`), `MedicalCareerScreen` (`65,32 kB`), `SettingsScreen` (`55,14 kB`), `CreditScreen` (`52,43 kB`), `CoffeeRitualView` (`43,49 kB`), `OmniInputDrawer` (`41,44 kB`), `SystemDiagnosticsModal` (`34,04 kB`), `OnboardingWizardModal` (`26,11 kB`), `CommandLauncherModal` (`22,71 kB`), `StatementImportModal` (`22,08 kB`), `GeminiAdvisorDrawer` (`16,68 kB`), `CinemaRoomDrawer` (`8,50 kB`), `CinemaCutsceneOverlay` (`8,30 kB`).
  - `vite.config.ts`: `import.meta.dirname`, `chunkSizeWarningLimit: 600`, `manualChunks` apenas com pacotes reais de `package.json` (`vendor-react`, `vendor-icons`, `junto-domain`, `junto-seeds`).
  - `AppErrorBoundary.tsx`: detecção de `ChunkLoadError` / falhas dinâmicas (Chrome, Firefox, Safari) com recuperação calma offline/update.
  - `public/sw.js` (`junto-shell-v2`): `cache-first` para `/assets/*.js` e `/assets/*.css` com gravação dinâmica, `network-first` para navegação HTML e bypass total para APIs externas.
  - `CopilotWhatsAppCard.tsx`: toggle opcional `Versão curta (sem nomes)` conectado a `buildWhatsAppBriefText` preservando a mensagem detalhada da Lei #8.
- **Congelamento respeitado (`+0 B`):** `FinanceContext.tsx` (`103.297 B`), `FirePortfolioContext.tsx` (`12.358 B`), `firestore.rules` (`8.275 B`), `firebaseAdapter.ts` (`14.054 B`), `package.json` (`920 B`).
- **Diagnóstico:** `SettingsScreen.tsx` atualizado para **`44/44 · 26/26`** com **Suíte #43** e **Suíte #44** registradas em `runAllSelfTests.ts`.

## Adendo V2-38 & V2-39 — Selo Oficial Juntô v1.0.0 (`2026-12-21` · `46/46` Suítes · `26/26` Leis)
- **Arquitetura final offline-first & opt-in:**
  - `src/domain/syncAndSecurityHelpers.ts` (sanitização profunda sem `__proto__`/`__fire_whatif_`/chaves sensíveis, `<= 900 KB`, `resolveSyncConflict`, backoff `<= 60s`, checksum FNV-1a unificado).
  - `src/services/fireCloudSyncAdapter.ts` (sync FIRE opcional desacoplado de `FirePortfolioContext.tsx`, zero segunda instância Firebase).
  - `src/domain/releaseReadinessHelpers.ts` (`JUNTO_APP_VERSION = '1.0.0'`, checks de prontidão, relatório técnico anônimo protegido por `assertZeroSensitiveTokens`).
  - `firestore.rules` blindado (anti-escalada + `firePortfolio/current` + `hasNoForbiddenKeys` + default deny).
  - `public/sw.js` (`junto-v1.0.0`) com bypass explícito para Firebase/Firestore/Gemini/`Authorization`.
  - `SystemDiagnosticsModal.tsx` exibindo **Selo Juntô v1.0.0**, **`46/46 Suítes`**, **`26/26 Leis Invioláveis`** e botão **Copiar diagnóstico técnico (sem dados pessoais)**.
  - `SettingsScreen.tsx` exibindo `v1.0.0`, **`Backup unificado (.json)`** com checksum FNV-1a e botão **`Refazer onboarding (3 passos)`**.
- **Parede de Vidro preservada (`+0 B`):** `FinanceContext.tsx` (`103.297 B`), `FirePortfolioContext.tsx` (`12.358 B`), `firebaseAdapter.ts` (`14.054 B`), `+0` dependências novas em `package.json` (`"version": "1.0.0"`).
- **Documentação de release:** `README.md` reescrito e `.ai-docs/15_RELEASE_1_0_CHECKLIST.md` criado.

## Adendo V3-03 — Sync FIRE Suave & Ponte de Leitura Unificada (`2026-12-21` · `49/49` Suítes · `26/26` Leis)
- **`src/domain/fireAutoSyncController.ts`:** controlador puro com injeção de relógio/timers/rede/storage (opt-in `junto_fire_auto_sync_pref_v1`, espera `2.500 ms`, single-flight + 1 reenvio se editado em voo, dedupe via `computeStablePayloadChecksum`, backoff `5 s → 15 s → 45 s → 120 s` e pausa em conflito).
- **`src/domain/familyFinancialSnapshot.ts` (`schemaVersion: 'v3-bridge-1'`):** contrato puro somente leitura unindo Casa + Carteira (FIRE) em centavos inteiros e `bps`, com ponte explícita `potsAndFireBridge` (`pot3LegacyCents` vs `firePortfolioTotalCents` sem dupla contagem), `reservedForInvoiceCents: 0`, `allowanceReadiness.status = 'inactive_until_v3_11'` e `syncCoverage` (`local_only | partial | full`).
- **`src/hooks/useFamilyFinancialSnapshot.ts`:** hook fino com `useMemo` compondo `useFinanceData()`, `useFinanceUI()` e `useFirePortfolio()` sem acoplar um contexto dentro do outro.
- **`src/context/FirePortfolioContext.tsx` + `src/App.tsx`:** `FirePortfolioProvider` recebe `syncEnv` opcional via `FirePortfolioSyncBridge` em `App.tsx`, mantendo `FinanceContext.tsx` intacto (`+0 B`) e com cleanup seguro de `online`/`offline`/`visibilitychange`.
- **Suítes #48 e #49** registradas em `src/domain/runAllSelfTests.ts` (`49/49` suítes).

## Adendo V3-04 — Engine do Dinheiro da Família (`2026-12-21` · `50/50` Suítes · `26/26` Leis)
- **`src/domain/familyPoolHelpers.ts`:** módulo puro com dicionário Refino (`Dinheiro da Família`, `Divisão entre bancos`, `Sem acerto entre vocês`), `isFamilyPoolMode`, `migrateHouseholdSettingsToFamilyPool` (idempotente preservando `migratedFromSplitMode` e `legacySplitOptIn`), `normalizeAndValidateSplitPayments` (soma inteira exata, agrega contas duplicadas, rejeita valores inválidos/desconhecidos), `resolveTransactionBankDeltas`, `applyBankDeltasToAccounts` e `computeFamilyCashPoolSummary`.
- **Contas e Ledger:** `splitPayments` permite conciliação bancária exata em múltiplas contas contando a despesa 1× no ledger com badge `Divisão entre bancos`; no modo `family_pool`, `safeToSpendEngine.ts`, `calendarEngine.ts` e `cashflowForecastEngine.ts` somam todas as contas operacionais não-cofre no escopo `couple`.
- **Equalização & Leis:** `partnerEqualizationEngine.ts` mantém atribuição informativa preservando Lei #8 (`dueQuota = paidBy`, `settlementAmountCents = 0`, `debtorRole = 'settled'`); Lei #1 em `runtimeInvariantAudit.ts` audita conservação exata de `splitPayments`.
- **Suíte #50** (`src/domain/familyPoolEngine.selftest.ts`) registrada em `src/domain/runAllSelfTests.ts` (`50/50` suítes).

## Adendo V3-05 — Telas do Dinheiro da Família (`2026-12-21` · `51/51` Suítes · `26/26` Leis)
- **`src/domain/familyPoolViewHelpers.ts`:** helpers puros `buildSplitEditorSummary` (validação em tempo real da `Divisão entre bancos`), `buildBankLiquidityBarItems` (ordenação e % por conta operacional), `getHouseholdModeCopy` (`Dinheiro da Família`, `Modo antigo`, `Individual Solo`) e `summarizeFamilyPoolMonthFlow`.
- **UI Desacoplada:** `src/components/omni/SplitPaymentEditor.tsx` (`< 9 KB`) acoplado via gancho mínimo no `OmniInputDrawer.tsx`, exibindo erro quando desbalanceado e `Preencher restante` em 1 clique; `UnifiedLedgerList.tsx` exibe badge clicável `Divisão entre bancos · N bancos` com detalhamento por conta mantendo entrada única no razão.
- **Casal, Ajustes & Ritual do Café:** `PartnerEqualizationCard.tsx` (4 estados: Default, Carregando, Vazio, Erro; hero consolidado + resumo do mês + barras por banco; Modo antigo opt-in com botão `Voltar ao Dinheiro da Família`), `HouseholdSettingsPanel.tsx` (`Organização do dinheiro` + `Reativar modo antigo`), `CoupleAgreementsBoard/View`, `CoffeeRitualView` / `ActsCoupleIntentionAndSeal` (`Ato 4 · Resultado da Família`) e `microenvironmentConfig.ts` (`couple_sync`).
- **Suíte #51** (`src/domain/familyPoolUiContracts.selftest.ts` + `familyPoolUiContracts.test.ts`) registrada em `src/domain/runAllSelfTests.ts` (`51/51` suítes · `26/26` Leis).

## Adendo V3-06 — Engine Liberdade = Carteira FIRE (`2026-12-21` · `52/52` Suítes · `26/26` Leis)
- **`src/types/fire.ts` & `src/types/finance.ts`:** novos tipos opcionais retrocompatíveis (`Pot3FireMigrationStatus`, `Pot3FireMigrationResolution`, `Pot3FireMigrationRecord`, `PendingFireContributionOrigin`, `PendingFireContributionStatus`, `PendingFireContribution`), sem dependência circular (`fire.ts` 100% standalone).
- **`src/domain/freedomFireBridge.ts`:** motor puro (`computeFirePortfolioSummary`, `planPot3ToFireMigration`, `applyPot3ToFireMigrationChoice`, `reconcilePendingFireContributions`, `markPendingFireContributionAllocated`, `cancelPendingFireContribution`, `sumPendingFireContributionsCents`, `buildUnifiedNetWorth`, `shouldCreateBankDebitForFireContribution`).
- **Alinhamento cirúrgico de motores:** `familyFinancialSnapshot.ts` delega para `freedomFireBridge.ts` (preservando retrocompatibilidade da Suíte #49); `wealthProjectionEngine.ts`, `wealthCoupleHelpers.ts`, `wealthAndFireChartsHelpers.ts` e `domainSelectors.ts` aceitam `overrideFirePortfolioTotalCents?: number` opcional.
- **Contextos desacoplados (zero import circular):** `FinanceContext.tsx` adiciona 4 ações mínimas (`enqueuePendingFireContribution`, `markFireContributionAllocated`, `cancelFireContribution`, `savePot3FireMigrationRecord`); `FirePortfolioContext.tsx` expõe `portfolioSummary` derivado sem tocar em auto-sync/debounce/conflitos.
- **Auditoria & Suíte #52:** `auditFreedomFireBridgeRule` integrado à Lei #23 em `runtimeInvariantAudit.ts` (mantendo `26/26` Leis) e `src/domain/freedomFireBridge.selftest.ts` registrada em `src/domain/runAllSelfTests.ts` (`52/52` suítes).

## Adendo V3-07 — Telas Liberdade = Carteira FIRE (`2026-12-22` · `53/53` Suítes · `26/26` Leis)
- **`src/domain/freedomFireViewHelpers.ts`:** helpers puros para espelho do Pote 3, migração assistida idempotente e fila `Em trânsito para a Carteira FIRE`.
- **Componentes em `src/components/wealth/`:** `Pot3MirrorCard.tsx` (espelho somente leitura da Carteira FIRE), `Pot3MigrationBanner.tsx` (grade `lg:grid-cols-3` equilibrada com 3 opções de migração) e `PendingFireQueueCard.tsx` (fila `Aporte a distribuir`).
- **Correções de consistência de estado:** `App.tsx` eleva `prefillFireAction` (`FirePortfolioPrefillAction`) preservando o pré-preenchimento ao alternar entre `3 Potes` e `Carteira FIRE`; `SuperTabHubScreen.tsx` consome `useFamilyFinancialSnapshot().potsAndFireBridge.totalNetWorthOfficialCents` no pulso do card `3 Potes & Metas` (zero dupla contagem com o Pote 3 antigo).
- **Suíte #53:** `src/domain/freedomFireUiContracts.selftest.ts` registrada em `runAllSelfTests.ts` (`53/53` suítes · `26/26` Leis).

## Adendo V3-08 — Engine Gasto Real, Gasto Programado e Guardado para Fatura (`2026-12-22` · `54/54` Suítes · `26/26` Leis)
- **`src/types/finance.ts`:** campos opcionais `isOutlier?: boolean` e `outlierReason?: string` em `Transaction`; tipos `PlannedExpenseStatus`, `PlannedExpenseConfirmation`, `InvoiceReserveMode` e `InvoiceReserveEntry`; mapas opcionais `plannedExpenseConfirmations` e `invoiceReserves` em `DomainSnapshotInput`.
- **`src/domain/spendingTruthEngine.ts` (puro, centavos inteiros + `bps`, datas locais `AAAA-MM-DD`, zero `-0`/`NaN`):**
  - **Pilar 1 (`Gasto real` / `Fora da rotina` / `Média de 6 meses`):** `buildClosedSixMonthWindow`, `isEligibleRealExpenseTransaction`, `applyTransactionOutlierFlag`, `buildRealSpendingAndSixMonthAverage` (exclui mês atual, histórico curto honesto `monthsUsed: 0..6`, respeita `splitPayments` 1×).
  - **Pilar 2 (`Gasto programado`):** `buildPlannedExpenseKey`, `upsertPlannedExpenseConfirmation`, `skipPlannedExpenseForMonth`, `buildPlannedExpenseMonthSummary` (reaproveita `recurringRules` e `fixedBills` sem duplicar).
  - **Pilar 3 (`Guardado para fatura`):** `buildInvoiceReserveKey`, `upsertInvoiceReserve`, `buildInvoiceReserveSummary` (`effectiveReservedCents + remainingToCoverCents === totalInvoiceCents`, `safeToSpendExtraDeductionCents: 0`, `isDoubleCountingBlocked: true`).
- **Persistência, Snapshot, Auditoria & Contexto:** `storagePersistence.ts` valida/clona os mapas opcionais; `familyFinancialSnapshot.ts` expõe a seção somente leitura `spendingTruth` e deriva `reservedForInvoiceCents` de `invoiceReserve.effectiveReservedCents` (`0` quando não configurado); `runtimeInvariantAudit.ts` exporta `auditSpendingTruthRule` (mantendo `26/26` Leis); `FinanceContext.tsx` adiciona 4 ações cirúrgicas (`setTransactionOutlier`, `upsertPlannedExpenseStatus`, `skipPlannedExpenseMonth`, `upsertInvoiceReserveEntry`).
- **Suíte #54:** `src/domain/spendingTruthEngine.selftest.ts` registrada em `runAllSelfTests.ts` (`54/54` suítes · `26/26` Leis) e CI atualizado.

## Adendo V3-09 — Telas Gasto Real, Gasto Programado e Guardado para Fatura (`2026-12-22` · `55/55` Suítes · `26/26` Leis)
- **`src/domain/spendingTruthViewHelpers.ts`:** helpers puros de exibição (`buildRoutineAverageDisplayModel`, `buildPlannedExpenseRowModels`, `buildInvoiceReserveDisplayModel`) consumindo exclusivamente `spendingTruthEngine.ts`, com suporte aos 4 estados (`ready | loading | empty | error`), texto adaptado entre `Solo` e `Casal`, zero `NaN`/`-0` e dicionário 100% compatível com o Protocolo Refino V3.
- **3 Componentes Enxutos (`< 10 KB` cada):**
  - `src/components/flow/RoutineAverageSixMonthsCard.tsx`: card comparativo `Gasto real vs. Média de 6 meses` reutilizando `SvgHorizontalComparisonBars` (mesma primitiva SVG da V2), sem distorcer o `Gasto real no mês` por itens `Fora da rotina`.
  - `src/components/flow/PlannedExpenseQuickRow.tsx`: linha interativa com confirmação inline em `parseBRLInput`, `Editar valor real`, `Pular este mês` / `Desfazer pulo` e exibição da `Diferença do previsto`.
  - `src/components/credit/InvoiceReserveVaultCard.tsx`: 3 modos (`Desligado` | `Só compras à vista` | `Fatura aberta inteira`), KPIs `tabular-nums`, alertas de falta de caixa ou excesso liberável com 1 clique e nota explícita anti-dupla contagem.
- **Integrações Cirúrgicas (Parede de Vidro Mantida):** `UnifiedLedgerList.tsx` (`Marcar fora da rotina` apenas em despesas reais elegíveis), `FlowHubScreen.tsx` & `CategoryBudgetsPanel.tsx`, `RecurringRulesManagerPanel.tsx`, `CreditScreen.tsx` (sincronização limpa quando `selectedCreditCardId === 'all'`), `InvoiceTripartiteCard.tsx`, `SafeToSpendDetailView.tsx` (nota informativa `Guardado para fatura`, mantendo `safeToSpendCents` intocado) e `FixedCommitmentsView.tsx` (resumo + salto para confirmação no Fluxo).
- **Suíte #55:** `src/domain/spendingTruthUiContracts.selftest.ts` registrada em `runAllSelfTests.ts` (`55/55` suítes · `26/26` Leis).

## Adendo V3-10 — Bloco "Próximos dias", Calendário do Mês e Sino de Avisos (`2026-12-22` · `56/56` Suítes · `559` Asserções · `26/26` Leis)
- **`src/types/finance.ts` & `src/services/storagePersistence.ts`:** novos tipos opcionais retrocompatíveis (`AlertKind`, `AlertUserStatus`, `AlertUserState`, `AlertPreferences`) e campos opcionais `alertUserStates?` e `alertPreferences?` em `DomainSnapshotInput`, validados e preservados em `isValidDomainSnapshot` e `migrateSnapshotToV2`.
- **`src/domain/upcomingAndAlertsEngine.ts` (puro, zero DOM/React/Firebase, zero UTC `toISOString().slice(0, 10)`):** aritmética inteira de calendário local, normalização/preferências (`DEFAULT_ALERT_PREFERENCES`, `mergeAlertPreferences`, `setAlertUserStateEntry`, `markAlertKeysAsRead`) e `buildUpcomingAndAlertsReport` (reutilizando `buildPlannedExpenseMonthSummary` e `buildInvoiceTripartiteSummary`, com `safeToSpendImpactFromShiftsCents: 0`).
- **`src/domain/upcomingAndAlertsViewHelpers.ts`:** copy oficial Refino V3 (`UPCOMING_ALERTS_COPY`), formatadores pt-BR locais (`formatLocalDatePtBrShort`), `buildUpcomingDaysCardViewModel`, `mergeBellEntries` e `summarizeCalendarDayMarkers`.
- **Estado & UI Cirúrgicos:** `FinanceContext.tsx` adiciona `setAlertUserState`, `markAllAlertsRead` e `updateAlertPreferences`; `UpcomingDaysCard.tsx` (`8.341 B < 10 KB`) montado em `CockpitScreen.tsx`; `NotificationDrawer.tsx` atualizado com deduplicação, `Adiar aviso` (+1 dia local), `Marcar como lido`, `Marcar tudo como lido`, preferências recolhíveis `Dia de conferência` e navegação 1-clique `Abrir calendário`; `AppShell.tsx` sincroniza o badge do sino via `mergeBellEntries`; `CashflowCalendarForecast.tsx` exibe `Calendário do mês` com legenda e marcadores unificados (`calendarMarkersByDate`).
- **Suíte #56:** `src/domain/upcomingAndAlerts.selftest.ts` registrada em `runAllSelfTests.ts` (`56/56` suítes · `559` asserções · `26/26` Leis) e CI atualizado com `--legacy-peer-deps` para resolver conflito `ERESOLVE` `esbuild`/`vite` sem `package-lock.json`.

## Adendo V3-11 — Engine "Mesada" Opcional & Fechamento Regras V3-06 / V3-07 (`2026-12-22` · `57/57` Suítes · `26/26` Leis)
- **`src/types/finance.ts` & `src/services/storagePersistence.ts`:** tipos aditivos retrocompatíveis (`AllowanceMode`, `AllowanceSplitMode`, `AllowanceRolloverPolicy`, `AllowanceUnallocatedDestination`, `AllowanceInvoiceReserveCoverageMode`, `AllowanceConfig`, `AllowanceCarryoverLedger`), `allowancePartnerId?` em `Transaction` e `allowanceConfig?` / `allowanceCarryoverByMonth?` em `DomainSnapshotInput` (sem quebrar `AllowanceCommitment` / `AllowanceFundingSource` da V2).
- **`src/domain/allowanceEngine.ts` (puro, zero UI/DOM/React/Firebase, centavos inteiros, sem `NaN`/`-0`):** `DEFAULT_ALLOWANCE_CONFIG` (`mode: 'off'`), `resolveAllowancePartners`, `normalizeAllowanceConfig`, `computeAvailableSurplusForAllowance`, `allocateAllowancePool`, `isEligibleAllowanceExpense`, `computeAllowanceMonthlySummary` (com ponte anti-dupla contagem e 4 destinos da sobra) e `buildAllowancePeriodClosePatch`.
- **Snapshot, Auditoria & Contexto:** `familyFinancialSnapshot.ts` expõe `allowanceSummary` (mantendo `allowanceReadiness` retrocompatível quando `mode === 'off'`); `runtimeInvariantAudit.ts` implementa **`auditUpcomingAndAlertsRule` (Regra V3-06)** e **`auditAllowanceRule` (Regra V3-07)**; `FinanceContext.tsx` adiciona 3 ações mínimas (`updateAllowanceConfig`, `assignTransactionAllowancePartner`, `applyAllowanceCarryoverClose`).
- **Parede de Vidro & Zero UI:** `0 B` de alteração em `src/components/*`.
- **Suíte #57:** `src/domain/allowanceEngine.selftest.ts` (10 grupos obrigatórios, zero `jsdom`) registrada em `runAllSelfTests.ts` (`57/57` suítes · `26/26` Leis).

## Adendo V3-12 — Telas e Experiência da "Mesada" Opcional (`2026-12-22` · `58/58` Suítes · `575` Asserções · `26/26` Leis)
- **`src/domain/allowanceViewHelpers.ts` (100% puro, zero React/DOM, centavos inteiros, Protocolo Refino V3):** `ALLOWANCE_REFINO_COPY`, `ALLOWANCE_DESTINATION_OPTIONS`, `buildAllowanceDisplayModel` (5 estados `off | loading | error | empty_surplus | ready`, adaptação Solo vs Casal, barra clamp `<= 100%` com destaque de estouro real e banner `Ajustado à sobra disponível`), `buildAllowanceSvgBars`, `buildAllowanceQuickToggleLabel` / `getLedgerAllowanceUiModel`, `buildInitialAllowanceDraft` / `buildOpenAllowanceDraft` / `parseAllowanceConfigDraft` e `buildCockpitAllowanceMiniSummary`.
- **Componentes Enxutos (Dentro do Orçamento de Bytes):**
  - `src/components/flow/AllowanceDashboardCard.tsx` (`< 12 KB`): renderiza os 5 estados, KPIs em `tabular-nums`, cartões individuais Solo/Casal, comparativo SVG nativo via `SvgHorizontalComparisonBars` (`scalePerRow`), nota explícita anti-dupla contagem com cartão/fatura e confirmação inline *"Encerrar mês da mesada"*.
  - `src/components/flow/AllowanceConfigDrawer.tsx` (`< 12 KB`): drawer acessível (`role="dialog"`, `aria-modal`, `Esc`, trap de `Tab`, restauração de foco, alvos `>= 44px`), seleção `Desligada | Valor fixo | % da sobra`, ocultação automática de divisão em `Solo`, validação exata `=== 100%` em `% personalizada`, 3 regras de virada + teto, integração com `Guardado para fatura`, 4 destinos da sobra (`Escudo`, `Sonhos`, `Carteira FIRE`, `Gasto livre`) e prévia ao vivo pelo `computeAllowanceMonthlySummary`.
  - `src/components/cockpit/AllowanceMiniCard.tsx` (`< 5 KB`): resumo compacto no `CockpitScreen` com salto em 1 clique para `Fluxo → Lançamentos`.
- **Integrações Cirúrgicas & Parede de Vidro (`0 B`):** `FlowHubScreen.tsx`, `UnifiedLedgerList.tsx` (carimbo rápido 1-clique Solo/Casal apenas em despesas elegíveis, delta `< +2 KB`), `CockpitScreen.tsx`, `SafeToSpendDetailView.tsx` (nota condicional `"Mesada reservada"` sem alterar `safeToSpendCents`), `SvgHorizontalComparisonBars.tsx` (`scalePerRow?: boolean`). Todos os motores `*Engine.ts`, contextos, serviços e componentes congelados permaneceram com `0 B` de alteração.
- **Suíte #58:** `src/domain/allowanceUiContracts.selftest.ts` registrada em `runAllSelfTests.ts` (`58/58` suítes · `575` asserções · `26/26` Leis).

## Adendo V3-13 — Engine Pagadores e Atrasos (Protocolo 22 · `2026-12-22` · `59/59` Suítes · `26/26` Leis)
- **`src/types/finance.ts` & `src/services/storagePersistence.ts`:** novos tipos opcionais retrocompatíveis (`ShiftPaymentEntry`, `PayerReliabilityTier`) e campos opcionais em `MedicalShift` (`partialPayments?`, `invoiceOrGuideRef?`, `disputeNote?`, `promisedPaymentDateLocal?`). `migrateSnapshotToV2` clona profundamente `medicalShifts` e `partialPayments` sem mutar entradas nem quebrar snapshots legados.
- **`src/domain/payerReliabilityEngine.ts` (puro, zero UI/DOM/React/Firebase/IA, centavos inteiros, datas locais `AAAA-MM-DD`):** reutiliza `shiftsEngine.ts`, `taxShiftEngine.ts`, `shieldEngine.ts`, `upcomingAndAlertsEngine.ts` e `utils/currency.ts`. Exporta `resolveShiftReceivableState`, `computePayerReliabilityProfiles`, `buildRiskAdjustedReceivablesForecast`, `simulatePayerDelayStress`, `buildCollectionDossierAndMessage`, `normalizePayerKey`, `isValidLocalDate` e `formatLocalDatePtBr`.
- **Auditoria & Contexto:** `runtimeInvariantAudit.ts` exporta `auditPayerReliabilityRule` (**Regra V3-08**, mantendo `auditSnapshotInvariants` em `26/26` Leis); `FinanceContext.tsx` adiciona 2 ações guardadas (`recordShiftPartialPayment`, `updateShiftCollectionMeta`) que bloqueiam valores inválidos, datas inválidas, pagamentos em plantões já quitados e overpayment, fazendo transição automática para `'paid_reconciled'` quando os parciais somam exatamente `netExpectedCents`.
- **Parede de Vidro & Zero UI (`0 B` delta):** nenhum arquivo em `src/components/*` (incluindo `src/components/medical/*`) foi alterado.
- **Suíte #59:** `src/domain/payerReliabilityEngine.selftest.ts` (10 grupos obrigatórios) registrada em `runAllSelfTests.ts` (`59/59` suítes · `26/26` Leis).

## Adendo V3-14 — Telas e Experiência de Pagadores e Atrasos (`2026-12-22` · `60/60` Suítes · `635` Asserções · `26/26` Leis)
- **`src/domain/payerReliabilityViewHelpers.ts` (100% puro, zero React/DOM, centavos inteiros, Protocolo Refino V3):** `PAYER_RELIABILITY_REFINO_COPY`, `PAYER_FILTER_OPTIONS`, `buildPayerReliabilityCards`, `filterPayerReliabilityCards`, `buildForecastBandsChartModel`, `buildDelayStressSummaryModel`, `buildMedicalPayersBundle`, `isStrictLocalIsoDate`, `parseBrlToCentsInput`, `formatCentsForInputPtBr`, `parsePartialPaymentDraft`, `parseCollectionMetaDraft`, `formatCollectionDossierMetaSummary`, `mapShiftBucketLabelPtBr` e `buildInitialPartialDrawerDraft`.
- **4 Componentes Enxutos em `src/components/medical/`:**
  - `PayerReliabilityBoard.tsx` (`11.678 B < 12 KB`): 4 estados (`Default`, `Loading`, `Empty`, `Error`), filtros (`Todos`, `Em atraso`, `Atenção / Risco`, `Sem histórico suficiente`), nota de bloqueio fora do `Livre Hoje`, grade responsiva `grid-cols-1 sm:grid-cols-3` e botão `Resumo para cobrança` somente com atraso ou saldo em aberto.
  - `ReceivablesForecastAndStressCard.tsx` (`11.382 B < 12 KB`): barras nativas `SvgHorizontalComparisonBars` (`Previsão ajustada` + `Total em aberto` fixo à direita) + simulador `Simular atraso` (`+15 / +30 / +60 dias`, `Maior pagador` / `Pagadores em atenção/risco`, copy Solo vs. Casal `seu escudo` / `escudo da casa`).
  - `CollectionDossierDrawer.tsx` (`9.012 B < 10 KB`): acessível (`Esc`, trap de `Tab`, restauração de foco, alvos `>= 44px`), atalho `Baixa parcial` e cópia com `navigator.clipboard.writeText` + fallback `<textarea>.select()` + `document.execCommand('copy')`.
  - `ShiftPartialPaymentDrawer.tsx` (`10.164 B < 10 KB`): registro de recebimento parcial com preenchimento rápido do restante e atualização de `Guia ou nota`, `Data prometida` e `Em contestação`.
- **Integrações & Orçamento:** `MedicalCareerScreen.tsx` (`14.630 B`, delta `+1.877 B < +2 KB`), `HospitalScoreboardCard.tsx` (`6.634 B`, delta `+1.018 B < +1,2 KB`), `ShiftsReceivablesBoard.tsx` (`25.237 B`, delta `+1.536 B < +1,8 KB`), `commandLauncherSearch.ts` e **Suíte #60** (`payerReliabilityUiContracts.selftest.ts` em `runAllSelfTests.ts`).
- **Parede de Vidro (`0 B` delta):** `FinanceContext.tsx` (`121.954 B`), `storagePersistence.ts` (`19.120 B`), `payerReliabilityEngine.ts` (`36.370 B`), `runtimeInvariantAudit.ts` (`52.270 B`), `TaxRegimeAndVaultCard.tsx` (`24.429 B`) e `CareerBreakEvenCard.tsx` (`12.900 B`).

## Adendo V3-15 — Modo Médico, Acessibilidade Avançada, Polimento PWA Offline & Fila sob Demanda (`2026-12-22` · `61/61` Suítes · `26/26` Leis)
- **`src/domain/medicalA11yPwaHelpers.ts` (100% puro, zero React/DOM obrigatório):** `A11Y_PREFS_STORAGE_KEY = 'junto_a11y_prefs_v1'`, `SW_CACHE_VERSION = 'junto-v1.0.2'`, `MAX_OFFLINE_QUEUE_ITEMS = 50`, `SW_BYPASS_HOSTS`, `normalizeA11yPreferences`, `readA11yPreferences`/`saveA11yPreferences`, `resolveEffectiveMotionMode`, `applyA11yDocumentAttributes`, `shouldBypassSwRequestPolicy`, `isCacheableViteAssetPath`, `compactOfflineQueueEntries`, `evaluateSwUpdateState`, `buildOfflineQueueStatusView`, `parseManifestShortcutAction` e `buildMedicalReadinessSummary` (isolado em `medical_shift`, `safeToSpendImpactCents: 0`).
- **PWA & CSS:** `public/sw.js` atualizado para `junto-v1.0.2` com instalação resiliente (`Promise.allSettled`), poda de `/assets/` (máx. `60` entradas) e mensagens `SKIP_WAITING` / `GET_CACHE_STATUS`; `src/index.css` adiciona alto contraste (`data-a11y-contrast="high"` + `@media (prefers-contrast: more)`), escala de texto (`comfortable` / `large`), foco reforçado e movimento reduzido.
- **UI & Integrações:** `AccessibilityAndPwaCard.tsx` (em `SettingsScreen.tsx` → `Aparência & Atalhos`), `OfflineQueueBanner.tsx` (em `AppShell.tsx`, oculto quando online com fila vazia), atalho `/?action=omni` em `App.tsx`, correção dos selos `51/51` → `61/61` em `SettingsScreen.tsx` e `auditMedicalA11yPwaRule` (**Regra V3-09**) em `runtimeInvariantAudit.ts`.
- **Suíte #61:** `src/domain/medicalA11yPwa.selftest.ts` registrada em `runAllSelfTests.ts` (`61/61` suítes · `26/26` Leis).


