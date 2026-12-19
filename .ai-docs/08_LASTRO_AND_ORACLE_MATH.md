# 08_LASTRO_AND_ORACLE_MATH — Protocolos GAMA × LASTRO e DELTA × ORÁCULO

> **Escopo:** Especificação matemática das **Etapas V2-07, V2-08, V2-09, V2-18 ✅ (`ShieldDetailView`, `ThreePotsGrid` piramidal, `WealthProjectionsView`, `WindfallRouterView` e `WhatIfEntryView`), V2-19, V2-20 e V2-21**.  
> **Leis Associadas:** **Lei #13 (Conservação de Rendimento Real)**, **Lei #14 (Barreira de Liquidez do Escudo)**, **Lei #15 (Consistência Tributária Híbrida PF/PJ)** e **Lei #16 (Isolamento de Sandbox "E Se?")**.  
> **Ancoragem no Código Atual:** Evolui `src/domain/shieldEngine.ts`, `src/domain/taxShiftEngine.ts`, `src/domain/creditDebitEngine.ts` e `src/services/geminiAdvisorService.ts`. Superfície `Patrimônio` 100% desacoplada de Plantões Médicos desde a V2-18 (Suíte #25 · `25/25` · `20/20` Leis).

---

## 1. Motor de Juros Compostos Reais & Governança de Liquidez (`wealthProjectionEngine.ts`)

### 1.1. Contratos de Tipos (Zero Float Monetário — `Cents` + `bps`)
Para eliminar imprecisões de ponto flutuante na persistência e nas fórmulas de taxa, todas as taxas da V2 são armazenadas em **basis points inteiros (`bps`)**, onde `100 bps = 1,00% a.a.` (ex.: `1050 bps = 10,50% a.a.`, `450 bps = 4,50% a.a.`):

```ts
export type LiquidityTier =
  | 'D0_IMMEDIATE'
  | 'D1_SHORT'
  | 'D30_MEDIUM'
  | 'LOCKED_LONG';

export interface CompoundProjectionConfig {
  potId: string;
  liquidityTier: LiquidityTier;
  annualNominalRateBps: number;  // Ex: 1125 = 11,25% a.a. (CDI)
  annualInflationBps: number;    // Ex: 450 = 4,50% a.a. (IPCA)
  incomeTaxRateBps: number;      // Ex: 1500 = 15,00% sobre o rendimento
  monthlyContributionCents: Cents;
}
```

### 1.2. Equações de Conversão & Projeção Mês a Mês (**Lei #13**)
1. **Taxa Nominal Anual Líquida de IR:**
   - Seja $r_{\text{nom}} = \frac{\text{annualNominalRateBps}}{10000}$ e $\tau_{\text{IR}} = \frac{\text{incomeTaxRateBps}}{10000}$:
     $$r_{\text{liq,aa}} = r_{\text{nom}} \times (1 - \tau_{\text{IR}})$$
2. **Taxa Mensal Equivalente (Capitalização Composta Exata):**
   $$i_{\text{nom,am}} = (1 + r_{\text{liq,aa}})^{1/12} - 1$$
3. **Taxa Mensal Real (Equação de Fisher contra o `IPCA`):**
   - Seja $\pi_{\text{aa}} = \frac{\text{annualInflationBps}}{10000}$ e $\pi_{\text{am}} = (1 + \pi_{\text{aa}})^{1/12} - 1$:
     $$i_{\text{real,am}} = \frac{1 + i_{\text{nom,am}}}{1 + \pi_{\text{am}}} - 1$$
4. **Iteração Mensal em Centavos Inteiros (`m = 1 .. H`):**
   Partindo de $S_0 = \text{pot.balanceCents}$, $P_0 = S_0$, $R_0 = S_0$ e aporte mensal $A = \text{monthlyContributionCents}$:
   - $\text{jurosNom}_m = \text{Math.round}(S_{m-1} \times i_{\text{nom,am}})$
   - $S_m = \text{safeAdd}(S_{m-1},\; \text{jurosNom}_m,\; A)$
   - $P_m = \text{safeAdd}(P_{m-1},\; A)$ *(capital principal acumulado)*
   - $\text{nominalYieldCents}_m = \text{safeSub}(S_m,\; P_m)$ *(rendimento nominal acumulado líquido de IR)*
   - Poder de compra real deflacionado para moeda de hoje:
     $$\text{realPurchasingPowerCents}_m = \text{Math.round}\left(\frac{S_m}{(1 + \pi_{\text{am}})^m}\right)$$
   - **Invariante Lei #13:** Em qualquer mês $m$, `S_m === P_m + nominalYieldCents_m` em centavos inteiros exatos, e com `annualInflationBps > 0` e `m >= 1`, `realPurchasingPowerCents_m <= S_m`.
5. **Prazo Estimado de Conquista (`estimatedMonthsToTarget`):**
   - Para um `DreamGoal` (Bloco 2) ou alvo de independência (Bloco 3) com falta `targetCents > currentCents`:
     - Simula iterativamente (limite máximo seguro `600` meses = 50 anos) usando a mesma recorrência discreta em `Cents` inteiros para que a data estimada de conquista bata **exatamente** com o gráfico exibido (`null` se aporte e rendimento forem ambos `<= 0`).

### 1.3. Lei Inviolável #14 — Barreira de Liquidez no Bloco 1 (Escudo)
> *"Apenas reservas com liquidez imediata (`'D0_IMMEDIATE'`) ou curta (`'D1_SHORT'`) compõem a cobertura de emergência (`shieldedMonths`) do Bloco 1 (Escudo). Ativos marcados como `'D30_MEDIUM'` ou `'LOCKED_LONG'` não são elegíveis ao Escudo."*

- `Pot` (ou `HouseholdSettings`) passa a declarar `liquidityTier?: LiquidityTier` (default retrocompatível: `'D0_IMMEDIATE'` para `shield_p1`, `'D1_SHORT'` para `dreams_p2`, `'LOCKED_LONG'` para `freedom_p3`).
- Em `evaluateProtocolXStatus()` (`shieldEngine.ts` v2):
  - `eligibleShieldBalanceCents`: só soma o saldo do Pote 1 (`shield_p1`) se `liquidityTier === 'D0_IMMEDIATE' || liquidityTier === 'D1_SHORT'`; caso contrário, marca `isLiquidityBarrierTriggered = true`, `ineligibleShieldBalanceCents = pot1.balanceCents` e `shieldBalanceCents` operacional de emergência torna-se `0` para efeito de `shieldedMonths`, exibindo alerta imediato na UI para migrar o recurso para liquidez diária.
  - O total patrimonial agregado (`totalWealthCents`) continua contabilizando normalmente todos os blocos (`Pote 1 + Pote 2 + Pote 3`), separando **Patrimônio Total** de **Liquidez de Emergência Verificada**.

---

## 2. Inteligência Fiscal Médica Híbrida PF/PJ (`taxShiftEngine.ts` v2)

### 2.1. Compatibilidade Estrita com `TaxRegimeType` Existente
Em `src/types/finance.ts`, já existe:
```ts
export type TaxRegimeType =
  | 'pf_carne_leao'
  | 'pj_simples_iii'
  | 'pj_simples_v'
  | 'pj_lucro_presumido'
  | 'custom';
```
A V2 **preserva integralmente** `TaxRegimeType` (garantindo retrocompatibilidade com todos os seeds, UI e Firestore rules da V1) e introduz `MedicalTaxProfile` para modelar médicos que atuam simultaneamente como **Pessoa Física (`PF`)** e **Pessoa Jurídica (`PJ`)**:

```ts
export interface MedicalTaxProfile {
  primaryRegime: TaxRegimeType;
  hybridSplitEnabled: boolean;
  hospitalRegimeOverrides?: Record<string, TaxRegimeType>; // vínculo específico por hospital
  pjFactorRRatioPercent: number; // ex: 28 = Fator R >= 28% (enquadra no Anexo III)
  pfMonthlyDeductionsCents: Cents; // Livro-Caixa + INSS dedutível no Carnê-Leão
  rolling12MonthsPjRevenueCents: Cents; // RBT12 para faixa do Simples e teto R$ 4,8M
  customRateBps?: number;
}
```

### 2.2. Regras de Cálculo & Lei Inviolável #15
1. **Resolução de Regime por Plantão (`resolveEffectiveTaxProfileForShift`):**
   - Se `hospitalRegimeOverrides?.[shift.hospitalName]` existir, usa esse vínculo específico; caso contrário, usa `primaryRegime`.
2. **Alíquota Efetiva por Regime:**
   - **`pf_carne_leao`:** aplica tabela progressiva mensal estimada em centavos após deduzir `pfMonthlyDeductionsCents` proporcional, respeitando piso `0` e teto `27,5%` (`2750 bps`), ou referência ajustada quando não houver deduções.
   - **`pj_simples_iii` / `pj_simples_v`:**
     - Se `pjFactorRRatioPercent >= 28`, enquadra no **Anexo III** (alíquota efetiva progressiva por faixa do `RBT12`, iniciando em `6,00%` / `600 bps` até R$ 180 mil/ano, `11,20%` até R$ 360 mil, `13,50%` até R$ 720 mil, `16,00%` até R$ 1,8M, `21,00%` até R$ 3,6M, `33,00%` até R$ 4,8M com parcela a deduzir).
     - Se `pjFactorRRatioPercent < 28`, alerta oportunidade de Fator R e enquadra no **Anexo V** (`15,50%` inicial em diante).
   - **`pj_lucro_presumido`:** padrão `11,33%` (`1133 bps`, podendo considerar adicional de IRPJ se exceder limite trimestral).
3. **Monitoramento 12 Meses (`RBT12`):**
   - Calcula distância até o próximo degrau de faixa e até o teto anual do Simples Nacional (`480_000_000` centavos = `R$ 4.800.000,00`), emitindo aviso preventivo ao atingir `>= 80%` de uma faixa ou do teto.
4. **Invariante Lei #15:** Em todos os regimes, `taxReservedCents` retido nos plantões `paid_reconciled` reflete deterministicamente o regime aplicável àquele vínculo, sendo 100% deduzido do `SafeToSpend` no `TaxReserveVault` (Lei #2 + Lei #6).

---

## 3. Simulador VPL 2.0, Sandbox "E Se?" & Grounding Gemini

### 3.1. Simulador VPL 2.0 (`creditDebitEngine.ts`)
- Evolução de `simulatePurchaseDecision`:
  - Aceita opcionalmente `creditCardId` específico para verificar se `totalAmountCents > cardCycle.availableLimitCents` (bloqueando ou alertando insuficiência de limite real daquele cartão antes mesmo do teto mensal de parcelas!).
  - Recebe `shieldNetMonthlyRate` derivada da taxa líquida real configurada no **Bloco 1 (Escudo)** (`annualNominalRateBps` + `incomeTaxRateBps`) quando o usuário não sobrescrever manualmente, alinhando o custo de oportunidade do VPL à rentabilidade real da família.

### 3.2. Laboratório Sandbox "E Se?" (`src/domain/whatIfSandboxEngine.ts` — Lei #16)
```ts
export interface WhatIfScenarioDraft {
  extraShiftsCount: number;           // +N plantões extras simulados no mês
  extraShiftNetCents: Cents;          // valor líquido unitário de cada plantão extra
  prepayInstallmentId?: string;       // carnê candidato à quitação antecipada
  prepayDiscountBps?: number;         // desconto negociado na antecipação (ex: 800 = 8%)
  newMonthlyFixedExpenseCents: Cents; // nova conta fixa recorrente mensal
  customSplitWeightA?: number;        // novo peso do Parceiro A (0.05..0.95)
}

export interface WhatIfComparisonResult {
  baseline: {
    safeToSpendCents: Cents;
    dailySafeQuotaCents: Cents;
    shieldedMonths: number;
    maxInstallmentCommitmentPercent: number;
    settlementAmountCents: Cents;
  };
  simulated: {
    safeToSpendCents: Cents;
    dailySafeQuotaCents: Cents;
    shieldedMonths: number;
    maxInstallmentCommitmentPercent: number;
    settlementAmountCents: Cents;
  };
  deltas: {
    safeToSpendDeltaCents: Cents;
    dailyQuotaDeltaCents: Cents;
    shieldMonthsDelta: number;
    maxCommitmentPercentDelta: number;
    coupleTransferDeltaCents: Cents;
  };
  sandboxSnapshot: FullAppDomainSnapshot;
}
```

#### Lei Inviolável #16 — Isolamento Estrito do Sandbox
> *"`simulateWhatIfScenario(state, baselineSnapshot, draft)` clona em memória o `DomainSnapshotInput`, aplica mutações sintéticas determinísticas, executa `selectFullAppSnapshot(clonedState, ...)` e retorna `WhatIfComparisonResult` **sem jamais alterar o estado React, `localStorage` ou Firestore**."*

- Somente um botão explícito de confirmação (se aplicável a alguma decisão individual como antecipar um carnê) dispara ações em `FinanceActionsContext`; ajustes no Sandbox são 100% efêmeros.

### 3.3. Grounding V2 no Consultor Contextual Gemini (`src/services/geminiAdvisorService.ts`)
- O `buildFinancialContextPrompt` (e o motor determinístico offline de fallback) passará a incluir um resumo compacto dos novos sinais da V2:
  - Anomalias de contas recorrentes (`> 20%`);
  - Melhor cartão do dia (`CardCycleInsight.isBestCardToday` + `daysOfFloatToday`);
  - Liquidez verificada do Escudo (`D0_IMMEDIATE` / `D1_SHORT`) e rendimento real líquido sobre o IPCA;
  - Regime fiscal híbrido PF/PJ, Fator R e distância para troca de faixa no `RBT12`.
