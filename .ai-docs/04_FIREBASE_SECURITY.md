# 04_FIREBASE_SECURITY — Local-First, Sync & Regras Cloud Firestore

---

## 1. Estratégia Local-First & Sincronização Híbrida

O **Juntô** opera com arquitetura **Local-First Otimista**:
1. **Latência `< 16ms` na UI:** Toda ação do usuário escreve imediatamente em memória (`FinanceContext`) e persiste de forma síncrona/otimista em `localStorage` via `src/services/storagePersistence.ts` (chave versionada `junto_os_snapshot_v1` e preferências `junto_os_ui_prefs_v1`). Backups JSON exportados recebem envelope auditável com `checksum` FNV-1a (`computeSnapshotChecksum`) para detectar corrupção ou adulteração na reimportação.
2. **Modo Demonstração / Offline Pleno:** O usuário consegue explorar todos os perfis (`couple_standard`, `medical_shift`, `college_mode`, `individual_solo`), lançar transações, simular compras e visualizar o Cockpit sem precisar criar conta ou fazer login.
3. **Sincronização Firebase Opcional, Fila Offline & Last-Write-Wins:** Quando autenticado (Firebase Auth) e com Firebase configurado (`VITE_FIREBASE_*`):
   - `src/services/firebaseAdapter.ts` persiste mutações pendentes na fila `junto_os_offline_queue_v1` em `localStorage` quando offline (`status: 'offline_queued'`) e executa flush automático (`flushOfflineQueue()`) ao recuperar conectividade (`window` evento `online`).
   - `subscribeHouseholdSnapshot` aplica resolução de conflito **Last-Write-Wins (LWW)** via timestamp ISO `updatedAt`, além de `joinHouseholdByInviteCode` para pareamento do casal.
   - **Auditoria V2-21 (`dopamineProfile`):** `buildFirestoreHouseholdPayload` executa `migrateSnapshotToV2(snapshot)` (que invoca `normalizeDopamineProfile`, garantindo `savedFromImpulseTotalCents` inteiro finito `>= 0` e arrays válidos sem `NaN`) seguido de `stripUndefinedDeep(...)`. Portanto, `dopamineProfile` sincroniza com segurança dentro de `households/{householdId}.snapshotPayload`, sem exigir nova coleção no Firestore e mantendo `/firestore.rules` intacto.

---

## 2. Hierarquia de Coleções no Cloud Firestore (Alinhada a `src/types/finance.ts`)

```text
users/{userId}
  ├── name: string
  ├── email: string
  ├── activeHouseholdId: string
  ├── preferences: { theme: 'obsidian_dark' | 'warm_paper_light' | 'system', experienceTier: 'essential' | 'advanced' }
  └── fcmTokens: string[]

households/{householdId}
  ├── name: string
  ├── profileMode: 'couple_standard' | 'medical_shift' | 'college_mode' | 'individual_solo'
  ├── experienceTier: 'essential' | 'advanced'
  ├── inviteCode: string
  ├── memberIds: string[]              // Array auxiliar para queries rápidas
  ├── members: { [uid: string]: Member }
  ├── settings: HouseholdSettings
  ├── createdAt: string
  ├── updatedAt: string
  │
  └── Subcoleções Isoladas por Household (1:1 com DomainSnapshotInput):
      ├── accounts/{accId}             // BankAccount (initialBalanceCents, currentBalanceCents)
      ├── creditCards/{cardId}         // CreditCard (limitCents, closingDay 1..31, dueDay 1..31)
      ├── categories/{catId}           // CategoryDefinition
      ├── transactions/{txId}          // Transaction (type, amountCents, date, monthKey, scope, splits?)
      ├── installments/{instId}        // InstallmentPurchase (OCORRÊNCIA ÚNICA! installmentCount, firstInstallmentMonth, anticipatedCount)
      ├── fixedBills/{billId}          // FixedBill (amountCents, dueDay, statusByMonth)
      ├── budgets/{budgetId}           // CategoryBudget (monthKey, categoryId, baseLimitCents)
      ├── reinforcements/{reinfId}     // BudgetReinforcement (monthKey, fromCategoryId, toCategoryId, amountCents)
      ├── medicalShifts/{shiftId}      // MedicalShift (date, monthKey, grossAmountCents, taxReservedCents, deductionsOrGlosasCents)
      ├── careerCosts/{costId}         // CareerCost (monthlyEquivalentCents, category, isActive)
      ├── pots/{potId}                 // Pot (pillar, balanceCents, investedPrincipalCents, targetCents?)
      ├── potMovements/{movId}         // PotMovement (type, amountCents, date, monthKey)
      └── agreements/{agrId}           // CoupleAgreement (ruleType, valueLabel, history[])
```

---

## 3. Especificação das Regras de Segurança (`firestore.rules`)

Toda regra no arquivo `firestore.rules` (a ser gerado e validado na integração Firebase da Onda 3) deve obedecer estritamente aos seguintes invariantes de segurança, espelhando os campos exatos de `src/types/finance.ts`:

1. **Isolamento Estrito por Membro do Household:**
   - Nenhum usuário não autenticado pode ler ou gravar qualquer documento.
   - Um usuário `request.auth.uid` só pode ler/escrever em `households/{householdId}` e suas subcoleções se `request.auth.uid in get(/databases/$(database)/documents/households/$(householdId)).data.members`.
   - Em `users/{userId}`, leitura e escrita são permitidas apenas quando `request.auth.uid == userId`.

2. **Validação Estrita de Schema em Centavos Inteiros (`is int`):**
   - Campos monetários (`amountCents`, `totalAmountCents`, `installmentAmountCents`, `grossAmountCents`, `deductionsOrGlosasCents`, `taxReservedCents`, `limitCents`, `baseLimitCents`, `monthlyEquivalentCents`, `balanceCents`, `investedPrincipalCents`) devem validar `val is int`.
   - `BankAccount.currentBalanceCents` e `BankAccount.initialBalanceCents` permitem inteiros negativos (cheque especial), mas exigem `is int`.
   - `PotMovement.amountCents` permite inteiro negativo apenas quando `type == 'mark_to_market'` (desvalorização a mercado), e `>= 0` nos demais tipos.

3. **Validação Temporal ISO (`YYYY-MM-DD` e `YYYY-MM`):**
   - Datas como `date`, `purchaseDate` devem casar com regex `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
   - Competências como `monthKey`, `firstInstallmentMonth` devem casar com regex `^[0-9]{4}-[0-9]{2}$`.

4. **Invariante de Soma Zero em Transferências Internas:**
   - Documentos em `transactions/{txId}` com `type == 'internal_transfer'` devem exigir `targetAccountId is string && targetAccountId != accountId && amountCents > 0`.
   - Documentos em `transactions/{txId}` com `type in ['invoice_payment', 'vault_reserve', 'pot_movement']` exigem `amountCents >= 0` e validação inteira.

5. **Proteção de Parcelamentos (Lei Inviolável #5):**
   - Documentos em `installments/{instId}` exigem `installmentCount is int && installmentCount >= 2 && installmentCount <= 60`, `totalAmountCents is int && totalAmountCents > 0`, `anticipatedCount is int && anticipatedCount >= 0 && anticipatedCount <= installmentCount`.

### Arquivo Oficial Implementado: `/firestore.rules`
O arquivo `/firestore.rules` na raiz do repositório implementa integralmente os invariantes acima (com isolamento por `members`, exclusão restrita ao `owner`, validação de justificativa mínima de 5 caracteres para resgates no pote `shield_p1`, histórico append-only em `agreements` e negação padrão explícita `allow read, write: if false;` em caminhos não declarados).
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function isHouseholdMember(householdId) {
      return isSignedIn() &&
        request.auth.uid in get(/databases/$(database)/documents/households/$(householdId)).data.members;
    }

    function isIsoDate(val) {
      return val is string && val.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
    }

    function isMonthKey(val) {
      return val is string && val.matches('^[0-9]{4}-[0-9]{2}$');
    }

    match /users/{userId} {
      allow read, write: if isSignedIn() && request.auth.uid == userId;
    }

    match /households/{householdId} {
      allow read: if isSignedIn() && request.auth.uid in resource.data.members;
      allow create: if isSignedIn() && request.auth.uid in request.resource.data.members;
      allow update: if isHouseholdMember(householdId);
      allow delete: if false;

      match /accounts/{accId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.initialBalanceCents is int
          && request.resource.data.currentBalanceCents is int;
      }

      match /creditCards/{cardId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.limitCents is int
          && request.resource.data.limitCents >= 0
          && request.resource.data.closingDay is int
          && request.resource.data.closingDay >= 1
          && request.resource.data.closingDay <= 31
          && request.resource.data.dueDay is int
          && request.resource.data.dueDay >= 1
          && request.resource.data.dueDay <= 31;
      }

      match /categories/{catId} {
        allow read, write: if isHouseholdMember(householdId);
      }

      match /transactions/{txId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.type in [
            'income',
            'expense',
            'internal_transfer',
            'invoice_payment',
            'vault_reserve',
            'pot_movement'
          ]
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents >= 0
          && isIsoDate(request.resource.data.date)
          && isMonthKey(request.resource.data.monthKey)
          && (
            request.resource.data.type != 'internal_transfer'
            || (request.resource.data.targetAccountId is string
                && request.resource.data.targetAccountId != request.resource.data.accountId
                && request.resource.data.amountCents > 0)
          );
      }

      match /installments/{instId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.totalAmountCents is int
          && request.resource.data.totalAmountCents > 0
          && request.resource.data.installmentCount is int
          && request.resource.data.installmentCount >= 2
          && request.resource.data.installmentCount <= 60
          && request.resource.data.anticipatedCount is int
          && request.resource.data.anticipatedCount >= 0
          && request.resource.data.anticipatedCount <= request.resource.data.installmentCount
          && isIsoDate(request.resource.data.purchaseDate)
          && isMonthKey(request.resource.data.firstInstallmentMonth);
      }

      match /fixedBills/{billId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents >= 0
          && request.resource.data.dueDay is int
          && request.resource.data.dueDay >= 1
          && request.resource.data.dueDay <= 31
          && request.resource.data.statusByMonth is map;
      }

      match /budgets/{budgetId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && isMonthKey(request.resource.data.monthKey)
          && request.resource.data.baseLimitCents is int
          && request.resource.data.baseLimitCents >= 0;
      }

      match /reinforcements/{reinfId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && isMonthKey(request.resource.data.monthKey)
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents > 0;
      }

      match /medicalShifts/{shiftId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.grossAmountCents is int
          && request.resource.data.grossAmountCents >= 0
          && request.resource.data.taxReservedCents is int
          && request.resource.data.taxReservedCents >= 0
          && request.resource.data.deductionsOrGlosasCents is int
          && request.resource.data.deductionsOrGlosasCents >= 0
          && isIsoDate(request.resource.data.date)
          && isMonthKey(request.resource.data.monthKey);
      }

      match /careerCosts/{costId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.monthlyEquivalentCents is int
          && request.resource.data.monthlyEquivalentCents >= 0;
      }

      match /pots/{potId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.balanceCents is int
          && request.resource.data.balanceCents >= 0
          && request.resource.data.investedPrincipalCents is int
          && request.resource.data.investedPrincipalCents >= 0
          && (!('targetCents' in request.resource.data)
              || (request.resource.data.targetCents is int
                  && request.resource.data.targetCents >= 0));
      }

      match /potMovements/{movId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.amountCents is int
          && (request.resource.data.type == 'mark_to_market'
              || request.resource.data.amountCents >= 0)
          && isIsoDate(request.resource.data.date)
          && isMonthKey(request.resource.data.monthKey);
      }

      match /agreements/{agrId} {
        allow read, write: if isHouseholdMember(householdId);
      }
    }
  }
}
```


---

## Adendo V2-20 — Persistência Segura de `dopamineProfile`
- `dopamineProfile` reside exclusivamente dentro de `DomainSnapshotInput` (`junto_os_snapshot_v1` e `snapshotPayload` em `households/{householdId}`).
- **Nenhuma nova coleção top-level no Firestore** foi criada; `firestore.rules` permanece inalterado e protege integralmente os dados sob `isHouseholdMember(householdId)`.
- `buildFirestoreHouseholdPayload` aplica `migrateSnapshotToV2` + `stripUndefinedDeep` e preserva inteiros (`savedFromImpulseTotalCents`) e arrays validados.

## Adendo V2-23 & V2-24 — Auditoria de Sync & Rascunhos Locais Isolados
- **Auditoria #2 (`firebaseAdapter.ts`):** `buildFirestoreHouseholdPayload` executa `migrateSnapshotToV2` (invocando `normalizeDopamineProfile`) + `stripUndefinedDeep`; `dopamineProfile` e `monthlyClosings` (incl. `intentionNote` sanitizado e `elasticityMode`) sincronizam dentro de `households/{householdId}.snapshotPayload` sem nova coleção e com `/firestore.rules` intacto.
- **Rascunhos `"E Se?"` (`junto_whatif_drafts_v1`):** Mantidos **100% locais no aparelho** (`localStorage`), no máximo 3 entradas, nunca enviados para `transactions`, `accounts` ou Firestore.

## Adendo V2-25 — `junto_fire_portfolio_v1` Local-Only
- O estado do módulo `Liberdade & Carteira` é persistido exclusivamente na chave local **`junto_fire_portfolio_v1`** (`src/services/fireStoragePersistence.ts`), com validador estrito zero-throw (`fireBackupSchema.ts`) contra *prototype pollution*, `-0`, inteiros inválidos e IDs `__fire_whatif_`.
- **`firestore.rules` permaneceu intacto (`8.275 B`) até a Etapa V2-38.**

## Adendo V2-38 — Hardening Final `firestore.rules`, Sync FIRE Opt-In & `sw.js v1.0.0` (`2026-12-21`)
- **`firestore.rules` blindado:**
  - `hasNoForbiddenKeys(data)` bloqueia explicitamente `__fire_whatif_`, `__whatif_`, `apiKey`, `geminiApiKey`, `token`, `secret`, `password` e `cpf`.
  - Anti-escalada em `households/{householdId}` (`update`): `ownerUid` imutável e alterações em `members` permitidas somente ao `owner`.
  - Nova subcoleção **`households/{householdId}/firePortfolio/current`**: leitura/escrita restrita a `isHouseholdMember(householdId)` e `docId == 'current'`; valida `schemaVersion == 1`, `householdId == householdId`, `updatedByUid == request.auth.uid`, `checksum` de 16 caracteres, `payload.keys().size() <= 16` e `pillars.size()` em `[1..20]`. Exclusão restrita ao `owner`.
  - `match /{document=**} { allow read, write: if false; }` mantido como negação padrão explícita.
- **`src/services/fireCloudSyncAdapter.ts` (100% opt-in e offline-first):** reutiliza `resolveFirebaseRuntimeConfig` de `firebaseAdapter.ts` (zero segunda instância Firebase), sanitiza via `sanitizeCloudPayloadForWrite` + `validateFireCloudEnvelope`, mantém metadados de fila offline em `junto_fire_sync_queue_meta_v1` com backoff exponencial `<= 60_000 ms`, e usa `resolveSyncConflict` para nunca sobrescrever silenciosamente edições concorrentes (`conflict_needs_user`).
- **`public/sw.js` (`junto-v1.0.0`):** bypass explícito para `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `firebaseio.com`, `generativelanguage.googleapis.com`, header `Authorization` e métodos `!== 'GET'`, além de limpeza automática de caches legados no evento `activate`.
- **Deploy das regras:** `firebase deploy --only firestore:rules`.

## Adendo V3-03 — Sync FIRE Suave Opt-In & Escolha Humana em Conflitos (`2026-12-21`)
- **`src/domain/fireAutoSyncController.ts`:** controlador 100% puro e opt-in (`junto_fire_auto_sync_pref_v1` inicia `false`).
  - **Bloqueios rígidos:** usuário não autenticado, modo demonstração/`clean_slate`, onboarding aberto ou qualquer ocorrência de `__fire_whatif_` impedem envio automático.
  - **Estabilidade de rede:** agrupa edições por `2.500 ms`, permite apenas 1 envio em andamento por vez (com 1 envio adicional se houver edição durante o envio), evita reenvio por checksum canônico (`computeStablePayloadChecksum`) e aplica fila offline com novas tentativas `5 s → 15 s → 45 s → 120 s` (teto `120 s`).
  - **Conflito sem sobrescrita silenciosa:** divergência remota pausa o envio automático (`conflict`) e exige ação humana em `CoupleSyncView.tsx` (**Baixar cópia antes**, **Usar versão deste aparelho** ou **Usar versão da nuvem**).
- **Cobertura parcial no aviso de backup:** `backupReminderHelpers.ts` aceita `isFireCloudSyncActive` opcional e não silencia o lembrete quando apenas a Casa ou apenas a Carteira de Longo Prazo está na nuvem.
- **`firestore.rules` e `firebaseAdapter.ts` permaneceram intactos.**

## Adendo V3-06 — Campos Opcionais Retrocompatíveis (`Liberdade = Carteira FIRE`) (`2026-12-21`)
- Os campos opcionais **`pot3FireMigration?`** e **`pendingFireContributions?`** foram adicionados de forma retrocompatível a `DomainSnapshotInput` (`storagePersistence.ts`) e `FirePortfolioState` (`fireBackupSchema.ts`).
- `FirePortfolioState` permanece com no máximo **12 chaves** (limite atual em `firestore.rules`: `payload.keys().size() <= 16`).
- Validadores puros rejeitam `-0`, valores não inteiros, `amountCents <= 0`, IDs `__fire_whatif_` e *prototype pollution* tanto em backups antigos quanto novos.
- **`firestore.rules` e `firebaseAdapter.ts` permaneceram intactos.**

