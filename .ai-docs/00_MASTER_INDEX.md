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

## 3. Arquitetura de Pastas Real & Planejada

```text
/
├── .ai-docs/                          # Memória viva arquitetural e invariantes (Etapas 01 & 8.5)
│   ├── 00_MASTER_INDEX.md
│   ├── 01_DESIGN_SYSTEM.md
│   ├── 02_MATH_INVARIANTS.md
│   ├── 03_ARCHITECTURE_STATE.md
│   ├── 04_FIREBASE_SECURITY.md
│   ├── 05_UX_FLOWS_CLICKS.md
│   ├── 06_ROADMAP_V2_MASTER.md
│   ├── 07_CADENCE_AND_BILLING_SPEC.md
│   ├── 08_LASTRO_AND_ORACLE_MATH.md
│   ├── 09_ROLLOVER_AND_CLOSING_SPEC.md
│   ├── 10_DECISION_AND_CHARTS_SPEC.md
│   ├── 11_DOPAMINE_PROTOCOL_SPEC.md
│   └── 12_REFINO_NAMING_PROTOCOL.md
├── .env.example                       # Variáveis VITE_FIREBASE_* e GEMINI_API_KEY
├── README.md                          # Documentação oficial de produto, invariantes, PWA e deploy
├── firestore.rules                    # Regras de segurança Cloud Firestore (Etapa 20)
├── index.html                         # Entry HTML PWA com viewport-fit=cover, Fraunces & Plus Jakarta Sans
├── metadata.json                      # Metadados oficiais do aplicativo Juntô
├── package.json
├── public/                            # Ativos PWA nativos (Etapa 22)
│   ├── icon.svg                       # Emblema vetorial Obsidian / Acid Lime / Cobalt
│   ├── manifest.webmanifest           # Web App Manifest com atalho ?action=omni
│   └── sw.js                          # Service Worker offline resiliente (junto-shell-v1)
├── tsconfig.json                      # TypeScript Strict Mode (`strict: true`, `noImplicitAny: true`)
├── vite.config.ts                     # Build es2022 com manualChunks e code-splitting
└── src/
    ├── App.tsx                        # Raiz com workspaces e hook de atalhos globais
    ├── index.css                      # Tokens Liquid Bento (Obsidian Studio / Warm Paper) & Tailwind v4
    ├── main.tsx                       # Bootstrap React protegido por AppErrorBoundary
    ├── types/
    │   └── finance.ts                 # Contrato único de tipagem estrita do domínio
    ├── utils/
    │   ├── currency.ts                # Aritmética segura em centavos, formatBRL, parseBRLInput
    │   └── currency.test.ts           # Autotestes unitários da camada monetária (`runCurrencySelfTests`)
    ├── data/
    │   └── seedHouseholdData.ts       # Datasets auditados (`medical_shift`, `couple_standard`, `college_mode`, `clean_slate`)
    ├── domain/                        # Motores 100% puros em centavos, zero React/DOM/Firebase
    │   ├── occurrenceProjection.ts    # Projeção virtual de parcelas 1/N..N/N e corte `closingDay`
    │   ├── unifiedLedger.ts           # Livro-razão normalizado, `PurchaseSplit` e `ViewScope`
    │   ├── safeToSpendEngine.ts       # Liquidez verificável + memória de cálculo
    │   ├── rebalanceBudgetEngine.ts   # Orçamento com proveniência rastreável e soma constante
    │   ├── foodPacingEngine.ts        # Ritmo de gastos variáveis e estado do mascote
    │   ├── creditDebitEngine.ts       # Tripartite, Teto 12m, VPL, Score, Fragmentação & Antecipação
    │   ├── taxShiftEngine.ts          # Retenção tributária por regime médico
    │   ├── shiftsEngine.ts            # Ciclo de vida dos plantões e Hospital Scoreboard
    │   ├── careerCostEngine.ts        # Custos fixos da carreira médica e Break-Even
    │   ├── shieldEngine.ts            # Protocolo X (3 Potes), Meses Blindados e WindfallRouter
    │   ├── partnerEqualizationEngine.ts # Rateio bilateral e resumo WhatsApp Modo Copiloto
    │   ├── calendarEngine.ts          # Fluxo diário no mês e detecção de Vales de Caixa
    │   ├── cashflowForecastEngine.ts  # Projeções macro de 3, 6, 12 e 24 meses
    │   ├── omniInputParser.ts         # Parser NLP em português puro do Omni-Input (+)
    │   ├── flowLedgerHelpers.ts       # Filtros, agrupamento diário Soma Zero e alívio de parcelas
    │   ├── creditMedicalHelpers.ts    # Helpers puros de Crédito & Carreira Médica (Etapas 13–14)
    │   ├── wealthCoupleHelpers.ts     # Helpers puros de Patrimônio Protocolo X & Casal (Etapas 15–16)
    │   ├── statementImportParser.ts   # Parser puro CSV/OFX/JSON, parcelas e deduplicação automática (Etapa 17)
    │   ├── microenvironmentConfig.ts  # Matriz declarativa ALFA x EIXO (4 Super-Abas x 16 Blocos + KPIs vivos) (Etapa V2-04 & V2-16)
    │   ├── recurringEngine.ts         # Motor de recorrências, Lei #11 (idempotência) & anomalias > 20% (Etapa V2-05)
    │   ├── cardCycleEngine.ts         # Radar de ciclo de cartão, fôlego financeiro & Lei #12 (Etapa V2-06)
    │   ├── wealthProjectionEngine.ts  # Juros compostos reais (Cents + bps), deflação IPCA & Lei #14 D+0/D+1 (Etapa V2-07)
    │   ├── rolloverAndReconciliationEngine.ts # Elasticidade 60/30/10, Carregamento e Reconciliação em 1 Toque (Etapa V2-10)
    │   ├── decisionCatalogData.ts     # Catálogo pré-calibrado de 20 itens em 5 grupos do Protocolo DECISÃO (Etapa V2-11)
    │   ├── decisionEngine.ts          # Custeio Carimbado (Lei #19), Arena 3 Caminhos, Mesada & Quarentena 48h (Etapa V2-11)
    │   ├── monthlyClosingEngine.ts    # Protocolo FECHAMENTO: Ritual do Café em 7 Atos & Selo Idempotente (Etapa V2-12)
    │   ├── whatIfSandboxEngine.ts     # DELTA x ORÁCULO: Laboratório Sandbox 'E Se?' isolado em memória (Etapa V2-13)
    │   ├── runtimeInvariantAudit.ts   # Auditor em tempo real das 20 Leis Invioláveis (Etapa V2-13)
    │   ├── domainSelectors.ts         # FACHADA ÚNICA consumida pela UI e Contexto
    │   ├── phase4.selftest.ts         # Autotestes Etapa 04
    │   ├── phase5.selftest.ts         # Autotestes Etapa 05
    │   ├── phase6.selftest.ts         # Autotestes Etapa 06
    │   ├── phase7.selftest.ts         # Autotestes Etapa 07
    │   ├── phase8.selftest.ts         # Autotestes Etapa 08 & Regressão Onda 2
    │   ├── phase9.selftest.ts         # Autotestes Etapa 09 (Parser NLP do Omni-Input)
    │   ├── flowLedgerHelpers.test.ts  # Autotestes Etapa 12 (Agrupamento Soma Zero & Filtros)
    │   ├── creditMedicalHelpers.selftest.ts # Autotestes Etapas 13 & 14 (Crédito & Carreira Médica)
    │   ├── wealthCoupleHelpers.selftest.ts  # Autotestes Etapas 15 & 16 (Patrimônio & Hub do Casal)
    │   ├── statementImportParser.selftest.ts # Autotestes Etapa 17 & V2-06 (OFX, CSV, Duplicidades & Regras Aprendidas)
    │   ├── microenvironmentConfig.selftest.ts # Autotestes Etapa V2-04 & V2-16 (Microambientes EIXO 4x16)
    │   ├── recurringEngine.selftest.ts        # Autotestes Etapa V2-05 (Recorrências, Lei #11 & Anomalias)
    │   ├── cardCycleEngine.selftest.ts        # Autotestes Etapa V2-06 (Radar de Ciclo de Cartão & Lei #12)
    │   ├── wealthProjectionEngine.selftest.ts # Autotestes Etapa V2-07 (Juros Compostos Reais & Liquidez Escudo)
    │   ├── oracleEngines.selftest.ts        # Autotestes Etapa V2-09 (Oráculo Fiscal Híbrido & VPL 2.0)
    │   ├── rolloverEngine.selftest.ts       # Autotestes Etapa V2-10 (ROLLOVER, Leis #17 e #18)
    │   ├── decisionEngine.selftest.ts       # Autotestes Etapa V2-11 (DECISÃO, Catálogo 20 Itens & Lei #19)
    │   ├── monthlyClosingEngine.selftest.ts # Autotestes Etapa V2-12 (FECHAMENTO, Ritual 7 Atos & Lei #20)
    │   ├── whatIfSandboxEngine.selftest.ts  # Autotestes Etapa V2-13 (Sandbox 'E Se?' & Lei #16)
    │   ├── reactiveV2Layer.selftest.ts      # Autotestes Etapas V2-14 & V2-15 (Onda V2-3)
    │   ├── commandLauncherSearch.ts         # Catálogo puro & busca semântica do Command Launcher (Etapa V2-16)
    │   ├── motionAndLauncher.selftest.ts    # Autotestes Etapa V2-16 (Navegação 2 Níveis, Launcher Bento 2x2 & Round-Trip V2.2)
    │   ├── cockpitFluxoScenarios.selftest.ts # Autotestes Etapa V2-17 (Cenários reais Cockpit + Fluxo, Desacoplamento & Lei #11/#12/#15/#17/#18)
    │   ├── patrimonioCasalSettingsScenarios.selftest.ts # Autotestes Etapa V2-18 (Pirâmide 3 Potes, Lei #13/#14/#16/#19, Quarentena 48h & Settings)
    │   ├── refinoCopyContract.selftest.ts     # Autotestes Etapa V2-19 (Protocolo Refino, Orçamento 390px, Sinônimos ⌘K & Isolamento)
    │   ├── dopamineDirector.ts                # Motor puro do Protocolo Dopamina Cinematográfico (Etapa V2-20)
    │   ├── dopamineDirector.selftest.ts       # Autotestes Etapa V2-20 (Tiers 0–3, Cooldown 24h, Trava Ética & Grace Window ISO)
    │   ├── fireExecutionViewHelpers.ts      # Radar ±5 p.p., Edição 100%, Zero-IR & Saques (Etapa V2-30)
    │   ├── fireExecutionAndWithdrawalUi.selftest.ts # Suíte #37 (V2-30)
    │   ├── fireWhatIfSandboxHelpers.ts      # Sandbox "E se? FIRE" (__fire_whatif_) (Etapa V2-31)
    │   ├── fireWhatIfSandbox.selftest.ts    # Suíte #38 (V2-31)
    │   ├── cinemaVaultHelpers.ts            # Cofre isolado Tier 3 (`junto_cinema_vault_v1`) & 7 marcos (Etapa V2-32)
    │   ├── cinemaVaultAndTier3.selftest.ts  # Suíte #39 (V2-32)
    │   ├── flowChartsViewHelpers.ts         # Primitivas SVG puras & adaptadores de Fluxo (Etapa V2-33)
    │   ├── flowChartsViewHelpers.selftest.ts # Suíte #40 (V2-33)
    │   ├── wealthAndFireChartsHelpers.ts    # Helpers SVG puros de rosca fina, snapshots e curva Fisher (Etapa V2-34)
    │   ├── wealthAndFireChartsHelpers.selftest.ts # Suíte #41 (V2-34)
    │   ├── copilotContextAndGuardrails.ts   # Snapshot sanitizado sem PII, Refino & guardrails CVM (Etapa V2-35)
    │   ├── copilotContextAndGuardrails.selftest.ts # Suíte #42 (V2-35)
    │   └── runAllSelfTests.ts               # Suíte unificada de regressão (`runAllJuntoSelfTests` — 42 suítes)
    ├── services/                      # Persistência Local-First, Firebase opcional e Consultor IA
    │   ├── storagePersistence.ts      # localStorage versionado (`junto_os_snapshot_v1`), export/import JSON com checksum & stripUndefinedDeep
    │   ├── firebaseAdapter.ts         # CloudSyncAdapter com fila offline (`junto_os_offline_queue_v1`), LWW & buildFirestoreHouseholdPayload
    │   ├── securityResilience.test.ts # Autotestes de checksum, backup e fila offline (Etapa 20)
    │   └── geminiAdvisorService.ts    # Copiloto Juntô sanitizado (V2-35) + fallback determinístico offline local
    ├── hooks/
    │   ├── useAnimatedPresence.ts     # Hook Camada 1 (entering/entered/exiting + prefers-reduced-motion) (Etapa V2-16)
    │   └── useKeyboardShortcuts.ts    # Gerenciador global de atalhos (1..4 Super-Abas, Cmd/Ctrl+K + Escape em cascata) (Etapa 19 & V2-16)
    ├── context/
    │   └── FinanceContext.tsx         # Split contexts (`Data`, `UIState`, `Actions`) + Navegação 2 Níveis (`hub/module/settings`) + Undo stack
    └── components/
        ├── ui/                        # Primitivos Liquid Bento & Navegação 2 Níveis (Etapas 03, 10, 18.5 & V2-16)
        │   ├── AppShell.tsx
        │   ├── CommandLauncherModal.tsx # Command Launcher silencioso via ⌘K + Busca Semântica + 6 Ações Rápidas (Etapa V2-16)
        │   ├── FloatingPillDock.tsx     # Sidebar Desktop Descritiva (`w-[272px]`) + Dock Tablet/Mobile sem truncar "Patrimônio" (Etapa V2-16)
        │   ├── GlobalHeader.tsx         # Breadcrumb contextual + Seletor Temporal + Engrenagem Mobile (sem lupa concorrente) (Etapa V2-16)
        │   ├── JuntoLogo.tsx
        │   ├── PartnerMonogram.tsx
        │   ├── SubModuleContextBar.tsx  # Barra superior `← SuperAba` + pílulas irmãs roláveis (Etapa V2-16)
        │   └── SuperTabHubScreen.tsx    # Tela intermediária colorida 2x2 com KPIs vivos e atalhos contextuais (Etapa V2-16 & V2-17)
        ├── shared/                    # Biblioteca Pop-Bento compartilhada (Etapas 10, 19, 20 & V2-17)
        │   ├── AppErrorBoundary.tsx
        │   ├── BentoCard.tsx
        │   ├── JuntoMascot.tsx
        │   ├── KeyboardShortcutsModal.tsx
        │   ├── NotificationDrawer.tsx
        │   ├── QuickBridgeModals.tsx    # Modais leves de ponte V2 (Fechamento, "E Se?" e Reconciliação guardada) (Etapa V2-17)
        │   ├── StatPill.tsx
        │   ├── SystemDiagnosticsModal.tsx # Painel ao vivo 20 Leis + 25 Suítes + Telemetria (Etapa 21 & V2-18)
        │   └── ToastFeedback.tsx
        ├── omni/                      # Lançamento universal inteligente (Etapa 10)
        │   └── OmniInputDrawer.tsx
        ├── cockpit/                   # Super-Aba Cockpit — 4 Blocos Fatiados (Etapas 11 & V2-17)
        │   ├── CockpitScreen.tsx
        │   ├── FixedCommitmentsView.tsx # Compromissos Fixos, Recorrências Pendentes & Faturas por Urgência (Etapa V2-17)
        │   ├── FoodPacingCard.tsx
        │   ├── PacingDetailView.tsx     # Ritmo de Gastos, Isolamento Front-Loaded 01–10 & Razão Variável (Etapa V2-17)
        │   ├── ProtectedCommitmentsCard.tsx
        │   ├── SafeToSpendDetailView.tsx # Memória de Cálculo Auditável, Honesty Box Médica & Ações 1-Toque (Etapa V2-17)
        │   └── SafeToSpendHeroCard.tsx
        ├── credit/                    # Módulo de Crédito, Ciclo Hoje, Teto 12m, VPL & Carnês (Etapas 13 & V2-17)
        │   ├── BestCardTodayCard.tsx    # Radar de Ciclo & Melhor Cartão Hoje conectado a cardCycleEngine (Lei #12) (Etapa V2-17)
        │   ├── CreditHealthAndInstallments.tsx
        │   ├── CreditScreen.tsx
        │   ├── InstallmentCapGauge.tsx
        │   ├── InvoiceTripartiteCard.tsx
        │   └── PurchaseSimulatorModal.tsx
        ├── medical/                   # Módulo Médico 100% Desacoplado de Patrimônio (Etapas 14 & V2-17)
        │   ├── CareerBreakEvenCard.tsx
        │   ├── HospitalScoreboardCard.tsx
        │   ├── MedicalCareerScreen.tsx
        │   ├── ShiftsReceivablesBoard.tsx
        │   └── TaxRegimeAndVaultCard.tsx # Oráculo Híbrido PF/PJ (Fator R, RBT12, Livro-Caixa) conectado a taxShiftEngine v2
        ├── couple/                    # Hub do Casal Puro — Rateio, Mesada/Burn Gauge, Decidir Compra & 'E Se?' (Etapas 16 & V2-18)
        │   ├── CopilotWhatsAppCard.tsx
        │   ├── CoupleAgreementsBoard.tsx
        │   ├── CoupleAgreementsView.tsx # Termômetro da Mesada (Lei #19) + Combinados do Casal (Etapa V2-18)
        │   ├── CoupleHubScreen.tsx    # 123 linhas, zero HouseholdSettingsPanel (Etapa V2-18)
        │   ├── CoupleSyncView.tsx     # Equalização bilateral, Copiloto WhatsApp & modo solo (Etapa V2-18)
        │   ├── DecisionEntryView.tsx  # Catálogo 20 itens, regra 1x, Quarentena 48h & VPL (Etapa V2-18)
        │   ├── HouseholdSettingsPanel.tsx # Consumido exclusivamente pela rota SettingsScreen.tsx (Etapa V2-18)
        │   ├── PartnerEqualizationCard.tsx
        │   └── WhatIfEntryView.tsx    # Laboratório Sandbox 'E Se?' isolado em memória (Lei #16) (Etapa V2-18)
        ├── settings/                  # Central Utilitária de Ajustes & Saúde (Etapa V2-18)
        │   └── SettingsScreen.tsx     # 466 linhas, 4 abas (Casa, Aparência, Cadência & Bancos, Saúde & Dados)
        ├── flow/                      # Super-Aba Fluxo — Extrato, Contas Fixas, Elasticidade 60/30/10 & Saldo Real (Etapas 12 & V2-17)
        │   ├── AccountReconciliationPanel.tsx # Reconciliação Bancária Auditada em 1 Toque & Precisão 90d (Lei #17)
        │   ├── CashflowCalendarForecast.tsx
        │   ├── CategoryBudgetsPanel.tsx
        │   ├── ElasticityRolloverPanel.tsx # Elasticidade 60/30/10 (Teto vs. Chão >=10%), Front-Loaded & Carryover (Lei #18)
        │   ├── FlowHubScreen.tsx
        │   ├── QuickRebalanceModal.tsx
        │   ├── RecurringRulesManagerPanel.tsx # CRUD Recorrências, Materialização Idempotente & Anomalias >20% (Lei #11)
        │   ├── ReinforcementProvenanceBar.tsx
        │   └── UnifiedLedgerList.tsx
        ├── import/                    # Importação Inteligente de Extratos CSV / OFX (Etapa 17)
        │   └── StatementImportModal.tsx
        ├── onboarding/                # Tour Guiado e Setup Rápido por Perfil (Etapa 17)
        │   └── OnboardingWizardModal.tsx
        ├── ai/                        # Consultor Financeiro Contextual Gemini (Etapa 18)
        │   └── GeminiAdvisorDrawer.tsx
        └── wealth/                    # Patrimônio & Protocolo X: Pirâmide 3 Potes, Escudo D+0, Juros Reais & Sobras (Etapas 15 & V2-18)
            ├── PotMovementModal.tsx   # Aceita initialAmountCents para depósito 1-toque do Roteador (Etapa V2-18)
            ├── ShieldDetailView.tsx   # Escudo D+0, alerta Lei #14 & memória de cálculo auditável (Etapa V2-18)
            ├── ShieldTankHeroCard.tsx
            ├── ThreePotsGrid.tsx      # Pirâmide 2 níveis + editor inline de liquidez/taxas & CRUD Sonhos (Etapa V2-18)
            ├── WealthProjectionsView.tsx # Juros compostos reais (Cents + bps, barras CSS puras) (Etapa V2-18)
            ├── WealthProtocolXScreen.tsx # 254 linhas, Truth Strip no topo, zero Plantões Médicos (Etapa V2-18)
            ├── WindfallRouterCard.tsx # Copy adaptado por profileMode (Etapa V2-18)
            └── WindfallRouterView.tsx # Roteador de sobras exato em centavos + depósito 1-toque (Etapa V2-18)
```

---

## 4. Checklist Completo do Roadmap de 22 Etapas (7 Ondas)

### Onda 1 — Fundação, Tipagem & Casca Visual
- [x] **Etapa 01 — Gênese da Memória `.ai-docs/`** (os 6 documentos arquiteturais fundadores)
- [x] **Etapa 02 — Tipagem Estrita (`src/types/finance.ts`) & Aritmética em Centavos (`src/utils/currency.ts`)**
- [x] **Etapa 03 — AppShell, Temas Pop-Bento (`obsidian_dark` / `warm_paper_light`) & Dock Adaptativa (`FloatingPillDock`)**

### Onda 2 — Núcleo Matemático Puro & Testes Unitários
- [x] **Etapa 04 — Motores Base: Parcelas Virtuais (`occurrenceProjection.ts`), Livro-Razão Unificado (`unifiedLedger.ts`) & Safe-to-Spend (`safeToSpendEngine.ts`)**
- [x] **Etapa 05 — Motores de Orçamento com Proveniência (`rebalanceBudgetEngine.ts`) & Ritmo de Alimentação (`foodPacingEngine.ts`)**
- [x] **Etapa 06 — Motores de Crédito Tripartite, Teto de Parcelas, VPL & Score Unificado (`creditDebitEngine.ts`)**
- [x] **Etapa 07 — Motores Médicos (`shiftsEngine.ts`, `taxShiftEngine.ts`, `careerCostEngine.ts`), Protocolo X (`shieldEngine.ts`), Equalização do Casal (`partnerEqualizationEngine.ts`), Calendário (`calendarEngine.ts`) & Previsão (`cashflowForecastEngine.ts`)**
- [x] **Etapa 08 — Fachada Única `domainSelectors.ts` & Seeds por Perfil (`seedHouseholdData.ts`)**
- [x] **Etapa 8.5 — Checkpoint de Sincronia `.ai-docs/`, Suíte Unificada de Regressão (`runAllSelfTests.ts`) & Preparação Onda 3**

### Onda 3 — Estado Reativo, Persistência Local-First & Firebase
- [x] **Etapa 09:** `FinanceContext` Split (`FinanceDataContext`, `UIStateContext`, `FinanceActionsContext`), Persistência Local-First (`storagePersistence.ts`), Adaptador Firebase Seguro (`firebaseAdapter.ts`) & Parser NLP do Omni-Input (`omniInputParser.ts`)

### Onda 4 — Telas Principais do Fluxo Diário
- [x] **Etapa 10:** Biblioteca Pop-Bento Compartilhada (`JuntoMascot`, `BentoCard`, `StatPill`, `ToastFeedback`, `NotificationDrawer`), Drawer Universal `Omni-Input (+)` com Simulação `1x–24x` e `PurchaseSplit`, & Shell Integrado ao `FinanceContext`
- [x] **Etapa 11:** Cockpit Executivo (`CockpitScreen`) Completo (Regra dos 3 Blocos na Primeira Dobra, Memória de Cálculo, Ritmo de Gastos & Compromissos Protegidos)
- [x] **Etapa 12:** Hub de Fluxo (`FlowHubScreen`: Extrato Unificado com Triagem/Duplicidades, Orçamentos com Proveniência e Remanejamento, Calendário com Vale de Caixa & Projeções 3–24m)

### Onda 5 — Crédito, Renda Médica & Patrimônio
- [x] **Etapa 13:** Módulo de Crédito Completo (`CreditScreen`: Raio-X Tripartite da Fatura, Termômetro de Teto de Parcelas + Horizonte 12m, Simulador Inteligente VPL vs. À Vista, Score de Uso Inteligente com Radar de Fragmentação & Antecipação de Carnês)
- [x] **Etapa 14:** Módulo Médico — Plantões, Impostos & Carreira (`MedicalCareerScreen`: Competência vs. Caixa com conciliação 1 clique, `HospitalScoreboardCard` D+X/Glosas, Break-Even de Custos de Carreira & Cofre Tributário / Regime Fiscal)
- [x] **Etapa 15:** Protocolo X Completo (`WealthProtocolXScreen`: Escudo Patrimonial, Sonhos & Metas, Liberdade, `WindfallRouterCard` e Modal de Aportes/Resgates/Marcação a Mercado)
- [x] **Etapa 16:** Hub do Casal Completo (`CoupleHubScreen`: Equalização bilateral com acerto 1 clique, Combinados com histórico, Modo Copiloto WhatsApp, Perfis & Ajustes Local-First)

### Onda 6 — Onboarding, Importação Inteligente, Consultor IA & Acabamento Visual
- [x] **Etapa 17:** Onboarding Guiado (`OnboardingWizardModal`) & Importação Inteligente de Extratos/Faturas CSV / OFX / JSON (`statementImportParser.ts`, `StatementImportModal`) com deduplicação automática
- [x] **Etapa 18:** Consultor Financeiro Contextual Gemini (`geminiAdvisorService.ts`, `GeminiAdvisorDrawer`) conectado ao `FullAppDomainSnapshot` com fallback determinístico offline
- [x] **Etapa 18.5 — Protocolo Liquid Bento (Multi-Device Glass Dock para Smartphone/Tablet/Desktop, Hierarquia Cromática Emerald/Coral & Elevação Zenital de Cards)**
- [x] **Etapa 19:** Atalhos de Teclado Globais (`useKeyboardShortcuts`, `KeyboardShortcutsModal`), Acessibilidade WCAG AA (alvos `>= 44x44px`, Escape em cascata & `--text-coral` AA)
- [x] **Etapa 20:** Hardening de Segurança & Resiliência (`firestore.rules`, Checksum FNV-1a em Backup JSON, Fila Offline `junto_os_offline_queue_v1`, LWW & `AppErrorBoundary`)

### Onda 7 — Auditoria Final & Hardening
- [x] **Etapa 21:** Auditoria Final de Regressão Matemática (`runAllJuntoSelfTests` 12/12), Invariantes em Tempo Real (`runtimeInvariantAudit.ts`), Diagnóstico (`SystemDiagnosticsModal`) & Code-Splitting (`React.lazy`)
- [x] **Etapa 22:** Build de Produção (`es2022` + `manualChunks`), PWA Completo (`manifest.webmanifest`, `sw.js`, `icon.svg`, `?action=omni`) & Documentação Oficial (`README.md`)

---

> **Status Oficial V1:** `PROJETO JUNTÔ V1 — 100% DAS ETAPAS DO ROADMAP CONCLUÍDAS E AUDITADAS (10/10 Leis, 12/12 Suítes, 99 Asserções)`

---

## 5. Documentação Oficial (`.ai-docs/`) & Roadmap V2 — Status Atual

| Documento | Escopo Principal | Versão / Papel |
| :--- | :--- | :--- |
| `00_MASTER_INDEX.md` | Índice mestre, regras de ouro e status geral V1 → V2 | V1 + V2 (Memória Central) |
| `01_DESIGN_SYSTEM.md` | Identidade Tactile Pop-Bento, Liquid Bento e Super-Abas V2 | V1 + V2 (`ALFA × EIXO`) |
| `02_MATH_INVARIANTS.md` | Leis Invioláveis #1–#10 (V1) e expansão #11–#20 (V2.2) | V1 + V2.2 (Núcleo Puro) |
| `03_ARCHITECTURE_STATE.md` | Contratos `src/types/finance.ts`, Contextos e Evolução V2.2 | V1 + V2.2 (`FinanceContext`) |
| `04_FIREBASE_SECURITY.md` | Local-First, fila offline e `/firestore.rules` | V1 (Auditado) |
| `05_UX_FLOWS_CLICKS.md` | Navegação, 3 Blocos e Fluxos da V2.2 (Launcher, ROLLOVER, DECISÃO, FECHAMENTO) | V1 + V2.2 (`UX/Cliques`) |
| `06_ROADMAP_V2_MASTER.md` | Matriz dos **14 Protocolos**, Auditoria V1/MiroFish e **29 Etapas V2.2** | **V2.2 (Documento Mestre)** |
| `07_CADENCE_AND_BILLING_SPEC.md` | Recorrências, Anomalias `>20%`, Ciclo de Cartão e Importação Aprendida | **V2 (`BETA × CADÊNCIA`)** |
| `08_LASTRO_AND_ORACLE_MATH.md` | Juros Compostos Reais (`bps`), Liquidez `D+0`, Fiscal PF/PJ, VPL 2.0 e Sandbox | **V2 (`GAMA × LASTRO` & `DELTA × ORÁCULO`)** |
| `09_ROLLOVER_AND_CLOSING_SPEC.md` | Elasticidade `60/30/10`, Reconciliação em 1 Toque e Ritual do Café em 7 Atos | **V2.2 (`ROLLOVER` & `FECHAMENTO`)** |
| `10_DECISION_AND_CHARTS_SPEC.md` | Custeio Carimbado na Mesada, Arena 3 Caminhos, Catálogo 20 Itens & Primitivas SVG Puras | **V2.6 (`DECISÃO` & `GRÁFICOS` Lotes 1–2)** |
| `11_DOPAMINE_PROTOCOL_SPEC.md` | 5 Leis Éticas, Tiers 0–3, Cooldown 24h, Grace Window ISO, Cutscenes & Sala de Cinema | **V2.6 (`DOPAMINA` Completo)** |
| `12_REFINO_NAMING_PROTOCOL.md` | Voz Oficial Juntô, Dicionário Antes → Depois, Orçamento `390px`, Sinônimos `⌘K` & Copiloto CVM | **V2.6 (`REFINO`)** |
| `13_FIRE_INDEPENDENCE_PROTOCOL.md` | Filosofia, glossário, contrato matemático `V2-26`, 5 marcos, curva Fisher SVG, CVM & Sandbox `__fire_whatif_` | **V2.6 (`FIRE` — Concluído)** |
| `14_FIRE_PORTFOLIO_EXECUTION_PROTOCOL.md` | Preset 4 ETFs `10000 bps`, rosca fina SVG, snapshots anuais, Fiscal BR dez/2026, Radar `±5 p.p.`, `Zero-IR`, `Saques`, backup & CVM | **V2.6 (`CARTEIRA` — Concluído)** |
| `15_RELEASE_1_0_CHECKLIST.md` | Checklist oficial de lançamento Juntô v1.0.0, segurança, PWA offline, A11y e rollback | **V2.8 (`SELO 1.0` — Concluído)** |
| `16_ROADMAP_V3_MASTER.md` | Fronteira fechada V3, Dicionário Refino, 12 Regras (`V3-01..V3-12`), 15 Rodadas (`V3-01..V3-17`) & Protocolos `24+` | **V3 (`v1.0.1` — Em Execução)** |

### Roadmap V2.2 — Status Atual
Acompanhe o plano completo de **7 Ondas e 29 Etapas** em **`.ai-docs/06_ROADMAP_V2_MASTER.md`**:
- [x] **Etapa V2-01 — Governança Documental, Matriz dos Protocolos & Contratos Formais da V2** *(Concluída)*
- [x] **Etapa V2-02 — Esqueleto Completo de Tipos V2 (`src/types/finance.ts`)** *(Concluída)*
- [x] **Etapa V2-03 — Seeds Multi-Perfil V2 & Migração Segura V1 → V2 (`migrateSnapshotToV2`, `schemaVersion: 2`)** *(Concluída — Onda V2-1 encerrada)*
- [x] **Etapas V2-04 & V2-05 — Matriz de Microambientes (`ALFA × EIXO`) & Motor Puro de Recorrências/Anomalias (`BETA × CADÊNCIA`)** *(Concluídas)*
- [x] **Etapas V2-06 & V2-07 — Radar de Ciclo de Cartão, Memória de Importação & Motor de Juros Compostos Reais** *(Concluídas)*
- [x] **Etapas V2-08 & V2-09 — Consolidação V2.2 (`09_`, `10_`, Leis #17–#20, Tipos/Seeds/Migração ROLLOVER/DECISÃO/FECHAMENTO) & Oráculo Fiscal Híbrido PF/PJ + VPL 2.0 (`17/17` suítes)** *(Concluídas)*
- [x] **Etapas V2-10 & V2-11 — Motores Puros dos Protocolos ROLLOVER (`rolloverAndReconciliationEngine.ts`) e DECISÃO (`decisionCatalogData.ts` + `decisionEngine.ts` com Catálogo Rápido de 20 Itens — `19/19` suítes)** *(Concluídas)*
- [x] **Etapas V2-12 & V2-13 — Protocolo FECHAMENTO (`monthlyClosingEngine.ts`), Laboratório Sandbox "E Se?" (`whatIfSandboxEngine.ts`) & Auditoria Live das 20 Leis (`runtimeInvariantAudit.ts` — `21/21` suítes)** *(Concluídas — Onda V2-2B 100% encerrada)*
- [x] **Etapas V2-14 & V2-15 — Expansão da Fachada `domainSelectors.ts` V2.2 & Evolução do Estado Reativo `FinanceContext.tsx` (`22/22` suítes — Onda V2-3 encerrada)** *(Concluídas)*
- [x] **Etapa V2-16 (Nova Revisão Definitiva) — Arquitetura de Informação 2 Níveis (`Cockpit`, `Fluxo`, `Patrimônio`, `Casal`), Hub Colorido 2x2 (`SuperTabHubScreen`), Sidebar Desktop Descritiva (`272px`), Barra de Contexto (`SubModuleContextBar`), `Ajustes & Saúde` Utilitário & Remoção da Lupa Concorrente (`23/23` suítes)** *(Concluída)*
- [x] **Etapa V2-17 — Onda V2-4: Fatiamento Profundo dos 4 Blocos de `Cockpit` + 4 Blocos de `Fluxo` (Recorrências, Melhor Cartão Hoje, Elasticidade 60/30/10, Rollover, Reconciliação Bancária Auditada & Fiscal PF/PJ), Desacoplamento Total de `Plantões` fora de `Patrimônio`, Enxugamento de `App.tsx` (`QuickBridgeModals.tsx`) & Suíte #24 (`24/24` suítes, `194` asserções, `20/20` Leis)** *(Concluída)*
- [x] **Etapa V2-18 — Onda V2-4: `Patrimônio` Piramidal (3 Potes + Escudo D+0 + Juros Reais + Roteador), `Casal` Puro (Rateio, Burn Gauge Lei #19, Decidir Compra & Quarentena 48h, Sandbox 'E Se?' Lei #16), Central `SettingsScreen.tsx` & Suíte #25 (`25/25` suítes, `207` asserções, `20/20` Leis)** *(Concluída — Onda V2-4 100% encerrada)*
- [x] **Etapa V2-19 — Protocolo Refino: Voz Oficial Juntô, Dicionário Dupla Camada, Orçamento Mobile `390px`, Sinônimos Ocultos no `⌘K` & Suíte #26 (`26/26`)** *(Concluída em `2026-12-19`)*
- [x] **Etapa V2-20 — Protocolo Dopamina Cinematográfico (Núcleo Puro): `dopamine.ts`, `dopamineDirector.ts`, Preferências Persistidas, Bancada `Dopamina` no Diagnóstico & Suíte #27 (`27/27`, `222` asserções, `20/20` Leis)** *(Concluída em `2026-12-19`)*
- [x] **Etapa V2-21 — Protocolo Dopamina Cinematográfico (Tiers 0, 1 e 2): `softFoleyAudio.ts`, `dopamineMotionHelpers.ts`, `LivingMeshCanvas`, `AnimatedNumberRoll`, `JuntoMascot` (6 humores), `DopamineStageProvider`, gatilhos reais, `Testar som` & `Seu Ritmo Positivo` em Ajustes, Suíte #28 (`28/28`)** *(Concluída em `2026-12-19`)*
- [x] **Etapa V2-22 — Arena Decisão (3 Caminhos Lado a Lado) & Ciclo Completo `"Deixar Esfriar (48h)"`: `decisionArenaHelpers.ts`, modularização de `DecisionEntryView.tsx` em `src/components/couple/decision/`, idempotência real sem dinheiro fantasma, ponte `"Mandar pro Escudo"` & Suíte #29 (`29/29` suítes, `245` asserções, `20/20` Leis)** *(Concluída em `2026-12-19`)*
- [x] **Etapa V2-23 — Simulador `"E Se?"` do Mês & Casal: `whatIfWorkbenchHelpers.ts`, modularização de `WhatIfEntryView.tsx` em `src/components/couple/whatif/`, isolamento `__whatif_` (Lei #16), presets por `ProfileMode`, até 3 rascunhos locais (`junto_whatif_drafts_v1`), pontes conscientes & Suíte #30 (`30/30`)** *(Concluída em `2026-12-20`)*
- [x] **Etapa V2-24 — Ritual do Café em 7 Atos: `coffeeRitualHelpers.ts`, `src/components/couple/closing/`, janela oficial dias 25–5 + `Modo Prévia`, clima `coffee_ritual`, intenção sanitizada (`<= 140`), selo idempotente `MONTHLY_CLOSING_COMPLETED`, carta WhatsApp, histórico de temporadas, correções de auditoria (`ToastFeedback` + `FixedCommitmentsView`) & Suíte #31 (`31/31` suítes, `261` asserções, `20/20` Leis em todos os 4 seeds)** *(Concluída em `2026-12-20`)*
- [x] **Etapa V2-25 — Esqueleto Estrutural FIRE & Carteira (`2026-12-20`):** Docs `13_` e `14_`, `src/types/fire.ts`, `firePortfolioDefaults.ts` (preset 4 ETFs `45/25/15/15` zerado, fiscal BR 2026), `fireBackupSchema.ts` (JSON seguro + CSV anti-injection), `fireStoragePersistence.ts` (`junto_fire_portfolio_v1`), `FirePortfolioContext.tsx` isolado (`+0 B` em `FinanceContext.tsx`), Hub `Patrimônio` `2×2` (`Escudo · 3 Potes · Liberdade · Carteira`), `FireFreedomEntryView`, `FirePortfolioEntryView`, sinônimos `⌘K`, **Leis #21–#26** & **Suíte #32 (`32/32`, `26/26`)** *(Concluída em `2026-12-20`)*
- [x] **Etapa V2-26 — Motor Matemático P13 (`fireIndependenceEngine.ts`, `2026-12-20`):** SWR `4,0%/3,5%`, retorno real líquido, margem Δ, Fisher, Coast FIRE, simulação mensal (até 3 degraus, teto `1.200m`), grande saque único, Folga Extra, escada dos 5 marcos & **Suíte #33** *(Concluída em `2026-12-20`)*
- [x] **Etapa V2-27 — Motores Matemáticos P14 (`contributionAllocationEngine.ts` & `fireWithdrawalEngine.ts`, `2026-12-20`):** Hamilton em `BigInt`, Aporte Zero-IR (`deficit`/`min_orders`), cotas inteiras + troco, Radar `±5 p.p.`, gross-up exato lendo `pillar.taxRegime`, water-filling com fallback proporcional, Escudo Amarelo (`B5P211`), `DARF 6015` (`< R$ 10` acumula), compensação exclusiva em RV, commits imutáveis compatíveis com Leis #21–#26 & **Suíte #34 (`34/34`, `26/26`)** *(Concluída em `2026-12-20`)*
- [x] **Etapa V2-28 — UI Simples P14 (`Carteira FIRE`, `src/components/fire/portfolio/`, `2026-12-20`):** 4 pilares WCAG AA, barras Alvo vs. Atual, `"Total que você pôs"` vs. Valor Atual + Resultado, selos `DARF 6015` / `Retido na fonte`, filtro `Casal / Membro 1 / Membro 2`, Drawers `Registrar Aporte` (Hamilton + cotas/troco opcional) e `Atualizar Saldos` (+ Snapshot Anual idempotente), Contador Zen, correção da Auditoria #1 em `fireBackupSchema.ts` & **Suíte #35** *(Concluída em `2026-12-20`)*.
- [x] **Etapa V2-29 — UI Simples P13 (`Liberdade FIRE`, `src/components/fire/freedom/`, `2026-12-20`):** Hero FIRE (`Renda já desbloqueada`, meta, `%`, `4,0% | 3,5%`, `Real | Nominal` Fisher, Margem Δ, Coast, ETA, `<JuntoMascot />`), Escada dos 5 Marcos, `HorizonGoalsSheet`, pílula opcional silenciosa no `CockpitScreen.tsx` & **Suíte #36 (`36/36`, `26/26`)** *(Concluída em `2026-12-20`)*.
- [x] **Etapa V2-30 — UI Avançada P14 (`Execução Avançada & Saques`, `2026-12-20`):** Sub-abas `Carteira | Saques` em `FirePortfolioEntryView.tsx`, `DriftRadarCard` (`0 p.p.` centralizado), `EditPillarsDrawer` (`100%` exato + banda `[1..20 p.p.]` + cadência Zen), `RecordContributionDrawer` (`Alvo fixo | Zero-IR | Menos ordens`, antes→depois e `Copiar 4 ordens`), `WithdrawalSimulatorPanel` (`Mercado normal | Escudo Amarelo B5P211`, `DARF 6015` vs `Retido na fonte`, zero mutação) & **Suíte #37** *(Concluída em `2026-12-20`)*.
- [x] **Etapa V2-31 — Sandbox `"E se? FIRE"` (`__fire_whatif_`, `2026-12-20`):** Sub-abas `Visão geral | E se? FIRE` em `FireFreedomEntryView.tsx`, `useFireWhatIfSandbox.ts` + persistência isolada `junto_fire_whatif_v1` (máx. 5 cenários), até 4 degraus agnósticos de profissão, até 3 saques futuros (`lumpSumCapped`), `Folga extra mensal`, `10–30a`, comparação lado a lado com 5 marcos, ponte `Aplicar só as metas` em 2 passos & **Suíte #38 (`38/38`, `26/26`)** *(Concluída em `2026-12-20`)*.
- [x] **Etapas V2-32 & V2-33 — Cutscenes Tier 3 / Sala de Cinema & Primitivas SVG + Gráficos de Fluxo (`2026-12-20`):** Overlay letterbox (`Press & Hold`, `Space`/`Esc`, `prefers-reduced-motion`), acorde `Maj9` Web Audio (`playMaj9CinemaChord`), cofre isolado `junto_cinema_vault_v1` (7 marcos sem loop no F5), `Sala de Cinema` (`Reassistir` + prévia honesta), primitivas puras `src/components/charts/` (`SvgAreaTrendChart`, `SvgHorizontalComparisonBars`, `ChartTooltipPill`), 3 gráficos interativos em `Fluxo` (`Calendário`, `Orçamentos`, `Elasticidade 60/30/10`) & **Suítes #39–#40 (`40/40`, `26/26`)** *(Concluídas em `2026-12-20`)*.
- [x] **Etapas V2-34 & V2-35 — Gráficos SVG Patrimônio/FIRE & Copiloto Juntô CVM (`2026-12-20`):** Primitiva pura `SvgThinDonutChart`, rosca fina 4 ETFs (`Atual vs Alvo` + `target_ghost` em `R$ 0,00`), snapshots anuais (`Valor vs Você pôs`), curva dupla Fisher (`Real vs Nominal`) em `Liberdade`, rosca dos 3 Potes em `Patrimônio`, núcleo puro `copilotContextAndGuardrails.ts` (snapshot sanitizado sem PII/`__fire_whatif_`, voz oficial Refino, filtro anti-recomendação CVM, chips contextuais `4–5`, fallback `offline_local`), `geminiAdvisorService.ts` + `GeminiAdvisorDrawer.tsx` (`Copiloto Juntô`) & **Suítes #41–#42 (`42/42`, `26/26`)** *(Concluídas em `2026-12-20`)*.
- [x] **Etapas V2-36 & V2-37 — Onboarding "Cinema Light" & Performance/A11y/PWA (`2026-12-21`):** Onboarding em 3 passos `< 60s` (`onboardingCinemaLightHelpers.ts` + `OnboardingStepPanels.tsx`), `React.lazy` + `Suspense`, `manualChunks`, resiliência `ChunkLoadError`, `sw.js v2`, auditoria A11y & **Suítes #43–#44 (`44/44`, `26/26`)** *(Concluídas em `2026-12-21`)*.
- [x] **Etapas V2-38 & V2-39 — Hardening de Segurança, Firestore Rules FIRE & Auditoria Final Selo 1.0 (`2026-12-21`):** `firestore.rules` blindado (`firePortfolio/current` + `hasNoForbiddenKeys` + anti-escalonamento), `syncAndSecurityHelpers.ts`, `fireCloudSyncAdapter.ts`, `public/sw.js` (`junto-v1.0.0` com bypass Firebase/Gemini/`Authorization`), `releaseReadinessHelpers.ts`, `SystemDiagnosticsModal` Selo 1.0 sem PII, `SettingsScreen` (`Juntô v1.0.0`, `Backup unificado`, `Refazer onboarding`), `index.html`, `manifest.webmanifest`, `README.md`, `15_RELEASE_1_0_CHECKLIST.md` & **Suítes #45–#46 (`46/46`, `26/26`)** *(Concluídas em `2026-12-21`)*.

> **Status Oficial V2 / 1.0:** `ROADMAP V2 — 100% CONCLUÍDO (Juntô v1.0.0 · 46/46 Suítes · 26/26 Leis)`

## Adendo V2-36 & V2-37 (`2026-12-21` — `44/44` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/onboardingCinemaLightHelpers.ts`, `src/domain/onboardingCinemaLight.selftest.ts` (Suíte #43), `src/domain/perfAndA11yHelpers.ts`, `src/domain/perfAndA11yContracts.selftest.ts` (Suíte #44), `src/components/onboarding/OnboardingStepPanels.tsx`, `src/components/shared/LazyModuleFallback.tsx`.
- **Checklist atualizado:** `[x] V2-36` (Onboarding `"Cinema Light"` `< 60s`), `[x] V2-37` (Performance, `React.lazy`, `manualChunks`, `ChunkLoadError`, `sw.js v2`, WCAG AA), **`44 Suítes de Auto-Teste`** registradas em `src/domain/runAllSelfTests.ts`.

## Adendo V2-38 & V2-39 — Selo Oficial Juntô v1.0.0 (`2026-12-21` — `46/46` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/syncAndSecurityHelpers.ts`, `src/services/fireCloudSyncAdapter.ts`, `src/domain/releaseReadinessHelpers.ts`, `src/domain/syncAndSecurityHelpers.selftest.ts` (Suíte #45), `src/domain/releaseReadinessContracts.selftest.ts` (Suíte #46), `.ai-docs/15_RELEASE_1_0_CHECKLIST.md`.
- **Checklist atualizado:** `[x] V2-38` (Hardening de Segurança, Firestore Rules FIRE, Sync Offline-First Opcional & Integridade de Backups), `[x] V2-39` (Auditoria Final de Lançamento & Selo 1.0), **`46 Suítes de Auto-Teste`** e **`26 Leis Invioláveis`** registradas e validadas em `src/domain/runAllSelfTests.ts`.

## Adendo V3 — Rodada 1 (`V3-01` + `V3-02` · Protocolo 16 · `v1.0.1` — `47/47` Suítes · `26/26` Leis)
- **Novos arquivos:** `.github/workflows/ci.yml`, `src/domain/backupReminderHelpers.ts`, `src/domain/backupReminderHelpers.selftest.ts` (Suíte #47), `src/components/ui/BackupReminderBanner.tsx`, `.ai-docs/16_ROADMAP_V3_MASTER.md`.
- **Atualizações:** `package.json` (`1.0.1`), `FloatingPillDock.tsx` (foco visível e `aria-label` refinados), `BackupReminderBanner` com regra de 7 dias em calendário local + atenção especial iPhone/Safari + supressão em nuvem ativa/onboarding/estado limpo/modais/Sala de Cinema, registro automático de exportação JSON em `SettingsScreen.tsx`, `HouseholdSettingsPanel.tsx`, `PortfolioHistoryAndBackupCard.tsx` e `CockpitScreen.tsx`, proteção extra contra `NaN`/lista vazia nos gráficos SVG e clarificação explícita de uso manual ("copiar e colar", sem robô nem IA) em `CopilotWhatsAppCard.tsx`.
- **Checklist V3 atualizado:** `[x] V3-01`, `[x] V3-02`, **`47 Suítes de Auto-Teste`** e **`26 Leis Invioláveis`** integradas também ao CI no GitHub Actions.

## Adendo V3 — Rodada 2 (`V3-03` · Protocolo 16 — `49/49` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/fireAutoSyncController.ts`, `src/domain/familyFinancialSnapshot.ts`, `src/hooks/useFamilyFinancialSnapshot.ts`, `src/domain/fireAutoSyncController.selftest.ts` (Suíte #48), `src/domain/familyFinancialSnapshot.selftest.ts` (Suíte #49).
- **Atualizações:** `FirePortfolioContext.tsx` (integração opt-in via prop `syncEnv`, sem acoplamento com `FinanceContext.tsx` e com cleanup de `online`/`offline`/`visibilitychange`), `App.tsx` (`FirePortfolioSyncBridge` enxuto), `CoupleSyncView.tsx` (interruptor suave, status em português simples, hora local e escolha calma com 3 botões em conflito), `backupReminderHelpers.ts` + `BackupReminderBanner.tsx` (detecção de cobertura parcial entre Casa e Carteira de Longo Prazo), `SettingsScreen.tsx` (`49/49`) e `.github/workflows/ci.yml` (`49` suítes).
- **Parede de Vidro preservada:** `FinanceContext.tsx`, `firestore.rules`, `firebaseAdapter.ts`, `storagePersistence.ts`, `geminiAdvisorService.ts` e todos os motores `*Engine.ts` permaneceram intactos.

## Adendo V3 — Rodada 3 (`V3-04` · Protocolo 17: Engine do Dinheiro da Família — `50/50` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/familyPoolHelpers.ts`, `src/domain/familyPoolEngine.selftest.ts` (Suíte #50).
- **Atualizações:** `src/types/finance.ts` (`SplitRuleMode` com `'family_pool'`, `SplitPaymentLeg`, `splitPayments`, `migratedFromSplitMode`, `legacySplitOptIn`), `partnerEqualizationEngine.ts` (soma informativa sem acerto em `family_pool`), `unifiedLedger.ts` (badge `Divisão entre bancos`), `safeToSpendEngine.ts` / `calendarEngine.ts` / `cashflowForecastEngine.ts` (caixa do casal soma todas as contas não-cofre em `family_pool`), `wealthCoupleHelpers.ts` (`buildPartnerSettlementTransactionParams` retorna `null` em `family_pool`), `coffeeRitualHelpers.ts`, `familyFinancialSnapshot.ts`, `runtimeInvariantAudit.ts` (Leis #1 e #8), `storagePersistence.ts` (`migrateHouseholdSettingsToFamilyPool`), `FinanceContext.tsx` (cirúrgico: `splitPayments` e `legacySplitOptIn`), `PartnerEqualizationCard.tsx` (rótulo exaustivo), `SettingsScreen.tsx` (`50/50`), `.github/workflows/ci.yml` (`50` suítes).
- **Parede de Vidro preservada:** `FirePortfolioContext.tsx`, `fireAutoSyncController.ts`, `fireCloudSyncAdapter.ts`, `firestore.rules`, `firebaseAdapter.ts`, `geminiAdvisorService.ts` e telas visuais de `V3-05` permaneceram intactos.

## Adendo V3 — Rodada 4 (`V3-05` · Protocolo 17: Telas do Dinheiro da Família — `51/51` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/familyPoolViewHelpers.ts`, `src/components/omni/SplitPaymentEditor.tsx`, `src/domain/familyPoolUiContracts.selftest.ts` (Suíte #51), `src/domain/familyPoolUiContracts.test.ts`.
- **Atualizações:** `PartnerEqualizationCard.tsx` (Dinheiro da Família padrão, barras horizontais por banco *"Em qual banco está o dinheiro hoje"*, estados Vazio/Carregando/Erro e retorno `Voltar ao Dinheiro da Família`), `CoupleSyncView.tsx`, `CoupleHubScreen.tsx`, `HouseholdSettingsPanel.tsx` (`Organização do dinheiro` + opt-in secundário `Reativar modo antigo`), `CoupleAgreementsBoard.tsx`, `CoupleAgreementsView.tsx`, `CoffeeRitualView.tsx`, `ActsCoupleIntentionAndSeal.tsx` (`Ato 4 · Resultado da Família`), `ClosedSeasonsHistoryDrawer.tsx`, `UnifiedLedgerList.tsx` (`Divisão entre bancos · N bancos` expansível), `OmniInputDrawer.tsx` (gancho mínimo `<SplitPaymentEditor />`), `CopilotWhatsAppCard.tsx`, `microenvironmentConfig.ts`, `SettingsScreen.tsx` (`51/51`), `.github/workflows/ci.yml` (`51` suítes).
- **Parede de Vidro preservada (`+0 B`):** `FinanceContext.tsx`, `FirePortfolioContext.tsx`, `fireAutoSyncController.ts`, `fireCloudSyncAdapter.ts`, `storagePersistence.ts`, `firestore.rules`, `firebaseAdapter.ts`, `geminiAdvisorService.ts` e telas de Patrimônio/FIRE/Crédito/Cockpit/Calendário/Médicos permaneceram intactos.

## Adendo V3 — Rodada 5 (`V3-06` · Protocolo 18: Engine Liberdade = Carteira FIRE — `52/52` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/freedomFireBridge.ts`, `src/domain/freedomFireBridge.selftest.ts` (Suíte #52).
- **Fase A (Saneamento CI):** `.github/workflows/ci.yml` corrigido (removido `cache: npm` pois o repositório usa `bun.lock` sem `package-lock.json`, fallback `npm install --no-audit --no-fund`, rótulo `52` suítes e execução de `familyPoolUiContracts.test.ts` mantido por cobrir scan estático de cópia Refino em disco).
- **Atualizações:** `src/types/fire.ts` e `src/types/finance.ts` (tipos opcionais retrocompatíveis sem dependência circular), `familyFinancialSnapshot.ts`, `wealthProjectionEngine.ts`, `wealthCoupleHelpers.ts`, `wealthAndFireChartsHelpers.ts`, `domainSelectors.ts`, `runtimeInvariantAudit.ts` (`auditFreedomFireBridgeRule` — Regra V3-04 integrada à Lei #23), `fireBackupSchema.ts`, `storagePersistence.ts`, `FinanceContext.tsx` (4 ações mínimas de fila/migração), `FirePortfolioContext.tsx` (`portfolioSummary` derivado), `runAllSelfTests.ts` (`52/52`).
- **Parede de Vidro preservada:** `firestore.rules`, `firebaseAdapter.ts`, `geminiAdvisorService.ts`, `familyPoolHelpers.ts`, `partnerEqualizationEngine.ts`, `components/{couple,omni,cockpit,credit,medical}/*` e telas visuais de `components/{wealth,fire}/*`.

## Adendo V3 — Rodada 6 (`V3-07` · Protocolo 18: Telas Liberdade = Carteira FIRE — `53/53` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/freedomFireViewHelpers.ts`, `src/components/wealth/Pot3MirrorCard.tsx`, `src/components/wealth/Pot3MigrationBanner.tsx`, `src/components/wealth/PendingFireQueueCard.tsx`, `src/domain/freedomFireUiContracts.selftest.ts` (Suíte #53).
- **Atualizações:** `WealthProtocolXScreen.tsx`, `ThreePotsGrid.tsx`, `ThreePotsDonutCard.tsx`, `WealthProjectionsView.tsx`, `WindfallRouterCard.tsx`, `PotMovementModal.tsx`, `SuperTabHubScreen.tsx` (pulso alinhado ao patrimônio canônico sem dupla contagem), `App.tsx` (estado `prefillFireAction` elevado), `FireFreedomEntryView.tsx`, `FirePortfolioEntryView.tsx`, `PortfolioSummaryHeader.tsx`, `RecordContributionDrawer.tsx`, `UpdateBalancesDrawer.tsx`, `runAllSelfTests.ts` (`53/53`).

## Adendo V3 — Rodada 7 (`V3-08` · Protocolo 19: Engine Gasto Real, Gasto Programado e Guardado para Fatura — `54/54` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/spendingTruthEngine.ts`, `src/domain/spendingTruthEngine.selftest.ts` (Suíte #54).
- **Atualizações:** `src/types/finance.ts` (`isOutlier`/`outlierReason` em `Transaction`, `PlannedExpenseStatus`, `PlannedExpenseConfirmation`, `InvoiceReserveMode`, `InvoiceReserveEntry` e mapas opcionais em `DomainSnapshotInput`), `src/services/storagePersistence.ts` (validação e migração dos novos mapas opcionais), `src/domain/familyFinancialSnapshot.ts` (seção `spendingTruth` somente leitura e `reservedForInvoiceCents` vindo de `invoiceReserve.effectiveReservedCents`), `src/domain/runtimeInvariantAudit.ts` (`auditSpendingTruthRule`), `src/context/FinanceContext.tsx` (4 ações cirúrgicas: `setTransactionOutlier`, `upsertPlannedExpenseStatus`, `skipPlannedExpenseMonth`, `upsertInvoiceReserveEntry`), `runAllSelfTests.ts` (`54/54`), `.github/workflows/ci.yml` (`54` suítes).
- **Parede de Vidro preservada:** `FirePortfolioContext.tsx`, `fireAutoSyncController.ts`, `fireCloudSyncAdapter.ts`, `freedomFireBridge.ts`, `familyPoolHelpers.ts`, `partnerEqualizationEngine.ts`, `firestore.rules`, `firebaseAdapter.ts`, `geminiAdvisorService.ts` e todos os componentes em `src/components/*`.

## Adendo V3 — Rodada 8 (`V3-09` · Protocolo 19: Telas Gasto Real, Gasto Programado e Guardado para Fatura — `55/55` Suítes · `26/26` Leis)
- **Novos arquivos:** `src/domain/spendingTruthViewHelpers.ts`, `src/components/flow/RoutineAverageSixMonthsCard.tsx`, `src/components/flow/PlannedExpenseQuickRow.tsx`, `src/components/credit/InvoiceReserveVaultCard.tsx`, `src/domain/spendingTruthUiContracts.selftest.ts` (Suíte #55).
- **Atualizações:** `UnifiedLedgerList.tsx` (botão 1-clique `Marcar fora da rotina` / `Voltar para a rotina` + selo `Fora da rotina`), `FlowHubScreen.tsx` & `CategoryBudgetsPanel.tsx` (cartão `Gasto real vs. Média de 6 meses` + linha discreta `Média de 6 meses` por área), `RecurringRulesManagerPanel.tsx` (bloco `Gasto programado do mês` com `Confirmar valor real` / `Pular este mês` / `Diferença do previsto`), `CreditScreen.tsx`, `InvoiceTripartiteCard.tsx` & `SafeToSpendDetailView.tsx` (cartão `Guardado para fatura`, linha informativa sem dupla contagem e atalho em `FixedCommitmentsView.tsx`), `.ai-docs/02_MATH_INVARIANTS.md` (Regra V3-05), `runAllSelfTests.ts` (`55/55`), `.github/workflows/ci.yml` (`55` suítes) e `README.md` (`55` suítes).
- **Parede de Vidro preservada (`+0 B`):** `spendingTruthEngine.ts`, `FinanceContext.tsx`, `FirePortfolioContext.tsx`, `storagePersistence.ts`, `firebaseAdapter.ts`, `geminiAdvisorService.ts`, `firestore.rules`, `freedomFireBridge.ts`, `familyPoolHelpers.ts` e telas `omni/*`, `wealth/*`, `fire/*`, `couple/*`, `medical/*` permaneceram intactos.

## Adendo V3 — Rodada 9 (`V3-10` · Protocolo 20: Bloco "Próximos dias", Calendário do Mês e Sino de Avisos — `56/56` Suítes · `559` Asserções · `26/26` Leis)
- **Fase A (Auditoria & Saneamento CI):** Causa raiz da falha de ~15s no GitHub Actions identificada via `npm install --dry-run`: conflito `ERESOLVE` de peer opcional entre `vite@8.4.5` (`esbuild@"^0.27.0 || ^0.28.0"`) e `"esbuild": "^0.25.0"` no `package.json` (sem `package-lock.json`; repo usa `bun.lock`). Fallback em `.github/workflows/ci.yml` atualizado para `npm install --no-audit --no-fund --legacy-peer-deps` e rótulo atualizado para `56 suítes`. `familyPoolUiContracts.test.ts` mantido (`3/3`) por cobrir scan estático via `node:fs`. Confirmado alinhamento exato de `safeToSpendCents` entre `SafeToSpendHeroCard.tsx` e `SafeToSpendDetailView.tsx`.
- **Novos arquivos:** `src/domain/upcomingAndAlertsEngine.ts` (aritmética inteira de calendário civil local, zero UTC `toISOString().slice(0, 10)`), `src/domain/upcomingAndAlertsViewHelpers.ts` (Refino V3), `src/components/cockpit/UpcomingDaysCard.tsx` (`8.341 B < 10 KB`) e `src/domain/upcomingAndAlerts.selftest.ts` (Suíte #56).
- **Atualizações:** `src/types/finance.ts` (`AlertKind`, `AlertUserState`, `AlertPreferences`, campos opcionais em `DomainSnapshotInput`), `src/services/storagePersistence.ts` (validação/migração), `src/context/FinanceContext.tsx` (3 ações cirúrgicas: `setAlertUserState`, `markAllAlertsRead`, `updateAlertPreferences`), `src/components/cockpit/CockpitScreen.tsx`, `src/components/shared/NotificationDrawer.tsx`, `src/components/ui/AppShell.tsx` (badge deduplicado), `src/components/flow/CashflowCalendarForecast.tsx` (`Calendário do mês` + legenda/marcadores unificados), `src/App.tsx`, `src/domain/runAllSelfTests.ts` (`56/56`), `.github/workflows/ci.yml` (`56 suítes`) e `README.md` (`56 suítes`).
- **Parede de Vidro preservada:** `spendingTruthEngine.ts`, `freedomFireBridge.ts`, `familyPoolHelpers.ts`, `partnerEqualizationEngine.ts`, `fireAutoSyncController.ts`, `FirePortfolioContext.tsx`, `firebaseAdapter.ts`, `geminiAdvisorService.ts`, `firestore.rules` e diretórios congelados (`wealth/*`, `fire/*`, `couple/*`, `omni/*`, `medical/*`, `credit/*`, `UnifiedLedgerList.tsx`, `RoutineAverageSixMonthsCard.tsx`, `CategoryBudgetsPanel.tsx`) permaneceram intactos.

## Adendo V3 — Rodada 10 (`V3-11` · Engine "Mesada" Opcional + Fechamento da Regra V3-06 — `57/57` Suítes · `26/26` Leis)
- **Fase A (CI & Auditoria):** Confirmado que o repositório não possui `package-lock.json` (`bun.lock` presente) e o replay exato com `npm install --no-audit --no-fund --legacy-peer-deps` evita o `ERESOLVE` `esbuild`/`vite`. `familyPoolUiContracts.test.ts` mantido (`3/3`) pelo scan estático em disco via `node:fs`. Checagens read-only aprovadas em `AppShell.tsx`, `GlobalHeader.tsx`, `NotificationDrawer.tsx`, `safeToSpendEngine.ts`, `ProtectedCommitmentsCard.tsx`, `familyFinancialSnapshot.selftest.ts`, `fireCloudSyncAdapter.ts`, `FreedomHeroCard.tsx` e `useFamilyFinancialSnapshot.ts`.
- **Novos arquivos:** `src/domain/allowanceEngine.ts` (puro, centavos inteiros, zero React/DOM, padrão `mode: 'off'`, shortfall guard, Maiores Restos, 3 políticas de rollover, ponte anti-dupla contagem com `Guardado para fatura` e 4 destinos da sobra) e `src/domain/allowanceEngine.selftest.ts` (Suíte #57).
- **Atualizações:** `src/types/finance.ts`, `src/domain/familyFinancialSnapshot.ts` (`allowanceSummary`), `src/domain/runtimeInvariantAudit.ts` (**Regra V3-06** `auditUpcomingAndAlertsRule` + **Regra V3-07** `auditAllowanceRule`), `src/services/storagePersistence.ts`, `src/context/FinanceContext.tsx` (3 ações mínimas), `src/domain/upcomingAndAlerts.selftest.ts` (check #8), `src/domain/runAllSelfTests.ts` (`57/57`), `.github/workflows/ci.yml` (`57 suítes`), `.ai-docs/{02,03,05,16}`, `README.md`.
- **Parede de Vidro & Zero UI (`0 B` delta):** nenhum arquivo em `src/components/*`, `FirePortfolioContext.tsx`, `firebaseAdapter.ts`, `geminiAdvisorService.ts`, `firestore.rules`, `spendingTruthEngine.ts`, `freedomFireBridge.ts`, `fireAutoSyncController.ts`, `upcomingAndAlertsViewHelpers.ts` ou `monthlyClosingEngine.ts` foi alterado.

## Adendo V3 — Rodada 11 (`V3-12` · Telas e Experiência da "Mesada" Opcional — `58/58` Suítes · `575` Asserções · `26/26` Leis)
- **Fase A (Auditoria & Gate CI):** Workflow `.github/workflows/ci.yml` validado integralmente com replay exato local (`typecheck`, `build`, suítes + 26 Leis e `familyPoolUiContracts.test.ts` mantido `3/3` pelo scan estático Refino via `node:fs`). Auditoria read-only aprovada em `familyFinancialSnapshot.selftest.ts`, `AppShell.tsx`, `GlobalHeader.tsx`, `NotificationDrawer.tsx`, `safeToSpendEngine.ts`, `SafeToSpendHeroCard.tsx`, `SafeToSpendDetailView.tsx`, `ProtectedCommitmentsCard.tsx`, `fireCloudSyncAdapter.ts`, `FreedomHeroCard.tsx` e `useFamilyFinancialSnapshot.ts`.
- **Novos arquivos:** `src/domain/allowanceViewHelpers.ts` (helpers puros, 5 estados `off | loading | error | empty_surplus | ready`, Solo vs Casal, validação de divisão e Refino V3), `src/components/flow/AllowanceDashboardCard.tsx` (`< 12 KB`), `src/components/flow/AllowanceConfigDrawer.tsx` (`< 12 KB`, modal acessível `Esc`/`Tab`/alvos `>= 44px` e prévia ao vivo), `src/components/cockpit/AllowanceMiniCard.tsx` (`< 5 KB`) e `src/domain/allowanceUiContracts.selftest.ts` (Suíte #58).
- **Atualizações:** `FlowHubScreen.tsx`, `UnifiedLedgerList.tsx` (carimbo 1-clique Solo/Casal, delta `< +2 KB`), `CockpitScreen.tsx` (mini-card sob `Próximos dias`), `SafeToSpendDetailView.tsx` (nota informativa condicional `"Mesada reservada"` sem dupla contagem), `SvgHorizontalComparisonBars.tsx` (`scalePerRow` opcional para escalas distintas), `runAllSelfTests.ts` (`58/58`), `.github/workflows/ci.yml` (`58 suítes`), `.ai-docs/{00,03,05,16}` e `README.md`.
- **Parede de Vidro preservada (`0 B` delta):** `allowanceEngine.ts`, `spendingTruthEngine.ts`, `upcomingAndAlertsEngine.ts`, `freedomFireBridge.ts`, `familyPoolHelpers.ts`, `partnerEqualizationEngine.ts`, `fireAutoSyncController.ts`, `monthlyClosingEngine.ts`, `FinanceContext.tsx`, `FirePortfolioContext.tsx`, `src/services/*`, `firestore.rules`, `NotificationDrawer.tsx`, `UpcomingDaysCard.tsx`, `CashflowCalendarForecast.tsx` e pastas `credit/*`, `wealth/*`, `fire/*`, `medical/*`, `omni/*` permaneceram intactos.

## Adendo V3 — Rodada 12 (`V3-13` · Protocolo 22: Engine Pagadores e Atrasos — `59/59` Suítes · `26/26` Leis)
- **Fase A (Saneamento CI Opção A & Auditoria):** Confirmado que o repositório usa `bun.lock` (`69.065 B`) sem `package-lock.json`; `.github/workflows/ci.yml` atualizado para `oven-sh/setup-bun@v2` + `actions/setup-node@v4` (Node 22), `bun install --frozen-lockfile`, `bun run typecheck`, `bun run build` e `./node_modules/.bin/tsx`. `familyPoolUiContracts.test.ts` mantido (`3/3`) pelo scan estático Refino via `node:fs`.
- **Novos arquivos (100% engine-only):** `src/domain/payerReliabilityEngine.ts` (puro, centavos inteiros, calendário local `AAAA-MM-DD`, buckets de recebíveis, anti-viés `< 3` eventos, previsão ajustada por risco isolada do `Livre Hoje`, teste de estresse `+15/+30/+60` dias no escudo e dossiê/mensagem pronta de cobrança sem IA) e `src/domain/payerReliabilityEngine.selftest.ts` (Suíte #59).
- **Atualizações:** `src/types/finance.ts` (`ShiftPaymentEntry`, `PayerReliabilityTier`, campos opcionais em `MedicalShift`), `src/domain/runtimeInvariantAudit.ts` (**Regra V3-08** `auditPayerReliabilityRule`), `src/services/storagePersistence.ts` (clone profundo seguro de `partialPayments` em `migrateSnapshotToV2`), `src/context/FinanceContext.tsx` (2 ações guardadas: `recordShiftPartialPayment`, `updateShiftCollectionMeta`), `src/domain/runAllSelfTests.ts` (`59/59`), `.github/workflows/ci.yml` (`59 suítes`), `.ai-docs/{00,02,03,05,16}` e `README.md`.
- **Parede de Vidro & Zero UI (`0 B` delta):** nenhum arquivo em `src/components/*` (incluindo `src/components/medical/*`), `FirePortfolioContext.tsx`, `firebaseAdapter.ts`, `geminiAdvisorService.ts`, `firestore.rules`, `allowanceEngine.ts`, `spendingTruthEngine.ts`, `freedomFireBridge.ts`, `familyPoolHelpers.ts`, `partnerEqualizationEngine.ts`, `fireAutoSyncController.ts` ou `monthlyClosingEngine.ts` foi alterado.

## Adendo V3 — Rodada 13 (`V3-14` · Telas e Experiência de Pagadores e Atrasos — `60/60` Suítes · `635` Asserções · `26/26` Leis)
- **Novos arquivos:** `src/domain/payerReliabilityViewHelpers.ts` (puro, zero React/DOM, Refino V3, bundle médico, parsers BRL/data/meta e `buildInitialPartialDrawerDraft`), `src/components/medical/PayerReliabilityBoard.tsx` (`11.678 B < 12 KB`), `src/components/medical/ReceivablesForecastAndStressCard.tsx` (`11.382 B < 12 KB`), `src/components/medical/CollectionDossierDrawer.tsx` (`9.012 B < 10 KB`, trap de foco + fallback `<textarea>` de cópia), `src/components/medical/ShiftPartialPaymentDrawer.tsx` (`10.164 B < 10 KB`, trap de foco + validação contra overpayment) e `src/domain/payerReliabilityUiContracts.selftest.ts` (Suíte #60).
- **Integrações cirúrgicas:** `MedicalCareerScreen.tsx` (`14.630 B`, delta `+1.877 B < +2 KB`), `HospitalScoreboardCard.tsx` (`6.634 B`, delta `+1.018 B < +1,2 KB`), `ShiftsReceivablesBoard.tsx` (`25.237 B`, delta `+1.536 B < +1,8 KB`), `src/domain/commandLauncherSearch.ts` (sinônimos `pagadores`, `atrasos`, `cobranca`, `recebimento parcial`), `src/domain/runAllSelfTests.ts` (`60/60`), `.github/workflows/ci.yml` (`60 suítes`), `.ai-docs/{00,03,05,16}` e `README.md`.
- **Parede de Vidro preservada (`0 B` delta):** `FinanceContext.tsx` (`121.954 B`), `storagePersistence.ts` (`19.120 B`), `payerReliabilityEngine.ts` (`36.370 B`), `runtimeInvariantAudit.ts` (`52.270 B`), `TaxRegimeAndVaultCard.tsx` (`24.429 B`), `CareerBreakEvenCard.tsx` (`12.900 B`) e demais pastas/motores congelados.

## Adendo V3 — Rodada 14 (`V3-15` · Modo Médico, Acessibilidade Avançada, Polimento PWA Offline & Fila sob Demanda — `61/61` Suítes · `26/26` Leis)
- **Escopo real seguido (`.ai-docs/16_ROADMAP_V3_MASTER.md`):** executado literalmente `V3-15` (Modo Médico / Acessibilidade avançada / Polimento PWA offline e fila sob demanda), sem executar `decisionFireBridge.ts` fora de ordem.
- **Novos arquivos:** `src/domain/medicalA11yPwaHelpers.ts` (puro, zero React/DOM, centavos inteiros, `bps`, datas locais `AAAA-MM-DD`, Refino V3), `src/components/settings/AccessibilityAndPwaCard.tsx`, `src/components/ui/OfflineQueueBanner.tsx` e `src/domain/medicalA11yPwa.selftest.ts` (Suíte #61).
- **Atualizações:** `public/sw.js` (`junto-v1.0.2`, poda de cache `/assets/`, `Promise.allSettled` e mensagens `SKIP_WAITING`/`GET_CACHE_STATUS`), `src/index.css` (alto contraste, escala de texto, foco reforçado e `data-a11y-motion="reduce"`), `src/components/ui/AppShell.tsx`, `src/components/settings/SettingsScreen.tsx` (selos `51/51` → `61/61` + `<AccessibilityAndPwaCard />`), `src/App.tsx` (atalho PWA `/?action=omni`), `src/domain/runtimeInvariantAudit.ts` (**Regra V3-09** `auditMedicalA11yPwaRule`), `src/domain/runAllSelfTests.ts` (`61/61`), `.github/workflows/ci.yml` (`61 suítes`), `.ai-docs/{00,02,03,05,16}` e `README.md`.
- **Parede de Vidro preservada (`0 B` delta):** `FinanceContext.tsx` (`121.954 B`), `FirePortfolioContext.tsx` (`19.988 B`), `storagePersistence.ts` (`19.120 B`), `firebaseAdapter.ts` (`14.054 B`), `fireCloudSyncAdapter.ts` (`11.283 B`), `geminiAdvisorService.ts` (`8.300 B`), `firestore.rules` (`10.534 B`) e todos os motores e componentes congelados.


