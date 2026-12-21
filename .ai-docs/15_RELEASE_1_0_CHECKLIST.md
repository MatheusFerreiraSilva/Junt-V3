# 15_RELEASE_1_0_CHECKLIST — Checklist Oficial de Lançamento (Juntô v1.0.0)

> **Versão:** `1.0.0` (Selo Oficial)  
> **Data de fechamento:** `2026-12-21`  
> **Grafia Oficial:** **Juntô** (sempre com acento circunflexo).

---

## 1. Pré-checks Automáticos (Obrigatórios)
- [x] `npm run typecheck` (`tsc --noEmit`) — zero erros.
- [x] `npm run build` (`vite build`) — zero erros e chunks otimizados (`index-*.js` sob code-splitting).
- [x] **46/46 Suítes de Auto-Teste** em `src/domain/runAllSelfTests.ts` (`#01` a `#46`).
- [x] **26/26 Leis Invioláveis** em `src/domain/runtimeInvariantAudit.ts` nos 4 seeds (`couple_standard`, `medical_shift`, `college_mode`, `clean_slate`).
- [x] `package.json` em `"version": "1.0.0"` sem dependências extras de gráficos ou UI.
- [x] `FinanceContext.tsx` (`103.297 B`), `FirePortfolioContext.tsx` (`12.358 B`) e `firebaseAdapter.ts` (`14.054 B`) preservados com **`+0 B`**.

## 2. Segurança, Privacidade & PWA
- [x] Scan estático AppSec em `src/`, `firestore.rules`, `public/`, `index.html`, `README.md` e `.env.example`:
  - Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`.
  - Zero chaves hardcoded (`AIza...`, `sk-...`, `ghp_...`).
  - Zero `allow read, write: if true` em `firestore.rules`.
  - Zero `console.log`/`console.warn`/`console.error` em `src/`.
  - Todas as 14 chamadas a `localStorage.` protegidas por `try/catch`.
- [x] `firestore.rules`:
  - Anti-escalada de privilégio em `households/{householdId}` (`ownerUid` imutável e alteração de `members` restrita ao `owner`).
  - Subcoleção isolada `households/{householdId}/firePortfolio/current` validando `schemaVersion == 1`, `householdId`, `updatedByUid == request.auth.uid`, `checksum` de 16 chars, limites de chaves/pilares e bloqueio de chaves proibidas (`__fire_whatif_`, `__whatif_`, `apiKey`, `geminiApiKey`, `token`, `secret`, `password`, `cpf`).
  - Negação padrão explícita `match /{document=**} { allow read, write: if false; }`.
- [x] `public/sw.js` (`junto-v1.0.0`):
  - Bypass explícito para `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `firebaseio.com`, `generativelanguage.googleapis.com`, headers `Authorization` e métodos `!== 'GET'`.
  - Limpeza automática de caches antigos no evento `activate`.
- [x] `.gitignore` cobre `.env*` (com exceção `!.env.example`).
- [x] Diagnóstico técnico anônimo (`buildAnonymousDiagnosticReport` + `assertZeroSensitiveTokens`) garante zero nomes, e-mail, CPF, `householdId`, saldos e chaves.

## 3. Deploy das Regras Firebase (Quando a Nuvem Estiver Ativa)
```bash
# Publicar regras validadas
firebase deploy --only firestore:rules
```
- **Modo padrão:** caso `VITE_FIREBASE_*` não esteja configurado, o **Juntô** opera em **Modo somente local** sem erros no console.
- **Conflitos offline-first:** `fireCloudSyncAdapter.ts` usa `resolveSyncConflict` e exige escolha explícita (**Manter local** vs **Usar nuvem**) em edições concorrentes.

## 4. Matriz Manual de QA (Pré-Publicação)
- **Viewports:**
  - [x] Smartphone (`390×844`) — sem overflow horizontal, dock inferior sem truncar, alvos `>= 44px` de altura.
  - [x] Tablet (`768×1024`) — dock glass expandida, breadcrumb e cards responsivos.
  - [x] Desktop (`1280×800` / `1440×900`) — sidebar `272px`, `aria-current="page"`, `⌘K`.
- **Temas & Acessibilidade:**
  - [x] **Warm Paper (Claro)** e **Obsidian Studio (Escuro)** com contraste WCAG AA.
  - [x] Skip link (`#main-content`), `lang="pt-BR"`, `<title>Juntô — Finanças do Casal e Liberdade Financeira</title>`, `prefers-reduced-motion`.
- **Perfis & Estados:**
  - [x] `Casal Padrão` / `Individual Solo` / `Geral` / `Carreira Médica` (isolamento sem vazamento de termos médicos).
  - [x] `clean_slate` (`R$ 0,00`) e `sample_preview` sem `NaN` nem `-R$ 0,00`.
  - [x] Offline (sem internet e sem chaves Firebase/Gemini) sem tela branca e com **Copiloto Juntô** em fallback local determinístico.
  - [x] Botão **Copiar diagnóstico técnico (sem dados pessoais)** em `SystemDiagnosticsModal.tsx`.

## 5. Backup, Restauração & Rollback
1. **Exportar backup unificado:** **Ajustes & Saúde → Saúde & Dados → Backup unificado (.json)** (inclui Casa + Carteira FIRE com checksum FNV-1a; exclui `__fire_whatif_`, `__whatif_`, `junto_cinema_vault_v1`, `junto_onboarding_draft_v1`).
2. **Restaurar backup:** **Ajustes & Saúde → Casa & Perfil → Importar Backup (.json)** (valida checksum antes de aplicar).
3. **Rollback de código/regras:**
   - Código: reverter para a tag de release anterior e rodar `npm run build`.
   - Regras Firestore: `git checkout <tag> -- firestore.rules && firebase deploy --only firestore:rules` (ou restaurar revisão pelo console do Firebase).

## 6. Nota Educativa (CVM & Tributação ETFs — Dez/2026)
- O **Juntô** não recomenda compra, venda ou troca de ativos.
- Regras de referência: RV (ex.: `WRLD11`/`DIVO11`) via **DARF 6015 (15% sem isenção de R$ 20 mil)**; RF longo prazo (ex.: `IMAB11`/`B5P211`) com **IR retido na fonte (15% > 720 dias)**; **MP 1.303/2025 caducada em out/2025**.
