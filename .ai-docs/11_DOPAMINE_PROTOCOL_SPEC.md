# 11_DOPAMINE_PROTOCOL_SPEC — Protocolo Dopamina Cinematográfico (Núcleo Puro)

> **Versão:** 1.1 (Etapas V2-20 & V2-21 concluídas em `2026-12-19`)  
> **Arquivos Reais:** `src/types/dopamine.ts`, `src/domain/dopamineDirector.ts`, `src/domain/dopamineMotionHelpers.ts`, `src/services/softFoleyAudio.ts`, `src/components/dopamine/` (`LivingMeshCanvas.tsx`, `AnimatedNumberRoll.tsx`, `DopamineStageProvider.tsx`), `src/components/shared/JuntoMascot.tsx` (6 humores Dopamina + 5 legados), `src/components/shared/DopamineSimulationWorkbench.tsx`, Suítes #27 (`dopamineDirector.selftest.ts`) e #28 (`dopamineAudioAndVisualContracts.selftest.ts`).  
> **Separação de Escopo:** Os Tiers **0, 1 e 2** (Living Mesh, film grain, odômetro inteiro, Web Audio Soft Foley, `SealToast` em `bottom-24 lg:bottom-6`, 6 humores do mascote e controles em Ajustes) estão **ativos**. Cutscenes full-screen Tier 3 e a Sala de Cinema permanecem reservadas para **V2-32** (exibindo hoje o selo editorial `"Marco salvo · Cinema na V2-32"`).

---

## 1. As 5 Leis Éticas do Diretor de Dopamina

1. **Verdade do Caixa:** Plantão registrado (`SHIFT_REGISTERED`) ou ainda pendente (`isPendingShift: true`) jamais dispara Tier `>= 2`. Só `SHIFT_RECEIVED` efetivamente pago celebra como entrada real líquida.
2. **Trava de Orçamento Apertado (`safeToSpendCents <= 0`):** Zero confete, zero festa, zero culpa. Rebaixa para Tier `0/1` com `ambientMood: 'care_soft'`, `mascotMood: 'coral_care'` e `blockedReason: 'tight_budget'`. Economias de pausa de 48h continuam sendo somadas.
3. **Cooldown 24h & Zero Perda:** Apenas **1 evento de alto tier (`>= 2`)** a cada 24h é exibido imediatamente. Os demais ficam guardados em `pendingAchievements` (**Bandeja de Conquistas**, canal `'tray'`).
4. **Anti-Rajada & Imutabilidade Pura:** Janela global de `600ms`, deduplicação por `(eventType, entityId)` em `12h`, throttle de `80ms` no tick sonoro e fila visual `coalesceStageQueue` (máx. 3 itens). `evaluateDopamineEvent` nunca muta o perfil recebido.
5. **Silêncio por Padrão & Grace Window Compassiva:** `soundEnabled` nasce `false`. Pular 1 semana ISO (`diff === 2`) consome a graça sem zerar `consecutiveWeeks`; pular mais semanas reinicia apenas `consecutiveWeeks` e **nunca** apaga `bestWeeks` ou `seenMilestones`.

---

## 2. Tiers de Recompensa (`0` a `3`)

| Tier | Canal | Uso | Status |
| :---: | :--- | :--- | :--- |
| **0** | `'silent'` / `'tray'` | Micro-registros silenciosos, travas éticas, cooldown 24h ou modo `minimal` | Ativo (`V2-20`) |
| **1** | `'micro'` | Confirmação sutil (`<= 300ms`): gasto salvo, conta paga, pausa 48h iniciada, plantão registrado | **Ativo (`V2-21`)** |
| **2** | `'card'` | Selo editorial de conquista (`bottom-24 lg:bottom-6`): repasse recebido, compra pausada descartada, banco/extrato organizado | **Ativo (`V2-21`)** |
| **3** | `'cinema_reserved'` | Cutscene full-screen opcional (mês fechado, marco do Escudo, meta de pote, marcos FIRE) | Selo salvo hoje · Cinema na **`V2-32`** |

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
- `migrateSnapshotToV2` hidrata snapshots legados sem `dopamineProfile` usando `normalizeDopamineProfile`, garantindo compatibilidade com backups anteriores e `stripUndefinedDeep` (Audit #2 validado em `V2-21`).

---

## 5. Cutscenes Tier 3 & Sala de Cinema (Entregue em `V2-32`)

- **Cofre isolado (`junto_cinema_vault_v1`):** Gerenciado por `src/domain/cinemaVaultHelpers.ts` + `src/hooks/useCinemaVault.ts`, mantendo `FinanceContext.tsx` e `firestore.rules` com `+0 B`.
- **Catálogo canônico dos 7 marcos raros:** `first_serene_closing`, `shield_full`, `fire_one_million`, `fire_coast`, `fire_essential`, `fire_target` e `fire_comfort`.
- **Acorde cinematográfico (`playMaj9CinemaChord` em `softFoleyAudio.ts`):** 3 voicings (`maj9_warm`, `maj9_bright`, `maj9_deep`) em Web Audio API pura (sem `.mp3`).
- **Overlay & Sala (`src/components/dopamine/cinema/`):** `CinemaCutsceneOverlay.tsx` (letterbox via `transform: scaleY`, `Press & Hold` para pausar, `Space` Pausar/Retomar, `Esc` Fechar, fallback estático `prefers-reduced-motion`) e `CinemaRoomDrawer.tsx` (`Reassistir` com `seenCount` e botão `"Prévia da Sala (Maj9)"` marcado `"Prévia — não desbloqueia conquista real"`).

---

## 6. Bancada de Simulação & Controles Reais

- `SystemDiagnosticsModal.tsx` expõe a aba **`Dopamina`** (`Diretor (Dev)`), totalmente isolada em memória, com `Disparar preview visual no palco`, `Simular +48h nos itens pausados` e `Abrir Sala de Cinema`.
- `SettingsScreen.tsx` expõe `Testar som` (`previewSound('seal')`), `Abrir Sala de Cinema`, detecção de `prefers-reduced-motion` e o painel **Seu Ritmo Positivo**.
- `FireFreedomEntryView.tsx` executa detecção em 1 disparo por sessão dos marcos FIRE inéditos, gravando antes no cofre para evitar qualquer loop no `F5`.
