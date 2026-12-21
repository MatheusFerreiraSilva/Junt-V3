# 12_REFINO_NAMING_PROTOCOL — Voz Oficial, Dicionário de Dupla Camada & Orçamento Mobile

> **Versão:** 1.0 (Etapa V2-19 — Concluída em `2026-12-19`)  
> **Escopo:** Camada visível da UI (títulos, subtítulos, pílulas, badges, CTAs, `⌘K`).  
> **Regra de Ouro:** O Protocolo Refino atua **exclusivamente no texto visível**. Nunca renomeia enums, chaves de banco, IDs internos, nomes de arquivos `*Engine.ts` ou fórmulas de `02_MATH_INVARIANTS.md`.

---

## 1. Voz Oficial do Juntô

- **Micro-elegância Apple (Wallet / Fitness) + leveza jovem/Gen Z natural:** frases curtas, diretas, sem formalês bancário, sem gíria forçada e **sem tom punitivo**.
- **Grafia oficial obrigatória:** **Juntô** (sempre com acento circunflexo).
- **Três camadas de nomenclatura:**
  1. **Camada 1 — Superfície (UI visível):** linguagem humana cotidiana (ex.: *Livre Hoje*, *Pausa de 48h*, *Divisão & sobra*).
  2. **Camada 2 — Sinônimos ocultos no `⌘K` (`src/domain/commandLauncherSearch.ts`):** termos técnicos preservados apenas como `keywords` de busca semântica para power users.
  3. **Camada 3 — Rigor técnico & Auditoria:** contratos em `src/types/`, `02_MATH_INVARIANTS.md`, `SystemDiagnosticsModal.tsx` e `runtimeInvariantAudit.ts`.

---

## 2. Orçamento Rígido Mobile (`390px`)

| Elemento | Teto Máximo | Garantido por |
| :--- | :---: | :--- |
| Super-Abas no Dock & `shortLabel` | `<= 10` chars | Suíte #26 (`refinoCopyContract.selftest.ts`) |
| Rótulo de Bloco / Sub-Aba (`label`) | `<= 20` chars | Suíte #26 |
| Chip / Badge estático (`badgeText` sem `R$`) | `<= 14` chars | Suíte #26 |
| CTA Primário | `<= 18` chars | Revisão + QA visual `390×844` |

---

## 3. Dicionário Oficial (Antes → Depois)

| Local / Módulo | Antes (Jargão Técnico) | Depois (Voz Juntô) | Sinônimo Oculto no `⌘K` |
| :--- | :--- | :--- | :--- |
| `microenvironmentConfig.ts` | `Escudo D+0` | `Escudo` | `d0`, `d+0`, `emergencia` |
| `microenvironmentConfig.ts` | `Destino de Sobras` | `Para onde vai` | `sobras`, `roteador`, `bonus`, `13` |
| `microenvironmentConfig.ts` | `Equalizado` | `Tudo em dia` | `equalizacao`, `rateio` |
| `microenvironmentConfig.ts` | `Arena 3 vias` / `em espera` | `3 caminhos` / `esfriando` | `quarentena`, `vpl`, `arena` |
| `microenvironmentConfig.ts` | `Sandbox seguro` | `Sem salvar` | `sandbox`, `what-if`, `oraculo` |
| `commandLauncherSearch.ts` | `Calibrar Saldo Real` / `ROLLOVER` | `Bater com o banco` / `Banco` | `reconciliacao`, `rollover`, `ajuste` |
| `commandLauncherSearch.ts` | `Laboratório "E Se?"` / `Sandbox` | `Simulador "E Se?"` / `Sem salvar` | `whatif`, `sandbox`, `oraculo` |
| `commandLauncherSearch.ts` | `Ajustes, Saúde & 20 Leis` | `Ajustes e checagem` | `invariant`, `runtime invariant audit`, `20 leis` |
| `FlowHubScreen.tsx` | `Elasticidade & Rollover` | `Divisão & sobra` | `rollover`, `carryover`, `60 30 10` |
| `ElasticityRolloverPanel.tsx` | `Carregamento Entre Ciclos (Rollover)` | `O que sobra de um mês pro outro` | `rollover`, `carryover` |
| `ElasticityRolloverPanel.tsx` | `Essenciais Dias 01–10 (Front-Loaded)` | `Contas fixas dos dias 01–10` | `front-loaded` |
| `ThreePotsGrid.tsx` | `D+0 Imediato` / `D+1 Liquidez` / `D+30 Médio` / `Carência Longa` | `Resgate hoje` / `1 dia útil` / `30 dias` / `Longo prazo` | `d+0`, `d30`, `liquidez` |
| `ShieldTankHeroCard.tsx` / `PotMovementModal.tsx` / `OmniInputDrawer.tsx` | `Protocolo X` | `Seus 3 potes` / `Movimentar pote` / `Guardar nos 3 Potes` | `protocolo x` |
| `DecisionEntryView.tsx` | `Quarentena Anti-Impulso 48h` / `Simulador Avançado VPL` | `Pausa de 48h` / `À vista ou parcelado?` | `quarentena`, `vpl` |
| `PartnerEqualizationCard.tsx` | `Equalização Bilateral do Casal` / `Veredicto da Equalização` | `Acerto do casal` / `Resumo do acerto` | `equalizacao` |
| `CreditScreen.tsx` | `Simular Compra (VPL)` | `Simular compra` | `vpl`, `parcelamento` |
| `CockpitScreen.tsx` | `+ Lançar primeira receita ou saldo` / `Carregar cenário de demonstração` | `Primeira receita` / `Ver exemplo pronto` | `clean slate` |
| `SettingsScreen.tsx` | `Ajustes & Saúde do Sistema` / `Local-First` / `25/25` | `Ajustes e saúde` / `Salvo neste aparelho` / `31/31` | `backup`, `diagnostico`, `20 leis` |

---

## 4. Isolamento de Perfil no `⌘K`

Quando `profileMode === 'couple_standard'`:
- A busca por `"plantão"`, `"fator r"` ou `"carnê-leão"` retorna **zero ações e zero módulos** (validado automaticamente pela Suíte #26).
- O subtítulo da ação `omni` omite `"plantão"` fora do perfil `medical_shift`.

## 5. Refino V2-22 (Arena Decisão & Pausa de 48h)
- `decisionCatalogData.ts`: `'Consumo Imediato (1x Obrigatório)'` → `'Consumo imediato (1x recomendado)'`, `'sem descasamento patrimonial'` → `'no tempo certo do uso'`.
- `WishQuarantineBoard.tsx`: `'Descartado com Consciência'` → `'Você deixou pra lá'`; `'Economia Protegida'` → `'Protegido de impulsos'`.

## 6. Refino V2-23 & V2-24 (Simulador `"E Se?"` & Ritual do Café)
- `WhatIfEntryView.tsx`: banner `'Simulação isolada · nada mexe no seu dinheiro real'`, desambiguação `'Simular liberdade (10–30 anos) chega em Patrimônio na V2-31'`, vereditos calmos sem culpa.
- `CoffeeRitualView.tsx` & `Carta do Café`: `'Modo Prévia'`, `'Bora fechar ... com calma'`, `'Sobra pro Próximo Mês'`, `'Carimbar a Temporada'`, `'Carta do Café'` sem jargão técnico (`__whatif_`, `D30_MEDIUM`, `clean_slate`, `-R$ 0,00`) e sem termos médicos fora de `medical_shift`.

## 7. Refino V2-34 & V2-35 (Gráficos Patrimônio/FIRE & `Copiloto Juntô`)
- **Gráficos SVG (`V2-34`):** Rótulo claro `"Você pôs"` (em vez de *principal investido*), `"Real"` vs `"Nominal"` com explicação simples de poder de compra e zero vazamento de termos médicos (`plantão`, `fator r`, `carnê-leão`, `hospital`) fora do modo médico.
- **`Copiloto Juntô` (`V2-35`):**
  - Título oficial: **`Copiloto Juntô`** com subtítulo **`Organização educativa · sem recomendação de ativos`**.
  - Normalização automática segura em `sanitizeAndAuditCopilotReply`: transforma `"Junto"` (nome próprio da marca) em **`Juntô`** sem corromper `"junto com"` ou `"junto a"`.
  - Remoção automática de tokens internos (`__fire_whatif_`, `__whatif_`, `safeToSpendCents`, `costBasisCents`, `medical_shift`).
  - Aviso educativo CVM acrescentado sempre que houver menção a ETFs/ativos ou pedido de recomendação financeira.
