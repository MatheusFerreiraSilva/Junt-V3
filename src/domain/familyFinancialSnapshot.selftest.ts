/**
 * Suíte #49 — Ponte de Leitura Unificada da Família (`FamilyFinancialSnapshot`)
 * (Etapa V3-03 · Protocolo 16).
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  buildFamilyFinancialSnapshot,
  FAMILY_FINANCIAL_SNAPSHOT_SCHEMA_VERSION,
} from './familyFinancialSnapshot';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import type { FirePortfolioState } from '../types/fire';

function makeFireStateWithTotal(totalCents: number, principalCents: number): FirePortfolioState {
  const base = createDefaultFirePortfolioState();
  return {
    ...base,
    isEnabled: true,
    pillars: base.pillars.map((p, idx) =>
      idx === 0
        ? { ...p, currentBalanceCents: totalCents, costBasisCents: principalCents }
        : { ...p, currentBalanceCents: 0, costBasisCents: 0 },
    ),
  };
}

export function runFamilyFinancialSnapshotSelfTests(): {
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

  // 1. Pote 3 e Carteira FIRE alinhados -> gap 0, sem divergência, zero dupla contagem
  {
    const state = createSeedSnapshot('couple_standard');
    const coreSnapshot = selectFullAppSnapshot(state, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const pot3 = coreSnapshot.wealth.shieldStatus.freedomBalanceCents;
    const fire = makeFireStateWithTotal(pot3, Math.max(0, pot3 - 50_000));
    const snap = buildFamilyFinancialSnapshot({
      state,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
      referenceMonthKey: '2026-12',
      syncCoverage: {
        coreCloudConfigured: true,
        fireAutoSyncEnabled: true,
        fireSyncSynced: true,
      },
    });

    const p1 = snap.potsAndFireBridge.pot1ShieldCents;
    const p2 = snap.potsAndFireBridge.pot2DreamsCents;
    check(
      '1. Pote 3 e Carteira FIRE alinhados geram gap 0 e zero dupla contagem',
      snap.schemaVersion === FAMILY_FINANCIAL_SNAPSHOT_SCHEMA_VERSION &&
        snap.potsAndFireBridge.pot3VsFireGapCents === 0 &&
        !snap.potsAndFireBridge.hasPot3FireMismatch &&
        snap.potsAndFireBridge.reconciliationStatus === 'aligned' &&
        snap.potsAndFireBridge.totalNetWorthWithCurrentPotsCents === p1 + p2 + pot3 &&
        snap.potsAndFireBridge.totalNetWorthWithFireAsPot3Cents === p1 + p2 + pot3 &&
        snap.syncCoverage.isFullyCloudCovered &&
        snap.syncCoverage.status === 'full',
    );
  }

  // 2. Pote 3 populado e FIRE zerada -> fire_empty com aviso calmo
  {
    const state = createSeedSnapshot('couple_standard');
    const coreSnapshot = selectFullAppSnapshot(state, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const emptyFire = createDefaultFirePortfolioState();
    const snap = buildFamilyFinancialSnapshot({
      state,
      coreSnapshot,
      fireState: emptyFire,
      asOfDateLocal: '2026-12-21',
    });
    const pot3 = coreSnapshot.wealth.shieldStatus.freedomBalanceCents;
    check(
      '2. Pote 3 > 0 e FIRE zerada classifica fire_empty sem somar em dobro',
      pot3 > 0 &&
        snap.potsAndFireBridge.reconciliationStatus === 'fire_empty' &&
        snap.potsAndFireBridge.hasPot3FireMismatch &&
        snap.potsAndFireBridge.pot3VsFireGapCents === pot3 &&
        snap.diagnostics.warningsPtBr.length >= 1,
    );
  }

  // 3. Pote 3 != FIRE -> needs_reconciliation com gap exato
  {
    const state = createSeedSnapshot('medical_shift');
    const coreSnapshot = selectFullAppSnapshot(state, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const pot3 = coreSnapshot.wealth.shieldStatus.freedomBalanceCents;
    const fire = makeFireStateWithTotal(pot3 + 123_456, pot3);
    const snap = buildFamilyFinancialSnapshot({
      state,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
    });

    check(
      '3. Divergência entre Pote 3 e FIRE reporta needs_reconciliation e gap exato',
      snap.potsAndFireBridge.reconciliationStatus === 'needs_reconciliation' &&
        snap.potsAndFireBridge.pot3VsFireGapCents === -123_456 &&
        snap.potsAndFireBridge.fireMarketDeltaCents === 123_456,
    );
  }

  // 4. Clean slate -> inteiros finitos, zero NaN, zero -0
  {
    const state = createSeedSnapshot('clean_slate');
    const coreSnapshot = selectFullAppSnapshot(state, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const fire = createDefaultFirePortfolioState();
    const snap = buildFamilyFinancialSnapshot({
      state,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
    });

    const numericValues = [
      snap.cashAndPool.safeToSpendCents,
      snap.cashAndPool.totalBankCashCents,
      snap.potsAndFireBridge.pot1ShieldCents,
      snap.potsAndFireBridge.pot2DreamsCents,
      snap.potsAndFireBridge.pot3LegacyCents,
      snap.potsAndFireBridge.firePortfolioTotalCents,
      snap.potsAndFireBridge.pot3VsFireGapCents,
      snap.potsAndFireBridge.shieldCoverageBps,
      snap.commitmentsAndSafeToSpend.reservedForInvoiceCents,
      snap.allowanceReadiness.configuredMonthlyAllowanceCents,
    ];
    const allCleanIntegers = numericValues.every(
      (n) => Number.isInteger(n) && Number.isFinite(n) && !Object.is(n, -0),
    );
    check(
      '4. Clean slate produz apenas inteiros finitos sem NaN nem -0',
      allCleanIntegers &&
        snap.potsAndFireBridge.reconciliationStatus === 'aligned' &&
        snap.syncCoverage.status === 'local_only',
    );
  }

  // 5. Não muta nenhum objeto de entrada
  {
    const state = createSeedSnapshot('couple_standard');
    const coreSnapshot = selectFullAppSnapshot(state, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const fire = makeFireStateWithTotal(500_000, 450_000);
    const beforeState = JSON.stringify(state);
    const beforeCore = JSON.stringify(coreSnapshot);
    const beforeFire = JSON.stringify(fire);

    buildFamilyFinancialSnapshot({
      state,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
      syncCoverage: { coreCloudConfigured: true, fireAutoSyncEnabled: false },
    });

    check(
      '5. Função ponte é estritamente somente leitura e não muta entradas',
      JSON.stringify(state) === beforeState &&
        JSON.stringify(coreSnapshot) === beforeCore &&
        JSON.stringify(fire) === beforeFire,
    );
  }

  // 6. Fronteira V3 preservada (reservedForInvoiceCents = 0 e Mesada inativa até V3-11)
  {
    const state = createSeedSnapshot('college_mode');
    const coreSnapshot = selectFullAppSnapshot(state, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-21',
      viewScope: 'couple',
    });
    const fire = createDefaultFirePortfolioState();
    const snap = buildFamilyFinancialSnapshot({
      state,
      coreSnapshot,
      fireState: fire,
      asOfDateLocal: '2026-12-21',
      syncCoverage: { coreCloudConfigured: true, fireAutoSyncEnabled: false },
    });
    check(
      '6. Fronteira V3 preservada (Fatura reservada = 0, Mesada inativa até V3-11 e cobertura parcial)',
      snap.commitmentsAndSafeToSpend.reservedForInvoiceCents === 0 &&
        snap.allowanceReadiness.status === 'inactive_until_v3_11' &&
        snap.allowanceReadiness.configuredMonthlyAllowanceCents === 0 &&
        snap.allowanceReadiness.remainingAllowanceCents === 0 &&
        snap.syncCoverage.status === 'partial',
    );
  }

  return { passed, results };
}
