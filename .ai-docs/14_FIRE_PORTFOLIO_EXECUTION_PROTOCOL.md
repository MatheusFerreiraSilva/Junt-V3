# 14_FIRE_PORTFOLIO_EXECUTION_PROTOCOL — Protocolo de Execução da Carteira (4 ETFs & Fiscal Brasil 2026)

> **Versão:** 1.4 (Etapas V2-34 & V2-35 concluídas em `2026-12-20`)  
> **Escopo:** Preset oficial dos 4 ETFs brasileiros, esquema tributário extensível (`taxRegime`), motores puros (`contributionAllocationEngine.ts`, `fireWithdrawalEngine.ts`, **Suíte #34**), UI Simples & Avançada P14 em `src/components/fire/portfolio/`, gráficos SVG puros `src/components/fire/charts/` (`PortfolioDonutAndDriftChart`, `PortfolioSnapshotsTimelineChart` — **Suíte #41**), `fireBackupSchema.ts` e integração CVM no `Copiloto Juntô` (**Suíte #42**).  
> **Status atual:** **100% concluído (Esqueleto + Motores Puros + UI Simples + Execução Avançada & Saques + Gráficos SVG + Copiloto CVM)** (`FirePortfolioEntryView.tsx` com sub-abas `Carteira | Saques`).

---

## 1. Filosofia da Carteira Simples & Sem Stock-Picking

O **Juntô** adota uma filosofia de execução calma e baseada em índices amplos (ETFs negociados na B3) com **4 pilares complementares**, sem módulo separado de *stock-picking* (ações individuais) e sem trading de curto prazo.

- **Sem saldos inventados:** O preset oficial inicia com `currentBalanceCents: 0`, `costBasisCents: 0` e `isEnabled: false`.
- **Zero termos de profissão acoplados:** Todo o domínio FIRE (`fire.ts`, `firePortfolioDefaults.ts`, `fireBackupSchema.ts`, `FirePortfolioContext.tsx`) é **100% neutro** e válido para qualquer perfil do **Juntô**.
- **Nota Educacional / Não-Recomendação (CVM):** A carteira preset de 4 ETFs é uma referência didática de diversificação global + renda fixa inflacionária + dividendos no Brasil. **Não constitui recomendação de investimento**, consultoria ou análise de valores mobiliários. Decisões financeiras são de responsabilidade exclusiva do titular.

---

## 2. Preset Oficial dos 4 ETFs (`BPS_TOTAL = 10.000 bps = 100,00%`)

| Ticker | Papel na Carteira | Categoria | Peso (`Bps`) | Peso (`%`) | Taxa Adm. Ref. (`Bps`) | Cor WCAG AA | Tributação no Resgate/Venda |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| **`WRLD11`** | Crescimento Global (ações mundiais) | `equity_global` | `4500` | **45%** | `30` (ref. mercado `0,36%`) | `cobalt` | **DARF 6015** (15% sobre ganho) |
| **`IMAB11`** | Proteção Inflação Longa (NTN-B) | `fixed_income_inflation` | `2500` | **25%** | `25` (`0,25%`) | `emerald` | **Retido na fonte** (15% IRRF) |
| **`B5P211`** | Amortecedor Inflação Curta (até 5 anos) | `fixed_income_short_inflation` | `1500` | **15%** | `20` (`0,20%`) | `amber` | **Retido na fonte** (15% IRRF) |
| **`DIVO11`** | Ações Brasil Dividendos (IDIV) | `equity_brazil_dividends` | `1500` | **15%** | `50` (`0,50%`) | `coral` | **DARF 6015** (15% sobre ganho) |
| **Total** | — | — | **`10000`** | **`100%`** | — | — | — |

> **Nota sobre Taxas de Administração (Dez/2026):** Taxas oficiais de referência: `WRLD11 0,36%` (incluindo fundo subjacente; `firePortfolioDefaults.ts` preserva `30 bps` por retrocompatibilidade da Suíte #32), `IMAB11 0,25%`, `B5P211 0,20%`, `DIVO11 0,50%`.

> **Invariante (Lei #21):** A soma de `targetWeightBps` dos pilares ativos deve ser **exatamente `10.000 bps`**. Qualquer desvio bloqueia salvamento ou importação de backup.

---

## 3. Regras Tributárias Vigentes no Brasil (Revisadas em Dezembro/2026)

> **Contexto Legal Verificado (Dez/2026):** A **MP 1.303/2025 caducou em outubro/2025** sem conversão em lei. Portanto, permanecem vigentes as regras clássicas abaixo para ETFs negociados em bolsa no Brasil. Como a legislação pode mudar, todo pilar referencia um `taxRegime: FireTaxRegime` extensível com campo `taxNotesLastReviewedYear: 2026`.

### 3.1. ETFs de Renda Variável (`WRLD11`, `DIVO11`) — Regime `etf_rv_br_2026`
- **Alíquota operação comum (swing trade):** **`15%` (`1500 bps`)** sobre o ganho líquido de capital.
- **Alíquota day trade:** **`20%` (`2000 bps`)** sobre o ganho líquido.
- **Isenção de R$ 20.000/mês:** **NÃO se aplica a ETFs** (apenas a ações à vista). Qualquer venda com lucro gera imposto devido.
- **Recolhimento:** **`DARF código 6015`** pago pelo investidor até o último dia útil do mês seguinte ao da venda (valor mínimo de guia: **`R$ 10,00`** / `1000` cents pela Lei 9.430/1996, art. 68; valores abaixo acumulam para os próximos meses).
- **IRRF "dedo-duro" (`0,005%`):** Exposto apenas como estimativa informativa (`irrfDedoDuroEstimateCents`) nas vendas de `darf_6015`.
- **Compensação de prejuízo:** Exclusiva entre ativos **`darf_6015`** (nunca compensa IRRF retido na fonte de `IMAB11`/`B5P211`).
- **Declaração IRPF:** Ficha *Bens e Direitos* → **Grupo `07` (Fundos), Código `09` (Demais Fundos de Índice de Mercado)**.

### 3.2. ETFs de Renda Fixa (`IMAB11`, `B5P211`) — Regime `etf_rf_br_2026`
- **Alíquota fixa:** **`15%` (`1500 bps`)** para carteiras de prazo médio de repactuação superior a 720 dias (caso de `IMAB11` e `B5P211`), independentemente do tempo que o investidor segurar a cota.
- **IOF e come-cotas:** **Não incidem** sobre ETFs de renda fixa.
- **Recolhimento:** **`Retido na fonte (IRRF)`** pela própria corretora/instituição no momento da venda com lucro (dispensa DARF 6015 para o ganho do ETF de renda fixa).
- **Declaração IRPF:** Ficha *Bens e Direitos* → **Grupo `07` (Fundos), Código `08` (Fundos de Índice de Renda Fixa)**.

### 3.3. Contrato Extensível de `taxRegime`
```ts
export interface FireTaxRegime {
  id: string;
  label: string;
  shortBadge: string;
  collectionMode: 'darf_6015' | 'withheld_irrf' | 'exempt';
  gainTaxBps: Bps;
  dayTradeTaxBps?: Bps;
  has20kMonthlyExemption: boolean;
  hasComeCotas: boolean;
  hasIof: boolean;
  irpfGroupCode: string; // Ex.: '07'
  irpfItemCode: string;  // Ex.: '09' ou '08'
  darfCode?: string;     // Ex.: '6015'
  darfMinimumCents?: Cents; // Ex.: 1000 (R$ 10,00)
  taxNotesLastReviewedYear: number; // 2026
}
```
Se uma nova lei entrar em vigor no futuro, basta registrar um novo `FireTaxRegime` sem alterar a estrutura dos pilares nem quebrar backups antigos.

---

## 4. Contratos Matemáticos de Execução (Para `V2-27`)

1. **`contributionAllocationEngine.ts` (Alocação de Aporte Novo):**
   - Recebe `newContributionCents` e os pilares atuais.
   - Prioriza **alocação pelos atrasados** (pilares abaixo do `targetWeightBps`) para reduzir desvios sem precisar vender cotas (evitando pagar imposto desnecessário).
   - Preserva soma exata (`sum(allocatedCents) === newContributionCents`) pelo Método dos Maiores Restos.
2. **Banda de Rebalanceamento (`±5 p.p.` / `500 bps`):**
   - Só sinaliza sugestão de venda/rebalanceamento quando o desvio absoluto `|currentWeightBps - targetWeightBps| > 500 bps` (para UI da `V2-30`).
3. **`fireWithdrawalEngine.ts` (Estratégia de Retirada Segura):**
   - Prioriza resgate em pilares **acima do peso-alvo** e compara o impacto fiscal (`withheld_irrf` vs. `darf_6015`) com estimativa do ganho proporcional `(currentBalance - costBasis) / currentBalance`.
   - Sempre separa **valor bruto**, **imposto estimado** e **valor líquido recebido**, garantindo `costBasisCents <= currentBalanceCents` apenas quando não há prejuízo (na marcação a mercado, `costBasisCents >= 0` e `currentBalanceCents >= 0` independentemente — Lei #22).

---

## 5. Segurança de Backup JSON & Exportação CSV (`fireBackupSchema.ts`)

### 5.1. Exportação / Importação JSON (`schemaVersion = 1`)
- Envelope auditável: `{ app: 'Juntô', module: 'fire_portfolio', schemaVersion: 1, exportedAt, payload }`.
- O validador `validateAndParseFirePortfolioJson(raw)` **nunca lança exceção** e rejeita imediatamente:
  - JSON inválido ou não-objeto;
  - `schemaVersion !== 1`;
  - Qualquer chave perigosa (`__proto__`, `constructor`, `prototype`) em qualquer profundidade (anti-prototype-pollution);
  - Valores monetários não-inteiros, `NaN`, `Infinity`, negativos ou **`-0`** (`Object.is(val, -0)`);
  - Soma de `targetWeightBps !== 10000` (Lei #21);
  - `collectionMode` fora do enum permitido (`darf_6015 | withheld_irrf | exempt`);
  - Qualquer registro real com prefixo **`__fire_whatif_`** (Lei #26).

### 5.2. Exportação CSV Segura (Anti-Formula Injection)
- Toda célula textual que iniciar com `=`, `+`, `-`, `@`, `\t` ou `\r` recebe prefixo literal `'` (apóstrofo) antes de ser escapada entre aspas duplas (padrão OWASP).
- Números monetários são exportados em centavos inteiros **e** em BRL formatado legível.

---

## 6. API Exportada (`V2-27`) & Persistência Local

- **Chave local isolada:** `junto_fire_portfolio_v1` (`src/services/fireStoragePersistence.ts`).
- **Zero alterações** em `src/context/FinanceContext.tsx` e `firestore.rules`.
- **Sincronização Firestore:** prevista exclusivamente para a **Etapa V2-38**.
- **`src/domain/contributionAllocationEngine.ts`:**
  - `allocateByHamilton(totalCents, weights)` (Maiores Restos exato em `BigInt`, desempate: resto → peso → menor índice)
  - `computePortfolioDriftRadar(pillars, toleranceBps = 500)` (`balanced | overweight | underweight`, alerta em `absDriftBps >= toleranceBps`)
  - `planFireContribution(input)` (`standard_hamilton | zero_ir_deficit | zero_ir_min_orders`, `requiresSell: false`, cotas inteiras + troco)
  - `applyContributionToPortfolioState(state, plan, meta)` (rejeita `__fire_whatif_` — Lei #26; grava `totalAmountCents` executado + `residualTotalCents` — Lei #24)
  - `formatContributionOrdersText(plan)`
- **`src/domain/fireWithdrawalEngine.ts`:**
  - `computeSinglePillarSaleTax(pillar, grossSaleCents)` (lê exclusivamente `pillar.taxRegime.gainTaxBps` e `collectionMode`)
  - `computeGrossUpForNetTarget(pillar, netTargetCents)` (menor bruto inteiro via busca binária)
  - `evaluateDarf6015Rule(input)` (compensação exclusiva RV + acúmulo `< R$ 10,00`)
  - `computeYellowShieldAutonomy(pillars, monthlyTargetExpenseCents)` (`category === 'fixed_income_short_inflation'`, autonomia pós-IR)
  - `planFireWithdrawal(input)` (water-filling ponto fixo `<= 30` ciclos + `proportional_fallback` + modo crise `yellow_shield_crisis` com overflow opcional)
  - `applyWithdrawalToPortfolioState(state, plan, meta)` (rejeita `__fire_whatif_` — Lei #26; preserva `gross - tax === net` — Lei #24)

---

## 7. Gráficos SVG da Carteira (`V2-34`) & Guardrails CVM no Copiloto (`V2-35`)

- **Rosca Fina (`PortfolioDonutAndDriftChart.tsx`):** Exibe os 4 pilares nas cores WCAG AA (`WRLD11 #4B6BFB`, `IMAB11 #10B981`, `B5P211 #D97706`, `DIVO11 #F15B4C`), respeita o filtro `Casal / Membro 1 / Membro 2` e entra em modo `target_ghost` tracejado com alvo `45/25/15/15` quando o saldo é `R$ 0,00`.
- **Snapshots Anuais (`PortfolioSnapshotsTimelineChart.tsx`):** Linha do tempo comparando `Valor` vs `Você pôs` com estados explícitos `empty` (0 fotos), `single_point` (1 foto) e `ready` (2+ fotos), sem interpolação artificial.
- **Copiloto Juntô CVM (`copilotContextAndGuardrails.ts`):** `sanitizeAndAuditCopilotReply` anexa aviso educativo padrão sempre que respostas mencionam ETFs/ativos ou recomendações de compra/venda; contexto enviado omite qualquer registro `__fire_whatif_`.
