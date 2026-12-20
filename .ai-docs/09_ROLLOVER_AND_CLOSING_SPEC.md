# 09_ROLLOVER_AND_CLOSING_SPEC — Protocolos ROLLOVER & FECHAMENTO

> **Escopo:** Especificação técnica e filosófica dos Protocolos **ROLLOVER** e **FECHAMENTO** (`Etapas V2-08, V2-10, V2-12, V2-17/V2-18 ✅ [atalhos discretos e painéis base], V2-19, V2-24`).  
> **Leis Invioláveis Associadas:** **Lei #17 (Reconciliação Bancária Auditada)**, **Lei #18 (Elasticidade `60/30/10` & Teto de Carregamento)** e **Lei #20 (Idempotência do Ritual de Fechamento)**.  
> **Ancoragem no Código:** `src/types/finance.ts`, `src/services/storagePersistence.ts`, `src/data/seedHouseholdData.ts`, `src/domain/rolloverAndReconciliationEngine.ts`, `src/domain/monthlyClosingEngine.ts`, `src/domain/coffeeRitualHelpers.ts` e `src/components/couple/closing/` (**Etapa V2-24 concluída em `2026-12-20`**).

---

## 1. Filosofias Inegociáveis de Engenharia V2.2

Todas as extensões dos Protocolos **ROLLOVER**, **DECISÃO**, **FECHAMENTO** e **GRÁFICOS** obedecem a quatro verdades estruturais:

1. **Complexidade Progressiva (Simples na Superfície, Profundo Sob Demanda):** No uso diário, o usuário enxerga apenas as **4 Super-Abas** e os **3 números essenciais** do Cockpit. Os motores avançados automatizam elasticidade, compromissos e fechamentos nos bastidores e só abrem profundidade analítica quando solicitados.
2. **Uma Única Base de Dados (Zero Duplicação):** Nenhum protocolo cria bancos paralelos desconectados. Todos operam sobre `Transaction`, `InstallmentPurchase`, `MedicalShift`, `WealthPot`, `RecurringRule` e `AllowanceCommitment`.
3. **Aritmética Inteira em Centavos (`Cents`) e Basis Points (`BasisPoints`):** Nenhuma operação monetária ou de taxa trafega em float não-arredondado. Rateios e resíduos usam arredondamento exato e conservação de soma.
4. **Retrocompatibilidade Total:** Todos os contratos de leitura/escrita da V1 e V2.1 continuam íntegros durante a evolução até a certificação final.

---

## 2. Protocolo ROLLOVER — Elasticidade Orçamentária `60/30/10`, Assimetria Intra-Mês & Reconciliação Auditada

### 2.1. A Verdade Econômica: Tetos vs. Chão (`60 / 30 / 10`)
A arquitetura clássica `60/30/10` é modelada em `BudgetElasticityConfig` não como caixas rígidas idênticas, mas pela distinção econômica entre **Teto**, **Manobra** e **Chão**:

| Pilar | Alocação Base | Natureza Econômica | Comportamento sob Elasticidade |
| :--- | :---: | :--- | :--- |
| **Essenciais** | `60%` (`essentialCeilingPercent`) | **Teto Máximo** | Se o comprometimento real for menor (ex.: `40%`), libera **Folga Estrutural** (`+20%`). Se passar de `60%`, aciona compressão defensiva. |
| **Investimentos** | `10%` (`investmentFloorPercent`) | **Chão Mínimo** (*Pague-se Primeiro*) | Preservado prioritariamente mesmo quando essenciais sobem; só recua mediante override explícito do usuário. |
| **Variáveis / Mesada** | `30%` (`variableBasePercent`) | **Faixa de Manobra** | Absorve parte da folga estrutural no modo equilibrado ou comprime para proteger o chão de `10%` no modo defensivo. |

#### Modos de Roteamento da Folga Estrutural (`BudgetElasticityMode`)
Dado `structuralSlackPercent = essentialCeilingPercent - actualEssentialPercent`:
- **`wealth_acceleration` (Aceleração Patrimonial):** Quando `structuralSlackPercent > 0`, **100%** da folga estrutural é direcionada para elevar a meta de aportes patrimoniais (`10% + folga`).
- **`balanced_50_50` (Equilibrado 50/50):** Divide a folga estrutural meio a meio (**50%** reforça Investimentos/Protocolo X e **50%** amplia o orçamento de Variáveis/Mesada).
- **`defensive_compression` (Compressão Defensiva):** Acionada automaticamente ou por escolha quando `actualEssentialPercent > essentialCeilingPercent`: comprime a faixa de Variáveis (`max(5%, variableBasePercent - overrun)`) preservando o chão mínimo de `10%` em Investimentos até que a soma feche em `100%`.

---

### 2.2. Assimetria Temporal Intra-Mês & Políticas Entre Ciclos
1. **Assimetria Intra-Mês (*Front-Loaded Expenses*):**
   - Contas fixas pagas entre os dias `1` e `10` (aluguel, condomínio, escola, boletos mensais) têm peso concentrado na 1ª dezena do mês.
   - O cálculo de ritmo diário (`foodPacingEngine.ts` + `rolloverEngine.ts`) **isola** despesas fixas/essenciais liquidadas no início do mês do denominador de consumo variável diário, impedindo que o pagamento do aluguel no dia 5 gere falsos alertas vermelhos de ritmo de gastos.
2. **Políticas de Carregamento Entre Ciclos (`CategoryRolloverPolicy` — Lei #18):**
   - `'carry_over'`: Transfere o saldo não gasto da categoria ou mesada para o ciclo seguinte, limitado ao **teto de acúmulo `maxRolloverCarryoverPercent`** (padrão **`100%`**, equivalente a no máximo 1 mês extra acumulado para evitar saldos infinitos descolados do caixa real).
   - `'sweep_to_wealth'`: Varre automaticamente a sobra positiva no fechamento para o Pote prioritário do Protocolo X (`shield_p1` se `< 3` meses; senão `dreams_p2`/`freedom_p3`).
   - `'reset_zero'`: Zera a cota ao fim do mês sem carregamento.

---

### 2.3. Reconciliação Bancária Auditada em 1 Toque (Lei Inviolável #17)
Quando pequenas compras em dinheiro/PIX não anotadas ou tarifas criam diferença entre o saldo calculado pelo Juntô (ex.: `R$ 150,00` = `15000`) e o extrato real do banco (ex.: `R$ 142,00` = `14200`):
1. O usuário informa apenas o `realReportedBalanceCents` e o motivo (`ReconciliationReason`: `'untracked_small_expenses' | 'bank_fee_or_iof' | 'yield_or_refund' | 'manual_calibration'`).
2. O motor gera um `ReconciliationAdjustment` imutável com `deltaCents = realReportedBalanceCents - previousComputedBalanceCents` (no exemplo, `-800` centavos).
3. O **Livre para Gastar (`SafeToSpend`)** e o saldo da `BankAccount` convergem imediatamente para a realidade bancária **sem distorcer** os gráficos de categorias de consumo (Alimentação, Transporte, Lazer), pois a origem fica segregada como ajuste de reconciliação.
4. **Índice de Precisão Contábil (`%`):** Mede a razão `1 - (sum(|deltaCents|) / max(1, totalMonthlyOutflowsAndInflows))`, exibida em % no Cockpit/Diagnóstico para incentivar o hábito de conferência sem punição.

---

## 3. Protocolo FECHAMENTO — Cerimônia do "Ritual do Café em 7 Atos"

Cerimônia guiada em tela cheia (*Ceremony Modal / View*) acionada automaticamente na janela de virada de ciclo (**dias 25 a 05**) ou sob demanda a qualquer momento no Cockpit/Estratégia.

### Os 7 Atos da Cerimônia (`Ato 0` a `Ato 6`)

| Ato | Título da Etapa | Operação Executada & Regras Matemáticas |
| :---: | :--- | :--- |
| **Ato 0** | **Check-in do Café & Varredura de Pendências** | Detecta modo (`couple` vs. `individual` conforme `ProfileMode`). Lista plantões `completed_pending`, transações `pending_triage` e possíveis duplicidades. Em usuários recém-chegados (*Cold Start* no 1º mês sem histórico), ativa modo simplificado focado apenas no plano de abertura do mês seguinte. |
| **Ato 1** | **Retrospectiva *Wrapped* do Mês Encerrado** | Resume entradas reais, saídas líquidas sem dupla contagem (**Lei #9**), total de dias dentro da cota diária segura (`DailySafeQuota`), evolução em meses de Escudo `D+0` (**Lei #14**) e alertas de anomalia detectados (`AnomalyAlert > 20%` — **CADÊNCIA**). |
| **Ato 2** | **Acerto do Casal & Destino da Sobra (Carryover)** | Exibe o veredicto de equalização (`calculatePartnerEqualization`) quando `couple`. Permite rotear a sobra real de caixa (`carryoverCents`) em 3 modos (`CarryoverRoutingMode`): `'keep_in_cash'` (fica no caixa), `'route_to_wealth'` (envia ao Roteador Patrimonial **LASTRO**) ou `'split_50_50'`. **Jamais cria "dinheiro fantasma"**: a soma roteada nunca excede o `carryoverCents` líquido real. |
| **Ato 3** | **Cascata Etapa 1 — Pague-se Primeiro (`10%+`)** | Slider tátil de `5%` a `30%` (destacando o chão mínimo `10%` e a folga estrutural `ROLLOVER`), calculando o `investedAmountCents` e atualizando ao vivo a previsão de meses de conquista dos Sonhos (`wealthProjectionEngine.ts`). |
| **Ato 4** | **Cascata Etapa 2 — Essenciais, Faturas & Mapa Semanal** | Consolida contas fixas (`FixedBill`), regras recorrentes (`RecurringRule`) e parcelas previstas das faturas. Agrupa os vencimentos em **Semanas 1 a 4** e destaca o bloco **"Para pagar hoje na mesa do café"**. |
| **Ato 5** | **Cascata Etapa 3 — Variáveis, Mesada (`DECISÃO`) & 3 Insights** | Deduz automaticamente as parcelas ativas de `AllowanceCommitment` (**Lei #19**) da mesada do próximo ciclo para revelar o saldo variável líquido real, e apresenta **3 insights acionáveis** calculados sobre os últimos 90 dias de razão. |
| **Ato 6** | **Selo de Abertura Idempotente (Lei #20)** | Grava um `MonthlyClosingRecord` vinculado a `(closedMonthKey, targetMonthKey)`. Se o ritual for reaberto para o mesmo `targetMonthKey`, entra automaticamente em **Modo de Recalibração**: atualiza parâmetros e diferenças sem duplicar aportes patrimoniais, transações de acerto ou ocorrências recorrentes. |

---

## 4. Contratos de Tipos V2.2 (`src/types/finance.ts`)

- **ROLLOVER:** `BudgetElasticityMode`, `CategoryRolloverPolicy`, `BudgetElasticityConfig`, `ReconciliationReason`, `ReconciliationAdjustment`.
- **FECHAMENTO:** `CarryoverRoutingMode`, `MonthlyClosingRecord`.
- **Integração:** `HouseholdSettings.elasticityConfig?` e `DomainSnapshotInput.reconciliationAdjustments?` / `DomainSnapshotInput.monthlyClosings?`.

---

## 5. Adendo de Entrega V2-24 (`2026-12-20`)
- Cerimônia de **7 Atos** entregue sobre `monthlyClosingEngine.ts` (zero reescrita de fórmula) em `src/components/couple/closing/`, com `coffeeRitualHelpers.ts`, janela oficial dias `25–5`, **`Modo Prévia`** fora da janela (sem mutar mês real), intenção sanitizada (`<= 140` chars), `Carta do Café` pro WhatsApp em 1 toque e histórico de temporadas fechadas.
- Certificada pela **Suíte #31** (`coffeeRitual.selftest.ts`), totalizando **31/31 suítes** e **20/20 Leis Invioláveis** em todos os 4 seeds.
