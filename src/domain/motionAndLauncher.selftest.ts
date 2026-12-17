import { createSeedSnapshot } from '../data/seedHouseholdData';
import { buildFirestoreHouseholdPayload } from '../services/firebaseAdapter';
import {
  exportSnapshotAsJSON,
  JUNTO_STORAGE_KEY,
  loadPersistedSnapshot,
  migrateSnapshotToV2,
  parseImportedSnapshotJSON,
  savePersistedSnapshot,
} from '../services/storagePersistence';
import { filterCommandLauncherItems, getVisibleLauncherSubModules } from './commandLauncherSearch';
import { selectFullAppSnapshot } from './domainSelectors';

function assert(condition: boolean, message: string, results: string[]): void {
  if (condition) {
    results.push(`PASS: ${message}`);
  } else {
    results.push(`FAIL: ${message}`);
  }
}

function findUndefinedPaths(value: unknown, path = 'root'): string[] {
  if (value === undefined) return [path];
  if (Array.isArray(value)) {
    const hits: string[] = [];
    value.forEach((item, idx) => {
      if (item === undefined) {
        hits.push(`${path}[${idx}]`);
      } else {
        hits.push(...findUndefinedPaths(item, `${path}[${idx}]`));
      }
    });
    return hits;
  }
  if (typeof value === 'object' && value !== null) {
    const hits: string[] = [];
    for (const [key, child] of Object.entries(value)) {
      if (child === undefined) {
        hits.push(`${path}.${key}`);
      } else {
        hits.push(...findUndefinedPaths(child, `${path}.${key}`));
      }
    }
    return hits;
  }
  return [];
}

/**
 * Suíte #23 — Etapa V2-16: Command Launcher Bento 2x2, Busca Semântica & Round-Trip Persistência V2.2
 */
export function runMotionAndLauncherSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const referenceDate = '2026-12-14';
  const targetMonth = '2026-12';

  // 1. Filtragem por ProfileMode: couple_standard vs medical_shift vs individual_solo
  const standardState = migrateSnapshotToV2(
    createSeedSnapshot('couple_standard', referenceDate),
  );
  const standardSnap = selectFullAppSnapshot(standardState, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });
  const standardVisible = getVisibleLauncherSubModules(
    standardSnap.microenvironments,
    'couple_standard',
  );

  assert(
    standardVisible.length === 15,
    'Perfil couple_standard expõe exatamente 15 sub-módulos no Command Launcher',
    results,
  );
  assert(
    !standardVisible.some((m) => m.subModule.id === 'shifts'),
    'Sub-módulo shifts fica oculto em couple_standard',
    results,
  );

  const medicalState = migrateSnapshotToV2(
    createSeedSnapshot('medical_shift', referenceDate),
  );
  const medicalSnap = selectFullAppSnapshot(medicalState, {
    targetMonth,
    referenceDate,
    viewScope: 'couple',
  });
  const medicalVisible = getVisibleLauncherSubModules(
    medicalSnap.microenvironments,
    'medical_shift',
  );

  assert(
    medicalVisible.length === 16,
    'Perfil medical_shift expõe todos os 16 sub-módulos no Command Launcher',
    results,
  );
  assert(
    medicalVisible.some((m) => m.subModule.id === 'shifts'),
    'Sub-módulo shifts fica visível apenas em medical_shift',
    results,
  );

  // 2. Busca semântica tolerante a acentos e maiúsculas/minúsculas
  const cartoesSearch = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'cartoes',
    isClosingWindowOpen: true,
    hasBankAccount: medicalState.accounts.length > 0,
  });
  assert(
    cartoesSearch.modules.some((m) => m.subModule.id === 'credit'),
    'Busca "cartoes" (sem acento) encontra Cartões & Parcelas',
    results,
  );

  const escudoSearch = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'ESCUDO',
    isClosingWindowOpen: false,
    hasBankAccount: true,
  });
  assert(
    escudoSearch.modules.some((m) => m.subModule.id === 'shield'),
    'Busca "ESCUDO" encontra Escudo D+0',
    results,
  );

  const plantoesInStandard = filterCommandLauncherItems({
    microenvironments: standardSnap.microenvironments,
    profileMode: 'couple_standard',
    query: 'plantoes',
    isClosingWindowOpen: false,
    hasBankAccount: true,
  });
  const plantoesInMedical = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'plantoes',
    isClosingWindowOpen: false,
    hasBankAccount: true,
  });
  assert(
    plantoesInStandard.modules.length === 0 &&
      plantoesInMedical.modules.some((m) => m.subModule.id === 'shifts'),
    'Busca "plantoes" respeita visibilidade por ProfileMode',
    results,
  );

  const fechamentoSearch = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'fechamento',
    isClosingWindowOpen: true,
    hasBankAccount: true,
  });
  const closingAction = fechamentoSearch.actions.find(
    (a) => a.id === 'closing_ritual',
  );
  assert(
    Boolean(closingAction) && closingAction?.badgeText === 'Janela Aberta',
    'Busca "fechamento" retorna ação Ritual do Café com selo "Janela Aberta"',
    results,
  );

  const decisaoSearch = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'decisao',
    isClosingWindowOpen: false,
    hasBankAccount: true,
  });
  assert(
    decisaoSearch.actions.some((a) => a.id === 'what_if') &&
      decisaoSearch.modules.some((m) => m.subModule.id === 'decision') &&
      decisaoSearch.modules.some((m) => m.subModule.id === 'credit'),
    'Busca "decisao" (sem acento) retorna ações e módulos ligados a decisão',
    results,
  );

  const ajustesSearch = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'ajustes',
    isClosingWindowOpen: false,
    hasBankAccount: true,
  });
  const saudeSearch = filterCommandLauncherItems({
    microenvironments: medicalSnap.microenvironments,
    profileMode: 'medical_shift',
    query: 'saude',
    isClosingWindowOpen: false,
    hasBankAccount: true,
  });
  assert(
    ajustesSearch.actions.some((a) => a.id === 'diagnostics_20_laws') &&
      saudeSearch.actions.some((a) => a.id === 'diagnostics_20_laws'),
    'Buscas "ajustes" e "saude" encontram Ajustes, Saúde & 20 Leis',
    results,
  );

  // 3. Round-trip V2.2 completo (9 coleções/configurações) + sanitização Firestore zero-undefined
  const enrichedState = migrateSnapshotToV2(
    createSeedSnapshot('medical_shift', referenceDate),
  );
  enrichedState.household.settings.learnedMerchantCategories = [
    ...(enrichedState.household.settings.learnedMerchantCategories ?? []),
    {
      normalizedPattern: 'PADARIA REAL',
      categoryId: 'cat_food',
      defaultScope: 'couple',
      updatedAt: '2026-12-14',
      hitCount: 3,
    },
  ];
  enrichedState.reconciliationAdjustments = [
    ...(enrichedState.reconciliationAdjustments ?? []),
    {
      id: 'rec_adj_test',
      householdId: enrichedState.household.id,
      accountId: enrichedState.accounts[0]?.id ?? 'acc_main',
      monthKey: '2026-12',
      date: '2026-12-14',
      previousComputedBalanceCents: 500000,
      realReportedBalanceCents: 512300,
      deltaCents: 12300,
      reason: 'bank_fee_or_iof',
      note: 'Teste round-trip',
      createdAt: '2026-12-14T10:00:00.000Z',
    },
  ];
  enrichedState.allowanceCommitments = [
    ...(enrichedState.allowanceCommitments ?? []),
    {
      id: 'allow_test',
      householdId: enrichedState.household.id,
      title: 'Fone Estúdio',
      fundingSource: 'partner_a_allowance',
      monthlyInstallmentCents: 20000,
      totalInstallments: 3,
      remainingInstallments: 3,
      startMonthKey: '2026-12',
      endMonthKey: '2027-02',
      active: true,
      createdAt: '2026-12-14T10:00:00.000Z',
    },
  ];
  enrichedState.wishQuarantine = [
    ...(enrichedState.wishQuarantine ?? []),
    {
      id: 'wish_test',
      householdId: enrichedState.household.id,
      title: 'Cafeteira Espresso',
      amountCents: 120000,
      fundingSource: 'couple_allowance_pool',
      desiredInstallments: 4,
      createdAt: '2026-12-14T10:00:00.000Z',
      unlockAtISO: '2026-12-16T10:00:00.000Z',
      status: 'cooling_off',
    },
  ];
  enrichedState.monthlyClosings = [
    ...(enrichedState.monthlyClosings ?? []),
    {
      id: 'close_test_2026_11',
      householdId: enrichedState.household.id,
      closedMonthKey: '2026-11',
      targetMonthKey: '2026-12',
      isColdStart: false,
      carryoverCents: 150000,
      carryoverRouting: 'route_to_wealth',
      payYourselfFirstPercent: 15,
      investedAmountCents: 270000,
      essentialCommitmentsTotalCents: 900000,
      variableAllowancePoolCents: 450000,
      activeAllowanceCommitmentsDeductedCents: 20000,
      recalibrationCount: 0,
      completedAt: '2026-12-01T09:00:00.000Z',
    },
  ];

  // Injeta explicitamente `undefined` em campo aninhado para validar sanitização
  if (enrichedState.medicalTaxProfiles?.[0]) {
    enrichedState.medicalTaxProfiles[0].hospitalRegimeOverrides = undefined;
  }

  const exportedJson = exportSnapshotAsJSON(enrichedState);
  const reimported = parseImportedSnapshotJSON(exportedJson);

  assert(
    (reimported.recurringRules?.length ?? 0) ===
      (enrichedState.recurringRules?.length ?? 0) &&
      (reimported.medicalTaxProfiles?.length ?? 0) ===
        (enrichedState.medicalTaxProfiles?.length ?? 0) &&
      reimported.reconciliationAdjustments?.some(
        (r) => r.id === 'rec_adj_test',
      ) === true &&
      reimported.allowanceCommitments?.some((c) => c.id === 'allow_test') ===
        true &&
      reimported.wishQuarantine?.some((w) => w.id === 'wish_test') === true &&
      reimported.monthlyClosings?.some((m) => m.id === 'close_test_2026_11') ===
        true &&
      reimported.household.settings.elasticityConfig?.investmentFloorPercent ===
        10 &&
      reimported.household.settings.learnedMerchantCategories?.some(
        (r) => r.normalizedPattern === 'PADARIA REAL',
      ) === true &&
      reimported.pots.every(
        (p) => Boolean(p.liquidityTier) && Boolean(p.projectionConfig),
      ),
    'Export/Import JSON com checksum preserva 100% das 9 coleções e configurações V2.2',
    results,
  );

  // Testa round-trip em localStorage (com fallback temporário em memória se em Node puro)
  const globalRecord = globalThis as { localStorage?: Storage };
  const hadStorage = Boolean(globalRecord.localStorage);
  const memoryStore = new Map<string, string>();
  if (!hadStorage) {
    globalRecord.localStorage = {
      get length() {
        return memoryStore.size;
      },
      clear: () => memoryStore.clear(),
      getItem: (k: string) => memoryStore.get(k) ?? null,
      key: (idx: number) => Array.from(memoryStore.keys())[idx] ?? null,
      removeItem: (k: string) => {
        memoryStore.delete(k);
      },
      setItem: (k: string, v: string) => {
        memoryStore.set(k, v);
      },
    };
  }

  try {
    savePersistedSnapshot(enrichedState, 'medical_shift');
    const rawSaved = globalRecord.localStorage?.getItem(JUNTO_STORAGE_KEY);
    const loaded = loadPersistedSnapshot();
    assert(
      Boolean(rawSaved) &&
        loaded !== null &&
        loaded.snapshot.reconciliationAdjustments?.some(
          (r) => r.id === 'rec_adj_test',
        ) === true &&
        loaded.snapshot.allowanceCommitments?.some(
          (c) => c.id === 'allow_test',
        ) === true &&
        loaded.snapshot.wishQuarantine?.some((w) => w.id === 'wish_test') ===
          true &&
        loaded.snapshot.monthlyClosings?.some(
          (m) => m.id === 'close_test_2026_11',
        ) === true &&
        loaded.snapshot.household.settings.learnedMerchantCategories?.some(
          (r) => r.normalizedPattern === 'PADARIA REAL',
        ) === true,
      'Round-trip savePersistedSnapshot -> loadPersistedSnapshot sobrevive ao reload F5 com todas as coleções V2.2',
      results,
    );
  } finally {
    if (!hadStorage) {
      delete globalRecord.localStorage;
    } else {
      globalRecord.localStorage?.removeItem(JUNTO_STORAGE_KEY);
    }
  }

  const firestorePayload = buildFirestoreHouseholdPayload(enrichedState);
  const undefinedPaths = findUndefinedPaths(firestorePayload);
  assert(
    undefinedPaths.length === 0,
    `Payload Firestore sanitizado possui zero chaves undefined (${undefinedPaths.length} encontradas)`,
    results,
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
