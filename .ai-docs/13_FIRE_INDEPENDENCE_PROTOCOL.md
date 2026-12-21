# 13_FIRE_INDEPENDENCE_PROTOCOL — Protocolo de Independência Financeira (Liberdade)

> **Versão:** 1.4 (Etapas V2-34 & V2-35 concluídas em `2026-12-20`)  
> **Escopo:** Contrato conceitual, glossário humanizado, especificação matemática em `src/domain/fireIndependenceEngine.ts` (**Suíte #33**), UI Simples P13 em `src/components/fire/freedom/` (**Suíte #36**), curva dupla SVG Fisher `FreedomRealVsNominalChart` (**Suíte #41**), Sandbox `"E se? FIRE"` isolado em `src/components/fire/whatif/` (**Suíte #38**), integração com `Copiloto Juntô` CVM (**Suíte #42**) e Sala de Cinema (**Suíte #39**).  
> **Status atual:** **100% concluído (Esqueleto + Motor Puro + UI Simples + Curva SVG Real vs Nominal + Sandbox `E se? FIRE` + Copiloto CVM)** (`FireFreedomEntryView.tsx`, `FreedomHeroCard`, `FreedomMilestonesLadder`, `HorizonGoalsSheet`, `FreedomRealVsNominalChart`, `FireWhatIfView`, `useFireWhatIfSandbox.ts` e pílula opt-in no `CockpitScreen`).

---

## 1. Filosofia & Aviso Educacional (CVM)

O módulo **Liberdade** do **Juntô** transforma a pergunta *"quando posso escolher trabalhar por propósito?"* em números serenos, rastreáveis e livres de ansiedade. Ele **não** mistura patrimônio de longo prazo com o caixa operacional do mês (`Cockpit` / `Livre Hoje`) nem inventa saldos iniciais.

- **Princípio de Zero Fantasia:** Todo perfil começa com `isEnabled: false`, saldo `R$ 0,00` e custo médio `R$ 0,00`. Ativar **Liberdade** é um gesto consciente de 1 clique que nunca altera `Cockpit → Livre para Gastar` nem o `Escudo`.
- **Nota Educacional / Não-Recomendação (CVM):** As simulações, taxas de retirada e premissas de retorno real do **Juntô** têm finalidade **exclusivamente educativa e de planejamento pessoal**. Não constituem oferta, recomendação de compra/venda ou consultoria de valores mobiliários nos termos da regulamentação da CVM. Rentabilidade passada ou premissa projetada não garante resultado futuro.

---

## 2. Glossário Oficial Juntô (Voz Apple + Leveza Jovem)

| Termo Técnico Interno | Termo Oficial na UI | Definição Curta |
| :--- | :--- | :--- |
| `FIRE` | **Liberdade** | Ponto em que o patrimônio gera renda sustentável sem depender do salário |
| `fiNumberCents` | **Meta de Liberdade** | Patrimônio alvo = gasto anual planejado dividido pela taxa de retirada |
| `swrBps` (`400` / `350`) | **Taxa de Retirada (4,0% ou 3,5%)** | Percentual anual retirado sobre o capital real (`4,0%` padrão · `3,5%` conservadora) |
| `realReturnBps` (`500`) | **Retorno Real (acima da inflação)** | Ganho líquido anual acima do IPCA usado na projeção (`5,0% a.a.` padrão) |
| `coastFire` | **Modo Embalado (Coast)** | Capital já suficiente para crescer sozinho até a idade-alvo, sem novos aportes |
| `extraBufferCents` | **Folga Extra** | Margem adicional opcional reservada para tranquilidade no pós-independência |
| `oneOffWithdrawal` | **Retirada Grande Única** | Saque pontual planejado (ex.: imóvel, ano sabático ou projeto de vida) |
| `FireAnnualSnapshot` | **Foto Anual** | Registro consolidado do patrimônio real ao final de cada ano-calendário |
| `FIRE_WHATIF_ID_PREFIX` | **E se? FIRE (10–30 anos)** | Sandbox isolado (`__fire_whatif_` em `junto_fire_whatif_v1`) exclusivo de Patrimônio (`V2-31` ✅) |

---

## 3. Especificação Matemática de Referência (Contrato para `V2-26`)

> **Precisão:** Toda conta é feita em centavos inteiros (`Cents`) e basis points (`Bps`, onde `10.000 bps = 100,00%`). Proibido `float` solto em saldo, `-0`, `NaN` ou `Infinity`.

### 3.1. Meta de Liberdade (`fiNumberCents`)
- Dado `monthlyTargetSpendCents` (gasto mensal desejado na liberdade) e `swrBps` (`400` = `4,0% a.a.` ou `350` = `3,5% a.a.`):
  - `annualTargetSpendCents = monthlyTargetSpendCents * 12`
  - `fiNumberCents = Math.round((annualTargetSpendCents * 10000) / swrBps)`
  - Exemplo com `R$ 10.000,00/mês`: a `4,0%` (`400 bps`) → `R$ 3.000.000,00`; a `3,5%` (`350 bps`) → `R$ 3.428.571,43`.
- **Folga Extra (`extraBufferCents`):** opcional e aditiva (`adjustedFiNumberCents = fiNumberCents + extraBufferCents`), sempre exibida em linha separada para transparência.

### 3.2. Retorno Real vs. Nominal
- **Padrão oficial:** `realReturnBps = 500` (`5,00% a.a.` líquido acima da inflação) e `inflationBps = 450` (`4,50% a.a.`).
- Taxa mensal equivalente exata por juros compostos:
  - `r_real_m = Math.pow(1 + realReturnBps / 10000, 1 / 12) - 1`
  - Conversão nominal (Fisher): `1 + r_nominal = (1 + r_real) * (1 + r_inflacao)`
- A interface sempre prioriza valores em **poder de compra de hoje** (reais reais), oferecendo alternância opcional para nominal com aviso explícito de que o número nominal inclui inflação.

### 3.3. Aportes em 3 Degraus & Teto de Horizonte
- Para refletir carreiras reais (ex.: início, maturação e pré-liberdade), o motor `V2-26` aceita **até 3 degraus sequenciais de aporte mensal** (`step 1`, `step 2`, `step 3`), cada um com duração em meses e valor inteiro em `Cents`.
- **Teto rígido de simulação:** `maxHorizonMonths = 1200` (100 anos). Se a meta não for atingida em `1200` meses, retorna `etaMonths: null` e status `'beyond_horizon'` (zero loop infinito).

### 3.4. Coast FIRE (Modo Embalado)
- Capital necessário hoje para atingir `fiNumberCents` em `remainingMonths` sem nenhum novo aporte:
  - `coastNumberCents = Math.round(fiNumberCents / Math.pow(1 + r_real_m, remainingMonths))`
- Quando `currentInvestedCents >= coastNumberCents`, o usuário já alcançou o **Modo Embalado** e pode escolher reduzir aportes mantendo o horizonte.

### 3.5. Retirada Grande Única (Stress Test Real)
- Permite modelar um saque pontual de grande porte (ex.: **`R$ 2.000.000,00` sobre uma carteira de `R$ 10.000.000,00`** no ano `Y`), reduzindo o capital naquele exato mês **antes** de prosseguir a capitalização e recalculando:
  - Novo `etaMonths` (atraso ou antecipação em meses);
  - Impacto na renda sustentável mensal (`newBalance * swrBps / 10000 / 12`);
  - Preservação do piso do `Escudo` (nunca misturado ao saldo FIRE).

### 3.6. Tratamento de Casos de Borda
1. `currentBalanceCents === 0` e `monthlyContributionCents === 0`: `etaMonths: null`, `progressBps: 0`, zero divisão por zero.
2. `monthlyTargetSpendCents === 0`: `fiNumberCents: 0`, exibe estado orientativo `"Defina sua meta mensal"`.
3. `realReturnBps <= 0`: projeção puramente linear por aportes (sem exponencial negativa indefinida).
4. `swrBps` fora do intervalo seguro (`[100, 1000]`): clamp ou erro de validação na entrada.
5. `withdrawalCents >= projectedBalanceCents`: saldo travado em `0` (nunca negativo) com alerta calmo de esgotamento.

---

## 4. Escada Oficial dos 5 Marcos da Liberdade

| Ordem | Marco | Critério | Significado Humano |
| :---: | :--- | :--- | :--- |
| 1 | **Base Pronta** | Escudo + primeiros `5%` da meta | Você já saiu da inércia com segurança |
| 2 | **10% da Meta** | `>= 10%` de `fiNumberCents` | Os juros compostos começam a aparecer |
| 3 | **Meio do Caminho** | `>= 50%` de `fiNumberCents` | Metade da jornada já foi construída |
| 4 | **Modo Embalado** | `>= coastNumberCents` | Mesmo sem aportar, o tempo completa o trajeto |
| 5 | **Liberdade Completa** | `>= 100%` de `fiNumberCents` | Trabalho passa a ser escolha, não obrigação |

---

## 5. Desambiguação de Sandboxes (`__whatif_` vs `__fire_whatif_`)

| Prefixo Reservado | Domínio | Horizonte | Etapa |
| :--- | :--- | :--- | :--- |
| **`__whatif_`** | `Casal → E Se?` (fluxo mensal, plantões, parcelas, rateio) | 1 a 12 meses | `V2-23` ✅ |
| **`__fire_whatif_`** | `Patrimônio → Liberdade → E se? FIRE` (`junto_fire_whatif_v1`, até 4 degraus agnósticos, 3 saques futuros, Folga Extra) | **10 a 30 anos (teto 100a)** | `V2-31` ✅ |

Ambos são **estritamente proibidos** em registros persistidos reais (**Lei #16** para `__whatif_` e **Lei #26** para `__fire_whatif_`).

---

## 6. Marcos Cinematográficos (`V2-32`), Curva SVG (`V2-34`) & Privacidade no Copiloto (`V2-35`)

- **Sala de Cinema (`V2-32` ✅):** Marcos da escada canônica disparam cutscenes Tier 3 (`junto_cinema_vault_v1`, 1 disparo sem loop no F5) com `prefers-reduced-motion` e trava ética (`safeToSpend <= 0`).
- **Curva Dupla Real vs Nominal (`V2-34` ✅):** `FreedomRealVsNominalChart.tsx` usa `buildFreedomDualCurveModel` (mesma taxa Fisher de `fireIndependenceEngine.ts`) com linha tracejada da Meta de Liberdade ao longo de `20–40` anos e tooltip WCAG AA.
- **Copiloto Juntô (`V2-35` ✅):** Recebe apenas percentuais e agregados numéricos da `Liberdade` (meta, saldo e ETA se ativo), **jamais** cenários `__fire_whatif_` nem recomendações de investimento (**CVM**).

---

## 7. Escopo de Persistência & API Exportada (`V2-26`)

- **Chave local isolada:** `junto_fire_portfolio_v1` (`src/services/fireStoragePersistence.ts`).
- **Zero impacto em `FinanceContext.tsx`:** mantido separado do snapshot mensal.
- **Sincronização em nuvem & `firestore.rules`:** programadas exclusivamente para a **Etapa V2-38**.
- **Convenção numérica oficial do motor `src/domain/fireIndependenceEngine.ts`:**
  - Capitalização composta geométrica mensal: `(1 + r_a)^(1/12) - 1`.
  - Aporte aplicado ao **final de cada mês** após capitalização do saldo.
  - Acumulador interno em `double` com conversão segura para `Cents` inteiros (sem `-0`/`NaN`).
  - Teto rígido de horizonte: **`MAX_FIRE_MONTHS = 1200`** (100 anos) e até **`MAX_CONTRIBUTION_STEPS = 3`** degraus de aporte.
- **Funções exportadas:**
  - `annualBpsToMonthlyRate`, `computeNominalAnnualRateBps`, `convertRealToNominalCents`, `computeRealMarginDeltaBps`
  - `computeFireNumberCents`, `computeUnlockedMonthlyIncomeCents`, `computeFireProgressBps`, `computeAllFireTiers`
  - `computeCoastFireTarget`, `simulateTimeToFire`, `simulateLargeOneOffWithdrawal`, `simulateExtraIncomePlus`
  - `buildFireMilestoneLadder` (5 marcos canônicos: `one_million`, `coast_fire`, `essential`, `target`, `comfort`) e `buildFireIndependenceSummary`

