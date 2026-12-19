# 06_ROADMAP_V2_MASTER — Governança, 14 Protocolos & Plano Reconciliado até `V2-39`

> **Versão:** 2.3 (Reconciliação pós-`V2-19` & `V2-20` — `2026-12-19`)  
> **Base Ancorada:** V1 completa (`01–22`) + V2 concluída até **`V2-20`** (**20/20 Leis Invioláveis**, **27/27 Suítes**, `222` asserções).  
> **Filosofias Inegociáveis:** (1) *Complexidade Progressiva*; (2) *Uma Única Base de Dados*; (3) *Aritmética Inteira em Centavos (`Cents`) e Basis Points (`bps`)*; (4) *Voz Juntô (Protocolo Refino)*; (5) *Dopamina Ética & Cinematográfica*.

---

## 1. Matriz dos 14 Protocolos (10 Nucleares + 4 V2.2) + Voz & Dopamina

| Camada / Protocolo | Pilar | Status Atual |
| :--- | :--- | :--- |
| **ALFA × EIXO** | 4 Super-Abas (`Cockpit`, `Fluxo`, `Patrimônio`, `Casal`) × 16 blocos + `Ajustes` utilitário | ✅ Concluído (`V2-04`, `V2-16..V2-18`) |
| **BETA × CADÊNCIA** | Recorrências idempotentes (Lei #11), anomalias `> 20%`, radar de cartão (Lei #12), importação aprendida | ✅ Concluído (`V2-05..V2-06`, `V2-17`) |
| **GAMA × LASTRO** | 3 Potes piramidais, juros compostos reais `bps`/IPCA (Lei #13), Escudo `D+0`/`D+1` (Lei #14) | ✅ Concluído (`V2-07`, `V2-18`) |
| **DELTA × ORÁCULO** | Fiscal híbrido PF/PJ (Lei #15), VPL 2.0, Sandbox "E Se?" (Lei #16) | ✅ Concluído (`V2-09`, `V2-13`, `V2-17..V2-18`) |
| **ROLLOVER** | Elasticidade `60/30/10` (Lei #18), reconciliação auditada 1 toque (Lei #17) | ✅ Concluído (`V2-10`, `V2-17`) |
| **DECISÃO** | Custeio carimbado na mesada (Lei #19), catálogo 20 itens, pausa de 48h | ✅ Concluído (`V2-11`, `V2-18`) |
| **FECHAMENTO** | Motor puro Ritual do Café 7 Atos (Lei #20) — **UI full-screen em `V2-22`** | 🟡 Motor pronto (`V2-12`), UI em `V2-22` |
| **REFINO** | Voz oficial, orçamento `390px`, dicionário dupla camada & sinônimos `⌘K` | ✅ Concluído (`V2-19`, `12_REFINO_NAMING_PROTOCOL.md`) |
| **DOPAMINA (Núcleo)** | Tiers 0–3, cooldown 24h, trava ética, Grace Window ISO & bancada Dev | ✅ Concluído (`V2-20`, `11_DOPAMINE_PROTOCOL_SPEC.md`) |
| **Protocolo 13 (FIRE) & 14 (Carteira/Execução)** | Independência financeira, `WRLD11`/`IMAB11`/`B5P211`/`DIVO11`, Leis `#21–#26` | ⏳ Planejado (`V2-25..V2-31`) |
| **GRÁFICOS** | 11 visualizações SVG puras clicáveis com drill-down | ⏳ Planejado (`V2-33..V2-34`) |
| **ÔMEGA × VÉRTICE** | Copiloto, Onboarding cinematográfico, Perf, Segurança & Selo 1.0 | ⏳ Planejado (`V2-35..V2-39`) |

---

## 2. Roadmap Completo (`V2-01` a `V2-39`)

### Fundações & Motores Concluídos (`V2-01` a `V2-18`)
- [x] **V2-01** — Governança documental & contratos fundadores V2
- [x] **V2-02** — Esqueleto completo de tipos V2 (`src/types/finance.ts`)
- [x] **V2-03** — Seeds multi-perfil V2 & migração `migrateSnapshotToV2` (`schemaVersion: 2`)
- [x] **V2-04** — Matriz pura `ALFA × EIXO` (`microenvironmentConfig.ts`, Suíte #13)
- [x] **V2-05** — Motor de recorrências & anomalias (`recurringEngine.ts`, Lei #11, Suíte #14)
- [x] **V2-06** — Radar de ciclo de cartão & memória de importação (Lei #12, Suíte #15)
- [x] **V2-07** — Juros compostos reais & barreira Escudo `D+0`/`D+1` (Leis #13–#14, Suíte #16)
- [x] **V2-08** — Consolidação V2.2 (`09_`, `10_`, tipos ROLLOVER/DECISÃO/FECHAMENTO)
- [x] **V2-09** — Oráculo fiscal híbrido PF/PJ & VPL 2.0 (Lei #15, Suíte #17)
- [x] **V2-10** — Motor puro ROLLOVER (Leis #17–#18, Suíte #18)
- [x] **V2-11** — Motor puro DECISÃO & catálogo 20 itens (Lei #19, Suíte #19)
- [x] **V2-12** — Motor puro FECHAMENTO 7 Atos (Lei #20, Suíte #20)
- [x] **V2-13** — Laboratório "E Se?" isolado & auditoria 20/20 (Lei #16, Suíte #21)
- [x] **V2-14** — Expansão unificada de `domainSelectors.ts` V2.2
- [x] **V2-15** — Ações atômicas reativas em `FinanceContext.tsx` (Suíte #22)
- [x] **V2-16** — Navegação 2 níveis (`4 × 4 = 16`), Hub 2x2, Sidebar `272px` & `⌘K` (Suíte #23)
- [x] **V2-17** — Fatiamento profundo `Cockpit` + `Fluxo` & desacoplamento de `Plantões` (Suíte #24)
- [x] **V2-18** — `Patrimônio` piramidal, `Casal` puro & `SettingsScreen.tsx` (Suíte #25)

### Onda A — Voz, Dopamina & Experiências de Ciclo (`V2-19` a `V2-24`)
- [x] **V2-19** — **Protocolo Refino** (`2026-12-19`): voz oficial Apple + leveza jovem/Gen Z, dicionário dupla camada, orçamento mobile `390px`, sinônimos ocultos no `⌘K`, isolamento `couple_standard`, `12_REFINO_NAMING_PROTOCOL.md` & Suíte #26 (`refinoCopyContract.selftest.ts`)
- [x] **V2-20** — **Protocolo Dopamina Cinematográfico — Núcleo Puro** (`2026-12-19`): `src/types/dopamine.ts`, `src/domain/dopamineDirector.ts` (Tiers 0–3, cooldown 24h, anti-rajada, trava ética, Grace Window ISO, bandeja), persistência retrocompatível em `DomainSnapshotInput` (`firestore.rules` intacto), 3 preferências reais em `SettingsScreen.tsx`, bancada isolada `Dopamina` em `SystemDiagnosticsModal.tsx`, `11_DOPAMINE_PROTOCOL_SPEC.md` & Suíte #27 (`dopamineDirector.selftest.ts`)
- [ ] **V2-21** — **Dopamina Cinematográfica Camada Visual & Sensorial**: Living Mesh Canvas, film grain sutil, Focus Pull, Mask Reveal, `AnimatedNumberRoll`, `softFoleyAudio.ts` (Web Audio procedural respeitando `soundEnabled`), mascote SVG 6 humores & `DopamineStageProvider`
- [ ] **V2-22** — **Cerimônia Full-Screen do Ritual do Café em 7 Atos (`ClosingRitualModal`)**: UX guiada sobre `monthlyClosingEngine.ts` (Cold Start, Wrapped, acerto casal, cascata 10%+, mapa S1–S4 e selo idempotente)
- [ ] **V2-23** — **Pausa de 48h & Arena 3 Caminhos Cinematográfica**: polimento visual de `DecisionEntryView` com economia acumulada em destaque e feedback do Diretor
- [ ] **V2-24** — **Bandeja de Conquistas & Cadência Semanal na UI**: visualização leve de `pendingAchievements` e progresso semanal dos 4 pilares com Grace Window

### Onda B — Protocolo 13 (FIRE) & Protocolo 14 (Carteira & Execução) (`V2-25` a `V2-31`)
- [ ] **V2-25** — **Especificação Matemática FIRE & Carteira (`13_FIRE_AND_PORTFOLIO_SPEC.md`)**: formalização das **Leis #21–#26** (zero código de carteira antes da spec)
- [ ] **V2-26** — **Motor Puro FIRE (`fireEngine.ts`)**: `Coast FIRE`, `Barista FIRE`, `Lean FIRE`, `Full FIRE`, SWR e inflação real em `Cents` + `bps`
- [ ] **V2-27** — **Motor Puro de Carteira-Alvo & Rebalanceamento (`portfolioEngine.ts`)**: alocação por classes/ETFs (ex.: `WRLD11`, `IMAB11`, `B5P211`, `DIVO11`), aporte ótimo sem venda desnecessária e drift em `bps`
- [ ] **V2-28** — **Persistência, Migração `schemaVersion: 3` & Regras de Segurança da Carteira**
- [ ] **V2-29** — **Integração Reativa (`domainSelectors` + `FinanceContext`) para FIRE & Carteira**
- [ ] **V2-30** — **UI `Patrimônio` — Módulo Independência (FIRE) com Simulador de Aporte & Idade-Alvo**
- [ ] **V2-31** — **UI `Patrimônio` — Carteira Real, Checklist de Aporte do Mês & Rebalanceamento Guiado**

### Onda C — Sala de Cinema & Tier 3 (`V2-32`)
- [ ] **V2-32** — **Cutscenes Tier 3 & Sala de Cinema Opcional**: cenas cinematográficas de alta calma para `MONTHLY_CLOSING_COMPLETED`, `SHIELD_MONTHS_UNLOCKED`, `POT_GOAL_REACHED` e os 4 marcos `FIRE_MILESTONE_REACHED` (com modo `calm`/`minimal` e skip instantâneo)

### Onda D — Micro-Protocolo GRÁFICOS (`V2-33` a `V2-34`)
- [ ] **V2-33** — **Gráficos SVG Puros Parte 1 (1 a 6)**: Anel Livre Hoje, Barra 60/30/10, Curva Ritmo, Área Calendário Vales, Linha Ciclo Cartões e Barras Tripartites com drill-down
- [ ] **V2-34** — **Gráficos SVG Puros Parte 2 (7 a 11)**: Tendência Macro 3–24m, Composto Nominal vs. IPCA, Matriz Hospitalar `D+X` × Glosa, Arco `RBT12`/Fator R e Cascata Fechamento/FIRE com drill-down

### Onda E — Copiloto, Onboarding, Performance, Segurança & Selo 1.0 (`V2-35` a `V2-39`)
- [ ] **V2-35** — **Copiloto IA Grounding V2.3**: respostas contextualizadas em todo o snapshot (incl. FIRE, Carteira e Dopamina ética) com fallback determinístico
- [ ] **V2-36** — **Onboarding Cinematográfico & Primeiro Mês Guiado**
- [ ] **V2-37** — **Otimização de Bundle, Code-Splitting & Performance Mobile**
- [ ] **V2-38** — **Auditoria Final de Segurança, Acessibilidade WCAG AA & Resiliência Offline**
- [ ] **V2-39** — **Certificação Selo Juntô 1.0** (`26/26` Leis, 100% suítes, Browser QA multi-viewport e PWA cache bump)
