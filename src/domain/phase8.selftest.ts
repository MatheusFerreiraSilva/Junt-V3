import { createSeedSnapshot, type SeedScenarioKey } from '../data/seedHouseholdData';
import type { ViewScope } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import { runPhase4SelfTests } from './phase4.selftest';
import { runPhase5SelfTests } from './phase5.selftest';
import { runPhase6SelfTests } from './phase6.selftest';
import { runPhase7SelfTests } from './phase7.selftest';

export interface Phase8SelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Phase8 SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

function findInvalidNumberPaths(
  value: unknown,
  path = 'root',
  found: string[] = [],
): string[] {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Number.isNaN(value)) {
      found.push(`${path}=${String(value)}`);
    }
    return found;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) =>
      findInvalidNumberPaths(item, `${path}[${idx}]`, found),
    );
    return found;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      findInvalidNumberPaths(child, `${path}.${key}`, found);
    }
  }
  return found;
}

/**
 * Executa a verificação completa da fachada `domainSelectors.ts`, dos 4 cenários
 * de `seedHouseholdData.ts` e de toda a Onda 2 (Etapas 04 a 07) sem regressões.
 */
export function runPhase8SelfTests(): Phase8SelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (cond: boolean, label: string) => {
    if (!assertCondition(cond, label, results)) {
      allPassed = false;
    }
  };

  const referenceDate = '2026-12-14';
  const targetMonth = '2026-12';
  const scenarios: SeedScenarioKey[] = [
    'medical_shift',
    'couple_standard',
    'college_mode',
    'clean_slate',
  ];
  const scopes: ViewScope[] = ['couple', 'partnerA', 'partnerB'];

  // 1. Valida todos os 4 cenários x 3 escopos sem NaN/Infinity e com invariante tripartite
  for (const scenario of scenarios) {
    const seed = createSeedSnapshot(scenario, referenceDate);
    for (const viewScope of scopes) {
      const snap = selectFullAppSnapshot(seed, {
        targetMonth,
        referenceDate,
        viewScope,
      });

      const invalidNumbers = findInvalidNumberPaths(snap, `${scenario}.${viewScope}`);
      check(
        invalidNumbers.length === 0,
        `Cenário ${scenario} (${viewScope}): zero NaN/Infinity em FullAppDomainSnapshot`,
      );

      const tri = snap.credit.tripartiteSummary;
      check(
        tri.oldInstallmentsCents +
          tri.newInstallmentsCents +
          tri.spotCreditCents ===
          tri.totalInvoiceCents,
        `Cenário ${scenario} (${viewScope}): invariante tripartite exata (old + new + spot === total)`,
      );
    }
  }

  // 2. Validação específica de 'medical_shift'
  const medSeed = createSeedSnapshot('medical_shift', referenceDate);
  const medSnap = selectFullAppSnapshot(medSeed, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });

  // No medical_shift: 2 plantões completed_pending (210000 - 12600 = 197400; 380000 - 22800 - 19000 = 338200 -> 535600)
  check(
    medSnap.visibilityFlags.showMedicalModule === true &&
      medSnap.medical.emTransitoCents === 535600 &&
      medSnap.cockpit.safeToSpend.pendingShiftsReceivableCents === 535600 &&
      medSnap.medical.taxReserveVaultCents === 25200 &&
      medSnap.cockpit.safeToSpend.taxReserveVaultCents === 25200 &&
      medSnap.wealth.shieldStatus.shieldedMonths === 4.2,
    'Cenário medical_shift: plantões pendentes (535600) ficam em Trânsito fora do SafeToSpend, imposto (25200) segregado e Escudo 4.2m',
  );

  // 3. Validação específica de 'college_mode'
  const colSeed = createSeedSnapshot('college_mode', referenceDate);
  const colSnap = selectFullAppSnapshot(colSeed, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });
  check(
    colSnap.visibilityFlags.showMedicalModule === false &&
      colSnap.visibilityFlags.showCollegeBanner === true &&
      colSnap.visibilityFlags.isAdvancedTier === false,
    'Cenário college_mode: oculta módulo médico, ativa college banner e respeita essential tier',
  );

  // 4. Validação específica de 'clean_slate'
  const cleanSeed = createSeedSnapshot('clean_slate', referenceDate);
  const cleanSnap = selectFullAppSnapshot(cleanSeed, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });
  check(
    cleanSnap.cockpit.safeToSpend.safeToSpendCents === 0 &&
      cleanSnap.credit.tripartiteSummary.totalInvoiceCents === 0 &&
      cleanSnap.wealth.shieldStatus.totalWealthCents === 0 &&
      cleanSnap.flowHub.ledgerEntries.length === 0,
    'Cenário clean_slate: todos os indicadores iniciam em 0 sem divisão por zero',
  );

  // 5. Regressão completa da Onda 2 (Etapas 04 a 07)
  const r4 = runPhase4SelfTests();
  const r5 = runPhase5SelfTests();
  const r6 = runPhase6SelfTests();
  const r7 = runPhase7SelfTests();

  check(r4.passed, 'Regressão Etapa 04 (Ledger, Parcelas & SafeToSpend)');
  check(r5.passed, 'Regressão Etapa 05 (Orçamento com Proveniência & Food Pacing)');
  check(r6.passed, 'Regressão Etapa 06 (Crédito Tripartite, VPL, Teto & Score)');
  check(r7.passed, 'Regressão Etapa 07 (Médicos, Protocolo X, Casal, Calendário & Previsão)');

  return {
    passed: allPassed,
    results,
  };
}
