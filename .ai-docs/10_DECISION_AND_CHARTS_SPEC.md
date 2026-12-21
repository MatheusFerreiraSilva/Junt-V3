# 10_DECISION_AND_CHARTS_SPEC — Protocolo DECISÃO & Micro-Protocolo GRÁFICOS

> **Escopo:** Especificação técnica dos Protocolos **DECISÃO** e **GRÁFICOS** (`Etapas V2-08, V2-11, V2-18 ✅, V2-22 ✅ [Arena Decisão 3 caminhos lado a lado + Ciclo completo "Deixar esfriar (48h)" idempotente], V2-33 ✅ [Primitivas SVG + Fluxo], V2-34 ✅ [Rosca Fina & Gráficos Patrimônio/FIRE]`).  
> **Leis Invioláveis Associadas:** **Lei #19 (Conservação de Custeio Carimbado na Mesada)** e integração com **Leis #3, #5, #12, #13 e #21–#26**.  
> **Ancoragem no Código:** `src/domain/decisionArenaHelpers.ts`, `src/domain/decisionCatalogData.ts`, `src/domain/decisionEngine.ts`, `src/components/couple/DecisionEntryView.tsx`, `src/domain/flowChartsViewHelpers.ts` (**Suíte #40**), `src/domain/wealthAndFireChartsHelpers.ts` (**Suíte #41**) e `src/components/charts/`.

---

## 1. Protocolo DECISÃO — Engenharia de Compras Conscientes

O **Protocolo DECISÃO** transforma uma compra parcelada ou desejo de consumo em uma decisão matemática clara composta por **4 Motores Puros**:

### 1.1. Motor 1 — Custeio Carimbado na Mesada (`AllowanceCommitment` — Lei Inviolável #19)
> *"Toda parcela vinculada explicitamente a uma mesada individual, ao pool do casal ou ao Pote de Sonhos gera um `AllowanceCommitment` que abate mês a mês a cota livre correspondente, sem jamais duplicar a despesa no razão consolidado."*

Fontes de custeio (`AllowanceFundingSource`):
- `'general_budget'`: Compra comum dentro do orçamento geral / faturas do lar (comportamento padrão).
- `'partner_a_allowance'`: Parcelas abatidas mensalmente da cota individual livre do Parceiro A.
- `'partner_b_allowance'`: Parcelas abatidas mensalmente da cota individual livre do Parceiro B.
- `'couple_allowance_pool'`: Parcelas abatidas do pool combinado de lazer/mesada do casal.
- `'dreams_pot'`: Uso planejado de saldo reservado no Bloco 2 (`dreams_p2`).

**Regra Contábil:** Durante os meses `[startMonthKey .. endMonthKey]`, o seletor de mesada/variáveis deduz `monthlyInstallmentCents` de cada `AllowanceCommitment` ativo daquela `fundingSource`, evitando o erro clássico da pessoa pagar uma parcela de R$ 300 e ainda acreditar que tem a mesada cheia para gastar.

---

### 1.2. Motor 2 — Arena Comparativa de 3 Caminhos & Break-Even no PIX
Diante de uma intenção de compra (`amountCents`, `installments`, `cashDiscountPercent`, `cardId`), a Arena compara lado a lado **3 estratégias financeiras reais**:

1. **Caminho A — Comprar Hoje no Crédito (`Buy Today`):**
   - Utiliza `simulateInstallmentPurchaseV2` (`creditDebitEngine.ts`), checando `availableLimitCents` real do cartão escolhido (**Lei #12**), `daysOfFloatToday`, impacto no teto global de parcelas e o **VPL** descontado pela taxa líquida real do Escudo (`wealthProjectionEngine.ts`).
   - Exibe o **Desconto Mínimo Break-Even no PIX (`minimumCashDiscountPercentToBeatInstallments`)**: o percentual exato abaixo do qual parcelar rendendo no CDI supera pagar à vista.
2. **Caminho B — Plano Caixinha Turbo (`Save First & Buy Cash`):**
   - Calcula em quantos meses o valor líquido é atingido poupando parte da mesada mensal livre com rendimento composto no Pote 2 (`D+1`), somado ao desconto estimado à vista no PIX.
3. **Caminho C — Estratégia Híbrida (`Rollover Entry + Short Installments`):**
   - Combina o rollover positivo acumulado de mesada (`Protocolo ROLLOVER`) ou uma entrada imediata com um parcelamento curto que respeita tanto o termômetro da mesada quanto a vida útil do bem.

---

### 1.3. Motor 3 — Termômetro de Comprometimento da Mesada (`Allowance Burn Gauge`)
Calcula a razão:
$$\text{allowanceCommitmentPercent} = \frac{\sum \text{activeAllowanceCommitments}_{\text{source}} + \text{newMonthlyInstallmentCents}}{\max(1,\; \text{monthlyAllowanceBudgetCents})} \times 100$$

Faixas semânticas de risco:
- **Verde (`0% – 30%`):** Zona saudável — sobra margem confortável para espontaneidade semanal.
- **Âmbar (`30,1% – 50%`):** Zona de atenção — novos parcelamentos carimbados reduzem visivelmente o lazer mensal.
- **Coral (`> 50%`):** Zona crítica — metade da mesada já está penhorada por decisões passadas; ativa recomendação do **Caminho B (Caixinha Turbo)** ou **Quarentena 48h**.

---

### 1.4. Motor 4 — Casamento Vida Útil × Prazo, Catálogo Rápido (20 Itens) & Quarentena 48h

#### Regras de Calibração Vida Útil × Prazo
1. **Consumo Imediato (`forceSinglePayment = true`):** Itens consumidos no dia ou na semana (jantar, mercado, delivery, combustível, festa) recebem **recomendação obrigatória `1x`**, bloqueando racionalização de dívida após o consumo ter acabado.
2. **Experiências & Viagens (`requiresEventDate = true`):** Calcula dinamicamente `mesesAteViagem = max(1, diffMonths(todayMonthKey, eventMonthKey))` para que a compra esteja **100% quitada antes do embarque**, evitando pagar parcelas de férias antigas durante as próximas.
3. **Custo Real por Dia (`R$/dia`):**
   $$\text{costPerDayCents} = \text{Math.round}\left(\frac{\text{amountCents}}{\max(1,\; \text{estimatedLifespanDays})}\right)$$
   *(Métrica tátil para comparar rapidamente "Quanto custa por dia real de uso?" entre opções).*
4. **Trava Anti-Impulso (Quarentena 48h — `WishQuarantineItem`):** Qualquer item fora da necessidade imediata pode ser enviado para a lista `wishQuarantine` com `unlockAtISO = createdAt + 48h` (`status: 'cooling_off' -> 'ready_to_decide'`), reduzindo compras emocionais noturnas.

#### Catálogo Rápido Pré-Calibrado — Os 20 Itens em 5 Grupos (`DecisionCatalogItem`)

| Grupo (`DecisionCatalogCategoryGroup`) | # | Item (`id` / `label`) | Vida Útil | Prazo Rec. | Observação Técnica |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **`immediate_consumption`** *(Consumo Imediato)* | 1 | Supermercado & Feira | `14` dias | `1x` | `forceSinglePayment: true` |
| | 2 | Restaurante & Delivery | `1` dia | `1x` | `forceSinglePayment: true` |
| | 3 | Combustível & Mobilidade | `15` dias | `1x` | `forceSinglePayment: true` |
| | 4 | Farmácia de Rotina | `30` dias | `1x` | `forceSinglePayment: true` |
| **`experiences_events`** *(Experiências & Eventos)* | 5 | Passagem Aérea / Viagem | `30` dias | `1x – pré-embarque` | `requiresEventDate: true` |
| | 6 | Hospedagem & Pacote | `7` dias | `1x – pré-embarque` | `requiresEventDate: true` |
| | 7 | Show, Festival ou Ingresso | `1` dia | `1x – pré-evento` | `requiresEventDate: true` |
| | 8 | Congresso / Imersão Médica | `180` dias | `1x – 3x` | `requiresEventDate: true` |
| **`short_duration_style`** *(Curta Duração & Estilo)* | 9 | Roupas & Calçados do Dia | `180` dias | `1x – 3x` | Giro sazonal |
| | 10 | Tênis de Corrida / Esporte | `270` dias | `1x – 4x` | Desgaste por km |
| | 11 | Óculos / Acessório Pessoal | `365` dias | `1x – 6x` | Uso contínuo 1 ano |
| | 12 | Presente / Data Especial | `30` dias | `1x – 2x` | Evita acúmulo entre datas |
| **`medium_duration_daily`** *(Média Duração & Uso Intenso)* | 13 | Smartphone / Celular | `730` dias | `1x – 10x` | Queda rápida pós-2 anos |
| | 14 | Fone / Smartwatch | `540` dias | `1x – 6x` | Bateria/desgaste |
| | 15 | Curso / Pós-Graduação | `730` dias | `1x – 12x` | Retorno em carreira |
| | 16 | Bicicleta / Equip. Treino | `1095` dias | `1x – 10x` | Uso recorrente 3 anos |
| **`durable_wealth`** *(Bens Duráveis & Patrimônio)* | 17 | Notebook / Estação Trabalho | `1460` dias | `1x – 12x` | Ferramenta produtiva |
| | 18 | Eletrodoméstico Linha Branca | `2555` dias | `1x – 12x` | Geladeira, lava e seca |
| | 19 | Móvel Estrutural da Casa | `2920` dias | `1x – 12x` | Sofá, colchão, mesa |
| | 20 | Equipamento Médico Próprio | `1825` dias | `1x – 12x` | Estetoscópio, ultrassom portátil |

---

## 2. Micro-Protocolo GRÁFICOS — As 11 Visualizações SVG Puros, Animadas & Clicáveis

Todos os gráficos do Juntô são construídos em **SVG puro** (zero bibliotecas pesadas externas), respeitam `.tabular-nums`, animação progressiva na Camada 2 do Motion System (com `prefers-reduced-motion`) e **drill-down interativo ao clique/toque**:

| # | Identificador / Componente | Tela / Super-Aba | Tipo Visual SVG | Ação ao Clique / Drill-Down |
| :---: | :--- | :--- | :--- | :--- |
| **1** | `SafeToSpendBreakdownRing` | `Cockpit` | Anel segmentado por cofres, compromissos e livre | Expande memória de cálculo / destaca cofre clicado |
| **2** | `Elasticity603010StackedBar` | `Cockpit` / `Operações` | Barra empilhada comparando Ideal `60/30/10` vs. Real + Folga | Abre painel ROLLOVER para alternar modo de folga |
| **3** | `FoodAndVariablePacingCurve` | `Cockpit` | Curva dupla acumulada (`Ritmo Real` vs. `Linha Ideal` do mês) | Mostra projeção de esgotamento e abre remanejamento |
| **4** | `DailyCashflowValleyArea` | `Operações` (`Calendário`) | Gráfico de área contínua `Dia 1..31` com destaque em **Coral** para vales `< 0` | Seleciona o dia clicado listando entradas/boletos da data |
| **5** | `CardCycleFloatTimeline` | `Operações` (`Cartões`) | Linha temporal de ciclos de fechamento/vencimento multi-cartão | Seleciona cartão ideal hoje e pré-preenche simulador |
| **6** | `InvoiceTripartiteBarChart` | `Operações` (`Crédito`) | Barras tripartidas `Antigas` + `Novas 1/N` + `À Vista` nos últimos/próximos meses | Filtra carnês ativos do componente clicado |
| **7** | `MacroForecastCashHorizon` | `Operações` / `Estratégia` | Barras + linha de tendência `3 / 6 / 12 / 24` meses (queda de carnês) | Salta para o mês selecionado destacando carnês que encerram |
| **8** | `WealthCompoundNominalVsRealChart` | `Patrimônio` (`LASTRO`) | Área dupla interativa: **Nominal Líquido** vs. **Poder Real (`IPCA`)** vs. **Principal** | Tooltip/pin no mês mostrando capital + juros + deflação |
| **9** | `HospitalPayoutAndGlosaMatrix` | `Operações` (`Plantões`) | Dispersão/barras `D+X` prazo de repasse × taxa de glosa por hospital | Filtra plantões da unidade clicada e destaca regime PF/PJ |
| **10** | `MedicalRbt12AndTaxBracketGauge` | `Estratégia` (`Oráculo Fiscal`) | Arco progressivo `RBT12` com marcadores de faixas do Simples / Fator R `28%` | Simula mudança de regime (`PF` ↔ `PJ Anexo III/V`) |
| **11** | `DecisionAndClosingWaterfall` | `Estratégia` (`DECISÃO`) & `Ritual` (`FECHAMENTO`) | Cascata (*Waterfall*) de alocação `Renda -> Investimentos -> Essenciais -> Variáveis Carimbadas` | Abre ajuste direto no slider da etapa/caminho correspondente |

---

## 3. Implementação Entregue em `V2-33` (Primitivas SVG Puras & Lote 1 — Fluxo)

- **Helpers puros (`src/domain/flowChartsViewHelpers.ts`):** `computeLinearScale`, `buildNiceTicks` (`<= 3` marcas), `buildSmoothLinePath` (Catmull-Rom), `buildAreaPath`, `formatCompactBrlAxis` (sem `-R$ 0`) e adaptadores de Fluxo sem recálculo contábil.
- **Primitivas reutilizáveis (`src/components/charts/`):**
  - `ChartTooltipPill.tsx` — tooltip WCAG AA ajustável em `390px` (hover, toque e teclado).
  - `SvgAreaTrendChart.tsx` — curva contínua responsiva com linha `R$ 0` tracejada para vales e setas `←`/`→`.
  - `SvgHorizontalComparisonBars.tsx` — barras horizontais comparativas sem truncar rótulos no mobile `390px` e zonas semânticas `calm` / `watch` / `over`.
- **Telas integradas em `Fluxo`:** `CashflowCalendarForecast.tsx`, `CategoryBudgetsPanel.tsx` e `ElasticityRolloverPanel.tsx`.

---

## 4. Implementação Entregue em `V2-34` (Rosca Fina SVG & Gráficos de Patrimônio / FIRE — Zero Libs)

- **Helpers puros (`src/domain/wealthAndFireChartsHelpers.ts` + Suíte #41):** `polarToCartesian`, `describeSvgArc` (arcos `>= 359,9°` divididos em 2 semicírculos sem colapso), `buildThinDonutSegments` (soma exata `10.000 bps` via maiores restos e modo `target_ghost` quando saldo = `0`), `buildFirePortfolioDonutModel` (paleta WCAG AA `WRLD11/IMAB11/B5P211/DIVO11`, filtro de titularidade, ignora `__fire_whatif_`), `buildFireSnapshotsTimelineModel` (`empty | single_point | ready`), `buildFreedomDualCurveModel` (reaproveita `fireIndependenceEngine.ts` + `flowChartsViewHelpers.ts`) e `buildThreePotsDonutModel`.
- **Primitiva reutilizável (`src/components/charts/SvgThinDonutChart.tsx`):** Traço fino elegante, foco via teclado (`ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Enter`), toque, hover, legenda WCAG AA e `<ChartTooltipPill />`.
- **4 Visualizações integradas:**
  1. `PortfolioDonutAndDriftChart.tsx` em `FirePortfolioEntryView.tsx` (`Atual vs Alvo` + modo `target_ghost` sereno em `R$ 0,00`).
  2. `PortfolioSnapshotsTimelineChart.tsx` em `FirePortfolioEntryView.tsx` (`Valor vs Você pôs` com estados honestos para `0` e `1` ponto).
  3. `FreedomRealVsNominalChart.tsx` em `FireFreedomEntryView.tsx` (Curva dupla `Real` vs `Nominal` Fisher + linha tracejada da Meta de Liberdade em `20–40` anos).
  4. `ThreePotsDonutCard.tsx` em `WealthProjectionsView.tsx` (Rosca dos `3 Potes`: `Escudo`, `Sonhos`, `Liberdade`).
- *Nota de reconciliação:* visualizações adicionais opcionais (como horizonte macro de fluxos ou matrizes fiscais avançadas) permanecem como extensões facultativas fora do caminho crítico na Onda E.
