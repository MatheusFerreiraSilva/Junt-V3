# 06_ROADMAP_V2_MASTER — Documento Mestre do Roadmap V2 (Protocolos 1–14, Etapas V2-01 a V2-39)

> **Versão:** V2.7 (Atualizado em `2026-12-21` após conclusão das Etapas **V2-36** e **V2-37**)  
> **Grafia Oficial:** **Juntô** (sempre com acento circunflexo).  
> **Referência Base:** `00_MASTER_INDEX.md` · `01_DESIGN_SYSTEM.md` · `02_MATH_INVARIANTS.md` (Leis #1–#26) · `03_ARCHITECTURE_STATE.md` · `04_FIREBASE_SECURITY.md` · `05_UX_FLOWS_CLICKS.md` · `07_CADENCE_AND_BILLING_SPEC.md` · `08_LASTRO_AND_ORACLE_MATH.md` · `09_ROLLOVER_AND_CLOSING_SPEC.md` · `10_DECISION_AND_CHARTS_SPEC.md` · `11_DOPAMINE_PROTOCOL_SPEC.md` · `12_REFINO_NAMING_PROTOCOL.md` · `13_FIRE_INDEPENDENCE_PROTOCOL.md` · `14_FIRE_PORTFOLIO_EXECUTION_PROTOCOL.md`.

---

## 1. Visão Geral & Os 14 Protocolos do Juntô

O Roadmap V2 evolui o núcleo Local-First auditado da V1 (`10/10 Leis`, `12/12 Suítes`) em uma arquitetura completa de **14 Protocolos**:

| # | Protocolo | Família / Domínio | Leis Invioláveis | Status Atual |
| :---: | :--- | :--- | :---: | :---: |
| **1** | **EIXO** | Navegação 2 níveis (`4 Super-Abas × 16 Blocos`), Command Launcher `⌘K`, Hubs coloridos `2×2` | — | **Concluído (`V2-04`, `V2-16`)** |
| **2** | **CADÊNCIA** | Recorrências (`monthly`/`biweekly`/`weekly`), materialização idempotente e anomalias `> 20%` | **#11** | **Concluído (`V2-05`, `V2-17`)** |
| **3** | **CICLO** | Radar de ciclo de cartões, dias reais de fôlego hoje e melhor cartão | **#12** | **Concluído (`V2-06`, `V2-17`)** |
| **4** | **IMPORTAÇÃO APRENDIDA** | Parser CSV/OFX/JSON, deduplicação automática e regras aprendidas por comerciante | **#11, #12** | **Concluído (`V2-06`, `V2-17`)** |
| **5** | **LASTRO** | Juros compostos reais (`bps`), deflação IPCA e trava de liquidez `D+0/D+1` do Escudo | **#13, #14** | **Concluído (`V2-07`, `V2-18`)** |
| **6** | **ORÁCULO FISCAL** | Híbrido PF/PJ, Fator R `28%`, `RBT12` Simples Nacional e Livro-Caixa médico | **#15** | **Concluído (`V2-09`, `V2-17`)** |
| **7** | **ORÁCULO "E SE?"** | Laboratório Sandbox isolado em memória sem mutar saldos reais | **#16** | **Concluído (`V2-13`, `V2-23`)** |
| **8** | **ROLLOVER** | Reconciliação bancária auditada em 1 toque e elasticidade `60/30/10` com carryover | **#17, #18** | **Concluído (`V2-10`, `V2-17`)** |
| **9** | **DECISÃO** | Custeio carimbado na mesada, Catálogo 20 itens, Arena 3 caminhos & Pausa de 48h idempotente | **#19** | **Concluído (`V2-11`, `V2-18`, `V2-22`)** |
| **10** | **FECHAMENTO** | Ritual do Café em 7 Atos e selo mensal idempotente | **#20** | **Concluído (`V2-12`, `V2-24`)** |
| **11** | **REFINO** | Voz Oficial Juntô (Apple + Gen Z leve), Dicionário dupla camada, orçamento mobile `390px` & Voz do Copiloto CVM | — | **Concluído (`V2-19`, `V2-35`)** |
| **12** | **DOPAMINA** | 5 Leis Éticas, Tiers 0–3, Cooldown 24h, Grace Window, Soft Foley Web Audio, Living Mesh, 6 humores do mascote & Sala de Cinema | — | **Concluído 100% (`V2-20`, `V2-21`, `V2-32`)** |
| **13** | **FIRE** | Independência Financeira (*Liberdade*, `SWR 4,0%/3,5%`, `Coast`, retirada grande, 5 marcos, Curva Fisher SVG & Sandbox `E se? FIRE`) | **#21–#26** | **Concluído (`V2-25`, `V2-26`, `V2-29`, `V2-31`, `V2-34`)** |
| **14** | **CARTEIRA** | Preset 4 ETFs (`WRLD11`, `IMAB11`, `B5P211`, `DIVO11`), Hamilton, Zero-IR, Radar `±5 p.p.`, Rosca Fina SVG, Snapshots Anuais, Gross-Up, Escudo Amarelo & `DARF 6015` | **#21–#26** | **Concluído (`V2-25`, `V2-27`, `V2-28`, `V2-30`, `V2-34`)** |

---

## 2. Histórico Consolidado das Etapas Concluídas (`V2-01` a `V2-24`)

### Onda V2-1 — Governança, Tipos & Migração Segura
- [x] **V2-01 — Governança Documental, Matriz dos Protocolos & Contratos Formais da V2:** Criação de `06_ROADMAP_V2_MASTER.md`, `07_CADENCE_AND_BILLING_SPEC.md`, `08_LASTRO_AND_ORACLE_MATH.md` e expansão de `02_MATH_INVARIANTS.md` (`#11–#16`).
- [x] **V2-02 — Esqueleto Completo de Tipos V2 (`src/types/finance.ts`):** Contratos `RecurringRule`, `CardCycleInsight`, `LearnedMerchantRule`, `ReconciliationAdjustment`, `AllowanceCommitment`, `WishQuarantineItem`, `MonthlyClosingRecord` e `MicroenvironmentDefinition`.
- [x] **V2-03 — Seeds Multi-Perfil V2 & Migração Segura V1 → V2:** `migrateSnapshotToV2` com `schemaVersion: 2`, hidratação idempotente sem perda de dados para `medical_shift`, `couple_standard`, `individual_solo` e `clean_slate`.

### Onda V2-2A — Núcleo Matemático Puro (Recorrências, Ciclo, Lastro, Oráculo)
- [x] **V2-04 — Matriz de Microambientes (`ALFA × EIXO`):** `microenvironmentConfig.ts` mapeando `4 Super-Abas × 16 Blocos` com KPIs vivos e Suíte #13.
- [x] **V2-05 — Motor Puro de Recorrências & Anomalias (`BETA × CADÊNCIA`):** `recurringEngine.ts`, idempotência **Lei #11**, alertas de anomalia `> 20%` e Suíte #14.
- [x] **V2-06 — Radar de Ciclo de Cartão & Memória de Importação:** `cardCycleEngine.ts` (**Lei #12** — dias reais de fôlego hoje) + regras aprendidas em `statementImportParser.ts` e Suíte #15.
- [x] **V2-07 — Juros Compostos Reais & Liquidez do Escudo (`GAMA × LASTRO`):** `wealthProjectionEngine.ts` em `Cents + bps`, deflação IPCA (**Lei #13**), trava `D+0/D+1` (**Lei #14**) e Suíte #16.
- [x] **V2-08 — Consolidação V2.2 (`09_`, `10_`, Leis #17–#20):** Documentação completa de `ROLLOVER`, `DECISÃO`, `FECHAMENTO` e os 11 Gráficos SVG.
- [x] **V2-09 — Oráculo Fiscal Híbrido PF/PJ & VPL 2.0:** `taxShiftEngine.ts` v2 (`RBT12`, Fator R `28%`, Livro-Caixa — **Lei #15**), `simulateInstallmentPurchaseV2` em `creditDebitEngine.ts` e Suíte #17.

### Onda V2-2B — Fechamento Matemático Completo & Certificação das 20 Leis
- [x] **V2-10 — Protocolo `ROLLOVER`:** `rolloverAndReconciliationEngine.ts` com reconciliação bancária auditada (**Lei #17**), elasticidade `60/30/10` e carryover (**Lei #18**), Suíte #18.
- [x] **V2-11 — Protocolo `DECISÃO`:** `decisionCatalogData.ts` (20 itens em 5 grupos) + `decisionEngine.ts` (custeio carimbado **Lei #19**, Arena 3 caminhos, Burn Gauge, Quarentena 48h), Suíte #19.
- [x] **V2-12 — Protocolo `FECHAMENTO`:** `monthlyClosingEngine.ts` cobrindo os 7 Atos do Ritual do Café e selo mensal idempotente (**Lei #20**), Suíte #20.
- [x] **V2-13 — Laboratório Sandbox `"E Se?"` & Auditor Live das 20 Leis:** `whatIfSandboxEngine.ts` (**Lei #16**), `runtimeInvariantAudit.ts` auditando **20/20 Leis**, Suíte #21.

### Onda V2-3 — Camada Reativa Central & Ações Atômicas
- [x] **V2-14 — Expansão da Fachada `domainSelectors.ts` V2.2:** `FullAppDomainSnapshot` expondo `recurrences`, `cardCycles`, `wealthProjections`, `rolloverSummary`, `allowanceCommitmentsSummary`, `closingEligibility` e `microenvironments`.
- [x] **V2-15 — Evolução do Estado Reativo `FinanceContext.tsx`:** Ações atômicas para recorrências, reconciliação, decisões carimbadas, quarentena 48h e fechamento mensal; Suíte #22 (`reactiveV2Layer.selftest.ts`).

### Onda V2-4 — Super-Abas, Motion System & Fatiamento Profundo
- [x] **V2-16 — Arquitetura de Informação 2 Níveis (`Cockpit`, `Fluxo`, `Patrimônio`, `Casal`):** `SuperTabHubScreen.tsx` colorido `2×2`, `FloatingPillDock.tsx` (Sidebar Desktop `272px` descritiva + Dock Tablet/Mobile sem truncamento), `SubModuleContextBar.tsx`, `CommandLauncherModal.tsx` (`⌘K`), `useAnimatedPresence.ts`, remoção da lupa concorrente no `GlobalHeader.tsx`, Suíte #23.
- [x] **V2-17 — Fatiamento Profundo de `Cockpit` (4 blocos) + `Fluxo` (4 blocos) & Desacoplamento de `Plantões`:** `SafeToSpendDetailView`, `FixedCommitmentsView`, `PacingDetailView`, `BestCardTodayCard`, `RecurringRulesManagerPanel`, `AccountReconciliationPanel`, `ElasticityRolloverPanel`, `TaxRegimeAndVaultCard`, `QuickBridgeModals.tsx` e Suíte #24 (`24/24` suítes).
- [x] **V2-18 — `Patrimônio` Piramidal, `Casal` Puro & Central `SettingsScreen.tsx`:** `ShieldDetailView`, `ThreePotsGrid`, `WealthProjectionsView`, `WindfallRouterView`, `CoupleSyncView`, `CoupleAgreementsView`, `DecisionEntryView`, `WhatIfEntryView`, `SettingsScreen.tsx` (4 abas) e Suíte #25 (`25/25` suítes).

### Onda V2-5 (Início — Voz, Dopamina & Arena Decisão)
- [x] **V2-19 — Protocolo `REFINO` (`2026-12-19`):** Voz Oficial Juntô (micro-elegância Apple + leveza jovem), dicionário dupla camada em `.ai-docs/12_REFINO_NAMING_PROTOCOL.md`, orçamento mobile `390px`, sinônimos ocultos no `⌘K` e Suíte #26 (`26/26` suítes).
- [x] **V2-20 — Protocolo `DOPAMINA` — Núcleo Puro (`2026-12-19`):** `src/types/dopamine.ts`, `src/domain/dopamineDirector.ts` (Tiers 0–3, Cooldown 24h, anti-rajada `600ms`/dedup `12h`, trava ética `safeToSpend <= 0`, Grace Window ISO-8601, Bandeja de Conquistas), `DopamineSimulationWorkbench.tsx` em `SystemDiagnosticsModal.tsx`, `.ai-docs/11_DOPAMINE_PROTOCOL_SPEC.md` e Suíte #27 (`27/27` suítes, `222` asserções, `20/20` Leis).
- [x] **V2-21 — Protocolo `DOPAMINA` — Tiers 0, 1 e 2 (`2026-12-19`):**
  - `src/services/softFoleyAudio.ts`: Web Audio procedural puro (`tick`, `settle`, `seal`, `chord_maj9`), zero `.mp3`, unlock preguiçoso por gesto, throttle `80ms` no tick.
  - `src/domain/dopamineMotionHelpers.ts`: `easeOutExpoCubic`, `interpolateIntegerCents` (sem `-0`/`NaN`), `AMBIENT_MOOD_TOKENS` (5 climas × 3 orbes × 2 temas), `ALL_MASCOT_MOODS` (6 humores únicos), `coalesceStageQueue`.
  - GPU 60fps em `src/index.css`: `.junto-living-mesh`, `.junto-film-grain` (SVG estático), `.junto-focus-pull-enter`, `.junto-mask-reveal`, `.junto-seal-pop`, `.junto-seal-ring`, `.junto-mascot-breathe`, `.junto-mascot-cheer` e suporte completo a `prefers-reduced-motion`.
  - Componentes: `AnimatedNumberRoll.tsx`, `LivingMeshCanvas.tsx`, `DopamineStageProvider.tsx` (palco global fora do `FinanceContext`, `SealToast` em `bottom-24 lg:bottom-6`, badge honesto `"Marco salvo · Cinema na V2-32"`), `JuntoMascot.tsx` (6 humores Dopamina + 5 legados).
  - Gatilhos reais em `OmniInputDrawer`, `StatementImportModal` (1 resumo Tier 2 sem spam), `AccountReconciliationPanel`, `RecurringRulesManagerPanel`, `ShiftsReceivablesBoard` (plantão pendente = calmo; repasse recebido = celebração líquida), `PotMovementModal` (marcos `1/3/6/12m`), `PartnerEqualizationCard`, `PurchaseSimulatorModal`.
  - `SettingsScreen.tsx` com `Testar som`, aviso de movimento reduzido e strip **Seu Ritmo Positivo** (`Cadência semanal`, `Protegido de impulsos`, `Marcos conquistados`). `DopamineSimulationWorkbench.tsx` com `Disparar preview visual no palco` e `Simular +48h nos itens pausados`.
  - **Suíte #28** (`src/domain/dopamineAudioAndVisualContracts.selftest.ts`).
- [x] **V2-22 — Arena Decisão (3 Caminhos Lado a Lado) & Ciclo Completo `"Deixar Esfriar (48h)"` (`2026-12-19`):**
  - Helper puro `src/domain/decisionArenaHelpers.ts`: `getWishCoolingStatus`, `resolveWishAsAvoidedPure` (idempotente por `wish_avoided:${id}`, **zero dinheiro fantasma** — nunca muta `accounts`/`transactions`/`safeToSpendCents`), `buildDecisionThreePaths` delegando exclusivamente a `decisionEngine.ts` e `cardCycleEngine.ts`.
  - Modularização de `DecisionEntryView.tsx` (`29,4 KB` → **`14,1 KB`**) em roteador enxuto com 2 pílulas (`Arena` | `Pausa de 48h` + badge) delegando para `src/components/couple/decision/`: `DecisionCatalogPicker.tsx`, `DecisionThreePathsCard.tsx` (Camada 3 expansível `"Como calculamos"`) e `WishQuarantineBoard.tsx` (`Protegido de impulsos` com `AnimatedNumberRoll`, banner pós-vitória com ponte manual `"Mandar pro Escudo"` abrindo `<PotMovementModal />`, `"Descartar teste"` sem inflar economia).
  - `FinanceContext.tsx` mantido enxuto (`102,9 KB` `< 104 KB`) com idempotência real em `updateWishQuarantineStatus` (`extendHours` opcional) e leitura fresca via `stateRef.current` em `recordDopamineEvent`.
  - **Suíte #29** (`src/domain/decisionArenaAndQuarantine.selftest.ts`) → **29/29 suítes, 245 asserções, 20/20 Leis em todos os 4 seeds**.

---

## 3. Onda A Concluída & Próximas Ondas (`V2-25` a `V2-39`)

### Onda A — Simuladores & Rituais Cinematográficos (`V2-23` a `V2-24`) ✅
- [x] **V2-23 — Simulador `"E Se?"` do Mês & Casal (`ORÁCULO`, `2026-12-20`):** `src/domain/whatIfWorkbenchHelpers.ts` (prefixo `__whatif_`, **Lei #16**, dedução fiscal em `medical_shift`, presets blindados, até 3 rascunhos em `junto_whatif_drafts_v1`). `WhatIfEntryView.tsx` (**`7.083 B`**) modularizado em `src/components/couple/whatif/` com comparação *Hoje vs. No cenário* e pontes conscientes. **Suíte #30** (`src/domain/whatIfWorkbench.selftest.ts`).
- [x] **V2-24 — Ritual do Café em 7 Atos (`FECHAMENTO`, `2026-12-20`):** `src/domain/coffeeRitualHelpers.ts` sobre `monthlyClosingEngine.ts` (zero reescrita de fórmula), UI modular em `src/components/couple/closing/`, janela dias `25–5` + **`Modo Prévia`** fora da janela, clima quente `coffee_ritual`, intenção sanitizada (`<= 140` chars), selo idempotente **Lei #20** (`MONTHLY_CLOSING_COMPLETED`), carta pro WhatsApp em 1 toque, histórico de temporadas, prévia diagnóstica e correções pós-auditoria (`ToastFeedback` sem colisão com `SealToast`, `FixedCommitmentsView` emitindo `'BILL_PAID'`). **Suíte #31** (`src/domain/coffeeRitual.selftest.ts`) → **31/31 suítes, 261 asserções, 20/20 Leis em todos os 4 seeds**.

### Onda B/C — Protocolos 13 & 14: Independência Financeira (`FIRE`) & `CARTEIRA` (`V2-25` a `V2-31`)
- [x] **V2-25 — Esqueleto Estrutural FIRE & Carteira (`2026-12-20`):** Docs `13_FIRE_INDEPENDENCE_PROTOCOL.md` e `14_FIRE_PORTFOLIO_EXECUTION_PROTOCOL.md`, `src/types/fire.ts` (`Cents`/`Bps`, `taxRegime` extensível), `firePortfolioDefaults.ts` (preset 4 ETFs `45/25/15/15` zerado, fiscal BR dez/2026 pós-MP 1.303/2025), `fireBackupSchema.ts` (JSON anti-`__proto__` zero-throw + CSV anti-injection), `fireStoragePersistence.ts` (`junto_fire_portfolio_v1`), `FirePortfolioContext.tsx` isolado (`+0 B` em `FinanceContext.tsx`), Hub `Patrimônio` `2×2` (`Escudo · 3 Potes · Liberdade · Carteira`, `Projeções`/`Sobras` como abas internas de `3 Potes`), `FireFreedomEntryView`, `FirePortfolioEntryView`, sinônimos `⌘K`, **Leis #21–#26** (`26/26`) & **Suíte #32** (`32/32`).
- [x] **V2-26 — Motor Puro `fireIndependenceEngine.ts` & Auto-Testes (`2026-12-20`):** `SWR 4,0%/3,5%`, retorno real líquido, margem Δ, Fisher, *Coast FIRE*, simulação mensal (até 3 degraus de aporte, teto `1.200m`), grande saque único, Folga Extra, escada dos 5 marcos & **Suíte #33** (`fireIndependenceEngine.selftest.ts`).
- [x] **V2-27 — Motores Puros `contributionAllocationEngine.ts` & `fireWithdrawalEngine.ts` (`2026-12-20`):** Hamilton em `BigInt`, Aporte Zero-IR (`deficit` & `min_orders`), cotas inteiras + troco, Radar `±5 p.p.`, gross-up exato lendo `pillar.taxRegime`, water-filling + fallback proporcional, Escudo Amarelo (`B5P211`), `DARF 6015` (`< R$ 10` acumula), compensação exclusiva RV, commits imutáveis (Leis #21–#26) & **Suíte #34** (`firePortfolioEngines.selftest.ts`).
- [x] **V2-28 — UI Simples P14 — Carteira FIRE (`src/components/fire/portfolio/`, `2026-12-20`):** 4 pilares nas cores WCAG AA (`WRLD11` / `IMAB11` / `B5P211` / `DIVO11`), barra segmentada Alvo vs. Atual, `"Total que você pôs"` vs. Valor Atual + Resultado, selos `DARF 6015` vs. `Retido na fonte` (+ códigos IRPF), filtro `Casal / Membro 1 / Membro 2` (`'joint' | 'partnerA' | 'partnerB'`), Drawers `Registrar Aporte` (Hamilton + cotas/troco opcional + Tier 1 Dopamine) e `Atualizar Saldos` (+ Snapshot Anual idempotente), Contador Zen, histórico/backup recolhíveis, correção da Auditoria #1 em `fireBackupSchema.ts` & **Suíte #35** (`firePortfolioUiHelpers.selftest.ts`).
- [x] **V2-29 — UI Simples P13 — Liberdade FIRE (`src/components/fire/freedom/`, `2026-12-20`):** Hero FIRE (`Renda já desbloqueada`, meta FIRE, saldo, `%`, switch `4,0% | 3,5%`, toggle `Real | Nominal` Fisher, Margem Real Δ, *Piloto automático / Coast*, ETA, `<JuntoMascot />`, atalhos 1-toque), barra segmentada nas 4 cores, Escada dos 5 Marcos (`1º Milhão`, `Piloto automático`, `Essencial`, `Alvo`, `Conforto`), `HorizonGoalsSheet` validado, pílula opcional silenciosa no `CockpitScreen.tsx` (opt-in padrão `false`) & **Suíte #36** (`fireFreedomUiHelpers.selftest.ts`, **`36/36` · `26/26`**).

### Onda C — UI Avançada, Saques & Sandbox `E se? FIRE` (`V2-30` a `V2-31`) ✅
- [x] **V2-30 — Execução Avançada & Saques (`src/components/fire/portfolio/`, `2026-12-20`):** Sub-abas `Carteira | Saques` em `FirePortfolioEntryView.tsx` (`< 8 KB`), `DriftRadarCard` (`±5 p.p.` centrado em `0 p.p.`), `EditPillarsDrawer` (`100%` exato + restaurar `45/25/15/15` + banda `[1..20 p.p.]` + cadência Zen `1–24m`), `RecordContributionDrawer` (`Alvo fixo | Zero-IR | Menos ordens` + desvio antes→depois + `Copiar 4 ordens`), `WithdrawalSimulatorPanel` (`Mercado normal | Escudo Amarelo B5P211`, `Antes → Vender → Depois`, `DARF 6015` vs `Retido na fonte`, zero mutação) & **Suíte #37** (`fireExecutionAndWithdrawalUi.selftest.ts`).
- [x] **V2-31 — Sandbox `"E se? FIRE"` (`__fire_whatif_`, `2026-12-20`):** Sub-abas `Visão geral | E se? FIRE` em `FireFreedomEntryView.tsx` (`< 6 KB`), persistência 100% isolada `junto_fire_whatif_v1` (prefixo `__fire_whatif_`, máx. `5` cenários), até `4` degraus de aporte agnósticos, até `3` saques únicos futuros (`lumpSumCapped`), `Folga extra mensal`, horizonte `10–30a`, comparação Base vs. Simulação nos 5 marcos, ponte `Aplicar só as metas` em 2 passos & **Suíte #38** (`fireWhatIfSandbox.selftest.ts`, **`38/38` · `26/26`**).

### Onda D — Cinema Tier 3, Gráficos SVG & Copiloto Juntô (`V2-32` a `V2-35`) ✅
- [x] **V2-32 — Cutscenes Full-Screen Tier 3 & Sala de Cinema (`DOPAMINA` Final, `2026-12-20`):** Cofre isolado **`junto_cinema_vault_v1`** (`cinemaVaultHelpers.ts` + `useCinemaVault.ts`) com 7 marcos raros (`first_serene_closing`, `shield_full`, 5 marcos FIRE), overlay full-screen letterbox com `Press & Hold` (`Space`/`Esc`), `playMaj9CinemaChord` em Web Audio, `Sala de Cinema` com `Reassistir` + `"Prévia da Sala (Maj9)"`, detecção FIRE sem loop no `F5`, respeito a `prefers-reduced-motion` & **Suíte #39** (`cinemaVaultAndTier3.selftest.ts`).
- [x] **V2-33 — Primitivas SVG Puras & 3 Gráficos Interativos de Fluxo (`2026-12-20`):** `flowChartsViewHelpers.ts` + `src/components/charts/` (`ChartTooltipPill`, `SvgAreaTrendChart`, `SvgHorizontalComparisonBars` com zero libs externas, toque/teclado WCAG AA), integrados em `CashflowCalendarForecast.tsx` (`Curva de Caixa Projetado`), `CategoryBudgetsPanel.tsx` (`Comparativo Orçado vs. Realizado`) e `ElasticityRolloverPanel.tsx` (`60/30/10`) & **Suíte #40** (`flowChartsViewHelpers.selftest.ts`, **`40/40` · `26/26`**).
- [x] **V2-34 — Gráficos SVG Interativos de Patrimônio & FIRE (`Zero Libs Externas`, `2026-12-20`):** Reaproveita `src/components/charts/` + nova primitiva `SvgThinDonutChart.tsx` e helpers puros `src/domain/wealthAndFireChartsHelpers.ts` para entregar: (1) Rosca fina dos 4 ETFs `Atual vs Alvo` (`PortfolioDonutAndDriftChart` com estado `target_ghost` em `R$ 0,00`), (2) Linha do tempo de Snapshots Anuais `Valor vs Você pôs` (`PortfolioSnapshotsTimelineChart`), (3) Curva dupla `Real vs Nominal` (Fisher) em `Liberdade` (`FreedomRealVsNominalChart`) e (4) Rosca dos `3 Potes` em `Patrimônio` (`ThreePotsDonutCard`), além de **Suíte #41** (`wealthAndFireChartsHelpers.selftest.ts`). *(Reconciliação de escopo: gráficos extras opcionais como horizonte macro/matrizes fiscais permanecem como polimento não bloqueante para a Onda E).*
- [x] **V2-35 — Copiloto Juntô (Voz Oficial, Contexto Sanitizado & Guardrails CVM, `2026-12-20`):** Módulo puro `src/domain/copilotContextAndGuardrails.ts` gerando snapshot agregado mínimo sem PII nem `__fire_whatif_`/`__whatif_`, prompt oficial Refino, auditoria pós-resposta `sanitizeAndAuditCopilotReply` (aviso educativo CVM anti-recomendação + normalização segura `Juntô` vs `"junto com"`), `4–5` chips contextuais, fallback determinístico `offline_local`, refatoração de `geminiAdvisorService.ts` + `GeminiAdvisorDrawer.tsx` (`Copiloto Juntô`, status online/offline honesto, `Copiar`, `openSubModule` direto, `Esc`) & **Suíte #42** (`copilotContextAndGuardrails.selftest.ts`, **`42/42` · `26/26`**). *(Reconciliação de escopo: a antiga auditoria WCAG/E2E da V2-35 segue consolidada na Onda E `V2-36..V2-39`).*

### Onda E — Acabamento de Lançamento, QA & Selo 1.0 (`V2-36` a `V2-39`)
- [x] **V2-36 — Onboarding Simplificado `"Cinema Light"` (`< 60s`, `2026-12-21`):** Refatoração de `OnboardingWizardModal.tsx` + `OnboardingStepPanels.tsx` sobre helper puro `onboardingCinemaLightHelpers.ts` (rascunho isolado `junto_onboarding_draft_v1`, 3 passos serenos: *Solo/Casal + Geral/Carreira médica*, *Começar do zero vs Dados de exemplo*, *Liberdade/FIRE opcional + Warm Paper/Obsidian Studio ao vivo*, zero nomes pessoais hardcoded, sempre pulável e retomável, `Esc`/`Enter`, alvo de toque `>= 44px`, zero truncamento em `390px`) & **Suíte #43** (`onboardingCinemaLight.selftest.ts`).
- [x] **V2-37 — Performance, Code-Splitting, Acessibilidade WCAG AA & Segurança de Chunks PWA (`2026-12-21`):** Helper puro `perfAndA11yHelpers.ts` + `LazyModuleFallback.tsx` anti-CLS, `React.lazy` + `Suspense` em todas as telas secundárias e modais pesados (`index-*.js`: `1.055,89 kB` → **`238,46 kB`**, gzip `191,35 kB` → **`50,54 kB`**, **`-77,4%`**), `vite.config.ts` (`import.meta.dirname`, `manualChunks` real sem deps fictícias, `chunkSizeWarningLimit: 600`), `AppErrorBoundary.tsx` com recuperação graciosa de `ChunkLoadError` offline/update, `public/sw.js` (`junto-shell-v2`, `cache-first` para `/assets/*.js` e `/assets/*.css`), skip link + `#main-content` + `aria-current="page"` + `focus-visible` + `prefers-reduced-motion`, toggle PII-free `Versão curta (sem nomes)` em `CopilotWhatsAppCard.tsx` via `buildWhatsAppBriefText` & **Suíte #44** (`perfAndA11yContracts.selftest.ts`, **`44/44` · `26/26`**). *(Reconciliação de escopo: o hardening de `firestore.rules`, Backup/Restore E2E com checksum e compatibilidade V1 → V2.3 seguem consolidados em **`V2-38`**, mantendo `+0 B` nesta rodada).*
- [ ] **V2-38 — Segurança Firestore, Backup/Restore E2E com Checksum, Compatibilidade V1 → V2.3 & Sync FIRE.**
- [ ] **V2-39 — Selo Oficial Juntô 1.0 & Congelamento Documental.**

---

## 4. Regras de Integridade Contínua
1. `02_MATH_INVARIANTS.md` e os motores matemáticos `*Engine.ts` nunca são alterados por etapas visuais ou de copy.
2. `firestore.rules` permanece intacto enquanto `dopamineProfile` e novos dados continuarem residindo dentro de `households/{householdId}.snapshotPayload` sanitizado por `migrateSnapshotToV2` + `stripUndefinedDeep`.
3. `src/context/FinanceContext.tsx` deve permanecer `< 104 KB` (zero áudio, zero timers e zero animações dentro do contexto financeiro).
4. Toda etapa concluída exige: `tsc --noEmit` limpo, `runAllJuntoSelfTests()` 100% verde (`44/44`), `auditSnapshotInvariants()` `26/26` em todos os 4 seeds e verificação real no navegador em Desktop/Tablet/Mobile.
