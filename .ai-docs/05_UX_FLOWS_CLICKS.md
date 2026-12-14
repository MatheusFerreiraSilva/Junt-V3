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

