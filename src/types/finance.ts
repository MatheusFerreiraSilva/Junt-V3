/**
 * Contrato Único de Tipagem do Domínio Financeiro "Juntô".
 *
 * REGRA INVIOLÁVEL:
 * Todo valor monetário neste domínio é representado como inteiro em centavos (`Cents`).
 * Ex.: R$ 1.234,56 -> 123456.
 */

import type { CardBillingRadarSummary } from '../domain/cardCycleEngine';
import type { ActiveAllowanceCommitmentsSummary } from '../domain/decisionEngine';
import type { MicroenvironmentDefinition } from '../domain/microenvironmentConfig';
import type { ClosingEligibilityStatus } from '../domain/monthlyClosingEngine';
import type { RecurringEngineSummary } from '../domain/recurringEngine';
import type { RolloverAndReconciliationSummary } from '../domain/rolloverAndReconciliationEngine';
import type { WealthStudioProjectionSummary } from '../domain/wealthProjectionEngine';
import type { DopamineProfile } from './dopamine';
import type {
  PendingFireContribution,
  Pot3FireMigrationRecord,
} from './fire';

export * from './dopamine';

/**
 * Valor monetário inteiro em centavos de BRL.
 * Ex.: `123456` representa `R$ 1.234,56`.
 */
export type Cents = number;

/** Data no formato ISO estrito `YYYY-MM-DD`. */
export type ISODate = string;

/** Competência mensal no formato estrito `YYYY-MM`. */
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

export type SplitRuleMode =
  | 'family_pool'
  | '50_50'
  | 'proportional'
  | 'custom_category';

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
  /** Peso de renda para rateio proporcional (0 a 1). */
  incomeWeight: number;
  isCopilotPassive?: boolean;
  monthlyIncomeCents?: Cents;
  isMedicalProfessional?: boolean;
}

export interface HouseholdSettings {
  cycleClosingDay: number;
  /** Teto percentual de comprometimento com parcelas (padrão 25). */
  installmentCapPercent: number;
  splitRuleMode: SplitRuleMode;
  /** Peso do Parceiro A (0 a 1) por categoryId quando splitRuleMode === 'custom_category'. */
  customCategorySplits?: Record<string, number>;
  taxRegime: TaxRegimeType;
  /** Alíquota customizada (0 a 1) usada quando taxRegime === 'custom'. */
  customTaxRate?: number;
  /** Meta de meses para o Pote 1 Escudo Patrimonial (padrão 6). */
  shieldTargetMonths: number;
  essentialMonthlyCostCents: Cents;
  /** Taxa mensal livre de risco para VPL (padrão 0.0075 = 0,75% a.m.). */
  riskFreeMonthlyRate: number;
  unilateralSpendAlertCents: Cents;
  theme?: ThemeMode;
  foodBudgetCategoryId?: string;
  /** Dicionário aprendido de categorização automática (Protocolo CADÊNCIA). */
  learnedMerchantCategories?: LearnedMerchantRule[];
  /** Inflação anual padrão em basis points para projeções reais (ex: 450 = 4,50% a.a.). */
  defaultAnnualInflationBps?: BasisPoints;
  /** Configuração de elasticidade 60/30/10 e políticas de rollover entre ciclos (Protocolo ROLLOVER). */
  elasticityConfig?: BudgetElasticityConfig;
  /** Registra o modo legado de origem quando a casa foi migrada automaticamente para Dinheiro da Família (V3-04). */
  migratedFromSplitMode?: 'proportional' | 'equal' | null;
  /** Quando true, mantém a escolha explícita do casal por um modo legado de divisão entre parceiros (V3-04). */
  legacySplitOptIn?: boolean;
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
  /** Dia de fechamento da fatura (1..31). */
  closingDay: number;
  /** Dia de vencimento da fatura (1..31). */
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

export interface SplitPaymentLeg {
  accountId: string;
  amountCents: Cents;
  ownerId?: string;
}

export interface Transaction {
  id: string;
  householdId: string;
  type: TransactionType;
  description: string;
  /** Sempre >= 0; a direção financeira é definida por `type`. */
  amountCents: Cents;
  date: ISODate;
  monthKey: MonthKey;
  categoryId: string;
  paymentMethod: PaymentMethod;
  accountId?: string;
  /** Obrigatório quando type === 'internal_transfer'. */
  targetAccountId?: string;
  creditCardId?: string;
  paidByUid: string;
  scope: ViewScope;
  /** Invariante: se presente, soma de `splits.amountCents` === `amountCents`. */
  splits?: PurchaseSplit[];
  /** Divisão entre bancos: quando presente, soma de `splitPayments.amountCents` === `amountCents` (V3-04). */
  splitPayments?: SplitPaymentLeg[];
  installmentPurchaseId?: string;
  installmentNumber?: number;
  isProgrammed?: boolean;
  isSettled: boolean;
  triageStatus: TriageStatus;
  duplicateOfId?: string;
  importedFrom?: 'manual' | 'nlp' | 'csv' | 'ofx';
  /** Referência idempotente para regra de recorrência originadora (Protocolo CADÊNCIA). */
  recurringRuleId?: string;
  /** Marcação opcional "Fora da rotina": exclui da média de 6 meses sem alterar gasto real nem saldo (Etapa V3-08). */
  isOutlier?: boolean;
  /** Motivo opcional da marcação "Fora da rotina" (ex.: viagem única, emergência, conserto). */
  outlierReason?: string;
  /** Identificador opcional do parceiro cuja Mesada cobre esta despesa (Etapa V3-11 · somente para type === 'expense'). */
  allowancePartnerId?: string;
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
  /** Parcelas já antecipadas/quitadas antes do vencimento natural. */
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

export interface ShiftPaymentEntry {
  id: string;
  /** Valor recebido nesta parcela/repasse em centavos inteiros > 0 (sem `-0`). */
  amountCents: Cents;
  /** Data local do recebimento no formato estrito AAAA-MM-DD (zero desvio UTC). */
  receivedDateLocal: ISODate;
  targetAccountId?: string;
  note?: string;
}

export type PayerReliabilityTier =
  | 'high'
  | 'watch'
  | 'risk'
  | 'insufficient_history';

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
  /** Referência idempotente para escala recorrente originadora (Protocolo CADÊNCIA). */
  recurringRuleId?: string;
  /** Recebimentos parciais registrados antes da quitação integral (Etapa V3-13). */
  partialPayments?: ShiftPaymentEntry[];
  /** Número de nota fiscal, guia ou protocolo de faturamento (Etapa V3-13). */
  invoiceOrGuideRef?: string;
  /** Observação de contestação ou glosa em disputa (Etapa V3-13). */
  disputeNote?: string;
  /** Data local AAAA-MM-DD prometida pelo pagador para repasse após cobrança (Etapa V3-13). */
  promisedPaymentDateLocal?: ISODate;
  notes?: string;
}

export interface HospitalStats {
  hospitalName: string;
  totalShifts: number;
  /** Prazo médio real de repasse em dias (D+X). */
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
export type WealthPillar = PotPillar;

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
  /** Nível de liquidez para Barreira D+0/D+1 do Escudo (Protocolo LASTRO). */
  liquidityTier?: LiquidityTier;
  /** Configuração de juros compostos reais e deflação IPCA (Protocolo LASTRO). */
  projectionConfig?: CompoundProjectionConfig;
}

export type WealthPot = Pot;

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
  /** Pode ser negativo em `mark_to_market`. */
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
  /** Regras de recorrência automática (Protocolo CADÊNCIA). */
  recurringRules?: RecurringRule[];
  /** Perfis tributários híbridos PF/PJ para plantões médicos (Protocolo ORÁCULO). */
  medicalTaxProfiles?: MedicalTaxProfile[];
  /** Ajustes auditados de reconciliação bancária em 1 toque (Protocolo ROLLOVER — Lei #17). */
  reconciliationAdjustments?: ReconciliationAdjustment[];
  /** Compromissos carimbados diretamente na mesada/pote de sonhos (Protocolo DECISÃO — Lei #19). */
  allowanceCommitments?: AllowanceCommitment[];
  /** Itens em quarentena anti-impulso de 48h (Protocolo DECISÃO). */
  wishQuarantine?: WishQuarantineItem[];
  /** Selos idempotentes de fechamento mensal do Ritual do Café (Protocolo FECHAMENTO — Lei #20). */
  monthlyClosings?: MonthlyClosingRecord[];
  /** Estado e preferências éticas do Protocolo Dopamina Cinematográfico (V2-20). */
  dopamineProfile?: DopamineProfile;
  /** Registro opcional da migração assistida Pote 3 → Carteira FIRE (Etapa V3-06). */
  pot3FireMigration?: Pot3FireMigrationRecord | null;
  /** Fila idempotente de aportes aguardando distribuição na Carteira FIRE (Etapa V3-06). */
  pendingFireContributions?: PendingFireContribution[];
  /** Confirmações mensais de gastos programados: previsto vs valor confirmado / pulou este mês (Etapa V3-08). */
  plannedExpenseConfirmations?: Record<string, PlannedExpenseConfirmation>;
  /** Reservas manuais de fatura de cartão ("Guardado para fatura") sem dupla contagem (Etapa V3-08). */
  invoiceReserves?: Record<string, InvoiceReserveEntry>;
  /** Estado por aviso no Sino de Avisos: lido, adiado ou dispensado (Etapa V3-10). */
  alertUserStates?: Record<string, AlertUserState>;
  /** Preferências locais de antecedência e conferência dos avisos (Etapa V3-10). */
  alertPreferences?: AlertPreferences;
  /** Configuração opcional do módulo Mesada (Etapa V3-11 · padrão mode: 'off'). */
  allowanceConfig?: AllowanceConfig;
  /** Livro-razão mensal de sobra acumulada da Mesada por competência (Etapa V3-11). */
  allowanceCarryoverByMonth?: Record<MonthKey, AllowanceCarryoverLedger>;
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
  recurrences: RecurringEngineSummary;
  cardCycles: CardBillingRadarSummary;
  wealthProjections: WealthStudioProjectionSummary;
  rolloverSummary: RolloverAndReconciliationSummary;
  allowanceCommitmentsSummary: ActiveAllowanceCommitmentsSummary & {
    totalCommittedCents: Cents;
    activeItems: AllowanceCommitment[];
  };
  closingEligibility: ClosingEligibilityStatus;
  microenvironments: Record<SuperTabId, MicroenvironmentDefinition>;
}

// ============================================================================
// CONTRATOS V2 — PROTOCOLOS EIXO, CADÊNCIA, LASTRO & ORÁCULO (ETAPA V2-02)
// ============================================================================

/** ALFA × EIXO: Super-Abas Institucionais (IDs internos estáveis) e Microambientes Coloridos */
export type SuperTabId = 'cockpit' | 'operations' | 'wealth' | 'strategy';
export type SuperTabViewMode = 'hub' | 'module' | 'settings';

export type CockpitSubModuleId =
  | 'overview'
  | 'safe_to_spend'
  | 'pacing'
  | 'fixed_commitments';

export type OperationsSubModuleId =
  | 'shifts'
  | 'ledger'
  | 'credit'
  | 'budgets_rollover';

export type WealthSubModuleId =
  | 'shield'
  | 'pots'
  | 'fire_freedom'
  | 'fire_portfolio'
  | 'projections'
  | 'windfall';

export type StrategySubModuleId =
  | 'couple_sync'
  | 'agreements'
  | 'decision'
  | 'whatif';

export type SubModuleId =
  | CockpitSubModuleId
  | OperationsSubModuleId
  | WealthSubModuleId
  | StrategySubModuleId;

export type ModuleAccentColor =
  | 'lime'
  | 'emerald'
  | 'cobalt'
  | 'coral'
  | 'amber'
  | 'violet'
  | 'sky'
  | 'slate';

/** BETA × CADÊNCIA: Recorrências Idempotentes, Anomalias, Ciclo de Cartão & Importação Aprendida */
export type RecurringRuleKind = 'fixed_expense' | 'fixed_income' | 'medical_shift';
export type RecurringKind = RecurringRuleKind;

export type RecurringFrequency = 'monthly' | 'biweekly' | 'weekly';

export interface RecurringRule {
  id: string;
  householdId: string;
  kind: RecurringRuleKind;
  title: string;
  amountCents: Cents;
  dayOfMonth: number;
  frequency: RecurringFrequency;
  categoryId: string;
  accountId?: string;
  creditCardId?: string;
  hospitalId?: string;
  hospitalName?: string;
  scope: ViewScope;
  paidByUid: string;
  splitOverride?: Record<string, number>;
  isVariableAmount: boolean;
  historicalAmountsCents: Cents[];
  active: boolean;
  lastGeneratedMonthKey?: MonthKey;
}

export interface AnomalyAlert {
  id: string;
  ruleId: string;
  title: string;
  expectedAverageCents: Cents;
  currentAmountCents: Cents;
  deviationPercent: number;
  severity: 'warning' | 'critical';
}

export interface CardCycleInsight {
  cardId: string;
  cardName: string;
  closingDay: number;
  dueDay: number;
  daysUntilClosing: number;
  daysUntilDueDate: number;
  daysOfFloatToday: number;
  isBestCardToday: boolean;
  availableLimitCents: Cents;
  committedLimitCents: Cents;
  utilizationPercent: number;
}

export interface LearnedMerchantRule {
  normalizedPattern: string;
  categoryId: string;
  defaultScope?: ViewScope;
  hitCount: number;
  updatedAt: ISODate;
}

/** GAMA × LASTRO: Liquidez, Juros Compostos Reais & Deflação IPCA */
export type LiquidityTier =
  | 'D0_IMMEDIATE'
  | 'D1_SHORT'
  | 'D30_MEDIUM'
  | 'LOCKED_LONG';

/** Taxa inteira em basis points: 100 bps = 1,00% a.a. */
export type BasisPoints = number;

export interface CompoundProjectionConfig {
  potId: string;
  liquidityTier: LiquidityTier;
  annualNominalRateBps: BasisPoints;
  annualInflationBps: BasisPoints;
  incomeTaxRateBps: BasisPoints;
  monthlyContributionCents: Cents;
}

export interface WealthMonthlyProjectionPoint {
  monthIndex: number;
  monthKey: MonthKey;
  nominalBalanceCents: Cents;
  principalCents: Cents;
  nominalYieldCents: Cents;
  realPurchasingPowerCents: Cents;
}

export interface PotProjectionResult {
  potId: string;
  pillar: WealthPillar;
  liquidityTier: LiquidityTier;
  isShieldEligible: boolean;
  effectiveNetMonthlyRate: number;
  effectiveRealMonthlyRate: number;
  horizonMonths: number;
  finalNominalBalanceCents: Cents;
  finalRealBalanceCents: Cents;
  totalPrincipalCents: Cents;
  totalNominalYieldCents: Cents;
  estimatedMonthsToTarget: number | null;
  points: WealthMonthlyProjectionPoint[];
}

/** DELTA × ORÁCULO: Inteligência Fiscal Médica Híbrida & Sandbox "E Se?" */
export type MedicalContractRegime =
  | 'pf_carne_leao'
  | 'pj_simples_anexo3'
  | 'pj_simples_anexo5'
  | 'pj_lucro_presumido';

export interface MedicalTaxProfile {
  id: string;
  doctorUid: string;
  label?: string;
  hospitalName?: string;
  contractRegime?: MedicalContractRegime;
  primaryRegime: TaxRegimeType;
  hybridSplitEnabled: boolean;
  hospitalRegimeOverrides?: Record<string, TaxRegimeType>;
  pjFactorRRatioPercent: number;
  pfMonthlyDeductionsCents: Cents;
  rolling12MonthsPjRevenueCents: Cents;
  customRateBps?: BasisPoints;
}

export interface WhatIfScenarioDraft {
  extraShiftsCount: number;
  extraShiftNetCents: Cents;
  prepayInstallmentId?: string;
  prepayDiscountBps?: BasisPoints;
  newMonthlyFixedExpenseCents: Cents;
  customSplitWeightA?: number;
  extraMonthlyShieldContributionCents?: Cents;
}

export interface WhatIfComparisonResult {
  baseline: {
    safeToSpendCents: Cents;
    dailySafeQuotaCents: Cents;
    shieldedMonths: number;
    maxInstallmentCommitmentPercent: number;
    settlementAmountCents: Cents;
  };
  simulated: {
    safeToSpendCents: Cents;
    dailySafeQuotaCents: Cents;
    shieldedMonths: number;
    maxInstallmentCommitmentPercent: number;
    settlementAmountCents: Cents;
  };
  deltas: {
    safeToSpendDeltaCents: Cents;
    dailyQuotaDeltaCents: Cents;
    shieldMonthsDelta: number;
    maxCommitmentPercentDelta: number;
    coupleTransferDeltaCents: Cents;
  };
  sandboxSnapshot: FullAppDomainSnapshot;
  verdictTone: 'positive' | 'caution' | 'danger';
  verdictSummary: string;
}

// ============================================================================
// CONTRATOS V2.2 — PROTOCOLOS ROLLOVER, DECISÃO & FECHAMENTO (ETAPA V2-08)
// ============================================================================

/** ROLLOVER: Elasticidade Orçamentária 60/30/10, Carregamento & Reconciliação Bancária Auditada */
export type BudgetElasticityMode =
  | 'wealth_acceleration'
  | 'balanced_50_50'
  | 'defensive_compression';

export type CategoryRolloverPolicy =
  | 'carry_over'
  | 'sweep_to_wealth'
  | 'reset_zero';

export interface BudgetElasticityConfig {
  essentialCeilingPercent: number;
  variableBasePercent: number;
  investmentFloorPercent: number;
  structuralSlackMode: BudgetElasticityMode;
  maxRolloverCarryoverPercent: number;
  categoryPolicies: Record<string, CategoryRolloverPolicy>;
}

export type ReconciliationReason =
  | 'untracked_small_expenses'
  | 'bank_fee_or_iof'
  | 'yield_or_refund'
  | 'manual_calibration';

export interface ReconciliationAdjustment {
  id: string;
  householdId: string;
  accountId: string;
  monthKey: MonthKey;
  date: ISODate;
  previousComputedBalanceCents: Cents;
  realReportedBalanceCents: Cents;
  /** deltaCents = realReportedBalanceCents - previousComputedBalanceCents */
  deltaCents: Cents;
  reason: ReconciliationReason;
  note?: string;
  createdAt: string;
}

/** DECISÃO: Custeio Carimbado na Mesada, Catálogo Rápido (20 itens) & Quarentena 48h */
export type AllowanceFundingSource =
  | 'general_budget'
  | 'partner_a_allowance'
  | 'partner_b_allowance'
  | 'couple_allowance_pool'
  | 'dreams_pot';

export interface AllowanceCommitment {
  id: string;
  householdId: string;
  title: string;
  fundingSource: AllowanceFundingSource;
  monthlyInstallmentCents: Cents;
  totalInstallments: number;
  remainingInstallments: number;
  startMonthKey: MonthKey;
  endMonthKey: MonthKey;
  linkedInstallmentPurchaseId?: string;
  active: boolean;
  createdAt: string;
}

export type DecisionCatalogCategoryGroup =
  | 'immediate_consumption'
  | 'experiences_events'
  | 'short_duration_style'
  | 'medium_duration_daily'
  | 'durable_wealth';

export interface DecisionCatalogItem {
  id: string;
  label: string;
  group: DecisionCatalogCategoryGroup;
  estimatedLifespanDays: number;
  recommendedMaxInstallments: number;
  forceSinglePayment?: boolean;
  requiresEventDate?: boolean;
  defaultCategoryId: string;
  icon: string;
}

export interface WishQuarantineItem {
  id: string;
  householdId: string;
  title: string;
  amountCents: Cents;
  catalogItemId?: string;
  fundingSource: AllowanceFundingSource;
  desiredInstallments: number;
  createdAt: string;
  unlockAtISO: string;
  status: 'cooling_off' | 'ready_to_decide' | 'approved' | 'discarded';
  reasonNote?: string;
}

/** FECHAMENTO: Ritual do Café em 7 Atos & Selo Idempotente */
export type CarryoverRoutingMode =
  | 'keep_in_cash'
  | 'route_to_wealth'
  | 'split_50_50';

export interface MonthlyClosingRecord {
  id: string;
  householdId: string;
  closedMonthKey: MonthKey;
  targetMonthKey: MonthKey;
  isColdStart: boolean;
  carryoverCents: Cents;
  carryoverRouting: CarryoverRoutingMode;
  payYourselfFirstPercent: number;
  investedAmountCents: Cents;
  essentialCommitmentsTotalCents: Cents;
  variableAllowancePoolCents: Cents;
  activeAllowanceCommitmentsDeductedCents: Cents;
  recalibrationCount: number;
  completedAt: string;
  intentionNote?: string;
  elasticityMode?: BudgetElasticityMode;
}

// ============================================================================
// CONTRATOS V3-08 — PROTOCOLO 19: GASTO REAL, GASTO PROGRAMADO & GUARDADO PARA FATURA
// ============================================================================

export type PlannedExpenseStatus = 'estimated' | 'confirmed' | 'skipped';

export interface PlannedExpenseConfirmation {
  /** Chave única composta: `${ruleId}:${monthKey}`. */
  key: string;
  ruleId: string;
  /** Competência mensal no formato estrito AAAA-MM. */
  monthKey: MonthKey;
  status: PlannedExpenseStatus;
  /** Valor previsto em centavos inteiros >= 0. */
  estimatedAmountCents: Cents;
  /** Valor confirmado em centavos inteiros >= 0 (quando status === 'confirmed'). */
  confirmedAmountCents?: Cents;
  linkedTransactionId?: string | null;
  /** Data local no formato AAAA-MM-DD (sem desvio UTC). */
  confirmedAtDateLocal?: ISODate | null;
  note?: string;
}

export type InvoiceReserveMode = 'off' | 'partial' | 'full';

export interface InvoiceReserveEntry {
  /** Chave única composta: `${creditCardId}:${monthKey}` ou `all:${monthKey}`. */
  key: string;
  creditCardId: string | 'all';
  monthKey: MonthKey;
  mode: InvoiceReserveMode;
  /** Valor separado para cobrir a fatura do mês em centavos inteiros >= 0. */
  reservedAmountCents: Cents;
  linkedAccountId?: string | null;
  /** Data local no formato AAAA-MM-DD (sem desvio UTC). */
  updatedAtDateLocal?: ISODate | null;
}

// ============================================================================
// CONTRATOS V3-10 — PROTOCOLO 20: PRÓXIMOS DIAS, CALENDÁRIO DO MÊS & SINO DE AVISOS
// ============================================================================

export type AlertKind =
  | 'planned_eve'
  | 'planned_post_day_x'
  | 'invoice_closing_eve'
  | 'invoice_due_eve'
  | 'invoice_due_overdue'
  | 'shift_expected_day';

export type AlertUserStatus = 'read' | 'snoozed' | 'dismissed';

export interface AlertUserState {
  key: string;
  status: AlertUserStatus;
  /** Data local AAAA-MM-DD até quando o aviso permanece adiado (ressurge quando hoje >= data). */
  snoozedUntilDateLocal?: ISODate | null;
  /** Data local AAAA-MM-DD da última interação do usuário. */
  updatedAtDateLocal: ISODate;
}

export interface AlertPreferences {
  /** Dias de antecedência para o aviso de Véspera (0..5, padrão 1). */
  reminderDaysBefore: number;
  /** Janela em dias exibida no bloco Próximos dias (3..30, padrão 7). */
  upcomingWindowDays: number;
  /** Dias após a data esperada para o aviso de conferência (0..5, padrão 1). */
  checkInDayOffset: number;
  /** Exibe lembretes informativos de plantão previsto quando modo médico está ativo (padrão true). */
  showShiftReminders: boolean;
}

// ============================================================================
// CONTRATOS V3-11 — ENGINE "MESADA" OPCIONAL (PADRÃO mode: 'off')
// ============================================================================

export type AllowanceMode = 'off' | 'optional_enabled';

export type AllowanceSplitMode =
  | 'equal'
  | 'proportional_income'
  | 'custom_fixed';

export type AllowanceRolloverPolicy =
  | 'reset'
  | 'accumulate_capped'
  | 'return_to_surplus';

export type AllowanceUnallocatedDestination =
  | 'shield_p1'
  | 'dreams_p2'
  | 'fire_queue'
  | 'keep_in_cash';

export type AllowanceInvoiceReserveCoverageMode =
  | 'credit_1x_only'
  | 'full_open_invoice';

export interface AllowanceConfig {
  /** Padrão obrigatório: 'off' (zero impacto até ativação explícita). */
  mode: AllowanceMode;
  /** Alvo mensal do bolo de Mesada em centavos inteiros >= 0. */
  monthlyPoolTargetCents: Cents;
  /** Regra de divisão entre parceiros quando mode === 'optional_enabled'. */
  splitMode: AllowanceSplitMode;
  /** Valores fixos opcionais por parceiro (em centavos inteiros >= 0) usados em 'custom_fixed'. */
  customFixedByPartnerId?: Record<string, Cents>;
  /** Política aplicada à sobra não gasta da Mesada na virada do mês. */
  rolloverPolicy: AllowanceRolloverPolicy;
  /** Teto de acúmulo por parceiro (em centavos inteiros >= 0) quando rolloverPolicy === 'accumulate_capped'. */
  rolloverCapPerPartnerCents: Cents;
  /** Estratégia de ponte anti-dupla contagem com "Guardado para fatura". */
  invoiceReserveCoverageMode: AllowanceInvoiceReserveCoverageMode;
  /** Destino sugerido para a sobra fora da Mesada (4 destinos oficiais). */
  defaultSurplusDestination: AllowanceUnallocatedDestination;
}

export interface AllowanceCarryoverLedger {
  /** Competência mensal que recebe o saldo transportado (AAAA-MM). */
  monthKey: MonthKey;
  /** Competência mensal encerrada que originou o transporte (AAAA-MM). */
  sourceMonthKey: MonthKey;
  rolloverPolicyApplied: AllowanceRolloverPolicy;
  /** Saldo transportado por parceiro em centavos inteiros >= 0 (nunca negativo). */
  byPartnerId: Record<string, Cents>;
  /** Parcela devolvida à sobra livre da família (ex.: política 'return_to_surplus' ou excedente acima do teto). */
  returnedToSurplusCents: Cents;
  /** Data local AAAA-MM-DD do fechamento da Mesada (sem desvio UTC). */
  closedAtDateLocal: ISODate;
}
