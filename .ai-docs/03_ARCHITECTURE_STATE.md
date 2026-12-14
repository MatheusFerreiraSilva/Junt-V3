# 03_ARCHITECTURE_STATE — Tipagem Estrita, Estado Reativo & Projeções

---

## 1. Interfaces TypeScript Completas (`src/types/finance.ts`)

Todas as entidades do sistema devem seguir estritamente as definições abaixo (TypeScript `strict: true`). Todo valor monetário usa o sufixo `*Cents` e é `number` inteiro.

```ts
export type ProfileMode =
  | 'couple_standard'
  | 'medical_shift'
  | 'college_mode'
  | 'individual_solo';

export type ExperienceTier = 'essential' | 'advanced';

export type ViewScope = 'couple' | 'partnerA' | 'partnerB';

export type ThemeMode = 'obsidian' | 'warm-paper';

export type TaxRegime =
  | 'pf_carne_leao'
  | 'pj_simples_iii'
  | 'pj_simples_v'
  | 'pj_lucro_presumido'
  | 'custom';

export type MemberRole = 'partnerA' | 'partnerB';

export interface Member {
  uid: string;
  role: MemberRole;
  name: string;
  initials: string;
  avatarColor: string;
  monthlyIncomeCents: number;
  isMedicalProfessional?: boolean;
}

export interface HouseholdSettings {
  theme: ThemeMode;
  installmentCapPercent: number;       // Padrão 25 (20..30)
  riskFreeMonthlyRate: number;         // Padrão 0.0075 (CDI líquido mensal)
  shieldTargetMonths: number;          // Padrão 6 (6..12)
  survivalMonthlyBaseCents: number;    // Base mensal de sobrevivência para o Pote 1
  taxRegime: TaxRegime;
  customTaxRate: number;               // 0..0.50 quando taxRegime === 'custom'
  defaultSplitMode: '50_50' | 'proportional' | 'custom_category';
  foodBudgetCategoryId: string;        // Categoria monitorada pelo foodPacingEngine
}

export interface Household {
  id: string;
  name: string;
  profileMode: ProfileMode;
  experienceTier: ExperienceTier;
  inviteCode: string;
  members: Record<string, Member>;
  settings: HouseholdSettings;
  createdAt: string;                   // ISO timestamp
  updatedAt: string;
}

export type BankAccountType = 'checking' | 'savings' | 'digital_wallet' | 'investment_liquid';

export interface BankAccount {
  id: string;
  name: string;
  institution: string;
  type: BankAccountType;
  owner: MemberRole | 'shared';
  currentBalanceCents: number;
  initialMonthBalanceCents: number;
  isPrimaryForTaxReserve?: boolean;
  colorToken: string;
}

export interface CreditCard {
  id: string;
  name: string;
  issuer: string;
  lastFourDigits: string;
  owner: MemberRole | 'shared';
  closingDay: number;                  // 1..28
  dueDay: number;                      // 1..28
  limitCents: number;
  colorToken: string;
}

export type TransactionKind =
  | 'expense'
  | 'income'
  | 'account_transfer'
  | 'card_payment'
  | 'pot_deposit'
  | 'pot_withdraw'
  | 'partner_settlement';

export type PaymentMethod = 'pix' | 'debit' | 'credit_spot' | 'cash' | 'transfer';

export type OwnershipType = 'shared' | 'partnerA' | 'partnerB';

export interface PurchaseSplit {
  payer: MemberRole;
  amountCents: number;
  method: PaymentMethod;
  accountId?: string;
  creditCardId?: string;
}

export interface Transaction {
  id: string;
  date: string;                        // YYYY-MM-DD
  competenceMonth: string;             // YYYY-MM (calculado pelo closingDay se crédito)
  description: string;
  category: string;
  kind: TransactionKind;
  amountCents: number;                 // Sempre positivo (>= 0); sinal vem de `kind`
  paymentMethod: PaymentMethod;
  accountId?: string;
  targetAccountId?: string;            // Para account_transfer (soma zero)
  creditCardId?: string;
  paidBy: MemberRole;
  ownership: OwnershipType;
  splits?: PurchaseSplit[];            // Rateio misto (ex: R$ 100 no Pix A + R$ 140 no Cartão B)
  installmentPurchaseId?: string;      // Referência opcional se for parcela ou quitação
  isReconciled: boolean;
  importedFrom?: 'manual' | 'nlp' | 'csv' | 'ofx';
  potentialDuplicateOfId?: string;   // Sinalizado na triagem
  notes?: string;
  createdAt: string;
}

export interface InstallmentPurchase {
  id: string;
  description: string;
  category: string;
  creditCardId: string;
  purchaseDate: string;                // YYYY-MM-DD
  firstCompetenceMonth: string;        // YYYY-MM derivado da purchaseDate vs closingDay
  totalAmountCents: number;
  totalInstallments: number;           // N >= 2
  installmentAmountCents: number;      // Parcela base
  remainderCents: number;              // Ajuste na 1ª ou última parcela para soma exata
  paidBy: MemberRole;
  ownership: OwnershipType;
  prepaidInstallmentsCount: number;    // Parcelas antecipadas/amortizadas manualmente
  prepaidDiscountCents: number;        // Desconto obtido na antecipação
  status: 'active' | 'completed' | 'cancelled';
  createdAt: string;
}

export type FixedBillStatus = 'pending' | 'reserved' | 'paid';

export interface FixedBill {
  id: string;
  title: string;
  category: string;
  dueDay: number;                      // 1..31
  competenceMonth: string;             // YYYY-MM
  amountCents: number;
  status: FixedBillStatus;
  accountId: string;
  ownership: OwnershipType;
  paidBy: MemberRole;
  isRecurring: boolean;
  linkedTransactionId?: string;
}

export interface BudgetReinforcement {
  id: string;
  monthKey: string;                    // YYYY-MM
  fromCategory: string;
  toCategory: string;
  amountCents: number;
  reason?: string;
  createdAt: string;
}

export interface CategoryBudget {
  id: string;
  monthKey: string;                    // YYYY-MM
  category: string;
  baseLimitCents: number;
  ownership: OwnershipType;
  iconName: string;
  colorToken: string;
}

export type MedicalShiftStatus =
  | 'scheduled'
  | 'completed_pending'
  | 'paid_reconciled'
  | 'glosa_partial'
  | 'cancelled';

export interface MedicalShift {
  id: string;
  hospitalName: string;
  shiftDate: string;                   // YYYY-MM-DD
  shiftType: 'day_12h' | 'night_12h' | '24h' | 'outpatient' | 'procedure';
  durationHours: number;
  grossAmountCents: number;
  glosaCents: number;                  // Descontos ou glosas hospitalares
  taxReservedCents: number;            // Calculado pelo taxShiftEngine na conciliação
  netReceivedCents: number;            // Valor líquido efetivo recebido
  expectedPayoutDays: number;          // Prazo contratual D+X (ex: 30)
  paidAt?: string;                     // YYYY-MM-DD (apenas se paid_reconciled)
  status: MedicalShiftStatus;
  owner: MemberRole;
  targetAccountId?: string;
  notes?: string;
}

export interface CareerCost {
  id: string;
  title: string;                       // Ex: CRM, Seguro RCP, Contabilidade PJ, Aluguel Sala
  amountCents: number;
  frequency: 'monthly' | 'annual';
  category: 'council' | 'insurance' | 'accounting' | 'clinic' | 'education';
  owner: MemberRole;
  isActive: boolean;
}

export type PotKind = 'shield' | 'dreams' | 'freedom';

export interface Pot {
  id: string;
  kind: PotKind;
  name: string;
  targetCents: number;
  currentBalanceCents: number;
  monthlyContributionGoalCents: number;
  targetDate?: string;                 // YYYY-MM-DD (relevante para Pote 2 Sonhos)
  yieldMonthlyRateEstimated: number;   // Ex: 0.0085
  owner: OwnershipType;
  lastMarkToMarketAt?: string;
}

export type PotMovementKind = 'deposit' | 'withdraw' | 'yield_adjustment';

export interface PotMovement {
  id: string;
  potId: string;
  kind: PotMovementKind;
  amountCents: number;                 // Positivo para deposit/positive yield, ou sinal tratado por kind
  isNegativeYield?: boolean;
  date: string;                        // YYYY-MM-DD
  accountId?: string;                  // Obrigatório em deposit/withdraw (Soma Zero)
  note?: string;
  createdAt: string;
}

export interface CoupleAgreementHistoryEntry {
  changedAt: string;
  changedBy: string;
  summary: string;
}

export interface CoupleAgreement {
  id: string;
  title: string;
  description: string;
  ruleType: 'split_mode' | 'spending_cap' | 'reserve_priority' | 'custom';
  splitMode?: '50_50' | 'proportional' | 'custom_category';
  categoryWeights?: Record<string, number>; // Peso do Parceiro A (0..1)
  thresholdCents?: number;
  isActive: boolean;
  history: CoupleAgreementHistoryEntry[];
  updatedAt: string;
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
```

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
