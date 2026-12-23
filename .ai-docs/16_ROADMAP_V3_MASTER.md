# 16 · ROADMAP V3 MASTER — Onda Pós-V2 / Expansão Calma do Juntô (`v1.0.1` → `V3`)

**Grafia oficial obrigatória:** **Juntô** (sempre com acento circunflexo).  
**Documento de referência:** `.ai-docs/16_ROADMAP_V3_MASTER.md`  
**Princípio-guia:** Evoluir o **Juntô** sem perder a serenidade do *Warm Paper* & *Obsidian Studio*, sem dependência de bancos ou IA externa, mantendo cada centavo em inteiro (`Cents`) e pesos em pontos-base (`Bps`).

---

## 1. Fronteira Fechada da V3 (O que NÃO entra na V3)

Estes limites são permanentes na V3 — nenhuma rodada deve quebrá-los:

1. **Zero bot de WhatsApp e zero leitura automática de mensagens:** o Juntô apenas monta texto calmo pronto para copiar e colar manualmente na conversa.
2. **Zero Open Finance / conexão bancária automática:** lançamentos entram por registro rápido (`N`), importação local de extrato (CSV/OFX) ou revisão do casal.
3. **Zero funil de aquisição, plano estudante obrigatório ou travas por dias de uso:** todos os perfis e telas continuam abertos sem bloqueios comerciais.
4. **Preservação integral da identidade V2:** manter *Warm Paper*, *Obsidian Studio*, *Protocolo Dopamina*, *Protocolo Refino*, *Sala de Cinema* e alíquota configurável da caixinha de impostos intactos.
5. **Zero novas dependências pesadas de gráficos ou runtime:** gráficos seguem em SVG puro (`src/components/charts/`) e testes determinísticos rodam em Node/navegador sem peso extra.

---

## 2. Dicionário Oficial V3 (Protocolo Refino)

Toda cópia visível ao usuário deve usar português do Brasil simples, humano e profissional, mantendo eventuais sinônimos técnicos apenas ocultos no buscador `⌘K`:

| Termo Técnico / Interno | Termo Oficial Visível na UI do **Juntô** |
|---|---|
| `Backup Reminder / Local Snapshot` | **Lembrete de backup / Hora de guardar uma cópia** |
| `Snooze` | **Ocultar por hoje** |
| `Copilot WhatsApp Export` | **Resumo pronto para WhatsApp (Copiar e colar)** |
| `CI Pipeline / Self-tests` | **Checagem automática de integridade** |
| `Drift / Allocation` | **Divisão Atual vs. Alvo** |
| `FIRE Portfolio / Independence` | **Carteira de Longo Prazo & Liberdade** |
| `What-If Sandbox` | **Simulação "E se?"** |

---

## 3. As 12 Regras Invioláveis da V3 (`V3-01` .. `V3-12`)

1. **`V3-01` — Integridade Contínua:** toda alteração passa por `typecheck`, `vite build`, todas as suítes determinísticas (47+) e as 26 Leis Invioláveis.
2. **`V3-02` — Calendário Local Sem Desvio UTC:** lembretes de data e dia local usam sempre ano/mês/dia do aparelho (`AAAA-MM-DD`), nunca `toISOString().slice(0, 10)`.
3. **`V3-03` — Aviso Calmo de Backup (Sem Alarmismo):** o lembrete local de backup aparece só após 7+ dias sem cópia, é suprimido na nuvem ativa, no onboarding, no estado limpo, em modais e na Sala de Cinema.
4. **`V3-04` — Transparência WhatsApp:** o cartão de resumo deixa explícito que não existe robô, leitura automática de mensagens nem dependência de IA.
5. **`V3-05` — Gráficos SVG Resilientes:** zero `NaN` ou `Infinity`, estado vazio calmo quando a soma é zero e acessibilidade (`role="img"`, `aria-label` e teclado).
6. **`V3-06` — Parede de Vidro em Motores:** motores financeiros e persistência base (`Cents`/`Bps`, `storagePersistence`, `firestore.rules`) só evoluem quando houver contrato explícito e suíte dedicada.
7. **`V3-07` — Isolamento Absoluto de Rascunhos:** simulações (`__whatif_`, `__fire_whatif_`) jamais contaminam saldos reais, snapshots ou backups.
8. **`V3-08` — Zero PII em Diagnósticos e Telemetria Local:** relatórios técnicos jamais expõem nomes, CPF, e-mail, saldos ou chaves.
9. **`V3-09` — Orçamento Mobile 390px:** nenhuma aba, pílula ou banner quebra linha de forma feia ou ultrapassa a largura da tela em `390px`.
10. **`V3-10` — Dualidade Warm Paper & Obsidian Studio:** todo componente novo nasce compatível com os dois temas e contraste WCAG AA.
11. **`V3-11` — Ações Seguras em Exportação/Restauração:** exportação JSON atualiza o marco de cópia segura sem bloquear caso o `localStorage` esteja indisponível.
12. **`V3-12` — Documentação Sincronizada:** `.ai-docs/00_MASTER_INDEX.md` e `README.md` refletem sempre o estado real de suítes, protocolos e versão.

---

## 4. Mapa das 15 Rodadas V3 (`V3-01` .. `V3-17`)

- **Rodada 1 (`V3-01` + `V3-02` · Protocolo 16 — `v1.0.1`) `[x]`**
  - `[x]` `V3-01`: Higiene técnica, `version: 1.0.1`, revisão de foco/ARIA no dock, validação de code-splitting e pipeline CI (`.github/workflows/ci.yml`) rodando `typecheck`, `build`, 47 suítes e 26 leis.
  - `[x]` `V3-02`: Lembrete local de backup (`backupReminderHelpers.ts` + Suíte #47 + `BackupReminderBanner` com regra iPhone/Safari e supressão em modais/Sala de Cinema), blindagem extra dos gráficos SVG e clarificação do cartão de resumo para WhatsApp.
- **Rodada 2 (`V3-03` · Protocolo 16: Sync FIRE Suave & Ponte de Leitura) `[x]`**
  - `[x]` `V3-03`: Controlador puro `fireAutoSyncController.ts` (opt-in, espera 2,5 s, envio único, dedupe, fila offline, backoff `5s → 15s → 45s → 120s` e escolha humana em conflitos), ponte de leitura `familyFinancialSnapshot.ts` + `useFamilyFinancialSnapshot.ts` (Pote 3 vs. FIRE sem dupla contagem), cobertura parcial no `BackupReminderBanner`, painel atualizado em `CoupleSyncView.tsx` & Suítes #48 e #49 (`49/49` suítes, `26/26` leis).
- **Rodada 3 (`V3-04` · Protocolo 17: Engine do Dinheiro da Família) `[x]`**
  - `[x]` `V3-04`: `familyPoolHelpers.ts`, `SplitPaymentLeg` / `splitPayments` (conciliação bancária multi-conta contada 1× no ledger com badge `Divisão entre bancos`), modo `family_pool` (`Dinheiro da Família` · `Sem acerto entre vocês`, caixa conjunto somando contas operacionais, `settlementAmountCents = 0`, `buildPartnerSettlementTransactionParams` retornando `null`), migração idempotente preservando `legacySplitOptIn` e `migratedFromSplitMode`, validação em `runtimeInvariantAudit.ts` (Leis #1 e #8), atualização do resumo WhatsApp/Ritual/Snapshot & Suíte #50 (`50/50` suítes, `26/26` leis).
- **Rodada 4 (`V3-05` · Protocolo 17: Telas do Dinheiro da Família) `[x]`**
  - `[x]` `V3-05`: `familyPoolViewHelpers.ts` + `<SplitPaymentEditor />` integrado de forma mínima ao `OmniInputDrawer.tsx`, `UnifiedLedgerList.tsx` com badge expansível `Divisão entre bancos · N bancos`, `PartnerEqualizationCard.tsx` (Dinheiro da Família como padrão, barras horizontais por banco *"Em qual banco está o dinheiro hoje"*, estados Vazio/Carregando/Erro e botão `"Voltar ao Dinheiro da Família"` no Modo antigo), `HouseholdSettingsPanel.tsx` (`Organização do dinheiro` + opt-in secundário `"Reativar modo antigo"`), `CoupleAgreementsBoard/View`, `CoffeeRitualView` / `ActsCoupleIntentionAndSeal` (`Ato 4 · Resultado da Família`), `microenvironmentConfig.ts` + `CopilotWhatsAppCard` + `SettingsScreen` (`51/51`) & Suíte #51 (`familyPoolUiContracts.selftest.ts`, `51/51` suítes, `26/26` leis).
- **Rodada 5 (`V3-06` · Protocolo 18: Engine Liberdade = Carteira FIRE) `[x]`**
  - `[x]` `V3-06`: Saneamento do CI (`.github/workflows/ci.yml` sem `cache: npm` / fallback `bun.lock` + execução de `familyPoolUiContracts.test.ts`), novo módulo puro `freedomFireBridge.ts` (fonte canônica única `Liberdade = Carteira FIRE`, zero dupla contagem, migração assistida idempotente com rateio exato Hamilton, fila idempotente `Aporte a distribuir` e prevenção de débito bancário duplicado), alinhamento retrocompatível em `familyFinancialSnapshot.ts`, `wealthProjectionEngine.ts`, `wealthCoupleHelpers.ts`, `wealthAndFireChartsHelpers.ts`, `domainSelectors.ts`, backups (`storagePersistence.ts`, `fireBackupSchema.ts`), ações mínimas sem dependência circular em `FinanceContext.tsx` e `FirePortfolioContext.tsx`, Regra V3-04 em `runtimeInvariantAudit.ts` & Suíte #52 (`52/52` suítes, `26/26` leis).
- **Rodada 6 (`V3-07` · Protocolo 18: Telas Liberdade = Carteira FIRE) `[x]`**
  - `[x]` `V3-07`: `freedomFireViewHelpers.ts`, `Pot3MirrorCard.tsx` (espelho somente-leitura de Liberdade = Carteira FIRE), `Pot3MigrationBanner.tsx` (migração assistida idempotente em 3 colunas equilibradas), `PendingFireQueueCard.tsx` (fila `Em trânsito para a Carteira FIRE`), alinhamento canônico do pulso do card `3 Potes & Metas` no hub `Patrimônio` (`SuperTabHubScreen.tsx`), estado de pré-preenchimento elevado em `App.tsx` para abertura automática do `RecordContributionDrawer`, roteamento de Renda Extra para `Aporte a distribuir`, aviso anti-duplo débito e Suíte #53 (`freedomFireUiContracts.selftest.ts`, `53/53` suítes, `26/26` leis).
- **Rodada 7 (`V3-08` · Protocolo 19: Engine Gasto Real, Gasto Programado e Guardado para Fatura) `[x]`**
  - `[x]` `V3-08`: `spendingTruthEngine.ts` (Pilar 1: `Gasto real`, `Fora da rotina` e `Média de 6 meses` com janelas fechadas e histórico curto honesto; Pilar 2: `Gasto programado` reaproveitando `recurringRules` e `fixedBills`; Pilar 3: `Guardado para fatura` sem dupla contagem com `Livre Hoje`), tipos opcionais em `src/types/finance.ts`, persistência/migração em `storagePersistence.ts`, seção `spendingTruth` em `familyFinancialSnapshot.ts`, `auditSpendingTruthRule` em `runtimeInvariantAudit.ts`, 4 ações cirúrgicas em `FinanceContext.tsx` & Suíte #54 (`spendingTruthEngine.selftest.ts`, `54/54` suítes, `26/26` leis).
- **Rodada 8 (`V3-09` · Protocolo 19: Telas Gasto Real, Gasto Programado e Guardado para Fatura) `[x]`**
  - `[x]` `V3-09`: `spendingTruthViewHelpers.ts` (helpers puros 4 estados + Solo/Casal + Refino V3), 3 cards enxutos (`RoutineAverageSixMonthsCard.tsx`, `PlannedExpenseQuickRow.tsx`, `InvoiceReserveVaultCard.tsx` `< 10 KB` cada), integrações cirúrgicas em `UnifiedLedgerList`, `FlowHubScreen`, `CategoryBudgetsPanel`, `RecurringRulesManagerPanel`, `CreditScreen`, `InvoiceTripartiteCard`, `SafeToSpendDetailView` e `FixedCommitmentsView`, Regra V3-05 em `02_MATH_INVARIANTS.md` & Suíte #55 (`spendingTruthUiContracts.selftest.ts`, `55/55` suítes, `26/26` leis).
- **Rodada 9 (`V3-10` · Protocolo 20: Bloco "Próximos dias", Calendário do Mês e Sino de Avisos) `[x]`**
  - `[x]` `V3-10`: Correção do CI (`.github/workflows/ci.yml` com `--legacy-peer-deps` para resolver `ERESOLVE` `esbuild`/`vite` sem `package-lock.json`), motor puro local-calendar `upcomingAndAlertsEngine.ts` + `upcomingAndAlertsViewHelpers.ts`, `UpcomingDaysCard.tsx` (`< 10 KB`) no `Cockpit`, `NotificationDrawer.tsx` deduplicado com `Adiar aviso` / `Marcar como lido` / `Marcar tudo como lido` / `Dia de conferência` / `Abrir calendário`, badge sincronizado em `AppShell.tsx`, legenda/marcadores unificados em `CashflowCalendarForecast.tsx` (`Calendário do mês`), Regra V3-06 em `02_MATH_INVARIANTS.md` & Suíte #56 (`upcomingAndAlerts.selftest.ts`, `56/56` suítes, `559` asserções, `26/26` leis).
- **Rodada 10 (`V3-11` · Engine "Mesada" Opcional + Fechamento da Regra V3-06) `[x]`**
  - `[x]` `V3-11`: Auditoria CI (`npm install --legacy-peer-deps` sem `package-lock.json` / `bun.lock`), fechamento programático da **Regra V3-06** (`auditUpcomingAndAlertsRule`) e nova **Regra V3-07** (`auditAllowanceRule`) em `runtimeInvariantAudit.ts`, tipos opcionais retrocompatíveis em `src/types/finance.ts`, motor puro `allowanceEngine.ts` (padrão `mode: 'off'`, shortfall guard, Maiores Restos, 3 políticas de rollover, ponte anti-dupla contagem com `Guardado para fatura`, 4 destinos da sobra), integração em `familyFinancialSnapshot.ts`, `storagePersistence.ts` e `FinanceContext.tsx` (3 ações mínimas, **zero UI**), e **Suíte #57** (`allowanceEngine.selftest.ts`, `57/57` suítes, `26/26` leis). *(Nota de divergência registrada: a versão anterior deste arquivo listava `V3-11` como backup guiado; o escopo oficial executado nesta Rodada 10 seguiu a diretriz do usuário para Engine Mesada Opcional + Regra V3-06.)*
- **Rodada 11 (`V3-12` · Telas e Experiência da "Mesada" Opcional) `[x]`**
  - `[x]` `V3-12`: Auditoria completa da Fase A (`familyPoolUiContracts.test.ts` mantido `3/3`, `ci.yml` validado e leituras auditadas), helpers puros `allowanceViewHelpers.ts` (5 estados, Solo vs Casal, validação de formulário e Refino V3), `AllowanceDashboardCard.tsx` (`< 12 KB`), `AllowanceConfigDrawer.tsx` (`< 12 KB`, teclado `Esc`/`Tab`, alvos `>= 44px`, prévia ao vivo), `AllowanceMiniCard.tsx` (`< 5 KB`) no Cockpit, nota condicional anti-dupla contagem em `SafeToSpendDetailView.tsx`, carimbo 1-clique em `UnifiedLedgerList.tsx` (`< +2 KB`), barras SVG nativas com `scalePerRow` e **Suíte #58** (`allowanceUiContracts.selftest.ts`, `58/58` suítes, `575` asserções, `26/26` Leis).
- **Rodada 12 (`V3-13` · Protocolo 22: Engine Pagadores e Atrasos) `[x]`**
  - `[x]` `V3-13`: Saneamento do CI (Opção A com `oven-sh/setup-bun@v2` + `actions/setup-node@v4` Node 22 usando `bun.lock` + `familyPoolUiContracts.test.ts` mantido `3/3`), tipos retrocompatíveis em `src/types/finance.ts`, motor puro `payerReliabilityEngine.ts` (buckets, pagamentos parciais, anti-viés `< 3` eventos, normalização de pagador, previsão ajustada isolada do `Livre Hoje`, estresse `+15/+30/+60` dias no escudo e dossiê pt-BR sem IA), **Regra V3-08** (`auditPayerReliabilityRule`) em `runtimeInvariantAudit.ts`, clone seguro em `storagePersistence.ts`, 2 ações guardadas em `FinanceContext.tsx` (**zero UI**, `0 B` em `src/components/*`) e **Suíte #59** (`payerReliabilityEngine.selftest.ts`, `59/59` suítes, `26/26` Leis). *(Nota de divergência registrada: a versão anterior deste arquivo listava `V3-13` como restauração guiada de backup; o escopo oficial executado nesta Rodada 12 seguiu a diretriz explícita do usuário para engine-only de Pagadores e Atrasos, mantendo a eventual UI dedicada para rodada futura.)*
- **Rodada 13 (`V3-14` · Telas e Experiência de Pagadores e Atrasos) `[x]`**
  - `[x]` `V3-14`: Helpers puros `payerReliabilityViewHelpers.ts`, 4 componentes enxutos em `src/components/medical/` (`PayerReliabilityBoard.tsx` `< 12 KB`, `ReceivablesForecastAndStressCard.tsx` `< 12 KB`, `CollectionDossierDrawer.tsx` `< 10 KB` com fallback de cópia `<textarea>`, `ShiftPartialPaymentDrawer.tsx` `< 10 KB`), integrações cirúrgicas em `MedicalCareerScreen.tsx` (`+1.877 B`), `HospitalScoreboardCard.tsx` (`+1.018 B`), `ShiftsReceivablesBoard.tsx` (`+1.536 B`) e `commandLauncherSearch.ts`, **Suíte #60** (`payerReliabilityUiContracts.selftest.ts`, `60/60` suítes, `635` asserções, `26/26` Leis) e verificação ao vivo em navegador (`Obsidian Dark` / `Warm Paper Light`, desktop + `390px`). *(Nota de divergência registrada: a versão anterior deste arquivo listava `V3-14` como *"Carteira de Longo Prazo / Liberdade: histórico enriquecido, cenários comparativos de SWR e horizonte"*; o escopo oficial executado nesta Rodada 13 seguiu a diretriz explícita do usuário para entregar as telas e experiência de Pagadores e Atrasos correspondentes ao motor `V3-13`, preservando o item anterior para rodada posterior.)*
- **Rodada 14 (`V3-15` · Modo Médico / Acessibilidade avançada / Polimento PWA offline e fila sob demanda) `[x]`**
  - `[x]` `V3-15`: Seguindo literalmente este roadmap vivo (sem executar `decisionFireBridge.ts` fora de ordem), entregou `src/domain/medicalA11yPwaHelpers.ts` (resumo médico isolado fora do `Livre Hoje`, preferências de acessibilidade `junto_a11y_prefs_v1`, compactação conservativa da fila offline e política de bypass do SW), `public/sw.js` (`junto-v1.0.2` com instalação resiliente, poda de cache de `/assets/` e mensagens `SKIP_WAITING`/`GET_CACHE_STATUS`), regras de alto contraste/escala/foco em `src/index.css`, `AccessibilityAndPwaCard.tsx`, `OfflineQueueBanner.tsx`, atalho `/?action=omni` em `App.tsx`, correção dos selos desatualizados `51/51` → `61/61` em `SettingsScreen.tsx`, **Regra V3-09** (`auditMedicalA11yPwaRule`) em `runtimeInvariantAudit.ts` e **Suíte #61** (`medicalA11yPwa.selftest.ts`, `61/61` suítes, `26/26` Leis). *(Nota: a proposta de unificação `Decidir compra × FIRE` fica preservada para etapa futura dedicada, respeitando a ordem literal de `V3-15`.)*
- **Rodada 15 (`V3-16`) `[ ]`** — Auditoria cruzada de consistência entre os 4 super-módulos e todas as suítes V1–V3.
- **Rodada 16 (`V3-17` · Selo `v1.1.0`) `[ ]`** — Fechamento da V3, validação final em dispositivos `390px`/`768px`/`1440px` e auditoria de release.

---

## 5. Próximos Protocolos (`24+ / V3-18+`)

Ideias registradas para ciclos futuros além da V3 (somente após fechamento de `V3-17`):
- **Protocolo 24+:** Relatórios anuais imprimíveis em PDF nativo do navegador (Zero PII opcional para contador/planejador).
- **Protocolo 25+:** Planejamento sucessório e documentos essenciais do casal (checklist offline sem upload sensível).
- **Protocolo 26+:** Simulador de grandes transições de vida (sabático, residência, chegada de filhos) plugado ao motor em `Cents`/`Bps`.
