# 06_ROADMAP_V2_MASTER — Governança, 14 Protocolos & Plano das 29 Etapas V2.2

> **Versão:** 2.2 (Consolidação 14 Protocolos & 29 Etapas sobre Base V1 100% Auditada)  
> **Base Ancorada:** V1 completa (Etapas 01–22 concluídas, 10/10 Leis Invioláveis em tempo real) + Expansão V2.2 para **20 Leis Invioláveis** e **17/17 Suítes** ao término da Etapa V2-09.  
> **Filosofias Inegociáveis:** (1) *Complexidade Progressiva* (simples na superfície, profundo sob demanda); (2) *Uma Única Base de Dados* (zero tabelas paralelas desconectadas); (3) *Aritmética Inteira em Centavos (`Cents`) e Basis Points (`bps`)*; (4) *Retrocompatibilidade Total de UI e Assinaturas*.

---

## 1. Matriz Completa dos 14 Protocolos (10 Nucleares + 4 Protocolos V2.2)

### 1.1. Cruzamento Bidimensional dos 10 Protocolos Nucleares (`ALFA..ÔMEGA × EIXO..VÉRTICE`)

| Camada Técnica (Protocolo Grego) | Pilar de Produto (Protocolo Institucional) | Transformação Estrutural & Contratos Associados |
| :--- | :--- | :--- |
| **ALFA** — Fundação & Navegação | **EIXO** — Clareza Espacial e Separação de Domínios | Desacoplamento total entre **Patrimônio** (`WealthProtocolXScreen`) e **Plantões Médicos** (`MedicalCareerScreen`); **4 Super-Abas Institucionais** (`Cockpit`, `Operações`, `Patrimônio`, `Estratégia`); **Command Launcher Bento Colorido (2x2)** com KPIs vivos; Sidebar Desktop em árvore hierárquica colorida. |
| **BETA** — Automação & Tempo | **CADÊNCIA** — Ritmo Recorrente e Inteligência de Ciclo | Motor de **Recorrências Automáticas** (`recurringEngine.ts`) com idempotência por `(ruleId, monthKey)` (**Lei #11**) e detector de anomalias (`> 20%`); **Radar Visual de Ciclo de Cartão** (`cardCycleEngine.ts`, **Lei #12**); **Dicionário Aprendido de Categorização** (`LearnedMerchantRule[]`) na importação CSV/OFX. |
| **GAMA** — Acumulação & Liquidez | **LASTRO** — Rigor Patrimonial Real e Juros Compostos | Evolução dos 3 Potes (`shield_p1`, `dreams_p2`, `freedom_p3`) em **3 Blocos de Liquidez** com motor puro de **Juros Compostos Reais** (`wealthProjectionEngine.ts` em `Cents` + `bps`, deflação `IPCA` e IR — **Lei #13**), prazos estimados de conquista e **Barreira de Liquidez `D+0`/`D+1`** no Escudo (**Lei #14**). |
| **DELTA** — Simulação & Inteligência | **ORÁCULO** — Decisão Antecipada e Inteligência Tributária | **Fiscal Médico Híbrido PF/PJ** (`PF Carnê-Leão` + `PJ Simples III/V Fator R >= 28%` + `Lucro Presumido` + `RBT12`, **Lei #15**); **Simulador VPL 2.0** ligado a `availableLimitCents` real do cartão, `daysOfFloatToday` e rendimento do Escudo; **Laboratório "E Se?"** isolado em memória (**Lei #16**); Gemini Grounding V2.2. |
| **ÔMEGA** — Polimento & Certificação | **VÉRTICE** — Excelência Flagship & Zero Regressão | Motion System (*Tactile Spring & Liquid Motion* em 2 Camadas com `prefers-reduced-motion`), *skeletons* Bento zero-CLS, contraste WCAG AA / alvos `>= 44px`, auditoria ao vivo das **20 Leis Invioláveis** e suíte completa de regressão. |

### 1.2. Os 4 Protocolos Comportamentais & Analíticos da V2.2 (`09_` & `10_`)

| Protocolo V2.2 | Escopo Funcional & Matemático | Especificação & Leis Associadas |
| :--- | :--- | :--- |
| **ROLLOVER** | Elasticidade Orçamentária `60/30/10` (*Essenciais como Teto, Investimentos como Chão de 10%+, Variáveis como Faixa de Manobra*), 3 modos de folga estrutural, assimetria temporal intra-mês, rollover entre ciclos com teto de `100%` e **Reconciliação Bancária Auditada em 1 Toque**. | `09_ROLLOVER_AND_CLOSING_SPEC.md` · **Leis #17 e #18** |
| **DECISÃO** | Custeio carimbado na mesada/pool/sonhos (`AllowanceCommitment`), **Arena Comparativa de 3 Caminhos** (*Crédito Hoje* vs. *Caixinha Turbo* vs. *Híbrida*) com desconto break-even PIX, **Termômetro de Mesada**, casamento **Vida Útil × Prazo**, **Catálogo Rápido de 20 Itens (5 grupos)** e **Quarentena 48h**. | `10_DECISION_AND_CHARTS_SPEC.md` · **Lei #19** |
| **FECHAMENTO** | **Ritual do Café em 7 Atos (Atos 0 a 6):** check-in/pendências (+ *Cold Start*), retrospectiva *Wrapped*, acerto do casal + carryover sem "dinheiro fantasma", cascata *Pague-se Primeiro* → Essenciais/Semanas 1–4 → Variáveis carimbadas + 3 insights 90d, e selo idempotente com Recalibração. | `09_ROLLOVER_AND_CLOSING_SPEC.md` · **Lei #20** |
| **GRÁFICOS** | **11 Visualizações SVG Puros**, animadas na Camada 2 e **100% clicáveis com drill-down** cobrindo Cockpit, Operações, Fluxo/Cartões, Patrimônio Composto (`Nominal vs. IPCA`), Oráculo Fiscal `RBT12`, Arena Decisão e Cascata de Fechamento. | `10_DECISION_AND_CHARTS_SPEC.md` · Micro-Protocolo Transversal |

---

## 2. Matriz de Rastreabilidade: Auditoria V1 & Simulação Multi-Agente MiroFish

### 2.1. Os 6 Acertos Primorosos da V1 (100% Blindados na V2.2)
| # | Acerto Consolidado na V1 | Implementação Ancorada no Código Real | Regra de Blindagem na V2.2 |
| :-: | :--- | :--- | :--- |
| **1** | **Aritmética Inteira Estrita em Centavos** | `src/utils/currency.ts` | Proibido operar valores financeiros em float na UI ou nos novos motores (`Cents` + `BasisPoints`). |
| **2** | **Liquidez Verificável (*Livre Hoje*)** | `src/domain/safeToSpendEngine.ts` | `BillReserveVault` e `TaxReserveVault` permanecem subtraídos antes de expor `safeToSpendCents`; ajustes usam `ReconciliationAdjustment`. |
| **3** | **Tripartição Exata & Ocorrência Única** | `src/domain/occurrenceProjection.ts` + `src/domain/creditDebitEngine.ts` | `old + new + spot === totalInvoiceCents`; nenhum parcelamento duplica documentos físicos. |
| **4** | **Competência vs. Caixa nos Plantões** | `src/domain/shiftsEngine.ts` + `src/domain/taxShiftEngine.ts` | Plantões `scheduled`/`completed_pending` nunca inflam `SafeToSpend`; `paid_reconciled` retém imposto híbrido PF/PJ. |
| **5** | **Equalização Bilateral & Copiloto WhatsApp** | `src/domain/partnerEqualizationEngine.ts` | Mantém cálculo exato por Método dos Maiores Restos e integra-se ao Ato 2 do Ritual de Fechamento. |
| **6** | **Auto-Auditoria ao Vivo & Suíte Unificada** | `src/domain/runtimeInvariantAudit.ts` + `src/domain/runAllSelfTests.ts` | Evolui aditivamente até **20 Leis Invioláveis** e cobertura integral sem remover nenhuma asserção anterior. |

---

## 3. Plano Completo em 7 Ondas e 29 Etapas (`V2-01` a `V2-29`)

### Onda V2-1 — Documentação Fundadora, Tipos & Seeds (`V2-01..V2-03`)
- [x] **Etapa V2-01 — Governança Documental, Matriz dos Protocolos & Contratos Formais da V2** (criação de `06_`, `07_`, `08_` e atualização de `00_`, `01_`, `02_`, `03_`, `05_`)
- [x] **Etapa V2-02 — Esqueleto de Tipos V2 (`src/types/finance.ts`)**: contratos de `ALFA × EIXO`, `BETA × CADÊNCIA`, `GAMA × LASTRO` e `DELTA × ORÁCULO`
- [x] **Etapa V2-03 — Seeds V2 & Migração Segura Local-First (`seedHouseholdData.ts`, `storagePersistence.ts`, `FinanceContext.tsx`)**: `migrateSnapshotToV2`, `schemaVersion: 2`, checksum retrocompatível e datasets multi-perfil V2

### Onda V2-2 — Motores Base, Card Cycle, Lastro, Tipos V2.2 & Oráculo Fiscal/VPL 2.0 (`V2-04..V2-09`)
- [x] **Etapa V2-04 — Matriz Pura de Microambientes & Navegação (`src/domain/microenvironmentConfig.ts`)**: 4 Super-Abas $\times$ Sub-Módulos por perfil + tokens semânticos + Suíte #13
- [x] **Etapa V2-05 — Motor Puro de Recorrências & Anomalias (`src/domain/recurringEngine.ts`)**: projeção idempotente por `(ruleId, monthKey)` (**Lei #11**) e alertas `> 20%` + Suíte #14
- [x] **Etapa V2-06 — Radar de Ciclo de Cartão & Memória de Importação (`src/domain/cardCycleEngine.ts`, `statementImportParser.ts` v2)**: `daysUntilClosing`, `daysUntilDueDate`, `daysOfFloatToday`, `isBestCardToday` (**Lei #12**) e `LearnedMerchantRule` + Suíte #15
- [x] **Etapa V2-07 — Motor de Juros Compostos Reais & Liquidez (`src/domain/wealthProjectionEngine.ts`, `shieldEngine.ts`)**: `Cents` + `bps` (`CDI`, `IPCA`, IR — **Lei #13**) e barreira `D+0`/`D+1` (**Lei #14**) + Suíte #16
- [x] **Etapa V2-08 — Consolidação Documental V2.2 (14 Protocolos / 29 Etapas / Leis #17–#20) & Tipos/Seeds/Migração ROLLOVER, DECISÃO e FECHAMENTO**: criação de `09_ROLLOVER_AND_CLOSING_SPEC.md` e `10_DECISION_AND_CHARTS_SPEC.md`, atualização de `00_`/`02_`/`03_`/`05_`/`06_`, expansão de `src/types/finance.ts`, `seedHouseholdData.ts` e `migrateSnapshotToV2`
- [x] **Etapa V2-09 — Oráculo Fiscal Híbrido PF/PJ & VPL 2.0 (`taxShiftEngine.ts` v2, `creditDebitEngine.ts` v2)**: `calculateHybridMedicalShiftTax` (PF Carnê-Leão progressivo, PJ Simples III/V com Fator R `>= 28%`, Lucro Presumido e teto `RBT12` — **Lei #15**), `simulateInstallmentPurchaseV2` integrado ao limite real do cartão, dias de *float* e rendimento do Escudo + `oracleEngines.selftest.ts` (Suíte #17 — **17/17 aprovadas**)

### Onda V2-2B — Motores Puros Avançados V2.2 (`V2-10..V2-13`)
- [x] **Etapa V2-10 — Protocolo ROLLOVER: Elasticidade `60/30/10`, Assimetria Intra-Mês & Reconciliação (`src/domain/rolloverAndReconciliationEngine.ts`)**: motor puro de roteamento de folga estrutural com trava de caixa real, carregamento com teto (`100%` — **Lei #18**), ajuste bancário rastreável em 1 toque (**Lei #17**) e Índice de Precisão Contábil 90d + `rolloverEngine.selftest.ts` (Suíte #18)
- [x] **Etapa V2-11 — Protocolo DECISÃO: Custeio Carimbado, Arena 3 Caminhos & Catálogo Rápido de 20 Itens (`src/domain/decisionCatalogData.ts`, `src/domain/decisionEngine.ts`)**: catálogo de 20 itens em 5 grupos, casamento Vida Útil $\times$ Prazo, `AllowanceCommitment` (**Lei #19**), Termômetro da Mesada (`green/amber/coral`), Arena 3 Caminhos e Quarentena 48h + `decisionEngine.selftest.ts` (Suíte #19 — **19/19 aprovadas**)
- [x] **Etapa V2-12 — Protocolo FECHAMENTO: Ritual do Café em 7 Atos (`src/domain/monthlyClosingEngine.ts`)**: estado puro dos Atos 0 a 6, detecção de janela de fechamento / Cold Start, mapa semanal S1–S4, 3 insights 90d, carryover sem dinheiro fantasma e selo idempotente (**Lei #20**) + `monthlyClosingEngine.selftest.ts` (Suíte #20)
- [x] **Etapa V2-13 — DELTA × ORÁCULO: Laboratório Sandbox "E Se?" (`src/domain/whatIfSandboxEngine.ts`) & Auditoria Live 20/20 (`runtimeInvariantAudit.ts`)**: simulação combinada isolada em memória sem mutar `localStorage`/Firestore (**Lei #16**), expansão da auditoria para todas as **20 Leis Invioláveis** + `whatIfSandboxEngine.selftest.ts` (Suíte #21 — **21/21 aprovadas**)

### Onda V2-3 — Seletores Únicos & Estado Reativo V2.2 (`V2-14..V2-15`) ✅
- [x] **Etapa V2-14 — Expansão da Fachada `domainSelectors.ts` (V2.2)**: exposição consolidada de `recurrences`, `cardCycles`, `wealthProjections`, `rolloverSummary`, `allowanceCommitmentsSummary`, `closingEligibility` e `microenvironments` em `FullAppDomainSnapshot` preservando 100% dos contratos atuais
- [x] **Etapa V2-15 — Evolução do `FinanceContext.tsx` & Persistência V2.2**: sincronização bidirecional `activeDestination` ↔ `activeSuperTab`/`activeSubModule`, overlays (`isCommandLauncherOpen`, `isClosingRitualOpen`, `isWhatIfDrawerOpen`, `reconcilingAccountId`), ações atômicas idempotentes para recorrência, aprendizado de merchant, liquidez de potes, perfis fiscais, elasticidade `60/30/10`, calibração bancária em 1 toque, custeio carimbado/quarentena 48h e selo/recalibração do fechamento + `reactiveV2Layer.selftest.ts` (Suíte #22 — **22/22 aprovadas**)

### Onda V2-4 — Esqueleto de Navegação, Hub 2x2 & Separação Limpa de Telas (`V2-16..V2-18`)
- [x] **Etapa V2-16 (Nova Revisão Definitiva) — Arquitetura de Informação 2 Níveis (`Cockpit`, `Fluxo`, `Patrimônio`, `Casal`), Hub Colorido 2x2, Sidebar Descritiva `272px` & `Ajustes & Saúde` Utilitário (`23/23` suítes)**: refatoração completa de `SubModuleId` (`4 × 4 = 16` blocos sem duplicidade), `SuperTabViewMode = 'hub' | 'module' | 'settings'`, criação de `SuperTabHubScreen.tsx` e `SubModuleContextBar.tsx`, Sidebar `272px` com subtítulos literais, Dock Mobile sem truncar `"Patrimônio"`, remoção da lupa concorrente no `GlobalHeader.tsx` (mantendo `⌘K` silencioso) e rota `Ajustes & Saúde` dedicada
- [x] **Etapa V2-17 — Fatiamento Profundo de `Cockpit` (4 Blocos) & `Fluxo` (4 Blocos), Desacoplamento Total de `Plantões` fora de `Patrimônio`, Conexão aos Motores V2 & Suíte #24 (`24/24` suítes, `194` asserções, `20/20` Leis)**: extração de `QuickBridgeModals.tsx` (`App.tsx` enxuto em ~258 linhas); fatiamento completo de `CockpitScreen` (`overview`, `SafeToSpendDetailView`, `PacingDetailView`, `FixedCommitmentsView`); desacoplamento total de `MedicalCareerScreen` + Oráculo PF/PJ (`TaxRegimeAndVaultCard` ligado a `taxShiftEngine` v2); `BestCardTodayCard` (`cardCycleEngine`, Lei #12) + alerta preventivo no `InstallmentCapGauge`; `FlowHubScreen` em dois modos dedicados (`ledger` com `RecurringRulesManagerPanel` e `budgets_rollover` com `ElasticityRolloverPanel` 60/30/10 e `AccountReconciliationPanel`); atalhos diretos do `SuperTabHubScreen`; e suíte `cockpitFluxoScenarios.selftest.ts` (Suíte #24)
- [x] **Etapa V2-18 — `Patrimônio` (Hierarquia Piramidal dos 3 Potes + Escudo D+0 + Juros Reais + Roteador de Sobras), `Casal` Puro, Central `SettingsScreen.tsx` & Suíte #25 (`25/25` suítes, `207` asserções, `20/20` Leis)**: desacoplamento total de `Plantões` fora de `WealthProtocolXScreen.tsx` (`254` linhas, Truth Strip no topo + 4 views dedicadas: `ShieldDetailView`, `ThreePotsGrid` piramidal em 2 níveis com editor de liquidez/taxas, `WealthProjectionsView` em CSS puro com `wealthProjectionEngine`, `WindfallRouterView` com `profileMode`); `CoupleHubScreen.tsx` (`123` linhas, zero `HouseholdSettingsPanel`, 4 views puras: `CoupleSyncView`, `CoupleAgreementsView` com Termômetro da Mesada Lei #19, `DecisionEntryView` com Catálogo de 20 itens / regra `1x` / Quarentena 48h, `WhatIfEntryView` com selo de isolamento Lei #16); central utilitária `SettingsScreen.tsx` (`466` linhas, 4 abas e cabeçalho editorial com diagnóstico `25/25 · 20/20`); `App.tsx` enxuto em `175` linhas; e `patrimonioCasalSettingsScenarios.selftest.ts` (Suíte #25)

### Onda V2-5 — Interfaces Complexas, Ritual do Café & 11 Gráficos Interativos (`V2-19..V2-26`)
- [ ] **Etapa V2-19 — Cockpit V2 (`SafeToSpend` + Reconciliação em 1 Toque + Elasticidade `60/30/10` + Recorrências & Anomalias)**: reconciliação bancária inline com motivo auditado e confirmação em 1 clique de pendências `CADÊNCIA`
- [ ] **Etapa V2-20 — Super-Aba Operações: Central de Recorrências, Calendário de Cadência, Radar de Cartões & Importação Aprendida**: gestão de `RecurringRule`, *Best Card Today* (`daysOfFloatToday`) e preview CSV/OFX com memória de estabelecimentos
- [ ] **Etapa V2-21 — Super-Aba Patrimônio: Os 3 Blocos de Liquidez (`D+0`/`D+1`/`D+30`) & Calculadora de Juros Compostos Reais (`CDI` vs. `IPCA`)**: badges de liquidez, trava da Barreira Lei #14 e simulador de metas
- [ ] **Etapa V2-22 — Protocolo DECISÃO UI (`DecisionArenaDrawer` / Tab)**: Arena Comparativa de 3 Caminhos, Catálogo Rápido dos 20 Itens em 5 grupos, Termômetro da Mesada carimbada e Fila de Quarentena 48h
- [ ] **Etapa V2-23 — Super-Aba Estratégia: Oráculo Fiscal Híbrido PF/PJ, VPL 2.0, Sandbox "E Se?" & Gemini Grounding V2.2**: medidor Fator R / `RBT12`, `PurchaseSimulatorModal` conectado ao cartão real e Sandbox comparativo não-destrutivo
- [ ] **Etapa V2-24 — Protocolo FECHAMENTO UI: Cerimônia Full-Screen do Ritual do Café em 7 Atos (`ClosingRitualModal`)**: fluxo completo Atos 0–6 (Modo Casal/Individual + Cold Start + Recalibração idempotente)
- [ ] **Etapa V2-25 — Micro-Protocolo GRÁFICOS Parte 1 (Gráficos SVG 1 a 6)**: Anel SafeToSpend, Barra Elasticidade `60/30/10`, Curva Ritmo, Área Calendário Vales, Linha Ciclo Cartões e Barras Tripartites com *drill-down* clicável
- [ ] **Etapa V2-26 — Micro-Protocolo GRÁFICOS Parte 2 (Gráficos SVG 7 a 11)**: Tendência Macro 3–24m, Composto Nominal vs. IPCA, Matriz Hospitalar `D+X` × Glosa, Arco `RBT12`/Fator R e Cascata Decisão/Fechamento com *drill-down* clicável

### Onda V2-6 — Acabamento Flagship, Acessibilidade & Certificação Final (`V2-27..V2-29`)
- [ ] **Etapa V2-27 — Motion System Camada 2, Interpolação Numérica Hero (`280ms`), Skeletons Zero-CLS & `prefers-reduced-motion`**: animação progressiva nos 11 gráficos e contagem tátil dos valores principais
- [ ] **Etapa V2-28 — Auditoria Visual Multi-Device & Acessibilidade WCAG AA**: validação de contraste nos 8 tokens, navegação por teclado, `:focus-visible` e alvos `>= 44x44px` em Mobile/Tablet/Desktop
- [ ] **Etapa V2-29 — Certificação Final V2.2 (20 Leis Invioláveis + Suíte Completa + Browser QA + PWA Cache Bump)**: atualização de `runtimeInvariantAudit.ts` (20/20), `runAllSelfTests.ts` (100% aprovado), `sw.js` e `SystemDiagnosticsModal.tsx`

