# 06_ROADMAP_V2_MASTER — Governança, 10 Protocolos & Plano das 24 Etapas V2

> **Versão:** 2.0 (Evolução Estrutural sobre a Base V1 100% Auditada)  
> **Base Ancorada:** V1 completa (Etapas 01–22 concluídas, 10/10 Leis Invioláveis verificadas em tempo real, 12/12 suítes com 99 asserções aprovadas).  
> **Princípio Inegociável:** Toda evolução da V2 preserva integralmente os 6 Acertos Primorosos da V1 — aritmética inteira em `Cents` (`src/utils/currency.ts`), `SafeToSpend` verificável, tripartição da fatura com ocorrência única de `InstallmentPurchase`, competência vs. caixa médico, equalização do casal com Modo Copiloto e auto-auditoria ao vivo.

---

## 1. Visão Estratégica & Cruzamento Bidimensional dos 10 Protocolos

A V2 do **Juntô** nasce do cruzamento matricial entre **5 Protocolos Gregos** (camadas técnicas evolutivas em ordem de dependência) e **5 Protocolos Institucionais** (pilares de produto diagnosticados pela auditoria da V1 e pela simulação multi-agente MiroFish):

| Camada Técnica (Protocolo Grego) | Pilar de Produto (Protocolo Institucional) | Transformação Estrutural & Contratos Associados |
| :--- | :--- | :--- |
| **ALFA** — Fundação & Navegação | **EIXO** — Clareza Espacial e Separação de Domínios | Desacoplamento total entre **Patrimônio** (`WealthProtocolXScreen`) e **Plantões Médicos** (`MedicalCareerScreen`); substituição da `NavDestination` V1 (`wealth_medical` acoplado) pelas **4 Super-Abas Institucionais** (`Cockpit`, `Operações`, `Patrimônio`, `Estratégia`); criação do **Command Launcher Bento Colorido (2x2)** com KPIs vivos ao tocar novamente na aba ativa; expansão da **Sidebar Desktop** com árvore hierárquica colorida. |
| **BETA** — Automação & Tempo | **CADÊNCIA** — Ritmo Recorrente e Inteligência de Ciclo | Motor de **Recorrências Automáticas** (`recurringEngine.ts` — contas fixas, receitas e escalas de plantão) com idempotência por `(ruleId, monthKey)` (**Lei #11**) e detector de anomalias (`> 20%` acima da média móvel); **Radar Visual de Ciclo de Cartão** (`cardCycleEngine.ts` — fechamento, melhor dia de compra hoje, vencimento, *float*, **Lei #12**); **Dicionário Aprendido de Categorização** (`LearnedMerchantRule[]`) na importação CSV/OFX. |
| **GAMA** — Acumulação & Liquidez | **LASTRO** — Rigor Patrimonial Real e Juros Compostos | Evolução dos 3 Potes (`shield_p1`, `dreams_p2`, `freedom_p3`) em **3 Blocos de Patrimônio** (*Bloco 1: Escudo*, *Bloco 2: Sonhos*, *Bloco 3: Longo Prazo*) com motor puro de **Juros Compostos Reais** (`wealthProjectionEngine.ts` em `Cents` e *basis points* `bps`, deflação `IPCA` e IR — **Lei #13**), datas estimadas de conquista e **Barreira de Liquidez `D+0`/`D+1`** obrigatória no Escudo (**Lei #14**). |
| **DELTA** — Simulação & Inteligência | **ORÁCULO** — Decisão Antecipada e Inteligência Tributária | Criação do **Laboratório Interativo "E Se?"** (`whatIfSandboxEngine.ts`) 100% isolado em memória sem mutar `localStorage`/Firestore (**Lei #16**); upgrade do **Simulador VPL 2.0** conectado ao `availableLimitCents` real de cada `CreditCard` e à taxa líquida do Escudo; **Fiscal Médico Híbrido** (`PF Carnê-Leão` + `PJ Simples III/V com Fator R` + `PJ Lucro Presumido` e teto 12m — **Lei #15**); e *grounding* completo dos dados V2 no `geminiAdvisorService.ts`. |
| **ÔMEGA** — Polimento & Certificação | **VÉRTICE** — Excelência Flagship & Zero Regressão | Coreografia física de transições entre microambientes (respeitando `prefers-reduced-motion`), *skeletons* Bento com zero *layout shift*, revisão rigorosa de contraste WCAG AA / alvos `>= 44px` e certificação integral de **16 Leis Invioláveis** em `runtimeInvariantAudit.ts` + **18 Suítes de Regressão** em `runAllJuntoSelfTests()`. |

---

## 2. Matriz de Rastreabilidade: Auditoria V1 & Simulação Multi-Agente MiroFish

### 2.1. Os 6 Acertos Primorosos da V1 (100% Blindados na V2)
| # | Acerto Consolidado na V1 | Implementação Ancorada no Código Real | Regra de Blindagem na V2 |
| :-: | :--- | :--- | :--- |
| **1** | **Aritmética Inteira Estrita em Centavos** | `src/utils/currency.ts` (`sanitizeNumber`, `toCents`, `formatBRL`, `safeAdd`, `safeSub`, `splitInstallmentCents`, `allocateByWeights`) | Proibido operar valores financeiros em float na UI ou nos novos motores (`wealthProjectionEngine.ts` usa `Cents` + *basis points* `bps`). |
| **2** | **Liquidez Verificável (*Livre Hoje*)** | `src/domain/safeToSpendEngine.ts` (`calculateSafeToSpend`) + Acordeão `calculationMemory` | `BillReserveVault` e `TaxReserveVault` permanecem obrigatoriamente deduzidos antes da exposição do `safeToSpendCents`. |
| **3** | **Tripartição Exata & Ocorrência Única** | `src/domain/occurrenceProjection.ts` + `src/domain/creditDebitEngine.ts` (`buildInvoiceTripartiteSummary`) | Nenhuma compra parcelada (`installmentCount >= 2`) pode gerar `N` documentos físicos; `old + new + spot === totalInvoiceCents`. |
| **4** | **Competência vs. Caixa nos Plantões** | `src/domain/shiftsEngine.ts` + `src/domain/taxShiftEngine.ts` (`scheduled -> completed_pending -> paid_reconciled`) | Plantões não pagos continuam proibidos de inflar o `SafeToSpend` líquido presente. |
| **5** | **Equalização Bilateral & Copiloto WhatsApp** | `src/domain/partnerEqualizationEngine.ts` (`calculatePartnerEqualization`, `buildCopilotWhatsAppSummary`) | Mantém cálculo exato pelo Método dos Maiores Restos e resumo empático pronto para envio sem planilhas. |
| **6** | **Auto-Auditoria ao Vivo & Suíte Unificada** | `src/domain/runtimeInvariantAudit.ts` + `src/domain/runAllSelfTests.ts` + `SystemDiagnosticsModal.tsx` | Evolui aditivamente de 10 para 16 Leis e de 12 para 18 suítes sem remover nenhuma asserção da V1. |

### 2.2. Resolução Sistemática das Lacunas da V1 na Arquitetura V2
| Classificação (Auditoria V1 + MiroFish) | Diagnóstico Encontrado na V1 | Solução Formal na V2 | Protocolo & Etapas |
| :--- | :--- | :--- | :--- |
| **Acerto Incompleto #1** | Navegação acoplava `Plantões` e `Patrimônio` sob `wealth_medical`, ocultando ou comprimindo acesso em perfis médicos. | **4 Super-Abas** (`Cockpit`, `Operações`, `Patrimônio`, `Estratégia`) + **Command Launcher 2x2** com sub-módulos independentes e visíveis conforme `ProfileMode`. | `ALFA × EIXO` (`V2-04`, `V2-12`, `V2-13`, `V2-14`) |
| **Acerto Incompleto #2** | `FixedBill` e `MedicalShift` exigiam recriação manual todo mês para novos ciclos ou escalas fixas. | `RecurringRule` com geração idempotente em `recurringEngine.ts` e confirmação em 1 clique no Cockpit/Operações. | `BETA × CADÊNCIA` (`V2-05`, `V2-15`, `V2-16`) |
| **Acerto Incompleto #3** | Os 3 Potes possuíam apenas saldo manual e `mark_to_market` reativo, sem projeção real de juros compostos nem trava de liquidez. | `CompoundProjectionConfig`, taxas em `bps` (`CDI`, `IPCA`, IR), datas estimadas por meta e trava `D+0`/`D+1` no Escudo. | `GAMA × LASTRO` (`V2-07`, `V2-18`, `V2-19`) |
| **Acerto Incompleto #4** | Simulador VPL usava taxa fixa e limite agregado genérico sem olhar limite real de cada cartão nem permitir simulações combinadas do casal. | Simulador VPL 2.0 ligado a `CardCycleInsight` + taxa real do Escudo, e **Laboratório Sandbox "E Se?"** sem mutação do estado salvo. | `DELTA × ORÁCULO` (`V2-09`, `V2-20`, `V2-21`) |
| **Erro pela Metade #1** | `InvoiceTripartiteSummary` calculava `bestPurchaseDay` estático sem calcular quantos dias reais de *float* cada cartão oferece hoje. | `cardCycleEngine.ts` calcula `daysUntilClosing`, `daysUntilDueDate`, `daysOfFloatToday` e destaca o `isBestCardToday` no Radar Visual. | `BETA × CADÊNCIA` (`V2-06`, `V2-17`) |
| **Erro pela Metade #2** | `statementImportParser.ts` dependia apenas de dicionário estático e perdia correções manuais em importações seguintes. | `LearnedMerchantRule[]` aprende a categoria e o `ViewScope` escolhidos pelo usuário na triagem/importação e aplica nas próximas faturas. | `BETA × CADÊNCIA` (`V2-06`, `V2-17`) |
| **Erro pela Metade #3** | `taxShiftEngine.ts` aplicava alíquota única por household sem modelar múltiplos vínculos (`PF Carnê-Leão` vs. `PJ Simples Anexo III/V` com Fator R) nem teto de 12 meses. | `MedicalTaxProfile` híbrido por vínculo/hospital com cálculo progressivo PF, Fator R no Simples e alerta de faixa/teto 12m. | `DELTA × ORÁCULO` (`V2-08`, `V2-20`) |
| **Erro Completo #1** | Contas fixas com valor variável (luz/água/cartão) não alertavam desvios anormais frente ao histórico recente. | Detector de Anomalias (`AnomalyAlert`) comparando o valor atual com a média móvel de 3 ciclos (`> 20%` dispara alerta semântico). | `BETA × CADÊNCIA` (`V2-05`, `V2-15`, `V2-16`) |
| **Erro Completo #2** | Reserva com carência longa (`D+30` ou `LOCKED_LONG`) podia inflar artificialmente os `shieldedMonths` do Escudo. | `LiquidityTier` explícito por pote/ativo e Barreira de Liquidez bloqueando ativos `D+30`/`LOCKED_LONG` da contagem de emergência. | `GAMA × LASTRO` (`V2-07`, `V2-18`, `V2-19`) |
| **Erro Completo #3** | Ausência de visão consolidada de impacto cruzado (ex.: *"E se eu fizer +2 plantões noturnos e antecipar o notebook?"*) + Consultor Gemini sem dados de ciclo/juros/teto fiscal. | `whatIfSandboxEngine.ts` com painel comparativo `Baseline vs. Simulado` e *grounding* completo no `geminiAdvisorService.ts`. | `DELTA × ORÁCULO` (`V2-09`, `V2-21`) |

---

## 3. Plano Completo em 6 Ondas e 24 Etapas (`V2-01` a `V2-24`)

### Onda V2-1 — Documentação, Tipos & Seeds (`V2-01..V2-03`)
- [x] **Etapa V2-01 — Governança Documental, Matriz dos 10 Protocolos & Contratos Formais da V2** (criação de `06_`, `07_`, `08_` e atualização de `00_`, `01_`, `02_`, `03_`, `05_`)
- [x] **Etapa V2-02 — Esqueleto de Tipos V2 (`src/types/finance.ts`)**: introdução não-destrutiva de `SuperTabId`, `SubModuleId`, `ModuleAccentColor`, `RecurringRule`, `AnomalyAlert`, `CardCycleInsight`, `LearnedMerchantRule`, `LiquidityTier`, `BasisPoints`, `CompoundProjectionConfig`, `PotProjectionResult`, `MedicalTaxProfile`, `WhatIfScenarioDraft`, `WhatIfComparisonResult` e extensões opcionais em `Pot`, `Transaction`, `MedicalShift`, `HouseholdSettings` e `DomainSnapshotInput`
- [x] **Etapa V2-03 — Seeds V2 & Migração Segura Local-First (`src/data/seedHouseholdData.ts`, `storagePersistence.ts`, `FinanceContext.tsx`)**: `migrateSnapshotToV2(input)` pura, exportação `schemaVersion: 2` com validação retrocompatível de checksum V1/V2 e datasets multi-perfil (`medical_shift`, `couple_standard`, `college_mode`, `individual_solo`, `clean_slate`) enriquecidos com recorrências, `LiquidityTier`, `MedicalTaxProfile` e `learnedMerchantCategories`

### Onda V2-2 — Motores Matemáticos Puros & Suítes de Teste (`V2-04..V2-09`)
- [x] **Etapa V2-04 — Matriz Pura de Microambientes & Navegação (`src/domain/microenvironmentConfig.ts`)**: mapeamento determinístico das 4 Super-Abas $\times$ Sub-Módulos por `ProfileMode` e `ExperienceTier` + tokens semânticos de cor + Suíte #13
- [x] **Etapa V2-05 — Motor Puro de Recorrências & Detector de Anomalias (`src/domain/recurringEngine.ts`)**: projeção idempotente por `(ruleId, monthKey)` (**Lei #11**), média móvel de 3 ciclos e alertas `> 20%` + Suíte #14
- [ ] **Etapa V2-06 — Radar de Ciclo de Cartão & Memória de Importação (`src/domain/cardCycleEngine.ts`, upgrade `statementImportParser.ts`)**: cálculo exato de `daysUntilClosing`, `daysUntilDueDate`, `daysOfFloatToday`, `isBestCardToday` (**Lei #12**) e `LearnedMerchantRule` + Suíte #15
- [ ] **Etapa V2-07 — Motor de Juros Compostos Reais & Liquidez (`src/domain/wealthProjectionEngine.ts`, upgrade `shieldEngine.ts`)**: projeções em `Cents` + `bps` (`CDI`, `IPCA`, IR — **Lei #13**) e barreira `D+0`/`D+1` no Escudo (**Lei #14**) + Suíte #16
- [ ] **Etapa V2-08 — Inteligência Fiscal Médica Híbrida PF/PJ (`src/domain/taxShiftEngine.ts` v2)**: tabela progressiva Carnê-Leão, Simples Nacional Anexo III/V com Fator R, Lucro Presumido e alerta de faixa/teto 12m (**Lei #15**) + Suíte #17
- [ ] **Etapa V2-09 — Laboratório Sandbox "E Se?" & VPL 2.0 (`src/domain/whatIfSandboxEngine.ts`, upgrade `creditDebitEngine.ts`)**: simulações combinadas isoladas em memória (**Lei #16**) e integração de VPL com limite por cartão + Suíte #18

### Onda V2-3 — Seletores Únicos & Estado Reativo (`V2-10..V2-11`)
- [ ] **Etapa V2-10 — Expansão da Fachada `domainSelectors.ts`**: exposição dos novos seletores puros (`recurringSummary`, `anomalyAlerts`, `cardCycleInsights`, `wealthProjections`, `hybridTaxForecast`) preservando 100% os contratos usados pela V1
- [ ] **Etapa V2-11 — Evolução do `FinanceContext.tsx` & Persistência**: split de estado de navegação V2 (`activeSuperTab`, `activeSubModule`, `isLauncherOpen`), ações atômicas idempotentes de recorrência, aprendizado de merchant na importação, configuração de taxas/liquidez dos potes e perfis fiscais

### Onda V2-4 — Esqueleto de Navegação & UI Base (`V2-12..V2-14`)
- [ ] **Etapa V2-12 — Nova `FloatingPillDock` (4 Super-Abas), Sidebar Hierárquica & Motion System Camada 1**: 2 abas à esquerda do `+` (`Cockpit`, `Operações`), 2 à direita (`Patrimônio`, `Estratégia`), árvore colorida no Desktop e início da **Camada 1 do Motion System** (física tátil de clique `scale(0.97)`/`scale(0.93)`, indicador líquido na dock, hook `useAnimatedPresence` com `180ms` de saída real)
- [ ] **Etapa V2-13 — Command Launcher Bento Colorido (2x2) com KPIs Vivos & Cascata Bento**: abertura ao tocar novamente na Super-Aba ativa ou via atalho, com expansão radial animada (`scale(0.94) -> 1`), cascata Bento (`35ms` stagger), 4 cards coloridos exibindo métricas reais do snapshot e salto em 1 clique
- [ ] **Etapa V2-14 — Adaptação do `App.tsx`, `GlobalHeader.tsx` & `useKeyboardShortcuts.ts`**: roteamento completo por `SuperTabId`/`SubModuleId`, breadcrumbs contextuais e atualização dos atalhos de teclado (`1..4` Super-Abas, `0` Launcher)

### Onda V2-5 — Interfaces Complexas & Simuladores (`V2-15..V2-21`)
- [ ] **Etapa V2-15 — Cockpit V2 (`SafeToSpend` + Radar de Anomalias + Recorrências Pendentes)**: confirmação inline em 1 clique de contas/plantões recorrentes e cards de alerta > 20%
- [ ] **Etapa V2-16 — Super-Aba Operações: Central de Recorrências & Calendário de Cadência**: gestão completa de `RecurringRule` (despesas fixas, receitas recorrentes e escalas de plantão) sem duplicação
- [ ] **Etapa V2-17 — Super-Aba Operações: Radar de Cartões & Importação Aprendida**: gráfico/painel de ciclo dos cartões (*Best Card Today*, dias de *float*, limites) e preview CSV/OFX com regras aprendidas de categoria/escopo
- [ ] **Etapa V2-18 — Super-Aba Patrimônio: Os 3 Blocos de Liquidez & Governança `D+0`**: redesign de `ShieldTankHeroCard` e cards com badges `D+0` / `D+1` / `D+30` / `Carência` e trava visual da Barreira de Liquidez
- [ ] **Etapa V2-19 — Super-Aba Patrimônio: Calculadora Interativa de Juros Compostos Reais & Metas**: projeção visual nominal vs. poder de compra real (`IPCA`), prazos exatos dos Sonhos e horizonte do Bloco 3
- [ ] **Etapa V2-20 — Super-Aba Estratégia: Fiscal Médico Híbrido PF/PJ & VPL 2.0**: painel de regimes múltiplos (`PF` + `PJ` com medidor de Fator R e teto 12m) e `PurchaseSimulatorModal` conectado ao cartão selecionado
- [ ] **Etapa V2-21 — Super-Aba Estratégia: Laboratório Sandbox "E Se?" & Gemini AI Grounding V2**: interface lado a lado `Baseline vs. Simulado` sem mutar dados reais e atualização de `geminiAdvisorService.ts` com todos os sinais V2

### Onda V2-6 — Acabamento Flagship & Certificação Final (`V2-22..V2-24`)
- [ ] **Etapa V2-22 — Motion System Camada 2, Skeletons Bento & `prefers-reduced-motion`**: interpolação numérica suave (`280ms`) nos valores heróis, animação de desenho em gráficos de patrimônio/fatura, transições entre Super-Abas e sub-módulos sem layout shift e respeito integral a `prefers-reduced-motion`
- [ ] **Etapa V2-23 — Auditoria Visual & Acessibilidade WCAG AA Multi-Device**: validação de contraste nas 8 cores semânticas do Command Launcher, foco visível por teclado e alvos `>= 44x44px` em Mobile/Tablet/Desktop
- [ ] **Etapa V2-24 — Certificação Final V2 (16 Leis Invioláveis + 18 Suítes + Browser QA + PWA Cache Bump)**: atualização de `runtimeInvariantAudit.ts` (16/16), `runAllSelfTests.ts` (18/18), `sw.js` e `SystemDiagnosticsModal.tsx`
