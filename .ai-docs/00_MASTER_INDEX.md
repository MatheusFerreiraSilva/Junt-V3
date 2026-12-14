# 00_MASTER_INDEX — Memória Viva & Arquitetura do Juntô

> **Versão:** 1.0 (Gênese Greenfield)  
> **Stack:** React 18/19 + TypeScript (Strict Mode) + Vite + Tailwind CSS v4 + `lucide-react` + Firebase (Firestore & Auth)  
> **Moeda Base:** Real Brasileiro (`BRL`), armazenado e calculado exclusivamente em **centavos inteiros (`integer cents`)**.

---

## 1. Visão Geral do Produto Juntô

O **Juntô** é um sistema operacional financeiro **local-first** projetado primariamente para **casais**, com suporte nativo e adaptativo para:
- **`couple_standard` (Casal Padrão):** Gestão compartilhada com rateio configurável (`50/50`, proporcional à renda ou por categoria), Combinados do Casal e Modo Copiloto.
- **`medical_shift` (Plantonistas Médicos):** Gestão de renda variável hospitalar, ciclo de vida de plantões (`scheduled` → `completed_pending` → `paid_reconciled`), cofre automático de tributos (`TaxReserveVault`), placar de pagadores (`Hospital Scoreboard`) e ponto de equilíbrio de custos da carreira (`CRM`, seguros, consultório, contabilidade).
- **`college_mode` (Faculdade / Universitário):** Foco em mesada/bolsa, divisão de república/aluguel, ritmo semanal de gastos e prevenção de micro-parcelamentos fragmentados.
- **`individual_solo` (Modo Individual):** Oculta automaticamente fluxos e divisões de parceiro B, mantendo toda a potência de Liquidez Verificável, Crédito Tripartite e Protocolo X (3 Potes).

### Pilares Centrais do Produto
1. **Liquidez Real Verificável (`SafeToSpend`):** O usuário nunca vê um "saldo ilusório". Compromissos fixos pendentes, impostos de plantões recebidos (`TaxReserveVault`) e reservas carimbadas (`BillReserveVault`) são subtraídos antes de exibir quanto pode ser gasto hoje com segurança.
2. **Prevenção de Bola de Neve no Cartão de Crédito:** Raio-X Tripartite da Fatura (Herança de Parcelas Antigas vs. Parcelas Novas 1/N vs. À Vista), Teto de Parcelas (20%–30% da renda líquida), Simulador VPL (À Vista com desconto vs. Parcelado) e Radar de Fragmentação.
3. **Competência vs. Caixa na Renda Variável Médica:** Plantões futuros ou pendentes nunca inflam a liquidez livre presente; ao serem conciliados como pagos, o imposto devido segundo o regime tributário é segregado automaticamente.
4. **Construção Patrimonial em 3 Potes (Protocolo X):**
   - **Pote 1 — Escudo Patrimonial:** Reserva de sobrevivência (6 a 12 meses) com tanque visual e bloqueio de orientação caso `< 3 meses`.
   - **Pote 2 — Sonhos & Metas:** Objetivos de médio prazo com prazo definido (viagem, imóvel, residência/especialização).
   - **Pote 3 — Liberdade & Multiplicação:** Investimentos de longo prazo e independência financeira.

---

## 2. As 5 Regras de Ouro Anti-Regressão (Obrigatórias em Todas as Etapas)

Estas regras têm força de lei arquitetural. Nenhuma tela, modal, hook ou serviço pode violá-las:

1. **Regra 1 — Fonte Única (`domainSelectors.ts`):**
   - Nenhuma tela, componente React ou contexto calcula saldos, faturas, impostos, ritmo de alimentação, equalização de casal ou projeções financeiras.
   - Toda derivação financeira é consumida exclusivamente dos seletores puros exportados por `src/domain/domainSelectors.ts`.

2. **Regra 2 — Aritmética Estrita em Centavos (`integer cents`):**
   - Todo valor monetário trafega no estado, no `localStorage`, no Firestore e nos motores de domínio como **inteiro representando centavos** (ex: `R$ 1.234,56` = `123456`).
   - Todas as operações passam por `src/utils/currency.ts` com proteção explícita contra `NaN`, `Infinity`, `-Infinity`, ponto flutuante não arredondado e `-0`.
   - A formatação para string BRL (`R$ 1.234,56`) ocorre **exclusivamente** na camada de exibição JSX.

3. **Regra 3 — Ocorrência Única de Parcelamento:**
   - Uma compra parcelada em `N` vezes gera **UM único registro mestre** (`InstallmentPurchase`).
   - Suas parcelas `1/N` até `N/N` são **projetadas virtualmente em memória** por `src/domain/occurrenceProjection.ts` a partir da data da compra e do `closingDay` do cartão de crédito.
   - **É proibido** duplicar uma compra parcelada como `N` documentos separados na coleção `transactions`.

4. **Regra 4 — Competência vs. Caixa nos Plantões Médicos:**
   - Um plantão com status `scheduled` (Agendado) ou `completed_pending` (Realizado / A Receber) compõe o calendário futuro, projeções de fluxo (`cashflowForecastEngine`) e o `Hospital Scoreboard`.
   - Esse plantão **NUNCA** infla o `SafeToSpend` líquido presente até ser conciliado explicitamente como `paid_reconciled`, momento em que:
     1. A receita líquida entra no caixa da conta bancária selecionada; e
     2. A alíquota tributária estimada é automaticamente segregada no `TaxReserveVault`.

5. **Regra 5 — Protocolo de Leitura e Atualização da Memória Viva:**
   - Antes de iniciar qualquer etapa do roadmap (Etapas 02 a 22), é obrigatório ler este `00_MASTER_INDEX.md` e os arquivos `.ai-docs/*.md` correspondentes ao domínio da etapa.
   - Ao concluir cada etapa com build e testes aprovados, atualizar o checklist na Seção 4 deste arquivo.

---

## 3. Arquitetura Completa de Pastas Planejada

```text
/
├── .ai-docs/                          # Memória viva arquitetural e invariantes (Etapa 01)
│   ├── 00_MASTER_INDEX.md
│   ├── 01_DESIGN_SYSTEM.md
│   ├── 02_MATH_INVARIANTS.md
│   ├── 03_ARCHITECTURE_STATE.md
│   ├── 04_FIREBASE_SECURITY.md
│   └── 05_UX_FLOWS_CLICKS.md
├── firestore.rules                    # Regras de segurança do Cloud Firestore
├── index.html                         # Entry HTML com fontes Fraunces & Plus Jakarta Sans
├── metadata.json                      # Metadados do aplicativo Juntô
└── src/
    ├── App.tsx                        # Raiz com providers, tema e rotas/telas
    ├── index.css                      # Tokens CSS (Obsidian Studio / Warm Paper) & Tailwind v4
    ├── main.tsx                       # Bootstrap React
    ├── types/
    │   └── finance.ts                 # Tipagem estrita completa do domínio (Strict Mode)
    ├── utils/
    │   ├── currency.ts                # Aritmética segura em centavos, formatBRL, parseBRL
    │   ├── dateUtils.ts               # Helpers de competência YYYY-MM, dias úteis, D+X
    │   └── nlpParser.ts               # Parser determinístico de linguagem natural (Omni-Input)
    ├── domain/                        # Motores 100% puros, sem React/DOM/Firebase
    │   ├── unifiedLedger.ts           # Livro-razão normalizado (caixa + faturas + transferências)
    │   ├── occurrenceProjection.ts    # Projeção virtual de parcelas 1/N..N/N e cortes de fatura
    │   ├── safeToSpendEngine.ts       # Liquidez verificável + memória de cálculo
    │   ├── rebalanceBudgetEngine.ts   # Orçamento com proveniência rastreável e soma constante
    │   ├── foodPacingEngine.ts        # Ritmo de gastos alimentares/variáveis e dia de esgotamento
    │   ├── creditDebitEngine.ts       # Tripartite, Teto, VPL, Fragmentação e Smart Spending Score
    │   ├── shiftsEngine.ts            # Ciclo de vida dos plantões e Hospital Scoreboard
    │   ├── taxShiftEngine.ts          # Cálculo tributário por regime e TaxReserveVault
    │   ├── careerCostEngine.ts        # Custos fixos da carreira médica e Break-Even
    │   ├── shieldEngine.ts            # Protocolo X (3 Potes), Meses Blindados e fases
    │   ├── partnerEqualizationEngine.ts # Rateio 50/50, proporcional ou customizado e acerto
    │   ├── calendarEngine.ts          # Fluxo diário no mês e detecção de Vales de Caixa
    │   ├── cashflowForecastEngine.ts  # Projeções macro de 3, 6, 12 e 24 meses
    │   ├── statementImport.ts         # Parser OFX/CSV e detector de duplicidades na triagem
    │   └── domainSelectors.ts         # FACHADA ÚNICA consumida pela UI
    ├── data/
    │   └── seedHouseholdData.ts       # Datasets realistas por ProfileMode para demo/testes
    ├── context/
    │   └── FinanceContext.tsx         # Split State/Dispatch + escrita otimista local-first
    ├── services/
    │   ├── localStore.ts              # Persistência imediata localStorage (<16ms)
    │   ├── firebaseClient.ts          # Inicialização condicional segura do SDK Firebase
    │   ├── v23Firestore.ts            # Camada de coleções tipadas do Firestore
    │   ├── entitySync.ts              # Fila de sincronização offline/online com retry
    │   ├── coupleSnapshot.ts          # Snapshot consolidado e convite do casal
    │   └── geminiService.ts           # Proxy seguro via /api/* para insights e chat contextual
    ├── screens/
    │   ├── OnboardingScreen.tsx       # Seleção de ProfileMode e configuração inicial
    │   ├── HomeScreen.tsx             # Cockpit Executivo (Regra dos 3 Blocos)
    │   ├── FlowHubScreen.tsx          # Extrato | Triagem | Calendário | Projeções 3-24m
    │   ├── CreditScreen.tsx           # Raio-X Tripartite, Teto, Score, Radar & Carnês
    │   ├── MedicalShiftsScreen.tsx    # Plantões, TaxReserveVault, Scoreboard & Break-Even
    │   └── WealthCoupleHub.tsx        # Protocolo X (3 Potes), Hub do Casal, Faculdade & Ajustes
    └── components/
        ├── ui/                        # Primitivos Tactile Pop-Bento & Assinatura
        │   ├── AppShell.tsx
        │   ├── FloatingPillDock.tsx
        │   ├── JuntoMascot.tsx
        │   ├── SegmentedArcGauge.tsx
        │   ├── StackedFolderCards.tsx
        │   ├── WeeklyPulseStrip.tsx
        │   ├── DisciplineHeatmap.tsx
        │   ├── PartnerMonogram.tsx
        │   ├── BentoCard.tsx
        │   └── SkeletonStates.tsx
        ├── cockpit/
        │   ├── SafeToSpendCard.tsx
        │   ├── FixedBillsFolderStack.tsx
        │   ├── CategoryBudgetsGrid.tsx
        │   └── FoodPacingCard.tsx
        ├── flow/
        │   ├── LedgerFeed.tsx
        │   ├── TriageDuplicatesBanner.tsx
        │   ├── CashflowCalendarGrid.tsx
        │   └── ForecastHorizonChart.tsx
        ├── credit/
        │   ├── InvoiceTripartitePanel.tsx
        │   ├── InstallmentCapHeroCard.tsx
        │   ├── SmartSpendingScoreCard.tsx
        │   └── InstallmentCarnetsList.tsx
        ├── medical/
        │   ├── ShiftsSummaryStrip.tsx
        │   ├── TaxReserveVaultCard.tsx
        │   ├── HospitalScoreboardCards.tsx
        │   └── CareerBreakEvenCard.tsx
        ├── wealth/
        │   ├── ShieldTankVisualizer.tsx
        │   ├── ThreePotsBento.tsx
        │   └── WealthCompassChart.tsx
        ├── couple/
        │   ├── PartnerEqualizationCard.tsx
        │   ├── CoupleAgreementsList.tsx
        │   └── CopilotWhatsAppButton.tsx
        ├── modals/
        │   ├── OmniQuickActionModal.tsx
        │   ├── SmartPurchaseSimulatorDrawer.tsx
        │   ├── RebalanceBudgetModal.tsx
        │   ├── ShiftReconcileModal.tsx
        │   ├── MarkToMarketPotModal.tsx
        │   ├── StatementImportModal.tsx
        │   └── AppearanceStudioModal.tsx
        └── ai/
            ├── AIPredictiveInsightsCard.tsx
            └── GeminiChatDrawer.tsx
```

---

## 4. Checklist Completo do Roadmap de 22 Etapas (7 Ondas)

### Onda 1 — Fundação, Tipagem & Casca Visual
- [x] **Etapa 01:** Gênese da Memória `.ai-docs/` (este arquivo e os 5 documentos irmãos)
- [x] **Etapa 02:** Tipagem Estrita (`src/types/finance.ts`) & Aritmética em Centavos (`src/utils/currency.ts`)
- [x] **Etapa 03:** AppShell, Temas Obsidian/Warm Paper & Dock Adaptativa (`FloatingPillDock`)

### Onda 2 — Núcleo Matemático Puro & Testes Unitários
- [x] **Etapa 04:** Motores de Livro-Razão (`unifiedLedger`), Parcelas Virtuais (`occurrenceProjection`) & Liquidez (`safeToSpendEngine`)
- [x] **Etapa 05:** Motores de Orçamento com Proveniência (`rebalanceBudgetEngine`) & Ritmo (`foodPacingEngine`)
- [ ] **Etapa 06:** Motor de Crédito Tripartite, Teto, VPL & Score (`creditDebitEngine`)
- [ ] **Etapa 07:** Motores Médicos (`shiftsEngine`, `taxShiftEngine`, `careerCostEngine`), Escudo (`shieldEngine`), Casal (`partnerEqualizationEngine`), Calendário (`calendarEngine`) & Previsão (`cashflowForecastEngine`)
- [ ] **Etapa 08:** Fachada Única `domainSelectors.ts` & Dataset Realista por Perfil (`seedHouseholdData.ts`)

### Onda 3 — Estado Reativo, Persistência Local-First & Firebase
- [ ] **Etapa 09:** `FinanceContext` Split (State/Dispatch), Local-First, Firebase (`v23Firestore`, `entitySync`, `coupleSnapshot`, `firestore.rules`) & Onboarding por Perfil

### Onda 4 — Telas Principais do Fluxo Diário
- [ ] **Etapa 10:** Cockpit Executivo (`HomeScreen`) Enxuto (Regra dos 3 Blocos na Primeira Dobra)
- [ ] **Etapa 11:** Omni-Input (`+`) com Parser de Linguagem Natural & Rateio Misto (`purchaseSplits`)
- [ ] **Etapa 12:** Hub de Fluxo (`FlowHubScreen`: Extrato, Triagem/Duplicidades, Calendário com Vale de Caixa & Projeções 3-24m)

### Onda 5 — Crédito, Renda Médica & Patrimônio
- [ ] **Etapa 13:** Módulo de Crédito (`CreditScreen`: Raio-X Tripartite, Teto de Parcelas, Score/Radar Unificado & Carnês)
- [ ] **Etapa 14:** Simulador VPL (`SmartPurchaseSimulatorDrawer`), Auditoria de Fatura & Antecipação de Parcelas
- [ ] **Etapa 15:** Plantões Médicos, Cofre Tributário, Hospital Scoreboard & Break-even (`MedicalShiftsScreen`)
- [ ] **Etapa 16:** Protocolo X (3 Potes), Hub do Casal Enxuto (Combinados + Modo Copiloto), Modo Faculdade & Ajustes (`WealthCoupleHub`)

### Onda 6 — Identidade Tactile Pop-Bento & Visualizações Assinatura
- [ ] **Etapa 17:** Biblioteca de Mascotes Geométricos Reativos (`<JuntôMascot />`)
- [ ] **Etapa 18:** Componentes Assinatura (`<SegmentedArcGauge />`, `<StackedFolderCards />`, `<WeeklyPulseStrip />`, `<DisciplineHeatmap />`)
- [ ] **Etapa 19:** Tanque Animado do Escudo (`ShieldTankVisualizer`) & Gráficos SVG Nativos
- [ ] **Etapa 20:** Appearance Studio & Polimento OLED / Warm Paper + Acessibilidade WCAG AA

### Onda 7 — Inteligência Assistiva & Auditoria Final
- [ ] **Etapa 21:** Importação Inteligente (`statementImport`) & Insights Preditivos (`AIPredictiveInsightsCard`)
- [ ] **Etapa 22:** Assistente Contextual (`GeminiChatDrawer`) & Auditoria Final das 10 Leis Invioláveis
