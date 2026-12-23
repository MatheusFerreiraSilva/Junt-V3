# Juntô v1.0.1 — Finanças do Casal e Liberdade Financeira

> **Aplicativo financeiro local-first** para casais e uso solo, focado em **Liquidez Real Verificável**, **3 Potes**, **Liberdade Financeira (FIRE)**, **Carteira de 4 ETFs**, **Ritual do Café** e **Copiloto educativo com guardrails CVM**.

---

## 1. O que é o Juntô

O **Juntô** substitui a ilusão do "saldo total na conta" pela **Liquidez Real** (`Livre Hoje`): compromissos fixos pendentes, cofre tributário e reservas carimbadas são separados antes de mostrar quanto pode ser gasto com tranquilidade.

**Modos operacionais suportados:**
- **Casal Padrão (`couple_standard`)** — Rateio `50/50` ou proporcional à renda, acerto bilateral não-destrutivo, combinados e resumo para WhatsApp.
- **Carreira Médica (`medical_shift`)** — Plantões (`Agendado` → `Realizado` → `Pago e Conciliado`), cofre automático de impostos e break-even da carreira.
- **Modo Faculdade (`college_mode`)** — Ritmo semanal de gastos, divisão de república e prevenção de micro-parcelamentos.
- **Individual Solo (`individual_solo`)** — Oculta fluxos de parceiro B mantendo todas as telas de fluxo, crédito, 3 Potes e FIRE.

---

## 2. Stack Exata (verificada em `package.json`)

- **UI & Estado:** `react` `^19.0.1`, `react-dom` `^19.0.1`, `lucide-react` `^0.546.0`, `motion` `^12.23.24`
- **Build & Estilo:** `vite` `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`, `tailwindcss` `^4.3.3`, `@tailwindcss/vite` `^4.3.3`, `typescript` `^7.0.2`
- **Servidor / Utilitários:** `express` `^4.21.2`, `dotenv` `^17.2.3`, `tsx` `^4.21.0`, `@google/genai` `^2.4.0`
- **Gráficos:** **Zero libs externas** — 100% primitivas SVG puras e acessíveis em `src/components/charts/`
- **Nuvem (opcional):** Firebase Auth/Firestore carregado sob demanda em `src/services/firebaseAdapter.ts` e `src/services/fireCloudSyncAdapter.ts` (o app funciona 100% em modo **Somente local** sem instalar `firebase` nem configurar chaves)

---

## 3. Como rodar localmente

```bash
# 1. Instalar dependências
npm install

# 2. (Opcional) Copiar variáveis de ambiente para modo nuvem/IA
cp .env.example .env.local

# 3. Subir servidor de desenvolvimento (http://localhost:3000)
npm run dev

# 4. Validar tipagem estrita TypeScript
npm run typecheck

# 5. Gerar build de produção (dist/)
npm run build
```

Sem preencher `.env.local`, o **Juntô** opera integralmente offline-first em **Modo somente local**, com o **Copiloto Juntô** em fallback determinístico local.

---

## 4. Integridade, 54 Suítes, 26 Leis Invioláveis & CI

- Toda a matemática financeira usa **centavos inteiros** e **basis points (`bps`)**, sem float em reais.
- As **54 Suítes de Auto-Teste** e as **26 Leis Invioláveis** podem ser executadas ao vivo dentro do app em: **Ajustes & Saúde → Saúde & Dados → Rodar checagem (54/54 · 26/26)** (`SystemDiagnosticsModal.tsx`).
- No mesmo painel você encontra o checklist **Selo Juntô**, o lembrete local de backup após 7 dias sem cópia (com atenção especial no iPhone/Safari) e o botão **Copiar diagnóstico técnico (sem dados pessoais)**, protegido por validação anti-PII e anti-segredos.
- O `package.json` não possui `vitest`/`jest` — as suítes são puras e registradas em `src/domain/runAllSelfTests.ts` (executáveis no navegador ou via `tsx`), além de rodarem automaticamente em **`.github/workflows/ci.yml`** (`typecheck`, `build`, 54 suítes e 26 leis).

---

## 5. Segurança, Firestore Rules & Deploy

### Regras do Cloud Firestore
O arquivo `firestore.rules` protege:
- Isolamento estrito por membro de `households/{householdId}`.
- Proteção contra escalada de privilégio (`ownerUid` imutável e alteração de `members` restrita ao `owner`).
- Subcoleção dedicada `households/{householdId}/firePortfolio/current` com validação de schema, `checksum` de 16 caracteres, `updatedByUid == request.auth.uid`, limite de chaves/pilares e bloqueio explícito de chaves proibidas (`__fire_whatif_`, `__whatif_`, `apiKey`, `geminiApiKey`, `token`, `secret`, `password`, `cpf`).
- Negação padrão explícita (`match /{document=**} { allow read, write: if false; }`).

**Deploy das regras:**
```bash
firebase deploy --only firestore:rules
```

**Rollback rápido:**
1. Restaure a revisão anterior das regras no console do Firebase ou via `git checkout <tag> -- firestore.rules` e rode novamente `firebase deploy --only firestore:rules`.
2. Para dados locais do usuário, o backup unificado exportado em **Ajustes → Saúde & Dados → Backup unificado (.json)** possui checksum FNV-1a e exclui rascunhos de simulação (`__fire_whatif_`, `__whatif_`).

### Service Worker (`public/sw.js` — `junto-v1.0.0`)
- Cache `cache-first` para chunks com hash `/assets/*.js` e `/assets/*.css` e `network-first` para navegação HTML.
- Limpeza automática de caches de versões antigas no evento `activate`.
- **Bypass explícito** (nunca cacheia): `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `firebaseio.com`, `generativelanguage.googleapis.com`, requisições com header `Authorization` e métodos diferentes de `GET`.

---

## 6. Privacidade & Aviso Educativo (CVM / Tributação ETFs)

- **Privacidade local-first:** seus lançamentos ficam primeiro no aparelho (`localStorage` com `try/catch`). Nenhuma chave de API deve ser commitada (`.gitignore` ignora `.env*` exceto `.env.example`).
- **Aviso educativo (CVM):** o **Juntô** e o **Copiloto Juntô** organizam números para estudo e planejamento pessoal — **não** fazem recomendação de compra, venda ou troca de ativos.
- **Regras fiscais de referência (ETFs BR — conferidas em dez/2026):** ETFs de renda variável seguem apuração via **DARF 6015 (15% sobre ganho, sem isenção de R$ 20 mil)**; ETFs de renda fixa de longo prazo têm **IR retido na fonte (15% acima de 720 dias)**. Referência legislativa: **MP 1.303/2025 caducada em out/2025**. Sempre confirme obrigações fiscais com contador ou fonte oficial atualizada.
