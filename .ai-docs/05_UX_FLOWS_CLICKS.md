# 05_UX_FLOWS_CLICKS — Navegação, Redução de Cliques & Fluxos Adaptativos

---

## 1. Arquitetura de Navegação Consolidada

O Juntô elimina menus profundos e excesso de abas. Toda a navegação principal cabe na **`FloatingPillDock`** inferior + **Avatar Duplo no Header**:

| Posição | Rótulo UI | Destino / Tela | Comportamento Adaptativo |
| :--- | :--- | :--- | :--- |
| **Dock 1** | **Início** | `HomeScreen` (Cockpit Executivo) | Regra dos 3 Blocos na primeira dobra |
| **Dock 2** | **Fluxo** | `FlowHubScreen` | Sub-abas internas: `Extrato & Triagem` \| `Calendário` \| `Projeções 3–24m` |
| **Botão `+` Central** | `Omni-Input` (sem texto) | `OmniQuickActionModal` | Abre modal rápido com parser de linguagem natural e abas (`Lançar` \| `Plantão` \| `Simular VPL`) |
| **Dock 3** | **Crédito** | `CreditScreen` | Raio-X Tripartite, Teto de Parcelas, Score/Radar Unificado, Carnês & Antecipação |
| **Dock 4** | **Plantões** *(se `medical_shift`)* ou **Patrimônio** *(demais perfis)* | `MedicalShiftsScreen` ou `WealthCoupleHub` (aba Protocolo X) | No modo `medical_shift`, inclui alternância rápida de topo `Plantões` \| `Protocolo X (3 Potes)` |
| **Header Esquerdo** | `<PartnerMonogram />` (Avatar Duplo ou Solo) | `WealthCoupleHub` (Hub do Casal & Ajustes) | Se `profileMode === 'individual_solo'`, exibe avatar solo e oculta rateio/combinados de casal |

### Seletor de Escopo no Header (`ViewScope`)
- Quando `profileMode !== 'individual_solo'`, pílula compacta no header permite alternar a leitura de toda a UI instantaneamente entre **`Casal`**, **`Parceiro A`** e **`Parceiro B`**.
- Se `profileMode === 'individual_solo'`, esse seletor é ocultado para manter a tela limpa.

---

## 2. Regra de 3 Blocos na Primeira Dobra do Cockpit (`HomeScreen`)

Na abertura do app (`HomeScreen`), o usuário enxerga exatamente **3 blocos claros** sem sobrecarga cognitiva:

1. **Bloco 1 — Hero `SafeToSpendCard` ("Livre para Gastar"):**
   - Valor principal gigante em `tabular-nums` + Cota Diária Segura (`"R$ X/dia até o fim do mês"`).
   - `<JuntôMascot />` reativo à saúde do fluxo + `<SegmentedArcGauge />` de composição.
   - Acordeão de 1 clique **"Ver memória de cálculo"** exibindo passo a passo (`ReceitaDisponivel - CompromissosProtegidos - ConsumoCorrente`).

2. **Bloco 2 — `StackedFolderCards` ("Contas Fixas & Cofre"):**
   - Pastas empilhadas mostrando contas pendentes vs. já reservadas no `BillReserveVault`.
   - **Ação Inline de 1 Clique:** Botão pílula escuro diretamente no card para **"Reservar"** (carimba no cofre) ou **"Dar Baixa"** (marca como paga e debita conta).

3. **Bloco 3 — Orçamento por Categoria & `FoodPacingCard` ("Ritmo de Gastos"):**
   - Card de ritmo alimentar/variável (`FoodPacingCard`) com barra comparativa `% gasto vs % do mês` e mascote reativo.
   - Grade compacta das categorias principais; qualquer categoria em alerta (`> 90%` ou estourada) exibe botão inline **"Remanejar"** que abre o `RebalanceBudgetModal` já pré-preenchido com a melhor categoria doadora sugerida.

- **Abaixo da Dobra:** Pílulas recolhíveis compactas para `WeeklyPulseStrip` (7 dias), `AIPredictiveInsightsCard` e atalhos para importação de extrato.

---

## 3. Modo Copiloto do Casal (Zero Burocracia)

Em vez de fluxos burocráticos de "aprovação dupla formal" para cada gasto:
1. **Combinados Ativos Editáveis (`CoupleAgreementsList`):**
   - Regras claras e amigáveis (ex: *"Despesas da casa divididas proporcionalmente à renda"*, *"Compras individuais acima de R$ 400 conversadas antes"*), editáveis por qualquer um com **registro transparente no histórico** (`"Alterado por Marina em 14/12"`).
2. **Acerto Mensal + Modo Copiloto de 1 Clique (`CopilotWhatsAppButton`):**
   - Exibe exatamente quem deve transferir quanto para quem no mês (ou `"Tudo quitado este mês"`).
   - Botão **"Copiar Resumo para WhatsApp"** copia para a área de transferência uma mensagem cordial e objetiva contendo:
     - Saldo livre individual/casal para lazer;
     - Progresso das metas/potes;
     - Valor exato do acerto (se houver) pronto para enviar ao parceiro menos engajado no app.

---

## 4. Progressive Disclosure (`essential` vs. `advanced`)

- **Modo `essential` (Padrão no Dia 1):**
  - Mantém o usuário focado no essencial sem intimidação: Cockpit, Omni-Input (`+`), Fluxo (Extrato + Calendário), Crédito (Raio-X da Fatura + Carnês), Plantões (se `medical_shift`) e Pote 1 (Escudo).
- **Modo `advanced` (Ativado por 1 toggle nos Ajustes ou ao atingir marcos):**
  - Destrava ferramentas estratégicas avançadas:
    - **Simulador VPL** (`SmartPurchaseSimulatorDrawer`: À Vista com desconto vs. Parcelado);
    - **Radar de Fragmentação** & **Smart Spending Score** detalhado;
    - **Protocolo X Completo** (Potes 2 e 3 + `MarkToMarketPotModal` + `WealthCompassChart`);
    - **Projeções 3–24 meses** e **Break-Even da Carreira Médica**.

---

## 5. Gramática do Parser de Linguagem Natural (`nlpParser.ts`) no Omni-Input (`+`)

Ao digitar no campo rápido do `OmniQuickActionModal`, o parser analisa tokens em tempo real (`< 5ms`) e preenche chips editáveis instantâneos antes da confirmação em 1 clique:

### Regras de Extração Determinística
1. **Valor Monetário:** Detecta formatos `240,50`, `240.50`, `R$ 1.200,00`, `1200`, `6.5k` / `6,5k` (converte para centavos inteiros).
2. **Parcelas:** Detecta padrões `\b(\d{1,2})x\b` ou `\bem (\d{1,2}) parcelas?\b` (ex: `2x`, `10x`).
3. **Tipo de Lançamento:**
   - Palavras-chave de **Plantão Médico:** `plantao`, `plantão`, `sobreaviso`, `ambulatorio`, `procedimento` → seleciona aba/tipo `MedicalShift`.
     - Turnos reconhecidos: `noturno` (`night_12h`, `12h`), `diurno` (`day_12h`, `12h`), `24h` (`24h`, `24h`).
   - Palavras-chave de **Receita:** `salario`, `salário`, `recebi`, `reembolso`, `freela`, `bolsa`, `mesada`, `rendimento`, `dividendo` → seleciona `kind: 'income'`.
   - Caso contrário → `kind: 'expense'`.
4. **Meio de Pagamento & Cartão/Conta:**
   - `credito` / `crédito` / nome de cartão cadastrado (ex: `nubank`, `inter`, `itaú`, `btg`, `xp`, `c6`) → `paymentMethod: 'credit_spot'` (ou parcelado se houver `Nx`) e vincula ao `creditCardId` correspondente.
   - `pix` → `paymentMethod: 'pix'`.
   - `debito` / `débito` → `paymentMethod: 'debit'`.
5. **Divisão / Propriedade (`OwnershipType`):**
   - `50/50`, `meio a meio`, `casal`, `nós`, `juntos`, `casa` → `ownership: 'shared'`.
   - `meu`, `pessoal`, `individual` → `ownership: 'partnerA'` (ou usuário ativo).
6. **Categorização Semântica por Dicionário:**
   - `mercado`, `supermercado`, `ifood`, `restaurante`, `padaria`, `cafe`, `almoço` → `Alimentação`.
   - `uber`, `99`, `gasolina`, `posto`, `estacionamento`, `metro` → `Transporte`.
   - `farmacia`, `farmácia`, `remedio`, `exame`, `consulta` → `Saúde`.
   - `aluguel`, `condominio`, `luz`, `agua`, `internet`, `energia` → `Moradia`.

### Exemplos Oficiais de Referência (Casos de Teste Obrigatórios)
- **`"Mercado 240,50 credito nubank 2x 50/50"`**
  - `kind`: `'expense'` (InstallmentPurchase)
  - `description`: `'Mercado'`
  - `amountCents`: `24050`
  - `category`: `'Alimentação'`
  - `paymentMethod`: `'credit'` (parcelado `2x`)
  - `cardHint`: `'nubank'`
  - `totalInstallments`: `2`
  - `ownership`: `'shared'` (`50/50`)
- **`"Plantao Santa Casa 1200 noturno"`**
  - `entityType`: `'medical_shift'`
  - `hospitalName`: `'Santa Casa'`
  - `grossAmountCents`: `120000`
  - `shiftType`: `'night_12h'`
  - `durationHours`: `12`
- **`"Salario 6500"`**
  - `kind`: `'income'`
  - `description`: `'Salário'`
  - `category`: `'Salário'`
  - `amountCents`: `650000`
