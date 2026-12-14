# 04_FIREBASE_SECURITY — Local-First, Sync & Regras Cloud Firestore

---

## 1. Estratégia Local-First & Sincronização Híbrida

O **Juntô** opera com arquitetura **Local-First Otimista**:
1. **Latência `< 16ms` na UI:** Toda ação do usuário escreve imediatamente em memória (`FinanceStateContext`) e persiste de forma síncrona/otimista em `localStorage` via `src/services/localStore.ts` (chave versionada `junto_v1_state`).
2. **Modo Demonstração / Offline Pleno:** O usuário consegue explorar todos os perfis (`couple_standard`, `medical_shift`, `college_mode`, `individual_solo`), lançar transações, simular compras e visualizar o Cockpit sem precisar criar conta ou fazer login.
3. **Sincronização Firebase Opcional & Progressiva:** Quando autenticado (Firebase Auth) e com Firebase configurado (`firebase-applet-config.json`):
   - Alterações disparam enfileiramento em `src/services/entitySync.ts` (debounce + retry exponencial quando offline).
   - `src/services/coupleSnapshot.ts` mantém sincronização em tempo real (`onSnapshot`) entre os membros do mesmo `householdId`, além de gerar/validar `inviteCode` de 6 caracteres para pareamento do casal.

---

## 2. Hierarquia de Coleções no Cloud Firestore

```text
users/{userId}
  ├── name: string
  ├── email: string
  ├── activeHouseholdId: string
  ├── preferences: { theme: 'obsidian' | 'warm-paper', experienceTier: 'essential' | 'advanced' }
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
  └── Subcoleções Isoladas por Household:
      ├── accounts/{accId}             // BankAccount
      ├── creditCards/{cardId}         // CreditCard
      ├── transactions/{txId}          // Transaction
      ├── installments/{instId}        // InstallmentPurchase (OCORRÊNCIA ÚNICA!)
      ├── fixedBills/{billId}          // FixedBill
      ├── budgets/{monthKey}           // { monthKey, categories: CategoryBudget[], reinforcements: BudgetReinforcement[] }
      ├── medicalShifts/{shiftId}      // MedicalShift
      ├── careerCosts/{costId}         // CareerCost
      ├── pots/{potId}                 // Pot
      ├── potMovements/{movId}         // PotMovement
      └── coupleAgreements/{agrId}     // CoupleAgreement
```

---

## 3. Especificação das Regras de Segurança (`firestore.rules`)

Toda regra no arquivo `firestore.rules` (a ser gerado na Etapa 09 após aprovisionamento Firebase) deve obedecer estritamente aos seguintes invariantes de segurança:

1. **Isolamento Estrito por Membro do Household:**
   - Nenhum usuário não autenticado pode ler ou gravar qualquer documento.
   - Um usuário `request.auth.uid` só pode ler/escrever em `households/{householdId}` e suas subcoleções se `request.auth.uid in get(/databases/$(database)/documents/households/$(householdId)).data.members`.
   - Em `users/{userId}`, leitura e escrita são permitidas apenas quando `request.auth.uid == userId`.

2. **Validação Estrita de Schema em Centavos Inteiros (`is int`):**
   - Campos monetários (`amountCents`, `totalAmountCents`, `currentBalanceCents`, `grossAmountCents`, `glosaCents`, `taxReservedCents`, `limitCents`, `baseLimitCents`) devem validar:
     - `val is int`
     - `val >= 0` (exceto `currentBalanceCents` / `initialMonthBalanceCents` em conta bancária, que podem ser negativos caso haja cheque especial, mas ainda obrigatoriamente `is int`).

3. **Validação Temporal ISO (`YYYY-MM-DD` e `YYYY-MM`):**
   - Datas como `date`, `purchaseDate`, `shiftDate` devem casar com regex `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
   - Competências como `competenceMonth`, `monthKey`, `firstCompetenceMonth` devem casar com regex `^[0-9]{4}-[0-9]{2}$`.

4. **Invariante de Soma Zero em Transferências Internas:**
   - Documentos em `transactions/{txId}` com `kind == 'account_transfer'` devem exigir `targetAccountId is string && targetAccountId != accountId && amountCents > 0`.
   - Documentos em `transactions/{txId}` com `kind in ['pot_deposit', 'pot_withdraw', 'partner_settlement']` não podem alterar receitas ou despesas globais e exigem validação de valores inteiros positivos.

5. **Proteção de Parcelamentos:**
   - Documentos em `installments/{instId}` exigem `totalInstallments is int && totalInstallments >= 2 && totalInstallments <= 60` e `totalAmountCents is int && totalAmountCents > 0`.

### Modelo Base Planejado para `firestore.rules`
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
          && request.resource.data.currentBalanceCents is int
          && request.resource.data.initialMonthBalanceCents is int;
      }

      match /creditCards/{cardId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.limitCents is int
          && request.resource.data.limitCents >= 0
          && request.resource.data.closingDay is int
          && request.resource.data.closingDay >= 1
          && request.resource.data.closingDay <= 28;
      }

      match /transactions/{txId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents >= 0
          && isIsoDate(request.resource.data.date)
          && isMonthKey(request.resource.data.competenceMonth)
          && (
            request.resource.data.kind != 'account_transfer'
            || (request.resource.data.targetAccountId is string
                && request.resource.data.targetAccountId != request.resource.data.accountId)
          );
      }

      match /installments/{instId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.totalAmountCents is int
          && request.resource.data.totalAmountCents > 0
          && request.resource.data.totalInstallments is int
          && request.resource.data.totalInstallments >= 2
          && isIsoDate(request.resource.data.purchaseDate);
      }

      match /fixedBills/{billId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents >= 0
          && isMonthKey(request.resource.data.competenceMonth);
      }

      match /budgets/{monthKey} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId) && isMonthKey(monthKey);
      }

      match /medicalShifts/{shiftId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.grossAmountCents is int
          && request.resource.data.grossAmountCents >= 0
          && request.resource.data.taxReservedCents is int
          && request.resource.data.taxReservedCents >= 0
          && isIsoDate(request.resource.data.shiftDate);
      }

      match /careerCosts/{costId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents >= 0;
      }

      match /pots/{potId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.currentBalanceCents is int
          && request.resource.data.currentBalanceCents >= 0
          && request.resource.data.targetCents is int
          && request.resource.data.targetCents >= 0;
      }

      match /potMovements/{movId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId)
          && request.resource.data.amountCents is int
          && request.resource.data.amountCents >= 0
          && isIsoDate(request.resource.data.date);
      }

      match /coupleAgreements/{agrId} {
        allow read: if isHouseholdMember(householdId);
        allow write: if isHouseholdMember(householdId);
      }
    }
  }
}
```
