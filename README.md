# Juntô — Inteligência Financeira & Patrimonial

> **Sistema Operacional Financeiro Local-First** construído em **React 19 + TypeScript (Strict Mode) + Vite + Tailwind CSS v4**, com **PWA Offline-First**, sincronização opcional via **Firebase (Firestore & Auth)** e **Consultor Contextual via Gemini API** com fallback determinístico offline.

---

## 1. Visão Geral & Modos Operacionais

O **Juntô** substitui a ilusão do "saldo total na conta" pela **Liquidez Real Verificável (`Safe-to-Spend`)**: compromissos fixos pendentes, tributos de plantões recebidos e reservas carimbadas são segregados antes de exibir quanto pode ser gasto com segurança no mês.

O aplicativo adapta automaticamente fluxos, métricas e interface para **4 modos operacionais**:

| Modo | Código | Foco Principal |
| --- | --- | --- |
| **Casal Padrão** | `couple_standard` | Rateio configurável (`50/50` ou proporcional à renda), Equalização Bilateral, Combinados e Modo Copiloto para WhatsApp. |
| **Plantonista Médico** | `medical_shift` | Ciclo de vida de plantões (`Agendado` → `Realizado / A Receber` → `Pago e Conciliado`), Cofre Automático de Tributos, Scoreboard de Hospitais (`D+X` e Glosas) e Break-Even de Custos da Carreira. |
| **Universitário / Rep** | `college_mode` | Ritmo semanal de gastos, divisão de contas/moradia e prevenção de micro-parcelamentos fragmentados. |
| **Individual Solo** | `individual_solo` | Oculta fluxos bilaterais do parceiro B mantendo Liquidez Verificável, Crédito Tripartite e Protocolo X completos. |

---

## 2. As 10 Leis Invioláveis do Domínio

Toda a matemática financeira vive em motores puros (`src/domain/*`) testados por **12 suítes de regressão** e auditados em tempo real por `src/domain/runtimeInvariantAudit.ts`:

1. **Fonte Única (`domainSelectors.ts`)** — A UI nunca calcula saldos, faturas, impostos ou projeções; toda derivação vem exclusivamente da fachada única de seletores.
2. **Aritmética Estrita em Centavos (`integer cents`)** — Valores monetários trafegam exclusivamente como inteiros em centavos (`R$ 123,45` = `12345`), protegidos por `src/utils/currency.ts`.
3. **Sem Dinheiro Fantasma** — `SafeToSpend` contabiliza apenas contas líquidas conciliadas, deduzindo compromissos pendentes, reservas carimbadas e cofre tributário.
4. **Regra Soma Zero** — Transferências internas e pagamentos de fatura possuem saldo líquido zero no patrimônio agregado e não inflam despesas.
5. **Ocorrência Única de Parcelamento** — Compras parceladas geram **um único registro mestre** (`InstallmentPurchase`), com parcelas `1/N..N/N` projetadas virtualmente em memória segundo o `closingDay` do cartão.
6. **Competência vs. Caixa nos Plantões** — Plantões agendados ou pendentes nunca inflam a liquidez livre presente; ao conciliar como `paid_reconciled`, a receita entra no caixa e o imposto estimado vai para o `TaxReserveVault`.
7. **Conservação dos Orçamentos** — Remanejamentos entre categorias preservam o teto total (`totalAllocatedCents`) e registram proveniência rastreável.
8. **Equalização Bilateral Não-Destrutiva** — O acerto mensal do casal soma exatamente os pesos de renda (`100%`) sem reescrever o passado histórico.
9. **Protocolo X (Escudo Primeiro)** — Se o Escudo Patrimonial estiver abaixo de `3 meses` blindados, recomendações priorizam recomposição de reserva antes de metas de consumo ou risco.
10. **Consistência Multi-Escopo** — Escopos `couple`, `partner_a` e `partner_b` preservam o particionamento íntegro de receitas, despesas e equalização.

---

## 3. Arquitetura Local-First, Firebase Cloud Sync & PWA Offline

- **Local-First Resiliente:** O estado completo da família é persistido no navegador (`junto_os_snapshot_v1`) com **checksum FNV-1a**, validação de esquema e exportação/importação JSON auditada em **Ajustes**.
- **Fila Offline & Sincronização Cloud Opcional:** Quando as variáveis `VITE_FIREBASE_*` são fornecidas, `src/services/firebaseAdapter.ts` ativa autenticação e sincronização com fila offline (`junto_os_offline_queue_v1`), resolução Last-Write-Wins (LWW) e regras restritas de acesso em `firestore.rules`.
- **PWA Instalável (`public/manifest.webmanifest` + `public/sw.js`):** Cache resiliente de casca estática (`junto-shell-v1`), estratégia *Network-First* para navegações HTML e atalho rápido `?action=omni` para abrir o lançamento inteligente direto da tela inicial.

---

## 4. Configuração de Ambiente (`.env.example`)

Copie `.env.example` para `.env.local` caso queira habilitar o **Consultor Contextual Gemini** ou o **Firebase Cloud Sync** (sem configurar nenhuma chave, o aplicativo opera 100% funcional em modo Local-First + fallback determinístico offline):

- **Gemini AI:**
  - `GEMINI_API_KEY` — Chave injetada automaticamente no runtime server-side do AI Studio (ou `VITE_GEMINI_API_KEY` apenas para testes locais controlados).
  - `APP_URL` — URL pública da aplicação em execução.
- **Firebase Web SDK (Opcional):**
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`

---

## 5. Scripts Locais & Deploy

```bash
# 1. Instalar dependências
npm install

# 2. Subir servidor de desenvolvimento (http://localhost:3000)
npm run dev

# 3. Validar tipagem estrita TypeScript (tsc --noEmit)
npm run typecheck

# 4. Gerar build otimizado de produção (dist/)
npm run build

# 5. Publicar regras de segurança do Firestore (quando Firebase estiver ativo)
firebase deploy --only firestore:rules
```

Para auditar o sistema em tempo real dentro do próprio aplicativo, acesse **Casal & Ajustes → Diagnóstico & Testes de Integridade**, onde são executadas ao vivo as **10 Leis Invioláveis** e as **12 Suítes de Regressão**.
