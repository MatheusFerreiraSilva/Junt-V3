# 02_MATH_INVARIANTS — Leis Invioláveis & Equações Puras do Domínio

> **Regra Zero:** Todos os valores monetários são inteiros representando **centavos** (`100` = `R$ 1,00`). Qualquer multiplicação ou divisão por taxa real usa `Math.round(...)` ao converter de volta para centavos inteiros. Nunca retorne `NaN`, `Infinity` ou `-0`.

---

## 1. As 10 Leis Invioláveis do Domínio

1. **Lei 1 — Fonte Única:** Toda derivada numérica exibida na UI provém de `src/domain/domainSelectors.ts`. Componentes React apenas recebem e formatam os resultados.
2. **Lei 2 — Caixa Verificável:** Dinheiro carimbado em `BillReserveVault` (reservas de contas fixas) ou `TaxReserveVault` (impostos segregados de plantões) é **subtraído** da liquidez livre (`SafeToSpend`), mesmo estando fisicamente na conta corrente.
3. **Lei 3 — Tripartição da Fatura:** Toda fatura de cartão de crédito `YYYY-MM` é decomposta exatamente em três parcelas cuja soma iguala o total da fatura do ciclo:
   - `legacyInstallmentsCents`: parcelas antigas (`installmentIndex >= 2`, i.e., `2/N .. N/N`).
   - `newInstallmentsCents`: parcelas novas iniciadas neste ciclo (`installmentIndex === 1`, i.e., `1/N`).
   - `spotExpensesCents`: compras à vista no crédito (`1/1`).
4. **Lei 4 — Orçamento Unificado com Proveniência Rastreável:** Remanejamentos entre categorias exigem origem e destino explícitos (`BudgetReinforcement`), preservando sempre a soma total do orçamento mensal (`sum_k(O_{k,efetivo}) === sum_k(O_{k,base})`).
5. **Lei 5 — Ocorrência Única de Parcelamento:** Compra parcelada existe uma única vez como `InstallmentPurchase`; todas as parcelas mensais são projeções virtuais determinísticas em `occurrenceProjection.ts`.
6. **Lei 6 — Ciclo de Vida do Plantão Médico:** Estados estritos `scheduled` → `completed_pending` → `paid_reconciled` (ou `cancelled` / `glosa_partial`). Apenas `paid_reconciled` entra no caixa real e dispara segregação automática para o `TaxReserveVault`.
7. **Lei 7 — Escudo Patrimonial (Pote 1 como Base):** O Pote 1 (`shield`) é a base obrigatória do Protocolo X. Se `MesesBlindados < 3`, aportes nos Potes 2 ou 3 disparam recomendação de proteção prioritária.
8. **Lei 8 — Integridade dos Combinados e Modo Copiloto:** Acertos entre parceiros calculam a diferença real com base em pesos acordados (`50/50`, `proportional` ou `custom_category`), sem alterar o patrimônio agregado do casal quando um acerto interno é quitado.
9. **Lei 9 — Soma Zero em Transferências Internas:** Transferências entre contas bancárias (`account_transfer`), pagamentos de fatura (`card_payment` tratado como quitação de passivo já reconhecido ou liquidação sem dupla contagem), aportes entre conta e potes (`pot_deposit` / `pot_withdraw`) e acertos internos entre parceiros (`partner_settlement`) **têm impacto líquido zero** em Receitas Totais, Despesas Totais e Patrimônio Líquido Consolidado.
10. **Lei 10 — Coerência Temporal:** Competência `YYYY-MM` rege orçamentos, tripartição de faturas, pacing e equalização mensal; Caixa rege saldos acumulados reais das contas bancárias e o `SafeToSpend` presente.

---

## 2. Fórmulas Matemáticas Exatas por Motor

### 2.1. `currency.ts` — Invariantes de Precisão Inteira
```ts
sanitizeCents(n: number): number
  -> se !Number.isFinite(n) || Number.isNaN(n) retorna 0
  -> r = Math.round(n)
  -> retorna r === 0 ? 0 : r // elimina -0
```
- Soma segura: `addCents(...values)` reduz aplicando `sanitizeCents` em cada operando.
- Percentual seguro: `applyRateCents(amountCents, rateFloat)` = `sanitizeCents(sanitizeCents(amountCents) * rateFloat)`.
- Rateio exato sem perda de centavos: ao dividir `totalCents` por peso `wA` (`0..1`), `shareA = sanitizeCents(totalCents * wA)` e `shareB = totalCents - shareA` (garante `shareA + shareB === totalCents` sempre).

---

### 2.2. `safeToSpendEngine.ts` — Liquidez Verificável
Para o mês corrente `monthKey` (`YYYY-MM`) e escopo `scope`:

1. **Caixa Inicial / Disponível Confirmado:**
   $$\text{SaldoBancarioTotal} = \sum_{a \in \text{Accounts(scope)}} a.\text{currentBalanceCents}$$
   $$\text{TaxReserveVault} = \sum_{s \in \text{PaidShifts(scope)}} s.\text{taxReservedCents} - \text{ImpostosJaPagos}$$
   $$\text{BillReserveVault} = \sum_{b \in \text{FixedBills(monthKey, status='reserved')}} b.\text{amountCents}$$
   $$\text{ReceitaDisponivel} = \text{SaldoBancarioTotal} - \text{TaxReserveVault} - \text{BillReserveVault}$$
   *(Nota de modelagem: `ReceitaDisponivel` parte dos saldos bancários atuais já líquidos de despesas já debitadas; caso calcule pelo fluxo do mês a partir de `SaldoInicialVerificavel + ReceitasConfirmadasNoMes - DespesasJaDebitado`, o resultado deve ser matematicamente equivalente! O motor expõe ambos na memória de cálculo para total transparência:)*
   - `SaldoInicialVerificavel`: saldo acumulado nas contas antes dos lançamentos de caixa do mês + saldo livre corrente.
   - `ReceitasConfirmadasNoMes`: soma de `Transaction` tipo `income` confirmadas em conta no mês `monthKey` + repasses de plantões `paid_reconciled` no mês.
   - `ReceitaDisponivel = SaldoInicialVerificavel + ReceitasConfirmadasNoMes`

2. **Compromissos Protegidos (`CompromissosProtegidos`):**
   - `ContasFixasPendentes`: soma das `FixedBill` do mês com status `pending` ou `reserved` (valores ainda devidos/comprometidos contra o saldo bruto).
   - `ReservaImpostosPlantoes`: `TaxReserveVault` acumulado ainda não recolhido ao fisco.
   - `AportesProgramados`: metas de aporte mensal configuradas nos Potes ainda não executadas no mês.
   $$\text{CompromissosProtegidos} = \text{ContasFixasPendentes} + \text{ReservaImpostosPlantoes} + \text{AportesProgramados}$$

3. **Consumo Corrente (`ConsumoCorrente`):**
   - `DespesasDebitoPix`: soma das transações pagas no mês via `debit` / `pix` / `cash`.
   - `FaturaAtual`: total das faturas abertas/fechadas do mês corrente (`spotExpensesCents + newInstallmentsCents + legacyInstallmentsCents`) ainda não quitadas.
   $$\text{ConsumoCorrente} = \text{DespesasDebitoPix} + \text{FaturaAtual}$$

4. **Liquidez Livre & Cota Diária:**
   $$\text{SafeToSpend} = \max\Big(0,\; \text{ReceitaDisponivel} - \text{CompromissosProtegidos} - \text{ConsumoCorrente}\Big)$$
   $$\text{CotaDiariaSegura} = \text{Math.round}\left(\frac{\text{SafeToSpend}}{\max(1,\; \text{DiasRestantesNoMes})}\right)$$
   - `projectedShortfallCents`: caso `ReceitaDisponivel - CompromissosProtegidos - ConsumoCorrente < 0`, o módulo desse déficit é exposto em `deficitCents` para acionar alertas sem quebrar `SafeToSpend >= 0`.
   - O retorno inclui obrigatoriamente `calculationMemory: SafeToSpendMemoryStep[]` com cada linha explicativa (`label`, `amountCents`, `operator: '+' | '-' | '='`, `hint`).

---

### 2.3. `rebalanceBudgetEngine.ts` — Orçamento com Proveniência
Para cada categoria `i` no mês `monthKey`:
- **Gasto Realizado (`G_i`):** soma de despesas da categoria `i` (débito/pix + crédito à vista + parcela do mês na categoria `i`).
- **Teto Efetivo (`O_{i,efetivo}`):**
  $$O_{i,\text{efetivo}} = O_{i,\text{base}} + \sum_{r \in \text{Reinforcements}(to=i)} r.\text{amountCents} - \sum_{r \in \text{Reinforcements}(from=i)} r.\text{amountCents}$$
- **Déficit de Categoria Estourada:**
  $$\Delta_i = \max(0,\; G_i - O_{i,\text{efetivo}})$$
- **Invariante Obrigatória (Conservação Orçamentária):**
  $$\sum_k O_{k,\text{efetivo}} \equiv \sum_k O_{k,\text{base}}$$
  *(Validação: nenhum remanejamento pode criar dinheiro do nada ou reduzir o teto de uma categoria doadora abaixo de `0`.)*
- **Algoritmo de Sugestão Automática:**
  1. Calcula a folga disponível de cada categoria `j !== i`: `slack_j = Math.max(0, O_{j,efetivo} - G_j)`.
  2. Ordena doadoras por `slack_j` decrescente.
  3. Aloca sequencialmente `transfer_j = Math.min(remainingDeficit, slack_j)` até zerar `remainingDeficit` ou exaurir as folgas disponíveis, retornando sugestões prontas de `BudgetReinforcement`.

---

### 2.4. `foodPacingEngine.ts` — Ritmo de Gastos
Para a categoria de Alimentação (ou grupo de gastos variáveis configurado) no mês `monthKey`:
- `GastoAlimentacao`: total gasto no mês até `currentDay`.
- `OrcamentoEfetivoAlimentacao`: `O_{food,efetivo}` (se `<= 0`, usa `1` apenas para evitar divisão por zero e marca `noBudgetConfigured = true`).
- `percentGasto = GastoAlimentacao / OrcamentoEfetivoAlimentacao`
- `percentTempo = currentDay / totalDaysInMonth`
- `pacingRatio = percentGasto / Math.max(0.03, percentTempo)`
- **Classificação:**
  - `pacingRatio <= 1.05` → `status: 'healthy'`, `mascot: 'sun_cheerful'`
  - `1.05 < pacingRatio <= 1.25` → `status: 'attention'`, `mascot: 'mountain_sweating'`
  - `pacingRatio > 1.25` → `status: 'critical'`, `mascot: 'coral_alert'`
- **Dia Projetado de Esgotamento:**
  $$\text{dailyBurnRate} = \frac{\text{GastoAlimentacao}}{\max(1,\; \text{currentDay})}$$
  $$\text{projectedExhaustionDay} = \text{dailyBurnRate} > 0 ? \text{Math.ceil}\left(\frac{\text{OrcamentoEfetivoAlimentacao}}{\text{dailyBurnRate}}\right) : \text{null}$$

---

### 2.5. `creditDebitEngine.ts` — Tripartite, Teto, VPL & Score
1. **Tripartição da Fatura (`monthKey`):**
   - `legacyInstallmentsCents`: $\sum$ parcelas projetadas no ciclo com `installmentNumber >= 2`.
   - `newInstallmentsCents`: $\sum$ parcelas projetadas no ciclo com `installmentNumber === 1` e `totalInstallments >= 2`.
   - `spotExpensesCents`: $\sum$ lançamentos de crédito `1/1` no ciclo.
   - `totalInvoiceCents = legacyInstallmentsCents + newInstallmentsCents + spotExpensesCents`.

2. **Teto de Parcelas (12 meses `m .. m+11`):**
   - Comprometimento mensal de parcelas (apenas parcelas com `totalInstallments >= 2`):
     $$P_m = \sum_{k \in \text{ActiveInstallments}(m)} \text{InstallmentAmount}_{k,m}$$
   - Índice de Comprometimento:
     $$IC_m = \left(\frac{P_m}{\max(1,\; \text{RendaLiquidaBase})}\right) \times 100$$
   - Teto padrão configurável: `25%` (`capPercent`, permitido entre `20%` e `30%`).

3. **Comparador À Vista vs. Parcelado via VPL (Valor Presente Líquido):**
   - Dados: `V_total` (centavos), desconto à vista `d` (ex: `0.08` para 8%), número de parcelas `n >= 2`, taxa líquida mensal livre de risco `r` (padrão CDI líquido `0.0075` = 0,75% a.m.).
   - Valor à vista:
     $$V_{\text{vista}} = \text{Math.round}(V_{\text{total}} \times (1 - d))$$
   - Valor da parcela nominal: $p = V_{\text{total}} / n$
   - Valor Presente Líquido do parcelamento:
     $$VPL_{\text{parcelado}} = \text{Math.round}\left(\sum_{t=1}^{n} \frac{p}{(1 + r)^t}\right)$$
   - Ganho real líquido:
     - Se `V_vista < VPL_parcelado`: recomendação `cash_with_discount`, ganho real = `VPL_parcelado - V_vista`.
     - Se `VPL_parcelado <= V_vista`: recomendação `installment_invest_difference`, vantagem financeira = `V_vista - VPL_parcelado`.
   - **Veredito de Impacto no Teto (Simulação nos próximos 12 meses `m .. m+11`):**
     - Para cada mês `t` afetado pela nova parcela `p_int = Math.round(V_total / n)`:
       $$IC'_t = \frac{P_t + p_{\text{int}}}{\max(1,\; \text{RendaLiquidaBase})} \times 100$$
     - Se $\max_t(IC'_t) > \text{capPercent}$ → `verdict = 'blocked'`
     - Senão se $\max_t(IC'_t) > \text{capPercent} \times 0.85$ → `verdict = 'warning'`
     - Senão → `verdict = 'approved'`

4. **Radar de Fragmentação:**
   - Filtra `InstallmentPurchase` ativas cujo `totalAmountCents < 15000` (`R$ 150,00`) e `totalInstallments >= 2`.
   - Se `fragmentedCount >= 3`, ativa `hasFragmentationAlert = true` com lista de compras e total mensal travado por micro-parcelas.

5. **Smart Spending Score (`0 a 100`):**
   - Base `100`, ponderando:
     - Distância do `IC_m` ao teto (`-40` pts se `IC_m >= capPercent`, proporcional se `> 70%` do teto).
     - Presença de alerta de fragmentação (`-15` pts se `>= 3` micro-parcelas, `-5` pts por cada extra até `-25`).
     - Concentração de vencimentos (`-10` pts se >70% das faturas vencem na mesma semana causando vale de caixa).
     - Bônus de uso consciente à vista / liquidação sem rotativo (`+5` a `+10`, limitado em `[0, 100]`).

---

### 2.6. Motores Médicos (`shiftsEngine.ts`, `taxShiftEngine.ts`, `careerCostEngine.ts`)
- **Imposto e Valor-Hora por Plantão `s`:**
  - Regimes e alíquotas padrão (`alpha_regime`):
    - `pf_carne_leao`: `0.275` (27,5% referencial ajustável)
    - `pj_simples_iii`: `0.06` (6,0% inicial Fator R >= 28%)
    - `pj_simples_v`: `0.155` (15,5% inicial)
    - `pj_lucro_presumido`: `0.1133` (11,33% a 14,53% padrão `0.1133`)
    - `custom`: usa `customTaxRate` configurado no household.
  - Cálculo:
    $$T_s = \text{Math.round}(B_s \times \alpha_{\text{regime}})$$
    $$L_s = \max(0,\; B_s - T_s - \text{DescontosGlosas}_s)$$
    $$\text{ValorHoraLiquido}_s = \text{Math.round}\left(\frac{L_s}{\max(1,\; \text{DuracaoHoras}_s)}\right)$$
- **Hospital Scoreboard (por `hospitalName`):**
  - `averagePayoutDays` (`D+X`): média de `(paidAt - shiftDate)` em dias para plantões `paid_reconciled`.
  - `delayRatePercent`: `%` de plantões cuja data de pagamento ultrapassou o prazo contratual (`expectedPayoutDays`, padrão 30 dias) ou está `completed_pending` vencido.
  - `glosaRatePercent`: `sum(glosaCents) / sum(grossAmountCents) * 100`.
- **Break-Even da Carreira Médica (`careerCostEngine.ts`):**
  - `CustosFixosCarreiraMensal`: soma normalizada mensal de CRM, seguro responsabilidade civil, contabilidade PJ, associação/Sindicato, aluguel de consultório, educação continuada.
  - `MediaLiquidaPorPlantao`: média de `L_s` dos últimos plantões ou valor-referência configurado.
  - $$\text{PlantoesMinimosMes} = \text{Math.ceil}\left(\frac{\text{CustosFixosCarreiraMensal}}{\max(1,\; \text{MediaLiquidaPorPlantao})}\right)$$

---

### 2.7. `shieldEngine.ts` — Protocolo X (3 Potes)
- `MetaEscudo = BaseMensalSobrevivencia * MesesAlvo` (`MesesAlvo` padrão `6`, configurável `6..12`).
- `MesesBlindados = SaldoPote1 / Math.max(1, BaseMensalSobrevivencia)` (arredondado em 1 casa decimal na exibição, ex: `4.2` meses).
- `shieldCoveragePercent = Math.min(100, Math.round((SaldoPote1 / Math.max(1, MetaEscudo)) * 100))`.
- **Fases do Protocolo X:**
  - `phase = 1` (`Blindagem`): enquanto `SaldoPote1 < MetaEscudo`.
  - `phase = 2` (`Aceleração Equilibrada`): `SaldoPote1 >= MetaEscudo` e `SaldoPote2 < MetaPote2` (ou objetivos ativos).
  - `phase = 3` (`Independência & Multiplicação`): Escudo completo + metas de curto/médio prazo protegidas, foco no Pote 3.
- **Gatilho de Proteção:** `shouldPrioritizeShield = MesesBlindados < 3`. Quando ativo, tentativas de aporte no Pote 2 ou Pote 3 exibem banner preventivo recomendando reforçar o Pote 1.

---

### 2.8. `partnerEqualizationEngine.ts` — Acerto do Casal
Para despesas com `ownership === 'shared'` no mês `monthKey`:
- `P_A`: soma paga pelo Parceiro A (considerando `purchaseSplits` quando existir rateio misto).
- `P_B`: soma paga pelo Parceiro B.
- `D_comp = P_A + P_B`.
- Peso `w_A` conforme `CoupleAgreement`:
  - `50_50`: `w_A = 0.5`
  - `proportional`: `w_A = Renda_A / Math.max(1, Renda_A + Renda_B)`
  - `custom_category`: média ponderada ou peso específico por categoria (`categoryWeights[category] ?? defaultWeightA`).
- Cálculo exato (sem perda de centavos):
  $$\text{CotaDevida}_A = \text{Math.round}(D_{\text{comp}} \times w_A)$$
  $$\text{CotaDevida}_B = D_{\text{comp}} - \text{CotaDevida}_A$$
  $$\text{SaldoAcerto}_A = P_A - \text{CotaDevida}_A$$
- **Interpretação:**
  - Se `SaldoAcerto_A > 0`: **Parceiro B deve transferir `SaldoAcerto_A` para Parceiro A**.
  - Se `SaldoAcerto_A < 0`: **Parceiro A deve transferir `Math.abs(SaldoAcerto_A)` para Parceiro B**.
  - Se `SaldoAcerto_A === 0`: **Casal quitado (`0`)**.
- Quando `coupleMode === 'individual_solo'`, o motor retorna `enabled: false` e `settlementAmountCents: 0`.

---

### 2.9. `calendarEngine.ts` & `cashflowForecastEngine.ts`
- **`calendarEngine.ts`:**
  - Para cada dia `1 .. daysInMonth` de `monthKey`:
    - `openingBalanceCents`: saldo final do dia anterior (para dia 1, saldo verificável de abertura do mês).
    - `inflowsCents`: receitas confirmadas/previstas no dia + plantões com previsão de repasse no dia.
    - `outflowsCents`: contas fixas vencendo no dia + vencimento de faturas de cartão no dia + gastos variáveis do dia.
    - `projectedBalanceCents = openingBalanceCents + inflowsCents - outflowsCents`.
    - `isCashValley = projectedBalanceCents < 0`.
- **`cashflowForecastEngine.ts`:**
  - Projeta horizontes `3`, `6`, `12` e `24` meses a partir do mês atual:
    - Entradas: renda base recorrente + média/agenda de plantões líquidos (`completed_pending` + `scheduled`).
    - Saídas: contas fixas recorrentes + **parcelas reais contratadas** (`occurrenceProjection`) + média móvel de gastos variáveis.
    - Retorna `monthlyPoints[]` com `projectedCashEndCents`, `committedInstallmentsCents`, `netMonthlyDeltaCents` e `valleyMonthsCount`.

---

## 3. Mapa de Implementação Real (`src/domain/`)

| Lei Inviolável | Arquivo(s) em `src/domain/` | Funções Exatas Implementadas |
| :--- | :--- | :--- |
| **Lei #1 — Fonte Única** | `src/domain/domainSelectors.ts` | `resolveEffectiveScopeAndVisibility`, `selectCockpitData`, `selectFlowHubData`, `selectCreditScreenData`, `selectMedicalCareerData`, `selectWealthProtocolXData`, `selectCoupleHubData`, `selectNotifications`, `selectFullAppSnapshot` |
| **Lei #2 — Caixa Verificável** | `src/domain/safeToSpendEngine.ts` | `calculateSafeToSpend` (deduz `billReserveVaultCents`, `taxReserveVaultCents` e `programmedCommitmentsCents` do `availableIncomeCents` e gera `calculationMemory`) |
| **Lei #3 — Tripartição da Fatura** | `src/domain/creditDebitEngine.ts` | `buildInvoiceTripartiteSummary` (`oldInstallmentsCents` + `newInstallmentsCents` + `spotCreditCents === totalInvoiceCents`), `calculateInstallmentCapHorizon`, `simulatePurchaseDecision`, `evaluateCreditHealthScore`, `calculateInstallmentAnticipation` |
| **Lei #4 — Orçamento com Proveniência** | `src/domain/rebalanceBudgetEngine.ts`, `src/domain/foodPacingEngine.ts` | `calculateCategorySpentCents`, `computeCategoryBudgetsStatus`, `validateBudgetRebalance`, `suggestBudgetRebalance`, `calculateFoodPacing` |
| **Lei #5 — Ocorrência Única de Parcelamento** | `src/domain/occurrenceProjection.ts`, `src/domain/unifiedLedger.ts` | `resolveFirstInstallmentMonth`, `projectInstallmentForMonth`, `projectAllInstallmentsForMonth`, `buildUnifiedLedger` (ignora `tx.installmentPurchaseId` legado) |
| **Lei #6 — Ciclo de Vida do Plantão Médico** | `src/domain/shiftsEngine.ts`, `src/domain/taxShiftEngine.ts`, `src/domain/careerCostEngine.ts` | `summarizeMedicalShiftsForMonth`, `buildHospitalScoreboard`, `resolveEffectiveTaxRate`, `calculateShiftNetBreakdown`, `calculateMedicalCareerBreakEven` |
| **Lei #7 — Escudo Patrimonial (Protocolo X)** | `src/domain/shieldEngine.ts` | `evaluateProtocolXStatus`, `calculateWindfallAllocation` |
| **Lei #8 — Combinados & Modo Copiloto** | `src/domain/partnerEqualizationEngine.ts` | `calculatePartnerEqualization`, `buildCopilotWhatsAppSummary` |
| **Lei #9 — Soma Zero em Transferências Internas** | `src/domain/unifiedLedger.ts`, `src/domain/safeToSpendEngine.ts` | `buildUnifiedLedger` (`flowDirection: 'neutral_transfer'`), `calculateSafeToSpend` (exclui `internal_transfer`, `invoice_payment`, `vault_reserve`, `pot_movement` do consumo) |
| **Lei #10 — Coerência Temporal** | `src/domain/calendarEngine.ts`, `src/domain/cashflowForecastEngine.ts` | `buildMonthlyCalendarCashflow` (fluxo diário com detecção de `isCashValley`), `buildMacroCashflowForecast` (3/6/12/24 meses) |

---

## 4. Expansão V2 — Leis Invioláveis #11 a #16

As leis da V2 somam-se às **Leis #1 a #10** de forma estritamente aditiva para evolução contínua até as **20 Leis Invioláveis** em `src/domain/runtimeInvariantAudit.ts`:

11. **Lei #11 — Idempotência Estrita de Recorrência (`BETA × CADÊNCIA`):**
    - Uma `RecurringRule` ativa gera no máximo uma materialização efetiva por chave de competência `(ruleId, monthKey)` (ou por índice de sub-período no caso `biweekly`/`weekly`).
    - Confirmações repetidas na UI ou reprocessamentos de estado nunca duplicam uma transação ou plantão já marcado com `recurringRuleId` naquela competência (`07_CADENCE_AND_BILLING_SPEC.md`).

12. **Lei #12 — Precisão de Ciclo de Cartão (`BETA × CADÊNCIA`):**
    - `daysUntilClosing`, `daysUntilDueDate`, `daysOfFloatToday` e a seleção de `isBestCardToday` são derivados deterministicamente do `closingDay` e `dueDay` reais de cada `CreditCard` frente à `referenceDate`, alinhados exatamente à regra de virada de fatura de `resolveFirstInstallmentMonth` (`occurrenceProjection.ts`).

13. **Lei #13 — Conservação de Rendimento Real (`GAMA × LASTRO`):**
    - Todo cálculo de juros compostos opera exclusivamente em **centavos inteiros (`Cents`)** e **basis points inteiros (`bps`, `100 bps = 1,00%`)**, distinguindo explicitamente capital principal (`principalCents`), rendimento nominal líquido de IR (`nominalYieldCents`) e poder de compra real deflacionado pelo `IPCA` (`realPurchasingPowerCents`).
    - Invariante contínua: `nominalBalanceCents === principalCents + nominalYieldCents` e, para inflação `> 0` e horizonte `>= 1`, `realPurchasingPowerCents <= nominalBalanceCents` (`08_LASTRO_AND_ORACLE_MATH.md`).

14. **Lei #14 — Barreira de Liquidez do Escudo (`GAMA × LASTRO`):**
    - Apenas reservas com liquidez `'D0_IMMEDIATE'` ou `'D1_SHORT'` são elegíveis para compor os `shieldedMonths` do **Bloco 1 (Escudo Patrimonial)**.
    - Ativos marcados como `'D30_MEDIUM'` ou `'LOCKED_LONG'` permanecem contabilizados no `totalWealthCents` consolidado, porém jamais inflam a cobertura de emergência imediata.

15. **Lei #15 — Consistência Tributária Híbrida PF/PJ (`DELTA × ORÁCULO`):**
    - A retenção automática do `TaxReserveVault` e as projeções de receita líquida médica respeitam o `MedicalTaxProfile` aplicável a cada vínculo/hospital (`pf_carne_leao` progressivo com livro-caixa/INSS, `pj_simples_iii` com Fator R `>= 28%`, `pj_simples_v`, `pj_lucro_presumido` ou `custom`), preservando o monitoramento contínuo do acumulado 12 meses (`RBT12` vs. teto de `R$ 4.800.000,00`) e a dedução integral no `SafeToSpend`.

16. **Lei #16 — Isolamento Estrito de Sandbox "E Se?" (`DELTA × ORÁCULO`):**
    - O Laboratório `"E Se?"` (`whatIfSandboxEngine.ts`) executa `selectFullAppSnapshot` sobre uma cópia isolada em memória de `DomainSnapshotInput`.
    - É terminantemente proibido que cenários hipotéticos mutem o estado reativo principal, o `localStorage` (`junto_os_snapshot_v1`) ou o Firestore sem confirmação explícita de uma ação real do usuário.

---

## 5. Expansão V2.2 — Leis Invioláveis #17 a #20 (`ROLLOVER`, `DECISÃO` & `FECHAMENTO`)

17. **Lei #17 — Conservação de Reconciliação Bancária Auditada (`ROLLOVER`):**
    - Nenhuma conta bancária altera seu saldo por calibração manual sem registrar um `ReconciliationAdjustment` rastreável (`deltaCents = realReportedBalanceCents - previousComputedBalanceCents`, motivo explícito e competência `monthKey`).
    - Invariante contínua: `Saldo Inicial + Soma Líquida de Eventos + Soma(ReconciliationAdjustments) === Saldo Atual`, preservando o **Índice de Precisão Contábil (%)** sem contaminar categorias de consumo (`09_ROLLOVER_AND_CLOSING_SPEC.md`).

18. **Lei #18 — Elasticidade Orçamentária `60/30/10` & Teto de Carregamento (`ROLLOVER`):**
    - O orçamento elástico distingue **Teto de Essenciais (`60%`)**, **Faixa de Manobra Variável (`30%`)** e **Chão Mínimo de Investimentos (`10%`)**: folga estrutural abaixo de `60%` alimenta `wealth_acceleration` ou `balanced_50_50`, enquanto estouro em essenciais aciona `defensive_compression` sobre variáveis antes de tocar o chão de `10%` (salvo override explícito).
    - Políticas `'carry_over'` positivas entre ciclos respeitam o teto máximo configurável `maxRolloverCarryoverPercent` (padrão `100%`, equivalente a no máximo 1 mês extra acumulado).

19. **Lei #19 — Conservação de Custeio Carimbado na Mesada (`DECISÃO`):**
    - Toda compra parcelada vinculada a uma fonte específica (`partner_a_allowance`, `partner_b_allowance`, `couple_allowance_pool` ou `dreams_pot`) cria um `AllowanceCommitment` que abate exatamente `monthlyInstallmentCents` da cota disponível correspondente ao longo de `[startMonthKey .. endMonthKey]`, sem duplicar lançamentos no razão consolidado nem alterar a Lei #3 (`10_DECISION_AND_CHARTS_SPEC.md`).

20. **Lei #20 — Idempotência do Ritual de Fechamento (`FECHAMENTO`):**
    - Executar ou reabrir o **Ritual do Café em 7 Atos** para um `targetMonthKey` já selado em `monthlyClosings` ativa obrigatoriamente o **Modo de Recalibração**: ajusta parâmetros no `MonthlyClosingRecord` existente sem jamais duplicar aportes nos Potes, movimentos de carryover, lançamentos de equalização ou regras recorrentes.

---

## 6. Expansão Onda C (Etapa V2-25) — Leis Invioláveis #21 a #26 (`FIRE` & `CARTEIRA`)

21. **Lei #21 — Soma Exata de Pesos da Carteira (`10.000 bps`):**
    - A soma de `targetWeightBps` de todos os `FireAssetPillar` ativos deve ser **exatamente `10.000 bps` (`100,00%`)**, com pesos individuais inteiros finitos e não negativos (`13_FIRE_INDEPENDENCE_PROTOCOL.md`, `14_FIRE_PORTFOLIO_EXECUTION_PROTOCOL.md`).
    - Preset oficial: `WRLD11` (`4500`) + `IMAB11` (`2500`) + `B5P211` (`1500`) + `DIVO11` (`1500`) = `10000 bps`.

22. **Lei #22 — Centavos Inteiros & Não-Negatividade Estrita no Módulo FIRE:**
    - Todos os saldos (`currentBalanceCents`), custos médios (`costBasisCents`), taxas (`adminFeeBps`, `swrBps`, `realReturnBps`, `inflationBps`, `rebalanceBandBps`), aportes, retiradas e fotos anuais devem ser inteiros finitos `>= 0` (proibido `-0`, `NaN`, `Infinity` ou fração).

23. **Lei #23 — Isolamento FIRE × Caixa Mensal (`SafeToSpend`):**
    - O módulo `Liberdade & Carteira` vive em contexto e persistência isolados (`FirePortfolioContext` / `junto_fire_portfolio_v1`). Nenhum pilar (`fire_pillar_*`) ou registro sintético (`__fire_whatif_*`) pode vazar para `accounts`, `transactions` ou `pots` do snapshot operacional mensal.

24. **Lei #24 — Conservação de Aportes & Retiradas FIRE:**
    - Em todo `FireContributionRecord`, `sum(lines.amountCents) === totalAmountCents`.
    - Em todo `FireWithdrawalRecord`, cada linha satisfaz `grossAmountCents - estimatedTaxCents === netAmountCents`, e a soma das linhas fecha exatamente com `totalGrossCents`, `totalEstimatedTaxCents` e `totalNetCents`.

25. **Lei #25 — Validade de Regime Tributário & Revisão Fiscal:**
    - Todo pilar referencia um `FireTaxRegime` válido (`collectionMode` em `['darf_6015', 'withheld_irrf', 'exempt']`, `gainTaxBps` inteiro em `0..10000`, `irpfGroupCode`/`irpfItemCode` preenchidos e `taxNotesLastReviewedYear >= 2026`).

26. **Lei #26 — Isolamento Estrito do Sandbox `__fire_whatif_`:**
    - Nenhum registro persistido real (`pillars`, `contributions`, `withdrawals`, `annualSnapshots` ou `taxRegime.id`) pode iniciar com o prefixo reservado `__fire_whatif_`.

---

## 7. Expansão V3 (Protocolo 17 · Etapas V3-04 & V3-05) — *Dinheiro da Família* & `splitPayments`

- **Modo Oficial `Dinheiro da Família` (`splitRuleMode: 'family_pool'`):**
  - `interPartnerDebtCents === 0`, `settlementAmountCents === 0`, `debtorRole === 'settled'` e `dueQuotaPartnerA/BCents === paidByPartnerA/BCents` (**Lei #8** sem geração de dívida nem lançamento de acerto entre parceiros).
  - No escopo `'couple'`, `safeToSpendEngine.ts`, `calendarEngine.ts` e `cashflowForecastEngine.ts` somam integralmente todas as contas operacionais não-cofre da casa (`computeFamilyCashPoolSummary`), independentemente de `ownerUid`.
  - O **Modo antigo** (`'50_50'`, `'proportional'`, `'custom_category'`) só permanece ativo mediante opt-in explícito (`legacySplitOptIn: true`), preservando a fórmula clássica de diferença mensal.
- **Conservação Exata de `splitPayments` (*Divisão entre bancos*):**
  - Toda transação com `splitPayments` valida `sum(leg.amountCents) === tx.amountCents` em inteiros estritos `> 0` (**Lei #1** + `normalizeAndValidateSplitPayments`).
  - Cada perna ajusta exclusivamente o saldo da sua conta bancária (`resolveTransactionBankDeltas`), enquanto o ledger (`buildUnifiedLedger`), orçamentos, calendário e projeções contabilizam o valor total `tx.amountCents` **uma única vez** (sem dupla contagem).

---

## 8. Expansão V3 (Protocolo 18 · Etapa V3-06) — Regra V3-04: *Liberdade = Carteira FIRE*

- **Fonte Canônica Única (`freedomFireBridge.ts`):**
  - `canonicalPot3Cents = sum(pillar.currentBalanceCents)` sobre pilares ativos da Carteira FIRE.
  - `principalInvestedCents = sum(pillar.costBasisCents)` (`Quanto vocês colocaram` / `Quanto você colocou`).
  - `marketDeltaCents = canonicalPot3Cents - principalInvestedCents` (inteiro finito em centavos, pode ser negativo, sem `-0`).
  - `marketDeltaPctBps = principalInvestedCents > 0 ? Math.round((marketDeltaCents * 10000) / principalInvestedCents) : null`.
- **Patrimônio Oficial Sem Dupla Contagem:**
  - `totalNetWorthCents = pot1ShieldCents + pot2DreamsCents + canonicalPot3Cents` (**nunca** soma `pot3LegacyBackupCents`!).
  - `inTransitToFireCents = sum(item.amountCents)` apenas para itens com `status === 'pending'` na fila `Aporte a distribuir`.
  - `totalNetWorthWithInTransitCents = totalNetWorthCents + inTransitToFireCents`.
  - `legacyComparisonNetWorthCents = pot1ShieldCents + pot2DreamsCents + pot3LegacyBackupCents` (apenas comparativo histórico).
- **Migração Assistida & Idempotência:**
  - `gapCents = fireValueAtCheckCents - pot3LegacyBackupCents` no `Pot3FireMigrationRecord` (enquanto `familyFinancialSnapshot.potsAndFireBridge.pot3VsFireGapCents` mantém o sinal histórico `pot3LegacyCents - firePortfolioTotalCents` por compatibilidade com a Suíte #49).
  - Rateio sugerido de migração reutiliza `allocateByHamilton` (`BigInt`, Maiores Restos exato).
  - `status === 'migrated'` bloqueia reabertura automática da conferência.
- **Fila `Aporte a distribuir` & Prevenção de Débito Duplo:**
  - Chave única `idempotencyKey` impede duplicação ao enfileirar; marcar como `'allocated'` ou `'cancelled'` remove imediatamente de `inTransitToFireCents`.
  - `shouldCreateBankDebitForFireContribution` retorna `false` para `'windfall_split'`, `'monthly_closing'` e `'migration_adjustment'`.
  - Variações de mercado dos ETFs, `PendingFireContribution` e `pot_movement` **nunca** alteram `SafeToSpend`, receitas ou despesas do mês (integrado à **Lei #23** via `auditFreedomFireBridgeRule`).

---

## 9. Expansão V3 (Protocolo 19 · Etapas V3-08 & V3-09) — Regra V3-05: *Gasto Real, Gasto Programado & Guardado para Fatura*

- **Pilar 1 — `Gasto real`, `Fora da rotina` e `Média de 6 meses` (`spendingTruthEngine.ts`):**
  - Janela fechada estrita: `buildClosedSixMonthWindow(referenceMonthKey)` usa exatamente os 6 meses fechados imediatamente anteriores ao mês de referência — o mês corrente em aberto **nunca** entra na média para evitar queda artificial.
  - Histórico curto honesto: `monthsUsed` varia de `0` a `6` conforme os meses fechados com despesa válida na janela, evitando diluir 1–2 meses por 6 e sinalizando explicitamente o histórico parcial (`Sem histórico completo ainda`).
  - Somente despesas elegíveis (`tx.type === 'expense'` e `amountCents > 0`) entram na apuração; receitas, transferências internas, movimentos de pote, reservas de cofre e pagamentos de fatura são excluídos, e lançamentos com `splitPayments` contam **1 única vez**.
  - Separação entre orçamento e rotina: marcar `isOutlier: true` (*Fora da rotina*) nunca remove o valor de `currentMonthRealCents` (*Gasto real* do mês), removendo-o apenas da `Média de 6 meses` (`routineAverageCents`).
- **Pilar 2 — `Gasto programado` (Reaproveitamento de `recurringRules` e `fixedBills`):**
  - Chave idempotente única `${ruleId}:${monthKey}` em `plannedExpenseConfirmations`, com valores inteiros `>= 0` sem `-0` e data local `AAAA-MM-DD`.
  - Regra de valor efetivo no mês: `status === 'skipped'` (*Pulou este mês*) → `0` centavos; `status === 'confirmed'` → `confirmedAmountCents`; `status === 'estimated'` → `estimatedAmountCents`.
  - `deltaFromEstimatedCents = confirmedAmountCents - estimatedAmountCents` quando confirmado (`0` nos demais estados).
- **Pilar 3 — `Guardado para fatura` (Cobertura Sem Dupla Contagem):**
  - Conservação exata por cartão e no consolidado: `effectiveReservedCents + remainingToCoverCents === totalInvoiceCents` e `configuredReserveCents = effectiveReservedCents + excessReservedCents` (`configured + remaining - excess === totalInvoice`).
  - Bloqueio explícito contra dupla contagem com o `Livre Hoje`: como `calculateSafeToSpend` já subtrai a fatura aberta integral uma única vez em `currentConsumptionCents`, `safeToSpendExtraDeductionCents === 0` (`isDoubleCountingBlocked: true`) **sempre**.
  - Integridade contínua validada por `auditSpendingTruthRule` (`runtimeInvariantAudit.ts`) e pelas Suítes `#54` e `#55`.

---

## 10. Expansão V3 (Protocolo 20 · Etapa V3-10) — Regra V3-06: *Próximos dias, Calendário Local & Sino de Avisos*

- **Calendário Civil Local Puro (`upcomingAndAlertsEngine.ts`):**
  - Toda aritmética de datas (`isLeapYearLocal`, `getDaysInMonthLocal`, `localDateToEpochDay`, `epochDayToLocalDate`, `addLocalDays`, `diffLocalDays`, `buildClampedLocalDate`) opera em inteiros puros `(ano, mês, dia)` locais, com **zero** uso de `toISOString().slice(0, 10)` e sem desvios de fuso horário ou horário de verão (DST).
  - Datas acima do fim do mês (ex.: dia `31` em fevereiro) são limitadas deterministicamente via `buildClampedLocalDate` (`28/02` ou `29/02` em ano bissexto).
- **Fonte Única & Deduplicação Estrita (Cockpit · Sino · Calendário):**
  - `Cockpit → Próximos dias` (`UpcomingDaysCard`), `Sino de Avisos` (`NotificationDrawer` + badge em `AppShell`) e `Fluxo → Calendário` (`CashflowCalendarForecast`) derivam do mesmo relatório `buildUpcomingAndAlertsReport` (que reaproveita `buildPlannedExpenseMonthSummary` e `buildInvoiceTripartiteSummary` sem recalcular faturas ou recorrências).
  - O badge numérico do sino em `AppShell.tsx` usa exatamente `mergeBellEntries(upcomingReport, snapshot.notifications).unreadCount`, mantendo paridade 1:1 com os avisos não lidos e não adiados dentro de `NotificationDrawer.tsx`.
- **Segurança dos Plantões Médicos (Zero Impacto no Caixa Livre):**
  - Lembretes de plantões (`scheduled` / `completed_pending`) aparecem exclusivamente quando `profileMode === 'medical_shift'` e `showShiftReminders === true`, marcados com `Informativo` e `Não entra no Livre Hoje`.
  - Invariante inviolável: `safeToSpendImpactFromShiftsCents === 0` em todos os cenários e janelas (**Lei #6** + Suíte `#56`).
  - Auditoria programática ativa em `runtimeInvariantAudit.ts` via **`auditUpcomingAndAlertsRule`** (chaves `alertKey` / `eventKey` únicas, `confirmed`/`skipped` não emitem alerta pendente, `snoozed` futuro / `dismissed` excluídos de `unreadAlertsCount`, datas `AAAA-MM-DD`, zero `NaN`/`-0` e `safeToSpendImpactFromShiftsCents === 0`).

---

## 11. Expansão V3 (Etapa V3-11) — Regra V3-07: *Engine "Mesada" Opcional & Conservação*

- **Padrão Estritamente Inerte (`mode: 'off'`):**
  - Quando `allowanceConfig.mode === 'off'` (padrão obrigatório), `effectivePoolCents === 0`, `reservedUnspentAllowanceCents === 0`, `netSafeToSpendDeductionCents === 0` e `allowanceReadiness` preserva compatibilidade retroativa (`inactive_until_v3_11`).
- **Base de Sobra Real (`computeAvailableSurplusForAllowance`):**
  - Reutiliza `calculateSafeToSpend` (`safeToSpendEngine.ts`), subtrai `pendingFireContributionsCents` pendentes e mantém plantões `scheduled` / `completed_pending` **100% fora da base** (**Lei #6**).
  - **Shortfall guard:** `effectivePoolCents = min(desiredPoolCents, availableSurplusCents)` (`hasShortfall` e `shortfallCents` explícitos).
- **Conservação Exata por Maiores Restos (`allocateAllowancePool`):**
  - `equal`: divisão inteira via `splitInstallmentCents` (`10001c` em 2 → `[5001, 5000]`).
  - `proportional_income`: proporcional a `monthlyIncomeCents`, com fallback transparente para `equal` quando ambas as rendas são `0`.
  - `custom_fixed`: respeita valores exatos quando soma `<= effectivePoolCents`; escala proporcionalmente via `allocateByWeights` quando soma `> effectivePoolCents`.
  - Identidade invariante: `sum(partner.allocatedCents) === effectivePoolCents` em todos os modos.
- **3 Políticas de Carregamento (`reset` | `accumulate_capped` | `return_to_surplus`):**
  - Em estouro (`overageCents > 0`), `remainingCents = 0` e `projectedCarryoverOutCents = 0` (zero dívida negativa carregada).
  - Em `accumulate_capped`, excedente acima de `rolloverCapPerPartnerCents` retorna para `returnedToSurplusCents`.
- **Ponte Anti-Dupla Contagem (`Guardado para fatura`) & Tipos Excluídos:**
  - Somente `tx.type === 'expense'` com `amountCents > 0` entra em `spentCents` (`income`, `internal_transfer`, `pot_movement`, `invoice_payment` e `vault_reserve` são estritamente excluídos).
  - `netSafeToSpendDeductionCents <= reservedUnspentAllowanceCents` e `<= availableSurplusCents`, com `isDoubleCountingBlocked: true` e modos `credit_1x_only` / `full_open_invoice` para rastrear sobreposição com `invoiceReserve.effectiveReservedCents`.
  - Auditoria programática ativa em `runtimeInvariantAudit.ts` via **`auditAllowanceRule`** e validada pela **Suíte `#57`** (`allowanceEngine.selftest.ts`).

---

## 12. Expansão V3 (Protocolo 22 · Etapa V3-13) — Regra V3-08: *Pagadores, Atrasos e Honestidade de Caixa*

- **Conservação Exata por Plantão & Pagamentos Parciais (`payerReliabilityEngine.ts`):**
  - Para todo plantão não cancelado: `receivedCents + remainingCents === netExpectedCents`, onde `receivedCents` é limitado ao líquido previsto e `remainingCents >= 0` (tentativas de recebimento acima do líquido previsto ativam `hasOverpaymentAttempt: true` e são bloqueadas tanto nas ações do `FinanceContext` quanto na auditoria).
  - Plantões `cancelled` sempre têm `remainingCents === 0` e ficam fora das estatísticas de atraso.
- **Lei de Honestidade de Caixa (Isolamento do `Livre Hoje`):**
  - Plantões em `pending_future` (`scheduled` / `completed_pending`), `overdue`, `partial` e `disputed` **nunca** entram no `Livre Hoje` (`safeToSpendImpactCents === 0` e `isGuaranteedCash === false` na previsão ajustada por risco).
- **Anti-Viés Estatístico & Taxas em `bps`:**
  - Normalização determinística via `normalizePayerKey` (remove acentos, caixa e espaços excedentes) para agrupar variações de nome do mesmo pagador.
  - Pagamentos adiantados são truncados em atraso `0` (`Math.max(0, delayDays)`) para não mascarar atrasos recorrentes.
  - Quando `settledOrDueCount > 0`, vale exatamente `onTimeRateBps + lateRateBps === 10000` (inteiros em `0..10000`).
  - **Regra anti-viés (`< 3` eventos):** pagadores com `settledOrDueCount < DEFAULT_MIN_HISTORY_COUNT (3)` ficam estritamente em `tier: 'insufficient_history'`, `confidenceBand: 'insufficient'`, `reliabilityScore: null` e `expectedLagDaysForForecast: 0`.
- **Previsão Ajustada & Calendário Civil Local:**
  - Todas as datas operam em `AAAA-MM-DD` local via `upcomingAndAlertsEngine.ts` (`addLocalDays`, `diffLocalDays`, `parseLocalDateParts`), com zero desvio UTC.
  - Plantões `overdue` sem `promisedPaymentDateLocal >= todayLocal` e todos os plantões `disputed` caem automaticamente no balde `uncertain` (`Sem previsão segura / contestado`).
  - Conservação exata da previsão: `sum(bucket.amountCents) === totalOpenReceivablesCents`.
- **Dossiê de Cobrança & Auditoria:**
  - `buildCollectionDossierAndMessage` gera texto calmo e firme em pt-BR para copiar e colar manualmente (zero IA, zero envio automático, zero termos técnicos internos banidos pelo Protocolo Refino).
  - Auditoria programática ativa em `runtimeInvariantAudit.ts` via **`auditPayerReliabilityRule`** e validada pela **Suíte `#59`** (`payerReliabilityEngine.selftest.ts`).
  - *Nota técnica:* o comentário JSDoc de `auditSpendingTruthRule` em `runtimeInvariantAudit.ts` ainda menciona `Regra V3-08` por legado anterior à numeração oficial da V3-13; ele foi preservado intacto (`0` risco de regressão) e a fonte de verdade oficial é esta seção (**Regra V3-05** = Gasto Real/Programado/Fatura; **Regra V3-08** = Pagadores e Atrasos).

---

## 13. Expansão V3 (Etapa V3-15) — Regra V3-09: *Modo Médico, Acessibilidade Avançada, PWA Offline & Fila sob Demanda*

- **Isolamento Estrito do Modo Médico (`buildMedicalReadinessSummary`):**
  - Fora de `profileMode === 'medical_shift'`, `enabled === false` e nenhum valor ou termo médico é exposto.
  - Em `medical_shift`, `safeToSpendImpactCents === 0` em todos os cenários (valores a receber permanecem fora do `Livre Hoje`).
  - `taxReserveRatioBps` é inteiro finito em `[0..10000]` sem `-0`/`NaN`.
- **Acessibilidade & Precedência do Sistema (`resolveEffectiveMotionMode`):**
  - `osPrefersReducedMotion === true` força `'reduce'` independentemente do override salvo em `junto_a11y_prefs_v1`.
  - Alto contraste (`data-a11y-contrast="high"` + `@media (prefers-contrast: more)`), escala de texto (`normal | comfortable | large`) e contorno de foco reforçado (`data-a11y-focus="strong"`).
- **Conservação da Fila Offline & Bypass do Service Worker (`public/sw.js` `junto-v1.0.2`):**
  - `compactOfflineQueueEntries` deduplica por `householdId` mantendo o timestamp mais recente, descarta entradas inválidas e respeita `MAX_OFFLINE_QUEUE_ITEMS = 50` satisfazendo `keptCount + compactedCount + droppedCount === inputCount`.
  - `shouldBypassSwRequestPolicy` bloqueia cache para `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `firebaseio.com`, `generativelanguage.googleapis.com`, qualquer cross-origin, headers `Authorization` e métodos não-`GET`.
  - Auditoria programática ativa em `runtimeInvariantAudit.ts` via **`auditMedicalA11yPwaRule`** e validada pela **Suíte `#61`** (`medicalA11yPwa.selftest.ts`).
