# 11_DOPAMINE_PROTOCOL_SPEC — Protocolo Dopamina Cinematográfico (Núcleo Puro)

> **Versão:** 1.0 (Etapa V2-20 — Núcleo Puro concluído em `2026-12-19`)  
> **Arquivos Reais:** `src/types/dopamine.ts`, `src/domain/dopamineDirector.ts`, `src/components/shared/DopamineSimulationWorkbench.tsx`, `src/domain/dopamineDirector.selftest.ts` (Suíte #27).  
> **Separação de Escopo:** Este núcleo **não** inclui ainda Living Mesh Canvas, Web Audio (`softFoleyAudio.ts`), odômetro `AnimatedNumberRoll` ou mascote 6 humores (reservados para **V2-21**), nem cutscenes full-screen Tier 3 / Sala de Cinema (reservadas para **V2-32**).

---

## 1. As 5 Leis Éticas do Diretor de Dopamina

1. **Verdade do Caixa:** Plantão registrado (`SHIFT_REGISTERED`) ou ainda pendente (`isPendingShift: true`) jamais dispara Tier `>= 2`. Só `SHIFT_RECEIVED` efetivamente pago celebra como entrada real.
2. **Trava de Orçamento Apertado (`safeToSpendCents <= 0`):** Zero confete, zero festa, zero culpa. Rebaixa para Tier `0/1` com `ambientMood: 'care_soft'`, `mascotMood: 'coral_care'` e `blockedReason: 'tight_budget'`. Economias de pausa de 48h continuam sendo somadas.
3. **Cooldown 24h & Zero Perda:** Apenas **1 evento de alto tier (`>= 2`)** a cada 24h é exibido imediatamente. Os demais ficam guardados em `pendingAchievements` (**Bandeja de Conquistas**, canal `'tray'`).
4. **Anti-Rajada & Imutabilidade Pura:** Janela global de `600ms` e deduplicação por `(eventType, entityId)` em `12h`. `evaluateDopamineEvent` nunca muta o perfil recebido e exige `nowISO`/`referenceDate` explícitos (zero `Date.now()` implícito).
5. **Silêncio por Padrão & Grace Window Compassiva:** `soundEnabled` nasce `false`. Pular 1 semana ISO (`diff === 2`) consome a graça sem zerar `consecutiveWeeks`; pular mais semanas reinicia apenas `consecutiveWeeks` e **nunca** apaga `bestWeeks` ou `seenMilestones`.

---

## 2. Tiers de Recompensa (`0` a `3`)

| Tier | Canal | Uso | Status |
| :---: | :--- | :--- | :--- |
| **0** | `'silent'` / `'tray'` | Micro-registros silenciosos, travas éticas, cooldown 24h ou modo `minimal` | Ativo (V2-20) |
| **1** | `'micro'` | Confirmação sutil (`<= 300ms`): gasto salvo, conta paga, pausa 48h iniciada, plantão registrado | Núcleo ativo (visual V2-21) |
| **2** | `'card'` | Card editorial de conquista: repasse recebido, compra pausada descartada, banco batendo | Núcleo ativo (visual V2-21) |
| **3** | `'cinema_reserved'` | Cutscene full-screen opcional (mês fechado, marco do Escudo, meta de pote, marcos FIRE) | Contrato reservado (cutscene V2-32) |

---

## 3. Os 4 Pilares & Grace Window ISO-8601

| Pilar (`DopaminePillar`) | Eventos Associados |
| :--- | :--- |
| `weekly_care` | `QUICK_LOG_ADDED`, `BILL_PAID`, `SHIFT_REGISTERED`, `SHIFT_RECEIVED`, `BANK_RECONCILED` |
| `closing_ritual` | `MONTHLY_CLOSING_COMPLETED` |
| `calm_spending` | `QUARANTINE_STARTED`, `QUARANTINE_DISCARDED`, `QUARANTINE_APPROVED` |
| `reserve_growth` | `SHIELD_MONTHS_UNLOCKED`, `POT_GOAL_REACHED`, `FIRE_MILESTONE_REACHED` |

- `getIsoWeekKey` e `diffIsoWeeks` operam estritamente em **UTC ISO-8601**, lidando corretamente com anos de 53 semanas (ex.: `2026-W52 → 2026-W53 → 2027-W01`).

---

## 4. Persistência Segura (`firestore.rules` Intacto)

- **`dopamineProfile?: DopamineProfile`** vive dentro de `DomainSnapshotInput` (`junto_os_snapshot_v1` e `snapshotPayload` em `households/{householdId}`).
- **Nenhuma nova coleção top-level no Firestore** foi criada; `firestore.rules` permanece 100% íntegro e protetor.
- `migrateSnapshotToV2` hidrata snapshots legados sem `dopamineProfile` usando `normalizeDopamineProfile`, preservando compatibilidade com backups anteriores e `stripUndefinedDeep`.

---

## 5. Storyboards Reservados para V2-32 (Cutscenes Tier 3 & Sala de Cinema)

Os seguintes eventos já retornam `tier: 3, channel: 'cinema_reserved'` (rebaixados para `tier: 2` no estilo `calm` e `tier: 0` no `minimal`):
1. `MONTHLY_CLOSING_COMPLETED` — Encerramento do Ritual do Café.
2. `SHIELD_MONTHS_UNLOCKED` — Patamares do Escudo (3m, 6m, 12m).
3. `POT_GOAL_REACHED` — Conclusão de meta em Sonhos ou Liberdade.
4. `FIRE_MILESTONE_REACHED` — **4 marcos FIRE reservados (implementação matemática em V2-25..V2-31):** *Coast FIRE*, *Barista FIRE*, *Lean FIRE*, *Full FIRE*.

---

## 6. Bancada de Simulação Isolada

`SystemDiagnosticsModal.tsx` expõe a aba **`Dopamina`** (`Diretor (Dev)`), totalmente isolada em memória, permitindo disparar qualquer evento, alternar `Livre Hoje <= 0`, `profileMode`, `intensity`, `soundEnabled`, avançar `+25h no relógio` e observar `tier`, `channel`, `ambientMood`, `mascotMood`, `soundKey`, `hapticPattern`, `blockedReason`, `savedFromImpulseTotalCents` e `pendingAchievements`.
