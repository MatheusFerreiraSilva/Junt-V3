# 01_DESIGN_SYSTEM — Identidade Visual "Tactile Pop-Bento"

---

## 1. Filosofia Estética

O **Juntô** adota a linguagem visual **Tactile Pop-Bento**: a combinação de **precisão financeira de alta legibilidade** (alinhamento tabular estrito, hierarquia numérica clara, contraste WCAG AA) com **formas geométricas táteis e lúdicas** (`rounded-2xl` e `rounded-3xl`, superfícies com separação física limpa, pastas empilhadas e mascotes vetoriais que comunicam saúde financeira sem gerar ansiedade ou culpa).

### Princípios Visuais Inegociáveis
- **Zero Poluição de Telemetria:** Nenhum badge de status técnico ("Synced", "LocalDB", logs) aparece na interface principal.
- **Zero Pill-Sprawl:** Pílulas (`rounded-full`) são reservadas estritamente para a `FloatingPillDock`, botões de ação primária compactos, segmentos de gauge e dias do `WeeklyPulseStrip`. Cards de conteúdo usam `rounded-2xl` (`16px`) ou `rounded-3xl` (`24px`).
- **Densidade Respirável:** Máximo de 3 blocos visuais na primeira dobra do Cockpit (`HomeScreen`), com espaçamento consistente (`gap-4` / `gap-5` em mobile, `gap-6` em desktop).

---

## 2. Temas e Tokens CSS Custom Properties

O aplicativo suporta alternância instantânea entre **Obsidian Studio (Dark Mode)** e **Warm Paper (Light Mode)** via atributo `data-theme="obsidian_dark" | "warm_paper_light"` no `<html>` (sincronizado automaticamente quando `ThemeMode === 'system'`).

### Dark Mode — `"Obsidian Studio"` (Liquid Bento)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` | `#090A0D` | Fundo principal OLED + brilho zenital sutil (`radial-gradient`) |
| `--bg-surface` | `#15171E` | Cards Bento primários, painéis e sidebar desktop |
| `--bg-surface-elevated` | `#1E212B` | Subcards, inputs, linhas selecionadas e hover de superfície |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | Bordas finas de 1px para definição tátil no escuro |
| `--border-zenith` | `rgba(255, 255, 255, 0.14)` | Realce zenital superior em cards hero e superfícies Glass |
| `--text-primary` | `#F8FAFC` | Títulos, valores monetários principais e rótulos ativos |
| `--text-secondary` | `#94A3B8` | Subtítulos, metadados, datas e textos auxiliares |
| `--text-coral` | `#F15B4C` | Textos de saída, déficit e alertas sobre fundo escuro |

### Light Mode — `"Warm Paper"` (Liquid Bento)
| Token CSS | Valor | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F4F1EA` | Fundo creme editorial quente (reduz fadiga ocular em leitura diurna) |
| `--bg-surface` | `#FFFFFF` | Cards Bento primários com sombra suave e luz zenital branca |
| `--bg-surface-elevated` | `#EFECE3` | Subcards, fundos de acordeão, inputs e controles secundários |
| `--border-subtle` | `rgba(20, 21, 24, 0.09)` | Bordas finas de 1px |
| `--border-zenith` | `rgba(255, 255, 255, 0.85)` | Borda superior zenital sobre papel claro |
| `--text-primary` | `#141518` | Títulos, valores monetários principais e texto sobre cores Pop |
| `--text-secondary` | `#52525B` | Subtítulos, descrições e metadados |
| `--text-coral` | `#C93629` | Textos de saída, estouro e déficit com contraste WCAG AA (`>= 5.0:1`) sobre `#FFFFFF` |

---

## 3. Paleta Pop-Semântica Estrita

> **Regra:** É estritamente proibido inventar cores arbitrárias fora destes tokens semânticos. Cada cor possui significado financeiro único no Juntô.

| Token Semântico | Hex Primário | Hex Secundário / Hover | Texto Sobre Fundo | Significado Exclusivo no Domínio |
| :--- | :--- | :--- | :--- | :--- |
| **Acid Lime** (`--pop-lime`) | `#D2F865` | `#C8E66B` | `#141518` (sempre escuro) | Item ativo na `FloatingPillDock`, momentum positivo, dias disciplinados no heatmap, destaque de ação principal |
| **Emerald** (`--pop-emerald`) | `#10B981` | `#059669` | `#FFFFFF` / `#064E3B` | `SafeToSpend` saudável, receitas confirmadas, Pote 1 (Escudo) completo, saldo positivo |
| **Cobalt Blue** (`--pop-cobalt`) | `#4B6BFB` | `#3B82F6` | `#FFFFFF` | Cofres carimbados (`BillReserveVault`, `TaxReserveVault`), destaque do Calendário, tanque líquido do Escudo |
| **Marigold Yellow** (`--pop-marigold`) | `#F9C846` | `#FBBF24` | `#141518` | Atenção de ritmo/pacing (`attention`), dia selecionado no calendário, alertas moderados (`warning`) |
| **Coral / Vermilion** (`--pop-coral`) | `#F15B4C` | `#F43F5E` | `#FFFFFF` | Estouro de categoria, bloqueio de teto de parcelas (`blocked`), vale de caixa projetado (`< 0`), glosas |
| **Bubblegum Pink** (`--pop-pink`) | `#F472B6` | `#F9A8D4` | `#141518` | Botão central `+` (Omni-Input), banner de Insights de IA, identidade visual do Hub do Casal |
| **Violet** (`--pop-violet`) | `#8B5CF6` | `#A78BFA` | `#FFFFFF` | Protocolo X (Potes 2 e 3), Sonhos/Objetivos, badges de plantão médico |

### Regra de Contraste WCAG AA
- Sobre **Acid Lime (`#D2F865`)**, **Marigold (`#F9C846`)** e **Bubblegum Pink (`#F472B6`)**, usar obrigatoriamente texto escuro `#141518` (contraste `>= 7:1`). Nunca usar texto branco sobre Acid Lime ou Marigold.
- Em **Warm Paper**, badges de texto em Emerald ou Coral devem usar fundo tintado suave (`rgba(..., 0.12)`) com texto escurecido (`#047857` / `#BE123C`) para manter leitura nítida.

---

## 4. Tipografia e Alinhamento Numérico

- **Display Editorial:** `'Fraunces', Georgia, serif` — pesos `600` (SemiBold) e `700` (Bold).
  - Uso: Saudações do Cockpit (`"Bom dia, Marina e Lucas"`), títulos de tela (`H1`), e frases empáticas dos mascotes.
- **Interface & Dados:** `'Plus Jakarta Sans', system-ui, sans-serif` — pesos `400`, `500`, `600`, `700`.
  - Uso: Corpo de texto, labels de formulário, tabelas, extratos, chips e valores monetários.
- **Regra Inviolável `.tabular-nums`:**
  ```css
  .tabular-nums {
    font-variant-numeric: tabular-nums;
    font-feature-settings: "tnum" 1;
  }
  ```
  Todo valor monetário (`R$ 1.234,56`), percentual (`24,5%`), contagem regressiva (`D+14`) ou número de parcela (`03/12`) **DEVE** receber a classe `tabular-nums`.

---

## 5. Anatomia dos 6 Componentes Assinatura

1. **`<JuntôMascot />`**
   - Personagens geométricos em **SVG puro** (sem dependências externas nem rasterização), com olhos expressivos e micro-animação CSS sutil (`motion` ou keyframes suaves respeitando `prefers-reduced-motion`).
   - **5 Estados Semânticos Mapeados:**
     - `sun_cheerful` (Sol Amarelo `#F9C846` sorridente com raios arredondados): `SafeToSpend` folgado e metas em dia.
     - `flower_wink` (Flor Rosa `#F472B6` piscando um olho): Economia realizada, desconto à vista vantajoso no VPL ou meta batida.
     - `cloud_calm` (Nuvem Azul/Lilás `#4B6BFB` / `#A78BFA` serena): Fluxo estável, reservas protegidas e sem vales de caixa.
     - `mountain_sweating` (Montanha Verde `#10B981` com faixa esportiva e gotas de suor): Ritmo de alimentação/variáveis acelerado (`pacingRatio > 1.05` e `<= 1.25`).
     - `coral_alert` (Bloco Coral `#F15B4C` preocupado/alerta): Estouro de orçamento, vale de caixa (`< 0`) ou bloqueio pelo teto de parcelas.

2. **`<SegmentedArcGauge />`**
   - Anel circular ou semi-circular espesso composto por **pílulas coloridas arredondadas individuais** (ex: 18 a 24 segmentos SVG discretos) com preenchimento progressivo conforme a proporção e **score/valor central grande** em `tabular-nums`.
   - Usado no `SafeToSpendCard` (composição do orçamento) e no `SmartSpendingScoreCard` (`0–100`).

3. **`<StackedFolderCards />`**
   - Cards empilhados estilo pasta de arquivo física com **aba superior arredondada** à esquerda, borda contrastante e cores distintas da paleta Pop (Acid Lime, Marigold, Coral ou Cobalt), contendo um **botão pílula escuro** (`#141518` com texto claro) para ação direta de 1 clique.
   - Usado para: Contas Fixas / Cofre (`BillReserveVault`), Carnês de Parcelas e Placar de Hospitais (`Hospital Scoreboard`).

4. **`<WeeklyPulseStrip />`**
   - Tira horizontal compacta com **7 pílulas verticais** (`Seg`, `Ter`, `Qua`, `Qui`, `Sex`, `Sáb`, `Dom`).
   - Cada pílula exibe um **mini-rosto geométrico** indicando: dentro da cota diária segura (`Acid Lime` sorridente), próximo do limite (`Marigold` neutro), acima da cota (`Coral` tenso) ou dia futuro (`surface-elevated`).

5. **`<DisciplineHeatmap />`**
   - Matriz `7 linhas x N semanas` (estilo contribution grid) marcando dias sem gastos supérfluos / dentro da cota em **Acid Lime** (`#D2F865`) e dias neutros/moderados em **Marigold** (`#F9C846`), permitindo visualizar consistência mensal sem punição.

6. **`<FloatingPillDock />`**
   - Barra inferior flutuante centralizada em cápsula escura permanente (`#141518`, borda `rgba(255,255,255,0.10)`, backdrop-blur), contendo **4 destinos de navegação** e um **botão circular central `+` elevado** em **Bubblegum Pink (`#F472B6`)** com ícone escuro `#141518`.
   - O item ativo recebe pílula de destaque em **Acid Lime (`#D2F865`)** com texto/ícone escuro `#141518`.

---

## 6. Glossário Humanizado de Microcopy

> **Regra:** Termos técnicos de arquitetura não vazam para a UI. Sempre use a tradução humanizada abaixo.

| Identificador no Código | Texto Obrigatório na UI | Subtítulos / Rótulos Permitidos |
| :--- | :--- | :--- |
| `InvoiceTripartitePanel` | **"Raio-X da Fatura"** | *Herança de meses anteriores* / *Parcelas novas* / *Gastos deste mês* |
| `InstallmentCapHeroCard` | **"Teto de Parcelas"** | *Comprometimento mensal das parcelas* |
| `FoodPacingCard` | **"Ritmo de Gastos"** | *Velocidade de consumo no mês* |
| `MarkToMarketPotModal` | **"Atualizar Rendimento"** | *Informar saldo atualizado do pote* |
| `PartnerEqualizationCard` & `CoupleAgreement` | **"Combinados do Casal & Acerto"** | *Regras acordadas* / *Acerto do mês* |
| `BillReserveVault` | **"Cofre de Contas Fixas"** | *Dinheiro já separado para boletos* |
| `TaxReserveVault` | **"Cofre de Impostos"** | *Reserva automática dos plantões* |
| `SafeToSpend` | **"Livre para Gastar"** | *Cota diária segura* |
| `isCashValley` | **"Alerta de Caixa Negativo"** | *Dia projetado no vermelho* |

---

## 7. Estados Obrigatórios de Interface

Toda tela (`screens/*`) e todo card de dados (`components/*`) deve implementar explicitamente 4 estados:
1. **`Default`:** Estado populado com hierarquia clara e `tabular-nums`.
2. **`Loading (Skeleton)`:** Placeholders geométricos pulsantes suaves respeitando exatamente a altura do card final (zero layout shift).
3. **`Empty State`:** Ilustração com `<JuntôMascot />` (`cloud_calm` ou `sun_cheerful`), mensagem amigável explicando o próximo passo e **1 CTA claro** (ex: `"Registrar primeiro lançamento"` ou `"Adicionar conta fixa"`).
4. **`Error State`:** Card com borda sutil em Coral (`--pop-coral`), mensagem em linguagem simples explicando a causa e botão `"Tentar novamente"`.

---

## 8. Mapeamento Direto Domínio → UI (`src/index.css` & `src/components/ui/`)

| Camada / Origem | Token ou Componente Real | Papel no Sistema Juntô |
| :--- | :--- | :--- |
| **`src/index.css`** | `--bg-canvas`, `--bg-canvas-glow`, `--bg-surface`, `--bg-surface-elevated` | Superfícies táteis alternáveis entre `[data-theme="obsidian_dark"]` e `[data-theme="warm_paper_light"]` |
| **`src/index.css`** | `--pop-lime`, `--pop-lime-hover`, `--pop-emerald`, `--pop-cobalt`, `--pop-marigold`, `--pop-coral`, `--pop-pink`, `--pop-violet`, `--pop-ink` | Paleta Pop-Semântica estrita com contraste WCAG AA (`--pop-ink` `#141518` sobre lime/marigold/pink) |
| **`src/index.css`** | `.font-editorial`, `.font-ui`, `.tabular-nums`, `.bento-card`, `.bento-subcard`, `.junto-canvas` | Tipografia `Fraunces` + `Plus Jakarta Sans`, alinhamento numérico tabular obrigatório e cartões Bento |
| **`src/components/ui/AppShell.tsx`** | `<AppShell />` | Moldura principal responsiva que coordena `GlobalHeader`, área de conteúdo e `FloatingPillDock` |
| **`src/components/ui/GlobalHeader.tsx`** | `<GlobalHeader />` | Cabeçalho com `<JuntoLogo />`, `<PartnerMonogram />`, seletor de `ViewScope` e alternância de tema |
| **`src/components/ui/FloatingPillDock.tsx`** | `<FloatingPillDock />` | Cápsula inferior flutuante com 4 destinos adaptativos (`showMedicalModule`) e botão central `+` (`--pop-pink`) |
| **`src/components/ui/JuntoLogo.tsx`** | `<JuntoLogo />` | Marca oficial **"Juntô"** com emblema geométrico em SVG puro |
| **`src/components/ui/PartnerMonogram.tsx`** | `<PartnerMonogram />` | Avatar duplo do casal (ou monograma solo em `individual_solo`) com borda limpa e contraste tátil |

---

## 9. Protocolo Liquid Bento & Acessibilidade WCAG AA (Etapas 18.5 & 19 — Implementado)

- **Navegação Multi-Device em 3 Camadas (`FloatingPillDock.tsx`):**
  1. **Smartphone (`< 768px`):** Liquid Glass Dock flutuante compacta (`.liquid-glass-dock`) com 2 destinos à esquerda, botão central elevado Acid Lime `+` e 2 destinos à direita.
  2. **Tablet (`768px..1023px`):** Dock Glass expandida centralizada com ícone + rótulo completo e botão `+ Novo`.
  3. **Desktop (`>= 1024px`):** Sidebar arquitetural esquerda sólida (`w-64`) com CTA `+ Novo Lançamento`, destinos `1..5`, mini-card vivo do Escudo Patrimonial, alternador de tema e gatilho `Atalhos (?)`.
- **Elevação Zenital & Gradiente Focal Restrito (`BentoCard.tsx`):** Classe `.bento-card-zenith` e prop `heroGlow` (`'lime' | 'cobalt' | 'emerald' | 'coral'`) aplicada exclusivamente aos cards heróis primários de cada tela.
- **Hierarquia Cromática Estabilizada:** Canais semânticos **Emerald (`--text-emerald`)** para entradas/economia, **Coral (`--text-coral`)** para saídas/estouros/déficit com contraste WCAG AA e **Neutral/Cobalt** para transferências Soma Zero e reservas carimbadas.
- **Atalhos Globais & Alvos Táteis (`>= 44px`):** Modal `KeyboardShortcutsModal` (`?`), `Escape` em cascata para modais globais e locais, e alvos interativos mínimos de `44x44px`.

---

## 10. Arquitetura Visual V2 — 4 Super-Abas Intuitivas & Navegação em 2 Níveis (Protocolo ALFA × EIXO)

Para eliminar menus profundos e tornar cada área imediatamente compreensível para o usuário final, o **Protocolo ALFA × EIXO** adota uma arquitetura em **2 níveis + rota utilitária**, preservando simetria tátil multi-device:

### 10.1. As 4 Super-Abas (`Cockpit`, `Fluxo`, `Patrimônio`, `Casal`) + Botão Central `+`
A barra móvel (`< 768px`) e a Dock Tablet (`768px..1023px`) preservam a simetria **2 à esquerda + `+` central elevado + 2 à direita**, com espaçamento calibrado (`flex-1 min-w-0 px-1` no mobile) para que `"Patrimônio"` nunca trunque:
1. **Esquerda 1 — `Cockpit` (`SuperTabId: 'cockpit'`, Esmeralda):** *Livre hoje, ritmo e contas* (`overview`, `safe_to_spend`, `pacing`, `fixed_commitments`).
2. **Esquerda 2 — `Fluxo` (`SuperTabId: 'operations'`, Cobalto):** *Extrato, cartões e teto* (ou *Plantões, extrato, cartões e teto* quando `profileMode === 'medical_shift'`). Inclui `shifts` (médico), `ledger`, `credit` e `budgets_rollover`.
3. **Centro Elevado — `+` (`Omni-Input`):** Drawer universal com parser NLP instantâneo.
4. **Direita 1 — `Patrimônio` (`SuperTabId: 'wealth'`, Âmbar):** *Escudo, 3 potes, juros e sobras* (`shield`, `pots`, `projections`, `windfall`).
5. **Direita 2 — `Casal` (`SuperTabId: 'strategy'`, Violeta):** *Rateio, acordos, compras e "E Se?"* (ou *Acordos, compras e "E Se?"* em `individual_solo`). Inclui `couple_sync`, `agreements`, `decision` e `whatif`.
6. **Zona Utilitária Global — `Ajustes & Saúde` (`SuperTabViewMode: 'settings'`):** Acessível pelo rodapé da Sidebar Desktop e pelo botão de engrenagem no Header Mobile/Tablet, mantendo preferências, contas, cartões, backup e diagnóstico das 20 Leis fora das 4 abas financeiras.

### 10.2. Nível 1 (`SuperTabHubScreen`) vs. Nível 2 (`SubModuleContextBar`)
- **Nível 1 (Hub da Super-Aba):** Tela intermediária Bento `2x2` (`sm:grid-cols-2`) com 4 cards coloridos grandes exibindo título literal, descrição curta, **Pulso atual** vivo em `tabular-nums`, indicador `"Último visto"` e rodapé discreto de ações contextuais (`Novo Lançamento`, `Calibrar Saldo Real`, `Importar Extrato`, `Ritual do Café`, `Abrir Sandbox "E Se?"`). Quando `Fluxo` exibe 3 blocos (`profileMode !== 'medical_shift'`), `"Extrato & Fixas"` expande em `sm:col-span-2`.
- **Nível 2 (Módulo Ativo):** No topo da tela entra `<SubModuleContextBar />` com botão de retorno `← {SuperTab}` e pílulas roláveis dos blocos irmãos daquela Super-Aba.

### 10.3. Sidebar Desktop (`>= 1024px`, `w-[272px]`) & Header Limpo
- **Sidebar (`FloatingPillDock.tsx`):** Exibe `<JuntoLogo size="md" />` + selo de perfil no topo, CTA `+ Novo Lançamento (N)`, as 4 Super-Abas com ícone em cápsula colorida + subtítulo literal em 2 linhas, e rodapé utilitário com **`Ritual do Café`** (selo verde pulsante se janela aberta), **`Ajustes & Saúde`** e dica silenciosa `Atalho rápido: ⌘K`.
- **GlobalHeader (`GlobalHeader.tsx`):** Zero lupa/`Explorar` concorrente e zero logo duplicada no Desktop (mostra apenas breadcrumb contextual clicável à esquerda). Mantém `< Dez 2026 >`, escopo `Casal / A / B`, Tema, Sino, Engrenagem Mobile (`lg:hidden`) e `Copiloto IA`.

---

## 11. Sistema de Movimento — Tactile Spring & Liquid Motion (Camadas 1 e 2)

Para transformar o **Tactile Pop-Bento** em uma experiência física responsiva, sem latência e acessível, o Juntô adota o sistema **Tactile Spring & Liquid Motion** estruturado em **2 Camadas** ao longo da Onda V2-4 e da Onda V2-6, apoiado em **5 Pilares**:

### Os 5 Pilares de Animação & Física Tátil
1. **Física de Clique Tátil (*Press & Spring Release*):**
   - Micro-compressão ativa em `BentoCard` interativo (`.junto-bento-press` / `.junto-bento-card`) com retorno exponencial `cubic-bezier(0.22, 1, 0.36, 1)` em `160–180ms` e elevação hover restrita a `@media (hover: hover)`.
2. **Fade-In & Fade-Out Real em Modais e Drawers (`useAnimatedPresence`):**
   - Hook dedicado (`src/hooks/useAnimatedPresence.ts`) que controla `PresencePhase` (`unmounted` → `entering` via `requestAnimationFrame` → `entered` → `exiting`), mantendo o componente montado durante a saída e limpando timers/RAFs.
   - Classes utilitárias em `src/index.css`: `.junto-backdrop-enter` / `.junto-backdrop-exit`, `.junto-modal-spring-enter` / `.junto-modal-spring-exit`, `.junto-drawer-slide-enter` / `.junto-drawer-slide-exit` e `.junto-bento-press`.
3. **Transição Editorial de Hub & Cascata Bento (*Stagger*):**
   - Título editorial do Hub (`.junto-hub-title-enter`, `220ms`), cards Bento em cascata (`45ms` de defasagem via `.junto-hub-stagger-0..3`) e troca suave de sub-módulo (`.junto-module-enter`, `220ms`).
4. **Command Launcher Silencioso (`⌘K`) & Dock Multi-Device:**
   - Abertura tátil do **Command Launcher** (`CommandLauncherModal.tsx`) exclusivamente via `⌘K` / `Ctrl+K` (sem competir visualmente no header), com busca semântica sobre os 16 blocos e as 6 Ações Rápidas (incluindo `Ajustes, Saúde & 20 Leis`).
5. **Interpolação de Valores Heróis & Acessibilidade (`prefers-reduced-motion`):**
   - Rolagem numérica suave (`280ms`) nos números principais do Cockpit e Patrimônio e desenho progressivo de gráficos na **Camada 2**, respeitando integralmente `@media (prefers-reduced-motion: reduce)`.

### Distribuição em Camadas no Roadmap V2
- **Camada 1 (Implementada na Etapa `V2-16` — Onda V2-4):** Física de clique tátil, `useAnimatedPresence` + classes spring/backdrop/drawer, cascata editorial `0/45/90/135ms` no `SuperTabHubScreen` e entrada `.junto-module-enter`.
- **Hierarquia Piramidal de `Patrimônio` & `Ajustes` (`V2-18`):** O `ThreePotsGrid` organiza o Protocolo X em **2 níveis espaciais** (Nível 1 full-width `Escudo D+0` → whisper prioritário se `< 100%` → Nível 2 `md:grid-cols-2` para `Sonhos` e `Liberdade`), precedido pelo **Patrimonial Truth Strip** (`Total | D+0/D+1 | Travado`). `SettingsScreen.tsx` adota cabeçalho editorial (`← Voltar` + 3 pills de estado) e 4 abas roláveis isoladas das abas financeiras.
- **Camada 2 (Refinamento na Etapa `V2-27` — Onda V2-6):** Interpolação numérica suave (`280ms`) dos valores heróis, animação de desenho dos 11 gráficos SVG e *skeletons* Bento com zero *layout shift*.


---

## Adendo V2-19 & V2-20 — Voz Oficial (Refino) & Preferências de Sensações
- **Voz oficial (`12_REFINO_NAMING_PROTOCOL.md`):** micro-elegância Apple + leveza jovem/Gen Z natural, zero palavras punitivas e orçamento rígido mobile `390px` (`dock <= 10`, `label <= 20`, chip estático `<= 14`, CTA `<= 18`).
- **Preferências sensoriais (`SettingsScreen.tsx` → `Aparência & Atalhos`):** `Estilo` (*Cinematográfico*, *Calmo*, *Mínimo*), `Som de cinema` (padrão desligado) e `Vibração / Movimento ambiente`.
- **Adendo V2-21 (Tiers 0, 1 e 2 ativos):** `LivingMeshCanvas` (3 orbes GPU + `.junto-film-grain` estático, Warm Paper `0.045–0.09`, Obsidian `0.09–0.14`), `.junto-focus-pull-enter`, `.junto-mask-reveal`, `.junto-seal-pop`, `.junto-seal-ring`, `AnimatedNumberRoll` (`.tabular-nums` inteiro), `JuntoMascot` com 6 humores Dopamina + 5 legados, `softFoleyAudio.ts` procedural e `SealToast` em `bottom-24 lg:bottom-6` (badge honesto `"Marco salvo · Cinema na V2-32"`). Respeito integral a `prefers-reduced-motion`.
- **Adendo V2-23 & V2-24 (`coffee_ritual` + Não-sobreposição Mobile):** `AmbientMoodKey` ganhou o clima quente **`coffee_ritual`** (café dourado/terracota) acionado via `setAmbientMoodOverride('coffee_ritual')` enquanto o Ritual do Café está aberto (sempre cedendo para `care_soft` quando `safeToSpendCents <= 0`). `ToastFeedback` (`.junto-toast-feedback`, `z-40`) sobe automaticamente via `html[data-seal-toast="1"]` para nunca sobrepor o `SealToast` (`z-[70]`) em `390px`.
- **Adendo V2-25 (`Patrimônio` 2×2 & Paleta ETF WCAG AA):** `Patrimônio` exibe `Escudo`, `3 Potes`, `Liberdade` e `Carteira` (`Projeções` e `Sobras` viram abas internas de `3 Potes`). Barra estática `45/25/15/15` usa `cobalt` (`WRLD11`), `emerald` (`IMAB11`), `amber` (`B5P211`) e `coral` (`DIVO11`) calibrados para WCAG AA em **Warm Paper** e **Obsidian Studio**.
- **Adendo V2-28 & V2-29 (UI Simples FIRE — Carteira & Liberdade):** Uso de barras segmentadas HTML/CSS limpas (zero SVG pesado até `V2-31`), metadados fiscais e resumos sem excesso de pílulas (separador `·`), drawers responsivos (`bottom-sheet` mobile / modal central desktop com `Esc`), `<AnimatedNumberRoll />` em `Fraunces` `.tabular-nums`, `<JuntoMascot />` nos moods oficiais (`cloud_calm`, `violet_zen`, `amber_focus`, `mint_spark`, `lime_cheer`) e pílula opcional silenciosa no `CockpitScreen.tsx` (`<= 36` chars, `opt-in`).
- **Adendo V2-30 & V2-31 (UI Avançada Carteira, Saques & Sandbox `E se? FIRE`):** Radar horizontal centrado em `0 p.p.` (`DriftRadarCard`) com marcadores semânticos de banda (`Equilibrado`, `Atenção leve`, `Acima da banda`), comparação `Antes → Vender → Depois` em tabela limpa desktop / cards empilhados mobile (`WithdrawalSimulatorPanel`) e barras HTML/CSS de checkpoints + delta dos 5 marcos em `FireWhatIfComparisonBoard` sem biblioteca pesada de gráficos e com zero `border-l-4`.
- **Adendo V2-32 & V2-33 (Cinema Tier 3 & Primitivas SVG de Fluxo):** `CinemaCutsceneOverlay.tsx` usa barras letterbox com `transform: scaleY(...)`, `Press & Hold` e fallback estático em `prefers-reduced-motion`, acompanhado de `CinemaRoomDrawer.tsx`. As primitivas `src/components/charts/` (`ChartTooltipPill`, `SvgAreaTrendChart`, `SvgHorizontalComparisonBars`) são 100% SVG puro com suporte hover/toque/teclado WCAG AA e zero truncamento em `390px`.
- **Adendo V2-34 & V2-35 (Rosca Fina SVG, Curva Dupla Fisher & `Copiloto Juntô`):** `SvgThinDonutChart.tsx` adota traço fino (`strokeWidth=14`, contraste WCAG AA `#4B6BFB`, `#10B981`, `#D97706`, `#F15B4C`), estado `target_ghost` tracejado sereno quando `R$ 0,00`, linha temporal (`Valor vs Você pôs`), curva dupla `Real vs Nominal` (Fisher) com linha tracejada da meta em `Liberdade` e rosca dos `3 Potes` em `Patrimônio`. O drawer `Copiloto Juntô` (`GeminiAdvisorDrawer.tsx`) usa selo `Organização educativa · sem recomendação de ativos`, pílula ao vivo `IA conectada` / `Modo offline`, chips recolhíveis por estado, badges por resposta (`Educativo CVM` / `Modo offline · cálculo local`), rodapé de privacidade de 1 linha e altura segura `100dvh` em `390px`.



## Adendo V2-36 & V2-37 — Onboarding "Cinema Light" & A11y/Performance
- **Onboarding `"Cinema Light"` (`< 60s`):** 3 passos serenos (`OnboardingWizardModal.tsx` + `OnboardingStepPanels.tsx`), barra de progresso ultrafina (`h-1`), alvos de toque `>= 44px`, cabeçalho responsivo (`Pular` no `390px` / `Pular por enquanto` em `sm+` evitando truncamento), prévia de tema **Warm Paper ↔ Obsidian Studio** ao vivo e toggle opcional para `Liberdade / FIRE`.
- **Skeletons Anti-CLS (`LazyModuleFallback.tsx`):** placeholders calmos nas variantes `screen` e `modal` com `role="status"`, `aria-live="polite"` e `motion-reduce:animate-none`.
- **Acessibilidade WCAG AA:** link `.junto-skip-link` visível no primeiro `Tab` apontando para `#main-content`, anel `:focus-visible` de alto contraste em ambos os temas (`--pop-cobalt` no claro / `--pop-lime` no escuro), `aria-current="page"` na navegação e suporte integral a `prefers-reduced-motion`.
