/**
 * Suíte #52 — Engine "Liberdade = Carteira FIRE" (`freedomFireBridge`)
 * (Etapa V3-06 · Protocolo 18).
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  exportSnapshotAsJSON,
  parseImportedSnapshotJSON,
} from '../services/storagePersistence';
import type {
  FirePortfolioState,
  PendingFireContribution,
} from '../types/fire';
import { selectFullAppSnapshot, selectWealthProtocolXData } from './domainSelectors';
import { buildFamilyFinancialSnapshot } from './familyFinancialSnapshot';
import {
  exportFirePortfolioToJson,
  validateAndParseFirePortfolioJson,
} from './fireBackupSchema';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import {
  applyPot3ToFireMigrationChoice,
  buildUnifiedNetWorth,
  cancelPendingFireContribution,
  computeFirePortfolioSummary,
  FREEDOM_FIRE_BRIDGE_COPY,
  markPendingFireContributionAllocated,
  planPot3ToFireMigration,
  reconcilePendingFireContributions,
  shouldCreateBankDebitForFireContribution,
  sumPendingFireContributionsCents,
} from './freedomFireBridge';
import {
  auditFreedomFireBridgeRule,
  auditSnapshotInvariants,
} from './runtimeInvariantAudit';
import { buildThreePotsDonutModel } from './wealthAndFireChartsHelpers';
import { computeShieldTankMetrics } from './wealthCoupleHelpers';
import { buildWealthStudioProjections } from './wealthProjectionEngine';

function makePortfolio(
  marketTotalCents: number,
  principalTotalCents: number,
  customWeights?: number[],
): FirePortfolioState {
  const base = createDefaultFirePortfolioState();
  const pillars = base.pillars.map((p, idx) => {
    const targetWeightBps = customWeights ? (customWeights[idx] ?? 0) : p.targetWeightBps;
    return {
      ...p,
      isActive: customWeights ? idx < customWeights.length : p.isActive,
      targetWeightBps,
      currentBalanceCents: idx === 0 ? marketTotalCents : 0,
      costBasisCents: idx === 0 ? principalTotalCents : 0,
    };
  });
  return {
    ...base,
    isEnabled: true,
    pillars,
  };
}

function isCleanInt(n: number | null): boolean {
  if (n === null) return true;
  return Number.isInteger(n) && Number.isFinite(n) && !Object.is(n, -0);
}

export function runFreedomFireBridgeSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  // 1. computeFirePortfolioSummary: ganho positivo, perda negativa e principal = 0
  {
    const gainSummary = computeFirePortfolioSummary(
      makePortfolio(62_000_00, 50_000_00),
      'couple',
    );
    const lossSummary = computeFirePortfolioSummary(
      makePortfolio(40_000_00, 50_000_00),
      'solo',
    );
    const zeroPrincipalSummary = computeFirePortfolioSummary(
      makePortfolio(10_000_00, 0),
      'couple',
    );
    check(
      '1. Resumo da Carteira FIRE trata ganho, perda negativa e principal zero sem NaN/-0',
      gainSummary.fireMarketValueCents === 62_000_00 &&
        gainSummary.principalInvestedCents === 50_000_00 &&
        gainSummary.marketDeltaCents === 12_000_00 &&
        gainSummary.marketDeltaPctBps === 2400 &&
        gainSummary.labels.principalLabel === 'Quanto vocês colocaram' &&
        lossSummary.marketDeltaCents === -10_000_00 &&
        lossSummary.marketDeltaPctBps === -2000 &&
        lossSummary.labels.principalLabel === 'Quanto você colocou' &&
        zeroPrincipalSummary.marketDeltaPctBps === null &&
        isCleanInt(gainSummary.marketDeltaCents) &&
        isCleanInt(lossSummary.marketDeltaCents) &&
        isCleanInt(zeroPrincipalSummary.marketDeltaPctBps),
    );
  }

  // 2. Zero dupla contagem (20k + 10k + 50k legado + 62k FIRE -> 92k oficial)
  {
    const net = buildUnifiedNetWorth({
      pot1ShieldCents: 20_000_00,
      pot2DreamsCents: 10_000_00,
      pot3LegacyCents: 50_000_00,
      firePortfolio: makePortfolio(62_000_00, 55_000_00),
      pendingFireContributionsCents: 3_000_00,
      profileMode: 'couple_standard',
    });
    check(
      '2. Patrimônio oficial bloqueia dupla contagem (20k + 10k + 62k FIRE = 92k)',
      net.canonicalPot3Cents === 62_000_00 &&
        net.pot3LegacyBackupCents === 50_000_00 &&
        net.totalNetWorthCents === 92_000_00 &&
        net.inTransitToFireCents === 3_000_00 &&
        net.totalNetWorthWithInTransitCents === 95_000_00 &&
        net.legacyComparisonNetWorthCents === 80_000_00 &&
        net.fireVsLegacyGapCents === 12_000_00 &&
        net.pot3Status === 'divergent' &&
        net.isDoubleCountingBlocked === true,
    );
  }

  // 3. Todos os 5 casos de migração + idempotência + Hamilton com pesos ímpares
  {
    const c1 = planPot3ToFireMigration({
      pot3LegacyCents: 0,
      portfolio: makePortfolio(0, 0),
      todayLocal: '2026-12-21',
    });
    const oddPortfolio = makePortfolio(0, 0, [3333, 3333, 3334]);
    const c2 = planPot3ToFireMigration({
      pot3LegacyCents: 100_001,
      portfolio: oddPortfolio,
      todayLocal: '2026-12-21',
    });
    const c2Sum = c2.suggestedAllocations.reduce((a, b) => a + b.amountCents, 0);
    const c3 = planPot3ToFireMigration({
      pot3LegacyCents: 0,
      portfolio: makePortfolio(45_000_00, 40_000_00),
      todayLocal: '2026-12-21',
    });
    const c4 = planPot3ToFireMigration({
      pot3LegacyCents: 50_000_00,
      portfolio: makePortfolio(50_000_00, 48_000_00),
      todayLocal: '2026-12-21',
    });
    const c5 = planPot3ToFireMigration({
      pot3LegacyCents: 50_000_00,
      portfolio: makePortfolio(62_000_00, 55_000_00),
      todayLocal: '2026-12-21',
    });
    const idempotent = planPot3ToFireMigration({
      pot3LegacyCents: 50_000_00,
      portfolio: makePortfolio(62_000_00, 55_000_00),
      existingRecord: c4.record,
      todayLocal: '2026-12-22',
    });

    check(
      '3. Os 5 casos de migração, idempotência e rateio exato Hamilton funcionam corretamente',
      c1.caseId === 'both_empty' &&
        !c1.needsUserDecision &&
        c2.caseId === 'legacy_only' &&
        c2.needsUserDecision &&
        c2Sum === 100_001 &&
        c3.caseId === 'fire_only' &&
        !c3.needsUserDecision &&
        c4.caseId === 'aligned' &&
        c4.record.status === 'migrated' &&
        !c4.needsUserDecision &&
        c5.caseId === 'divergent' &&
        c5.record.gapCents === 12_000_00 &&
        c5.needsUserDecision &&
        idempotent.caseId === 'already_migrated' &&
        !idempotent.needsUserDecision,
    );
  }

  // 4. As 4 resoluções de applyPot3ToFireMigrationChoice
  {
    const basePlan = planPot3ToFireMigration({
      pot3LegacyCents: 30_000_00,
      portfolio: makePortfolio(0, 0),
      todayLocal: '2026-12-21',
    });
    const r1 = applyPot3ToFireMigrationChoice({
      record: basePlan.record,
      resolution: 'distribute_by_target_weights',
      portfolio: makePortfolio(0, 0),
      todayLocal: '2026-12-21',
    });
    const r1Sum = r1.suggestedAllocations.reduce((a, b) => a + b.amountCents, 0);
    const r2 = applyPot3ToFireMigrationChoice({
      record: basePlan.record,
      resolution: 'keep_unallocated_pending',
      portfolio: makePortfolio(0, 0),
      todayLocal: '2026-12-21',
    });
    const r3 = applyPot3ToFireMigrationChoice({
      record: basePlan.record,
      resolution: 'use_fire_as_truth',
      portfolio: makePortfolio(0, 0),
      todayLocal: '2026-12-21',
    });
    const r4 = applyPot3ToFireMigrationChoice({
      record: basePlan.record,
      resolution: 'record_gap_as_adjustment',
      portfolio: makePortfolio(0, 0),
      todayLocal: '2026-12-21',
    });

    check(
      '4. As 4 escolhas de migração preservam histórico sem mutar banco ou caixa do mês',
      r1.updatedRecord.status === 'migrated' &&
        r1Sum === 30_000_00 &&
        r1.pendingContributionToEnqueue === null &&
        r2.updatedRecord.status === 'kept_pending_allocation' &&
        r2.pendingContributionToEnqueue?.amountCents === 30_000_00 &&
        r3.updatedRecord.status === 'migrated' &&
        r3.updatedRecord.pot3LegacyBackupCents === 30_000_00 &&
        r4.updatedRecord.status === 'migrated' &&
        Boolean(r4.updatedRecord.adjustmentNote?.includes('Conferir diferença')),
    );
  }

  // 5. Fila idempotente (enqueue duplicado, allocate e cancel)
  {
    const event: PendingFireContribution = {
      id: 'pfc_1',
      idempotencyKey: 'closing_2026_12',
      origin: 'monthly_closing',
      amountCents: 250_000,
      createdAtLocal: '2026-12-21',
      sourceMonthKey: '2026-12',
      status: 'pending',
    };
    const event2: PendingFireContribution = {
      id: 'pfc_2',
      idempotencyKey: 'windfall_2026_12',
      origin: 'windfall_split',
      amountCents: 100_000,
      createdAtLocal: '2026-12-21',
      status: 'pending',
    };
    const q1 = reconcilePendingFireContributions([], event);
    const qDup = reconcilePendingFireContributions(q1, { ...event, id: 'pfc_dup' });
    const qBoth = reconcilePendingFireContributions(qDup, event2);
    const qAlloc = markPendingFireContributionAllocated(
      qBoth,
      'closing_2026_12',
      '2026-12-22',
    );
    const qCancel = cancelPendingFireContribution(qAlloc, 'windfall_2026_12');

    check(
      '5. Fila Aporte a distribuir é idempotente e zera em trânsito ao alocar ou cancelar',
      qDup.length === 1 &&
        sumPendingFireContributionsCents(qBoth) === 350_000 &&
        sumPendingFireContributionsCents(qAlloc) === 100_000 &&
        sumPendingFireContributionsCents(qCancel) === 0,
    );
  }

  // 6. shouldCreateBankDebitForFireContribution previne débito bancário em dobro
  {
    check(
      '6. Prevenção de débito bancário duplicado por origem do aporte',
      shouldCreateBankDebitForFireContribution({
        origin: 'windfall_split',
        debitBankAccount: true,
      }) === false &&
        shouldCreateBankDebitForFireContribution({
          origin: 'monthly_closing',
          debitBankAccount: true,
        }) === false &&
        shouldCreateBankDebitForFireContribution({
          origin: 'migration_adjustment',
          debitBankAccount: true,
        }) === false &&
        shouldCreateBankDebitForFireContribution({
          origin: 'manual_pot_contribution',
          debitBankAccount: true,
        }) === true &&
        shouldCreateBankDebitForFireContribution({
          origin: 'manual_pot_contribution',
          debitBankAccount: false,
        }) === false,
    );
  }

  // 7. Isolamento de SafeToSpend, receitas e despesas mensais
  {
    const baseState = createSeedSnapshot('couple_standard');
    const query = {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple' as const,
    };
    const snapA = selectFullAppSnapshot(baseState, query);
    const withPendingState = {
      ...baseState,
      pendingFireContributions: [
        {
          id: 'pfc_iso',
          idempotencyKey: 'iso_test',
          origin: 'monthly_closing' as const,
          amountCents: 900_000,
          createdAtLocal: '2026-12-21',
          status: 'pending' as const,
        },
      ],
    };
    const snapB = selectFullAppSnapshot(withPendingState, query);
    const bridgeA = buildFamilyFinancialSnapshot({
      state: baseState,
      coreSnapshot: snapA,
      fireState: makePortfolio(10_000_00, 10_000_00),
      asOfDateLocal: '2026-12-21',
    });
    const bridgeB = buildFamilyFinancialSnapshot({
      state: withPendingState,
      coreSnapshot: snapB,
      fireState: makePortfolio(95_000_00, 10_000_00),
      asOfDateLocal: '2026-12-21',
    });

    check(
      '7. Variação da Carteira FIRE e fila pendente não alteram SafeToSpend, receitas nem despesas',
      snapA.cockpit.safeToSpend.safeToSpendCents ===
        snapB.cockpit.safeToSpend.safeToSpendCents &&
        snapA.cockpit.safeToSpend.availableIncomeCents ===
          snapB.cockpit.safeToSpend.availableIncomeCents &&
        snapA.cockpit.safeToSpend.currentConsumptionCents ===
          snapB.cockpit.safeToSpend.currentConsumptionCents &&
        bridgeA.cashAndPool.safeToSpendCents ===
          bridgeB.cashAndPool.safeToSpendCents &&
        bridgeB.potsAndFireBridge.inTransitToFireCents === 900_000 &&
        bridgeB.potsAndFireBridge.isDoubleCountingBlocked === true,
    );
  }

  // 8. Retrocompatibilidade de backups JSON (antigo e novo) nos dois módulos
  {
    const coreState = createSeedSnapshot('couple_standard');
    const oldCoreJson = exportSnapshotAsJSON(coreState);
    const parsedOldCore = parseImportedSnapshotJSON(oldCoreJson);

    const newCoreState = {
      ...coreState,
      pot3FireMigration: {
        status: 'migrated' as const,
        resolution: 'use_fire_as_truth' as const,
        pot3LegacyBackupCents: 100_000,
        fireValueAtCheckCents: 120_000,
        gapCents: 20_000,
        checkedAtLocal: '2026-12-21',
        resolvedAtLocal: '2026-12-21',
      },
      pendingFireContributions: [
        {
          id: 'pfc_bk',
          idempotencyKey: 'bk_key_1',
          origin: 'windfall_split' as const,
          amountCents: 50_000,
          createdAtLocal: '2026-12-21',
          status: 'pending' as const,
        },
      ],
    };
    const parsedNewCore = parseImportedSnapshotJSON(exportSnapshotAsJSON(newCoreState));

    const oldFire = makePortfolio(50_000_00, 40_000_00);
    const parsedOldFire = validateAndParseFirePortfolioJson(
      exportFirePortfolioToJson(oldFire),
    );
    const newFire: FirePortfolioState = {
      ...oldFire,
      pot3FireMigration: newCoreState.pot3FireMigration,
      pendingFireContributions: newCoreState.pendingFireContributions,
    };
    const parsedNewFire = validateAndParseFirePortfolioJson(
      exportFirePortfolioToJson(newFire),
    );

    check(
      '8. Backups JSON antigos e novos são aceitos com retrocompatibilidade total',
      Array.isArray(parsedOldCore.pendingFireContributions) &&
        parsedOldCore.pendingFireContributions.length === 0 &&
        parsedNewCore.pot3FireMigration?.gapCents === 20_000 &&
        parsedNewCore.pendingFireContributions?.length === 1 &&
        parsedOldFire.ok &&
        parsedNewFire.ok &&
        parsedNewFire.state.pot3FireMigration?.status === 'migrated' &&
        parsedNewFire.state.pendingFireContributions?.length === 1,
    );
  }

  // 9. Auditoria em tempo real da Regra V3-04 + 26 Leis
  {
    const state = createSeedSnapshot('couple_standard');
    const query = {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple' as const,
    };
    const snap = selectFullAppSnapshot(state, query);
    const fire = makePortfolio(62_000_00, 50_000_00);
    const validAudit = auditSnapshotInvariants(state, snap, fire);
    const badQueueState = {
      ...state,
      pendingFireContributions: [
        {
          id: 'p1',
          idempotencyKey: 'dup',
          origin: 'windfall_split' as const,
          amountCents: 1000,
          createdAtLocal: '2026-12-21',
          status: 'pending' as const,
        },
        {
          id: 'p2',
          idempotencyKey: 'dup',
          origin: 'windfall_split' as const,
          amountCents: 1000,
          createdAtLocal: '2026-12-21',
          status: 'pending' as const,
        },
      ],
    };
    const badQueueAudit = auditFreedomFireBridgeRule(badQueueState, fire);
    const badGapAudit = auditFreedomFireBridgeRule(
      {
        ...state,
        pot3FireMigration: {
          status: 'pending_review',
          pot3LegacyBackupCents: 100,
          fireValueAtCheckCents: 200,
          gapCents: 999,
          checkedAtLocal: '2026-12-21',
        },
      },
      fire,
    );

    check(
      '9. Auditoria Regra V3-04 valida integridade e detecta chave duplicada ou gap inconsistente',
      validAudit.allPassed &&
        validAudit.totalLaws === 26 &&
        !badQueueAudit.passed &&
        badQueueAudit.hasDuplicateIdempotencyKeys &&
        !badGapAudit.passed,
    );
  }

  // 10. Linguagem simples Protocolo Refino (zero jargão proibido)
  {
    const planDivergent = planPot3ToFireMigration({
      pot3LegacyCents: 50_000_00,
      portfolio: makePortfolio(62_000_00, 55_000_00),
      todayLocal: '2026-12-21',
    });
    const allCopy = [
      ...Object.values(FREEDOM_FIRE_BRIDGE_COPY),
      planDivergent.summaryPtBr,
      ...planDivergent.optionsPtBr.flatMap((o) => [o.title, o.description]),
    ].join(' ');
    const forbidden = [
      'pot3Legacy',
      'canonicalPot3',
      'mark-to-market',
      'marcação a mercado',
      'principalInvestedCents',
      'marketDeltaCents',
      'idempotencyKey',
      'ontological fusion',
    ];
    const hasForbidden = forbidden.some((term) =>
      allCopy.toLowerCase().includes(term.toLowerCase()),
    );
    check(
      '10. Textos visíveis seguem Protocolo Refino V3 sem jargão técnico proibido',
      !hasForbidden &&
        FREEDOM_FIRE_BRIDGE_COPY.sectionTitle === 'Liberdade' &&
        FREEDOM_FIRE_BRIDGE_COPY.portfolioLabel === 'Carteira FIRE' &&
        FREEDOM_FIRE_BRIDGE_COPY.principalSoloLabel === 'Quanto você colocou' &&
        FREEDOM_FIRE_BRIDGE_COPY.principalCoupleLabel === 'Quanto vocês colocaram',
    );
  }

  // 11. Imutabilidade total + overrideFirePortfolioTotalCents opcional nos seletores
  {
    const state = createSeedSnapshot('couple_standard');
    const portfolio = makePortfolio(62_000_00, 50_000_00);
    const queue: PendingFireContribution[] = [
      {
        id: 'p_imm',
        idempotencyKey: 'imm_1',
        origin: 'monthly_closing',
        amountCents: 150_000,
        createdAtLocal: '2026-12-21',
        status: 'pending',
      },
    ];
    const beforePortfolio = JSON.stringify(portfolio);
    const beforeQueue = JSON.stringify(queue);
    const beforeState = JSON.stringify(state);

    const plan = planPot3ToFireMigration({
      pot3LegacyCents: 50_000_00,
      portfolio,
      todayLocal: '2026-12-21',
    });
    applyPot3ToFireMigrationChoice({
      record: plan.record,
      resolution: 'record_gap_as_adjustment',
      portfolio,
      todayLocal: '2026-12-21',
    });
    reconcilePendingFireContributions(queue, { ...queue[0], idempotencyKey: 'imm_2' });
    markPendingFireContributionAllocated(queue, 'imm_1', '2026-12-22');

    const wealthOverride = selectWealthProtocolXData(
      state,
      { targetMonth: '2026-12', referenceDate: '2026-12-21', viewScope: 'couple' },
      77_000_00,
    );
    const projOverride = buildWealthStudioProjections(state, '2026-12', 12, 77_000_00);
    const donutOverride = buildThreePotsDonutModel(wealthOverride.shieldStatus, 88_000_00);
    const tankOverride = computeShieldTankMetrics(wealthOverride.shieldStatus, 88_000_00);
    const freedomSlice = donutOverride.segments.find((s) => s.id === 'pot_freedom');

    check(
      '11. Imutabilidade total preservada e override opcional funciona em seletores/projeções/rosca',
      JSON.stringify(portfolio) === beforePortfolio &&
        JSON.stringify(queue) === beforeQueue &&
        JSON.stringify(state) === beforeState &&
        wealthOverride.shieldStatus.freedomBalanceCents === 77_000_00 &&
        projOverride.potProjections.freedom_p3.points[0]?.nominalBalanceCents ===
          77_000_00 &&
        freedomSlice?.valueCents === 88_000_00 &&
        tankOverride.freedomMonthsCovered > 0,
    );
  }

  return { passed, results };
}
