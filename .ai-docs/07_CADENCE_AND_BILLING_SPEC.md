# 07_CADENCE_AND_BILLING_SPEC — Protocolo BETA × CADÊNCIA (Recorrências, Cartões & Importação Aprendida)

> **Escopo:** Especificação técnica das **Etapas V2-05, V2-06, V2-15, V2-16, V2-17 e V2-18 (atalhos de Cadência & Bancos em `SettingsScreen.tsx`)**.  
> **Leis Associadas:** **Lei #11 (Idempotência de Recorrência)** e **Lei #12 (Precisão de Ciclo de Cartão)**.  
> **Ancoragem no Código Atual:** Estende `src/types/finance.ts`, `src/domain/occurrenceProjection.ts`, `src/domain/statementImportParser.ts` e `src/domain/omniInputParser.ts` mantendo 100% da aritmética inteira em `Cents`. Na **V2-18**, `SettingsScreen.tsx` (aba *Cadência & Bancos*) expõe resumo consolidado e saltos 1-toque para `operations/ledger` e `operations/credit`.

---

## 1. Contratos de Tipos Planejados (`src/types/finance.ts`)

```ts
export type RecurringRuleKind = 'fixed_expense' | 'fixed_income' | 'medical_shift';
export type RecurringFrequency = 'monthly' | 'biweekly' | 'weekly';

export interface RecurringRule {
  id: string;
  householdId: string;
  kind: RecurringRuleKind;
  title: string;
  amountCents: Cents;
  dayOfMonth: number; // 1..28 (normalizado para meses curtos)
  frequency: RecurringFrequency;
  categoryId: string;
  accountId?: string;
  creditCardId?: string;
  hospitalId?: string;
  scope: ViewScope;
  paidByUid: string;
  splitOverride?: Record<string, number>; // pesos opcionais por uid somando 1.0
  isVariableAmount: boolean;
  historicalAmountsCents: Cents[]; // histórico cronológico para média móvel
  active: boolean;
  lastGeneratedMonthKey?: MonthKey;
}

export interface AnomalyAlert {
  id: string;
  ruleId: string;
  title: string;
  expectedAverageCents: Cents;
  currentAmountCents: Cents;
  deviationPercent: number; // inteiro ou 1 casa decimal ex: 24.5
  severity: 'warning' | 'critical';
}

export interface CardCycleInsight {
  cardId: string;
  cardName: string;
  closingDay: number; // 1..31 conforme CreditCard.closingDay
  dueDay: number; // 1..31 conforme CreditCard.dueDay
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
```

### Integração Planejada com Entidades Existentes
- `DomainSnapshotInput` receberá campos opcionais/normalizados na Etapa V2-02/V2-03:
  - `recurringRules?: RecurringRule[]`
  - `learnedMerchantCategories?: LearnedMerchantRule[]`
- `Transaction` receberá referência opcional `recurringRuleId?: string` (análoga ao padrão seguro já usado com `installmentPurchaseId` e `duplicateOfId`), permitindo rastrear exatamente qual regra originou o lançamento no mês.

---

## 2. Motor de Recorrências & Anomalias (`src/domain/recurringEngine.ts`)

### 2.1. Lei Inviolável #11 — Idempotência Estrita de Recorrência
> *"Nenhuma `RecurringRule` pode materializar duas ocorrências idênticas para a mesma competência `(ruleId, monthKey)`."*

Para cada regra ativa (`rule.active === true`) e competência `targetMonth` (`YYYY-MM`):
1. **Verificação de Materialização Prévia:**
   - A regra já foi materializada para `targetMonth` se **qualquer** uma das condições abaixo for verdadeira:
     - `rule.lastGeneratedMonthKey === targetMonth`; ou
     - Existe na coleção `transactions` um item com `tx.recurringRuleId === rule.id && tx.monthKey === targetMonth`; ou
     - *(Quando `kind === 'medical_shift'`)* existe em `medicalShifts` um plantão vinculado à regra naquela competência (`notes` / campo `recurringRuleId` + `monthKey === targetMonth`).
2. **Projeção Pendente vs. Confirmação em 1 Clique:**
   - Caso não materializada, `projectPendingRecurringOccurrences(rules, transactions, medicalShifts, targetMonth)` gera uma ocorrência virtual pendente com `occurrenceKey = "${rule.id}:${targetMonth}"` (para `frequency === 'monthly'`, ou sufixo `#1`/`#2` dentro do mês para `biweekly`/`weekly` com idempotência indexada).
   - Ao confirmar na UI (1 clique no Cockpit ou na Central de Recorrências), `FinanceContext` grava a `Transaction` (ou `MedicalShift`) vinculando `recurringRuleId: rule.id` e atualiza `rule.lastGeneratedMonthKey = targetMonth` em uma única mutação atômica com suporte a `undoLastAction()`.
3. **Alinhamento à Lei #2 (`SafeToSpend`) & Lei #6 (Competência Médica):**
   - `fixed_expense` pendente compõe compromissos protegidos previstos sem duplicar lançamentos já pagos nem `FixedBill` já contabilizadas.
   - `medical_shift` recorrente é materializado inicialmente como `scheduled` (ou `completed_pending`), nunca inflando o `SafeToSpend` presente até `paid_reconciled`.

### 2.2. Detector Determinístico de Anomalias (`> 20%`)
Para toda regra `rule` com `historicalAmountsCents.length >= 1` (usando janela dos **últimos 3 ciclos válidos** em `historicalAmountsCents.slice(-3)`):
1. **Média Móvel em Centavos Inteiros (`expectedAverageCents`):**
   $$\text{expectedAverageCents} = \text{safeDivCents}\left(\sum_{k=1}^{m} h_k,\; m\right), \quad m = \min(3,\; |\text{hist}|)$$
2. **Comparação com o Valor Corrente (`currentAmountCents`):**
   - Se `expectedAverageCents > 0` e `currentAmountCents > Math.round(expectedAverageCents * 1.20)`:
     - $$\text{deviationPercent} = \text{Math.round}\left(\frac{\text{currentAmountCents} - \text{expectedAverageCents}}{\text{expectedAverageCents}} \times 1000\right) / 10$$
     - `severity`: `'critical'` se `deviationPercent >= 40` (ou `currentAmountCents > Math.round(expectedAverageCents * 1.40)`), caso contrário `'warning'`.
3. **Retroalimentação do Histórico:**
   - Ao confirmar um valor variável novo (`isVariableAmount === true`), o valor confirmado em `Cents` é anexado a `historicalAmountsCents` (limitado aos últimos 12 ciclos) para manter a média móvel sempre calibrada.

---

## 3. Radar de Ciclo de Cartão (`src/domain/cardCycleEngine.ts`)

### 3.1. Lei Inviolável #12 — Algoritmo Exato de Fôlego e Vencimento
> *"Os cálculos de `daysUntilClosing`, `daysUntilDueDate`, `daysOfFloatToday` e `isBestCardToday` respeitam estritamente o `closingDay` e o `dueDay` reais de cada `CreditCard`, levando em conta o calendário real do mês e a virada da fatura."*

Dada a `referenceDate` (`YYYY-MM-DD`, dia civil `d` no mês de `daysInMonth` dias) e um `CreditCard` (`closingDay = C`, `dueDay = V`, `limitCents = L`):
1. **Fechamento Efetivo no Mês (`effectiveClosingDate`):**
   - Normaliza `C` para `[1, daysInMonth]` (`Math.min(C, daysInMonth)`).
   - Se `d <= effectiveClosingDay`: o fechamento corrente ainda ocorrerá neste mês em `effectiveClosingDay`.
   - Se `d > effectiveClosingDay`: a fatura atual já fechou; o próximo fechamento cai no mês seguinte (`nextClosingDate`).
   - `daysUntilClosing = diffDaysISO(referenceDate, nextOrCurrentClosingDate)` (`>= 0`).
2. **Próximo Vencimento da Compra Feita Hoje (`daysOfFloatToday`):**
   - Alinhado diretamente com `resolveFirstInstallmentMonth(referenceDate, card.closingDay)` em `src/domain/occurrenceProjection.ts`:
     - Se `d <= C`: a compra entra na fatura que fecha neste mês e vence no primeiro `dueDay` igual ou posterior a esse fechamento (no mesmo mês se `V > C`, ou no mês seguinte se `V <= C`).
     - Se `d > C`: a compra já entra na fatura do **ciclo seguinte** (`addMonthsToMonthKey(monthKey, 1)`), somando mais um ciclo inteiro de fôlego até o vencimento correspondente!
   - `daysOfFloatToday = Math.max(1, diffDaysISO(referenceDate, purchaseDueDateISO))`.
   - `daysUntilDueDate = diffDaysISO(referenceDate, nextInvoiceDueDateISO)` (próximo vencimento de fatura em aberto do cartão).
3. **Limite Comprometido e Utilização:**
   - Reaproveita a lógica real de `creditDebitEngine.ts` (compras à vista abertas + soma de todas as parcelas futuras ativas em `installments` daquele `creditCardId`):
     - `committedLimitCents` = total comprometido no cartão.
     - `availableLimitCents = Math.max(0, card.limitCents - committedLimitCents)`.
     - `utilizationPercent = card.limitCents > 0 ? Math.min(100, Math.round((committedLimitCents / card.limitCents) * 1000) / 10) : 100`.
4. **Critério Determinístico de `isBestCardToday`:**
   - Entre os cartões ativos pertencentes ao `ViewScope` atual (ou casal) com `availableLimitCents > 0`:
     - Candidatos saudáveis têm preferência (`utilizationPercent < 85`).
     - Ordena por maior `daysOfFloatToday`; em caso de empate, maior `availableLimitCents`; persistindo empate, menor `utilizationPercent`.
     - Apenas o 1º colocado recebe `isBestCardToday = true` (se nenhum cartão possuir limite disponível, todos recebem `isBestCardToday = false`).

---

## 4. Memória de Importação CSV/OFX & Categorização Aprendida

### 4.1. Normalização Determinística (`normalizeMerchantPattern`)
Antes de consultar ou gravar uma `LearnedMerchantRule`, toda descrição bruta passa por normalização pura:
1. Remoção de acentos (`NFD` + strip diacríticos) e conversão para maiúsculas (`toUpperCase()`).
2. Remoção de sufixos/tokens variáveis comuns em faturas brasileiras: datas (`DD/MM`, `YYYY-MM-DD`), códigos de parcela (`02/10`, `PARC 1/4`, `X2`), asteriscos de gateway (`MP *`, `PAG*`, `IFD*`, mantendo o nome do estabelecimento quando relevante), números longos de autorização/NSU (`\b\d{4,}\b`) e cidades/UFs soltas no final.
3. Compactação de múltiplos espaços (`trim().replace(/\s+/g, ' ')`).
   - Exemplo: `"IFD*UBER TRIP 14/12 SAO PAULO BR"` → `"UBER TRIP"`.
   - Exemplo: `"DROGASIL FL 1042 02/03"` → `"DROGASIL FL"`.

### 4.2. Ordem de Precedência na Categorização (`statementImportParser.ts` + `omniInputParser.ts`)
1. **Nível 1 — Dicionário Aprendido do Household (`learnedMerchantCategories`):**
   - Busca correspondência exata ou por prefixo mais longo (`normalizedDescription.includes(rule.normalizedPattern)`) ordenada por `hitCount` decrescente.
   - Se encontrada, aplica automaticamente `categoryId` e `defaultScope` (quando compatível com o `ProfileMode` ativo), marcando origem `'learned_rule'` para transparência no preview.
2. **Nível 2 — Heurística Padrão (`omniInputParser.ts`):**
   - Só é acionada se nenhuma `LearnedMerchantRule` casar.
3. **Ciclo de Aprendizado na Confirmação:**
   - Quando o usuário altera manualmente a categoria ou o escopo de um lançamento na triagem (`resolveTransactionTriage`) ou no preview do `StatementImportModal`, a ação atômica faz *upsert* da `LearnedMerchantRule` correspondente incrementando `hitCount += 1` e atualizando `updatedAt`.
