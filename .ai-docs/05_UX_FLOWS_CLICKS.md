# 05_UX_FLOWS_CLICKS — Navegação, Redução de Cliques & Fluxos Adaptativos

---

## 1. Arquitetura de Navegação Consolidada

O Juntô elimina menus profundos e excesso de abas. Toda a navegação principal cabe na **`FloatingPillDock`** inferior + **Avatar Duplo no Header**:

| Posição | Rótulo UI | Destino / Tela | Comportamento Adaptativo |
| :--- | :--- | :--- | :--- |
| **Dock 1** | **Início** | `HomeScreen` (Cockpit Executivo) | Regra dos 3 Blocos na primeira dobra |
| **Dock 2** | **Fluxo** | `FlowHubScreen` | Sub-abas internas: `Extrato & Triagem` \| `Calendário` \| `Projeções 3–24m` |
| **Botão `+` Central** | `Omni-Input` (sem texto) | `OmniQuickActionModal` | Abre modal rápido com parser de linguagem natural e abas (`Lançar` \| `Plantão` \| `Simular VPL`) |
| **Dock 3** | **Crédito** | `CreditScreen` | Raio-X Tripartite, Teto de Parcelas, Score/Radar Unificado, Carnês & Antecipação |
| **Dock 4** | **Plantões** *(se `medical_shift`)* ou **Patrimônio** *(demais perfis)* | `MedicalShiftsScreen` ou `WealthCoupleHub` (aba Protocolo X) | No modo `medical_shift`, inclui alternância rápida de topo `Plantões` \| `Protocolo X (3 Potes)` |
| **Header Esquerdo** | `<PartnerMonogram />` (Avatar Duplo ou Solo) | `WealthCoupleHub` (Hub do Casal & Ajustes) | Se `profileMode === 'individual_solo'`, exibe avatar solo e oculta rateio/combinados de casal |

### Seletor de Escopo no Header (`ViewScope`)
- Quando `profileMode !== 'individual_solo'`, pílula compacta no header permite alternar a leitura de toda a UI instantaneamente entre **`Casal`**, **`Parceiro A`** e **`Parceiro B`**.
- Se `profileMode === 'individual_solo'`, esse seletor é ocultado para manter a tela limpa.

---

## 2. Regra de 3 Blocos na Primeira Dobra do Cockpit (`HomeScreen`)

Na abertura do app (`HomeScreen`), o usuário enxerga exatamente **3 blocos claros** sem sobrecarga cognitiva:

1. **Bloco 1 — Hero `SafeToSpendCard` ("Livre para Gastar"):**
   - Valor principal gigante em `tabular-nums` + Cota Diária Segura (`"R$ X/dia até o fim do mês"`).
   - `<JuntôMascot />` reativo à saúde do fluxo + `<SegmentedArcGauge />` de composição.
   - Acordeão de 1 clique **"Ver memória de cálculo"** exibindo passo a passo (`ReceitaDisponivel - CompromissosProtegidos - ConsumoCorrente`).

2. **Bloco 2 — `StackedFolderCards` ("Contas Fixas & Cofre"):**
   - Pastas empilhadas mostrando contas pendentes vs. já reservadas no `BillReserveVault`.
   - **Ação Inline de 1 Clique:** Botão pílula escuro diretamente no card para **"Reservar"** (carimba no cofre) ou **"Dar Baixa"** (marca como paga e debita conta).

3. **Bloco 3 — Orçamento por Categoria & `FoodPacingCard` ("Ritmo de Gastos"):**
   - Card de ritmo alimentar/variável (`FoodPacingCard`) com barra comparativa `% gasto vs % do mês` e mascote reativo.
   - Grade compacta das categorias principais; qualquer categoria em alerta (`> 90%` ou estourada) exibe botão inline **"Remanejar"** que abre o `RebalanceBudgetModal` já pré-preenchido com a melhor categoria doadora sugerida.

- **Abaixo da Dobra:** Pílulas recolhíveis compactas para `WeeklyPulseStrip` (7 dias), `AIPredictiveInsightsCard` e atalhos para importação de extrato.

---

## 3. Modo Copiloto do Casal (Zero Burocracia)

Em vez de fluxos burocráticos de "aprovação dupla formal" para cada gasto:
1. **Combinados Ativos Editáveis (`CoupleAgreementsList`):**
   - Regras claras e amigáveis (ex: *"Despesas da casa divididas proporcionalmente à renda"*, *"Compras individuais acima de R$ 400 conversadas antes"*), editáveis por qualquer um com **registro transparente no histórico** (`"Alterado por Marina em 14/12"`).
2. **Acerto Mensal + Modo Copiloto de 1 Clique (`CopilotWhatsAppButton`):**
   - Exibe exatamente quem deve transferir quanto para quem no mês (ou `"Tudo quitado este mês"`).
   - Botão **"Copiar Resumo para WhatsApp"** copia para a área de transferência uma mensagem cordial e objetiva contendo:
     - Saldo livre individual/casal para lazer;
     - Progresso das metas/potes;
     - Valor exato do acerto (se houver) pronto para enviar ao parceiro menos engajado no app.

---

## 4. Progressive Disclosure & Matriz `VisibilityFlags` (`src/domain/domainSelectors.ts`)

A visibilidade de módulos e fluxos na UI nunca deve ser inferida ad-hoc pelos componentes. Ela é derivada de forma determinística por `resolveEffectiveScopeAndVisibility(household, requestedScope)` em `src/domain/domainSelectors.ts`:

### Matriz por `ProfileMode` (4 Perfis)
| Flag / Comportamento | `couple_standard` | `medical_shift` | `college_mode` | `individual_solo` |
| :--- | :--- | :--- | :--- | :--- |
| `effectiveScope` | `requestedScope` (`couple`/`partnerA`/`partnerB`) | `requestedScope` | `requestedScope` | **Forçado `'partnerA'`** |
| `showCoupleFeatures` | `true` | `true` | `true` | **`false`** (oculta rateio, avatar duplo e seletor de escopo) |
| `showMedicalModule` | `false` | **`true`** (ativa Dock 4 `Plantões` e `MedicalShiftsScreen`) | `false` | `false` |
| `showCollegeBanner` | `false` | `false` | **`true`** (destaca `cat_faculdade` e metas estudantis) | `false` |

### Matriz por `ExperienceTier` (2 Níveis)
| Flag | `essential` (Padrão Dia 1) | `advanced` (1 Toggle em Ajustes) |
| :--- | :--- | :--- |
| `isAdvancedTier` | `false` | `true` |
| `showVplSimulator` | `false` | **`true`** (`SmartPurchaseSimulatorDrawer`: À Vista com desconto vs. Parcelado) |
| `showProtocolXDetails` | `false` (foco no Pote 1 Escudo) | **`true`** (Potes 2 e 3 + `MarkToMarketPotModal` + `WealthCompassChart`) |
| Ferramentas liberadas na UI | Cockpit, Omni-Input (`+`), Fluxo (Extrato + Calendário), Crédito (Tripartite + Carnês), Plantões (se `medical_shift`) e Escudo | Tudo do `essential` + Simulador VPL, Radar de Fragmentação, Score detalhado, Projeções 3–24 meses e Break-Even Médico |

---

## 5. Gramática do Parser de Linguagem Natural (`nlpParser.ts`) no Omni-Input (`+`)

Ao digitar no campo rápido do `OmniQuickActionModal`, o parser analisa tokens em tempo real (`< 5ms`) e preenche chips editáveis instantâneos antes da confirmação em 1 clique:

### Regras de Extração Determinística
1. **Valor Monetário:** Detecta formatos `240,50`, `240.50`, `R$ 1.200,00`, `1200`, `6.5k` / `6,5k` (converte para centavos inteiros).
2. **Parcelas:** Detecta padrões `\b(\d{1,2})x\b` ou `\bem (\d{1,2}) parcelas?\b` (ex: `2x`, `10x`).
3. **Tipo de Lançamento:**
   - Palavras-chave de **Plantão Médico:** `plantao`, `plantão`, `sobreaviso`, `ambulatorio`, `procedimento` → seleciona aba/tipo `MedicalShift`.
     - Turnos reconhecidos: `noturno` (`night_12h`, `12h`), `diurno` (`day_12h`, `12h`), `24h` (`full_24h`, `24h`).
   - Palavras-chave de **Receita:** `salario`, `salário`, `recebi`, `reembolso`, `freela`, `bolsa`, `mesada`, `rendimento`, `dividendo` → seleciona `type: 'income'`.
   - Caso contrário → `type: 'expense'`.
4. **Meio de Pagamento & Cartão/Conta:**
   - `credito` / `crédito` / nome de cartão cadastrado (ex: `nubank`, `inter`, `itaú`, `btg`, `xp`, `c6`) → `paymentMethod: 'credit'` (gera `InstallmentPurchase` se `installmentCount >= 2`, ou `Transaction` à vista no cartão) e vincula ao `creditCardId` correspondente.
   - `pix` → `paymentMethod: 'pix'`.
   - `debito` / `débito` → `paymentMethod: 'debit'`.
5. **Divisão / Propriedade (`ViewScope`):**
   - `50/50`, `meio a meio`, `casal`, `nós`, `juntos`, `casa` → `scope: 'couple'`.
   - `meu`, `pessoal`, `individual` → `scope: 'partnerA'` (ou usuário ativo).
6. **Categorização Semântica por Dicionário:**
   - `mercado`, `supermercado`, `ifood`, `restaurante`, `padaria`, `cafe`, `almoço` → `Alimentação & Mercado` (`cat_food`).
   - `uber`, `99`, `gasolina`, `posto`, `estacionamento`, `metro` → `Transporte & Mobilidade` (`cat_transporte`).
   - `farmacia`, `farmácia`, `remedio`, `exame`, `consulta` → `Saúde & Bem-estar` (`cat_saude`).
   - `aluguel`, `condominio`, `luz`, `agua`, `internet`, `energia` → `Moradia & Contas` (`cat_moradia`).

### Exemplos Oficiais de Referência (Casos de Teste Obrigatórios)
- **`"Mercado 240,50 credito nubank 2x 50/50"`**
  - `entityType`: `'installment_purchase'` (`type: 'expense'`)
  - `description`: `'Mercado'`
  - `totalAmountCents`: `24050`
  - `categoryId`: `'cat_food'`
  - `paymentMethod`: `'credit'` (parcelado `2x`)
  - `cardHint`: `'nubank'`
  - `installmentCount`: `2`
  - `scope`: `'couple'` (`50/50`)
- **`"Plantao Santa Casa 1200 noturno"`**
  - `entityType`: `'medical_shift'`
  - `hospitalName`: `'Santa Casa'`
  - `grossAmountCents`: `120000`
  - `shiftType`: `'night_12h'`
  - `durationHours`: `12`
- **`"Salario 6500"`**
  - `type`: `'income'`
  - `description`: `'Salário'`
  - `categoryId`: `'cat_renda'`
  - `amountCents`: `650000`

---

## 6. Fluxos de Interação da V2 & V2.2 (`ALFA × EIXO`, `CADÊNCIA`, `ORÁCULO`, `ROLLOVER`, `DECISÃO`, `FECHAMENTO` & `GRÁFICOS`)

A V2 preserva a disciplina de **zero menus profundos** e reduz o esforço operacional diário para no máximo **1 a 2 toques**:

### 6.1. Navegação Definitiva em 2 Níveis (`Cockpit`, `Fluxo`, `Patrimônio`, `Casal`) & `Ajustes & Saúde`
1. **Fluxo Padrão em 2 Níveis (`module` ↔ `hub`) & Sem Busca Concorrente:**
   - O aplicativo abre diretamente em **`Cockpit → Visão Geral`** (`activeViewMode = 'module'`) com o chip **`← Cockpit`** (`SubModuleContextBar`) no topo do conteúdo para voltar imediatamente à visão geral da área.
   - Tocar em **`Cockpit`**, **`Fluxo`**, **`Patrimônio`** ou **`Casal`** na Sidebar Desktop (`w-[272px]`) ou na Dock Tablet/Mobile abre a **Tela Intermediária Colorida 2x2 (`SuperTabHubScreen`)** com 4 blocos grandes (3 blocos em `Fluxo` fora do modo médico, com `Extrato & Fixas` em `sm:col-span-2`), badge `"Último visto"`, KPI ao vivo e atalhos contextuais no rodapé.
   - **`Ajustes & Saúde`** (`activeViewMode = 'settings'`) vive em rota utilitária dedicada via rodapé da Sidebar Desktop e botão de engrenagem no Header Mobile/Tablet, retornando ao ponto anterior pelo botão `← Voltar` ou `Esc`.
   - O **`GlobalHeader`** exibe apenas breadcrumb contextual no Desktop (sem logo duplicada nem botão de lupa `"Explorar"` concorrente), mantendo o **Command Launcher (`CommandLauncherModal.tsx`)** acessível silenciosamente via **`⌘K` / `Ctrl+K`** (e atalhos `1..4` abrindo diretamente os 4 Hubs).

### 6.2. Confirmação de Recorrências & Triagem de Anomalias em 1 Clique (`BETA × CADÊNCIA`)
- No Cockpit V2 e na **Central de Recorrências (`Operações`)**, regras pendentes do `targetMonth` exibem botão inline **`"Confirmar"`** (1 clique), materializando a `Transaction` ou `MedicalShift` com atualização instantânea do `SafeToSpend` e possibilidade imediata de **`Desfazer`** (`undoLastAction()`).
- Quando uma regra variável ultrapassar `+20%` da média móvel (`AnomalyAlert`), o card destaca o desvio (`"+28% vs. média de 3 meses"`) e oferece revisão direta do valor antes de confirmar.

### 6.3. Simulação Comparativa Não-Destrutiva no Laboratório "E Se?" (`DELTA × ORÁCULO`)
1. Dentro de **`Estratégia`**, o usuário ajusta sliders e seletores efêmeros do `WhatIfScenarioDraft` (*+N plantões extras*, *antecipar carnê com desconto*, *nova despesa fixa*, *ajuste de peso do casal*).
2. A tela exibe lado a lado os deltas reais (**`Atual` vs. `Simulado`**) para *Livre para Gastar*, *Cota Diária Segura*, *Meses de Escudo* e *Acerto do Casal* **sem gravar nada** no `localStorage` ou Firestore (**Lei #16**).
3. Um botão explícito de retorno/reset limpa o rascunho em 1 clique, garantindo que simulações exploratórias nunca corrompam os números oficiais da família.

### 6.4. Reconciliação Bancária em 1 Toque & Elasticidade `60/30/10` (`ROLLOVER`)
- No card **Livre para Gastar** (Cockpit), ao tocar em **`"Conferir Saldo Real"`**, um popover compacto pergunta apenas o saldo exibido no banco e o motivo (`untracked_small_expenses`, `bank_fee_or_iof`, `yield_or_refund`, `manual_calibration`). Confirmar ajusta o saldo em 1 toque via `ReconciliationAdjustment` (**Lei #17**) sem poluir categorias de consumo.
- No módulo orçamentário, um seletor simples alterna entre **`Acelerar Patrimônio`**, **`Equilibrado 50/50`** e **`Compressão Defensiva`** quando essenciais ficam abaixo de `60%` ou acima de `60%` (**Lei #18**).

### 6.5. Arena de Decisão, Catálogo de 20 Itens & Quarentena 48h (`DECISÃO`)
1. Ao simular uma compra relevante em `Estratégia` ou no Omni-Input, o usuário pode selecionar rapidamente um dos **20 Itens Pré-Calibrados** em 5 grupos (visualizando Vida Útil, Prazo Recomendado e `R$/dia`) e escolher a fonte pagadora (`Orçamento Geral`, `Mesada A`, `Mesada B`, `Pool Casal` ou `Pote Sonhos`).
2. A **Arena de 3 Caminhos** compara instantaneamente *Comprar Hoje no Crédito* (checando limite real do cartão via `simulateInstallmentPurchaseV2`), *Caixinha Turbo* (com desconto break-even no PIX) e *Estratégia Híbrida*, exibindo o **Termômetro da Mesada (`0–30%` / `30–50%` / `>50%`)** (**Lei #19**).
3. Compras não urgentes podem ser enviadas em 1 clique para a **Quarentena 48h** (`WishQuarantineItem`).

### 6.6. Ritual do Café em 7 Atos (`FECHAMENTO`) & Drill-Down dos 11 Gráficos (`GRÁFICOS`)
- Entre o dia 25 e o dia 05 (ou por botão explícito `"Ritual do Café"`), o usuário percorre uma sequência serena de **7 cards (Atos 0 a 6)**: revisão rápida → *Wrapped* do mês → acerto/sobra do casal → slider *Pague-se Primeiro* → mapa semanal de essenciais S1–S4 → variáveis carimbadas + 3 insights → selo idempotente do novo mês (**Lei #20**).
- Todos os **11 gráficos SVG puros** respondem ao clique/toque abrindo o filtro ou modal contextual correspondente (*drill-down* zero-fricção).

### 6.7. Fluxos Fatiados de `Cockpit` + `Fluxo` & Atalhos Diretos do Hub (`V2-17`)
- **Drill-Down em `Cockpit` (`overview` → `safe_to_spend` | `pacing` | `fixed_commitments`):** O botão `"Entender cálculo ->"` no card hero abre o detalhamento auditável da Liquidez Segura e da Honesty Box médica; `"Abrir ritmo"` isola o ritmo variável + despesas *front-loaded* (dias 01–10); `"Ver todas"` abre as contas agrupadas por urgência com botão 1-clique `"Lançar agora"` em recorrências pendentes (`materializeRecurringOccurrence`).
- **Desacoplamento & Atalhos do Hub em `Fluxo` (`shifts`, `ledger`, `credit`, `budgets_rollover`):**
  - `Plantões` (`MedicalCareerScreen`) opera de forma autônoma em `Fluxo` com 3 chips horizontais (`Agenda & Repasses`, `Hospitais & Hora`, `Impostos PF/PJ`), totalmente separado de `Patrimônio`.
  - No Hub de `Fluxo`, `"Importar Extrato CSV/OFX"` leva direto para `operations -> ledger` abrindo o `StatementImportModal`, enquanto `"Calibrar Saldo Real"` pré-seleciona a conta principal em `reconcilingAccountId` e abre `operations -> budgets_rollover` já na aba **`Saldo Real`**.

### 6.8. Fluxos de `Patrimônio` (4 Blocos), `Casal` Puro & `Ajustes & Saúde` (`V2-18`)
- **`Patrimônio` (`WealthProtocolXScreen` — 100% livre de Plantões):**
  - `Escudo D+0` (`shield`): tanque líquido, alerta ativo da Lei #14 quando não imediato e memória de cálculo auditável com saltos diretos para os demais blocos.
  - `3 Potes` (`pots`): pirâmide de 2 níveis (`Escudo` em largura total no topo → `Sonhos` e `Liberdade` lado a lado), edição inline de nome/meta/liquidez/taxas e CRUD de Sonhos no Pote 2.
  - `Juros & Projeção` (`projections`): seleção de pote, horizonte `6/12/24/60/120` meses, comparação nominal vs. IPCA e botão `"Salvar estas taxas no pote"`.
  - `Destino de Sobras` (`windfall`): roteamento exato em centavos com texto adaptado ao `profileMode` e botão 1-toque para abrir `PotMovementModal` já pré-preenchido.
- **`Casal` Puro (`CoupleHubScreen` — zero painel de ajustes duplicado):**
  - `Acerto & Rateio` (`couple_sync`): equalização bilateral, Copiloto WhatsApp, nota sobre mesada individual e botão rápido para `Ajustes`.
  - `Mesada & Acordos` (`agreements`): **Termômetro da Mesada (Lei #19)** com zonas Esmeralda (`0–30%`), Âmbar (`30–50%`) e Coral (`>50%`) + Combinados do Casal.
  - `Decidir Compra` (`decision`): busca nos **20 itens** do catálogo, regra `1x` em consumo imediato, custo por dia, fila persistida de **Quarentena 48h** e lançador do simulador VPL.
  - `Simulador "E Se?"` (`whatif`): selo de isolamento em memória (Lei #16), presets por perfil, prévia instantânea e atalho discreto ao Ritual do Café.
- **`Ajustes & Saúde` (`SettingsScreen.tsx`):** Rota utilitária dedicada com 4 abas (`Casa & Perfil`, `Aparência & Atalhos`, `Cadência & Bancos`, `Saúde & Dados`), pill clicável `Integridade · 25/25 · 20/20` e retorno `← Voltar`.





---

## Adendo V2-19 & V2-20 — Sinônimos Ocultos no `⌘K` & Bancada `Dopamina`
- O Command Launcher (`⌘K`) aceita sinônimos técnicos ocultos (`"rollover"`, `"reconciliação"`, `"equalização"`, `"vpl"`, `"fator r"`, `"rbt12"`, `"protocolo x"`, `"float"`, `"burn gauge"`, `"quarentena"`, `"what-if"`, `"materializar"`, `"invariant"`, `"clean slate"`, `"d+0"`), exibindo sempre rótulos humanos.
- Em `couple_standard`, buscas por `"plantão"`, `"fator r"` ou `"carnê-leão"` retornam zero resultados.
- `SystemDiagnosticsModal.tsx` inclui a aba isolada **`Dopamina`** (`Diretor (Dev)`) para simulação em memória sem alterar o snapshot real.

## Adendo V2-21 & V2-22 — Arena Decisão, Pausa de 48h & Controles Sensoriais
- **`Casal → Decidir Compra`:** Roteador enxuto com 2 pílulas (`Arena` | `Pausa de 48h` + badge). Na `Arena`, 3 caminhos lado a lado (`01 · À vista agora`, `02 · Esfriar ou juntar`, `03 · Parcelado`), `1x` forçado em consumo imediato, `Como calculamos` expansível e ação `Deixar esfriar 48h` que abre a aba `Pausa de 48h`.
- **`Pausa de 48h`:** Card `Protegido de impulsos` (`AnimatedNumberRoll`, zero dinheiro fantasma), ações `Deixar pra lá` (idempotente, abre banner com ponte manual `Mandar pro Escudo` → `<PotMovementModal />`), `Vou comprar`, `+48h` e `Descartar teste` (não infla economia).
- **`Ajustes & Saúde → Aparência & Atalhos`:** Botão real `Testar som`, badge de movimento reduzido e painel `Seu Ritmo Positivo`.
- **`Diagnóstico → Dopamina`:** Botões `Disparar preview visual no palco` e `Simular +48h nos itens pausados`.

## Adendo V2-23 & V2-24 — Simulador `"E Se?"` & Ritual do Café em 7 Atos
- **`Casal → E Se?` (`WhatIfEntryView.tsx`):** Parede de vidro (`Simulação isolada · nada mexe no seu dinheiro real`), 4 presets em 1 toque blindados por perfil (`+2 plantões` só em `medical_shift` / `Renda extra` nos demais), painel `Hoje vs. No cenário` com `<AnimatedNumberRoll />`, até 3 rascunhos locais (`junto_whatif_drafts_v1`) e pontes conscientes (`Mandar pro Escudo` → `<PotMovementModal />`, `Agendar plantão`, `Anotar entrada`, `Ajustar metas`). Nota honesta de desambiguação para `Simular liberdade (10–30 anos)` (`V2-31`).
- **`Ritual do Café` (`CoffeeRitualView.tsx`):** Acessível por `Casal`, `⌘K` (`"ritual do café"`), `Sidebar`, `What-If` e `Diagnóstico → Dopamina`. Janela oficial dias `25–5`; fora dela exibe badge **`Modo Prévia`** (`Testar fechamento (sem salvar)`). Navegação `ArrowLeft`/`ArrowRight`/`Esc`, barra `1/7..7/7`, intenção sanitizada (`<= 140` chars), selo idempotente (`MONTHLY_CLOSING_COMPLETED`), `Carta do Café` pro WhatsApp (`Copiar carta` / `Compartilhar`) e gaveta `Histórico` de temporadas fechadas.
- **`Diagnóstico → Dopamina`:** Novos controles `Simular janela do Café (25–5)` (apenas em memória) e `Abrir prévia guiada dos 7 atos`.

## Adendo V2-25 — `Patrimônio` 2×2, `Liberdade`, `Carteira` & `⌘K`
- **`Patrimônio`:** 4 blocos (`Escudo`, `3 Potes`, `Liberdade`, `Carteira`). Dentro de `3 Potes`, pílulas internas `Potes | Projeções | Sobras` preservam acesso completo às telas existentes sem órfãos.
- **`Liberdade` (`FireFreedomEntryView.tsx`):** Onboarding de 1 clique (`Ativar Liberdade`) sem alterar `Cockpit → Livre Hoje` nem o `Escudo`, exibindo `R$ 0,00`, `SWR 4,0% | 3,5%`, retorno real `5,0%` e prévia dos 5 marcos.
- **`Carteira` (`FirePortfolioEntryView.tsx`):** Barra estática `45/25/15/15`, 4 cards de ETFs (`DARF 6015` / `Retido na fonte`, IRPF `Grupo 07 · Cód. 09 / 08`), botões reais `Exportar JSON`, `Exportar CSV`, `Importar backup` e `Restaurar preset` em 2 passos.
- **Sinônimos `⌘K`:** `wrld11`, `imab11`, `b5p211`, `divo11`, `darf 6015`, `swr`, `coast fire`, `fechamento mensal` e `26 leis`.

## Adendo V2-28 & V2-29 — Fluxos Reais de `Carteira` & `Liberdade`
- **`Patrimônio → Carteira`:** Filtro `Casal / Membro 1 / Membro 2`, `"Total que você pôs"` vs. Valor Atual + Resultado, barras Alvo vs. Atual, Contador Zen, `Registrar Aporte` (Hamilton + toggle opcional de cotas/troco, feedback Tier 1 suave), `Atualizar Saldos` (batch + `Guardar foto anual` + check-in), histórico/backup recolhíveis e atalho `Ver Liberdade`.
- **`Patrimônio → Liberdade`:** Hero com `Renda já desbloqueada`, switches `4,0% | 3,5%` e `Real | Nominal`, 3 métricas calmas (`Tempo estimado`, `Margem real Δ`, `Piloto automático`), Escada dos 5 Marcos, `Ajustar metas` (`HorizonGoalsSheet`), `Registrar Aporte` em 1 toque, `Ver Carteira` e toggle discreto `Mostrar resumo discreto no Cockpit`.
- **`Cockpit`:** Pílula silenciosa opcional (`Liberdade · X% · R$ Y/mês`) exibida **apenas** quando ativada em `Liberdade`, navegando direto para `Patrimônio → Liberdade`.

## Adendo V2-30 & V2-31 — Fluxos Avançados de `Carteira`, `Saques` & Sandbox `E se? FIRE`
- **`Patrimônio → Carteira` (`Carteira | Saques`):**
  - **Sub-aba `Carteira`:** `DriftRadarCard` mostra cada ETF centrado em `0 p.p.` dentro da banda configurada (`±5 p.p.` padrão), com atalho `Editar Pilares (100%)` (`EditPillarsDrawer` valida soma exata `100,0%`, botão `Voltar para 45 / 25 / 15 / 15`, banda `±1..20 p.p.` e cadência Zen `1–24m`) e atalho `Fazer aporte zero-IR`.
  - **`Registrar Aporte`:** Seletor `Alvo fixo | Zero-IR | Menos ordens`, prévia de desvio *Antes → Depois*, cotas inteiras opcionais e botão `Copiar 4 ordens` para copiar a lista limpa ao home broker.
  - **Sub-aba `Saques` (`WithdrawalSimulatorPanel`):** Switch `Mercado normal | Escudo Amarelo (B5P211)`, escopo de titularidade, tabela `Antes → Vender → Depois`, indicador de autonomia pós-IR de `B5P211`, alerta automático de `DARF 6015` (emissão `>= R$ 10` / acúmulo `< R$ 10`) vs. `Retido na fonte` e guia expansível de regras Dez/2026 — sem alterar nenhum saldo real.
- **`Patrimônio → Liberdade` (`Visão geral | E se? FIRE`):**
  - **Sub-aba `E se? FIRE`:** Parede de vidro (`junto_fire_whatif_v1`), até 4 degraus de aporte (100% agnósticos a profissão), até 3 saques únicos futuros, `Folga extra mensal`, horizonte `10–30 anos`, toggle `Real | Nominal` (Fisher), comparação *Plano atual vs. Simulação* nos 5 marcos, cenários salvos (máx. 5) e confirmação em 2 passos `Aplicar só as metas na Liberdade`.

## Adendo V2-32 & V2-33 — Cutscenes Tier 3 / Sala de Cinema & 3 Gráficos Interativos de Fluxo
- **`Sala de Cinema` (`CinemaRoomDrawer`):** Acessível pelo rodapé de `Ajustes → Aparência & Atalhos` (`Seu Ritmo Positivo`) ou na prévia de diagnóstico, permitindo **Reassistir** os 7 marcos raros desbloqueados (ou rodar prévia honesta que não desbloqueia conquista real).
- **`Cutscenes Tier 3` (`CinemaCutsceneOverlay`):** Disparadas automaticamente no máximo 1 vez por marco inédito (cofre isolado `junto_cinema_vault_v1`, zero loop no `F5`), com `Press & Hold` para pausar, `Space`/`Esc` e acorde `Maj9` via Web Audio (se habilitado).
- **`Fluxo` (`Calendário`, `Orçamentos`, `Divisão & sobra`):** Os 3 painéis exibem gráficos SVG interativos (`Curva de Caixa Projetado`, `Orçado vs. Realizado` e barras `60/30/10`) com toque, hover e setas `←`/`→` ajustados para `390px`.

## Adendo V2-34 & V2-35 — Gráficos de Patrimônio/FIRE & Fluxos do `Copiloto Juntô`
- **`Patrimônio → Carteira`:** Exibe `PortfolioDonutAndDriftChart` (`Atual vs Alvo`, com anel `target_ghost` de metas `45/25/15/15` quando o saldo é `R$ 0,00`) e `PortfolioSnapshotsTimelineChart` (linha do tempo de fotos anuais `Valor vs Você pôs`, com estados `empty`, `single_point` e `ready`).
- **`Patrimônio → Liberdade`:** Exibe `FreedomRealVsNominalChart` com curva dupla `Real` vs `Nominal` (Fisher) e linha tracejada da Meta de Liberdade ao longo de `20–40` anos.
- **`Patrimônio → 3 Potes → Projeções`:** Exibe `ThreePotsDonutCard` com a distribuição visual entre `Escudo`, `Sonhos` e `Liberdade`.
- **`Copiloto Juntô` (`GeminiAdvisorDrawer`):** Cabeçalho com selo `Organização educativa · sem recomendação de ativos` e badge ao vivo `IA conectada` / `Modo offline`, chips contextuais (`4–5` prompts conforme saldos/cartão/FIRE/plantões sem termos médicos fora de `medical_shift`), badges por resposta (`Modo offline · cálculo local`, `Educativo CVM`), botão `Copiar`, roteamento direto via `openSubModule(...)` para os blocos do Juntô, rodapé de privacidade de 1 linha e fechamento com `Esc`.



## Adendo V2-36 & V2-37 — Onboarding `< 60s` & Navegação por Teclado
- **Onboarding `"Cinema Light"` (`Ajustes → Casa & Perfil → Iniciar Tour & Configurar Perfil`):** 3 passos rápidos (`Solo/Casal + Geral/Carreira médica` → `Começar do zero vs Dados de exemplo` → `Tema ao vivo + Liberdade/FIRE opcional` → `Entrar no Juntô`), com botão `Pular` / `Pular por enquanto` e `Esc` sempre disponíveis e rascunho retomável.
- **Teclado & Acessibilidade:** Primeiro `Tab` revela `Pular para o conteúdo principal` (salta para `#main-content`); navegação ativa marca `aria-current="page"`; `Esc` fecha modais/drawers; carregamentos sob demanda anunciam via `aria-live="polite"`.
- **Resumo WhatsApp (`Casal`):** `CopilotWhatsAppCard` agora oferece alternar entre `Com acerto do casal` (Lei #8) e `Versão curta (sem nomes)` (voz oficial Juntô sem PII via `buildWhatsAppBriefText`).

## Adendo V3-05 — Fluxos Visuais do *Dinheiro da Família* & *Divisão entre bancos*
- **`Casal → Dinheiro da Família` (`CoupleSyncView` + `PartnerEqualizationCard`):** Exibe o total reunido nas contas operacionais da casa (`Caixa da família`), resumo do mês (`Entrou no mês`, `Saiu no mês`, `Aportado juntos`), badge `Sem acerto entre vocês` e a lista horizontal *"Em qual banco está o dinheiro hoje"* ordenada por saldo decrescente.
- **`Ajustes → Casa & Perfil → Organização do dinheiro`:** Explica o padrão *Dinheiro da Família* e oferece em nível secundário o botão `Reativar modo antigo` (`50/50`, `Proporcional à renda`, `Por categoria`). Quando ativo, tanto `Ajustes` quanto o card de `Casal` exibem o botão `Voltar ao Dinheiro da Família`.
- **`Omni-Input` (`+` / `N`) → `Divisão entre bancos`:** Ao marcar `"Saiu de mais de um banco?"` (ou `"Entrou em mais de um banco?"`), abre `<SplitPaymentEditor />` com seletor de contas, `Preencher restante` e bloqueio de envio se a soma não bater exatamente com o valor total.
- **`Fluxo → Extrato & Fixas` (`UnifiedLedgerList`):** Lançamentos com múltiplas pernas exibem o badge clicável `Divisão entre bancos · N bancos` para inspecionar quanto saiu/entrou em cada conta mantendo 1 único lançamento no razão.
- **`Ritual do Café` (`Ato 4 · Resultado da Família`):** Mostra entradas, saídas e resultado líquido do mês com o selo `Sem acerto entre vocês` no modo padrão.

## Adendo V3-07 — Fluxos Visuais *Liberdade = Carteira FIRE* & Fila Pendente
- **Hub `Patrimônio` (`SuperTabHubScreen`):** O pulso do card `3 Potes & Metas` lê o patrimônio oficial consolidado (`Pote 1 + Pote 2 + Carteira FIRE`), batendo exatamente com a tela interna e sem dupla contagem com o Pote 3 antigo.
- **`Patrimônio → 3 Potes` (`Pot3MirrorCard` & `Pot3MigrationBanner`):** O antigo Pote 3 agora exibe o espelho somente leitura da `Carteira FIRE` (com atalho direto para aporte ou atualização de saldos). Quando existe saldo legado divergente, o banner de migração assistida apresenta 3 opções claras em grade equilibrada.
- **Fila `Aporte a distribuir` (`PendingFireQueueCard`):** Aportes direcionados da Renda Extra ou dos 3 Potes entram na fila `Em trânsito para a Carteira FIRE` sem débito bancário duplicado; clicar em **`Distribuir na Carteira FIRE`** preserva o pré-preenchimento e abre o `RecordContributionDrawer` já pronto para confirmação.

## Adendo V3-09 — Fluxos Visuais *Gasto Real, Gasto Programado & Guardado para Fatura*
- **`Fluxo → Extrato & Fixas → Extrato`:** Despesas variáveis ou fixas elegíveis oferecem botão de 1 clique **`Marcar fora da rotina`** / **`Voltar para a rotina`**. Marcar aplica o selo `Fora da rotina`, recalcula a `Média de 6 meses` sem distorcer a rotina e preserva o **`Gasto real no mês`** intacto no card `Gasto real vs. Média de 6 meses` (exibido também em `Orçamento & Teto → Categorias`, que traz a linha discreta `Média de 6 meses: ...` por área).
- **`Fluxo → Extrato & Fixas → Contas Fixas` & `Cockpit → Contas Próximas`:** O bloco **`Gasto programado do mês`** lista regras e contas do ciclo permitindo **`Confirmar valor real`** (com registro do valor em reais, feedback imediato e `Diferença do previsto`) ou **`Pular este mês`** / **`Desfazer pulo`**. No Cockpit (`Contas Próximas`), o resumo mostra quantos já foram confirmados com atalho direto **`Confirmar valor real no Fluxo`**.
- **`Fluxo → Cartões & Parcelas` & `Cockpit → Livre Hoje`:** O card **`Guardado para fatura`** alterna em 1 clique entre `Desligado`, `Só compras à vista` e `Fatura aberta inteira`, mantendo alinhamento com o `Raio-X da Fatura` e exibindo alertas quando o caixa está apertado ou quando há excesso acima da fatura para liberar. Na cascata do **`Livre Hoje`**, aparece apenas a linha informativa sem nunca descontar a fatura aberta duas vezes.

## Adendo V3-10 — Fluxos de *Próximos dias*, *Sino de Avisos* & *Calendário do mês*
- **`Cockpit → Visão Geral → Próximos dias` (`UpcomingDaysCard`):** Logo abaixo do hero `Livre para Gastar`, exibe a janela configurável (padrão `Próximos 7 dias`) com vencimentos de faturas, fechamentos, gastos programados (ações rápidas `Pular este mês` e `Confirmar valor real`) e, exclusivamente no perfil `Casal Médico`, lembretes de `Plantão previsto` marcados como `Informativo` / `Não entra no Livre Hoje`.
- **`Sino de Avisos` (`NotificationDrawer` + `AppShell`):** O contador no header bate exatamente com os itens não lidos e não adiados dentro da gaveta. Cada aviso elegível suporta **`Adiar aviso`** (+1 dia local), **`Marcar como lido`** e **`Marcar tudo como lido`**, atualizando o badge instantaneamente.
- **`Dia de conferência` & `Abrir calendário` (1 clique):** Dentro da gaveta de avisos, o botão recolhível **`Dia de conferência`** permite ajustar `Avisar na véspera`, `Janela Próximos dias`, `Conferir após o dia` e visibilidade de plantões (no modo médico). Tanto no card `Próximos dias` quanto no Sino, **`Abrir calendário`** navega em 1 clique para **`Fluxo → Extrato & Fixas → Calendário` (`Calendário do mês`)**, com legenda e pontos indicadores unificados por dia.

## Adendo V3-11 — Contrato de Fluxos para *Mesada Opcional* (ZERO UI nesta rodada; pronta para Rodada 11 `V3-12`)
- **Ativação opcional (`mode: 'off' → 'optional_enabled'`):** A UI futura em `Casal` / `Ajustes` lê `allowanceSummary` de `useFamilyFinancialSnapshot()` e aciona `updateAllowanceConfig(...)`. Enquanto `off`, nenhuma barra, desconto ou aviso de mesada aparece.
- **Carimbar despesa na Mesada:** O botão futuro no extrato/detalhe aciona `assignTransactionAllowancePartner(txId, partnerId | null)`, que aceita exclusivamente despesas reais (`type === 'expense'`, `amountCents > 0`).
- **Fechamento mensal da Mesada:** Aciona `applyAllowanceCarryoverClose(sourceMonthKey, nextMonthKey)` respeitando `reset`, `accumulate_capped` (com teto por parceiro) ou `return_to_surplus`, além dos 4 destinos da sobra livre (`shield_p1`, `dreams_p2`, `fire_queue`, `keep_in_cash`).

## Adendo V3-12 — Fluxos Visuais da *Mesada Opcional*
- **`Cockpit → Visão Geral` (`AllowanceMiniCard`) & `Livre Hoje` (`SafeToSpendDetailView`):** Exibe o resumo compacto (`Desligada` ou restante disponível no mês) abaixo de `Próximos dias` com salto em 1 clique para **`Fluxo → Extrato & Fixas`**. Quando há reserva restante não descontada em dobro, `Livre Hoje` exibe a nota informativa `Mesada reservada (sem descontar faturas duas vezes)`.
- **`Fluxo → Extrato & Fixas` (`AllowanceDashboardCard` + `AllowanceConfigDrawer`):** Enquanto `Desligada`, exibe o cartão sereno de ativação opcional (`Ativar mesada`). Ao ativar ou configurar, o drawer permite escolher `Desligada | Valor fixo | % da sobra`, divisão `Divisão igual | Proporcional à renda real | Porcentagem (%) | Valor fixo por pessoa` (oculta automaticamente em `Individual Solo`), virada do mês (`Zerar todo mês | Acumular com teto | Devolver à sobra`), integração `Guardado para fatura` e destino da sobra (`Escudo | Sonhos | Carteira FIRE | Gasto livre`) com prévia instantânea. Com a mesada ativa, exibe cartões por pessoa, barras SVG proporcionais (`scalePerRow`), alerta `Ajustado à sobra disponível` quando necessário e fechamento mensal em 2 cliques (`Encerrar mês da mesada` → `Confirmar fechamento`).
- **Carimbo em 1 clique no Extrato (`UnifiedLedgerList`):** Quando a Mesada está ligada, despesas reais elegíveis mostram o botão de carimbo rápido (`Marcar como mesada` / `Tirar da mesada` no modo Solo, ou `Mesada [Nome]` no modo Casal), bloqueado automaticamente em transferências, aportes e neutralizações.

## Adendo V3-13 — Contrato de Fluxos para *Pagadores e Atrasos* (ZERO UI nesta rodada; pronta para futura rodada de telas)
- **Confiabilidade por Pagador (`computePayerReliabilityProfiles`):** A tela futura em `Carreira Médica` exibe o selo oficial (`Alta`, `Atenção`, `Risco de atraso` ou `Sem histórico suficiente` quando `< 3` eventos encerrados/vencidos, ocultando nota numérica), atraso médio/mediano/máximo em dias e total em aberto sem vazar termos técnicos internos.
- **Pagamentos Parciais & Metadados de Cobrança:** A UI aciona `recordShiftPartialPayment(shiftId, entry)` (com bloqueio contra overpayment e quitação automática quando `recebido === líquido previsto`) e `updateShiftCollectionMeta(shiftId, patch)` para `Guia/NF`, `Em conferência` (`disputeNote`) e `Data prometida`.
- **Previsão Ajustada, Teste de Estresse & Dossiê de Cobrança:** A previsão em faixas (`0–15`, `16–30`, `31–60`, `> 60`, `Sem previsão segura / contestado`) exibe aviso explícito de que não entra no `Livre Hoje`; o simulador `+15 / +30 / +60 dias` nunca altera o escudo real; e o botão futuro **`Copiar resumo de cobrança`** copia o texto gerado por `buildCollectionDossierAndMessage` (sem robô, sem envio automático e sem IA).

## Adendo V3-14 — Fluxos Visuais de *Pagadores e atrasos* (`Fluxo → Plantões & Renda`)
- **Sub-aba `Pagadores e atrasos` (`MedicalCareerScreen`):** Disponível exclusivamente no perfil médico (oculta em `couple_standard`), exibe os cartões de confiabilidade por hospital/pagador com filtros (`Todos`, `Em atraso`, `Atenção / Risco`, `Sem histórico suficiente`), nota de proteção fora do `Livre Hoje`, `Previsão ajustada` em 5 faixas via SVG nativo e o simulador **`Simular atraso`** (`+15 / +30 / +60 dias` · `Maior pagador` vs. `Pagadores em atenção/risco`, adaptado entre `seu escudo` e `escudo da casa`).
- **`Agenda & Repasses` (`ShiftsReceivablesBoard` + `ShiftPartialPaymentDrawer`):** Cada plantão realizado em aberto traz o botão **`Recebimento parcial / cobrança`**, abrindo o drawer para lançar parcela parcial (com `Preencher restante` e bloqueio acima do saldo devido) e atualizar `Guia ou nota`, `Data prometida` e `Em contestação`. Plantões vencidos também exibem atalho direto **`Resumo para cobrança`**.
- **`Resumo para cobrança` (`CollectionDossierDrawer`) & `Hospitais & Hora`:** O drawer lista os plantões incluídos com link `Baixa parcial`, mensagem pronta em pt-BR e botão **`Copiar mensagem de cobrança`** (sem envio automático, com fallback de seleção manual). Na aba `Hospitais & Hora`, cada hospital mostra **`Confiabilidade: ...`** e atalho **`Ver em Pagadores e atrasos`**.
- **Busca `⌘K`:** Keywords ocultas `pagadores`, `atrasos`, `cobranca` e `recebimento parcial` adicionadas em `SUB_MODULE_KEYWORDS.shifts`.

## Adendo V3-15 — Acessibilidade Avançada, Uso Offline / Fila sob Demanda & Resumo Médico
- **`Ajustes e saúde → Aparência & Atalhos` (`AccessibilityAndPwaCard`):** Controles imediatos salvos em `junto_a11y_prefs_v1` para `Alto contraste`, `Contorno de foco reforçado`, `Tamanho do texto` (`Padrão | Confortável | Grande`) e `Movimento e animações` (`Sistema | Reduzido | Completo` — com preferência do sistema sempre vencendo).
- **`Uso offline e fila de sincronização` + `OfflineQueueBanner`:** Banner discreto e ocultável que aparece apenas quando sem internet, com registros pendentes na fila offline (`Organizar fila` remove duplicatas antigas) ou quando há nova versão pronta (`Atualizar com calma`, acionando `SKIP_WAITING` sem recarga abrupta).
- **Atalho PWA (`/?action=omni`):** Abrir pelo atalho do manifesto abre automaticamente o `OmniInputDrawer` e limpa a query da URL.
- **Resumo rápido do Modo Médico:** Exibido em `Ajustes` apenas quando `profileMode === 'medical_shift'`, com salto direto `Abrir Plantões` e nota explícita de que valores a receber ficam fora do `Livre Hoje`.
