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

## 10. Arquitetura Visual V2 — 4 Super-Abas & Command Launcher Bento Colorido (Protocolo ALFA × EIXO)

Para evoluir a `FloatingPillDock` da V1 (onde `Plantões` e `Patrimônio` dividiam a 4ª posição) para uma estrutura capaz de escalar com clareza espacial em todos os perfis, o **Protocolo ALFA × EIXO** estabelece:

### 10.1. As 4 Super-Abas Institucionais + Botão Central `+`
A barra móvel (`< 768px`) e a Dock Tablet (`768px..1023px`) preservam a simetria tátil **2 à esquerda + `+` central elevado + 2 à direita**:
1. **Esquerda 1 — `Cockpit` (`SuperTabId: 'cockpit'`):** Resumo executivo (*Livre Hoje*, Ritmo de Gastos, Compromissos Protegidos, Alertas de Anomalia & Recorrências Pendentes).
2. **Esquerda 2 — `Operações` (`SuperTabId: 'operations'`):** Sub-módulos operacionais desacoplados: Extrato Unificado & Triagem, Central de Recorrências & Calendário, Cartões/Fatura Tripartite + Radar de Ciclo, e Plantões & Carreira Médica *(quando `showMedicalModule`)*.
3. **Centro Elevado — `+` (`Omni-Input`):** Drawer universal com parser NLP instantâneo.
4. **Direita 1 — `Patrimônio` (`SuperTabId: 'wealth'`):** Os 3 Blocos de Liquidez (*Bloco 1: Escudo `D+0`*, *Bloco 2: Sonhos*, *Bloco 3: Longo Prazo*), Calculadora de Juros Compostos Reais (`CDI` vs. `IPCA`) e Roteador de Recursos Extras (`Windfall`).
5. **Direita 2 — `Estratégia` (`SuperTabId: 'strategy'`):** Laboratório Sandbox `"E Se?"`, Simulador VPL 2.0 conectado ao cartão, Inteligência Fiscal Médica Híbrida PF/PJ, Hub do Casal (Equalização, Combinados, Copiloto WhatsApp) e Ajustes do Espaço.

### 10.2. Os 8 Tokens de Cor Semântica dos Sub-Módulos (Command Launcher 2x2 & Árvore Desktop)
Cada sub-módulo interno recebe um token cromático determinístico para reconhecimento imediato no **Command Launcher Bento Colorido (2x2)** e nos indicadores da Sidebar Desktop:

| Token V2 | Cor Base / Superfície | Texto / Contraste AA | Sub-Módulos Associados |
| :--- | :--- | :--- | :--- |
| **`lime`** | `#D2F865` (`--pop-lime`) | `#141518` | Visão Executiva do `Cockpit` & Ação Primária |
| **`emerald`** | `#10B981` (`--pop-emerald`) | `#FFFFFF` (escuro `#047857` em tint) | Receitas, Extrato Unificado & `SafeToSpend` |
| **`cobalt`** | `#4B6BFB` (`--pop-cobalt`) | `#FFFFFF` | **Bloco 1: Escudo Patrimonial (`D+0`)** & Cofres |
| **`coral`** | `#F15B4C` (`--pop-coral`) | `#FFFFFF` (`--text-coral` em texto) | Cartões, Fatura Tripartite & Alertas de Anomalia (`>20%`) |
| **`amber`** | `#F9C846` (`--pop-marigold`) | `#141518` | Central de Recorrências, Cadência & Calendário de Vales |
| **`violet`** | `#8B5CF6` (`--pop-violet`) | `#FFFFFF` | **Módulo Médico Desacoplado** (Plantões, Fator R & Break-Even) e Sonhos |
| **`sky`** | `#0EA5E9` (`--pop-sky`) | `#FFFFFF` / `#0C4A6E` | Laboratório `"E Se?"`, Simulador VPL 2.0 & Projeções Compostas |
| **`slate`** | `#64748B` (`--text-secondary`) | `#F8FAFC` / `#141518` | Hub do Casal, Combinados, Importação CSV/OFX & Ajustes |

### 10.3. Regras da Sidebar Desktop (`>= 1024px`) em Árvore Hierárquica Colorida
- Exibe as **4 Super-Abas** como nós expansíveis em árvore hierárquica, destacando a Super-Aba ativa e listando abaixo seus sub-módulos visíveis com ponto/pílula do respectivo token de cor (`lime`, `emerald`, `cobalt`, `coral`, `amber`, `violet`, `sky`, `slate`) e atalho numérico correspondente.
- O mini-card vivo do **Escudo Patrimonial** e os gatilhos de tema (`Obsidian` / `Warm Paper`) + atalhos (`?`) permanecem ancorados no rodapé da Sidebar.

---

## 11. Sistema de Movimento — Tactile Spring & Liquid Motion (Camadas 1 e 2)

Para transformar o **Tactile Pop-Bento** em uma experiência física responsiva, sem latência e acessível, o Juntô adota o sistema **Tactile Spring & Liquid Motion** estruturado em **2 Camadas** ao longo da Onda V2-4 e da Onda V2-6, apoiado em **5 Pilares**:

### Os 5 Pilares de Animação & Física Tátil
1. **Física de Clique Tátil (*Press & Spring Release*):**
   - Micro-compressão ativa em `BentoCard` interativo (`scale(0.97)`) e no botão central elevado `+` (`scale(0.93)`) durante `:active`, com retorno exponencial `cubic-bezier(0.22, 1, 0.36, 1)` em `160ms`.
2. **Fade-In & Fade-Out Real em Modais e Drawers (`useAnimatedPresence`):**
   - Hook dedicado (`src/hooks/useAnimatedPresence.ts`) que controla `PresencePhase` (`unmounted` → `entering` via `requestAnimationFrame` → `entered` → `exiting` por `exitDurationMs` padrão `220ms`, ou `0ms` com `prefers-reduced-motion: reduce`), mantendo o componente montado durante a saída antes da desmontagem definitiva no DOM e limpando timers/RAFs.
   - Classes utilitárias puras em `src/index.css`: `.junto-backdrop-enter` / `.junto-backdrop-exit`, `.junto-modal-spring-enter` / `.junto-modal-spring-exit`, `.junto-drawer-slide-enter` / `.junto-drawer-slide-exit` e `.junto-bento-press`.
3. **Transição de Microambientes & Cascata Bento (*Stagger*):**
   - Alternância entre Super-Abas (`Cockpit`, `Operações`, `Patrimônio`, `Estratégia`) e Sub-módulos com *cross-fade* direcional (`180ms`, `translateY(6px) -> 0`) e entrada em cascata (`35ms` de defasagem entre os 4 primeiros cards).
4. **Indicador Líquido na Dock & Command Launcher 2x2:**
   - Pílula ativa deslizante/pulsante na `FloatingPillDock` (mobile e tablet, Etapa V2-17) e abertura tátil do **Command Launcher Bento Colorido (2x2)** (`CommandLauncherModal.tsx`, Etapa V2-16) com 6 Ações Rápidas, busca semântica `⌘K` / `Ctrl+K` e grade colorida dos 4 microambientes.
5. **Interpolação de Valores Heróis & Acessibilidade (`prefers-reduced-motion`):**
   - Rolagem numérica suave (`280ms`) nos números principais do Cockpit e Patrimônio e desenho progressivo de gráficos na **Camada 2**, respeitando integralmente `@media (prefers-reduced-motion: reduce)` (que zera deslocamentos espaciais e substitui por transição instantânea ou opacidade mínima).

### Distribuição em Camadas no Roadmap V2
- **Camada 1 (Implementada a partir da Etapa `V2-16` e expandida em `V2-17` — Onda V2-4):** Física de clique tátil (`.junto-bento-press`), `useAnimatedPresence` + classes spring/backdrop/drawer em `src/index.css`, abertura animada do Command Launcher Bento 2x2 e pílula líquida da Dock (`V2-17`).
- **Camada 2 (Refinamento na Etapa `V2-27` — Onda V2-6):** Interpolação numérica suave (`280ms`) dos valores heróis, animação de desenho dos 11 gráficos SVG e *skeletons* Bento com zero *layout shift*.
